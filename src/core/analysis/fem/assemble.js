// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stiffness system of a voxel mesh (`TODO/FIND-core-141`), built **matrix-free**: K·x is applied
 * element by element from the one 24 × 24 stiffness every cell shares (`./hex8.js`), and K is never
 * stored. `core-139` measured both routes on 100,000 unknowns: assembled CSR 1.3 s at a 768 MB peak,
 * matrix-free 2.1 s at 83 MB (`bench/results/2026-12-23-core-139.md`). A phone has the time and not
 * the memory, so this is the route.
 *
 * ## Held degrees of freedom
 *
 * A support holds a node's displacement at zero along some axes. Held degrees of freedom are
 * eliminated: they get no equation (`equationOf` −1), so the system PCG solves is the free ones
 * only, symmetric positive-definite when the supports stop every rigid motion (`./solveStatic.js`
 * checks that before solving).
 *
 * ## Loads
 *
 * {@link distributeForce} spreads a total force over a set of surface nodes by the area each
 * carries: every exposed cell face whose four corners are all in the set gives a quarter of its
 * area to each corner. That is the consistent nodal load of a uniform traction on a bilinear face,
 * so a uniform pull is reproduced exactly (the patch test). A set that covers no whole face (a
 * point, a line of nodes) shares the force equally.
 *
 * With a point for the force to go through, the shares lean linearly across the set, as the pressure under a load off
 * the middle does, until the force and its moment are those of the force at that point (`TODO/FIND-core-185`).
 *
 * ## A stiffness per cell
 *
 * The topology optimiser (`TODO/FIND-core-143`) gives each cell its own stiffness, E_e = s_e·E, by
 * its density. {@link assembleOperator} takes those factors as an optional array, read on every
 * `apply` and `diagonal`, so the optimiser changes them in place between solves and keeps one
 * operator. Without it every cell has the shared stiffness, as before.
 *
 * The operator's `apply` allocates nothing: it runs inside every conjugate-gradient iteration
 * (`CLAUDE.md`, Performance). It takes four cells and four rows of each together (`TODO/FIND-perf-017`): one row's
 * sum alone leaves the processor waiting for each addition. Every number is still added up in the order one cell after
 * another would, so the result is the same to the last bit, which the topology optimiser's layouts turn on.
 * Framework-free and worker-safe.
 *
 * @module core/analysis/fem/assemble
 */

import { nodePositionMm } from '../mesh/grid.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../linalg/dense.js').LinearOperator} LinearOperator */

/**
 * @typedef {object} VoxelOperatorParts
 * @property {Int32Array} equationOf Per node degree of freedom (3·node + axis), its equation, or −1 when held.
 * @property {Int32Array} elementDofs 24 a cell: the equation of each of its corners' degrees of freedom, or −1.
 */

/** @typedef {LinearOperator & VoxelOperatorParts & { diagonal: () => Float64Array }} VoxelOperator */

/**
 * The matrix-free stiffness operator of a grid, with the held degrees of freedom eliminated.
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} ke The shared 24 × 24 element stiffness, row-major.
 * @param {Uint8Array} held 3 a node: 1 where the displacement is held at zero.
 * @param {Float64Array} [elementScale] One a cell (element order): the factor on `ke` for that
 *   cell, read at every `apply` and `diagonal`. Default 1 everywhere.
 * @returns {VoxelOperator}
 * @throws {RangeError} For a stiffness that is not 24 × 24, or a mask or scale of the wrong length.
 */
export function assembleOperator(grid, ke, held, elementScale) {
  if (ke.length !== 576) throw new RangeError(`assemble: the element stiffness has ${ke.length} entries, not 24 × 24`)
  if (held.length !== grid.nodeCount * 3) throw new RangeError(`assemble: the held mask has ${held.length} entries for ${grid.nodeCount} nodes`)
  if (elementScale !== undefined && elementScale.length !== grid.elementCount) {
    throw new RangeError(`assemble: the element scale has ${elementScale.length} entries for ${grid.elementCount} cells`)
  }
  const equationOf = new Int32Array(grid.nodeCount * 3)
  let size = 0
  for (let dof = 0; dof < equationOf.length; dof++) equationOf[dof] = held[dof] === 0 ? size++ : -1
  const elements = grid.elementCount
  const elementDofs = new Int32Array(elements * 24)
  for (let e = 0; e < elements; e++) {
    for (let a = 0; a < 8; a++) {
      const node = grid.elementNodes[e * 8 + a]
      for (let d = 0; d < 3; d++) elementDofs[e * 24 + 3 * a + d] = equationOf[3 * node + d]
    }
  }
  // Most corners are free along all three axes, and their equations then follow one another: the first, or −1.
  const freeCorner = new Int32Array(elements * 8)
  for (let c = 0; c < freeCorner.length; c++) {
    freeCorner[c] = elementDofs[3 * c] >= 0 && elementDofs[3 * c + 1] >= 0 && elementDofs[3 * c + 2] >= 0 ? elementDofs[3 * c] : -1
  }
  // Four cells side by side: their corners' displacements, and the forces those give.
  const local = new Float64Array(96)
  const sums = new Float64Array(96)
  return {
    size,
    equationOf,
    elementDofs,
    apply(x, out) {
      out.fill(0)
      for (let first = 0; first < elements; first += 4) {
        const lanes = Math.min(4, elements - first)
        for (let lane = 0; lane < lanes; lane++) {
          const corners = (first + lane) * 8
          for (let a = 0; a < 8; a++) {
            const at = 12 * a + lane
            const c = freeCorner[corners + a]
            if (c >= 0) {
              local[at] = x[c]
              local[at + 4] = x[c + 1]
              local[at + 8] = x[c + 2]
              continue
            }
            for (let d = 0; d < 3; d++) {
              const equation = elementDofs[3 * (corners + a) + d]
              local[at + 4 * d] = equation < 0 ? 0 : x[equation]
            }
          }
        }
        // A lane past the last cell works on what an earlier one left, and is not read.
        multiplyFour(ke, local, sums)
        // Not before all four are done, and one cell after another: a node they share adds them up in that order.
        for (let lane = 0; lane < lanes; lane++) {
          const corners = (first + lane) * 8
          const scale = elementScale === undefined ? 1 : elementScale[first + lane]
          for (let a = 0; a < 8; a++) {
            const at = 12 * a + lane
            const c = freeCorner[corners + a]
            if (c >= 0) {
              out[c] += scale * sums[at]
              out[c + 1] += scale * sums[at + 4]
              out[c + 2] += scale * sums[at + 8]
              continue
            }
            for (let d = 0; d < 3; d++) {
              const equation = elementDofs[3 * (corners + a) + d]
              if (equation >= 0) out[equation] += scale * sums[at + 4 * d]
            }
          }
        }
      }
    },
    diagonal() {
      const diagonal = new Float64Array(size)
      for (let e = 0; e < elements; e++) {
        const scale = elementScale === undefined ? 1 : elementScale[e]
        for (let i = 0; i < 24; i++) {
          const r = elementDofs[e * 24 + i]
          if (r >= 0) diagonal[r] += scale * ke[i * 25]
        }
      }
      return diagonal
    },
  }
}

/**
 * ke · x for four vectors, each sum in the order of its columns.
 *
 * @param {Float64Array} ke 24 × 24, row-major.
 * @param {Float64Array} x 24 × 4: the four vectors side by side.
 * @param {Float64Array} out The same shape.
 */
function multiplyFour(ke, x, out) {
  for (let i = 0; i < 24; i += 4) {
    const row0 = i * 24
    const row1 = row0 + 24
    const row2 = row0 + 48
    const row3 = row0 + 72
    // s, the vector, the row.
    let s00 = 0
    let s10 = 0
    let s20 = 0
    let s30 = 0
    let s01 = 0
    let s11 = 0
    let s21 = 0
    let s31 = 0
    let s02 = 0
    let s12 = 0
    let s22 = 0
    let s32 = 0
    let s03 = 0
    let s13 = 0
    let s23 = 0
    let s33 = 0
    for (let j = 0; j < 24; j++) {
      const x0 = x[4 * j]
      const x1 = x[4 * j + 1]
      const x2 = x[4 * j + 2]
      const x3 = x[4 * j + 3]
      const k0 = ke[row0 + j]
      const k1 = ke[row1 + j]
      const k2 = ke[row2 + j]
      const k3 = ke[row3 + j]
      s00 += k0 * x0
      s10 += k0 * x1
      s20 += k0 * x2
      s30 += k0 * x3
      s01 += k1 * x0
      s11 += k1 * x1
      s21 += k1 * x2
      s31 += k1 * x3
      s02 += k2 * x0
      s12 += k2 * x1
      s22 += k2 * x2
      s32 += k2 * x3
      s03 += k3 * x0
      s13 += k3 * x1
      s23 += k3 * x2
      s33 += k3 * x3
    }
    out[4 * i] = s00
    out[4 * i + 1] = s10
    out[4 * i + 2] = s20
    out[4 * i + 3] = s30
    out[4 * i + 4] = s01
    out[4 * i + 5] = s11
    out[4 * i + 6] = s21
    out[4 * i + 7] = s31
    out[4 * i + 8] = s02
    out[4 * i + 9] = s12
    out[4 * i + 10] = s22
    out[4 * i + 11] = s32
    out[4 * i + 12] = s03
    out[4 * i + 13] = s13
    out[4 * i + 14] = s23
    out[4 * i + 15] = s33
  }
}

/**
 * The four lattice offsets of each face of a cell, in the order +x, −x, +y, −y, +z, −z, each in
 * lattice order (the face's two in-plane axes, the lower axis fastest).
 *
 * @param {number} px Lattice points along x.
 * @param {number} pxy Lattice points in one x–y layer.
 * @returns {number[][]}
 */
export function faceCorners(px, pxy) {
  return [
    [1, 1 + px, 1 + pxy, 1 + px + pxy],
    [0, px, pxy, px + pxy],
    [px, px + 1, px + pxy, px + 1 + pxy],
    [0, 1, pxy, 1 + pxy],
    [pxy, 1 + pxy, px + pxy, px + 1 + pxy],
    [0, 1, px, px + 1],
  ]
}

/**
 * @typedef {object} Spread
 * @property {boolean} byArea True when the force went by area over whole faces; false when shared equally.
 * @property {number} areaMm2 The loaded area (0 when shared equally).
 */

/**
 * The share of a load each node of a set takes.
 *
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes Not empty.
 * @returns {{ share: Float64Array, faces: number }} One a node, summing to 1; the whole cell faces covered.
 */
function areaShares(grid, nodes) {
  const [nx, ny] = grid.dims
  const px = nx + 1
  const pxy = px * (ny + 1)
  const inSet = new Uint8Array(grid.nodeOfLattice.length)
  for (let s = 0; s < nodes.length; s++) inSet[grid.latticeOfNode[nodes[s]]] = 1
  const weight = new Float64Array(nodes.length)
  const slotOf = new Int32Array(grid.nodeOfLattice.length).fill(-1)
  for (let s = 0; s < nodes.length; s++) slotOf[grid.latticeOfNode[nodes[s]]] = s
  const corners = faceCorners(px, pxy)
  const layer = nx * ny
  const { occupancy, elementCell } = grid
  const [, , nz] = grid.dims
  let faces = 0
  for (let e = 0; e < grid.elementCount; e++) {
    const cell = elementCell[e]
    const i = cell % nx
    const j = Math.floor(cell / nx) % ny
    const k = Math.floor(cell / layer)
    const base = i + px * (j + (ny + 1) * k)
    for (let f = 0; f < 6; f++) {
      // A face is exposed when no solid cell lies across it (the grid's edge counts as empty).
      const exposed =
        f === 0 ? i === nx - 1 || occupancy[cell + 1] === 0
          : f === 1 ? i === 0 || occupancy[cell - 1] === 0
            : f === 2 ? j === ny - 1 || occupancy[cell + nx] === 0
              : f === 3 ? j === 0 || occupancy[cell - nx] === 0
                : f === 4 ? k === nz - 1 || occupancy[cell + layer] === 0
                  : k === 0 || occupancy[cell - layer] === 0
      if (!exposed) continue
      const c = corners[f]
      if (inSet[base + c[0]] && inSet[base + c[1]] && inSet[base + c[2]] && inSet[base + c[3]]) {
        for (let q = 0; q < 4; q++) weight[slotOf[base + c[q]]] += 0.25
        faces += 1
      }
    }
  }
  const total = faces > 0 ? faces : nodes.length
  for (let s = 0; s < nodes.length; s++) weight[s] = (faces > 0 ? weight[s] : 1) / total
  return { share: weight, faces }
}

/** @param {VoxelGrid} grid @param {ArrayLike<number>} nodes @param {Float64Array} share @returns {[number, number, number]} */
function centreOf(grid, nodes, share) {
  const at = new Float64Array(3)
  const centre = /** @type {[number, number, number]} */ ([0, 0, 0])
  for (let s = 0; s < nodes.length; s++) {
    nodePositionMm(grid, nodes[s], at)
    for (let d = 0; d < 3; d++) centre[d] += share[s] * at[d]
  }
  return centre
}

/**
 * Where a force spread over a set of nodes by area acts: the middle of the area, or as near a point as
 * {@link distributeForce} can bring it.
 *
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes Not empty.
 * @param {Readonly<[number, number, number]>} [throughMm] As {@link distributeForce} takes it.
 * @returns {[number, number, number]} World mm.
 */
export function loadCentreMm(grid, nodes, throughMm) {
  const { share } = areaShares(grid, nodes)
  if (throughMm !== undefined) leanShares(grid, nodes, share, throughMm)
  return centreOf(grid, nodes, share)
}

/** A load nearer its point than this is through it, in cells. */
const ON_LINE_CELLS = 1e-6
/** A set this much narrower one way than its widest has no width that way to lean a load across (squared, as a share). */
const NO_WIDTH = 1e-9

/**
 * Lean the shares so that the force acts through a point, or leave them: each is multiplied by 1 + g·(x − centre), with g
 * from the set's second moments. On a flat face only the way there within the face counts. They are left when some would
 * turn negative, which is part of the face pulling while the rest pushes: no pad or bolt does that.
 *
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes
 * @param {Float64Array} share Changed in place.
 * @param {Readonly<[number, number, number]>} throughMm
 */
function leanShares(grid, nodes, share, throughMm) {
  const centre = centreOf(grid, nodes, share)
  const g = centre.map((at, d) => throughMm[d] - at)
  if (Math.hypot(...g) <= ON_LINE_CELLS * grid.cellSizeMm) return
  const at = new Float64Array(3)
  const m = new Float64Array(9)
  for (let s = 0; s < nodes.length; s++) {
    nodePositionMm(grid, nodes[s], at)
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) m[3 * a + b] += share[s] * (at[a] - centre[a]) * (at[b] - centre[b])
  }
  // m·g = the way there, by Gauss-Jordan; m is positive semi-definite, so its diagonal serves as the pivots.
  const least = NO_WIDTH * Math.max(m[0], m[4], m[8])
  for (let p = 0; p < 3; p++) {
    const pivot = m[4 * p]
    if (!(pivot > least)) {
      // Flat this way, as every side is: nothing to lean across.
      g[p] = 0
      for (let q = 0; q < 3; q++) m[3 * p + q] = m[3 * q + p] = 0
      continue
    }
    for (let q = 0; q < 3; q++) m[3 * p + q] /= pivot
    g[p] /= pivot
    for (let r = 0; r < 3; r++) {
      const factor = m[3 * r + p]
      if (r === p || factor === 0) continue
      for (let q = 0; q < 3; q++) m[3 * r + q] -= factor * m[3 * p + q]
      g[r] -= factor * g[p]
    }
  }
  const leaned = new Float64Array(nodes.length)
  for (let s = 0; s < nodes.length; s++) {
    nodePositionMm(grid, nodes[s], at)
    const by = 1 + g[0] * (at[0] - centre[0]) + g[1] * (at[1] - centre[1]) + g[2] * (at[2] - centre[2])
    if (by < 0 && share[s] > 0) return
    leaned[s] = share[s] * by
  }
  share.set(leaned)
}

/**
 * Add a total force, spread over a set of nodes, into a nodal force vector.
 *
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes Node numbers (not empty).
 * @param {Readonly<[number, number, number]>} forceN The total force, N.
 * @param {Float64Array} out 3 a node; added to.
 * @param {Readonly<[number, number, number]>} [throughMm] A point the force acts through, world mm. Default the middle of the
 *   area, which is also where it stays when it cannot be moved without part of the face pulling the other way.
 * @returns {Spread}
 */
export function distributeForce(grid, nodes, forceN, out, throughMm) {
  const { share, faces } = areaShares(grid, nodes)
  if (throughMm !== undefined) leanShares(grid, nodes, share, throughMm)
  for (let s = 0; s < nodes.length; s++) {
    if (share[s] === 0) continue
    const n = 3 * nodes[s]
    out[n] += forceN[0] * share[s]
    out[n + 1] += forceN[1] * share[s]
    out[n + 2] += forceN[2] * share[s]
  }
  return { byArea: faces > 0, areaMm2: faces * grid.cellSizeMm ** 2 }
}

/**
 * The total force the supports exert, from a solved displacement: the sum of K·u over the held
 * degrees of freedom (a reaction pushes back, so it is minus the load for a body in equilibrium).
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} ke
 * @param {Uint8Array} held 3 a node.
 * @param {Float64Array} displacementMm 3 a node.
 * @returns {[number, number, number]} N.
 */
export function reactionOf(grid, ke, held, displacementMm) {
  const local = new Float64Array(24)
  const reaction = /** @type {[number, number, number]} */ ([0, 0, 0])
  for (let e = 0; e < grid.elementCount; e++) {
    let touches = false
    for (let a = 0; a < 8 && !touches; a++) {
      const n = 3 * grid.elementNodes[e * 8 + a]
      touches = held[n] === 1 || held[n + 1] === 1 || held[n + 2] === 1
    }
    if (!touches) continue
    for (let a = 0; a < 8; a++) {
      const n = 3 * grid.elementNodes[e * 8 + a]
      for (let d = 0; d < 3; d++) local[3 * a + d] = displacementMm[n + d]
    }
    for (let i = 0; i < 24; i++) {
      const node = grid.elementNodes[e * 8 + Math.floor(i / 3)]
      const d = i % 3
      if (held[3 * node + d] !== 1) continue
      let s = 0
      for (let j = 0; j < 24; j++) s += ke[i * 24 + j] * local[j]
      reaction[d] += s
    }
  }
  return reaction
}
