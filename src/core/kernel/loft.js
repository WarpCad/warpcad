// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The solid a Loft makes from its rings (`TODO/core-171`).
 *
 * ## Why not `extrudeFromSlices`
 *
 * A wall between a lower and an upper edge that run different ways is not flat. The smooth wall
 * is the surface of straight lines from each point of the lower edge to the matching point of the
 * upper one. `extrudeFromSlices` replaces it by two triangles, always on the diagonal from lower
 * point *i* to upper point *i + 1*. That diagonal lies inside the smooth wall where the upper
 * outline is turned one way and outside it where it is turned the other, so a square twisted 25°
 * left enclosed 4,967 mm³ and its mirror image 6,658, and a 20 × 10 mm rectangle lofted to a
 * rhombus lost a quarter of its volume.
 *
 * Neither diagonal is nearer: the smooth wall's middle is exactly half-way between the two. So a
 * warped wall gets **one more point, there**, and four triangles round it:
 *
 * - the volume is the smooth wall's exactly (the mean of the two diagonals' volumes);
 * - point for matching point, the farthest it strays is a quarter of what either diagonal does;
 * - it has no handedness, so a mirrored Loft is the mirror image;
 * - the point is inside the wall, so the neighbouring walls and the caps still meet it corner to
 *   corner and the solid stays closed.
 *
 * A closer fit is there to be asked for: a higher point count, or another slice, narrows the walls.
 *
 * ## Flat enough
 *
 * Sections with many points (a wing with washout, a slightly twisted tube) have thousands of walls
 * warped by micrometres, and dividing those doubles a boolean's time for nothing anybody can
 * measure. A wall whose two triangles stray less than {@link FLAT_WALL_RATIO} of the longer outline
 * is left exactly as `extrudeFromSlices` makes it, and so is every truly flat one.
 *
 * @module core/kernel/loft
 */

import modeling from '@jscad/modeling'
import { pushTriangle } from './thread.js'

const { extrusions, geometries, maths } = modeling
const { vec3 } = maths

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {[number, number, number]} Vec3Mm */
/** @typedef {import('../../sketch/resample.js').LoftRing} LoftRing */

/**
 * How far a wall's two triangles may stray from the smooth wall, as a share of the longer of the
 * two outlines it joins, before the wall is divided. 0.003 mm on a 20 × 10 mm rectangle, 0.016 mm
 * round a 100 mm circle: about the finest design resolution's own 0.01 mm. A share, not a
 * length, so a Loft drawn at another scale is built the same way.
 */
export const FLAT_WALL_RATIO = 5e-5

/**
 * @param {LoftRing} ring
 * @returns {number}
 */
function perimeterMm({ pointsMm }) {
  return pointsMm.reduce((sum, point, index) => {
    const next = pointsMm[(index + 1) % pointsMm.length]
    return sum + Math.hypot(next[0] - point[0], next[1] - point[1])
  }, 0)
}

/**
 * How far the triangles on either diagonal of the wall `a b c d` stray from the smooth wall at its
 * middle: half the distance between the two diagonals. 0 for a flat wall, a triangular one, and
 * one turned over into a bow-tie (its diagonals are parallel, so it is flat too).
 *
 * @param {Vec3Mm} a
 * @param {Vec3Mm} b
 * @param {Vec3Mm} c
 * @param {Vec3Mm} d
 * @returns {number}
 */
export function wallStrayMm(a, b, c, d) {
  const normal = vec3.cross(vec3.create(), vec3.subtract(vec3.create(), c, a), vec3.subtract(vec3.create(), d, b))
  const length = vec3.length(normal)
  return length > 0 ? Math.abs(vec3.dot(vec3.subtract(vec3.create(), b, a), normal)) / length / 2 : 0
}

/**
 * Wall `a b c d` as four triangles round a point at the middle of the smooth wall. A twisted
 * extrude's long walls (`./twist.js`) use it too.
 *
 * @param {Poly3[]} polygons
 * @param {Vec3Mm} a
 * @param {Vec3Mm} b
 * @param {Vec3Mm} c
 * @param {Vec3Mm} d
 */
export function pushDividedWall(polygons, a, b, c, d) {
  // Summed diagonal by diagonal, so a mirrored wall gets the mirrored point to the last bit.
  const at = (/** @type {0 | 1 | 2} */ axis) => (a[axis] + c[axis] + (b[axis] + d[axis])) / 4
  /** @type {Vec3Mm} */
  const middle = [at(0), at(1), at(2)]
  pushTriangle(polygons, a, b, middle)
  pushTriangle(polygons, b, c, middle)
  pushTriangle(polygons, c, d, middle)
  pushTriangle(polygons, d, a, middle)
}

/**
 * Skin a Loft: walls between neighbouring rings, point *i* to point *i*, and a cap at each end.
 *
 * @param {readonly LoftRing[]} rings From `loftRings`: ascending Z, one shared point count,
 *   counter-clockwise.
 * @returns {Geom3}
 */
export function buildLoft(rings) {
  const sections = rings.map((ring) => extrusions.slice.fromPoints(ring.pointsMm.map((point) => [point[0], point[1], ring.zMm])))
  const perimeters = rings.map(perimeterMm)
  /** @type {Poly3[]} */
  const polygons = []
  for (let index = 1; index < sections.length; index += 1) {
    const limitMm = FLAT_WALL_RATIO * Math.max(perimeters[index - 1], perimeters[index])
    const upper = extrusions.slice.toEdges(sections[index])
    extrusions.slice.toEdges(sections[index - 1]).forEach((edge, side) => {
      const [a, b] = /** @type {[Vec3Mm, Vec3Mm]} */ (edge)
      const [d, c] = /** @type {[Vec3Mm, Vec3Mm]} */ (upper[side])
      if (wallStrayMm(a, b, c, d) <= limitMm) {
        pushTriangle(polygons, a, b, c)
        pushTriangle(polygons, a, c, d)
        return
      }
      pushDividedWall(polygons, a, b, c, d)
    })
  }
  for (const polygon of extrusions.slice.toPolygons(sections[sections.length - 1])) polygons.push(polygon)
  for (const polygon of extrusions.slice.toPolygons(sections[0])) polygons.push(geometries.poly3.invert(polygon))
  return geometries.geom3.create(polygons)
}
