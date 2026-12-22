// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The first bending frequency of a cantilever (`TODO/FIND-core-137`,
 * `docs/decisions/3d-print-analysis.md`, worked example 4), for keeping a motor's frequency away
 * from an arm's.
 *
 * - {@link cantileverFirstFrequency}: a bare uniform cantilever, the Euler–Bernoulli first mode,
 *   f = (β₁L)² / (2π)·√(E·I / (μ·L⁴)), β₁L = 1.8751, μ the mass per length.
 * - {@link cantileverFirstFrequencyWithTipMass}: with a mass at the tip, Rayleigh's estimate
 *   f ≈ (1/2π)·√(3·E·I / ((m_tip + 0.24·m_beam)·L³)), the record's formula: the tip stiffness
 *   3·E·I / L³ and 33/140 ≈ 0.24 of the beam's own mass lumped at the tip.
 *
 * Masses come in **grams** and are converted to **tonnes**, the mass unit of the N–mm–MPa system
 * (`gramsToTonnes`), so that √(N/mm ÷ t) is in rad/s.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/vibration
 */

import { echoInputs, finish, firstReason, negative, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

const SOURCE =
  'Blevins, Formulas for Natural Frequency and Mode Shape (Van Nostrand Reinhold, 1979; Krieger, 2001): the uniform ' +
  'clamped–free beam (β₁L = 1.87510) and the cantilever with an end mass by Rayleigh’s method (0.24 of the beam mass)'

/** β₁L for the first mode of a clamped–free beam. */
const BETA_1_L = 1.875104069

/** The share of the beam's mass that Rayleigh's method lumps at the tip, 33/140. */
const RAYLEIGH_BEAM_SHARE = 0.24

/**
 * Grams to tonnes: the N–mm–MPa system's mass unit (1 N = 1 t·mm/s²). 1 g = 1e-6 t.
 *
 * @param {number} grams
 * @returns {number} tonnes
 */
function gramsToTonnes(grams) {
  return grams * 1e-6
}

/**
 * @typedef {object} BareInput
 * @property {number} modulusMPa E, MPa.
 * @property {number} secondMomentMm4 I about the bending axis, mm⁴.
 * @property {number} lengthMm L, mm.
 * @property {number} beamMassG The beam's own mass, g (> 0): volume × density.
 */

/**
 * The first natural frequency of a uniform cantilever with nothing at its tip.
 *
 * @param {BareInput} input
 * @returns {FormulaResult<{ frequencyHz: number }> | FormulaRefusal}
 */
export function cantileverFirstFrequency({ modulusMPa, secondMomentMm4, lengthMm, beamMassG }) {
  const formula = 'Cantilever first bending frequency'
  const inputs = echoInputs({
    modulusMPa: [modulusMPa, 'MPa'],
    secondMomentMm4: [secondMomentMm4, 'mm⁴'],
    lengthMm: [lengthMm, 'mm'],
    beamMassG: [beamMassG, 'g'],
  })
  const reason = firstReason([
    notPositive(modulusMPa, 'The modulus', 'MPa'),
    notPositive(secondMomentMm4, 'The second moment of area', 'mm⁴'),
    notPositive(lengthMm, 'The length', 'mm'),
    notPositive(beamMassG, 'The beam’s mass', 'g'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  const massPerLengthTPerMm = gramsToTonnes(beamMassG) / lengthMm
  const frequencyHz =
    (BETA_1_L ** 2 / (2 * Math.PI)) * Math.sqrt((modulusMPa * secondMomentMm4) / (massPerLengthTPerMm * lengthMm ** 4))
  return finish({
    formula,
    equation: 'f = (1.8751)² / (2π)·√(E·I / (μ·L⁴)), μ = m_beam / L',
    source: SOURCE,
    inputs,
    result: { frequencyHz },
    limits: ['A uniform, slender beam (Euler–Bernoulli), rigidly clamped; small vibrations.'],
    flags: [],
    assumptions: [
      'A rigid clamp: a flexible mount lowers the frequency.',
      'Bending in the plane I is taken about; the other plane has its own frequency.',
    ],
  })
}

/**
 * @typedef {BareInput & { tipMassG: number }} TipMassInput
 * `beamMassG` may be 0 when `tipMassG` is not; `tipMassG` is the motor or load at the tip, g (≥ 0).
 */

/**
 * The first natural frequency of a cantilever carrying a mass at its tip, by Rayleigh's method.
 *
 * @param {TipMassInput} input
 * @returns {FormulaResult<{ frequencyHz: number, effectiveMassG: number }> | FormulaRefusal}
 */
export function cantileverFirstFrequencyWithTipMass({ modulusMPa, secondMomentMm4, lengthMm, beamMassG, tipMassG }) {
  const formula = 'Cantilever first bending frequency, with a tip mass'
  const inputs = echoInputs({
    modulusMPa: [modulusMPa, 'MPa'],
    secondMomentMm4: [secondMomentMm4, 'mm⁴'],
    lengthMm: [lengthMm, 'mm'],
    beamMassG: [beamMassG, 'g'],
    tipMassG: [tipMassG, 'g'],
  })
  const reason = firstReason([
    notPositive(modulusMPa, 'The modulus', 'MPa'),
    notPositive(secondMomentMm4, 'The second moment of area', 'mm⁴'),
    notPositive(lengthMm, 'The length', 'mm'),
    negative(beamMassG, 'The beam’s mass', 'g'),
    negative(tipMassG, 'The tip mass', 'g'),
  ])
  if (reason) return refuse(formula, inputs, reason)
  const effectiveMassG = tipMassG + RAYLEIGH_BEAM_SHARE * beamMassG
  if (!(effectiveMassG > 0)) {
    return refuse(formula, inputs, 'Both the beam’s mass and the tip mass are zero, so there is nothing to vibrate; give them in grams.')
  }
  const stiffnessNPerMm = (3 * modulusMPa * secondMomentMm4) / lengthMm ** 3
  const frequencyHz = Math.sqrt(stiffnessNPerMm / gramsToTonnes(effectiveMassG)) / (2 * Math.PI)
  return finish({
    formula,
    equation: 'f ≈ (1/2π)·√(3·E·I / ((m_tip + 0.24·m_beam)·L³))',
    source: SOURCE,
    inputs,
    result: { frequencyHz, effectiveMassG },
    limits: [
      'Rayleigh’s estimate: within about 1 % of the exact first mode with no tip mass, closer as the tip mass grows.',
      'A uniform, slender beam, rigidly clamped; the tip mass a point (its rotary inertia ignored).',
    ],
    flags: [],
    assumptions: [
      'A rigid clamp: a flexible mount lowers the frequency.',
      'Bending in the plane I is taken about; the other plane has its own frequency.',
    ],
  })
}
