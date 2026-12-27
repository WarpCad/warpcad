// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A sparse direct factorisation, P·A·Pᵀ = L·D·Lᵀ, for a symmetric positive-definite A that many
 * right-hand sides are solved against (`TODO/perf-011`). `./pcg.js` is the better solver for one
 * right-hand side on a solid body; on a thin part it takes a thousand iterations a solve, and a
 * factor is paid for once (`docs/decisions/3d-print-analysis.md`, "Direct solver").
 *
 * The algorithm is the simplicial up-looking LDLᵀ of T. A. Davis, *Direct Methods for Sparse Linear
 * Systems* (SIAM 2006), ch. 4: an elimination tree, the count of each column of L, then one row of L
 * at a time (or a node's three). The caller orders the unknowns, since only it knows the mesh.
 *
 * - **Its size is known before it is paid for.** The counts give L's memory exactly, so a factor over
 *   `maxFactorBytes` is refused before anything of that size is allocated.
 * - **Columns that share a row list keep it once** (`TODO/perf-012`), as a supernodal code does. A
 *   separator's columns fill in completely, so each one's rows are the last one's without its first:
 *   the values are most of the memory, not the values and as many row numbers again.
 * - **It works on blocks, and rounds as if it did not** (`TODO/perf-015`). A node's three rows of L have the same columns,
 *   so they are done together, up to six columns at a time. Every number still has the same subtractions in the same
 *   order as one row and one column at a time, so L and D are the same to the last bit: a difference of 1e-9 is enough
 *   to change a pocket layout (`TODO/FIND-core-182`).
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
 * @property {Record<string, any>} [reuse] For a caller that factors one pattern again and again (`TODO/perf-018`): the
 *   factor's arrays are kept in this object and filled again by the next call with it, so **a factor made with it is
 *   good only until the next call**. Left to the collector, a new set each step was gigabytes. Start it as `{}`.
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

  const { reuse } = options

  // Symbolic: the elimination tree and how many entries each column of L holds.
  const parent = zeros(reuse, 'parent', Int32Array, n).fill(-1)
  const flag = zeros(reuse, 'flag', Int32Array, n)
  const count = zeros(reuse, 'count', Int32Array, n)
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
  // Where each column's row list starts. Column k − 1's rows are k and then column k's rows when k is
  // its parent and it holds one entry more, so k then reads the tail of k − 1's list.
  const lr = zeros(reuse, 'lr', Int32Array, n)
  let rows = 0
  for (let k = 0; k < n; k++) {
    if (k > 0 && parent[k - 1] === k && count[k - 1] === count[k] + 1) lr[k] = lr[k - 1] + 1
    else {
      lr[k] = rows
      rows += count[k]
    }
  }
  // L's values and row lists, where each column starts in both, D and the solve's scratch vector.
  const bytes = entries * 8 + rows * 4 + (2 * n + 1) * 4 + n * 16
  if (bytes > (options.maxFactorBytes ?? Infinity) || entries > 0x7fffffff) return { ok: false, reason: 'too-large' }

  /** @type {Int32Array} */
  let li
  /** @type {Float64Array} */
  let lx
  try {
    li = zeros(reuse, 'li', Int32Array, rows)
    lx = zeros(reuse, 'lx', Float64Array, entries)
  } catch {
    return { ok: false, reason: 'too-large' }
  }
  const lp = zeros(reuse, 'lp', Int32Array, n + 1)
  for (let k = 0; k < n; k++) lp[k + 1] = lp[k] + count[k]

  // Numeric: rows k … k + lanes − 1 of L from the rows above them, along the elimination tree.
  const d = zeros(reuse, 'd', Float64Array, n)
  // What is left of the rows in hand, three lanes an unknown. A lane not in use stays zero.
  const y = zeros(reuse, 'y', Float64Array, 3 * n)
  const pattern = zeros(reuse, 'pattern', Int32Array, n)
  // Only a block's first row sets its own flag below, so none may be left from the pass above.
  flag.fill(-1)
  count.fill(0)
  let done = 0
  let sliceStart = performance.now()
  let lanes = 1
  for (let k = 0; k < n; k += lanes) {
    lanes = !nextRowAlike(matrix, parent, k) ? 1 : nextRowAlike(matrix, parent, k + 1) ? 3 : 2
    let top = n
    flag[k] = k
    for (let p = colPtr[k]; p < colPtr[k + 1]; p++) {
      let length = 0
      for (let i = rowIndex[p]; flag[i] !== k; i = parent[i]) {
        pattern[length++] = i
        flag[i] = k
      }
      while (length > 0) pattern[--top] = pattern[--length]
    }
    for (let lane = 0; lane < lanes; lane++) {
      for (let p = colPtr[k + lane]; p < colPtr[k + lane + 1]; p++) y[3 * rowIndex[p] + lane] += values[p]
    }
    // The triangle of the rows in hand themselves: a12 is row k + 2 at column k + 1.
    let a00 = y[3 * k]
    y[3 * k] = 0
    let a01 = 0
    let a11 = 0
    let a02 = 0
    let a12 = 0
    let a22 = 0
    if (lanes > 1) {
      a01 = y[3 * k + 1]
      a11 = y[3 * k + 4]
      y[3 * k + 1] = y[3 * k + 4] = 0
    }
    if (lanes > 2) {
      a02 = y[3 * k + 2]
      a12 = y[3 * k + 5]
      a22 = y[3 * k + 8]
      y[3 * k + 2] = y[3 * k + 5] = y[3 * k + 8] = 0
    }
    while (top < n) {
      // A stretch of consecutive columns that share a row list. Neighbouring lists are not enough: a column with one
      // row has its list just before the next column's, shared or not. If that row is the next column, no later row
      // has both; if it is another, only the parent tells.
      const first = pattern[top]
      let stop = first
      do {
        stop += 1
        top += 1
      } while (top < n && pattern[top] === stop && parent[stop - 1] === stop && lr[stop] === lr[stop - 1] + 1)
      let i = first
      for (; i + 6 <= stop; i += 6) subtractSix(y, lx, li, lp, i, lr[i], lr[i] + count[i])
      for (; i + 3 <= stop; i += 3) subtractThree(y, lx, li, lp, i, lr[i], lr[i] + count[i])
      for (; i < stop; i++) subtractOne(y, lx, li, lp, i, lr[i], lr[i] + count[i])
      for (i = first; i < stop; i++) {
        const at = 3 * i
        const y0 = y[at]
        const y1 = y[at + 1]
        const y2 = y[at + 2]
        y[at] = y[at + 1] = y[at + 2] = 0
        const l0 = y0 / d[i]
        const l1 = y1 / d[i]
        const l2 = y2 / d[i]
        a00 -= l0 * y0
        a01 -= l0 * y1
        a02 -= l0 * y2
        a11 -= l1 * y1
        a12 -= l1 * y2
        a22 -= l2 * y2
        // Columns that share a list each write the same numbers in it.
        const filled = count[i]
        const row = lr[i] + filled
        const end = lp[i] + filled
        li[row] = k
        lx[end] = l0
        if (lanes > 1) {
          li[row + 1] = k + 1
          lx[end + 1] = l1
        }
        if (lanes > 2) {
          li[row + 2] = k + 2
          lx[end + 2] = l2
        }
        count[i] = filled + lanes
        done += lanes * filled + (lanes * (lanes + 1)) / 2
      }
    }
    if (!isPivot(a00)) return { ok: false, reason: 'not-positive-definite' }
    d[k] = a00
    if (lanes > 1) {
      const l01 = a01 / a00
      a11 -= l01 * a01
      if (!isPivot(a11)) return { ok: false, reason: 'not-positive-definite' }
      d[k + 1] = a11
      li[lr[k]] = k + 1
      lx[lp[k]] = l01
      count[k] = 1
      done += 1
      if (lanes > 2) {
        const l02 = a02 / a00
        a12 -= l01 * a02
        a22 -= l02 * a02
        const l12 = a12 / a11
        a22 -= l12 * a12
        if (!isPivot(a22)) return { ok: false, reason: 'not-positive-definite' }
        d[k + 2] = a22
        li[lr[k] + 1] = k + 2
        lx[lp[k] + 1] = l02
        count[k] = 2
        li[lr[k + 1]] = k + 2
        lx[lp[k + 1]] = l12
        count[k + 1] = 1
        done += 3
      }
    }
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
          const end = lp[j + 1]
          let row = lr[j]
          for (let p = lp[j]; p < end; p++) x[li[row++]] -= lx[p] * xj
        }
        for (let j = 0; j < n; j++) x[j] /= d[j]
        for (let j = n - 1; j >= 0; j--) {
          let s = x[j]
          const end = lp[j + 1]
          let row = lr[j]
          for (let p = lp[j]; p < end; p++) s -= lx[p] * x[li[row++]]
          x[j] = s
        }
      },
    },
  }
}

/**
 * `length` zeros: the array kept in `reuse` under `name`, filled again, when it is that long, else a new one.
 *
 * @template {Int32ArrayConstructor | Float64ArrayConstructor} T
 * @param {Record<string, any> | undefined} reuse
 * @param {string} name
 * @param {T} Type
 * @param {number} length
 * @returns {InstanceType<T>}
 */
function zeros(reuse, name, Type, length) {
  const kept = reuse?.[name]
  if (kept?.length === length) return kept.fill(0)
  const made = /** @type {InstanceType<T>} */ (new Type(length))
  if (reuse !== undefined) reuse[name] = made
  return made
}

/** @param {number} value */
const isPivot = (value) => value > 0 && Number.isFinite(value)

/**
 * Whether row k + 1 of L is row k and one entry more, at k: A's own rows are the same and in the same order, so the
 * walk up the tree meets the same columns in the same order.
 *
 * @param {UpperColumns} matrix
 * @param {Int32Array} parent
 * @param {number} k
 */
function nextRowAlike({ colPtr, rowIndex }, parent, k) {
  // The last unknown has no parent.
  if (parent[k] !== k + 1) return false
  let p = colPtr[k]
  let q = colPtr[k + 1]
  const pEnd = q
  const qEnd = colPtr[k + 2]
  for (;;) {
    while (p < pEnd && rowIndex[p] === k) p++
    while (q < qEnd && rowIndex[q] >= k) q++
    if (p === pEnd || q === qEnd) return p === pEnd && q === qEnd
    if (rowIndex[p++] !== rowIndex[q++]) return false
  }
}

/**
 * The part of {@link subtractSix} and {@link subtractThree} that falls on their own columns, one after another.
 *
 * @param {Float64Array} y
 * @param {Float64Array} lx
 * @param {Int32Array} lp
 * @param {number} i The first column.
 * @param {number} width
 */
function subtractAmong(y, lx, lp, i, width) {
  for (let c = 0; c < width - 1; c++) {
    const at = 3 * (i + c)
    const y0 = y[at]
    const y1 = y[at + 1]
    const y2 = y[at + 2]
    let p = lp[i + c]
    for (let r = at + 3; r < 3 * (i + width); r += 3) {
      const l = lx[p++]
      y[r] -= l * y0
      y[r + 1] -= l * y1
      y[r + 2] -= l * y2
    }
  }
}

/**
 * Take columns i … i + 5 of L, which share a row list, from the three rows in hand. Each number of `y` is read and
 * written once for the six, and the subtractions on it stay in the order of the columns: grouping them any other way
 * would round differently.
 *
 * @param {Float64Array} y
 * @param {Float64Array} lx
 * @param {Int32Array} li
 * @param {Int32Array} lp
 * @param {number} i The first column.
 * @param {number} row Where its row list starts.
 * @param {number} end And ends, so far.
 */
function subtractSix(y, lx, li, lp, i, row, end) {
  subtractAmong(y, lx, lp, i, 6)
  const at = 3 * i
  const y00 = y[at]
  const y01 = y[at + 1]
  const y02 = y[at + 2]
  const y10 = y[at + 3]
  const y11 = y[at + 4]
  const y12 = y[at + 5]
  const y20 = y[at + 6]
  const y21 = y[at + 7]
  const y22 = y[at + 8]
  const y30 = y[at + 9]
  const y31 = y[at + 10]
  const y32 = y[at + 11]
  const y40 = y[at + 12]
  const y41 = y[at + 13]
  const y42 = y[at + 14]
  const y50 = y[at + 15]
  const y51 = y[at + 16]
  const y52 = y[at + 17]
  let p0 = lp[i] + 5
  let p1 = lp[i + 1] + 4
  let p2 = lp[i + 2] + 3
  let p3 = lp[i + 3] + 2
  let p4 = lp[i + 4] + 1
  let p5 = lp[i + 5]
  for (let q = row + 5; q < end; q++) {
    const r = 3 * li[q]
    const l0 = lx[p0++]
    const l1 = lx[p1++]
    const l2 = lx[p2++]
    const l3 = lx[p3++]
    const l4 = lx[p4++]
    const l5 = lx[p5++]
    y[r] = y[r] - l0 * y00 - l1 * y10 - l2 * y20 - l3 * y30 - l4 * y40 - l5 * y50
    y[r + 1] = y[r + 1] - l0 * y01 - l1 * y11 - l2 * y21 - l3 * y31 - l4 * y41 - l5 * y51
    y[r + 2] = y[r + 2] - l0 * y02 - l1 * y12 - l2 * y22 - l3 * y32 - l4 * y42 - l5 * y52
  }
}

/**
 * {@link subtractSix} for three columns: a node's.
 *
 * @param {Float64Array} y
 * @param {Float64Array} lx
 * @param {Int32Array} li
 * @param {Int32Array} lp
 * @param {number} i The first column.
 * @param {number} row Where its row list starts.
 * @param {number} end And ends, so far.
 */
function subtractThree(y, lx, li, lp, i, row, end) {
  subtractAmong(y, lx, lp, i, 3)
  const at = 3 * i
  const y00 = y[at]
  const y01 = y[at + 1]
  const y02 = y[at + 2]
  const y10 = y[at + 3]
  const y11 = y[at + 4]
  const y12 = y[at + 5]
  const y20 = y[at + 6]
  const y21 = y[at + 7]
  const y22 = y[at + 8]
  let p0 = lp[i] + 2
  let p1 = lp[i + 1] + 1
  let p2 = lp[i + 2]
  for (let q = row + 2; q < end; q++) {
    const r = 3 * li[q]
    const l0 = lx[p0++]
    const l1 = lx[p1++]
    const l2 = lx[p2++]
    y[r] = y[r] - l0 * y00 - l1 * y10 - l2 * y20
    y[r + 1] = y[r + 1] - l0 * y01 - l1 * y11 - l2 * y21
    y[r + 2] = y[r + 2] - l0 * y02 - l1 * y12 - l2 * y22
  }
}

/**
 * {@link subtractSix} for one column.
 *
 * @param {Float64Array} y
 * @param {Float64Array} lx
 * @param {Int32Array} li
 * @param {Int32Array} lp
 * @param {number} i The first column.
 * @param {number} row Where its row list starts.
 * @param {number} end And ends, so far.
 */
function subtractOne(y, lx, li, lp, i, row, end) {
  const at = 3 * i
  const y00 = y[at]
  const y01 = y[at + 1]
  const y02 = y[at + 2]
  let p0 = lp[i]
  for (let q = row; q < end; q++) {
    const r = 3 * li[q]
    const l0 = lx[p0++]
    y[r] = y[r] - l0 * y00
    y[r + 1] = y[r + 1] - l0 * y01
    y[r + 2] = y[r + 2] - l0 * y02
  }
}
