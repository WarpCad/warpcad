// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A bare hinge's range of motion (TODO/core-095): the pose angles at which side B first meets
 * side A, worked out in the plane across the hinge axis. No mesh is built.
 *
 * ## Why one 2D test is enough
 *
 * Every hinge part is a prism along the axis (+X), so a collision is a 2D question asked in the
 * YZ section. Side A's slabs (a butt hinge's leaf, a clevis's base plate) and side B's (the other
 * leaf, the tang) are rectangles in that section. Everything that reaches the axis (knuckles,
 * pin, bores, cones) lies inside the keep-out disc of radius `keepOutRadiusMm`, and each side's
 * slab is cut by that disc wherever the other side's knuckles are. So, in every slice along the
 * axis, A and B overlap at pose θ exactly when
 *
 *     (rectA ∩ rotate(rectB, θ)) \ disc(keepOutRadiusMm)
 *
 * has area. Two rectangles meet in a convex polygon, and a convex polygon lies inside a disc
 * exactly when all its corners do, so the test is a polygon clip and a corner check.
 *
 * The disc is the **inradius** of the faceted keep-out cylinder the recipe really cuts, which
 * is smaller than the drawn radius. That keeps the answer on the safe side of the mesh.
 *
 * ## The search
 *
 * The pose is stepped outward from 0° one degree at a time in each direction. The first step that
 * collides is bisected to {@link LIMIT_TOLERANCE_DEG}, and the limit is then pulled in by that
 * tolerance, so a pose at exactly the limit never interferes. A hinge that turns past 360° one
 * way has no limit (`full`).
 *
 * Framework-free and kernel-free.
 *
 * @module core/hinge/motion
 */

/** How close the bisection gets to a limit, degrees. */
export const LIMIT_TOLERANCE_DEG = 0.01

/** Overlap smaller than this, mm², is a touch, not a collision. */
const AREA_EPSILON_MM2 = 1e-6

/** A corner this close to the disc's edge, mm, is on it. */
const RADIUS_EPSILON_MM = 1e-6

/**
 * An axis-aligned rectangle in the section across the hinge axis, mm.
 *
 * @typedef {object} SectionRect
 * @property {number} yMinMm
 * @property {number} yMaxMm
 * @property {number} zMinMm
 * @property {number} zMaxMm
 */

/**
 * @typedef {object} MotionRange
 * @property {number} minDeg The most negative pose that clears, ≤ 0.
 * @property {number} maxDeg The most positive pose that clears, ≥ 0.
 * @property {boolean} full True when side B turns all the way round.
 */

/** @typedef {[number, number]} Point */

/**
 * @param {SectionRect} rect
 * @returns {Point[]} Counter-clockwise in (y, z).
 */
function cornersOf(rect) {
  return [
    [rect.yMinMm, rect.zMinMm],
    [rect.yMaxMm, rect.zMinMm],
    [rect.yMaxMm, rect.zMaxMm],
    [rect.yMinMm, rect.zMaxMm],
  ]
}

/**
 * Turn a point about the hinge axis, +Y toward +Z for a positive angle (a right-handed turn
 * about +X, which is what `transform.rotate` does with `[deg, 0, 0]`).
 *
 * @param {Point} point
 * @param {number} angleDeg
 * @returns {Point}
 */
export function rotateSection([y, z], angleDeg) {
  const radians = (angleDeg * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return [y * cos - z * sin, y * sin + z * cos]
}

/**
 * Clip a convex polygon to the half-plane left of the directed edge a→b (Sutherland–Hodgman).
 *
 * @param {Point[]} polygon
 * @param {Point} a
 * @param {Point} b
 * @returns {Point[]}
 */
function clipToEdge(polygon, a, b) {
  /** @param {Point} p */
  const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  /** @type {Point[]} */
  const out = []
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index]
    const next = polygon[(index + 1) % polygon.length]
    const sc = side(current)
    const sn = side(next)
    if (sc >= 0) out.push(current)
    if ((sc >= 0) !== (sn >= 0)) {
      const t = sc / (sc - sn)
      out.push([current[0] + t * (next[0] - current[0]), current[1] + t * (next[1] - current[1])])
    }
  }
  return out
}

/**
 * The convex overlap of two convex counter-clockwise polygons.
 *
 * @param {Point[]} subject
 * @param {Point[]} clip
 * @returns {Point[]}
 */
function intersectConvex(subject, clip) {
  let polygon = subject
  for (let index = 0; index < clip.length && polygon.length > 0; index += 1) {
    polygon = clipToEdge(polygon, clip[index], clip[(index + 1) % clip.length])
  }
  return polygon
}

/** @param {Point[]} polygon */
function areaOf(polygon) {
  let twice = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const [y0, z0] = polygon[index]
    const [y1, z1] = polygon[(index + 1) % polygon.length]
    twice += y0 * z1 - y1 * z0
  }
  return Math.abs(twice) / 2
}

/**
 * Do side A's and side B's slabs overlap, outside the keep-out disc, at this pose?
 *
 * @param {readonly SectionRect[]} sideA
 * @param {readonly SectionRect[]} sideB
 * @param {number} keepOutRadiusMm
 * @param {number} angleDeg
 * @returns {boolean}
 */
export function collidesAt(sideA, sideB, keepOutRadiusMm, angleDeg) {
  for (const b of sideB) {
    const turned = cornersOf(b).map((corner) => rotateSection(corner, angleDeg))
    for (const a of sideA) {
      const overlap = intersectConvex(turned, cornersOf(a))
      if (overlap.length < 3 || areaOf(overlap) <= AREA_EPSILON_MM2) continue
      if (overlap.some(([y, z]) => Math.hypot(y, z) > keepOutRadiusMm + RADIUS_EPSILON_MM)) return true
    }
  }
  return false
}

/**
 * The first colliding pose from 0° in one direction, or `undefined` for none within a turn.
 *
 * @param {(angleDeg: number) => boolean} collides
 * @param {1 | -1} direction
 * @returns {number | undefined} A clearing pose within {@link LIMIT_TOLERANCE_DEG} of the limit.
 */
function limitToward(collides, direction) {
  let clear = 0
  for (let step = 1; step <= 360; step += 1) {
    const angle = direction * step
    if (!collides(angle)) {
      clear = angle
      continue
    }
    let hit = angle
    while (Math.abs(hit - clear) > LIMIT_TOLERANCE_DEG / 4) {
      const mid = (clear + hit) / 2
      if (collides(mid)) hit = mid
      else clear = mid
    }
    // Pulled in, then rounded toward 0° on the tolerance grid, so the stated limit always clears.
    const pulled = clear - direction * LIMIT_TOLERANCE_DEG
    const rounded = direction > 0 ? Math.floor(pulled / LIMIT_TOLERANCE_DEG) : Math.ceil(pulled / LIMIT_TOLERANCE_DEG)
    const limit = Number((rounded * LIMIT_TOLERANCE_DEG).toFixed(2))
    return direction > 0 ? Math.max(0, limit) : Math.min(0, limit)
  }
  return undefined
}

/**
 * The range of motion of a bare hinge.
 *
 * @param {{ sideA: readonly SectionRect[], sideB: readonly SectionRect[], keepOutRadiusMm: number }} section
 * @returns {MotionRange}
 * @throws {Error} When the two sides already overlap at 0°: a recipe bug, not a user's input.
 */
export function rangeOfMotion({ sideA, sideB, keepOutRadiusMm }) {
  /** @param {number} angleDeg */
  const collides = (angleDeg) => collidesAt(sideA, sideB, keepOutRadiusMm, angleDeg)
  if (collides(0)) throw new Error('rangeOfMotion: the two sides overlap at 0°')
  const maxDeg = limitToward(collides, 1)
  const minDeg = limitToward(collides, -1)
  if (maxDeg === undefined || minDeg === undefined) return { minDeg: -180, maxDeg: 180, full: true }
  return { minDeg, maxDeg, full: false }
}
