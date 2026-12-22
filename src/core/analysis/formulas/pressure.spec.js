// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { hoopStress, lameHoopStress, thinWallHoopStress } from './pressure.js'

/**
 * Hoop stress in a pressurised tube (`TODO/FIND-core-137`): thin-wall σ = p·r / t, and Lamé's
 * thick-wall σ = p·(r_o² + r_i²) / (r_o² − r_i²) at the bore when r / t is under 10. These return
 * the stress only; the fixed pressure warning is `ai-078`'s, not this module's.
 *
 * Tolerance: 0.1 % of a hand calculation (`toBeCloseTo(1, 3)` on the ratio).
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

describe('worked example 7: the pressure fitting (docs/decisions/3d-print-analysis.md)', () => {
  // 0.5 MPa inside a 10 mm bore radius, 3 mm wall.
  const input = { pressureMPa: 0.5, innerRadiusMm: 10, wallThicknessMm: 3 }

  it('thin-wall: σ = p·r / t ≈ 1.67 MPa, flagged because r / t is 3.3', () => {
    const r = thinWallHoopStress(input)
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.hoopStressMPa, (0.5 * 10) / 3)
    expect(r.result.hoopStressMPa).toBeCloseTo(1.67, 2)
    expect(r.validity.inRange).toBe(false)
    expect(r.validity.flags.join(' ')).toMatch(/10/)
    expect(r.inputs.pressureMPa).toEqual({ value: 0.5, unit: 'MPa' })
  })

  it('Lamé: σ = p·(r_o² + r_i²) / (r_o² − r_i²) ≈ 1.95 MPa at the bore', () => {
    const r = lameHoopStress(input)
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.hoopStressMPa, (0.5 * (13 ** 2 + 10 ** 2)) / (13 ** 2 - 10 ** 2))
    expect(r.result.hoopStressMPa).toBeCloseTo(1.95, 2)
    expect(r.result.maxStressAt).toMatch(/bore|inner/i)
    expect(r.validity.inRange).toBe(true)
  })

  it('hoopStress picks Lamé below r / t = 10 and reports both', () => {
    const r = hoopStress(input)
    if (!r.ok) throw new Error(r.reason)
    expect(r.formula).toMatch(/Lamé/)
    within0p1(r.result.hoopStressMPa, (0.5 * 269) / 69)
    within0p1(r.result.thinWallHoopStressMPa, 5 / 3)
    within0p1(r.result.radiusToThickness, 10 / 3)
  })

  it('returns the stress only: no pass, no margin, no safety wording', () => {
    const r = hoopStress(input)
    if (!r.ok) throw new Error(r.reason)
    expect(Object.keys(r.result).sort()).toEqual(
      ['hoopStressMPa', 'maxStressAt', 'radiusToThickness', 'thinWallHoopStressMPa'].sort(),
    )
    const words = JSON.stringify({ formula: r.formula, result: r.result, validity: r.validity, source: r.source })
    expect(words).not.toMatch(/\bsafe\b|\bpass(es)?\b|\bOK\b/i)
  })
})

describe('a thin wall uses the thin-wall formula', () => {
  it('r / t = 20: hoopStress picks thin-wall, in range', () => {
    const r = hoopStress({ pressureMPa: 0.2, innerRadiusMm: 40, wallThicknessMm: 2 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.formula).toMatch(/thin/i)
    within0p1(r.result.hoopStressMPa, (0.2 * 40) / 2)
    expect(r.validity.inRange).toBe(true)
  })

  it('thin-wall and Lamé agree within 6 % at r / t = 20 (mean radius vs bore)', () => {
    const input = { pressureMPa: 0.2, innerRadiusMm: 40, wallThicknessMm: 2 }
    const thin = thinWallHoopStress(input)
    const lame = lameHoopStress(input)
    if (!thin.ok || !lame.ok) throw new Error('refused')
    expect(Math.abs(lame.result.hoopStressMPa / thin.result.hoopStressMPa - 1)).toBeLessThan(0.06)
  })
})

describe('degenerate inputs return a reason, never NaN or Infinity', () => {
  it('a wall thicker than the radius is refused by the thin-wall formula; Lamé still answers', () => {
    const input = { pressureMPa: 0.5, innerRadiusMm: 2, wallThicknessMm: 5 }
    const thin = thinWallHoopStress(input)
    expectRefusal(thin)
    expect(/** @type {{ reason: string }} */ (thin).reason).toMatch(/Lamé/)
    const lame = lameHoopStress(input)
    if (!lame.ok) throw new Error(lame.reason)
    within0p1(lame.result.hoopStressMPa, (0.5 * (7 ** 2 + 2 ** 2)) / (7 ** 2 - 2 ** 2))
    const picked = hoopStress(input)
    if (!picked.ok) throw new Error(picked.reason)
    expect(picked.formula).toMatch(/Lamé/)
    expectAllFinite(picked)
  })

  it('zero wall, zero bore, zero pressure', () => {
    for (const fn of [thinWallHoopStress, lameHoopStress, hoopStress]) {
      expectRefusal(fn({ pressureMPa: 0.5, innerRadiusMm: 10, wallThicknessMm: 0 }))
      expectRefusal(fn({ pressureMPa: 0.5, innerRadiusMm: 0, wallThicknessMm: 3 }))
      expectRefusal(fn({ pressureMPa: 0, innerRadiusMm: 10, wallThicknessMm: 3 }))
      expectRefusal(fn({ pressureMPa: Number.NaN, innerRadiusMm: 10, wallThicknessMm: 3 }))
    }
  })
})
