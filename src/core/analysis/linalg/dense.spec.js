// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { axpy, denseMultiply, denseOperator, dot, norm2, xpby } from './dense.js'

/**
 * The dense kernels the solver runs on (`TODO/FIND-core-139`): vector operations on `Float64Array`s
 * that write into a buffer the caller owns, and a small row-major dense matrix used for reference
 * systems and the few-hundred-unknown solves (a vortex lattice) that do not need a sparse one.
 */

describe('vector kernels', () => {
  it('takes the dot product and the Euclidean norm', () => {
    const a = Float64Array.of(1, 2, 3)
    const b = Float64Array.of(4, -5, 6)
    expect(dot(a, b)).toBeCloseTo(12, 12)
    expect(norm2(Float64Array.of(3, 4))).toBeCloseTo(5, 12)
  })

  it('returns 0 for empty vectors', () => {
    expect(dot(new Float64Array(0), new Float64Array(0))).toBe(0)
    expect(norm2(new Float64Array(0))).toBe(0)
  })

  it('adds a scaled vector in place (y += alpha·x) and writes nothing else', () => {
    const y = Float64Array.of(1, 1, 1)
    axpy(2, Float64Array.of(1, 2, 3), y)
    expect([...y]).toEqual([3, 5, 7])
  })

  it('scales and adds the other way round (y = x + beta·y)', () => {
    const y = Float64Array.of(1, 2, 3)
    xpby(Float64Array.of(10, 10, 10), 0.5, y)
    expect([...y]).toEqual([10.5, 11, 11.5])
  })

  it('refuses vectors of different lengths', () => {
    expect(() => dot(new Float64Array(2), new Float64Array(3))).toThrow(RangeError)
    expect(() => axpy(1, new Float64Array(2), new Float64Array(3))).toThrow(RangeError)
    expect(() => xpby(new Float64Array(2), 1, new Float64Array(3))).toThrow(RangeError)
  })
})

describe('dense matrix', () => {
  it('multiplies a row-major matrix by a vector into the buffer given', () => {
    // [[1 2] [3 4]] · [5 6] = [17 39]
    const out = new Float64Array(2)
    denseMultiply(2, Float64Array.of(1, 2, 3, 4), Float64Array.of(5, 6), out)
    expect(out[0]).toBeCloseTo(17, 12)
    expect(out[1]).toBeCloseTo(39, 12)
  })

  it('makes an operator with the size, an apply(x, out) and the diagonal', () => {
    const op = denseOperator(2, Float64Array.of(2, -1, -1, 2))
    expect(op.size).toBe(2)
    const out = new Float64Array(2)
    op.apply(Float64Array.of(1, 1), out)
    expect([...out]).toEqual([1, 1])
    expect([...op.diagonal()]).toEqual([2, 2])
  })

  it('refuses a value array of the wrong size, and wrong-length vectors', () => {
    expect(() => denseOperator(2, new Float64Array(3))).toThrow(RangeError)
    expect(() => denseMultiply(2, new Float64Array(4), new Float64Array(3), new Float64Array(2))).toThrow(RangeError)
  })

  it('handles a 0 × 0 matrix', () => {
    const op = denseOperator(0, new Float64Array(0))
    expect(() => op.apply(new Float64Array(0), new Float64Array(0))).not.toThrow()
    expect(op.diagonal().length).toBe(0)
  })
})
