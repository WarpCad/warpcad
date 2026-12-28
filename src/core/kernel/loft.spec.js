// SPDX-License-Identifier: AGPL-3.0-or-later
// Loft walls (TODO/core-171): flat ones exactly as `extrudeFromSlices` makes them, warped ones
// on the smooth surface.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'
import { loftRings } from '../../sketch/resample.js'
import { FLAT_WALL_RATIO, buildLoft } from './loft.js'

const { extrusions, geometries, measurements } = modeling

/** @typedef {import('../../sketch/resample.js').LoftRing} LoftRing */
/** @typedef {[number, number][]} Ring */

/** @param {number} zMm @param {Ring} pointsMm @returns {LoftRing} */
const at = (zMm, pointsMm) => ({ zMm, pointsMm })
/** @param {number} width @param {number} height @returns {Ring} */
const block = (width, height) => [[width / 2, height / 2], [-width / 2, height / 2], [-width / 2, -height / 2], [width / 2, -height / 2]]
/** @param {number} radius @param {number} count @param {number} [turnDeg] @returns {Ring} */
const circle = (radius, count, turnDeg = 0) =>
  Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / count + (turnDeg * Math.PI) / 180
    return [radius * Math.cos(angle), radius * Math.sin(angle)]
  })
/** What the Loft was built with before. @param {LoftRing[]} rings */
const kernelLoft = (rings) => {
  const sections = rings.map((ring) => extrusions.slice.fromPoints(ring.pointsMm.map(([x, y]) => [x, y, ring.zMm])))
  return extrusions.extrudeFromSlices(
    { numberOfSlices: sections.length, capStart: true, capEnd: true, callback: (_t, index) => sections[index] },
    sections[0]
  )
}
/** @param {any} solid */
const vertices = (solid) => geometries.geom3.toPolygons(solid).map((polygon) => polygon.vertices.map((vertex) => Array.from(vertex)))

describe('buildLoft', () => {
  it.each([
    ['a block with leaning sides', [at(0, block(20, 10)), at(6, block(16, 6))]],
    ['three slices', [at(0, block(20, 10)), at(6, block(16, 6)), at(12, block(10, 20))]],
    ['a cone', [at(0, circle(15, 64)), at(20, circle(8, 64))]],
    ['a leaning tube', [at(0, circle(15, 64)), at(20, circle(8, 64).map(([x, y]) => [x + 30, y]))]],
    // The cut corner's upper edge has no length: its wall is one triangle.
    ['a cut corner narrowing to a sharp one', [at(0, [[10, 2], [7, 5], [-10, 5], [-10, -5], [10, -5]]), at(6, [[8, 3], [8, 3], [-8, 3], [-8, -3], [8, -3]])]],
  ])('%s has flat walls: the same polygons as extrudeFromSlices, in the same order', (_label, rings) => {
    const list = /** @type {LoftRing[]} */ (rings)
    expect(vertices(buildLoft(list))).toEqual(vertices(kernelLoft(list)))
  })

  it('is closed where one pair is joined on its corners and the next on every point (TODO/core-195)', () => {
    /** @type {Ring[]} */
    const outlines = [
      [[-10, -5], [0, -5], [10, -5], [10, 5], [-10, 5]],
      [[-8, -3], [8, -3], [8, 3], [0, 3], [-8, 3]],
      [[-6, -2.5], [6, -2.5], [6, 2.5], [0, 5.5], [-6, 2.5]],
    ]
    const solid = buildLoft(loftRings(outlines.map((pointsMm, index) => at(6 * index, pointsMm)), 0))
    expect(() => geometries.geom3.validate(solid)).not.toThrow()
    // 872 without the points on the sides, and 524 up to the house.
    expect(measurements.measureVolume(solid)).toBeCloseTo(1396, 6)
  })

  it('leaves a wall alone up to the flat limit and divides it just past it, at any size', () => {
    // A square's upper outline turned a little: the stray of each wall's two triangles is close
    // to a quarter of the side times the turn.
    for (const sizeMm of [0.5, 20, 4000]) {
      const strayRatio = (/** @type {number} */ rad) => (sizeMm * rad) / 4 / (4 * sizeMm)
      const limitRad = FLAT_WALL_RATIO / strayRatio(1)
      const polygonsAt = (/** @type {number} */ rad) =>
        vertices(buildLoft([at(0, block(sizeMm, sizeMm)), at(sizeMm, circle(sizeMm / Math.SQRT2, 4, 45 + (rad * 180) / Math.PI))])).length
      expect(polygonsAt(limitRad * 0.98)).toBe(12)
      expect(polygonsAt(limitRad * 1.02)).toBe(20)
    }
  })

  it('at most doubles the walls, and leaves the caps alone', () => {
    const rings = [at(0, circle(15, 64)), at(20, circle(15, 64, 20)), at(40, circle(15, 64, 40))]
    expect(vertices(kernelLoft(rings))).toHaveLength(4 * 64 + 2 * 62)
    expect(vertices(buildLoft(rings))).toHaveLength(8 * 64 + 2 * 62)
  })

  it('adds one corner per warped wall, on the middle of the smooth one', () => {
    // Rectangle to rhombus.
    const lower = block(20, 10)
    /** @type {Ring} */
    const upper = [[0, 5], [-10, 0], [0, -5], [10, 0]]
    const added = vertices(buildLoft([at(0, lower), at(6, upper)]))
      .flat()
      .filter((vertex) => vertex[2] === 3)
    const middles = lower.map((point, index) => {
      const next = (index + 1) % 4
      return [0, 1].map((axis) => (point[axis] + lower[next][axis] + upper[index][axis] + upper[next][axis]) / 4)
    })
    expect(new Set(added.map(String)).size).toBe(4)
    for (const [x, y] of middles) expect(added.some((vertex) => vertex[0] === x && vertex[1] === y)).toBe(true)
  })

  it('a turned-over edge, whose wall is a flat bow-tie, adds no point and no NaN', () => {
    const solid = buildLoft([at(0, block(20, 10)), at(6, block(-20, -10))])
    for (const value of vertices(solid).flat(2)) expect(Number.isFinite(value)).toBe(true)
    expect(Number.isFinite(measurements.measureVolume(solid))).toBe(true)
  })
})
