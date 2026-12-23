// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The sustained-load allowable of a printed part for a given time under load and temperature
 * (`TODO/FIND-core-144`). A printed plastic does not fail on the day it is loaded; it fails after
 * months at a stress well below its short-term strength. This turns "held for this long" into a
 * stress, as a range with its source, never a single number.
 *
 * ## Where the numbers come from
 *
 * Only data the decision record cites (`docs/decisions/3d-print-analysis.md`, "Material figures"):
 *
 * - **PLA** has creep-rupture points at 30 °C (Molina et al. 2018): 30 MPa lasted 1.11 h, 20 MPa
 *   52.84 h, 10 MPa 723.16 h. The allowable for a time is read off a straight line through them on
 *   log-log axes (a power law, t ∝ σ^−n), point to point between the data and continuing the slope
 *   of the two longest points past 723.16 h, which is an extrapolation and is flagged. That slope
 *   is the record's n = 3.77; it gives 7.46 MPa at three months and 6.21 at six.
 * - **PETG** has no creep test longer than 20 h. The record borrows PLA's month-scale knock-down
 *   (0.143, range 0.119 to 0.5, the top being a short-term result) and says it is an assumption.
 *   That figure is returned for every duration; for a short load it is cautious.
 *
 * The stress range comes from the short-term strength range, since the paper reports no strength
 * of its own (the record divides by this table's strength). Orientation is not modelled here; the
 * caller multiplies {@link CreepResult.fractionOfStrength} by an oriented strength from
 * `../materials.js` if it needs to.
 *
 * ## Temperature
 *
 * The same rule as `../materials.js`: at or above the heat-deflection value the part is refused;
 * inside the heat-deflection range the low end of the allowable is zero; below that no derating is
 * modelled. PLA's data are at 30 °C and the record cites no temperature dependence, so a warmer
 * part carries a note and not a derating. Higher temperature therefore never raises the allowable.
 *
 * ## Sag
 *
 * The record cites no creep strain against time (no time-dependent modulus), so there is no sag
 * multiplier here and none is estimated. {@link CreepResult.sagMultiplier} is `null` with the
 * reason; a follow-up adds it when a source is found.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/life/creep
 */

import { materialOf } from '../materials.js'

/** @typedef {import('../materialData.js').Figure} Figure */
/** @typedef {import('../materialData.js').MaterialRow} MaterialRow */
/** @typedef {import('../massProperties.js').Refusal} Refusal */

/**
 * @typedef {object} Band
 * @property {number} value
 * @property {number} min
 * @property {number} max
 * @property {string} source
 */

/**
 * @typedef {object} CreepRequest
 * @property {string} material A material id (`pla`, `petg`).
 * @property {number} durationHours How long the load is held, hours; above 0.
 * @property {number} [temperatureC] The part's temperature, °C. Omitted: not checked.
 */

/**
 * @typedef {object} CreepResult
 * @property {true} ok
 * @property {string} materialId
 * @property {string} name
 * @property {number} durationHours
 * @property {Band} allowableStressMpa In-plane sustained stress, MPa, no safety factor.
 * @property {Band} fractionOfStrength The same over the short-term in-plane strength.
 * @property {boolean} extrapolated True when the duration is past the longest cited test (PLA, 723.16 h).
 * @property {boolean} borrowed True when the figure is another plastic's, stated as an assumption (PETG).
 * @property {null} sagMultiplier No source for it; see the module comment.
 * @property {string} sagNote
 * @property {false} safetyFactorApplied
 * @property {string[]} assumptions
 */

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @param {string} source
 * @returns {Band}
 */
function band(value, min, max, source) {
  return { value, min, max, source }
}

/**
 * The stress a PLA part may hold for `hours`, MPa: log-log interpolation through the cited
 * rupture points, the slope of the two longest continued beyond them. Decreasing in `hours`.
 *
 * @param {ReadonlyArray<Readonly<{ stressMpa: number, hours: number }>>} points Ascending in hours.
 * @param {number} hours At least the first point's hours.
 * @returns {number} MPa
 */
function ruptureStressMpa(points, hours) {
  let i = 0
  while (i < points.length - 2 && hours > points[i + 1].hours) i++
  const a = points[i]
  const b = points[i + 1]
  const slope = Math.log(b.stressMpa / a.stressMpa) / Math.log(b.hours / a.hours)
  return a.stressMpa * Math.exp(slope * Math.log(hours / a.hours))
}

/**
 * The sustained allowable stress for a load held for a duration. Refuses an unknown material, a
 * material with no creep data, a duration that is not above zero (and, for PLA, one shorter than the
 * shortest cited test), a non-finite temperature, and a temperature at or above the softening
 * point.
 *
 * @param {CreepRequest} request
 * @returns {CreepResult | Refusal}
 */
export function creepAllowable(request) {
  const found = materialOf(request?.material)
  if (!found.ok) return { ok: false, reason: found.reason }
  const m = found.material
  const { durationHours, temperatureC } = request

  if (typeof durationHours !== 'number' || !Number.isFinite(durationHours) || durationHours <= 0) {
    return { ok: false, reason: `The duration must be a number of hours above 0; got ${durationHours}.` }
  }
  if (temperatureC !== undefined && !Number.isFinite(temperatureC)) {
    return { ok: false, reason: `The temperature must be a number of °C; got ${temperatureC}.` }
  }
  const hdt = m.heatDeflectionC
  if (temperatureC !== undefined && temperatureC >= hdt.value) {
    return {
      ok: false,
      reason: `At ${temperatureC} °C ${m.name} is at or above its heat-deflection (softening) temperature of ${hdt.value} °C: no creep allowable is given.`,
    }
  }

  const T = m.tensileStrengthMpa
  const assumptions = [
    'The allowable is for a load held the whole time, at constant stress, on a solid part, in the layer plane; orientation, infill and a safety factor are the caller’s.',
    'Creep rupture is not the only sustained failure: a bracket can sag past use well below rupture, and no sag figure is cited.',
  ]
  let extrapolated = false
  let borrowed = false
  /** @type {number} */ let fValue
  /** @type {number} */ let fMin
  /** @type {number} */ let fMax
  let source

  if (m.creep) {
    const points = m.creep.rupture
    const shortest = points[0].hours
    if (durationHours < shortest) {
      return {
        ok: false,
        reason: `No cited ${m.name} creep test is shorter than ${shortest} h, so there is no creep allowable for ${durationHours} h: use the short-term allowable.`,
      }
    }
    const longest = points[points.length - 1].hours
    const stress = ruptureStressMpa(points, durationHours)
    extrapolated = durationHours > longest
    fValue = stress / T.value
    fMin = stress / T.max
    fMax = stress / T.min
    source = `Power law through the creep-rupture points of ${m.creep.source}; strength range from the material table.`
    if (extrapolated) {
      assumptions.push(`${durationHours} h is past the longest cited test (${longest} h at ${m.creep.temperatureC} °C): the slope of the two longest points is continued, an extrapolation.`)
    }
    if (temperatureC !== undefined && temperatureC > m.creep.temperatureC) {
      assumptions.push(`The data were taken at ${m.creep.temperatureC} °C and none is cited for ${temperatureC} °C, so no derating is applied for the warmer part; expect a lower allowable.`)
    }
  } else {
    // A row with no rupture points of its own (PETG): the table's knock-down, which the record says is borrowed,
    // applies to any duration; it is the month-scale figure.
    borrowed = true
    const k = m.creepFactor
    fValue = k.value
    fMin = k.min
    fMax = k.max
    source = k.source
    assumptions.push(`No ${m.name} creep test longer than 20 h was found. This is PLA’s month-scale knock-down applied as an assumption; for a load held less than a month it is cautious.`)
  }

  let stressMin = fMin * T.min
  if (temperatureC !== undefined && temperatureC >= hdt.min) {
    stressMin = 0
    assumptions.push(`At ${temperatureC} °C ${m.name} is inside the range of its softening temperature (${hdt.min}–${hdt.max} °C), so the low end is zero.`)
  }

  return {
    ok: true,
    materialId: m.id,
    name: m.name,
    durationHours,
    allowableStressMpa: band(fValue * T.value, stressMin, fMax * T.max, `${source} Strength: ${T.source}`),
    fractionOfStrength: band(fValue, stressMin === 0 ? 0 : fMin, fMax, source),
    extrapolated,
    borrowed,
    sagMultiplier: null,
    sagNote: 'No creep strain against time (time-dependent modulus) is cited in the decision record, so no sag multiplier is estimated.',
    safetyFactorApplied: false,
    assumptions,
  }
}
