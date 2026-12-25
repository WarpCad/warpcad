// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cut a body into cubes for the stress solver (`TODO/FIND-core-140`). Voxels are crude at a curved
 * surface but cannot fail on a messy mesh and need no outside library
 * (`docs/decisions/3d-print-analysis.md`). The result is a {@link VoxelGrid} (`./grid.js`): hex8
 * elements, numbered nodes and surface-node lookups, which `core-141` assembles.
 *
 * ## What is cut
 *
 * The triangles the export writes, the same closed shells `massPropertiesOf` measures
 * (`closedShellsOf`: `exportSolidsOf`, then `makeWatertight`). An open, non-manifold, empty or
 * zero-volume body is refused with that module's sentence before anything is cut.
 *
 * ## How: scanline parity along z
 *
 * One ray per (x, y) cell centre runs up the z axis. Each triangle adds a crossing to the columns
 * whose centre its xy shadow covers, by toggling the first cell whose centre lies above the
 * crossing; a running XOR up each column then leaves a cell solid when an odd number of crossings
 * lie below its centre. Nothing is sorted and nothing is allocated per column. Shells that touch
 * (a stack of parts, the export's separate shells) cancel on the shared face, so they come out as
 * one solid; a cavity's inner shell empties its cells.
 *
 * A ray that runs exactly through an edge or a corner of the mesh is the hard case: it must count
 * once, not twice or never. Each edge's 2D side test is computed from its two ends in a fixed
 * order, so the two triangles sharing it get exactly opposite values, and a point on the edge goes
 * to the one triangle for which it is a top or left edge (the rasteriser's fill rule). The grid is
 * centred on the body's box, and cell centres sit at `centre + (i + ½ − n/2)·h`, so a body that is
 * mirror-symmetric about its box centre gives a mirror-symmetric grid.
 *
 * ## Cell size
 *
 * From a target count of solid cells (default {@link DEFAULT_CELL_COUNT}): h = ∛(V / count). Or a
 * cell size given outright. Either way the count is held to {@link MAX_CELL_COUNT}, and the result
 * says so.
 *
 * A cut **misses** when the grid's volume is more than {@link VOLUME_TOLERANCE} from the body's, or
 * the grid falls into more pieces than the body has (a neck thinner than a cell, cut through). On a
 * miss, up to three sizes within 10 % that fit the body's box in whole cells are tried (a plate
 * thinner than two cells gets one that divides its thickness); then the cells are made smaller,
 * doubling the count, and the same again, until a cut passes or the cap is reached. Then the body
 * is refused with a sentence. A body is never returned as an empty or silently broken grid. The
 * size used is returned, with a note whenever it is not the one asked for.
 *
 * With `fitBox` (`TODO/FIND-core-153`), a size within that 10 % that puts all six sides of the box on
 * cell faces is tried before the size asked for, even though that one would pass: for a caller that
 * promises to keep the faces where they are (`lighten_part`). The larger such size first, so the
 * count grows (by at most a third) only when no larger one fits.
 *
 * ## Not checked, and not persisted
 *
 * A stair-stepped surface overstates the peak stress at its corners and steps; the result says so
 * in `notChecked`. Cells fitted to the boundary are `core-148`'s (tetrahedral meshing). The grid
 * is derived from the timeline and thrown away, never stored in the document (`CLAUDE.md`,
 * Architecture).
 *
 * Framework-free and DOM-free (`CLAUDE.md`, Project Structure). Millimetres throughout.
 *
 * @module core/analysis/mesh/voxelize
 */

import { triangleSoup } from '../../kernel/meshQuery.js'
import { closedShellsOf, massPropertiesOf } from '../massProperties.js'
import { createVoxelGrid, islandsOf } from './grid.js'

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../../kernel/group.js').Group} Group */
/** @typedef {import('../../kernel/meshQuery.js').TriangleSoup} TriangleSoup */
/** @typedef {import('./grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3Mm */

/**
 * Solid cells aimed for when no size is given. 30,000 cells of a compact part is about 100,000
 * unknowns, the size `core-139` measured solving in 1–3 s on a laptop.
 */
export const DEFAULT_CELL_COUNT = 30_000
/** The most solid cells a grid may have: about 330,000 unknowns for a compact part. */
export const MAX_CELL_COUNT = 100_000
/** The most cells, solid or empty, in the grid's box: bounds the per-cell arrays at a few tens of MB. */
export const MAX_LATTICE_CELLS = 4_000_000
/** How far the grid's volume may be from the body's, relative. */
export const VOLUME_TOLERANCE = 0.02

/** Each refinement doubles the cell count. */
const REFINE_FACTOR = Math.cbrt(2)
/** How far a box-fitting size may be from the size it stands in for, relative. */
const SNAP_RANGE = 0.1
/** Box-fitting sizes tried when a size misses, before the cells are made smaller. */
const FIT_CANDIDATES = 3
/** How far whole cells may miss the box along an axis and still count as fitting it (`fitBox`), mm. */
const BOX_FIT_MM = 1e-6
/** The most times the cells are made smaller; six doublings is 64 times the cells. */
const MAX_REFINEMENTS = 6

/**
 * @typedef {object} VoxelizeOptions
 * @property {number} [cellCount] Solid cells to aim for (default {@link DEFAULT_CELL_COUNT}),
 *   held to {@link MAX_CELL_COUNT}.
 * @property {number} [cellSizeMm] A cell size to use as given (mm), instead of a count. Enlarged
 *   if it would pass the cap.
 * @property {boolean} [fitBox] Prefer a size within 10 % that fits the body's box in whole cells on all
 *   three axes, where there is one (default false: only when the size asked for misses).
 */

/**
 * @typedef {object} Voxelized
 * @property {true} ok
 * @property {VoxelGrid} grid
 * @property {number} cellSizeMm The cell size used, mm.
 * @property {number} cellCount Solid cells (elements).
 * @property {number | null} requestedCellCount The count asked for, or null when a size was given.
 * @property {boolean} capped Whether a cap made the cells larger than asked.
 * @property {number} refinements How many times the cells were made smaller to meet the tolerance.
 * @property {number} bodyVolumeMm3 The volume of the triangles cut (the faceted body), mm³.
 * @property {number} gridVolumeMm3 The solid cells' volume, mm³.
 * @property {number} volumeError (grid − body) / body.
 * @property {number} volumeToleranceRelative The bound `volumeError` is within ({@link VOLUME_TOLERANCE}).
 * @property {number} islands Face-connected pieces of the grid (`islandsOf`).
 * @property {string[]} notChecked What the grid does not represent, in sentences.
 * @property {string[]} notes What was done to the size asked for, in sentences.
 */

/**
 * @typedef {object} Refusal
 * @property {false} ok
 * @property {string} reason One sentence a person can act on.
 */

/** @typedef {Voxelized | Refusal} VoxelizeResult */

/**
 * Cut a watertight body into a voxel grid. See the module comment for the method, the size rule
 * and the refusals.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @param {VoxelizeOptions} [options]
 * @returns {VoxelizeResult}
 * @throws {RangeError} When `cellCount` or `cellSizeMm` is given and is not a positive number, or
 *   both are given.
 */
export function voxelize(geometry, options = {}) {
  const { cellCount, cellSizeMm, fitBox = false } = options
  if (cellCount !== undefined && cellSizeMm !== undefined) {
    throw new RangeError('voxelize: give a cell count or a cell size, not both')
  }
  if (cellCount !== undefined && !(Number.isFinite(cellCount) && cellCount >= 1)) {
    throw new RangeError(`voxelize: the cell count must be a number from 1, got ${cellCount}`)
  }
  if (cellSizeMm !== undefined && !(Number.isFinite(cellSizeMm) && cellSizeMm > 0)) {
    throw new RangeError(`voxelize: the cell size must be a positive number of millimetres, got ${cellSizeMm}`)
  }

  const mass = massPropertiesOf(geometry)
  if (!mass.ok) return mass
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return closed
  const soups = closed.shells.map((shell) => triangleSoup(shell))
  const bodyVolume = mass.volumeMm3
  if (!(bodyVolume > 0)) return { ok: false, reason: 'It encloses no volume, so there is nothing to cut into cells.' }

  const box = boxOf(soups)
  const extents = /** @type {Vec3Mm} */ ([box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]])
  const centre = /** @type {Vec3Mm} */ ([
    (box.min[0] + box.max[0]) / 2,
    (box.min[1] + box.max[1]) / 2,
    (box.min[2] + box.max[2]) / 2,
  ])

  /** @type {string[]} */
  const notes = []
  const requested = cellSizeMm === undefined ? (cellCount ?? DEFAULT_CELL_COUNT) : null
  // The smallest cell the solid-cell cap allows, then the box cap.
  let minSize = Math.cbrt(bodyVolume / MAX_CELL_COUNT)
  let capped = false
  /** @type {number} */
  let size
  if (requested !== null) {
    if (requested > MAX_CELL_COUNT) {
      capped = true
      notes.push(`Asked for ${requested} cells; held to the cap of ${MAX_CELL_COUNT}.`)
    }
    size = Math.cbrt(bodyVolume / Math.min(requested, MAX_CELL_COUNT))
  } else {
    size = /** @type {number} */ (cellSizeMm)
    if (size < minSize) {
      capped = true
      notes.push(`A ${size} mm cell would pass the cap of ${MAX_CELL_COUNT} cells; enlarged to ${round(minSize)} mm.`)
      size = minSize
    }
  }
  const latticeMin = smallestSizeForLattice(extents)
  if (latticeMin > minSize) minSize = latticeMin
  if (size < latticeMin) {
    capped = true
    notes.push(`The body's box would pass ${MAX_LATTICE_CELLS} cells; the cells were enlarged to ${round(latticeMin)} mm.`)
    size = latticeMin
  }

  /** @type {Cut | null} */
  let last = null
  for (let refinements = 0; refinements <= MAX_REFINEMENTS; refinements += 1) {
    // The size itself first; only if it misses, the nearby sizes that fit the box best.
    const exact = fitBox ? sizesFittingWholeBox(size, extents, minSize) : []
    for (const candidate of [...exact, size, ...boxFittingSizes(size, extents, minSize)]) {
      let cut = cutAt(soups, centre, extents, candidate, bodyVolume)
      if (cut.kind === 'odd') {
        return {
          ok: false,
          reason:
            `${cut.oddColumns} column${cut.oddColumns === 1 ? '' : 's'} through the body crossed its surface an odd number of times, ` +
            `so inside could not be told from outside there; repair the mesh first.`,
        }
      }
      for (let guard = 0; cut.kind === 'over' && guard < 8; guard += 1) {
        // The estimate from the volume ran under the stair-steps: grow the cells a touch and cut again.
        capped = true
        minSize = Math.max(minSize, cut.size * Math.cbrt(cut.solid / MAX_CELL_COUNT) * 1.001)
        cut = cutAt(soups, centre, extents, minSize, bodyVolume)
      }
      if (cut.kind === 'odd' || cut.kind === 'over') continue
      // A refusal quotes the smallest cell tried, the best this body could do under the cap.
      if (last === null || cut.size <= last.size) last = cut
      if (cut.kind !== 'pass' || cut.grid === null) continue
      if (refinements > 0) {
        notes.push(
          `The cells were made smaller ${refinements} time${refinements === 1 ? '' : 's'}, to ${round(cut.size)} mm, ` +
            `to bring the volume within ${VOLUME_TOLERANCE * 100} % and keep the body in one piece per part.`,
        )
      } else if (cut.size !== size) {
        notes.push(`The cell size was moved from ${round(size)} to ${round(cut.size)} mm to fit the body's box in whole cells.`)
      }
      return {
        ok: true,
        grid: cut.grid,
        cellSizeMm: cut.size,
        cellCount: cut.solid,
        requestedCellCount: requested,
        capped,
        refinements,
        bodyVolumeMm3: bodyVolume,
        gridVolumeMm3: cut.solid * cut.size ** 3,
        volumeError: cut.volumeError,
        volumeToleranceRelative: VOLUME_TOLERANCE,
        islands: cut.islands,
        notChecked: notCheckedFor(cut.size),
        notes,
      }
    }
    const next = size / REFINE_FACTOR
    if (next < minSize) break
    size = next
  }
  if (last === null) return { ok: false, reason: `No cell size under the cap of ${MAX_CELL_COUNT} cells fits this body.` }
  return { ok: false, reason: refusalFor(last) }
}

/** @typedef {{ originMm: Vec3Mm, centreMm: Vec3Mm, dims: [number, number, number], cellSizeMm: number }} BoxLattice */

/**
 * Lattices over a box, for cutting several bodies on the same cells (`topopt/asPockets.js`): every size within
 * {@link SNAP_RANGE} of the one asked for that fits the box in whole cells, or else those that fit it best. The
 * nearest to what was asked comes first.
 *
 * @param {{ min: Vec3Mm, max: Vec3Mm }} box
 * @param {number} sizeMm
 * @returns {BoxLattice[]} At least one.
 */
export function latticesOver(box, sizeMm) {
  const extents = /** @type {Vec3Mm} */ ([0, 1, 2].map((axis) => box.max[axis] - box.min[axis]))
  const centreMm = /** @type {Vec3Mm} */ ([0, 1, 2].map((axis) => (box.min[axis] + box.max[axis]) / 2))
  const smallest = smallestSizeForLattice(extents)
  const wanted = Math.max(sizeMm, smallest)
  let sizes = sizesFittingWholeBox(wanted, extents, smallest).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))
  if (sizes.length === 0) sizes = boxFittingSizes(wanted, extents, smallest)
  if (sizes.length === 0) sizes = [wanted]
  return sizes.map((cellSizeMm) => {
    const dims = dimsFor(extents, cellSizeMm)
    return { originMm: /** @type {Vec3Mm} */ (centreMm.map((c, axis) => c - (dims[axis] / 2) * cellSizeMm)), centreMm, dims, cellSizeMm }
  })
}

/**
 * @typedef {object} Cut One cut at one size.
 * @property {'pass' | 'miss' | 'odd' | 'over'} kind `pass` within tolerance and in one piece per
 *   part; `miss` not; `odd` a column crossed the surface an odd number of times; `over` past the cap.
 * @property {number} size
 * @property {number} solid
 * @property {number} oddColumns
 * @property {number} volumeError
 * @property {number} islands
 * @property {number} pieces
 * @property {boolean} severed
 * @property {VoxelGrid | null} grid
 */

/**
 * Cut the body at one cell size and judge the result.
 *
 * @param {TriangleSoup[]} soups
 * @param {Vec3Mm} centre
 * @param {Vec3Mm} extents
 * @param {number} size
 * @param {number} bodyVolume
 * @returns {Cut}
 */
function cutAt(soups, centre, extents, size, bodyVolume) {
  const dims = dimsFor(extents, size)
  const scan = scanOccupancy(soups, centre, dims, size)
  let solid = 0
  for (let cell = 0; cell < scan.occupancy.length; cell += 1) solid += scan.occupancy[cell]
  const blank = { size, solid, oddColumns: scan.oddColumns, volumeError: -1, islands: 0, pieces: 1, severed: false, grid: null }
  if (scan.oddColumns > 0) return { ...blank, kind: 'odd' }
  if (solid > MAX_CELL_COUNT) return { ...blank, kind: 'over' }
  const volumeError = (solid * size ** 3 - bodyVolume) / bodyVolume
  const grid = createVoxelGrid({
    originMm: [centre[0] - (dims[0] / 2) * size, centre[1] - (dims[1] / 2) * size, centre[2] - (dims[2] / 2) * size],
    cellSizeMm: size,
    dims,
    occupancy: scan.occupancy,
  })
  const islands = solid === 0 ? 0 : islandsOf(grid).count
  const pieces = islands > 1 ? shellComponentCount(soups) : 1
  const severed = islands > pieces
  const pass = solid > 0 && !severed && Math.abs(volumeError) <= VOLUME_TOLERANCE
  return { ...blank, kind: pass ? 'pass' : 'miss', volumeError, islands, pieces, severed, grid }
}

/**
 * @param {Cut} at The last cut tried.
 * @returns {string}
 */
function refusalFor(at) {
  const cell = `${round(at.size)} mm`
  if (at.solid === 0) {
    return `The body is thinner than one cell (${cell}) everywhere, even at the cap of ${MAX_CELL_COUNT} cells, so no cell is inside it.`
  }
  if (at.severed) {
    return (
      `A part of the body thinner than one cell (${cell}) is cut through at the cap of ${MAX_CELL_COUNT} cells: ` +
      `the grid falls into ${at.islands} pieces where the body has ${at.pieces}. Thicken the thin neck, or analyse the parts apart.`
    )
  }
  return (
    `The body is too thin for cells under the cap of ${MAX_CELL_COUNT}: at ${cell} the grid's volume is ` +
    `${(at.volumeError * 100).toFixed(1)} % off the body's, past the ${VOLUME_TOLERANCE * 100} % the solver needs. ` +
    `Its thinnest part is thinner than about one cell.`
  )
}

/**
 * @param {number} size
 * @returns {string[]}
 */
function notCheckedFor(size) {
  return [
    'Curved and sloped faces are stair-stepped into cube faces, which overstates the peak stress at corners and steps; ' +
      'read a peak at the surface as an upper bound, not a value.',
    `Features thinner than about one cell (${round(size)} mm) may be thickened or lost; only the total volume ` +
      `(within ${VOLUME_TOLERANCE * 100} %) and the number of pieces are checked.`,
    'Parts that touch are joined into one grid, as if bonded.',
  ]
}

/**
 * @param {number} value
 * @returns {number} To four significant figures, for a sentence.
 */
function round(value) {
  return Number(value.toPrecision(4))
}

/**
 * @param {TriangleSoup[]} soups
 * @returns {{ min: Vec3Mm, max: Vec3Mm }}
 */
function boxOf(soups) {
  /** @type {Vec3Mm} */
  const min = [Infinity, Infinity, Infinity]
  /** @type {Vec3Mm} */
  const max = [-Infinity, -Infinity, -Infinity]
  for (const soup of soups) {
    const p = soup.positions
    for (let index = 0; index < soup.count * 9; index += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = p[index + axis]
        if (value < min[axis]) min[axis] = value
        if (value > max[axis]) max[axis] = value
      }
    }
  }
  return { min, max }
}

/**
 * Cells along each axis: the body's extent over the cell size, rounded, at least one.
 *
 * @param {Vec3Mm} extents
 * @param {number} size
 * @returns {[number, number, number]}
 */
function dimsFor(extents, size) {
  return [
    Math.max(1, Math.round(extents[0] / size)),
    Math.max(1, Math.round(extents[1] / size)),
    Math.max(1, Math.round(extents[2] / size)),
  ]
}

/**
 * The smallest cell size whose box fits {@link MAX_LATTICE_CELLS}.
 *
 * @param {Vec3Mm} extents
 * @returns {number}
 */
function smallestSizeForLattice(extents) {
  let size = Math.cbrt((Math.max(extents[0], 1e-9) * Math.max(extents[1], 1e-9) * Math.max(extents[2], 1e-9)) / MAX_LATTICE_CELLS)
  for (let guard = 0; guard < 64; guard += 1) {
    const [nx, ny, nz] = dimsFor(extents, size)
    if (nx * ny * nz <= MAX_LATTICE_CELLS) return size
    size *= 1.01
  }
  return size
}

/**
 * Up to {@link FIT_CANDIDATES} cell sizes within {@link SNAP_RANGE} of `size` (none under
 * `minSize`) that make the body's box a whole number of cells on one axis, those that fit all
 * three best first. Tried only when `size` itself misses: a box then comes out exact, and a plate
 * thinner than two cells gets a size that divides its thickness.
 *
 * @param {number} size
 * @param {Vec3Mm} extents
 * @param {number} minSize
 * @returns {number[]}
 */
function boxFittingSizes(size, extents, minSize) {
  return sizesDividingAnAxis(size, extents, minSize)
    .sort((a, b) => a.miss - b.miss || Math.abs(a.size - size) - Math.abs(b.size - size))
    .slice(0, FIT_CANDIDATES)
    .map((entry) => entry.size)
}

/**
 * The sizes within {@link SNAP_RANGE} of `size` that fit the box in whole cells on all three axes: those
 * no smaller than `size` first, nearest first, then the smaller ones, nearest first.
 *
 * @param {number} size
 * @param {Vec3Mm} extents
 * @param {number} minSize
 * @returns {number[]}
 */
function sizesFittingWholeBox(size, extents, minSize) {
  const fits = [{ size }, ...sizesDividingAnAxis(size, extents, minSize)]
    .map((entry) => entry.size)
    .filter((candidate) => extents.every((extent) => Math.abs(Math.max(1, Math.round(extent / candidate)) * candidate - extent) <= BOX_FIT_MM))
  return fits.sort((a, b) => Number(a < size) - Number(b < size) || Math.abs(a - size) - Math.abs(b - size))
}

/**
 * Every size within {@link SNAP_RANGE} of `size` (none under `minSize`) that divides the box along at
 * least one axis, with how badly it misses the others.
 *
 * @param {number} size
 * @param {Vec3Mm} extents
 * @param {number} minSize
 * @returns {{ size: number, miss: number }[]}
 */
function sizesDividingAnAxis(size, extents, minSize) {
  const low = Math.max(size * (1 - SNAP_RANGE), minSize)
  const high = size * (1 + SNAP_RANGE)
  /** @type {{ size: number, miss: number }[]} */
  const found = []
  for (const extent of extents) {
    if (!(extent > 0)) continue
    for (let m = Math.max(1, Math.ceil(extent / high)); m <= Math.floor(extent / low); m += 1) {
      const candidate = extent / m
      if (candidate === size || found.some((other) => Math.abs(other.size - candidate) <= 1e-12 * candidate)) continue
      found.push({ size: candidate, miss: boxMiss(candidate, extents) })
    }
  }
  return found
}

/**
 * @param {number} size
 * @param {Vec3Mm} extents
 * @returns {number} Σ over axes of |cells·size − extent| / extent.
 */
function boxMiss(size, extents) {
  let miss = 0
  for (const extent of extents) {
    if (!(extent > 0)) continue
    miss += Math.abs(Math.max(1, Math.round(extent / size)) * size - extent) / extent
  }
  return miss
}

/**
 * @typedef {object} Scan
 * @property {Uint8Array} occupancy 1 for a cell whose centre is inside, by cell index
 *   `i + nx·(j + ny·k)`.
 * @property {number} oddColumns Columns that crossed the surface an odd number of times: zero for
 *   a closed surface.
 */

/**
 * The scanline parity pass on its own: which cells of a grid centred on `centreMm` have their
 * centre inside the triangles. Cell (i, j, k)'s centre is `centreMm + (i + ½ − nx/2, …)·h`.
 *
 * @param {TriangleSoup[]} soups The surface, mm; several shells are XORed together.
 * @param {Vec3Mm} centreMm
 * @param {[number, number, number]} dims
 * @param {number} cellSizeMm
 * @returns {Scan}
 */
export function scanOccupancy(soups, centreMm, dims, cellSizeMm) {
  const [nx, ny, nz] = dims
  const h = cellSizeMm
  const layer = nx * ny
  const occupancy = new Uint8Array(layer * nz)
  const parity = new Uint8Array(layer)
  const [cx, cy, cz] = centreMm
  // Column u-index of a coordinate relative to the centre: u = x/h + n/2 − ½.
  const halfX = nx / 2 - 0.5
  const halfY = ny / 2 - 0.5
  const halfZ = nz / 2 - 0.5

  for (const soup of soups) {
    const p = soup.positions
    for (let t = 0; t < soup.count; t += 1) {
      const o = t * 9
      const ax = p[o] - cx
      const ay = p[o + 1] - cy
      const az = p[o + 2] - cz
      let bx = p[o + 3] - cx
      let by = p[o + 4] - cy
      let bz = p[o + 5] - cz
      let qx = p[o + 6] - cx
      let qy = p[o + 7] - cy
      let qz = p[o + 8] - cz
      const area2 = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax)
      if (area2 === 0) continue // edge-on to the ray: no crossing
      if (area2 < 0) {
        // Wind counter-clockwise seen from +z, so "inside" is the left of every edge.
        let swap = bx
        bx = qx
        qx = swap
        swap = by
        by = qy
        qy = swap
        swap = bz
        bz = qz
        qz = swap
      }
      const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, qx) / h + halfX))
      const i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, qx) / h + halfX))
      const j0 = Math.max(0, Math.ceil(Math.min(ay, by, qy) / h + halfY))
      const j1 = Math.min(ny - 1, Math.floor(Math.max(ay, by, qy) / h + halfY))
      if (i0 > i1 || j0 > j1) continue
      // Top-left edges (counter-clockwise, y up): going down, or flat and going left.
      const abTopLeft = isTopLeft(bx - ax, by - ay)
      const bqTopLeft = isTopLeft(qx - bx, qy - by)
      const qaTopLeft = isTopLeft(ax - qx, ay - qy)
      for (let j = j0; j <= j1; j += 1) {
        const y = (j - halfY) * h
        for (let i = i0; i <= i1; i += 1) {
          const x = (i - halfX) * h
          const eab = edgeSide(ax, ay, bx, by, x, y)
          if (eab < 0 || (eab === 0 && !abTopLeft)) continue
          const ebq = edgeSide(bx, by, qx, qy, x, y)
          if (ebq < 0 || (ebq === 0 && !bqTopLeft)) continue
          const eqa = edgeSide(qx, qy, ax, ay, x, y)
          if (eqa < 0 || (eqa === 0 && !qaTopLeft)) continue
          const sum = eab + ebq + eqa
          // Barycentric z: a vertex's weight is the side value of the edge opposite it.
          const z = (ebq * az + eqa * bz + eab * qz) / sum
          const column = i + nx * j
          parity[column] ^= 1
          const k = Math.max(0, Math.ceil(z / h + halfZ))
          if (k < nz) occupancy[column + layer * k] ^= 1
        }
      }
    }
  }
  let oddColumns = 0
  for (let column = 0; column < layer; column += 1) {
    oddColumns += parity[column]
    let inside = 0
    for (let k = 0, cell = column; k < nz; k += 1, cell += layer) {
      inside ^= occupancy[cell]
      occupancy[cell] = inside
    }
  }
  return { occupancy, oddColumns }
}

/**
 * @param {number} dx
 * @param {number} dy
 * @returns {boolean}
 */
function isTopLeft(dx, dy) {
  return dy < 0 || (dy === 0 && dx < 0)
}

/**
 * Twice the signed area of (P, Q, X): positive when X is left of P → Q. Computed from the two ends
 * in lexicographic order and negated back, so the edge Q → P of the neighbouring triangle gets
 * exactly the opposite value, bit for bit, and a point on a shared edge is never counted by both
 * triangles or by neither.
 *
 * @param {number} px @param {number} py
 * @param {number} qx @param {number} qy
 * @param {number} x @param {number} y
 * @returns {number}
 */
function edgeSide(px, py, qx, qy, x, y) {
  if (px < qx || (px === qx && py < qy)) return (qx - px) * (y - py) - (qy - py) * (x - px)
  return -((px - qx) * (y - qy) - (py - qy) * (x - qx))
}

/**
 * Connected pieces of the surface, by shared corners: how many separate solids (or cavities) the
 * body has, so a grid with more islands than this has cut a thin neck through.
 *
 * @param {TriangleSoup[]} soups
 * @returns {number}
 */
function shellComponentCount(soups) {
  let total = 0
  for (const soup of soups) total += soup.count
  const parent = new Int32Array(total)
  for (let t = 0; t < total; t += 1) parent[t] = t
  /** @param {number} t */
  const find = (t) => {
    let root = t
    while (parent[root] !== root) root = parent[root]
    while (parent[t] !== root) {
      const next = parent[t]
      parent[t] = root
      t = next
    }
    return root
  }
  /** @type {Map<string, number>} */
  const owner = new Map()
  let base = 0
  for (const soup of soups) {
    const p = soup.positions
    for (let t = 0; t < soup.count; t += 1) {
      for (let corner = 0; corner < 3; corner += 1) {
        const o = t * 9 + corner * 3
        const key = `${p[o]},${p[o + 1]},${p[o + 2]}`
        const seen = owner.get(key)
        if (seen === undefined) owner.set(key, base + t)
        else {
          const a = find(seen)
          const b = find(base + t)
          if (a !== b) parent[a] = b
        }
      }
    }
    base += soup.count
  }
  let roots = 0
  for (let t = 0; t < total; t += 1) if (find(t) === t) roots += 1
  return roots
}
