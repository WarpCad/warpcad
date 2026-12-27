// SPDX-License-Identifier: AGPL-3.0-or-later
// The sweep that merges the fragments of a flat face (TODO/core-177): it keeps all of the face,
// and every corner of its outline, where `@jscad/modeling`'s own lost some of each. Everywhere else it
// must give what JSCAD's gives, number for number.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { intersect, retessellate, subtract, union } from './retessellate.js'

const { booleans, geometries, modifiers, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number]} Point2 */

/** Flat fragments at a height, each counter-clockwise from above. @param {Point2[][]} faces @param {number} z @param {boolean} down */
const flat = (faces, z = 0, down = false) =>
  geometries.geom3.create(
    faces.map((face) => geometries.poly3.create((down ? [...face].reverse() : face).map(([x, y]) => /** @type {[number, number, number]} */ ([x, y, z]))))
  )

/** @param {Geom3} solid */
const loops = (solid) => geometries.geom3.toPolygons(solid).map(({ vertices }) => vertices.map((vertex) => Array.from(vertex)))

/** Signed area seen from above. @param {Geom3} solid */
const area = (solid) =>
  loops(solid).reduce(
    (sum, loop) => sum + loop.reduce((own, [x, y], at) => own + (x * loop[(at + 1) % loop.length][1] - loop[(at + 1) % loop.length][0] * y) / 2, 0),
    0
  )

/** @param {Geom3} solid @param {Point2} corner */
const has = (solid, [x, y]) => loops(solid).some((loop) => loop.some((vertex) => Math.hypot(vertex[0] - x, vertex[1] - y) < 1e-9))

// A second face, far off, because a face with nothing to merge with is not swept at all.
/** @type {Point2[]} */
const APART = [[100, 0], [101, 0], [101, 1], [100, 1]]

/** The same face four ways up: every side of it gets to be the sweep's left and right. @param {Point2[]} face */
const allRound = (face) =>
  [0, 1, 2, 3].flatMap((quarter) =>
    [false, true].map((down) => {
      /** @param {Point2} point @returns {Point2} */
      const turn = ([x, y]) => (quarter === 0 ? [x, y] : quarter === 1 ? [-y, x] : quarter === 2 ? [-x, -y] : [y, -x])
      return { quarter, down, turned: face.map(turn) }
    })
  )

describe('retessellate keeps the whole of a flat face', () => {
  // Three corners of one side within 2 µm of one height; the sweep took one step of the two and then
  // never moved again, so the side ran straight up from there.
  /** @type {Point2[]} */
  const crowded = [[0, 0], [4, 0], [4.5, 5], [4.50005, 5.0000004], [4.5001, 5.0000008], [6, 10], [0, 10]]
  // The bend at (5, 0.001) is 0.02 degrees: a micrometre deep, and on a nearly level side.
  /** @type {Point2[]} */
  const bent = [[0, 0], [5, 0.001], [10, 0.004], [10, 6], [0, 6]]

  it.each(allRound(crowded))('three corners at one height, turned $quarter quarters, facing down: $down', ({ turned, down }) => {
    const faces = flat([turned, APART], 3, down)
    expect(area(retessellate(faces))).toBeCloseTo(area(faces), 4)
  })

  it.each(allRound(bent))('a corner on a nearly level side, turned $quarter quarters, facing down: $down', ({ turned, down }) => {
    const faces = flat([turned, APART], 3, down)
    const merged = retessellate(faces)
    expect(area(merged)).toBeCloseTo(area(faces), 9)
    for (const corner of turned) expect(has(merged, corner)).toBe(true)
  })

  it('a hollow bend on a nearly level side is kept as two convex faces', () => {
    /** @type {Point2[]} */
    const left = [[0, 0], [5, 0.003], [5, 6], [0, 6]]
    /** @type {Point2[]} */
    const right = [[5, 0.003], [10, 0.004], [10, 6], [5, 6]]
    for (const down of [false, true]) {
      const faces = flat([left, right], 0, down)
      const merged = retessellate(faces)
      expect(area(merged)).toBeCloseTo(area(faces), 9)
      expect(has(merged, [5, 0.003])).toBe(true)
      expect(geometries.geom3.toPolygons(merged).every((polygon) => geometries.poly3.isConvex(polygon))).toBe(true)
    }
  })

  it('a gentle curve cut into many fragments keeps its corners', () => {
    // Bends of 0.01 degrees, each too small to see alone, 0.55 mm deep together.
    /** @type {Point2[]} */
    const arc = Array.from({ length: 41 }, (_, at) => [at - 20, ((at - 20) ** 2 * Math.PI) / 36000])
    const faces = flat(arc.slice(1).map((point, at) => [arc[at], point, [point[0], 5], [arc[at][0], 5]]))
    const merged = retessellate(faces)
    expect(area(merged)).toBeCloseTo(area(faces), 6)
    for (const corner of arc) expect(has(merged, corner)).toBe(true)
  })

  it('a sliver thinner than the kernel resolves is left out, not written as a face without corners', () => {
    const faces = flat([[[0, 0], [5e-6, 0], [5e-6, 3], [0, 3]], /** @type {Point2[]} */ (APART)])
    expect(loops(retessellate(faces)).map((loop) => loop.length)).toEqual([4])
  })

  it('a straight side is still joined up, and a face with no height is still left out', () => {
    const strips = flat([[[0, 0], [2, 0], [2, 1], [0, 1]], [[0, 1], [2, 1], [2, 2], [0, 2]]])
    strips.polygons.push(geometries.poly3.fromPointsAndPlane([[5, 0, 0], [6, 0, 0], [7, 0, 0]], [0, 0, 1, 0]))
    expect(loops(retessellate(strips))).toHaveLength(1)
    expect(loops(retessellate(strips))[0]).toHaveLength(4)
    expect(loops(retessellate(geometries.geom3.create([])))).toEqual([])
  })
})

describe('the booleans are JSCAD’s wherever its sweep loses nothing', () => {
  const box = primitives.cuboid({ size: [20, 20, 20] })
  const rod = transforms.rotate([0.3, 0.2, 0.1], primitives.cylinder({ radius: 6, height: 40, segments: 32 }))
  const ball = primitives.sphere({ radius: 11, segments: 24, center: [6, 5, 4] })

  it.each([
    ['a box and a turned rod', [box, rod]],
    ['a box and a ball', [box, ball]],
    ['three solids', [box, rod, ball]],
    ['two boxes that share a face', [box, transforms.translate([20, 0, 0], box)]],
    ['two that do not touch', [box, transforms.translate([50, 0, 0], box)]],
    ['one alone', [box]],
  ])('%s', (_label, solids) => {
    const list = /** @type {[Geom3, ...Geom3[]]} */ (solids)
    expect(loops(union(...list))).toEqual(loops(booleans.union(...list)))
    expect(loops(subtract(...list))).toEqual(loops(booleans.subtract(...list)))
    expect(loops(intersect(...list))).toEqual(loops(booleans.intersect(...list)))
    expect(loops(retessellate(list[0]))).toEqual(loops(modifiers.retessellate(list[0])))
  })
})
