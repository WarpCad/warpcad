// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { circularSection } from './beam.js'
import { eulerBuckling } from './buckling.js'

/**
 * Euler column buckling (`TODO/FIND-core-137`): P_cr = π²·E·I / (K·L)², with the effective-length
 * factor K an explicit argument that has **no default**, and the slenderness below which Euler
 * does not apply (the Johnson transition, λ_c = π·√(2·E / S)).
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

describe('worked example 8: the stool leg (docs/decisions/3d-print-analysis.md)', () => {
  // A 20 mm round, 450 mm long, E = 3.3 GPa. Strength 52.3 MPa (PLA in the layer plane, core-136).
  const leg = circularSection({ diameterMm: 20 })
  if (!leg.ok) throw new Error(leg.reason)
  const input = {
    modulusMPa: 3300,
    secondMomentMm4: leg.secondMomentMm4,
    areaMm2: leg.areaMm2,
    lengthMm: 450,
    strengthMPa: 52.3,
  }
  const I = (Math.PI * 20 ** 4) / 64

  it('pinned both ends (K = 1): P_cr ≈ 1.26 kN', () => {
    const r = eulerBuckling({ ...input, effectiveLengthFactor: 1 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.criticalLoadN, (Math.PI ** 2 * 3300 * I) / 450 ** 2)
    expect(r.result.criticalLoadN / 1000).toBeCloseTo(1.26, 2)
    expect(r.inputs.effectiveLengthFactor).toEqual({ value: 1, unit: '1' })
  })

  it('fixed at the seat, free at the floor (K = 2): P_cr ≈ 0.32 kN', () => {
    const r = eulerBuckling({ ...input, effectiveLengthFactor: 2 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.criticalLoadN, (Math.PI ** 2 * 3300 * I) / (2 * 450) ** 2)
    expect(r.result.criticalLoadN / 1000).toBeCloseTo(0.32, 2)
  })

  it('reports the slenderness K·L / r and the transition below which Euler does not apply', () => {
    const r = eulerBuckling({ ...input, effectiveLengthFactor: 1 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.radiusOfGyrationMm, 5)
    within0p1(r.result.slenderness, 450 / 5)
    within0p1(r.result.transitionSlenderness, Math.PI * Math.sqrt((2 * 3300) / 52.3))
    expect(r.validity.inRange).toBe(true)
    expect(r.validity.limits.join(' ')).toMatch(/slenderness/i)
  })
})

describe('K is explicit: there is no default', () => {
  it('a missing K is a reason that lists the end conditions', () => {
    const leg = circularSection({ diameterMm: 20 })
    if (!leg.ok) throw new Error(leg.reason)
    const r = eulerBuckling(
      /** @type {any} */ ({
        modulusMPa: 3300,
        secondMomentMm4: leg.secondMomentMm4,
        areaMm2: leg.areaMm2,
        lengthMm: 450,
        strengthMPa: 52.3,
      }),
    )
    expectRefusal(r)
    const reason = /** @type {{ reason: string }} */ (r).reason
    expect(reason).toMatch(/pinned/i)
    expect(reason).toMatch(/free/i)
    expect(reason).toMatch(/0\.5/)
  })

  it('a zero or negative K is a reason', () => {
    const base = { modulusMPa: 3300, secondMomentMm4: 7854, areaMm2: 314.16, lengthMm: 450, strengthMPa: 52.3 }
    expectRefusal(eulerBuckling({ ...base, effectiveLengthFactor: 0 }))
    expectRefusal(eulerBuckling({ ...base, effectiveLengthFactor: -1 }))
  })
})

describe('degenerate inputs return a reason, never NaN or Infinity', () => {
  const base = {
    modulusMPa: 3300,
    secondMomentMm4: 7854,
    areaMm2: 314.16,
    lengthMm: 450,
    strengthMPa: 52.3,
    effectiveLengthFactor: 1,
  }

  it('a column too stocky for Euler: the reason names both slendernesses', () => {
    const r = eulerBuckling({ ...base, lengthMm: 60 })
    expectRefusal(r)
    const refusal = /** @type {{ reason: string, slenderness: number, transitionSlenderness: number }} */ (
      /** @type {unknown} */ (r)
    )
    expect(refusal.reason).toMatch(/stocky|crush|yield/i)
    within0p1(refusal.slenderness, 60 / 5)
    expect(refusal.transitionSlenderness).toBeGreaterThan(refusal.slenderness)
  })

  it('zero length, zero section, zero modulus, zero strength', () => {
    expectRefusal(eulerBuckling({ ...base, lengthMm: 0 }))
    expectRefusal(eulerBuckling({ ...base, secondMomentMm4: 0 }))
    expectRefusal(eulerBuckling({ ...base, areaMm2: 0 }))
    expectRefusal(eulerBuckling({ ...base, modulusMPa: 0 }))
    expectRefusal(eulerBuckling({ ...base, strengthMPa: 0 }))
  })
})
