// SPDX-License-Identifier: AGPL-3.0-or-later
// The straight feature edges of a body's mesh (TODO/core-098): a box has twelve, a cylinder's side
// wall has none, a turned box still has twelve, and degenerate or zero-length triangles add none.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { bodyPolygonsOf, featureEdgesOf } from './edges.js'

const { primitives, transforms, booleans } = modeling

/** @typedef {[number, number, number]} Vec3 */

/** @param {any} solid @returns {Vec3[][]} */
const polygonsOf = (solid) => bodyPolygonsOf(solid)

/** @param {Vec3} a @param {Vec3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {Vec3} a @param {Vec3} b */
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('featureEdgesOf', () => {
  it('a box has twelve straight edges, each the box’s own length, each between two square faces', () => {
    const edges = featureEdgesOf(polygonsOf(primitives.cuboid({ size: [10, 20, 30], center: [5, 10, 15] })))
    expect(edges).toHaveLength(12)
    const lengths = edges.map((edge) => edge.lengthMm).sort((a, b) => a - b)
    expect(lengths).toEqual([10, 10, 10, 10, 20, 20, 20, 20, 30, 30, 30, 30].map((value) => expect.closeTo(value, 9)))
    for (const edge of edges) {
      expect(edge.convex).toBe(true)
      expect(edge.faces).toHaveLength(2)
      const [f1, f2] = edge.faces
      // The two faces meet square, each face's inward direction is square to the edge, and each
      // points away from the other face's outward normal (a convex edge).
      expect(dot(f1.normalUnit, f2.normalUnit)).toBeCloseTo(0, 12)
      expect(dot(f1.inwardUnit, edge.directionUnit)).toBeCloseTo(0, 12)
      expect(dot(f2.inwardUnit, edge.directionUnit)).toBeCloseTo(0, 12)
      expect(dot(f1.inwardUnit, f2.normalUnit)).toBeCloseTo(-1, 12)
      expect(dot(f2.inwardUnit, f1.normalUnit)).toBeCloseTo(-1, 12)
      expect(distance(edge.midMm, [(edge.startMm[0] + edge.endMm[0]) / 2, (edge.startMm[1] + edge.endMm[1]) / 2, (edge.startMm[2] + edge.endMm[2]) / 2])).toBeCloseTo(0, 12)
    }
    // The top edge along Y at x = 10: its faces are the top (+Z) and the +X side.
    const top = edges.find((edge) => Math.abs(edge.midMm[0] - 10) < 1e-9 && Math.abs(edge.midMm[2] - 30) < 1e-9)
    expect(top?.lengthMm).toBeCloseTo(20, 9)
    const normals = top?.faces.map((face) => face.normalUnit.map((v) => Math.round(v))) ?? []
    expect(normals).toEqual(expect.arrayContaining([[0, 0, 1], [1, 0, 0]]))
  })

  it('a cylinder’s side wall gives no facet edges, and its round rims are left out too', () => {
    const edges = featureEdgesOf(polygonsOf(primitives.cylinder({ radius: 10, height: 20, segments: 48 })))
    expect(edges).toHaveLength(0)
  })

  it('a coarse cylinder (8 facets, 45°) is a prism: its facet edges count', () => {
    const edges = featureEdgesOf(polygonsOf(primitives.cylinder({ radius: 10, height: 20, segments: 8 })))
    const vertical = edges.filter((edge) => Math.abs(edge.directionUnit[2]) > 0.999)
    expect(vertical).toHaveLength(8)
  })

  it('a turned box still has twelve edges, turned with it', () => {
    const box = transforms.rotate([0.3, -0.7, 1.1], primitives.cuboid({ size: [10, 20, 30] }))
    const edges = featureEdgesOf(polygonsOf(box))
    expect(edges).toHaveLength(12)
    expect(edges.map((edge) => edge.lengthMm).sort((a, b) => a - b)).toEqual([10, 10, 10, 10, 20, 20, 20, 20, 30, 30, 30, 30].map((value) => expect.closeTo(value, 6)))
  })

  it('a box made of split faces and T-junctions (a union of two boxes end to end) still has twelve edges', () => {
    const joined = booleans.union(primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 5] }), primitives.cuboid({ size: [10, 10, 10], center: [15, 5, 5] }))
    const edges = featureEdgesOf(polygonsOf(joined))
    expect(edges).toHaveLength(12)
    expect(edges.filter((edge) => Math.abs(edge.lengthMm - 20) < 1e-6)).toHaveLength(4)
  })

  it('an L-shaped block has one concave edge, marked so', () => {
    const block = booleans.union(primitives.cuboid({ size: [20, 10, 10], center: [10, 5, 5] }), primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 15] }))
    const edges = featureEdgesOf(polygonsOf(block))
    const concave = edges.filter((edge) => !edge.convex)
    expect(concave).toHaveLength(1)
    expect(concave[0].midMm).toEqual([expect.closeTo(10, 9), expect.closeTo(5, 9), expect.closeTo(10, 9)])
  })

  it('degenerate and zero-length triangles add no edges and break none', () => {
    const polygons = polygonsOf(primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 5] }))
    /** @type {Vec3[][]} */
    const noisy = [
      ...polygons,
      // A zero-area sliver along the top front edge, a point, and a repeated corner.
      [[0, 0, 10], [5, 0, 10], [10, 0, 10]],
      [[3, 3, 3], [3, 3, 3], [3, 3, 3]],
      [[0, 0, 0], [0, 0, 0], [10, 0, 0]],
      [],
      [[1, 1, 1]],
    ]
    expect(featureEdgesOf(noisy)).toHaveLength(12)
  })

  it('an empty mesh has no edges', () => {
    expect(featureEdgesOf([])).toEqual([])
  })
})

describe('bodyPolygonsOf', () => {
  it('reads a group’s visible parts side by side, in world space', () => {
    const solid = transforms.translate([100, 0, 0], primitives.cuboid({ size: [2, 2, 2] }))
    const polygons = bodyPolygonsOf(solid)
    expect(polygons.length).toBeGreaterThan(0)
    for (const polygon of polygons) for (const vertex of polygon) expect(vertex[0]).toBeGreaterThan(98)
  })
})
