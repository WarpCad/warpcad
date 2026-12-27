// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stiffness of a voxel mesh factored once, for a solver that solves against it many times
 * (`TODO/perf-011`): the modal solver's subspace iteration takes a dozen solves a step, and the
 * matrix never changes.
 *
 * The unknowns are ordered by **geometric nested dissection** on the voxel lattice (A. George,
 * "Nested dissection of a regular finite element mesh", SIAM J. Numer. Anal. 10 (1973) 345–363):
 * the plane of nodes that halves the nodes along the longest side goes last, and each half is
 * ordered the same way. A thin part's planes are small, which is why it factors cheaply.
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/fem/factorStiffness
 */
import { factorLdl } from '../linalg/ldl.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('./assemble.js').VoxelOperator} VoxelOperator */

/**
 * Factor K + diag(`addDiagonal`) for a grid whose cells all share one element stiffness.
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} ke The 24 × 24 element stiffness `operator` was assembled from.
 * @param {VoxelOperator} operator
 * @param {Float64Array} addDiagonal One an equation.
 * @param {import('../linalg/ldl.js').LdlOptions} [options]
 * @returns {Promise<{ ok: true, bytes: number, precondition: (r: Float64Array, z: Float64Array) => void }
 *   | Extract<import('../linalg/ldl.js').LdlOutcome, { ok: false }>>} `precondition` writes (K + diag)⁻¹·r into z, in
 *   the operator's numbering: `solvePcg`'s `preconditioner`.
 */
export async function factorStiffness(grid, ke, operator, addDiagonal, options = {}) {
  const order = dissectionOrder(grid, operator.equationOf, operator.size)
  const outcome = await factorLdl(upperColumns(ke, operator, addDiagonal, order), options)
  if (!outcome.ok) return outcome
  const { factor } = outcome
  const n = operator.size
  const permuted = new Float64Array(n)
  return {
    ok: true,
    bytes: factor.bytes,
    precondition(r, z) {
      for (let k = 0; k < n; k++) permuted[k] = r[order[k]]
      factor.solve(permuted, permuted)
      for (let k = 0; k < n; k++) z[order[k]] = permuted[k]
    },
  }
}

/**
 * A factorisation to repeat while the cells' stiffness factors change (`TODO/FIND-core-154`): a topology
 * optimiser solves the same mesh hundreds of times. The order and the matrix's pattern are found once;
 * each call adds up the values again and factors them. Worth it on a mesh one cell thick, whose factor
 * is small and whose conjugate gradient is slow (empty cells are 10⁹ times softer than full ones).
 *
 * The factor's memory is used again (`TODO/perf-018`): **a `precondition` is good only until the next call**, and the
 * calls are one at a time.
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} ke The 24 × 24 element stiffness `operator` was assembled from.
 * @param {VoxelOperator} operator
 * @param {Float64Array} elementScale One a cell, read at every call: the operator's own.
 * @returns {(options?: import('../linalg/ldl.js').LdlOptions) => ReturnType<typeof factorStiffness>}
 */
export function createScaledFactor(grid, ke, operator, elementScale) {
  const n = operator.size
  const { elementDofs } = operator
  const order = dissectionOrder(grid, operator.equationOf, n)
  const position = new Int32Array(n)
  for (let k = 0; k < n; k++) position[order[k]] = k
  // The rows of each column of the upper triangle.
  /** @type {Set<number>[]} */
  const rowsOf = Array.from({ length: n }, () => new Set())
  let places = 0
  /** @param {(e: number, i: number, j: number, row: number, column: number) => void} visit */
  const eachEntry = (visit) => {
    for (let e = 0; e < grid.elementCount; e++) {
      for (let j = 0; j < 24; j++) {
        const dof = elementDofs[e * 24 + j]
        if (dof < 0) continue
        const column = position[dof]
        for (let i = 0; i < 24; i++) {
          const other = elementDofs[e * 24 + i]
          if (other >= 0 && position[other] <= column) visit(e, i, j, position[other], column)
        }
      }
    }
  }
  eachEntry((_e, _i, _j, row, column) => {
    rowsOf[column].add(row)
    places += 1
  })
  const colPtr = new Int32Array(n + 1)
  for (let k = 0; k < n; k++) colPtr[k + 1] = colPtr[k] + rowsOf[k].size
  const rowIndex = new Int32Array(colPtr[n])
  /** @type {Map<number, number>[]} */
  const slotOf = rowsOf.map((rows, k) => {
    const slots = new Map()
    let next = colPtr[k]
    for (const row of rows) {
      rowIndex[next] = row
      slots.set(row, next++)
    }
    return slots
  })
  // Each cell entry's cell, place in `ke` and place in the matrix.
  const cell = new Int32Array(places)
  const from = new Int32Array(places)
  const to = new Int32Array(places)
  let place = 0
  eachEntry((e, i, j, row, column) => {
    cell[place] = e
    from[place] = i * 24 + j
    to[place] = /** @type {number} */ (slotOf[column].get(row))
    place += 1
  })
  const values = new Float64Array(colPtr[n])
  const permuted = new Float64Array(n)
  const reuse = {}
  return async (options = {}) => {
    values.fill(0)
    for (let p = 0; p < places; p++) values[to[p]] += elementScale[cell[p]] * ke[from[p]]
    const outcome = await factorLdl({ size: n, colPtr, rowIndex, values }, { ...options, reuse })
    if (!outcome.ok) return outcome
    const { factor } = outcome
    return {
      ok: true,
      bytes: factor.bytes,
      precondition(r, z) {
        for (let k = 0; k < n; k++) permuted[k] = r[order[k]]
        factor.solve(permuted, permuted)
        for (let k = 0; k < n; k++) z[order[k]] = permuted[k]
      },
    }
  }
}

/**
 * The nested-dissection order of a grid's free degrees of freedom.
 *
 * @param {VoxelGrid} grid
 * @param {Int32Array} equationOf 3 a node, −1 when held.
 * @param {number} size The number of equations.
 * @returns {Int32Array} The equation at each new position.
 */
export function dissectionOrder(grid, equationOf, size) {
  const px = grid.dims[0] + 1
  const py = grid.dims[1] + 1
  const total = grid.nodeCount
  /** Each node's lattice position, three a node. */
  const at = new Int32Array(total * 3)
  for (let node = 0; node < total; node++) {
    const point = grid.latticeOfNode[node]
    at[3 * node] = point % px
    at[3 * node + 1] = Math.floor(point / px) % py
    at[3 * node + 2] = Math.floor(point / (px * py))
  }
  const order = new Int32Array(size)
  let next = 0
  /** @param {ArrayLike<number>} nodes */
  const emit = (nodes) => {
    for (let i = 0; i < nodes.length; i++) {
      for (let d = 0; d < 3; d++) {
        const equation = equationOf[3 * nodes[i] + d]
        if (equation >= 0) order[next++] = equation
      }
    }
  }
  /** @param {Int32Array} nodes */
  const dissect = (nodes) => {
    if (nodes.length <= 8) return emit(nodes)
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < nodes.length; i++) {
      for (let d = 0; d < 3; d++) {
        const v = at[3 * nodes[i] + d]
        if (v < low[d]) low[d] = v
        if (v > high[d]) high[d] = v
      }
    }
    let axis = 0
    for (let d = 1; d < 3; d++) if (high[d] - low[d] > high[axis] - low[axis]) axis = d
    const planes = high[axis] - low[axis] + 1
    if (planes < 3) return emit(nodes)
    // The plane that halves the nodes, never an end plane.
    const inPlane = new Int32Array(planes)
    for (let i = 0; i < nodes.length; i++) inPlane[at[3 * nodes[i] + axis] - low[axis]] += 1
    let cut = 0
    for (let below = 0; cut < planes - 2 && below + inPlane[cut] < nodes.length / 2; cut++) below += inPlane[cut]
    const plane = low[axis] + Math.max(1, cut)
    const before = nodes.filter((node) => at[3 * node + axis] < plane)
    const after = nodes.filter((node) => at[3 * node + axis] > plane)
    const separator = nodes.filter((node) => at[3 * node + axis] === plane)
    dissect(before)
    dissect(after)
    emit(separator)
  }
  dissect(Int32Array.from({ length: total }, (_, node) => node))
  return order
}

/**
 * The upper triangle of the reordered K + diag, by columns, added up straight from the cells.
 *
 * @param {Float64Array} ke
 * @param {VoxelOperator} operator
 * @param {Float64Array} addDiagonal
 * @param {Int32Array} order
 * @returns {import('../linalg/ldl.js').UpperColumns}
 */
function upperColumns(ke, operator, addDiagonal, order) {
  const n = operator.size
  const { elementDofs } = operator
  const position = new Int32Array(n)
  for (let k = 0; k < n; k++) position[order[k]] = k

  // Where each equation appears in `elementDofs`.
  const usedPtr = new Int32Array(n + 1)
  for (let s = 0; s < elementDofs.length; s++) if (elementDofs[s] >= 0) usedPtr[elementDofs[s] + 1] += 1
  for (let r = 0; r < n; r++) usedPtr[r + 1] += usedPtr[r]
  const used = new Int32Array(usedPtr[n])
  const fill = usedPtr.slice(0, n)
  for (let s = 0; s < elementDofs.length; s++) if (elementDofs[s] >= 0) used[fill[elementDofs[s]]++] = s

  const colPtr = new Int32Array(n + 1)
  /** The entry of the column in hand for each row, or one before the column's start. */
  const slot = new Int32Array(n).fill(-1)
  /** @param {number} k @param {(row: number, start: number, value: number) => void} visit */
  const eachEntry = (k, visit) => {
    const equation = order[k]
    for (let u = usedPtr[equation]; u < usedPtr[equation + 1]; u++) {
      const j = used[u] % 24
      const base = used[u] - j
      for (let i = 0; i < 24; i++) {
        const other = elementDofs[base + i]
        if (other >= 0 && position[other] <= k) visit(position[other], colPtr[k], ke[i * 24 + j])
      }
    }
  }
  let entries = 0
  for (let k = 0; k < n; k++) {
    colPtr[k] = entries
    eachEntry(k, (row, start) => {
      if (slot[row] < start) slot[row] = entries++
    })
  }
  colPtr[n] = entries
  slot.fill(-1)
  const rowIndex = new Int32Array(entries)
  const values = new Float64Array(entries)
  let next = 0
  for (let k = 0; k < n; k++) {
    eachEntry(k, (row, start, value) => {
      if (slot[row] < start) {
        slot[row] = next
        rowIndex[next++] = row
      }
      values[slot[row]] += value
    })
    values[slot[k]] += addDiagonal[order[k]]
  }
  return { size: n, colPtr, rowIndex, values }
}
