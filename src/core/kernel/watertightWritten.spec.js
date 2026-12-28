// SPDX-License-Identifier: AGPL-3.0-or-later
// `openEdgesOf` and the file agree on which faces are written (TODO/core-207). The serializer snaps a face
// and leaves it out when `poly3.measureArea` reads no area; two kinds of face were left out that the kernel
// counted as written, so a file with open sides read 0.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { exportBodies } from '../export.js'
import { evaluateOp } from './index.js'
import { makeWatertight, openEdgesOf, splitVanishingFaces } from './watertight.js'

const { booleans, geometries, measurements, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number, number]} Point */

/** Undirected sides of the binary STL not walked exactly once each way. @param {Geom3} solid */
function openInStl(solid) {
  const { bytes } = exportBodies([{ id: 'p', name: 'P', geometry: solid }], 'stl')
  return openSidesOfStl(bytes)
}

/** The same for a solid written as it is, with no repair first. @param {Geom3} solid */
function openUnrepaired(solid) {
  const generalize = /** @type {(options: object, solid: Geom3) => Geom3} */ (/** @type {any} */ (modeling.modifiers).generalize)
  return openSides(geometries.geom3.toPolygons(generalize({ snap: true, triangulate: true }, solid)).map(({ vertices }) => vertices.map((vertex) => vertex.map(Math.fround))))
}

/** @param {Uint8Array} bytes */
function openSidesOfStl(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return openSides(
    Array.from({ length: view.getUint32(80, true) }, (_, index) =>
      [0, 1, 2].map((corner) => [0, 1, 2].map((axis) => view.getFloat32(84 + 50 * index + 12 + 12 * corner + 4 * axis, true)))
    )
  )
}

/** @param {number[][][]} triangles */
function openSides(triangles) {
  /** @type {Map<string, number[]>} */
  const sides = new Map()
  for (const triangle of triangles) {
    const keys = triangle.map((vertex) => vertex.map((value) => value + 0).join())
    if (new Set(keys).size < 3) continue
    keys.forEach((from, at) => {
      const to = keys[(at + 1) % 3]
      const side = from < to ? `${from}|${to}` : `${to}|${from}`
      sides.set(side, [...(sides.get(side) ?? []), from < to ? 1 : -1])
    })
  }
  return [...sides.values()].filter((walks) => walks.length !== 2 || walks[0] + walks[1] !== 0).length
}

/** @param {Point[][]} faces */
const solidOf = (faces) => geometries.geom3.create(faces.map((vertices) => geometries.poly3.create(vertices)))
const volumeOf = (/** @type {Geom3} */ solid) => measurements.measureVolume(solid)
/** @param {Geom3} solid */
const cornersOf = (solid) => geometries.geom3.toPolygons(solid).map(({ vertices }) => vertices.map((vertex) => vertex.join()).join(' '))

/**
 * A 100 mm cube (so the snap is 1 µm) whose top holds a needle 0.444 mm long and about a micron wide, in the
 * middle of the faces round it. As on the task's wing, the snap puts corners `a` and `b` one step either side
 * of the long side, so the outline crosses itself and its two halves cancel: 444 less 444.
 *
 * @param {{ aUm?: number, bUm?: number }} [options] How far `a` and `b` are off the long side, µm.
 */
function needleCube({ aUm = 0.6, bUm = -0.9 } = {}) {
  /** @type {Point[]} */
  const ring = [[0, 0, 100], [100, 0, 100], [100, 100, 100], [0, 100, 100]]
  const [s0, s1, s2, s3] = ring
  /** @param {number} xUm @param {number} yUm @returns {Point} */
  const at = (xUm, yUm) => [50 + xUm / 1000, 50 + yUm / 1000, 100]
  const [c, d, a, b] = [at(0, 0), at(444, 0.1), at(307, aUm), at(137, bUm)]
  const needle = [a, b, c, d]
  const low = ring.map(([x, y]) => /** @type {Point} */ ([x, y, 0]))
  const solid = solidOf([
    needle,
    [s0, s1, d, c],
    [s1, s2, d],
    [s2, s3, c, b, a, d],
    [s3, s0, c],
    low.slice().reverse(),
    ...ring.map((from, index) => [low[index], low[(index + 1) % 4], ring[(index + 1) % 4], from]),
  ])
  return { solid, needle }
}

/** The snap of the wedge below, and of case 455 of TODO/core-209, whose wall this is. */
const WALL_GRID = 0.00016661649566316401

/**
 * A three-sided prism whose long wall has five more corners along its top edge, all of them exactly on it in
 * whole snap steps. The turn at each is a rounding error, which the serializer still scales to a full normal.
 */
function straightWallPrism() {
  const run = [[-19763, -49471], [-45688, -23546], [-46261, -22973], [-47054, -22180], [-48062, -21172], [-49273, -19961], [-49471, -19763]]
  /** @param {number[]} point @param {number} z @returns {Point} */
  const at = ([x, y], z) => [x * WALL_GRID, y * WALL_GRID, z * WALL_GRID]
  const [low, high] = [-60018, 12004]
  const [first, last, far] = [run[0], run[6], [64518, 64518]]
  /** @param {number[]} from @param {number[]} to */
  const side = (from, to) => [at(from, low), at(to, low), at(to, high), at(from, high)]
  const wall = [at(first, low), ...run.map((point) => at(point, high)), at(last, low)]
  const solid = solidOf([wall, [far, ...run.slice().reverse()].map((point) => at(point, high)), [at(first, low), at(last, low), at(far, low)], side(far, last), side(first, far)])
  return { solid, wall }
}

describe('openEdgesOf reads what the file leaves out (TODO/core-207)', () => {
  it('a needle in a flat face whose snapped outline crosses itself', () => {
    const { solid } = needleCube()
    expect(measurements.measureEpsilon(solid)).toBeCloseTo(1e-3, 12)
    expect(openUnrepaired(solid)).toBe(4)
    expect(openEdgesOf(solid).openEdges).toBe(4)
    expect(openEdgesOf(solid).where).toHaveLength(4)
    openEdgesOf(solid).where.forEach((point) => expect(Math.hypot(point[0] - 50, point[1] - 50, point[2] - 100)).toBeLessThan(0.5))
  })

  it('a whole wall with corners exactly along one edge', () => {
    const { solid, wall } = straightWallPrism()
    expect(measurements.measureEpsilon(solid)).toBe(WALL_GRID)
    // It is 7 mm by 12 mm.
    expect(geometries.poly3.measureArea(geometries.poly3.create(wall))).toBeLessThan(1e-9)
    expect(openUnrepaired(solid)).toBe(9)
    expect(openEdgesOf(solid).openEdges).toBe(9)
  })

  it('no false alarm: a needle the snap closes to a line, or leaves whole, still reads 0', () => {
    for (const heights of [{ aUm: 0.3, bUm: -0.3 }, { aUm: 0.2, bUm: 0.4 }, { aUm: 2.6, bUm: 2.6 }, { aUm: 40, bUm: 30 }]) {
      const { solid } = needleCube(heights)
      expect(openUnrepaired(solid), JSON.stringify(heights)).toBe(0)
      expect(openEdgesOf(solid).openEdges, JSON.stringify(heights)).toBe(0)
      expect(openInStl(solid), JSON.stringify(heights)).toBe(0)
      expect(openEdgesOf(makeWatertight(solid)).openEdges, JSON.stringify(heights)).toBe(0)
    }
  })

  it('no false alarm: two corners of one face in one snap cell', () => {
    // `b` is 0.3 µm from `c`: one corner in the file.
    /** @type {Point[]} */
    const [a, b, c, d] = [[0, 0, 100], [100, 0, 100], [100, 0.0003, 100], [0, 100, 100]]
    const low = [a, b, c, d].map(([x, y]) => /** @type {Point} */ ([x, y, 0]))
    const solid = solidOf([[a, b, c, d], low.slice().reverse(), ...[a, b, c, d].map((from, at) => [low[at], low[(at + 1) % 4], [a, b, c, d][(at + 1) % 4], from])])
    expect(openUnrepaired(solid)).toBe(0)
    expect(openEdgesOf(solid).openEdges).toBe(0)
    expect(openInStl(solid)).toBe(0)
  })

  it('still reads a corner on a neighbour\'s side as open before the repair', () => {
    const { solid } = needleCube({ aUm: 0, bUm: 0 })
    const polygons = geometries.geom3.toPolygons(solid).slice(1)
    // Without the needle, whose corners the snap puts on its long side, the serializer closes the gap itself.
    const raw = geometries.geom3.create(polygons)
    expect(openEdgesOf(raw).openEdges).toBeGreaterThan(0)
  })
})

describe('makeWatertight writes the faces the serializer would leave out (TODO/core-207)', () => {
  it.each([
    ['the needle', () => needleCube().solid],
    ['the wall', () => straightWallPrism().solid],
  ])('%s, moving no corner', (_, make) => {
    const solid = make()
    const repaired = makeWatertight(solid)
    expect(openInStl(solid)).toBe(0)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(measurements.measureBoundingBox(repaired)).toEqual(measurements.measureBoundingBox(solid))
    // The needle, bent over itself, is 7e-7 mm²: under a thousandth of a mm³ at 100 mm.
    expect(Math.abs(volumeOf(repaired) - volumeOf(solid))).toBeLessThan(1e-3)
    // Every other face is the same, corner for corner, and every corner is one the solid had.
    const before = cornersOf(solid)
    const after = cornersOf(repaired)
    expect(before.filter((face) => !after.includes(face))).toHaveLength(1)
    const known = new Set(before.flatMap((face) => face.split(' ')))
    expect(after.flatMap((face) => face.split(' ')).every((corner) => known.has(corner))).toBe(true)
  })

  it('cuts the crossed needle along a diagonal the surface does not have, and leaves it if there is none', () => {
    const { needle } = needleCube()
    const free = { polygons: [{ vertices: needle }], ids: [[0, 1, 2, 3]] }
    expect(splitVanishingFaces(free.polygons, free.ids, 5, 1e-3)).toBe(1)
    expect(free.ids).toEqual([[0, 1, 2], [0, 2, 3]])
    /** @type {Point} */
    const under = [50, 50, 90]
    /** @param {number} from @param {number} to */
    const wing = (from, to) => ({ vertices: [needle[from], needle[to], under] })
    const one = { polygons: [{ vertices: needle }, wing(0, 2)], ids: [[0, 1, 2, 3], [0, 2, 4]] }
    expect(splitVanishingFaces(one.polygons, one.ids, 5, 1e-3)).toBe(1)
    expect(one.ids).toEqual([[1, 2, 3], [0, 2, 4], [1, 3, 0]])
    const both = { polygons: [{ vertices: needle }, wing(0, 2), wing(1, 3)], ids: [[0, 1, 2, 3], [0, 2, 4], [1, 3, 4]] }
    expect(splitVanishingFaces(both.polygons, both.ids, 5, 1e-3)).toBe(0)
    expect(both.ids).toEqual([[0, 1, 2, 3], [0, 2, 4], [1, 3, 4]])
  })

  it('case 455 of TODO/core-209: a union whose STL lost a 7 by 12 mm wall', () => {
    /** @param {Geom3} solid @param {Point} at @param {Point} turn */
    const placed = (solid, at, turn) => transforms.translate(at, transforms.rotate(turn, solid))
    const solid = booleans.union(
      primitives.cylinder({ radius: 4, height: 15, segments: 64 }),
      placed(primitives.sphere({ radius: 4, segments: 64 }), [4, 4, -1], [0.01289728461434007, 0, 0]),
      placed(primitives.cuboid({ size: [5, 7, 12] }), [-4, -4, -4], [0, 0, (3 * Math.PI) / 12]),
      placed(primitives.cuboid({ size: [6, 4, 6] }), [4, 4, -4], [0.004215337123822112, 0.0018352974820115126, (2 * Math.PI) / 12])
    )
    const repaired = makeWatertight(solid)
    expect(openInStl(solid)).toBe(0)
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    // 1.05e-6 apart, all but 1e-7 of it from the repair's earlier passes.
    expect(volumeOf(repaired) / volumeOf(solid)).toBeCloseTo(1, 5)
  })

  it('leaves a plain solid as it was', () => {
    const box = /** @type {Geom3} */ (evaluateOp('primitive.cuboid', { size: [20, 10, 5] }))
    expect(makeWatertight(box)).toBe(box)
    expect(openEdgesOf(box).openEdges).toBe(0)
  })
})

