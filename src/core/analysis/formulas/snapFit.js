// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cantilever snap-fit hooks of rectangular section (`TODO/FIND-core-137`,
 * `docs/decisions/3d-print-analysis.md`, worked example 5): the strain at the root for a given
 * deflection (compared with an allowable *strain*, not a stress), the force that deflection
 * takes, and the force to push the hook home.
 *
 * Source: Bayer MaterialScience (now Covestro), *Snap-Fit Joints for Plastics: A Design Guide*,
 * Table 1 (cantilever design types 1 and 2), "Deflection force" and "Mating force". The type 1
 * coefficient is the beam-theory 1.5 (Bayer prints its inverse, y = 0.67·ε·l²/h); type 2 is
 * Bayer's y = 1.09·ε·l²/h, the thickness falling linearly to half at the hook.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/snapFit
 */

import { echoInputs, finish, firstReason, negative, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

const SOURCE =
  'Bayer MaterialScience (Covestro), Snap-Fit Joints for Plastics: A Design Guide, Table 1 (cantilever design types 1 ' +
  'and 2), deflection force P = b·h²·E_s·ε / (6·l) and mating force W = P·(μ + tan α) / (1 − μ·tan α)'

/**
 * The taper of the arm, and ε = k·t·δ / L² for it.
 *
 * - `constant`: one section along the arm (Bayer design type 1), k = 1.5.
 * - `thicknessToHalf`: thickness falling linearly to half at the hook (type 2), k = 1 / 1.09.
 *
 * Bayer's type 3 (width to a quarter) is not offered: its coefficient was not confirmed from the
 * guide's text.
 *
 * @typedef {'constant' | 'thicknessToHalf'} SnapFitTaper
 */

/** @type {Readonly<Record<SnapFitTaper, { k: number, name: string, equation: string }>>} */
const TAPERS = Object.freeze({
  constant: { k: 1.5, name: 'constant section', equation: 'ε = 1.5·t·δ / L²' },
  thicknessToHalf: { k: 1 / 1.09, name: 'thickness tapering to half at the hook', equation: 'ε = t·δ / (1.09·L²)' },
})

/** Above this strain the linear beam formula is far outside its range: flagged. */
const LINEAR_STRAIN_LIMIT = 0.1

/**
 * @typedef {object} StrainInput
 * @property {number} thicknessMm t at the root, in the direction of deflection, mm.
 * @property {number} lengthMm L, from the root to the hook's contact point, mm.
 * @property {number} deflectionMm δ, the undercut the hook must pass, mm.
 * @property {SnapFitTaper} [taper='constant']
 */

/**
 * @typedef {object} StrainResult
 * @property {number} strainFraction ε at the root, a fraction (0.0267).
 * @property {number} strainPercent The same in percent (2.67).
 * @property {SnapFitTaper} taper
 */

/**
 * The root strain of a cantilever snap-fit bent through δ: ε = 1.5·t·δ / L² for a constant
 * section, ε = t·δ / (1.09·L²) for a thickness tapering to half.
 *
 * @param {StrainInput} input
 * @returns {FormulaResult<StrainResult> | FormulaRefusal}
 */
export function snapFitStrain({ thicknessMm, lengthMm, deflectionMm, taper = 'constant' }) {
  const inputs = echoInputs({
    thicknessMm: [thicknessMm, 'mm'],
    lengthMm: [lengthMm, 'mm'],
    deflectionMm: [deflectionMm, 'mm'],
  })
  const shape = Object.prototype.hasOwnProperty.call(TAPERS, taper) ? TAPERS[taper] : undefined
  if (!shape) {
    return refuse('Snap-fit root strain', inputs, `Unknown taper "${taper}"; use constant or thicknessToHalf.`)
  }
  const formula = `Snap-fit root strain, ${shape.name}`
  const reason = firstReason([
    notPositive(thicknessMm, 'The arm thickness', 'mm'),
    notPositive(lengthMm, 'The arm length', 'mm'),
    notPositive(deflectionMm, 'The deflection', 'mm'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  const strainFraction = (shape.k * thicknessMm * deflectionMm) / lengthMm ** 2
  /** @type {string[]} */
  const flags = []
  if (strainFraction > LINEAR_STRAIN_LIMIT) {
    flags.push(
      `A strain of ${(strainFraction * 100).toFixed(1)} % is far past the linear range the formula assumes (it is ` +
        `meant for a few percent); the arm would yield or break, and the number is only a sign of that.`,
    )
  }
  if (deflectionMm > lengthMm / 4) {
    flags.push('The deflection is more than a quarter of the length: a large deflection, which small-deflection theory overstates.')
  }
  return finish({
    formula,
    equation: shape.equation,
    source: SOURCE,
    inputs,
    result: { strainFraction, strainPercent: strainFraction * 100, taper },
    limits: [
      'Small deflection, linear elastic; a rectangular arm fixed rigidly at its root.',
      'The arm’s width tapering is not modelled; the thickness taper only as named.',
    ],
    flags,
    assumptions: [
      'Compare the result with an allowable strain (core-136’s oriented strength over modulus), not a stress.',
      'A soft root (the wall the arm grows from flexes) lowers the true strain; a sharp root corner raises the peak.',
      'Print lying down, so the beads run along the arm; across layers the allowable is far lower.',
    ],
  })
}

/**
 * @typedef {object} ForceInput
 * @property {number} widthMm b at the root, mm.
 * @property {number} thicknessMm h at the root, mm.
 * @property {number} lengthMm l, mm.
 * @property {number} strainFraction ε at the root as a fraction (0.0267), not percent.
 * @property {number} modulusMPa The secant modulus at that strain, MPa (the tensile modulus is an upper bound).
 */

/**
 * The force at the hook that bends the arm to strain ε: P = b·h²·E·ε / (6·l). It holds for
 * either taper, since the root moment is P·l and the root stress E·ε.
 *
 * @param {ForceInput} input
 * @returns {FormulaResult<{ deflectionForceN: number }> | FormulaRefusal}
 */
export function snapFitDeflectionForce({ widthMm, thicknessMm, lengthMm, strainFraction, modulusMPa }) {
  const formula = 'Snap-fit deflection force'
  const inputs = echoInputs({
    widthMm: [widthMm, 'mm'],
    thicknessMm: [thicknessMm, 'mm'],
    lengthMm: [lengthMm, 'mm'],
    strainFraction: [strainFraction, '1'],
    modulusMPa: [modulusMPa, 'MPa'],
  })
  const reason = firstReason([
    notPositive(widthMm, 'The arm width', 'mm'),
    notPositive(thicknessMm, 'The arm thickness', 'mm'),
    notPositive(lengthMm, 'The arm length', 'mm'),
    notPositive(strainFraction, 'The strain', 'a fraction'),
    notPositive(modulusMPa, 'The modulus', 'MPa'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  if (strainFraction >= 1) {
    return refuse(
      formula,
      inputs,
      `A strain of ${strainFraction} is 100 % or more; give it as a fraction (0.0267), not a percent (2.67).`,
    )
  }
  return finish({
    formula,
    equation: 'P = b·h²·E·ε / (6·l)',
    source: SOURCE,
    inputs,
    result: { deflectionForceN: (widthMm * thicknessMm ** 2 * modulusMPa * strainFraction) / (6 * lengthMm) },
    limits: ['A rectangular arm; linear elastic up to ε; the load at the hook’s contact point.'],
    flags: [],
    assumptions: ['Bayer uses the secant modulus at ε; a tensile modulus reads the force high.'],
  })
}

/**
 * @typedef {object} MatingInput
 * @property {number} deflectionForceN P, N.
 * @property {number} frictionCoefficient μ between the two parts (≥ 0).
 * @property {number} matingAngleDeg α, the hook's lead-in angle, degrees (0 < α < 90).
 */

/**
 * The push to assemble: W = P·(μ + tan α) / (1 − μ·tan α). When μ·tan α ≥ 1 the hook locks and
 * no push can assemble it; that is a reason, not an infinite force.
 *
 * @param {MatingInput} input
 * @returns {FormulaResult<{ matingForceN: number }> | FormulaRefusal}
 */
export function snapFitMatingForce({ deflectionForceN, frictionCoefficient, matingAngleDeg }) {
  const formula = 'Snap-fit mating force'
  const inputs = echoInputs({
    deflectionForceN: [deflectionForceN, 'N'],
    frictionCoefficient: [frictionCoefficient, '1'],
    matingAngleDeg: [matingAngleDeg, '°'],
  })
  const reason = firstReason([
    notPositive(deflectionForceN, 'The deflection force', 'N'),
    negative(frictionCoefficient, 'The friction coefficient', 'a ratio'),
    notPositive(matingAngleDeg, 'The mating angle', 'degrees'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  if (!(matingAngleDeg < 90)) {
    return refuse(formula, inputs, `The mating angle must be under 90°; got ${matingAngleDeg}°.`)
  }
  const tan = Math.tan((matingAngleDeg * Math.PI) / 180)
  const denominator = 1 - frictionCoefficient * tan
  if (!(denominator > 1e-9)) {
    return refuse(
      formula,
      inputs,
      `The hook locks: μ·tan α = ${(frictionCoefficient * tan).toFixed(2)} is 1 or more, so no push assembles it. ` +
        'Use a shallower lead-in angle.',
    )
  }
  return finish({
    formula,
    equation: 'W = P·(μ + tan α) / (1 − μ·tan α)',
    source: SOURCE,
    inputs,
    result: { matingForceN: (deflectionForceN * (frictionCoefficient + tan)) / denominator },
    limits: ['0 < α < 90°, μ·tan α < 1; the lead-in a straight ramp.'],
    flags: [],
    assumptions: ['Separation uses the same equation with the return angle in place of the lead-in angle.'],
  })
}
