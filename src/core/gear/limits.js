// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The caps every gear op checks **before** a profile is built (TODO/core-041).
 *
 * `./dimensions.js` rejects what cannot make a gear; this rejects what should not reach the
 * generator at all — a non-number, or a size that would sample millions of vertices — so a
 * hostile record (`teeth: 1e6`, `moduleMm: Infinity`) fails in microseconds with a named
 * error instead of hanging the kernel worker. The same numbers are the Inspector's field
 * ranges (`GEAR_SPUR_UI.paramRanges`), so a field can never offer a value the op refuses.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/gear/limits
 */

import { GearParameterError } from './dimensions.js'
import { HANDEDNESS, MAX_HELIX_ANGLE_DEG } from './helix.js'

/**
 * @typedef {object} GearLimit
 * @property {number} min Inclusive, unless `minExclusive`.
 * @property {number} max Inclusive.
 * @property {boolean} [integer]
 * @property {boolean} [minExclusive]
 */

/**
 * The registry's gear caps. Teeth 3…500, module 0.05…50 mm and pressure angle 5…35° are
 * the TODO's; thickness and profile shift are bounded so no finite input can grow the
 * solid past what the kernel tessellates in a frame's worth of work. The helix angle is
 * 0…45° (TODO/core-042): its sign is never the hand — `handedness` is.
 *
 * @type {Readonly<Record<'teeth' | 'moduleMm' | 'pressureAngleDeg' | 'helixAngleDeg' | 'thicknessMm' | 'profileShift', Readonly<GearLimit>>>}
 */
export const GEAR_LIMITS = Object.freeze({
  teeth: Object.freeze({ min: 3, max: 500, integer: true }),
  moduleMm: Object.freeze({ min: 0.05, max: 50 }),
  pressureAngleDeg: Object.freeze({ min: 5, max: 35 }),
  helixAngleDeg: Object.freeze({ min: 0, max: MAX_HELIX_ANGLE_DEG }),
  thicknessMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
  profileShift: Object.freeze({ min: -1, max: 2 }),
})

/**
 * A ring gear's caps (TODO/core-043): the gear's, plus the rim. A 0 mm rim is refused — a
 * ring is all rim behind its teeth.
 *
 * @type {Readonly<Record<keyof typeof GEAR_LIMITS | 'rimThicknessMm', Readonly<GearLimit>>>}
 */
export const RING_LIMITS = Object.freeze({
  ...GEAR_LIMITS,
  rimThicknessMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
})

/**
 * A rack's caps (TODO/core-043): 1…200 teeth (V1 hard-coded 41), the gear's module,
 * pressure angle and thickness, and a backing bar of more than 0 mm.
 *
 * @type {Readonly<Record<'teeth' | 'moduleMm' | 'pressureAngleDeg' | 'thicknessMm' | 'heightMm', Readonly<GearLimit>>>}
 */
export const RACK_LIMITS = Object.freeze({
  teeth: Object.freeze({ min: 1, max: 200, integer: true }),
  moduleMm: GEAR_LIMITS.moduleMm,
  pressureAngleDeg: GEAR_LIMITS.pressureAngleDeg,
  thicknessMm: GEAR_LIMITS.thicknessMm,
  heightMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
})

/**
 * A bevel gear's caps (TODO/core-045): the gear's tooth count, module and pressure angle, the
 * same range for the mate's tooth count, a face width of more than 0 mm and an optional hub.
 * The shaft angle (0° < Σ < 180°, both ends excluded) and the face width's upper bound (the
 * cone distance) depend on the pair, so `src/core/gear/bevel.js` checks those, by name.
 *
 * @type {Readonly<Record<'teeth' | 'mateTeeth' | 'moduleMm' | 'pressureAngleDeg' | 'faceWidthMm' | 'hubLengthMm', Readonly<GearLimit>>>}
 */
export const BEVEL_LIMITS = Object.freeze({
  teeth: GEAR_LIMITS.teeth,
  mateTeeth: GEAR_LIMITS.teeth,
  moduleMm: GEAR_LIMITS.moduleMm,
  pressureAngleDeg: GEAR_LIMITS.pressureAngleDeg,
  faceWidthMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
  hubLengthMm: Object.freeze({ min: 0, max: 1000 }),
})

/**
 * A worm's caps (TODO/core-047): 1…4 starts, the gear's module and pressure angle (both
 * **axial** on a worm), a pitch diameter and length of more than 0 mm, and the friction
 * coefficient the self-locking readout assumes, 0…1. The pitch diameter's lower bound (the
 * root circle) and the lead angle's upper one depend on the rest, so `./worm.js` checks
 * those, by name. How many turns a long, fine worm may sample is the kernel's vertex budget.
 *
 * @type {Readonly<Record<'starts' | 'moduleMm' | 'pressureAngleDeg' | 'pitchDiameterMm' | 'lengthMm' | 'frictionCoefficient', Readonly<GearLimit>>>}
 */
export const WORM_LIMITS = Object.freeze({
  starts: Object.freeze({ min: 1, max: 4, integer: true }),
  moduleMm: GEAR_LIMITS.moduleMm,
  pressureAngleDeg: GEAR_LIMITS.pressureAngleDeg,
  pitchDiameterMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
  lengthMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
  frictionCoefficient: Object.freeze({ min: 0, max: 1 }),
})

/**
 * A worm wheel's caps (TODO/core-047): the gear's tooth count, the worm's starts, module,
 * pressure angle and pitch diameter (the wheel's helix is derived from them), and a face
 * width of more than 0 mm.
 *
 * @type {Readonly<Record<'teeth' | 'starts' | 'moduleMm' | 'pressureAngleDeg' | 'wormPitchDiameterMm' | 'faceWidthMm', Readonly<GearLimit>>>}
 */
export const WORM_WHEEL_LIMITS = Object.freeze({
  teeth: GEAR_LIMITS.teeth,
  starts: WORM_LIMITS.starts,
  moduleMm: GEAR_LIMITS.moduleMm,
  pressureAngleDeg: GEAR_LIMITS.pressureAngleDeg,
  wormPitchDiameterMm: WORM_LIMITS.pitchDiameterMm,
  faceWidthMm: GEAR_LIMITS.thicknessMm,
})

/**
 * The narrowest herringbone relief groove (TODO/core-062), mm: far under any nozzle, and
 * wide enough that its two edges never weld into one. Its upper bound is half the gear's
 * thickness, so it is checked against that param rather than listed with a range.
 */
export const GROOVE_MIN_MM = 0.01

/** Params that must be finite numbers when present but carry no range of their own. */
const FINITE_ONLY = Object.freeze(['clearanceMm', 'backlashMm'])

/** A gear param outside the registry's caps, or not a number at all. */
export class GearLimitError extends GearParameterError {
  /**
   * @param {string} message
   * @param {string} param
   */
  constructor(message, param) {
    super(message)
    this.name = 'GearLimitError'
    /** @type {string} */
    this.param = param
  }
}

/** A bore that would cut through the teeth or the whole gear. */
export class GearBoreError extends GearParameterError {
  /** @param {string} message */
  constructor(message) {
    super(message)
    this.name = 'GearBoreError'
  }
}

/**
 * @param {unknown} value
 * @param {string} name
 * @param {Readonly<GearLimit>} limit
 * @param {string} op
 */
function checkRange(value, name, limit, op) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new GearLimitError(`${op}: ${name} must be a finite number, got ${String(value)}`, name)
  }
  if (limit.integer && !Number.isInteger(value)) {
    throw new GearLimitError(`${op}: ${name} must be a whole number, got ${value}`, name)
  }
  const belowMin = limit.minExclusive ? value <= limit.min : value < limit.min
  if (belowMin || value > limit.max) {
    const lower = limit.minExclusive ? `more than ${limit.min}` : `${limit.min}`
    throw new GearLimitError(`${op}: ${name} must be between ${lower} and ${limit.max}, got ${value}`, name)
  }
}

/**
 * Check canonical gear params against {@link GEAR_LIMITS} (or a kind's own table). Cheap
 * and allocation-free: it reads numbers and compares them, and never builds a profile.
 *
 * @param {Record<string, unknown>} params Canonical names (after `./aliases.js`).
 * @param {{ op: string, required: readonly string[], limits?: Readonly<Record<string, Readonly<GearLimit>>> }} options
 *   `required` params must be present; every other limited param is checked only when
 *   given. `limits` defaults to {@link GEAR_LIMITS}; the ring and rack pass
 *   {@link RING_LIMITS} and {@link RACK_LIMITS}.
 * @returns {void}
 * @throws {GearLimitError}
 */
export function checkGearLimits(params, { op, required, limits = GEAR_LIMITS }) {
  for (const name of required) {
    if (params[name] === undefined) throw new GearLimitError(`${op}: ${name} is required`, name)
  }
  // Teeth first: it is the one param that scales the work, so it is refused before anything else.
  for (const name of Object.keys(limits)) {
    const value = params[name]
    if (value === undefined) continue
    if (name === 'helixAngleDeg' && typeof value === 'number' && value < 0) {
      throw new GearLimitError(
        `${op}: helixAngleDeg must be 0 or more, got ${value} — a negative angle is the other hand; set handedness: 'left'`,
        name
      )
    }
    checkRange(value, name, limits[name], op)
  }
  const hand = params.handedness
  if (hand !== undefined && !HANDEDNESS.includes(/** @type {any} */ (hand))) {
    throw new GearLimitError(`${op}: handedness must be ${HANDEDNESS.map((h) => `'${h}'`).join(' or ')}, got ${String(hand)}`, 'handedness')
  }
  const herringbone = params.herringbone
  if (herringbone !== undefined && typeof herringbone !== 'boolean') {
    throw new GearLimitError(`${op}: herringbone must be true or false, got ${String(herringbone)}`, 'herringbone')
  }
  const groove = params.grooveMm
  if (groove !== undefined) {
    if (typeof groove !== 'number' || !Number.isFinite(groove) || groove < GROOVE_MIN_MM) {
      throw new GearLimitError(`${op}: grooveMm must be a finite number, ${GROOVE_MIN_MM} or more, got ${String(groove)}`, 'grooveMm')
    }
    if (herringbone !== true) {
      throw new GearLimitError(
        `${op}: grooveMm is the relief groove of a herringbone gear — set herringbone: true, or remove grooveMm`,
        'grooveMm'
      )
    }
    const thickness = params.thicknessMm
    if (typeof thickness === 'number' && groove >= thickness / 2) {
      throw new GearLimitError(
        `${op}: grooveMm ${groove} must be less than half of thicknessMm (${thickness / 2} mm), or too little tooth is left either side`,
        'grooveMm'
      )
    }
  }
  for (const name of FINITE_ONLY) {
    const value = params[name]
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) {
      throw new GearLimitError(`${op}: ${name} must be a finite number, got ${String(value)}`, name)
    }
  }
  const bore = params.boreMm
  if (bore !== undefined && (typeof bore !== 'number' || !Number.isFinite(bore) || bore < 0)) {
    throw new GearLimitError(`${op}: boreMm must be a finite number, 0 or more, got ${String(bore)}`, 'boreMm')
  }
}
