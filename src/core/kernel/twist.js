// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The walls of a twisted extrude (`TODO/core-179`): a sketch's Twist, helical and herringbone
 * gears, and a worm's thread.
 *
 * ## Why not `extrudeLinear` / `extrudeFromSlices`
 *
 * Each step's walls are warped, and `extrudeFromSlices` cuts every one along the same diagonal.
 * That puts material inside the smooth wall when the outline turns counter-clockwise and outside
 * it when clockwise, so the two hands of one shape differed: a 20 mm square turned 30° was 7,898
 * or 8,098 mm³, and a small helical gear's two hands 0.6 % apart. A step of height `h` and turn `θ`
 * encloses exactly, for each loop of the profile,
 *
 *     h · (area · (2 + cos θ) / 3  ±  sin θ · Σ side² / 12)
 *
 * The first term is the smooth (ruled) walls, slightly small because their middle cuts the corner
 * the loop sweeps. The second is the diagonal, whose sign follows the turn.
 *
 * ## Two ways to build a wall, neither with a hand
 *
 * - **The diagonal that widens the loop**, so an outline grows and a hole opens. On a loop of short
 *   sides (a gear) it makes up for the first term's loss, so the solid is nearer the true size
 *   than any other choice, with no more triangles; `thread.js` found the same (`core-103`). A left
 *   hand's outline always had it, so a left-hand gear keeps its teeth.
 * - **A point at the wall's middle**, as a Loft has (`loft.js`): the smooth walls' volume exactly,
 *   for twice the triangles. On long straight sides the diagonal would add far more than was lost.
 *
 * {@link diagonalIsEnough} picks loop by loop, so one outline is not built in two styles, except
 * that a wall too little warped to measure is never divided.
 *
 * ## A worm's thread (`TODO/core-193`)
 *
 * A thread turns through whole turns, a few degrees a step, so walls stacked up it can come to lie
 * within a degree of dozens of others without lying in their plane. A later cut splits such walls at
 * corners that do not meet, by more than the export repair closes. With the rule above, a hole or
 * slot left more worms open than `extrudeLinear`'s one diagonal did (63 of 120 against none, in a
 * left hand at Legacy). The `thread` option keeps walls apart, and has no hand either:
 *
 * - **A round hole on the axis does not turn.** It is the same hole at any bearing. Turned, each of
 *   its walls had 56 near neighbours in a right hand at Legacy (28 in a left), whose step is all but
 *   one flat of the bore. Its walls are now flat, and it is the polygon a plain bore of that size has.
 * - **A flank takes the diagonal that narrows the loop.** Widened, each had 35 near neighbours at
 *   Print; narrowed, about one. The lands, whose two ends are as far from the axis, still widen: that
 *   makes up about half of what the facets lose, and without it a worm is up to 2.8 % too light.
 *
 * The figures are in `docs/decisions/geometry-kernel.md`, "Twisted extrude walls".
 *
 * @module core/kernel/twist
 */

import modeling from '@jscad/modeling'
import repairSlice from '@jscad/modeling/src/operations/extrusions/slice/repair.js'

import { FLAT_WALL_RATIO, pushDividedWall, wallStrayMm } from './loft.js'
import { pushTriangle } from './thread.js'

const { extrusions, geometries, maths } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Geom2 */
/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {[number, number, number]} Vec3Mm */
/** @typedef {[Vec3Mm, Vec3Mm]} Side3Mm */

/**
 * @typedef {object} TwistStation
 * @property {number} zMm
 * @property {number} turnRad How far the profile has turned here, counter-clockwise from above.
 */

/**
 * The longest side a round hole may have, as a part of a turn: Draft's fewest segments. A square or
 * hexagon on the axis has its corners on a circle too, and must turn.
 */
const ROUND_HOLE_SIDE_TURN = 1 / 12

/**
 * How far two corners as far from the axis may differ in it, as a part of the profile's radius.
 * Cutting a bore in 2D moves corners to a grid: up to 1.2e-5 of it, measured on 60 worms.
 */
const SAME_RADIUS_RATIO = 1e-4

/**
 * @typedef {object} WallPlan
 * @property {boolean} hole
 * @property {boolean} diagonalOnly
 * @property {boolean} round A round hole on the axis.
 */

/**
 * Whether a loop is a circle about the axis, as far as its sides can show it.
 *
 * @param {readonly Side3Mm[]} loop
 * @param {number} strayMm
 * @returns {boolean}
 */
function isRoundOnAxis(loop, strayMm) {
  const radiiMm = loop.map(([[x, y]]) => Math.hypot(x, y))
  const radiusMm = Math.max(...radiiMm)
  const longestMm = 2 * radiusMm * Math.sin(Math.PI * ROUND_HOLE_SIDE_TURN) + 2 * strayMm
  return radiusMm - Math.min(...radiiMm) <= strayMm && loop.every(([from, to]) => Math.hypot(to[0] - from[0], to[1] - from[1]) <= longestMm)
}

/**
 * Whether the widening diagonal leaves a loop's volume at least as near `area × height` as the
 * middle point would: its gain, `θ · Σ side² / 12`, is at most twice the loss, `area · θ² / 6`.
 *
 * @param {number} areaMm2
 * @param {number} sideSquaresMm2 Σ side².
 * @param {number} stepRad
 * @returns {boolean}
 */
function diagonalIsEnough(areaMm2, sideSquaresMm2, stepRad) {
  return sideSquaresMm2 <= 4 * areaMm2 * Math.abs(stepRad)
}

/**
 * How the walls of each side are to be built, by the loop the side is in. Every choice closes, so
 * a loop that cannot be followed (two that touch at a corner) costs accuracy at most.
 *
 * @param {readonly Side3Mm[]} edges A section's sides, solid on the left.
 * @param {number} stepRad
 * @param {number} strayMm
 * @returns {WallPlan[]} One per side.
 */
function wallPlans(edges, stepRad, strayMm) {
  const startsAt = new Map(edges.map(([from], side) => [from.join(), side]))
  /** @type {WallPlan[]} */
  const plans = new Array(edges.length)
  for (let first = 0; first < edges.length; first += 1) {
    if (plans[first]) continue
    const plan = { hole: false, diagonalOnly: false, round: false }
    /** @type {Side3Mm[]} */
    const loop = []
    let areaMm2 = 0
    let sideSquaresMm2 = 0
    for (let side = /** @type {number | undefined} */ (first); side !== undefined && !plans[side]; ) {
      const [from, to] = edges[side]
      plans[side] = plan
      loop.push(edges[side])
      areaMm2 += (from[0] * to[1] - to[0] * from[1]) / 2
      sideSquaresMm2 += (to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2
      side = startsAt.get(to.join())
    }
    plan.hole = areaMm2 < 0
    plan.diagonalOnly = diagonalIsEnough(Math.abs(areaMm2), sideSquaresMm2, stepRad)
    plan.round = plan.hole && isRoundOnAxis(loop, strayMm)
  }
  return plans
}

/**
 * Skin `profile` through `stations`, side *i* to side *i*. Corners and caps are placed as
 * `extrudeFromSlices` places them, and a step that does not turn is walled as it walls it.
 *
 * @param {Geom2} profile
 * @param {readonly TwistStation[]} stations Ascending Z, two or more, turning evenly.
 * @param {{ capStart?: boolean, capEnd?: boolean, thread?: boolean }} [options] Both caps are on by default.
 *   `thread` is for a worm: see the module doc.
 * @returns {Geom3}
 */
export function buildTwist(profile, stations, { capStart = true, capEnd = true, thread = false } = {}) {
  const { mat4 } = maths
  // `extrudeFromSlices` closes small gaps in its base slice; so does this.
  const base = repairSlice(extrusions.slice.fromSides(geometries.geom2.toSides(profile)))
  const edges = /** @type {Side3Mm[]} */ (extrusions.slice.toEdges(base))
  const strayMm = SAME_RADIUS_RATIO * Math.max(...edges.map(([[x, y]]) => Math.hypot(x, y)))
  const plans = wallPlans(edges, stations[1].turnRad - stations[0].turnRad, strayMm)
  const isStraight = plans.map(({ round }) => thread && round)
  const isFlank = edges.map(([from, to]) => thread && Math.abs(Math.hypot(from[0], from[1]) - Math.hypot(to[0], to[1])) > strayMm)
  const limitMm = FLAT_WALL_RATIO * edges.reduce((sum, [from, to]) => sum + Math.hypot(to[0] - from[0], to[1] - from[1]), 0)
  const sectionAt = (/** @type {number} */ zMm, /** @type {number} */ turnRad) =>
    extrusions.slice.transform(
      mat4.multiply(mat4.create(), mat4.fromZRotation(mat4.create(), turnRad), mat4.fromTranslation(mat4.create(), [0, 0, zMm])),
      base
    )
  const sections = stations.map(({ zMm, turnRad }) => {
    const turned = sectionAt(zMm, turnRad)
    if (!isStraight.includes(true)) return turned
    const unturned = extrusions.slice.toEdges(sectionAt(zMm, 0))
    return extrusions.slice.create(extrusions.slice.toEdges(turned).map((edge, side) => (isStraight[side] ? unturned[side] : edge)))
  })

  /** @type {Poly3[]} */
  const polygons = []
  for (let index = 1; index < sections.length; index += 1) {
    const turnRad = stations[index].turnRad - stations[index - 1].turnRad
    const upper = extrusions.slice.toEdges(sections[index])
    extrusions.slice.toEdges(sections[index - 1]).forEach((edge, side) => {
      const [a, b] = /** @type {[Vec3Mm, Vec3Mm]} */ (edge)
      const [d, c] = /** @type {[Vec3Mm, Vec3Mm]} */ (upper[side])
      const { hole, diagonalOnly } = plans[side]
      const bdWidens = hole ? turnRad < 0 : turnRad > 0
      if (isStraight[side]) {
        polygons.push(geometries.poly3.create([a, b, c, d]))
      } else if (!diagonalOnly && wallStrayMm(a, b, c, d) > limitMm) {
        pushDividedWall(polygons, a, b, c, d)
      } else if (bdWidens !== isFlank[side]) {
        pushTriangle(polygons, a, b, d)
        pushTriangle(polygons, b, c, d)
      } else {
        pushTriangle(polygons, a, b, c)
        pushTriangle(polygons, a, c, d)
      }
    })
  }
  if (capEnd) for (const polygon of extrusions.slice.toPolygons(sections[sections.length - 1])) polygons.push(polygon)
  if (capStart) for (const polygon of extrusions.slice.toPolygons(sections[0])) polygons.push(geometries.poly3.invert(polygon))
  return geometries.geom3.create(polygons)
}

/**
 * `steps` even steps from the bottom to `heightMm`, turning `twistRad` in all.
 *
 * @param {number} heightMm
 * @param {number} twistRad
 * @param {number} steps
 * @returns {TwistStation[]}
 */
export function evenTwist(heightMm, twistRad, steps) {
  // The same arithmetic as `extrudeLinear`, so the corners are the same to the last bit.
  return Array.from({ length: steps + 1 }, (_, index) => ({ zMm: heightMm * (index / steps), turnRad: (index / steps) * twistRad }))
}
