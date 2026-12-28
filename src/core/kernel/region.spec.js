// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { coveredOutlines } from './region.js'

/** @typedef {[number, number]} Point */

const GRID = 1e-4

/** @param {Point[]} ring @returns {[Point, Point][]} */
const sidesOf = (ring) => ring.map((from, at) => [from, ring[(at + 1) % ring.length]])
/** @param {number} x @param {number} y @param {number} [width] @param {number} [depth] @returns {Point[]} */
const box = (x, y, width = 10, depth = width) => [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]]
/** @param {Point[]} ring Signed: positive counter-clockwise. */
const areaOf = (ring) => ring.reduce((sum, [x, y], at) => sum + x * ring[(at + 1) % ring.length][1] - ring[(at + 1) % ring.length][0] * y, 0) / 2
/** @param {Point[][]} rings Smallest first. */
const areas = (rings) => rings.map(areaOf).sort((a, b) => a - b)

describe('coveredOutlines (TODO/core-213)', () => {
  it('gives a plain outline back corner for corner, counter-clockwise either way in', () => {
    const ring = box(0.123456789, 0.1)
    for (const given of [ring, [...ring].reverse()]) {
      const [found, ...others] = coveredOutlines([sidesOf(given)], GRID)
      expect(others).toEqual([])
      expect(areaOf(found)).toBeCloseTo(100, 9)
      expect(found.map(String).sort()).toEqual(ring.map(String).sort())
    }
  })

  it('joins shapes that overlap, share a side or lie on each other', () => {
    expect(areas(coveredOutlines([sidesOf(box(0, 0)), sidesOf(box(5, 5))], GRID))).toEqual([expect.closeTo(175, 9)])
    const joined = coveredOutlines([sidesOf(box(0, 0)), sidesOf(box(10, 0))], GRID)
    expect(areas(joined)).toEqual([expect.closeTo(200, 9)])
    expect(joined[0]).toHaveLength(4) // The corners halfway along are gone.
    expect(areas(coveredOutlines([sidesOf(box(0, 0)), sidesOf(box(0, 0).reverse())], GRID))).toEqual([expect.closeTo(100, 9)])
    expect(areas(coveredOutlines([sidesOf(box(0, 0)), sidesOf(box(2, 2, 3))], GRID))).toEqual([expect.closeTo(100, 9)])
  })

  it('keeps a hole within one shape, and fills it where another covers it', () => {
    const ring = [...sidesOf(box(0, 0)), ...sidesOf(box(3, 3, 4).reverse())]
    expect(areas(coveredOutlines([ring], GRID))).toEqual([expect.closeTo(-16, 9), expect.closeTo(100, 9)])
    expect(areas(coveredOutlines([ring, sidesOf(box(3, 3, 2, 4))], GRID))).toEqual([expect.closeTo(-8, 9), expect.closeTo(100, 9)])
  })

  it('is solid where an outline crosses over itself, whichever way each part turns', () => {
    /** @type {Point[]} */
    const bowTie = [[0, 0], [10, 10], [10, 0], [0, 10]]
    const parts = coveredOutlines([sidesOf(bowTie)], GRID)
    // Two triangles of 25 that meet at a point, one cut back there.
    expect(areas(parts)).toEqual([expect.closeTo(25, 1), expect.closeTo(25, 9)])
    /** @type {Point[]} Goes round the middle twice. */
    const twice = [[0, 0], [10, 0], [10, 10], [4, 10], [4, 4], [6, 4], [6, 14], [0, 14]]
    expect(areas(coveredOutlines([sidesOf(twice)], GRID)).at(-1)).toBeGreaterThan(0)
  })

  it('puts a crossing on the lines that cross, not on the grid', () => {
    const slanted = /** @type {Point[]} */ ([[-1, 3.3333333], [11, 3.3333333], [11, 4.7777777], [-1, 4.7777777]])
    const corners = coveredOutlines([sidesOf(box(0, 0)), sidesOf(slanted)], 0.01).flat()
    for (const x of [0, 10]) expect(corners.filter((corner) => Math.abs(corner[0] - x) < 1e-12)).toHaveLength(4)
  })

  it('never leaves two outlines on one corner', () => {
    const touching = coveredOutlines([sidesOf(box(0, 0)), sidesOf(box(10, 10))], GRID)
    expect(touching).toHaveLength(2)
    const corners = touching.flat()
    expect(new Set(corners.map(String)).size).toBe(corners.length)
    expect(corners).toHaveLength(9)
  })

  it('leaves out specks and anything thinner than the snap, but not a small shape on its own', () => {
    expect(coveredOutlines([sidesOf(box(0, 0)), sidesOf(box(20, 0, 0.01))], GRID)).toHaveLength(1)
    expect(coveredOutlines([sidesOf(box(0, 0, 0.01))], 1e-7)).toHaveLength(1)
    expect(coveredOutlines([sidesOf(box(0, 0, 10, GRID / 4))], GRID)).toEqual([])
    expect(coveredOutlines([], GRID)).toEqual([])
    expect(coveredOutlines([sidesOf([[0, 0], [10, 0]])], GRID)).toEqual([])
  })

  it('refuses a grid that is not a positive number', () => {
    for (const grid of [0, -1, NaN]) expect(() => coveredOutlines([sidesOf(box(0, 0))], grid)).toThrow(/grid must be a positive number/)
  })
})
