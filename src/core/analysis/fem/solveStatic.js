// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Linear static stress analysis of a whole body on a voxel mesh (`TODO/FIND-core-141`,
 * `docs/decisions/3d-print-analysis.md`, Phase 2): for a shape no hand formula fits, how it deforms
 * and where the stress peaks under a load, as fields that can be drawn on the part.
 *
 * In: a {@link VoxelGrid} (`mesh/voxelize.js` cuts one from a body), a material, supports and loads,
 * each on a set of the grid's nodes (`surfaceNodesOnFace` and `surfaceNodesNearPoint` find them from a
 * picked face or point). Out: the displacement of every node, the stress tensor, von Mises, the
 * largest principal stress and the stress across the print layers in every cell (`./stress.js`), each peak with its place, the
 * reaction, and the across-layer stress judged against `core-136`'s allowable when the material is
 * one of its table's.
 *
 * ## How
 *
 * Eight-node hexahedra with incompatible modes (`./hex8.js`; isotropic, the in-plane modulus),
 * one shared element stiffness, a matrix-free operator with the held degrees of freedom eliminated
 * (`./assemble.js`), and conjugate gradient (`linalg/pcg.js`) preconditioned by multigrid (`./multigrid.js`,
 * `TODO/perf-013`), or by the diagonal (Jacobi) when that cannot be set up or gets nowhere. Isotropy is the
 * first step: a printed part is stiffer along its beads than across them, and an orthotropic
 * stiffness is the second step, behind this same interface.
 *
 * ## Supports
 *
 * A support holds its nodes' displacement at zero, along all three axes (the default, a clamp) or
 * the ones it names (a roller, a symmetry plane). Before solving, every face-connected piece of the
 * grid (`islandsOf`) must have its six rigid-body motions stopped: the support rows' 6 × 6 Gram
 * matrix in (translation, rotation) must be positive-definite. A piece that is not held is refused
 * with the motion it is free to make, and where it is, rather than handed to a solver that would
 * wander (a singular system) or answer with a number that means nothing.
 *
 * ## Loads
 *
 * A load is a total force on a set of nodes, spread by area (`distributeForce`). A load that lands
 * on no nodes is refused, naming it. A zero load is answered: zero displacement and stress, said so.
 *
 * ## Off the main thread
 *
 * The solve is `async`: with a signal it yields to the event loop every `sliceMs`, so a worker hears
 * a cancel, and it reports progress. `../analysis.worker.js` runs it in a worker and
 * `../analysisClient.js` drives that worker; under Node (the MCP server) it is called directly. The
 * results are plain `Float64Array`s over buffers of their own: {@link staticSolutionTransferables}
 * lists them for `postMessage`, and they must never sit in a reactive store.
 *
 * Out of scope: contact, plasticity, large deflection, body forces. Units N, mm, MPa; Z up.
 * Framework-free and DOM-free (`CLAUDE.md`, Project Structure).
 *
 * @module core/analysis/fem/solveStatic
 */

import { solvePcg } from '../linalg/pcg.js'
import { materialOf, printedAllowables } from '../materials.js'
import { cellCentreMm, createVoxelGrid, islandsOf, nodePositionMm } from '../mesh/grid.js'
import { assembleOperator, distributeForce, reactionOf } from './assemble.js'
import { hex8Stiffness } from './hex8.js'
import { createMultigrid } from './multigrid.js'
import { elementStresses } from './stress.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../materialData.js').Figure} Figure */
/** @typedef {import('./hex8.js').Hex8Formulation} Hex8Formulation */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {'x' | 'y' | 'z'} Axis */

/** The relative residual a solve stops at: 1e-8, as `core-139` measured. */
export const DEFAULT_TOLERANCE = 1e-8

/** What multigrid may take: tens are usual, so more means it is getting nowhere and Jacobi has the rest. */
const MULTIGRID_MAX_ITERATIONS = 300

/** Poisson's ratio taken when none is given: the material table has none (PLA and PETG are about 0.35). */
const DEFAULT_POISSON_RATIO = 0.35

const AXES = /** @type {const} */ (['x', 'y', 'z'])

const SOURCE =
  'Eight-node hexahedra with incompatible modes: Wilson, Taylor, Doherty & Ghaboussi, "Incompatible displacement models", ' +
  'in Numerical and Computer Methods in Structural Mechanics (Academic Press, 1973); Taylor, Beresford & Wilson, ' +
  '"A non-conforming element for stress analysis", Int. J. Numer. Meth. Eng. 10 (1976) 1211–1219. Conjugate gradient: ' +
  'Saad, Iterative Methods for Sparse Linear Systems, 2nd ed. (SIAM, 2003), §9.2. Multigrid: Briggs, Henson & McCormick, ' +
  'A Multigrid Tutorial, 2nd ed. (SIAM, 2000)'

/**
 * @typedef {object} MaterialInput Either a table material (`core-136`) or the figures themselves.
 * @property {string} [id] A material id (`knownMaterials()`): its in-plane modulus, and the
 *   across-layer allowable to judge against.
 * @property {number} [modulusMpa] E, MPa; overrides the table's.
 * @property {number} [poissonRatio] ν; default 0.35, said so in the assumptions.
 */

/**
 * @typedef {object} SupportInput
 * @property {ArrayLike<number>} nodes Node numbers of the grid.
 * @property {Axis[]} [fix] The axes held, default all three.
 * @property {string} [label] Named in a refusal.
 */

/**
 * @typedef {object} LoadInput
 * @property {ArrayLike<number>} nodes Node numbers of the grid.
 * @property {Vec3} forceN The total force on them, N.
 * @property {Vec3} [throughMm] A point the force acts through (`distributeForce`). Default the middle of the area.
 * @property {string} [label] Named in a refusal.
 */

/**
 * @typedef {object} StaticProblem
 * @property {VoxelGrid} grid
 * @property {MaterialInput} material
 * @property {SupportInput[]} supports
 * @property {LoadInput[]} loads
 * @property {Vec3} [buildDirection] The printer's +Z in the body's frame, default [0, 0, 1].
 */

/**
 * @typedef {object} SolveDetail
 * @property {'prepare' | 'solve' | 'stress' | 'done'} phase
 * @property {number} [iterations]
 * @property {number} [relativeResidual]
 */

/**
 * @typedef {object} StaticOptions
 * @property {number} [tolerance] Relative residual, default {@link DEFAULT_TOLERANCE}.
 * @property {number} [maxIterations] Default `linalg/pcg.js`'s.
 * @property {'multigrid' | 'jacobi'} [preconditioner] Default `multigrid`, which goes on with `jacobi` when it has to.
 * @property {Hex8Formulation} [formulation] Default `incompatible`.
 * @property {AbortSignal} [signal] Aborting it stops the solve, which then resolves cancelled.
 * @property {(fraction: number, detail: SolveDetail) => void} [onProgress] 0 … 1, never backwards.
 * @property {number} [sliceMs] How often the solve reports and yields, default 100 ms.
 */

/**
 * @typedef {object} CellPeak
 * @property {number} valueMpa
 * @property {number} element The cell (element number), −1 when the field is zero everywhere.
 * @property {Vec3 | null} atMm Its centre, `null` when the field is zero everywhere.
 */

/**
 * @typedef {object} LayerCheck The across-layer stress against `core-136`'s across-layer allowable.
 * @property {Figure} allowableMpa Short-term strength straight across the layers, no safety factor.
 * @property {number} peakMpa The largest σ_nn (tension), MPa.
 * @property {number | null} margin allowable / peak; `null` when no cell pulls its layers apart.
 */

/**
 * @typedef {object} StaticResult
 * @property {Float64Array} displacementMm Three a node.
 * @property {Float64Array} stressMpa Six a cell, Voigt order xx, yy, zz, xy, yz, zx.
 * @property {Float64Array} vonMisesMpa One a cell.
 * @property {Float64Array} maxPrincipalMpa One a cell: the largest principal stress.
 * @property {Float64Array} layerNormalMpa One a cell: the stress straight across the layers, tension positive.
 * @property {Float64Array} layerShearMpa One a cell: the shear on the layer plane.
 * @property {{ vonMises: CellPeak, maxPrincipal: CellPeak, layerNormal: CellPeak, layerShear: CellPeak,
 *   displacement: { valueMm: number, node: number, atMm: Vec3 | null } }} peak
 * @property {Vec3} appliedN The loads' sum.
 * @property {Vec3} reactionN The supports' sum, from the solved displacement: −appliedN in equilibrium.
 * @property {LayerCheck | null} layerCheck When the material is a table material.
 * @property {number} iterations
 * @property {number} relativeResidual
 */

/**
 * @typedef {object} StaticSolution
 * @property {true} ok
 * @property {string} solver
 * @property {string} method
 * @property {string} source
 * @property {{ id: string | null, name: string | null, modulusMpa: number, poissonRatio: number }} material
 * @property {Vec3} buildDirection
 * @property {number} cellSizeMm
 * @property {number} elementCount
 * @property {number} nodeCount
 * @property {number} unknowns
 * @property {StaticResult} result
 * @property {string[]} assumptions
 * @property {string[]} notChecked
 * @property {string[]} notes
 */

/** @typedef {{ ok: false, reason: string, cancelled?: true }} StaticRefusal */
/** @typedef {StaticSolution | StaticRefusal} StaticSolveResult */

/** @param {string} reason @returns {StaticRefusal} */
const refuse = (reason) => ({ ok: false, reason })

/** @param {unknown} v @returns {v is Vec3} */
const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((c) => typeof c === 'number' && Number.isFinite(c))

/** @param {number} v */
const round = (v) => Number(v.toPrecision(3))

/** @param {ArrayLike<number>} p */
const formatPoint = (p) => `(${round(p[0])}, ${round(p[1])}, ${round(p[2])}) mm`

/**
 * Solve a linear static problem on a voxel grid.
 *
 * @param {StaticProblem} problem
 * @param {StaticOptions} [options]
 * @returns {Promise<StaticSolveResult>} Never rejects for a bad problem: a refusal says why.
 */
export async function solveStatic(problem, options = {}) {
  const { signal } = options
  // The residual of conjugate gradient is not monotone; the fraction reported is.
  let reached = 0
  const report = options.onProgress
  /** @type {StaticOptions['onProgress']} */
  const onProgress =
    report === undefined
      ? undefined
      : (fraction, detail) => {
          reached = Math.max(reached, fraction)
          report(reached, detail)
        }
  if (signal?.aborted) return cancelled()
  const grid = problem?.grid
  if (!grid || !(grid.elementCount > 0)) return refuse('The body has no cells to analyse; cut it into cells first (voxelize).')

  const material = resolveMaterial(problem.material)
  if (!material.ok) return material
  const buildDirection = problem.buildDirection ?? /** @type {Vec3} */ ([0, 0, 1])
  if (!isVec3(buildDirection) || Math.hypot(...buildDirection) === 0) {
    return refuse('The build direction needs three finite numbers, not all zero: the printer’s +Z in the body’s frame.')
  }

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
    for (let i = 0; i < support.nodes.length; i++) {
      for (const axis of fix) held[3 * support.nodes[i] + AXES.indexOf(axis)] = 1
    }
  }

  const force = new Float64Array(grid.nodeCount * 3)
  const appliedN = /** @type {Vec3} */ ([0, 0, 0])
  const loads = Array.isArray(problem.loads) ? problem.loads : []
  /** @type {string[]} */
  const notes = []
  for (let l = 0; l < loads.length; l++) {
    const load = loads[l]
    const name = load?.label ? `The load “${load.label}”` : `Load ${l + 1}`
    if (!isVec3(load?.forceN)) return refuse(`${name} needs a force of three finite numbers, N.`)
    if (load.nodes !== undefined && load.nodes !== null && load.nodes.length === 0) {
      return refuse(`${name} lands on no surface nodes: the face or point it was given found none on the cut body. Pick a face of the body, or a point on its surface.`)
    }
    const bad = badNode(load.nodes, grid.nodeCount)
    if (bad !== null) return refuse(`${name} ${bad}`)
    const spread = distributeForce(grid, load.nodes, load.forceN, force, load.throughMm)
    if (!spread.byArea && load.nodes.length > 1) {
      notes.push(`${name} covers no whole cell face, so it was shared equally among its ${load.nodes.length} nodes.`)
    }
    for (let d = 0; d < 3; d++) appliedN[d] += load.forceN[d]
  }

  const free = freeMotion(grid, held)
  if (free !== null) return refuse(free)

  onProgress?.(0, { phase: 'prepare' })
  const ke = hex8Stiffness(grid.cellSizeMm, material.modulusMpa, material.poissonRatio, { formulation: options.formulation })
  const operator = assembleOperator(grid, ke, held)
  const b = new Float64Array(operator.size)
  for (let dof = 0; dof < force.length; dof++) {
    const eq = operator.equationOf[dof]
    if (eq >= 0) b[eq] = force[dof]
  }
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE
  /** @param {Partial<import('../linalg/pcg.js').PcgOptions>} more */
  const iterate = (more) =>
    solvePcg(operator, b, {
      tolerance,
      maxIterations: options.maxIterations,
      signal,
      sliceMs: options.sliceMs,
      onProgress: (fraction, progress) =>
        onProgress?.(0.05 + 0.9 * fraction, { phase: 'solve', iterations: progress.iterations, relativeResidual: progress.relativeResidual }),
      ...more,
    })
  const wanted = options.preconditioner ?? 'multigrid'
  const multigrid = wanted === 'multigrid' ? await createMultigrid(grid, ke, operator, { signal, sliceMs: options.sliceMs }) : null
  if (multigrid?.ok === false && multigrid.reason === 'cancelled') return cancelled()
  const cap = options.maxIterations ?? Infinity
  let solved = multigrid?.ok ? await iterate({ preconditioner: multigrid.precondition, maxIterations: Math.min(cap, MULTIGRID_MAX_ITERATIONS) }) : null
  const byMultigrid = solved !== null && (solved.converged || solved.reason === 'cancelled' || solved.iterations >= cap)
  if (solved === null || !byMultigrid) {
    // From where it got to, if it got anywhere.
    const spent = solved?.iterations ?? 0
    const x0 = solved?.reason === 'iteration-cap' && solved.relativeResidual < 1 ? solved.x : undefined
    solved = await iterate({ x0, ...(options.maxIterations === undefined ? {} : { maxIterations: cap - spent }) })
    solved.iterations += spent
  }
  if (solved.reason === 'cancelled') return cancelled()
  if (!solved.converged) return refuse(notConverged(solved))
  if (solved.reason === 'zero-rhs') notes.push('There is no load (every force is zero), so the displacement and the stress are zero everywhere.')

  onProgress?.(0.96, { phase: 'stress' })
  const displacementMm = new Float64Array(grid.nodeCount * 3)
  for (let dof = 0; dof < displacementMm.length; dof++) {
    const eq = operator.equationOf[dof]
    if (eq >= 0) displacementMm[dof] = solved.x[eq]
  }
  const stresses = elementStresses(grid, displacementMm, material, buildDirection)
  const peak = {
    vonMises: cellPeak(grid, stresses.vonMisesMpa),
    maxPrincipal: cellPeak(grid, stresses.maxPrincipalMpa),
    layerNormal: cellPeak(grid, stresses.layerNormalMpa),
    layerShear: cellPeak(grid, stresses.layerShearMpa),
    displacement: displacementPeak(grid, displacementMm),
  }
  const layerCheck = material.id === null ? null : acrossLayerCheck(material.id, buildDirection, peak.layerNormal.valueMpa)
  const reactionN = reactionOf(grid, ke, held, displacementMm)
  onProgress?.(1, { phase: 'done', iterations: solved.iterations, relativeResidual: solved.relativeResidual })

  return {
    ok: true,
    solver: 'voxel hex8 linear static',
    method:
      'Eight-node hexahedra with incompatible modes on a voxel grid, one shared element stiffness, matrix-free ' +
      `conjugate gradient preconditioned by ${byMultigrid ? 'multigrid' : 'its diagonal (Jacobi)'}; stress at each cell centre`,
    source: SOURCE,
    material: { id: material.id, name: material.name, modulusMpa: material.modulusMpa, poissonRatio: material.poissonRatio },
    buildDirection: [buildDirection[0], buildDirection[1], buildDirection[2]],
    cellSizeMm: grid.cellSizeMm,
    elementCount: grid.elementCount,
    nodeCount: grid.nodeCount,
    unknowns: operator.size,
    result: {
      displacementMm,
      ...stresses,
      peak,
      appliedN,
      reactionN,
      layerCheck,
      iterations: solved.iterations,
      relativeResidual: solved.relativeResidual,
    },
    assumptions: [
      ...material.assumptions,
      'Linear elastic and small deflection: stress is proportional to load, and the shape does not change under it.',
      'Isotropic: the in-plane modulus in every direction. A printed part is softer across its layers (core-136, across-layer modulus factor).',
      'Supports hold their nodes rigidly; a load is a total force spread over its nodes by area.',
      `Solved to a relative residual of ${tolerance} (reached ${solved.relativeResidual.toExponential(1)} in ${solved.iterations} iterations).`,
    ],
    notChecked: [
      'The peak beside a support: a fully held face makes a stress that grows without bound at its edge, so the peak there rises as the cells get smaller. Read the stress a cell or two away from a clamp, or hold a part the way it is really held.',
      'Stress is read at each cell’s centre, half a cell inside the surface, so the surface stress of a bent part is understated by about one cell over its depth.',
      'Stair-steps: the body is cut into cubes, so a curved or sloping surface is stepped, and the stress at a step’s corner is overstated (a re-entrant corner) or understated (a cell centre sits half a cell inside the surface). Cells fitted to the boundary are core-148’s.',
      'Stiffness across the layers: orthotropic stiffness is not modelled yet, so a part loaded across its layers is softer than this says.',
      'Shear between layers is reported (layerShearMpa) but not judged: the material table has no interlayer shear strength.',
      'Contact, plasticity, large deflection, buckling, creep, fatigue and temperature.',
      'Infill and walls: the cells are solid plastic.',
    ],
    notes,
  }
}

/**
 * A material's modulus and Poisson's ratio from a table id or the figures given, with the
 * assumptions taken (`./solveModal.js` resolves its stiffness the same way).
 *
 * @param {MaterialInput} input
 * @returns {{ ok: true, id: string | null, name: string | null, modulusMpa: number, poissonRatio: number, assumptions: string[] } | StaticRefusal}
 */
export function resolveMaterial(input) {
  if (!input || typeof input !== 'object') return refuse('A material is needed: a table material id, or its modulus (MPa) and Poisson’s ratio.')
  /** @type {string[]} */
  const assumptions = []
  let id = null
  let name = null
  let modulusMpa = input.modulusMpa
  if (input.id !== undefined) {
    const found = materialOf(input.id)
    if (!found.ok) return refuse(found.reason)
    id = found.material.id
    name = found.material.name
    if (modulusMpa === undefined) {
      modulusMpa = found.material.modulusMpa.value
      assumptions.push(`${name}: E = ${modulusMpa} MPa, the in-plane printed modulus (core-136; range ${found.material.modulusMpa.min}–${found.material.modulusMpa.max} MPa).`)
    }
  }
  if (!(typeof modulusMpa === 'number' && Number.isFinite(modulusMpa) && modulusMpa > 0)) {
    return refuse('The material needs a modulus: a positive number of MPa, or a table material id.')
  }
  let poissonRatio = input.poissonRatio
  if (poissonRatio === undefined) {
    poissonRatio = DEFAULT_POISSON_RATIO
    assumptions.push(`Poisson’s ratio ${DEFAULT_POISSON_RATIO}, typical of PLA and PETG (the material table has none).`)
  }
  if (!(typeof poissonRatio === 'number' && poissonRatio > -1 && poissonRatio < 0.5)) {
    return refuse(`Poisson’s ratio must lie between −1 and 0.5; got ${poissonRatio}.`)
  }
  return { ok: true, id, name, modulusMpa, poissonRatio, assumptions }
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
    const n = list[i]
    if (!(Number.isInteger(n) && n >= 0 && n < nodeCount)) return `names node ${n}, which is not in the grid (0 … ${nodeCount - 1}).`
  }
  return null
}

const MOTION_NAMES = ['slide along x', 'slide along y', 'slide along z', 'turn about x', 'turn about y', 'turn about z']

/**
 * Whether the supports stop every rigid-body motion of every face-connected piece; if not, the
 * sentence that says which piece is free and how.
 *
 * Per piece, each held degree of freedom (node p, axis d) is a row [e_d, (r / L) × e_d] of the
 * rigid motions it blocks (r = p − the piece's centre, L its size, so the rows are of one scale).
 * The piece is held when the rows' 6 × 6 Gram matrix is positive-definite; a Cholesky pivot that
 * collapses names the first motion, in the order of {@link MOTION_NAMES}, left free.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} held
 * @returns {string | null}
 */
function freeMotion(grid, held) {
  const islands = islandsOf(grid)
  const count = islands.count
  const centre = new Float64Array(count * 3)
  const lo = new Float64Array(count * 3).fill(Infinity)
  const hi = new Float64Array(count * 3).fill(-Infinity)
  const at = new Float64Array(3)
  for (let e = 0; e < grid.elementCount; e++) {
    const island = islands.elementIsland[e]
    cellCentreMm(grid, grid.elementCell[e], at)
    for (let d = 0; d < 3; d++) {
      centre[3 * island + d] += at[d] / islands.sizes[island]
      lo[3 * island + d] = Math.min(lo[3 * island + d], at[d])
      hi[3 * island + d] = Math.max(hi[3 * island + d], at[d])
    }
  }
  const gram = new Float64Array(count * 36)
  const row = new Float64Array(6)
  const p = new Float64Array(3)
  let anyHeld = false
  for (let e = 0; e < grid.elementCount; e++) {
    const island = islands.elementIsland[e]
    const size = Math.max(grid.cellSizeMm, hi[3 * island] - lo[3 * island], hi[3 * island + 1] - lo[3 * island + 1], hi[3 * island + 2] - lo[3 * island + 2])
    for (let a = 0; a < 8; a++) {
      const node = grid.elementNodes[e * 8 + a]
      if (held[3 * node] === 0 && held[3 * node + 1] === 0 && held[3 * node + 2] === 0) continue
      anyHeld = true
      nodePositionMm(grid, node, p)
      const rx = (p[0] - centre[3 * island]) / size
      const ry = (p[1] - centre[3 * island + 1]) / size
      const rz = (p[2] - centre[3 * island + 2]) / size
      for (let d = 0; d < 3; d++) {
        if (held[3 * node + d] === 0) continue
        row.fill(0)
        row[d] = 1
        // r × e_d
        if (d === 0) { row[4] = rz; row[5] = -ry }
        else if (d === 1) { row[3] = -rz; row[5] = rx }
        else { row[3] = ry; row[4] = -rx }
        const g = island * 36
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) gram[g + i * 6 + j] += row[i] * row[j]
      }
    }
  }
  if (!anyHeld) {
    return 'There are no supports, so nothing is held: the body would move as a rigid body under any load. Hold at least one face (a clamp, a wall, a bolt).'
  }
  for (let island = 0; island < count; island++) {
    const motion = firstFreeMotion(gram, island * 36)
    if (motion < 0) continue
    const where = formatPoint([centre[3 * island], centre[3 * island + 1], centre[3 * island + 2]])
    const cells = islands.sizes[island]
    if (count > 1) {
      return (
        `The body is in ${count} pieces (cells joined face to face), and the piece of ${cells} cell${cells === 1 ? '' : 's'} around ${where} ` +
        `is not held: it would move as a rigid body (free to ${MOTION_NAMES[motion]}). Hold it as well, or join it to the rest; ` +
        'pieces that touch only at an edge or a corner are separate.'
      )
    }
    return (
      `The supports do not hold the body still: it would move as a rigid body, free to ${MOTION_NAMES[motion]}. ` +
      'Hold a whole face, or more than one line of nodes.'
    )
  }
  return null
}

/**
 * @param {Float64Array} gram Several 6 × 6 matrices.
 * @param {number} offset
 * @returns {number} The first motion whose pivot collapses, or −1 when the matrix is positive-definite.
 */
function firstFreeMotion(gram, offset) {
  const l = new Float64Array(36)
  let largest = 0
  for (let i = 0; i < 6; i++) largest = Math.max(largest, gram[offset + i * 7])
  if (!(largest > 0)) return 0
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j <= i; j++) {
      let s = gram[offset + i * 6 + j]
      for (let k = 0; k < j; k++) s -= l[i * 6 + k] * l[j * 6 + k]
      if (i === j) {
        if (!(s > 1e-9 * largest)) return i
        l[i * 7] = Math.sqrt(s)
      } else {
        l[i * 6 + j] = s / l[j * 7]
      }
    }
  }
  return -1
}

/** @param {import('../linalg/pcg.js').PcgResult} solved @returns {string} */
function notConverged(solved) {
  if (solved.reason === 'not-positive-definite') {
    return 'The stiffness is not positive-definite: part of the body is free to move (a mechanism), so there is no single answer. Check the supports hold every piece.'
  }
  if (solved.reason === 'not-finite') return 'The solve produced a number that is not finite; check the material and the loads.'
  return (
    `The solve did not converge in ${solved.iterations} iterations (relative residual ${solved.relativeResidual.toExponential(1)}). ` +
    'A very slender or barely held part converges slowly; hold it more firmly, or use larger cells.'
  )
}

/** @returns {StaticRefusal} */
function cancelled() {
  return { ok: false, cancelled: true, reason: 'The solve was cancelled before it finished.' }
}

/**
 * @param {VoxelGrid} grid
 * @param {Float64Array} field One a cell.
 * @returns {CellPeak} The largest value (the most tensile, for a signed field).
 */
function cellPeak(grid, field) {
  let element = -1
  let value = 0
  for (let e = 0; e < field.length; e++) {
    if (field[e] > value) {
      value = field[e]
      element = e
    }
  }
  if (element < 0) return { valueMpa: 0, element: -1, atMm: null }
  const at = new Float64Array(3)
  cellCentreMm(grid, grid.elementCell[element], at)
  return { valueMpa: value, element, atMm: [at[0], at[1], at[2]] }
}

/**
 * @param {VoxelGrid} grid
 * @param {Float64Array} displacementMm
 * @returns {{ valueMm: number, node: number, atMm: Vec3 | null }}
 */
function displacementPeak(grid, displacementMm) {
  let node = -1
  let value = 0
  for (let n = 0; n < grid.nodeCount; n++) {
    const m = Math.hypot(displacementMm[3 * n], displacementMm[3 * n + 1], displacementMm[3 * n + 2])
    if (m > value) {
      value = m
      node = n
    }
  }
  if (node < 0) return { valueMm: 0, node: -1, atMm: null }
  const at = new Float64Array(3)
  nodePositionMm(grid, node, at)
  return { valueMm: value, node, atMm: [at[0], at[1], at[2]] }
}

/**
 * @param {string} id
 * @param {Vec3} buildDirection
 * @param {number} peakMpa
 * @returns {LayerCheck | null}
 */
function acrossLayerCheck(id, buildDirection, peakMpa) {
  const allowables = printedAllowables({ material: id, buildDirection, stressDirection: buildDirection })
  if (!allowables.ok) return null
  const allowableMpa = allowables.allowableStressMpa
  return { allowableMpa, peakMpa, margin: peakMpa > 0 ? allowableMpa.value / peakMpa : null }
}

/**
 * The buffers of a solution's fields, for `postMessage(solution, transfer)`.
 *
 * @param {StaticSolveResult} solution
 * @returns {ArrayBuffer[]} Empty for a refusal.
 */
export function staticSolutionTransferables(solution) {
  if (!solution.ok) return []
  const r = solution.result
  return [r.displacementMm, r.stressMpa, r.vonMisesMpa, r.maxPrincipalMpa, r.layerNormalMpa, r.layerShearMpa].map((a) => /** @type {ArrayBuffer} */ (a.buffer))
}

/** @typedef {'minusX' | 'plusX' | 'minusY' | 'plusY' | 'minusZ' | 'plusZ'} BlockFace */

/**
 * @typedef {object} BlockInput A rectangular block as plain data: how the validation corpus and the
 *   bench describe a reference case.
 * @property {Vec3} sizeMm The block spans 0 … sizeMm on each axis.
 * @property {number} cellSizeMm Must divide every side.
 * @property {{ centreMm: [number, number], diameterMm: number }[]} [holes] Round holes through z:
 *   a cell whose centre is inside is empty.
 * @property {MaterialInput} material
 * @property {{ face: BlockFace, fix?: Axis[] }[]} supports
 * @property {{ face: BlockFace, forceN: Vec3 }[]} loads
 * @property {Vec3} [buildDirection]
 * @property {number} [tolerance]
 * @property {Hex8Formulation} [formulation]
 */

/**
 * @typedef {StaticSolution & { grid: VoxelGrid, result: StaticResult & {
 *   faces: Record<string, { nodes: number, meanDisplacementMm: { x: number, y: number, z: number } }> } }} BlockSolution
 */

const FACES = /** @type {const} */ ({ minusX: [0, 0], plusX: [0, 1], minusY: [1, 0], plusY: [1, 1], minusZ: [2, 0], plusZ: [2, 1] })

/**
 * @typedef {object} BlockGrid
 * @property {true} ok
 * @property {VoxelGrid} grid
 * @property {(face: BlockFace) => Int32Array | null} nodesOf The nodes on a named face of the
 *   block, `null` for a name that is not a face. Each face looked up is remembered in `faces`.
 * @property {Map<string, Int32Array>} faces The faces looked up so far, in the order asked.
 */

/**
 * Cut a rectangular block (with any round holes through z) into cubes, and look up the nodes on
 * its named faces: the grid {@link solveBlock} and the modal solver's block case (`./solveModal.js`) solve on.
 *
 * @param {{ sizeMm: Vec3, cellSizeMm: number, holes?: BlockInput['holes'] }} input
 * @returns {BlockGrid | StaticRefusal}
 */
export function blockGrid(input) {
  const { sizeMm, cellSizeMm } = input ?? {}
  if (!isVec3(sizeMm) || sizeMm.some((s) => s <= 0)) return refuse('The block needs three positive sides, mm.')
  if (!(typeof cellSizeMm === 'number' && cellSizeMm > 0)) return refuse('The block needs a positive cell size, mm.')
  const dims = /** @type {Vec3} */ (sizeMm.map((s) => Math.round(s / cellSizeMm)))
  if (sizeMm.some((s, d) => dims[d] < 1 || Math.abs(dims[d] * cellSizeMm - s) > 1e-9 * s)) {
    return refuse(`The cell size ${cellSizeMm} mm must divide every side of the block (${sizeMm.join(' × ')} mm).`)
  }
  const [nx, ny, nz] = dims
  const occupancy = new Uint8Array(nx * ny * nz).fill(1)
  for (const hole of input.holes ?? []) {
    const r2 = (hole.diameterMm / 2) ** 2
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * cellSizeMm - hole.centreMm[0]
      const y = (j + 0.5) * cellSizeMm - hole.centreMm[1]
      if (x * x + y * y < r2) occupancy[i + nx * (j + ny * k)] = 0
    }
  }
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm, dims, occupancy })
  /** @type {Map<string, Int32Array>} */
  const faceNodes = new Map()
  /** @param {BlockFace} face */
  const nodesOf = (face) => {
    const known = faceNodes.get(face)
    if (known) return known
    const plane = FACES[face]
    if (!plane) return null
    const [axis, end] = plane
    const index = end === 0 ? 0 : dims[axis]
    const px = nx + 1
    const py = ny + 1
    /** @type {number[]} */
    const found = []
    for (let n = 0; n < grid.nodeCount; n++) {
      const point = grid.latticeOfNode[n]
      const ijk = [point % px, Math.floor(point / px) % py, Math.floor(point / (px * py))]
      if (ijk[axis] === index) found.push(n)
    }
    const nodes = Int32Array.from(found)
    faceNodes.set(face, nodes)
    return nodes
  }
  return { ok: true, grid, nodesOf, faces: faceNodes }
}

/**
 * Solve a rectangular block held and loaded on whole faces: {@link solveStatic} on a grid built
 * here, plus each named face's mean displacement (a tip deflection, a stretch).
 *
 * @param {BlockInput} input
 * @param {StaticOptions} [options] `tolerance` and `formulation` may also be given in `input`.
 * @returns {Promise<BlockSolution | StaticRefusal>}
 */
export async function solveBlock(input, options = {}) {
  const block = blockGrid(input)
  if (!block.ok) return block
  const { grid, nodesOf, faces: faceNodes } = block
  /** @type {SupportInput[]} */
  const supports = []
  for (const s of input.supports ?? []) {
    const nodes = nodesOf(s.face)
    if (nodes === null) return refuse(`No block face named ${s.face}; the faces are ${Object.keys(FACES).join(', ')}.`)
    supports.push({ nodes, fix: s.fix, label: s.face })
  }
  /** @type {LoadInput[]} */
  const loads = []
  for (const l of input.loads ?? []) {
    const nodes = nodesOf(l.face)
    if (nodes === null) return refuse(`No block face named ${l.face}; the faces are ${Object.keys(FACES).join(', ')}.`)
    loads.push({ nodes, forceN: l.forceN, label: l.face })
  }
  const solution = await solveStatic(
    { grid, material: input.material, supports, loads, buildDirection: input.buildDirection },
    { tolerance: input.tolerance, formulation: input.formulation, ...options },
  )
  if (!solution.ok) return solution
  /** @type {BlockSolution['result']['faces']} */
  const faces = {}
  for (const [face, nodes] of faceNodes) {
    const mean = [0, 0, 0]
    for (let i = 0; i < nodes.length; i++) for (let d = 0; d < 3; d++) mean[d] += solution.result.displacementMm[3 * nodes[i] + d] / nodes.length
    faces[face] = { nodes: nodes.length, meanDisplacementMm: { x: mean[0], y: mean[1], z: mean[2] } }
  }
  return { ...solution, grid, result: { ...solution.result, faces } }
}
