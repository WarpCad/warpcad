// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The thin skin a Subtract left (`TODO/FIND-ui-172`): material from `flush.js`'s tolerance up to
 * {@link THIN_SKIN_LIMIT_MM} thick between a face the cut made and a parallel face behind it.
 * Nothing here changes geometry; it only answers how thick.
 *
 * ## Found from the operands, confirmed on the result
 *
 * A candidate is a tool face lying that shallow behind a parallel face it overlaps: a face of the
 * base, or of another tool (seen from inside the result, so reversed: two cuts leave a web). The
 * operands are flushed first, as the cut itself does, so a near miss that cut through is not a
 * skin. A candidate counts only if the finished solid bears it out at a point of the overlap: both
 * faces are there, no surface lies between them, and the cut face is one the base did not already
 * have (a wall the base was drawn with is not something this cut left).
 *
 * ## What it leaves out
 *
 * No note is better than a wrong one, so only exactly parallel faces count (a wedge has no one
 * thickness), each candidate is checked at one point (a skin holed there is missed), and two faces
 * of a single tool are not paired.
 *
 * Framework-free: `@jscad/modeling` only, through `flush.js`.
 *
 * @module core/kernel/skin
 */

import modeling from '@jscad/modeling'

import { BoxGrid, FLUSH_TOLERANCE_MM, boxOf, boxesWithin, dot, flushOperands, planeOf } from './flush.js'

// See group.js: default import, not named, so this runs under raw Node ESM too.
const { geometries } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number, number]} Vec3 */

/** A cut's leftover thinner than this, mm, is worth saying: one common nozzle width. */
export const THIN_SKIN_LIMIT_MM = 0.4

/** Two faces are parallel here when |cos| of the angle between their normals is at least this. */
const SAME_WAY_COS = 1 - 1e-9

/** Slack on a thickness, mm: 0.4 typed as two coordinates comes out as 0.3999999999999986. */
const DEPTH_SLACK_MM = 1e-6

/** How close, mm, a point must be to a face's plane, and inside its sides, to lie on it. */
const ON_MM = 1e-6

/** Two faces overlapping by less than this, mm², only touch. */
const OVERLAP_MM2 = 1e-4

/** At most this many candidates the result does not bear out are checked. */
const MAX_REFUTED = 500

/**
 * @typedef {object} Face
 * @property {Vec3} normal Unit, out of the solid it bounds.
 * @property {number} w `normal · point` on the face, mm.
 * @property {Vec3[]} vertices A convex loop.
 * @property {Vec3} min
 * @property {Vec3} max
 * @property {number} tool Which tool it came from, or -1.
 */

/**
 * @param {Geom3} solid
 * @param {number} [tool]
 * @returns {Face[]}
 */
function facesOf(solid, tool = -1) {
  /** @type {Face[]} */
  const faces = []
  for (const polygon of geometries.geom3.toPolygons(solid)) {
    const vertices = /** @type {Vec3[]} */ (polygon.vertices)
    const plane = planeOf(vertices)
    if (plane !== null) faces.push({ ...plane, vertices, ...boxOf(vertices), tool })
  }
  return faces
}

/**
 * The thinnest skin a Subtract of `tools` from `base` left in `result`, mm, or `null` when it left
 * none thinner than `limitMm` (or none this can be certain of).
 *
 * @param {Geom3} base
 * @param {Geom3[]} tools
 * @param {Geom3} result What the Subtract made.
 * @param {number} [limitMm]
 * @returns {number | null}
 */
export function thinSkinMm(base, tools, result, limitMm = THIN_SKIN_LIMIT_MM) {
  const [cutBase, ...cutTools] = flushOperands('subtract', [base, ...tools])
  const baseFaces = facesOf(cutBase)
  const toolFaces = cutTools.map((tool, index) => facesOf(tool, index))
  // What a tool face can be a skin away from: the base, and every tool turned inside out.
  const behind = [
    ...baseFaces,
    ...toolFaces.flat().map((face) => ({ ...face, normal: /** @type {Vec3} */ (face.normal.map((n) => -n)), w: -face.w })),
  ]
  const behindGrid = new BoxGrid(behind, limitMm)
  const solid = facesOf(result)
  const solidGrid = new BoxGrid(solid, ON_MM)
  const baseGrid = new BoxGrid(baseFaces, ON_MM)
  const baseBox = boxOf(baseFaces.flatMap((face) => [face.min, face.max]))

  let thinnest = null
  let limit = limitMm - DEPTH_SLACK_MM
  let refuted = 0
  for (const face of toolFaces.flat()) {
    // A skin's cut face is inside the base.
    if (!boxesWithin(baseBox, face, ON_MM)) continue
    for (const index of behindGrid.near(face, limitMm).slice()) {
      const other = behind[index]
      if (other.tool === face.tool || dot(other.normal, face.normal) < SAME_WAY_COS) continue
      const depth = other.w - dot(other.normal, face.vertices[0])
      if (depth < FLUSH_TOLERANCE_MM - DEPTH_SLACK_MM || depth >= limit) continue
      const point = overlapPoint(other, face)
      if (point === null) continue
      if (bornOut(point, other.normal, other.w, depth, solid, solidGrid, baseFaces, baseGrid)) {
        thinnest = depth
        limit = depth
      } else if ((refuted += 1) >= MAX_REFUTED) {
        return thinnest
      }
    }
  }
  return thinnest
}

/**
 * Whether the finished solid has a skin `depth` thick under `point` (on the outer plane `n · x = w`).
 *
 * @param {Vec3} point
 * @param {Vec3} n The outer face's normal.
 * @param {number} w The outer face's offset.
 * @param {number} depth
 * @param {Face[]} solid The result's faces.
 * @param {BoxGrid} solidGrid
 * @param {Face[]} baseFaces
 * @param {BoxGrid} baseGrid
 * @returns {boolean}
 */
function bornOut(point, n, w, depth, solid, solidGrid, baseFaces, baseGrid) {
  const outer = along(point, n, w - dot(n, point))
  const inner = along(outer, n, -depth)
  const back = /** @type {Vec3} */ ([-n[0], -n[1], -n[2]])
  const between = { min: /** @type {Vec3} */ (outer.map((v, i) => Math.min(v, inner[i]))), max: /** @type {Vec3} */ (outer.map((v, i) => Math.max(v, inner[i]))) }
  // Each side's face is there, and the cut's is new.
  if (!covers(solid, solidGrid, outer, n)) return false
  if (!covers(solid, solidGrid, inner, back)) return false
  if (covers(baseFaces, baseGrid, inner, back)) return false
  // Nothing in between: no cavity, no hole.
  for (const index of solidGrid.near(between, ON_MM)) {
    const face = solid[index]
    const across = dot(face.normal, n)
    if (Math.abs(across) < 1e-9) continue
    const t = (face.w - dot(face.normal, inner)) / across
    if (t <= ON_MM || t >= depth - ON_MM) continue
    if (contains(face, along(inner, n, t))) return false
  }
  return true
}

/**
 * Whether one of `faces`, facing `normal`, lies on `point`.
 *
 * @param {Face[]} faces
 * @param {BoxGrid} grid Over `faces`.
 * @param {Vec3} point
 * @param {Vec3} normal
 * @returns {boolean}
 */
function covers(faces, grid, point, normal) {
  return grid.near({ min: point, max: point }, ON_MM).some((index) => {
    const face = faces[index]
    return dot(face.normal, normal) >= SAME_WAY_COS && Math.abs(dot(face.normal, point) - face.w) <= ON_MM && contains(face, point)
  })
}

/**
 * Whether a point of a face's plane lies inside or on its convex loop.
 *
 * @param {Face} face
 * @param {Vec3} point
 * @returns {boolean}
 */
function contains(face, point) {
  const { vertices, normal } = face
  return vertices.every((start, index) => {
    const end = vertices[(index + 1) % vertices.length]
    const inward = cross(normal, [end[0] - start[0], end[1] - start[1], end[2] - start[2]])
    const length = Math.hypot(...inward)
    return length === 0 || dot(inward, [point[0] - start[0], point[1] - start[1], point[2] - start[2]]) / length >= -ON_MM
  })
}

/**
 * A point in the middle of where `face`, seen along `outer`'s normal, overlaps `outer`, on
 * `outer`'s plane; `null` when they overlap by no area. Sutherland–Hodgman over two convex loops.
 *
 * @param {Face} outer
 * @param {Face} face Parallel to `outer`.
 * @returns {Vec3 | null}
 */
function overlapPoint(outer, face) {
  const n = outer.normal
  let loop = face.vertices.map((vertex) => along(vertex, n, outer.w - dot(n, vertex)))
  // `outer`'s own winding is about its normal before any reversal, so take the side its middle is on.
  const middle = centreOf(outer.vertices)
  for (let index = 0; index < outer.vertices.length && loop.length >= 3; index += 1) {
    const start = outer.vertices[index]
    const end = outer.vertices[(index + 1) % outer.vertices.length]
    let inward = cross(n, [end[0] - start[0], end[1] - start[1], end[2] - start[2]])
    const side = (/** @type {Vec3} */ p) => dot(inward, [p[0] - start[0], p[1] - start[1], p[2] - start[2]])
    if (side(middle) < 0) inward = [-inward[0], -inward[1], -inward[2]]
    /** @type {Vec3[]} */
    const kept = []
    for (let at = 0; at < loop.length; at += 1) {
      const a = loop[at]
      const b = loop[(at + 1) % loop.length]
      const sa = side(a)
      const sb = side(b)
      if (sa >= 0) kept.push(a)
      if (sa >= 0 !== sb >= 0) {
        const t = sa / (sa - sb)
        kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
      }
    }
    loop = kept
  }
  if (loop.length < 3) return null
  /** @type {Vec3} */
  let area = [0, 0, 0]
  for (let at = 1; at + 1 < loop.length; at += 1) {
    const o = loop[0]
    const c = cross([loop[at][0] - o[0], loop[at][1] - o[1], loop[at][2] - o[2]], [loop[at + 1][0] - o[0], loop[at + 1][1] - o[1], loop[at + 1][2] - o[2]])
    area = [area[0] + c[0], area[1] + c[1], area[2] + c[2]]
  }
  return Math.abs(dot(area, n)) / 2 < OVERLAP_MM2 ? null : centreOf(loop)
}

/**
 * @param {Vec3[]} loop
 * @returns {Vec3} The mean corner, inside a convex loop.
 */
function centreOf(loop) {
  /** @type {Vec3} */
  const sum = [0, 0, 0]
  for (const vertex of loop) for (let axis = 0; axis < 3; axis += 1) sum[axis] += vertex[axis]
  return [sum[0] / loop.length, sum[1] / loop.length, sum[2] / loop.length]
}

/**
 * @param {Vec3} point
 * @param {Vec3} direction Unit.
 * @param {number} distanceMm
 * @returns {Vec3}
 */
function along(point, direction, distanceMm) {
  return [point[0] + direction[0] * distanceMm, point[1] + direction[1] * distanceMm, point[2] + direction[2] * distanceMm]
}

/**
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @returns {Vec3}
 */
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
