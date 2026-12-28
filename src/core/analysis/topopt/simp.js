// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Topology optimisation for printing (`TODO/FIND-core-143`, `docs/decisions/3d-print-analysis.md`,
 * Phase 2): start from a block, keep what must stay (mounting faces, the cells under a load), and
 * remove the material the loads do not need, down to a target share of the volume, without leaving
 * overhangs that need support or members thinner than a printable wall.
 *
 * In: a design volume as a voxel grid (`core-140`), kept cells, loads and supports on its nodes (as
 * `core-141` takes them), a material, a target volume fraction, a build direction and a maximum
 * overhang angle. Out: a density per cell, the solid cells of the final design, and the closed
 * surface around them (`./extract.js`).
 *
 * **The result is a mesh.** In the document it becomes a mesh asset, not editable features: there
 * is no sketch, no dimension and no history behind it to change. {@link TopologySolution.asMesh}
 * says so in words, for whatever shows the result.
 *
 * ## Method
 *
 * SIMP (solid isotropic material with penalisation; Bendsøe, "Optimal shape design as a material
 * distribution problem", Struct. Optim. 1 (1989) 193–202) minimising compliance under a volume
 * constraint, with the density filter and the optimality-criteria update of top88 (Andreassen,
 * Clausen, Schevenels, Lazarov & Sigmund, "Efficient topology optimization in MATLAB using 88 lines
 * of code", Struct. Multidisc. Optim. 43 (2011) 1–16): a cell's stiffness is
 * E·(E_min/E + ρ^p·(1 − E_min/E)), p = 3, the move limit 0.2, stopping when no design density moves
 * by more than 0.01.
 *
 * The inner solve is `core-141`'s: one shared hex8 stiffness, the matrix-free operator with a
 * factor per cell (`../fem/assemble.js`), and conjugate gradient preconditioned by multigrid
 * (`./innerSolve.js`), each solve started from the last one's displacement. `solveStatic` itself
 * runs three times: on the full block first, which checks the supports and loads with its own
 * refusals and gives the stiffest compliance there is; then on the final solid cells, which is the
 * honest stiffness of what would be printed.
 *
 * ## Printability
 *
 * - **Overhangs.** Langelaar's AM filter (`./filters.js`) sits between the density filter and the
 *   stiffness, so the optimiser only ever sees material that could be printed on what is below it.
 *   The build direction must lie along an axis of the grid. The final design is checked, not
 *   repaired: {@link TopologySolution.overhang} counts cells unsupported within the angle.
 * - **A bed no design works on** (`TODO/FIND-core-174`). When even the most that prints leaves the held, loaded and kept
 *   cells apart, no share of the volume joins them. A run that then finds no shape says that, naming the faces that
 *   work. It is looked at only then: the smooth filter lets a little through, so a run near the limit can still find one.
 * - **Support under what must stay** (`TODO/FIND-core-197`). A held, loaded or kept cell is solid wherever it is, so one
 *   can hang over nothing in a result that is accepted. {@link TopologySolution.support} says how much does. It is said and
 *   not refused: support is an ordinary thing to print with.
 * - **More kept than prints** (`TODO/FIND-core-198`). When the target is over the share of the body that prints that way
 *   up, the last cells taken are ones the optimiser left all but empty, and they lean past the limit. They stay, because
 *   some carry load: without them one part's peak stress was 6.6 times higher, and others fell apart. The same sentence
 *   says how much hangs, what share prints, and the beds that take the whole target.
 * - **Solid cells.** The final design is the densest cells, as many as the physical densities add
 *   up to (a volume-preserving threshold): the 0.5 cut on a settled field, and on a run stopped
 *   early it keeps the load paths a fixed cut would sever.
 * - **Minimum member size**, never below {@link MIN_MEMBER_MM} (the printing default minimum wall):
 *   the density filter's radius is at least that many millimetres, and the final solid cells are
 *   opened (`openSolid`) by an element that many cells across (rounded to whole cells), so nothing
 *   thinner survives. A cell is the smallest thing the grid can draw, so with cells of about the
 *   wall or larger this is automatic, and a member may then be up to half a cell under it.
 *
 * ## Straight cuts
 *
 * With {@link TopologyProblem.cutAxis} the layout is held to cuts that go straight through along one axis
 * (`./cuts.js`): the same loop runs on one layer of the body, with a projection, smaller steps and the
 * stress weighed in, and the solution carries the {@link CutOutline} as well. With {@link TopologyProblem.cutAxes} it is
 * held to cuts along two axes (`./columns.js`): the same settings, on the whole body. Without either nothing here changes.
 *
 * ## The size of the load
 *
 * Everything is solved with the loads at unit size (`./unitLoads.js`, `TODO/FIND-core-167`) and the compliances given
 * are multiplied back, so proportional loads have one layout. Solved as given they do not: the loop amplifies the
 * rounding of its first solve from one part in 10¹³ to one in a hundred.
 *
 * ## Caps, progress, cancel
 *
 * At most {@link MAX_CELLS} design cells and {@link MAX_ITERATIONS} iterations, each one a solve.
 * Progress is reported by iteration; an `AbortSignal` is honoured inside each solve and between
 * iterations (the loop yields to the event loop every `sliceMs`), so a worker hears a cancel and a
 * superseded run stops rather than being awaited. Typed arrays throughout, never in a reactive
 * store; {@link topologyTransferables} lists them for `postMessage`.
 *
 * Framework-free and DOM-free (`CLAUDE.md`, Project Structure). Units N, mm, MPa; Z up.
 *
 * @module core/analysis/topopt/simp
 */

import { assembleOperator, distributeForce } from '../fem/assemble.js'
import { createScaledFactor } from '../fem/factorStiffness.js'
import { hex8Stiffness } from '../fem/hex8.js'
import { solveStatic } from '../fem/solveStatic.js'
import { solvePcg } from '../linalg/pcg.js'
import { createVoxelGrid, islandsOf } from '../mesh/grid.js'
import { columnsOf, createProductField, outlineOfColumns } from './columns.js'
import { CUT_SETTINGS, createStressNorm, cutSchedule, outlineOf, slabOfCut } from './cuts.js'
import { extractSurface } from './extract.js'
import {
  BRIDGE_MM,
  MAX_OVERHANG_DEG,
  MIN_MEMBER_MM,
  buildAxisOf,
  createDensityFilter,
  createOverhangFilter,
  openSolid,
  overhangViolations,
  printableCells,
  unsupportedCells,
} from './filters.js'
import { THIN_COARSEST_NODES, createScaledSolver, solveScaled } from './innerSolve.js'
import { createObjective } from './objective.js'
import { powOf } from './sameMaths.js'
import { unitLoads } from './unitLoads.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../fem/solveStatic.js').MaterialInput} MaterialInput */
/** @typedef {import('../fem/solveStatic.js').SupportInput} SupportInput */
/** @typedef {import('../fem/solveStatic.js').LoadInput} LoadInput */
/** @typedef {import('../fem/hex8.js').Hex8Formulation} Hex8Formulation */
/** @typedef {import('./cuts.js').CutAxis} CutAxis */
/** @typedef {import('./cuts.js').CutOutline} CutOutline */
/** @typedef {[number, number, number]} Vec3 */

/** The most design cells an optimisation takes: tens of solves each, so half the single-solve cap. */
export const MAX_CELLS = 50_000

/** The most iterations (solves) an optimisation runs, whatever is asked. */
export const MAX_ITERATIONS = 300

/** Iterations when none is asked: top88's MBB beam converges in 144. */
export const DEFAULT_ITERATIONS = 150

/** The overhang limit when none is given: the usual 45° from vertical. */
export const DEFAULT_MAX_OVERHANG_DEG = 45

const DEFAULT_PENALTY = 3
const DEFAULT_CHANGE_TOLERANCE = 0.01
const DEFAULT_FILTER_RADIUS_CELLS = 1.5
const DEFAULT_MIN_STIFFNESS_RATIO = 1e-9
const DEFAULT_SOLVE_TOLERANCE = 1e-6
const MOVE_LIMIT = 0.2
const BISECTION_STEPS = 200

const SOURCE =
  'SIMP: Bendsøe, Struct. Optim. 1 (1989) 193–202. Density filter and optimality criteria: Andreassen, Clausen, ' +
  'Schevenels, Lazarov & Sigmund, "Efficient topology optimization in MATLAB using 88 lines of code", Struct. ' +
  'Multidisc. Optim. 43 (2011) 1–16. Overhang filter: Langelaar, Struct. Multidisc. Optim. 55 (2017) 871–883, and ' +
  'Additive Manufacturing 12 (2016) 60–70. Inner solve: core-141 (voxel hex8, conjugate gradient).'

const AS_MESH =
  'The lightened shape is a mesh: in the document it is a mesh asset, not editable features. It has no sketch, ' +
  'dimensions or history to change; to change it, change the design volume, loads or target and optimise again.'

/**
 * @typedef {object} TopologyProblem
 * @property {VoxelGrid} grid The design volume: every element is a cell the optimiser may fill or empty.
 * @property {Uint8Array} [kept] One an element: 1 keeps the cell solid (a mounting face, a boss).
 * @property {LoadInput[]} loads On the grid's nodes, as `core-141` takes them. The cells under a
 *   load are kept solid, so a load never ends on removed material.
 * @property {SupportInput[]} supports
 * @property {MaterialInput} material
 * @property {number} volumeFraction The share of the design volume to keep, kept cells included: 0 < f ≤ 1.
 * @property {Vec3} [buildDirection] The printer's +Z in the body's frame; default [0, 0, 1].
 * @property {number | null} [maxOverhangDeg] Degrees from the build direction a downward surface
 *   may lean; default {@link DEFAULT_MAX_OVERHANG_DEG}; `null` turns the overhang filter off.
 * @property {number} [minMemberMm] Default and least {@link MIN_MEMBER_MM}.
 * @property {CutAxis} [cutAxis] Hold the layout to straight-through cuts along this axis. The body must be
 *   an extrusion along it, held and loaded all the way along (`./cuts.js`). Cells of about 0.8 mm are
 *   needed: at 2.3 mm the outline hinged. Only one layer of them is solved.
 * @property {[CutAxis, CutAxis]} [cutAxes] Hold it to straight-through cuts along two axes at once, for any body, held and
 *   loaded anywhere (`./columns.js`). Not with `cutAxis`.
 */

/**
 * @typedef {object} IterationDetail
 * @property {'prepare' | 'iterate' | 'finish' | 'extract' | 'done'} phase
 * @property {number} [iteration]
 * @property {number} [compliance] N·mm.
 * @property {number} [volumeFraction]
 * @property {number} [change]
 */

/**
 * @typedef {object} TopologyOptions
 * @property {number} [maxIterations] Default {@link DEFAULT_ITERATIONS} (200 with a cut axis), held to {@link MAX_ITERATIONS}.
 * @property {number} [changeTolerance] Stop when no design density moves more; default 0.01.
 * @property {number} [penalty] p; default 3, or 4 with a cut axis, where it is the last of a climb from 1.
 * @property {number} [filterRadiusCells] Default 1.5, or 2.5 mm with a cut axis; raised to the minimum member size.
 * @property {number} [stressWeight] With a cut axis only: the stress against the compliance; default 0.5, 0 for none.
 * @property {number} [minStiffnessRatio] E_min / E of an empty cell; default 1e-9 (top88).
 * @property {number} [solveTolerance] Relative residual of each inner solve; default 1e-6.
 * @property {Hex8Formulation} [formulation] Default `incompatible` (core-141's).
 * @property {boolean} [extract] Extract the surface; default true.
 * @property {AbortSignal} [signal]
 * @property {(fraction: number, detail: IterationDetail) => void} [onProgress] 0 … 1, never backwards.
 * @property {number} [sliceMs] How often a long run yields to the event loop; default 100 ms.
 */

/**
 * @typedef {object} SurfaceMesh
 * @property {Float64Array} positions Three a vertex, mm.
 * @property {Uint32Array} indices Three a triangle, counter-clockwise from outside.
 * @property {number} vertexCount
 * @property {number} triangleCount
 * @property {number} volumeMm3
 * @property {number} openEdges 0: closed.
 */

/**
 * @typedef {object} OverhangReport
 * @property {Vec3} buildDirection
 * @property {number} maxOverhangDeg
 * @property {number} violations Solid cells, not kept, with nothing below them inside the angle.
 * @property {number} violationsBeyondOneCell The same, allowing one cell more of reach.
 */

/**
 * @typedef {object} FaceSupport The support the result needs.
 * @property {number} cells Held, loaded and kept cells with nothing to print on (`unsupportedCells`, `./filters.js`).
 * @property {number} areaMm2 Of the undersides of every cell with nothing to print on, those and the ones the optimiser shaped.
 * @property {string} line How much, why, and what avoids it when that is certain, in words.
 */

/**
 * @typedef {object} TopologySolution
 * @property {true} ok
 * @property {'mesh'} kind
 * @property {false} editable
 * @property {string} asMesh What the result is in the document, in words.
 * @property {string} method
 * @property {string} source
 * @property {Float64Array} density One an element: the physical (filtered, printable) density.
 * @property {Uint8Array} passive One an element: 1 for a kept cell or one under a load.
 * @property {Uint8Array} solid One a cell of the grid's lattice: the final design.
 * @property {number} compliance N·mm: fᵀu of the last design analysed (top88's c).
 * @property {number} solidCompliance N·mm: of the full design volume, the stiffest there is.
 * @property {number} printedCompliance N·mm: of the final solid cells, by core-141.
 * @property {number} volumeFraction The physical densities' share of the design volume.
 * @property {number} solidFraction The solid cells' share.
 * @property {number} iterations Solves in the loop.
 * @property {number} maxIterations The cap this run had.
 * @property {boolean} converged
 * @property {Float64Array} history Compliance at each iteration.
 * @property {number} filterRadiusCells
 * @property {number} minMemberMm
 * @property {OverhangReport | null} overhang `null` with the filter off.
 * @property {FaceSupport | null} support `null` when it needs none, with the filter off, and with cuts, where it is not looked at.
 * @property {SurfaceMesh | null} surface `null` when extraction was not asked for.
 * @property {CutOutline} [outline] With a cut axis only: the layout as one outline.
 * @property {[CutOutline, CutOutline]} [outlines] With two cut axes only: one along each. A cell is as full as both have it.
 * @property {string[]} assumptions
 * @property {string[]} notChecked
 * @property {string[]} notes
 */

/** @typedef {{ ok: false, reason: string, cancelled?: true }} TopologyRefusal */
/** @typedef {TopologySolution | TopologyRefusal} TopologyOutcome */

/** @param {string} reason @returns {TopologyRefusal} */
const refuse = (reason) => ({ ok: false, reason })

/** @returns {TopologyRefusal} */
const cancelled = () => ({ ok: false, cancelled: true, reason: 'The optimisation was cancelled before it finished.' })

/** @returns {Promise<void>} */
const yieldToEventLoop = () => new Promise((resolve) => setTimeout(resolve, 0))

const AXES = /** @type {const} */ (['x', 'y', 'z'])

/** @param {number} v */
const pct = (v) => `${Number((100 * v).toPrecision(3))} %`

/**
 * Optimise the layout of material in a design volume.
 *
 * @param {TopologyProblem} problem
 * @param {TopologyOptions} [options]
 * @returns {Promise<TopologyOutcome>} Never rejects for a bad problem: a refusal says why.
 */
export async function optimiseTopology(problem, options = {}) {
  if (problem?.cutAxes !== undefined) {
    const [first, second] = problem.cutAxes
    if (!AXES.includes(first) || !AXES.includes(second) || first === second) return refuse(`Cuts along two axes need two different axes of x, y and z; got ${problem.cutAxes.join(' and ')}.`)
    return optimiseGrid(problem, options, true)
  }
  const cutAxis = problem?.cutAxis
  if (cutAxis === undefined || !(problem.grid?.elementCount > 0)) return optimiseGrid(problem, options, false)
  if (options.signal?.aborted === true) return cancelled()
  const cut = slabOfCut(problem, cutAxis)
  if (!cut.ok) return refuse(cut.reason)
  /** The slab's end is not the end: the whole body is still to be drawn. @type {TopologyOptions['onProgress']} */
  const onProgress = (fraction, detail) => {
    if (detail.phase !== 'done') options.onProgress?.(fraction, detail)
  }
  const outcome = await optimiseGrid(cut.slab, { ...options, extract: false, onProgress }, true)
  return outcome.ok ? extruded(problem, cut, outcome, options) : outcome
}

/**
 * A slab's solution as the whole body's: every layer the same, and the work of every layer's share of the load.
 *
 * @param {TopologyProblem} problem
 * @param {import('./cuts.js').CutSlab} cut
 * @param {TopologySolution} slab
 * @param {TopologyOptions} options
 * @returns {TopologySolution}
 */
function extruded(problem, cut, slab, options) {
  const { grid } = problem
  const { column, layers } = cut
  const slabCell = cut.slab.grid.elementCell
  const solid = new Uint8Array(grid.occupancy.length)
  for (let e = 0; e < grid.elementCount; e++) solid[grid.elementCell[e]] = slab.solid[slabCell[column[e]]]
  const passive = Uint8Array.from(column, (c) => slab.passive[c])
  const surface = options.extract === false ? null : surfaceOf(grid, solid)
  options.onProgress?.(1, { phase: 'done', iteration: slab.iterations, compliance: slab.compliance * layers })
  return {
    ...slab,
    method: `${slab.method}; cut straight through along ${problem.cutAxis}: one layer optimised, with a projection${(options.stressWeight ?? CUT_SETTINGS.stressWeight) > 0 ? ' and the stress weighed in' : ''}`,
    density: Float64Array.from(column, (c) => slab.density[c]),
    passive,
    solid,
    compliance: slab.compliance * layers,
    solidCompliance: slab.solidCompliance * layers,
    printedCompliance: slab.printedCompliance * layers,
    history: slab.history.map((c) => c * layers),
    surface,
    overhang: slab.overhang === null ? null : overhangReport(grid, solid, passive, slab.overhang.buildDirection, slab.overhang.maxOverhangDeg),
    outline: outlineOf(cut, slab.density, slab.passive),
    assumptions: [...slab.assumptions, `The part bends in its own plane only: every layer along ${problem.cutAxis} is held, loaded and cut the same.`],
  }
}

/**
 * The optimisation itself, on the cells it is given.
 *
 * @param {TopologyProblem} problem
 * @param {TopologyOptions} options
 * @param {boolean} cut Held to straight cuts: the grid is a slab (`./cuts.js`), or `problem.cutAxes` names two axes (`./columns.js`).
 * @returns {Promise<TopologyOutcome>}
 */
async function optimiseGrid(problem, options, cut) {
  const cutAxes = cut ? problem.cutAxes : undefined
  const { signal } = options
  let reached = 0
  /** @param {number} fraction @param {IterationDetail} detail */
  const progress = (fraction, detail) => {
    reached = Math.max(reached, fraction)
    options.onProgress?.(reached, detail)
  }
  const { loads, scaleN } = unitLoads(Array.isArray(problem?.loads) ? problem.loads : [])
  /** Work at the loads given, from the work of the unit ones. @param {number} value */
  const workAtLoad = (value) => value * scaleN * scaleN
  const aborted = () => signal?.aborted === true
  if (aborted()) return cancelled()

  const grid = problem?.grid
  if (!grid || !(grid.elementCount > 0)) return refuse('The design volume has no cells; cut it into cells first (voxelize).')
  if (grid.elementCount > MAX_CELLS) {
    return refuse(
      `The design volume has ${grid.elementCount} cells; an optimisation takes at most ${MAX_CELLS}, because it solves ` +
        'the part tens of times. Cut it with larger cells.',
    )
  }
  const fraction = problem.volumeFraction
  if (!(typeof fraction === 'number' && fraction > 0 && fraction <= 1)) {
    return refuse(`The target volume fraction must be more than 0 and at most 1 (the share of the design volume to keep); got ${fraction}.`)
  }
  /** @type {string[]} */
  const notes = []
  let minMemberMm = problem.minMemberMm ?? MIN_MEMBER_MM
  if (!(Number.isFinite(minMemberMm) && minMemberMm > 0)) return refuse('The minimum member size must be a positive number of millimetres.')
  if (minMemberMm < MIN_MEMBER_MM) {
    notes.push(`The minimum member of ${minMemberMm} mm was raised to ${MIN_MEMBER_MM} mm, the printing default minimum wall; nothing thinner prints reliably.`)
    minMemberMm = MIN_MEMBER_MM
  }
  const buildDirection = problem.buildDirection ?? /** @type {Vec3} */ ([0, 0, 1])
  const maxOverhangDeg = problem.maxOverhangDeg === undefined ? DEFAULT_MAX_OVERHANG_DEG : problem.maxOverhangDeg
  if (maxOverhangDeg !== null) {
    if (buildAxisOf(buildDirection) === null) {
      return refuse(
        'The build direction must lie along an axis of the design volume (±x, ±y or ±z) for the overhang filter, which ' +
          'works layer by layer. Turn the design volume so the printer’s +Z is one of its axes, or turn the overhang filter off.',
      )
    }
    if (!(Number.isFinite(maxOverhangDeg) && maxOverhangDeg >= 0 && maxOverhangDeg <= MAX_OVERHANG_DEG)) {
      return refuse(`The maximum overhang must be 0 … ${MAX_OVERHANG_DEG}° from the build direction; got ${maxOverhangDeg}.`)
    }
  }
  if (loads.length === 0 || loads.every((l) => Array.isArray(l?.forceN) && l.forceN.every((f) => f === 0))) {
    return refuse('There is no load, so every shape is as good as any other: give at least one force for the part to carry.')
  }
  const supports = Array.isArray(problem.supports) ? problem.supports : []
  const elements = grid.elementCount
  if (problem.kept !== undefined && problem.kept.length !== elements) {
    return refuse(`The kept cells need one flag a design cell (${elements}); got ${problem.kept.length}.`)
  }

  const maxIterations = Math.min(MAX_ITERATIONS, Math.max(0, Math.floor(options.maxIterations ?? (cut ? CUT_SETTINGS.iterations : DEFAULT_ITERATIONS))))
  if ((options.maxIterations ?? 0) > MAX_ITERATIONS) notes.push(`The iterations asked for were held to the cap of ${MAX_ITERATIONS}.`)
  const penalty = options.penalty ?? (cut ? CUT_SETTINGS.penalty : DEFAULT_PENALTY)
  const moveLimit = cut ? CUT_SETTINGS.moveLimit : MOVE_LIMIT
  const changeTolerance = options.changeTolerance ?? DEFAULT_CHANGE_TOLERANCE
  const minStiffness = options.minStiffnessRatio ?? DEFAULT_MIN_STIFFNESS_RATIO
  const solveTolerance = options.solveTolerance ?? DEFAULT_SOLVE_TOLERANCE
  const sliceMs = options.sliceMs ?? 100
  const h = grid.cellSizeMm

  // Kept cells, and the cells under a load.
  const passive = new Uint8Array(elements)
  let keptCount = 0
  if (problem.kept !== undefined) {
    for (let e = 0; e < elements; e++) {
      if (problem.kept[e] !== 0) {
        passive[e] = 1
        keptCount += 1
      }
    }
  }
  const loadedNode = new Uint8Array(grid.nodeCount)
  for (const load of loads) {
    const nodes = load?.nodes ?? []
    for (let i = 0; i < nodes.length; i++) if (nodes[i] >= 0 && nodes[i] < grid.nodeCount) loadedNode[nodes[i]] = 1
  }
  let underLoad = 0
  for (let e = 0; e < elements; e++) {
    if (passive[e] === 1) continue
    for (let a = 0; a < 8; a++) {
      if (loadedNode[grid.elementNodes[e * 8 + a]] === 1) {
        passive[e] = 1
        underLoad += 1
        break
      }
    }
  }
  if (underLoad > 0) notes.push(`${underLoad} cell${underLoad === 1 ? '' : 's'} under the loads ${underLoad === 1 ? 'was' : 'were'} kept solid, so no load ends on removed material.`)
  const cuts = cutAxes?.map((axis) => columnsOf(grid, axis, passive))
  if (cuts !== undefined) {
    // A cut goes right through, so what a kept column runs through stays too.
    passive.fill(1)
    for (const { column, passive: whole } of cuts) for (let e = 0; e < elements; e++) if (whole[column[e]] === 0) passive[e] = 0
  }
  const passiveCount = cuts === undefined ? keptCount + underLoad : passive.reduce((sum, flag) => sum + flag, 0)

  // The full design volume, by core-141: checks the supports and loads, and is the stiffest shape.
  progress(0, { phase: 'prepare' })
  const statics = { grid, material: problem.material, supports, loads, buildDirection }
  // The iteration starts from this displacement, and where it ends is sensitive: a part in ten million here moved a
  // layout's peak stress by a few percent (`TODO/perf-013`). These grids are small, so the solve it was tuned with stays.
  const full = await solveStatic(statics, { tolerance: solveTolerance, formulation: options.formulation, preconditioner: 'jacobi', signal, sliceMs })
  if (!full.ok) return full.cancelled ? cancelled() : refuse(full.reason)
  const held = new Uint8Array(grid.nodeCount * 3)
  for (const support of supports) {
    const fix = support.fix ?? AXES
    for (let i = 0; i < support.nodes.length; i++) for (const axis of fix) held[3 * support.nodes[i] + AXES.indexOf(axis)] = 1
  }
  const force = new Float64Array(grid.nodeCount * 3)
  for (const load of loads) distributeForce(grid, load.nodes, load.forceN, force)
  const solidCompliance = work(force, full.result.displacementMm)

  /** @type {Omit<TopologySolution, 'density' | 'solid' | 'compliance' | 'printedCompliance' | 'volumeFraction' | 'solidFraction' | 'iterations' | 'converged' | 'history' | 'surface' | 'overhang' | 'support'>} */
  const common = {
    ok: true,
    kind: 'mesh',
    editable: false,
    asMesh: AS_MESH,
    method:
      'SIMP with a density filter and optimality-criteria updates, ' +
      (maxOverhangDeg === null ? 'no overhang filter' : `Langelaar’s overhang filter at ${maxOverhangDeg}°`) +
      ', a minimum member by opening; voxel hex8 inner solve by conjugate gradient; surface by marching tetrahedra' +
      (cutAxes === undefined ? '' : `; cut straight through along ${cutAxes.join(' and ')}: a cell’s density is the product of its two columns’, with a projection${(options.stressWeight ?? CUT_SETTINGS.stressWeight) > 0 ? ' and the stress weighed in' : ''}`),
    source: SOURCE,
    passive,
    solidCompliance: workAtLoad(solidCompliance),
    maxIterations,
    filterRadiusCells: 0,
    minMemberMm,
    assumptions: [
      ...full.assumptions,
      'The design minimises compliance (the work the loads do) for its volume: the stiffest layout for one load case, not the strongest.',
      `A cell's stiffness is E·(${minStiffness} + ρ^${penalty}·(1 − ${minStiffness})), the SIMP interpolation.`,
      ...(cut || maxOverhangDeg === null ? [] : [`Support is looked for under the whole result, on the cells. A gap of ${BRIDGE_MM} mm or less, held at both ends, is taken as one the printer bridges.`]),
    ],
    notChecked: [
      'Strength: the layout is the stiffest for its volume, not checked against the material’s allowable. Run the stress analysis on the result.',
      'Other load cases: a layout for one load can be weak against another.',
      'Buckling of slender members.',
      'Overhangs are checked on the cells; the chamfered mesh surface is not measured face by face.',
    ],
    notes,
  }

  /** @param {Uint8Array} solid */
  const supportOf = (solid) => (cut || maxOverhangDeg === null ? null : supportNeeded(grid, solid, passive, held, buildDirection, maxOverhangDeg, fraction))

  // Nothing to optimise: the whole design volume is the answer.
  if (fraction === 1 || keptCount === elements) {
    notes.push(
      keptCount === elements
        ? 'Every cell is kept, so there is nothing to remove: the result is the whole design volume.'
        : 'A target of 1 keeps everything: the result is the whole design volume, unoptimised.',
    )
    const solid = new Uint8Array(grid.occupancy.length)
    for (let e = 0; e < elements; e++) solid[grid.elementCell[e]] = 1
    progress(0.96, { phase: 'extract' })
    const surface = options.extract === false ? null : surfaceOf(grid, solid)
    progress(1, { phase: 'done' })
    return {
      ...common,
      filterRadiusCells: 0,
      density: new Float64Array(elements).fill(1),
      solid,
      compliance: workAtLoad(solidCompliance),
      printedCompliance: workAtLoad(solidCompliance),
      volumeFraction: 1,
      solidFraction: 1,
      iterations: 0,
      converged: true,
      history: new Float64Array(0),
      surface,
      overhang: maxOverhangDeg === null ? null : overhangReport(grid, solid, passive, buildDirection, maxOverhangDeg),
      support: supportOf(solid),
    }
  }
  if (passiveCount >= fraction * elements) {
    return refuse(
      `The kept cells (and those under the loads) already fill ${pct(passiveCount / elements)} of the design volume, ` +
        `at or above the target of ${pct(fraction)}. Keep less, or raise the target.`,
    )
  }

  /** A run that found no shape: when none can be printed this way up, that is why, and no other advice helps. @param {string} reason */
  const noShape = (reason) =>
    refuse(
      cut || maxOverhangDeg === null || joins(grid, printableCells(grid, { buildDirection, maxOverhangDeg, passive }), passive, held)
        ? reason
        : cannotPrint(grid, passive, held, buildDirection, maxOverhangDeg),
    )

  // The loop.
  const filterRadiusCells = Math.max(options.filterRadiusCells ?? (cut ? CUT_SETTINGS.filterRadiusMm / h : DEFAULT_FILTER_RADIUS_CELLS), minMemberMm / h)
  const field = cuts === undefined ? undefined : createProductField(elements, cuts, { filterRadiusCells, buildDirection, maxOverhangDeg })
  const density = cuts === undefined ? createDensityFilter(grid, filterRadiusCells) : undefined
  const am = cuts !== undefined || maxOverhangDeg === null ? null : createOverhangFilter(grid, { buildDirection, maxOverhangDeg, passive })
  const ke = hex8Stiffness(h, full.material.modulusMpa, full.material.poissonRatio, { formulation: options.formulation })
  const scale = new Float64Array(elements)
  const operator = assembleOperator(grid, ke, held, scale)
  const b = new Float64Array(operator.size)
  /** @type {Float64Array<ArrayBufferLike>} */
  let u = new Float64Array(operator.size)
  for (let dof = 0; dof < force.length; dof++) {
    const eq = operator.equationOf[dof]
    if (eq >= 0) {
      b[eq] = force[dof]
      u[eq] = full.result.displacementMm[dof]
    }
  }
  // The design: a density a cell, or a column.
  const size = field?.size ?? elements
  const still = field?.passive ?? passive
  const start = cuts === undefined ? fraction : powOf(fraction, 1 / cuts.length)
  const x = new Float64Array(size)
  for (let e = 0; e < size; e++) x[e] = still[e] === 1 ? 1 : start
  const xnew = new Float64Array(size)
  const history = new Float64Array(maxIterations)
  const target = fraction * elements
  const stressWeight = cut ? (options.stressWeight ?? CUT_SETTINGS.stressWeight) : 0
  const objective = createObjective({
    grid,
    ke,
    operator,
    scale,
    passive,
    filter: density,
    overhang: am,
    field,
    minStiffness,
    strength:
      stressWeight > 0
        ? { norm: createStressNorm({ grid, ke, operator, material: full.material, ends: [...supports, ...loads].map((region) => region.nodes) }), weight: stressWeight }
        : null,
  })
  const { xi, dc, dv, physical } = objective
  // A slab's factor is small, and with it an inner solve takes a step or two instead of hundreds.
  const refactor = cut && cuts === undefined ? createScaledFactor(grid, ke, operator, scale) : null

  physical(x)
  let iterations = 0
  let converged = false
  let compliance = solidCompliance
  let lastYield = performance.now()
  /** @type {Float64Array | undefined} */
  let lastAdjoint
  while (iterations < maxIterations) {
    if (aborted()) return cancelled()
    let penaltyNow = penalty
    let sharpest = true
    let weighStress = false
    if (cut) {
      const now = cutSchedule(iterations, maxIterations, penalty)
      penaltyNow = now.penalty
      sharpest = now.beta === CUT_SETTINGS.maxBeta
      // Not before the outline starts to sharpen: until then every cell is grey, and its stress means little.
      weighStress = stressWeight > 0 && now.beta > 1
      objective.sharpen(now.beta)
      physical(x)
    }
    objective.setScale(penaltyNow)
    /** @type {((r: Float64Array, z: Float64Array) => void) | undefined} */
    let preconditioner
    if (refactor !== null) {
      const factor = await refactor({ signal, sliceMs })
      if (factor.ok) preconditioner = factor.precondition
      else if (factor.reason === 'cancelled') return cancelled()
    }
    const solving = { x0: u, tolerance: solveTolerance, signal, sliceMs }
    // Two right-hand sides a step, for the load and the stress, with one set-up.
    const solveStep = cuts === undefined ? undefined : createScaledSolver({ grid, ke, scale, operator }, undefined, THIN_COARSEST_NODES)
    const solved =
      solveStep !== undefined ? await solveStep(b, solving) : cut ? await solvePcg(operator, b, { ...solving, preconditioner }) : await solveScaled({ grid, ke, scale, operator }, b, solving)
    if (solved.reason === 'cancelled') return cancelled()
    if (!solved.converged) {
      return noShape(
        `An inner solve did not converge at iteration ${iterations + 1} (${solved.reason}, relative residual ` +
          `${solved.relativeResidual.toExponential(1)}). The layout has made part of the body nearly free; hold it more firmly, or raise the target.`,
      )
    }
    u = solved.x
    /** @type {import('./objective.js').AdjointSolve} */
    const adjointSolve = async (rhs) => {
      const adjoint =
        solveStep !== undefined
          ? await solveStep(rhs, { x0: lastAdjoint, tolerance: solveTolerance, signal, sliceMs })
          : await solvePcg(operator, rhs, { tolerance: solveTolerance, signal, sliceMs, preconditioner })
      lastAdjoint = adjoint.converged ? adjoint.x : undefined
      return adjoint.converged ? adjoint.x : null
    }
    const evaluated = await objective.evaluate(u, penaltyNow, weighStress ? adjointSolve : undefined)
    if (evaluated === null) return aborted() ? cancelled() : refuse(`The stress solve did not converge at iteration ${iterations + 1}. Hold the part more firmly, or raise the target.`)
    compliance = evaluated
    history[iterations] = workAtLoad(compliance)
    let dcScale = 0
    let dvScale = 0
    for (let e = 0; e < size; e++) {
      dcScale = Math.max(dcScale, Math.abs(dc[e]))
      dvScale = Math.max(dvScale, dv[e])
    }
    if (!(dcScale > 0)) dcScale = 1
    const dvFloor = 1e-9 * (dvScale > 0 ? dvScale : 1)

    // Optimality criteria: bisect the multiplier until the physical volume meets the target.
    let l1 = 0
    let l2 = 1e9
    for (let step = 0; step < BISECTION_STEPS && (l2 - l1) / (l1 + l2) > 1e-3; step++) {
      const lmid = 0.5 * (l1 + l2)
      for (let e = 0; e < size; e++) {
        if (still[e] === 1) {
          xnew[e] = 1
          continue
        }
        const ratio = Math.max(0, -dc[e] / dcScale) / Math.max(dv[e], dvFloor) / lmid
        xnew[e] = Math.max(0, x[e] - moveLimit, Math.min(1, x[e] + moveLimit, x[e] * Math.sqrt(ratio)))
      }
      if (physical(xnew) > target) l1 = lmid
      else l2 = lmid
    }
    let change = 0
    for (let e = 0; e < size; e++) change = Math.max(change, Math.abs(xnew[e] - x[e]))
    x.set(xnew)
    iterations += 1
    let volume = 0
    for (let e = 0; e < elements; e++) volume += xi[e]
    progress(0.05 + (0.85 * iterations) / maxIterations, { phase: 'iterate', iteration: iterations, compliance: workAtLoad(compliance), volumeFraction: volume / elements, change })
    if (change < changeTolerance && sharpest) {
      converged = true
      break
    }
    if (signal !== undefined && performance.now() - lastYield >= sliceMs) {
      await yieldToEventLoop()
      lastYield = performance.now()
    }
  }
  if (aborted()) return cancelled()
  if (!converged) {
    notes.push(
      `Stopped at the iteration cap (${maxIterations}) before the design settled: the last change was above ${changeTolerance}. ` +
        'The layout is usable but not fully optimised.',
    )
  }
  let volumeSum = 0
  for (let e = 0; e < elements; e++) volumeSum += xi[e]

  // The final solid cells: threshold, the minimum member, drop loose pieces, refuse a split result.
  progress(0.9, { phase: 'finish' })
  // Volume-preserving threshold: the densest cells, as many as the physical densities add up to.
  // On a settled 0/1 field this is the 0.5 cut; on a grey one (a short run) it keeps the load
  // paths, where a fixed 0.5 cut can sever them.
  /** @type {Uint8Array<ArrayBufferLike>} */
  let solid = new Uint8Array(grid.occupancy.length)
  /** @type {number[]} */
  const free = []
  for (let e = 0; e < elements; e++) {
    if (passive[e] === 1) solid[grid.elementCell[e]] = 1
    else free.push(xi[e])
  }
  const take = Math.min(free.length, Math.max(0, Math.round(volumeSum) - passiveCount))
  if (take > 0) {
    const sorted = Float64Array.from(free).sort()
    const cut = sorted[free.length - take]
    for (let e = 0; e < elements; e++) if (passive[e] === 0 && xi[e] >= cut) solid[grid.elementCell[e]] = 1
  }
  // The grid resolves a member only to whole cells: the nearest number of cells to the minimum.
  const window = Math.round(minMemberMm / h)
  if (window > 1) {
    const opened = openSolid({ occupancy: solid, dims: grid.dims }, window)
    let removed = 0
    for (let e = 0; e < elements; e++) {
      const cell = grid.elementCell[e]
      if (passive[e] === 1) opened[cell] = 1
      if (solid[cell] === 1 && opened[cell] === 0) removed += 1
    }
    if (removed > 0) notes.push(`${removed} cell${removed === 1 ? '' : 's'} in members thinner than ${minMemberMm} mm ${removed === 1 ? 'was' : 'were'} removed.`)
    solid = opened
  }
  const pieces = keepLoadedPieces(grid, solid, passive)
  if (pieces.dropped > 0) notes.push(`${pieces.dropped} loose cell${pieces.dropped === 1 ? '' : 's'} carrying no load ${pieces.dropped === 1 ? 'was' : 'were'} dropped.`)
  if (pieces.count > 1) {
    return noShape(
      `The lightened shape is in ${pieces.count} pieces, not one part. Each load found its own way to a support. ` +
        'Optimise each piece on its own, or raise the target so the material joins up.',
    )
  }
  let solidCells = 0
  for (let c = 0; c < solid.length; c++) solidCells += solid[c]

  // The printed design's stiffness, by core-141.
  const printed = await printedSolve(grid, solid, problem.material, supports, loads, buildDirection, {
    tolerance: solveTolerance,
    formulation: options.formulation,
    signal,
    sliceMs,
  })
  if (!printed.ok) return printed.cancelled ? cancelled() : noShape(`The lightened shape cannot carry the loads as printed: ${printed.reason}`)

  progress(0.96, { phase: 'extract' })
  const surface = options.extract === false ? null : surfaceOf(grid, solid)
  progress(1, { phase: 'done', iteration: iterations, compliance: workAtLoad(compliance) })
  return {
    ...common,
    filterRadiusCells,
    density: Float64Array.from(xi),
    solid,
    compliance: workAtLoad(compliance),
    printedCompliance: workAtLoad(printed.compliance),
    volumeFraction: volumeSum / elements,
    solidFraction: solidCells / elements,
    iterations,
    converged,
    history: history.slice(0, iterations),
    surface,
    overhang: maxOverhangDeg === null ? null : overhangReport(grid, solid, passive, buildDirection, maxOverhangDeg),
    support: supportOf(solid),
    ...(cuts === undefined || field === undefined ? {} : { outlines: /** @type {[CutOutline, CutOutline]} */ (cuts.map((columns, i) => outlineOfColumns(columns, field.planes[i], grid))) }),
  }
}

/**
 * fᵀu over all degrees of freedom.
 * @param {Float64Array} force
 * @param {Float64Array} displacement
 * @returns {number}
 */
function work(force, displacement) {
  let s = 0
  for (let i = 0; i < force.length; i++) s += force[i] * displacement[i]
  return s
}

/**
 * Drop the pieces with no kept or loaded cell; count what is left.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} solid One a cell; changed in place.
 * @param {Uint8Array} passive One an element of `grid`.
 * @returns {{ count: number, dropped: number }}
 */
function keepLoadedPieces(grid, solid, passive) {
  const pieces = createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: grid.dims, occupancy: Uint8Array.from(solid) })
  const islands = islandsOf(pieces)
  const anchored = new Uint8Array(islands.count)
  const cellElement = new Int32Array(solid.length).fill(-1)
  for (let e = 0; e < grid.elementCount; e++) cellElement[grid.elementCell[e]] = e
  for (let p = 0; p < pieces.elementCount; p++) {
    const e = cellElement[pieces.elementCell[p]]
    if (e >= 0 && passive[e] === 1) anchored[islands.elementIsland[p]] = 1
  }
  let dropped = 0
  for (let p = 0; p < pieces.elementCount; p++) {
    if (anchored[islands.elementIsland[p]] === 0) {
      solid[pieces.elementCell[p]] = 0
      dropped += 1
    }
  }
  let count = 0
  for (const a of anchored) count += a
  return { count, dropped }
}

/**
 * Whether cells join every kept and loaded cell in one piece that is held somewhere.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} cells One an element.
 * @param {Uint8Array} passive One an element: kept, or under a load.
 * @param {Uint8Array} held One a degree of freedom.
 * @returns {boolean}
 */
function joins(grid, cells, passive, held) {
  const solid = new Uint8Array(grid.occupancy.length)
  for (let e = 0; e < grid.elementCount; e++) if (cells[e] === 1) solid[grid.elementCell[e]] = 1
  if (keepLoadedPieces(grid, solid, passive).count !== 1) return false
  for (let e = 0; e < grid.elementCount; e++) {
    if (solid[grid.elementCell[e]] === 0) continue
    for (let a = 0; a < 8; a++) {
      const dof = 3 * grid.elementNodes[e * 8 + a]
      if (held[dof] + held[dof + 1] + held[dof + 2] > 0) return true
    }
  }
  return false
}

/**
 * The refusal of a bed no design can be printed on, naming the faces one can. A face is named only when the held, loaded
 * and kept cells print there too, though the optimiser counts them as printed wherever they are.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} passive
 * @param {Uint8Array} held
 * @param {Vec3} buildDirection Along an axis.
 * @param {number} maxOverhangDeg
 * @returns {string}
 */
function cannotPrint(grid, passive, held, buildDirection, maxOverhangDeg) {
  const faces = bedsWhere((up) => {
    const cells = printableCells(grid, { buildDirection: up, maxOverhangDeg })
    return passive.every((flag, e) => flag === 0 || cells[e] === 1) && joins(grid, cells, passive, held)
  })
  return (
    `Printed on its ${bedOf(buildDirection)} face, the part needs support. However much of it is kept, no shape cut from it joins ` +
    `its held, loaded and kept faces without leaning more than ${maxOverhangDeg}° from upright. ` +
    (faces.length > 0 ? `Print it on its ${listed(faces)} face instead.` : 'No other face on the bed avoids that: hold or load it on a different face.')
  )
}

/**
 * What the result needs support for: under the held, loaded and kept faces, which are solid wherever they are
 * (`TODO/FIND-core-197`), and under what the optimiser shaped (`TODO/FIND-core-198`). A bed is named only when it is
 * certain: there those faces stand on it or on each other, so nothing the optimiser takes away can leave one hanging, and
 * the target prints. A bed where support could be avoided is not named, because the shape found there can need more:
 * 1,284 mm² against 105 on one part.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} solid One a cell.
 * @param {Uint8Array} passive
 * @param {Uint8Array} held
 * @param {Vec3} buildDirection Along an axis.
 * @param {number} maxOverhangDeg
 * @param {number} fraction The share of the design volume to keep.
 * @returns {FaceSupport | null}
 */
function supportNeeded(grid, solid, passive, held, buildDirection, maxOverhangDeg, fraction) {
  const { dims, cellSizeMm, elementCount } = grid
  const check = { buildDirection, maxOverhangDeg, bridgeCells: Math.floor(BRIDGE_MM / cellSizeMm + 1e-9) }
  const needs = unsupportedCells({ occupancy: solid, dims }, check)
  const staying = new Uint8Array(solid.length)
  let cells = 0
  let shaped = 0
  for (let e = 0; e < elementCount; e++) {
    const cell = grid.elementCell[e]
    if (passive[e] === 0) shaped += needs[cell]
    else {
      staying[cell] = 1
      cells += needs[cell]
    }
  }
  if (cells + shaped === 0) return null
  /** @param {number} count */
  const area = (count) => Number((count * cellSizeMm * cellSizeMm).toPrecision(2)).toLocaleString('en-US')
  const faces = createVoxelGrid({ originMm: grid.originMm, cellSizeMm, dims, occupancy: staying })
  /** The beds those faces stand on, where at least a share of the part prints. @param {number} share */
  const bedsFor = (share) =>
    bedsWhere((up) => {
      if (printableCells(faces, { buildDirection: up, maxOverhangDeg }).includes(0)) return false
      const prints = printableCells(grid, { buildDirection: up, maxOverhangDeg })
      return shareOf(prints) >= share && joins(grid, prints, passive, held)
    })
  const start = `Printed on its ${bedOf(buildDirection)} face, the part needs support: about ${area(cells + shaped)} mm²`
  const under = area(cells) === area(cells + shaped) ? 'nearly all' : `${area(cells)} mm²`
  const what =
    shaped === 0
      ? `${start} under its held, loaded and kept faces has nothing to print on.`
      : `${start} has nothing to print on${cells > 0 ? `, ${under} of it under its held, loaded and kept faces` : ''}.`
  const found = { cells, areaMm2: (cells + shaped) * cellSizeMm * cellSizeMm }

  const printable = printableCells(grid, { buildDirection, maxOverhangDeg, passive })
  const share = shareOf(printable)
  if (shaped > 0 && fraction > share) {
    // Kept to the share that prints, all but a cell or so of what is shaped stands. Where what prints does not join up, that is refused.
    const percent = Math.floor(100 * share + 1e-9)
    const less = joins(grid, printable, passive, held) && percent > 100 * shareOf(passive)
    const beds = bedsFor(fraction)
    return {
      ...found,
      line:
        `${what} ` +
        (less ? `Up to about ${percent} % can be kept that way up with no support, except under ${cells > 0 ? 'those' : 'its held, loaded and kept'} faces.` : 'That much of it cannot be kept that way up with no support.') +
        (beds.length > 0 ? ` With its ${listed(beds)} face on the bed, ${pct(fraction)} can be kept with no support.` : ''),
    }
  }
  // What else of the shape hangs lost what it stood on last: a thin member, or a loose piece. It can happen on any bed.
  const before = unsupportedCells({ occupancy: grid.occupancy, dims }, check).includes(1)
  const beds = cells > 0 ? bedsFor(0) : []
  return {
    ...found,
    line:
      `${what} ${before ? 'The part as it is would need support that way up too.' : `The lightening took away what was under ${shaped === 0 ? 'them' : 'it'}.`}` +
      (beds.length > 0 ? ` Those faces need none with its ${listed(beds)} face on the bed.` : ''),
  }
}

/** The share of the elements that are flagged. @param {Uint8Array} flags One an element. */
const shareOf = (flags) => flags.reduce((sum, flag) => sum + flag, 0) / flags.length

/** The face on the bed: the one the build direction points away from. @param {Vec3} buildDirection Along an axis. */
function bedOf(buildDirection) {
  const { axis, sign } = /** @type {{ axis: number, sign: number }} */ (buildAxisOf(buildDirection))
  return `${sign > 0 ? '\u2212' : '+'}${'XYZ'[axis]}`
}

/** The faces to print on that pass a test of the build direction. @param {(up: Vec3) => boolean} passes */
function bedsWhere(passes) {
  /** @type {Vec3[]} */
  const ups = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  return ups.filter(passes).map(bedOf)
}

/** @param {string[]} faces At least one. */
const listed = (faces) => (faces.length > 1 ? `${faces.slice(0, -1).join(', ')} or ${faces[faces.length - 1]}` : faces[0])

/**
 * Solve the final solid cells with core-141: the loads and supports moved onto that grid's nodes.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} solid
 * @param {MaterialInput} material
 * @param {SupportInput[]} supports
 * @param {LoadInput[]} loads
 * @param {Vec3} buildDirection
 * @param {import('../fem/solveStatic.js').StaticOptions} options
 * @returns {Promise<{ ok: true, compliance: number } | TopologyRefusal>}
 */
async function printedSolve(grid, solid, material, supports, loads, buildDirection, options) {
  const printed = createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: grid.dims, occupancy: Uint8Array.from(solid) })
  /** @param {ArrayLike<number>} nodes */
  const moved = (nodes) => {
    /** @type {number[]} */
    const out = []
    for (let i = 0; i < nodes.length; i++) {
      const n = printed.nodeOfLattice[grid.latticeOfNode[nodes[i]]]
      if (n >= 0) out.push(n)
    }
    return Int32Array.from(out)
  }
  const movedSupports = supports.map((s) => ({ ...s, nodes: moved(s.nodes) })).filter((s) => s.nodes.length > 0)
  const movedLoads = loads.map((l) => ({ ...l, nodes: moved(l.nodes) }))
  const solution = await solveStatic({ grid: printed, material, supports: movedSupports, loads: movedLoads, buildDirection }, options)
  if (!solution.ok) return solution
  const force = new Float64Array(printed.nodeCount * 3)
  for (const load of movedLoads) distributeForce(printed, load.nodes, load.forceN, force)
  return { ok: true, compliance: work(force, solution.result.displacementMm) }
}

/**
 * @param {VoxelGrid} grid
 * @param {Uint8Array} solid
 * @returns {SurfaceMesh | null}
 */
function surfaceOf(grid, solid) {
  const surface = extractSurface({ field: solid, dims: grid.dims, originMm: grid.originMm, cellSizeMm: grid.cellSizeMm })
  if (!surface.ok) return null
  const { positions, indices, vertexCount, triangleCount, volumeMm3, openEdges } = surface
  return { positions, indices, vertexCount, triangleCount, volumeMm3, openEdges }
}

/**
 * @param {VoxelGrid} grid
 * @param {Uint8Array} solid
 * @param {Uint8Array} passive
 * @param {Vec3} buildDirection
 * @param {number} maxOverhangDeg
 * @returns {OverhangReport}
 */
function overhangReport(grid, solid, passive, buildDirection, maxOverhangDeg) {
  const exempt = new Uint8Array(solid.length)
  for (let e = 0; e < grid.elementCount; e++) if (passive[e] === 1) exempt[grid.elementCell[e]] = 1
  const field = { occupancy: solid, dims: grid.dims }
  return {
    buildDirection: [buildDirection[0], buildDirection[1], buildDirection[2]],
    maxOverhangDeg,
    violations: overhangViolations(field, { buildDirection, maxOverhangDeg, exempt }).count,
    violationsBeyondOneCell: overhangViolations(field, { buildDirection, maxOverhangDeg, exempt, toleranceCells: 1 }).count,
  }
}

/**
 * The buffers of an optimisation's fields, for `postMessage(outcome, transfer)`.
 *
 * @param {TopologyOutcome} outcome
 * @returns {ArrayBuffer[]} Empty for a refusal.
 */
export function topologyTransferables(outcome) {
  if (!outcome.ok) return []
  /** @type {ArrayBufferView[]} */
  const views = [outcome.density, outcome.passive, outcome.solid, outcome.history]
  if (outcome.surface !== null) views.push(outcome.surface.positions, outcome.surface.indices)
  for (const outline of [outcome.outline, ...(outcome.outlines ?? [])]) if (outline !== undefined) views.push(outline.density, outline.kept, outline.inside)
  return views.map((v) => /** @type {ArrayBuffer} */ (v.buffer))
}
