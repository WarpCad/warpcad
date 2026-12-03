// SPDX-License-Identifier: AGPL-3.0-or-later
// `hinge.butt` (TODO/core-095): the parts, the pose, the fit proof (the captive pin clears leaf
// B's bore, and a pin past the bore interferes, so the test can fail), the two leaves never
// meeting across the range of motion, the keep-out proof, and every pin closed.
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { hingeDimensions } from '../../hinge/dimensions.js'
import { isGroup } from '../group.js'
import { evaluate, evaluateOp, expand } from '../index.js'
import { drillPartsOf } from '../registry.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'

vi.setConfig({ testTimeout: 60_000 })

const { booleans, geometries, measurements, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * @param {Record<string, unknown>} params
 * @returns {Record<string, Geom3>}
 */
function partsOf(params) {
  const value = evaluateOp('hinge.butt', params)
  if (!isGroup(value)) throw new Error('expected a Group')
  return /** @type {Record<string, Geom3>} */ (value.parts)
}

/** @param {Geom3} solid */
const volume = (solid) => measurements.measureVolume(solid)

/**
 * @param {Geom3} a
 * @param {Geom3} b
 */
const overlap = (a, b) => volume(booleans.intersect(a, b))

/** @param {Geom3} solid */
const openEdges = (solid) => openEdgesOf(makeWatertight(solid)).openEdges

describe('hinge.butt parts', () => {
  it('a print-in-place hinge is two leaves and two hidden keep-outs, which drill', () => {
    const value = evaluateOp('hinge.butt', {})
    if (!isGroup(value)) throw new Error('expected a Group')
    expect(value.names).toEqual(['leafA', 'leafB'])
    expect(Object.keys(value.parts).sort()).toEqual(['keepOutA', 'keepOutB', 'leafA', 'leafB'])
    expect(drillPartsOf('hinge.butt')).toEqual(['keepOutA', 'keepOutB', 'boltBore'])
  })

  it('a bolted hinge adds the bolt, nut and washers as hardware parts, and the bolt bore', () => {
    const value = evaluateOp('hinge.butt', { pin: 'bolt' })
    if (!isGroup(value)) throw new Error('expected a Group')
    expect(value.names).toEqual(['leafA', 'leafB', 'bolt', 'washer', 'springWasher', 'nut'])
    expect(Object.keys(value.parts)).toContain('boltBore')
    const bolt = expand('hinge.butt', { pin: 'bolt' }).find((record) => record.op === 'hardware.bolt')
    expect(bolt?.params).toMatchObject({ type: 'socket', spec: 'm5', length: hingeDimensions('hinge.butt', { pin: 'bolt' }).bolt?.stockMm })
  })

  it('emits records with unique ids and no geometry of its own', () => {
    const records = expand('hinge.butt', { pin: 'bolt' })
    expect(new Set(records.map((r) => r.id)).size).toBe(records.length)
  })

  it('sits flat on the grid: a tangent leaf’s mounting face is the knuckles’ underside', () => {
    const { leafA, leafB } = partsOf({})
    for (const leaf of [leafA, leafB]) expect(measurements.measureBoundingBox(leaf)[0][2]).toBeCloseTo(-4, 6)
    const [min, max] = measurements.measureBoundingBox(leafA)
    expect(min[0]).toBeCloseTo(-20, 6)
    expect(max[0]).toBeCloseTo(20, 6)
    expect(min[1]).toBeCloseTo(-15, 6)
  })
})

describe('the pose turns side B about the axis and leaves side A where it was', () => {
  it('at 90° leaf B stands up; leaf A and keepOutB are unchanged', () => {
    const flat = partsOf({})
    const up = partsOf({ angleDeg: 90 })
    expect(measurements.measureBoundingBox(up.leafA)).toEqual(measurements.measureBoundingBox(flat.leafA))
    expect(measurements.measureBoundingBox(up.keepOutB)).toEqual(measurements.measureBoundingBox(flat.keepOutB))
    expect(volume(up.leafB)).toBeCloseTo(volume(flat.leafB), 3)
    const turned = transforms.rotateX(Math.PI / 2, flat.leafB)
    const [min, max] = measurements.measureBoundingBox(up.leafB)
    const [tMin, tMax] = measurements.measureBoundingBox(turned)
    for (let axis = 0; axis < 3; axis += 1) {
      expect(min[axis]).toBeCloseTo(tMin[axis], 6)
      expect(max[axis]).toBeCloseTo(tMax[axis], 6)
    }
    expect(max[2]).toBeCloseTo(15, 6)
  })
})

describe('fit proof: the captive pin turns free in leaf B’s bore', () => {
  /**
   * The pin as the recipe fuses it into leaf A: the same facets and orientation, turned half a
   * facet about the axis (TODO/core-097).
   *
   * @param {number} diameterMm
   */
  function pin(diameterMm) {
    const d = hingeDimensions('hinge.butt', {})
    const along = transforms.rotateY(Math.PI / 2, primitives.cylinder({ radius: diameterMm / 2, height: d.lengthMm, segments: d.segments }))
    return transforms.rotateX(Math.PI / d.segments, along)
  }

  it('pin ∩ leaf B is under 0.1 % of the pin at the default clearance, at rest and turned', () => {
    const p = pin(4)
    for (const angleDeg of [0, 90, 180]) {
      expect(overlap(p, partsOf({ angleDeg }).leafB) / volume(p)).toBeLessThan(1e-3)
    }
  })

  it('control: a pin past the bore does interfere', () => {
    // A zero clearance is refused (the keep-outs need a gap), so the control grows the pin past
    // the default 4.8 mm bore instead.
    const { leafB } = partsOf({})
    const p = pin(5.2)
    expect(overlap(p, leafB) / volume(p)).toBeGreaterThan(1e-2)
  })
})

describe('leaf A ∩ leaf B is empty at every pose in the range, sampled at 15°', () => {
  for (const params of [{}, { leafAlign: 'centred' }, { pinStyle: 'cone' }, { pin: 'bolt' }]) {
    it(JSON.stringify(params), () => {
      const { range } = hingeDimensions('hinge.butt', params)
      const poses = []
      for (let a = Math.ceil(range.minDeg / 15) * 15; a <= range.maxDeg; a += 15) poses.push(a)
      poses.push(range.minDeg, range.maxDeg)
      for (const angleDeg of poses) {
        const { leafA, leafB } = partsOf({ ...params, angleDeg })
        expect(overlap(leafA, leafB), `${angleDeg}°`).toBeLessThan(1e-6)
      }
    })
  }
})

describe('keep-out proof: a body unioned to leaf A, less keepOutB, never meets leaf B', () => {
  // A block on side A's half, flush with leaf A's top face (z = -2) and down, the length of the
  // hinge: the body a leaf is let into, reaching into the knuckles. Without the keep-out it runs
  // through the lower part of leaf B's knuckles. (Above leaf A is where leaf B folds to, so no
  // body there.)
  const block = primitives.cuboid({ size: [44, 19, 9], center: [0, -9.5, -6.5] })

  it('without the keep-out the block hits leaf B (the control)', () => {
    const { leafA, leafB } = partsOf({})
    expect(overlap(booleans.union(block, leafA), leafB)).toBeGreaterThan(1)
  })

  it('with it, at 0°, 90° and the range limit', () => {
    const limit = hingeDimensions('hinge.butt', {}).range.maxDeg
    for (const angleDeg of [0, 90, limit]) {
      const { leafA, leafB, keepOutB } = partsOf({ angleDeg })
      const body = booleans.subtract(booleans.union(block, leafA), keepOutB)
      expect(overlap(body, leafB), `${angleDeg}°`).toBeLessThan(1e-6)
      expect(openEdges(body)).toBe(0)
    }
  })

  it('and a body unioned to leaf B, less keepOutA, never meets leaf A', () => {
    const { leafA, leafB, keepOutA } = partsOf({})
    const mirrored = primitives.cuboid({ size: [44, 19, 9], center: [0, 9.5, -6.5] })
    expect(overlap(booleans.union(mirrored, leafB), leafA)).toBeGreaterThan(1)
    expect(overlap(booleans.subtract(booleans.union(mirrored, leafB), keepOutA), leafA)).toBeLessThan(1e-6)
  })
})

describe('a body flush with leaf A’s top face unions closed (TODO/core-097)', () => {
  // A tangent leaf's top face is z = -(knuckle radius - leaf thickness), -2 by default, which is
  // the captive pin's radius. With a row of the pin's corners at its bottom, the pin's lowest line
  // was the body's top front edge (y = 0, z = -2) through each B knuckle: two solids touching along
  // a line, an edge four faces share, in the kernel's union before any repair. The pin turns half a
  // facet so a flat facet is at its bottom, 2 (1 - cos(π/48)) ≈ 4.3 µm clear of that plane.
  const flush = primitives.cuboid({ size: [44, 19, 9], center: [0, -9.5, -6.5] })

  for (const params of [{}, { bore: 'round' }, { knuckles: 3 }]) {
    it(`${JSON.stringify(params)}: the union, and the union less keepOutB, have no open edge`, () => {
      const { leafA, keepOutB } = partsOf(params)
      const union = booleans.union(flush, leafA)
      expect(openEdgesOf(makeWatertight(union), { limit: 5 })).toEqual({ openEdges: 0, where: [] })
      expect(openEdges(booleans.subtract(union, keepOutB))).toBe(0)
    })
  }

  it('the pin’s lowest point clears the leaf’s top plane by the half-facet sagitta, and its fit radius is unchanged', () => {
    const d = hingeDimensions('hinge.butt', {})
    const { leafA } = partsOf({})
    // A 2 mm slice of leaf A from the middle of a B knuckle (x = 8.08), where leaf A is only its pin.
    const slice = booleans.intersect(leafA, primitives.cuboid({ size: [2, 4.4, 4.4], center: [8.08, 0, 0] }))
    const pinCorners = geometries.geom3.toPolygons(slice).flatMap((polygon) => polygon.vertices)
    expect(pinCorners.length).toBeGreaterThan(0)
    const lowest = Math.min(...pinCorners.map((v) => v[2]))
    expect(lowest).toBeCloseTo(-2 * Math.cos(Math.PI / d.segments), 9)
    expect(lowest + 2).toBeGreaterThan(4e-3)
    for (const v of pinCorners) expect(Math.hypot(v[1], v[2])).toBeCloseTo(2, 9)
  })
})

/**
 * How many separate pieces a solid is: polygons that share a corner (to 1 µm) are one piece.
 *
 * @param {Geom3} solid
 */
function piecesOf(solid) {
  const polygons = geometries.geom3.toPolygons(solid)
  const parent = polygons.map((_, i) => i)
  /** @param {number} i @returns {number} */
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  /** @type {Map<string, number>} */
  const owner = new Map()
  polygons.forEach((polygon, i) => {
    for (const v of polygon.vertices) {
      const key = v.map((c) => Math.round(c * 1e6)).join(',')
      const j = owner.get(key)
      if (j === undefined) owner.set(key, i)
      else parent[find(i)] = find(j)
    }
  })
  return new Set(polygons.map((_, i) => find(i))).size
}

describe('a flush body keeps nothing inside the pin’s clearance (TODO/core-102)', () => {
  // keepOutB spared a cylinder of the pin's radius plus half the clearance (2.2 mm), so a body
  // with its top at z = -2 (a tangent leaf's top face) kept a crescent under the pin, between the
  // pin and leaf B's bore: 0.72 mm³ in 6 mm of each B knuckle. The keep-out now spares the pin
  // itself, with the pin's own facets and half-facet turn.
  /**
   * The clearance under every B knuckle, 6 mm of each: the bore's round part less the pin as
   * leaf A carries it.
   *
   * @param {Record<string, unknown>} params
   */
  function clearanceOf(params) {
    const d = hingeDimensions('hinge.butt', params)
    const pip = d.printInPlace
    if (pip?.style !== 'captive') throw new Error('expected a captive pin')
    const along = (/** @type {number} */ radiusMm, /** @type {number} */ x, /** @type {number} */ lengthMm) =>
      transforms.translate([x, 0, 0], transforms.rotateY(Math.PI / 2, primitives.cylinder({ radius: radiusMm, height: lengthMm, segments: d.segments })))
    const rings = d.knuckles.filter((k) => k.side === 'B').map((k) => {
      const x = (k.fromMm + k.toMm) / 2
      return booleans.subtract(along(pip.boreRadiusMm, x, 6), transforms.rotateX(Math.PI / d.segments, along(pip.pinRadiusMm, x, 7)))
    })
    return booleans.union(rings)
  }

  for (const params of [{}, { bore: 'round' }, { knuckles: 4 }]) {
    for (const topMm of [-2, -2.1, -2.2]) {
      it(`${JSON.stringify(params)}, body top ${topMm}: nothing in the clearance, closed, one piece, clear of leaf B, both orders`, () => {
        const { leafA, leafB, keepOutB } = partsOf(params)
        const clearance = clearanceOf(params)
        const body = primitives.cuboid({ size: [50, 19, topMm + 11], center: [0, -9.5, (topMm - 11) / 2] })
        const orders = {
          // TODO/core-102's order: join first, then cut.
          'union, then less keepOutB': booleans.subtract(booleans.union(body, leafA), keepOutB),
          // The app's (core/hinge/between.js, docs/hinges.md): cut the body, then join.
          'less keepOutB, then union': booleans.union(booleans.subtract(body, keepOutB), leafA),
        }
        for (const [order, result] of Object.entries(orders)) {
          expect(overlap(result, clearance), order).toBeLessThan(1e-6)
          const closed = makeWatertight(result)
          expect(openEdgesOf(closed, { limit: 5 }), order).toEqual({ openEdges: 0, where: [] })
          expect(piecesOf(closed), order).toBe(1)
          expect(overlap(result, leafB), order).toBeLessThan(1e-6)
        }
      })
    }
  }

  // The cone style spared each cone grown by half the clearance: a body with its top at -2 kept
  // 0.0039 mm³ inside the four sockets, one at -1.9 kept 0.10 mm³.
  for (const topMm of [-1.9, -2]) {
    it(`{"pinStyle":"cone"}, body top ${topMm}: no body inside a socket, closed, one piece, clear of leaf B, both orders`, () => {
      const d = hingeDimensions('hinge.butt', { pinStyle: 'cone' })
      const cones = d.printInPlace?.cones ?? []
      expect(cones.length).toBeGreaterThan(0)
      const sockets = booleans.union(cones.map((c) => {
        const solid = primitives.cylinderElliptic({ startRadius: [c.socketBaseRadiusMm, c.socketBaseRadiusMm], endRadius: [0, 0], height: c.socketHeightMm, segments: d.segments })
        return transforms.translate([c.atMm + (c.direction * c.socketHeightMm) / 2, 0, 0], transforms.rotateY((c.direction * Math.PI) / 2, solid))
      }))
      const { leafA, leafB, keepOutB } = partsOf({ pinStyle: 'cone' })
      const body = primitives.cuboid({ size: [50, 19, topMm + 11], center: [0, -9.5, (topMm - 11) / 2] })
      const orders = {
        'union, then less keepOutB': booleans.subtract(booleans.union(body, leafA), keepOutB),
        'less keepOutB, then union': booleans.union(booleans.subtract(body, keepOutB), leafA),
      }
      for (const [order, result] of Object.entries(orders)) {
        expect(overlap(booleans.subtract(result, leafA), sockets), order).toBeLessThan(1e-6)
        const closed = makeWatertight(result)
        expect(openEdgesOf(closed, { limit: 5 }), order).toEqual({ openEdges: 0, where: [] })
        expect(piecesOf(closed), order).toBe(1)
        expect(overlap(result, leafB), order).toBeLessThan(1e-6)
      }
    })
  }

  it('control: the clearance sample does see a body that reaches into it', () => {
    const { leafA } = partsOf({})
    const body = primitives.cuboid({ size: [50, 19, 8.8], center: [0, -9.5, -6.6] })
    expect(overlap(booleans.union(body, leafA), clearanceOf({}))).toBeGreaterThan(1)
  })
})

describe('a body under a centred leaf’s knuckles, less the keep-out, is closed (TODO/core-101)', () => {
  // A centred leaf is z = -1 to 1, so its knuckles' undersides (z = -4) are bare. With a row of a
  // knuckle's corners at its bottom, that row was the top front edge (y = 0, z = -4) of a body let
  // in under the hinge: a line contact, an edge four faces share, already in the kernel's union.
  // The keep-out's ends stop that line at the knuckle's ends, and the repair left 1 open edge on
  // side A and 2 on side B. A centred leaf's knuckles turn half a facet, so a flat facet is lowest,
  // 4 (1 - cos(π/48)) ≈ 8.6 µm clear of the body.
  const underA = primitives.cuboid({ size: [44, 19, 9], center: [0, -9.5, -8.5] })
  const underB = primitives.cuboid({ size: [44, 19, 9], center: [0, 9.5, -8.5] })

  for (const params of [{ leafAlign: 'centred' }, { leafAlign: 'centred', bore: 'round' }, { leafAlign: 'centred', pin: 'rod' }]) {
    it(`${JSON.stringify(params)}: side A less keepOutB, and side B less keepOutA, have no open edge`, () => {
      const { leafA, leafB, keepOutA, keepOutB } = partsOf(params)
      const bodyA = booleans.subtract(booleans.union(underA, leafA), keepOutB)
      expect(openEdgesOf(makeWatertight(bodyA), { limit: 5 })).toEqual({ openEdges: 0, where: [] })
      expect(overlap(bodyA, leafB)).toBeLessThan(1e-6)
      const bodyB = booleans.subtract(booleans.union(underB, leafB), keepOutA)
      expect(openEdgesOf(makeWatertight(bodyB), { limit: 5 })).toEqual({ openEdges: 0, where: [] })
      expect(overlap(bodyB, leafA)).toBeLessThan(1e-6)
    })
  }

  it('the keep-out still holds leaf B clear of a body reaching into the knuckles, at 0°, 90° and the range limit', () => {
    const block = primitives.cuboid({ size: [44, 19, 9], center: [0, -9.5, -6.5] })
    const limit = hingeDimensions('hinge.butt', { leafAlign: 'centred' }).range.maxDeg
    expect(overlap(booleans.union(block, partsOf({ leafAlign: 'centred' }).leafA), partsOf({ leafAlign: 'centred' }).leafB)).toBeGreaterThan(1)
    for (const angleDeg of [0, 90, limit]) {
      const { leafA, leafB, keepOutB } = partsOf({ leafAlign: 'centred', angleDeg })
      const body = booleans.subtract(booleans.union(block, leafA), keepOutB)
      expect(overlap(body, leafB), `${angleDeg}°`).toBeLessThan(1e-6)
      expect(openEdges(body), `${angleDeg}°`).toBe(0)
    }
  })

  it('a centred knuckle’s lowest point is a facet half a sagitta up, and its corners stay on radius 4', () => {
    const d = hingeDimensions('hinge.butt', { leafAlign: 'centred' })
    const { leafA } = partsOf({ leafAlign: 'centred' })
    // The middle A knuckle, below the leaf (z < -1.5), where leaf A is only its knuckle.
    const slice = booleans.intersect(leafA, primitives.cuboid({ size: [2, 9, 3], center: [0, 0, -3] }))
    const corners = geometries.geom3.toPolygons(slice).flatMap((polygon) => polygon.vertices).filter((v) => v[2] < -1.6)
    expect(corners.length).toBeGreaterThan(0)
    const lowest = Math.min(...corners.map((v) => v[2]))
    expect(lowest).toBeCloseTo(-4 * Math.cos(Math.PI / d.segments), 9)
    expect(lowest + 4).toBeGreaterThan(8e-3)
    for (const v of corners.filter((c) => Math.hypot(c[1], c[2]) > 3)) expect(Math.hypot(v[1], v[2])).toBeCloseTo(4, 9)
  })
})

describe('a body under side B, with leaf B turned up off it, less keepOutA, is closed (TODO/core-104)', () => {
  // Posed, leaf B's slab leaves the bottom and only its knuckles reach z = -4. At any pose a whole
  // number of facets (7.5°) a knuckle's row of corners was lowest, on the top front edge (y = 0,
  // z = -4) of a body let in under side B: a line contact, an edge four faces share, which the
  // keep-out's ends cut short and the repair could not close. 2 open edges, 1 with 3 knuckles.
  const underB = primitives.cuboid({ size: [44, 19, 9], center: [0, 9.5, -8.5] })

  for (const params of [
    { angleDeg: 90 },
    { angleDeg: 90, knuckles: 3 },
    { angleDeg: 45 },
    { angleDeg: 180 },
    { angleDeg: 90, pin: 'rod' },
    { angleDeg: 90, pinStyle: 'cone' },
    // Off by half a facet: the centred knuckles' fixed half-facet turn (TODO/core-101) put a row
    // of corners lowest here.
    { angleDeg: 41.25, leafAlign: 'centred' },
  ]) {
    it(`${JSON.stringify(params)}: closed in both orders, and clear of leaf A`, () => {
      const { leafA, leafB, keepOutA } = partsOf(params)
      const orders = {
        'union, then less keepOutA': booleans.subtract(booleans.union(underB, leafB), keepOutA),
        'less keepOutA, then union': booleans.union(booleans.subtract(underB, keepOutA), leafB),
      }
      for (const [order, body] of Object.entries(orders)) {
        expect(openEdgesOf(makeWatertight(body), { limit: 5 }), order).toEqual({ openEdges: 0, where: [] })
        expect(overlap(body, leafA), order).toBeLessThan(1e-6)
      }
    })
  }

  it('at 90° leaf B’s lowest point is a facet half a sagitta up; at 0° the tangent leaf still sits flat at -4', () => {
    const d = hingeDimensions('hinge.butt', {})
    const lowestOf = (/** @type {Geom3} */ solid) => measurements.measureBoundingBox(solid)[0][2]
    expect(lowestOf(partsOf({ angleDeg: 90 }).leafB)).toBeCloseTo(-4 * Math.cos(Math.PI / d.segments), 9)
    expect(lowestOf(partsOf({}).leafB)).toBeCloseTo(-4, 9)
  })
})

describe('every butt hinge is closed', () => {
  for (const params of [
    {},
    { bore: 'round' },
    { pinStyle: 'cone' },
    { leafAlign: 'centred' },
    { knuckles: 2 },
    { knuckles: 4 },
    { knuckles: 4, pinStyle: 'cone' },
    { pin: 'rod' },
    { pin: 'bolt' },
    { pin: 'bolt', nutStyle: 'trap', head: 'counterbore', lengthMm: 24, knuckles: 3, boltSize: 'm3' },
    { pin: 'bolt', nutStyle: 'insert', lengthMm: 24, knuckles: 3, boltSize: 'm3' },
    { pin: 'bolt', nutStyle: 'selfTap', lengthMm: 24, knuckles: 3, boltSize: 'm3' },
    { pin: 'bolt', nutStyle: 'trap', head: 'counterbore', lengthMm: 30, knuckles: 4, boltSize: 'm3', angleDeg: 60 },
    { leafHoles: 'm2', leafThicknessMm: 3 },
    { radialClearanceMm: 0.05 },
  ]) {
    it(JSON.stringify(params), () => {
      const value = evaluateOp('hinge.butt', params)
      if (!isGroup(value)) throw new Error('expected a Group')
      for (const [name, solid] of Object.entries(value.parts)) expect(openEdges(/** @type {Geom3} */ (solid)), name).toBe(0)
      expect(overlap(/** @type {Geom3} */ (value.parts.leafA), /** @type {Geom3} */ (value.parts.leafB))).toBeLessThan(1e-6)
    })
  }
})

describe('leaf screw holes', () => {
  it('cut a countersunk hole through each leaf at each place', () => {
    const plain = partsOf({ leafThicknessMm: 3 })
    const holed = partsOf({ leafThicknessMm: 3, leafHoles: 'm2', leafHoleCount: 3 })
    expect(volume(holed.leafA)).toBeLessThan(volume(plain.leafA) - 3 * Math.PI * 1)
    expect(volume(holed.leafB)).toBeLessThan(volume(plain.leafB) - 3 * Math.PI * 1)
  })
})

describe('the fold accepts a hinge record as a document line', () => {
  it('builds inside a scene beside another body', () => {
    const { group } = evaluate([
      { id: 'box', op: 'primitive.cuboid', params: { size: [10, 10, 10] }, name: 'Box' },
      { id: 'hinge', op: 'hinge.butt', params: { knuckles: 3 }, name: 'Hinge' },
    ])
    expect(group.names).toEqual(['Box', 'Hinge'])
  })
})
