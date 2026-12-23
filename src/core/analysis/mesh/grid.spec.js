// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import {
  OUTWARD,
  cellCentreMm,
  createVoxelGrid,
  gridVolumeMm3,
  islandsOf,
  nodePositionMm,
  surfaceNodesNearPoint,
  surfaceNodesOf,
  surfaceNodesOnFace,
} from './grid.js'

/**
 * The voxel grid a stress solver reads (`TODO/FIND-core-140`): occupied cells become hex8
 * elements, their corners become numbered nodes, and the nodes on the outside can be looked up
 * by a picked point or face. These cases build the occupancy by hand, so they test the numbering
 * and the lookups apart from `voxelize.js`'s scan.
 */

/**
 * A grid from a list of occupied (i, j, k) cells.
 *
 * @param {[number, number, number]} dims
 * @param {[number, number, number][]} cells
 * @param {{ cellSizeMm?: number, originMm?: [number, number, number] }} [options]
 */
function gridOf(dims, cells, options = {}) {
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (const [i, j, k] of cells) occupancy[i + dims[0] * (j + dims[1] * k)] = 1
  return createVoxelGrid({ originMm: options.originMm ?? [0, 0, 0], cellSizeMm: options.cellSizeMm ?? 1, dims, occupancy })
}

/**
 * Every cell of an nx × ny × nz block.
 *
 * @param {number} nx @param {number} ny @param {number} nz
 * @returns {[number, number, number][]}
 */
function block(nx, ny, nz) {
  /** @type {[number, number, number][]} */
  const cells = []
  for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) cells.push([i, j, k])
  return cells
}

/**
 * @param {ReturnType<typeof createVoxelGrid>} grid
 * @param {number} node
 * @returns {number[]}
 */
function position(grid, node) {
  return [...nodePositionMm(grid, node, new Float64Array(3))]
}

describe('createVoxelGrid — elements and node numbering (TODO/FIND-core-140)', () => {
  it('one cell: eight nodes, corners in the hex8 order a = ix + 2·iy + 4·iz (bench/analysis-solve.mjs)', () => {
    const grid = gridOf([1, 1, 1], [[0, 0, 0]], { cellSizeMm: 2, originMm: [10, 20, 30] })
    expect(grid.elementCount).toBe(1)
    expect(grid.nodeCount).toBe(8)
    for (let a = 0; a < 8; a += 1) {
      const node = grid.elementNodes[a]
      expect(position(grid, node)).toEqual([10 + 2 * (a & 1), 20 + 2 * ((a >> 1) & 1), 30 + 2 * ((a >> 2) & 1)])
    }
  })

  it('a full 3 × 2 × 2 block: 12 elements, 36 nodes in lattice order (x fastest), shared corners shared', () => {
    const grid = gridOf([3, 2, 2], block(3, 2, 2))
    expect(grid.elementCount).toBe(12)
    expect(grid.nodeCount).toBe(4 * 3 * 3)
    for (let node = 0; node < grid.nodeCount; node += 1) expect(grid.latticeOfNode[node]).toBe(node)
    // Element 0 is cell (0,0,0) and element 1 is cell (1,0,0): 0's +x corners are 1's −x corners.
    expect(grid.elementCell[0]).toBe(0)
    expect(grid.elementCell[1]).toBe(1)
    for (const [a, b] of [
      [1, 0],
      [3, 2],
      [5, 4],
      [7, 6],
    ]) {
      expect(grid.elementNodes[a]).toBe(grid.elementNodes[8 + b])
    }
    expect(gridVolumeMm3(grid)).toBe(12)
  })

  it('an L of three cells numbers only the nodes some element uses; the two maps invert each other', () => {
    const grid = gridOf([2, 2, 1], [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ])
    expect(grid.elementCount).toBe(3)
    // 3 × 3 × 2 lattice points, less the two above and below the empty cell's far corner (2, 2).
    expect(grid.nodeCount).toBe(16)
    let unused = 0
    for (let lattice = 0; lattice < grid.nodeOfLattice.length; lattice += 1) {
      const node = grid.nodeOfLattice[lattice]
      if (node < 0) unused += 1
      else expect(grid.latticeOfNode[node]).toBe(lattice)
    }
    expect(unused).toBe(2)
    for (const node of grid.elementNodes) expect(node).toBeGreaterThanOrEqual(0)
  })

  it('cell centres are half a cell in from the origin', () => {
    const grid = gridOf([2, 1, 1], block(2, 1, 1), { cellSizeMm: 0.5, originMm: [-1, 0, 0] })
    expect([...cellCentreMm(grid, 1, new Float64Array(3))]).toEqual([-0.25, 0.25, 0.25])
  })

  it('an empty grid is a valid grid of nothing, so the caller decides; a size that does not add up throws', () => {
    const empty = gridOf([2, 2, 2], [])
    expect(empty.elementCount).toBe(0)
    expect(empty.nodeCount).toBe(0)
    expect(() => createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: [2, 2, 2], occupancy: new Uint8Array(7) })).toThrow(
      /occupancy/,
    )
    expect(() => createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 0, dims: [1, 1, 1], occupancy: new Uint8Array(1) })).toThrow(
      /cell size/,
    )
    expect(() => createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: [0, 1, 1], occupancy: new Uint8Array(0) })).toThrow(
      /dims/,
    )
  })
})

describe('islandsOf — face-connected pieces (TODO/FIND-core-140)', () => {
  it('a block is one island; two blocks with a gap are two, each with its size', () => {
    expect(islandsOf(gridOf([3, 3, 3], block(3, 3, 3))).count).toBe(1)
    const two = gridOf([5, 1, 1], [
      [0, 0, 0],
      [1, 0, 0],
      [4, 0, 0],
    ])
    const islands = islandsOf(two)
    expect(islands.count).toBe(2)
    expect([...islands.sizes].sort()).toEqual([1, 2])
    expect(islands.elementIsland[0]).toBe(islands.elementIsland[1])
    expect(islands.elementIsland[2]).not.toBe(islands.elementIsland[0])
  })

  it('cells meeting only at an edge or a corner are separate islands: a hinge carries no load', () => {
    const edge = gridOf([2, 2, 1], [
      [0, 0, 0],
      [1, 1, 0],
    ])
    expect(islandsOf(edge).count).toBe(2)
    const corner = gridOf([2, 2, 2], [
      [0, 0, 0],
      [1, 1, 1],
    ])
    expect(islandsOf(corner).count).toBe(2)
  })

  it('an empty grid has no islands', () => {
    expect(islandsOf(gridOf([1, 1, 1], [])).count).toBe(0)
  })
})

describe('surfaceNodesOf — the nodes on an exposed cell face, and which way it faces (TODO/FIND-core-140)', () => {
  it('a full 3 × 3 × 3 block: 56 of 64 nodes are on the surface; a corner faces −x, −y and −z', () => {
    const grid = gridOf([3, 3, 3], block(3, 3, 3))
    const surface = surfaceNodesOf(grid)
    expect(surface.nodes.length).toBe(64 - 8)
    const corner = grid.nodeOfLattice[0]
    const slot = surface.nodes.indexOf(corner)
    expect(surface.outward[slot]).toBe(OUTWARD.minusX | OUTWARD.minusY | OUTWARD.minusZ)
    // A node in the middle of the +z face faces only +z.
    const top = grid.nodeOfLattice[1 + 4 * (1 + 4 * 3)]
    expect(surface.outward[surface.nodes.indexOf(top)]).toBe(OUTWARD.plusZ)
  })

  it('a cavity: the nodes round the empty middle cell are surface nodes facing into it', () => {
    const cells = block(3, 3, 3).filter(([i, j, k]) => !(i === 1 && j === 1 && k === 1))
    const grid = gridOf([3, 3, 3], cells)
    const surface = surfaceNodesOf(grid)
    expect(surface.nodes.length).toBe(64)
    // Lattice (1,1,1) is the cavity's low corner: the faces round it face +x, +y and +z.
    const inner = grid.nodeOfLattice[1 + 4 * (1 + 4 * 1)]
    expect(surface.outward[surface.nodes.indexOf(inner)]).toBe(OUTWARD.plusX | OUTWARD.plusY | OUTWARD.plusZ)
  })

  it('is computed once per grid', () => {
    const grid = gridOf([2, 2, 2], block(2, 2, 2))
    expect(surfaceNodesOf(grid)).toBe(surfaceNodesOf(grid))
  })
})

describe('surfaceNodesNearPoint — a load or support at a point (TODO/FIND-core-140)', () => {
  const plate = gridOf([4, 4, 1], block(4, 4, 1))

  it('a point on the top of a plate with an up normal finds the top nodes within the radius only', () => {
    const nodes = surfaceNodesNearPoint(plate, [2, 2, 1], { radiusMm: 1.01, normal: [0, 0, 1] })
    const points = [...nodes].map((node) => position(plate, node))
    expect(points).toHaveLength(5)
    for (const point of points) expect(point[2]).toBe(1)
  })

  it('without a normal the bottom node under it counts too; with a down normal only that one', () => {
    expect(surfaceNodesNearPoint(plate, [2, 2, 1], { radiusMm: 1.01 })).toHaveLength(6)
    const down = surfaceNodesNearPoint(plate, [2, 2, 1], { radiusMm: 1.01, normal: [0, 0, -1] })
    expect([...down].map((node) => position(plate, node))).toEqual([[2, 2, 0]])
  })

  it('a point far from the body finds nothing rather than the nearest node', () => {
    expect(surfaceNodesNearPoint(plate, [50, 50, 50])).toHaveLength(0)
  })

  it('returns node numbers ascending, so a caller can binary-search them', () => {
    const nodes = surfaceNodesNearPoint(plate, [2, 2, 0.5], { radiusMm: 2 })
    for (let index = 1; index < nodes.length; index += 1) expect(nodes[index]).toBeGreaterThan(nodes[index - 1])
  })
})

describe('surfaceNodesOnFace — a load or support on a picked face (TODO/FIND-core-140)', () => {
  const grid = gridOf([4, 2, 3], block(4, 2, 3))

  /**
   * The two triangles of the rectangle x = at, 0 ≤ y ≤ 2, 0 ≤ z ≤ 3, facing +x.
   *
   * @param {number} at
   */
  function plusXFace(at) {
    // prettier-ignore
    const positions = new Float64Array([
      at, 0, 0, at, 2, 0, at, 2, 3,
      at, 0, 0, at, 2, 3, at, 0, 3,
    ])
    return { positions, normals: new Float64Array([1, 0, 0, 1, 0, 0]), count: 2 }
  }

  it('the +x face of a block finds exactly the 3 × 4 nodes on it', () => {
    const nodes = surfaceNodesOnFace(grid, plusXFace(4))
    expect(nodes).toHaveLength(12)
    for (const node of nodes) expect(position(grid, node)[0]).toBe(4)
  })

  it('a face a stair-step away (the true surface 0.3 mm out) finds the same nodes', () => {
    expect([...surfaceNodesOnFace(grid, plusXFace(4.3))]).toEqual([...surfaceNodesOnFace(grid, plusXFace(4))])
  })

  it('the layer one cell in is not taken, though its edge nodes are surface nodes within a cell: they face the wrong way', () => {
    const nodes = surfaceNodesOnFace(grid, plusXFace(4), { toleranceMm: 1 })
    for (const node of nodes) expect(position(grid, node)[0]).toBe(4)
  })

  it('an empty face finds nothing', () => {
    expect(surfaceNodesOnFace(grid, { positions: new Float64Array(0), normals: new Float64Array(0), count: 0 })).toHaveLength(0)
  })
})
