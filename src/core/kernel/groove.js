// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A herringbone chevron with a relief groove at its apex (TODO/core-062): over a band
 * centred on mid-height the teeth are cut away down to the largest circle inside the
 * profile (a gear's root circle), so a cutter can run out between the two hands.
 *
 * ## No 3D boolean
 *
 * Subtracting an annulus from the finished chevron re-tessellates its twisted walls and
 * caps, and leaves edges the export repair cannot close: 17 to 19 of 48 gears measured
 * while building this, up to 565 open edges (the failure `./shaft.js` records for its own
 * features). So the solid is **assembled from its own faces**: the lower half of the
 * chevron up to the groove, a flat face stepping in to the core circle, the core's straight
 * wall, a second step, and the upper half. Neighbouring pieces are built from the same
 * numbers, so they close by construction.
 *
 * The chevron is symmetric about mid-height, so the profile has turned just as far at the
 * groove's upper edge as at its lower one. The band is therefore a straight prism, a bore
 * in the profile included.
 *
 * @module core/kernel/groove
 */

import modeling from '@jscad/modeling'

import { circleLoopMm } from '../gear/hub.js'
import { segmentsFor } from './tessellation.js'

const { extrusions, geometries, maths } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Geom2 */
/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {import('./tessellation.js').TessellationPolicy | undefined} Policy */
/** @typedef {[number, number, number]} Point3Mm */
/** @typedef {[Point3Mm, Point3Mm]} Side3Mm */

/**
 * How far inside the profile's nearest point the core circle stands, mm. Touching it would
 * pinch the step face to nothing there; this is far under any print tolerance.
 */
const CORE_INSET_MM = 0.005

/**
 * The same inset for a very large gear, as a share of its radius, so it stays above the
 * distance at which the export repair welds two corners into one.
 */
const CORE_INSET_SHARE = 2e-5

/**
 * @param {readonly (readonly number[])[]} loop
 * @returns {{ nearestMm: number, farthestMm: number }} Distances of the closed loop from the origin.
 */
function reachOf(loop) {
  let nearestMm = Number.POSITIVE_INFINITY
  let farthestMm = 0
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const lengthSq = dx * dx + dy * dy
    const t = lengthSq > 0 ? Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / lengthSq)) : 0
    nearestMm = Math.min(nearestMm, Math.hypot(a[0] + t * dx, a[1] + t * dy))
    farthestMm = Math.max(farthestMm, Math.hypot(a[0], a[1]))
  })
  return { nearestMm, farthestMm }
}

/**
 * Whether the origin is inside the closed loop (an odd crossing count on the +X ray).
 *
 * @param {readonly (readonly number[])[]} loop
 */
function surroundsAxis(loop) {
  let crossings = 0
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]
    if (a[1] > 0 !== b[1] > 0 && a[0] - (a[1] * (b[0] - a[0])) / (b[1] - a[1]) > 0) crossings++
  })
  return crossings % 2 === 1
}

/**
 * The profile as its one outline, the holes inside it, and the core circle the groove cuts
 * down to.
 *
 * @param {Geom2} profile
 * @param {Policy} policy
 * @param {string} op Prefixes the error.
 */
function groovePlan(profile, policy, op) {
  const loops = geometries.geom2.toOutlines(profile).map((points) => ({ points, ...reachOf(points) }))
  loops.sort((a, b) => b.farthestMm - a.farthestMm)
  const [outline, ...holes] = loops
  const refuse = () =>
    new Error(
      `${op}: grooveMm needs a profile with one outline around the axis (the origin) and any holes ` +
        'well inside it, so the groove has a core to cut down to'
    )
  if (!outline || !surroundsAxis(outline.points)) throw refuse()
  const radiusMm = outline.nearestMm - Math.max(CORE_INSET_MM, outline.farthestMm * CORE_INSET_SHARE)
  if (!(radiusMm > 0)) throw refuse()
  const segments = segmentsFor(radiusMm, policy)
  // The core is a polygon inscribed in that circle: a hole must clear its flats too.
  const innerMm = radiusMm * Math.cos(Math.PI / segments)
  if (holes.some((hole) => hole.farthestMm >= innerMm)) throw refuse()
  return { outline: outline.points, core: circleLoopMm(radiusMm, segments), holes: holes.map((hole) => hole.points) }
}

/**
 * The sides of a closed loop at height `zMm`, in its own winding or reversed.
 *
 * @param {readonly Point3Mm[]} loop
 * @param {boolean} reversed
 * @returns {Side3Mm[]}
 */
function sidesOf(loop, reversed) {
  const run = reversed ? [...loop].reverse() : loop
  return run.map((a, i) => /** @type {Side3Mm} */ ([a, run[(i + 1) % run.length]]))
}

/**
 * The straight wall standing on a loop's sides, from their height up to `topMm`. It faces
 * out of a counter-clockwise loop and into a clockwise one, as an extrusion's walls do.
 *
 * @param {readonly (readonly number[])[]} loop
 * @param {number} bottomMm
 * @param {number} topMm
 * @returns {Poly3[]}
 */
function wall(loop, bottomMm, topMm) {
  return loop.map((a, i) => {
    const b = loop[(i + 1) % loop.length]
    return geometries.poly3.create([
      [a[0], a[1], bottomMm],
      [b[0], b[1], bottomMm],
      [b[0], b[1], topMm],
      [a[0], a[1], topMm],
    ])
  })
}

/**
 * Extrude `profile` as a herringbone chevron (up to `twistRad` at mid-height and back) with
 * a groove `grooveMm` wide centred on mid-height.
 *
 * @param {object} options
 * @param {Geom2} options.profile
 * @param {number} options.heightMm
 * @param {number} options.grooveMm More than 0, less than `heightMm`.
 * @param {number} options.twistRad The turn at mid-height, were there no groove.
 * @param {number} options.steps Twist steps per half of the ungrooved chevron.
 * @param {Policy} options.policy
 * @param {string} options.op Prefixes the error.
 * @returns {Geom3} From `z = 0` to `heightMm`.
 */
export function groovedHerringbone({ profile, heightMm, grooveMm, twistRad, steps, policy, op }) {
  const plan = groovePlan(profile, policy, op)
  const lowerMm = (heightMm - grooveMm) / 2
  const upperMm = (heightMm + grooveMm) / 2
  const halfMm = heightMm / 2
  // The same helix as the ungrooved gear, stopped short of the apex, in steps no coarser.
  const toothSteps = Math.max(1, Math.ceil((steps * lowerMm) / halfMm))
  const grooveTurnRad = (twistRad * lowerMm) / halfMm
  const { mat4, vec3 } = maths

  /** @param {number} turnRad @param {number} zMm */
  const placement = (turnRad, zMm) =>
    mat4.multiply(mat4.create(), mat4.fromZRotation(mat4.create(), turnRad), mat4.fromTranslation(mat4.create(), [0, 0, zMm]))

  const base = extrusions.slice.fromSides(geometries.geom2.toSides(profile))

  /**
   * One run of teeth, `index` 0 at its lower end, capped on the outer end only.
   *
   * @param {boolean} upper
   */
  const teeth = (upper) =>
    extrusions.extrudeFromSlices(
      {
        numberOfSlices: toothSteps + 1,
        capStart: !upper,
        capEnd: upper,
        callback: (/** @type {number} */ _progress, /** @type {number} */ index, /** @type {any} */ slice) => {
          const along = index / toothSteps
          // The ends are copied, never computed, so the faces and walls below meet them exactly.
          const zMm = upper
            ? index === 0 ? upperMm : index === toothSteps ? heightMm : upperMm + lowerMm * along
            : index === toothSteps ? lowerMm : lowerMm * along
          const turnRad = grooveTurnRad * (upper ? 1 - along : along)
          return extrusions.slice.transform(placement(turnRad, zMm), slice)
        },
      },
      base
    )

  // The profile's loops as they stand where the teeth meet the groove.
  const turned = placement(grooveTurnRad, 0)
  /** @param {readonly (readonly number[])[]} loop @returns {Point3Mm[]} */
  const turn = (loop) =>
    loop.map(([x, y]) => /** @type {Point3Mm} */ (Array.from(vec3.transform(vec3.create(), [x, y, 0], turned))))
  const outline = turn(plan.outline)
  const core = plan.core.map(([x, y]) => /** @type {Point3Mm} */ ([x, y, 0]))

  /**
   * The flat step between the teeth and the core: up at the groove's floor, down at its roof.
   *
   * @param {number} zMm
   * @param {boolean} down
   */
  const step = (zMm, down) => {
    const sides = [...sidesOf(outline, down), ...sidesOf(core, !down)]
    const flat = sides.map(([a, b]) => /** @type {Side3Mm} */ ([[a[0], a[1], zMm], [b[0], b[1], zMm]]))
    return extrusions.slice.toPolygons(extrusions.slice.create(flat))
  }

  return geometries.geom3.create([
    ...geometries.geom3.toPolygons(teeth(false)),
    ...step(lowerMm, false),
    ...wall(core, lowerMm, upperMm),
    ...plan.holes.flatMap((hole) => wall(turn(hole), lowerMm, upperMm)),
    ...step(upperMm, true),
    ...geometries.geom3.toPolygons(teeth(true)),
  ])
}
