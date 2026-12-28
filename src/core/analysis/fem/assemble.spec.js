// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createVoxelGrid, nodePositionMm } from '../mesh/grid.js'
import { assembleOperator, distributeForce, loadCentreMm, reactionOf } from './assemble.js'
import { hex8Stiffness } from './hex8.js'

/** A grid from a list of solid (i, j, k) cells in an nx × ny × nz box of 1 mm cells. */
function gridOf(/** @type {[number, number, number]} */ dims, /** @type {number[][]} */ solid, h = 1) {
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (const [i, j, k] of solid) occupancy[i + dims[0] * (j + dims[1] * k)] = 1
  return createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: h, dims, occupancy })
}

/** Every cell of a box. */
function boxCells(/** @type {[number, number, number]} */ dims) {
  const cells = []
  for (let k = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let i = 0; i < dims[0]; i++) cells.push([i, j, k])
  return cells
}

/** A seeded generator, so a failure reproduces. */
function random(seed = 7) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648 - 0.5
  }
}

const KE = hex8Stiffness(1, 3250, 0.35)

describe('assembleOperator', () => {
  // An L of four cells with a cell joined only at an edge: irregular on purpose.
  const grid = gridOf([3, 2, 2], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 0, 1]])

  it('numbers every free degree of freedom and leaves the held ones out (−1)', () => {
    const held = new Uint8Array(grid.nodeCount * 3)
    held[0] = 1 // node 0 along x
    held[3 * 5 + 2] = 1 // node 5 along z
    const op = assembleOperator(grid, KE, held)
    expect(op.size).toBe(grid.nodeCount * 3 - 2)
    expect(op.equationOf[0]).toBe(-1)
    expect(op.equationOf[3 * 5 + 2]).toBe(-1)
    const used = Array.from(op.equationOf).filter((e) => e >= 0).sort((a, b) => a - b)
    expect(used).toEqual(Array.from({ length: op.size }, (_, i) => i))
  })

  it('applies a symmetric K: yᵀ(K·x) = xᵀ(K·y) for random x and y', () => {
    const held = new Uint8Array(grid.nodeCount * 3)
    for (let d = 0; d < 3; d++) held[d] = 1
    const op = assembleOperator(grid, KE, held)
    const next = random()
    const x = Float64Array.from({ length: op.size }, next)
    const y = Float64Array.from({ length: op.size }, next)
    const kx = new Float64Array(op.size)
    const ky = new Float64Array(op.size)
    op.apply(x, kx)
    op.apply(y, ky)
    let a = 0, b = 0, scale = 0
    for (let i = 0; i < op.size; i++) { a += y[i] * kx[i]; b += x[i] * ky[i]; scale += Math.abs(y[i] * kx[i]) }
    expect(Math.abs(a - b)).toBeLessThan(1e-12 * scale)
  })

  it('has a diagonal equal to K applied to each unit vector, read back at its own row', () => {
    const held = new Uint8Array(grid.nodeCount * 3)
    const op = assembleOperator(grid, KE, held)
    const diagonal = op.diagonal()
    const e = new Float64Array(op.size)
    const out = new Float64Array(op.size)
    for (const i of [0, 7, op.size - 1]) {
      e.fill(0)
      e[i] = 1
      op.apply(e, out)
      expect(diagonal[i]).toBeCloseTo(out[i], 9)
    }
  })

  it('overwrites its output rather than adding to it', () => {
    const op = assembleOperator(grid, KE, new Uint8Array(grid.nodeCount * 3))
    const x = new Float64Array(op.size).fill(0.01)
    const once = new Float64Array(op.size)
    const twice = new Float64Array(op.size).fill(123)
    op.apply(x, once)
    op.apply(x, twice)
    expect(Array.from(twice)).toEqual(Array.from(once))
  })

  // Lighten's layouts turn on the last bit (`TODO/FIND-perf-017`), so taking cells together must not change one.
  it.each([1, 2, 3, 4, 5, 8, 59])('gives the very numbers of one cell after another, one row after another: %i cells', (cells) => {
    const dims = /** @type {[number, number, number]} */ ([5, 4, 3])
    const grid = gridOf(dims, boxCells(dims).slice(0, cells))
    const next = random(cells)
    // Corners held along one axis, two or three, and most not at all.
    const held = Uint8Array.from({ length: grid.nodeCount * 3 }, () => (next() > 0.35 ? 1 : 0))
    const scale = Float64Array.from({ length: cells }, (_, e) => (e % 3 === 0 ? 1e-9 : next() + 0.5))
    for (const factors of [undefined, scale]) {
      const op = assembleOperator(grid, KE, held, factors)
      const x = Float64Array.from({ length: op.size }, next)
      const expected = new Float64Array(op.size)
      for (let e = 0; e < cells; e++) {
        for (let i = 0; i < 24; i++) {
          let sum = 0
          for (let j = 0; j < 24; j++) {
            const c = op.elementDofs[24 * e + j]
            sum += KE[24 * i + j] * (c < 0 ? 0 : x[c])
          }
          const r = op.elementDofs[24 * e + i]
          if (r >= 0) expected[r] += (factors === undefined ? 1 : factors[e]) * sum
        }
      }
      const got = new Float64Array(op.size)
      op.apply(x, got)
      expect(got).toEqual(expected)
    }
  })

  it('refuses a stiffness that is not 24 × 24 and a held mask of the wrong length', () => {
    expect(() => assembleOperator(grid, new Float64Array(10), new Uint8Array(grid.nodeCount * 3))).toThrow(RangeError)
    expect(() => assembleOperator(grid, KE, new Uint8Array(3))).toThrow(RangeError)
    expect(() => assembleOperator(grid, KE, new Uint8Array(grid.nodeCount * 3), new Float64Array(2))).toThrow(RangeError)
  })

  it('scales each cell’s stiffness by its own factor (core-143): K(s) = Σ s_e·K_e, diagonal too', () => {
    const held = new Uint8Array(grid.nodeCount * 3)
    held.fill(1, 0, 9)
    const plain = assembleOperator(grid, KE, held)
    const scale = Float64Array.from([0.5, 2, 1e-9, 1, 3])
    const scaled = assembleOperator(grid, KE, held, scale)
    const next = random(3)
    const x = Float64Array.from({ length: plain.size }, next)
    const expected = new Float64Array(plain.size)
    const single = new Float64Array(grid.elementCount)
    const part = new Float64Array(plain.size)
    for (let e = 0; e < grid.elementCount; e++) {
      single.fill(0)
      single[e] = 1
      assembleOperator(grid, KE, held, single).apply(x, part)
      for (let r = 0; r < part.length; r++) expected[r] += scale[e] * part[r]
    }
    const got = new Float64Array(plain.size)
    scaled.apply(x, got)
    for (let r = 0; r < got.length; r++) expect(got[r]).toBeCloseTo(expected[r], 6)
    // All ones is the unscaled operator; the factors are read live, so changing one in place counts.
    scale.fill(1)
    const ones = new Float64Array(plain.size)
    scaled.apply(x, ones)
    plain.apply(x, got)
    for (let r = 0; r < got.length; r++) expect(ones[r]).toBeCloseTo(got[r], 9)
    scale[1] = 4
    const diagonal = scaled.diagonal()
    const plainDiagonal = plain.diagonal()
    single.fill(0)
    single[1] = 1
    const cellOne = assembleOperator(grid, KE, held, single).diagonal()
    for (let r = 0; r < diagonal.length; r++) expect(diagonal[r]).toBeCloseTo(plainDiagonal[r] + 3 * cellOne[r], 6)
  })
})

describe('distributeForce', () => {
  it('spreads a force over a loaded face by the area each node carries: 1 : 2 : 4 on a 2 × 2-cell face', () => {
    const grid = gridOf([2, 2, 1], boxCells([2, 2, 1]))
    // The top face: the nine lattice points at k = 1.
    const top = []
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) top.push(grid.nodeOfLattice[i + 3 * (j + 3 * 1)])
    const f = new Float64Array(grid.nodeCount * 3)
    const spread = distributeForce(grid, Int32Array.from(top), [0, 0, -16], f)
    expect(spread.byArea).toBe(true)
    const at = (/** @type {number} */ i, /** @type {number} */ j) => f[3 * grid.nodeOfLattice[i + 3 * (j + 3)] + 2]
    expect(at(0, 0)).toBeCloseTo(-1, 12)
    expect(at(1, 0)).toBeCloseTo(-2, 12)
    expect(at(1, 1)).toBeCloseTo(-4, 12)
    expect(at(2, 2)).toBeCloseTo(-1, 12)
    let total = 0
    for (let n = 0; n < grid.nodeCount; n++) total += f[3 * n + 2]
    expect(total).toBeCloseTo(-16, 12)
  })

  it('shares a force equally when the nodes cover no whole cell face (a point or a line of nodes)', () => {
    const grid = gridOf([2, 1, 1], boxCells([2, 1, 1]))
    const nodes = Int32Array.from([grid.nodeOfLattice[2 + 3 * (0 + 2 * 1)], grid.nodeOfLattice[2 + 3 * (1 + 2 * 1)]])
    const f = new Float64Array(grid.nodeCount * 3)
    const spread = distributeForce(grid, nodes, [0, 0, -10], f)
    expect(spread.byArea).toBe(false)
    expect(f[3 * nodes[0] + 2]).toBeCloseTo(-5, 12)
    expect(f[3 * nodes[1] + 2]).toBeCloseTo(-5, 12)
  })

  it('adds to what is already there, so two loads on one node sum', () => {
    const grid = gridOf([1, 1, 1], [[0, 0, 0]])
    const f = new Float64Array(grid.nodeCount * 3)
    distributeForce(grid, Int32Array.from([7]), [1, 0, 0], f)
    distributeForce(grid, Int32Array.from([7]), [2, 0, 0], f)
    expect(f[21]).toBe(3)
  })
})

describe('a load through a point (TODO/FIND-core-185)', () => {
  /** The end face of a 1 × 6 × 4 block of 1 mm cells, less its first row along y. */
  const grid = gridOf([1, 6, 4], boxCells([1, 6, 4]))
  /** @param {number} fromY */
  const endFrom = (fromY) => {
    const nodes = []
    for (let k = 0; k <= 4; k++) for (let j = fromY; j <= 6; j++) nodes.push(grid.nodeOfLattice[1 + 2 * (j + 7 * k)])
    return Int32Array.from(nodes)
  }
  /** The force's sum and its moment about the origin. @param {Float64Array} f */
  const resultantOf = (f) => {
    const sum = [0, 0, 0]
    const moment = [0, 0, 0]
    const p = new Float64Array(3)
    for (let n = 0; n < grid.nodeCount; n++) {
      nodePositionMm(grid, n, p)
      const [x, y, z] = f.subarray(3 * n, 3 * n + 3)
      for (let d = 0; d < 3; d++) sum[d] += f[3 * n + d]
      moment[0] += p[1] * z - p[2] * y
      moment[1] += p[2] * x - p[0] * z
      moment[2] += p[0] * y - p[1] * x
    }
    return { sum, moment }
  }
  const spreadOver = (/** @type {Int32Array} */ nodes, /** @type {[number, number, number]} */ forceN, /** @type {[number, number, number]} */ throughMm) => {
    const f = new Float64Array(grid.nodeCount * 3)
    distributeForce(grid, nodes, forceN, f, throughMm)
    return f
  }

  it('the middle of a face is its area’s', () => {
    for (const [fromY, y] of [[0, 3], [1, 3.5]]) {
      const centre = loadCentreMm(grid, endFrom(fromY))
      for (const [d, wanted] of [1, y, 2].entries()) expect(centre[d]).toBeCloseTo(wanted, 12)
    }
  })

  it('given a point, the middle is where the force is brought to: on it, or left when that cannot be done', () => {
    const onIt = loadCentreMm(grid, endFrom(1), [40, 3, 2])
    for (const [d, wanted] of [1, 3, 2].entries()) expect(onIt[d]).toBeCloseTo(wanted, 12)
    const cannot = loadCentreMm(grid, endFrom(1), [1, -20, 2])
    for (const [d, wanted] of [1, 3.5, 2].entries()) expect(cannot[d]).toBeCloseTo(wanted, 12)
  })

  it('on part of the face, the force and its moment are those of the whole face’s, whichever way it pushes', () => {
    const [x, y, z] = [1, 3, 2]
    for (const force of /** @type {[number, number, number][]} */ ([[10, 0, 0], [0, 0, -10], [3, 4, -5]])) {
      const { sum, moment } = resultantOf(spreadOver(endFrom(1), force, [x, y, z]))
      const wanted = [y * force[2] - z * force[1], z * force[0] - x * force[2], x * force[1] - y * force[0]]
      for (let d = 0; d < 3; d++) {
        expect(sum[d]).toBeCloseTo(force[d], 10)
        expect(moment[d]).toBeCloseTo(wanted[d], 10)
      }
    }
  })

  it('through its own middle, or a point straight out from it, it is spread as without one', () => {
    const plain = new Float64Array(grid.nodeCount * 3)
    distributeForce(grid, endFrom(1), [10, 0, 0], plain)
    expect(spreadOver(endFrom(1), [10, 0, 0], [1, 3.5, 2])).toEqual(plain)
    expect(spreadOver(endFrom(1), [10, 0, 0], [7, 3.5, 2])).toEqual(plain)
  })

  it('is left where it is when part of the face would have to pull while the rest pushes', () => {
    const plain = new Float64Array(grid.nodeCount * 3)
    distributeForce(grid, endFrom(1), [10, 0, 0], plain)
    expect(spreadOver(endFrom(1), [10, 0, 0], [1, 0, 2])).toEqual(plain)
  })
})

describe('reactionOf', () => {
  it('sums K·u over the held degrees of freedom: a rigid motion has no reaction, a stretch has one', () => {
    const grid = gridOf([1, 1, 1], [[0, 0, 0]])
    const held = new Uint8Array(grid.nodeCount * 3)
    const u = new Float64Array(grid.nodeCount * 3)
    for (let n = 0; n < 8; n++) { held[3 * n] = (n & 1) === 0 ? 1 : 0; u[3 * n] = 0.25 }
    expect(reactionOf(grid, KE, held, u).every((r) => Math.abs(r) < 1e-9)).toBe(true)
    // Stretch along x by 1e-3 (the x = 1 nodes move): the x = 0 face pushes back.
    for (let n = 0; n < 8; n++) u[3 * n] = (n & 1) * 1e-3
    const r = reactionOf(grid, KE, held, u)
    expect(r[0]).toBeLessThan(0)
  })
})
