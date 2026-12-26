// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The topology optimiser held to straight-through cuts along one axis (`TODO/FIND-core-154`,
 * `docs/decisions/3d-print-analysis.md`, "A lightened part as editable features"): every cell in a
 * column along the axis has one density, so the layout is a 2D outline that a sketch can hold. This
 * module makes the problem and the settings; `./simp.js` runs its one loop on them.
 *
 * ## A slab
 *
 * A body that is an extrusion along the axis, held and loaded the same all the way along it, bends in
 * its own plane only. One layer of its cells with its share of the load has the same answer, so the
 * cells can be under a millimetre. That needs the whole body to be the same along the axis: anything
 * else is refused with a sentence rather than optimised as if it were. So is a push along the axis.
 *
 * ## What keeps the joints whole
 *
 * With the overhang filter on, `core-152`'s prototype pinched joints to a point. What cured it, by measurement:
 *
 * - **Small steps.** The usual move limit of 0.2 never settled under the overhang filter: the stiffness
 *   was still changing by a tenth every few iterations when the run ended. {@link CUT_SETTINGS}`.moveLimit` is 0.05.
 * - **A steeper final penalty and a sharper projection**, so no strut is left half dense for the outline to cut through.
 * - **The stress as well as the stiffness** ({@link createStressNorm}). A short neck hardly bends the part, so
 *   stiffness alone does not see it.
 *
 * Optimising a thinner outline beside the drawn one (the robust formulation of the projection's paper) did
 * not help, with either order of the filters. The figures are in the decision, and so is a block where a joint
 * is still over-stressed: whoever uses the outline must solve the part it makes and compare.
 *
 * Framework-free and worker-safe. Units N, mm, MPa.
 *
 * @module core/analysis/topopt/cuts
 */

import { centroidStrainMatrix, isotropicElasticity } from '../fem/hex8.js'
import { cellCentreMm, createVoxelGrid, nodePositionMm } from '../mesh/grid.js'
import { MIN_MEMBER_MM } from './filters.js'
import { lengthOf, powOf } from './sameMaths.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../fem/assemble.js').VoxelOperator} VoxelOperator */
/** @typedef {import('./simp.js').TopologyProblem} TopologyProblem */
/** @typedef {import('./objective.js').AdjointSolve} AdjointSolve */
/** @typedef {'x' | 'y' | 'z'} CutAxis */

const AXES = /** @type {const} */ (['x', 'y', 'z'])

/** How a run held to cuts differs from a free one. One set for every part: none is tuned to a case. */
export const CUT_SETTINGS = Object.freeze({
  /** Iterations when none is asked. */
  iterations: 200,
  /** The most a design density moves in an iteration. */
  moveLimit: 0.05,
  /** The penalty at the end; it climbs from 1 (a convex problem) over the first 40 % of the run. */
  penalty: 4,
  /** The projection's last sharpness; it doubles from 2 every tenth of the run, from half way. */
  maxBeta: 32,
  /** The density filter's radius, mm. */
  filterRadiusMm: 2.5,
  /** The stress norm's weight against the compliance, both as logarithms. */
  stressWeight: 0.5,
  /** The norm's exponent. */
  stressNormPower: 8,
  /** How far from a held or loaded node the stress counts, mm: a rigid clamp's own peak has no limit. */
  stressClearMm: 5,
})

/**
 * The penalty and the projection's sharpness at an iteration.
 *
 * @param {number} iteration From 0.
 * @param {number} iterations The run's length.
 * @param {number} lastPenalty
 * @returns {{ penalty: number, beta: number }}
 */
export function cutSchedule(iteration, iterations, lastPenalty) {
  const penalty = Math.min(lastPenalty, 1 + ((lastPenalty - 1) * iteration) / (iterations * 0.4))
  const doublings = Math.floor((10 * (iteration - iterations / 2)) / iterations)
  return { penalty, beta: doublings < 0 ? 1 : Math.min(CUT_SETTINGS.maxBeta, 2 ** (1 + doublings)) }
}

/**
 * The fewest iterations a layout can settle in: it may only once the projection is at its sharpest.
 *
 * @param {number} iterations The run's length.
 * @returns {number}
 */
export function fewestCutSteps(iterations) {
  let step = 0
  while (step < iterations - 1 && cutSchedule(step, iterations, CUT_SETTINGS.penalty).beta < CUT_SETTINGS.maxBeta) step++
  return step + 1
}

/**
 * The outline of a layout held to cuts: a density for each column, seen along the axis.
 *
 * @typedef {object} CutOutline
 * @property {CutAxis} axis
 * @property {[CutAxis, CutAxis]} plane The two other axes, in x, y, z order: first and second of `dims` and `originMm`.
 * @property {[number, number]} dims Columns along each.
 * @property {[number, number]} originMm The low corner.
 * @property {number} cellSizeMm
 * @property {number} fromMm Where the body starts along the axis.
 * @property {number} toMm Where it ends.
 * @property {Float64Array} density One a column, the first plane axis fastest; 0 outside the body.
 * @property {Uint8Array} kept 1 where the column always stays: a kept face, or under a load.
 * @property {Uint8Array} inside 1 where the body has a column.
 */

/**
 * @typedef {object} CutSlab
 * @property {true} ok
 * @property {TopologyProblem} slab The same problem on one layer, its `kept` a wall deep.
 * @property {0 | 1 | 2} axis
 * @property {number} layers How many layers the body has.
 * @property {Int32Array} column For each element of the whole grid, its element in the slab.
 */

/**
 * Why an axis cannot be cut along (`TODO/FIND-ai-086`):
 *
 * - `input`: the problem is malformed.
 * - `shape`: the body is not an extrusion along it.
 * - `kept`: a kept face is in the way.
 * - `along`: a load pushes along it.
 * - `span`: a load or a support does not reach all the way.
 *
 * @typedef {'input' | 'shape' | 'kept' | 'along' | 'span'} CutRefusalCode
 */
/** @typedef {{ ok: false, code: CutRefusalCode, reason: string }} CutRefusal */

/**
 * The slab a cut along an axis is optimised on, or why there is none.
 *
 * @param {TopologyProblem} problem
 * @param {CutAxis} cutAxis
 * @returns {CutSlab | CutRefusal}
 */
export function slabOfCut(problem, cutAxis) {
  const axis = /** @type {0 | 1 | 2} */ (AXES.indexOf(cutAxis))
  if (axis < 0) return refuse('input', `The cut axis must be x, y or z; got ${String(cutAxis)}.`)
  const { grid } = problem
  const { dims } = grid
  const layers = dims[axis]
  const slabDims = /** @type {[number, number, number]} */ ([dims[0], dims[1], dims[2]])
  slabDims[axis] = 1
  const strides = [1, dims[0], dims[0] * dims[1]]
  const slabStrides = [1, slabDims[0], slabDims[0] * slabDims[1]]
  const inSlab = /** @param {number} cell */ (cell) => {
    const at = [cell % dims[0], Math.floor(cell / strides[1]) % dims[1], Math.floor(cell / strides[2])]
    const along = at[axis]
    at[axis] = 0
    return { along, cell: at[0] + at[1] * slabStrides[1] + at[2] * slabStrides[2] }
  }

  // The body: every column full, or empty.
  const filled = new Int32Array(slabDims[0] * slabDims[1] * slabDims[2])
  for (let e = 0; e < grid.elementCount; e++) filled[inSlab(grid.elementCell[e]).cell] += 1
  if (filled.some((count) => count !== 0 && count !== layers)) {
    return refuse('shape', `The body is not an extrusion along ${cutAxis}: its outline changes on the way through, so straight cuts along ${cutAxis} cannot be optimised as one outline. Cut along another axis.`)
  }
  const slabGrid = createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: slabDims, occupancy: Uint8Array.from(filled, (count) => (count > 0 ? 1 : 0)) })
  const elementAt = new Int32Array(filled.length).fill(-1)
  for (let c = 0; c < slabGrid.elementCount; c++) elementAt[slabGrid.elementCell[c]] = c
  const column = new Int32Array(grid.elementCount)
  for (let e = 0; e < grid.elementCount; e++) column[e] = elementAt[inSlab(grid.elementCell[e]).cell]

  // What is kept: whole columns only.
  const keptColumn = new Uint8Array(slabGrid.elementCount)
  if (problem.kept !== undefined) {
    if (problem.kept.length !== grid.elementCount) return refuse('input', `The kept cells need one flag a design cell (${grid.elementCount}); got ${problem.kept.length}.`)
    const count = new Int32Array(slabGrid.elementCount)
    const ends = new Uint8Array(slabGrid.elementCount)
    for (let e = 0; e < grid.elementCount; e++) {
      if (problem.kept[e] === 0) continue
      const { along } = inSlab(grid.elementCell[e])
      count[column[e]] += 1
      if (along === 0) ends[column[e]] |= 1
      if (along === layers - 1) ends[column[e]] |= 2
    }
    let blocked = 0
    let partly = false
    for (let c = 0; c < count.length; c++) {
      if (count[c] === layers) keptColumn[c] = 1
      else if (count[c] > 0) {
        partly = true
        blocked |= ends[c]
      }
    }
    if (blocked === 3) return refuse('kept', `Both ends of a cut along ${cutAxis} are kept faces, so it would be a closed cavity. Cut along another axis, or keep fewer faces.`)
    if (blocked !== 0) return refuse('kept', `A kept face covers one end of a cut along ${cutAxis}, so it could not go straight through. Cut along another axis, or do not keep that face.`)
    if (partly) return refuse('kept', `A kept region stops part of the way along ${cutAxis}, inside the body, so a straight cut along ${cutAxis} would go through it. Cut along another axis.`)
  }

  // Loads and supports: the same all the way along, and nothing pushing along the axis.
  const across = [dims[0] + 1, dims[1] + 1, dims[2] + 1]
  const slabAcross = [slabDims[0] + 1, slabDims[1] + 1, slabDims[2] + 1]
  /**
   * A region's nodes on the slab, both its faces; `null` when it does not span the body.
   * @param {ArrayLike<number>} nodes
   */
  const onSlab = (nodes) => {
    /** @type {Map<number, number>} */
    const seen = new Map()
    for (const node of new Set(Array.from(nodes))) {
      const point = grid.latticeOfNode[node]
      if (point === undefined) return null
      const at = [point % across[0], Math.floor(point / across[0]) % across[1], Math.floor(point / (across[0] * across[1]))]
      at[axis] = 0
      const key = at[0] + slabAcross[0] * (at[1] + slabAcross[1] * at[2])
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    const top = [1, slabAcross[0], slabAcross[0] * slabAcross[1]][axis]
    /** @type {number[]} */
    const found = []
    let spans = true
    for (const [point, count] of seen) {
      if (count !== layers + 1) spans = false
      found.push(slabGrid.nodeOfLattice[point], slabGrid.nodeOfLattice[point + top])
    }
    return { spans, nodes: Int32Array.from(found).sort(), low: Int32Array.from(seen.keys(), (point) => slabGrid.nodeOfLattice[point]).sort() }
  }
  const allTheWay = (/** @type {string} */ what) =>
    refuse('span', `${what} does not reach all the way along ${cutAxis}, so the part would twist, and no straight cut along ${cutAxis} can follow that. Cut along another axis, or spread it across the whole width.`)
  const loads = []
  for (const [i, load] of (Array.isArray(problem.loads) ? problem.loads : []).entries()) {
    const name = `The load${load.label ? ` (${load.label})` : ` ${i + 1}`}`
    const size = Math.hypot(...load.forceN)
    if (Math.abs(load.forceN[axis]) > 1e-9 * size) return refuse('along', `${name} pushes along ${cutAxis}, the way the cuts go, and an outline cannot see that bending. Cut along another axis.`)
    const region = onSlab(load.nodes)
    if (region === null || !region.spans) return allTheWay(name)
    loads.push({ ...load, nodes: region.nodes, forceN: /** @type {[number, number, number]} */ (load.forceN.map((f) => f / layers)) })
  }
  const supports = []
  for (const [i, support] of (Array.isArray(problem.supports) ? problem.supports : []).entries()) {
    const region = onSlab(support.nodes)
    // A support that only stops the part sliding along the axis may hold one end: the slab is held the same way.
    const alongOnly = support.fix !== undefined && support.fix.every((fixed) => fixed === cutAxis)
    if (region === null || (!region.spans && !alongOnly)) return allTheWay(`The support${support.label ? ` (${support.label})` : ` ${i + 1}`}`)
    supports.push({ ...support, nodes: alongOnly ? region.low : region.nodes })
  }

  // The kept columns and those under a load, grown until they are a wall deep.
  const loaded = new Uint8Array(slabGrid.nodeCount)
  for (const load of loads) for (const node of load.nodes) loaded[node] = 1
  const kept = Uint8Array.from(keptColumn, (flag, c) => flag | touches(slabGrid, c, loaded))
  for (let deep = 1; deep < Math.ceil(MIN_MEMBER_MM / grid.cellSizeMm - 1e-9); deep++) {
    const node = new Uint8Array(slabGrid.nodeCount)
    for (let c = 0; c < kept.length; c++) if (kept[c] === 1) for (let a = 0; a < 8; a++) node[slabGrid.elementNodes[c * 8 + a]] = 1
    for (let c = 0; c < kept.length; c++) kept[c] |= touches(slabGrid, c, node)
  }
  const { cutAxis: _cutAxis, ...rest } = problem
  return { ok: true, slab: { ...rest, grid: slabGrid, loads, supports, kept }, axis, layers, column }
}

/** @param {CutRefusalCode} code @param {string} reason @returns {CutRefusal} */
const refuse = (code, reason) => ({ ok: false, code, reason })

/** @param {VoxelGrid} grid @param {number} element @param {Uint8Array} node One a node. @returns {0 | 1} */
function touches(grid, element, node) {
  for (let a = 0; a < 8; a++) if (node[grid.elementNodes[element * 8 + a]] === 1) return 1
  return 0
}

/**
 * The outline of a slab's densities, for whatever draws it.
 *
 * @param {CutSlab} cut
 * @param {Float64Array} density One an element of the slab.
 * @param {Uint8Array} passive The same.
 * @returns {CutOutline}
 */
export function outlineOf(cut, density, passive) {
  const { grid } = cut.slab
  const [first, second] = /** @type {[0 | 1 | 2, 0 | 1 | 2]} */ ([0, 1, 2].filter((a) => a !== cut.axis))
  const cells = grid.occupancy.length
  // With one layer along the axis, a slab's cell order is already the plane's, its first axis fastest.
  const outline = { density: new Float64Array(cells), kept: new Uint8Array(cells), inside: new Uint8Array(cells) }
  for (let c = 0; c < grid.elementCount; c++) {
    const cell = grid.elementCell[c]
    outline.density[cell] = density[c]
    outline.kept[cell] = passive[c]
    outline.inside[cell] = 1
  }
  const fromMm = grid.originMm[cut.axis]
  return {
    axis: AXES[cut.axis],
    plane: [AXES[first], AXES[second]],
    dims: [grid.dims[first], grid.dims[second]],
    originMm: [grid.originMm[first], grid.originMm[second]],
    cellSizeMm: grid.cellSizeMm,
    fromMm,
    toMm: fromMm + cut.layers * grid.cellSizeMm,
    ...outline,
  }
}

/**
 * @callback StressNorm
 * @param {Float64Array} u Displacement, one an equation.
 * @param {Float64Array} density Physical densities, one an element.
 * @param {number} penalty
 * @param {number} stiffnessRange 1 − E_min / E.
 * @param {AdjointSolve} solve With the same stiffness that gave `u`.
 * @param {Float64Array} gradient Filled: the norm's gradient over the densities.
 * @returns {Promise<number | null>} The norm, MPa; 0 when no cell is clear of the ends; `null` when the solve gave up.
 */

/**
 * The p-norm of the von Mises stress, a smooth stand-in for its peak, with its gradient by one adjoint
 * solve. A part-filled cell's stress is relaxed by √ρ, so an emptying cell's falls to nothing instead of
 * holding it back (Le, Norato, Bruns, Ha & Tortorelli, "Stress-based topology optimization for
 * continua", Struct. Multidisc. Optim. 41 (2010) 605–620).
 *
 * @param {object} input
 * @param {VoxelGrid} input.grid
 * @param {Float64Array} input.ke
 * @param {VoxelOperator} input.operator
 * @param {{ modulusMpa: number, poissonRatio: number }} input.material
 * @param {ArrayLike<number>[]} input.ends The held and the loaded nodes.
 * @param {number} [input.clearMm]
 * @param {number} [input.power]
 * @returns {StressNorm}
 */
export function createStressNorm({ grid, ke, operator, material, ends, clearMm = CUT_SETTINGS.stressClearMm, power = CUT_SETTINGS.stressNormPower }) {
  const elements = grid.elementCount
  const form = vonMisesForm(grid.cellSizeMm, material)
  const at = new Float64Array(3)
  /** @type {number[]} */
  const near = []
  for (const nodes of ends) {
    for (let i = 0; i < nodes.length; i++) {
      nodePositionMm(grid, nodes[i], at)
      near.push(at[0], at[1], at[2])
    }
  }
  const counted = new Uint8Array(elements)
  for (let e = 0; e < elements; e++) {
    cellCentreMm(grid, grid.elementCell[e], at)
    let clear = 1
    for (let k = 0; k < near.length && clear === 1; k += 3) if (lengthOf(at[0] - near[k], at[1] - near[k + 1], at[2] - near[k + 2]) < clearMm) clear = 0
    counted[e] = clear
  }
  const { elementDofs } = operator
  const squared = new Float64Array(elements)
  const pull = new Float64Array(operator.size)
  const local = new Float64Array(24)
  const turned = new Float64Array(24)
  /** `local` ← a cell's corners from `from`. @param {Float64Array} from @param {number} e */
  const read = (from, e) => {
    for (let j = 0; j < 24; j++) {
      const c = elementDofs[e * 24 + j]
      local[j] = c < 0 ? 0 : from[c]
    }
  }
  /** `turned` ← m · `local`; returns `local`ᵀ · m · `local`. @param {Float64Array} m */
  const times = (m) => {
    let sum = 0
    for (let i = 0; i < 24; i++) {
      let s = 0
      for (let j = 0; j < 24; j++) s += m[i * 24 + j] * local[j]
      turned[i] = s
      sum += local[i] * s
    }
    return sum
  }
  return async (u, density, penalty, stiffnessRange, solve, gradient) => {
    gradient.fill(0)
    let sum = 0
    for (let e = 0; e < elements; e++) {
      if (counted[e] === 0) continue
      read(u, e)
      squared[e] = Math.max(0, times(form))
      sum += powOf(density[e] * squared[e], power / 2)
    }
    if (!(sum > 0)) return 0
    const norm = powOf(sum, 1 / power)
    const outer = powOf(norm, 1 - power)
    pull.fill(0)
    for (let e = 0; e < elements; e++) {
      if (counted[e] === 0) continue
      const rise = outer * powOf(density[e] * squared[e], power / 2 - 1)
      gradient[e] = 0.5 * rise * squared[e]
      read(u, e)
      times(form)
      for (let j = 0; j < 24; j++) {
        const c = elementDofs[e * 24 + j]
        if (c >= 0) pull[c] += rise * density[e] * turned[j]
      }
    }
    const adjoint = await solve(pull)
    if (adjoint === null) return null
    for (let e = 0; e < elements; e++) {
      read(u, e)
      times(ke)
      let work = 0
      for (let j = 0; j < 24; j++) {
        const c = elementDofs[e * 24 + j]
        if (c >= 0) work += adjoint[c] * turned[j]
      }
      gradient[e] -= penalty * powOf(density[e], penalty - 1) * stiffnessRange * work
    }
    return norm
  }
}

/**
 * The von Mises stress at a cell's centre, squared, as a quadratic form of its 24 corner displacements.
 *
 * @param {number} cellSizeMm
 * @param {{ modulusMpa: number, poissonRatio: number }} material
 * @returns {Float64Array} 24 × 24.
 */
function vonMisesForm(cellSizeMm, material) {
  const strain = centroidStrainMatrix(cellSizeMm)
  const elastic = isotropicElasticity(material.modulusMpa, material.poissonRatio)
  const stress = new Float64Array(6 * 24)
  for (let i = 0; i < 6; i++) for (let j = 0; j < 24; j++) for (let k = 0; k < 6; k++) stress[i * 24 + j] += elastic[i * 6 + k] * strain[k * 24 + j]
  // σ_vm² = σᵀ·V·σ: 1 and −½ among the direct stresses, 3 on each shear.
  const weight = (/** @type {number} */ a, /** @type {number} */ b) => (a === b ? (a < 3 ? 1 : 3) : a < 3 && b < 3 ? -0.5 : 0)
  const form = new Float64Array(576)
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 24; j++) {
      for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) form[i * 24 + j] += stress[a * 24 + i] * weight(a, b) * stress[b * 24 + j]
    }
  }
  return form
}
