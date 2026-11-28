// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The helical sweep of a thread, as slice rings (TODO/core-074): the transverse section
 * (`./profile.js`) turned once per lead through the whole length, with the end chamfer built
 * into each slice.
 *
 * ## Why rings, not a sweep and a union
 *
 * core-047 measured that sweeping a thread's profile along a helix and unioning it onto a
 * core cylinder leaves 6-49 open edges even after the export repair (`docs/decisions/gears.md`,
 * its addendum). Twisting the transverse section instead needs no boolean: the kernel
 * (`../kernel/thread.js`) walls the rings vertex for vertex — every ring has the same points in
 * the same order — and caps the two ends, closed by construction. Between two rings a vertex moves on a chord of its helix, and
 * the interpolated section is the section scaled and turned (a 2D similarity), so the walls
 * never cross themselves for any step under half a turn.
 *
 * ## The chamfer is a clamp, not a boolean
 *
 * A 45° lead-in at each end: on a rod no vertex may stand further out than
 * `major/2 − chamfer + d`, on a hole or a nut no vertex further in than
 * `minor/2 + clearance + chamfer − d`, where `d` is its distance from the nearer end face
 * ({@link endRadiusLimitMm}). Each ring's vertices are clamped radially — same count, same
 * order — so the walls still join ring to ring, and nothing is subtracted.
 *
 * ## A collar (the nut)
 *
 * With `outer`, every ring also carries a fixed outer loop — a hex (corners on ±X) or a circle
 * — that does not turn: the slices are the collar's face with the thread as its hole, so a nut
 * is built the same way, walls straight outside and helical inside.
 *
 * Layout: axis local Z, centred (Z from `−L/2` to `+L/2`), tooth 0's crest on +X at the bottom
 * face, where the twist starts — `gear.worm`'s convention.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no three.js, no `@jscad/modeling`.
 *
 * @module core/thread/helix
 */

import { minPointGapMm, threadSection } from './profile.js'

const TWO_PI = 2 * Math.PI

/** @typedef {import('./profile.js').ThreadDimensions} ThreadDimensions */
/** @typedef {import('./profile.js').ThreadSide} ThreadSide */
/** @typedef {[number, number, number]} Vec3Mm */

/**
 * @typedef {object} CollarOuter
 * @property {'hex' | 'round'} shape
 * @property {number} widthMm Across flats (hex) or diameter (round).
 * @property {number} [segments] A round collar's point count — the caller's resolution.
 */

/**
 * @typedef {object} ThreadRing
 * @property {Vec3Mm[]} inner The thread loop, CCW seen from +Z, one point per section point.
 * @property {Vec3Mm[]} [outer] The collar loop, CCW, identical in X and Y in every ring.
 */

/**
 * The radius limit the chamfer sets at `zFromBottomMm` up the part: a ceiling on the external
 * side, a floor on the internal side; `Infinity` / `-Infinity` where there is no chamfer.
 *
 * @param {ThreadDimensions} dims
 * @param {ThreadSide} side
 * @param {number} zFromBottomMm
 * @returns {number}
 */
export function endRadiusLimitMm(dims, side, zFromBottomMm) {
  if (!(dims.chamferMm > 0)) return side === 'external' ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY
  const fromEndMm = Math.max(0, Math.min(zFromBottomMm, dims.lengthMm - zFromBottomMm))
  if (side === 'external') return dims.majorDiameterMm / 2 - dims.chamferMm + fromEndMm
  return dims.minorDiameterMm / 2 + dims.clearanceMm + dims.chamferMm - fromEndMm
}

/**
 * The collar's outer loop at height `zMm`, CCW.
 *
 * @param {CollarOuter} outer
 * @param {number} zMm
 * @returns {Vec3Mm[]}
 */
function collarLoop(outer, zMm) {
  if (outer.shape === 'hex') {
    const radiusMm = outer.widthMm / Math.sqrt(3)
    return Array.from({ length: 6 }, (_, i) => /** @type {Vec3Mm} */ ([radiusMm * Math.cos((i * Math.PI) / 3), radiusMm * Math.sin((i * Math.PI) / 3), zMm]))
  }
  const segments = outer.segments
  if (typeof segments !== 'number' || !Number.isInteger(segments) || segments < 3) {
    throw new Error(`a round collar needs a whole number of segments, 3 or more, got ${String(segments)}`)
  }
  const radiusMm = outer.widthMm / 2
  return Array.from({ length: segments }, (_, i) => /** @type {Vec3Mm} */ ([radiusMm * Math.cos((TWO_PI * i) / segments), radiusMm * Math.sin((TWO_PI * i) / segments), zMm]))
}

/**
 * The rings a thread is walled from, bottom to top: `steps + 1` of them, `steps` the turns
 * times `segmentsPerTurn` rounded up (at least one), evenly spaced over the length. Ring `k`
 * is the section turned by `±2π·z/lead` (CCW going up for a right hand) and clamped by the
 * chamfer; with `outer`, it also carries the collar's fixed loop.
 *
 * @param {ThreadDimensions} dims
 * @param {ThreadSide} side
 * @param {{ outer?: CollarOuter }} [options]
 * @returns {{ rings: ThreadRing[], steps: number, sectionPoints: number }}
 */
export function threadRings(dims, side, { outer } = {}) {
  const { points } = threadSection(dims, side)
  const steps = Math.max(1, Math.ceil(dims.turns * dims.segmentsPerTurn - 1e-9))
  const twistPerMm = ((dims.hand === 'right' ? 1 : -1) * TWO_PI) / dims.leadMm
  const halfMm = dims.lengthMm / 2
  const outerLoop = outer ? collarLoop(outer, 0) : undefined
  const gapMm = minPointGapMm(dims)
  /** @type {ThreadRing[]} */
  const rings = []
  for (let k = 0; k <= steps; k++) {
    const fromBottomMm = (dims.lengthMm * k) / steps
    const zMm = fromBottomMm - halfMm
    const turnRad = twistPerMm * fromBottomMm
    const limitMm = endRadiusLimitMm(dims, side, fromBottomMm)
    /** @type {Vec3Mm[]} */
    const inner = new Array(points.length)
    for (let i = 0; i < points.length; i++) {
      const [theta, r] = points[i]
      const radiusMm = side === 'external' ? Math.min(r, limitMm) : Math.max(r, limitMm)
      const bearing = theta + turnRad
      const point = /** @type {Vec3Mm} */ ([radiusMm * Math.cos(bearing), radiusMm * Math.sin(bearing), zMm])
      // The clamp can pull two points (a radial edge's pair) to within the weld radius of each
      // other without making them equal; make them equal, so the edge between them is a
      // zero-length one whose walls are dropped, not a sliver the export would fuse open.
      const previous = i > 0 ? inner[i - 1] : undefined
      inner[i] = previous && Math.hypot(point[0] - previous[0], point[1] - previous[1]) < gapMm ? [previous[0], previous[1], zMm] : point
    }
    if (inner.length > 1 && Math.hypot(inner[inner.length - 1][0] - inner[0][0], inner[inner.length - 1][1] - inner[0][1]) < gapMm) {
      inner[inner.length - 1] = [inner[0][0], inner[0][1], zMm]
    }
    /** @type {ThreadRing} */
    const ring = { inner }
    if (outerLoop) ring.outer = outerLoop.map(([x, y]) => /** @type {Vec3Mm} */ ([x, y, zMm]))
    rings.push(ring)
  }
  return { rings, steps, sectionPoints: points.length }
}
