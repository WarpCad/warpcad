// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Dense vector kernels and a small row-major dense matrix (`TODO/FIND-core-139`).
 *
 * Every kernel writes into a buffer the caller owns and allocates nothing, so the solver's
 * iteration loop allocates nothing either (`CLAUDE.md`, Performance). Vectors are `Float64Array`.
 *
 * Framework-free and worker-safe: no imports, no Node, DOM or framework globals.
 *
 * @module core/analysis/linalg/dense
 */

/**
 * The shape the solver takes a matrix in ({@link import('./pcg.js').solvePcg}). `apply(x, out)`
 * writes `A·x` into `out` (never the same buffer as `x`); `diagonal`, when present, returns the
 * diagonal in a new array, which the Jacobi preconditioner reads once per solve.
 *
 * @typedef {object} LinearOperator
 * @property {number} size The number of unknowns (the matrix is size × size).
 * @property {(x: Float64Array, out: Float64Array) => void} apply
 * @property {() => Float64Array} [diagonal]
 */

/**
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @param {string} what
 */
function sameLength(a, b, what) {
  if (a.length !== b.length) throw new RangeError(`${what}: vectors of length ${a.length} and ${b.length}`)
}

/**
 * @param {Float64Array} a
 * @param {Float64Array} b
 * @returns {number} Σ aᵢ·bᵢ
 */
export function dot(a, b) {
  sameLength(a, b, 'dot')
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

/**
 * @param {Float64Array} a
 * @returns {number} The Euclidean norm ‖a‖.
 */
export function norm2(a) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * a[i]
  return Math.sqrt(s)
}

/**
 * y ← y + alpha·x, in place.
 *
 * @param {number} alpha
 * @param {Float64Array} x
 * @param {Float64Array} y
 * @returns {void}
 */
export function axpy(alpha, x, y) {
  sameLength(x, y, 'axpy')
  for (let i = 0; i < x.length; i++) y[i] += alpha * x[i]
}

/**
 * y ← x + beta·y, in place (the conjugate-gradient direction update).
 *
 * @param {Float64Array} x
 * @param {number} beta
 * @param {Float64Array} y
 * @returns {void}
 */
export function xpby(x, beta, y) {
  sameLength(x, y, 'xpby')
  for (let i = 0; i < x.length; i++) y[i] = x[i] + beta * y[i]
}

/**
 * out ← A·x for a row-major n × n matrix.
 *
 * @param {number} n
 * @param {Float64Array} values n·n entries, row by row.
 * @param {Float64Array} x Length n.
 * @param {Float64Array} out Length n; overwritten. Not the same buffer as `x`.
 * @returns {void}
 */
export function denseMultiply(n, values, x, out) {
  if (values.length !== n * n || x.length !== n || out.length !== n) {
    throw new RangeError(`denseMultiply: a ${n} × ${n} matrix needs ${n * n} values and vectors of length ${n}`)
  }
  for (let i = 0, row = 0; i < n; i++, row += n) {
    let s = 0
    for (let j = 0; j < n; j++) s += values[row + j] * x[j]
    out[i] = s
  }
}

/**
 * Wraps a row-major n × n matrix as a {@link LinearOperator}. The values are read, not copied.
 *
 * @param {number} n
 * @param {Float64Array} values n·n entries, row by row.
 * @returns {LinearOperator & { diagonal: () => Float64Array }}
 */
export function denseOperator(n, values) {
  if (!Number.isInteger(n) || n < 0 || values.length !== n * n) {
    throw new RangeError(`denseOperator: a ${n} × ${n} matrix needs ${n * n} values, got ${values.length}`)
  }
  return {
    size: n,
    apply: (x, out) => denseMultiply(n, values, x, out),
    diagonal: () => {
      const d = new Float64Array(n)
      for (let i = 0; i < n; i++) d[i] = values[i * n + i]
      return d
    },
  }
}
