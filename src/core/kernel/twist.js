// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The walls of a twisted extrude (`TODO/core-179`): a sketch's Twist, helical and herringbone
 * gears. Not a worm's thread: see the end.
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
 * ## Not the worm
 *
 * A worm's thread (`leadExtrude` in `registry.js`) has the same fault and still uses
 * `extrudeLinear`. With a bore, each way of building its walls left later cuts open far more often
 * at one resolution or another: 61 of 120 random cuts against 3 with a middle point at Normal, 31
 * against 10 with the diagonal at Legacy. The gears and sketches here showed no such change.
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
 * @returns {{ hole: boolean, diagonalOnly: boolean }[]} One per side.
 */
function wallPlans(edges, stepRad) {
  const startsAt = new Map(edges.map(([from], side) => [from.join(), side]))
  /** @type {{ hole: boolean, diagonalOnly: boolean }[]} */
  const plans = new Array(edges.length)
  for (let first = 0; first < edges.length; first += 1) {
    if (plans[first]) continue
    const plan = { hole: false, diagonalOnly: false }
    let areaMm2 = 0
    let sideSquaresMm2 = 0
    for (let side = /** @type {number | undefined} */ (first); side !== undefined && !plans[side]; ) {
      const [from, to] = edges[side]
      plans[side] = plan
      areaMm2 += (from[0] * to[1] - to[0] * from[1]) / 2
      sideSquaresMm2 += (to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2
      side = startsAt.get(to.join())
    }
    plan.hole = areaMm2 < 0
    plan.diagonalOnly = diagonalIsEnough(Math.abs(areaMm2), sideSquaresMm2, stepRad)
  }
  return plans
}

/**
 * Skin `profile` through `stations`, side *i* to side *i*. Corners and caps are placed as
 * `extrudeFromSlices` places them, and a step that does not turn is walled as it walls it.
 *
 * @param {Geom2} profile
 * @param {readonly TwistStation[]} stations Ascending Z, two or more, turning evenly.
 * @param {{ capStart?: boolean, capEnd?: boolean }} [caps] Both on by default.
 * @returns {Geom3}
 */
export function buildTwist(profile, stations, { capStart = true, capEnd = true } = {}) {
  const { mat4 } = maths
  // `extrudeFromSlices` closes small gaps in its base slice; so does this.
  const base = repairSlice(extrusions.slice.fromSides(geometries.geom2.toSides(profile)))
  const edges = /** @type {Side3Mm[]} */ (extrusions.slice.toEdges(base))
  const plans = wallPlans(edges, stations[1].turnRad - stations[0].turnRad)
  const limitMm = FLAT_WALL_RATIO * edges.reduce((sum, [from, to]) => sum + Math.hypot(to[0] - from[0], to[1] - from[1]), 0)
  const sections = stations.map(({ zMm, turnRad }) =>
    extrusions.slice.transform(
      mat4.multiply(mat4.create(), mat4.fromZRotation(mat4.create(), turnRad), mat4.fromTranslation(mat4.create(), [0, 0, zMm])),
      base
    )
  )

  /** @type {Poly3[]} */
  const polygons = []
  for (let index = 1; index < sections.length; index += 1) {
    const turnRad = stations[index].turnRad - stations[index - 1].turnRad
    const upper = extrusions.slice.toEdges(sections[index])
    extrusions.slice.toEdges(sections[index - 1]).forEach((edge, side) => {
      const [a, b] = /** @type {[Vec3Mm, Vec3Mm]} */ (edge)
      const [d, c] = /** @type {[Vec3Mm, Vec3Mm]} */ (upper[side])
      const { hole, diagonalOnly } = plans[side]
      if (!diagonalOnly && wallStrayMm(a, b, c, d) > limitMm) {
        pushDividedWall(polygons, a, b, c, d)
      } else if (hole ? turnRad < 0 : turnRad > 0) {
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
