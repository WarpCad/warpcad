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

/**
 * One row and one column at a time, as `factorLdl` was before it took blocks (`TODO/perf-015`): the rounding it must keep.
 *
 * @param {import('./ldl.js').UpperColumns} matrix
 */
function rowByRow({ size: n, colPtr, rowIndex, values }) {
  const parent = new Int32Array(n).fill(-1)
  /** @type {{ row: number, l: number }[][]} */
  const columns = Array.from({ length: n }, () => [])
  const d = new Float64Array(n)
  const y = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    const seen = new Set([k])
    /** @type {number[]} */
    let pattern = []
    for (let p = colPtr[k]; p < colPtr[k + 1]; p++) {
      y[rowIndex[p]] += values[p]
      const path = []
      for (let i = rowIndex[p]; !seen.has(i); i = parent[i]) {
        if (parent[i] === -1) parent[i] = k
        path.push(i)
        seen.add(i)
      }
      pattern = [...path, ...pattern]
    }
    d[k] = y[k]
    y[k] = 0
    for (const i of pattern) {
      const yi = y[i]
      y[i] = 0
      for (const { row, l } of columns[i]) y[row] -= l * yi
      const l = yi / d[i]
      d[k] -= l * yi
      columns[i].push({ row: k, l })
    }
  }
  return {
    entries: columns.reduce((sum, column) => sum + column.length, 0),
    solve(/** @type {Float64Array} */ b) {
      const x = b.slice()
      for (let j = 0; j < n; j++) for (const { row, l } of columns[j]) x[row] -= l * x[j]
      for (let j = 0; j < n; j++) x[j] /= d[j]
      for (let j = n - 1; j >= 0; j--) for (const { row, l } of columns[j]) x[j] -= l * x[row]
      return x
    },
  }
}

/**
 * Bricks of nodes with three unknowns each, all joined to their neighbours, the unknowns `isHeld` left out. The numbers
 * have no pattern, so a subtraction out of order shows in the last bits.
 *
 * @param {[number, number, number]} dims Nodes along each axis.
 * @param {(node: number, axis: number) => boolean} isHeld
 */
function bricks([nx, ny, nz], isHeld) {
  /** @type {{ at: number[], axis: number }[]} */
  const unknowns = []
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    for (let axis = 0; axis < 3; axis++) if (!isHeld(x + nx * (y + ny * z), axis)) unknowns.push({ at: [x, y, z], axis })
  }
  const a = unknowns.map(() => new Array(unknowns.length).fill(0))
  unknowns.forEach((p, i) => unknowns.forEach((q, j) => {
    if (j < i || p.at.some((v, axis) => Math.abs(v - q.at[axis]) > 1)) return
    a[i][j] = a[j][i] = i === j ? 90 + Math.sin(i) : Math.sin(12.9898 * i + 78.233 * j)
  }))
  return upperOf(a)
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

  it.each([
    ['every node free, so all rows go three at a time', () => false],
    ['a face free to slide, so some nodes have two unknowns', (/** @type {number} */ node, /** @type {number} */ axis) => node % 5 === 0 && axis === 2],
    ['nodes with one, two and three unknowns', (/** @type {number} */ node, /** @type {number} */ axis) => node % 3 < axis],
    ['nodes with one unknown each', (/** @type {number} */ _, /** @type {number} */ axis) => axis > 0],
  ])('gives the last bit of working one row and one column at a time: %s (TODO/perf-015)', async (_, isHeld) => {
    const matrix = bricks([5, 4, 3], isHeld)
    const outcome = await factorLdl(matrix)
    if (!outcome.ok) throw new Error(outcome.reason)
    const reference = rowByRow(matrix)
    expect(outcome.factor.entries).toBe(reference.entries)
    for (let j = 0; j < matrix.size; j++) {
      const b = Float64Array.from({ length: matrix.size }, (_, i) => (i === j ? 1 : Math.cos(i * j)))
      const x = new Float64Array(matrix.size)
      outcome.factor.solve(b, x)
      // Exact: one bit out fails.
      expect(x).toEqual(reference.solve(b))
    }
  })

  it('keeps apart two neighbouring columns that do not share a row list, whatever order a column’s entries come in (TODO/perf-015)', async () => {
    // Column 2 of L has the one row 5, and column 3, next to it, the rows 4 and 5: their lists are neighbours in memory.
    // Row 5's entries bring in 3 before 2, so its walk has 2 and then 3.
    const matrix = {
      size: 6,
      colPtr: Int32Array.of(0, 1, 2, 3, 4, 6, 9),
      rowIndex: Int32Array.of(0, 1, 2, 3, 3, 4, 3, 2, 5),
      values: Float64Array.of(7, 7, 7, 7, 0.3, 7, 0.7, 0.9, 7),
    }
    const outcome = await factorLdl(matrix)
    if (!outcome.ok) throw new Error(outcome.reason)
    const b = Float64Array.of(1, 2, 3, 4, 5, 6)
    const x = new Float64Array(6)
    outcome.factor.solve(b, x)
    expect(x).toEqual(rowByRow(matrix).solve(b))
  })

  it.each([0, 1, 2])('refuses a bad pivot in row %i of three done together (TODO/perf-015)', async (bad) => {
    // Two nodes of three unknowns. The second node's pivots are 9 or so until one is spoilt.
    /** @type {number[][]} */
    const a = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i === j ? 9 : 1)))
    expect((await factorLdl(upperOf(a))).ok).toBe(true)
    a[3 + bad][3 + bad] = 0.1
    expect(await factorLdl(upperOf(a))).toEqual({ ok: false, reason: 'not-positive-definite' })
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
