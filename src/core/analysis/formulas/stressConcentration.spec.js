// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { holeInTensionKt, shoulderFilletBendingKt } from './stressConcentration.js'

/**
 * Stress concentration factors from published chart fits (`TODO/FIND-core-137`): a filleted
 * shoulder in a flat bar under bending, and a central hole in a plate under tension. Both fits are
 * Pilkey, *Formulas for Stress, Strain, and Structural Matrices*, 2nd ed. (Wiley, 2005), from
 * Peterson's charts. Outside a chart's range the input is clamped to the edge and flagged.
 *
 * Tolerance: 0.1 % of the fit evaluated by hand (`toBeCloseTo(1, 3)` on the ratio), and the
 * chart's own reading to two figures.
 */

/**
 * @param {number} actual
 * @param {number} expected
 */
function within0p1(actual, expected) {
  expect(Number.isFinite(actual)).toBe(true)
  expect(actual / expected).toBeCloseTo(1, 3)
}

/**
 * @param {unknown} value
 * @param {string} [path]
 */
function expectAllFinite(value, path = 'result') {
  if (typeof value === 'number') expect(Number.isFinite(value), `${path} is ${value}`).toBe(true)
  else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) expectAllFinite(inner, `${path}.${key}`)
  }
}

/** @param {unknown} result */
function expectRefusal(result) {
  const r = /** @type {{ ok: boolean, reason?: string }} */ (result)
  expect(r.ok).toBe(false)
  expect(typeof r.reason).toBe('string')
  expectAllFinite(result)
}

/**
 * The bending fit typed out again from the source, for 0.1 ≤ h/r ≤ 2, as the hand calculation.
 *
 * @param {number} hr h/r
 * @param {number} x 2h/D
 */
function bendingFitLow(hr, x) {
  const s = Math.sqrt(hr)
  const c1 = 1.006 + 0.967 * s + 0.013 * hr
  const c2 = -0.27 - 2.372 * s + 0.708 * hr
  const c3 = 0.662 + 1.157 * s - 0.908 * hr
  const c4 = -0.405 + 0.249 * s - 0.2 * hr
  return c1 + c2 * x + c3 * x ** 2 + c4 * x ** 3
}

/**
 * The same, for 2 ≤ h/r ≤ 20.
 *
 * @param {number} hr
 * @param {number} x
 */
function bendingFitHigh(hr, x) {
  const s = Math.sqrt(hr)
  const c1 = 1.058 + 1.002 * s - 0.038 * hr
  const c2 = -3.652 + 1.639 * s - 0.436 * hr
  const c3 = 6.17 - 5.687 * s + 1.175 * hr
  const c4 = -2.558 + 3.046 * s - 0.701 * hr
  return c1 + c2 * x + c3 * x ** 2 + c4 * x ** 3
}

describe('filleted shoulder in a flat bar, bending', () => {
  it('D/d = 1.25 and r/d = 0.125 reads about 1.63, as Peterson’s chart does', () => {
    // d = 8, D = 10: h = 1, r = 1, h/r = 1, 2h/D = 0.2.
    const r = shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 1 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.kt, bendingFitLow(1, 0.2))
    expect(r.result.kt).toBeCloseTo(1.63, 2)
    within0p1(/** @type {number} */ (r.result.hOverR), 1)
    within0p1(r.result.twoHOverD, 0.2)
    expect(r.validity.inRange).toBe(true)
  })

  it('a sharp step (h/r = 10) uses the upper fit', () => {
    // d = 20, D = 30: h = 5, r = 0.5, h/r = 10, 2h/D = 1/3.
    const r = shoulderFilletBendingKt({ largeDepthMm: 30, smallDepthMm: 20, filletRadiusMm: 0.5 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.kt, bendingFitHigh(10, 1 / 3))
    expect(r.result.kt).toBeCloseTo(2.9, 1)
  })

  it('the two fits meet at h/r = 2 within 1 %', () => {
    expect(Math.abs(bendingFitLow(2, 0.2) / bendingFitHigh(2, 0.2) - 1)).toBeLessThan(0.01)
    const r = shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 0.5 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(/** @type {number} */ (r.result.hOverR), 2)
    expect(r.result.kt).toBeCloseTo(bendingFitHigh(2, 0.2), 2)
  })

  it('multiplies a nominal stress (6·M / (t·d²) on the smaller depth) into a peak', () => {
    const r = shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 1, nominalStressMPa: 6.2 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(/** @type {number} */ (r.result.peakStressMPa), 6.2 * bendingFitLow(1, 0.2))
    expect(r.inputs.nominalStressMPa).toEqual({ value: 6.2, unit: 'MPa' })
    expect(r.equation).toMatch(/6·M/)
  })

  it('cites its source', () => {
    const r = shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 1 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.source).toMatch(/Pilkey/)
    expect(r.source).toMatch(/Peterson/)
  })

  it('a sharp corner (r = 0) is clamped to h/r = 20 and flagged as a lower bound', () => {
    const r = shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 0 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.validity.inRange).toBe(false)
    expect(r.result.hOverRUsed).toBe(20)
    within0p1(r.result.kt, bendingFitHigh(20, 0.2))
    expect(r.validity.flags.join(' ')).toMatch(/sharp|lower bound|higher/i)
    expectAllFinite(r)
  })

  it('a very generous fillet (h/r under 0.1) is clamped to 0.1 and flagged', () => {
    const r = shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: 20 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.validity.inRange).toBe(false)
    expect(r.result.hOverRUsed).toBe(0.1)
    within0p1(r.result.kt, bendingFitLow(0.1, 0.2))
    expect(r.validity.flags.join(' ')).toMatch(/0\.1/)
  })

  it('refuses a step that is not a step, a zero depth and a negative radius', () => {
    expectRefusal(shoulderFilletBendingKt({ largeDepthMm: 8, smallDepthMm: 8, filletRadiusMm: 1 }))
    expectRefusal(shoulderFilletBendingKt({ largeDepthMm: 8, smallDepthMm: 10, filletRadiusMm: 1 }))
    expectRefusal(shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 0, filletRadiusMm: 1 }))
    expectRefusal(shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: -1 }))
    expectRefusal(shoulderFilletBendingKt({ largeDepthMm: 10, smallDepthMm: 8, filletRadiusMm: Number.NaN }))
  })
})

describe('central hole in a plate, tension', () => {
  /** @param {number} x d/W */
  const fit = (x) => 3 - 3.14 * x + 3.667 * x ** 2 - 1.527 * x ** 3

  it('a small hole tends to the infinite plate’s 3; d/W = 0.5 reads 2.16 (Howland)', () => {
    const small = holeInTensionKt({ plateWidthMm: 1000, holeDiameterMm: 1 })
    if (!small.ok) throw new Error(small.reason)
    expect(small.result.kt).toBeCloseTo(3, 2)
    const half = holeInTensionKt({ plateWidthMm: 20, holeDiameterMm: 10 })
    if (!half.ok) throw new Error(half.reason)
    within0p1(half.result.kt, fit(0.5))
    expect(half.result.kt).toBeCloseTo(2.16, 2)
  })

  it('reads the net-section nominal stress P / ((W − d)·t) and the peak', () => {
    const r = holeInTensionKt({ plateWidthMm: 30, holeDiameterMm: 6, loadN: 600, thicknessMm: 4 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(/** @type {number} */ (r.result.nominalStressMPa), 600 / ((30 - 6) * 4))
    within0p1(/** @type {number} */ (r.result.peakStressMPa), fit(0.2) * (600 / ((30 - 6) * 4)))
    expect(r.equation).toMatch(/W − d/)
    expect(r.source).toMatch(/Pilkey/)
  })

  it('refuses a hole as wide as the plate, a zero hole, and a load with no thickness', () => {
    expectRefusal(holeInTensionKt({ plateWidthMm: 10, holeDiameterMm: 10 }))
    expectRefusal(holeInTensionKt({ plateWidthMm: 10, holeDiameterMm: 12 }))
    expectRefusal(holeInTensionKt({ plateWidthMm: 10, holeDiameterMm: 0 }))
    expectRefusal(holeInTensionKt({ plateWidthMm: 0, holeDiameterMm: 2 }))
    expectRefusal(holeInTensionKt({ plateWidthMm: 30, holeDiameterMm: 6, loadN: 600 }))
  })
})
