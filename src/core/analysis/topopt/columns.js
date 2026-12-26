// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The topology optimiser held to straight cuts along two axes (`TODO/FIND-core-156`,
 * `docs/decisions/3d-print-analysis.md`, "Cuts along two axes"): a density for each column along either axis, and a
 * cell's is the product of its two columns', so a cut along either empties it. `./simp.js` runs its loop on them.
 *
 * Unlike a cut along one axis (`./cuts.js`) the body need not be an extrusion, and a load or a support may be anywhere:
 * the whole body is solved, not one layer of it.
 *
 * ## What is kept
 *
 * A cut goes right through, so a column that holds a kept cell anywhere, or one under a load, is kept whole, and so are
 * those beside it, a printable wall deep. A face kept across the end of every cut leaves that axis nothing to cut.
 *
 * ## The wall sets the cells, and the cells the member size
 *
 * A plate cut from its broad side leaves ribs, and one much narrower than the plate is thick does not hold: on a 4 mm
 * arm a filter of 1.5 mm cut the arm off its loaded end, and one of 2.5 mm held. So the cells are {@link CELLS_A_WALL}
 * to the body's thinnest wall ({@link wallMmOf}), and the filter is the three cells every layout has, which makes a rib
 * about three quarters as wide as the wall is thick. A thick body is not all wall, so it gets smaller cells than that,
 * down to {@link FEWEST_CELLS} of them, and a large one is held to {@link MOST_CELLS} ({@link twoCutCellMm}).
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/topopt/columns
 */
import { createVoxelGrid } from '../mesh/grid.js'
import { MIN_MEMBER_MM, buildAxisOf, createDensityFilter, createOverhangFilter } from './filters.js'
import { powOf, tanhOf } from './sameMaths.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('./cuts.js').CutAxis} CutAxis */
/** @typedef {import('./cuts.js').CutOutline} CutOutline */

const AXES = /** @type {const} */ (['x', 'y', 'z'])
/** Cells through the thinnest wall. */
const CELLS_A_WALL = 4
/** The fewest cells the layout should have, whatever the wall. */
const FEWEST_CELLS = 5000
/** The most: each step solves all of them, once or twice. */
const MOST_CELLS = 12_000
/** Never smaller than a one-axis layout's, mm. */
export const DESIGN_CELL_MM = 5 / 6
/** The share of the body an axis has to be able to empty, to be worth cutting along. */
const CUT_SHARE = 0.1
/** The share of the body that has to be as thin as a wall for it to count: a chamfer's edge is not a wall. */
const WALL_SHARE = 0.1

/**
 * @typedef {object} Columns The cells seen along one axis.
 * @property {CutAxis} axis
 * @property {VoxelGrid} plane One layer: an element a column.
 * @property {Int32Array} column For each element of the body, its column.
 * @property {Uint8Array} passive One a column: 1 is never cut.
 */

/**
 * @param {VoxelGrid} grid
 * @param {CutAxis} cutAxis
 * @param {Uint8Array} passive One an element of the grid: kept, or under a load.
 * @returns {Columns}
 */
export function columnsOf(grid, cutAxis, passive) {
  const axis = AXES.indexOf(cutAxis)
  const { dims } = grid
  const planeDims = /** @type {[number, number, number]} */ ([dims[0], dims[1], dims[2]])
  planeDims[axis] = 1
  const cellOf = new Int32Array(grid.elementCount)
  const occupancy = new Uint8Array(planeDims[0] * planeDims[1] * planeDims[2])
  for (let e = 0; e < grid.elementCount; e++) {
    const cell = grid.elementCell[e]
    const at = [cell % dims[0], Math.floor(cell / dims[0]) % dims[1], Math.floor(cell / (dims[0] * dims[1]))]
    at[axis] = 0
    cellOf[e] = at[0] + planeDims[0] * (at[1] + planeDims[1] * at[2])
    occupancy[cellOf[e]] = 1
  }
  const plane = createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: planeDims, occupancy })
  const elementAt = new Int32Array(occupancy.length).fill(-1)
  for (let c = 0; c < plane.elementCount; c++) elementAt[plane.elementCell[c]] = c
  const column = Int32Array.from(cellOf, (cell) => elementAt[cell])
  const kept = new Uint8Array(plane.elementCount)
  for (let e = 0; e < column.length; e++) if (passive[e] === 1) kept[column[e]] = 1
  // A printable wall in whole cells, the nearest number of them, as `./simp.js` draws the smallest member.
  for (let deep = 1; deep < Math.round(MIN_MEMBER_MM / grid.cellSizeMm); deep++) {
    const node = new Uint8Array(plane.nodeCount)
    for (let c = 0; c < kept.length; c++) if (kept[c] === 1) for (let a = 0; a < 8; a++) node[plane.elementNodes[c * 8 + a]] = 1
    for (let c = 0; c < kept.length; c++) for (let a = 0; a < 8; a++) if (node[plane.elementNodes[c * 8 + a]] === 1) kept[c] = 1
  }
  return { axis: cutAxis, plane, column, passive: kept }
}

/**
 * The two axes to cut along: those that can empty the most of the body, in x, y, z order. An axis whose every column
 * runs through something kept can empty nothing, which is how a mounting face rules out the axis it looks along.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} passive One an element: kept, or under a load.
 * @returns {[CutAxis, CutAxis] | null} `null` when fewer than two are worth it.
 */
export function axesToCut(grid, passive) {
  const open = AXES.map((axis) => {
    const { column, passive: whole } = columnsOf(grid, axis, passive)
    let free = 0
    for (const c of column) free += 1 - whole[c]
    return { axis, share: free / grid.elementCount }
  }).filter(({ share }) => share >= CUT_SHARE)
  if (open.length < 2) return null
  const best = open.sort((a, b) => b.share - a.share).slice(0, 2).map(({ axis }) => axis)
  return /** @type {[CutAxis, CutAxis]} */ (best.sort())
}

/**
 * The size of the layout's cells, mm. See the module note.
 *
 * @param {number} wallMm From {@link wallMmOf}.
 * @param {number} volumeMm3 The body's.
 * @returns {number}
 */
export function twoCutCellMm(wallMm, volumeMm3) {
  const wanted = Math.min(wallMm / CELLS_A_WALL, powOf(volumeMm3 / FEWEST_CELLS, 1 / 3))
  return Math.max(wanted, DESIGN_CELL_MM, powOf(volumeMm3 / MOST_CELLS, 1 / 3))
}

/**
 * The thinnest wall: a cell is as thin as its shortest run of solid cells along x, y or z, and this is the thickness
 * that a tenth of the body is no thicker than.
 *
 * @param {VoxelGrid} grid
 * @returns {number} mm; 0 for no cells.
 */
export function wallMmOf(grid) {
  const { dims, occupancy } = grid
  const thin = new Int32Array(occupancy.length).fill(Math.max(...dims) + 1)
  const strides = [1, dims[0], dims[0] * dims[1]]
  for (const axis of [0, 1, 2]) {
    for (let cell = 0; cell < occupancy.length; cell++) {
      const along = Math.floor(cell / strides[axis]) % dims[axis]
      if (occupancy[cell] === 0 || (along > 0 && occupancy[cell - strides[axis]] === 1)) continue
      let run = 1
      while (along + run < dims[axis] && occupancy[cell + run * strides[axis]] === 1) run++
      for (let k = 0; k < run; k++) thin[cell + k * strides[axis]] = Math.min(thin[cell + k * strides[axis]], run)
    }
  }
  const sorted = thin.filter((_, cell) => occupancy[cell] === 1).sort()
  return sorted.length === 0 ? 0 : sorted[Math.floor(WALL_SHARE * (sorted.length - 1))] * grid.cellSizeMm
}

/**
 * The field of `./objective.js` for columns along several axes: a design is every plane's densities one after the other.
 *
 * @param {number} elements
 * @param {readonly Columns[]} cuts
 * @param {{ filterRadiusCells: number, buildDirection: ArrayLike<number>, maxOverhangDeg: number | null }} options
 * @returns {import('./objective.js').DesignField & { passive: Uint8Array, planes: Float64Array[] }} `passive` is one a
 *   design; `planes` is each plane's own printed densities, in the order of `cuts`.
 */
export function createProductField(elements, cuts, { filterRadiusCells, buildDirection, maxOverhangDeg }) {
  let size = 0
  const planes = cuts.map(({ axis, plane, column, passive }) => {
    const count = plane.elementCount
    const from = size
    size += count
    const make = () => new Float64Array(count)
    // Cut along the way it prints, a pocket is upright walls: nothing overhangs.
    const upright = maxOverhangDeg === null || AXES[/** @type {{ axis: 0 | 1 | 2 }} */ (buildAxisOf(buildDirection)).axis] === axis
    return {
      from,
      count,
      column,
      passive,
      filter: createDensityFilter(plane, filterRadiusCells),
      overhang: upright ? null : createOverhangFilter(plane, { buildDirection, maxOverhangDeg: /** @type {number} */ (maxOverhangDeg), passive }),
      rho: make(),
      slope: make(),
      xi: make(),
      gXi: make(),
      gRho: make(),
    }
  })
  const passive = new Uint8Array(size)
  for (const p of planes) passive.set(p.passive, p.from)
  let sharp = false
  return {
    size,
    passive,
    planes: planes.map((p) => p.xi),
    apply(design, beta, xi) {
      sharp = beta !== null
      for (const p of planes) {
        p.filter.apply(design.subarray(p.from, p.from + p.count), p.rho)
        if (beta !== null) {
          const half = tanhOf(beta / 2)
          for (let c = 0; c < p.count; c++) {
            const t = tanhOf(beta * (p.rho[c] - 0.5))
            p.rho[c] = (half + t) / (2 * half)
            p.slope[c] = (beta * (1 - t * t)) / (2 * half)
          }
        }
        if (p.overhang !== null) p.overhang.apply(p.rho, p.xi)
        else for (let c = 0; c < p.count; c++) p.xi[c] = p.passive[c] === 1 ? 1 : p.rho[c]
      }
      xi.fill(1)
      for (const { column, xi: own } of planes) for (let e = 0; e < elements; e++) xi[e] *= own[column[e]]
    },
    backward(gXi, out) {
      for (const p of planes) {
        p.gXi.fill(0)
        for (let e = 0; e < elements; e++) {
          let others = gXi[e]
          for (const q of planes) if (q !== p) others *= q.xi[q.column[e]]
          p.gXi[p.column[e]] += others
        }
        if (p.overhang !== null) p.overhang.backward(p.gXi, p.gRho)
        else for (let c = 0; c < p.count; c++) p.gRho[c] = p.passive[c] === 1 ? 0 : p.gXi[c]
        if (sharp) for (let c = 0; c < p.count; c++) p.gRho[c] *= p.slope[c]
        p.filter.backward(p.gRho, out.subarray(p.from, p.from + p.count))
      }
    },
  }
}

/**
 * @param {Columns} cut
 * @param {Float64Array} density One a column.
 * @param {VoxelGrid} grid The body's.
 * @returns {CutOutline}
 */
export function outlineOfColumns({ axis: name, plane, passive }, density, grid) {
  const axis = AXES.indexOf(name)
  const [first, second] = [0, 1, 2].filter((a) => a !== axis)
  const cells = plane.occupancy.length
  const outline = { density: new Float64Array(cells), kept: new Uint8Array(cells), inside: new Uint8Array(cells) }
  for (let c = 0; c < plane.elementCount; c++) {
    const cell = plane.elementCell[c]
    outline.density[cell] = density[c]
    outline.kept[cell] = passive[c]
    outline.inside[cell] = 1
  }
  return {
    axis: name,
    plane: [AXES[first], AXES[second]],
    dims: [plane.dims[first], plane.dims[second]],
    originMm: [plane.originMm[first], plane.originMm[second]],
    cellSizeMm: plane.cellSizeMm,
    fromMm: grid.originMm[axis],
    toMm: grid.originMm[axis] + grid.dims[axis] * grid.cellSizeMm,
    ...outline,
  }
}
