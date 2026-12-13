// SPDX-License-Identifier: AGPL-3.0-or-later
//
// TODO/FIND-core-111: faces that miss flush by under 0.01 mm count as flush in a boolean, so a
// Subtract cuts through instead of leaving a skin as thick as the miss. Thicker skins stay exactly
// as entered. Every case runs the registry's own `boolean.*` builders, the ones a document calls.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { getEntry } from './registry.js'
import { evaluate, evaluateOp } from './index.js'
import { hingeDimensions } from '../hinge/dimensions.js'
import { isGroup } from './group.js'
import { makeWatertight, openEdgesOf } from './watertight.js'
import { FLUSH_TOLERANCE_MM, snapToFlush } from './flush.js'
import * as measure from './measure.js'

const { booleans, geometries, measurements, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * @param {'boolean.union' | 'boolean.subtract' | 'boolean.intersect'} op
 * @param {Geom3[]} inputs
 * @returns {Geom3}
 */
function run(op, inputs) {
  const entry = getEntry(op)
  if (!entry.build) throw new Error(`${op} is not native`)
  const result = /** @type {Geom3} */ (entry.build({ params: {}, inputs }))
  // Every result this file reads is also a closed surface once export repairs its T-junctions.
  expect(openEdgesOf(makeWatertight(result)).openEdges).toBe(0)
  return result
}

/**
 * @param {Geom3} solid
 * @returns {[number, number, number]}
 */
function sizeOf(solid) {
  const [min, max] = measurements.measureBoundingBox(solid)
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
}

/**
 * A 40 mm cube with its minimum corner at `corner`.
 *
 * @param {[number, number, number]} corner
 * @returns {Geom3}
 */
function cube(corner) {
  return primitives.cuboid({ size: [40, 40, 40], center: [corner[0] + 20, corner[1] + 20, corner[2] + 20] })
}

/**
 * Sides of a solid not matched by a side walked the other way, after every side is split at the
 * corners lying on it. Strict, unlike `openEdgesOf(makeWatertight(…))`: export's repair also
 * patches flat holes, so it reads a cracked operand as closed. Quadratic; for small test solids.
 *
 * @param {Geom3} solid
 * @returns {number}
 */
function openSeams(solid) {
  const polygons = geometries.geom3.toPolygons(solid)
  /** @type {Map<string, number[]>} */
  const corners = new Map()
  for (const polygon of polygons) for (const vertex of polygon.vertices) corners.set(vertex.join(), [...vertex])
  const points = [...corners.values()]
  /** @type {Map<string, number>} */
  const walked = new Map()
  // To 0.1 nm; `+ 0` folds -0 into 0, which would otherwise key apart.
  const key = (/** @type {number[]} */ v) => v.map((value) => Math.round(value * 1e7) + 0).join()
  for (const polygon of polygons) {
    const loop = polygon.vertices
    for (let at = 0; at < loop.length; at += 1) {
      const a = loop[at]
      const b = loop[(at + 1) % loop.length]
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const lengthSquared = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
      const on = points
        .map((p) => /** @type {[number, number[]]} */ ([((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / lengthSquared, p]))
        .filter(([t, p]) => t > 1e-9 && t < 1 - 1e-9 && Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1], a[2] + d[2] * t - p[2]) < 1e-7)
        .sort((left, right) => left[0] - right[0])
        .map(([, p]) => p)
      const path = [a, ...on, b]
      for (let step = 0; step + 1 < path.length; step += 1) {
        const from = key(path[step])
        const to = key(path[step + 1])
        if (from === to) continue
        walked.set(`${from}>${to}`, (walked.get(`${from}>${to}`) ?? 0) + 1)
      }
    }
  }
  let open = 0
  for (const [side, count] of walked) {
    const [from, to] = side.split('>')
    if (walked.get(`${to}>${from}`) !== count) open += 1
  }
  return open
}

/** The flush answer: a 40 mm cube with half of it cut away. */
const FLUSH_VOLUME = 20 * 40 * 40

const SNAPS = [0, 0.00002, 0.001, 0.0057, 0.0099]
const KEEPS = [0.0101, 0.05, 0.4]

describe('FLUSH_TOLERANCE_MM — one value for every flush rule', () => {
  it('is 0.01 mm, and measure.js re-exports the same constant core-113 reads', () => {
    expect(FLUSH_TOLERANCE_MM).toBe(0.01)
    expect(measure.FLUSH_TOLERANCE_MM).toBe(FLUSH_TOLERANCE_MM)
  })
})

describe('boolean.subtract — the testing-057 cubes, overlapping 20 mm in X, offset in Y', () => {
  /**
   * @param {number} offsetMm
   * @returns {Geom3}
   */
  function cut(offsetMm) {
    return run('boolean.subtract', [cube([0, 0, 0]), cube([20, offsetMm, 0])])
  }

  it.each(SNAPS)('an offset of %f mm is flush: X reads 20 mm with the flush volume', (offsetMm) => {
    const result = cut(offsetMm)
    expect(Math.abs(sizeOf(result)[0] - 20)).toBeLessThan(0.001)
    expect(Math.abs(measurements.measureVolume(result) - FLUSH_VOLUME)).toBeLessThan(0.001)
  })

  it.each(KEEPS)('an offset of %f mm keeps its skin, exactly as before', (offsetMm) => {
    const result = cut(offsetMm)
    expect(sizeOf(result)[0]).toBeCloseTo(40, 9)
    expect(measurements.measureVolume(result)).toBeCloseTo(FLUSH_VOLUME + 20 * 40 * offsetMm, 6)
  })
})

describe('boolean.subtract — a face on each axis, missed in either direction', () => {
  // The cut runs along `cutAxis` (20 mm of overlap) and the tool misses flush along `missAxis`,
  // which puts the skin on a face whose normal is that axis. A + miss leaves the skin on the
  // base's minimum face, a − miss on its maximum face.
  /** @type {[number, number, number][]} */
  const cases = []
  for (let cutAxis = 0; cutAxis < 3; cutAxis += 1) {
    for (let missAxis = 0; missAxis < 3; missAxis += 1) {
      if (missAxis === cutAxis) continue
      cases.push([cutAxis, missAxis, 1], [cutAxis, missAxis, -1])
    }
  }

  it.each(cases)('cut along axis %i, miss along axis %i, sign %i: cut through at 0.005, skin at 0.05', (cutAxis, missAxis, sign) => {
    for (const [offsetMm, expectedSize] of /** @type {[number, number][]} */ ([[0.005, 20], [0.05, 40]])) {
      /** @type {[number, number, number]} */
      const corner = [0, 0, 0]
      corner[cutAxis] = 20
      corner[missAxis] = sign * offsetMm
      const result = run('boolean.subtract', [cube([0, 0, 0]), cube(corner)])
      expect(sizeOf(result)[cutAxis]).toBeCloseTo(expectedSize, 6)
    }
  })
})

describe('boolean.subtract — shapes that are not two axis-aligned cubes', () => {
  it('a rotated pair cuts through at 0.005 mm and keeps its skin at 0.05 mm', () => {
    /** @param {Geom3} solid */
    const turn = (solid) => transforms.rotateX(0.3, transforms.rotateZ(0.4, solid))
    /** @param {Geom3} solid */
    const unturn = (solid) => transforms.rotateZ(-0.4, transforms.rotateX(-0.3, solid))
    for (const [offsetMm, skin] of /** @type {[number, number][]} */ ([[0.005, 0], [0.05, 20 * 40 * 0.05]])) {
      const result = run('boolean.subtract', [turn(cube([0, 0, 0])), turn(cube([20, offsetMm, 0]))])
      expect(measurements.measureVolume(result)).toBeCloseTo(FLUSH_VOLUME + skin, 4)
      expect(sizeOf(unturn(result))[0]).toBeCloseTo(skin === 0 ? 20 : 40, 6)
    }
  })

  it('a cylinder whose end cap misses the bottom face by 0.005 mm drills right through', () => {
    const block = cube([0, 0, 0])
    // Bottom at `bottomMm`, top well clear of the block's top face at z = 40.
    /** @param {number} bottomMm */
    const drill = (bottomMm) => primitives.cylinder({ radius: 10, height: 41 - bottomMm, center: [20, 20, (bottomMm + 41) / 2], segments: 32 })
    const through = run('boolean.subtract', [block, drill(-1)])
    const capArea = (64000 - measurements.measureVolume(through)) / 40

    const nearlyFlush = run('boolean.subtract', [block, drill(0.005)])
    expect(measurements.measureVolume(nearlyFlush)).toBeCloseTo(measurements.measureVolume(through), 6)

    const deliberate = run('boolean.subtract', [block, drill(0.05)])
    expect(measurements.measureVolume(deliberate)).toBeCloseTo(measurements.measureVolume(through) + capArea * 0.05, 4)
  })

  it('a tool that leaves only a sub-tolerance skin leaves nothing at all', () => {
    const block = cube([0, 0, 0])
    const cover = (/** @type {number} */ offsetMm) => primitives.cuboid({ size: [60, 60, 60], center: [20, 30 + offsetMm, 20] })
    const empty = run('boolean.subtract', [block, cover(0.005)])
    expect(measurements.measureVolume(empty)).toBeCloseTo(0, 9)
    expect(geometries.geom3.toPolygons(empty)).toHaveLength(0)

    const sheet = run('boolean.subtract', [block, cover(0.05)])
    expect(measurements.measureVolume(sheet)).toBeCloseTo(40 * 40 * 0.05, 6)
  })
})

describe('snapToFlush — only derived geometry changes', () => {
  it('never touches its operands, and hands back a tool with nothing near flush unchanged', () => {
    const base = cube([0, 0, 0])
    const tool = cube([20, 0.005, 0])
    const before = JSON.stringify(geometries.geom3.toPolygons(tool))
    const snapped = snapToFlush('subtract', base, tool)
    expect(snapped).not.toBe(tool)
    expect(JSON.stringify(geometries.geom3.toPolygons(tool))).toBe(before)

    const far = cube([100, 0.005, 0])
    expect(snapToFlush('subtract', base, far)).toBe(far)
    const deliberate = cube([20, 0.05, 0])
    expect(snapToFlush('subtract', base, deliberate)).toBe(deliberate)
    // Just outside the base, a subtract's tool leaves no skin, so nothing moves. (Taller than the
    // base, so its top face is nowhere near the base's.)
    const outside = primitives.cuboid({ size: [40, 60, 40], center: [40, 30 - 0.005, 20] })
    expect(snapToFlush('subtract', base, outside)).toBe(outside)
  })

  it('a fold with exactBooleans (a built-in recipe\u2019s expansion) keeps the exact skin', () => {
    const records = [
      { id: 'a', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [20, 20, 20] } },
      { id: 't', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [40, 20.001, 20] } },
      { id: 'r', op: 'boolean.subtract', target: 'a', operands: ['t'] },
    ]
    const ruled = /** @type {Geom3} */ (evaluate(records).byId.get('r'))
    const exact = /** @type {Geom3} */ (evaluate(records, { exactBooleans: true }).byId.get('r'))
    expect(sizeOf(ruled)[0]).toBeCloseTo(20, 6)
    expect(sizeOf(exact)[0]).toBeCloseTo(40, 9)
  })
})

describe('boolean.subtract — a tool face facing the base face', () => {
  it('a tool sunk 0.005 mm into the top face nicks nothing; sunk 0.05 mm it cuts 0.05 mm', () => {
    for (const [sinkMm, heightMm] of /** @type {[number, number][]} */ ([[0.005, 40], [0.05, 39.95]])) {
      const result = run('boolean.subtract', [cube([0, 0, 0]), cube([0, 40 - sinkMm, 0])])
      expect(sizeOf(result)[1]).toBeCloseTo(heightMm, 9)
    }
  })
})

describe('boolean.union and boolean.intersect under the same rule', () => {
  it('union keeps a hairline gap between facing faces exactly as entered', () => {
    // A gap leaves no thin solid behind, and recipes clear faces on purpose (the hinge case below).
    for (const gapMm of [0.005, 0.05]) {
      const apart = run('boolean.union', [cube([0, 0, 0]), cube([40 + gapMm, 0, 0])])
      expect(measurements.measureVolume(apart)).toBeCloseTo(128000, 6)
      expect(sizeOf(apart)[0]).toBeCloseTo(80 + gapMm, 9)
    }
  })

  it('union lays a near-flush step level with the base', () => {
    const result = run('boolean.union', [cube([0, 0, 0]), cube([20, 0.005, 0])])
    expect(sizeOf(result)[1]).toBeCloseTo(40, 9)
    expect(measurements.measureVolume(result)).toBeCloseTo(60 * 40 * 40, 6)
  })

  it('intersect reads the flush region at 0.005 mm and keeps the exact one at 0.05 mm', () => {
    const near = run('boolean.intersect', [cube([0, 0, 0]), cube([20, 0.005, 0])])
    expect(sizeOf(near)[1]).toBeCloseTo(40, 9)
    expect(measurements.measureVolume(near)).toBeCloseTo(FLUSH_VOLUME, 6)

    const exact = run('boolean.intersect', [cube([0, 0, 0]), cube([20, 0.05, 0])])
    expect(sizeOf(exact)[1]).toBeCloseTo(39.95, 9)
  })

  it('intersect of a sub-tolerance sliver is empty: the solids only touch', () => {
    const sliver = run('boolean.intersect', [cube([0, 0, 0]), cube([0, 39.995, 0])])
    expect(measurements.measureVolume(sliver)).toBeCloseTo(0, 9)

    const slab = run('boolean.intersect', [cube([0, 0, 0]), cube([0, 39.95, 0])])
    expect(measurements.measureVolume(slab)).toBeCloseTo(40 * 40 * 0.05, 6)
  })
})

describe('boolean.subtract keepParts (TODO/FIND-ai-041) under the same rule', () => {
  it('a named part missed by 0.001 mm is cut through, and the other part stays whole', () => {
    const value = evaluate([
      { id: 'a', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [20, 20, 20] } },
      { id: 'b', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [120, 20, 20] } },
      { id: 'g', op: 'group.assemble', target: 'a', operands: ['b'], params: { names: ['A', 'B'] } },
      { id: 't', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [40, 20.001, 20] } },
      { id: 'r', op: 'boolean.subtract', target: { id: 'g', pieces: 'A' }, operands: ['t'], params: { keepParts: true } },
    ]).byId.get('r')
    if (value === undefined || !isGroup(value)) throw new Error('expected the base group back')
    const parts = /** @type {Record<string, Geom3>} */ (value.parts)
    expect(sizeOf(parts.A)[0]).toBeCloseTo(20, 6)
    expect(measurements.measureVolume(parts.A)).toBeCloseTo(FLUSH_VOLUME, 6)
    expect(measurements.measureVolume(parts.B)).toBeCloseTo(64000, 6)
  })
})

describe('the hinge between two bodies (TODO/core-097, core-102) through the registry booleans', () => {
  // A tangent leaf's top face is z = -2, and the captive pin's lowest facet sits 4.3 µm above it
  // on purpose. A body flush with that face is joined and cut by the app's own boolean records
  // (core/hinge/between.js), so the flush rule must not close that clearance.
  /** @param {Record<string, unknown>} params */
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

  for (const params of [{}, { knuckles: 4 }]) {
    it(`${JSON.stringify(params)}, body top -2: nothing in the clearance, closed, both orders`, () => {
      const value = evaluateOp('hinge.butt', params)
      if (!isGroup(value)) throw new Error('expected a Group')
      const { leafA, keepOutB } = /** @type {Record<string, Geom3>} */ (value.parts)
      const body = primitives.cuboid({ size: [50, 19, 9], center: [0, -9.5, -6.5] })
      const results = [
        run('boolean.subtract', [run('boolean.union', [body, leafA]), keepOutB]),
        run('boolean.union', [run('boolean.subtract', [body, keepOutB]), leafA]),
      ]
      for (const result of results) expect(measurements.measureVolume(booleans.intersect(result, clearanceOf(params)))).toBeLessThan(1e-6)
    })
  }
})

describe('a moved operand stays closed where it carries T-junctions', () => {
  // A boolean result is full of T-junctions: a polygon's corner partway along a neighbour's side.
  // Moving one end of that side and not the corner on it (or the reverse) cracked the operand, and
  // the kernel then joined the crack into open edges and a wrong volume.

  /**
   * x 10–70, y 10–30, z 30–`topMm`. The top is two quads split at x = 45, and each long wall is one
   * quad, so the split's two corners sit on the walls' top sides. Over the 40 mm cube only the
   * left quad is near flush.
   *
   * @param {number} topMm
   * @returns {Geom3}
   */
  function splitTop(topMm) {
    /** @type {(...corners: [number, number, number][]) => import('@jscad/modeling').geometries.poly3.Poly3} */
    const quad = (...corners) => geometries.poly3.create(corners)
    return geometries.geom3.create([
      quad([10, 10, topMm], [45, 10, topMm], [45, 30, topMm], [10, 30, topMm]),
      quad([45, 10, topMm], [70, 10, topMm], [70, 30, topMm], [45, 30, topMm]),
      quad([10, 10, 30], [10, 30, 30], [70, 30, 30], [70, 10, 30]),
      quad([10, 10, 30], [70, 10, 30], [70, 10, topMm], [10, 10, topMm]),
      quad([70, 30, 30], [10, 30, 30], [10, 30, topMm], [70, 30, topMm]),
      quad([10, 10, 30], [10, 10, topMm], [10, 30, topMm], [10, 30, 30]),
      quad([70, 10, 30], [70, 30, 30], [70, 30, topMm], [70, 10, topMm]),
    ])
  }

  // The left quad lands on z = 40; the right quad is lifted at x = 45 and left at x = 70, so the
  // part beyond the cube is 20 wide, 10 tall to x = 45 and wedge-shaped on to x = 70.
  it.each(/** @type {['union' | 'subtract' | 'intersect', number, number][]} */ ([
    ['union', 39.995, 64000 + 20 * (5 * 10 + 25 * (10 - 0.005 / 2))],
    ['union', 40.004, 64000 + 20 * (5 * 10 + 25 * (10 + 0.004 / 2))],
    ['subtract', 39.995, 64000 - 30 * 20 * 10],
    ['intersect', 39.995, 30 * 20 * 10],
  ]))('%s with the top at %f: the snapped tool is closed and the volume is exact', (op, topMm, volume) => {
    const tool = splitTop(topMm)
    expect(openSeams(tool)).toBe(0)
    const snapped = snapToFlush(op, cube([0, 0, 0]), tool)
    expect(snapped).not.toBe(tool)
    expect(openSeams(snapped)).toBe(0)
    const result = run(/** @type {'boolean.union' | 'boolean.subtract' | 'boolean.intersect'} */ (`boolean.${op}`), [cube([0, 0, 0]), tool])
    expect(openSeams(result)).toBe(0)
    expect(measurements.measureVolume(result)).toBeCloseTo(volume, 6)
  })

  describe('the hinge.butt leaf on a body whose top misses z = -2 (core-097’s repro)', () => {
    const value = evaluateOp('hinge.butt', {})
    if (!isGroup(value)) throw new Error('expected a Group')
    const leafA = /** @type {Geom3} */ (value.parts.leafA)
    /** @param {number} topMm */
    const body = (topMm) => primitives.cuboid({ size: [44, 19, 9], center: [0, -9.5, topMm - 4.5] })
    // The leaf's whole top face, 40 × 19, moving the full tolerance: the most the rule can change.
    const mostMm3 = 40 * 19 * FLUSH_TOLERANCE_MM

    it.each([-1.999, -2.005, -2.0099])('top at %f: the snapped leaf and the union are closed, volume within the rule', (topMm) => {
      expect(openSeams(leafA)).toBe(0)
      const snapped = snapToFlush('union', body(topMm), leafA)
      expect(snapped).not.toBe(leafA)
      expect(openSeams(snapped)).toBe(0)
      expect(Math.abs(measurements.measureVolume(snapped) - measurements.measureVolume(leafA))).toBeLessThan(mostMm3)

      const exact = booleans.union(body(topMm), leafA)
      const result = run('boolean.union', [body(topMm), leafA])
      // Before the fix: 53 open edges and +234 mm³ at -2.005.
      expect(Math.abs(measurements.measureVolume(result) - measurements.measureVolume(exact))).toBeLessThan(mostMm3)
    })

    it.each([-2, -2.02, -2.5])('top at %f: nothing is near flush, so the union is the exact one', (topMm) => {
      expect(measurements.measureVolume(run('boolean.union', [body(topMm), leafA]))).toBeCloseTo(
        measurements.measureVolume(booleans.union(body(topMm), leafA)),
        6
      )
    })

    it.each([-1.999, -2.005, -2.0099])('top at %f with the leaf as base: closed', (topMm) => {
      run('boolean.union', [leafA, body(topMm)])
    })
  })
})

describe('snapToFlush — dense coplanar faces', () => {
  /**
   * A closed box whose six faces are each an n × n grid of triangles, like an imported mesh.
   *
   * @param {number} n
   * @param {[number, number]} x
   * @param {[number, number]} y
   * @param {[number, number]} z
   * @returns {Geom3}
   */
  function gridBox(n, [x0, x1], [y0, y1], [z0, z1]) {
    /** @type {import('@jscad/modeling').geometries.poly3.Poly3[]} */
    const polygons = []
    const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t
    /** @param {(s: number, t: number) => [number, number, number]} point */
    const face = (point) => {
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          const a = point(i / n, j / n)
          const b = point((i + 1) / n, j / n)
          const c = point((i + 1) / n, (j + 1) / n)
          const d = point(i / n, (j + 1) / n)
          polygons.push(geometries.poly3.create([a, b, c]), geometries.poly3.create([a, c, d]))
        }
      }
    }
    face((s, t) => [at(x0, x1, s), at(y0, y1, t), z1])
    face((s, t) => [at(x0, x1, t), at(y0, y1, s), z0])
    face((s, t) => [x1, at(y0, y1, s), at(z0, z1, t)])
    face((s, t) => [x0, at(y0, y1, t), at(z0, z1, s)])
    face((s, t) => [at(x0, x1, t), y1, at(z0, z1, s)])
    face((s, t) => [at(x0, x1, s), y0, at(z0, z1, t)])
    return geometries.geom3.create(polygons)
  }

  it('a gridded tool straddling a gridded base’s edge, its top 0.005 mm inside: cut through, closed', () => {
    const base = gridBox(12, [0, 100], [0, 100], [0, 10])
    const tool = gridBox(6, [50.3, 150.3], [20.1, 80.1], [5, 9.995])
    const snapped = snapToFlush('subtract', base, tool)
    expect(openSeams(snapped)).toBe(0)
    // Only cells over the base rise (at most the tool's 100 × 60 top by the 0.005 mm miss).
    const grew = measurements.measureVolume(snapped) - measurements.measureVolume(tool)
    expect(grew).toBeGreaterThan(49.7 * 60 * 0.005 - 1e-9)
    expect(grew).toBeLessThan(100 * 60 * 0.005)
    const result = run('boolean.subtract', [base, tool])
    // The pocket goes right through the top: no skin left over it.
    expect(measurements.measureVolume(result)).toBeCloseTo(100 * 100 * 10 - 49.7 * 60 * 5, 4)
  })
})
