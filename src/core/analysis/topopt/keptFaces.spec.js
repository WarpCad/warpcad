// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { describe, expect, it } from 'vitest'

import * as gridModule from '../mesh/grid.js'
import { voxelize } from '../mesh/voxelize.js'
import { axisMapsOf, keptFaceOf, keptFaceOffsetMm, meshTreeOf, originalSurfaceOf } from './keptFaces.js'
import { extractSurface, moveSurface } from './extract.js'

const { booleans, primitives, transforms } = modeling

/**
 * `TODO/FIND-core-153`: the original's planes under a held, loaded or kept region, the map from the cells'
 * planes to them, and the distance left on a finished mesh. `lighten.spec.js` holds the whole tool's figures.
 */

/** @typedef {{ axis: 0 | 1 | 2, sign: 1 | -1 }} Side */
const TOP = /** @type {Side} */ ({ axis: 2, sign: 1 })
const BOTTOM = /** @type {Side} */ ({ axis: 2, sign: -1 })

/** @param {any} body @param {number} cellSizeMm */
function cutOf(body, cellSizeMm) {
  const cut = voxelize(body, { cellSizeMm })
  if (!cut.ok) throw new Error(cut.reason)
  const original = originalSurfaceOf(body)
  if (original === null) throw new Error('no closed surface')
  const { grid } = cut
  const slots = gridModule.surfaceNodesOf(grid)
  /** The nodes of a side, as `stress.js` takes them. @param {Side} side */
  const sideFace = (side) => {
    const bit = 1 << (2 * side.axis + (side.sign > 0 ? 0 : 1))
    const at = (/** @type {number} */ node) => side.sign * gridModule.nodePositionMm(grid, node, new Float64Array(3))[side.axis]
    const facing = [...slots.nodes].filter((_, slot) => (slots.outward[slot] & bit) !== 0)
    const extreme = Math.max(...facing.map(at))
    return keptFaceOf(original, grid, { nodes: facing.filter((node) => at(node) >= extreme - 0.25 * grid.cellSizeMm), side })
  }
  /** @param {[number, number, number]} atMm @param {number[]} [normal] */
  const pointFace = (atMm, normal) =>
    keptFaceOf(original, grid, { nodes: gridModule.surfaceNodesNearPoint(grid, atMm, normal === undefined ? {} : { normal: /** @type {any} */ (normal) }), atMm, normal })
  /** The whole body's surface, moved for these faces, and each one's distance. @param {any[]} faces */
  const measured = (faces) => {
    const surface = extractSurface({ field: grid.occupancy, dims: grid.dims, originMm: grid.originMm, cellSizeMm: grid.cellSizeMm })
    if (!surface.ok) throw new Error(surface.reason)
    const mesh = meshTreeOf(moveSurface(surface.positions, axisMapsOf(original, grid, faces)), surface.indices)
    return faces.map((face) => keptFaceOffsetMm(face, original, mesh, grid, grid))
  }
  return { grid, original, sideFace, pointFace, measured }
}

describe('kept faces on the original’s planes', () => {
  it('a box no cell fits: each side’s plane, the cells’ plane for it, and nothing left over', () => {
    const { grid, original, sideFace, measured } = cutOf(primitives.cuboid({ size: [61.3, 19.7, 29.1], center: [5, 6, 7] }), 2.452)
    const top = sideFace(TOP)
    expect(top.squareToAxes).toBe(true)
    expect(top.planes).toHaveLength(1)
    expect(top.planes[0].atMm).toBeCloseTo(7 + 29.1 / 2, 9)
    expect(top.planes[0].latticeMm).toBeCloseTo(7 + 6 * 2.452, 9)
    expect(measured([top, sideFace(BOTTOM)])).toEqual([0, 0])
    const maps = axisMapsOf(original, grid, [top])
    // Every map ascends, and takes the grid's ends to the box's.
    for (const [axis, map] of maps.entries()) {
      expect(map).toHaveLength(2)
      expect(map[0][1]).toBeCloseTo(original.low[axis], 9)
      expect(map[1][1]).toBeCloseTo(original.high[axis], 9)
    }
  })

  it('a face inside the box, given as a point: a step’s own plane, and only the face the normal picks', () => {
    // A 20 × 20 block 10 mm tall, with a 3.3 mm step beside it.
    const body = booleans.union(primitives.cuboid({ size: [20, 20, 10], center: [0, 0, 5] }), primitives.cuboid({ size: [20, 20, 3.3], center: [15, 0, 1.65] }))
    const { pointFace, sideFace, measured } = cutOf(body, 1)
    const step = pointFace([18, 0, 3.3])
    expect(step.planes.map(({ axis, sign, atMm }) => [axis, sign, atMm])).toEqual([[2, 1, 3.3]])
    expect(Math.abs(step.planes[0].latticeMm - 3.3)).toBeGreaterThan(0.01)
    expect(measured([step, sideFace(TOP), sideFace(BOTTOM)])).toEqual([0, 0, 0])
    // On the corner between the step and the wall above it, the normal says which.
    expect(pointFace([10, 0, 3.3], [1, 0, 0]).planes.map(({ axis }) => axis)).toEqual([0])
  })

  it('two flats closer than a cell on one side: the larger keeps its plane, and the other’s distance is given', () => {
    const body = booleans.union(primitives.cuboid({ size: [30, 30, 10], center: [0, 0, 5] }), primitives.cuboid({ size: [6, 6, 1], center: [0, 0, 10.3] }))
    const { sideFace, measured } = cutOf(body, 2)
    const top = sideFace(TOP)
    expect(top.missedMm).toBe(0)
    expect(top.planes.map(({ atMm, moved }) => [Number(atMm.toFixed(6)), moved])).toEqual([[10, true], [10.8, false]])
    expect(measured([top])[0]).toBeCloseTo(0.8, 6)
  })

  it('kept planes that share one plane of cells: the first keeps its place, the other’s distance is given, and the map still ascends', () => {
    const body = booleans.union(primitives.cuboid({ size: [20, 20, 10], center: [0, 0, 5] }), primitives.cuboid({ size: [20, 20, 9.6], center: [15, 0, 4.8] }))
    const { grid, original, pointFace, measured } = cutOf(body, 2)
    const [low, high] = [pointFace([18, 0, 9.6]), pointFace([-5, 0, 10])]
    const offsets = measured([low, high])
    expect(offsets[0]).toBe(0)
    expect(offsets[1]).toBeCloseTo(0.4, 6)
    for (const map of axisMapsOf(original, grid, [low, high])) {
      for (let i = 1; i < map.length; i += 1) expect((map[i][1] - map[i - 1][1]) / (map[i][0] - map[i - 1][0])).toBeGreaterThanOrEqual(0.25)
    }
  })

  it('a turned side is not called flat: no plane, a measured distance', () => {
    const { sideFace, measured } = cutOf(transforms.rotateX(0.3, primitives.cuboid({ size: [30, 20, 15] })), 1.5)
    const top = sideFace(TOP)
    expect(top).toMatchObject({ squareToAxes: false, planes: [], missedMm: 0 })
    const [offset] = measured([top])
    expect(offset).toBeGreaterThan(0.01)
    expect(offset).toBeLessThan(3)
  })

  it('a hair off square (0.01°, 5 µm over the face) is not called flat either', () => {
    const { sideFace } = cutOf(transforms.rotateX((0.01 * Math.PI) / 180, primitives.cuboid({ size: [30, 30, 15] })), 1.5)
    expect(sideFace(TOP).squareToAxes).toBe(false)
  })

  it('a fin the cells miss: how far the cells are from it', () => {
    const body = booleans.union(primitives.cuboid({ size: [24, 20, 10], center: [0, 0, 5] }), primitives.cuboid({ size: [1, 20, 4], center: [0, 0, 11] }))
    const { sideFace } = cutOf(body, 2)
    expect(sideFace(TOP).missedMm).toBeGreaterThan(1)
  })

  it('a held face with none of it left has no distance', () => {
    const { grid, original, sideFace } = cutOf(primitives.cuboid({ size: [10, 10, 10] }), 1)
    const top = sideFace(TOP)
    const mesh = meshTreeOf([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 2, 1])
    expect(keptFaceOffsetMm(top, original, mesh, grid, grid)).toBeNull()
  })
})
