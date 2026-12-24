// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A sparse direct factorisation, P·A·Pᵀ = L·D·Lᵀ, for a symmetric positive-definite A that many
 * right-hand sides are solved against (`TODO/perf-011`). `./pcg.js` is the better solver for one
 * right-hand side on a solid body; on a thin part it takes a thousand iterations a solve, and a
 * factor is paid for once (`docs/decisions/3d-print-analysis.md`, "Direct solver").
 *
 * The algorithm is the simplicial up-looking LDLᵀ of T. A. Davis, *Direct Methods for Sparse Linear
 * Systems* (SIAM 2006), ch. 4: an elimination tree, the count of each column of L, then one row of L
 * at a time. The caller orders the unknowns, since only it knows the mesh.
 *
 * - **Its size is known before it is paid for.** The counts give L's memory exactly, so a factor over
 *   `maxFactorBytes` is refused before anything of that size is allocated.
 * - **It can be cancelled.** Every `sliceMs` it yields to the event loop, as `solvePcg` does, so a
 *   worker hears the message that stops it.
 *
 * Framework-free and worker-safe: imports only its sibling, no Node, DOM or framework globals.
 *
 * @module core/analysis/linalg/ldl
 */
import { yieldToEventLoop } from './pcg.js'

/**
 * The upper triangle of the permuted matrix, by columns.
 *
 * @typedef {object} UpperColumns
 * @property {number} size n.
 * @property {Int32Array} colPtr Column starts, length n + 1.
 * @property {Int32Array} rowIndex The row of each entry, row ≤ column. The diagonal must be present.
 * @property {Float64Array} values
 */

/**
 * @typedef {object} LdlFactor
 * @property {number} size
 * @property {number} entries Stored entries of L, below its unit diagonal.
 * @property {number} bytes Memory the factor holds.
 * @property {(b: Float64Array, x: Float64Array) => void} solve x ← A⁻¹·b, in the permuted numbering. Allocates nothing; `x` may be `b`.
 */

/**
 * @typedef {object} LdlOptions
 * @property {number} [maxFactorBytes] Refuse a larger factor. Default no limit.
 * @property {AbortSignal} [signal]
 * @property {(fraction: number) => void} [onProgress] The share of the arithmetic done, about every `sliceMs`.
 * @property {number} [sliceMs] Default 100 ms.
 */

/**
 * - `too-large`: over `maxFactorBytes`, or the memory could not be had;
 * - `not-positive-definite`: a pivot was zero, negative or not finite;
 * - `cancelled`: the signal was aborted.
 *
 * @typedef {{ ok: true, factor: LdlFactor } | { ok: false, reason: 'too-large' | 'not-positive-definite' | 'cancelled' }} LdlOutcome
 */

/**
 * @param {UpperColumns} matrix
 * @param {LdlOptions} [options]
 * @returns {Promise<LdlOutcome>}
 */
export async function factorLdl(matrix, options = {}) {
  const { size: n, colPtr, rowIndex, values } = matrix
  const { signal, onProgress } = options
  const sliceMs = options.sliceMs ?? 100
  const aborted = () => signal?.aborted === true
  if (aborted()) return { ok: false, reason: 'cancelled' }

  // Symbolic: the elimination tree and how many entries each column of L holds.
  const parent = new Int32Array(n).fill(-1)
  const flag = new Int32Array(n)
  const count = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    flag[k] = k
    for (let p = colPtr[k]; p < colPtr[k + 1]; p++) {
      for (let i = rowIndex[p]; i < k && flag[i] !== k; i = parent[i]) {
        if (parent[i] === -1) parent[i] = k
        count[i] += 1
        flag[i] = k
      }
    }
  }
  let entries = 0
  let work = 0
  for (let k = 0; k < n; k++) {
    entries += count[k]
    work += (count[k] * (count[k] + 1)) / 2
  }
  // L's rows and values, its column starts, D and the solve's scratch vector.
  const bytes = entries * 12 + (n + 1) * 4 + n * 16
  if (bytes > (options.maxFactorBytes ?? Infinity) || entries > 0x7fffffff) return { ok: false, reason: 'too-large' }

  /** @type {Int32Array} */
  let li
  /** @type {Float64Array} */
  let lx
  try {
    li = new Int32Array(entries)
    lx = new Float64Array(entries)
  } catch {
    return { ok: false, reason: 'too-large' }
  }
  const lp = new Int32Array(n + 1)
  for (let k = 0; k < n; k++) lp[k + 1] = lp[k] + count[k]

  // Numeric: row k of L from the rows above it, along the elimination tree.
  const d = new Float64Array(n)
  const y = new Float64Array(n)
  const pattern = new Int32Array(n)
  count.fill(0)
  let done = 0
  let sliceStart = performance.now()
  for (let k = 0; k < n; k++) {
    let top = n
    flag[k] = k
    for (let p = colPtr[k]; p < colPtr[k + 1]; p++) {
      let i = rowIndex[p]
      y[i] += values[p]
      let length = 0
      for (; flag[i] !== k; i = parent[i]) {
        pattern[length++] = i
        flag[i] = k
      }
      while (length > 0) pattern[--top] = pattern[--length]
    }
    let pivot = y[k]
    y[k] = 0
    for (; top < n; top++) {
      const i = pattern[top]
      const yi = y[i]
      y[i] = 0
      const end = lp[i] + count[i]
      for (let p = lp[i]; p < end; p++) y[li[p]] -= lx[p] * yi
      const lki = yi / d[i]
      pivot -= lki * yi
      li[end] = k
      lx[end] = lki
      count[i] += 1
      done += count[i]
    }
    if (!(pivot > 0) || !Number.isFinite(pivot)) return { ok: false, reason: 'not-positive-definite' }
    d[k] = pivot
    if ((onProgress !== undefined || signal !== undefined) && performance.now() - sliceStart >= sliceMs) {
      onProgress?.(work > 0 ? done / work : 1)
      if (signal !== undefined) await yieldToEventLoop()
      if (aborted()) return { ok: false, reason: 'cancelled' }
      sliceStart = performance.now()
    }
  }

  return {
    ok: true,
    factor: {
      size: n,
      entries,
      bytes,
      solve(b, x) {
        if (b.length !== n || x.length !== n) throw new RangeError(`ldl: vectors of length ${b.length} and ${x.length} for ${n} unknowns`)
        if (x !== b) x.set(b)
        for (let j = 0; j < n; j++) {
          const xj = x[j]
          for (let p = lp[j]; p < lp[j + 1]; p++) x[li[p]] -= lx[p] * xj
        }
        for (let j = 0; j < n; j++) x[j] /= d[j]
        for (let j = n - 1; j >= 0; j--) {
          let s = x[j]
          for (let p = lp[j]; p < lp[j + 1]; p++) s -= lx[p] * x[li[p]]
          x[j] = s
        }
      },
    },
  }
}
