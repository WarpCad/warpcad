// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Compressed sparse row matrices in typed arrays (`TODO/FIND-core-139`).
 *
 * A {@link CsrMatrix} stores, for row i, the entries `rowPtr[i] … rowPtr[i + 1] − 1` of `colIndex`
 * (`Int32Array`) and `values` (`Float64Array`), sorted by column with no column repeated. Assembly
 * from triplets sums duplicates, which is how a finite element assembly adds each element's share
 * of a shared node. The 32-bit indices bound a matrix at 2³¹ − 1 stored entries, far past what a
 * browser holds in memory.
 *
 * Framework-free and worker-safe: imports only its siblings, no Node, DOM or framework globals.
 * The arrays are plain typed arrays, so a matrix crosses a worker boundary by transferring their
 * buffers.
 *
 * @module core/analysis/linalg/csr
 */

/** @typedef {import('./dense.js').LinearOperator} LinearOperator */

/**
 * @typedef {object} CsrMatrix
 * @property {number} rows
 * @property {number} cols
 * @property {Int32Array} rowPtr Length rows + 1; `rowPtr[rows]` is the number of stored entries.
 * @property {Int32Array} colIndex Column of each stored entry, ascending within a row.
 * @property {Float64Array} values Value of each stored entry.
 */

/**
 * @param {number} n
 * @param {string} what
 */
function checkSize(n, what) {
  if (!Number.isInteger(n) || n < 0 || n > 0x7fffffff) throw new RangeError(`csr: ${what} must be a whole number from 0, got ${n}`)
}

/**
 * Assemble a CSR matrix from (row, column, value) triplets. Each row comes out sorted by column,
 * and triplets naming the same entry are summed into one.
 *
 * Runs in O(entries + rows + cols): a counting sort by column, then a stable scatter by row, so
 * each row receives its columns already in order and duplicates sit next to each other.
 *
 * @param {number} rows
 * @param {number} cols
 * @param {ArrayLike<number>} rowIndex Row of each triplet, 0 … rows − 1.
 * @param {ArrayLike<number>} colIndex Column of each triplet, 0 … cols − 1.
 * @param {ArrayLike<number>} values Value of each triplet, finite.
 * @returns {CsrMatrix}
 * @throws {RangeError} For a bad size, triplet arrays of different lengths, an index out of range
 *   or a value that is not finite.
 */
export function csrFromTriplets(rows, cols, rowIndex, colIndex, values) {
  checkSize(rows, 'rows')
  checkSize(cols, 'cols')
  const count = values.length
  if (rowIndex.length !== count || colIndex.length !== count) {
    throw new RangeError(`csr: ${rowIndex.length} rows, ${colIndex.length} columns and ${count} values given; they must match`)
  }
  for (let t = 0; t < count; t++) {
    const r = rowIndex[t], c = colIndex[t]
    if (!(Number.isInteger(r) && r >= 0 && r < rows)) throw new RangeError(`csr: triplet ${t} row ${r} is outside 0 … ${rows - 1}`)
    if (!(Number.isInteger(c) && c >= 0 && c < cols)) throw new RangeError(`csr: triplet ${t} column ${c} is outside 0 … ${cols - 1}`)
    if (!Number.isFinite(values[t])) throw new RangeError(`csr: triplet ${t} value ${values[t]} is not finite`)
  }

  // Counting sort of the triplets by column.
  const colStart = new Int32Array(cols + 1)
  for (let t = 0; t < count; t++) colStart[colIndex[t] + 1]++
  for (let c = 0; c < cols; c++) colStart[c + 1] += colStart[c]
  const byColumn = new Int32Array(count)
  const colFill = colStart.slice(0, cols)
  for (let t = 0; t < count; t++) byColumn[colFill[colIndex[t]]++] = t

  // Stable scatter by row: walking the triplets in column order, each row's columns arrive ascending.
  const rowStart = new Int32Array(rows + 1)
  for (let t = 0; t < count; t++) rowStart[rowIndex[t] + 1]++
  for (let r = 0; r < rows; r++) rowStart[r + 1] += rowStart[r]
  const rowFill = rowStart.slice(0, rows)
  const sortedCol = new Int32Array(count)
  const sortedVal = new Float64Array(count)
  for (let s = 0; s < count; s++) {
    const t = byColumn[s]
    const at = rowFill[rowIndex[t]]++
    sortedCol[at] = colIndex[t]
    sortedVal[at] = values[t]
  }

  // Sum the duplicates, which are now adjacent within each row.
  const rowPtr = new Int32Array(rows + 1)
  let stored = 0
  for (let r = 0; r < rows; r++) {
    rowPtr[r] = stored
    let last = -1
    for (let k = rowStart[r]; k < rowStart[r + 1]; k++) {
      if (sortedCol[k] === last) {
        sortedVal[stored - 1] += sortedVal[k]
      } else {
        last = sortedCol[k]
        sortedCol[stored] = last
        sortedVal[stored] = sortedVal[k]
        stored++
      }
    }
  }
  rowPtr[rows] = stored
  return {
    rows,
    cols,
    rowPtr,
    colIndex: stored === count ? sortedCol : sortedCol.slice(0, stored),
    values: stored === count ? sortedVal : sortedVal.slice(0, stored),
  }
}

/**
 * out ← A·x. Allocates nothing.
 *
 * @param {CsrMatrix} matrix
 * @param {Float64Array} x Length `matrix.cols`.
 * @param {Float64Array} out Length `matrix.rows`; overwritten. Not the same buffer as `x`.
 * @returns {void}
 * @throws {RangeError} For a vector of the wrong length.
 */
export function csrMultiply(matrix, x, out) {
  if (x.length !== matrix.cols || out.length !== matrix.rows) {
    throw new RangeError(`csrMultiply: a ${matrix.rows} × ${matrix.cols} matrix needs x of length ${matrix.cols} and out of length ${matrix.rows}`)
  }
  const { rowPtr, colIndex, values } = matrix
  for (let i = 0; i < matrix.rows; i++) {
    let s = 0
    const end = rowPtr[i + 1]
    for (let k = rowPtr[i]; k < end; k++) s += values[k] * x[colIndex[k]]
    out[i] = s
  }
}

/**
 * @param {CsrMatrix} matrix
 * @returns {Float64Array} The diagonal, length min(rows, cols); 0 where a row stores none.
 */
export function csrDiagonal(matrix) {
  const n = Math.min(matrix.rows, matrix.cols)
  const d = new Float64Array(n)
  const { rowPtr, colIndex, values } = matrix
  for (let i = 0; i < n; i++) {
    for (let k = rowPtr[i]; k < rowPtr[i + 1]; k++) {
      if (colIndex[k] === i) { d[i] = values[k]; break }
      if (colIndex[k] > i) break
    }
  }
  return d
}

/**
 * Wraps a square CSR matrix as the solver's {@link LinearOperator}.
 *
 * @param {CsrMatrix} matrix
 * @returns {LinearOperator & { diagonal: () => Float64Array }}
 * @throws {RangeError} For a matrix that is not square.
 */
export function csrOperator(matrix) {
  if (matrix.rows !== matrix.cols) throw new RangeError(`csrOperator: a ${matrix.rows} × ${matrix.cols} matrix is not square`)
  return {
    size: matrix.rows,
    apply: (x, out) => csrMultiply(matrix, x, out),
    diagonal: () => csrDiagonal(matrix),
  }
}
