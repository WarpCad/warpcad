// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Every number a hinge is built from (TODO/core-095), resolved once from its param record, so
 * the two halves, the keep-outs, the bore and the hardware cannot drift apart. The recipes
 * (`../kernel/recipes/hinge.*.js`) only turn this into op records, and the readouts
 * (`./readouts.js`) only format it.
 *
 * ## The frame
 *
 * Millimetres and degrees. The **hinge axis** is the X axis, and the hinge is centred on the
 * origin along it, from `-lengthMm / 2` to `+lengthMm / 2`. At pose 0° (flat open) side A lies
 * along −Y and side B along +Y, both flat on the grid: a tangent butt leaf's mounting face, and a
 * clevis's lugs, rest on `z = −R` (R the knuckle radius). A positive pose turns side B about +X,
 * so it folds up. The bolt's head is at −X and its nut at +X.
 *
 * ## Defaults that depend on the hardware
 *
 * A bolted hinge's defaults are derived, because the TODO's fixed numbers conflict with each
 * other: an M5 counterbore holding the head, a split washer and a plain washer is 7.2 mm deep,
 * and a 10 mm plain washer cannot sit inside a 12 mm lug. Unless the record gives them:
 *
 * - **Knuckle Ø** is the largest of the op's default (8 mm for a butt hinge, 2.4 × the bolt for
 *   a clevis), the bore plus {@link SCREW_BOSS_WALL_MM} each side, and the widest recess
 *   (counterbore, nut trap, insert) plus the same wall, rounded up to 0.5 mm. M5: 15 mm (an 11 mm counterbore).
 * - **Clevis lug thickness** is the larger of 5 mm and the deepest recess plus
 *   {@link SCREW_BOSS_WALL_MM}, rounded up to 0.5 mm. M5 with the default stack: 9.5 mm.
 * - **A butt hinge's head and nut stand proud.** A counterbore or trap would need a knuckle
 *   longer than the default 7.68 mm. Either can still be asked for and is refused, by name, when
 *   it does not fit.
 *
 * `TODO/OWNER.md` asks the owner to confirm these.
 *
 * ## Refusals
 *
 * Every refusal is a {@link HingeParameterError} that names the param to change.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/hinge/dimensions
 */

import { JOINT_WALL_MM } from '../kernel/recipes/joint.common.js'
import { SCREW_BOSS_WALL_MM, SCREW_ENGAGE_RATIO, SELF_TAP_PILOT_RATIO } from '../kernel/recipes/joint.screwBoss.js'
import { boltSpecs } from '../kernel/tables/bolt-specs.js'
import { FIT_CLEARANCE_MM } from '../kernel/tables/fit-clearances.js'
import { nutSpecs, nylocNutSpecs } from '../kernel/tables/nut-specs.js'
import { discSpringSpecs, splitWasherSpecs } from '../kernel/tables/spring-washer-specs.js'
import { fastenerSpecs } from '../kernel/tables/fastener-specs.js'
import { standardThread } from '../kernel/tables/thread-pitches.js'
import { washerSpecs } from '../kernel/tables/washer-specs.js'
import { UserFacingError } from '../userError.js'
import { rangeOfMotion } from './motion.js'

export { JOINT_WALL_MM, SCREW_BOSS_WALL_MM }

/** The hinge ops. */
export const HINGE_OPS = Object.freeze(/** @type {const} */ (['hinge.butt', 'hinge.clevis']))

/** @typedef {typeof HINGE_OPS[number]} HingeOp */

export const PIN_KINDS = Object.freeze(/** @type {const} */ (['printInPlace', 'bolt', 'rod']))
export const PIN_STYLES = Object.freeze(/** @type {const} */ (['captive', 'cone']))
export const BORE_SHAPES = Object.freeze(/** @type {const} */ (['teardrop', 'round']))
export const LEAF_ALIGNS = Object.freeze(/** @type {const} */ (['tangent', 'centred']))
export const CLEVIS_BASES = Object.freeze(/** @type {const} */ (['plate', 'none']))
export const BOLT_TYPES = Object.freeze(/** @type {const} */ (['socket', 'hex']))
export const BOLT_FITS = Object.freeze(/** @type {const} */ (['close', 'loose']))
export const HEAD_STYLES = Object.freeze(/** @type {const} */ (['counterbore', 'proud']))
export const NUT_STYLES = Object.freeze(/** @type {const} */ (['trap', 'proud', 'insert', 'selfTap']))
export const NUT_TYPES = Object.freeze(/** @type {const} */ (['hex', 'nyloc']))
export const SPRING_WASHERS = Object.freeze(/** @type {const} */ (['none', 'split', 'disc']))
export const WASHER_SIDES = Object.freeze(/** @type {const} */ (['head', 'nut']))
export const PLAIN_WASHERS = Object.freeze(/** @type {const} */ (['none', 'head', 'nut', 'both']))

/** The params every hinge takes, before its op's own. */
export const COMMON_PARAMS = Object.freeze(['pin', 'knuckleDiameterMm', 'axialClearanceMm', 'angleDeg'])
/** `hinge.butt`'s own. */
export const BUTT_PARAMS = Object.freeze(['lengthMm', 'knuckles', 'leafWidthMm', 'leafThicknessMm', 'leafAlign', 'leafHoles', 'leafHoleCount'])
/** `hinge.clevis`'s own. */
export const CLEVIS_PARAMS = Object.freeze(['lugLengthMm', 'clevisLugThicknessMm', 'tangThicknessMm', 'clevisBase', 'baseThicknessMm'])
/** A print-in-place pin's. */
export const PRINT_IN_PLACE_PARAMS = Object.freeze(['pinStyle', 'pinDiameterMm', 'radialClearanceMm', 'bore', 'coneAngleDeg'])
/** A bolted pin's. `insertDiameterMm` and `insertDepthMm` apply to `nutStyle: 'insert'` only. */
export const BOLT_PARAMS = Object.freeze([
  'boltSize',
  'boltType',
  'fit',
  'head',
  'nutStyle',
  'nutType',
  'springWasher',
  'springWasherAt',
  'plainWashers',
  'insertDiameterMm',
  'insertDepthMm',
])
/** A bought rod's. `fit` is shared with the bolt. */
export const ROD_PARAMS = Object.freeze(['rodDiameterMm', 'fit'])

/** The fewest facets on any round part. A multiple of 8, so a teardrop's 45° corner is a vertex. */
export const MIN_SEGMENTS = 48
/** The most. */
export const MAX_SEGMENTS = 256

/** Diametral clearance round a counterbored head and its washers, mm. */
export const COUNTERBORE_CLEARANCE_MM = 1
/** Diametral clearance across the corners of a nut trap, mm: a press fit that holds the nut. */
export const NUT_TRAP_CLEARANCE_MM = 0.4
/** A recess's floor, mm: what is left of a lug or knuckle behind a counterbore or a nut trap. */
export const RECESS_FLOOR_MM = JOINT_WALL_MM
/** Below this radial clearance a print-in-place hinge is likely to fuse, mm. */
export const FUSE_WARNING_MM = 0.2
/** How far the bolt bore carries past the hinge's ends, × the knuckle Ø. */
export const BORE_EXTENSION_RATIO = 1

/**
 * Socket head cap screw stock lengths, mm: ISO 4762's preferred lengths, each size's longest as
 * commonly published (M3 to 30, M5 to 50, M12 to 120). Not checked against the standard's text.
 */
export const STOCK_LENGTHS_MM = Object.freeze([3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200])
/** @type {Readonly<Record<string, number>>} */
export const LONGEST_STOCK_MM = Object.freeze({ 'm1.6': 16, m2: 20, 'm2.5': 25, m3: 30, m4: 40, m5: 50, m6: 60, m8: 80, m10: 100, m12: 120, m14: 140, m16: 160, m20: 200 })

/**
 * A hinge param that cannot be built, naming the param to change.
 */
export class HingeParameterError extends UserFacingError {
  /**
   * @param {string} message
   * @param {string} param
   * @param {string} [code]
   */
  constructor(message, param, code = 'hinge/parameter') {
    super(code, message)
    this.name = 'HingeParameterError'
    /** @type {string} */
    this.param = param
  }
}

/**
 * @typedef {object} KnuckleSpan One knuckle (or lug, or tang) along the axis.
 * @property {'A' | 'B'} side
 * @property {number} fromMm
 * @property {number} toMm
 */

/**
 * @typedef {object} WasherInStack
 * @property {'plain' | 'split' | 'disc'} type
 * @property {string} spec
 * @property {number} odMm
 * @property {number} idMm
 * @property {number} thicknessMm
 * @property {number} fromMm Its face nearer the hinge's −X end.
 * @property {number} [freeHeightMinMm]
 * @property {number} [freeHeightMaxMm]
 */

/**
 * @typedef {object} BoltPlan
 * @property {string} size
 * @property {'socket' | 'hex'} type
 * @property {'close' | 'loose'} fit
 * @property {number} diameterMm
 * @property {number} boreMm
 * @property {number} pitchMm
 * @property {number} headDiameterMm
 * @property {number} headHeightMm
 * @property {'counterbore' | 'proud'} head
 * @property {'trap' | 'proud' | 'insert' | 'selfTap'} nutStyle
 * @property {'hex' | 'nyloc'} nutType
 * @property {'none' | 'split' | 'disc'} springWasher
 * @property {'head' | 'nut'} springWasherAt
 * @property {'none' | 'head' | 'nut' | 'both'} plainWashers
 * @property {WasherInStack[]} washers
 * @property {{ acrossCornersMm: number, heightMm: number, fromMm: number } | null} nut
 * @property {{ diameterMm: number, depthMm: number } | null} counterbore
 * @property {{ acrossCornersMm: number, depthMm: number } | null} trap
 * @property {{ diameterMm: number, depthMm: number } | null} insert
 * @property {{ diameterMm: number, fromMm: number } | null} pilot A self-tapping pilot, from `fromMm` to the +X end.
 * @property {number} headFaceMm X of the head's bearing face.
 * @property {number} endMm X the bolt must reach.
 * @property {number} gripMm
 * @property {number} neededMm
 * @property {number} stockMm The shortest stock length that reaches.
 * @property {{ diameterMm: number, fromMm: number, toMm: number }[]} clearances Round clearance outside the hinge for a proud head or nut, by its washers.
 */

/**
 * @typedef {object} Cone A print-in-place cone: a male cone on side A's face, in a socket in side B.
 * @property {number} atMm X of side A's face.
 * @property {1 | -1} direction Which way the cone points along X.
 * @property {number} baseRadiusMm
 * @property {number} heightMm
 * @property {number} socketHeightMm From `atMm` to the socket's apex.
 * @property {number} socketBaseRadiusMm The socket's radius at `atMm`.
 */

/**
 * @typedef {object} HingeDimensions
 * @property {HingeOp} op
 * @property {Record<string, unknown>} params Every param that applies, resolved.
 * @property {'printInPlace' | 'bolt' | 'rod'} pin
 * @property {number} lengthMm
 * @property {number} knuckleRadiusMm
 * @property {number} axialGapMm
 * @property {number} outerGapMm The keep-outs' gap round the other side's knuckles.
 * @property {number} keepOutRadiusMm
 * @property {number} segments
 * @property {KnuckleSpan[]} knuckles In order along +X.
 * @property {{ widthMm: number, thicknessMm: number, align: 'tangent' | 'centred', zMinMm: number, zMaxMm: number, holes: { size: string, count: number, boreMm: number, headDiameterMm: number, headHeightMm: number, yMm: number, xMm: number[] } | null } | null} leaf
 * @property {{ lengthMm: number, clevisThicknessMm: number, tangThicknessMm: number, base: 'plate' | 'none', baseThicknessMm: number } | null} lug
 * @property {{ style: 'captive' | 'cone', pinRadiusMm: number, radialClearanceMm: number, boreRadiusMm: number, bore: 'teardrop' | 'round', coneAngleDeg: number, cones: Cone[] } | null} printInPlace
 * @property {BoltPlan | null} bolt
 * @property {{ diameterMm: number, fit: 'close' | 'loose', boreMm: number } | null} rod
 * @property {number} boreMm The pin's bore Ø (the bolt's or rod's fit, or the captive pin's bore; 0 for cones).
 * @property {number} wallMm The least knuckle wall round the bore or socket.
 * @property {number} radialClearanceMm Achieved, pin to bore, per side.
 * @property {import('./motion.js').MotionRange} range
 * @property {number} angleDeg As asked.
 * @property {number} poseDeg As built: `angleDeg` clamped to the range.
 * @property {string[]} warnings
 */

/**
 * @param {unknown} value
 * @returns {value is number}
 */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/** @param {number} mm */
const ceilHalf = (mm) => Math.ceil(mm * 2 - 1e-9) / 2

/** @param {number} mm */
const round3 = (mm) => Math.round(mm * 1000) / 1000

/**
 * @param {string} op
 * @param {Record<string, unknown>} p
 * @param {string} name
 * @param {{ min?: number, exclusive?: boolean, integer?: boolean }} [rule]
 * @returns {number}
 */
function numberParam(op, p, name, rule = {}) {
  const value = p[name]
  const min = rule.min ?? 0
  const ok = isFiniteNumber(value) && (rule.exclusive === false ? value >= min : value > min) && (!rule.integer || Number.isInteger(value))
  if (!ok) {
    const what = rule.integer ? `a whole number, ${min} or more` : rule.exclusive === false ? `a number, ${min} or more` : `a number greater than ${min}`
    throw new HingeParameterError(`${op}: ${name} must be ${what}, got ${JSON.stringify(value)}`, name)
  }
  return value
}

/**
 * @template {string} T
 * @param {string} op
 * @param {Record<string, unknown>} p
 * @param {string} name
 * @param {readonly T[]} options
 * @returns {T}
 */
function enumParam(op, p, name, options) {
  const value = p[name]
  if (typeof value !== 'string' || !options.includes(/** @type {T} */ (value))) {
    throw new HingeParameterError(`${op}: ${name} must be ${options.map((o) => `'${o}'`).join(', ')}, got ${JSON.stringify(value)}`, name)
  }
  return /** @type {T} */ (value)
}

/**
 * The params an op accepts: every pin kind's, so switching `pin` back and forth keeps a
 * record's other choices. Only those that apply to its `pin` are read.
 *
 * @param {HingeOp} op
 * @returns {readonly string[]}
 */
export function hingeParamsOf(op) {
  return Object.freeze([
    ...COMMON_PARAMS,
    ...(op === 'hinge.butt' ? BUTT_PARAMS : CLEVIS_PARAMS),
    ...PRINT_IN_PLACE_PARAMS,
    ...BOLT_PARAMS,
    ...ROD_PARAMS.filter((name) => !BOLT_PARAMS.includes(name)),
  ])
}

/** @param {string} size A metric bolt size, `m5`. */
const metricDiameterOf = (size) => Number(size.slice(1))

/**
 * The bolt sizes a hinge offers: metric sizes with a socket row, a hex nut and a plain washer.
 *
 * @type {readonly string[]}
 */
export const HINGE_BOLT_SIZES = Object.freeze(
  Object.keys(fastenerSpecs.socket).filter((size) => size.startsWith('m') && Object.hasOwn(nutSpecs, size) && Object.hasOwn(washerSpecs, size) && Object.hasOwn(LONGEST_STOCK_MM, size))
)

/**
 * The record with each op's defaults filled in, before anything is derived.
 *
 * @param {HingeOp} op
 * @param {Record<string, unknown>} params
 * @returns {Record<string, unknown>}
 */
function withFixedDefaults(op, params) {
  const butt = op === 'hinge.butt'
  /** @type {Record<string, unknown>} */
  const defaults = {
    pin: butt ? 'printInPlace' : 'bolt',
    axialClearanceMm: butt ? 0.4 : 0.3,
    angleDeg: 0,
    pinStyle: 'captive',
    radialClearanceMm: 0.4,
    bore: 'teardrop',
    coneAngleDeg: 45,
    boltSize: 'm5',
    boltType: 'socket',
    head: butt ? 'proud' : 'counterbore',
    nutStyle: butt ? 'proud' : 'trap',
    nutType: 'hex',
    springWasher: 'split',
    springWasherAt: 'head',
    plainWashers: 'head',
    ...(butt
      ? { lengthMm: 40, knuckles: 5, leafWidthMm: 15, leafThicknessMm: 2, leafAlign: 'tangent', leafHoles: 'none', leafHoleCount: 2 }
      : { tangThicknessMm: 5, clevisBase: 'plate', baseThicknessMm: 3 }),
  }
  /** @type {Record<string, unknown>} */
  const out = { ...defaults }
  for (const [key, value] of Object.entries(params)) if (value !== undefined) out[key] = value
  return out
}

/**
 * Resolve a hinge record: refuse what cannot be built, derive every number, and clamp the pose.
 *
 * @param {HingeOp} op
 * @param {Record<string, unknown>} params
 * @returns {HingeDimensions}
 * @throws {HingeParameterError}
 */
export function hingeDimensions(op, params) {
  if (!(/** @type {readonly string[]} */ (HINGE_OPS).includes(op))) throw new Error(`hingeDimensions: unknown op ${op}`)
  const accepted = hingeParamsOf(op)
  for (const key of Object.keys(params)) {
    if (!accepted.includes(key)) {
      const hint = key === 'lengthMm' || key === 'knuckles' ? ' — a clevis is always lug, tang, lug, and its length follows from their thicknesses' : ''
      throw new HingeParameterError(`${op}: unknown param "${key}"${hint}`, key, 'hinge/unknown-param')
    }
  }
  const p = withFixedDefaults(op, params)
  const butt = op === 'hinge.butt'
  /** @type {string[]} */
  const warnings = []
  /** @type {Record<string, unknown>} */
  const resolved = {}
  /**
   * @template T
   * @param {string} name
   * @param {T} value
   * @returns {T}
   */
  const keep = (name, value) => {
    resolved[name] = value
    return value
  }

  const pin = keep('pin', enumParam(op, p, 'pin', PIN_KINDS))
  const axialGapMm = keep('axialClearanceMm', numberParam(op, p, 'axialClearanceMm', { exclusive: false }))
  const angleDeg = keep('angleDeg', isFiniteNumber(p.angleDeg) ? p.angleDeg : numberParam(op, p, 'angleDeg', { min: -Infinity }))

  // --- The bolt, first: a bolted hinge's knuckle Ø and lug thickness follow from it. ---
  /** @type {BoltPlan | null} */
  let bolt = null
  /** @type {{ diameterMm: number, fit: 'close' | 'loose', boreMm: number } | null} */
  let rod = null
  let recessDiameterMm = 0
  let headRecessMm = 0
  let nutRecessMm = 0
  /** @type {ReturnType<typeof draftBolt> | null} */
  let boltDraft = null
  if (pin === 'bolt') boltDraft = draftBolt(op, p, keep)
  if (boltDraft) {
    headRecessMm = boltDraft.counterbore?.depthMm ?? 0
    nutRecessMm = boltDraft.trap?.depthMm ?? boltDraft.insert?.depthMm ?? (boltDraft.nutStyle === 'selfTap' ? SCREW_ENGAGE_RATIO * boltDraft.diameterMm : 0)
    recessDiameterMm = Math.max(boltDraft.counterbore?.diameterMm ?? 0, boltDraft.trap?.acrossCornersMm ?? 0, boltDraft.insert?.diameterMm ?? 0)
  }

  // --- Knuckles ---
  // A clevis's default is 2.4 × the bolt (12 mm for M5), and 12 mm when it has no bolt.
  const opDefaultKnuckleMm = butt ? 8 : boltDraft ? 2.4 * metricDiameterOf(boltDraft.size) : 12
  const knuckleDiameterMm = keep(
    'knuckleDiameterMm',
    p.knuckleDiameterMm !== undefined
      ? numberParam(op, p, 'knuckleDiameterMm')
      : boltDraft
        ? ceilHalf(Math.max(opDefaultKnuckleMm, boltDraft.boreMm + 2 * SCREW_BOSS_WALL_MM, recessDiameterMm + 2 * SCREW_BOSS_WALL_MM))
        : opDefaultKnuckleMm
  )
  const R = knuckleDiameterMm / 2

  if (pin === 'rod') {
    const diameterMm = keep('rodDiameterMm', p.rodDiameterMm !== undefined ? numberParam(op, p, 'rodDiameterMm') : Math.round(R * 10) / 10)
    const fit = keep('fit', enumParam(op, { fit: p.fit ?? 'close' }, 'fit', BOLT_FITS))
    rod = { diameterMm, fit, boreMm: round3(diameterMm + FIT_CLEARANCE_MM[fit]) }
  }

  // Outer gap: a print-in-place hinge's radial clearance; a bolted or rod hinge's knuckle gap.
  const radialClearanceInput = pin === 'printInPlace' ? keep('radialClearanceMm', numberParam(op, p, 'radialClearanceMm', { exclusive: false })) : 0
  const outerGapMm = pin === 'printInPlace' ? radialClearanceInput : axialGapMm
  if (outerGapMm <= 0) {
    throw new HingeParameterError(
      `${op}: ${pin === 'printInPlace' ? 'radialClearanceMm' : 'axialClearanceMm'} must be more than 0 — the other side's knuckles need a gap all round`,
      pin === 'printInPlace' ? 'radialClearanceMm' : 'axialClearanceMm'
    )
  }
  if (axialGapMm <= 0) throw new HingeParameterError(`${op}: axialClearanceMm must be more than 0, or neighbouring knuckles fuse`, 'axialClearanceMm')
  const keepOutRadiusMm = R + outerGapMm

  /** @type {KnuckleSpan[]} */
  let knuckles
  /** @type {number} */
  let lengthMm
  /** @type {HingeDimensions['leaf']} */
  let leaf = null
  /** @type {HingeDimensions['lug']} */
  let lug = null
  if (butt) {
    lengthMm = keep('lengthMm', numberParam(op, p, 'lengthMm'))
    const count = keep('knuckles', numberParam(op, p, 'knuckles', { min: 2, exclusive: false, integer: true }))
    const knuckleMm = (lengthMm - (count - 1) * axialGapMm) / count
    if (!(knuckleMm >= 2 * axialGapMm) || knuckleMm <= 0) {
      throw new HingeParameterError(
        `${op}: ${count} knuckles in ${lengthMm} mm with ${axialGapMm} mm gaps leaves each ${round3(knuckleMm)} mm long, under twice the gap — use fewer knuckles or a longer hinge`,
        'knuckles'
      )
    }
    knuckles = Array.from({ length: count }, (_, index) => {
      const fromMm = -lengthMm / 2 + index * (knuckleMm + axialGapMm)
      return { side: /** @type {'A' | 'B'} */ (index % 2 === 0 ? 'A' : 'B'), fromMm, toMm: fromMm + knuckleMm }
    })
    const widthMm = keep('leafWidthMm', numberParam(op, p, 'leafWidthMm'))
    const thicknessMm = keep('leafThicknessMm', numberParam(op, p, 'leafThicknessMm'))
    const align = keep('leafAlign', enumParam(op, p, 'leafAlign', LEAF_ALIGNS))
    if (widthMm <= keepOutRadiusMm + JOINT_WALL_MM) {
      throw new HingeParameterError(`${op}: leafWidthMm ${widthMm} mm does not reach past the knuckles (${round3(keepOutRadiusMm + JOINT_WALL_MM)} mm needed)`, 'leafWidthMm')
    }
    if (thicknessMm > knuckleDiameterMm) throw new HingeParameterError(`${op}: leafThicknessMm must be no more than the knuckle Ø`, 'leafThicknessMm')
    const zMinMm = align === 'tangent' ? -R : -thicknessMm / 2
    leaf = { widthMm, thicknessMm, align, zMinMm, zMaxMm: zMinMm + thicknessMm, holes: leafHolesOf(op, p, keep, { lengthMm, keepOutRadiusMm, widthMm, thicknessMm }) }
  } else {
    const clevisThicknessMm = keep(
      'clevisLugThicknessMm',
      p.clevisLugThicknessMm !== undefined ? numberParam(op, p, 'clevisLugThicknessMm') : boltDraft ? Math.max(5, ceilHalf(Math.max(headRecessMm, nutRecessMm) + SCREW_BOSS_WALL_MM)) : 5
    )
    const tangThicknessMm = keep('tangThicknessMm', numberParam(op, p, 'tangThicknessMm'))
    // 15 mm, or long enough to reach past a knuckle too big for it (M20).
    const lengthLugMm = keep('lugLengthMm', p.lugLengthMm !== undefined ? numberParam(op, p, 'lugLengthMm') : Math.max(15, ceilHalf(keepOutRadiusMm + JOINT_WALL_MM)))
    const base = keep('clevisBase', enumParam(op, p, 'clevisBase', CLEVIS_BASES))
    const baseThicknessMm = keep('baseThicknessMm', numberParam(op, p, 'baseThicknessMm'))
    if (lengthLugMm < keepOutRadiusMm + JOINT_WALL_MM) {
      throw new HingeParameterError(`${op}: lugLengthMm ${lengthLugMm} mm does not reach past the knuckle (${round3(keepOutRadiusMm + JOINT_WALL_MM)} mm needed)`, 'lugLengthMm')
    }
    lengthMm = 2 * clevisThicknessMm + tangThicknessMm + 2 * axialGapMm
    const x0 = -lengthMm / 2
    knuckles = [
      { side: 'A', fromMm: x0, toMm: x0 + clevisThicknessMm },
      { side: 'B', fromMm: -tangThicknessMm / 2, toMm: tangThicknessMm / 2 },
      { side: 'A', fromMm: lengthMm / 2 - clevisThicknessMm, toMm: lengthMm / 2 },
    ]
    lug = { lengthMm: lengthLugMm, clevisThicknessMm, tangThicknessMm, base, baseThicknessMm }
  }

  // --- The pin ---
  /** @type {HingeDimensions['printInPlace']} */
  let printInPlace = null
  let boreMm = 0
  let wallMm = R
  let radialClearanceMm = 0
  if (pin === 'printInPlace') {
    const style = keep('pinStyle', enumParam(op, p, 'pinStyle', PIN_STYLES))
    const boreShape = keep('bore', enumParam(op, p, 'bore', BORE_SHAPES))
    const cr = radialClearanceInput
    if (cr < FUSE_WARNING_MM) warnings.push(`A radial clearance of ${round3(cr)} mm is under ${FUSE_WARNING_MM} mm, and the pin may fuse to its bore on most printers.`)
    if (style === 'captive') {
      const pinDiameterMm = keep('pinDiameterMm', p.pinDiameterMm !== undefined ? numberParam(op, p, 'pinDiameterMm') : R)
      const boreRadiusMm = pinDiameterMm / 2 + cr
      wallMm = R - boreRadiusMm
      if (wallMm < JOINT_WALL_MM) {
        throw new HingeParameterError(`${op}: a ${pinDiameterMm} mm pin with ${cr} mm clearance leaves ${round3(wallMm)} mm of knuckle wall, under ${JOINT_WALL_MM} mm — use a thinner pin, less clearance or bigger knuckles`, params.pinDiameterMm === undefined ? 'radialClearanceMm' : 'pinDiameterMm')
      }
      boreMm = 2 * boreRadiusMm
      radialClearanceMm = cr
      printInPlace = { style, pinRadiusMm: pinDiameterMm / 2, radialClearanceMm: cr, boreRadiusMm, bore: boreShape, coneAngleDeg: 45, cones: [] }
      if (knuckles[0].side !== knuckles[knuckles.length - 1].side) warnings.push('With an even number of knuckles the pin is open at one end, so leaf B can slide off it.')
    } else {
      const coneAngleDeg = keep('coneAngleDeg', numberParam(op, p, 'coneAngleDeg'))
      if (coneAngleDeg >= 80) throw new HingeParameterError(`${op}: coneAngleDeg must be under 80°`, 'coneAngleDeg')
      const alpha = (coneAngleDeg * Math.PI) / 180
      const shortestB = Math.min(...knuckles.filter((k) => k.side === 'B').map((k) => k.toMm - k.fromMm))
      const depthMaxMm = (shortestB - JOINT_WALL_MM) / 2
      const derivedRadiusMm = Math.floor(10 * (depthMaxMm + axialGapMm - cr / Math.sin(alpha)) * Math.tan(alpha)) / 10
      const pinDiameterMm = keep('pinDiameterMm', p.pinDiameterMm !== undefined ? numberParam(op, p, 'pinDiameterMm') : Math.min(R, 2 * derivedRadiusMm))
      if (!(pinDiameterMm > 0)) throw new HingeParameterError(`${op}: the tang or knuckles are too thin for a cone pin — make them longer or use a captive pin`, 'pinDiameterMm')
      const rp = pinDiameterMm / 2
      const heightMm = rp / Math.tan(alpha)
      const socketHeightMm = heightMm + cr / Math.sin(alpha)
      const socketBaseRadiusMm = rp + cr / Math.cos(alpha)
      const depthMm = socketHeightMm - axialGapMm
      if (heightMm <= axialGapMm) throw new HingeParameterError(`${op}: a ${pinDiameterMm} mm cone does not reach across the ${axialGapMm} mm gap`, 'pinDiameterMm')
      if (2 * depthMm > shortestB - JOINT_WALL_MM + 1e-9) {
        throw new HingeParameterError(`${op}: the cone sockets meet inside a ${round3(shortestB)} mm knuckle — use a smaller pinDiameterMm or longer knuckles`, 'pinDiameterMm')
      }
      wallMm = R - socketBaseRadiusMm
      if (wallMm < JOINT_WALL_MM) throw new HingeParameterError(`${op}: the cone socket leaves ${round3(wallMm)} mm of knuckle wall, under ${JOINT_WALL_MM} mm`, 'pinDiameterMm')
      /** @type {Cone[]} */
      const cones = []
      for (let index = 0; index + 1 < knuckles.length; index += 1) {
        const left = knuckles[index]
        const right = knuckles[index + 1]
        cones.push(left.side === 'A' ? { atMm: left.toMm, direction: 1, baseRadiusMm: rp, heightMm, socketHeightMm, socketBaseRadiusMm } : { atMm: right.fromMm, direction: -1, baseRadiusMm: rp, heightMm, socketHeightMm, socketBaseRadiusMm })
      }
      radialClearanceMm = cr
      printInPlace = { style, pinRadiusMm: rp, radialClearanceMm: cr, boreRadiusMm: 0, bore: boreShape, coneAngleDeg, cones }
      if (knuckles[0].side !== knuckles[knuckles.length - 1].side) warnings.push('With an even number of knuckles one end has no cone to hold it, so leaf B can pull off that end.')
    }
  } else if (rod) {
    boreMm = rod.boreMm
    radialClearanceMm = (rod.boreMm - rod.diameterMm) / 2
    wallMm = R - boreMm / 2
    if (wallMm < JOINT_WALL_MM) throw new HingeParameterError(`${op}: a ${round3(boreMm)} mm rod bore leaves ${round3(wallMm)} mm of knuckle wall, under ${JOINT_WALL_MM} mm`, 'rodDiameterMm')
  } else if (boltDraft) {
    boreMm = boltDraft.boreMm
    radialClearanceMm = (boltDraft.boreMm - boltDraft.diameterMm) / 2
    wallMm = R - boreMm / 2
    if (wallMm < SCREW_BOSS_WALL_MM) {
      throw new HingeParameterError(`${op}: a ${round3(boreMm)} mm bolt bore leaves ${round3(wallMm)} mm of wall, under ${SCREW_BOSS_WALL_MM} mm — use bigger knuckles`, 'knuckleDiameterMm')
    }
    if (recessDiameterMm > 0 && R - recessDiameterMm / 2 < JOINT_WALL_MM) {
      throw new HingeParameterError(`${op}: a ${round3(recessDiameterMm)} mm recess for the head or nut leaves under ${JOINT_WALL_MM} mm of wall — use bigger knuckles`, 'knuckleDiameterMm')
    }
    bolt = placeBolt(op, boltDraft, { lengthMm, knuckles, knuckleDiameterMm, headRecessMm, nutRecessMm })
  }

  // --- Facets: fine enough that every faceted gap stays at least three quarters open. ---
  const gaps = [outerGapMm, ...(radialClearanceMm > 0 ? [radialClearanceMm] : [])]
  const smallestGap = Math.min(...gaps)
  const largestRadius = Math.max(keepOutRadiusMm, recessDiameterMm / 2)
  const needed = Math.PI / Math.acos(Math.max(-1, 1 - smallestGap / (4 * largestRadius)))
  const segments = Math.min(MAX_SEGMENTS, Math.max(MIN_SEGMENTS, Math.ceil(needed / 8) * 8))

  // --- Range of motion and the pose ---
  const inradiusMm = keepOutRadiusMm * Math.cos(Math.PI / segments)
  /** @type {import('./motion.js').SectionRect[]} */
  let sideA
  /** @type {import('./motion.js').SectionRect[]} */
  let sideB
  if (leaf) {
    sideA = [{ yMinMm: -leaf.widthMm, yMaxMm: 0, zMinMm: leaf.zMinMm, zMaxMm: leaf.zMaxMm }]
    sideB = [{ yMinMm: 0, yMaxMm: leaf.widthMm, zMinMm: leaf.zMinMm, zMaxMm: leaf.zMaxMm }]
  } else {
    const l = /** @type {NonNullable<HingeDimensions['lug']>} */ (lug)
    sideA = l.base === 'plate' ? [{ yMinMm: -l.lengthMm - l.baseThicknessMm, yMaxMm: -l.lengthMm, zMinMm: -R, zMaxMm: R }] : []
    sideB = [{ yMinMm: 0, yMaxMm: l.lengthMm, zMinMm: -R, zMaxMm: R }]
  }
  const range = rangeOfMotion({ sideA, sideB, keepOutRadiusMm: Math.max(R, Math.min(inradiusMm, keepOutRadiusMm)) })
  let poseDeg = angleDeg
  if (!range.full && (angleDeg > range.maxDeg || angleDeg < range.minDeg)) {
    poseDeg = Math.min(range.maxDeg, Math.max(range.minDeg, angleDeg))
    warnings.push(`Pose ${round3(angleDeg)}° is past the range of motion (${range.minDeg}° to ${range.maxDeg}°), so it is shown at ${poseDeg}°.`)
  }

  return {
    op: /** @type {HingeOp} */ (op),
    params: resolved,
    pin,
    lengthMm,
    knuckleRadiusMm: R,
    axialGapMm,
    outerGapMm,
    keepOutRadiusMm,
    segments,
    knuckles,
    leaf,
    lug,
    printInPlace,
    bolt,
    rod,
    boreMm,
    wallMm,
    radialClearanceMm,
    range,
    angleDeg,
    poseDeg,
    warnings,
  }
}

/**
 * Leaf screw holes: a metric flat-head size from the fastener table, or none.
 *
 * @param {string} op
 * @param {Record<string, unknown>} p
 * @param {<T>(name: string, value: T) => T} keep
 * @param {{ lengthMm: number, keepOutRadiusMm: number, widthMm: number, thicknessMm: number }} leaf
 * @returns {NonNullable<HingeDimensions['leaf']>['holes']}
 */
function leafHolesOf(op, p, keep, { lengthMm, keepOutRadiusMm, widthMm, thicknessMm }) {
  const sizes = Object.keys(fastenerSpecs.flat)
  const size = keep('leafHoles', enumParam(op, p, 'leafHoles', ['none', ...sizes]))
  if (size === 'none') return null
  const count = keep('leafHoleCount', numberParam(op, p, 'leafHoleCount', { min: 1, exclusive: false, integer: true }))
  const row = /** @type {{ headDiameterMm: number, headHeightMm: number, bodyDiameterMm: number, fitDiameterMm?: Record<string, number> }} */ (fastenerSpecs.flat[size])
  const boreMm = row.fitDiameterMm?.close ?? row.bodyDiameterMm + 0.2
  const headDiameterMm = row.headDiameterMm + 0.4
  const headHeightMm = row.headHeightMm + 0.2
  if (headHeightMm > thicknessMm - 0.4) throw new HingeParameterError(`${op}: an ${size.toUpperCase()} countersink is deeper than a ${thicknessMm} mm leaf`, 'leafHoles')
  const yMm = (keepOutRadiusMm + widthMm) / 2
  if (yMm - headDiameterMm / 2 < keepOutRadiusMm || yMm + headDiameterMm / 2 > widthMm) {
    throw new HingeParameterError(`${op}: an ${size.toUpperCase()} countersink does not fit across the leaf beside the knuckles — use a wider leaf`, 'leafWidthMm')
  }
  const xMm = Array.from({ length: count }, (_, index) => -lengthMm / 2 + (lengthMm * (index + 0.5)) / count)
  if (count > 1 && lengthMm / count < headDiameterMm + JOINT_WALL_MM) throw new HingeParameterError(`${op}: ${count} holes do not fit along the leaf`, 'leafHoleCount')
  return { size, count, boreMm, headDiameterMm, headHeightMm, yMm, xMm }
}

/**
 * A bolted hinge's hardware choices, before the hinge's length is known.
 *
 * @param {string} op
 * @param {Record<string, unknown>} p
 * @param {<T>(name: string, value: T) => T} keep
 */
function draftBolt(op, p, keep) {
  const size = keep('boltSize', enumParam(op, p, 'boltSize', HINGE_BOLT_SIZES))
  const type = keep('boltType', enumParam(op, p, 'boltType', BOLT_TYPES))
  const fitValue = p.fit ?? 'close'
  const fit = keep('fit', enumParam(op, { fit: fitValue }, 'fit', BOLT_FITS))
  const rows = /** @type {Record<string, { headDiameterMm: number, headHeightMm: number, bodyDiameterMm: number, fitDiameterMm: Record<string, number> }>} */ (fastenerSpecs[type])
  if (!Object.hasOwn(rows, size)) {
    throw new HingeParameterError(`${op}: there is no ${type} bolt in ${size.toUpperCase()} — ${type === 'hex' ? 'hex heads start at M10; use socket' : 'choose another size'}`, 'boltType')
  }
  const row = rows[size]
  const diameterMm = row.bodyDiameterMm
  const boreMm = row.fitDiameterMm[fit]
  const pitchMm = standardThread(size, 'coarse')?.pitchMm ?? 0.2 * diameterMm
  const head = keep('head', enumParam(op, p, 'head', HEAD_STYLES))
  const nutStyle = keep('nutStyle', enumParam(op, p, 'nutStyle', NUT_STYLES))
  const nutType = keep('nutType', enumParam(op, p, 'nutType', NUT_TYPES))
  const springWasher = keep('springWasher', enumParam(op, p, 'springWasher', SPRING_WASHERS))
  const springWasherAt = keep('springWasherAt', enumParam(op, p, 'springWasherAt', WASHER_SIDES))
  const plainWashers = keep('plainWashers', enumParam(op, p, 'plainWashers', PLAIN_WASHERS))
  const nutProud = nutStyle === 'proud'
  if (!nutProud && springWasher !== 'none' && springWasherAt === 'nut') {
    throw new HingeParameterError(`${op}: a spring washer at the nut needs a proud nut — a ${nutStyle === 'trap' ? 'trapped nut' : nutStyle === 'insert' ? 'heat-set insert' : 'self-tapped hole'} has no face for it to sit on`, 'springWasherAt')
  }
  if (!nutProud && (plainWashers === 'nut' || plainWashers === 'both')) {
    throw new HingeParameterError(`${op}: a plain washer at the nut needs a proud nut`, 'plainWashers')
  }
  /**
   * @param {'plain' | 'split' | 'disc'} washerType
   * @returns {WasherInStack}
   */
  const washerOf = (washerType) => {
    const table = washerType === 'plain' ? washerSpecs : washerType === 'split' ? splitWasherSpecs : discSpringSpecs
    if (!Object.hasOwn(table, size)) {
      throw new HingeParameterError(`${op}: there is no ${washerType === 'split' ? 'DIN 127 B split washer' : washerType === 'disc' ? 'DIN 2093 disc spring' : 'plain washer'} for ${size.toUpperCase()}`, washerType === 'plain' ? 'plainWashers' : 'springWasher')
    }
    const w = /** @type {{ odMm: number, idMm: number, thicknessMm: number, freeHeightMinMm?: number, freeHeightMaxMm?: number }} */ (table[size])
    return {
      type: washerType,
      spec: size,
      odMm: w.odMm,
      idMm: w.idMm,
      thicknessMm: w.thicknessMm,
      fromMm: 0,
      ...(w.freeHeightMinMm === undefined ? {} : { freeHeightMinMm: w.freeHeightMinMm, freeHeightMaxMm: w.freeHeightMaxMm }),
    }
  }
  // From the bolt head (or nut) toward the hinge: the spring washer, then the plain washer
  // against the plastic, so the spring washer never bites the print.
  /** @type {{ head: WasherInStack[], nut: WasherInStack[] }} */
  const stack = { head: [], nut: [] }
  for (const side of /** @type {const} */ (['head', 'nut'])) {
    if (springWasher !== 'none' && springWasherAt === side) stack[side].push(washerOf(springWasher))
    if (plainWashers === side || plainWashers === 'both') stack[side].push(washerOf('plain'))
  }
  const headStackMm = stack.head.reduce((sum, w) => sum + w.thicknessMm, 0)
  const counterbore =
    head === 'counterbore'
      ? { diameterMm: round3(Math.max(row.headDiameterMm, ...stack.head.map((w) => w.odMm)) + COUNTERBORE_CLEARANCE_MM), depthMm: round3(row.headHeightMm + headStackMm) }
      : null
  const nutRows = nutType === 'nyloc' ? nylocNutSpecs : nutSpecs
  const needsNut = nutStyle === 'trap' || nutStyle === 'proud'
  if (needsNut && !Object.hasOwn(nutRows, size)) {
    throw new HingeParameterError(`${op}: there is no ${nutType === 'nyloc' ? 'ISO 10511 nyloc' : 'hex'} nut for ${size.toUpperCase()}`, 'nutType')
  }
  const nutRow = needsNut ? nutRows[size] : nutSpecs[size]
  const trap = nutStyle === 'trap' ? { acrossCornersMm: round3(nutRow.acrossCornersMm + NUT_TRAP_CLEARANCE_MM), depthMm: nutRow.heightMm } : null
  /** @type {{ diameterMm: number, depthMm: number } | null} */
  let insert = null
  if (nutStyle === 'insert') {
    // An M5 heat-set insert's hole is about 6.4 mm and its length 6–10 mm: 1.3 × and 2 × the bolt.
    const insertMm = keep('insertDiameterMm', p.insertDiameterMm !== undefined ? numberParam(op, p, 'insertDiameterMm') : Math.round(13 * diameterMm) / 10)
    const depthMm = keep('insertDepthMm', p.insertDepthMm !== undefined ? numberParam(op, p, 'insertDepthMm') : 2 * diameterMm)
    if (insertMm <= boreMm) throw new HingeParameterError(`${op}: insertDiameterMm must be wider than the ${boreMm} mm bolt bore`, 'insertDiameterMm')
    insert = { diameterMm: insertMm, depthMm }
  }
  return {
    size,
    type,
    fit,
    diameterMm,
    boreMm,
    pitchMm,
    headDiameterMm: row.headDiameterMm,
    headHeightMm: row.headHeightMm,
    head,
    nutStyle,
    nutType,
    springWasher,
    springWasherAt,
    plainWashers,
    counterbore,
    trap,
    insert,
    stack,
    nutRow,
  }
}

/**
 * Lay the bolt, its washers and its nut out along the axis, and choose its stock length.
 *
 * @param {string} op
 * @param {NonNullable<ReturnType<typeof draftBolt>>} draft
 * @param {{ lengthMm: number, knuckles: KnuckleSpan[], knuckleDiameterMm: number, headRecessMm: number, nutRecessMm: number }} hinge
 * @returns {BoltPlan}
 */
function placeBolt(op, draft, { lengthMm, knuckles, knuckleDiameterMm, headRecessMm, nutRecessMm }) {
  const half = lengthMm / 2
  const first = knuckles[0]
  const last = knuckles[knuckles.length - 1]
  const firstMm = first.toMm - first.fromMm
  const lastMm = last.toMm - last.fromMm
  if (headRecessMm > firstMm - RECESS_FLOOR_MM + 1e-9) {
    throw new HingeParameterError(`${op}: the ${round3(headRecessMm)} mm counterbore is deeper than its ${round3(firstMm)} mm ${knuckles.length === 3 && op === 'hinge.clevis' ? 'lug' : 'knuckle'} less a ${RECESS_FLOOR_MM} mm floor — stand the head proud or make it thicker`, 'head')
  }
  if (nutRecessMm > lastMm - (draft.nutStyle === 'selfTap' ? 0 : RECESS_FLOOR_MM) + 1e-9) {
    throw new HingeParameterError(`${op}: the ${round3(nutRecessMm)} mm ${draft.nutStyle === 'trap' ? 'nut trap' : draft.nutStyle === 'insert' ? 'insert bore' : 'thread engagement'} is deeper than its ${round3(lastMm)} mm ${op === 'hinge.clevis' ? 'lug' : 'knuckle'}${draft.nutStyle === 'selfTap' ? '' : ` less a ${RECESS_FLOOR_MM} mm floor`}`, 'nutStyle')
  }
  /** @type {WasherInStack[]} */
  const washers = []
  // Head side: from the counterbore floor (or the end face) outward to −X.
  let x = draft.head === 'counterbore' ? -half + headRecessMm : -half
  for (const washer of [...draft.stack.head].reverse()) {
    x -= washer.thicknessMm
    washers.push({ ...washer, fromMm: x })
  }
  const headFaceMm = x
  // Nut side.
  let nut = null
  let endMm
  let gripMm
  const extraMm = draft.nutType === 'nyloc' ? 1.5 * draft.pitchMm : 0
  if (draft.nutStyle === 'proud') {
    let y = half
    for (const washer of [...draft.stack.nut].reverse()) {
      washers.push({ ...washer, fromMm: y })
      y += washer.thicknessMm
    }
    nut = { acrossCornersMm: draft.nutRow.acrossCornersMm, heightMm: draft.nutRow.heightMm, fromMm: y }
    gripMm = y - headFaceMm
    endMm = y + draft.nutRow.heightMm + 1.5 * draft.pitchMm
  } else if (draft.nutStyle === 'trap') {
    nut = { acrossCornersMm: draft.nutRow.acrossCornersMm, heightMm: draft.nutRow.heightMm, fromMm: half - draft.nutRow.heightMm }
    gripMm = half - draft.nutRow.heightMm - headFaceMm
    endMm = half + extraMm
  } else if (draft.nutStyle === 'insert') {
    const insert = /** @type {{ diameterMm: number, depthMm: number }} */ (draft.insert)
    gripMm = half - insert.depthMm - headFaceMm
    endMm = half
  } else {
    gripMm = half - lastMm - headFaceMm
    endMm = half - lastMm + SCREW_ENGAGE_RATIO * draft.diameterMm
  }
  const neededMm = round3(endMm - headFaceMm)
  const longest = LONGEST_STOCK_MM[draft.size]
  const stockMm = STOCK_LENGTHS_MM.find((length) => length <= longest && length >= neededMm - 1e-9)
  if (stockMm === undefined) {
    throw new HingeParameterError(`${op}: the bolt needs to be at least ${neededMm} mm long, longer than any stock ${draft.size.toUpperCase()} (${longest} mm) — use a bigger bolt or thinner lugs`, 'boltSize', 'hinge/no-stock-length')
  }
  // Round clearance outside the hinge for a proud head or a proud nut and their washers.
  const extensionMm = BORE_EXTENSION_RATIO * knuckleDiameterMm
  /** @type {BoltPlan['clearances']} */
  const clearances = []
  if (draft.head === 'proud') {
    const widest = Math.max(draft.headDiameterMm, ...draft.stack.head.map((w) => w.odMm))
    clearances.push({ diameterMm: round3(widest + COUNTERBORE_CLEARANCE_MM), fromMm: -half - extensionMm, toMm: -half })
  }
  if (draft.nutStyle === 'proud') {
    const widest = Math.max(draft.nutRow.acrossCornersMm, ...draft.stack.nut.map((w) => w.odMm))
    clearances.push({ diameterMm: round3(widest + COUNTERBORE_CLEARANCE_MM), fromMm: half, toMm: half + extensionMm })
  }
  return {
    size: draft.size,
    type: draft.type,
    fit: draft.fit,
    diameterMm: draft.diameterMm,
    boreMm: draft.boreMm,
    pitchMm: draft.pitchMm,
    headDiameterMm: draft.headDiameterMm,
    headHeightMm: draft.headHeightMm,
    head: draft.head,
    nutStyle: draft.nutStyle,
    nutType: draft.nutType,
    springWasher: draft.springWasher,
    springWasherAt: draft.springWasherAt,
    plainWashers: draft.plainWashers,
    washers,
    nut,
    counterbore: draft.counterbore,
    trap: draft.trap,
    insert: draft.insert,
    pilot: draft.nutStyle === 'selfTap' ? { diameterMm: round3(SELF_TAP_PILOT_RATIO * draft.diameterMm), fromMm: half - lastMm } : null,
    headFaceMm: round3(headFaceMm),
    endMm: round3(endMm),
    gripMm: round3(gripMm),
    neededMm,
    stockMm,
    clearances,
  }
}
