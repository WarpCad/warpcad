// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the walls of a Loft between two neighbouring rings run through each other
 * (`TODO/core-173`).
 *
 * A wall is ruled from each edge of the lower ring to the matching edge of the upper one, so a
 * twisted Loft narrows in the middle: to 71 % of its width at 90°, 50 % at 120° and to a single
 * point at 180°. Well before that the flat triangles a wall is built from
 * (`src/core/kernel/loft.js`) meet across the middle, and the solid is no longer one. The angle
 * depends on the outlines: 168° for a square on an equal one, 144° for a 20 × 10 mm rectangle under
 * a 16 × 6 mm one, 133° for an airfoil, under 90° for a few very lopsided pairs. So it is tested on
 * the walls themselves and not guessed from the angle.
 *
 * Framework-free and kernel-free: plain point lists in, a yes or no out.
 *
 * @module sketch/loftWalls
 */

import { signedAreaMm2 } from './profile.js'

/** @typedef {import('./profile.js').Vec2Mm} Vec2Mm */
/** @typedef {[number, number, number]} Point3 */

/**
 * The narrowest a Loft may get between two rings, as a share of the smaller ring's area. A
 * hundredth is a tenth of its width: past that a solid is pinched to a thread.
 */
export const NARROWEST_WAIST = 0.01

/** How far through a triangle an edge must run to cross it, as a volume in the scaled frame. */
const PIERCE_EPS = 1e-12

/**
 * The smallest area the section between two rings gets to, over the height between them. It is
 * a quadratic in the height, so three areas give it exactly.
 *
 * @param {readonly Vec2Mm[]} lower
 * @param {readonly Vec2Mm[]} upper The same length as `lower`, joined index to index.
 * @returns {number} mm², negative when the section turns inside out.
 */
function smallestSectionMm2(lower, upper) {
  const from = signedAreaMm2(lower)
  const to = signedAreaMm2(upper)
  const half = signedAreaMm2(lower.map((point, index) => [(point[0] + upper[index][0]) / 2, (point[1] + upper[index][1]) / 2]))
  // from + linear·t + square·t²
  const square = 2 * (from + to - 2 * half)
  const linear = to - from - square
  const at = square > 0 ? -linear / (2 * square) : -1
  return Math.min(from, to, at > 0 && at < 1 ? from + linear * at + square * at * at : Infinity)
}

/**
 * Six times the signed volume of the tetrahedron `a b c d`.
 *
 * @param {Point3} a
 * @param {Point3} b
 * @param {Point3} c
 * @param {Point3} d
 * @returns {number}
 */
function volume6(a, b, c, d) {
  const bx = b[0] - a[0]
  const by = b[1] - a[1]
  const bz = b[2] - a[2]
  const cx = c[0] - a[0]
  const cy = c[1] - a[1]
  const cz = c[2] - a[2]
  const dx = d[0] - a[0]
  const dy = d[1] - a[1]
  const dz = d[2] - a[2]
  return bx * (cy * dz - cz * dy) - by * (cx * dz - cz * dx) + bz * (cx * dy - cy * dx)
}

/**
 * Whether two triangles cross: an edge of one runs clean through the inside of the other. Triangles
 * that only share a corner or an edge, as neighbours in a wall do, never count.
 *
 * @param {readonly Point3[]} one
 * @param {readonly Point3[]} other
 * @returns {boolean}
 */
function trianglesCross(one, other) {
  // Most pairs end here: one lies wholly to one side of the plane of the other, so neither meets it.
  const [a, b, c] = other
  const oneSides = [volume6(a, b, c, one[0]), volume6(a, b, c, one[1]), volume6(a, b, c, one[2])]
  if (Math.min(...oneSides) > PIERCE_EPS || Math.max(...oneSides) < -PIERCE_EPS) return false
  const [d, e, f] = one
  const otherSides = [volume6(d, e, f, a), volume6(d, e, f, b), volume6(d, e, f, c)]
  if (Math.min(...otherSides) > PIERCE_EPS || Math.max(...otherSides) < -PIERCE_EPS) return false
  return pierces(one, oneSides, other) || pierces(other, otherSides, one)
}

/**
 * Whether an edge of one triangle runs clean through the inside of the other.
 *
 * @param {readonly Point3[]} one
 * @param {readonly number[]} side How far each of its corners lies to one side of the other's plane.
 * @param {readonly Point3[]} other
 * @returns {boolean}
 */
function pierces(one, side, other) {
  const [a, b, c] = other
  for (let index = 0; index < 3; index += 1) {
    const next = (index + 1) % 3
    const [p, q] = [side[index], side[next]]
    if (!((p > PIERCE_EPS && q < -PIERCE_EPS) || (p < -PIERCE_EPS && q > PIERCE_EPS))) continue
    const u = volume6(one[index], one[next], a, b)
    const v = volume6(one[index], one[next], b, c)
    const w = volume6(one[index], one[next], c, a)
    if (Math.min(u, v, w) > PIERCE_EPS || Math.max(u, v, w) < -PIERCE_EPS) return true
  }
  return false
}

/**
 * Whether the walls built between two rings cross each other, or pinch the solid nearly shut.
 *
 * @param {readonly Vec2Mm[]} lower Counter-clockwise.
 * @param {readonly Vec2Mm[]} upper Counter-clockwise, the same length, joined index to index.
 * @returns {boolean}
 */
export function wallsCross(lower, upper) {
  const smaller = Math.min(signedAreaMm2(lower), signedAreaMm2(upper))
  if (smallestSectionMm2(lower, upper) < NARROWEST_WAIST * smaller) return true

  // Whether walls cross does not depend on how far apart the rings are, so work on a frame about
  // the lower ring's first point with both of its sizes near 1.
  const [originX, originY] = lower[0]
  const [firstX, firstY] = upper[0]
  let size = 0
  for (const [x, y] of lower) size = Math.max(size, Math.abs(x - originX), Math.abs(y - originY))
  for (const [x, y] of upper) size = Math.max(size, Math.abs(x - firstX), Math.abs(y - firstY))
  // A slice's offset only leans the walls, so it is taken out: it would swamp the scale.
  const from = lower.map(([x, y]) => /** @type {Point3} */ ([(x - originX) / size, (y - originY) / size, 0]))
  const to = upper.map(([x, y]) => /** @type {Point3} */ ([(x - firstX) / size, (y - firstY) / size, 1]))

  /** @type {{ corners: Point3[], minX: number, maxX: number, minY: number, maxY: number }[]} */
  const triangles = []
  from.forEach((a, index) => {
    const next = (index + 1) % from.length
    const b = from[next]
    const c = to[next]
    const d = to[index]
    /** @type {Point3} */
    const middle = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, 0.5]
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) {
      triangles.push({
        corners: [p, q, middle],
        minX: Math.min(p[0], q[0], middle[0]),
        maxX: Math.max(p[0], q[0], middle[0]),
        minY: Math.min(p[1], q[1], middle[1]),
        maxY: Math.max(p[1], q[1], middle[1]),
      })
    }
  })
  triangles.sort((a, b) => a.minX - b.minX)
  for (let index = 0; index < triangles.length; index += 1) {
    const one = triangles[index]
    for (let later = index + 1; later < triangles.length && triangles[later].minX <= one.maxX; later += 1) {
      const other = triangles[later]
      if (other.minY > one.maxY || other.maxY < one.minY) continue
      if (trianglesCross(one.corners, other.corners)) return true
    }
  }
  return false
}
