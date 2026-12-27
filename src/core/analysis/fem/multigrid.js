// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A geometric multigrid preconditioner for the stiffness of a voxel mesh (`TODO/perf-013`,
 * `docs/decisions/3d-print-analysis.md`, "A faster static solve").
 *
 * Conjugate gradient with Jacobi's preconditioner takes more iterations the finer the cells: thousands at
 * 60,000. What it is slow at is the smooth part of the error, the bending of the whole part, and that is cheap to
 * solve on bigger cells. One V-cycle here takes the rough part off on the mesh's own cells, the smooth part on cells
 * twice the size, and so on down to a mesh small enough to factor (`../linalg/ldl.js`). See W. L. Briggs, V. E.
 * Henson & S. F. McCormick, *A Multigrid Tutorial*, 2nd ed. (SIAM 2000), ch. 3 and 10.
 *
 * - **The bigger cells keep the shape.** Eight cells become one whose stiffness is that of its solid children, bent
 *   the way it bends (the Galerkin product Pᵀ·K·P, summed cell by cell), so a wall thinner than a big cell, or a held
 *   node inside one, still counts for what it is.
 * - **The mesh's own cells stay matrix-free**, smoothed by damped Jacobi, which needs only `operator.apply`. The
 *   damping needs the largest eigenvalue of D⁻¹·K, and one cell's own is a bound on it, not an estimate (a sum of
 *   cells' xᵀ·Kₑ·x ≤ λ·xᵀ·Dₑ·x is the whole's). The bigger cells are assembled, and take Gauss–Seidel sweeps.
 * - **Cells may differ in stiffness** (`elementScale`, `TODO/perf-014`), from full to 10⁹ times softer, as a topology
 *   optimiser's do. Every level is then made of the cells' own, so a set-up is for one set of factors: kept while the
 *   optimiser moved on a few steps, it took hundreds of iterations.
 * - **It is symmetric**, as conjugate gradient needs: the way up mirrors the way down.
 * - **It cannot make an answer wrong**, only slow: `solvePcg` checks the true residual whatever preconditions it.
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/fem/multigrid
 */
import { factorLdl } from '../linalg/ldl.js'
import { yieldToEventLoop } from '../linalg/pcg.js'
import { dissectionOrder } from './factorStiffness.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('./assemble.js').VoxelOperator} VoxelOperator */

/** The default, for one solve: at a quarter of it the solves took up to half as many iterations again. */
const COARSEST_NODES = 4000
/** Jacobi's damping over the largest eigenvalue: 2 is where it stops converging, and the nearer the better. */
const DAMPING = 1.9
/** Added to the coarsest diagonal, as a share of it: its motions need not all differ once the nodes held are out. */
const COARSEST_SHIFT = 1e-9

/**
 * The nodes a level's cells use, on its own lattice.
 *
 * @typedef {object} Lattice
 * @property {readonly number[]} dims Cells along each axis.
 * @property {number} nodeCount
 * @property {Int32Array} nodeOfLattice
 * @property {Int32Array} latticeOfNode
 */

/**
 * Which coarse nodes a fine node's displacement is read from, and how much of each.
 *
 * @typedef {object} Transfer
 * @property {Int32Array} start Length fine nodes + 1.
 * @property {Int32Array} from Coarse nodes.
 * @property {Float64Array} weight
 */

/**
 * A coarse level: 3 unknowns a node, the matrix in 3 × 3 blocks.
 *
 * @typedef {object} Level
 * @property {Lattice} lattice
 * @property {number} size
 * @property {Int32Array} start Blocks of each node's row, length nodes + 1.
 * @property {Int32Array} column The node of each block, rising along a row.
 * @property {Int32Array} own Each node's block with itself.
 * @property {Float64Array | Float32Array} block 9 a block, row-major.
 * @property {Float64Array} inverse One over the diagonal; 0 where nothing of the unknown is left free.
 * @property {Float64Array} x
 * @property {Float64Array} b
 * @property {Float64Array} r
 * @property {Transfer | null} transfer To the next level.
 */

/**
 * @typedef {object} MultigridOptions
 * @property {Float64Array} [elementScale] One a cell: the factors `operator` was assembled with, as they are now.
 * @property {number} [coarsestNodes] A level this small is factored, not made coarser. Default {@link COARSEST_NODES}.
 * @property {AbortSignal} [signal] Heard about every `sliceMs`.
 * @property {number} [sliceMs] Default 100 ms.
 */

/**
 * - `cancelled`: the signal was aborted;
 * - `too-large`, `not-positive-definite`: the coarsest level could not be factored (`../linalg/ldl.js`).
 *
 * @typedef {{ ok: true, bytes: number, precondition: (r: Float64Array, z: Float64Array) => void }
 *   | { ok: false, reason: 'cancelled' | 'too-large' | 'not-positive-definite' }} MultigridOutcome `bytes` is what it
 *   holds on to; `precondition` is `solvePcg`'s `preconditioner`.
 */

/**
 * @param {VoxelGrid} grid
 * @param {Float64Array} ke The 24 × 24 element stiffness `operator` was assembled from, that of a cell with a factor of 1.
 * @param {VoxelOperator} operator
 * @param {MultigridOptions} [options]
 * @returns {Promise<MultigridOutcome>}
 */
export async function createMultigrid(grid, ke, operator, options = {}) {
  const { signal, coarsestNodes = COARSEST_NODES } = options
  const sliceMs = options.sliceMs ?? 100
  const { equationOf } = operator
  const n = operator.size
  let sliceStart = performance.now()
  /** Lets a cancel in; true when there was one. */
  const stopped = async () => {
    if (signal !== undefined && performance.now() - sliceStart >= sliceMs) {
      await yieldToEventLoop()
      sliceStart = performance.now()
    }
    return signal?.aborted === true
  }
  if (await stopped()) return { ok: false, reason: 'cancelled' }

  const weights = childWeights()
  /** @type {Level[]} */
  const levels = []
  let coarser = coarsen(grid.dims, grid.elementCell)
  let stiffness = firstStiffness(ke, options.elementScale, operator.elementDofs, coarser, weights)
  const first = transferOf(grid, coarser.lattice)
  for (;;) {
    if (await stopped()) return { ok: false, reason: 'cancelled' }
    const level = assembleLevel(coarser.lattice, coarser.cells, stiffness, coarser.lattice.nodeCount <= coarsestNodes)
    levels.push(level)
    if (coarser.lattice.nodeCount <= coarsestNodes) break
    if (await stopped()) return { ok: false, reason: 'cancelled' }
    const next = coarsen(coarser.lattice.dims, coarser.cells)
    const above = stiffness
    const own = next.cells
    stiffness = matrices(own.length)
    for (let e = 0; e < above.length; e++) addProduct(above[e], weights[next.child[e]], stiffness[next.parent[e]])
    level.transfer = transferOf(level.lattice, next.lattice)
    coarser = next
  }
  stiffness = []
  const factor = await factorCoarsest(levels[levels.length - 1], { signal, sliceMs })
  if (!factor.ok) return factor

  // Damped Jacobi on the mesh's own cells.
  const damped = operator.diagonal()
  const omega = DAMPING / largestEigenvalue(ke)
  for (let i = 0; i < n; i++) damped[i] = omega / damped[i]
  const image = new Float64Array(n)

  const taken = new Float64Array(3)
  /** x ← a V-cycle on level l for its b. @param {number} l */
  const cycle = (l) => {
    const level = levels[l]
    if (l === levels.length - 1) return factor.solve(level.b, level.x)
    const { transfer, x, b, r, inverse: free } = level
    const below = levels[l + 1]
    sweepDown(level)
    for (let i = 0; i < r.length; i++) r[i] = free[i] === 0 ? 0 : b[i] - r[i]
    const { start, from, weight } = /** @type {Transfer} */ (transfer)
    below.b.fill(0)
    for (let node = 0; node + 1 < start.length; node++) {
      const n = 3 * node
      giveTo(below.b, start[node], start[node + 1], from, weight, r[n], r[n + 1], r[n + 2])
    }
    cycle(l + 1)
    for (let node = 0; node + 1 < start.length; node++) {
      const n = 3 * node
      takeFrom(below.x, start[node], start[node + 1], from, weight, taken)
      if (free[n] !== 0) x[n] += taken[0]
      if (free[n + 1] !== 0) x[n + 1] += taken[1]
      if (free[n + 2] !== 0) x[n + 2] += taken[2]
    }
    sweepUp(level)
  }

  return {
    ok: true,
    bytes: factor.bytes + levels.reduce((sum, { block, column }) => sum + block.byteLength + column.byteLength, 0),
    precondition(r, z) {
      for (let i = 0; i < n; i++) z[i] = damped[i] * r[i]
      operator.apply(z, image)
      const below = levels[0]
      const { start, from, weight } = first
      below.b.fill(0)
      for (let node = 0; node < grid.nodeCount; node++) {
        const e0 = equationOf[3 * node]
        const e1 = equationOf[3 * node + 1]
        const e2 = equationOf[3 * node + 2]
        // A held one has nothing left.
        const left0 = e0 < 0 ? 0 : r[e0] - image[e0]
        const left1 = e1 < 0 ? 0 : r[e1] - image[e1]
        const left2 = e2 < 0 ? 0 : r[e2] - image[e2]
        giveTo(below.b, start[node], start[node + 1], from, weight, left0, left1, left2)
      }
      cycle(0)
      for (let node = 0; node < grid.nodeCount; node++) {
        takeFrom(below.x, start[node], start[node + 1], from, weight, taken)
        for (let d = 0; d < 3; d++) {
          const equation = equationOf[3 * node + d]
          if (equation >= 0) z[equation] += taken[d]
        }
      }
      operator.apply(z, image)
      for (let i = 0; i < n; i++) z[i] += damped[i] * (r[i] - image[i])
    },
  }
}

/**
 * The next level's cells: two a side of these.
 *
 * @param {readonly number[]} dims
 * @param {Int32Array} cells The solid cells, by their index in `dims`.
 */
function coarsen([nx, ny, nz], cells) {
  const dims = [Math.ceil(nx / 2), Math.ceil(ny / 2), Math.ceil(nz / 2)]
  const [cx, cy, cz] = dims
  const elementOf = new Int32Array(cx * cy * cz).fill(-1)
  const parent = new Int32Array(cells.length)
  const child = new Uint8Array(cells.length)
  for (let e = 0; e < cells.length; e++) {
    const i = cells[e] % nx
    const j = Math.floor(cells[e] / nx) % ny
    const k = Math.floor(cells[e] / (nx * ny))
    parent[e] = (i >> 1) + cx * ((j >> 1) + cy * (k >> 1))
    child[e] = (i & 1) | ((j & 1) << 1) | ((k & 1) << 2)
    elementOf[parent[e]] = 0
  }
  let count = 0
  for (let cell = 0; cell < elementOf.length; cell++) if (elementOf[cell] === 0) elementOf[cell] = count++
  const own = new Int32Array(count)
  for (let cell = 0; cell < elementOf.length; cell++) if (elementOf[cell] >= 0) own[elementOf[cell]] = cell
  for (let e = 0; e < parent.length; e++) parent[e] = elementOf[parent[e]]

  const px = cx + 1
  const pxy = px * (cy + 1)
  const nodeOfLattice = new Int32Array(pxy * (cz + 1)).fill(-1)
  for (let e = 0; e < count; e++) for (let a = 0; a < 8; a++) nodeOfLattice[cornerOf(own[e], cx, cy, a)] = 0
  let nodeCount = 0
  for (let point = 0; point < nodeOfLattice.length; point++) if (nodeOfLattice[point] === 0) nodeOfLattice[point] = nodeCount++
  const latticeOfNode = new Int32Array(nodeCount)
  for (let point = 0; point < nodeOfLattice.length; point++) if (nodeOfLattice[point] >= 0) latticeOfNode[nodeOfLattice[point]] = point
  return { lattice: { dims, nodeCount, nodeOfLattice, latticeOfNode }, cells: own, parent, child }
}

/** The lattice point of a cell's corner a = ix + 2·iy + 4·iz. @param {number} cell @param {number} nx @param {number} ny @param {number} a */
function cornerOf(cell, nx, ny, a) {
  const i = (cell % nx) + (a & 1)
  const j = (Math.floor(cell / nx) % ny) + ((a >> 1) & 1)
  const k = Math.floor(cell / (nx * ny)) + (a >> 2)
  return i + (nx + 1) * (j + (ny + 1) * k)
}

/**
 * For each of a cell's eight children, how its corners (rows) follow the cell's (columns): 8 × 8.
 *
 * @returns {Float64Array[]}
 */
function childWeights() {
  return Array.from({ length: 8 }, (_, child) => {
    const out = new Float64Array(64)
    for (let corner = 0; corner < 8; corner++) {
      for (let a = 0; a < 8; a++) {
        let w = 1
        for (let d = 0; d < 3; d++) {
          const at = (((child >> d) & 1) + ((corner >> d) & 1)) / 2
          w *= (a >> d) & 1 ? at : 1 - at
        }
        out[corner * 8 + a] = w
      }
    }
    return out
  })
}

/** That many 24 × 24 matrices of zeros in one buffer: thousands of their own, made at every step, held on to memory. @param {number} count */
function matrices(count) {
  const all = new Float64Array(576 * count)
  return Array.from({ length: count }, (_, i) => all.subarray(576 * i, 576 * i + 576))
}

const product = new Float64Array(576)

/**
 * The stiffness of the first level's cells. Without factors, those with the same children and none of them held are the
 * same, and share one matrix: most are, and there can be thousands.
 *
 * @param {Float64Array} ke
 * @param {Float64Array | undefined} elementScale
 * @param {Int32Array} elementDofs
 * @param {{ cells: Int32Array, parent: Int32Array, child: Uint8Array }} coarser
 * @param {Float64Array[]} weights
 * @returns {Float64Array[]} 576 a cell.
 */
function firstStiffness(ke, elementScale, elementDofs, { cells, parent, child }, weights) {
  const children = new Uint8Array(cells.length)
  const held = new Uint8Array(cells.length)
  for (let e = 0; e < parent.length; e++) {
    children[parent[e]] |= 1 << child[e]
    for (let i = 0; i < 24; i++) if (elementDofs[e * 24 + i] < 0) held[parent[e]] = 1
  }
  const whole = weights.map((w) => {
    const out = new Float64Array(576)
    addProduct(ke, w, out)
    return out
  })
  /** @type {Map<number, Float64Array>} */
  const shared = new Map()
  const stiffness = elementScale !== undefined ? matrices(cells.length) : Array.from(children, (mask, cell) => {
    if (held[cell] === 1) return new Float64Array(576)
    let made = shared.get(mask)
    if (made === undefined) {
      made = new Float64Array(576)
      for (let c = 0; c < 8; c++) if ((mask >> c) & 1) for (let i = 0; i < 576; i++) made[i] += whole[c][i]
      shared.set(mask, made)
    }
    return made
  })
  const free = new Float64Array(576)
  for (let e = 0; e < parent.length; e++) {
    const factor = elementScale === undefined ? 1 : elementScale[e]
    if (held[parent[e]] === 0) {
      if (elementScale === undefined) continue
      const own = stiffness[parent[e]]
      const part = whole[child[e]]
      for (let i = 0; i < 576; i++) own[i] += factor * part[i]
      continue
    }
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) free[i * 24 + j] = elementDofs[e * 24 + i] < 0 || elementDofs[e * 24 + j] < 0 ? 0 : factor * ke[i * 24 + j]
    addProduct(free, weights[child[e]], stiffness[parent[e]])
  }
  return stiffness
}

/** out ← out + (W ⊗ I₃)ᵀ·K·(W ⊗ I₃), all 24 × 24. @param {Float64Array} k @param {Float64Array} w @param {Float64Array} out */
function addProduct(k, w, out) {
  product.fill(0)
  for (let corner = 0; corner < 8; corner++) {
    for (let a = 0; a < 8; a++) {
      const s = w[corner * 8 + a]
      if (s === 0) continue
      for (let i = 0; i < 24; i++) for (let d = 0; d < 3; d++) product[i * 24 + 3 * a + d] += s * k[i * 24 + 3 * corner + d]
    }
  }
  for (let corner = 0; corner < 8; corner++) {
    for (let a = 0; a < 8; a++) {
      const s = w[corner * 8 + a]
      if (s === 0) continue
      for (let d = 0; d < 3; d++) for (let j = 0; j < 24; j++) out[(3 * a + d) * 24 + j] += s * product[(3 * corner + d) * 24 + j]
    }
  }
}

/** @param {{ dims: readonly number[], nodeCount: number, latticeOfNode: Int32Array }} fine @param {Lattice} coarse @returns {Transfer} */
function transferOf(fine, coarse) {
  const px = fine.dims[0] + 1
  const py = fine.dims[1] + 1
  const cx = coarse.dims[0] + 1
  const cxy = cx * (coarse.dims[1] + 1)
  const start = new Int32Array(fine.nodeCount + 1)
  const from = []
  const weight = []
  for (let node = 0; node < fine.nodeCount; node++) {
    const point = fine.latticeOfNode[node]
    const i = point % px
    const j = Math.floor(point / px) % py
    const k = Math.floor(point / (px * py))
    const base = (i >> 1) + cx * (j >> 1) + cxy * (k >> 1)
    const w = 1 / ((1 + (i & 1)) * (1 + (j & 1)) * (1 + (k & 1)))
    for (let c = 0; c <= (k & 1); c++) for (let b = 0; b <= (j & 1); b++) for (let a = 0; a <= (i & 1); a++) {
      from.push(coarse.nodeOfLattice[base + a + cx * b + cxy * c])
      weight.push(w)
    }
    start[node + 1] = from.length
  }
  return { start, from: Int32Array.from(from), weight: Float64Array.from(weight) }
}

/**
 * @param {Lattice} lattice
 * @param {Int32Array} cells
 * @param {Float64Array[]} stiffness 576 a cell.
 * @param {boolean} coarsest
 * @returns {Level}
 */
function assembleLevel(lattice, cells, stiffness, coarsest) {
  const { dims, nodeCount, nodeOfLattice } = lattice
  // The 27 nodes a node can share a cell with, by their offset.
  const slot = new Int32Array(nodeCount * 27).fill(-1)
  const node = new Int32Array(8)
  const nodesOf = (/** @type {number} */ e) => {
    for (let a = 0; a < 8; a++) node[a] = nodeOfLattice[cornerOf(cells[e], dims[0], dims[1], a)]
  }
  const offset = (/** @type {number} */ a, /** @type {number} */ b) => 13 + ((b & 1) - (a & 1)) + 3 * (((b >> 1) & 1) - ((a >> 1) & 1)) + 9 * ((b >> 2) - (a >> 2))
  for (let e = 0; e < cells.length; e++) {
    nodesOf(e)
    for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) slot[node[a] * 27 + offset(a, b)] = node[b]
  }
  const start = new Int32Array(nodeCount + 1)
  let blocks = 0
  for (let s = 0; s < slot.length; s++) if (slot[s] >= 0) blocks += 1
  const column = new Int32Array(blocks)
  blocks = 0
  for (let row = 0; row < nodeCount; row++) {
    for (let s = row * 27; s < row * 27 + 27; s++) {
      if (slot[s] < 0) continue
      column[blocks] = slot[s]
      slot[s] = blocks++
    }
    start[row + 1] = blocks
  }
  // 32 bits are plenty for a sweep, and half the memory. The coarsest level is factored, which is not so forgiving.
  const sum = coarsest ? new Float64Array(blocks * 9) : new Float32Array(blocks * 9)
  for (let e = 0; e < cells.length; e++) {
    nodesOf(e)
    const own = stiffness[e]
    for (let a = 0; a < 8; a++) {
      for (let b = 0; b < 8; b++) {
        const at = slot[node[a] * 27 + offset(a, b)] * 9
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) sum[at + 3 * i + j] += own[(3 * a + i) * 24 + 3 * b + j]
      }
    }
  }
  const size = nodeCount * 3
  const inverse = new Float64Array(size)
  let largest = 0
  for (let row = 0; row < nodeCount; row++) for (let i = 0; i < 3; i++) largest = Math.max(largest, sum[slot[row * 27 + 13] * 9 + 4 * i])
  for (let row = 0; row < nodeCount; row++) {
    for (let i = 0; i < 3; i++) {
      const diagonal = sum[slot[row * 27 + 13] * 9 + 4 * i]
      inverse[3 * row + i] = diagonal > 1e-12 * largest ? 1 / diagonal : 0
    }
  }
  const own = Int32Array.from({ length: nodeCount }, (_, row) => slot[row * 27 + 13])
  return { lattice, size, start, column, own, block: sum, inverse, x: new Float64Array(size), b: new Float64Array(size), r: new Float64Array(size), transfer: null }
}

/**
 * b ← b + w · (v0, v1, v2) at the coarse nodes a fine node is read from.
 *
 * @param {Float64Array} b
 * @param {number} p Where they start in the transfer.
 * @param {number} end And end.
 * @param {Int32Array} from
 * @param {Float64Array} weight
 * @param {number} v0
 * @param {number} v1
 * @param {number} v2
 */
function giveTo(b, p, end, from, weight, v0, v1, v2) {
  for (; p < end; p++) {
    const w = weight[p]
    const c = 3 * from[p]
    b[c] += w * v0
    b[c + 1] += w * v1
    b[c + 2] += w * v2
  }
}

/**
 * out ← Σ w · x over the coarse nodes a fine node is read from: its three displacements.
 *
 * @param {Float64Array} x
 * @param {number} p Where they start in the transfer.
 * @param {number} end And end.
 * @param {Int32Array} from
 * @param {Float64Array} weight
 * @param {Float64Array} out
 */
function takeFrom(x, p, end, from, weight, out) {
  let s0 = 0
  let s1 = 0
  let s2 = 0
  for (; p < end; p++) {
    const w = weight[p]
    const c = 3 * from[p]
    s0 += w * x[c]
    s1 += w * x[c + 1]
    s2 += w * x[c + 2]
  }
  out[0] = s0
  out[1] = s1
  out[2] = s2
}

/**
 * x ← one Gauss–Seidel sweep for b down the nodes, starting from zero, and r ← A·x. Before a node's own block both need
 * the same products, and after it the sweep still finds only zeros, so the two together go through the matrix once.
 *
 * @param {Level} level
 */
function sweepDown({ start, column, own, block, inverse, x, b, r }) {
  const nodes = own.length
  for (let node = 0; node < nodes; node++) {
    const n = 3 * node
    let s0 = b[n]
    let s1 = b[n + 1]
    let s2 = b[n + 2]
    let r0 = 0
    let r1 = 0
    let r2 = 0
    for (let p = start[node]; p < own[node]; p++) {
      const c = 3 * column[p]
      const q = 9 * p
      const x0 = x[c]
      const x1 = x[c + 1]
      const x2 = x[c + 2]
      const v0 = block[q] * x0 + block[q + 1] * x1 + block[q + 2] * x2
      const v1 = block[q + 3] * x0 + block[q + 4] * x1 + block[q + 5] * x2
      const v2 = block[q + 6] * x0 + block[q + 7] * x1 + block[q + 8] * x2
      s0 -= v0
      s1 -= v1
      s2 -= v2
      r0 += v0
      r1 += v1
      r2 += v2
    }
    const q = 9 * own[node]
    const x0 = s0 * inverse[n]
    const x1 = (s1 - block[q + 3] * x0) * inverse[n + 1]
    const x2 = (s2 - block[q + 6] * x0 - block[q + 7] * x1) * inverse[n + 2]
    x[n] = x0
    x[n + 1] = x1
    x[n + 2] = x2
    r[n] = r0 + (block[q] * x0 + block[q + 1] * x1 + block[q + 2] * x2)
    r[n + 1] = r1 + (block[q + 3] * x0 + block[q + 4] * x1 + block[q + 5] * x2)
    r[n + 2] = r2 + (block[q + 6] * x0 + block[q + 7] * x1 + block[q + 8] * x2)
  }
  for (let node = 0; node < nodes; node++) {
    const n = 3 * node
    let r0 = r[n]
    let r1 = r[n + 1]
    let r2 = r[n + 2]
    for (let p = own[node] + 1; p < start[node + 1]; p++) {
      const c = 3 * column[p]
      const q = 9 * p
      const x0 = x[c]
      const x1 = x[c + 1]
      const x2 = x[c + 2]
      r0 += block[q] * x0 + block[q + 1] * x1 + block[q + 2] * x2
      r1 += block[q + 3] * x0 + block[q + 4] * x1 + block[q + 5] * x2
      r2 += block[q + 6] * x0 + block[q + 7] * x1 + block[q + 8] * x2
    }
    r[n] = r0
    r[n + 1] = r1
    r[n + 2] = r2
  }
}

/** One Gauss–Seidel sweep of x for b, back up the nodes. @param {Level} level */
function sweepUp({ start, column, own, block, inverse, x, b }) {
  for (let node = own.length - 1; node >= 0; node--) {
    const n = 3 * node
    let s0 = b[n]
    let s1 = b[n + 1]
    let s2 = b[n + 2]
    for (let p = start[node]; p < start[node + 1]; p++) {
      if (p === own[node]) continue
      const c = 3 * column[p]
      const q = 9 * p
      const x0 = x[c]
      const x1 = x[c + 1]
      const x2 = x[c + 2]
      s0 -= block[q] * x0 + block[q + 1] * x1 + block[q + 2] * x2
      s1 -= block[q + 3] * x0 + block[q + 4] * x1 + block[q + 5] * x2
      s2 -= block[q + 6] * x0 + block[q + 7] * x1 + block[q + 8] * x2
    }
    const q = 9 * own[node]
    x[n + 2] = (s2 - block[q + 6] * x[n] - block[q + 7] * x[n + 1]) * inverse[n + 2]
    x[n + 1] = (s1 - block[q + 3] * x[n] - block[q + 5] * x[n + 2]) * inverse[n + 1]
    x[n] = (s0 - block[q + 1] * x[n + 1] - block[q + 2] * x[n + 2]) * inverse[n]
  }
}

/**
 * The coarsest level factored.
 *
 * @param {Level} level
 * @param {import('../linalg/ldl.js').LdlOptions} options
 */
async function factorCoarsest({ lattice, size, start, column, block, inverse }, options) {
  const all = Int32Array.from({ length: size }, (_, i) => i)
  const order = dissectionOrder(/** @type {VoxelGrid} */ (/** @type {unknown} */ (lattice)), all, size)
  const position = new Int32Array(size)
  for (let k = 0; k < size; k++) position[order[k]] = k
  const colPtr = new Int32Array(size + 1)
  // The diagonal and half of the rest, at most.
  const rowIndex = new Int32Array((9 * column.length + size) / 2)
  const values = new Float64Array(rowIndex.length)
  let entries = 0
  for (let k = 0; k < size; k++) {
    const unknown = order[k]
    const node = Math.floor(unknown / 3)
    const d = unknown % 3
    for (let p = start[node]; p < start[node + 1]; p++) {
      for (let j = 0; j < 3; j++) {
        const other = 3 * column[p] + j
        if (other === unknown) {
          rowIndex[entries] = k
          values[entries++] = inverse[unknown] === 0 ? 1 : (1 + COARSEST_SHIFT) / inverse[unknown]
        } else if (position[other] < k && inverse[other] !== 0 && inverse[unknown] !== 0) {
          rowIndex[entries] = position[other]
          values[entries++] = block[9 * p + 3 * d + j]
        }
      }
    }
    colPtr[k + 1] = entries
  }
  const outcome = await factorLdl({ size, colPtr, rowIndex, values }, options)
  if (!outcome.ok) return outcome
  const { factor } = outcome
  const permuted = new Float64Array(size)
  return {
    ok: /** @type {const} */ (true),
    bytes: factor.bytes,
    solve: (/** @type {Float64Array} */ b, /** @type {Float64Array} */ x) => {
      for (let k = 0; k < size; k++) permuted[k] = b[order[k]]
      factor.solve(permuted, permuted)
      for (let k = 0; k < size; k++) x[order[k]] = inverse[order[k]] === 0 ? 0 : permuted[k]
    },
  }
}

/** The largest eigenvalue of D⁻¹·K for one cell, by the power method; 1 % over, for what 200 turns leave. @param {Float64Array} ke */
function largestEigenvalue(ke) {
  let x = Float64Array.from({ length: 24 }, (_, i) => 1 + ((i * 7) % 5) * (i % 2 === 0 ? 1 : -1))
  let value = 1
  for (let turn = 0; turn < 200; turn++) {
    const y = new Float64Array(24)
    let norm = 0
    for (let i = 0; i < 24; i++) {
      for (let j = 0; j < 24; j++) y[i] += ke[i * 24 + j] * x[j]
      y[i] /= ke[i * 25]
      norm = Math.max(norm, Math.abs(y[i]))
    }
    value = norm
    for (let i = 0; i < 24; i++) y[i] /= norm
    x = y
  }
  return value * 1.01
}
