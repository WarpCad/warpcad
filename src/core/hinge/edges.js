// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The straight feature edges of a body's mesh (TODO/core-098): the edges a person can tap to put
 * a hinge on. A box has twelve. A cylinder's side wall has none, because the edges between its
 * facets are only tessellation.
 *
 * ## How an edge is found
 *
 * A kernel mesh has T-junctions: one face's side can run from corner a to corner c while the
 * faces across it meet that side at a, b and c. So edges are not matched corner to corner.
 * Instead every polygon side is filed under the **line** it lies on. Along each line the sides
 * are cut into short spans at every corner on the line, and each span is covered by the faces
 * whose sides cover it. A span is a **feature** when the two faces that cover it turn by more
 * than {@link FEATURE_ANGLE_DEG}. Runs of feature spans along one line, between the same two
 * faces, merge into one edge.
 *
 * - **Coplanar pieces of one face** (a face split into several polygons) cover their shared side
 *   with one normal, so that side is not an edge.
 * - **Degenerate polygons** (fewer than three corners, zero area, repeated corners) are skipped,
 *   and so are zero-length sides.
 * - **Round rims are left out.** The rim of a cylinder is a ring of short feature edges, each
 *   turning a little from the last. Picking curved edges is out of scope, so a straight edge that
 *   carries on, at a shallow turn, into a feature edge at least half its length is dropped. A long
 *   straight edge that runs into a small fillet's facets is kept.
 *
 * All lengths are millimetres in the body's world space, Z-up. Framework-free: no Vue, no DOM, no
 * three.js. {@link bodyPolygonsOf} is the one call into the kernel.
 *
 * @module core/hinge/edges
 */

import modeling from '@jscad/modeling'

import { drawnSolidOf } from '../kernel/group.js'

const { geom3 } = modeling.geometries

/** @typedef {[number, number, number]} Vec3 */

/**
 * One face beside an edge.
 *
 * @typedef {object} EdgeFace
 * @property {Vec3} normalUnit The face's outward normal.
 * @property {Vec3} inwardUnit In the face's plane, square to the edge, pointing from the edge into the face.
 */

/**
 * @typedef {object} FeatureEdge
 * @property {Vec3} startMm
 * @property {Vec3} endMm
 * @property {Vec3} midMm
 * @property {Vec3} directionUnit From start to end.
 * @property {number} lengthMm
 * @property {[EdgeFace, EdgeFace]} faces
 * @property {boolean} convex False for an inside corner (an L-shape's crease).
 */

/** Two faces that turn by more than this make an edge. A 48-facet cylinder turns 7.5° per facet. */
export const FEATURE_ANGLE_DEG = 40
/** Corners closer than this are one corner, mm. */
const WELD_MM = 1e-5
/** Normals closer than this (as 1 − cos) are one face's. */
const SAME_NORMAL = 1e-6

/**
 * A body's polygons in world space: a solid's own, or a group's visible parts side by side (the
 * way the view draws it, with no union).
 *
 * @param {any} geometry A body's evaluated geometry: a solid or a group.
 * @returns {Vec3[][]}
 */
export function bodyPolygonsOf(geometry) {
  const solid = drawnSolidOf(geometry)
  return geom3.toPolygons(solid).map((polygon) => /** @type {Vec3[]} */ (polygon.vertices.map((v) => [v[0], v[1], v[2]])))
}

/** @param {Vec3} a @param {Vec3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** @param {Vec3} v @returns {Vec3 | null} */
function unit(v) {
  const length = Math.hypot(v[0], v[1], v[2])
  return length > 0 ? [v[0] / length, v[1] / length, v[2] / length] : null
}

/**
 * A polygon's outward normal by Newell's method, or `null` for a polygon with no area.
 *
 * @param {Vec3[]} vertices
 * @returns {Vec3 | null}
 */
function normalOf(vertices) {
  let x = 0
  let y = 0
  let z = 0
  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i]
    const b = vertices[(i + 1) % vertices.length]
    x += (a[1] - b[1]) * (a[2] + b[2])
    y += (a[2] - b[2]) * (a[0] + b[0])
    z += (a[0] - b[0]) * (a[1] + b[1])
  }
  // Twice the area: below a square micrometre the polygon is a sliver, not a face.
  if (Math.hypot(x, y, z) < 1e-12) return null
  return unit([x, y, z])
}

/**
 * @typedef {object} Side One polygon side filed under its line.
 * @property {number} t0 Where it starts along the line's reference direction, mm.
 * @property {number} t1 Where it ends; `t0 < t1`.
 * @property {Vec3} normal The polygon's outward normal.
 * @property {Vec3} inward
 */

/**
 * @typedef {object} Line
 * @property {Vec3} anchor A point on the line.
 * @property {Vec3} direction The reference direction, from the first side filed.
 * @property {Side[]} sides
 */

/**
 * The key of a side's line, the same whichever way the side runs: the direction's outer product
 * (sign-free) and the line's closest point to the origin, rounded.
 *
 * @param {Vec3} point
 * @param {Vec3} direction
 * @returns {string}
 */
function lineKey(point, direction) {
  const along = dot(point, direction)
  const foot = [point[0] - along * direction[0], point[1] - along * direction[1], point[2] - along * direction[2]]
  const [dx, dy, dz] = direction
  const d = (/** @type {number} */ v) => Math.round(v * 1e5)
  const p = (/** @type {number} */ v) => Math.round(v * 1e3)
  return `${d(dx * dx)},${d(dy * dy)},${d(dz * dz)},${d(dx * dy)},${d(dx * dz)},${d(dy * dz)}|${p(foot[0])},${p(foot[1])},${p(foot[2])}`
}

/**
 * The straight feature edges of a mesh. See the module note.
 *
 * @param {ReadonlyArray<ReadonlyArray<Vec3>>} polygons World-space corners, counter-clockwise seen from outside.
 * @param {{ featureAngleDeg?: number }} [options]
 * @returns {FeatureEdge[]}
 */
export function featureEdgesOf(polygons, options = {}) {
  const cosFeature = Math.cos(((options.featureAngleDeg ?? FEATURE_ANGLE_DEG) * Math.PI) / 180)
  /** @type {Map<string, Line>} */
  const lines = new Map()
  for (const polygon of polygons) {
    if (polygon.length < 3) continue
    const vertices = /** @type {Vec3[]} */ (polygon)
    const normal = normalOf(vertices)
    if (normal === null) continue
    for (let i = 0; i < vertices.length; i += 1) {
      const a = vertices[i]
      const b = vertices[(i + 1) % vertices.length]
      const along = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
      const lengthMm = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      if (along === null || lengthMm < WELD_MM) continue
      // Counter-clockwise seen from outside: the face lies to the left of the side.
      const inward = /** @type {Vec3} */ (unit(cross(normal, along)))
      const key = lineKey(a, along)
      let line = lines.get(key)
      if (line === undefined) {
        line = { anchor: [a[0], a[1], a[2]], direction: along, sides: [] }
        lines.set(key, line)
      }
      const ta = dot([a[0] - line.anchor[0], a[1] - line.anchor[1], a[2] - line.anchor[2]], line.direction)
      const tb = dot([b[0] - line.anchor[0], b[1] - line.anchor[1], b[2] - line.anchor[2]], line.direction)
      line.sides.push({ t0: Math.min(ta, tb), t1: Math.max(ta, tb), normal, inward })
    }
  }

  /** @type {FeatureEdge[]} */
  const edges = []
  for (const line of lines.values()) edges.push(...edgesAlong(line, cosFeature))
  const ends = endIndexOf(edges)
  return edges.filter((edge) => !isOnCurve(edge, ends, cosFeature))
}

/** @param {Vec3} point */
const endKey = (point) => `${Math.round(point[0] * 1e4)},${Math.round(point[1] * 1e4)},${Math.round(point[2] * 1e4)}`

/**
 * Each edge end, by where it is: the edge, and the direction it leaves that end by.
 *
 * @param {FeatureEdge[]} edges
 * @returns {Map<string, { edge: FeatureEdge, leaving: Vec3 }[]>}
 */
function endIndexOf(edges) {
  /** @type {Map<string, { edge: FeatureEdge, leaving: Vec3 }[]>} */
  const ends = new Map()
  for (const edge of edges) {
    const back = /** @type {Vec3} */ (edge.directionUnit.map((v) => -v))
    for (const [point, leaving] of /** @type {[Vec3, Vec3][]} */ ([[edge.startMm, edge.directionUnit], [edge.endMm, back]])) {
      const key = endKey(point)
      const list = ends.get(key)
      if (list === undefined) ends.set(key, [{ edge, leaving }])
      else list.push({ edge, leaving })
    }
  }
  return ends
}

/**
 * The feature edges along one line.
 *
 * @param {Line} line
 * @param {number} cosFeature
 * @returns {FeatureEdge[]}
 */
function edgesAlong(line, cosFeature) {
  if (line.sides.length < 2) return []
  const stops = line.sides.flatMap((side) => [side.t0, side.t1]).sort((p, q) => p - q)
  /** @type {number[]} */
  const breaks = []
  for (const t of stops) if (breaks.length === 0 || t - breaks[breaks.length - 1] > WELD_MM) breaks.push(t)

  /** @type {FeatureEdge[]} */
  const edges = []
  /** @type {{ from: number, to: number, faces: [EdgeFace, EdgeFace] } | null} */
  let run = null
  const flush = () => {
    if (run !== null && run.to - run.from > WELD_MM) edges.push(edgeOf(line, run.from, run.to, run.faces))
    run = null
  }
  for (let k = 0; k + 1 < breaks.length; k += 1) {
    const from = breaks[k]
    const to = breaks[k + 1]
    const faces = facesOver(line.sides, from, to, cosFeature)
    if (faces === null) {
      flush()
      continue
    }
    if (run !== null && Math.abs(run.to - from) <= WELD_MM && sameFaces(run.faces, faces)) {
      run.to = to
    } else {
      flush()
      run = { from, to, faces }
    }
  }
  flush()
  return edges
}

/**
 * The two faces that meet over a span, when they turn by more than the feature angle; else `null`
 * (one face's coplanar pieces, an open side, or more than two faces).
 *
 * @param {Side[]} sides
 * @param {number} from
 * @param {number} to
 * @param {number} cosFeature
 * @returns {[EdgeFace, EdgeFace] | null}
 */
function facesOver(sides, from, to, cosFeature) {
  /** @type {EdgeFace[]} */
  const faces = []
  for (const side of sides) {
    if (side.t0 > from + WELD_MM || side.t1 < to - WELD_MM) continue
    if (faces.some((face) => 1 - dot(face.normalUnit, side.normal) < SAME_NORMAL)) continue
    faces.push({ normalUnit: side.normal, inwardUnit: side.inward })
  }
  if (faces.length !== 2) return null
  if (dot(faces[0].normalUnit, faces[1].normalUnit) > cosFeature) return null
  return [faces[0], faces[1]]
}

/** @param {[EdgeFace, EdgeFace]} p @param {[EdgeFace, EdgeFace]} q */
function sameFaces(p, q) {
  const same = (/** @type {EdgeFace} */ a, /** @type {EdgeFace} */ b) => 1 - dot(a.normalUnit, b.normalUnit) < SAME_NORMAL
  return (same(p[0], q[0]) && same(p[1], q[1])) || (same(p[0], q[1]) && same(p[1], q[0]))
}

/**
 * @param {Line} line
 * @param {number} from
 * @param {number} to
 * @param {[EdgeFace, EdgeFace]} faces
 * @returns {FeatureEdge}
 */
function edgeOf(line, from, to, faces) {
  const { anchor, direction } = line
  /** @param {number} t @returns {Vec3} */
  const at = (t) => [anchor[0] + t * direction[0], anchor[1] + t * direction[1], anchor[2] + t * direction[2]]
  // Face 2 drops away below face 1's plane at a convex edge.
  const convex = dot(faces[1].inwardUnit, faces[0].normalUnit) < 0
  return {
    startMm: at(from),
    endMm: at(to),
    midMm: at((from + to) / 2),
    directionUnit: [direction[0], direction[1], direction[2]],
    lengthMm: to - from,
    faces,
    convex,
  }
}

/**
 * Whether an edge is one facet of a round rim: at one of its ends it carries on, turning by less
 * than the feature angle, into a feature edge at least half as long.
 *
 * @param {FeatureEdge} edge
 * @param {Map<string, { edge: FeatureEdge, leaving: Vec3 }[]>} ends From {@link endIndexOf}.
 * @param {number} cosFeature
 * @returns {boolean}
 */
function isOnCurve(edge, ends, cosFeature) {
  for (const [point, sign] of /** @type {[Vec3, number][]} */ ([[edge.endMm, 1], [edge.startMm, -1]])) {
    // The direction the edge arrives at this end by.
    const arriving = /** @type {Vec3} */ (edge.directionUnit.map((v) => v * sign))
    for (const other of ends.get(endKey(point)) ?? []) {
      if (other.edge === edge || other.edge.lengthMm < edge.lengthMm / 2) continue
      const cos = dot(arriving, other.leaving)
      // Carries on (not straight on along the same line), turning less than the feature angle.
      if (cos > cosFeature && cos < 1 - 1e-9) return true
    }
  }
  return false
}
