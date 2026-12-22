// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { snapFitDeflectionForce, snapFitMatingForce, snapFitStrain } from './snapFit.js'

/**
 * Cantilever snap-fit hooks (`TODO/FIND-core-137`): the strain at the root for a deflection, the
 * force that deflection takes, and the force to push the hook home. Bayer MaterialScience,
 * *Snap-Fit Joints for Plastics: A Design Guide*.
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

describe('worked example 5: the snap-fit clip (docs/decisions/3d-print-analysis.md)', () => {
  it('t = 2, L = 15, δ = 2 mm gives ε ≈ 1.5·t·δ / L² ≈ 2.67 %', () => {
    const r = snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 2 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.strainFraction, (1.5 * 2 * 2) / 15 ** 2)
    expect(r.result.strainPercent).toBeCloseTo(2.67, 2)
    expect(r.formula).toMatch(/constant/i)
    expect(r.inputs.thicknessMm).toEqual({ value: 2, unit: 'mm' })
    expect(r.inputs.deflectionMm).toEqual({ value: 2, unit: 'mm' })
    expect(r.validity.assumptions.join(' ')).toMatch(/allowable strain/i)
  })
})

describe('the tapered arms', () => {
  it('thickness tapering to half at the hook: ε = t·δ / (1.09·L²)', () => {
    const r = snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 2, taper: 'thicknessToHalf' })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.strainFraction, (2 * 2) / (1.09 * 15 ** 2))
    expect(r.result.strainFraction).toBeLessThan((1.5 * 2 * 2) / 15 ** 2)
  })

  it('refuses a taper it has no confirmed coefficient for (width to a quarter, a wedge)', () => {
    expectRefusal(snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 2, taper: /** @type {any} */ ('widthToQuarter') }))
    expectRefusal(snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 2, taper: /** @type {any} */ ('wedge') }))
  })

  it('names the taper in the result', () => {
    const r = snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 2, taper: 'thicknessToHalf' })
    if (!r.ok) throw new Error(r.reason)
    expect(r.result.taper).toBe('thicknessToHalf')
    expect(r.formula).toMatch(/half/i)
  })

  it('flags a strain beyond the linear range (over 10 %)', () => {
    const r = snapFitStrain({ thicknessMm: 3, lengthMm: 5, deflectionMm: 2 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.validity.inRange).toBe(false)
    expect(r.validity.flags.join(' ')).toMatch(/linear/i)
  })
})

describe('deflection force and mating force', () => {
  it('P = b·t²·E·ε / (6·L)', () => {
    const r = snapFitDeflectionForce({ widthMm: 6, thicknessMm: 2, lengthMm: 15, strainFraction: 0.0267, modulusMPa: 1939 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.deflectionForceN, (6 * 2 ** 2 * 1939 * 0.0267) / (6 * 15))
    expect(r.inputs.strainFraction).toEqual({ value: 0.0267, unit: '1' })
  })

  it('W = P·(μ + tan α) / (1 − μ·tan α)', () => {
    const r = snapFitMatingForce({ deflectionForceN: 23, frictionCoefficient: 0.3, matingAngleDeg: 30 })
    if (!r.ok) throw new Error(r.reason)
    const t = Math.tan(Math.PI / 6)
    within0p1(r.result.matingForceN, (23 * (0.3 + t)) / (1 - 0.3 * t))
    expect(r.inputs.matingAngleDeg).toEqual({ value: 30, unit: '°' })
  })

  it('a self-locking angle (μ·tan α ≥ 1) is a reason, not an infinite force', () => {
    expectRefusal(snapFitMatingForce({ deflectionForceN: 23, frictionCoefficient: 0.6, matingAngleDeg: 80 }))
  })
})

describe('degenerate inputs return a reason, never NaN or Infinity', () => {
  it('zero length, zero thickness, zero deflection', () => {
    expectRefusal(snapFitStrain({ thicknessMm: 2, lengthMm: 0, deflectionMm: 2 }))
    expectRefusal(snapFitStrain({ thicknessMm: 0, lengthMm: 15, deflectionMm: 2 }))
    expectRefusal(snapFitStrain({ thicknessMm: 2, lengthMm: 15, deflectionMm: 0 }))
    expectRefusal(snapFitDeflectionForce({ widthMm: 6, thicknessMm: 0, lengthMm: 15, strainFraction: 0.02, modulusMPa: 2000 }))
    expectRefusal(snapFitDeflectionForce({ widthMm: 6, thicknessMm: 2, lengthMm: 15, strainFraction: 0, modulusMPa: 2000 }))
  })

  it('a strain given as a percent (2.67 rather than 0.0267) is refused with that hint', () => {
    const r = snapFitDeflectionForce({ widthMm: 6, thicknessMm: 2, lengthMm: 15, strainFraction: 2.67, modulusMPa: 2000 })
    expectRefusal(r)
    expect(/** @type {{ reason: string }} */ (r).reason).toMatch(/fraction|percent/i)
  })

  it('a mating angle outside 0–90°', () => {
    expectRefusal(snapFitMatingForce({ deflectionForceN: 23, frictionCoefficient: 0.3, matingAngleDeg: 90 }))
    expectRefusal(snapFitMatingForce({ deflectionForceN: 23, frictionCoefficient: -0.1, matingAngleDeg: 30 }))
  })
})
