// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { rectangularSection } from './beam.js'
import { cantileverFirstFrequency, cantileverFirstFrequencyWithTipMass } from './vibration.js'

/**
 * The first bending frequency of a cantilever (`TODO/FIND-core-137`), without a tip mass (the
 * Euler–Bernoulli first mode, β₁L = 1.8751) and with one (Rayleigh's estimate,
 * f ≈ (1/2π)·√(3·E·I / ((m_tip + 0.24·m_beam)·L³))). Masses are grams at the boundary and tonnes
 * inside, the N–mm–MPa system's mass unit.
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

// The drone arm: 110 mm, 12 wide × 8 deep, PETG E = 2 GPa, density 1.27 g/cm³, a 30 g motor.
const arm = rectangularSection({ widthMm: 12, depthMm: 8 })
if (!arm.ok) throw new Error(arm.reason)
const I = (12 * 8 ** 3) / 12
const L = 110
const E = 2000
const beamMassG = 110 * 12 * 8 * 1e-3 * 1.27 // mm³ → cm³, × g/cm³

describe('worked example 4: the drone arm with its motor (docs/decisions/3d-print-analysis.md)', () => {
  it('f ≈ (1/2π)·√(3·E·I / ((m_tip + 0.24·m_beam)·L³)) ≈ 42 Hz', () => {
    const r = cantileverFirstFrequencyWithTipMass({
      modulusMPa: E,
      secondMomentMm4: arm.secondMomentMm4,
      lengthMm: L,
      beamMassG,
      tipMassG: 30,
    })
    if (!r.ok) throw new Error(r.reason)
    const tonnes = (30 + 0.24 * beamMassG) * 1e-6
    const expected = Math.sqrt((3 * E * I) / (tonnes * L ** 3)) / (2 * Math.PI)
    within0p1(r.result.frequencyHz, expected)
    expect(r.result.frequencyHz).toBeCloseTo(42, 0)
    expect(r.inputs.tipMassG).toEqual({ value: 30, unit: 'g' })
    expect(r.inputs.beamMassG.unit).toBe('g')
  })

  it('reads well below the 170–500 Hz motor band, which is the record’s point', () => {
    const r = cantileverFirstFrequencyWithTipMass({
      modulusMPa: E,
      secondMomentMm4: arm.secondMomentMm4,
      lengthMm: L,
      beamMassG,
      tipMassG: 30,
    })
    if (!r.ok) throw new Error(r.reason)
    expect(r.result.frequencyHz).toBeLessThan(170)
  })
})

describe('a bare cantilever (no tip mass)', () => {
  it('f = (1.8751² / 2π)·√(E·I / (μ·L⁴)), μ the mass per length', () => {
    const r = cantileverFirstFrequency({ modulusMPa: E, secondMomentMm4: I, lengthMm: L, beamMassG })
    if (!r.ok) throw new Error(r.reason)
    const mu = (beamMassG * 1e-6) / L
    const expected = ((1.875104 ** 2) / (2 * Math.PI)) * Math.sqrt((E * I) / (mu * L ** 4))
    within0p1(r.result.frequencyHz, expected)
    expect(r.result.frequencyHz).toBeCloseTo(134, 0)
  })

  it('Rayleigh with a zero tip mass lands within 1 % of the exact first mode', () => {
    const exact = cantileverFirstFrequency({ modulusMPa: E, secondMomentMm4: I, lengthMm: L, beamMassG })
    const rayleigh = cantileverFirstFrequencyWithTipMass({
      modulusMPa: E,
      secondMomentMm4: I,
      lengthMm: L,
      beamMassG,
      tipMassG: 0,
    })
    if (!exact.ok || !rayleigh.ok) throw new Error('refused')
    expect(Math.abs(rayleigh.result.frequencyHz / exact.result.frequencyHz - 1)).toBeLessThan(0.01)
  })
})

describe('degenerate inputs return a reason, never NaN or Infinity', () => {
  const base = { modulusMPa: E, secondMomentMm4: I, lengthMm: L, beamMassG }

  it('zero length, zero section, zero modulus', () => {
    expectRefusal(cantileverFirstFrequency({ ...base, lengthMm: 0 }))
    expectRefusal(cantileverFirstFrequency({ ...base, secondMomentMm4: 0 }))
    expectRefusal(cantileverFirstFrequency({ ...base, modulusMPa: 0 }))
    expectRefusal(cantileverFirstFrequencyWithTipMass({ ...base, tipMassG: 30, lengthMm: 0 }))
  })

  it('a massless beam with no tip mass has no frequency to give', () => {
    expectRefusal(cantileverFirstFrequency({ ...base, beamMassG: 0 }))
    expectRefusal(cantileverFirstFrequencyWithTipMass({ ...base, beamMassG: 0, tipMassG: 0 }))
  })

  it('a negative tip mass', () => {
    expectRefusal(cantileverFirstFrequencyWithTipMass({ ...base, tipMassG: -1 }))
  })
})
