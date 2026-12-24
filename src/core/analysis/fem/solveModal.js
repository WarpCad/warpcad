// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Natural frequencies and mode shapes of a body on a voxel mesh (`TODO/FIND-core-142`,
 * `docs/decisions/3d-print-analysis.md`, Phase 2): "will my drone arm shake itself apart at the
 * motor's speed?" needs the arm's own frequencies.
 *
 * In: the same {@link VoxelGrid}, material and supports as `./solveStatic.js`, a density, and any
 * point masses (a motor) on sets of nodes. Out: the lowest few frequencies in Hz, each with its mode
 * shape (a displacement a node, scaled so its largest is 1), and, apart from them, the rigid-body
 * motions the supports leave free, each at 0 Hz.
 *
 * ## How
 *
 * K·φ = ω²·M·φ, with K the stiffness of `core-141` (eight-node hexahedra with incompatible modes,
 * matrix-free, held degrees of freedom eliminated: `./hex8.js`, `./assemble.js`) and M the lumped
 * mass (`./mass.js`), diagonal. The lowest modes come by **subspace iteration** (Bathe & Wilson
 * 1972; Bathe, Finite Element Procedures, 2nd ed. (2014), §11.6): q trial vectors, each step one
 * solve (K + s·M)·Y = M·X a vector by `core-139`'s conjugate gradient (`linalg/pcg.js`), then the
 * Rayleigh–Ritz problem of K and M on the span of Y (q × q, dense, Jacobi's rotation method),
 * until the wanted eigenvalues stop moving. q = min(max(2p, p + 4), n) for p modes asked, so
 * repeated frequencies (a square bar bends at one frequency in both planes) come out as a pair,
 * which a single-vector Lanczos run would miss.
 *
 * K + s·M does not change between solves, so it is **factored once** (`./factorStiffness.js`,
 * `TODO/perf-011`) and the factor is the conjugate gradient's preconditioner: a few iterations a
 * solve, each confirmed against the true residual. With Jacobi's preconditioner a thin part takes
 * about a thousand (the docs' bracket, 4 mm thick: eight minutes, against twelve seconds). Jacobi
 * is what is left when the factor would not fit in memory ({@link MAX_FACTOR_BYTES}).
 *
 * Each solve starts from the last step's answer scaled by its eigenvalue, so the later steps take
 * few iterations. A small shift s (a hundred-millionth of the largest K_ii / M_ii) keeps K + s·M
 * positive-definite when the body, or part of it, is free.
 *
 * ## Rigid-body motions
 *
 * A body held by nothing, or held only on rollers, can move without straining. Those motions are
 * found exactly rather than iterated for: per piece of the mesh (cells sharing a node), the rigid
 * motions (three slides, three turns about the piece's centre of mass) the supports do not stop
 * are the null space of the held rows' 6 × 6 Gram matrix, as `./solveStatic.js` checks before a
 * static solve. They are reported apart, at exactly 0 Hz, and every elastic mode is kept
 * mass-orthogonal to them, so a free body's first elastic mode is its first real one. A body in
 * pieces that touch only at an edge (a hinge) is one piece here: its hinge motion is a mode at or
 * near 0 Hz among the elastic ones.
 *
 * ## Off the main thread
 *
 * The solve is `async` and takes an `AbortSignal` and an `onProgress`, as `solveStatic` does, so
 * `../analysisJob.js` can run it in the analysis worker. The shapes are plain `Float64Array`s and
 * must never sit in a reactive store.
 *
 * Units: N, mm, MPa, tonnes (density in t/mm³: 1.24 g/cm³ is 1.24e-9 t/mm³), Hz; Z up.
 * Framework-free and DOM-free (`CLAUDE.md`, Project Structure).
 *
 * @module core/analysis/fem/solveModal
 */

import { solvePcg } from '../linalg/pcg.js'
import { gPerCm3ToTonnePerMm3, materialOf } from '../materials.js'
import { nodePositionMm } from '../mesh/grid.js'
import { assembleOperator } from './assemble.js'
import { factorStiffness } from './factorStiffness.js'
import { hex8Stiffness } from './hex8.js'
import { addPointMassTonnes, gramsToTonnes, lumpedMassTonnes } from './mass.js'
import { blockGrid, resolveMaterial } from './solveStatic.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('./hex8.js').Hex8Formulation} Hex8Formulation */
/** @typedef {import('./solveStatic.js').MaterialInput} StiffnessInput */
/** @typedef {import('./solveStatic.js').SupportInput} SupportInput */
/** @typedef {import('./solveStatic.js').BlockFace} BlockFace */
/** @typedef {[number, number, number]} Vec3 */

/** Modes given when none is asked for. */
const DEFAULT_MODE_COUNT = 6

/** The relative residual each conjugate-gradient solve stops at. */
const SOLVE_TOLERANCE = 1e-10

/**
 * The same with the stiffness factored. A slender part's solves cannot get below about 1e-8 in
 * double precision, however many iterations they take; at 1e-6 its frequencies are the same to eight digits.
 */
const FACTORED_SOLVE_TOLERANCE = 1e-6

/** Iterations a factored solve may take: one or two is usual, so more means rounding has the last word. */
const FACTORED_MAX_ITERATIONS = 20

/** The wanted eigenvalues have converged when none moves by more than this fraction in a step. */
const EIGEN_TOLERANCE = 1e-9

/** Subspace steps before giving up and answering with what was reached. */
const MAX_STEPS = 200

/**
 * The most memory the factored stiffness may take. A solid body's factor grows quickly with its
 * cells; past this the solves go back to Jacobi's preconditioner, which needs almost none.
 */
export const MAX_FACTOR_BYTES = 512 * 2 ** 20

/** The share of the progress bar the factorisation takes. */
const FACTOR_SHARE = 0.3

/** The shift s, as a fraction of the largest K_ii / M_ii. */
const SHIFT_FRACTION = 1e-8

const MOTION_NAMES = ['slide along x', 'slide along y', 'slide along z', 'turn about x', 'turn about y', 'turn about z']

const BLOCK_FACES = /** @type {const} */ (['minusX', 'plusX', 'minusY', 'plusY', 'minusZ', 'plusZ'])

const AXES = /** @type {const} */ (['x', 'y', 'z'])

const SOURCE =
  'Subspace iteration: Bathe & Wilson, "Large eigenvalue problems in dynamic analysis", J. Eng. Mech. Div. ASCE 98 (1972) ' +
  '1471–1485; Bathe, Finite Element Procedures, 2nd ed. (2014), §11.6. Lumped mass: Cook, Malkus, Plesha & Witt, Concepts ' +
  'and Applications of Finite Element Analysis, 4th ed. (Wiley, 2002), §11.3. Element: eight-node hexahedra with incompatible ' +
  'modes (Wilson, Taylor, Doherty & Ghaboussi 1973), as core-141'

/**
 * @typedef {StiffnessInput & { densityTonnePerMm3?: number }} ModalMaterialInput A table material
 *   (`core-136`, which gives the density too) or the figures themselves; `densityTonnePerMm3` overrides the table's.
 */

/**
 * @typedef {object} PointMassInput A mass carried by the body: a motor, a battery.
 * @property {ArrayLike<number>} nodes The nodes it sits on; it is spread over them by area.
 * @property {number} massG Its mass, g.
 * @property {string} [label] Named in a refusal.
 */

/**
 * @typedef {object} ModalProblem
 * @property {VoxelGrid} grid
 * @property {ModalMaterialInput} material
 * @property {SupportInput[]} [supports] None is a free body: answered, with its six rigid-body motions.
 * @property {PointMassInput[]} [pointMasses]
 * @property {number} [modeCount] Elastic modes wanted, default 6.
 */

/**
 * @typedef {object} ModalDetail
 * @property {'prepare' | 'factor' | 'iterate' | 'done'} phase
 * @property {number} [steps]
 * @property {number} [change] The largest relative change of a wanted eigenvalue in the last step.
 */

/**
 * @typedef {object} ModalOptions
 * @property {number} [tolerance] Each conjugate-gradient solve's relative residual, default 1e-10, or 1e-6 with the stiffness factored.
 * @property {number} [maxSteps] Subspace steps, default 200.
 * @property {number} [maxFactorBytes] The largest factored stiffness to hold, default 512 MiB; 0 never factors.
 * @property {Hex8Formulation} [formulation] Default `incompatible`.
 * @property {AbortSignal} [signal] Aborting it stops the solve, which then resolves cancelled.
 * @property {(fraction: number, detail: ModalDetail) => void} [onProgress] 0 … 1, never backwards.
 * @property {number} [sliceMs] How often a solve yields, default 100 ms.
 */

/**
 * @typedef {object} Mode
 * @property {number} number 1 for the lowest.
 * @property {number} frequencyHz
 * @property {number} angularFrequencyRadPerS ω = 2π·f.
 * @property {Float64Array} shape Three a node, scaled so the largest node displacement is 1; held degrees of freedom are 0.
 * @property {number} modalMassTonnes shapeᵀ·M·shape, t.
 * @property {number} peakNode The node that moves most.
 * @property {Vec3} peakAtMm Where it is.
 */

/**
 * @typedef {object} RigidBodyMode
 * @property {0} frequencyHz
 * @property {string} motion The motion it is mostly: `slide along x` … `turn about z`.
 * @property {Vec3} aboutMm The centre of mass of the piece it moves, which turns are about.
 * @property {Float64Array} shape Three a node, largest 1.
 */

/**
 * @typedef {object} ModalSolution
 * @property {true} ok
 * @property {string} solver
 * @property {string} method
 * @property {string} source
 * @property {{ id: string | null, name: string | null, modulusMpa: number, poissonRatio: number, densityTonnePerMm3: number }} material
 * @property {number} cellSizeMm
 * @property {number} elementCount
 * @property {number} nodeCount
 * @property {number} unknowns Free degrees of freedom.
 * @property {number} massG The body's mass and the point masses', g.
 * @property {{ modes: Mode[], rigidBodyModes: RigidBodyMode[], requested: number, converged: boolean, steps: number,
 *   solves: number, iterations: number }} result
 * @property {string[]} assumptions
 * @property {string[]} notChecked
 * @property {string[]} notes
 */

/** @typedef {{ ok: false, reason: string, cancelled?: true }} ModalRefusal */
/** @typedef {ModalSolution | ModalRefusal} ModalSolveResult */

/** @param {string} reason @returns {ModalRefusal} */
const refuse = (reason) => ({ ok: false, reason })

/** @returns {ModalRefusal} */
const cancelled = () => ({ ok: false, cancelled: true, reason: 'The solve was cancelled before it finished.' })

/** @param {number} tonnes */
const tonnesToGrams = (tonnes) => tonnes * 1e6

/** @param {number} v */
const round = (v) => Number(v.toPrecision(3))

/**
 * The lowest natural frequencies and mode shapes of a body on a voxel grid.
 *
 * @param {ModalProblem} problem
 * @param {ModalOptions} [options]
 * @returns {Promise<ModalSolveResult>} Never rejects for a bad problem: a refusal says why.
 */
export async function solveModal(problem, options = {}) {
  const { signal } = options
  let reached = 0
  const report = options.onProgress
  /** @type {(fraction: number, detail: ModalDetail) => void} */
  const onProgress = (fraction, detail) => {
    reached = Math.max(reached, Math.min(1, fraction))
    report?.(reached, detail)
  }
  if (signal?.aborted) return cancelled()
  const grid = problem?.grid
  if (!grid || !(grid.elementCount > 0)) return refuse('The body has no cells to analyse; cut it into cells first (voxelize).')

  const modeCount = problem.modeCount ?? DEFAULT_MODE_COUNT
  if (!(Number.isInteger(modeCount) && modeCount >= 1)) return refuse(`The number of modes must be a whole number from 1; got ${modeCount}.`)

  const material = resolveModalMaterial(problem.material)
  if (!material.ok) return material

  const held = new Uint8Array(grid.nodeCount * 3)
  const supports = Array.isArray(problem.supports) ? problem.supports : []
  for (let s = 0; s < supports.length; s++) {
    const support = supports[s]
    const name = support?.label ? `The support “${support.label}”` : `Support ${s + 1}`
    const bad = badNode(support?.nodes, grid.nodeCount)
    if (bad !== null) return refuse(`${name} ${bad}`)
    const fix = support.fix ?? AXES
    if (!Array.isArray(fix) || fix.length === 0 || fix.some((a) => !AXES.includes(a))) {
      return refuse(`${name} must hold some of the axes x, y and z; got ${JSON.stringify(fix)}.`)
    }
    for (let i = 0; i < support.nodes.length; i++) for (const axis of fix) held[3 * support.nodes[i] + AXES.indexOf(axis)] = 1
  }

  /** @type {string[]} */
  const notes = []
  const nodeMass = lumpedMassTonnes(grid, material.densityTonnePerMm3)
  let massTonnes = 0
  for (let n = 0; n < nodeMass.length; n++) massTonnes += nodeMass[n]
  const pointMasses = Array.isArray(problem.pointMasses) ? problem.pointMasses : []
  for (let p = 0; p < pointMasses.length; p++) {
    const point = pointMasses[p]
    const name = point?.label ? `The point mass “${point.label}”` : `Point mass ${p + 1}`
    if (!(typeof point?.massG === 'number' && Number.isFinite(point.massG) && point.massG > 0)) {
      return refuse(`${name} needs a mass, a positive number of grams; got ${point?.massG}.`)
    }
    if (point.nodes !== undefined && point.nodes !== null && point.nodes.length === 0) {
      return refuse(`${name} lands on no nodes: the face or point it was given found none on the cut body. Pick a face of the body, or a point on its surface.`)
    }
    const bad = badNode(point.nodes, grid.nodeCount)
    if (bad !== null) return refuse(`${name} ${bad}`)
    const spread = addPointMassTonnes(grid, point.nodes, gramsToTonnes(point.massG), nodeMass)
    massTonnes += gramsToTonnes(point.massG)
    if (!spread.byArea && point.nodes.length > 1) {
      notes.push(`${name} covers no whole cell face, so it was shared equally among its ${point.nodes.length} nodes.`)
    }
  }

  onProgress(0, { phase: 'prepare' })
  const ke = hex8Stiffness(grid.cellSizeMm, material.modulusMpa, material.poissonRatio, { formulation: options.formulation })
  const operator = assembleOperator(grid, ke, held)
  const n = operator.size
  if (n === 0) return refuse('Every node is held, so nothing is free to vibrate. Hold the body where it is really held (a clamp, a bolt), not everywhere.')

  /** The mass on each free degree of freedom. */
  const mass = new Float64Array(n)
  for (let dof = 0; dof < operator.equationOf.length; dof++) {
    const eq = operator.equationOf[dof]
    if (eq >= 0) mass[eq] = nodeMass[Math.floor(dof / 3)]
  }

  const rigid = rigidBodyMotions(grid, held, operator.equationOf, nodeMass, mass)
  const available = n - rigid.vectors.length
  const wanted = Math.min(modeCount, available)
  if (rigid.vectors.length > 0) {
    notes.push(
      supports.length === 0
        ? `There are no supports, so the body is free: its ${rigid.vectors.length} rigid-body motions are reported apart at 0 Hz, and the modes counted are the elastic ones.`
        : `The supports leave ${rigid.vectors.length} rigid-body motion${rigid.vectors.length === 1 ? '' : 's'} free (${rigid.motions.map((m) => m.motion).join(', ')}); ` +
            'they are reported apart at 0 Hz, and the modes counted are the elastic ones.',
    )
  }
  if (modeCount > available) {
    notes.push(
      `Asked for ${modeCount} modes; the model has only ${available} (${n} unknowns, less ${rigid.vectors.length} rigid-body motions), so all ${available} are given. Smaller cells give more.`,
    )
  }

  /** @type {Mode[]} */
  let modes = []
  let converged = true
  let steps = 0
  let solves = 0
  let iterations = 0
  let factored = false
  if (wanted > 0) {
    const diagonal = operator.diagonal()
    let scale = 0
    for (let i = 0; i < n; i++) scale = Math.max(scale, diagonal[i] / mass[i])
    const shift = SHIFT_FRACTION * scale
    for (let i = 0; i < n; i++) diagonal[i] += shift * mass[i]
    /** K + s·M, matrix-free. */
    const shifted = {
      size: n,
      /** @param {Float64Array} x @param {Float64Array} out */
      apply(x, out) {
        operator.apply(x, out)
        for (let i = 0; i < n; i++) out[i] += shift * mass[i] * x[i]
      },
      diagonal: () => Float64Array.from(diagonal),
    }
    // Every step solves against this one matrix, so factor it once where it fits in memory.
    const factor = await factorStiffness(grid, ke, operator, mass.map((m) => shift * m), {
      maxFactorBytes: options.maxFactorBytes ?? MAX_FACTOR_BYTES,
      signal,
      sliceMs: options.sliceMs,
      onProgress: (fraction) => onProgress(FACTOR_SHARE * fraction, { phase: 'factor' }),
    })
    if (!factor.ok && factor.reason === 'cancelled') return cancelled()
    factored = factor.ok
    const outcome = await subspaceIteration({
      operator,
      shifted,
      preconditioner: factor.ok ? factor.precondition : undefined,
      mass,
      rigid: rigid.vectors,
      wanted,
      shift,
      tolerance: options.tolerance ?? (factor.ok ? FACTORED_SOLVE_TOLERANCE : SOLVE_TOLERANCE),
      maxSteps: options.maxSteps ?? MAX_STEPS,
      signal,
      sliceMs: options.sliceMs,
      onProgress,
    })
    if (!outcome.ok) return outcome
    ;({ converged, steps, solves, iterations } = outcome)
    if (!converged) {
      notes.push(`The frequencies had not settled after ${steps} steps (the last moved by ${outcome.change.toExponential(1)}); they are upper bounds, and may be a little high.`)
    }
    modes = outcome.values.map((lambda, i) => {
      const omega = Math.sqrt(Math.max(0, lambda))
      const { shape, peak, peakNode } = nodeShape(grid, operator.equationOf, outcome.vectors[i])
      const at = nodePositionMm(grid, peakNode, new Float64Array(3))
      return {
        number: i + 1,
        frequencyHz: omega / (2 * Math.PI),
        angularFrequencyRadPerS: omega,
        shape,
        modalMassTonnes: 1 / (peak * peak),
        peakNode,
        peakAtMm: /** @type {Vec3} */ ([at[0], at[1], at[2]]),
      }
    })
  }

  /** @type {RigidBodyMode[]} */
  const rigidBodyModes = rigid.vectors.map((vector, i) => ({
    frequencyHz: /** @type {0} */ (0),
    motion: rigid.motions[i].motion,
    aboutMm: rigid.motions[i].aboutMm,
    shape: nodeShape(grid, operator.equationOf, vector).shape,
  }))
  onProgress(1, { phase: 'done', steps })

  return {
    ok: true,
    solver: 'voxel hex8 modal',
    method:
      'Eight-node hexahedra with incompatible modes on a voxel grid and a lumped mass; the lowest modes by subspace iteration, ' +
      `each step solved by matrix-free conjugate gradient preconditioned by ${factored ? 'the stiffness factored once (LDLᵀ)' : 'its diagonal (Jacobi)'}; ` +
      'rigid-body motions found from the supports and kept apart',
    source: SOURCE,
    material: {
      id: material.id,
      name: material.name,
      modulusMpa: material.modulusMpa,
      poissonRatio: material.poissonRatio,
      densityTonnePerMm3: material.densityTonnePerMm3,
    },
    cellSizeMm: grid.cellSizeMm,
    elementCount: grid.elementCount,
    nodeCount: grid.nodeCount,
    unknowns: n,
    massG: tonnesToGrams(massTonnes),
    result: { modes, rigidBodyModes, requested: modeCount, converged, steps, solves, iterations },
    assumptions: [
      ...material.assumptions,
      'Linear elastic, small vibrations about the unloaded shape; no damping.',
      'Isotropic: the in-plane modulus in every direction. A printed part is softer across its layers, so a mode that bends it across them is lower than this says.',
      'Supports hold their nodes rigidly; a flexible mount lowers every frequency.',
      'Lumped mass: each cell’s mass an eighth at each corner. A point mass is spread over its nodes by area, and its own rotary inertia is left out.',
    ],
    notChecked: [
      'Stair-steps: the body is cut into cubes, so a curved or sloping surface is stepped; the mass and the stiffness near it are a cell’s worth off.',
      'Stiffness across the layers: orthotropic stiffness is not modelled yet.',
      'Infill and walls: the cells are solid plastic, which overstates both the mass and the stiffness of a part printed with sparse infill.',
      'Pre-stress (a spinning or loaded part stiffens or softens), damping, and the response to a forcing: these are free-vibration frequencies only.',
      'Modes above those given: a forcing near a higher mode is not caught here. Ask for more modes to see them.',
    ],
    notes,
  }
}

/**
 * @param {ModalMaterialInput} input
 * @returns {{ ok: true, id: string | null, name: string | null, modulusMpa: number, poissonRatio: number, densityTonnePerMm3: number, assumptions: string[] } | ModalRefusal}
 */
function resolveModalMaterial(input) {
  const stiffness = resolveMaterial(input)
  if (!stiffness.ok) return stiffness
  const assumptions = [...stiffness.assumptions]
  let densityTonnePerMm3 = input.densityTonnePerMm3
  if (densityTonnePerMm3 === undefined && stiffness.id !== null) {
    const found = materialOf(stiffness.id)
    if (found.ok) {
      const d = found.material.densityGPerCm3
      densityTonnePerMm3 = gPerCm3ToTonnePerMm3(d.value)
      assumptions.push(`${stiffness.name}: ρ = ${d.value} g/cm³ (${densityTonnePerMm3} t/mm³), the table’s density (core-136; range ${d.min}–${d.max} g/cm³).`)
    }
  }
  if (!(typeof densityTonnePerMm3 === 'number' && Number.isFinite(densityTonnePerMm3) && densityTonnePerMm3 > 0)) {
    return refuse('The material needs a density in tonnes per mm³ (t/mm³: 1.24 g/cm³ is 1.24e-9 t/mm³), or a table material id.')
  }
  return { ...stiffness, densityTonnePerMm3, assumptions }
}

/**
 * @param {unknown} nodes
 * @param {number} nodeCount
 * @returns {string | null} The rest of a sentence about what is wrong, or `null`.
 */
function badNode(nodes, nodeCount) {
  const list = /** @type {ArrayLike<number>} */ (nodes)
  if (!list || typeof list !== 'object' || typeof list.length !== 'number') return 'needs a list of node numbers.'
  for (let i = 0; i < list.length; i++) {
    const v = list[i]
    if (!(Number.isInteger(v) && v >= 0 && v < nodeCount)) return `names node ${v}, which is not in the grid (0 … ${nodeCount - 1}).`
  }
  return null
}

/**
 * The rigid-body motions the supports leave free, mass-orthonormal over the free degrees of
 * freedom. Per piece (cells sharing a node), each held degree of freedom (node p, axis d) is a row
 * [e_d, (r / L) × e_d] of the six rigid motions, r = p − the piece's centre of mass and L its size;
 * the motions are the null space of the rows' 6 × 6 Gram matrix, and a motion c = (t, ω) moves
 * node p by t + ω × r.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} held 3 a node.
 * @param {Int32Array} equationOf
 * @param {Float64Array} nodeMass One a node, t.
 * @param {Float64Array} mass One a free degree of freedom, t.
 * @returns {{ vectors: Float64Array[], motions: { motion: string, aboutMm: Vec3 }[] }}
 */
function rigidBodyMotions(grid, held, equationOf, nodeMass, mass) {
  const pieces = nodePieces(grid)
  const count = pieces.count
  const centre = new Float64Array(count * 3)
  const pieceMass = new Float64Array(count)
  const lo = new Float64Array(count * 3).fill(Infinity)
  const hi = new Float64Array(count * 3).fill(-Infinity)
  const p = new Float64Array(3)
  for (let node = 0; node < grid.nodeCount; node++) {
    const piece = pieces.nodePiece[node]
    nodePositionMm(grid, node, p)
    pieceMass[piece] += nodeMass[node]
    for (let d = 0; d < 3; d++) {
      centre[3 * piece + d] += nodeMass[node] * p[d]
      lo[3 * piece + d] = Math.min(lo[3 * piece + d], p[d])
      hi[3 * piece + d] = Math.max(hi[3 * piece + d], p[d])
    }
  }
  const size = new Float64Array(count)
  for (let piece = 0; piece < count; piece++) {
    for (let d = 0; d < 3; d++) centre[3 * piece + d] /= pieceMass[piece]
    size[piece] = Math.max(grid.cellSizeMm, hi[3 * piece] - lo[3 * piece], hi[3 * piece + 1] - lo[3 * piece + 1], hi[3 * piece + 2] - lo[3 * piece + 2])
  }

  const gram = new Float64Array(count * 36)
  const row = new Float64Array(6)
  const r = new Float64Array(3)
  /** @param {number} node */
  const relative = (node) => {
    const piece = pieces.nodePiece[node]
    nodePositionMm(grid, node, p)
    for (let d = 0; d < 3; d++) r[d] = (p[d] - centre[3 * piece + d]) / size[piece]
  }
  for (let node = 0; node < grid.nodeCount; node++) {
    if (held[3 * node] === 0 && held[3 * node + 1] === 0 && held[3 * node + 2] === 0) continue
    relative(node)
    const g = pieces.nodePiece[node] * 36
    for (let d = 0; d < 3; d++) {
      if (held[3 * node + d] === 0) continue
      row.fill(0)
      row[d] = 1
      // r × e_d
      if (d === 0) { row[4] = r[2]; row[5] = -r[1] }
      else if (d === 1) { row[3] = -r[2]; row[5] = r[0] }
      else { row[3] = r[1]; row[4] = -r[0] }
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) gram[g + i * 6 + j] += row[i] * row[j]
    }
  }

  /** @type {Float64Array[]} */
  const vectors = []
  /** @type {{ motion: string, aboutMm: Vec3 }[]} */
  const motions = []
  for (let piece = 0; piece < count; piece++) {
    const { values, vectors: basis } = symmetricEigen(6, gram.slice(piece * 36, piece * 36 + 36))
    const largest = Math.max(0, ...values)
    for (let k = 0; k < 6; k++) {
      if (values[k] > 1e-9 * largest) continue
      const c = Array.from({ length: 6 }, (_, i) => basis[i * 6 + k])
      const v = new Float64Array(mass.length)
      for (const node of pieces.nodesOf(piece)) {
        relative(node)
        const u = [c[0] + c[4] * r[2] - c[5] * r[1], c[1] + c[5] * r[0] - c[3] * r[2], c[2] + c[3] * r[1] - c[4] * r[0]]
        for (let d = 0; d < 3; d++) {
          const eq = equationOf[3 * node + d]
          if (eq >= 0) v[eq] = u[d]
        }
      }
      let main = 0
      for (let i = 1; i < 6; i++) if (Math.abs(c[i]) > Math.abs(c[main])) main = i
      vectors.push(v)
      motions.push({ motion: MOTION_NAMES[main], aboutMm: [centre[3 * piece], centre[3 * piece + 1], centre[3 * piece + 2]] })
    }
  }
  const kept = massOrthonormalize(vectors, [], mass)
  return { vectors: kept.filter((_, i) => kept[i] !== null).map((v) => /** @type {Float64Array} */ (v)), motions: motions.filter((_, i) => kept[i] !== null) }
}

/**
 * The pieces of a grid whose cells share a node (an edge or a corner is enough).
 *
 * @param {VoxelGrid} grid
 * @returns {{ count: number, nodePiece: Int32Array, nodesOf: (piece: number) => Int32Array }}
 */
function nodePieces(grid) {
  const parent = new Int32Array(grid.nodeCount)
  for (let i = 0; i < parent.length; i++) parent[i] = i
  /** @param {number} a */
  const find = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]]
      a = parent[a]
    }
    return a
  }
  for (let e = 0; e < grid.elementCount; e++) {
    const first = find(grid.elementNodes[e * 8])
    for (let a = 1; a < 8; a++) {
      const other = find(grid.elementNodes[e * 8 + a])
      if (other !== first) parent[other] = first
    }
  }
  const pieceOfRoot = new Int32Array(grid.nodeCount).fill(-1)
  const nodePiece = new Int32Array(grid.nodeCount)
  let count = 0
  for (let node = 0; node < grid.nodeCount; node++) {
    const root = find(node)
    if (pieceOfRoot[root] < 0) pieceOfRoot[root] = count++
    nodePiece[node] = pieceOfRoot[root]
  }
  const start = new Int32Array(count + 1)
  for (let node = 0; node < grid.nodeCount; node++) start[nodePiece[node] + 1] += 1
  for (let piece = 0; piece < count; piece++) start[piece + 1] += start[piece]
  const order = new Int32Array(grid.nodeCount)
  const fill = start.slice(0, count)
  for (let node = 0; node < grid.nodeCount; node++) order[fill[nodePiece[node]]++] = node
  return { count, nodePiece, nodesOf: (piece) => order.subarray(start[piece], start[piece + 1]) }
}

/**
 * Make vectors mass-orthonormal to a fixed set and to each other, in place (modified Gram–Schmidt,
 * twice). A vector that collapses (it lay in the span of the others) comes back `null`.
 *
 * @param {Float64Array[]} vectors
 * @param {Float64Array[]} against Already mass-orthonormal.
 * @param {Float64Array} mass The diagonal mass.
 * @returns {(Float64Array | null)[]}
 */
function massOrthonormalize(vectors, against, mass) {
  /** @type {Float64Array[]} */
  const done = []
  /** @type {(Float64Array | null)[]} */
  const out = []
  for (const v of vectors) {
    const before = Math.sqrt(massDot(v, v, mass))
    for (let pass = 0; pass < 2; pass++) {
      for (const b of against) subtract(v, b, massDot(b, v, mass))
      for (const b of done) subtract(v, b, massDot(b, v, mass))
    }
    const norm = Math.sqrt(massDot(v, v, mass))
    if (!(norm > 1e-10 * before)) {
      out.push(null)
      continue
    }
    for (let i = 0; i < v.length; i++) v[i] /= norm
    done.push(v)
    out.push(v)
  }
  return out
}

/** @param {Float64Array} a @param {Float64Array} b @param {Float64Array} mass */
function massDot(a, b, mass) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += mass[i] * a[i] * b[i]
  return s
}

/** v ← v − c·b. @param {Float64Array} v @param {Float64Array} b @param {number} c */
function subtract(v, b, c) {
  for (let i = 0; i < v.length; i++) v[i] -= c * b[i]
}

/**
 * @typedef {object} SubspaceInput
 * @property {import('../linalg/dense.js').LinearOperator} operator K.
 * @property {import('../linalg/dense.js').LinearOperator} shifted K + s·M.
 * @property {(r: Float64Array, z: Float64Array) => void} [preconditioner] (K + s·M)⁻¹ from its factor; without one, Jacobi's.
 * @property {Float64Array} mass
 * @property {Float64Array[]} rigid Mass-orthonormal rigid-body motions, kept out of every vector.
 * @property {number} wanted p ≥ 1, no more than the unknowns less the rigid motions.
 * @property {number} shift
 * @property {number} tolerance
 * @property {number} maxSteps
 * @property {AbortSignal} [signal]
 * @property {number} [sliceMs]
 * @property {(fraction: number, detail: ModalDetail) => void} onProgress
 */

/**
 * Subspace iteration for the lowest `wanted` eigenpairs of K·φ = λ·M·φ.
 *
 * @param {SubspaceInput} input
 * @returns {Promise<{ ok: true, values: number[], vectors: Float64Array[], converged: boolean, change: number, steps: number,
 *   solves: number, iterations: number } | ModalRefusal>}
 */
async function subspaceIteration({ operator, shifted, preconditioner, mass, rigid, wanted, shift, tolerance, maxSteps, signal, sliceMs, onProgress }) {
  const n = operator.size
  const space = n - rigid.length
  const q = Math.min(Math.max(2 * wanted, wanted + 4), space)

  // Start vectors: a fixed pseudo-random fill, so a solve is repeatable.
  let seed = 0x2545f491
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  /** @type {Float64Array[]} */
  let x = []
  while (x.length < q) {
    const fresh = Array.from({ length: q - x.length }, () => Float64Array.from({ length: n }, random))
    const kept = massOrthonormalize(fresh, [...rigid, ...x], mass)
    for (const v of kept) if (v !== null) x.push(v)
  }

  /** Where the steps' share of the progress starts. */
  const start = preconditioner === undefined ? 0.05 : FACTOR_SHARE
  const rhs = new Float64Array(n)
  const product = new Float64Array(n)
  const x0 = new Float64Array(n)
  /** @type {number[] | null} */
  let previous = null
  let firstChange = Number.NaN
  let change = Number.POSITIVE_INFINITY
  let solves = 0
  let iterations = 0
  let steps = 0
  /** @type {number[]} */
  let values = []
  for (; steps < maxSteps; ) {
    /** @type {Float64Array[]} */
    const y = []
    for (let j = 0; j < q; j++) {
      for (let i = 0; i < n; i++) rhs[i] = mass[i] * x[j][i]
      let guess
      if (previous !== null) {
        const scale = 1 / (previous[j] + shift)
        for (let i = 0; i < n; i++) x0[i] = scale * x[j][i]
        guess = x0
      }
      const solved = await solvePcg(shifted, rhs, {
        tolerance,
        x0: guess,
        preconditioner,
        maxIterations: preconditioner === undefined ? undefined : FACTORED_MAX_ITERATIONS,
        signal,
        sliceMs,
      })
      if (solved.reason === 'cancelled') return cancelled()
      solves += 1
      iterations += solved.iterations
      if (!solved.converged) {
        return refuse(
          solved.reason === 'not-positive-definite' || solved.reason === 'not-finite'
            ? 'The stiffness is not positive-definite even shifted; check the material and the supports.'
            : `A solve did not converge in ${solved.iterations} iterations (relative residual ${solved.relativeResidual.toExponential(1)}). ` +
                'A very slender part converges slowly; use larger cells.',
        )
      }
      y.push(solved.x)
    }
    steps += 1
    // Keep the rigid motions out, and make Y mass-orthonormal so the Ritz problem is a standard one.
    const basis = massOrthonormalize(y, rigid, mass)
    /** @type {Float64Array[]} */
    const kept = []
    for (const v of basis) if (v !== null) kept.push(v)
    while (kept.length < q) {
      const extra = massOrthonormalize([Float64Array.from({ length: n }, random)], [...rigid, ...kept], mass)[0]
      if (extra !== null) kept.push(extra)
    }
    const reduced = new Float64Array(q * q)
    for (let j = 0; j < q; j++) {
      operator.apply(kept[j], product)
      for (let i = 0; i <= j; i++) {
        let s = 0
        for (let t = 0; t < n; t++) s += kept[i][t] * product[t]
        reduced[i * q + j] = s
        reduced[j * q + i] = s
      }
    }
    const eigen = symmetricEigen(q, reduced)
    values = Array.from(eigen.values)
    x = []
    for (let j = 0; j < q; j++) {
      const v = new Float64Array(n)
      for (let i = 0; i < q; i++) {
        const c = eigen.vectors[i * q + j]
        if (c !== 0) for (let t = 0; t < n; t++) v[t] += c * kept[i][t]
      }
      x.push(v)
    }

    if (previous !== null) {
      change = 0
      for (let j = 0; j < wanted; j++) change = Math.max(change, Math.abs(values[j] - previous[j]) / Math.max(Math.abs(values[j]), shift))
      if (Number.isNaN(firstChange)) firstChange = Math.max(change, EIGEN_TOLERANCE * 10)
      const fraction = change <= EIGEN_TOLERANCE ? 1 : Math.log(firstChange / change) / Math.log(firstChange / EIGEN_TOLERANCE)
      onProgress(start + (0.95 - start) * Math.max(0, Math.min(1, fraction)), { phase: 'iterate', steps, change })
    } else {
      onProgress(start, { phase: 'iterate', steps })
    }
    previous = values
    if (change <= EIGEN_TOLERANCE) break
    if (signal?.aborted) return cancelled()
  }
  return {
    ok: true,
    values: values.slice(0, wanted),
    vectors: x.slice(0, wanted),
    converged: change <= EIGEN_TOLERANCE,
    change,
    steps,
    solves,
    iterations,
  }
}

/**
 * The eigenvalues and eigenvectors of a small symmetric matrix by Jacobi's rotation method, sorted
 * ascending (Golub & Van Loan, Matrix Computations, 4th ed. (2013), §8.5).
 *
 * @param {number} n
 * @param {Float64Array} a n·n, row-major, symmetric; overwritten.
 * @returns {{ values: Float64Array, vectors: Float64Array }} `vectors[i·n + k]` is component i of eigenvector k.
 */
function symmetricEigen(n, a) {
  const v = new Float64Array(n * n)
  for (let i = 0; i < n; i++) v[i * n + i] = 1
  let total = 0
  for (let i = 0; i < n * n; i++) total += a[i] * a[i]
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i * n + j] * a[i * n + j]
    if (off <= 1e-32 * total) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q]
        if (apq === 0) continue
        const theta = (a[q * n + q] - a[p * n + p]) / (2 * apq)
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k * n + p]
          const akq = a[k * n + q]
          a[k * n + p] = c * akp - s * akq
          a[k * n + q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p * n + k]
          const aqk = a[q * n + k]
          a[p * n + k] = c * apk - s * aqk
          a[q * n + k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k * n + p]
          const vkq = v[k * n + q]
          v[k * n + p] = c * vkp - s * vkq
          v[k * n + q] = s * vkp + c * vkq
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i * n + i] - a[j * n + j])
  const values = new Float64Array(n)
  const vectors = new Float64Array(n * n)
  order.forEach((from, to) => {
    values[to] = a[from * n + from]
    for (let i = 0; i < n; i++) vectors[i * n + to] = v[i * n + from]
  })
  return { values, vectors }
}

/**
 * A free-degree-of-freedom vector as three a node, scaled so the largest node displacement is 1
 * and that node's largest component is positive.
 *
 * @param {VoxelGrid} grid
 * @param {Int32Array} equationOf
 * @param {Float64Array} vector
 * @returns {{ shape: Float64Array, peak: number, peakNode: number }} `peak` is the scale divided by.
 */
function nodeShape(grid, equationOf, vector) {
  const shape = new Float64Array(grid.nodeCount * 3)
  for (let dof = 0; dof < shape.length; dof++) {
    const eq = equationOf[dof]
    if (eq >= 0) shape[dof] = vector[eq]
  }
  let peak = 0
  let peakNode = 0
  for (let node = 0; node < grid.nodeCount; node++) {
    const m = Math.hypot(shape[3 * node], shape[3 * node + 1], shape[3 * node + 2])
    if (m > peak) {
      peak = m
      peakNode = node
    }
  }
  if (peak === 0) return { shape, peak: 1, peakNode }
  let main = 3 * peakNode
  for (let d = 1; d < 3; d++) if (Math.abs(shape[3 * peakNode + d]) > Math.abs(shape[main])) main = 3 * peakNode + d
  const scale = (shape[main] < 0 ? -1 : 1) / peak
  for (let i = 0; i < shape.length; i++) shape[i] *= scale
  return { shape, peak, peakNode }
}

/**
 * @typedef {object} ModalBlockInput A rectangular block as plain data: how the validation corpus
 *   describes a reference case.
 * @property {Vec3} sizeMm The block spans 0 … sizeMm on each axis.
 * @property {number} cellSizeMm Must divide every side.
 * @property {{ centreMm: [number, number], diameterMm: number }[]} [holes] Round holes through z.
 * @property {ModalMaterialInput} material
 * @property {{ face: BlockFace, fix?: ('x' | 'y' | 'z')[] }[]} [supports]
 * @property {{ face: BlockFace, massG: number }[]} [pointMasses]
 * @property {number} [modeCount]
 * @property {Hex8Formulation} [formulation]
 */

/**
 * @typedef {ModalSolution & { grid: VoxelGrid, result: ModalSolution['result'] & {
 *   faces: Record<BlockFace, { nodes: Int32Array }> } }} ModalBlockSolution
 */

/**
 * Solve a rectangular block held and weighted on whole faces: {@link solveModal} on a grid built by
 * `./solveStatic.js`'s `blockGrid`, plus the nodes of each of its six faces (to read a tip's motion).
 *
 * @param {ModalBlockInput} input
 * @param {ModalOptions} [options] `formulation` may also be given in `input`.
 * @returns {Promise<ModalBlockSolution | ModalRefusal>}
 */
export async function solveModalBlock(input, options = {}) {
  const block = blockGrid(input)
  if (!block.ok) return block
  const { grid, nodesOf } = block
  /** @param {string} face */
  const unknownFace = (face) => refuse(`No block face named ${face}; the faces are ${BLOCK_FACES.join(', ')}.`)
  /** @type {SupportInput[]} */
  const supports = []
  for (const s of input.supports ?? []) {
    const nodes = nodesOf(s.face)
    if (nodes === null) return unknownFace(s.face)
    supports.push({ nodes, fix: s.fix, label: s.face })
  }
  /** @type {PointMassInput[]} */
  const pointMasses = []
  for (const m of input.pointMasses ?? []) {
    const nodes = nodesOf(m.face)
    if (nodes === null) return unknownFace(m.face)
    pointMasses.push({ nodes, massG: m.massG, label: m.face })
  }
  const solution = await solveModal(
    { grid, material: input.material, supports, pointMasses, modeCount: input.modeCount },
    { formulation: input.formulation, ...options },
  )
  if (!solution.ok) return solution
  const faces = /** @type {Record<BlockFace, { nodes: Int32Array }>} */ ({})
  for (const face of BLOCK_FACES) faces[face] = { nodes: /** @type {Int32Array} */ (nodesOf(face)) }
  return { ...solution, grid, result: { ...solution.result, faces } }
}
