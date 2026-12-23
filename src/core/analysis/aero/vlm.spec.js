// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { nacaCamberLine, planformFromShape } from './planform.js'
import { solveWing } from './vlm.js'

/**
 * `TODO/FIND-core-146`: the vortex-lattice solver. Horseshoe vortices on the camber surface, the
 * left half the mirror image of the right, a dense solve. Inviscid and attached flow only.
 *
 * References:
 * - Prandtl's lifting line for an elliptic wing: a = 2π·AR/(AR + 2), an elliptic load, CDi = CL²/(π·AR).
 *   Lifting-surface theory, which a vortex lattice converges to, sits below it, by more the lower
 *   the aspect ratio: this solver reads 4.2 % under it at AR 8 and 3.0 % under at AR 10 (where it
 *   is 1.4 % under even Helmbold's lifting-surface estimate, 2πA/(2 + √(A² + 4))), and 2.3 % under
 *   at AR 12. So the elliptic wing here is AR 12, where the formula is a fair reference; the
 *   rectangular wings below check the solver against an accurate lifting-surface solution.
 * - E. O. Tuck, "Some accurate solutions of the lifting surface integral equation",
 *   J. Austral. Math. Soc. Ser. B 35 (1993) 127–144: Table 1 (p. 137), flat rectangular wings,
 *   C_L/α = 3.61205/rad at AR 4 and 4.58606/rad at AR 8; eq. 5.2 (p. 138), which Tuck states is
 *   within 1 % of the table from AR 3 up, gives 4.2156/rad at AR 6.
 * - Thin-airfoil theory: a NACA 2412 mean line has a zero-lift angle of −2.08°.
 */

const AIR = 1.225
const DEG = Math.PI / 180

/** @param {number} aspectRatio @param {Record<string, any>} [more] */
const rectangle = (aspectRatio, more = {}) =>
  planformFromShape({ shape: 'trapezoid', spanM: aspectRatio * 0.1, rootChordM: 0.1, tipChordM: 0.1, ...more })

/** @param {any} planform @param {Record<string, any>} [flight] @param {Record<string, any>} [panels] */
function solved(planform, flight = {}, panels) {
  const answer = solveWing({ planform, flight: { airspeedMPerS: 20, densityKgPerM3: AIR, alphaDeg: 5, ...flight }, panels })
  if (!answer.ok) throw new Error(answer.reason)
  return answer.result
}

/** Every number in the result is finite or null — never NaN. @param {unknown} value @param {string} [path] */
function expectNoNaN(value, path = 'result') {
  if (typeof value === 'number') expect(Number.isFinite(value), path).toBe(true)
  else if (Array.isArray(value) || ArrayBuffer.isView(value)) Array.from(/** @type {any} */ (value)).forEach((v, i) => expectNoNaN(v, `${path}[${i}]`))
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) expectNoNaN(v, `${path}.${k}`)
}

describe('an untwisted elliptic wing of aspect ratio 12 (lifting-line reference)', () => {
  const AR = 12
  const spanM = 1
  const rootChordM = (4 * spanM) / (Math.PI * AR)
  const planform = planformFromShape({ shape: 'ellipse', spanM, rootChordM })
  const result = solved(planform, { alphaDeg: 4 })

  it('has a lift-curve slope within 3 % of 2π·AR/(AR + 2)', () => {
    const reference = (2 * Math.PI * AR) / (AR + 2)
    expect(Math.abs(result.liftCurveSlopePerRad - reference) / reference).toBeLessThan(0.03)
    expect(result.aspectRatio).toBeCloseTo(AR, 2)
  })

  it('carries an elliptic spanwise load, within 2 % of its peak', () => {
    const { edgeYM, liftPerSpanNPerM } = result.span
    const s = spanM / 2
    const peak = (4 * result.liftN) / (Math.PI * spanM)
    // ∫√(1 − η²) dη, to compare each strip's average with the ellipse's average over the same strip.
    const F = (/** @type {number} */ eta) => 0.5 * (eta * Math.sqrt(1 - eta * eta) + Math.asin(eta))
    for (let j = 0; j < liftPerSpanNPerM.length; j++) {
      const a = edgeYM[j] / s
      const b = edgeYM[j + 1] / s
      const elliptic = (peak * (F(b) - F(a))) / (b - a)
      expect(Math.abs(liftPerSpanNPerM[j] - elliptic) / peak, `strip ${j} at y = ${edgeYM[j]}`).toBeLessThan(0.02)
    }
  })

  it('has the elliptic wing’s induced drag, CDi = CL²/(π·AR), within 2 %', () => {
    const reference = result.liftCoefficient ** 2 / (Math.PI * AR)
    expect(Math.abs(result.inducedDragCoefficient - reference) / reference).toBeLessThan(0.02)
    expect(result.spanEfficiency).toBeGreaterThan(0.98)
    expect(result.spanEfficiency).toBeLessThan(1.02)
  })

  it('solves a few hundred unknowns, and says it is inviscid with no stall', () => {
    expect(result.unknowns).toBeGreaterThanOrEqual(100)
    expect(result.unknowns).toBeLessThanOrEqual(500)
    expect(result.notes.join(' ')).toMatch(/inviscid/i)
    expect(result.notes.join(' ')).toMatch(/stall/i)
  })
})

describe('flat rectangular wings against Tuck’s lifting-surface solution (1993)', () => {
  it.each([
    [4, 3.61205, 'Table 1'],
    [6, 4.2156, 'eq. 5.2'],
    [8, 4.58606, 'Table 1'],
  ])('aspect ratio %i: C_L/α within 2 %% of %f/rad (%s)', (aspectRatio, reference) => {
    const result = solved(rectangle(aspectRatio))
    expect(Math.abs(result.liftCurveSlopePerRad - reference) / reference).toBeLessThan(0.02)
  })

  it('lift is the slope times the angle for a flat wing, and the lift force is q·S·CL', () => {
    const result = solved(rectangle(6), { alphaDeg: 3, airspeedMPerS: 15 })
    expect(result.liftCoefficient).toBeCloseTo(result.liftCurveSlopePerRad * Math.sin(3 * DEG), 6)
    const q = 0.5 * AIR * 15 ** 2
    expect(result.dynamicPressurePa).toBeCloseTo(q, 9)
    expect(result.liftN).toBeCloseTo(q * result.referenceAreaM2 * result.liftCoefficient, 9)
    expect(result.halfWingLiftN).toBeCloseTo(result.liftN / 2, 9)
    // A rectangle is less efficient than an ellipse.
    expect(result.spanEfficiency).toBeGreaterThan(0.85)
    expect(result.spanEfficiency).toBeLessThan(1)
  })
})

describe('camber, twist, sweep and dihedral', () => {
  it('a NACA 2412 mean line on an AR 10 wing lifts from −2.08° (thin-airfoil theory), ±0.15°', () => {
    const result = solved(rectangle(10, { camber: { naca: '2412' } }), { alphaDeg: 0 }, { spanwise: 30, chordwise: 8 })
    expect(Math.abs(result.zeroLiftAlphaDeg - -2.08)).toBeLessThan(0.15)
    expect(result.liftCoefficient).toBeGreaterThan(0)
  })

  it('camber given as a mean line reads the same as camber given as a code', () => {
    const byCode = solved(rectangle(6, { camber: { naca: '2412' } }), { alphaDeg: 0 })
    const byLine = solved(rectangle(6, { camber: nacaCamberLine('2412') }), { alphaDeg: 0 })
    expect(byLine.liftCoefficient).toBeCloseTo(byCode.liftCoefficient, 12)
  })

  it('washout lowers the lift and moves it inboard', () => {
    const plain = solved(rectangle(8))
    const washed = solved(rectangle(8, { tipTwistDeg: -4 }))
    expect(washed.liftCoefficient).toBeLessThan(plain.liftCoefficient)
    const tipShare = (/** @type {any} */ r) => r.span.liftPerSpanNPerM.at(-1) / r.span.liftPerSpanNPerM[0]
    expect(tipShare(washed)).toBeLessThan(tipShare(plain))
  })

  it('dihedral of 5° costs about cos Γ of the lift on the same projected planform, and sweep of 30° less than cos Λ', () => {
    // Each section sees the normal part of the flow, α·cos Γ; the span measured along the panels is
    // longer by 1/cos Γ, which gives a little back.
    const plain = solved(rectangle(8)).liftCurveSlopePerRad
    const dihedral = solved(rectangle(8, { dihedralDeg: 5 })).liftCurveSlopePerRad
    expect(Math.abs(dihedral / plain - Math.cos(5 * DEG))).toBeLessThan(0.003)
    expect(dihedral).toBeLessThan(plain)
    const swept = solved(rectangle(8, { sweepDeg: 30 })).liftCurveSlopePerRad
    expect(swept).toBeLessThan(plain)
    expect(swept / plain).toBeGreaterThan(Math.cos(30 * DEG))
  })

  it('solves for the angle that gives a lift coefficient asked for', () => {
    const result = solved(rectangle(6, { camber: { naca: '2412' } }), { alphaDeg: undefined, liftCoefficient: 0.6 })
    expect(result.liftCoefficient).toBeCloseTo(0.6, 9)
    const again = solved(rectangle(6, { camber: { naca: '2412' } }), { alphaDeg: result.alphaDeg })
    expect(again.liftCoefficient).toBeCloseTo(0.6, 9)
  })

  it('adds profile drag only from the coefficient given, and says so', () => {
    const without = solved(rectangle(6))
    expect(without.profileDragN).toBeNull()
    const withTable = solved(rectangle(6), { profileDragCoefficient: 0.015 })
    expect(withTable.profileDragN).toBeCloseTo(withTable.dynamicPressurePa * withTable.referenceAreaM2 * 0.015, 12)
    expect(withTable.notes.join(' ')).toMatch(/profile drag/i)
  })

  it('warns when a section works past the lift a real airfoil holds before it stalls', () => {
    const result = solved(rectangle(6), { alphaDeg: 18 })
    expect(result.maxSectionLiftCoefficient).toBeGreaterThan(1.2)
    expect(result.notes.join(' ')).toMatch(/stalled/i)
  })
})

describe('degenerate wings and conditions', () => {
  it('zero span is refused with a sentence', () => {
    const answer = solveWing({ planform: { stations: [{ yM: 0, chordM: 0.2 }, { yM: 0, chordM: 0.2 }] }, flight: { airspeedMPerS: 20, alphaDeg: 5 } })
    expect(answer.ok).toBe(false)
    if (!answer.ok) expect(answer.reason).toMatch(/span/)
  })

  it('a pointed tip (zero chord at the tip) solves, with a finite load at the tip', () => {
    const result = solved(planformFromShape({ shape: 'trapezoid', spanM: 1, rootChordM: 0.25, tipChordM: 0 }))
    expectNoNaN(result)
    expect(result.liftCoefficient).toBeGreaterThan(0)
    const lifting = (2 * Math.PI * result.aspectRatio) / (result.aspectRatio + 2)
    expect(result.liftCurveSlopePerRad).toBeGreaterThan(0.7 * lifting)
    expect(result.liftCurveSlopePerRad).toBeLessThan(1.02 * lifting)
    expect(result.span.liftPerSpanNPerM.at(-1)).toBeGreaterThanOrEqual(0)
  })

  it('zero airspeed: no force, but the coefficients are still those of the wing', () => {
    const still = solved(rectangle(6), { airspeedMPerS: 0 })
    const moving = solved(rectangle(6), { airspeedMPerS: 20 })
    expectNoNaN(still)
    expect(still.liftN).toBe(0)
    expect(still.inducedDragN).toBe(0)
    expect(still.liftCoefficient).toBeCloseTo(moving.liftCoefficient, 12)
  })

  it('one panel is one unknown, and still a sensible wing', () => {
    const result = solved(rectangle(6), {}, { spanwise: 1, chordwise: 1 })
    expect(result.unknowns).toBe(1)
    expectNoNaN(result)
    expect(result.liftCurveSlopePerRad).toBeGreaterThan(3)
    expect(result.liftCurveSlopePerRad).toBeLessThan(2 * Math.PI)
  })

  it('a wing with no camber at zero incidence has zero lift and zero drag, not NaN', () => {
    const result = solved(rectangle(6), { alphaDeg: 0 })
    expectNoNaN(result)
    expect(result.liftN).toBe(0)
    expect(result.liftCoefficient).toBe(0)
    expect(result.inducedDragN).toBe(0)
    expect(result.spanEfficiency).toBeNull()
    expect(result.zeroLiftAlphaDeg).toBeCloseTo(0, 12)
  })

  it('two panels with a gap between them at the root (a fuselage) read their induced drag from the discrete wake', () => {
    const gapped = { stations: [{ yM: 0.05, chordM: 0.1 }, { yM: 0.35, chordM: 0.1 }] }
    const whole = solved(rectangle(7))
    const result = solved(gapped)
    expectNoNaN(result)
    // Less lift than the whole wing (no lift across the gap), and less efficient: each panel's root
    // sheds a vortex too. Two AR 3 panels far apart would read e ≈ 3/8.17 ≈ 0.36 on the whole span;
    // close together their root vortices partly cancel, so a little more.
    expect(result.liftN).toBeLessThan(whole.liftN)
    expect(result.spanEfficiency).toBeLessThan(/** @type {number} */ (whole.spanEfficiency))
    expect(result.spanEfficiency).toBeGreaterThan(0.36)
    // A vanishing gap reads what the sine series reads for the whole wing, to the discrete sum's
    // O(1/N) over-read (about 2 % at 40 strips).
    const hairline = solved({ stations: [{ yM: 1e-7, chordM: 0.1 }, { yM: 0.35, chordM: 0.1 }] })
    expect(Math.abs(/** @type {number} */ (hairline.spanEfficiency) / /** @type {number} */ (whole.spanEfficiency) - 1)).toBeLessThan(0.03)
  })

  it('refuses a flight condition it cannot read', () => {
    const planform = rectangle(6)
    expect(solveWing({ planform, flight: { airspeedMPerS: -1, alphaDeg: 0 } }).ok).toBe(false)
    expect(solveWing({ planform, flight: { airspeedMPerS: 10 } }).ok).toBe(false)
    expect(solveWing({ planform, flight: { airspeedMPerS: 10, alphaDeg: 2, liftCoefficient: 0.5 } }).ok).toBe(false)
    expect(solveWing({ planform, flight: { airspeedMPerS: 10, alphaDeg: 2 }, panels: { spanwise: 0, chordwise: 4 } }).ok).toBe(false)
    expect(solveWing({ planform, flight: { airspeedMPerS: 10, alphaDeg: 2 }, panels: { spanwise: 400, chordwise: 4 } }).ok).toBe(false)
  })
})
