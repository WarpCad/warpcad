// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import {
  cantileverDistributedLoad,
  cantileverPointLoad,
  circularSection,
  rectangularSection,
  sectionBendingProperties,
  simplySupportedCentralLoad,
  simplySupportedDistributedLoad,
} from './beam.js'

/**
 * Beam bending by hand formula (`TODO/FIND-core-137`): σ = M·c / I and the deflection, for a
 * cantilever and a simply supported beam under a point load and a distributed load. I and c come
 * from a rectangle, a circle or a `core-135` section.
 *
 * Tolerance: every value is within 0.1 % of a hand calculation, checked as the ratio
 * `toBeCloseTo(1, 3)` (|ratio − 1| < 0.0005). The record's printed figures are checked at the
 * precision they are printed to.
 */

/**
 * @param {number} actual
 * @param {number} expected A hand calculation.
 */
function within0p1(actual, expected) {
  expect(Number.isFinite(actual)).toBe(true)
  expect(actual / expected).toBeCloseTo(1, 3)
}

/**
 * Every number anywhere in `value` is finite: no `NaN`, no `Infinity` (a non-finite input is
 * echoed as `null`).
 *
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
  expect(/** @type {string} */ (r.reason).length).toBeGreaterThan(10)
  expectAllFinite(result)
}

describe('section helpers', () => {
  it('a 20 × 40 rectangle bent about its deep axis: I = b·h³/12, c = h/2', () => {
    const s = rectangularSection({ widthMm: 20, depthMm: 40 })
    if (!s.ok) throw new Error(s.reason)
    within0p1(s.secondMomentMm4, (20 * 40 ** 3) / 12)
    within0p1(s.extremeFibreMm, 20)
    within0p1(s.areaMm2, 800)
  })

  it('a 20 mm round: I = π·d⁴/64 ≈ 7,850 mm⁴ (record, example 8), c = d/2', () => {
    const s = circularSection({ diameterMm: 20 })
    if (!s.ok) throw new Error(s.reason)
    within0p1(s.secondMomentMm4, (Math.PI * 20 ** 4) / 64)
    expect(s.secondMomentMm4).toBeCloseTo(7850, -1)
    within0p1(s.extremeFibreMm, 10)
    within0p1(s.areaMm2, Math.PI * 100)
  })

  it('reads I and the farther fibre from a core-135 section, about the axis asked for', () => {
    /** A 20 (u) × 40 (v) rectangle's section, as `sectionOf` reports it, centroid at the origin. */
    const section = /** @type {import('../sectionProperties.js').SectionProperties} */ (
      /** @type {unknown} */ ({
        ok: true,
        empty: false,
        areaMm2: 800,
        IxxMm4: (20 * 40 ** 3) / 12,
        IyyMm4: (40 * 20 ** 3) / 12,
        IxyMm4: 0,
        principal: { I1Mm4: (20 * 40 ** 3) / 12, I2Mm4: (40 * 20 ** 3) / 12, angleRad: 0, axis1: [1, 0], axis2: [0, 1] },
        extremeFibreMm: {
          aboutU: { direction: [0, 1], positiveMm: 20, negativeMm: 20 },
          aboutV: { direction: [1, 0], positiveMm: 10, negativeMm: 10 },
          aboutAxis1: { direction: [0, 1], positiveMm: 20, negativeMm: 20 },
          aboutAxis2: { direction: [-1, 0], positiveMm: 10, negativeMm: 10 },
        },
      })
    )
    const u = sectionBendingProperties(section, 'aboutU')
    if (!u.ok) throw new Error(u.reason)
    within0p1(u.secondMomentMm4, (20 * 40 ** 3) / 12)
    within0p1(u.extremeFibreMm, 20)
    const v = sectionBendingProperties(section, 'aboutV')
    if (!v.ok) throw new Error(v.reason)
    within0p1(v.secondMomentMm4, (40 * 20 ** 3) / 12)
    within0p1(v.extremeFibreMm, 10)
    const weak = sectionBendingProperties(section, 'aboutAxis2')
    if (!weak.ok) throw new Error(weak.reason)
    within0p1(weak.secondMomentMm4, (40 * 20 ** 3) / 12)
  })

  it('an unsymmetric fibre reads the farther side, where the stress is highest', () => {
    const section = /** @type {import('../sectionProperties.js').SectionProperties} */ (
      /** @type {unknown} */ ({
        ok: true,
        empty: false,
        areaMm2: 100,
        IxxMm4: 1000,
        IyyMm4: 500,
        IxyMm4: 0,
        principal: null,
        extremeFibreMm: {
          aboutU: { direction: [0, 1], positiveMm: 3, negativeMm: 7 },
          aboutV: { direction: [1, 0], positiveMm: 5, negativeMm: 5 },
          aboutAxis1: { direction: [0, 1], positiveMm: 3, negativeMm: 7 },
          aboutAxis2: { direction: [-1, 0], positiveMm: 5, negativeMm: 5 },
        },
      })
    )
    const u = sectionBendingProperties(section, 'aboutU')
    if (!u.ok) throw new Error(u.reason)
    expect(u.extremeFibreMm).toBe(7)
  })

  it('refuses an empty section, a refusal from core-135, zero sizes and an unknown axis', () => {
    expectRefusal(sectionBendingProperties(/** @type {any} */ ({ ok: true, empty: true, extremeFibreMm: null }), 'aboutU'))
    expectRefusal(sectionBendingProperties(/** @type {any} */ ({ ok: false, reason: 'The body is not closed.' }), 'aboutU'))
    expectRefusal(sectionBendingProperties(/** @type {any} */ ({ ok: true, empty: false, IxxMm4: 1, extremeFibreMm: {} }), /** @type {any} */ ('sideways')))
    expectRefusal(rectangularSection({ widthMm: 0, depthMm: 40 }))
    expectRefusal(rectangularSection({ widthMm: 20, depthMm: 0 }))
    expectRefusal(circularSection({ diameterMm: 0 }))
    expectRefusal(circularSection({ diameterMm: Number.NaN }))
  })
})

describe('worked example 1: the shelf bracket (docs/decisions/3d-print-analysis.md)', () => {
  // 50 lb = 222 N at the front edge of a 150 mm shelf, a 20 × 40 mm root.
  const rect = rectangularSection({ widthMm: 20, depthMm: 40 })
  if (!rect.ok) throw new Error(rect.reason)
  const result = cantileverPointLoad({
    loadN: 222,
    lengthMm: 150,
    secondMomentMm4: rect.secondMomentMm4,
    extremeFibreMm: rect.extremeFibreMm,
  })

  it('the wall moment is 33.3 N·m', () => {
    if (!result.ok) throw new Error(result.reason)
    within0p1(result.result.maxMomentNmm, 222 * 150)
    expect(result.result.maxMomentNmm / 1000).toBeCloseTo(33.3, 1)
  })

  it('σ = M·c / I ≈ 6.2 MPa at the root, equal to 6·M / (b·h²)', () => {
    if (!result.ok) throw new Error(result.reason)
    within0p1(result.result.stressMPa, (6 * 33_300) / (20 * 40 ** 2))
    expect(result.result.stressMPa).toBeCloseTo(6.2, 1)
    expect(result.result.maxStressAt).toMatch(/fixed end/i)
  })

  it('names the formula, echoes every input with its unit, and states its limits', () => {
    if (!result.ok) throw new Error(result.reason)
    expect(result.formula).toMatch(/cantilever/i)
    expect(result.equation).toContain('M·c / I')
    expect(result.inputs.loadN).toEqual({ value: 222, unit: 'N' })
    expect(result.inputs.lengthMm).toEqual({ value: 150, unit: 'mm' })
    expect(result.inputs.secondMomentMm4.unit).toBe('mm⁴')
    expect(result.inputs.extremeFibreMm.unit).toBe('mm')
    expect(result.validity.limits.length).toBeGreaterThan(0)
    expect(result.validity.inRange).toBe(true)
  })

  it('without a modulus the deflection is not computed, and says so', () => {
    if (!result.ok) throw new Error(result.reason)
    expect(result.result.deflectionMm).toBeNull()
    expect(result.validity.assumptions.join(' ')).toMatch(/modulus/i)
  })
})

describe('worked example 4: the drone arm root stress', () => {
  it('a 110 mm arm, 12 × 8 mm, 9.8 N at the tip: 6·F·L / (b·h²) ≈ 8 MPa', () => {
    const rect = rectangularSection({ widthMm: 12, depthMm: 8 })
    if (!rect.ok) throw new Error(rect.reason)
    const r = cantileverPointLoad({
      loadN: 9.8,
      lengthMm: 110,
      secondMomentMm4: rect.secondMomentMm4,
      extremeFibreMm: rect.extremeFibreMm,
    })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.stressMPa, (6 * 9.8 * 110) / (12 * 8 ** 2))
    expect(r.result.stressMPa).toBeCloseTo(8, 0)
  })
})

describe('the four load cases against hand calculations', () => {
  const I = (20 * 10 ** 3) / 12 // a 20 wide, 10 deep bar
  const c = 5
  const E = 3250
  const L = 100

  it('cantilever, point load at the tip: M = F·L, δ = F·L³ / (3·E·I)', () => {
    const r = cantileverPointLoad({ loadN: 50, lengthMm: L, secondMomentMm4: I, extremeFibreMm: c, modulusMPa: E })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.maxMomentNmm, 50 * L)
    within0p1(r.result.stressMPa, (50 * L * c) / I)
    within0p1(/** @type {number} */ (r.result.deflectionMm), (50 * L ** 3) / (3 * E * I))
    expect(r.result.deflectionAt).toMatch(/tip|free end/i)
    expect(r.inputs.modulusMPa).toEqual({ value: E, unit: 'MPa' })
  })

  it('cantilever, distributed load: M = w·L² / 2, δ = w·L⁴ / (8·E·I)', () => {
    const r = cantileverDistributedLoad({
      loadPerLengthNPerMm: 0.5,
      lengthMm: L,
      secondMomentMm4: I,
      extremeFibreMm: c,
      modulusMPa: E,
    })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.maxMomentNmm, (0.5 * L ** 2) / 2)
    within0p1(r.result.stressMPa, ((0.5 * L ** 2) / 2) * (c / I))
    within0p1(/** @type {number} */ (r.result.deflectionMm), (0.5 * L ** 4) / (8 * E * I))
    expect(r.inputs.loadPerLengthNPerMm).toEqual({ value: 0.5, unit: 'N/mm' })
  })

  it('simply supported, central point load: M = F·L / 4, δ = F·L³ / (48·E·I)', () => {
    const r = simplySupportedCentralLoad({ loadN: 50, spanMm: L, secondMomentMm4: I, extremeFibreMm: c, modulusMPa: E })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.maxMomentNmm, (50 * L) / 4)
    within0p1(r.result.stressMPa, ((50 * L) / 4) * (c / I))
    within0p1(/** @type {number} */ (r.result.deflectionMm), (50 * L ** 3) / (48 * E * I))
    expect(r.result.maxStressAt).toMatch(/mid/i)
  })

  it('simply supported, distributed load: M = w·L² / 8, δ = 5·w·L⁴ / (384·E·I)', () => {
    const r = simplySupportedDistributedLoad({
      loadPerLengthNPerMm: 0.5,
      spanMm: L,
      secondMomentMm4: I,
      extremeFibreMm: c,
      modulusMPa: E,
    })
    if (!r.ok) throw new Error(r.reason)
    within0p1(r.result.maxMomentNmm, (0.5 * L ** 2) / 8)
    within0p1(/** @type {number} */ (r.result.deflectionMm), (5 * 0.5 * L ** 4) / (384 * E * I))
  })

  it('flags a beam too short for beam theory (span under about 5 depths)', () => {
    const r = cantileverPointLoad({ loadN: 50, lengthMm: 15, secondMomentMm4: I, extremeFibreMm: c })
    if (!r.ok) throw new Error(r.reason)
    expect(r.validity.inRange).toBe(false)
    expect(r.validity.flags.join(' ')).toMatch(/short|depth/i)
  })
})

describe('degenerate inputs return a reason, never NaN or Infinity', () => {
  const base = { loadN: 10, lengthMm: 100, secondMomentMm4: 1000, extremeFibreMm: 5 }

  it('zero length', () => {
    expectRefusal(cantileverPointLoad({ ...base, lengthMm: 0 }))
    expectRefusal(simplySupportedCentralLoad({ loadN: 10, spanMm: 0, secondMomentMm4: 1000, extremeFibreMm: 5 }))
  })

  it('zero thickness: no second moment, no fibre distance', () => {
    expectRefusal(cantileverPointLoad({ ...base, secondMomentMm4: 0 }))
    expectRefusal(cantileverPointLoad({ ...base, extremeFibreMm: 0 }))
  })

  it('zero load', () => {
    expectRefusal(cantileverPointLoad({ ...base, loadN: 0 }))
    expectRefusal(
      cantileverDistributedLoad({ loadPerLengthNPerMm: 0, lengthMm: 100, secondMomentMm4: 1000, extremeFibreMm: 5 }),
    )
  })

  it('a negative or non-finite number, and a zero modulus', () => {
    expectRefusal(cantileverPointLoad({ ...base, loadN: -10 }))
    expectRefusal(cantileverPointLoad({ ...base, lengthMm: Number.POSITIVE_INFINITY }))
    expectRefusal(cantileverPointLoad({ ...base, modulusMPa: 0 }))
  })

  it('a refusal still names the formula and echoes the inputs', () => {
    const r = cantileverPointLoad({ ...base, lengthMm: 0 })
    if (r.ok) throw new Error('expected a refusal')
    expect(r.formula).toMatch(/cantilever/i)
    expect(r.reason).toMatch(/length/i)
    expect(r.inputs.lengthMm).toEqual({ value: 0, unit: 'mm' })
  })
})

