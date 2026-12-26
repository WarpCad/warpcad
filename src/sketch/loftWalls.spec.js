// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { NARROWEST_WAIST, wallsCross } from './loftWalls.js'

/** @typedef {[number, number][]} Ring */

/** @param {number} w @param {number} h @returns {Ring} */
const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
/** @param {Ring} ring @param {number} deg @param {number} [scale] @param {number} [dx] @returns {Ring} */
const place = (ring, deg, scale = 1, dx = 0) => {
  const r = (deg * Math.PI) / 180
  return ring.map(([x, y]) => [scale * (x * Math.cos(r) - y * Math.sin(r)) + dx, scale * (x * Math.sin(r) + y * Math.cos(r)) - dx])
}
/** @param {number} n @param {number} radius @returns {Ring} */
const regular = (n, radius) =>
  Array.from({ length: n }, (_, index) => [radius * Math.cos((2 * Math.PI * index) / n), radius * Math.sin((2 * Math.PI * index) / n)])

describe('wallsCross (TODO/core-173)', () => {
  it('clean walls do not cross: straight, tapered, turned up to 140°', () => {
    for (const deg of [0, 30, 90, 120, 140]) {
      for (const sign of [1, -1]) expect(wallsCross(rect(20, 10), place(rect(16, 6), sign * deg)), `${sign * deg}°`).toBe(false)
    }
  })

  it('a turn of nearly 180° crosses, and exactly 180° pinches to a point', () => {
    for (const deg of [150, 170, 180, 190, -150]) expect(wallsCross(rect(20, 10), place(rect(16, 6), deg)), `${deg}°`).toBe(true)
    for (const count of [3, 4, 5, 32]) expect(wallsCross(regular(count, 10), place(regular(count, 10), 180)), `${count} points`).toBe(true)
  })

  it('does not depend on size, or on how far the slice is offset', () => {
    for (const [deg, crosses] of /** @type {[number, boolean][]} */ ([[143, false], [147, true]])) {
      for (const scale of [1e-3, 1, 1e3]) {
        for (const dx of [0, 40 * scale, 1e4 * scale]) {
          expect(wallsCross(place(rect(20, 10), 0, scale), place(rect(16, 6), deg, scale, dx)), `${deg}° × ${scale} + ${dx}`).toBe(crosses)
        }
      }
    }
  })

  it('counts a solid pinched to a thread as crossing', () => {
    // Between equal circles turned by an angle, the middle is cos²(angle / 2) of their area.
    const limitDeg = (2 * Math.acos(Math.sqrt(NARROWEST_WAIST)) * 180) / Math.PI
    expect(wallsCross(regular(200, 10), place(regular(200, 10), limitDeg + 0.5))).toBe(true)
    expect(wallsCross(regular(200, 10), place(regular(200, 10), limitDeg - 1))).toBe(false)
  })

  it('takes an edge of no length, coincident rings and an outline narrowing nearly to a point', () => {
    /** @type {Ring} */
    const cut = [[10, 2], [7, 5], [-10, 5], [-10, -5], [10, -5]]
    expect(wallsCross(cut, [[8, 3], [8, 3], [-8, 3], [-8, -3], [8, -3]])).toBe(false)
    expect(wallsCross(rect(20, 10), rect(20, 10))).toBe(false)
    expect(wallsCross(rect(20, 10), rect(0.02, 0.01))).toBe(false)
  })
})
