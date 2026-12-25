// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where on a voxel grid a support, a load or a kept face is: a whole side of the body, or near a point on it.
 * `analyse_stress` and `lighten_part` name them this way (`src/ai/tools/stress.js`), and so does the lightening
 * that runs in the worker (`../topopt/asPockets.js`), so all three hold and load the same nodes.
 *
 * The grid's functions are passed in (`gridModule`), so a caller that loads the mesher on first use still can.
 *
 * Framework-free. World millimetres.
 *
 * @module core/analysis/mesh/regions
 */

/** @typedef {import('./grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {'minusX' | 'plusX' | 'minusY' | 'plusY' | 'minusZ' | 'plusZ'} Side */

/**
 * @typedef {object} Region A side, or a point.
 * @property {Side} [side]
 * @property {Vec3} [atMm]
 * @property {Vec3} [normal]
 * @property {number} [radiusMm] Default two cells of the grid asked.
 */

/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)))
/** @param {ArrayLike<number>} p @returns {string} */
export const pointText = (p) => `(${text(p[0])}, ${text(p[1])}, ${text(p[2])}) mm`

/** Each side: the axis it looks along and which way. */
export const SIDES = /** @type {Readonly<Record<Side, [0 | 1 | 2, 1 | -1]>>} */ (
  Object.freeze({ minusX: [0, -1], plusX: [0, 1], minusY: [1, -1], plusY: [1, 1], minusZ: [2, -1], plusZ: [2, 1] })
)
/** A side in words. */
export const SIDE_WORDS = Object.freeze({ minusX: 'left (−x)', plusX: 'right (+x)', minusY: 'front (−y)', plusY: 'back (+y)', minusZ: 'bottom (−z)', plusZ: 'top (+z)' })

/**
 * The nodes a support, load or point mass lands on.
 *
 * @param {typeof import('./grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {any} region
 * @returns {Int32Array}
 */
export function regionNodes(gridModule, grid, region) {
  if (region.side !== undefined) return sideNodes(gridModule, grid, region.side)
  return gridModule.surfaceNodesNearPoint(grid, region.atMm, {
    ...(region.radiusMm === undefined ? {} : { radiusMm: region.radiusMm }),
    ...(region.normal === undefined ? {} : { normal: region.normal }),
  })
}

/**
 * The surface nodes on a side: those whose cell faces look that way, at the body's outermost
 * extent along it (a quarter of a cell's slack, since nodes sit on the lattice).
 *
 * @param {typeof import('./grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {Side} side
 * @returns {Int32Array}
 */
function sideNodes(gridModule, grid, side) {
  const { nodes, outward } = gridModule.surfaceNodesOf(grid)
  const [axis, sign] = SIDES[side]
  const bit = gridModule.OUTWARD[side]
  const position = new Float64Array(3)
  let extreme = -Infinity
  for (let slot = 0; slot < nodes.length; slot += 1) {
    if ((outward[slot] & bit) === 0) continue
    gridModule.nodePositionMm(grid, nodes[slot], position)
    extreme = Math.max(extreme, sign * position[axis])
  }
  /** @type {number[]} */
  const found = []
  const slack = 0.25 * grid.cellSizeMm
  for (let slot = 0; slot < nodes.length; slot += 1) {
    if ((outward[slot] & bit) === 0) continue
    gridModule.nodePositionMm(grid, nodes[slot], position)
    if (sign * position[axis] >= extreme - slack) found.push(nodes[slot])
  }
  return Int32Array.from(found).sort()
}

/**
 * A describer for points on this body: how far from where it is held, and which of the body's
 * outer sides it is on.
 *
 * @param {typeof import('./grid.js')} gridModule
 * @param {VoxelGrid} grid
 * @param {{ nodes: Int32Array }[]} supports
 * @returns {(pointMm: ArrayLike<number> | null) => string}
 */
export function whereIn(gridModule, grid, supports) {
  const position = new Float64Array(3)
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let node = 0; node < grid.nodeCount; node += 1) {
    gridModule.nodePositionMm(grid, node, position)
    for (let axis = 0; axis < 3; axis += 1) {
      low[axis] = Math.min(low[axis], position[axis])
      high[axis] = Math.max(high[axis], position[axis])
    }
  }
  const h = grid.cellSizeMm
  return (pointMm) => {
    if (pointMm === null) return 'nowhere: the field is zero everywhere'
    let nearest = Infinity
    for (const support of supports) {
      for (let i = 0; i < support.nodes.length; i += 1) {
        gridModule.nodePositionMm(grid, support.nodes[i], position)
        nearest = Math.min(nearest, Math.hypot(position[0] - pointMm[0], position[1] - pointMm[1], position[2] - pointMm[2]))
      }
    }
    /** @type {string[]} */
    const sides = []
    for (const [side, [axis, sign]] of /** @type {[Side, [number, number]][]} */ (Object.entries(SIDES))) {
      const edge = sign > 0 ? high[axis] : low[axis]
      if (Math.abs(edge - pointMm[axis]) <= 1.5 * h) sides.push(SIDE_WORDS[side])
    }
    const held = nearest <= 2 * h ? 'right next to where it is held' : `${text(nearest)} mm from where it is held`
    const at = sides.length === 0 ? 'inside the body' : `on its ${sides.join(' and ')} side${sides.length > 1 ? 's' : ''}`
    return `${held}, ${at}, at ${pointText(pointMm)}`
  }
}
