// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The filters of the topology optimiser (`TODO/FIND-core-143`), on the voxel grid of `core-140`:
 * the density filter that gives the design a length scale, the additive-manufacturing filter that
 * keeps it printable without support, and the checks the result is judged by.
 *
 * ## Density filter
 *
 * Each cell's physical density is a weighted mean of its neighbours' design densities, weight
 * max(0, r − d) for a centre distance d in cells (Bruns & Tortorelli, "Topology optimization of
 * non-linear elastic structures and compliant mechanisms", Comput. Methods Appl. Mech. Eng. 190
 * (2001) 3443–3459; the `ft = 2` filter of top88, Andreassen et al. 2011). Only cells of the design
 * volume are neighbours. The weights are a list of offsets walked on the fly, not a stored matrix,
 * so a radius of three cells over 50,000 cells costs no memory beyond the offsets.
 *
 * ## Overhang (AM) filter
 *
 * Langelaar's additive-manufacturing filter: "An additive manufacturing filter for topology
 * optimization of print-ready designs", Struct. Multidisc. Optim. 55 (2017) 871–883, and in 3D
 * "Topology optimization of 3D self-supporting structures for additive manufacturing", Additive
 * Manufacturing 12 (2016) 60–70. Layer by layer along the build direction, a cell's printed
 * density is the smooth minimum of its own blueprint density and the smooth maximum of the printed
 * densities in its support region, the cells of the layer below within the overhang fan. The
 * bottom layer sits on the plate and prints as drawn. At 45° on cubic cells the region is the
 * five-cell cross of the 3D paper; a wider angle takes the cells whose lateral distance is within
 * tan(angle) cells, so the angle is resolved only to what the grid can draw. The build direction
 * must lie along a grid axis (either sign): the filter works on whole layers.
 *
 * Sensitivities run back through the layers top down (reverse mode), so a function of the printed
 * field differentiates exactly to the blueprint.
 *
 * ## Checks
 *
 * {@link overhangViolations} counts solid cells with nothing solid in the fan below them (with a
 * tolerance in cells); {@link unsupportedCells} is those a printer needs support for, bridges left out;
 * {@link printableCells} gives the most that can be printed at all; {@link openSolid} is a morphological opening, which removes every member
 * thinner than a structuring element and is how the minimum member size is enforced on the final design.
 *
 * Framework-free, DOM-free, worker-safe; typed arrays only (`CLAUDE.md`, Performance).
 *
 * @module core/analysis/topopt/filters
 */

import { lengthOf, logOf, powOf } from './sameMaths.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3 */

/**
 * The thinnest member the optimiser leaves, mm: the printing default minimum wall (three
 * perimeters of a 0.4 mm nozzle), the value `PRINT_DEFAULTS.minWallMm` in
 * `src/ai/tools/printability.js` states (`filters.spec.js` holds them equal; `core/` cannot import
 * `ai/`).
 */
export const MIN_MEMBER_MM = 1.2

/**
 * The widest gap taken as one a printer spans without support, held at both ends, mm: the usual design guide for
 * filament printers. Wider ones sag, by how much depends on the plastic and the cooling.
 */
export const BRIDGE_MM = 10

/** The widest overhang angle the filter takes, degrees from the build direction. */
export const MAX_OVERHANG_DEG = 75

/** Langelaar's smooth-maximum exponent P. */
const SMAX_P = 40
/** Langelaar's smooth-minimum ε. */
const SMIN_EPSILON = 1e-4
/** The density at which the smooth maximum of equal values is exact. */
const SMAX_XI0 = 0.5
/**
 * Below this a support region's sum of powers is taken as empty. With p = 40 a support density of
 * 1e-8 already gives a denormal sum, and `sum ** (1 / q - 1)` of a denormal is Infinity, so a
 * neighbour with density 0 made `0 · Infinity = NaN` in the derivative and the next solve went
 * non-finite (`TODO/ai-081`). Treated as empty, the support is 0 there, which it is to within 1e-7.
 */
const SMAX_MIN_SUM = 1e-280

/** How far from an axis a build direction may lean and still count as along it (cosine 1 − 1e-9). */
const AXIS_TOLERANCE = 1e-9

/**
 * The grid axis and sign of a build direction, or `null` when it is not along an axis.
 *
 * @param {ArrayLike<number>} direction Any length.
 * @returns {{ axis: 0 | 1 | 2, sign: 1 | -1 } | null}
 */
export function buildAxisOf(direction) {
  if (!direction || direction.length !== 3) return null
  const length = Math.hypot(direction[0], direction[1], direction[2])
  if (!(length > 0) || !Number.isFinite(length)) return null
  for (const axis of /** @type {const} */ ([0, 1, 2])) {
    const c = direction[axis] / length
    if (Math.abs(c) >= 1 - AXIS_TOLERANCE) return { axis, sign: c > 0 ? 1 : -1 }
  }
  return null
}

/**
 * A cell-number map of a grid: the element at each cell, or −1.
 *
 * @param {VoxelGrid} grid
 * @returns {Int32Array}
 */
function elementOfCell(grid) {
  const map = new Int32Array(grid.occupancy.length).fill(-1)
  for (let e = 0; e < grid.elementCount; e++) map[grid.elementCell[e]] = e
  return map
}

/**
 * @typedef {object} DensityFilter
 * @property {number} radiusCells
 * @property {(x: Float64Array, out: Float64Array) => void} apply out = H·x, row-normalised.
 * @property {(g: Float64Array, out: Float64Array) => void} backward out = Hᵀ·g, the chain rule of apply.
 */

/**
 * The density filter of a design volume.
 *
 * @param {VoxelGrid} grid Every element a design cell.
 * @param {number} radiusCells r, cells; 1 or less leaves the field unchanged.
 * @returns {DensityFilter}
 * @throws {RangeError} For a radius that is not a positive finite number.
 */
export function createDensityFilter(grid, radiusCells) {
  if (!(Number.isFinite(radiusCells) && radiusCells > 0)) throw new RangeError(`density filter: the radius must be a positive number of cells, got ${radiusCells}`)
  const [nx, ny, nz] = grid.dims
  // How far a neighbour can be along each axis: a plane of columns is one cell thick.
  const [ri, rj, rk] = grid.dims.map((cells) => Math.min(cells, Math.ceil(radiusCells)) - 1)
  // The cells with that many empty ones round them, so a neighbour needs no test for being off the grid.
  const px = nx + 2 * ri
  const py = ny + 2 * rj
  const elementAt = new Int32Array(px * py * (nz + 2 * rk)).fill(-1)
  const elements = grid.elementCount
  /** Each element's place there. */
  const place = new Int32Array(elements)
  for (let e = 0; e < elements; e++) {
    const cell = grid.elementCell[e]
    place[e] = (cell % nx) + ri + px * ((Math.floor(cell / nx) % ny) + rj + py * (Math.floor(cell / (nx * ny)) + rk))
    elementAt[place[e]] = e
  }
  /** @type {number[]} */
  const steps = []
  /** @type {number[]} */
  const weights = []
  for (let dk = -rk; dk <= rk; dk++) {
    for (let dj = -rj; dj <= rj; dj++) {
      for (let di = -ri; di <= ri; di++) {
        const w = radiusCells - lengthOf(di, dj, dk)
        if (!(w > 0)) continue
        steps.push(di + px * (dj + py * dk))
        weights.push(w)
      }
    }
  }
  const step = Int32Array.from(steps)
  const weight = Float64Array.from(weights)
  const count = step.length
  const rowSum = new Float64Array(elements)
  for (let e = 0; e < elements; e++) for (let o = 0; o < count; o++) if (elementAt[place[e] + step[o]] >= 0) rowSum[e] += weight[o]

  return {
    radiusCells,
    apply(x, out) {
      for (let e = 0; e < elements; e++) {
        const at = place[e]
        let s = 0
        for (let o = 0; o < count; o++) {
          const neighbour = elementAt[at + step[o]]
          if (neighbour >= 0) s += weight[o] * x[neighbour]
        }
        out[e] = s / rowSum[e]
      }
    },
    backward(g, out) {
      // The weights are symmetric, so Hᵀ·g = Σ_e w_ej g_e / rowSum_e.
      for (let j = 0; j < elements; j++) {
        const at = place[j]
        let s = 0
        for (let o = 0; o < count; o++) {
          const e = elementAt[at + step[o]]
          if (e >= 0) s += (weight[o] * g[e]) / rowSum[e]
        }
        out[j] = s
      }
    },
  }
}

/**
 * The support region of the overhang filter: lateral offsets (du, dv), in the layer below, whose
 * distance is within tan(angle) cells.
 *
 * @param {number} maxOverhangDeg Degrees from the build direction, 0 … {@link MAX_OVERHANG_DEG}.
 * @returns {Int8Array} Pairs du, dv; (0, 0) first.
 * @throws {RangeError} For an angle outside that range.
 */
export function overhangStencil(maxOverhangDeg) {
  if (!(Number.isFinite(maxOverhangDeg) && maxOverhangDeg >= 0 && maxOverhangDeg <= MAX_OVERHANG_DEG)) {
    throw new RangeError(`overhang filter: the angle must be 0 … ${MAX_OVERHANG_DEG}° from the build direction, got ${maxOverhangDeg}`)
  }
  return stencilWithin(Math.tan((maxOverhangDeg * Math.PI) / 180))
}

/**
 * @param {number} reachCells
 * @returns {Int8Array}
 */
function stencilWithin(reachCells) {
  const r = Math.floor(reachCells + 1e-9)
  const limit = reachCells * reachCells + 1e-9
  /** @type {number[]} */
  const pairs = [0, 0]
  for (let dv = -r; dv <= r; dv++) {
    for (let du = -r; du <= r; du++) {
      if ((du !== 0 || dv !== 0) && du * du + dv * dv <= limit) pairs.push(du, dv)
    }
  }
  return Int8Array.from(pairs)
}

/**
 * The lattice frame of a build axis: the two lateral axes, and a cell's layer and lateral position.
 *
 * @param {[number, number, number]} dims
 * @param {{ axis: 0 | 1 | 2, sign: 1 | -1 }} build
 */
function layerFrame(dims, build) {
  const lateral = /** @type {[number, number]} */ ([0, 1, 2].filter((a) => a !== build.axis))
  const strides = [1, dims[0], dims[0] * dims[1]]
  return {
    lateral,
    layers: dims[build.axis],
    /** @param {number} index along the axis @returns {number} layer, 0 on the plate */
    layerOf: (index) => (build.sign > 0 ? index : dims[build.axis] - 1 - index),
    /** The step in cell number from a cell to the one below it. */
    downStride: -build.sign * strides[build.axis],
    strides,
  }
}

/**
 * What each element of a grid is printed on: the elements of the layer below within the overhang fan.
 *
 * @param {VoxelGrid} grid
 * @param {{ axis: 0 | 1 | 2, sign: 1 | -1 }} build
 * @param {Int8Array} stencil {@link overhangStencil}'s.
 * @returns {{ support: Int32Array, layer: Int32Array, order: Int32Array }} `support`: `stencil.length / 2` element
 *   numbers an element (−1: empty, or outside the grid); `layer` 0 is on the plate; `order`: plate first.
 */
function supportRegions(grid, build, stencil) {
  const size = stencil.length / 2
  const { dims, elementCount: elements } = grid
  const frame = layerFrame(dims, build)
  const [ua, va] = frame.lateral
  const cellElement = elementOfCell(grid)
  const strides = frame.strides
  const support = new Int32Array(elements * size).fill(-1)
  const layer = new Int32Array(elements)
  for (let e = 0; e < elements; e++) {
    const cell = grid.elementCell[e]
    const index = [cell % dims[0], Math.floor(cell / dims[0]) % dims[1], Math.floor(cell / (dims[0] * dims[1]))]
    layer[e] = frame.layerOf(index[build.axis])
    if (layer[e] === 0) continue
    const below = cell + frame.downStride
    for (let s = 0; s < size; s++) {
      const u = index[ua] + stencil[2 * s]
      const v = index[va] + stencil[2 * s + 1]
      if (u < 0 || v < 0 || u >= dims[ua] || v >= dims[va]) continue
      support[e * size + s] = cellElement[below + stencil[2 * s] * strides[ua] + stencil[2 * s + 1] * strides[va]]
    }
  }
  const order = Int32Array.from({ length: elements }, (_, e) => e).sort((a, b) => layer[a] - layer[b])
  return { support, layer, order }
}

/**
 * Every cell of a design volume that some printable design could fill: on the plate, or over another such cell within
 * the overhang fan (`TODO/FIND-core-174`). Every printable design lies inside it, so what it does not join, none does.
 *
 * @param {VoxelGrid} grid
 * @param {OverhangFilterInput} input As {@link createOverhangFilter}'s: a `passive` cell counts as printed wherever it is.
 * @returns {Uint8Array} One an element.
 * @throws {RangeError} For a build direction not along an axis, or an angle out of range.
 */
export function printableCells(grid, input) {
  const build = buildAxisOf(input.buildDirection)
  if (build === null) throw new RangeError('printable cells: the build direction must lie along an axis of the grid (±x, ±y or ±z)')
  const stencil = overhangStencil(input.maxOverhangDeg)
  const size = stencil.length / 2
  const { support, layer, order } = supportRegions(grid, build, stencil)
  const printable = new Uint8Array(grid.elementCount)
  for (const e of order) {
    let held = layer[e] === 0 || input.passive?.[e] === 1
    for (let s = 0; s < size && !held; s++) {
      const below = support[e * size + s]
      held = below >= 0 && printable[below] === 1
    }
    if (held) printable[e] = 1
  }
  return printable
}

/**
 * @typedef {object} OverhangFilterInput
 * @property {ArrayLike<number>} buildDirection Along a grid axis.
 * @property {number} maxOverhangDeg
 * @property {Uint8Array} [passive] One an element: 1 forces the cell solid (kept, or under a load).
 */

/**
 * @typedef {object} OverhangFilter
 * @property {number} stencilSize Cells in a support region.
 * @property {(rho: Float64Array, xi: Float64Array) => void} apply Blueprint → printed density.
 *   Stores what {@link OverhangFilter.backward} needs, so call backward after the apply it is for.
 * @property {(gXi: Float64Array, gRho: Float64Array) => void} backward The gradient with respect to
 *   the printed field → with respect to the blueprint.
 */

/**
 * Langelaar's AM filter on a design volume.
 *
 * @param {VoxelGrid} grid
 * @param {OverhangFilterInput} input
 * @returns {OverhangFilter}
 * @throws {RangeError} For a build direction not along an axis, or an angle out of range.
 */
export function createOverhangFilter(grid, input) {
  const build = buildAxisOf(input.buildDirection)
  if (build === null) {
    throw new RangeError('overhang filter: the build direction must lie along an axis of the grid (±x, ±y or ±z)')
  }
  const stencil = overhangStencil(input.maxOverhangDeg)
  const size = stencil.length / 2
  const passive = input.passive ?? new Uint8Array(grid.elementCount)
  const elements = grid.elementCount
  const { support, layer, order } = supportRegions(grid, build, stencil)
  const q = SMAX_P + logOf(size) / logOf(SMAX_XI0)
  const sqrtEpsilon = Math.sqrt(SMIN_EPSILON)
  const dXiDRho = new Float64Array(elements)
  const dXiDSupport = new Float64Array(elements)
  const dSmax = new Float64Array(elements * size)
  const work = new Float64Array(elements)

  return {
    stencilSize: size,
    apply(rho, xi) {
      for (let n = 0; n < elements; n++) {
        const e = order[n]
        if (passive[e] === 1) {
          xi[e] = 1
          dXiDRho[e] = 0
          dXiDSupport[e] = 0
          continue
        }
        if (layer[e] === 0) {
          xi[e] = rho[e]
          dXiDRho[e] = 1
          dXiDSupport[e] = 0
          continue
        }
        let sum = 0
        for (let s = 0; s < size; s++) {
          const j = support[e * size + s]
          if (j >= 0) sum += powOf(xi[j], SMAX_P)
        }
        const live = sum > SMAX_MIN_SUM
        const smax = live ? powOf(sum, 1 / q) : 0
        for (let s = 0; s < size; s++) {
          const j = support[e * size + s]
          dSmax[e * size + s] = j >= 0 && live ? (SMAX_P / q) * powOf(sum, 1 / q - 1) * powOf(xi[j], SMAX_P - 1) : 0
        }
        const a = rho[e]
        const d = a - smax
        const root = Math.sqrt(d * d + SMIN_EPSILON)
        xi[e] = 0.5 * (a + smax - root + sqrtEpsilon)
        dXiDRho[e] = 0.5 * (1 - d / root)
        dXiDSupport[e] = 0.5 * (1 + d / root)
      }
    },
    backward(gXi, gRho) {
      work.set(gXi)
      for (let n = elements - 1; n >= 0; n--) {
        const e = order[n]
        const g = work[e]
        gRho[e] = g * dXiDRho[e]
        const toSupport = g * dXiDSupport[e]
        if (toSupport === 0) continue
        for (let s = 0; s < size; s++) {
          const j = support[e * size + s]
          if (j >= 0) work[j] += toSupport * dSmax[e * size + s]
        }
      }
    },
  }
}

/**
 * @typedef {object} CellField A field over a whole lattice of cells.
 * @property {Uint8Array} occupancy One a cell, cell order; non-zero is solid.
 * @property {[number, number, number]} dims
 */

/**
 * @typedef {object} OverhangCheck
 * @property {ArrayLike<number>} buildDirection Along a grid axis.
 * @property {number} maxOverhangDeg
 * @property {number} [toleranceCells] Extra lateral reach allowed, cells; default 0.
 * @property {Uint8Array} [exempt] One a cell: 1 skips it (a kept cell, drawn by the user).
 */

/**
 * Solid cells not on the plate with no solid cell below them inside the overhang fan.
 *
 * @param {CellField} field
 * @param {OverhangCheck} check
 * @returns {{ count: number, firstCell: number }} `firstCell` −1 when there are none.
 * @throws {RangeError} For a build direction not along an axis, or an angle out of range.
 */
export function overhangViolations(field, check) {
  const hanging = hangingCells(field, check).mask
  let count = 0
  let firstCell = -1
  for (let cell = 0; cell < hanging.length; cell++) {
    if (hanging[cell] === 0 || check.exempt?.[cell] === 1) continue
    if (firstCell < 0) firstCell = cell
    count += 1
  }
  return { count, firstCell }
}

/**
 * Solid cells a printer needs support for (`TODO/FIND-core-197`): over nothing, and in no gap it bridges. Half a cell more
 * reach than the angle has is allowed, since a cell stands for a surface up to half a cell from it: a step across a
 * cell's corner is the cells' rounding, a ledge of two cells is not.
 *
 * @param {CellField} field
 * @param {{ buildDirection: ArrayLike<number>, maxOverhangDeg: number, bridgeCells: number }} check `bridgeCells`: the
 *   longest straight run of cells over nothing, held at both ends, that a printer spans.
 * @returns {Uint8Array} One a cell.
 * @throws {RangeError} For a build direction not along an axis, or an angle out of range.
 */
export function unsupportedCells(field, check) {
  const { mask, frame } = hangingCells(field, { ...check, toleranceCells: 0.5 })
  const { occupancy, dims } = field
  const needs = Uint8Array.from(mask)
  for (const axis of frame.lateral) {
    const stride = frame.strides[axis]
    for (let cell = 0; cell < mask.length; cell++) {
      const at = Math.floor(cell / stride) % dims[axis]
      // A run starts just after a solid cell that is held, and must end just before one.
      if (mask[cell] === 0 || at === 0 || mask[cell - stride] === 1 || occupancy[cell - stride] === 0) continue
      let length = 1
      while (at + length < dims[axis] && mask[cell + length * stride] === 1) length += 1
      if (length > check.bridgeCells || at + length >= dims[axis] || occupancy[cell + length * stride] === 0) continue
      for (let i = 0; i < length; i++) needs[cell + i * stride] = 0
    }
  }
  return needs
}

/**
 * @param {CellField} field
 * @param {{ buildDirection: ArrayLike<number>, maxOverhangDeg: number, toleranceCells?: number }} check
 * @returns {{ mask: Uint8Array, frame: ReturnType<typeof layerFrame> }} One a cell: 1 for a solid one not on the plate, with nothing solid in its fan.
 */
function hangingCells(field, check) {
  const build = buildAxisOf(check.buildDirection)
  if (build === null) throw new RangeError('overhang check: the build direction must lie along an axis of the grid')
  overhangStencil(check.maxOverhangDeg)
  const stencil = stencilWithin(Math.tan((check.maxOverhangDeg * Math.PI) / 180) + (check.toleranceCells ?? 0))
  const { occupancy, dims } = field
  const frame = layerFrame(dims, build)
  const [ua, va] = frame.lateral
  const mask = new Uint8Array(occupancy.length)
  for (let cell = 0; cell < occupancy.length; cell++) {
    if (occupancy[cell] === 0) continue
    const index = [cell % dims[0], Math.floor(cell / dims[0]) % dims[1], Math.floor(cell / (dims[0] * dims[1]))]
    if (frame.layerOf(index[build.axis]) === 0) continue
    const below = cell + frame.downStride
    let held = false
    for (let s = 0; s < stencil.length && !held; s += 2) {
      const u = index[ua] + stencil[s]
      const v = index[va] + stencil[s + 1]
      if (u < 0 || v < 0 || u >= dims[ua] || v >= dims[va]) continue
      held = occupancy[below + stencil[s] * frame.strides[ua] + stencil[s + 1] * frame.strides[va]] !== 0
    }
    if (!held) mask[cell] = 1
  }
  return { mask, frame }
}

/**
 * Morphological opening: a solid cell survives when some placement of a structuring element that
 * holds it lies entirely in solid cells, so a member thinner than the element, whichever way it
 * runs, is removed. Never adds a cell; idempotent.
 *
 * The element is `windowCells` across: for 2, a 2 × 2 × 2 box; from 3, the cells whose centres lie
 * within (windowCells − 1) / 2 of a cell centre, a discrete ball. A ball rather than a box because
 * a box does not fit along a diagonal member as thick as it: a 45° band three cells thick across
 * holds no 3 × 3 square, but does hold the three-cell cross. Along an axis where the grid is
 * thinner than the element, the element is cut to the grid (a one-cell slab is not removed).
 *
 * @param {CellField} field
 * @param {number} windowCells A whole number from 1; 1 changes nothing.
 * @returns {Uint8Array} The opened occupancy, one a cell.
 */
export function openSolid(field, windowCells) {
  const { occupancy, dims } = field
  const w = Math.max(1, Math.round(windowCells))
  const [nx, ny, nz] = dims
  const solid = new Uint8Array(occupancy.length)
  for (let c = 0; c < occupancy.length; c++) solid[c] = occupancy[c] !== 0 ? 1 : 0
  if (w === 1) return solid
  // Offsets of the element, each axis cut to what the grid can hold.
  /** @type {number[]} */
  const offsets = []
  const radius = (w - 1) / 2
  const reach = dims.map((n) => Math.min(Math.ceil(radius), n - 1))
  if (w === 2) {
    for (let k = 0; k <= Math.min(1, nz - 1); k++) for (let j = 0; j <= Math.min(1, ny - 1); j++) for (let i = 0; i <= Math.min(1, nx - 1); i++) offsets.push(i, j, k)
  } else {
    for (let k = -reach[2]; k <= reach[2]; k++) {
      for (let j = -reach[1]; j <= reach[1]; j++) {
        for (let i = -reach[0]; i <= reach[0]; i++) if (i * i + j * j + k * k <= radius * radius + 1e-9) offsets.push(i, j, k)
      }
    }
  }
  const count = offsets.length / 3
  // Erode: the placements (anchored at cell c) that lie wholly in solid cells.
  const fits = new Uint8Array(occupancy.length)
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let ok = true
        for (let o = 0; o < count && ok; o++) {
          const a = i + offsets[3 * o]
          const b = j + offsets[3 * o + 1]
          const c = k + offsets[3 * o + 2]
          ok = a >= 0 && b >= 0 && c >= 0 && a < nx && b < ny && c < nz && solid[a + nx * (b + ny * c)] === 1
        }
        if (ok) fits[i + nx * (j + ny * k)] = 1
      }
    }
  }
  // Dilate: every cell some fitting placement covers.
  const out = new Uint8Array(occupancy.length)
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (fits[i + nx * (j + ny * k)] === 0) continue
        for (let o = 0; o < count; o++) out[i + offsets[3 * o] + nx * (j + offsets[3 * o + 1] + ny * (k + offsets[3 * o + 2]))] = 1
      }
    }
  }
  return out
}
