// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The points a person means when they say "held at the −X end" (`TODO/ui-208`): a **side** of a body
 * (−X, +X, −Y, +Y, −Z, +Z, in world axes) turned into a point in world millimetres, so the Analyse
 * panel's strength check can give `check_strength` the `heldAtMm` and `loadAtMm` it needs without a
 * person typing coordinates.
 *
 * - **A side's point** ({@link sidePointOf}) is the middle, by area, of the flat face at the body's extreme along that
 *   side's axis (`TODO/core-215`: by its corners, one rounded corner moved it). Where that extreme is an edge or a
 *   point, it is the centroid of the vertices within {@link EXTREME_TOLERANCE_MM} of it.
 * - **A beam's points** ({@link beamPointsOf}) are the two ends of one axis (the supports) and the load
 *   midway between them, moved along the load's direction onto the body's surface: the first point the
 *   reverse ray from outside meets, so the point is on the body as the tool requires.
 * - **A lightened mesh's ends** (`TODO/core-214`): what is left of a face is off the middle, so where the middles both
 *   ends had are known (`./loadLine.js`), those are the points. With one alone the line between a right end and a wrong
 *   one can tilt more than between two wrong ones (a 25 MPa answer became 90), so then both are read off the body.
 *
 * The vertices are those of the closed shells the strength check measures ({@link closedShellsOf}), so a
 * side and a check are of one surface. Framework-free (CLAUDE.md, Project Structure). Units: millimetres,
 * world axes, Z up.
 *
 * @module core/analysis/sidePoint
 */

import modeling from '@jscad/modeling'

import { triangleSoup } from '../kernel/meshQuery.js'
import { faceMiddleMm } from './loadLine.js'
import { closedShellsOf } from './massProperties.js'

const { geometries } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../kernel/group.js').Group} Group */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {'-x' | '+x' | '-y' | '+y' | '-z' | '+z'} Side */
/** @typedef {'x' | 'y' | 'z'} Axis */
/** @typedef {{ ok: false, reason: string }} Refusal */
/** @typedef {import('./loadLine.js').FaceMiddles} FaceMiddles */

/** Every side, in the order the chooser shows them. */
export const SIDES = Object.freeze(/** @type {Side[]} */ (['-x', '+x', '-y', '+y', '-z', '+z']))

/** How far from a side's extreme a vertex still counts as on that side, mm (the flush tolerance of `core-111`). */
export const EXTREME_TOLERANCE_MM = 0.01

/** @type {Record<string, 0 | 1 | 2>} */
const AXIS_INDEX = { x: 0, y: 1, z: 2 }

/**
 * The side's axis and sign.
 *
 * @param {string} side
 * @returns {{ axis: 0 | 1 | 2, sign: 1 | -1 } | null}
 */
function parseSide(side) {
  const sign = side[0] === '+' ? 1 : side[0] === '-' ? -1 : 0
  const axis = AXIS_INDEX[side.slice(1)]
  if (sign === 0 || axis === undefined || side.length !== 2) return null
  return { axis, sign }
}

/** @param {Side} side @returns {Side} The side across the body. */
export function oppositeSide(side) {
  return /** @type {Side} */ (`${side[0] === '+' ? '-' : '+'}${side[1]}`)
}

/**
 * The name `analyse_stress` gives a side (`TODO/ui-209`): `-x` is `minusX`, `+z` is `plusZ`.
 *
 * @param {string} side One of {@link SIDES}.
 * @returns {string} `''` for anything that is not a side.
 */
export function stressSideName(side) {
  const parsed = parseSide(side)
  if (parsed === null) return ''
  return `${parsed.sign < 0 ? 'minus' : 'plus'}${side[1].toUpperCase()}`
}

/** @param {string} side @returns {Vec3} The unit vector the side points along. */
export function sideDirection(side) {
  const parsed = parseSide(side)
  /** @type {Vec3} */
  const out = [0, 0, 0]
  if (parsed) out[parsed.axis] = parsed.sign
  return out
}

/**
 * @param {Geom3 | Group} geometry
 * @returns {{ ok: true, vertices: Vec3[], shells: Geom3[] } | Refusal}
 */
function verticesOf(geometry) {
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return closed
  /** @type {Vec3[]} */
  const vertices = []
  for (const shell of closed.shells) {
    for (const polygon of geometries.geom3.toPolygons(shell)) {
      for (const vertex of polygon.vertices) vertices.push([vertex[0], vertex[1], vertex[2]])
    }
  }
  if (vertices.length === 0) return { ok: false, reason: 'It has no solid geometry to find a side of.' }
  return { ok: true, vertices, shells: closed.shells }
}

/**
 * The middle of one side of a body, in world millimetres.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @param {string} side One of {@link SIDES}.
 * @returns {{ ok: true, pointMm: Vec3 } | Refusal}
 */
export function sidePointOf(geometry, side) {
  const parsed = parseSide(side)
  if (parsed === null) return { ok: false, reason: `"${side}" is not a side: use −X, +X, −Y, +Y, −Z or +Z.` }
  const found = verticesOf(geometry)
  if (!found.ok) return found
  return { ok: true, pointMm: middleAtExtreme(found, parsed.axis, parsed.sign) }
}

/**
 * The middles saved for a side and the one across from it: both, or `null`.
 *
 * @param {string} side
 * @param {FaceMiddles} middles
 * @returns {[Vec3, Vec3] | null}
 */
function savedEndsOf(side, middles) {
  const [near, far] = [side, oppositeSide(/** @type {Side} */ (side))].map((name) => middles[/** @type {keyof FaceMiddles} */ (stressSideName(name))])
  return near !== undefined && far !== undefined ? [near, far] : null
}

/**
 * The two ends of a member held on one side and loaded on the one across from it.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @param {string} side The held one of {@link SIDES}.
 * @param {FaceMiddles} [middles] The body's from `loadLinesOf`, world mm. Used only when both ends have one.
 * @returns {{ ok: true, heldMm: Vec3, farMm: Vec3 } | Refusal}
 */
export function endPointsOf(geometry, side, middles = {}) {
  const held = sidePointOf(geometry, side)
  if (!held.ok) return held
  const far = sidePointOf(geometry, oppositeSide(/** @type {Side} */ (side)))
  if (!far.ok) return far
  const [heldMm, farMm] = savedEndsOf(side, middles) ?? [held.pointMm, far.pointMm]
  return { ok: true, heldMm, farMm }
}

/**
 * @param {{ vertices: Vec3[], shells: Geom3[] }} body
 * @param {0 | 1 | 2} axis
 * @param {1 | -1} sign
 * @returns {Vec3}
 */
function middleAtExtreme({ vertices, shells }, axis, sign) {
  const whole = shells.length === 1 ? shells[0] : geometries.geom3.create(shells.flatMap((shell) => geometries.geom3.toPolygons(shell)))
  const side = `${sign < 0 ? '-' : '+'}${'xyz'[axis]}`
  const middle = faceMiddleMm(triangleSoup(whole), /** @type {keyof FaceMiddles} */ (stressSideName(side)))
  if (middle !== null) return middle
  let extreme = -Infinity
  for (const vertex of vertices) extreme = Math.max(extreme, sign * vertex[axis])
  /** @type {Vec3} */
  const sum = [0, 0, 0]
  let count = 0
  for (const vertex of vertices) {
    if (sign * vertex[axis] < extreme - EXTREME_TOLERANCE_MM) continue
    sum[0] += vertex[0]
    sum[1] += vertex[1]
    sum[2] += vertex[2]
    count += 1
  }
  return [sum[0] / count, sum[1] / count, sum[2] / count]
}

/**
 * The smallest distance along a ray (from `origin`, along the unit `direction`) at which it meets one
 * of the triangles, or `null`. Möller–Trumbore, in double precision.
 *
 * @param {Geom3[]} shells
 * @param {Vec3} origin
 * @param {Vec3} direction
 * @returns {number | null}
 */
function firstHit(shells, origin, direction) {
  let best = Infinity
  for (const shell of shells) {
    const { positions } = triangleSoup(shell)
    for (let i = 0; i + 8 < positions.length; i += 9) {
      const e1x = positions[i + 3] - positions[i]
      const e1y = positions[i + 4] - positions[i + 1]
      const e1z = positions[i + 5] - positions[i + 2]
      const e2x = positions[i + 6] - positions[i]
      const e2y = positions[i + 7] - positions[i + 1]
      const e2z = positions[i + 8] - positions[i + 2]
      const px = direction[1] * e2z - direction[2] * e2y
      const py = direction[2] * e2x - direction[0] * e2z
      const pz = direction[0] * e2y - direction[1] * e2x
      const det = e1x * px + e1y * py + e1z * pz
      if (Math.abs(det) < 1e-12) continue
      const tx = origin[0] - positions[i]
      const ty = origin[1] - positions[i + 1]
      const tz = origin[2] - positions[i + 2]
      const u = (tx * px + ty * py + tz * pz) / det
      if (u < -1e-9 || u > 1 + 1e-9) continue
      const qx = ty * e1z - tz * e1y
      const qy = tz * e1x - tx * e1z
      const qz = tx * e1y - ty * e1x
      const v = (direction[0] * qx + direction[1] * qy + direction[2] * qz) / det
      if (v < -1e-9 || u + v > 1 + 1e-9) continue
      const t = (e2x * qx + e2y * qy + e2z * qz) / det
      if (t >= 0 && t < best) best = t
    }
  }
  return best === Infinity ? null : best
}

/**
 * The two supports of a beam along one axis, and the load midway between them on the surface the load
 * arrives at.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @param {string} axis The beam's length (`x`, `y` or `z`): the two supports are this axis's two ends.
 * @param {Vec3} loadDirection The way the load acts (any length); it must cross the beam, not run along it.
 * @param {FaceMiddles} [middles] As {@link endPointsOf}'s. Not used where the load line between them misses the body.
 * @returns {{ ok: true, heldAtMm: [Vec3, Vec3], loadAtMm: Vec3 } | Refusal}
 */
export function beamPointsOf(geometry, axis, loadDirection, middles = {}) {
  const index = AXIS_INDEX[axis]
  if (index === undefined) return { ok: false, reason: `"${axis}" is not an axis: use X, Y or Z.` }
  const length = Math.hypot(loadDirection[0], loadDirection[1], loadDirection[2])
  if (!(length > 1e-9)) return { ok: false, reason: 'The load needs a direction.' }
  /** @type {Vec3} */
  const direction = [loadDirection[0] / length, loadDirection[1] / length, loadDirection[2] / length]
  if (Math.abs(direction[index]) > 0.99) return { ok: false, reason: 'A beam is loaded across its length: choose a load direction that is not along the supports.' }
  const found = verticesOf(geometry)
  if (!found.ok) return found
  const saved = savedEndsOf(`-${axis}`, middles)
  const [first, second] = saved ?? [middleAtExtreme(found, index, -1), middleAtExtreme(found, index, 1)]
  /** @type {Vec3} */
  const middle = [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2, (first[2] + second[2]) / 2]
  // Start the ray outside the body, behind the load, and take the first surface it meets.
  let reach = 0
  for (const vertex of found.vertices) reach = Math.max(reach, Math.hypot(vertex[0] - middle[0], vertex[1] - middle[1], vertex[2] - middle[2]))
  reach = reach * 2 + 1
  /** @type {Vec3} */
  const origin = [middle[0] - direction[0] * reach, middle[1] - direction[1] * reach, middle[2] - direction[2] * reach]
  const hit = firstHit(found.shells, origin, direction)
  if (hit === null && saved !== null) return beamPointsOf(geometry, axis, loadDirection)
  if (hit === null) return { ok: false, reason: 'The load line through the middle of the supports misses the body, so there is nowhere on it to put the load.' }
  return {
    ok: true,
    heldAtMm: [first, second],
    loadAtMm: [origin[0] + direction[0] * hit, origin[1] + direction[1] * hit, origin[2] + direction[2] * hit],
  }
}
