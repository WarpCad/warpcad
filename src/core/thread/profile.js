// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Screw-thread profiles, their clearance offset and the transverse section a helical thread is
 * twisted from (TODO/core-074).
 *
 * ## The construction this feeds
 *
 * A thread is built the way `gear.worm` builds its worm (`../gear/worm.js`, core-047): its
 * **transverse section** twisted once per lead through the whole length, in one
 * walled ring to ring with no boolean. A point at axial offset `a` from a crest's centre lies,
 * in the section, at bearing `θ = ∓2π·a / lead` (minus for a right hand), so the section is the
 * polar curve `r(θ) = R(∓θ·lead / 2π)`, where `R(a)` is the **axial profile** — radius as a
 * function of axial position, one pitch periodic. Twisting that section by `±2π·z / lead`
 * (`./helix.js`, CCW going up for a right hand) puts the axial profile `R(z − z₀)` on every
 * half-plane through the axis, for either hand, so an asymmetric (buttress) tooth keeps its
 * orientation in Z whichever way it winds. `starts` threads share one lead, `lead = pitch ×
 * starts`: the section then has `starts` teeth.
 *
 * ## The profiles (basic forms, heights from the axis)
 *
 * | `profile` | Flanks (from radial) | Depth | Crest / root flats |
 * |---|---|---|---|
 * | `iso` | 30° / 30° (60° included) | `5H/8 = 0.5413·P`, `H = P·√3/2` | `P/8` at the major, `P/4` at the minor |
 * | `acme` | 14.5° / 14.5° (29° included) | `P/2` | equal, `0.3707·P` each |
 * | `square` | 0° / 0° | `P/2` | equal, `P/2` each |
 * | `buttress` | 7° on the **+Z** side, 45° on the −Z side | `0.6·P` | equal, `0.1632·P` each |
 *
 * ISO is the basic profile of ISO 68-1 as Wikipedia's "ISO metric screw thread" gives it
 * (depth `0.54125·P`, the outer `H/8` and inner `H/4` of the fundamental triangle cut off).
 * ACME's 29° and depth `P/2` are from Wikipedia's "Trapezoidal thread form". The buttress
 * angles (a load flank of up to 7°, a 45° trailing flank) are from Wikipedia's "Buttress
 * thread"; that page gives no depth, so `0.6·P` with equal flats is **this project's** form,
 * not a reproduction of ANSI B1.9 (which rounds its root). The square thread's `P/2` depth
 * and half-pitch tooth are the conventional proportions, likewise not from a standard. Every
 * form is used **unrounded** for both sides: a printed thread's roots are not machined radii.
 *
 * The buttress load flank faces +Z: the near-radial face is the top of each tooth, so a rod
 * built this way bears a thrust that pushes it toward +Z through its nut. Turn the part over
 * for the other direction.
 *
 * ## Clearance lives on the internal side only
 *
 * `clearanceMm` is the print tolerance between mating parts. The external side (a rod) is the
 * basic profile exactly; the internal side (a hole cutter, a nut's bore) is the same profile
 * **offset outward by `clearanceMm` in the axial plane, normal to every flank, crest and
 * root** — the Minkowski sum with a disc, so convex corners round and concave ones stay sharp
 * ({@link axialRadiusAt}). Measured in the axial plane, so on a helix the gap normal to the
 * surface is `clearanceMm` times the cosine of the small lead angle. A rod and a hole made from
 * the same params therefore mate with exactly this gap: the clearance is applied in one place.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no three.js, no `@jscad/modeling`.
 *
 * @module core/thread/profile
 */

import { UserFacingError } from '../userError.js'

const DEG_TO_RAD = Math.PI / 180
const TWO_PI = 2 * Math.PI

/** The thread forms, in the order a picker lists them. */
export const THREAD_PROFILES = Object.freeze(/** @type {const} */ (['iso', 'acme', 'square', 'buttress']))

/** @typedef {typeof THREAD_PROFILES[number]} ThreadProfile */

/** Right hand: CCW going up, as `../gear/helix.js`. */
export const THREAD_HANDS = Object.freeze(/** @type {const} */ (['right', 'left']))

/** @typedef {typeof THREAD_HANDS[number]} ThreadHand */

/** `external`: the basic profile (a rod). `internal`: grown by the clearance (a hole, a nut). */
export const THREAD_SIDES = Object.freeze(/** @type {const} */ (['external', 'internal']))

/** @typedef {typeof THREAD_SIDES[number]} ThreadSide */

/**
 * The default print clearance between mating threads, mm, normal to the flanks. On a 60° ISO
 * flank that is twice as much radially (0.3 mm), about the play an FDM printer at 0.4 mm
 * nozzle needs; a tighter printer can lower it. An assumption, stated so it can be revisited.
 */
export const DEFAULT_CLEARANCE_MM = 0.15

/**
 * The most slices per turn of the lead, and section points per turn, a thread gets when
 * `segmentsPerTurn` is not given ({@link defaultSegmentsPerTurn}; a wide, fine thread whose floor
 * is higher gets its floor). At 48, an M6 × 1 is ~5 µm of chord sag at the crest and an M20 a
 * little over 20 µm.
 */
export const DEFAULT_SEGMENTS_PER_TURN = 48

/**
 * The closest a default thread's rows (one ring a slice, `lead / segmentsPerTurn` apart along Z)
 * may stand, mm. CuraEngine 5.13 joins corners within 30 µm as it loads a file (after rounding
 * every coordinate to a whole µm), and where that joins a ring to the next it folds a flank and
 * logs *Overlapping faces*: at 48 a turn, the rows of M4 to M8 coarse (14.6-26 µm) did, M10's
 * (31.3 µm) did not (FIND-core-096, FIND-core-100). 1 µm over Cura's weld, for its rounding.
 */
export const MIN_ROW_GAP_MM = 0.031

/**
 * The most chord sag at the crest, mm, that keeping rows {@link MIN_ROW_GAP_MM} apart may cost a
 * default thread: where that gap would need fewer slices than this allows (a fine pitch, or a
 * thread under M4), the default takes the fewest that keep the crest this round, and its rows
 * stay closer. About what 48 a turn already gives an M20 to M24, and under the XY resolution of
 * an FDM or resin printer.
 */
export const MAX_DEFAULT_SAG_MM = 0.025

/** The most section points or slices per turn a record may ask for. */
export const MAX_SEGMENTS_PER_TURN = 720

/**
 * The most vertices one thread may have (section points × slices). Checked before anything is
 * built. An M20 × 40 at the default is ~45 000.
 */
export const THREAD_VERTEX_BUDGET = 2_000_000

/** Caps on hostile values, checked before any arithmetic. Lengths in mm. */
export const THREAD_LIMITS = Object.freeze({
  majorDiameterMm: 1000,
  pitchMm: 50,
  lengthMm: 2000,
  starts: 8,
})

/**
 * The thinnest collar wall a `thread.nut` may have, mm: two perimeters of a 0.4 mm nozzle,
 * between the internal thread's major circle (clearance included) and the collar's flats.
 */
export const MIN_COLLAR_WALL_MM = 0.8

/**
 * @typedef {object} ProfileForm
 * @property {number} depthPerPitch
 * @property {number} lowerFlankDeg The −Z flank, from radial.
 * @property {number} upperFlankDeg The +Z flank, from radial.
 * @property {number | null} crestPerPitch The crest flat; `null` splits the rest equally.
 */

/** @type {Readonly<Record<ThreadProfile, ProfileForm>>} */
const FORMS = Object.freeze({
  iso: { depthPerPitch: (5 / 8) * (Math.sqrt(3) / 2), lowerFlankDeg: 30, upperFlankDeg: 30, crestPerPitch: 1 / 8 },
  acme: { depthPerPitch: 0.5, lowerFlankDeg: 14.5, upperFlankDeg: 14.5, crestPerPitch: null },
  square: { depthPerPitch: 0.5, lowerFlankDeg: 0, upperFlankDeg: 0, crestPerPitch: null },
  buttress: { depthPerPitch: 0.6, lowerFlankDeg: 45, upperFlankDeg: 7, crestPerPitch: null },
})

/**
 * A thread param that cannot be built, named. Its message is the user's to read (it may be
 * shown by the Inspector or an AI tool); `code` is a fixed string for error reporting.
 */
export class ThreadParameterError extends UserFacingError {
  /**
   * @param {string} message
   * @param {string} param The param to change.
   * @param {string} [code]
   */
  constructor(message, param, code = 'thread/parameter') {
    super(code, message)
    this.name = 'ThreadParameterError'
    /** @type {string} */
    this.param = param
  }
}

/**
 * @typedef {object} ThreadParams
 * @property {number} majorDiameterMm The external thread's crest diameter.
 * @property {number} pitchMm Crest to crest along the axis.
 * @property {number} lengthMm Along Z.
 * @property {number} [starts=1]
 * @property {ThreadHand} [hand='right']
 * @property {ThreadProfile} [profile='iso']
 * @property {number} [clearanceMm] Default {@link DEFAULT_CLEARANCE_MM}; internal side only.
 * @property {number} [chamferMm=0] A 45° lead-in at both ends, radial depth, at most the thread depth.
 * @property {number} [segmentsPerTurn] Default {@link defaultSegmentsPerTurn}.
 */

/** @typedef {'shorter-than-one-turn'} ThreadWarning The part is shorter than one lead. */

/**
 * @typedef {object} ThreadDimensions
 * @property {number} majorDiameterMm
 * @property {number} minorDiameterMm `major − 2·depth`.
 * @property {number} pitchMm
 * @property {number} leadMm `pitch × starts`.
 * @property {number} lengthMm
 * @property {number} turns `length / lead`.
 * @property {number} starts
 * @property {ThreadHand} hand
 * @property {ThreadProfile} profile
 * @property {number} depthMm Crest to root, radial.
 * @property {number} crestFlatMm Axial width of the flat at the major diameter.
 * @property {number} rootFlatMm Axial width of the flat at the minor diameter.
 * @property {number} lowerFlankDeg
 * @property {number} upperFlankDeg
 * @property {number} clearanceMm
 * @property {number} chamferMm
 * @property {number} segmentsPerTurn Resolved.
 * @property {number} minSegmentsPerTurn The floor for this thread.
 * @property {ThreadWarning[]} warnings
 */

/**
 * The fewest slices (and section points) per turn this thread may be built with: a step of
 * `2π/n` cuts the crest circle by a chord whose dip, `r·(1 − cos(π/n))`, stays within a quarter
 * of the thread depth. At 2 or fewer a half-turn step folds the twisted walls through the axis,
 * which is not a solid at all; above that the solid is closed but, below this floor, its chords
 * plane off so much of the crest that it is no longer the thread asked for.
 *
 * @param {number} majorRadiusMm
 * @param {number} depthMm
 * @returns {number}
 */
export function minSegmentsPerTurn(majorRadiusMm, depthMm) {
  const cosine = 1 - depthMm / (4 * majorRadiusMm)
  return Math.max(3, Math.ceil(Math.PI / Math.acos(Math.max(-1, cosine)) - 1e-9))
}

/**
 * The slices per turn a thread gets when its record gives none (FIND-core-100): as many as keep
 * its rows at least {@link MIN_ROW_GAP_MM} apart along Z, but no fewer than keep the crest's chord
 * sag within {@link MAX_DEFAULT_SAG_MM}, no more than {@link DEFAULT_SEGMENTS_PER_TURN}, and never
 * under the thread's floor. Rows are a lead apart per turn, so a multi-start thread counts its
 * lead, not its pitch. M4 × 0.7 gets 22, M6 × 1 32, M8 × 1.25 40, and M10 × 1.5 and coarser 48.
 *
 * @param {number} leadMm
 * @param {number} majorRadiusMm
 * @param {number} floor {@link minSegmentsPerTurn}.
 * @returns {number}
 */
export function defaultSegmentsPerTurn(leadMm, majorRadiusMm, floor) {
  const rowCap = Math.floor(leadMm / MIN_ROW_GAP_MM + 1e-9)
  const cosine = 1 - MAX_DEFAULT_SAG_MM / majorRadiusMm
  const sagFloor = Math.max(3, Math.ceil(Math.PI / Math.acos(Math.max(-1, cosine)) - 1e-9))
  return Math.max(floor, Math.min(DEFAULT_SEGMENTS_PER_TURN, Math.max(rowCap, sagFloor)))
}

/**
 * @param {Record<string, unknown>} p
 * @param {string} name
 * @param {number} max
 * @param {string} prefix
 * @returns {number}
 */
function positive(p, name, max, prefix) {
  const value = p[name]
  if (value === undefined) {
    throw new ThreadParameterError(`${prefix}${name} is required`, name, 'thread/missing')
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || !(value > 0)) {
    throw new ThreadParameterError(`${prefix}${name} must be a finite number of millimetres, more than 0, got ${String(value)}`, name)
  }
  if (value > max) throw new ThreadParameterError(`${prefix}${name} must be at most ${max} mm, got ${value}`, name)
  return value
}

/**
 * @param {Record<string, unknown>} p
 * @param {string} name
 * @param {number} fallback
 * @param {string} prefix
 * @returns {number}
 */
function nonNegative(p, name, fallback, prefix) {
  const value = p[name] ?? fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ThreadParameterError(`${prefix}${name} must be a finite number of millimetres, 0 or more, got ${String(value)}`, name)
  }
  return value
}

/**
 * @template {string} T
 * @param {Record<string, unknown>} p
 * @param {string} name
 * @param {readonly T[]} options
 * @param {T} fallback
 * @param {string} prefix
 * @returns {T}
 */
function oneOf(p, name, options, fallback, prefix) {
  const value = p[name] ?? fallback
  if (!options.includes(/** @type {T} */ (value))) {
    throw new ThreadParameterError(`${prefix}${name} must be ${options.map((o) => `'${o}'`).join(', ')}, got ${String(value)}`, name)
  }
  return /** @type {T} */ (value)
}

/**
 * A thread's derived dimensions. Every value is checked — caps first, then the rules that need
 * arithmetic (a core left inside the root, a chamfer within the thread, a sampling fine enough)
 * — before any geometry exists.
 *
 * @param {ThreadParams} params
 * @param {{ op?: string }} [options] `op` prefixes every message (e.g. `'thread.rod'`).
 * @returns {ThreadDimensions}
 * @throws {ThreadParameterError} naming the param to change.
 */
export function threadDimensions(params, { op } = {}) {
  const p = /** @type {Record<string, unknown>} */ (params)
  const prefix = op ? `${op}: ` : ''
  const majorDiameterMm = positive(p, 'majorDiameterMm', THREAD_LIMITS.majorDiameterMm, prefix)
  const pitchMm = positive(p, 'pitchMm', THREAD_LIMITS.pitchMm, prefix)
  const lengthMm = positive(p, 'lengthMm', THREAD_LIMITS.lengthMm, prefix)
  const starts = p.starts ?? 1
  if (typeof starts !== 'number' || !Number.isInteger(starts) || starts < 1 || starts > THREAD_LIMITS.starts) {
    throw new ThreadParameterError(`${prefix}starts must be a whole number from 1 to ${THREAD_LIMITS.starts}, got ${String(starts)}`, 'starts')
  }
  const hand = oneOf(p, 'hand', THREAD_HANDS, 'right', prefix)
  const profile = oneOf(p, 'profile', THREAD_PROFILES, 'iso', prefix)
  const clearanceMm = nonNegative(p, 'clearanceMm', DEFAULT_CLEARANCE_MM, prefix)
  // Within a pitch, the offset of any point reaches only its own period's neighbours, which is
  // all {@link axialRadiusAt} reads; past it the internal thread is long gone anyway.
  if (!(clearanceMm < pitchMm)) {
    throw new ThreadParameterError(`${prefix}clearanceMm ${clearanceMm} must be less than the pitch (${pitchMm} mm)`, 'clearanceMm')
  }
  const chamferMm = nonNegative(p, 'chamferMm', 0, prefix)

  const form = FORMS[profile]
  const depthMm = form.depthPerPitch * pitchMm
  const minorDiameterMm = majorDiameterMm - 2 * depthMm
  if (!(minorDiameterMm > 0)) {
    throw new ThreadParameterError(
      `${prefix}a ${profile} thread of pitch ${pitchMm} mm is ${depthMm.toFixed(3)} mm deep, so on a ${majorDiameterMm} mm major diameter ` +
        `its minor diameter would be ${minorDiameterMm.toFixed(3)} mm — no core is left; use a finer pitch or a larger diameter`,
      'pitchMm',
      'thread/no-core'
    )
  }
  if (chamferMm > depthMm + 1e-12) {
    throw new ThreadParameterError(`${prefix}chamferMm ${chamferMm} must be at most the thread depth (${depthMm.toFixed(3)} mm)`, 'chamferMm')
  }

  const flanksMm = depthMm * (Math.tan(form.lowerFlankDeg * DEG_TO_RAD) + Math.tan(form.upperFlankDeg * DEG_TO_RAD))
  const flatsMm = pitchMm - flanksMm
  const crestFlatMm = form.crestPerPitch === null ? flatsMm / 2 : form.crestPerPitch * pitchMm
  const rootFlatMm = flatsMm - crestFlatMm

  const majorRadiusMm = majorDiameterMm / 2
  const floor = minSegmentsPerTurn(majorRadiusMm, depthMm)
  if (floor > MAX_SEGMENTS_PER_TURN) {
    throw new ThreadParameterError(
      `${prefix}a ${pitchMm} mm pitch is too fine for a ${majorDiameterMm} mm diameter: it needs ${floor} segments per turn, more than ${MAX_SEGMENTS_PER_TURN}`,
      'pitchMm'
    )
  }
  const asked = p.segmentsPerTurn
  /** @type {number} */
  let segmentsPerTurn
  if (asked === undefined) {
    segmentsPerTurn = defaultSegmentsPerTurn(pitchMm * starts, majorRadiusMm, floor)
  } else {
    if (typeof asked !== 'number' || !Number.isInteger(asked) || asked < 3 || asked > MAX_SEGMENTS_PER_TURN) {
      throw new ThreadParameterError(
        `${prefix}segmentsPerTurn must be a whole number from 3 to ${MAX_SEGMENTS_PER_TURN}, got ${String(asked)}`,
        'segmentsPerTurn'
      )
    }
    if (asked < floor) {
      throw new ThreadParameterError(
        `${prefix}segmentsPerTurn ${asked} is too coarse for this thread — it needs at least ${floor}, so a step's chord stays within a quarter of the ${depthMm.toFixed(3)} mm thread depth`,
        'segmentsPerTurn'
      )
    }
    segmentsPerTurn = asked
  }

  const leadMm = pitchMm * starts
  const turns = lengthMm / leadMm
  // An upper bound on the section's points (the uniform samples plus every corner, both
  // one-sided limits at a jump, and the offset's kinks), times the rings.
  const vertices = (segmentsPerTurn + 24 * starts) * (Math.ceil(turns * segmentsPerTurn) + 1)
  if (vertices > THREAD_VERTEX_BUDGET) {
    throw new ThreadParameterError(
      `${prefix}${turns.toFixed(1)} turns at ${segmentsPerTurn} segments per turn is about ${vertices} vertices, past the ${THREAD_VERTEX_BUDGET}-vertex budget; ` +
        'shorten the thread, coarsen the pitch, or lower segmentsPerTurn',
      'lengthMm'
    )
  }

  /** @type {ThreadWarning[]} */
  const warnings = turns < 1 ? ['shorter-than-one-turn'] : []
  return {
    majorDiameterMm,
    minorDiameterMm,
    pitchMm,
    leadMm,
    lengthMm,
    turns,
    starts,
    hand,
    profile,
    depthMm,
    crestFlatMm,
    rootFlatMm,
    lowerFlankDeg: form.lowerFlankDeg,
    upperFlankDeg: form.upperFlankDeg,
    clearanceMm,
    chamferMm,
    segmentsPerTurn,
    minSegmentsPerTurn: floor,
    warnings,
  }
}

/** @typedef {[number, number]} AxialPointMm `[a, r]`: axial position from a crest centre, radius. */

/**
 * One pitch of the axial profile, in order of increasing `a`: the root's end of the previous
 * tooth's +Z flank, the root's end of this tooth's −Z flank, then the crest's two ends. The
 * crest is centred on `a = 0`; the next period starts at the first point plus a pitch.
 *
 * @param {ThreadDimensions} dims
 * @returns {AxialPointMm[]}
 */
export function axialProfile(dims) {
  const rMajor = dims.majorDiameterMm / 2
  const rMinor = dims.minorDiameterMm / 2
  const half = dims.crestFlatMm / 2
  const lower = dims.depthMm * Math.tan(dims.lowerFlankDeg * DEG_TO_RAD)
  const upper = dims.depthMm * Math.tan(dims.upperFlankDeg * DEG_TO_RAD)
  return [
    [half + upper - dims.pitchMm, rMinor],
    [-half - lower, rMinor],
    [-half, rMajor],
    [half, rMajor],
  ]
}

/**
 * The segments of the periodic profile from one period before `a`'s to one after: enough for
 * any offset under a pitch (the rule {@link threadDimensions} keeps).
 *
 * @param {ThreadDimensions} dims
 * @param {number} aMm
 * @returns {[AxialPointMm, AxialPointMm][]}
 */
function segmentsNear(dims, aMm) {
  const period = axialProfile(dims)
  const P = dims.pitchMm
  const k = Math.floor((aMm - period[0][0]) / P)
  /** @type {[AxialPointMm, AxialPointMm][]} */
  const segments = []
  for (let m = k - 1; m <= k + 1; m++) {
    const shift = m * P
    for (let i = 0; i < 4; i++) {
      const from = period[i]
      const to = i < 3 ? period[i + 1] : [period[0][0] + P, period[0][1]]
      segments.push([
        [from[0] + shift, from[1]],
        [to[0] + shift, to[1]],
      ])
    }
  }
  return segments
}

/**
 * The radius of the axial profile at axial position `aMm` — or, with `offsetMm`, of the
 * profile offset outward by that much, normal to it everywhere (the internal side's surface):
 * the highest point within `offsetMm` of the profile, which rounds convex corners and keeps
 * concave ones sharp. At an upright flank (square) the value is the upper end of the jump.
 *
 * @param {ThreadDimensions} dims
 * @param {number} aMm
 * @param {number} [offsetMm=0]
 * @returns {number}
 */
export function axialRadiusAt(dims, aMm, offsetMm = 0) {
  let best = Number.NEGATIVE_INFINITY
  for (const [from, to] of segmentsNear(dims, aMm)) {
    const da = to[0] - from[0]
    const dr = to[1] - from[1]
    if (offsetMm === 0) {
      if (da === 0) {
        if (aMm === from[0]) best = Math.max(best, from[1], to[1])
      } else if (aMm >= from[0] && aMm <= to[0]) {
        best = Math.max(best, from[1] + (dr * (aMm - from[0])) / da)
      }
      continue
    }
    for (const end of [from, to]) {
      const dx = aMm - end[0]
      if (Math.abs(dx) <= offsetMm) best = Math.max(best, end[1] + Math.sqrt(offsetMm * offsetMm - dx * dx))
    }
    if (da > 0) {
      // The outward normal of a segment walked in +a, with the material below it.
      const length = Math.hypot(da, dr)
      const na = (-dr / length) * offsetMm
      const nr = (da / length) * offsetMm
      const a0 = from[0] + na
      const a1 = to[0] + na
      if (aMm >= a0 && aMm <= a1) best = Math.max(best, from[1] + nr + (dr * (aMm - a0)) / da)
    }
  }
  return best
}

/**
 * Where the offset profile has a corner or ends a piece, in one period's `a`: the profile's own
 * corners, each disc's ends, each offset edge's ends, and where two offset edges cross (the
 * sharp concave corners). Sampling the section at these keeps every corner exact.
 *
 * @param {ThreadDimensions} dims
 * @param {number} offsetMm
 * @returns {number[]}
 */
function breaksOf(dims, offsetMm) {
  const period = axialProfile(dims)
  /** @type {number[]} */
  const breaks = period.map(([a]) => a)
  if (offsetMm === 0) return breaks
  /** @type {[number, number, number, number][]} Offset edges: a0, r0, a1, r1. */
  const edges = []
  for (const [from, to] of segmentsNear(dims, 0)) {
    breaks.push(from[0] - offsetMm, from[0] + offsetMm)
    const da = to[0] - from[0]
    const dr = to[1] - from[1]
    if (!(da > 0)) continue
    const length = Math.hypot(da, dr)
    const na = (-dr / length) * offsetMm
    const nr = (da / length) * offsetMm
    edges.push([from[0] + na, from[1] + nr, to[0] + na, to[1] + nr])
    breaks.push(from[0] + na, to[0] + na)
  }
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const [a0, r0, a1, r1] = edges[i]
      const [b0, s0, b1, s1] = edges[j]
      const m1 = (r1 - r0) / (a1 - a0)
      const m2 = (s1 - s0) / (b1 - b0)
      if (Math.abs(m1 - m2) < 1e-12) continue
      const a = (s0 - m2 * b0 - (r0 - m1 * a0)) / (m1 - m2)
      if (a >= Math.max(a0, b0) - 1e-12 && a <= Math.min(a1, b1) + 1e-12) breaks.push(a)
    }
  }
  return breaks
}

/** How far either side of a break the one-sided limits are read, relative to the pitch. */
const LIMIT_STEP = 1e-9

/**
 * The closest two neighbouring section points (or two points of one ring) may stand, mm:
 * `1e-4` of the part's largest extent. An export welds corners within `1e-5` of the part's mean
 * extent (`@jscad/modeling`'s `measureEpsilon`, which `../kernel/watertight.js` uses), so two
 * points nearer than that fuse and open the edge between them — measured on an M20 × 40
 * internal buttress, whose corner and offset crossing fell 0.2 µm apart (384 open edges). This
 * stays at least ten weld radii clear, and far below any sample spacing a thread needs.
 *
 * @param {ThreadDimensions} dims
 * @returns {number}
 */
export function minPointGapMm(dims) {
  return 1e-4 * Math.max(dims.lengthMm, dims.majorDiameterMm)
}

/**
 * The transverse section the thread is twisted from, at its bottom face: `[bearing, radius]`
 * pairs, bearings in `[0, 2π)` and non-decreasing (CCW), tooth 0's crest centred on +X. The
 * external side is the basic profile, the internal side the profile grown by `clearanceMm`.
 * Sampled at `segmentsPerTurn` even bearings plus every corner of the (offset) profile for
 * every start; where the profile is upright (square flanks) the section carries a radial edge —
 * two points on one bearing, in the order a CCW walk meets them.
 *
 * @param {ThreadDimensions} dims
 * @param {ThreadSide} side
 * @returns {{ points: [number, number][] }}
 */
export function threadSection(dims, side) {
  const offsetMm = side === 'internal' ? dims.clearanceMm : 0
  const sign = dims.hand === 'right' ? -1 : 1
  const toBearing = TWO_PI / dims.leadMm
  /** @type {{ theta: number, corner: boolean }[]} */
  const candidates = []
  for (let j = 0; j < dims.segmentsPerTurn; j++) candidates.push({ theta: (TWO_PI * j) / dims.segmentsPerTurn, corner: false })
  for (const a of breaksOf(dims, offsetMm)) {
    for (let m = -1; m <= dims.starts; m++) {
      const theta = sign * (a + m * dims.pitchMm) * toBearing
      candidates.push({ theta: ((theta % TWO_PI) + TWO_PI) % TWO_PI, corner: true })
    }
  }
  candidates.sort((x, y) => x.theta - y.theta || Number(y.corner) - Number(x.corner))

  // Keep bearings at least `gapRad` apart, so neighbouring points stand at least
  // `minPointGapMm` apart even on the innermost circle ({@link minPointGapMm}). Within a
  // cluster a corner beats an even sample; bearing 0 (tooth 0's crest centre) is never moved.
  const innerRadiusMm = dims.minorDiameterMm / 2 + offsetMm
  const gapRad = 2 * Math.asin(Math.min(1, minPointGapMm(dims) / (2 * innerRadiusMm)))
  /** @type {{ theta: number, corner: boolean }[]} */
  const kept = [{ theta: 0, corner: true }]
  for (const candidate of candidates) {
    const last = kept[kept.length - 1]
    if (candidate.theta - last.theta >= gapRad) kept.push(candidate)
    else if (candidate.corner && !last.corner) kept[kept.length - 1] = candidate
  }
  while (kept.length > 1 && TWO_PI - kept[kept.length - 1].theta < gapRad) kept.pop()

  const step = LIMIT_STEP * dims.pitchMm
  /** @type {[number, number][]} */
  const points = []
  for (const { theta } of kept) {
    const a = (sign * theta) / toBearing
    const at = axialRadiusAt(dims, a, offsetMm)
    const below = axialRadiusAt(dims, a - step, offsetMm)
    const above = axialRadiusAt(dims, a + step, offsetMm)
    if (Math.abs(below - above) <= 1e-7) {
      points.push([theta, at])
      continue
    }
    // A jump: the exact value is its upper end; the lower end is read just off it. Walking CCW
    // moves `a` by `sign`, so the side met first is the one behind.
    const behindIsAbove = sign < 0
    const behind = behindIsAbove ? above : below
    const ahead = behindIsAbove ? below : above
    const low = Math.min(behind, ahead)
    if (behind > ahead) points.push([theta, at], [theta, low])
    else points.push([theta, low], [theta, at])
  }
  return { points }
}

/**
 * The thinnest wall a collar of this shape and width leaves round the internal thread, mm —
 * from the internal major circle (clearance included) to the collar's nearest face.
 *
 * @param {ThreadDimensions} dims
 * @param {{ shape: 'hex' | 'round', widthMm: number }} outer `widthMm` is across flats for a hex, the diameter for a round collar.
 * @returns {number}
 */
export function collarWallMm(dims, outer) {
  return outer.widthMm / 2 - (dims.majorDiameterMm / 2 + dims.clearanceMm)
}
