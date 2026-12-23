// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { naca4 } from '../../../sketch/curves.js'
import { planformFromShape, planformFromSketchParams } from './planform.js'
import { wingLoads } from './loads.js'

/**
 * `TODO/FIND-core-146`: shear and bending moment along the span at a chosen load factor.
 *
 * The record's example (`docs/decisions/3d-print-analysis.md`, "2. Model aeroplane wing spar"): a
 * 1 kg aircraft in a 4 g pull-up needs 39 N of lift, about 20 N per half wing, and with an elliptic
 * load on a 0.5 m half span the root moment is 4/(3π) × 20 × 0.5 ≈ 4.2 N·m.
 */

const G = 9.80665

/** @param {any} input */
function loads(input) {
  const answer = wingLoads(input)
  if (!answer.ok) throw new Error(answer.reason)
  return answer.result
}

const ellipse = planformFromShape({ shape: 'ellipse', spanM: 1, rootChordM: 0.2 })
const flight = { airspeedMPerS: 20, densityKgPerM3: 1.225 }

describe('the record’s wing spar example: 1 kg, 4 g, an elliptic wing of 1 m span', () => {
  const result = loads({ planform: ellipse, flight, massKg: 1, loadFactor: 4 })

  it('needs 39 N of lift, about 20 N per half wing', () => {
    expect(result.liftN).toBeCloseTo(4 * 1 * G, 9)
    expect(result.halfWingLiftN).toBeCloseTo(2 * G, 9)
    expect(result.liftCoefficient).toBeCloseTo(result.liftN / (result.dynamicPressurePa * result.referenceAreaM2), 9)
  })

  it('puts the root moment within 2 % of the elliptic closed form, and near the record’s 4.2 N·m', () => {
    const closedForm = (4 / (3 * Math.PI)) * result.halfWingLiftN * 0.5
    expect(Math.abs(result.rootBendingMomentNm - closedForm) / closedForm).toBeLessThan(0.02)
    expect(Math.abs(result.rootBendingMomentNm - 4.2) / 4.2).toBeLessThan(0.03)
  })

  it('shear runs from the half wing’s lift at the root to nothing at the tip, and so does the moment', () => {
    const { yM, shearN, bendingMomentNm } = result.loads
    expect(yM[0]).toBe(0)
    expect(yM.at(-1)).toBeCloseTo(0.5, 12)
    expect(shearN[0]).toBeCloseTo(result.halfWingLiftN, 9)
    expect(result.rootShearN).toBeCloseTo(result.halfWingLiftN, 9)
    expect(shearN.at(-1)).toBe(0)
    expect(bendingMomentNm.at(-1)).toBe(0)
    expect(bendingMomentNm[0]).toBe(result.rootBendingMomentNm)
    for (let k = 1; k < yM.length; k++) {
      expect(shearN[k]).toBeLessThanOrEqual(shearN[k - 1] + 1e-12)
      expect(bendingMomentNm[k]).toBeLessThanOrEqual(bendingMomentNm[k - 1] + 1e-12)
    }
  })

  it('states the load factor, and that the flow is inviscid', () => {
    expect(result.loadFactor).toBe(4)
    expect(result.notes.join(' ')).toMatch(/inviscid/i)
  })
})

describe('load factor and planform', () => {
  it('a flat wing’s loads scale with the load factor', () => {
    const one = loads({ planform: ellipse, flight, massKg: 1, loadFactor: 1 })
    const four = loads({ planform: ellipse, flight, massKg: 1, loadFactor: 4 })
    expect(four.rootBendingMomentNm / one.rootBendingMomentNm).toBeCloseTo(4, 6)
  })

  it('a rectangle carries its lift further out than an ellipse, so its root moment is larger', () => {
    const rectangle = planformFromShape({ shape: 'trapezoid', spanM: 1, rootChordM: 0.157, tipChordM: 0.157 })
    const rect = loads({ planform: rectangle, flight, massKg: 1, loadFactor: 4 })
    const ell = loads({ planform: ellipse, flight, massKg: 1, loadFactor: 4 })
    expect(rect.rootBendingMomentNm).toBeGreaterThan(ell.rootBendingMomentNm)
    // Never past a uniform load's arm, a quarter of the span.
    expect(rect.rootBendingMomentNm).toBeLessThan(rect.halfWingLiftN * 0.25)
  })

  it('negative g bends the wing down', () => {
    const result = loads({ planform: ellipse, flight, massKg: 1, loadFactor: -1 })
    expect(result.rootBendingMomentNm).toBeLessThan(0)
  })

  it('dihedral changes the root moment by little, and the shear stays the half wing’s lift across the spar', () => {
    const dihedral = planformFromShape({ shape: 'trapezoid', spanM: 1, rootChordM: 0.15, tipChordM: 0.15, dihedralDeg: 5 })
    const flat = planformFromShape({ shape: 'trapezoid', spanM: 1, rootChordM: 0.15, tipChordM: 0.15 })
    const a = loads({ planform: dihedral, flight, massKg: 1, loadFactor: 4 })
    const b = loads({ planform: flat, flight, massKg: 1, loadFactor: 4 })
    expect(Math.abs(a.rootBendingMomentNm - b.rootBendingMomentNm) / b.rootBendingMomentNm).toBeLessThan(0.02)
    expect(a.rootShearN).toBeGreaterThan(0.99 * a.halfWingLiftN)
  })

  it('scenario 17’s wing panel, read from its sketch: a root moment near the elliptic estimate', () => {
    /** @param {number} chordMm @param {number} points */
    const airfoil = (chordMm, points) => ({
      id: `a${chordMm}`,
      kind: 'polyline',
      role: 'solid',
      closed: true,
      pointsMm: naca4('2412', chordMm, { points }),
      source: { curve: 'naca4', params: { code: '2412', chordMm, points }, atMm: [0, 0] },
    })
    const read = planformFromSketchParams({
      slices: [
        { id: 's1', zMm: 0, profiles: [airfoil(120, 80)] },
        { id: 's2', zMm: 200, offsetMm: [30, 0], rotateDeg: -2, profiles: [airfoil(70, 60)] },
      ],
      extrusion: { method: 'loft', resolution: 0 },
    })
    if (!read.ok) throw new Error(read.reason)
    const result = loads({ planform: read.planform, flight: { airspeedMPerS: 20, densityKgPerM3: 1.225 }, massKg: 0.1, loadFactor: 4 })
    expect(result.alphaDeg).toBeLessThan(12)
    const elliptic = (4 / (3 * Math.PI)) * result.halfWingLiftN * 0.2
    expect(Math.abs(result.rootBendingMomentNm - elliptic) / elliptic).toBeLessThan(0.15)
  })
})

describe('degenerate loads', () => {
  it('zero airspeed cannot carry a load: refused with a sentence', () => {
    const answer = wingLoads({ planform: ellipse, flight: { airspeedMPerS: 0 }, massKg: 1, loadFactor: 4 })
    expect(answer.ok).toBe(false)
    if (!answer.ok) expect(answer.reason).toMatch(/airspeed/)
  })

  it('zero g on a flat wing is zero shear and moment everywhere, not NaN', () => {
    const result = loads({ planform: ellipse, flight, massKg: 1, loadFactor: 0 })
    expect(result.rootBendingMomentNm).toBe(0)
    expect(result.loads.shearN.every((/** @type {number} */ v) => v === 0)).toBe(true)
    expect(result.loads.bendingMomentNm.every((/** @type {number} */ v) => v === 0)).toBe(true)
  })

  it('refuses a mass that is not a positive number, and a load factor that is not a number', () => {
    expect(wingLoads({ planform: ellipse, flight, massKg: 0, loadFactor: 4 }).ok).toBe(false)
    expect(wingLoads({ planform: ellipse, flight, massKg: 1, loadFactor: Number.NaN }).ok).toBe(false)
  })

  it('passes a planform refusal through (zero span)', () => {
    const answer = wingLoads({ planform: { stations: [{ yM: 0, chordM: 0.2 }, { yM: 0, chordM: 0.2 }] }, flight, massKg: 1, loadFactor: 4 })
    expect(answer.ok).toBe(false)
    if (!answer.ok) expect(answer.reason).toMatch(/span/)
  })
})
