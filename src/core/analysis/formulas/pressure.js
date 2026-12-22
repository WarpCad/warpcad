// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Hoop stress in a tube under internal pressure (`TODO/FIND-core-137`,
 * `docs/decisions/3d-print-analysis.md`, worked example 7).
 *
 * - {@link thinWallHoopStress}: σ = p·r / t, valid for r / t above about 10.
 * - {@link lameHoopStress}: Lamé's thick-wall σ = p·(r_o² + r_i²) / (r_o² − r_i²), the peak, at
 *   the bore, for any wall.
 * - {@link hoopStress}: Lamé when r / t is under 10, thin-wall otherwise, with both reported.
 *
 * **These return the stress only.** A printed part can burst along a layer without warning; the
 * fixed warning, the list of what is not modelled and the proof-test instruction belong to the
 * tool that reports a pressure load case (`ai-078`, the record's Safety section), in code, so no
 * model can soften them. Nothing here is phrased as a margin or an approval.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/pressure
 */

import { echoInputs, finish, firstReason, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

const SOURCE =
  'Young & Budynas, Roark’s Formulas for Stress and Strain, 7th ed. (McGraw-Hill, 2002), chapter 13: thin-walled ' +
  'pressure vessels, and thick-walled cylinders (Lamé)'

/** r / t below which the thin-wall formula is replaced by Lamé. */
const THIN_WALL_RATIO = 10

const NOT_MODELLED = 'Leakage through layers, creep under held pressure, layer adhesion and threads are not modelled.'

/**
 * @typedef {object} PressureInput
 * @property {number} pressureMPa The internal gauge pressure, MPa (0.5 MPa = 5 bar).
 * @property {number} innerRadiusMm The bore radius, mm.
 * @property {number} wallThicknessMm mm.
 */

/**
 * @typedef {object} HoopResult
 * @property {number} hoopStressMPa MPa.
 * @property {number} radiusToThickness r_i / t.
 * @property {string} maxStressAt
 */

/**
 * The echoed inputs, and the reason they cannot make a tube or `null`.
 *
 * @param {PressureInput} input
 * @returns {{ inputs: Record<string, import('./common.js').Quantity>, reason: string | null }}
 */
function check({ pressureMPa, innerRadiusMm, wallThicknessMm }) {
  const inputs = echoInputs({
    pressureMPa: [pressureMPa, 'MPa'],
    innerRadiusMm: [innerRadiusMm, 'mm'],
    wallThicknessMm: [wallThicknessMm, 'mm'],
  })
  const reason = firstReason([
    notPositive(pressureMPa, 'The pressure', 'MPa'),
    notPositive(innerRadiusMm, 'The bore radius', 'mm'),
    notPositive(wallThicknessMm, 'The wall thickness', 'mm'),
  ])
  return { inputs, reason }
}

/**
 * Thin-wall hoop stress, σ = p·r / t. Refused for a wall thicker than the bore radius (use
 * {@link lameHoopStress}); flagged when r / t is under 10.
 *
 * @param {PressureInput} input
 * @returns {FormulaResult<HoopResult> | FormulaRefusal}
 */
export function thinWallHoopStress(input) {
  const formula = 'Hoop stress, thin wall'
  const { inputs, reason } = check(input)
  if (reason) return refuse(formula, inputs, reason)
  const { pressureMPa: p, innerRadiusMm: r, wallThicknessMm: t } = input
  if (t > r) {
    return refuse(
      formula,
      inputs,
      `The wall (${t} mm) is thicker than the bore radius (${r} mm), far outside the thin-wall formula; use Lamé’s thick-wall formula.`,
    )
  }
  const ratio = r / t
  /** @type {string[]} */
  const flags = []
  if (ratio < THIN_WALL_RATIO) {
    flags.push(`r/t = ${ratio.toFixed(2)} is under ${THIN_WALL_RATIO}: the wall is thick and this reads low; Lamé’s formula applies.`)
  }
  return finish({
    formula,
    equation: 'σ = p·r / t',
    source: SOURCE,
    inputs,
    result: { hoopStressMPa: (p * r) / t, radiusToThickness: ratio, maxStressAt: 'through the wall (uniform, thin wall)' },
    limits: [`r/t above about ${THIN_WALL_RATIO}; a long closed tube, away from its ends and fittings.`],
    flags,
    assumptions: ['Linear elastic, a solid wall.', NOT_MODELLED],
  })
}

/**
 * Lamé's thick-wall hoop stress at the bore, where it peaks:
 * σ = p·(r_o² + r_i²) / (r_o² − r_i²), r_o = r_i + t.
 *
 * @param {PressureInput} input
 * @returns {FormulaResult<HoopResult> | FormulaRefusal}
 */
export function lameHoopStress(input) {
  const formula = 'Hoop stress, thick wall (Lamé)'
  const { inputs, reason } = check(input)
  if (reason) return refuse(formula, inputs, reason)
  const { pressureMPa: p, innerRadiusMm: ri, wallThicknessMm: t } = input
  const ro = ri + t
  return finish({
    formula,
    equation: 'σ = p·(r_o² + r_i²) / (r_o² − r_i²)',
    source: SOURCE,
    inputs,
    result: {
      hoopStressMPa: (p * (ro ** 2 + ri ** 2)) / (ro ** 2 - ri ** 2),
      radiusToThickness: ri / t,
      maxStressAt: 'the bore (inner surface)',
    },
    limits: ['Any wall thickness; a long tube away from its ends; open ends (axial stress not included).'],
    flags: [],
    assumptions: ['Linear elastic, a solid wall.', NOT_MODELLED],
  })
}

/**
 * @typedef {HoopResult & { thinWallHoopStressMPa: number }} PickedHoopResult
 */

/**
 * The hoop stress by the formula that fits the wall: Lamé when r / t is under 10, thin-wall
 * otherwise. `thinWallHoopStressMPa` is p·r / t either way, for comparison.
 *
 * @param {PressureInput} input
 * @returns {FormulaResult<PickedHoopResult> | FormulaRefusal}
 */
export function hoopStress(input) {
  const { inputs, reason } = check(input)
  if (reason) return refuse('Hoop stress', inputs, reason)
  const { pressureMPa: p, innerRadiusMm: r, wallThicknessMm: t } = input
  const picked = r / t < THIN_WALL_RATIO ? lameHoopStress(input) : thinWallHoopStress(input)
  if (!picked.ok) return picked
  return { ...picked, result: { ...picked.result, thinWallHoopStressMPa: (p * r) / t } }
}
