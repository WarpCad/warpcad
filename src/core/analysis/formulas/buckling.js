// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Euler column buckling (`TODO/FIND-core-137`, `docs/decisions/3d-print-analysis.md`, worked
 * example 8): P_cr = π²·E·I / (K·L)².
 *
 * **K has no default.** The end condition moves the answer by a factor of 16 between fixed–fixed
 * and fixed–free, more than any material choice, so the caller must state it: 1 pinned at both
 * ends, 2 fixed at one end and free at the other, 0.5 fixed at both, 0.7 fixed and pinned.
 *
 * **Euler applies only to a slender column.** Below the transition slenderness
 * λ_c = π·√(2·E / S) (the tangent point of the Johnson parabola, Shigley ch. 4), a column
 * crushes or yields before it buckles elastically, and Euler overstates its strength. Such a
 * column is a reason, with both slendernesses, not a number.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/buckling
 */

import { echoInputs, finish, firstReason, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

const SOURCE =
  'Euler (1744); Budynas & Nisbett, Shigley’s Mechanical Engineering Design, 10th ed. (McGraw-Hill, 2015), ch. 4: ' +
  'long columns with central loading, and the Johnson parabola’s tangent point (l/k)₁ = (2π²·E / S_y)^½'

const END_CONDITIONS =
  'Give the effective-length factor K: 1 pinned at both ends, 2 fixed at one end and free at the other, ' +
  '0.5 fixed at both ends, 0.7 fixed at one end and pinned at the other.'

/**
 * @typedef {object} EulerInput
 * @property {number} modulusMPa E, MPa (along the column's axis, for a printed part).
 * @property {number} secondMomentMm4 The smaller I of the section, mm⁴ (it buckles about its weak axis).
 * @property {number} areaMm2 A, mm²; with I gives the radius of gyration.
 * @property {number} lengthMm L, between the ends, mm.
 * @property {number} strengthMPa The compressive yield or crushing strength, MPa, for the slenderness limit.
 * @property {number} effectiveLengthFactor K. Required; no default.
 */

/**
 * @typedef {object} EulerResult
 * @property {number} criticalLoadN P_cr, N.
 * @property {number} criticalStressMPa P_cr / A, MPa.
 * @property {number} radiusOfGyrationMm √(I / A), mm.
 * @property {number} slenderness K·L / r.
 * @property {number} transitionSlenderness π·√(2·E / S); Euler applies above it.
 */

/**
 * The Euler buckling load of a straight, centrally loaded column.
 *
 * @param {EulerInput} input
 * @returns {FormulaResult<EulerResult> | (FormulaRefusal & { slenderness?: number, transitionSlenderness?: number })}
 */
export function eulerBuckling({ modulusMPa, secondMomentMm4, areaMm2, lengthMm, strengthMPa, effectiveLengthFactor }) {
  const formula = 'Euler column buckling'
  const inputs = echoInputs({
    modulusMPa: [modulusMPa, 'MPa'],
    secondMomentMm4: [secondMomentMm4, 'mm⁴'],
    areaMm2: [areaMm2, 'mm²'],
    lengthMm: [lengthMm, 'mm'],
    strengthMPa: [strengthMPa, 'MPa'],
    effectiveLengthFactor: [effectiveLengthFactor, '1'],
  })
  if (effectiveLengthFactor === undefined) return refuse(formula, inputs, `No end condition was given. ${END_CONDITIONS}`)
  const reason = firstReason([
    typeof effectiveLengthFactor === 'number' && Number.isFinite(effectiveLengthFactor) && effectiveLengthFactor > 0
      ? null
      : `The effective-length factor must be greater than zero; got ${effectiveLengthFactor}. ${END_CONDITIONS}`,
    notPositive(modulusMPa, 'The modulus', 'MPa'),
    notPositive(secondMomentMm4, 'The second moment of area', 'mm⁴'),
    notPositive(areaMm2, 'The section area', 'mm²'),
    notPositive(lengthMm, 'The column length', 'mm'),
    notPositive(strengthMPa, 'The strength', 'MPa'),
  ])
  if (reason) return refuse(formula, inputs, reason)

  const K = effectiveLengthFactor
  const radiusOfGyrationMm = Math.sqrt(secondMomentMm4 / areaMm2)
  const slenderness = (K * lengthMm) / radiusOfGyrationMm
  const transitionSlenderness = Math.PI * Math.sqrt((2 * modulusMPa) / strengthMPa)
  if (slenderness < transitionSlenderness) {
    return {
      ...refuse(
        formula,
        inputs,
        `Too stocky for Euler: the slenderness K·L/r is ${slenderness.toFixed(1)}, below the ${transitionSlenderness.toFixed(1)} ` +
          'where Euler applies, so the column would crush or yield before it buckles. Check its compressive stress, ' +
          'or the Johnson formula, instead.',
      ),
      slenderness,
      transitionSlenderness,
    }
  }
  const criticalLoadN = (Math.PI ** 2 * modulusMPa * secondMomentMm4) / (K * lengthMm) ** 2
  return finish({
    formula,
    equation: 'P_cr = π²·E·I / (K·L)²',
    source: SOURCE,
    inputs,
    result: {
      criticalLoadN,
      criticalStressMPa: criticalLoadN / areaMm2,
      radiusOfGyrationMm,
      slenderness,
      transitionSlenderness,
    },
    limits: [
      'Slenderness K·L/r above the transition π·√(2·E/S); below it the column crushes or yields first.',
      'A straight, prismatic column loaded through its centroid.',
    ],
    flags: [],
    assumptions: [
      `K = ${K}, as given: the end condition decides the answer more than the material does.`,
      'A perfect column: crookedness, an off-centre load and creep under a held load all lower the real buckling load.',
      'I is the smaller second moment of the section; buckling is about the weak axis.',
    ],
  })
}
