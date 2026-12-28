// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * JSCAD's booleans, with its merging of flat faces corrected (`TODO/core-177`).
 *
 * A boolean cuts every flat face into fragments, and `@jscad/modeling` 2.13.0 then merges the
 * fragments of each plane with a line swept over them (`modifiers.retessellate`). That sweep loses
 * parts of the face. Splitting a 64-slice wing across its span spoiled a 4.2 × 14 mm strip of
 * one piece's cut face (a second face lay over it, facing the wrong way, so the two cancelled); about one cut in eight left 6 to 31 open edges along it. This file is that sweep,
 * ported, with two changes:
 *
 * - **A side could stop moving.** At each height the sweep steps a fragment's left side past every
 *   corner there, but its right side past only one. Corners less than about 2 µm apart in height
 *   count as one height, so with three of them on the right the side never moved again, and the rest
 *   of the fragment ran straight on from there. The other piece has the same face the other way up,
 *   with those corners on its left, so only one piece had the fault. {@link stepRight}.
 * - **A corner could be dropped.** A side was taken to run straight on past a corner when only the
 *   *x* parts of its two directions agreed to 1e-5. On a nearly level side that passes a bend of up to
 *   a quarter of a degree. The dropped corner is still a corner of the wall below, up to
 *   micrometres off the merged side and so beyond what `makeWatertight` can put back. Now every
 *   corner skipped must also lie within 1e-5 mm of the side that replaces it. {@link extendSide}.
 *
 * Everything else is as JSCAD has it, to the last bit, so a solid that neither fault touches comes
 * out number for number the same (`retessellate.spec.js`).
 *
 * Every boolean the kernel runs goes through here (`TODO/core-190`): `union`, `subtract` and
 * `intersect` take what JSCAD's take, in the same forms, and hand 2D outlines, which have no faces to
 * merge, on to JSCAD's. `booleans.spec.js` fails on a file that goes back to the package's own.
 *
 * Ported from `@jscad/modeling` 2.13.0, `src/operations/modifiers/retessellate.js` and
 * `reTesselateCoplanarPolygons.js`, and the three `src/operations/booleans/*Geom3.js` that call them.
 * On an upgrade, check whether these two are fixed there: then this file can go.
 *
 * The ported code is under the MIT License:
 *
 * > Copyright (c) 2017-2024 JSCAD Organization
 * >
 * > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 * > associated documentation files (the "Software"), to deal in the Software without restriction,
 * > including without limitation the rights to use, copy, modify, merge, publish, distribute,
 * > sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
 * > furnished to do so, subject to the following conditions:
 * >
 * > The above copyright notice and this permission notice shall be included in all copies or
 * > substantial portions of the Software.
 * >
 * > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
 * > NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * > NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES
 * > OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 * > CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * @module core/kernel/retessellate
 */

import modeling from '@jscad/modeling'
// The booleans before their merge, which the package does not export.
import intersectSub from '@jscad/modeling/src/operations/booleans/intersectGeom3Sub.js'
import subtractSub from '@jscad/modeling/src/operations/booleans/subtractGeom3Sub.js'
import unionSub from '@jscad/modeling/src/operations/booleans/unionGeom3Sub.js'

const { geometries, maths, utils } = modeling
const { geom3, poly3 } = geometries
const { line2, vec2, vec3 } = maths
const { EPS, NEPS } = maths.constants
const { interpolateBetween2DPointsForY } = maths.utils

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {import('@jscad/modeling').maths.vec2.Vec2} Vec2 */
/** @typedef {import('@jscad/modeling').maths.vec3.Vec3} Vec3 */
/** @typedef {import('@jscad/modeling').maths.vec4.Vec4} Plane */
/** @typedef {{ vertices: Vec3[], plane: Plane, index: number }} IndexedFace */

/** How far apart two planes' distances from the origin may be for the planes to be one, mm. */
const SAME_PLANE_MM = 0.000000015
/** Corners in one or two neighbouring bins this many to the millimetre are at one height. */
const HEIGHT_BINS_PER_MM = 10 / EPS

/**
 * JSCAD's `booleans.union`, its merge corrected for solids.
 *
 * @type {typeof modeling.booleans.union}
 */
export const union = corrected(modeling.booleans.union, (solids) => {
  // Joined in pairs, then the pairs in pairs, and so on.
  const queue = [...solids]
  for (let index = 1; index < queue.length; index += 2) queue.push(unionSub(queue[index - 1], queue[index]))
  return queue[queue.length - 1]
})

/**
 * JSCAD's `booleans.subtract`, its merge corrected for solids: the first less all the others.
 *
 * @type {typeof modeling.booleans.subtract}
 */
export const subtract = corrected(modeling.booleans.subtract, (solids) => solids.reduce((left, other) => subtractSub(left, other)))

/**
 * JSCAD's `booleans.intersect`, its merge corrected for solids.
 *
 * @type {typeof modeling.booleans.intersect}
 */
export const intersect = corrected(modeling.booleans.intersect, (solids) => solids.reduce((left, other) => intersectSub(left, other)))

/**
 * One boolean for whatever JSCAD's takes. Only solids are handled here. Outlines, and what JSCAD
 * refuses (nothing at all, or solids mixed with outlines), go to JSCAD's own.
 *
 * @template {(...shapes: any[]) => any} Combine
 * @param {Combine} jscad
 * @param {(solids: Geom3[]) => Geom3} combine The fragments of the result, not merged. Given at least one solid.
 * @returns {Combine}
 */
function corrected(jscad, combine) {
  return /** @type {Combine} */ (
    (/** @type {any[]} */ ...shapes) => {
      const flat = shapes.flat(Infinity)
      return flat.length > 0 && flat.every(geom3.isA) ? retessellate(combine(flat)) : jscad(...shapes)
    }
  )
}

/**
 * Merge the fragments of each plane into as few convex faces as one sweep finds, without losing any
 * of the surface or a corner of its outline.
 *
 * @param {Geom3} solid
 * @returns {Geom3}
 */
export function retessellate(solid) {
  // JSCAD's own mark, so neither merge repeats the other's work.
  const marked = /** @type {Geom3 & { isRetesselated?: boolean }} */ (solid)
  if (marked.isRetesselated) return solid
  const faces = geom3.toPolygons(solid).map((face, index) => ({ vertices: face.vertices, plane: poly3.plane(face), index }))
  /** @type {Poly3[]} */
  const merged = []
  for (const group of facesByPlane(faces)) for (const face of mergeFlatFaces(group)) merged.push(face)
  const result = /** @type {Geom3 & { isRetesselated?: boolean }} */ (geom3.create(merged))
  result.isRetesselated = true
  return result
}

/**
 * Group faces that lie in one plane, groups in the order of their first face.
 *
 * @param {IndexedFace[]} faces
 * @returns {IndexedFace[][]}
 */
function facesByPlane(faces) {
  /** @type {IndexedFace[][]} */
  const found = []
  let clusters = [faces]
  // One number of the plane at a time, the distance from the origin first.
  for (let component = 3; component >= 0; component -= 1) {
    const tolerance = component === 3 ? SAME_PLANE_MM : NEPS
    /** @type {IndexedFace[][]} */
    const next = []
    for (const cluster of clusters) {
      cluster.sort((a, b) => {
        if (a.plane[component] - b.plane[component] > tolerance) return 1
        return b.plane[component] - a.plane[component] > tolerance ? -1 : 0
      })
      let start = 0
      for (let at = 1; at <= cluster.length; at += 1) {
        if (at < cluster.length && !(cluster[at].plane[component] - cluster[start].plane[component] > tolerance)) continue
        // A face alone in its plane needs no more sorting.
        ;(at - start === 1 ? found : next).push(cluster.slice(start, at))
        start = at
      }
    }
    clusters = next
  }
  return [...found, ...clusters].sort((a, b) => a[0].index - b[0].index)
}

/**
 * A fragment the sweep line crosses. `left` and `right` are the corners at or just above the line.
 *
 * @typedef {object} Crossed
 * @property {number} face
 * @property {number} left
 * @property {number} right
 * @property {Vec2} topleft
 * @property {Vec2} topright
 * @property {Vec2} bottomleft
 * @property {Vec2} bottomright
 */

/**
 * One side of a face being built: the corner it runs from, the corners passed since, and the
 * directions (from `least` to `most`, counter-clockwise) that keep all of them within `EPS` of it.
 *
 * @typedef {object} Side
 * @property {Vec2} from
 * @property {Vec2[]} passed
 * @property {Point | null} least
 * @property {Point | null} most
 */

/** @typedef {[number, number]} Point */

/** @typedef {{ leftpoints: Vec2[], rightpoints: Vec2[], left: Side, right: Side }} Building */

/**
 * What one fragment, or several side by side, covers between two heights.
 *
 * @typedef {object} Band
 * @property {Vec2} topleft
 * @property {Vec2} topright
 * @property {Vec2} bottomleft
 * @property {Vec2} bottomright
 * @property {import('@jscad/modeling').maths.line2.Line2} leftline
 * @property {import('@jscad/modeling').maths.line2.Line2} rightline
 * @property {Building} [building]
 */

/**
 * Merge faces of one plane. "Top" is the lowest `y`: the sweep runs towards higher `y`.
 *
 * @param {IndexedFace[]} faces
 * @returns {Poly3[]}
 */
function mergeFlatFaces(faces) {
  if (faces.length < 2) return faces.map(({ vertices, plane }) => poly3.fromPointsAndPlane(vertices, plane))
  const plane = faces[0].plane
  const { to2D, to3D } = planeBasis(plane)

  // Each fragment in the plane, clockwise, with nearby heights made one.
  /** @type {Vec2[][]} */
  const outlines = []
  /** @type {number[]} Per fragment, a corner of it at its lowest height. */
  const firstCorners = []
  /** @type {Map<number, number[]>} Height → the fragments that start there. */
  const starting = new Map()
  /** @type {Map<number, Set<number>>} Height → the fragments with a corner there. */
  const cornered = new Map()
  /** @type {Map<number, number>} */
  const bins = new Map()
  faces.forEach(({ vertices }, face) => {
    let least = Infinity
    let most = -Infinity
    let first = -1
    const outline = vertices.map((vertex, at) => {
      const [x, exactY] = to2D(vertex)
      const bin = Math.floor(exactY * HEIGHT_BINS_PER_MM)
      let y = bins.get(bin) ?? bins.get(bin + 1) ?? bins.get(bin - 1)
      if (y === undefined) {
        y = exactY
        bins.set(bin, y)
      }
      if (y < least) {
        least = y
        first = at
      }
      if (y > most) most = y
      const there = cornered.get(y)
      if (there === undefined) cornered.set(y, new Set([face]))
      else there.add(face)
      return vec2.fromValues(x, y)
    })
    if (least >= most) {
      // All at one height: nothing to sweep.
      outlines.push([])
      firstCorners.push(-1)
      return
    }
    const there = starting.get(least)
    if (there === undefined) starting.set(least, [face])
    else there.push(face)
    outlines.push(outline.reverse())
    firstCorners.push(outline.length - first - 1)
  })
  const heights = [...cornered.keys()].sort((a, b) => a - b)

  /** @type {Poly3[]} */
  const merged = []
  /** @type {Crossed[]} From left to right. */
  let crossed = []
  /** @type {Band[]} */
  let previous = []
  for (let row = 0; row < heights.length; row += 1) {
    const y = heights[row]
    const corneredHere = /** @type {Set<number>} */ (cornered.get(y))
    crossed = crossed.filter((fragment) => !corneredHere.has(fragment.face) || stepDown(fragment, outlines[fragment.face], y))
    /** @type {Band[]} */
    let bands = []
    if (row === heights.length - 1) crossed = []
    else {
      const nextY = heights[row + 1]
      const middleY = 0.5 * (y + nextY)
      for (const face of starting.get(y) ?? []) {
        utils.insertSorted(crossed, startAt(face, outlines[face], firstCorners[face], y), (/** @type {Crossed} */ one, /** @type {Crossed} */ other) => {
          const oneX = interpolateBetween2DPointsForY(one.topleft, one.bottomleft, middleY)
          const otherX = interpolateBetween2DPointsForY(other.topleft, other.bottomleft, middleY)
          return oneX > otherX ? 1 : oneX < otherX ? -1 : 0
        })
      }
      bands = bandsBetween(crossed, y, nextY)
    }

    // Carry each face on into the band under it, where it stays convex.
    /** @type {Set<Band>} */
    const matched = new Set()
    /** @type {Set<Band>} */
    const carried = new Set()
    for (const band of bands) {
      const above = previous.find(
        (candidate) => !matched.has(candidate) && vec2.distance(candidate.bottomleft, band.topleft) < EPS && vec2.distance(candidate.bottomright, band.topright) < EPS
      )
      if (above === undefined) continue
      matched.add(above)
      if (carryOn(above, band)) carried.add(above)
    }
    for (const band of previous) {
      if (carried.has(band)) continue
      const { leftpoints, rightpoints } = /** @type {Building} */ (band.building)
      rightpoints.push(band.bottomright)
      if (vec2.distance(band.bottomright, band.bottomleft) > EPS) leftpoints.push(band.bottomleft)
      const corners = rightpoints.concat(leftpoints.reverse())
      // A band narrower than `EPS` has a corner fewer at each end, and can be no more than a line.
      if (corners.length >= 3) merged.push(poly3.fromPointsAndPlane(corners.map(to3D), plane))
    }
    for (const band of bands) {
      const { topleft, topright } = band
      band.building ??= {
        leftpoints: [topleft],
        rightpoints: vec2.distance(topleft, topright) > EPS ? [topright] : [],
        left: sideFrom(topleft),
        right: sideFrom(topright),
      }
    }
    previous = bands
  }
  return merged
}

/**
 * JSCAD's `OrthoNormalBasis`, which the package does not export: the plane's own two axes.
 *
 * @param {Plane} plane
 */
function planeBasis(plane) {
  const normal = /** @type {Vec3} */ (/** @type {unknown} */ (plane))
  const v = vec3.normalize(vec3.create(), vec3.cross(vec3.create(), normal, vec3.orthogonal(vec3.create(), normal)))
  const u = vec3.cross(vec3.create(), v, normal)
  const origin = vec3.scale(vec3.create(), normal, plane[3])
  return {
    /** @param {Vec3} point @returns {Point} */
    to2D: (point) => [vec3.dot(point, u), vec3.dot(point, v)],
    /** @param {Vec2} point @returns {Vec3} */
    to3D: ([x, y]) => [u[0] * x + origin[0] + v[0] * y, u[1] * x + origin[1] + v[1] * y, u[2] * x + origin[2] + v[2] * y],
  }
}

/**
 * Step a crossed fragment past its corners at height `y`.
 *
 * @param {Crossed} fragment Changed in place.
 * @param {Vec2[]} outline
 * @param {number} y
 * @returns {boolean} `false` when it ends here.
 */
function stepDown(fragment, outline, y) {
  const count = outline.length
  let left = fragment.left
  while (outline[(left + 1) % count][1] === y) left = (left + 1) % count
  const right = stepRight(outline, fragment.right, left, y)
  if (left !== fragment.left && left === right) return false
  fragment.left = left
  fragment.right = right
  setSides(fragment, outline)
  return true
}

/**
 * Step the right side past **every** corner at height `y`: JSCAD took one step, and a side left on a
 * corner with another at the same height never moves again. It stops where it meets the left side,
 * which has already walked a level end from the other end. That is tested after a step, because a
 * fragment that starts in a point has both sides on it.
 *
 * @param {Vec2[]} outline
 * @param {number} from
 * @param {number} left
 * @param {number} y
 * @returns {number}
 */
function stepRight(outline, from, left, y) {
  let right = from
  do {
    const next = (right + outline.length - 1) % outline.length
    if (outline[next][1] !== y) break
    right = next
  } while (right !== left)
  return right
}

/**
 * A fragment whose first corners are at height `y`.
 *
 * @param {number} face
 * @param {Vec2[]} outline
 * @param {number} first A corner of it at that height, anywhere along a level start.
 * @param {number} y
 * @returns {Crossed}
 */
function startAt(face, outline, first, y) {
  const count = outline.length
  let left = first
  while (outline[(left + 1) % count][1] === y && (left + 1) % count !== first) left = (left + 1) % count
  let right = first
  while (outline[(right + count - 1) % count][1] === y && (right + count - 1) % count !== left) right = (right + count - 1) % count
  const corner = outline[first]
  const fragment = { face, left, right, topleft: corner, topright: corner, bottomleft: corner, bottomright: corner }
  setSides(fragment, outline)
  return fragment
}

/** @param {Crossed} fragment @param {Vec2[]} outline */
function setSides(fragment, outline) {
  const count = outline.length
  fragment.topleft = outline[fragment.left]
  fragment.topright = outline[fragment.right]
  fragment.bottomleft = outline[(fragment.left + 1) % count]
  fragment.bottomright = outline[(fragment.right + count - 1) % count]
}

/**
 * What the crossed fragments cover between two heights, touching ones joined.
 *
 * @param {Crossed[]} crossed
 * @param {number} y
 * @param {number} nextY
 * @returns {Band[]}
 */
function bandsBetween(crossed, y, nextY) {
  /** @type {Band[]} */
  const bands = []
  for (const fragment of crossed) {
    /** @param {Vec2} top @param {Vec2} bottom @param {number} at */
    const point = (top, bottom, at) => vec2.fromValues(interpolateBetween2DPointsForY(top, bottom, at), at)
    const topleft = point(fragment.topleft, fragment.bottomleft, y)
    const topright = point(fragment.topright, fragment.bottomright, y)
    const bottomleft = point(fragment.topleft, fragment.bottomleft, nextY)
    const bottomright = point(fragment.topright, fragment.bottomright, nextY)
    const band = {
      topleft,
      topright,
      bottomleft,
      bottomright,
      leftline: line2.fromPoints(line2.create(), topleft, bottomleft),
      rightline: line2.fromPoints(line2.create(), bottomright, topright),
    }
    const before = bands[bands.length - 1]
    if (before !== undefined && vec2.distance(topleft, before.topright) < EPS && vec2.distance(bottomleft, before.bottomright) < EPS) {
      band.topleft = before.topleft
      band.leftline = before.leftline
      band.bottomleft = before.bottomleft
      bands.pop()
    }
    bands.push(band)
  }
  return bands
}

/** @param {Vec2} from @returns {Side} */
const sideFrom = (from) => ({ from, passed: [], least: null, most: null })

/**
 * Carry the face over `above` on into `band`, if it stays convex.
 *
 * @param {Band} above
 * @param {Band} band Given the face when it is carried on.
 * @returns {boolean}
 */
function carryOn(above, band) {
  const building = /** @type {Building} */ (above.building)
  // Positive where the side turns inward. The right line runs upward, so its sign turns round too.
  const turnLeft = line2.direction(band.leftline)[0] - line2.direction(above.leftline)[0]
  const turnRight = line2.direction(band.rightline)[0] - line2.direction(above.rightline)[0]
  const left = extendSide(building.left, turnLeft, band.topleft, band.bottomleft, 1)
  if (left === null) return false
  const right = extendSide(building.right, turnRight, band.topright, band.bottomright, -1)
  if (right === null) return false
  building.leftpoints.push(...left.corners)
  building.rightpoints.push(...right.corners)
  building.left = left.side
  building.right = right.side
  band.building = building
  return true
}

/**
 * Extend one side of a face past `corner` to `end`.
 *
 * A clear turn is a corner or, inward of the face, the end of it, as in JSCAD. What JSCAD took for no
 * turn is one only while the straight side stays within `EPS` of every corner passed. Otherwise the
 * farthest of them is a corner after all.
 *
 * @param {Side} side
 * @param {number} turn
 * @param {Vec2} corner
 * @param {Vec2} end
 * @param {1 | -1} outward 1 for the left side, -1 for the right.
 * @returns {{ corners: Vec2[], side: Side } | null} `null` when the face would not be convex.
 */
function extendSide(side, turn, corner, end, outward) {
  if (!(Math.abs(turn) < EPS)) return turn >= 0 ? { corners: [corner], side: sideFrom(corner) } : null
  /** @type {Vec2[]} */
  const corners = []
  pass(side, corner)
  while (!runsPast(side, end)) {
    const { from, passed } = side
    const direction = /** @type {Point} */ ([end[0] - from[0], end[1] - from[1]])
    let farthest = 0
    let offset = 0
    passed.forEach((point, at) => {
      const own = cross(direction, [point[0] - from[0], point[1] - from[1]])
      if (Math.abs(own) <= Math.abs(offset)) return
      farthest = at
      offset = own
    })
    if (offset * outward < 0) return null
    corners.push(passed[farthest])
    side = sideFrom(passed[farthest])
    for (const point of passed.slice(farthest + 1)) pass(side, point)
  }
  return { corners, side }
}

/** @param {Point} a @param {Point} b */
const cross = (a, b) => a[0] * b[1] - a[1] * b[0]

/** Pass a corner by: narrow the side's directions to those within `EPS` of it. @param {Side} side @param {Vec2} point */
function pass(side, point) {
  side.passed.push(point)
  const x = point[0] - side.from[0]
  const y = point[1] - side.from[1]
  const length = Math.hypot(x, y)
  // So near the start that every direction is near enough.
  if (length <= EPS) return
  const sin = EPS / length
  const cos = Math.sqrt(1 - sin * sin)
  /** @type {Point} */
  const least = [x * cos + y * sin, y * cos - x * sin]
  /** @type {Point} */
  const most = [x * cos - y * sin, y * cos + x * sin]
  if (side.least === null || cross(side.least, least) > 0) side.least = least
  if (side.most === null || cross(most, side.most) > 0) side.most = most
}

/** Whether a straight side to `end` stays within `EPS` of every corner passed. @param {Side} side @param {Vec2} end */
function runsPast({ from, least, most }, end) {
  if (least === null || most === null) return true
  /** @type {Point} */
  const direction = [end[0] - from[0], end[1] - from[1]]
  return cross(least, direction) >= 0 && cross(direction, most) >= 0
}
