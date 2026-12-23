// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cycles to failure of a printed part under an alternating stress, as a band (`TODO/FIND-core-144`).
 * A drone arm does not break in one load; it breaks after a million small shakes. FDM fatigue
 * scatters wildly, so this returns a range of lives with its source, never a single life.
 *
 * ## Where the numbers come from
 *
 * Only data the decision record cites (`docs/decisions/3d-print-analysis.md`, "Material figures"):
 *
 * - **PETG**: a Basquin curve, N = 10⁶ · (x / 0.17)^(−1/k) for a peak stress x as a fraction of
 *   the strength, through the record's two points (0.17 at 10⁶ cycles, 0.09 at 10⁷), measured at
 *   R = 0.2. Its scatter is the measured spread of life at 30 % of strength (79,271 to 193,323
 *   cycles), taken as the same factor at every stress. Data reach about 2·10⁵ cycles; a longer life
 *   is flagged `extrapolated`.
 * - **PLA**: the record cites three peak-stress fractions at 2·10⁶ cycles (0.09 at 99 % survival,
 *   the 0.1 design curve, 0.29 the highest median) and **no slope**. So no life is computed. The
 *   band says what is known: at or below 0.09 the part lasts at least 2·10⁶ cycles; above 0.29 it
 *   does not reach 2·10⁶; between them it could do either. An end with no cited bound is 0 (lower)
 *   or Infinity (upper), and `value` is `null`.
 *
 * ## Mean stress
 *
 * The data are at one stress ratio R (PLA's assumed 0, PETG's 0.2). A load with a different mean
 * is mapped to an equivalent peak at the data's R by the Goodman relation, a standard correction
 * not taken from the record: an alternating stress σa with mean σm is equivalent to the fully
 * reversed amplitude σa / (1 − σm/UTS); the data's own point (peak S at R) has the same form;
 * equating the two gives the equivalent peak fraction
 * x = a / ((1 − R)/2 + a (1 + R)/2), a = σa / (UTS − σm). A compressive mean is treated as zero
 * (no credit for it). The UTS range of the material table widens the band.
 *
 * ## Temperature
 *
 * The same rule as `./creep.js` and `../materials.js`: at or above the heat-deflection value the
 * part is refused; inside its range the low end of the life is 0; no derating below that.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/life/fatigue
 */

import { materialOf } from '../materials.js'

/** @typedef {import('../massProperties.js').Refusal} Refusal */

/**
 * @typedef {object} FatigueRequest
 * @property {string} material A material id (`pla`, `petg`).
 * @property {number} amplitudeMpa The alternating stress amplitude, MPa, at least 0 (half the peak-to-peak range).
 * @property {number} [meanMpa] The mean stress, MPa; omitted is 0. Below 0 counts as 0.
 * @property {number} [temperatureC] The part's temperature, °C. Omitted: not checked.
 */

/**
 * @typedef {object} CyclesBand
 * @property {number | null} value The central life, or `null` when no slope is cited. Infinity for an infinite life.
 * @property {number} min Lower end; 0 when nothing is cited.
 * @property {number} max Upper end; Infinity when nothing is cited.
 * @property {string} source
 */

/**
 * @typedef {object} FatigueResult
 * @property {true} ok
 * @property {string} materialId
 * @property {string} name
 * @property {boolean} infinite True for zero alternating stress.
 * @property {CyclesBand} cycles
 * @property {boolean} extrapolated True when the life is past the longest measured.
 * @property {{ value: number, min: number, max: number } | null} equivalentPeakFraction The mean-corrected peak stress over strength at the data's R; `null` when infinite.
 * @property {string} statement One sentence a person can read.
 * @property {false} safetyFactorApplied
 * @property {string[]} assumptions
 */

/**
 * The equivalent peak fraction at the data's stress ratio for an amplitude and a mean (see the
 * module comment, "Mean stress").
 *
 * @param {number} amplitudeMpa
 * @param {number} meanMpa At least 0.
 * @param {number} strengthMpa
 * @param {number} stressRatio The data's R.
 * @returns {number}
 */
function equivalentPeakFraction(amplitudeMpa, meanMpa, strengthMpa, stressRatio) {
  const a = amplitudeMpa / (strengthMpa - meanMpa)
  return a / ((1 - stressRatio) / 2 + (a * (1 + stressRatio)) / 2)
}

/**
 * The cycles to failure for an alternating stress, as a band. Refuses an unknown material, a
 * material with no fatigue data, a stress that is not a finite number at or above 0 (or a
 * non-finite mean), a peak stress at or above the strength (it fails on the first load), a
 * non-finite temperature, and a temperature at or above the softening point. Zero amplitude is
 * not a refusal: the life is infinite, and the result says so.
 *
 * @param {FatigueRequest} request
 * @returns {FatigueResult | Refusal}
 */
export function fatigueLife(request) {
  const found = materialOf(request?.material)
  if (!found.ok) return { ok: false, reason: found.reason }
  const m = found.material
  const { amplitudeMpa, temperatureC } = request
  const meanMpa = request.meanMpa ?? 0

  if (!m.fatigue) return { ok: false, reason: `No fatigue (S-N) data for ${m.name} in the table.` }
  if (typeof amplitudeMpa !== 'number' || !Number.isFinite(amplitudeMpa) || amplitudeMpa < 0) {
    return { ok: false, reason: `The stress amplitude must be a number of MPa at or above 0; got ${amplitudeMpa}.` }
  }
  if (!Number.isFinite(meanMpa)) return { ok: false, reason: `The mean stress must be a number of MPa; got ${meanMpa}.` }
  if (temperatureC !== undefined && !Number.isFinite(temperatureC)) {
    return { ok: false, reason: `The temperature must be a number of °C; got ${temperatureC}.` }
  }
  const hdt = m.heatDeflectionC
  if (temperatureC !== undefined && temperatureC >= hdt.value) {
    return {
      ok: false,
      reason: `At ${temperatureC} °C ${m.name} is at or above its heat-deflection (softening) temperature of ${hdt.value} °C: no fatigue life is given.`,
    }
  }

  const T = m.tensileStrengthMpa
  const data = m.fatigue
  const mean = Math.max(0, meanMpa)
  const assumptions = [
    `Peak stress as a fraction of the short-term in-plane strength (${T.min}–${T.max} MPa, value ${T.value}); the S-N data are for flat printed specimens at R = ${data.stressRatio}${m.id === 'pla' ? ' (assumed for the design curve, stated for the 0.29 median)' : ''}.`,
    mean !== meanMpa
      ? 'A compressive mean stress is treated as zero.'
      : 'Mean stress is corrected to the data’s stress ratio with the Goodman relation (not from the record).',
    'FDM fatigue depends on raster, layer adhesion, notches and surface far more than on the plastic: the band is wide for that reason, and a notch or a layer-line crack start is not modelled.',
  ]

  if (amplitudeMpa === 0) {
    return {
      ok: true,
      materialId: m.id,
      name: m.name,
      infinite: true,
      cycles: { value: Infinity, min: Infinity, max: Infinity, source: data.source },
      extrapolated: false,
      equivalentPeakFraction: null,
      statement: `With no alternating stress ${m.name} does not fatigue: the life is infinite. A steady load can still creep; check the sustained allowable.`,
      safetyFactorApplied: false,
      assumptions,
    }
  }

  const peak = amplitudeMpa + mean
  if (peak >= T.min) {
    return {
      ok: false,
      reason: `The peak stress ${peak} MPa is at or above ${m.name}'s short-term strength (low end ${T.min} MPa): it fails on the first load, so there is no fatigue life.`,
    }
  }

  const xHigh = equivalentPeakFraction(amplitudeMpa, mean, T.min, data.stressRatio)
  const xValue = equivalentPeakFraction(amplitudeMpa, mean, T.value, data.stressRatio)
  const xLow = equivalentPeakFraction(amplitudeMpa, mean, T.max, data.stressRatio)

  /** @type {CyclesBand} */
  let cycles
  let extrapolated = false
  let statement

  if (data.points.length >= 2 && data.scatter) {
    // Basquin through the two cited points: x = x1 (N / N1)^(-k), so N = N1 (x / x1)^(-1/k).
    const [p1, p2] = data.points
    const k = Math.log(p1.fractionOfStrength / p2.fractionOfStrength) / Math.log(p2.cycles / p1.cycles)
    const life = (/** @type {number} */ x) => p1.cycles * Math.pow(x / p1.fractionOfStrength, -1 / k)
    const ref = life(data.scatter.fractionOfStrength)
    const lo = data.scatter.cyclesMin / ref
    const hi = data.scatter.cyclesMax / ref
    cycles = {
      value: life(xValue),
      min: life(xHigh) * lo,
      max: life(xLow) * hi,
      source: `Basquin fit through ${p1.fractionOfStrength} at ${p1.cycles} and ${p2.fractionOfStrength} at ${p2.cycles} cycles; scatter from the measured ${data.scatter.cyclesMin}–${data.scatter.cyclesMax} cycles at ${data.scatter.fractionOfStrength} of strength. ${data.source}`,
    }
    if (temperatureC !== undefined && temperatureC >= hdt.min) cycles.min = 0
    extrapolated = data.measuredUpToCycles !== undefined && cycles.max > data.measuredUpToCycles
    statement = `${m.name}: about ${fmt(cycles.min)} to ${fmt(cycles.max)} cycles to failure (central ${fmt(/** @type {number} */ (cycles.value))}).`
    if (extrapolated) {
      assumptions.push(`Measurements reach only about ${fmt(/** @type {number} */ (data.measuredUpToCycles))} cycles; the longer lives in this band are an extrapolation of the fit.`)
    }
  } else {
    // Points at one cycle count and no slope: say only what the points bound.
    const N = data.points[0].cycles
    const fractions = data.points.map((p) => p.fractionOfStrength)
    const lowest = Math.min(...fractions)
    const highest = Math.max(...fractions)
    let min = 0
    let max = Infinity
    if (xHigh <= lowest) {
      min = N
      statement = `${m.name}: at least ${fmt(N)} cycles; no S-N slope is cited, so no upper bound.`
    } else if (xLow > highest) {
      max = N
      statement = `${m.name}: fewer than ${fmt(N)} cycles; no S-N slope is cited, so no lower bound.`
    } else {
      statement = `${m.name}: between the cited bounds at ${fmt(N)} cycles (peak ${lowest}–${highest} of strength): it could last more or fewer; no S-N slope is cited, so no life is given.`
    }
    if (temperatureC !== undefined && temperatureC >= hdt.min) min = 0
    cycles = { value: null, min, max, source: `Peak stress at ${fmt(N)} cycles: ${data.points.map((p) => `${p.fractionOfStrength} (${p.kind})`).join('; ')}. ${data.source}` }
    assumptions.push(`No ${m.name} S-N slope is cited in the decision record, so a life between the bounds is not estimated.`)
  }

  if (temperatureC !== undefined && temperatureC >= hdt.min) {
    assumptions.push(`At ${temperatureC} °C ${m.name} is inside the range of its softening temperature (${hdt.min}–${hdt.max} °C), so the low end of the life is zero.`)
  }

  return {
    ok: true,
    materialId: m.id,
    name: m.name,
    infinite: false,
    cycles,
    extrapolated,
    equivalentPeakFraction: { value: xValue, min: xLow, max: xHigh },
    statement,
    safetyFactorApplied: false,
    assumptions,
  }
}

/**
 * @param {number} n
 * @returns {string} A cycle count to two significant figures, with a thousands separator.
 */
function fmt(n) {
  if (!Number.isFinite(n)) return String(n)
  const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(n, 1))) - 1))
  return (Math.round(n / p) * p).toLocaleString('en-US')
}
