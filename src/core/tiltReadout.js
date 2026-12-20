// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the Tilt test's panel says and marks (`TODO/ui-177`): the hit list's one line, the slider's
 * tick ranges, and which way round to run the tapped edge. Plain data in, plain data out.
 *
 * Framework-free: no Vue, no DOM, no three.js.
 *
 * @module core/tiltReadout
 */

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('./kernel/overlap.js').PartRef} PartRef */
/** @typedef {PartRef & { seated?: boolean }} ReadoutHit */

/**
 * @typedef {object} TickRange
 * @property {number} fromDeg
 * @property {number} toDeg
 * @property {string[]} parts The parts hit somewhere in the range, as the list names them.
 * @property {boolean} seated The stretch around 0° of parts that overlap where the body sits.
 * @property {boolean} clearance Only plug clearance zones are hit in it.
 */

/** @param {{ id: string, name?: string, part?: string }} ref @returns {string} One part of one body. */
export function partKeyOf(ref) {
  return `${ref.id}\u0000${ref.part ?? ''}`
}

/**
 * An angle as the panel writes it: to a tenth of a degree, with a true minus sign.
 *
 * @param {number} degrees
 * @returns {string}
 */
export function formatTiltDeg(degrees) {
  const tenths = Math.round(degrees * 10) / 10
  const text = String(Math.abs(tenths))
  return `${tenths < 0 ? '−' : ''}${text}°`
}

/** @param {number} volumeMm3 @returns {string} */
export function formatVolumeMm3(volumeMm3) {
  if (volumeMm3 >= 10) return String(Math.round(volumeMm3))
  if (volumeMm3 >= 0.1) return String(Math.round(volumeMm3 * 10) / 10)
  return '<0.1'
}

/**
 * The list's line for one angle.
 *
 * @param {object} state
 * @param {number} state.angleDeg
 * @param {readonly ReadoutHit[]} state.hits The parts hit at this angle.
 * @param {ReadonlyMap<string, number>} state.volumes Overlap volume per part key, mm³; empty until
 *   the exact check has run.
 * @param {readonly [number, number]} state.rangeDeg
 * @param {boolean} state.neverHit The sweep has finished and found nothing anywhere in the range.
 * @returns {string}
 */
export function hitsLine({ angleDeg, hits, volumes, rangeDeg, neverHit }) {
  if (hits.length === 0) {
    return neverHit ? `Clear from ${formatTiltDeg(rangeDeg[0])} to ${formatTiltDeg(rangeDeg[1])}` : `Clear at ${formatTiltDeg(angleDeg)}`
  }
  const named = hits.map((hit) => {
    const label = labelOf(hit)
    const volume = volumes.get(partKeyOf(hit))
    const notes = [volume === undefined ? '' : `${formatVolumeMm3(volume)} mm³`, hit.seated === true ? 'where it sits' : ''].filter(Boolean)
    return notes.length === 0 ? label : `${label} (${notes.join(', ')})`
  })
  return `At ${formatTiltDeg(angleDeg)}: ${named.join(', ')}`
}

/**
 * The slider's marks: one per stretch of angles where something is hit, whichever parts they are,
 * so a tilt that runs a case into a whole board does not stack a mark for every component. Seated
 * stretches are marked apart, since they are not hits the tilt causes.
 *
 * @param {{ parts: readonly (PartRef & { intervals: readonly { fromDeg: number, toDeg: number, seated?: boolean }[] })[] }} sweep
 *   `core/tilt.js`'s `sweepTilt` answer.
 * @param {ReadonlySet<string>} ignored Part keys to leave out (hidden parts that are not plug clearances).
 * @returns {TickRange[]} Seated stretches first, so a tilt hit's mark is drawn over them.
 */
export function tickRanges(sweep, ignored) {
  /** @type {TickRange[]} */
  const spans = []
  for (const part of sweep.parts) {
    if (ignored.has(partKeyOf(part))) continue
    for (const interval of part.intervals) {
      spans.push({ fromDeg: interval.fromDeg, toDeg: interval.toDeg, parts: [labelOf(part)], seated: interval.seated === true, clearance: part.clearance === true })
    }
  }
  spans.sort((a, b) => Number(b.seated) - Number(a.seated) || a.fromDeg - b.fromDeg)
  /** @type {TickRange[]} */
  const ranges = []
  for (const span of spans) {
    const last = ranges[ranges.length - 1]
    if (last === undefined || last.seated !== span.seated || span.fromDeg > last.toDeg) {
      ranges.push(span)
      continue
    }
    last.toDeg = Math.max(last.toDeg, span.toDeg)
    last.clearance &&= span.clearance
    if (!last.parts.includes(span.parts[0])) last.parts.push(span.parts[0])
  }
  return ranges
}

/** @param {PartRef} ref @returns {string} */
function labelOf(ref) {
  return ref.part === undefined ? ref.name : `${ref.name} › ${ref.part}`
}

/**
 * The edge to tilt about, run so a positive angle lifts the body's centre (+Z), which is the way a
 * part comes off a board. An edge that lifts neither way keeps the direction it was drawn in.
 *
 * @param {{ startMm: readonly number[], endMm: readonly number[] }} edge
 * @param {Vec3} centreMm The tilting body's centre.
 * @returns {{ fromMm: Vec3, toMm: Vec3 }}
 */
export function liftingEdge(edge, centreMm) {
  const from = /** @type {Vec3} */ ([edge.startMm[0], edge.startMm[1], edge.startMm[2]])
  const to = /** @type {Vec3} */ ([edge.endMm[0], edge.endMm[1], edge.endMm[2]])
  // The Z of (direction × offset to the centre): how a positive turn starts to move the centre.
  const rise = (to[0] - from[0]) * (centreMm[1] - from[1]) - (to[1] - from[1]) * (centreMm[0] - from[0])
  return rise < -1e-9 ? { fromMm: to, toMm: from } : { fromMm: from, toMm: to }
}

/** Two parallel edges no farther apart than this are the two sides of one thin wall, mm. */
const WALL_MM = 5

/**
 * Whether `candidate` is the outside twin of `picked`: parallel, alongside it, a thin wall away and
 * farther from the body's middle. A finger cannot tell the two apart, and a part rocks on the
 * outside one.
 *
 * @param {{ startMm: readonly number[], endMm: readonly number[] }} candidate
 * @param {{ startMm: readonly number[], endMm: readonly number[] }} picked
 * @param {Vec3} centreMm
 * @returns {boolean}
 */
export function isOuterTwin(candidate, picked, centreMm) {
  const u = [0, 1, 2].map((i) => picked.endMm[i] - picked.startMm[i])
  const v = [0, 1, 2].map((i) => candidate.endMm[i] - candidate.startMm[i])
  const lengthU = Math.hypot(u[0], u[1], u[2])
  const lengthV = Math.hypot(v[0], v[1], v[2])
  if (lengthU === 0 || lengthV === 0) return false
  if (Math.abs(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) < 0.999 * lengthU * lengthV) return false
  const axis = u.map((value) => value / lengthU)
  /** A point's place along the picked edge, and its offset from the edge's line. */
  const split = (/** @type {readonly number[]} */ point) => {
    const from = [0, 1, 2].map((i) => point[i] - picked.startMm[i])
    const along = from[0] * axis[0] + from[1] * axis[1] + from[2] * axis[2]
    return { along, across: from.map((value, i) => value - along * axis[i]) }
  }
  const start = split(candidate.startMm)
  const end = split(candidate.endMm)
  if (Math.min(start.along, end.along) >= lengthU || Math.max(start.along, end.along) <= 0) return false
  if (Math.hypot(...start.across) > WALL_MM) return false
  const centre = split(centreMm).across
  const fromCentre = (/** @type {number[]} */ across) => Math.hypot(...across.map((value, i) => value - centre[i]))
  return fromCentre(start.across) > fromCentre([0, 0, 0]) + 1e-9
}
