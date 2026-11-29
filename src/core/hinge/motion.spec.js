// SPDX-License-Identifier: AGPL-3.0-or-later
// The bare hinge's range of motion (TODO/core-095), checked against the two closed forms a flat
// leaf has: centred leaves meet when the corner of their overlap leaves the keep-out disc, and
// tangent leaves fold flat and on until the far edge of B touches A.
import { describe, expect, it } from 'vitest'

import { hingeDimensions } from './dimensions.js'
import { LIMIT_TOLERANCE_DEG, collidesAt, rangeOfMotion, rotateSection } from './motion.js'

/** @param {number} degrees */
const rad = (degrees) => (degrees * Math.PI) / 180
/** @param {number} radians */
const deg = (radians) => (radians * 180) / Math.PI

describe('rotateSection', () => {
  it('turns +Y toward +Z for a positive angle, as transform.rotate [deg, 0, 0] does', () => {
    const [y, z] = rotateSection([1, 0], 90)
    expect(y).toBeCloseTo(0, 9)
    expect(z).toBeCloseTo(1, 9)
  })
})

describe('collidesAt', () => {
  const a = [{ yMinMm: -10, yMaxMm: 0, zMinMm: -1, zMaxMm: 1 }]
  const b = [{ yMinMm: 0, yMaxMm: 10, zMinMm: -1, zMaxMm: 1 }]
  it('a touch along an edge is not a collision', () => {
    expect(collidesAt(a, b, 2, 0)).toBe(false)
  })
  it('an overlap inside the disc is not a collision; one reaching outside it is', () => {
    expect(collidesAt(a, b, 2, 170)).toBe(true)
    expect(collidesAt(a, b, 50, 170)).toBe(false)
  })
})

describe('rangeOfMotion', () => {
  it('centred leaves: ±(180° − 2·asin(t/2 ÷ r)), r the keep-out’s inradius', () => {
    const d = hingeDimensions('hinge.butt', { leafAlign: 'centred' })
    const r = d.keepOutRadiusMm * Math.cos(Math.PI / d.segments)
    const limit = 180 - 2 * deg(Math.asin(1 / r))
    expect(d.range.maxDeg).toBeCloseTo(limit, 1)
    expect(d.range.minDeg).toBeCloseTo(-limit, 1)
    expect(d.range.maxDeg).toBeLessThanOrEqual(limit)
  })

  it('tangent leaves fold flat and on to 180° + 2·atan((R − t) ÷ W)', () => {
    const d = hingeDimensions('hinge.butt', {})
    const limit = 180 + 2 * deg(Math.atan((4 - 2) / 15))
    expect(d.range.maxDeg).toBeCloseTo(limit, 1)
    expect(d.range.maxDeg).toBeLessThanOrEqual(limit)
    expect(d.range.minDeg).toBeLessThan(0)
    expect(d.range.minDeg).toBeGreaterThan(-90)
  })

  it('each stated limit clears, and a little past it collides', () => {
    const d = hingeDimensions('hinge.butt', {})
    const sideA = [{ yMinMm: -15, yMaxMm: 0, zMinMm: -4, zMaxMm: -2 }]
    const sideB = [{ yMinMm: 0, yMaxMm: 15, zMinMm: -4, zMaxMm: -2 }]
    const r = Math.max(4, d.keepOutRadiusMm * Math.cos(Math.PI / d.segments))
    for (const limit of [d.range.maxDeg, d.range.minDeg]) {
      expect(collidesAt(sideA, sideB, r, limit)).toBe(false)
      expect(collidesAt(sideA, sideB, r, limit + Math.sign(limit) * 5 * LIMIT_TOLERANCE_DEG)).toBe(true)
    }
  })

  it('a clevis with no base plate turns all the way round', () => {
    expect(hingeDimensions('hinge.clevis', { clevisBase: 'none' }).range).toEqual({ minDeg: -180, maxDeg: 180, full: true })
  })

  it('a clevis with a plate stops where the tang’s corner meets it', () => {
    const d = hingeDimensions('hinge.clevis', {})
    const lug = /** @type {NonNullable<typeof d.lug>} */ (d.lug)
    // The tang's far corner (lugLength, ±R) reaches the plate's face at y = −lugLength.
    const corner = Math.hypot(lug.lengthMm, d.knuckleRadiusMm)
    const limit = 180 - deg(Math.acos(lug.lengthMm / corner)) - deg(Math.atan2(d.knuckleRadiusMm, lug.lengthMm))
    expect(d.range.maxDeg).toBeCloseTo(limit, 1)
    expect(d.range.minDeg).toBeCloseTo(-limit, 1)
  })

  it('refuses two sides that overlap at rest', () => {
    const rect = { yMinMm: -5, yMaxMm: 5, zMinMm: -1, zMaxMm: 1 }
    expect(() => rangeOfMotion({ sideA: [rect], sideB: [rect], keepOutRadiusMm: 1 })).toThrow(/overlap at 0°/)
    expect(rad(180)).toBeCloseTo(Math.PI, 9)
  })
})
