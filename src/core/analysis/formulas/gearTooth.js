// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lewis bending of a spur gear tooth (`TODO/FIND-core-137`, `docs/decisions/3d-print-analysis.md`,
 * worked example 6): σ = K_v·W_t / (F·m·Y), the metric form, Shigley Eq. (14-8).
 *
 * Y, the Lewis form factor, is read from Shigley's Table 14-2 by tooth count, linearly
 * interpolated between its rows: 20° normal pressure angle, full-depth teeth, the load at the
 * tip, 12 teeth up to a rack. Shigley's Eq. (14-3) derives it from the tooth's own outline
 * (Y = 2·x·P / 3, the inscribed Lewis parabola), so the table is the tooth geometry reduced to
 * one number per count. A gear the table does not describe (fewer than 12 teeth, another pressure
 * angle, a profile shift, a helix) is a reason, never an extrapolation.
 *
 * The gear itself is checked by `../../gear/dimensions.js`, the geometry the gear features are
 * cut from, which also gives the pitch diameter a torque is turned into W_t = 2·T / d with.
 *
 * `teeth` is a **count** (echoed with the unit `count`), and `moduleMm` a length: the closed
 * finding `ai-053` was gear counts described as millimetres.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/gearTooth
 */

import { GearParameterError, gearDimensions } from '../../gear/dimensions.js'
import { echoInputs, finish, firstReason, notPositive, refuse } from './common.js'

/** @typedef {import('./common.js').FormulaRefusal} FormulaRefusal */

/**
 * @template R
 * @typedef {import('./common.js').FormulaResult<R>} FormulaResult
 */

const SOURCE =
  'Budynas & Nisbett, Shigley’s Mechanical Engineering Design, 10th ed. (McGraw-Hill, 2015), ch. 14: Lewis equation, ' +
  'metric form σ = K_v·W_t / (F·m·Y), Eq. (14-8); Y from Table 14-2 (20° normal pressure angle, full-depth teeth, ' +
  'diametral pitch of unity), read from the publisher’s chapter at ' +
  'https://highered.mheducation.com/sites/dl/free/9814595284/1054140/Budynas_Chapter_14.pdf, retrieved 2026-12-22'

/** The pressure angle Table 14-2 is for, degrees. */
const TABLE_PRESSURE_ANGLE_DEG = 20

/** Shigley Table 14-2: [teeth, Y]. The rack (Y = 0.485) is the limit as teeth → ∞. */
const LEWIS_Y = Object.freeze([
  [12, 0.245],
  [13, 0.261],
  [14, 0.277],
  [15, 0.29],
  [16, 0.296],
  [17, 0.303],
  [18, 0.309],
  [19, 0.314],
  [20, 0.322],
  [21, 0.328],
  [22, 0.331],
  [24, 0.337],
  [26, 0.346],
  [28, 0.353],
  [30, 0.359],
  [34, 0.371],
  [38, 0.384],
  [43, 0.397],
  [50, 0.409],
  [60, 0.422],
  [75, 0.435],
  [100, 0.447],
  [150, 0.46],
  [300, 0.472],
  [400, 0.48],
])
const RACK_Y = 0.485
const MIN_TEETH = LEWIS_Y[0][0]

/**
 * @typedef {object} FormFactorInput
 * @property {number} teeth The tooth count, a whole number (a count, not mm).
 * @property {number} pressureAngleDeg The pressure angle, degrees; the table covers 20° only.
 */

/**
 * @typedef {object} FormFactorResult
 * @property {number} y The Lewis form factor Y (module form).
 * @property {boolean} interpolated The count lies between two of the table's rows.
 */

/**
 * The Lewis form factor Y for a 20° full-depth spur gear (Shigley Table 14-2), interpolated
 * linearly in the count between rows, and in 1/N from 400 teeth toward the rack.
 *
 * @param {FormFactorInput} input
 * @returns {FormulaResult<FormFactorResult> | FormulaRefusal}
 */
export function lewisFormFactor({ teeth, pressureAngleDeg }) {
  const formula = 'Lewis form factor Y'
  const inputs = echoInputs({ teeth: [teeth, 'count'], pressureAngleDeg: [pressureAngleDeg, '°'] })
  const reason = checkTable(teeth, pressureAngleDeg)
  if (reason) return refuse(formula, inputs, reason)
  const { y, interpolated } = formFactor(teeth)
  return finish({
    formula,
    equation: 'Y = 2·x·P / 3 (Shigley Eq. 14-3), tabulated by tooth count in Table 14-2',
    source: SOURCE,
    inputs,
    result: { y, interpolated },
    limits: [`${MIN_TEETH} teeth or more; 20° pressure angle; full-depth teeth, no profile shift; a spur gear.`],
    flags: [],
    assumptions: tableAssumptions(interpolated),
  })
}

/**
 * @typedef {object} LewisInput
 * @property {number} teeth The tooth count, a whole number (a count, not mm).
 * @property {number} moduleMm m, mm.
 * @property {number} pressureAngleDeg Degrees; 20° only.
 * @property {number} faceWidthMm F, mm.
 * @property {number} [tangentialLoadN] W_t at the pitch circle, N. Give this or `torqueNmm`.
 * @property {number} [torqueNmm] T on this gear, N·mm; W_t = 2·T / d.
 * @property {number} [dynamicFactor=1] K_v (≥ 1), Shigley Eq. (14-6); 1 is a slow, static load.
 * @property {number} [profileShift=0] Must be 0: the table is for unshifted teeth.
 * @property {number} [helixAngleDeg=0] Must be 0: the table is for spur gears.
 */

/**
 * @typedef {object} LewisResult
 * @property {number} stressMPa σ at the tooth root, MPa.
 * @property {number} y The form factor used.
 * @property {number} tangentialLoadN W_t, N.
 * @property {number} pitchDiameterMm d = m·z, mm.
 */

/**
 * Lewis bending stress at a spur gear tooth's root: σ = K_v·W_t / (F·m·Y).
 *
 * @param {LewisInput} input
 * @returns {FormulaResult<LewisResult> | FormulaRefusal}
 */
export function lewisBendingStress(input) {
  const { teeth, moduleMm, pressureAngleDeg, faceWidthMm, tangentialLoadN, torqueNmm } = input
  const { dynamicFactor = 1, profileShift = 0, helixAngleDeg = 0 } = input
  const formula = 'Lewis bending stress, spur gear tooth'
  const inputs = echoInputs({
    teeth: [teeth, 'count'],
    moduleMm: [moduleMm, 'mm'],
    pressureAngleDeg: [pressureAngleDeg, '°'],
    faceWidthMm: [faceWidthMm, 'mm'],
    tangentialLoadN: [tangentialLoadN, 'N'],
    torqueNmm: [torqueNmm, 'N·mm'],
    dynamicFactor: [input.dynamicFactor, '1'],
  })
  const reason = firstReason([
    checkTable(teeth, pressureAngleDeg),
    notPositive(moduleMm, 'The module', 'mm'),
    notPositive(faceWidthMm, 'The face width', 'mm'),
    tangentialLoadN === undefined && torqueNmm === undefined
      ? 'Give the tangential load in N or the torque in N·mm.'
      : null,
    tangentialLoadN !== undefined && torqueNmm !== undefined
      ? 'Give the tangential load or the torque, not both.'
      : null,
    tangentialLoadN === undefined ? null : notPositive(tangentialLoadN, 'The tangential load', 'N'),
    torqueNmm === undefined ? null : notPositive(torqueNmm, 'The torque', 'N·mm'),
    typeof dynamicFactor === 'number' && Number.isFinite(dynamicFactor) && dynamicFactor >= 1
      ? null
      : `The dynamic factor K_v must be a number of 1 or more; got ${dynamicFactor}.`,
    profileShift === 0 ? null : 'The Lewis table is for unshifted teeth; a profile-shifted gear has a different Y.',
    helixAngleDeg === 0 ? null : 'The Lewis table here is for spur gears; a helical gear needs its virtual tooth count.',
  ])
  if (reason) return refuse(formula, inputs, reason)

  /** @type {import('../../gear/dimensions.js').GearDimensions} */
  let dims
  try {
    dims = gearDimensions({ teeth, moduleMm, pressureAngleDeg })
  } catch (error) {
    if (error instanceof GearParameterError) return refuse(formula, inputs, `The gear cannot be made: ${error.message}.`)
    throw error
  }
  const { y, interpolated } = formFactor(teeth)
  const pitchDiameterMm = dims.pitchDiameterMm
  const wt = tangentialLoadN ?? (2 * /** @type {number} */ (torqueNmm)) / pitchDiameterMm
  const stressMPa = (dynamicFactor * wt) / (faceWidthMm * moduleMm * y)

  /** @type {string[]} */
  const flags = []
  const circularPitchMm = Math.PI * moduleMm
  if (faceWidthMm > 5 * circularPitchMm) {
    flags.push('The face is wider than 5 circular pitches: the load is unlikely to spread evenly across it.')
  }
  return finish({
    formula,
    equation: 'σ = K_v·W_t / (F·m·Y)',
    source: SOURCE,
    inputs,
    result: { stressMPa, y, tangentialLoadN: wt, pitchDiameterMm },
    limits: [
      `${MIN_TEETH} teeth or more; 20° pressure angle; full-depth, unshifted spur teeth.`,
      'Face width 3 to 5 circular pitches (Shigley’s rule of thumb).',
    ],
    flags,
    assumptions: [
      ...tableAssumptions(interpolated),
      'Bending at the root only: wear, surface fatigue, heat and the radial compression are not checked.',
      dynamicFactor === 1 ? 'No dynamic factor (K_v = 1): a slow or static load.' : `Dynamic factor K_v = ${dynamicFactor}.`,
    ],
  })
}

/**
 * The reason the table cannot describe this gear, or `null`.
 *
 * @param {unknown} teeth
 * @param {unknown} pressureAngleDeg
 * @returns {string | null}
 */
function checkTable(teeth, pressureAngleDeg) {
  if (typeof teeth !== 'number' || !Number.isInteger(teeth)) {
    return `The tooth count must be a whole number (a count, not mm); got ${teeth}.`
  }
  if (teeth < MIN_TEETH) {
    return `The Lewis table starts at ${MIN_TEETH} teeth; ${teeth} teeth is too few, and such a tooth is usually undercut.`
  }
  if (typeof pressureAngleDeg !== 'number' || !Number.isFinite(pressureAngleDeg)) {
    return 'The pressure angle must be a finite number, in degrees.'
  }
  if (Math.abs(pressureAngleDeg - TABLE_PRESSURE_ANGLE_DEG) > 1e-9) {
    return `The Lewis table here is for a ${TABLE_PRESSURE_ANGLE_DEG}° pressure angle only; ${pressureAngleDeg}° has no table.`
  }
  return null
}

/**
 * Y by tooth count (checked by {@link checkTable} first).
 *
 * @param {number} teeth
 * @returns {{ y: number, interpolated: boolean }}
 */
function formFactor(teeth) {
  const last = LEWIS_Y[LEWIS_Y.length - 1]
  if (teeth > last[0]) {
    // Toward the rack in 1/N: Y(N) = Y_rack − (Y_rack − Y_400)·(400 / N).
    return { y: RACK_Y - (RACK_Y - last[1]) * (last[0] / teeth), interpolated: true }
  }
  for (let i = 0; i < LEWIS_Y.length; i++) {
    const [n, y] = LEWIS_Y[i]
    if (n === teeth) return { y, interpolated: false }
    if (n > teeth) {
      const [n0, y0] = LEWIS_Y[i - 1]
      return { y: y0 + ((y - y0) * (teeth - n0)) / (n - n0), interpolated: true }
    }
  }
  return { y: last[1], interpolated: false }
}

/**
 * @param {boolean} interpolated
 * @returns {string[]}
 */
function tableAssumptions(interpolated) {
  return [
    'The load acts at the tooth tip with one tooth carrying it all (Lewis’s assumption; conservative at a contact ratio above 1).',
    ...(interpolated ? ['Y is interpolated between the table’s rows.'] : []),
  ]
}
