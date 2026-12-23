// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A voxel grid for the stress solver (`TODO/FIND-core-140`): which cubes of a regular lattice are
 * solid, the hex8 element each solid cube becomes, a number for every node an element uses, and the
 * nodes on the outside, looked up by a picked point or face so a load or a support can be put on
 * them. `./voxelize.js` fills one from a body; this module knows nothing about bodies.
 *
 * ## Indexing
 *
 * - **Cell** (i, j, k), 0 ≤ i < nx and so on, is `i + nx·(j + ny·k)`. It spans
 *   `originMm + [i, i + 1]·h` along x, and likewise on y and z.
 * - **Lattice point** (i, j, k), 0 ≤ i ≤ nx, is `i + (nx + 1)·(j + (ny + 1)·k)`, the numbering
 *   `bench/analysis-solve.mjs`'s `voxelBox` uses. Its position is `originMm + (i, j, k)·h`.
 * - **Node** numbers go only to lattice points some solid cell touches, in lattice order, so a
 *   solver's unknowns are dense and roughly banded. `nodeOfLattice` maps a point to its node (−1
 *   when unused); `latticeOfNode` maps back.
 * - **Element** e is the e-th solid cell in cell order. Its eight nodes, in `elementNodes[8e …]`,
 *   are in the hex8 order `a = ix + 2·iy + 4·iz` of `hex8Stiffness` in `bench/analysis-solve.mjs`,
 *   which `core-141`'s element takes.
 *
 * ## Units and frames
 *
 * Millimetres, document frame (Z up). Cells are cubes of side `cellSizeMm`; a hex8 stiffness for
 * a cube of side h needs nothing else from the grid.
 *
 * ## Not persisted
 *
 * A grid is derived from the timeline like any other geometry and thrown away (`CLAUDE.md`,
 * Architecture). It is plain typed arrays, so it crosses a worker boundary by transferring them,
 * and it must never sit in a reactive store.
 *
 * Framework-free and DOM-free (`CLAUDE.md`, Project Structure).
 *
 * @module core/analysis/mesh/grid
 */

/** @typedef {[number, number, number]} Vec3Mm */

/**
 * @typedef {object} VoxelGrid
 * @property {Vec3Mm} originMm The low corner of cell (0, 0, 0), mm.
 * @property {number} cellSizeMm The side of every cell, mm.
 * @property {[number, number, number]} dims Cells along x, y and z.
 * @property {Uint8Array} occupancy 1 for a solid cell, 0 for empty, by cell index.
 * @property {number} elementCount Solid cells.
 * @property {Int32Array} elementCell The cell index of each element, ascending.
 * @property {Int32Array} elementNodes Eight node numbers per element, hex8 corner order.
 * @property {number} nodeCount Lattice points some element uses.
 * @property {Int32Array} nodeOfLattice The node at each lattice point, or −1.
 * @property {Int32Array} latticeOfNode The lattice point of each node.
 */

/**
 * @typedef {object} GridInput
 * @property {Vec3Mm} originMm
 * @property {number} cellSizeMm
 * @property {[number, number, number]} dims
 * @property {Uint8Array} occupancy Length nx·ny·nz; any non-zero value is solid.
 */

/**
 * Bits of a surface node's `outward` mask: the directions its exposed cell faces look.
 */
export const OUTWARD = Object.freeze({ plusX: 1, minusX: 2, plusY: 4, minusY: 8, plusZ: 16, minusZ: 32 })

/** The unit vector of each `OUTWARD` bit, bit b at [3b … 3b + 2]. */
const OUTWARD_VECTORS = new Float64Array([1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1])

/**
 * Number the elements and nodes of an occupancy. The occupancy is kept by reference (values other
 * than 0 and 1 are normalised to 1 in place).
 *
 * @param {GridInput} input
 * @returns {VoxelGrid}
 * @throws {RangeError} On non-whole or non-positive dims, a cell size that is not a positive
 *   number, or an occupancy whose length is not nx·ny·nz.
 */
export function createVoxelGrid(input) {
  const { originMm, cellSizeMm, dims, occupancy } = input
  const [nx, ny, nz] = dims
  for (const n of dims) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError(`voxel grid: dims must be whole numbers from 1, got ${dims.join(' × ')}`)
  }
  if (!(cellSizeMm > 0) || !Number.isFinite(cellSizeMm)) {
    throw new RangeError(`voxel grid: the cell size must be a positive number of millimetres, got ${cellSizeMm}`)
  }
  const cells = nx * ny * nz
  if (occupancy.length !== cells) {
    throw new RangeError(`voxel grid: the occupancy has ${occupancy.length} cells, not ${nx} × ${ny} × ${nz} = ${cells}`)
  }
  const px = nx + 1
  const py = ny + 1
  const lattice = px * py * (nz + 1)

  let elementCount = 0
  for (let cell = 0; cell < cells; cell += 1) {
    if (occupancy[cell] !== 0) {
      occupancy[cell] = 1
      elementCount += 1
    }
  }
  const elementCell = new Int32Array(elementCount)
  const nodeOfLattice = new Int32Array(lattice).fill(-1)
  // Mark the lattice points solid cells use, then number them in lattice order.
  let e = 0
  for (let k = 0, cell = 0; k < nz; k += 1) {
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1, cell += 1) {
        if (occupancy[cell] === 0) continue
        elementCell[e] = cell
        e += 1
        const base = i + px * (j + py * k)
        nodeOfLattice[base] = 0
        nodeOfLattice[base + 1] = 0
        nodeOfLattice[base + px] = 0
        nodeOfLattice[base + px + 1] = 0
        nodeOfLattice[base + px * py] = 0
        nodeOfLattice[base + px * py + 1] = 0
        nodeOfLattice[base + px * py + px] = 0
        nodeOfLattice[base + px * py + px + 1] = 0
      }
    }
  }
  let nodeCount = 0
  for (let point = 0; point < lattice; point += 1) {
    if (nodeOfLattice[point] === 0) {
      nodeOfLattice[point] = nodeCount
      nodeCount += 1
    }
  }
  const latticeOfNode = new Int32Array(nodeCount)
  for (let point = 0; point < lattice; point += 1) {
    const node = nodeOfLattice[point]
    if (node >= 0) latticeOfNode[node] = point
  }
  // Corner a = ix + 2·iy + 4·iz, as hex8Stiffness numbers them.
  const cornerOffset = [0, 1, px, px + 1, px * py, px * py + 1, px * py + px, px * py + px + 1]
  const elementNodes = new Int32Array(elementCount * 8)
  for (let element = 0; element < elementCount; element += 1) {
    const cell = elementCell[element]
    const i = cell % nx
    const j = Math.floor(cell / nx) % ny
    const k = Math.floor(cell / (nx * ny))
    const base = i + px * (j + py * k)
    for (let a = 0; a < 8; a += 1) elementNodes[element * 8 + a] = nodeOfLattice[base + cornerOffset[a]]
  }
  return {
    originMm: [originMm[0], originMm[1], originMm[2]],
    cellSizeMm,
    dims: [nx, ny, nz],
    occupancy,
    elementCount,
    elementCell,
    elementNodes,
    nodeCount,
    nodeOfLattice,
    latticeOfNode,
  }
}

/**
 * The volume of the solid cells, mm³.
 *
 * @param {VoxelGrid} grid
 * @returns {number}
 */
export function gridVolumeMm3(grid) {
  return grid.elementCount * grid.cellSizeMm ** 3
}

/**
 * The centre of a cell, mm.
 *
 * @param {VoxelGrid} grid
 * @param {number} cell A cell index (not an element number: `grid.elementCell[e]` converts).
 * @param {Float64Array} out Written and returned.
 * @returns {Float64Array}
 */
export function cellCentreMm(grid, cell, out) {
  const [nx, ny] = grid.dims
  const h = grid.cellSizeMm
  out[0] = grid.originMm[0] + ((cell % nx) + 0.5) * h
  out[1] = grid.originMm[1] + ((Math.floor(cell / nx) % ny) + 0.5) * h
  out[2] = grid.originMm[2] + (Math.floor(cell / (nx * ny)) + 0.5) * h
  return out
}

/**
 * The position of a node, mm.
 *
 * @param {VoxelGrid} grid
 * @param {number} node
 * @param {Float64Array} out Written and returned.
 * @returns {Float64Array}
 */
export function nodePositionMm(grid, node, out) {
  return latticePositionMm(grid, grid.latticeOfNode[node], out)
}

/**
 * @param {VoxelGrid} grid
 * @param {number} point A lattice index.
 * @param {Float64Array} out
 * @returns {Float64Array}
 */
function latticePositionMm(grid, point, out) {
  const px = grid.dims[0] + 1
  const py = grid.dims[1] + 1
  const h = grid.cellSizeMm
  out[0] = grid.originMm[0] + (point % px) * h
  out[1] = grid.originMm[1] + (Math.floor(point / px) % py) * h
  out[2] = grid.originMm[2] + Math.floor(point / (px * py)) * h
  return out
}

/**
 * @typedef {object} Islands
 * @property {number} count Pieces of solid cells joined face to face.
 * @property {Int32Array} elementIsland The island (0 … count − 1) of each element.
 * @property {Int32Array} sizes Elements in each island.
 */

/**
 * The face-connected pieces of a grid. Cells that meet only at an edge or a corner are separate
 * pieces: they share one or two nodes, a hinge that carries no moment, so a solver must not treat
 * them as one part.
 *
 * @param {VoxelGrid} grid
 * @returns {Islands}
 */
export function islandsOf(grid) {
  const [nx, ny, nz] = grid.dims
  const { occupancy, elementCount, elementCell } = grid
  const cellElement = new Int32Array(occupancy.length).fill(-1)
  for (let element = 0; element < elementCount; element += 1) cellElement[elementCell[element]] = element
  const elementIsland = new Int32Array(elementCount).fill(-1)
  const queue = new Int32Array(elementCount)
  /** @type {number[]} */
  const sizes = []
  const layer = nx * ny
  for (let seed = 0; seed < elementCount; seed += 1) {
    if (elementIsland[seed] >= 0) continue
    const island = sizes.length
    let head = 0
    let tail = 0
    queue[tail++] = seed
    elementIsland[seed] = island
    while (head < tail) {
      const cell = elementCell[queue[head++]]
      const i = cell % nx
      const j = Math.floor(cell / nx) % ny
      const k = Math.floor(cell / layer)
      if (i > 0) tail = visit(cell - 1, tail)
      if (i < nx - 1) tail = visit(cell + 1, tail)
      if (j > 0) tail = visit(cell - nx, tail)
      if (j < ny - 1) tail = visit(cell + nx, tail)
      if (k > 0) tail = visit(cell - layer, tail)
      if (k < nz - 1) tail = visit(cell + layer, tail)
    }
    sizes.push(tail)

    /**
     * @param {number} neighbour
     * @param {number} at
     * @returns {number}
     */
    function visit(neighbour, at) {
      const element = cellElement[neighbour]
      if (element < 0 || elementIsland[element] >= 0) return at
      elementIsland[element] = island
      queue[at] = element
      return at + 1
    }
  }
  return { count: sizes.length, elementIsland, sizes: Int32Array.from(sizes) }
}

/**
 * @typedef {object} SurfaceNodes
 * @property {Int32Array} nodes The nodes on an exposed cell face, ascending.
 * @property {Uint8Array} outward Per node (same order), the {@link OUTWARD} bits of the faces it
 *   lies on. A node on a cavity's wall faces into the cavity.
 */

/** @type {WeakMap<VoxelGrid, SurfaceNodes>} */
const surfaceCache = new WeakMap()

/**
 * The nodes on the grid's surface: corners of a cell face with no solid cell behind it (the grid's
 * edge counts as empty), with the directions those faces look. Computed once per grid.
 *
 * @param {VoxelGrid} grid
 * @returns {SurfaceNodes}
 */
export function surfaceNodesOf(grid) {
  const known = surfaceCache.get(grid)
  if (known !== undefined) return known
  const [nx, ny, nz] = grid.dims
  const px = nx + 1
  const py = ny + 1
  const pxy = px * py
  const layer = nx * ny
  const { occupancy, elementCount, elementCell, nodeOfLattice } = grid
  const mask = new Uint8Array(nodeOfLattice.length)
  for (let element = 0; element < elementCount; element += 1) {
    const cell = elementCell[element]
    const i = cell % nx
    const j = Math.floor(cell / nx) % ny
    const k = Math.floor(cell / layer)
    const base = i + px * (j + py * k)
    // Each face: the neighbour across it, then its four lattice points.
    if (i === nx - 1 || occupancy[cell + 1] === 0) mark(OUTWARD.plusX, base + 1, base + 1 + px, base + 1 + pxy, base + 1 + px + pxy)
    if (i === 0 || occupancy[cell - 1] === 0) mark(OUTWARD.minusX, base, base + px, base + pxy, base + px + pxy)
    if (j === ny - 1 || occupancy[cell + nx] === 0) mark(OUTWARD.plusY, base + px, base + px + 1, base + px + pxy, base + px + 1 + pxy)
    if (j === 0 || occupancy[cell - nx] === 0) mark(OUTWARD.minusY, base, base + 1, base + pxy, base + 1 + pxy)
    if (k === nz - 1 || occupancy[cell + layer] === 0) mark(OUTWARD.plusZ, base + pxy, base + 1 + pxy, base + px + pxy, base + px + 1 + pxy)
    if (k === 0 || occupancy[cell - layer] === 0) mark(OUTWARD.minusZ, base, base + 1, base + px, base + px + 1)
  }
  let count = 0
  for (let point = 0; point < mask.length; point += 1) if (mask[point] !== 0) count += 1
  const nodes = new Int32Array(count)
  const outward = new Uint8Array(count)
  // Lattice order is node order, so the nodes come out ascending.
  for (let point = 0, slot = 0; point < mask.length; point += 1) {
    if (mask[point] === 0) continue
    nodes[slot] = nodeOfLattice[point]
    outward[slot] = mask[point]
    slot += 1
  }
  const result = { nodes, outward }
  surfaceCache.set(grid, result)
  return result

  /**
   * @param {number} bit
   * @param {number} a @param {number} b @param {number} c @param {number} d
   */
  function mark(bit, a, b, c, d) {
    mask[a] |= bit
    mask[b] |= bit
    mask[c] |= bit
    mask[d] |= bit
  }
}

/**
 * Whether any of a node's outward directions is within acos(minCos) of a unit normal.
 *
 * @param {number} bits
 * @param {number} nx @param {number} ny @param {number} nz
 * @param {number} minCos
 * @returns {boolean}
 */
function facesAlong(bits, nx, ny, nz, minCos) {
  for (let bit = 0; bit < 6; bit += 1) {
    if ((bits & (1 << bit)) === 0) continue
    const o = bit * 3
    if (OUTWARD_VECTORS[o] * nx + OUTWARD_VECTORS[o + 1] * ny + OUTWARD_VECTORS[o + 2] * nz >= minCos) return true
  }
  return false
}

/**
 * The default cosine for a normal test: 60°. Any direction is within acos(1/√3) ≈ 54.7° of one of
 * the six axis directions, so a stair-stepped surface always has a face that passes.
 */
const DEFAULT_MIN_COS = 0.5

/**
 * @typedef {object} PointLookup
 * @property {number} [radiusMm] Nodes within this distance of the point. Default two cells: the
 *   stair-stepped surface lies within about √3/2 of a cell of the true one.
 * @property {Vec3Mm} [normal] The outward normal of the surface at the point (need not be unit
 *   length). When given, only nodes on a cell face looking within 60° of it are taken, so a point
 *   on a thin wall's top does not also load its bottom.
 * @property {number} [minCos] The cosine for that test, default 0.5.
 */

/**
 * Surface nodes near a point: where a load or a support given as a point (`check_strength`'s
 * `loadAtMm`, `heldAtMm`) lands on the grid. A point farther than the radius from every surface
 * node finds nothing, rather than the nearest node, so a wrong point is not silently moved.
 *
 * @param {VoxelGrid} grid
 * @param {Vec3Mm} pointMm
 * @param {PointLookup} [options]
 * @returns {Int32Array} Node numbers, ascending.
 */
export function surfaceNodesNearPoint(grid, pointMm, options = {}) {
  const radius = options.radiusMm ?? 2 * grid.cellSizeMm
  const unit = unitNormal(options.normal)
  const minCos = options.minCos ?? DEFAULT_MIN_COS
  const { nodes, outward } = surfaceNodesOf(grid)
  const position = new Float64Array(3)
  /** @type {number[]} */
  const found = []
  const limit = radius * radius
  for (let slot = 0; slot < nodes.length; slot += 1) {
    nodePositionMm(grid, nodes[slot], position)
    const dx = position[0] - pointMm[0]
    const dy = position[1] - pointMm[1]
    const dz = position[2] - pointMm[2]
    if (dx * dx + dy * dy + dz * dz > limit) continue
    if (unit !== null && !facesAlong(outward[slot], unit[0], unit[1], unit[2], minCos)) continue
    found.push(nodes[slot])
  }
  return Int32Array.from(found)
}

/**
 * @param {Vec3Mm | undefined} normal
 * @returns {Vec3Mm | null}
 */
function unitNormal(normal) {
  if (normal === undefined) return null
  const length = Math.hypot(normal[0], normal[1], normal[2])
  if (!(length > 0)) throw new RangeError('voxel grid: a lookup normal must not be zero')
  return [normal[0] / length, normal[1] / length, normal[2] / length]
}

/**
 * @typedef {object} FaceTriangles
 * @property {Float64Array} positions Nine numbers a triangle, mm (`triangleSoup`'s layout).
 * @property {Float64Array} normals Three a triangle, unit, outward.
 * @property {number} count Triangles.
 */

/**
 * @typedef {object} FaceLookup
 * @property {number} [toleranceMm] Nodes within this distance of a triangle. Default one cell.
 * @property {number} [minCos] A node is taken only if one of its cell faces looks within
 *   acos(minCos) of the nearby triangle's normal; default 0.5 (60°).
 */

/**
 * Surface nodes on a picked face: where a load or support given as a face of the body (its
 * triangles, as `triangleSoup` gives them) lands on the grid. A node is taken when it is within the
 * tolerance of one of the face's triangles and looks the same way as that triangle, so the layer of
 * nodes one cell in, or the edge nodes of a neighbouring face, are not.
 *
 * Each triangle visits only the lattice points in its own box, widened by the tolerance.
 *
 * @param {VoxelGrid} grid
 * @param {FaceTriangles} face
 * @param {FaceLookup} [options]
 * @returns {Int32Array} Node numbers, ascending.
 */
export function surfaceNodesOnFace(grid, face, options = {}) {
  const tolerance = options.toleranceMm ?? grid.cellSizeMm
  const minCos = options.minCos ?? DEFAULT_MIN_COS
  const { nodes, outward } = surfaceNodesOf(grid)
  const [nx, ny, nz] = grid.dims
  const px = nx + 1
  const py = ny + 1
  const h = grid.cellSizeMm
  const [ox, oy, oz] = grid.originMm
  // The outward bits of each lattice point that is a surface node, 0 elsewhere.
  const bitsAt = new Uint8Array(grid.nodeOfLattice.length)
  for (let slot = 0; slot < nodes.length; slot += 1) bitsAt[grid.latticeOfNode[nodes[slot]]] = outward[slot]
  const taken = new Uint8Array(grid.nodeOfLattice.length)
  const p = face.positions
  const scratch = new Float64Array(3)
  const limit = tolerance * tolerance
  for (let t = 0; t < face.count; t += 1) {
    const o = t * 9
    const fx = face.normals[t * 3]
    const fy = face.normals[t * 3 + 1]
    const fz = face.normals[t * 3 + 2]
    const i0 = clampIndex(Math.ceil((Math.min(p[o], p[o + 3], p[o + 6]) - tolerance - ox) / h), px)
    const i1 = clampIndex(Math.floor((Math.max(p[o], p[o + 3], p[o + 6]) + tolerance - ox) / h), px)
    const j0 = clampIndex(Math.ceil((Math.min(p[o + 1], p[o + 4], p[o + 7]) - tolerance - oy) / h), py)
    const j1 = clampIndex(Math.floor((Math.max(p[o + 1], p[o + 4], p[o + 7]) + tolerance - oy) / h), py)
    const k0 = clampIndex(Math.ceil((Math.min(p[o + 2], p[o + 5], p[o + 8]) - tolerance - oz) / h), nz + 1)
    const k1 = clampIndex(Math.floor((Math.max(p[o + 2], p[o + 5], p[o + 8]) + tolerance - oz) / h), nz + 1)
    for (let k = k0; k <= k1; k += 1) {
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          const point = i + px * (j + py * k)
          const bits = bitsAt[point]
          if (bits === 0 || taken[point] === 1) continue
          if (!facesAlong(bits, fx, fy, fz, minCos)) continue
          const x = ox + i * h
          const y = oy + j * h
          const z = oz + k * h
          closestOnTriangle(p, o, x, y, z, scratch)
          const dx = scratch[0] - x
          const dy = scratch[1] - y
          const dz = scratch[2] - z
          if (dx * dx + dy * dy + dz * dz <= limit) taken[point] = 1
        }
      }
    }
  }
  let count = 0
  for (let point = 0; point < taken.length; point += 1) count += taken[point]
  const found = new Int32Array(count)
  for (let point = 0, slot = 0; point < taken.length; point += 1) {
    if (taken[point] === 1) found[slot++] = grid.nodeOfLattice[point]
  }
  return found
}

/**
 * @param {number} index
 * @param {number} count
 * @returns {number} `index` held to 0 … count − 1; an empty range comes out as from > to.
 */
function clampIndex(index, count) {
  return Math.min(Math.max(index, 0), count - 1)
}

/**
 * The closest point on triangle `p[o … o + 8]` to (px, py, pz), by Voronoi region (Ericson,
 * *Real-Time Collision Detection*, 5.1.5).
 *
 * @param {Float64Array} p
 * @param {number} o
 * @param {number} px @param {number} py @param {number} pz
 * @param {Float64Array} out
 */
function closestOnTriangle(p, o, px, py, pz, out) {
  const ax = p[o]
  const ay = p[o + 1]
  const az = p[o + 2]
  const abx = p[o + 3] - ax
  const aby = p[o + 4] - ay
  const abz = p[o + 5] - az
  const acx = p[o + 6] - ax
  const acy = p[o + 7] - ay
  const acz = p[o + 8] - az
  const apx = px - ax
  const apy = py - ay
  const apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return set(out, ax, ay, az)
  const bpx = px - p[o + 3]
  const bpy = py - p[o + 4]
  const bpz = pz - p[o + 5]
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return set(out, p[o + 3], p[o + 4], p[o + 5])
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    return set(out, ax + v * abx, ay + v * aby, az + v * abz)
  }
  const cpx = px - p[o + 6]
  const cpy = py - p[o + 7]
  const cpz = pz - p[o + 8]
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return set(out, p[o + 6], p[o + 7], p[o + 8])
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    return set(out, ax + w * acx, ay + w * acy, az + w * acz)
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    const bx = p[o + 3]
    const by = p[o + 4]
    const bz = p[o + 5]
    return set(out, bx + w * (p[o + 6] - bx), by + w * (p[o + 7] - by), bz + w * (p[o + 8] - bz))
  }
  const denominator = 1 / (va + vb + vc)
  const v = vb * denominator
  const w = vc * denominator
  return set(out, ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w)
}

/**
 * @param {Float64Array} out
 * @param {number} x @param {number} y @param {number} z
 */
function set(out, x, y, z) {
  out[0] = x
  out[1] = y
  out[2] = z
}
