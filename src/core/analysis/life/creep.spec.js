// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '../materialData.js'
import { creepAllowable } from './creep.js'

/**
 * @param {string} material
 * @param {number} durationHours
 * @param {number} [temperatureC]
 * @returns {import('./creep.js').CreepResult}
 */
function ok(material, durationHours, temperatureC) {
  const r = creepAllowable({ material, durationHours, temperatureC })
  if (!r.ok) throw new Error(r.reason)
  return r
}

describe('creepAllowable: PLA matches the cited rupture points', () => {
  it.each([
    [1.11, 30],
    [52.84, 20],
    [723.16, 10],
  ])('holds %f h at %f MPa (Molina 2018, 303 K)', (hours, mpa) => {
    const r = ok('pla', hours)
    expect(r.allowableStressMpa.value).toBeCloseTo(mpa, 6)
    expect(r.allowableStressMpa.min).toBeLessThan(mpa)
    expect(r.allowableStressMpa.max).toBeGreaterThan(mpa)
    expect(r.extrapolated).toBe(false)
    expect(r.borrowed).toBe(false)
  })

  it('reproduces the record’s three and six month figures (t ∝ σ^−3.77)', () => {
    const three = ok('pla', 2190)
    const six = ok('pla', 4380)
    expect(three.allowableStressMpa.value).toBeCloseTo(7.46, 1)
    expect(six.allowableStressMpa.value).toBeCloseTo(6.21, 1)
    expect(three.fractionOfStrength.value).toBeCloseTo(0.143, 2)
    expect(six.fractionOfStrength.value).toBeCloseTo(0.119, 2)
    expect(three.extrapolated).toBe(true)
  })

  it('gives a range with min ≤ value ≤ max and a source', () => {
    const r = ok('pla', 100)
    expect(r.allowableStressMpa.min).toBeLessThanOrEqual(r.allowableStressMpa.value)
    expect(r.allowableStressMpa.value).toBeLessThanOrEqual(r.allowableStressMpa.max)
    expect(r.allowableStressMpa.source).toContain('Molina')
    expect(r.safetyFactorApplied).toBe(false)
  })

  it('says there is no sag multiplier rather than estimating one', () => {
    const r = ok('pla', 100)
    expect(r.sagMultiplier).toBeNull()
    expect(r.sagNote).toMatch(/no sag multiplier/i)
  })
})

describe('creepAllowable: PETG borrows PLA’s month-scale knock-down', () => {
  it('returns the record’s 0.143 (0.119–0.5), flagged borrowed', () => {
    const r = ok('petg', 2190)
    expect(r.borrowed).toBe(true)
    expect(r.fractionOfStrength.value).toBeCloseTo(0.143, 9)
    expect(r.fractionOfStrength.min).toBeCloseTo(0.119, 9)
    expect(r.fractionOfStrength.max).toBeCloseTo(0.5, 9)
    expect(r.allowableStressMpa.value).toBeCloseTo(47 * 0.143, 6)
    expect(r.assumptions.join(' ')).toMatch(/20 h/)
  })
})

describe('creepAllowable: monotonic', () => {
  const hours = [1.11, 5, 52.84, 200, 723.16, 2000, 4380, 20000]
  it.each(['pla', 'petg'])('%s: a longer duration never raises the allowable', (material) => {
    const r = hours.map((h) => ok(material, h).allowableStressMpa)
    for (let i = 1; i < r.length; i++) {
      expect(r[i].value).toBeLessThanOrEqual(r[i - 1].value + 1e-12)
      expect(r[i].min).toBeLessThanOrEqual(r[i - 1].min + 1e-12)
      expect(r[i].max).toBeLessThanOrEqual(r[i - 1].max + 1e-12)
    }
    // PLA falls strictly through its data.
    if (material === 'pla') expect(r[r.length - 1].value).toBeLessThan(r[0].value)
  })

  it.each(['pla', 'petg'])('%s: a higher temperature never raises the allowable', (material) => {
    const hdt = MATERIALS[material].heatDeflectionC
    const temps = [20, 30, 40, hdt.min - 0.5, hdt.min, (hdt.min + hdt.value) / 2, hdt.value - 0.01]
    const r = temps.map((t) => ok(material, 500, t).allowableStressMpa)
    for (let i = 1; i < r.length; i++) {
      expect(r[i].value).toBeLessThanOrEqual(r[i - 1].value + 1e-12)
      expect(r[i].min).toBeLessThanOrEqual(r[i - 1].min + 1e-12)
      expect(r[i].max).toBeLessThanOrEqual(r[i - 1].max + 1e-12)
    }
  })
})

describe('creepAllowable: temperature', () => {
  it('zeroes the low end inside the softening range', () => {
    const hdt = MATERIALS.pla.heatDeflectionC
    const r = ok('pla', 500, hdt.min + 0.1)
    expect(r.allowableStressMpa.min).toBe(0)
    expect(r.allowableStressMpa.value).toBeGreaterThan(0)
    expect(r.assumptions.join(' ')).toMatch(/inside the range of its softening/)
  })

  it('notes, and does not derate, a part warmer than the 30 °C tests', () => {
    const cool = ok('pla', 500, 30)
    const warm = ok('pla', 500, 40)
    expect(warm.allowableStressMpa.value).toBeCloseTo(cool.allowableStressMpa.value, 12)
    expect(warm.assumptions.join(' ')).toMatch(/none is cited for 40/)
  })
})

describe('creepAllowable: degenerate cases refuse', () => {
  it.each([0, -1, NaN, Infinity, undefined, '5'])('refuses a duration of %s', (d) => {
    const r = creepAllowable({ material: 'pla', durationHours: /** @type {any} */ (d) })
    expect(r.ok).toBe(false)
  })

  it('refuses a duration shorter than the shortest PLA test, and points to the short-term allowable', () => {
    const r = creepAllowable({ material: 'pla', durationHours: 1 })
    expect(r.ok).toBe(false)
    expect(/** @type {any} */ (r).reason).toMatch(/1\.11 h/)
  })

  it.each(['pla', 'petg'])('refuses %s at or above its softening temperature', (material) => {
    const hdt = MATERIALS[material].heatDeflectionC.value
    expect(creepAllowable({ material, durationHours: 100, temperatureC: hdt }).ok).toBe(false)
    expect(creepAllowable({ material, durationHours: 100, temperatureC: hdt + 20 }).ok).toBe(false)
    expect(creepAllowable({ material, durationHours: 100, temperatureC: hdt - 0.1 }).ok).toBe(true)
  })

  it('refuses a material with no data, naming the known ones', () => {
    const r = creepAllowable({ material: 'abs', durationHours: 100 })
    expect(r.ok).toBe(false)
    expect(/** @type {any} */ (r).reason).toMatch(/pla, petg/)
  })

  it('refuses a non-finite temperature', () => {
    expect(creepAllowable({ material: 'pla', durationHours: 100, temperatureC: NaN }).ok).toBe(false)
  })
})
