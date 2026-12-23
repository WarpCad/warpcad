// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shear and bending moment along a wing's span at a chosen load factor (`TODO/FIND-core-146`):
 * "what does my wing's spar have to carry in a 4 g pull-up?" (`docs/decisions/3d-print-analysis.md`,
 * "2. Model aeroplane wing spar").
 *
 * The wing must lift n·m·g. The vortex-lattice solver (`./vlm.js`) finds the angle of attack that
 * gives that lift at the airspeed given, and so the spanwise distribution at that angle, which for a
 * twisted or cambered wing is not a scaled copy of the distribution at any other angle. The strips'
 * forces outboard of each strip edge are then summed for the shear across the spar, and their
 * moments about that edge for the bending moment.
 *
 * ## Which force
 *
 * The forces are resolved square to the flight path, in the plane of symmetry (lift, which the load
 * factor is measured along), and sideways. The force square to the wing's own chord, which a spar
 * in the wing carries, is lift·cos α plus drag·sin α: within a few per cent of lift at the angles a
 * wing flies at, and the notes say so. Inertia relief (the wing's own weight, pulling the other way)
 * is not subtracted, so the figures are on the safe side.
 *
 * ## Units
 *
 * SI: metres, kilograms, newtons, newton-metres.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/aero/loads
 */

import { normalizePlanform, planformReference, stationAt } from './planform.js'
import { SEA_LEVEL_DENSITY_KG_PER_M3, solveWing } from './vlm.js'

/** @typedef {import('../massProperties.js').Refusal} Refusal */
/** @typedef {import('./vlm.js').WingSolution} WingSolution */

/** Standard gravity, m/s². */
const STANDARD_GRAVITY_M_PER_S2 = 9.80665

/**
 * @typedef {object} WingLoadsInput
 * @property {import('./planform.js').Planform | import('./planform.js').PlanformShape} planform
 * @property {{ airspeedMPerS: number, densityKgPerM3?: number, profileDragCoefficient?: number }} flight
 *   The speed of the pull-up; the angle of attack is solved for.
 * @property {number} massKg The whole aircraft.
 * @property {number} loadFactor n: lift over weight, 1 in level flight, 4 in a 4 g pull-up, negative pushing over.
 * @property {number} [gravityMPerS2] Default standard gravity, 9.80665.
 * @property {import('./vlm.js').Panels} [panels]
 */

/**
 * Along the right half wing, at each strip edge, root to tip.
 *
 * @typedef {object} SpanLoads
 * @property {number[]} yM
 * @property {number[]} zM Height of the leading edge, m.
 * @property {number[]} shearN Across the spar (square to the span line, in the plane square to the flight path), N.
 * @property {number[]} bendingMomentNm About the flight-path direction, tip up positive, N·m.
 */

/**
 * @typedef {WingSolution & {
 *   loadFactor: number,
 *   massKg: number,
 *   gravityMPerS2: number,
 *   rootShearN: number,
 *   rootBendingMomentNm: number,
 *   loads: SpanLoads,
 * }} WingLoads
 */

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * The shear and bending moment along a wing's span when it lifts `loadFactor` times the aircraft's
 * weight, with the whole wing solution at that condition. Inviscid, attached flow (`./vlm.js`).
 *
 * @param {WingLoadsInput} input
 * @returns {{ ok: true, result: WingLoads } | Refusal}
 */
export function wingLoads(input) {
  const { massKg, loadFactor, gravityMPerS2 = STANDARD_GRAVITY_M_PER_S2, flight } = input ?? {}
  if (!isFiniteNumber(massKg) || !(massKg > 0)) return { ok: false, reason: 'massKg must be the aircraft’s mass, a number of kilograms greater than zero.' }
  if (!isFiniteNumber(loadFactor)) return { ok: false, reason: 'loadFactor must be a finite number (4 for a 4 g pull-up).' }
  if (!isFiniteNumber(gravityMPerS2) || !(gravityMPerS2 > 0)) return { ok: false, reason: 'gravityMPerS2 must be a number greater than zero.' }
  const read = normalizePlanform(input.planform)
  if (!read.ok) return read
  const { planform } = read
  if (!flight || !isFiniteNumber(flight.airspeedMPerS) || flight.airspeedMPerS < 0) {
    return { ok: false, reason: 'flight.airspeedMPerS must be the airspeed of the manoeuvre, a finite number of metres per second.' }
  }
  const density = flight.densityKgPerM3 ?? SEA_LEVEL_DENSITY_KG_PER_M3
  const liftN = loadFactor * massKg * gravityMPerS2
  const qS = 0.5 * density * flight.airspeedMPerS ** 2 * planformReference(planform).areaM2
  if (liftN !== 0 && !(qS > 0)) {
    return { ok: false, reason: `At zero airspeed a wing makes no lift, so it cannot carry ${Math.round(liftN * 10) / 10} N; give the airspeed of the manoeuvre.` }
  }
  const solved = solveWing({
    planform,
    flight: { ...flight, alphaDeg: undefined, liftCoefficient: liftN === 0 ? 0 : liftN / qS },
    panels: input.panels,
  })
  if (!solved.ok) return solved
  const wing = solved.result
  const { span } = wing
  const N = span.yM.length

  /** @type {SpanLoads} */
  const loads = { yM: [], zM: [], shearN: [], bendingMomentNm: [] }
  for (let k = 0; k <= N; k++) {
    const y0 = span.edgeYM[k]
    const z0 = span.edgeZM[k]
    // The span line's direction here (dihedral), from the planform either side of the edge.
    const before = stationAt(planform, span.edgeYM[Math.max(0, k - 1)])
    const after = stationAt(planform, span.edgeYM[Math.min(N, k + 1)])
    const dy = after.yM - before.yM
    const dz = after.zM - before.zM
    const length = Math.hypot(dy, dz)
    const ny = length > 0 ? -dz / length : 0
    const nz = length > 0 ? dy / length : 1
    let shear = 0
    let moment = 0
    for (let j = k; j < N; j++) {
      const fy = span.forceYN[j]
      const fz = span.forceUpN[j]
      shear += fy * ny + fz * nz
      moment += (span.loadPointYM[j] - y0) * fz - (span.loadPointZM[j] - z0) * fy
    }
    loads.yM.push(y0)
    loads.zM.push(z0)
    loads.shearN.push(shear + 0)
    loads.bendingMomentNm.push(moment + 0)
  }

  const notes = [
    ...wing.notes,
    `Loads at ${loadFactor} g on a ${massKg} kg aircraft: the wing lifts ${Math.round(liftN * 10) / 10} N, at ${Math.round(wing.alphaDeg * 100) / 100}° of incidence at ${flight.airspeedMPerS} m/s.`,
    'Forces are resolved square to the flight path (lift); a spar square to the chord carries lift·cos α + drag·sin α, within a few per cent of it.',
    'The wing’s own weight (inertia relief) is not subtracted, so the shear and moment are on the safe side.',
  ]
  return {
    ok: true,
    result: {
      ...wing,
      notes,
      loadFactor,
      massKg,
      gravityMPerS2,
      rootShearN: loads.shearN[0],
      rootBendingMomentNm: loads.bendingMomentNm[0],
      loads,
    },
  }
}
