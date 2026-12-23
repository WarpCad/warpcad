// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '../materialData.js'
import { fatigueLife } from './fatigue.js'

/**
 * @param {Parameters<typeof fatigueLife>[0]} req
 * @returns {import('./fatigue.js').FatigueResult}
 */
function ok(req) {
  const r = fatigueLife(req)
  if (!r.ok) throw new Error(r.reason)
  return r
}

const PETG_UTS = MATERIALS.petg.tensileStrengthMpa.value
const PLA_UTS = MATERIALS.pla.tensileStrengthMpa.value

/**
 * An R-ratio load with a given peak fraction of the value strength.
 *
 * @param {number} uts
 * @param {number} fraction
 * @param {number} R
 * @returns {{ amplitudeMpa: number, meanMpa: number }}
 */
function load(uts, fraction, R) {
  const peak = fraction * uts
  return { amplitudeMpa: (peak * (1 - R)) / 2, meanMpa: (peak * (1 + R)) / 2 }
}

describe('fatigueLife: PETG matches its cited data (Martins 2024, R = 0.2)', () => {
  it('gives 10⁶ cycles at 0.17 of strength and 10⁷ at 0.09 (the record’s Basquin fit)', () => {
    const a = ok({ material: 'petg', ...load(PETG_UTS, 0.17, 0.2) })
    const b = ok({ material: 'petg', ...load(PETG_UTS, 0.09, 0.2) })
    expect(Math.log10(/** @type {number} */ (a.cycles.value))).toBeCloseTo(6, 6)
    expect(Math.log10(/** @type {number} */ (b.cycles.value))).toBeCloseTo(7, 6)
    expect(a.equivalentPeakFraction?.value).toBeCloseTo(0.17, 9)
  })

  it('brackets the measured 79,271 to 193,323 cycles at 30 % of strength', () => {
    const r = ok({ material: 'petg', ...load(PETG_UTS, 0.3, 0.2) })
    expect(r.cycles.value).toBeGreaterThan(79271)
    expect(r.cycles.value).toBeLessThan(193323)
    // With the strength held at its value the band is the measured spread (to the strength range's widening).
    expect(r.cycles.min).toBeLessThanOrEqual(79271 + 1e-6)
    expect(r.cycles.max).toBeGreaterThanOrEqual(193323 - 1e-6)
  })

  it('is a band with its source, wider than a factor of two', () => {
    const r = ok({ material: 'petg', ...load(PETG_UTS, 0.17, 0.2) })
    expect(/** @type {number} */ (r.cycles.min)).toBeLessThan(/** @type {number} */ (r.cycles.value))
    expect(r.cycles.max).toBeGreaterThan(/** @type {number} */ (r.cycles.value))
    expect(r.cycles.max / r.cycles.min).toBeGreaterThan(2)
    expect(r.cycles.source).toContain('Martins')
    expect(r.safetyFactorApplied).toBe(false)
  })

  it('flags a life past the 2·10⁵ cycles measured as extrapolated, and a short one not', () => {
    expect(ok({ material: 'petg', ...load(PETG_UTS, 0.09, 0.2) }).extrapolated).toBe(true)
    expect(ok({ material: 'petg', ...load(PETG_UTS, 0.6, 0.2) }).extrapolated).toBe(false)
  })
})

describe('fatigueLife: PLA has bounds at 2·10⁶ cycles and no slope', () => {
  it('lasts at least 2·10⁶ at or below 0.09 of strength (99 % survival)', () => {
    const r = ok({ material: 'pla', ...load(PLA_UTS * 0.9, 0.09, 0) })
    expect(r.cycles.value).toBeNull()
    expect(r.cycles.min).toBe(2e6)
    expect(r.cycles.max).toBe(Infinity)
    expect(r.statement).toMatch(/at least/)
  })

  it('does not reach 2·10⁶ above 0.29 (the highest median)', () => {
    const r = ok({ material: 'pla', ...load(PLA_UTS, 0.4, 0) })
    expect(r.cycles.min).toBe(0)
    expect(r.cycles.max).toBe(2e6)
  })

  it('claims neither side between 0.09 and 0.29, including the 0.1 design curve', () => {
    const r = ok({ material: 'pla', ...load(PLA_UTS, 0.1, 0) })
    expect(r.cycles.min).toBe(0)
    expect(r.cycles.max).toBe(Infinity)
    expect(r.cycles.value).toBeNull()
    expect(r.cycles.source).toMatch(/0\.1 \(design curve/)
    expect(r.assumptions.join(' ')).toMatch(/no PLA S-N slope/i)
  })
})

describe('fatigueLife: mean stress (Goodman)', () => {
  it('a higher mean at the same amplitude never lengthens life', () => {
    const means = [0, 2, 5, 10, 20]
    for (const material of ['pla', 'petg']) {
      const r = means.map((meanMpa) => ok({ material, amplitudeMpa: 2, meanMpa }))
      for (let i = 1; i < r.length; i++) {
        expect(r[i].cycles.min).toBeLessThanOrEqual(r[i - 1].cycles.min + 1e-9)
        expect(r[i].cycles.max).toBeLessThanOrEqual(r[i - 1].cycles.max + 1e-9)
      }
    }
    const a = ok({ material: 'petg', amplitudeMpa: 2, meanMpa: 0 })
    const b = ok({ material: 'petg', amplitudeMpa: 2, meanMpa: 20 })
    expect(/** @type {number} */ (b.cycles.value)).toBeLessThan(/** @type {number} */ (a.cycles.value))
  })

  it('treats a compressive mean as zero', () => {
    const z = ok({ material: 'petg', amplitudeMpa: 3, meanMpa: 0 })
    const n = ok({ material: 'petg', amplitudeMpa: 3, meanMpa: -10 })
    expect(n.cycles.value).toBeCloseTo(/** @type {number} */ (z.cycles.value), 6)
    expect(n.assumptions.join(' ')).toMatch(/compressive mean/)
  })

  it('maps a fully reversed load to the data’s stress ratio', () => {
    // Fully reversed (R = -1, mean 0): x = a / (1 + 0) = a at the data’s R = 0.2 → x = a / (0.4 + 0.6a).
    const r = ok({ material: 'petg', amplitudeMpa: 0.1 * PETG_UTS, meanMpa: 0 })
    expect(r.equivalentPeakFraction?.value).toBeCloseTo(0.1 / (0.4 + 0.06), 9)
  })
})

describe('fatigueLife: monotonic', () => {
  it.each(['pla', 'petg'])('%s: a higher alternating stress never lengthens life', (material) => {
    const amps = [0.05, 0.2, 0.5, 1, 2, 3, 5, 8, 12, 20]
    const r = amps.map((amplitudeMpa) => ok({ material, amplitudeMpa, meanMpa: 3 }))
    for (let i = 1; i < r.length; i++) {
      expect(r[i].cycles.min).toBeLessThanOrEqual(r[i - 1].cycles.min + 1e-9)
      expect(r[i].cycles.max).toBeLessThanOrEqual(r[i - 1].cycles.max + 1e-9)
      if (r[i].cycles.value !== null) expect(/** @type {number} */ (r[i].cycles.value)).toBeLessThanOrEqual(/** @type {number} */ (r[i - 1].cycles.value) + 1e-9)
    }
    expect(r[r.length - 1].cycles.max).toBeLessThan(r[0].cycles.max)
  })

  it.each(['pla', 'petg'])('%s: a higher temperature never lengthens life', (material) => {
    const hdt = MATERIALS[material].heatDeflectionC
    const temps = [20, 40, hdt.min - 0.1, hdt.min, hdt.value - 0.01]
    const r = temps.map((t) => ok({ material, amplitudeMpa: 1, meanMpa: 1, temperatureC: t }).cycles)
    for (let i = 1; i < r.length; i++) {
      expect(r[i].min).toBeLessThanOrEqual(r[i - 1].min)
      expect(r[i].max).toBeLessThanOrEqual(r[i - 1].max)
    }
    expect(r[r.length - 1].min).toBe(0)
  })
})

describe('fatigueLife: degenerate cases', () => {
  it.each(['pla', 'petg'])('%s: zero stress is an infinite life, stated', (material) => {
    const r = ok({ material, amplitudeMpa: 0 })
    expect(r.infinite).toBe(true)
    expect(r.cycles.value).toBe(Infinity)
    expect(r.cycles.min).toBe(Infinity)
    expect(r.statement).toMatch(/infinite/)
    expect(r.equivalentPeakFraction).toBeNull()
    // A steady mean alone is not fatigue either.
    expect(ok({ material, amplitudeMpa: 0, meanMpa: 10 }).infinite).toBe(true)
  })

  it('refuses a peak at or above the strength, since it fails on the first load', () => {
    const r = fatigueLife({ material: 'petg', amplitudeMpa: 30, meanMpa: 20 })
    expect(r.ok).toBe(false)
    expect(/** @type {any} */ (r).reason).toMatch(/first load/)
  })

  it.each([-1, NaN, Infinity, undefined, '3'])('refuses an amplitude of %s', (a) => {
    expect(fatigueLife({ material: 'pla', amplitudeMpa: /** @type {any} */ (a) }).ok).toBe(false)
  })

  it('refuses a non-finite mean and temperature', () => {
    expect(fatigueLife({ material: 'pla', amplitudeMpa: 1, meanMpa: NaN }).ok).toBe(false)
    expect(fatigueLife({ material: 'pla', amplitudeMpa: 1, temperatureC: NaN }).ok).toBe(false)
  })

  it.each(['pla', 'petg'])('refuses %s at or above its softening temperature', (material) => {
    const hdt = MATERIALS[material].heatDeflectionC.value
    expect(fatigueLife({ material, amplitudeMpa: 1, temperatureC: hdt }).ok).toBe(false)
    expect(fatigueLife({ material, amplitudeMpa: 1, temperatureC: hdt - 0.1 }).ok).toBe(true)
  })

  it('refuses a material with no data, naming the known ones', () => {
    const r = fatigueLife({ material: 'nylon', amplitudeMpa: 1 })
    expect(r.ok).toBe(false)
    expect(/** @type {any} */ (r).reason).toMatch(/pla, petg/)
  })
})
