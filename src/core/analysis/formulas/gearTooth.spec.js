// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { lewisBendingStress, lewisFormFactor } from './gearTooth.js'

/**
 * Lewis bending of a spur gear tooth (`TODO/FIND-core-137`): σ = W_t / (F·m·Y), with Y from the
 * tooth count by Shigley's Table 14-2 (20° full-depth, load at the tip). The gear is checked by
 * `src/core/gear/dimensions.js`, the same geometry the gear features are cut from.
 *
 * Closed finding re-run, `ai-053` (gear counts described as millimetres): the tooth count is
 * `teeth`, echoed with the unit `count`, never `mm`; the module is `moduleMm`.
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

describe('the Lewis form factor Y (Shigley Table 14-2)', () => {
  it('reads the table at its rows', () => {
    /** @type {[number, number][]} */
    const rows = [
      [12, 0.245],
      [17, 0.303],
      [20, 0.322],
      [30, 0.359],
      [100, 0.447],
      [400, 0.48],
    ]
    for (const [teeth, y] of rows) {
      const r = lewisFormFactor({ teeth, pressureAngleDeg: 20 })
      if (!r.ok) throw new Error(r.reason)
      expect(r.result.y).toBeCloseTo(y, 6)
    }
  })

  it('interpolates linearly between rows (23 teeth lies between 22 and 24)', () => {
    const r = lewisFormFactor({ teeth: 23, pressureAngleDeg: 20 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.y, (0.331 + 0.337) / 2)
    expect(r.validity.assumptions.join(' ')).toMatch(/interpolat/i)
  })

  it('past 400 teeth it runs toward the rack’s 0.485 in 1/N', () => {
    const r = lewisFormFactor({ teeth: 500, pressureAngleDeg: 20 })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.y, 0.485 - (0.485 - 0.48) * (400 / 500))
  })

  it('cites Shigley and states the load-at-the-tip assumption', () => {
    const r = lewisFormFactor({ teeth: 20, pressureAngleDeg: 20 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.source).toMatch(/Shigley/)
    expect(r.source).toMatch(/14-2/)
    expect(r.validity.assumptions.join(' ')).toMatch(/tip/i)
  })

  it('too few teeth for the table (under 12) is a reason', () => {
    const r = lewisFormFactor({ teeth: 11, pressureAngleDeg: 20 })
    expectRefusal(r)
    expect(/** @type {{ reason: string }} */ (r).reason).toMatch(/12/)
  })

  it('a pressure angle the table does not cover is a reason, not a guess', () => {
    expectRefusal(lewisFormFactor({ teeth: 20, pressureAngleDeg: 14.5 }))
    expectRefusal(lewisFormFactor({ teeth: 20, pressureAngleDeg: 25 }))
  })

  it('a fractional tooth count is a reason', () => {
    expectRefusal(lewisFormFactor({ teeth: 20.5, pressureAngleDeg: 20 }))
  })
})

describe('worked example 6: the spur gear (docs/decisions/3d-print-analysis.md)', () => {
  // W_t = 10 N on a 6 mm face at module 1. The record uses Y ≈ 0.32; 20 teeth read 0.322.
  const r = lewisBendingStress({ teeth: 20, moduleMm: 1, pressureAngleDeg: 20, faceWidthMm: 6, tangentialLoadN: 10 })

  it('σ = W_t / (F·m·Y) ≈ 5.2 MPa', () => {
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.stressMPa, 10 / (6 * 1 * 0.322))
    expect(r.result.stressMPa).toBeCloseTo(5.2, 1)
    expect(r.result.y).toBeCloseTo(0.322, 6)
  })

  it('the record’s rounded Y = 0.32 gives the same 5.2 MPa', () => {
    expect(10 / (6 * 1 * 0.32)).toBeCloseTo(5.2, 1)
  })

  it('ai-053: the tooth count is a count, the module a length, and the names say so', () => {
    if (!r.ok) throw new Error(r.reason)
    expect(r.inputs.teeth).toEqual({ value: 20, unit: 'count' })
    expect(r.inputs.moduleMm).toEqual({ value: 1, unit: 'mm' })
    expect(r.inputs.faceWidthMm).toEqual({ value: 6, unit: 'mm' })
    expect(r.inputs.pressureAngleDeg).toEqual({ value: 20, unit: '°' })
    expect(r.inputs.tangentialLoadN).toEqual({ value: 10, unit: 'N' })
    expect(Object.keys(r.inputs).filter((k) => r.inputs[k].unit === 'count')).toEqual(['teeth'])
  })
})

describe('a torque instead of a tangential load', () => {
  it('W_t = 2·T / d, with d = m·z from the gear’s own dimensions', () => {
    const r = lewisBendingStress({ teeth: 30, moduleMm: 1.5, pressureAngleDeg: 20, faceWidthMm: 8, torqueNmm: 900 })
    if (!r.ok) throw new Error(r.reason)
    const d = 1.5 * 30
    within0p1(r.result.tangentialLoadN, (2 * 900) / d)
    within0p1(r.result.pitchDiameterMm, d)
    within0p1(r.result.stressMPa, (2 * 900) / d / (8 * 1.5 * 0.359))
    expect(r.inputs.torqueNmm).toEqual({ value: 900, unit: 'N·mm' })
  })

  it('applies a dynamic factor when one is given: σ = K_v·W_t / (F·m·Y)', () => {
    const r = lewisBendingStress({
      teeth: 20,
      moduleMm: 1,
      pressureAngleDeg: 20,
      faceWidthMm: 6,
      tangentialLoadN: 10,
      dynamicFactor: 1.5,
    })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.stressMPa, (1.5 * 10) / (6 * 0.322))
    expect(r.inputs.dynamicFactor).toEqual({ value: 1.5, unit: '1' })
  })
})

describe('degenerate inputs return a reason, never NaN or Infinity', () => {
  const base = { teeth: 20, moduleMm: 1, pressureAngleDeg: 20, faceWidthMm: 6, tangentialLoadN: 10 }

  it('too few teeth, zero face width, zero load, zero module', () => {
    expectRefusal(lewisBendingStress({ ...base, teeth: 10 }))
    expectRefusal(lewisBendingStress({ ...base, faceWidthMm: 0 }))
    expectRefusal(lewisBendingStress({ ...base, tangentialLoadN: 0 }))
    expectRefusal(lewisBendingStress({ ...base, moduleMm: 0 }))
  })

  it('both a load and a torque, or neither', () => {
    expectRefusal(lewisBendingStress({ ...base, torqueNmm: 100 }))
    const { tangentialLoadN: _drop, ...noLoad } = base
    expectRefusal(lewisBendingStress(noLoad))
  })

  it('a helical or profile-shifted gear, which the table does not describe', () => {
    expectRefusal(lewisBendingStress({ ...base, helixAngleDeg: 15 }))
    expectRefusal(lewisBendingStress({ ...base, profileShift: 0.3 }))
  })
})
