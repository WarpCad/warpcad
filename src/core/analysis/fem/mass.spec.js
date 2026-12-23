// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createVoxelGrid, gridVolumeMm3 } from '../mesh/grid.js'
import { addPointMassTonnes, gramsToTonnes, lumpedMassTonnes } from './mass.js'

/** A grid of an nx × ny × nz box of cells of side h, from a predicate on (i, j, k). */
function gridOf(/** @type {[number, number, number]} */ dims, h = 1, solid = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => true) {
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let i = 0; i < dims[0]; i++) {
    occupancy[i + dims[0] * (j + dims[1] * k)] = solid(i, j, k) ? 1 : 0
  }
  return createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: h, dims, occupancy })
}

/** The node at lattice point (i, j, k). */
function nodeAt(/** @type {import('../mesh/grid.js').VoxelGrid} */ grid, /** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) {
  const [nx, ny] = grid.dims
  return grid.nodeOfLattice[i + (nx + 1) * (j + (ny + 1) * k)]
}

const sum = (/** @type {ArrayLike<number>} */ a) => Array.from(a).reduce((s, v) => s + v, 0)

const RHO = 1.24e-9 // t/mm³, PLA (1.24 g/cm³)

describe('gramsToTonnes', () => {
  it('1 g is 1e-6 t, the N–mm–MPa system’s mass unit', () => {
    expect(gramsToTonnes(30)).toBeCloseTo(3e-5, 18)
    expect(gramsToTonnes(0)).toBe(0)
  })
})

describe('lumpedMassTonnes: each cell’s mass, an eighth to each corner', () => {
  it('one cell: every corner carries ρ·h³ / 8', () => {
    const h = 2
    const grid = gridOf([1, 1, 1], h)
    const mass = lumpedMassTonnes(grid, RHO)
    expect(mass.length).toBe(8)
    for (const m of mass) expect(m).toBeCloseTo((RHO * h ** 3) / 8, 20)
  })

  it('two cells side by side: the four shared nodes carry two eighths, the rest one', () => {
    const grid = gridOf([2, 1, 1], 1)
    const mass = lumpedMassTonnes(grid, RHO)
    for (const j of [0, 1]) for (const k of [0, 1]) {
      expect(mass[nodeAt(grid, 1, j, k)]).toBeCloseTo(RHO / 4, 20)
      expect(mass[nodeAt(grid, 0, j, k)]).toBeCloseTo(RHO / 8, 20)
      expect(mass[nodeAt(grid, 2, j, k)]).toBeCloseTo(RHO / 8, 20)
    }
  })

  it('the total is ρ times the solid volume, for an L-shaped body with a hole', () => {
    const grid = gridOf([5, 4, 3], 0.5, (i, j, k) => !(i > 2 && j > 1) && !(i === 1 && j === 1))
    const mass = lumpedMassTonnes(grid, RHO)
    expect(sum(mass) / (RHO * gridVolumeMm3(grid))).toBeCloseTo(1, 12)
  })

  it('refuses a density that is not a positive number of t/mm³', () => {
    const grid = gridOf([1, 1, 1])
    expect(() => lumpedMassTonnes(grid, 0)).toThrow(RangeError)
    expect(() => lumpedMassTonnes(grid, -1e-9)).toThrow(RangeError)
    expect(() => lumpedMassTonnes(grid, Number.NaN)).toThrow(RangeError)
  })
})

describe('addPointMassTonnes: a point mass (a motor) spread over its nodes', () => {
  it('over a whole 2 × 2-cell face, by the area each node carries: corners 1/16, edges 2/16, centre 4/16', () => {
    const grid = gridOf([1, 2, 2], 1)
    const face = []
    for (let k = 0; k <= 2; k++) for (let j = 0; j <= 2; j++) face.push(nodeAt(grid, 1, j, k))
    const mass = new Float64Array(grid.nodeCount)
    const m = 3e-5
    const spread = addPointMassTonnes(grid, face, m, mass)
    expect(spread.byArea).toBe(true)
    expect(mass[nodeAt(grid, 1, 0, 0)]).toBeCloseTo(m / 16, 20)
    expect(mass[nodeAt(grid, 1, 1, 0)]).toBeCloseTo((2 * m) / 16, 20)
    expect(mass[nodeAt(grid, 1, 1, 1)]).toBeCloseTo((4 * m) / 16, 20)
    expect(sum(mass) / m).toBeCloseTo(1, 12)
    // Nodes off the face get nothing.
    expect(mass[nodeAt(grid, 0, 1, 1)]).toBe(0)
  })

  it('on one node, all of it lands there; it adds to what is already there', () => {
    const grid = gridOf([1, 1, 1])
    const mass = lumpedMassTonnes(grid, RHO)
    const before = mass[3]
    const spread = addPointMassTonnes(grid, [3], 1e-5, mass)
    expect(spread.byArea).toBe(false)
    expect(mass[3] - before).toBeCloseTo(1e-5, 20)
  })

  it('on a line of nodes that covers no whole face, shared equally', () => {
    const grid = gridOf([2, 1, 1])
    const line = [nodeAt(grid, 0, 0, 0), nodeAt(grid, 1, 0, 0), nodeAt(grid, 2, 0, 0)]
    const mass = new Float64Array(grid.nodeCount)
    addPointMassTonnes(grid, line, 3e-6, mass)
    for (const n of line) expect(mass[n]).toBeCloseTo(1e-6, 20)
  })

  it('refuses an empty node list, a node outside the grid, and a mass that is not a positive number', () => {
    const grid = gridOf([1, 1, 1])
    const mass = new Float64Array(grid.nodeCount)
    expect(() => addPointMassTonnes(grid, [], 1e-5, mass)).toThrow(RangeError)
    expect(() => addPointMassTonnes(grid, [8], 1e-5, mass)).toThrow(RangeError)
    expect(() => addPointMassTonnes(grid, [0], 0, mass)).toThrow(RangeError)
    expect(() => addPointMassTonnes(grid, [0], -1, mass)).toThrow(RangeError)
  })
})
