// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { factorLdl } from './ldl.js'

/** The upper triangle, by columns, of a small dense symmetric matrix. */
function upperOf(/** @type {number[][]} */ a) {
  const colPtr = [0]
  /** @type {number[]} */
  const rowIndex = []
  /** @type {number[]} */
  const values = []
  a.forEach((_, k) => {
    for (let i = 0; i <= k; i++) {
      if (a[i][k] === 0 && i !== k) continue
      rowIndex.push(i)
      values.push(a[i][k])
    }
    colPtr.push(rowIndex.length)
  })
  return { size: a.length, colPtr: Int32Array.from(colPtr), rowIndex: Int32Array.from(rowIndex), values: Float64Array.from(values) }
}

/** The 5-point Laplacian on an m × m grid, natural order: it fills in. */
function laplacian(/** @type {number} */ m) {
  const a = Array.from({ length: m * m }, () => new Array(m * m).fill(0))
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const r = i + m * j
    a[r][r] = 4
    if (i + 1 < m) a[r][r + 1] = a[r + 1][r] = -1
    if (j + 1 < m) a[r][r + m] = a[r + m][r] = -1
  }
  return a
}

describe('factorLdl', () => {
  it('solves a 3 × 3 system worked by hand: L = [1; ½ 1; 0 ⅖ 1], D = [4, 5, 21/5]', async () => {
    const outcome = await factorLdl(upperOf([[4, 2, 0], [2, 6, 2], [0, 2, 5]]))
    if (!outcome.ok) throw new Error(outcome.reason)
    expect(outcome.factor.entries).toBe(2)
    // A·[1, 2, 3] = [8, 20, 19]
    const x = new Float64Array(3)
    outcome.factor.solve(Float64Array.of(8, 20, 19), x)
    ;[1, 2, 3].forEach((v, i) => expect(x[i]).toBeCloseTo(v, 12))
  })

  it('solves a matrix that fills in, again and again, into the right-hand side’s own buffer', async () => {
    const a = laplacian(9)
    const outcome = await factorLdl(upperOf(a))
    if (!outcome.ok) throw new Error(outcome.reason)
    expect(outcome.factor.entries).toBeGreaterThan(2 * 9 * 8)
    for (const phase of [0, 1]) {
      const exact = a.map((_, i) => Math.sin(i + phase))
      const b = Float64Array.from(a, (row) => row.reduce((s, v, i) => s + v * exact[i], 0))
      outcome.factor.solve(b, b)
      exact.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 11))
    }
  })

  it('refuses a singular and an indefinite matrix rather than divide by a bad pivot', async () => {
    for (const a of [[[1, 1], [1, 1]], [[1, 2], [2, 1]], [[0]], [[Number.NaN]]]) {
      expect(await factorLdl(upperOf(a))).toEqual({ ok: false, reason: 'not-positive-definite' })
    }
  })

  it('refuses a factor over the memory it is given', async () => {
    expect(await factorLdl(upperOf(laplacian(9)), { maxFactorBytes: 1000 })).toEqual({ ok: false, reason: 'too-large' })
  })

  it('keeps the row list of columns that share one once, so a dense factor takes about 8 bytes an entry (TODO/perf-012)', async () => {
    // 40 dense unknowns: column j of L holds rows j + 1 … 39, the tail of column 0's list.
    const n = 40
    const a = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? n : 1 / (1 + Math.abs(i - j)))))
    // The values, one row list, and what is held once an unknown (D, a scratch vector, two starts).
    const most = 780 * 8 + 39 * 4 + (n + 1) * 24
    const outcome = await factorLdl(upperOf(a), { maxFactorBytes: most })
    if (!outcome.ok) throw new Error(outcome.reason)
    expect(outcome.factor.entries).toBe(780)
    expect(outcome.factor.bytes).toBeGreaterThanOrEqual(780 * 8 + 39 * 4)
    expect(outcome.factor.bytes).toBeLessThanOrEqual(most)
    const exact = Float64Array.from({ length: n }, (_, i) => Math.sin(i))
    const x = Float64Array.from(a, (row) => row.reduce((s, v, i) => s + v * exact[i], 0))
    outcome.factor.solve(x, x)
    exact.forEach((v, i) => expect(x[i]).toBeCloseTo(v, 12))
  })

  it('hears an abort between slices', async () => {
    const controller = new AbortController()
    /** @type {number[]} */
    const seen = []
    const outcome = await factorLdl(upperOf(laplacian(9)), {
      signal: controller.signal,
      sliceMs: 0,
      onProgress: (fraction) => {
        seen.push(fraction)
        if (seen.length === 5) controller.abort()
      },
    })
    expect(outcome).toEqual({ ok: false, reason: 'cancelled' })
    expect(seen.length).toBe(5)
  })

  it('an empty system has an empty answer', async () => {
    const outcome = await factorLdl(upperOf([]))
    if (!outcome.ok) throw new Error(outcome.reason)
    outcome.factor.solve(new Float64Array(0), new Float64Array(0))
  })
})
