// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { PRINT_DEFAULTS } from '../../../ai/tools/printability.js'
import { createVoxelGrid } from '../mesh/grid.js'
import {
  MIN_MEMBER_MM,
  buildAxisOf,
  createDensityFilter,
  createOverhangFilter,
  openSolid,
  overhangStencil,
  overhangViolations,
  printableCells,
  unsupportedCells,
} from './filters.js'

/** @typedef {[number, number, number]} Dims */

/**
 * @param {Dims} dims
 * @param {(i: number, j: number, k: number) => boolean} [solid]
 */
function gridOf(dims, solid = () => true) {
  const [nx, ny, nz] = dims
  const occupancy = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) occupancy[i + nx * (j + ny * k)] = solid(i, j, k) ? 1 : 0
  return createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims, occupancy })
}

/** A deterministic pseudo-random sequence (no Math.random in a spec). @param {number} seed */
function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

describe('MIN_MEMBER_MM', () => {
  it('is the printing default minimum wall, so the optimiser never asks for thinner', () => {
    expect(MIN_MEMBER_MM).toBe(PRINT_DEFAULTS.minWallMm)
  })
})

describe('buildAxisOf', () => {
  it('names the axis and sign of an axis-aligned direction of any length', () => {
    expect(buildAxisOf([0, 0, 1])).toEqual({ axis: 2, sign: 1 })
    expect(buildAxisOf([0, 0, -3])).toEqual({ axis: 2, sign: -1 })
    expect(buildAxisOf([2, 0, 0])).toEqual({ axis: 0, sign: 1 })
    expect(buildAxisOf([0, -0.5, 0])).toEqual({ axis: 1, sign: -1 })
  })

  it('refuses a tilted, zero or non-finite direction (null)', () => {
    expect(buildAxisOf([0, 0.1, 1])).toBeNull()
    expect(buildAxisOf([0, 0, 0])).toBeNull()
    expect(buildAxisOf([0, NaN, 1])).toBeNull()
  })
})

describe('createDensityFilter', () => {
  it('leaves a uniform field unchanged, inside and at the edges', () => {
    const grid = gridOf([6, 5, 4])
    const filter = createDensityFilter(grid, 2.4)
    const x = new Float64Array(grid.elementCount).fill(0.37)
    const out = new Float64Array(grid.elementCount)
    filter.apply(x, out)
    for (const v of out) expect(v).toBeCloseTo(0.37, 12)
  })

  it('is the identity at a radius of one cell or less (no neighbour has weight)', () => {
    const grid = gridOf([4, 3, 2])
    const filter = createDensityFilter(grid, 1)
    const next = random(7)
    const x = Float64Array.from({ length: grid.elementCount }, next)
    const out = new Float64Array(grid.elementCount)
    filter.apply(x, out)
    for (let e = 0; e < x.length; e++) expect(out[e]).toBeCloseTo(x[e], 12)
  })

  it('weights a neighbour by max(0, r − distance), normalised per cell (Bruns & Tortorelli 2001)', () => {
    const grid = gridOf([3, 1, 1])
    const filter = createDensityFilter(grid, 1.5)
    const out = new Float64Array(3)
    filter.apply(Float64Array.from([1, 0, 0]), out)
    // Cell 0: weights 1.5 (itself) and 0.5 (cell 1) → 1.5 / 2.
    expect(out[0]).toBeCloseTo(1.5 / 2, 12)
    // Cell 1: weights 0.5, 1.5, 0.5 → 0.5 / 2.5.
    expect(out[1]).toBeCloseTo(0.5 / 2.5, 12)
    expect(out[2]).toBeCloseTo(0, 12)
  })

  it('only mixes cells of the design volume (an empty cell is not a neighbour)', () => {
    const grid = gridOf([3, 1, 1], (i) => i !== 1)
    const filter = createDensityFilter(grid, 2.5)
    const out = new Float64Array(2)
    filter.apply(Float64Array.from([1, 0]), out)
    // Cells 0 and 2 are two apart: weight 0.5 each way, 2.5 to themselves.
    expect(out[0]).toBeCloseTo(2.5 / 3, 12)
    expect(out[1]).toBeCloseTo(0.5 / 3, 12)
  })

  it('backward is the exact transpose of apply: ⟨H·x, g⟩ = ⟨x, Hᵀ·g⟩', () => {
    const grid = gridOf([5, 4, 3], (i, j, k) => (i + j + k) % 7 !== 3)
    const filter = createDensityFilter(grid, 2.2)
    const next = random(11)
    const x = Float64Array.from({ length: grid.elementCount }, next)
    const g = Float64Array.from({ length: grid.elementCount }, next)
    const hx = new Float64Array(grid.elementCount)
    const htg = new Float64Array(grid.elementCount)
    filter.apply(x, hx)
    filter.backward(g, htg)
    let left = 0
    let right = 0
    for (let e = 0; e < x.length; e++) {
      left += hx[e] * g[e]
      right += x[e] * htg[e]
    }
    expect(left).toBeCloseTo(right, 10)
  })

  // Lighten's layouts turn on the last bit (`TODO/FIND-perf-017`), so the order of the neighbours is part of the result.
  it.each(/** @type {[string, Dims, number][]} */ ([
    ['a plane of columns', [9, 1, 7], 3.1],
    ['a body', [6, 5, 4], 2.4],
    ['a radius longer than the grid', [3, 2, 4], 6.5],
  ]))('adds the neighbours up layer by layer, row by row: %s', (_name, dims, radius) => {
    const grid = gridOf(dims, (i, j, k) => (i + 2 * j + 3 * k) % 5 !== 0)
    const elements = grid.elementCount
    const at = Array.from(grid.elementCell, (cell) => [cell % dims[0], Math.floor(cell / dims[0]) % dims[1], Math.floor(cell / (dims[0] * dims[1]))])
    const weight = (/** @type {number} */ e, /** @type {number} */ n) => Math.max(0, radius - Math.sqrt((at[n][0] - at[e][0]) ** 2 + (at[n][1] - at[e][1]) ** 2 + (at[n][2] - at[e][2]) ** 2))
    const next = random(5)
    const x = Float64Array.from({ length: elements }, next)
    const rowSum = new Float64Array(elements)
    const applied = new Float64Array(elements)
    const back = new Float64Array(elements)
    // Elements are numbered in that order.
    for (let e = 0; e < elements; e++) for (let n = 0; n < elements; n++) rowSum[e] += weight(e, n)
    for (let e = 0; e < elements; e++) {
      for (let n = 0; n < elements; n++) {
        applied[e] += weight(e, n) * x[n]
        back[e] += (weight(e, n) * x[n]) / rowSum[n]
      }
      applied[e] /= rowSum[e]
    }
    const filter = createDensityFilter(grid, radius)
    const out = new Float64Array(elements)
    filter.apply(x, out)
    expect(out).toEqual(applied)
    filter.backward(x, out)
    expect(out).toEqual(back)
  })

  it('refuses a radius that is not a positive finite number', () => {
    const grid = gridOf([2, 2, 2])
    expect(() => createDensityFilter(grid, 0)).toThrow(RangeError)
    expect(() => createDensityFilter(grid, Number.NaN)).toThrow(RangeError)
  })
})

describe('overhangStencil', () => {
  it('at 45° is the five-cell cross below (Langelaar 2016, 3D)', () => {
    const offsets = overhangStencil(45)
    expect(offsets.length / 2).toBe(5)
  })

  it('at 0° is the one cell straight below, at 60° the 3 × 3 block', () => {
    expect(overhangStencil(0).length / 2).toBe(1)
    expect(overhangStencil(60).length / 2).toBe(9)
  })

  it('refuses a negative angle, 90° and beyond, and NaN', () => {
    expect(() => overhangStencil(-1)).toThrow(RangeError)
    expect(() => overhangStencil(90)).toThrow(RangeError)
    expect(() => overhangStencil(Number.NaN)).toThrow(RangeError)
  })
})

describe('createOverhangFilter (Langelaar AM filter)', () => {
  it('prints the bottom layer as drawn, and a fully solid block as fully solid', () => {
    const grid = gridOf([4, 4, 5])
    const filter = createOverhangFilter(grid, { buildDirection: [0, 0, 1], maxOverhangDeg: 45 })
    const rho = new Float64Array(grid.elementCount).fill(1)
    const xi = new Float64Array(grid.elementCount)
    filter.apply(rho, xi)
    for (const v of xi) expect(v).toBeGreaterThan(0.99)
    rho.fill(0.3)
    filter.apply(rho, xi)
    // Layer 0 (k = 0) is on the plate: printed density = blueprint density.
    for (let e = 0; e < 16; e++) expect(xi[e]).toBeCloseTo(0.3, 12)
  })

  it('erases a ledge that sticks out over nothing, past the 45° fan of its support', () => {
    // A column at i = 0 up to k = 3, and a ledge along x at k = 3: i = 1 is within 45° of the
    // column's top-but-one, i = 2 and beyond are not.
    const grid = gridOf([6, 1, 4])
    const filter = createOverhangFilter(grid, { buildDirection: [0, 0, 1], maxOverhangDeg: 45 })
    const rho = new Float64Array(grid.elementCount)
    for (let k = 0; k < 4; k++) rho[0 + 6 * k] = 1
    for (let i = 0; i < 6; i++) rho[i + 6 * 3] = 1
    const xi = new Float64Array(grid.elementCount)
    filter.apply(rho, xi)
    expect(xi[0 + 6 * 3]).toBeGreaterThan(0.9)
    expect(xi[1 + 6 * 3]).toBeGreaterThan(0.9)
    for (let i = 2; i < 6; i++) expect(xi[i + 6 * 3]).toBeLessThan(0.05)
  })

  it('keeps a 45° staircase, and lets the build direction point down an axis', () => {
    const grid = gridOf([5, 1, 5])
    /** @type {[[number, number, number], (k: number) => number][]} */
    const cases = [
      [[0, 0, 1], (k) => k],
      [[0, 0, -1], (k) => 4 - k],
    ]
    for (const [direction, layerOf] of cases) {
      const filter = createOverhangFilter(grid, { buildDirection: direction, maxOverhangDeg: 45 })
      const rho = new Float64Array(grid.elementCount)
      for (let k = 0; k < 5; k++) rho[layerOf(k) + 5 * k] = 1
      const xi = new Float64Array(grid.elementCount)
      filter.apply(rho, xi)
      for (let k = 0; k < 5; k++) expect(xi[layerOf(k) + 5 * k]).toBeGreaterThan(0.99)
    }
  })

  it('a kept cell prints whatever is below it, and supports what is above it', () => {
    const grid = gridOf([3, 1, 4])
    const passive = new Uint8Array(grid.elementCount)
    passive[1 + 3 * 2] = 1 // floating kept cell at layer 2
    const filter = createOverhangFilter(grid, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, passive })
    const rho = new Float64Array(grid.elementCount)
    rho[1 + 3 * 3] = 1 // the cell on top of it
    const xi = new Float64Array(grid.elementCount)
    filter.apply(rho, xi)
    expect(xi[1 + 3 * 2]).toBe(1)
    expect(xi[1 + 3 * 3]).toBeGreaterThan(0.99)
  })

  it('backward matches central finite differences of a weighted sum of the printed field', () => {
    const grid = gridOf([4, 3, 4], (i, j, k) => !(i === 3 && j === 2 && k === 1))
    const passive = new Uint8Array(grid.elementCount)
    passive[5] = 1
    const filter = createOverhangFilter(grid, { buildDirection: [0, 1, 0], maxOverhangDeg: 45, passive })
    const next = random(3)
    const rho = Float64Array.from({ length: grid.elementCount }, () => 0.1 + 0.8 * next())
    const weight = Float64Array.from({ length: grid.elementCount }, () => next() - 0.3)
    const xi = new Float64Array(grid.elementCount)
    filter.apply(rho, xi)
    const gradient = new Float64Array(grid.elementCount)
    filter.backward(weight, gradient)
    const f = () => {
      filter.apply(rho, xi)
      let s = 0
      for (let e = 0; e < xi.length; e++) s += weight[e] * xi[e]
      return s
    }
    const step = 1e-6
    for (let e = 0; e < grid.elementCount; e++) {
      const keep = rho[e]
      rho[e] = keep + step
      const up = f()
      rho[e] = keep - step
      const down = f()
      rho[e] = keep
      expect(gradient[e]).toBeCloseTo((up - down) / (2 * step), 5)
    }
  })

  it('stays finite over a support that is all but empty: a denormal sum is no support, not NaN (ai-081)', () => {
    // Layer 0 is nearly empty: one cell at 1e-8 (its 40th power, 1e-320, is a denormal) and two at
    // exactly 0. Before, the smooth maximum's derivative was Infinity · 0 = NaN there, and the
    // optimiser's next solve went non-finite.
    const grid = gridOf([3, 1, 2])
    const filter = createOverhangFilter(grid, { buildDirection: [0, 0, 1], maxOverhangDeg: 45 })
    const rho = Float64Array.from([1e-8, 0, 0, 0.5, 0.5, 0.5])
    const xi = new Float64Array(grid.elementCount)
    filter.apply(rho, xi)
    for (const v of xi) expect(Number.isFinite(v)).toBe(true)
    // Unsupported: the layer above prints as next to nothing (the smooth minimum’s floor, √ε / 2).
    for (let e = 3; e < 6; e++) expect(xi[e]).toBeLessThan(0.01)
    const gradient = new Float64Array(grid.elementCount)
    filter.backward(new Float64Array(grid.elementCount).fill(1), gradient)
    for (const g of gradient) expect(Number.isFinite(g)).toBe(true)
  })

  it('refuses a tilted build direction (the filter works layer by layer on the grid)', () => {
    const grid = gridOf([2, 2, 2])
    expect(() => createOverhangFilter(grid, { buildDirection: [0, 1, 1], maxOverhangDeg: 45 })).toThrow(RangeError)
  })
})

describe('printableCells (TODO/FIND-core-174)', () => {
  /** A column at i = 0, and an arm two cells deep out from its top, i = 0…7. */
  const gallows = gridOf([8, 1, 6], (i, _, k) => i === 0 || k >= 4)
  /** @param {Uint8Array} cells @param {number} k The cells of a row, as 0 and 1. */
  const row = (cells, k) => Array.from({ length: 8 }, (_, i) => gallows.elementCell.findIndex((cell) => cell === i + 8 * k)).map((e) => (e < 0 ? '.' : cells[e])).join('')

  it('is what stands on the plate and the 45° fan over it: one cell more of the arm a layer', () => {
    const cells = printableCells(gallows, { buildDirection: [0, 0, 1], maxOverhangDeg: 45 })
    expect([3, 4, 5].map((k) => row(cells, k))).toEqual(['1.......', '11000000', '11100000'])
  })

  it('is everything when the part is turned over, the arm on the plate', () => {
    expect(printableCells(gallows, { buildDirection: [0, 0, -1], maxOverhangDeg: 45 }).every((cell) => cell === 1)).toBe(true)
  })

  it('takes a kept cell as printed wherever it is, as the filter does, with what stands on it', () => {
    const passive = new Uint8Array(gallows.elementCount)
    passive[gallows.elementCell.findIndex((cell) => cell === 6 + 8 * 4)] = 1
    const cells = printableCells(gallows, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, passive })
    expect([4, 5].map((k) => row(cells, k))).toEqual(['11000010', '11100111'])
  })

  it('refuses a tilted build direction', () => {
    expect(() => printableCells(gallows, { buildDirection: [0, 1, 1], maxOverhangDeg: 45 })).toThrow(RangeError)
  })
})

describe('overhangViolations', () => {
  it('counts cells with nothing below them inside the allowed fan', () => {
    const dims = /** @type {Dims} */ ([6, 1, 3])
    const occupancy = new Uint8Array(18)
    occupancy[0] = 1 // (0, 0, 0)
    occupancy[1 + 6] = 1 // (1, 0, 1): one step out, fine at 45°
    occupancy[3 + 12] = 1 // (3, 0, 2): two steps out from (1, 0, 1)
    const strict = overhangViolations({ occupancy, dims }, { buildDirection: [0, 0, 1], maxOverhangDeg: 45 })
    expect(strict.count).toBe(1)
    expect(strict.firstCell).toBe(3 + 12)
    const tolerant = overhangViolations({ occupancy, dims }, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, toleranceCells: 1 })
    expect(tolerant.count).toBe(0)
  })

  it('skips exempt (kept) cells', () => {
    const dims = /** @type {Dims} */ ([3, 1, 2])
    const occupancy = Uint8Array.from([0, 0, 0, 0, 0, 1])
    const exempt = Uint8Array.from([0, 0, 0, 0, 0, 1])
    expect(overhangViolations({ occupancy, dims }, { buildDirection: [0, 0, 1], maxOverhangDeg: 45 }).count).toBe(1)
    expect(overhangViolations({ occupancy, dims }, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, exempt }).count).toBe(0)
  })
})

describe('unsupportedCells (TODO/FIND-core-197)', () => {
  /** What needs support of a picture's cells, the bed at the foot: `#` for one that does. @param {string[]} rows Top layer first. @param {number} [bridgeCells] */
  const drawn = (rows, bridgeCells = 4) => {
    const dims = /** @type {Dims} */ ([rows[0].length, 1, rows.length])
    const occupancy = Uint8Array.from([...rows].reverse().join(''), (cell) => (cell === 'o' ? 1 : 0))
    const mask = unsupportedCells({ occupancy, dims }, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, bridgeCells })
    return rows.map((row, r) => Array.from(row, (cell, i) => (mask[i + dims[0] * (rows.length - 1 - r)] === 1 ? '#' : cell)).join(''))
  }

  it('is a ledge over nothing, past the one cell a layer that 45° allows', () => {
    expect(drawn(['oooooo', 'oo....', 'oo....'])).toEqual(['ooo###', 'oo....', 'oo....'])
  })

  it('is not a gap the printer bridges, held at both ends, and is all of a wider one', () => {
    expect(drawn(['oooooooo', 'o......o'])).toEqual(['oooooooo', 'o......o'])
    expect(drawn(['ooooooooo', 'o.......o'])).toEqual(['oo#####oo', 'o.......o'])
  })

  it('is not what lies on the bed, and is what floats free of it or runs off the edge of the cells', () => {
    expect(drawn(['oooo'])).toEqual(['oooo'])
    expect(drawn(['oo..', '....'])).toEqual(['##..', '....'])
    expect(drawn(['ooooo', '..o..'])).toEqual(['#ooo#', '..o..'])
  })

  it('takes a step across a cell’s corner for the cells’ own rounding, and one of two cells for a ledge', () => {
    /** @param {number} at The upper cell, along both axes. */
    const steps = (at) => {
      const occupancy = new Uint8Array(18)
      occupancy[0] = 1
      occupancy[9 + at * 4] = 1
      return unsupportedCells({ occupancy, dims: [3, 3, 2] }, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, bridgeCells: 4 }).reduce((sum, flag) => sum + flag, 0)
    }
    expect([0, 1, 2].map(steps)).toEqual([0, 0, 1])
  })

  it('judges each of the six ways up alike', () => {
    // The first picture's ledge, laid along each pair of axes.
    for (const axis of [0, 1, 2]) {
      for (const sign of [1, -1]) {
        const dims = /** @type {Dims} */ ([6, 6, 6])
        dims[axis] = 3
        const strides = [1, dims[0], dims[0] * dims[1]]
        const across = strides[(axis + 1) % 3]
        const occupancy = new Uint8Array(108)
        for (let layer = 0; layer < 3; layer++) for (let i = 0; i < (layer === 2 ? 6 : 2); i++) occupancy[(sign > 0 ? layer : 2 - layer) * strides[axis] + i * across] = 1
        const up = [0, 0, 0]
        up[axis] = sign
        const mask = unsupportedCells({ occupancy, dims }, { buildDirection: up, maxOverhangDeg: 45, bridgeCells: 4 })
        expect(mask.reduce((sum, flag) => sum + flag, 0)).toBe(3)
        for (const i of [3, 4, 5]) expect(mask[(sign > 0 ? 2 : 0) * strides[axis] + i * across]).toBe(1)
      }
    }
  })

  it('refuses a tilted build direction', () => {
    expect(() => unsupportedCells({ occupancy: new Uint8Array(1), dims: [1, 1, 1] }, { buildDirection: [0, 1, 1], maxOverhangDeg: 45, bridgeCells: 4 })).toThrow(RangeError)
  })
})

describe('openSolid (minimum member size)', () => {
  it('removes a member thinner than the window and keeps a thick one whole', () => {
    // 8 × 6 × 1: a 3-wide bar along x (j = 0..2) and a 1-wide bar (j = 4).
    const dims = /** @type {Dims} */ ([8, 6, 1])
    const occupancy = new Uint8Array(48)
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 3; j++) occupancy[i + 8 * j] = 1
      occupancy[i + 8 * 4] = 1
    }
    const opened = openSolid({ occupancy, dims }, 2)
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 3; j++) expect(opened[i + 8 * j]).toBe(1)
      expect(opened[i + 8 * 4]).toBe(0)
    }
  })

  it('limits the window to the grid along a thin axis (a one-cell slab survives)', () => {
    const dims = /** @type {Dims} */ ([4, 4, 1])
    const occupancy = new Uint8Array(16).fill(1)
    const opened = openSolid({ occupancy, dims }, 2)
    expect(Array.from(opened)).toEqual(Array.from(occupancy))
    // At 3 the element is the cross, cut to the slab: only the four corners are too sharp for it.
    const ball = openSolid({ occupancy, dims }, 3)
    expect(ball.reduce((a, b) => a + b, 0)).toBe(12)
  })

  it('keeps a 45° member as thick as the window across, which a box would remove', () => {
    // A diagonal band in a 14 × 14 slab: cells with |i − j| ≤ 2, about 3.5 cells thick across.
    const dims = /** @type {Dims} */ ([14, 14, 1])
    const occupancy = new Uint8Array(196)
    for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) if (Math.abs(i - j) <= 2) occupancy[i + 14 * j] = 1
    const opened = openSolid({ occupancy, dims }, 3)
    for (let t = 2; t < 12; t++) expect(opened[t + 14 * t]).toBe(1)
    // A band |i − j| ≤ 0 (one cell, 0.7 across) goes.
    const thin = new Uint8Array(196)
    for (let t = 0; t < 14; t++) thin[t + 14 * t] = 1
    expect(openSolid({ occupancy: thin, dims }, 3).reduce((a, b) => a + b, 0)).toBe(0)
  })

  it('is idempotent and never adds a cell', () => {
    const dims = /** @type {Dims} */ ([7, 6, 5])
    const next = random(5)
    const occupancy = Uint8Array.from({ length: 210 }, () => (next() < 0.6 ? 1 : 0))
    const once = openSolid({ occupancy, dims }, 2)
    const twice = openSolid({ occupancy: once, dims }, 2)
    expect(Array.from(twice)).toEqual(Array.from(once))
    for (let c = 0; c < 210; c++) expect(once[c]).toBeLessThanOrEqual(occupancy[c])
  })
})
