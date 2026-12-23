// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { csrDiagonal, csrFromTriplets, csrMultiply, csrOperator } from './csr.js'

/**
 * Compressed sparse row storage (`TODO/FIND-core-139`): `rowPtr` (`Int32Array`, rows + 1), and per
 * stored entry a column (`Int32Array`) and a value (`Float64Array`). Assembly from (row, column,
 * value) triplets sorts each row by column and sums duplicates, which is how a finite element
 * assembly adds each element's contribution to a shared node.
 */

/** @param {import('./csr.js').CsrMatrix} m @returns {number[][]} */
function toDense(m) {
  const rows = []
  for (let i = 0; i < m.rows; i++) {
    const row = new Array(m.cols).fill(0)
    for (let k = m.rowPtr[i]; k < m.rowPtr[i + 1]; k++) row[m.colIndex[k]] += m.values[k]
    rows.push(row)
  }
  return rows
}

describe('csrFromTriplets', () => {
  it('stores typed arrays, each row sorted by column', () => {
    const m = csrFromTriplets(2, 3, [1, 0, 0, 1], [2, 2, 0, 0], [5, 3, 1, 4])
    expect(m.rowPtr).toBeInstanceOf(Int32Array)
    expect(m.colIndex).toBeInstanceOf(Int32Array)
    expect(m.values).toBeInstanceOf(Float64Array)
    expect([...m.rowPtr]).toEqual([0, 2, 4])
    expect([...m.colIndex]).toEqual([0, 2, 0, 2])
    expect([...m.values]).toEqual([1, 3, 4, 5])
    expect(toDense(m)).toEqual([[1, 0, 3], [4, 0, 5]])
  })

  it('sums duplicate triplets into one stored entry', () => {
    const m = csrFromTriplets(2, 2, [0, 0, 1, 0, 1], [1, 1, 1, 1, 0], [1, 2, 7, 4, 3])
    expect([...m.rowPtr]).toEqual([0, 1, 3])
    expect([...m.colIndex]).toEqual([1, 0, 1])
    expect([...m.values]).toEqual([7, 3, 7])
  })

  it('keeps an empty row as a repeated row pointer', () => {
    const m = csrFromTriplets(3, 3, [0, 2], [0, 2], [1, 1])
    expect([...m.rowPtr]).toEqual([0, 1, 1, 2])
    const out = Float64Array.of(9, 9, 9)
    csrMultiply(m, Float64Array.of(1, 2, 3), out)
    expect([...out]).toEqual([1, 0, 3])
  })

  it('takes typed-array triplets as well as plain arrays', () => {
    const m = csrFromTriplets(1, 1, Int32Array.of(0, 0), Int32Array.of(0, 0), Float64Array.of(0.25, 0.5))
    expect([...m.values]).toEqual([0.75])
  })

  it('builds a 0 × 0 matrix and a 1 × 1 one', () => {
    const empty = csrFromTriplets(0, 0, [], [], [])
    expect([...empty.rowPtr]).toEqual([0])
    expect(empty.values.length).toBe(0)
    const one = csrFromTriplets(1, 1, [0], [0], [4])
    expect(toDense(one)).toEqual([[4]])
  })

  it('refuses an index out of range, lengths that differ, and a bad size', () => {
    expect(() => csrFromTriplets(2, 2, [2], [0], [1])).toThrow(RangeError)
    expect(() => csrFromTriplets(2, 2, [0], [-1], [1])).toThrow(RangeError)
    expect(() => csrFromTriplets(2, 2, [0, 1], [0], [1])).toThrow(RangeError)
    expect(() => csrFromTriplets(-1, 2, [], [], [])).toThrow(RangeError)
    expect(() => csrFromTriplets(1.5, 2, [], [], [])).toThrow(RangeError)
  })

  it('refuses a non-finite value', () => {
    expect(() => csrFromTriplets(1, 1, [0], [0], [Number.NaN])).toThrow(RangeError)
  })
})

describe('csrMultiply', () => {
  it('multiplies by a vector into the buffer given, overwriting it', () => {
    // [[2 -1 0] [-1 2 -1] [0 -1 2]] · [1 2 3] = [0 0 4]
    const m = csrFromTriplets(3, 3, [0, 0, 1, 1, 1, 2, 2], [0, 1, 0, 1, 2, 1, 2], [2, -1, -1, 2, -1, -1, 2])
    const out = Float64Array.of(5, 5, 5)
    csrMultiply(m, Float64Array.of(1, 2, 3), out)
    expect(out[0]).toBeCloseTo(0, 12)
    expect(out[1]).toBeCloseTo(0, 12)
    expect(out[2]).toBeCloseTo(4, 12)
  })

  it('handles a rectangular matrix', () => {
    const m = csrFromTriplets(2, 3, [0, 1], [2, 0], [2, 3])
    const out = new Float64Array(2)
    csrMultiply(m, Float64Array.of(1, 1, 5), out)
    expect([...out]).toEqual([10, 3])
  })

  it('refuses vectors of the wrong length', () => {
    const m = csrFromTriplets(2, 3, [], [], [])
    expect(() => csrMultiply(m, new Float64Array(2), new Float64Array(2))).toThrow(RangeError)
    expect(() => csrMultiply(m, new Float64Array(3), new Float64Array(3))).toThrow(RangeError)
  })
})

describe('csrDiagonal and csrOperator', () => {
  it('reads the diagonal, 0 where a row stores none', () => {
    const m = csrFromTriplets(3, 3, [0, 0, 2], [0, 1, 2], [4, 1, 6])
    expect([...csrDiagonal(m)]).toEqual([4, 0, 6])
  })

  it('wraps a square matrix as a solver operator', () => {
    const m = csrFromTriplets(2, 2, [0, 1], [0, 1], [3, 5])
    const op = csrOperator(m)
    expect(op.size).toBe(2)
    const out = new Float64Array(2)
    op.apply(Float64Array.of(1, 2), out)
    expect([...out]).toEqual([3, 10])
    expect([...op.diagonal()]).toEqual([3, 5])
  })

  it('refuses a rectangular matrix as an operator', () => {
    expect(() => csrOperator(csrFromTriplets(2, 3, [], [], []))).toThrow(RangeError)
  })
})
