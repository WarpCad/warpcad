// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Stress concentration factors from published chart fits (`TODO/FIND-core-137`,
 * `docs/decisions/3d-print-analysis.md`, "Sharp inside corner"): σ_peak = K_t·σ_nominal.
 *
 * - {@link shoulderFilletBendingKt}: a flat bar stepped from depth D down to d with a fillet of
 *   radius r on each side (opposite shoulder fillets), in bending.
 * - {@link holeInTensionKt}: a central circular hole of diameter d in a plate of width W, in
 *   tension, on the net section.
 *
 * Both fits are Pilkey's cubic polynomials to Peterson's charts: W. D. Pilkey, *Formulas for
 * Stress, Strain, and Structural Matrices*, 2nd ed., Wiley, 2005 (the charts themselves are in
 * Pilkey & Pilkey, *Peterson's Stress Concentration Factors*, 3rd ed., Wiley, 2008). The
 * coefficients were read from the transcription at amesweb.info on 2026-12-22 (URLs in each
 * `source`); the shoulder fit was checked against Peterson's chart at D/d = 1.25, r/d = 0.125
 * (K_t ≈ 1.63) and the hole fit against Howland's 3.0 and 2.16.
 *
 * **Outside the chart** the input is clamped to the chart's edge, the clamped value is reported
 * beside the true one, and the result is flagged (`validity.inRange` false) with what the clamp
 * means: a sharper corner than the chart reads higher than the value returned.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/stressConcentration
 */

import { echoInputs, finish, firstReason, negative, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

const SHOULDER_SOURCE =
  'Pilkey, Formulas for Stress, Strain, and Structural Matrices, 2nd ed. (Wiley, 2005): stepped flat bar with opposite ' +
  'shoulder fillets in bending, cubic fit to Peterson’s chart (Pilkey & Pilkey, Peterson’s Stress Concentration ' +
  'Factors, 3rd ed., Wiley, 2008). Coefficients as transcribed at ' +
  'https://amesweb.info/stress-concentration-factor-calculator/shoulder-fillets-in-flat-bar.aspx, retrieved 2026-12-22'

const HOLE_SOURCE =
  'Pilkey, Formulas for Stress, Strain, and Structural Matrices, 2nd ed. (Wiley, 2005): central circular hole in a ' +
  'finite-width plate in tension, net section, cubic fit to Peterson’s chart from Howland’s solution (Pilkey & Pilkey, ' +
  'Peterson’s Stress Concentration Factors, 3rd ed., Wiley, 2008). Coefficients as transcribed at ' +
  'https://amesweb.info/stress-concentration-factor-calculator/central-circular-hole-in-plate.aspx, retrieved 2026-12-22'

/** The shoulder chart's range of h / r (step height over fillet radius). */
const H_OVER_R_MIN = 0.1
const H_OVER_R_MAX = 20
/** Where the shoulder fit changes from its lower to its upper coefficient set. */
const H_OVER_R_SPLIT = 2

/**
 * The four coefficients `[a, b, c]` of `a + b·√(h/r) + c·(h/r)`, for C1…C4, below and above
 * h/r = 2. Pilkey (2005), bending.
 */
const SHOULDER_BENDING = Object.freeze({
  low: Object.freeze([
    [1.006, 0.967, 0.013],
    [-0.27, -2.372, 0.708],
    [0.662, 1.157, -0.908],
    [-0.405, 0.249, -0.2],
  ]),
  high: Object.freeze([
    [1.058, 1.002, -0.038],
    [-3.652, 1.639, -0.436],
    [6.17, -5.687, 1.175],
    [-2.558, 3.046, -0.701],
  ]),
})

/**
 * @typedef {object} ShoulderInput
 * @property {number} largeDepthMm D, the deeper side of the step, mm.
 * @property {number} smallDepthMm d, the shallower side, mm (0 < d < D).
 * @property {number} filletRadiusMm r, mm (≥ 0; 0 is a sharp corner, clamped and flagged).
 * @property {number} [nominalStressMPa] σ_nom = 6·M / (t·d²) on the smaller depth, MPa; gives the peak.
 */

/**
 * @typedef {object} ShoulderResult
 * @property {number} kt
 * @property {number | null} hOverR h / r as given; `null` for a sharp corner (r = 0).
 * @property {number} hOverRUsed h / r after clamping to the chart, 0.1…20.
 * @property {number} twoHOverD 2h / D.
 * @property {number | null} peakStressMPa K_t·σ_nom; `null` without a nominal stress.
 */

/**
 * K_t for a filleted shoulder in a flat bar under bending, with h = (D − d) / 2:
 * K_t = C1 + C2·(2h/D) + C3·(2h/D)² + C4·(2h/D)³, the C's functions of h/r.
 *
 * @param {ShoulderInput} input
 * @returns {FormulaResult<ShoulderResult> | FormulaRefusal}
 */
export function shoulderFilletBendingKt({ largeDepthMm, smallDepthMm, filletRadiusMm, nominalStressMPa }) {
  const formula = 'Stress concentration, filleted shoulder in a flat bar, bending'
  const inputs = echoInputs({
    largeDepthMm: [largeDepthMm, 'mm'],
    smallDepthMm: [smallDepthMm, 'mm'],
    filletRadiusMm: [filletRadiusMm, 'mm'],
    nominalStressMPa: [nominalStressMPa, 'MPa'],
  })
  const reason = firstReason([
    notPositive(largeDepthMm, 'The larger depth D', 'mm'),
    notPositive(smallDepthMm, 'The smaller depth d', 'mm'),
    negative(filletRadiusMm, 'The fillet radius', 'mm'),
    nominalStressMPa === undefined ? null : notPositive(nominalStressMPa, 'The nominal stress', 'MPa'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  if (!(largeDepthMm > smallDepthMm)) {
    return refuse(formula, inputs, `There is no shoulder: the larger depth (${largeDepthMm} mm) must exceed the smaller (${smallDepthMm} mm).`)
  }
  const h = (largeDepthMm - smallDepthMm) / 2
  const hOverR = filletRadiusMm > 0 ? h / filletRadiusMm : null
  /** @type {string[]} */
  const flags = []
  let hOverRUsed = hOverR ?? H_OVER_R_MAX
  if (hOverR === null) {
    flags.push(
      `A sharp corner (r = 0) is beyond the chart: K_t is read at h/r = ${H_OVER_R_MAX}, and the true value is higher ` +
        '(it grows without bound as r goes to zero), so treat this as a lower bound and add a fillet.',
    )
  } else if (hOverR > H_OVER_R_MAX) {
    hOverRUsed = H_OVER_R_MAX
    flags.push(
      `h/r = ${round(hOverR)} is sharper than the chart’s ${H_OVER_R_MAX}: K_t is read at ${H_OVER_R_MAX}, and the true ` +
        'value is higher, so treat this as a lower bound.',
    )
  } else if (hOverR < H_OVER_R_MIN) {
    hOverRUsed = H_OVER_R_MIN
    flags.push(
      `h/r = ${round(hOverR)} is a gentler fillet than the chart’s ${H_OVER_R_MIN}: K_t is read at ${H_OVER_R_MIN}, ` +
        'which overstates it slightly (it tends to 1).',
    )
  }
  const twoHOverD = (2 * h) / largeDepthMm
  const set = hOverRUsed < H_OVER_R_SPLIT ? SHOULDER_BENDING.low : SHOULDER_BENDING.high
  const root = Math.sqrt(hOverRUsed)
  const [c1, c2, c3, c4] = set.map(([a, b, c]) => a + b * root + c * hOverRUsed)
  const kt = c1 + c2 * twoHOverD + c3 * twoHOverD ** 2 + c4 * twoHOverD ** 3
  return finish({
    formula,
    equation: 'K_t = C1 + C2·(2h/D) + C3·(2h/D)² + C4·(2h/D)³, h = (D − d)/2; σ_peak = K_t·σ_nom, σ_nom = 6·M / (t·d²)',
    source: SHOULDER_SOURCE,
    inputs,
    result: {
      kt,
      hOverR,
      hOverRUsed,
      twoHOverD,
      peakStressMPa: nominalStressMPa === undefined ? null : kt * nominalStressMPa,
    },
    limits: [
      `0.1 ≤ h/r ≤ 20 (the chart’s range); a fillet on both sides of the step.`,
      'The deeper section long enough to act as a shoulder, not a short collar: L/D > −2.05·(r/d − 0.025) + 2 (not checked).',
      'Linear elastic; a static peak, not a fatigue notch factor.',
    ],
    flags,
    assumptions: [
      'Opposite (symmetric) shoulder fillets: a step on one face only concentrates stress differently.',
      'A layer line at the root is a notch of its own and is not included.',
    ],
  })
}

/**
 * @typedef {object} HoleInput
 * @property {number} plateWidthMm W, mm.
 * @property {number} holeDiameterMm d, mm (0 < d < W).
 * @property {number} [loadN] The axial load, N; with `thicknessMm`, gives the nominal and peak stresses.
 * @property {number} [thicknessMm] The plate thickness t, mm.
 */

/**
 * @typedef {object} HoleResult
 * @property {number} kt On the net section.
 * @property {number} diameterToWidth d / W.
 * @property {number | null} nominalStressMPa P / ((W − d)·t); `null` without a load.
 * @property {number | null} peakStressMPa K_t·σ_nom; `null` without a load.
 */

/**
 * K_t for a central circular hole in a plate in tension, on the net section:
 * K_t = 3.000 − 3.140·(d/W) + 3.667·(d/W)² − 1.527·(d/W)³, 0 ≤ d/W ≤ 1.
 *
 * @param {HoleInput} input
 * @returns {FormulaResult<HoleResult> | FormulaRefusal}
 */
export function holeInTensionKt({ plateWidthMm, holeDiameterMm, loadN, thicknessMm }) {
  const formula = 'Stress concentration, central hole in a plate, tension'
  const inputs = echoInputs({
    plateWidthMm: [plateWidthMm, 'mm'],
    holeDiameterMm: [holeDiameterMm, 'mm'],
    loadN: [loadN, 'N'],
    thicknessMm: [thicknessMm, 'mm'],
  })
  const reason = firstReason([
    notPositive(plateWidthMm, 'The plate width', 'mm'),
    notPositive(holeDiameterMm, 'The hole diameter', 'mm'),
    loadN === undefined ? null : notPositive(loadN, 'The load', 'N'),
    thicknessMm === undefined ? null : notPositive(thicknessMm, 'The plate thickness', 'mm'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  if (!(holeDiameterMm < plateWidthMm)) {
    return refuse(formula, inputs, `The hole (${holeDiameterMm} mm) must be narrower than the plate (${plateWidthMm} mm); nothing is left to carry the load.`)
  }
  if (loadN !== undefined && thicknessMm === undefined) {
    return refuse(formula, inputs, 'A load was given without the plate thickness, in mm, so the nominal stress cannot be found.')
  }
  const x = holeDiameterMm / plateWidthMm
  const kt = 3 - 3.14 * x + 3.667 * x ** 2 - 1.527 * x ** 3
  const nominalStressMPa =
    loadN === undefined || thicknessMm === undefined ? null : loadN / ((plateWidthMm - holeDiameterMm) * thicknessMm)
  return finish({
    formula,
    equation: 'K_t = 3.000 − 3.140·(d/W) + 3.667·(d/W)² − 1.527·(d/W)³; σ_peak = K_t·P / ((W − d)·t)',
    source: HOLE_SOURCE,
    inputs,
    result: {
      kt,
      diameterToWidth: x,
      nominalStressMPa,
      peakStressMPa: nominalStressMPa === null ? null : kt * nominalStressMPa,
    },
    limits: ['0 ≤ d/W ≤ 1 (the fit’s range); the hole central, far from the plate’s ends; a plate in plane stress.'],
    flags: [],
    assumptions: [
      'K_t is on the net section: σ_nom = P / ((W − d)·t).',
      'Linear elastic; a static peak at the hole’s edge, not a fatigue notch factor.',
    ],
  })
}

/**
 * @param {number} value
 * @returns {string}
 */
function round(value) {
  return Number(value.toPrecision(3)).toString()
}
