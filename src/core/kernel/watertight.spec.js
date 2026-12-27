// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { libraryRow } from '../library.js'
import { evaluate } from './index.js'
import { getEntry } from './registry.js'
import { joinFlattenedFaces, makeWatertight, openEdgesOf, releasePinchedEdges, splitVanishingFaces, turnQuads } from './watertight.js'

const { primitives, geometries, transforms, measurements, booleans, modifiers } = modeling

/**
 * Open sides, counted straight off the polygons — no serializer involved, so this spec
 * says something about the repair itself rather than about what `@jscad/stl-serializer`
 * does with it afterwards (`export.spec.js` covers the bytes).
 *
 * @param {any} solid
 * @returns {number}
 */
function openSides(solid) {
  /** @param {number[]} vertex */
  const key = (vertex) => vertex.map((/** @type {number} */ value) => Math.round(value * 1e6)).join(',')
  /** @type {Map<string, number>} */
  const directed = new Map()
  for (const polygon of geometries.geom3.toPolygons(solid)) {
    const { vertices } = polygon
    for (let index = 0; index < vertices.length; index += 1) {
      const edge = `${key(vertices[index])}/${key(vertices[(index + 1) % vertices.length])}`
      directed.set(edge, (directed.get(edge) ?? 0) + 1)
    }
  }
  let open = 0
  for (const [edge, uses] of directed) {
    const [from, to] = edge.split('/')
    if (uses !== (directed.get(`${to}/${from}`) ?? 0)) open += 1
  }
  return open
}

/**
 * A 10 mm cube whose **top face alone** has been split in two along y = 0. Nothing has
 * moved and the solid still encloses exactly 1000 mm³ — but the two side faces now each
 * meet a corner in the middle of their top edge, which is a T-junction, by hand, with no
 * boolean involved.
 *
 * @returns {any}
 */
function cubeWithSplitTop() {
  const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] })).map((polygon) => polygon)
  const topIndex = polygons.findIndex((polygon) => polygon.vertices.every((vertex) => vertex[2] === 5))
  expect(topIndex).toBeGreaterThanOrEqual(0)
  const top = polygons[topIndex]
  // Walk the top face's corners and cut it along y = 0, keeping its winding.
  const corners = top.vertices.map((vertex) => [...vertex])
  const near = corners.filter((vertex) => vertex[1] < 0)
  const far = corners.filter((vertex) => vertex[1] > 0)
  expect(near).toHaveLength(2)
  expect(far).toHaveLength(2)
  /** @param {number} x */
  const midOf = (x) => [x, 0, 5]
  /** @param {number[][]} pair */
  const half = (pair) => [pair[0], pair[1], midOf(pair[1][0]), midOf(pair[0][0])]
  const rebuilt = polygons.filter((_, index) => index !== topIndex)
  const poly = (/** @type {number[][]} */ vertices) => geometries.poly3.create(/** @type {any} */ (vertices))
  rebuilt.push(poly(half(near)), poly(half(far)))
  return geometries.geom3.create(rebuilt)
}

describe('makeWatertight', () => {
  it('inserts the corner a neighbour left in the middle of an edge', () => {
    const split = cubeWithSplitTop()
    // The fixture really is a 10 mm cube — the split face kept its outward winding —
    // and it really does have the defect io-004 is about.
    expect(measurements.measureVolume(split)).toBeCloseTo(1000, 6)
    // Six directed sides: on each of the two side faces, the long top edge plus the two
    // short edges of the split face that together cover it.
    expect(openSides(split)).toBe(6)

    const repaired = makeWatertight(split)
    expect(openSides(repaired)).toBe(0)
    // The two side faces gained the corner at y = 0; nothing else changed.
    expect(geometries.geom3.toPolygons(repaired)).toHaveLength(geometries.geom3.toPolygons(split).length)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(measurements.measureVolume(split), 6)
    const [min, max] = measurements.measureBoundingBox(repaired)
    expect(min).toEqual([-5, -5, -5])
    expect(max).toEqual([5, 5, 5])
  })

  it('moves no coordinate: every original vertex survives exactly', () => {
    const split = cubeWithSplitTop()
    const before = new Set(
      geometries.geom3.toPolygons(split).flatMap((polygon) => polygon.vertices.map((vertex) => vertex.join(',')))
    )
    const after = new Set(
      geometries.geom3
        .toPolygons(makeWatertight(split))
        .flatMap((polygon) => polygon.vertices.map((vertex) => vertex.join(',')))
    )
    for (const vertex of before) expect(after.has(vertex), `vertex ${vertex} was moved or dropped`).toBe(true)
  })

  it('hands back a solid with nothing wrong with it untouched, not a rebuilt copy', () => {
    const cube = primitives.cuboid({ size: [10, 10, 10] })
    // Same object: no polygons rebuilt, so an already-closed export costs nothing.
    expect(makeWatertight(cube)).toBe(cube)
  })

  it('applies a solid\'s pending transforms once, not twice and not never', () => {
    // Kernel geometry carries translate/rotate lazily in `transforms`. A repair that
    // rebuilt from `solid.polygons` would export the solid back at the origin; one that
    // copied `transforms` onto the rebuilt solid would move it 20 mm again.
    const moved = /** @type {any} */ (
      transforms.translate([20, 0, 0], booleans.union(cubeWithSplitTop(), primitives.cuboid({ size: [2, 2, 12] })))
    )
    const [beforeMin, beforeMax] = measurements.measureBoundingBox(moved)
    const repaired = makeWatertight(moved)
    const [afterMin, afterMax] = measurements.measureBoundingBox(repaired)
    expect(afterMin).toEqual(beforeMin)
    expect(afterMax).toEqual(beforeMax)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(measurements.measureVolume(moved), 6)
    expect(openSides(repaired)).toBe(0)
  })

  it('leaves an empty geometry alone rather than throwing', () => {
    const empty = geometries.geom3.create()
    expect(makeWatertight(empty)).toBe(empty)
  })

  it('closes a real boolean that the serializer\'s own repair leaves open', () => {
    // io-004's reproduction 1, at the geometry level: the same union, placed off-origin.
    const union = booleans.union(
      primitives.cylinder({ radius: 20, height: 50, center: [-100.89, 66.93, 25] }),
      primitives.cuboid({ size: [40, 40, 40], center: [-95, 75, 20] })
    )
    const repaired = makeWatertight(union)
    expect(openSides(repaired)).toBe(0)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(measurements.measureVolume(union), 4)
  })

  it('closes a body far bigger than the spatial hash\'s cell size (perf-001)', () => {
    // `perf-001` replaced "test every open edge against every corner in the solid" with a
    // uniform spatial hash. That is only equivalent if the hash's neighbourhood is wide
    // enough: a grid that looked at one cell instead of the 3x3x3 block around each
    // sample would miss junctions whose two sides fall either side of a cell boundary,
    // and would do it only on bodies large enough to have many cells — which is exactly
    // the size no other test in this file reaches.
    const big = booleans.union(
      primitives.sphere({ radius: 40, segments: 96 }),
      primitives.cuboid({ size: [60, 60, 60], center: [30, 30, 30] })
    )
    expect(geometries.geom3.toPolygons(big).length).toBeGreaterThan(3000)

    const repaired = makeWatertight(big)
    expect(openSides(repaired)).toBe(0)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(measurements.measureVolume(big), 3)
    expect(measurements.measureBoundingBox(repaired)).toEqual(measurements.measureBoundingBox(big))
  })

  it('is stable: repairing an already-repaired solid inserts nothing more', () => {
    // The repair runs on both export paths (`io-004`, `io-005`) and, since `perf-001`,
    // possibly on either side of a worker boundary. Running it twice must be a no-op,
    // or a `.glb` built from worker-prepared solids would differ from a direct one.
    const union = booleans.union(
      primitives.cylinder({ radius: 20, height: 50, center: [-100.89, 66.93, 25] }),
      primitives.cuboid({ size: [40, 40, 40], center: [-95, 75, 20] })
    )
    const once = makeWatertight(union)
    const twice = makeWatertight(once)
    expect(twice).toBe(once) // same object: the second pass found nothing to do
  })
})

/**
 * `FIND-io-033`'s pinch, by hand and in miniature. Two faces leave corner `o` (id 0) along
 * lines `angle` degrees apart on the plane z = 0: one up the y axis through `w` (id 1, 1.6 µm
 * from `o` and exactly on it), the other towards `a` (id 2, 10 mm out). With a 1 µm weld and
 * 33°, `w` is 0.87 µm off the second line, so the T-junction pass would have put it there too.
 *
 * - `P` (scan face across the second line) walks a → w → o, then up to the apex (id 3).
 * - `Q` (flat face beside it) walks o → w → a.
 * - `R` (flat face beside the first line) walks w → o; `S` (scan face across it) walks o → w.
 *
 * So the side w–o is walked twice each way: four faces on one edge.
 *
 * @param {{ angle?: number, along?: number, triangleP?: boolean, extra?: number[] }} [options]
 *   `along`: how far `w` is from `o`, mm. `triangleP`: P without its apex. `extra`: one more
 *   polygon, by corner ids.
 */
function pinch(options = {}) {
  const angle = ((options.angle ?? 33) * Math.PI) / 180
  const along = options.along ?? 1.6e-3
  /** @type {[number, number, number][]} */
  const corners = [
    [0, 0, 0],
    [0, along, 0],
    [10 * Math.sin(angle), 10 * Math.cos(angle), 0],
    [0, 0, 5],
    [10, 0, 0],
    [-10, 0, 0],
    [-10, along, 0],
    [3, -4, 0],
  ]
  const loops = [options.triangleP ? [2, 1, 0] : [2, 1, 0, 3], [0, 1, 2, 4], [1, 0, 5, 6], [3, 0, 1]]
  if (options.extra) loops.push(options.extra)
  return {
    corners,
    polygons: loops.map((loop) => ({ vertices: loop.map((id) => corners[id]) })),
    ids: loops.map((loop) => loop.slice()),
    cornerCount: corners.length,
    tolerance: 1e-3,
  }
}

/** @param {number[][]} ids @param {number} from @param {number} to @returns {number} */
function walks(ids, from, to) {
  let count = 0
  for (const loop of ids) for (let at = 0; at < loop.length; at += 1) if (loop[at] === from && loop[(at + 1) % loop.length] === to) count += 1
  return count
}

describe('releasePinchedEdges (FIND-io-033)', () => {
  it('takes the corner out of the two faces it was wrongly put on, and nothing else', () => {
    const { corners, polygons, ids, cornerCount, tolerance } = pinch()
    expect(walks(ids, 1, 0)).toBe(2)
    expect(walks(ids, 0, 1)).toBe(2)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(2)
    expect(ids).toEqual([[2, 0, 3], [0, 2, 4], [1, 0, 5, 6], [3, 0, 1]])
    // w–o is one face each way now, and so is the side a–o that replaced a → w → o.
    expect([walks(ids, 1, 0), walks(ids, 0, 1), walks(ids, 2, 0), walks(ids, 0, 2)]).toEqual([1, 1, 1, 1])
    // Nothing moves: every corner kept is the very coordinate it was.
    expect(polygons[0].vertices).toEqual([corners[2], corners[0], corners[3]])
    expect(polygons[0].vertices[0]).toBe(corners[2])
    expect(polygons[1].vertices[1]).toBe(corners[2])
    for (let index = 0; index < polygons.length; index += 1) {
      expect(polygons[index].vertices).toEqual(ids[index].map((id) => corners[id]))
    }
  })

  it('leaves a corner farther than the weld from the other line alone (60°: 1.39 µm off)', () => {
    const { polygons, ids, cornerCount, tolerance } = pinch({ angle: 60 })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })

  it('leaves a corner within the weld of the shared corner alone: that is a fuse, not a T-junction', () => {
    // 0.9 µm from o, so 0.75 µm along the second line: inside the 1 µm end clearance.
    const { polygons, ids, cornerCount, tolerance } = pinch({ along: 0.9e-3 })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })

  it('never empties a triangle: a → w → o with nothing else is a real face', () => {
    const { polygons, ids, cornerCount, tolerance } = pinch({ triangleP: true })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })

  it('refuses when another face already walks the side the removal would make', () => {
    const { polygons, ids, cornerCount, tolerance } = pinch({ extra: [0, 2, 7] })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })

  it('does nothing to a closed surface', () => {
    const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] })).map((polygon) => ({ vertices: polygon.vertices.slice() }))
    /** @type {Map<string, number>} */
    const seen = new Map()
    const ids = polygons.map((polygon) => polygon.vertices.map((vertex) => {
      const key = vertex.join(',')
      if (!seen.has(key)) seen.set(key, seen.size)
      return /** @type {number} */ (seen.get(key))
    }))
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, seen.size, 1e-3)).toBe(0)
    expect(ids).toEqual(before)
  })
})

/**
 * `FIND-core-103`'s fold, in miniature: a 10 mm cube whose top is two rectangles meeting along
 * y = 5, from `A` (id 8) to `C` (id 9), and a needle triangle `A, B, C` (B is id 10) lying on that
 * line together with its exact reverse `A, C, B`. Each of the two walks the side A–C once, so it is
 * walked twice each way: four faces on one edge. The pair's other sides are walked only by the
 * pair, once each way, so the surface balances and nothing else finds it.
 *
 * @param {{ b?: [number, number, number], extra?: [number, number, number][] }} [options]
 *   `b`: where B is (default 10 µm short of C and 50 nm off the line). `extra`: the pair is
 *   instead three new corners (ids 10-12) off the line, so no side is walked twice each way.
 */
function foldedPair(options = {}) {
  /** @type {[number, number, number][]} */
  const corners = [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
    [0, 0, 10],
    [10, 0, 10],
    [10, 10, 10],
    [0, 10, 10],
    [0, 5, 10],
    [10, 5, 10],
    ...(options.extra ?? [options.b ?? [9.99, 5 + 5e-5, 10]]),
  ]
  const pair = options.extra ? [[10, 11, 12], [10, 12, 11]] : [[8, 10, 9], [8, 9, 10]]
  const loops = [
    [0, 3, 2, 1],
    [4, 5, 9, 8],
    [8, 9, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 9, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 8, 7],
    ...pair,
  ]
  return {
    corners,
    polygons: loops.map((loop) => ({ vertices: loop.map((id) => corners[id]) })),
    ids: loops.map((loop) => loop.slice()),
    cornerCount: corners.length,
    tolerance: 1e-3,
  }
}

describe('releasePinchedEdges: a folded sliver pair (FIND-core-103)', () => {
  it('drops a needle triangle and its exact reverse from a side they make four faces use', () => {
    const { corners, polygons, ids, cornerCount, tolerance } = foldedPair()
    expect([walks(ids, 8, 9), walks(ids, 9, 8)]).toEqual([2, 2])
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(2)
    // The cube as it was without the pair, in the same order, every corner where it was.
    expect(ids).toEqual([[0, 3, 2, 1], [4, 5, 9, 8], [8, 9, 6, 7], [0, 1, 5, 4], [1, 2, 6, 9, 5], [2, 3, 7, 6], [3, 0, 4, 8, 7]])
    for (let index = 0; index < polygons.length; index += 1) expect(polygons[index].vertices).toEqual(ids[index].map((id) => corners[id]))
    expect([walks(ids, 8, 9), walks(ids, 9, 8), walks(ids, 8, 10), walks(ids, 10, 8)]).toEqual([1, 1, 0, 0])
    const repaired = geometries.geom3.create(polygons.map(({ vertices }) => geometries.poly3.create(vertices)))
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(1000, 9)
  })

  it('keeps a reversed pair wider than the weld: that is surface, not a sliver (B 0.5 mm off the line)', () => {
    const { polygons, ids, cornerCount, tolerance } = foldedPair({ b: [5, 5.5, 10] })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })

  it('keeps a sliver pair whose corner holds the bounding box (B 0.5 µm past C, outside the cube)', () => {
    const { polygons, ids, cornerCount, tolerance } = foldedPair({ b: [10.0005, 5 + 5e-5, 10] })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })

  it('leaves a reversed sliver pair alone where it makes no side used four times', () => {
    const { polygons, ids, cornerCount, tolerance } = foldedPair({
      extra: [
        [2, 2, 10],
        [8, 2 + 5e-5, 10],
        [8, 2, 10],
      ],
    })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })
})

/**
 * `FIND-core-159`'s strip, in miniature: a 10 mm cube whose top is two rectangles meeting along
 * y = 5 from `A` (id 8) to `C` (id 9), with two more corners on that line, `v` (id 10, x = 4) and `w`
 * (id 11, x = 6). Both rectangles walk the chain, and on it lie the strip `A, v, w, C` and, the other
 * way up, the two triangles `C, w, A` and `w, v, A` that cover it. Every side is walked as often one
 * way as the other, v–w twice each way, and no two faces are each other reversed.
 *
 * @param {{ off?: number, v?: number }} [options] `off`: how far `v` and `w` are off the line, mm.
 *   `v`: how far along it `v` is from `A`, mm.
 */
function foldedChain(options = {}) {
  const off = options.off ?? 5e-4
  const v = options.v ?? 4
  /** @type {[number, number, number][]} */
  const corners = [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
    [0, 0, 10],
    [10, 0, 10],
    [10, 10, 10],
    [0, 10, 10],
    [0, 5, 10],
    [10, 5, 10],
    [v, 5 + off, 10],
    [6, 5 + off, 10],
  ]
  const loops = [
    [0, 3, 2, 1],
    [4, 5, 9, 11, 10, 8],
    [8, 10, 11, 9],
    [8, 10, 11, 9, 6, 7],
    [9, 11, 8],
    [11, 10, 8],
    [0, 1, 5, 4],
    [1, 2, 6, 9, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 8, 7],
  ]
  return {
    corners,
    polygons: loops.map((loop) => ({ vertices: loop.map((id) => corners[id]) })),
    ids: loops.map((loop) => loop.slice()),
    cornerCount: corners.length,
    tolerance: 1e-3,
  }
}

describe('releasePinchedEdges: a strip folded back along a chain of sides (FIND-core-159)', () => {
  /** @param {ReturnType<typeof foldedChain>} surface */
  const solidOf = ({ polygons }) => geometries.geom3.create(polygons.map(({ vertices }) => geometries.poly3.create(vertices)))

  it.each([
    ['half a weld off the line', { off: 5e-4 }],
    ['1.4 welds off it, one on either side', { off: 1.4e-3 }],
    ['with a corner 0.76 welds from its end (FIND-core-163)', { off: 7e-4, v: 7.6e-4 }],
  ])('joins it to the face it lies on, %s, and moves nothing', (_, options) => {
    const surface = foldedChain(options)
    const { corners, polygons, ids, cornerCount, tolerance } = surface
    expect([walks(ids, 10, 11), walks(ids, 11, 10)]).toEqual([2, 2])
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBeGreaterThan(0)
    for (const loop of ids) {
      for (let at = 0; at < loop.length; at += 1) {
        const [from, to] = [loop[at], loop[(at + 1) % loop.length]]
        expect([walks(ids, from, to), walks(ids, to, from)]).toEqual([1, 1])
      }
    }
    for (let index = 0; index < polygons.length; index += 1) expect(polygons[index].vertices).toEqual(ids[index].map((id) => corners[id]))
    expect(measurements.measureVolume(solidOf(surface))).toBeCloseTo(1000, 1)
    expect(measurements.measureBoundingBox(solidOf(surface))).toEqual([[0, 0, 0], [10, 10, 10]])
  })

  it('keeps one wider than two welds: that is surface', () => {
    const { polygons, ids, cornerCount, tolerance } = foldedChain({ off: 1e-2 })
    const before = structuredClone(ids)
    expect(releasePinchedEdges(polygons, ids, cornerCount, tolerance)).toBe(0)
    expect(ids).toEqual(before)
  })
})

describe('turnQuads: a quad is not cut along a side the surface has (FIND-core-159)', () => {
  /** @param {number[][]} loops @param {[number, number, number][]} corners */
  const surfaceOf = (loops, corners) => ({ polygons: loops.map((loop) => ({ vertices: loop.map((id) => corners[id]) })), ids: loops.map((loop) => loop.slice()) })
  /** @type {[number, number, number][]} */
  const square = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [5, 5, -5]]

  it('starts the quad one corner later, at the same corners', () => {
    const { polygons, ids } = surfaceOf([[0, 1, 2, 3], [0, 2, 4]], square)
    expect(turnQuads(polygons, ids, 5, 1e-3)).toBe(1)
    expect(ids).toEqual([[1, 2, 3, 0], [0, 2, 4]])
    expect(polygons[0].vertices).toEqual([square[1], square[2], square[3], square[0]])
  })

  it('turns one of two quads cut along the same diagonal, not both', () => {
    const { polygons, ids } = surfaceOf([[0, 1, 2, 3], [2, 1, 0, 4]], square)
    expect(turnQuads(polygons, ids, 5, 1e-3)).toBe(1)
    expect(ids).toEqual([[1, 2, 3, 0], [2, 1, 0, 4]])
  })

  it('leaves a quad whose cut is its own, one whose other cut is a side too, and a dented one', () => {
    for (const [loops, corners] of /** @type {[number[][], [number, number, number][]][]} */ ([
      [[[0, 1, 2, 3], [1, 3, 4]], square],
      [[[0, 1, 2, 3], [0, 2, 4], [1, 3, 4]], square],
      // Corner 2 pushed in past the other diagonal: cut 1–3 would turn a triangle over.
      [[[0, 1, 2, 3], [0, 2, 4]], [[0, 0, 0], [10, 0, 0], [3, 3, 0], [0, 10, 0], [5, 5, -5]]],
    ])) {
      const { polygons, ids } = surfaceOf(loops, corners)
      expect(turnQuads(polygons, ids, 5, 1e-3)).toBe(0)
      expect(ids).toEqual(loops)
    }
  })
})

describe('splitVanishingFaces: a face the serializer would drop is cut into triangles (FIND-core-160)', () => {
  /** @param {number[][]} loops @param {[number, number, number][]} corners */
  const surfaceOf = (loops, corners) => ({ polygons: loops.map((loop) => ({ vertices: loop.map((id) => corners[id]) })), ids: loops.map((loop) => loop.slice()) })
  // Three corners turn left and three, on the bowed side, turn right: the normals sum to exactly 0
  // (binary fractions on a binary grid, or a rounding error is left over and the face is kept).
  const GRID = 1 / 1024
  /** @type {[number, number, number][]} */
  const bowed = [[0, 0, 0], [16, 0, 0], [11.75, 3.75, 0], [7.625, 7.625, 0], [3.75, 11.75, 0], [0, 16, 0], [5, 5, -5]]
  const face = [0, 1, 2, 3, 4, 5]
  /** @param {number[][]} ids Undirected sides, each once. */
  const sidesOf = (ids) => new Set(ids.flatMap((loop) => loop.map((id, at) => [id, loop[(at + 1) % loop.length]].sort((a, b) => a - b).join('-'))))

  it('uses every corner, adds none, keeps the outline and the winding', () => {
    const { polygons, ids } = surfaceOf([face], bowed)
    expect(splitVanishingFaces(polygons, ids, 7, GRID)).toBe(1)
    expect(ids).toHaveLength(4)
    expect(ids.every((loop) => loop.length === 3)).toBe(true)
    expect(new Set(ids.flat())).toEqual(new Set(face))
    polygons.forEach(({ vertices }, at) => expect(vertices).toEqual(ids[at].map((id) => bowed[id])))
    const directed = ids.flatMap((loop) => loop.map((id, at) => `${id}>${loop[(at + 1) % 3]}`))
    const outline = directed.filter((side) => !directed.includes(side.split('>').reverse().join('>')))
    expect(outline.sort()).toEqual(face.map((id, at) => `${id}>${face[(at + 1) % 6]}`).sort())
    expect(polygons.every(({ vertices }) => geometries.poly3.plane(/** @type {any} */ ({ vertices }))[2] > 0.999)).toBe(true)
  })

  it('adds no side the surface has, and none a quad will be cut along', () => {
    // Four corners bowed into the top of a square, each in sight of both bottom corners.
    /** @type {[number, number, number][]} */
    const corners = [[0, 0, 0], [16, 0, 0], [16, 16, 0], [13, 15.75, 0], [10, 15.625, 0], [6, 15.625, 0], [3, 15.75, 0], [0, 16, 0], [5, 5, -5]]
    const loop = [0, 1, 2, 3, 4, 5, 6, 7]
    const inner = (/** @type {number[][]} */ ids) => [...sidesOf(ids.filter((ring) => !ring.includes(8)))].filter((side) => !sidesOf([loop]).has(side))
    const free = surfaceOf([loop], corners)
    expect(splitVanishingFaces(free.polygons, free.ids, 9, GRID)).toBe(1)
    // Each cut it would choose, taken first by another face's side and then by a quad's diagonal.
    const taken = inner(free.ids).map((side) => side.split('-').map(Number))
    let split = 0
    for (const [from, to] of taken) {
      for (const other of [[from, to, 8], [from, 8, to, from + 1]]) {
        const { polygons, ids } = surfaceOf([loop, other], corners)
        if (splitVanishingFaces(polygons, ids, 9, GRID) === 0) {
          expect(ids).toEqual([loop, other])
          continue
        }
        split += 1
        expect(ids).toContainEqual(other)
        expect(inner(ids)).toHaveLength(5)
        expect(inner(ids)).not.toContain(`${from}-${to}`)
      }
    }
    expect(split).toBeGreaterThan(0)
  })

  it('leaves the face whole when its only cuts are taken', () => {
    const { polygons, ids } = surfaceOf([face, [0, 3, 6]], bowed)
    expect(splitVanishingFaces(polygons, ids, 7, GRID)).toBe(0)
    expect(ids).toEqual([face, [0, 3, 6]])
  })

  it('leaves a sound face, and a sliver the serializer is right to drop', () => {
    for (const corners of /** @type {[number, number, number][][]} */ ([
      [[0, 0, 0], [10, 0, 0], [10, 5, 0], [10, 10, 0], [0, 10, 0], [0, 5, 0]],
      // Every corner snaps onto one line.
      [[0, 0, 0], [4, 1e-4, 0], [7, 0, 0], [10, 0, 0], [6, 2e-4, 0], [3, 3e-4, 0]],
    ])) {
      const { polygons, ids } = surfaceOf([face], corners)
      expect(splitVanishingFaces(polygons, ids, 6, 1e-3)).toBe(0)
      expect(ids).toEqual([face])
    }
  })
})

// TODO/ai-007: the printability check reports open edges the way the exported file would have
// them — after this repair — and says where they are.
describe('splitVanishingFaces: a bowed strip under a weld wide (FIND-core-161)', () => {
  const GRID = 1 / 1024
  // A strip 4 mm long whose four corner normals point up, up, down, down. Cut along 0-2, one half is
  // turned over, by a third of a grid step.
  /** @type {[number, number, number][]} */
  const strip = [[4070, 0, 0], [6, 3219, 0], [0, 3223, 0], [4069, 1, 0], [0, 0, -4000]].map(([x, y, z]) => /** @type {[number, number, number]} */ ([x * GRID, y * GRID, z * GRID]))
  /** @param {number[][]} loops */
  const surfaceOf = (loops) => ({ polygons: loops.map((loop) => ({ vertices: loop.map((id) => strip[id]) })), ids: loops.map((loop) => loop.slice()) })

  it('is cut along the diagonal the surface does not have', () => {
    const { polygons, ids } = surfaceOf([[0, 1, 2, 3], [1, 3, 4]])
    expect(splitVanishingFaces(polygons, ids, 5, GRID)).toBe(1)
    expect(ids).toEqual([[0, 1, 2], [1, 3, 4], [0, 2, 3]])
    polygons.forEach(({ vertices }, at) => expect(vertices).toEqual(ids[at].map((id) => strip[id])))
  })

  it('is left alone when both diagonals are sides already', () => {
    const { polygons, ids } = surfaceOf([[0, 1, 2, 3], [1, 3, 4], [0, 2, 4]])
    expect(splitVanishingFaces(polygons, ids, 5, GRID)).toBe(0)
    expect(ids).toHaveLength(3)
  })
})

describe('joinFlattenedFaces: a needle the snap closes to a line goes to its neighbour (FIND-core-161)', () => {
  // Corner 1 is 0.4 of a grid step off the line 0-2, so the snap puts it on the line.
  /** @type {[number, number, number][]} */
  const corners = [[0, 0, 0], [5, 0.4, 0], [10, 0, 0], [5, 9, 0], [5, 0, -9]]
  /** @param {number[][]} loops */
  const surfaceOf = (loops) => ({ polygons: loops.map((loop) => ({ vertices: loop.map((id) => corners[id]) })), ids: loops.map((loop) => loop.slice()) })

  it('gives its middle corner to the face along its long side, and is dropped', () => {
    const { polygons, ids } = surfaceOf([[0, 2, 1], [2, 0, 4], [1, 2, 3], [0, 1, 3]])
    expect(joinFlattenedFaces(polygons, ids, 5, 1)).toBe(1)
    expect(ids).toEqual([[2, 1, 0, 4], [1, 2, 3], [0, 1, 3]])
    expect(polygons[0].vertices).toEqual([corners[2], corners[1], corners[0], corners[4]])
  })

  // TODO/core-189: joined whole, the neighbour would visit corner 1 twice, and the file would hold four
  // triangles on one side.
  it('takes the end it is folded back on off a neighbour that has the middle corner', () => {
    const { polygons, ids } = surfaceOf([[0, 2, 1], [2, 0, 4, 1], [1, 2, 3], [0, 1, 3], [1, 4, 3], [4, 0, 3]])
    expect(joinFlattenedFaces(polygons, ids, 5, 1)).toBe(1)
    // The needle's 2 -> 1 is now the only walk against 1 -> 2, and 0 -> 4 -> 1 is as it was.
    expect(ids).toEqual([[1, 0, 4], [1, 2, 3], [0, 1, 3], [1, 4, 3], [4, 0, 3]])
    expect(polygons[0].vertices).toEqual([corners[1], corners[0], corners[4]])
  })

  it('cuts a neighbour that has the middle corner elsewhere in two', () => {
    const { polygons, ids } = surfaceOf([[0, 2, 1], [2, 0, 4, 1, 3]])
    expect(joinFlattenedFaces(polygons, ids, 5, 1)).toBe(1)
    expect(ids).toEqual([[1, 0, 4], [2, 1, 3]])
  })

  it('drops a needle and its exact reverse together, where no other face lies along it', () => {
    const { polygons, ids } = surfaceOf([[0, 2, 1], [1, 2, 0], [2, 3, 4], [0, 4, 3]])
    expect(joinFlattenedFaces(polygons, ids, 5, 1)).toBe(2)
    expect(ids).toEqual([[2, 3, 4], [0, 4, 3]])
  })

  it('leaves a face with area, a needle no face lies along, and one whose folded end alone holds the box', () => {
    for (const loops of [[[0, 2, 3], [2, 0, 4]], [[0, 2, 1], [1, 2, 3]], [[0, 2, 1], [2, 0, 4, 1]]]) {
      const { polygons, ids } = surfaceOf(loops)
      expect(joinFlattenedFaces(polygons, ids, 5, 1)).toBe(0)
      expect(ids).toEqual(loops)
    }
  })
})

describe('openEdgesOf counts the sides of the triangles the file holds (FIND-core-161)', () => {
  // A 10 mm cube whose top is one quad, cut in the file from corner 0 to corner 2, and wedges standing
  // on the top's diagonals. Every polygon side is walked once each way.
  /** @type {[number, number, number][]} */
  const top = [[0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]]
  const cube = () => {
    const low = top.map(([x, y]) => /** @type {[number, number, number]} */ ([x, y, 0]))
    return [top, low.slice().reverse(), ...top.map((_, at) => [low[at], low[(at + 1) % 4], top[(at + 1) % 4], top[at]])]
  }
  /** @param {number} from @param {number} to @param {number} height */
  const wedge = (from, to, height) => {
    /** @type {[number, number, number][]} */
    const [a, b, c, d] = [top[from], top[to], [4, 5, height], [6, 5, height]]
    return [[a, b, c], [b, a, d], [a, c, d], [b, d, c]]
  }
  /** @param {[number, number, number][][]} faces */
  const solidOf = (faces) => geometries.geom3.create(faces.map((vertices) => geometries.poly3.create(vertices)))

  it('reads a quad cut along a side the surface has, which the repair then turns', () => {
    const solid = solidOf([...cube(), ...wedge(0, 2, 15)])
    expect(openEdgesOf(solid)).toEqual({ openEdges: 1, where: [[5, 5, 10]] })
    expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
  })

  it('still reads it after the repair where neither cut is free', () => {
    const solid = solidOf([...cube(), ...wedge(0, 2, 15), ...wedge(1, 3, 20)])
    expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(1)
  })

  it('reads 0 for closed primitives, whose caps are cut round a middle point', () => {
    for (const solid of [primitives.cylinder({ radius: 5, height: 8, segments: 48 }), primitives.cuboid({ size: [4, 5, 6] }), primitives.sphere({ radius: 6, segments: 32 })]) {
      expect(openEdgesOf(solid).openEdges).toBe(0)
    }
  })
})

describe('openEdgesOf — what is still open after the repair', () => {
  it('a closed cube has none', () => {
    expect(openEdgesOf(primitives.cuboid({ size: [10, 10, 10] }))).toEqual({ openEdges: 0, where: [] })
  })

  it('a cube with one face missing has four open edges, located on that face', () => {
    const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] }))
    // Drop the +Z face.
    const open = geometries.geom3.create(polygons.filter((polygon) => !polygon.vertices.every((vertex) => vertex[2] > 4.999)))
    const result = openEdgesOf(open)
    expect(result.openEdges).toBe(4)
    expect(result.where.length).toBeGreaterThan(0)
    for (const point of result.where) expect(point[2]).toBeCloseTo(5, 6)
  })

  it('a T-junction alone is not reported: the repair closes it first', () => {
    expect(openEdgesOf(makeWatertight(cubeWithSplitTop())).openEdges).toBe(0)
  })

  it('an empty solid has none', () => {
    expect(openEdgesOf(geometries.geom3.create()).openEdges).toBe(0)
  })
})

// TODO/FIND-core-089: `@jscad/modeling` re-tessellates every flat face a boolean leaves (its
// `retessellate`, run by `union`, `subtract` and `intersect`) with a sweep line, which splits a
// face's outline at the height of every other corner on it. On a gear turned off its own axes (the
// pinion of a pair, turned to the mesh phase) some of those split corners land a fraction of the
// weld from a corner of the side wall, across a cell boundary from it. Both lie on the cap, which
// lies on the bounding box, and the repair never moved a corner on the box, so nothing closed them.
describe('makeWatertight — corners on the bounding box (FIND-core-089)', () => {
  /**
   * @param {string} op
   * @param {Record<string, unknown>} [params]
   * @param {any[]} [more]
   * @returns {any}
   */
  function folded(op, params = {}, more = []) {
    const records = [{ id: 'g', op, params: { ...libraryRow(op).defaults, ...params } }, ...more]
    return evaluate(records).byId.get(records[records.length - 1].id)
  }

  /** @param {any} solid */
  function expectClosedWithTheSameBox(solid) {
    const repaired = makeWatertight(solid)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    // Bit for bit: the serializer's snap grid hangs on this box.
    expect(measurements.measureBoundingBox(repaired)).toEqual(measurements.measureBoundingBox(solid))
    expect(measurements.measureVolume(repaired) / measurements.measureVolume(solid)).toBeCloseTo(1, 7)
  }

  // Measured before: 318 open edges after repair (300 once placed off the origin), every one on the
  // two caps, at the tooth roots, all the way round.
  it('closes the meshed pinion of a gear pair once its caps are re-tessellated', () => {
    const { pinion } = folded('gear.pair').parts
    expect(openEdgesOf(makeWatertight(pinion)).openEdges).toBe(0)
    expectClosedWithTheSameBox(modifiers.retessellate(pinion))
  })

  // Measured before: 24.
  it('closes a spur gear turned 10° and unioned with a cube that does not touch it', () => {
    const turned = folded('gear.spur', {}, [{ id: 't', op: 'transform.rotate', target: 'g', params: { angles: [0, 0, 10] } }])
    const gear = turned.parts[turned.names[0]]
    expectClosedWithTheSameBox(booleans.union(gear, primitives.cuboid({ size: [5, 5, 5], center: [300, 0, 0] })))
  })

  // Measured before: 318 here; placed, 196 in the STL bytes, the number `core-088` filed.
  it('closes the union of a gear pair', () => {
    const { drive, pinion } = folded('gear.pair').parts
    expectClosedWithTheSameBox(booleans.union(drive, pinion))
  })
})

// TODO/FIND-core-149: `core-111` keeps a skin thicker than 0.01 mm on purpose (a sacrificial layer,
// a living hinge), and the kernel keeps it exactly. The repair then halved it: the cap's side across
// the skin is shorter than `flatFaces.js`'s sliver radius (0.035 mm, a slicer's weld), so the
// cleanup collapsed it, moving the skin's far corners 0.0101 mm onto the outer face. The skin's
// 20 × 40 cut face tilted into a wedge (32,008.08 mm³ read as 32,004.04), every miss up to 0.03 mm.
describe('makeWatertight — a skin kept on purpose keeps its shape (FIND-core-149)', () => {
  /** The table in the finding, plus a miss over the sliver radius that was always exact. */
  const MISSES = [0.0101, 0.02, 0.025, 0.03, 0.035, 0.05]

  /**
   * Two 40 mm cubes overlapping by 20 mm along `cutAxis`, the second missing flush by `missMm`
   * along `missAxis` (`sign` −1 leaves the skin on the maximum face), through the registry's own
   * Subtract: the builder a document calls, `core-111`'s flush rule included.
   *
   * @param {number} cutAxis @param {number} missAxis @param {number} sign @param {number} missMm
   * @param {(solid: any) => any} [turn]
   * @returns {any}
   */
  function skinCut(cutAxis, missAxis, sign, missMm, turn = (solid) => solid) {
    /** @type {[number, number, number]} */
    const center = [20, 20, 20]
    center[cutAxis] += 20
    center[missAxis] += sign * missMm
    const base = primitives.cuboid({ size: [40, 40, 40], center: [20, 20, 20] })
    const tool = primitives.cuboid({ size: [40, 40, 40], center })
    const entry = getEntry('boolean.subtract')
    if (!entry.build) throw new Error('boolean.subtract is not native')
    return entry.build({ params: {}, inputs: [turn(base), turn(tool)] })
  }

  /**
   * The repair keeps the skin as the kernel made it: closed, the same volume to 1e-6, and no face
   * tilted, so the skin's cut face still has its corners at both ends of the cut, on its own plane.
   *
   * @param {any} solid The kernel's result.
   * @param {number} cutAxis @param {number} missAxis
   * @param {number} plane Where the skin's cut face lies along `missAxis`, in mm.
   * @param {(solid: any) => any} [unturn] Brings the result back onto the axes.
   */
  function expectSkinKept(solid, cutAxis, missAxis, plane, unturn = (solid) => solid) {
    const repaired = makeWatertight(solid)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(Math.abs(measurements.measureVolume(repaired) / measurements.measureVolume(solid) - 1)).toBeLessThan(1e-6)
    // To the bit, but for the sign of a zero: the boolean writes one corner's 0 as -0 and the repair
    // keeps the +0 of another (before core-149 as well), which the serializer's grid reads the same.
    /** @param {any} solid */
    const boxOf = (solid) => measurements.measureBoundingBox(solid).map((corner) => [...corner].map((value) => value + 0))
    expect(boxOf(repaired)).toEqual(boxOf(solid))
    const polygons = geometries.geom3.toPolygons(unturn(repaired))
    // A wedge is a face off every axis plane; two cubes on the axes make none.
    const tilted = polygons.filter(({ vertices }) => ![0, 1, 2].some((axis) => vertices.every((vertex) => Math.abs(vertex[axis] - vertices[0][axis]) < 1e-7)))
    expect(tilted.map(({ vertices }) => vertices.map((vertex) => vertex.map((value) => +value.toFixed(5)).join(' ')).join(' | '))).toEqual([])
    const onCutFace = polygons.flatMap(({ vertices }) => vertices).filter((vertex) => Math.abs(vertex[missAxis] - plane) < 1e-7)
    for (const end of [20, 40]) expect(onCutFace.some((vertex) => Math.abs(vertex[cutAxis] - end) < 1e-7), `a corner of the cut face at ${end} mm`).toBe(true)
  }

  it.each(MISSES)('the finding\'s cubes missed by %f mm in Y keep the skin, parallel and whole', (missMm) => {
    const solid = skinCut(0, 1, 1, missMm)
    expect(measurements.measureVolume(solid)).toBeCloseTo(20 * 40 * 40 + 20 * 40 * missMm, 6)
    expectSkinKept(solid, 0, 1, missMm)
  })

  /** @type {[number, number, number][]} Cut axis, miss axis, sign: a skin on every face of the cube. */
  const faces = []
  for (let cutAxis = 0; cutAxis < 3; cutAxis += 1) {
    for (let missAxis = 0; missAxis < 3; missAxis += 1) {
      if (missAxis !== cutAxis) faces.push([cutAxis, missAxis, 1], [cutAxis, missAxis, -1])
    }
  }
  it.each(faces)('cut along axis %i, missed along axis %i (sign %i) by 0.0101 and 0.03 mm: the skin is kept', (cutAxis, missAxis, sign) => {
    for (const missMm of [0.0101, 0.03]) expectSkinKept(skinCut(cutAxis, missAxis, sign, missMm), cutAxis, missAxis, sign > 0 ? missMm : 40 - missMm)
  })

  it('a rotated pair missed by 0.0101 and 0.02 mm keeps the skin', () => {
    /** @param {any} solid */
    const turn = (solid) => transforms.rotateX(0.3, transforms.rotateZ(0.4, solid))
    /** @param {any} solid */
    const unturn = (solid) => transforms.rotateZ(-0.4, transforms.rotateX(-0.3, solid))
    for (const missMm of [0.0101, 0.02]) expectSkinKept(skinCut(0, 1, 1, missMm, turn), 0, 1, missMm, unturn)
  })

  // Under core-111's 0.01 mm rule the cut goes through: there is no skin for the repair to damage.
  it('a miss of 0.001 mm leaves no skin at all, closed', () => {
    const solid = skinCut(0, 1, 1, 0.001)
    const repaired = makeWatertight(solid)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(20 * 40 * 40, 6)
  })
})

// TODO/FIND-core-151: core-149's guard was 1e-6 of the solid's volume, a relative budget. The same
// 20 × 40 mm skin, 0.0101 mm thick, moves 2.69 mm³ when one of its sides collapses; once the solid is
// a cube of about 140 mm that is under 1e-6 of it, and the skin wedged again in a large body.
describe('makeWatertight — a skin kept on purpose in a large body (FIND-core-151)', () => {
  const MISS_MM = 0.0101

  /**
   * A `sizeMm` cube with a 40 mm cube cut 20 mm into its x-maximum face, missing its y = 0 face by
   * `MISS_MM`: a 20 × 40 mm skin `MISS_MM` thick along that edge, through the registry's Subtract.
   *
   * @param {number} sizeMm
   * @returns {any}
   */
  function skinInCube(sizeMm) {
    const base = primitives.cuboid({ size: [sizeMm, sizeMm, sizeMm], center: [sizeMm / 2, sizeMm / 2, sizeMm / 2] })
    const tool = primitives.cuboid({ size: [40, 40, 40], center: [sizeMm, 20 + MISS_MM, 20] })
    const entry = getEntry('boolean.subtract')
    if (!entry.build) throw new Error('boolean.subtract is not native')
    return entry.build({ params: {}, inputs: [base, tool] })
  }

  it.each([100, 140, 200, 300])('a %i mm cube keeps the 0.0101 mm skin whole and parallel', (sizeMm) => {
    const solid = skinInCube(sizeMm)
    const kernelMm3 = measurements.measureVolume(solid)
    // core-111 kept the skin: only the 20 × 40 × 40 pocket above it is gone.
    expect(kernelMm3).toBeCloseTo(sizeMm ** 3 - 20 * 40 * 40, 6)
    const repaired = makeWatertight(solid)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    const repairedMm3 = measurements.measureVolume(repaired)
    expect(Math.abs(repairedMm3 / kernelMm3 - 1)).toBeLessThan(1e-6)
    // 1e-6 of a 300 mm cube is 27 mm³, more than the whole skin (8.08 mm³): say it in mm³ as well.
    expect(Math.abs(repairedMm3 - kernelMm3)).toBeLessThan(1e-3)
    /** @param {any} solid */
    const boxOf = (solid) => measurements.measureBoundingBox(solid).map((corner) => [...corner].map((value) => value + 0))
    expect(boxOf(repaired)).toEqual(boxOf(solid))
    const polygons = geometries.geom3.toPolygons(repaired)
    // A wedge is a face off every axis plane; a cube cut by a cube makes none.
    const tilted = polygons.filter(({ vertices }) => ![0, 1, 2].some((axis) => vertices.every((vertex) => Math.abs(vertex[axis] - vertices[0][axis]) < 1e-7)))
    expect(tilted.map(({ vertices }) => vertices.map((vertex) => vertex.map((value) => +value.toFixed(5)).join(' ')).join(' | '))).toEqual([])
    // The skin's cut face is still at y = MISS_MM at both ends of the cut.
    const onCutFace = polygons.flatMap(({ vertices }) => vertices).filter((vertex) => Math.abs(vertex[1] - MISS_MM) < 1e-7)
    for (const end of [sizeMm - 20, sizeMm]) expect(onCutFace.some((vertex) => Math.abs(vertex[0] - end) < 1e-7), `a corner of the cut face at x = ${end} mm`).toBe(true)
  })
})
