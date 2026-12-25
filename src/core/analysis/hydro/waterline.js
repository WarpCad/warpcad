// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The waterline as a drawing (`TODO/ai-083`): where the water's plane meets the hull's outside,
 * as closed polylines in world millimetres, for the result card's **Show on part**.
 *
 * ## How
 *
 * Each triangle of the welded hull (`hullOf`, `core-147`) that has corners on both sides of the
 * plane gives one segment, between the two edges it crosses. A corner counts as above the water
 * only when it is strictly above, so every triangle that shares an edge agrees on the side of its
 * ends and the crossing on that edge is the same point for both. The segments chain through the
 * crossed edges into closed loops (a catamaran gives two).
 *
 * **Only the outside.** A hull open at the deck has an inner wall that meets the water too, and a
 * sealed cavity has a loop of its own. Those loops lie inside the outer one (seen from above), so
 * a loop is kept when it is nested inside an even number of others: the outline is kept, the wall
 * inside it dropped, and a second hull beside the first is not inside it and is kept.
 *
 * Units: millimetres, the body frame (which is the document's). Framework-free.
 *
 * @module core/analysis/hydro/waterline
 */

/** @typedef {import('./hydrostatics.js').Hull} Hull */
/** @typedef {[number, number, number]} Vec3Mm */

/**
 * @param {readonly number[]} normal
 * @returns {{ u: Vec3Mm, v: Vec3Mm }} Two unit vectors across the plane.
 */
function planeAxes(normal) {
  const n = normal
  // The world axis least aligned with the normal, so the cross product is well conditioned.
  const abs = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])]
  const least = abs[0] <= abs[1] && abs[0] <= abs[2] ? 0 : abs[1] <= abs[2] ? 1 : 2
  const seed = [0, 0, 0]
  seed[least] = 1
  const cross = (/** @type {readonly number[]} */ a, /** @type {readonly number[]} */ b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const unit = (/** @type {number[]} */ a) => {
    const size = Math.hypot(a[0], a[1], a[2])
    return /** @type {Vec3Mm} */ ([a[0] / size, a[1] / size, a[2] / size])
  }
  const u = unit(cross(n, seed))
  const v = unit(cross(n, u))
  return { u, v }
}

/**
 * Is the point inside the polygon (even-odd rule), in the plane's own two coordinates?
 *
 * @param {number} x
 * @param {number} y
 * @param {readonly (readonly [number, number])[]} polygon
 * @returns {boolean}
 */
function insidePolygon(x, y, polygon) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/**
 * The outside waterline of a hull at a plane.
 *
 * @param {Hull} hull
 * @param {Readonly<Vec3Mm>} normal The water's upward normal, body frame (any length).
 * @param {number} offsetMm The plane `n · p = offsetMm`, for the unit normal.
 * @returns {Vec3Mm[][]} Closed loops (each ends on its first point), world millimetres; empty when the water does not touch the hull.
 */
export function waterlineLoopsOf(hull, normal, offsetMm) {
  const size = Math.hypot(normal[0], normal[1], normal[2])
  const nx = normal[0] / size
  const ny = normal[1] / size
  const nz = normal[2] / size
  const { corners, cornerCount, triangles, triangleCount } = hull
  const height = new Float64Array(cornerCount)
  for (let id = 0; id < cornerCount; id += 1) height[id] = nx * corners[id * 3] + ny * corners[id * 3 + 1] + nz * corners[id * 3 + 2] - offsetMm
  const above = (/** @type {number} */ id) => height[id] > 0

  /** @type {Map<string, Vec3Mm>} */
  const points = new Map()
  /** @type {Map<string, string[]>} */
  const links = new Map()
  /** @param {number} a @param {number} b @returns {string} */
  const crossing = (a, b) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`
    if (!points.has(key)) {
      const t = height[a] / (height[a] - height[b])
      points.set(key, /** @type {Vec3Mm} */ ([0, 1, 2].map((axis) => corners[a * 3 + axis] + t * (corners[b * 3 + axis] - corners[a * 3 + axis]))))
    }
    return key
  }
  /** @param {string} from @param {string} to */
  const link = (from, to) => {
    const list = links.get(from)
    if (list === undefined) links.set(from, [to])
    else list.push(to)
  }

  for (let t = 0; t < triangleCount; t += 1) {
    const ids = [triangles[t * 3], triangles[t * 3 + 1], triangles[t * 3 + 2]]
    const sides = ids.map(above)
    const count = sides.filter(Boolean).length
    if (count === 0 || count === 3) continue
    // The lone corner on one side; the two edges leaving it are the ones crossed.
    const lone = sides.findIndex((side) => side === (count === 1))
    const a = ids[lone]
    const b = ids[(lone + 1) % 3]
    const c = ids[(lone + 2) % 3]
    const first = crossing(a, b)
    const second = crossing(a, c)
    link(first, second)
    link(second, first)
  }

  /** @type {Vec3Mm[][]} */
  const loops = []
  const seen = new Set()
  for (const start of links.keys()) {
    if (seen.has(start)) continue
    /** @type {string[]} */
    const chain = []
    let previous = ''
    let at = start
    for (;;) {
      seen.add(at)
      chain.push(at)
      const next = (links.get(at) ?? []).find((key) => key !== previous && !seen.has(key))
      if (next === undefined) break
      previous = at
      at = next
    }
    if (chain.length < 3) continue
    const loop = chain.map((key) => /** @type {Vec3Mm} */ (points.get(key)))
    loop.push(loop[0])
    loops.push(loop)
  }

  if (loops.length < 2) return loops
  const { u, v } = planeAxes([nx, ny, nz])
  const flat = loops.map((loop) => loop.map((p) => /** @type {[number, number]} */ ([p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]])))
  return loops.filter((_, index) => {
    const [x, y] = flat[index][0]
    let depth = 0
    for (let other = 0; other < loops.length; other += 1) if (other !== index && insidePolygon(x, y, flat[other])) depth += 1
    return depth % 2 === 0
  })
}

/**
 * Which points of an open polyline Douglas-Peucker keeps between `first` and `last`, without recursion.
 *
 * @param {readonly Vec3Mm[]} points
 * @param {number} first
 * @param {number} last
 * @param {number} toleranceMm
 * @param {Uint8Array} keep Marked in place.
 * @returns {void}
 */
function keepBetween(points, first, last, toleranceMm, keep) {
  keep[first] = 1
  keep[last] = 1
  const stack = [[first, last]]
  while (stack.length > 0) {
    const [from, to] = /** @type {[number, number]} */ (stack.pop())
    const a = points[from]
    const b = points[to]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const length2 = dx * dx + dy * dy + dz * dz
    let worst = toleranceMm
    let at = -1
    for (let i = from + 1; i < to; i += 1) {
      const p = points[i]
      const along = length2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / length2)) : 0
      const away = Math.hypot(p[0] - a[0] - along * dx, p[1] - a[1] - along * dy, p[2] - a[2] - along * dz)
      if (away > worst) {
        worst = away
        at = i
      }
    }
    if (at >= 0) {
      keep[at] = 1
      stack.push([from, at], [at, to])
    }
  }
}

/**
 * @param {readonly Vec3Mm[]} loop A closed loop: the last point repeats the first.
 * @param {number} toleranceMm
 * @returns {Vec3Mm[]}
 */
function simplifyLoop(loop, toleranceMm) {
  if (loop.length <= 4) return loop.slice()
  // A closed loop has no chord to measure from, so it is split at the point farthest from its start.
  let far = 0
  let farthest = -1
  for (let i = 1; i < loop.length - 1; i += 1) {
    const away = Math.hypot(loop[i][0] - loop[0][0], loop[i][1] - loop[0][1], loop[i][2] - loop[0][2])
    if (away > farthest) {
      farthest = away
      far = i
    }
  }
  const keep = new Uint8Array(loop.length)
  keepBetween(loop, 0, far, toleranceMm, keep)
  keepBetween(loop, far, loop.length - 1, toleranceMm, keep)
  return loop.filter((_, index) => keep[index] === 1)
}

/**
 * `TODO/ai-087`: thin closed loops until they are small enough to hand back to a tool. A finely
 * meshed hull gives a point for every triangle the water crosses, hundreds or thousands of them,
 * and an agent has to write them out again as `capture_view`'s `marker.pathsMm`. Every dropped
 * point stays within the tolerance of what is left; the tolerance doubles until the loops fit
 * `maxPoints` together.
 *
 * @param {readonly (readonly Vec3Mm[])[]} loops Closed loops, millimetres.
 * @param {{ toleranceMm: number, maxPoints: number }} options
 * @returns {Vec3Mm[][]}
 */
export function simplifyLoops(loops, { toleranceMm, maxPoints }) {
  let tolerance = toleranceMm
  for (;;) {
    const out = loops.map((loop) => simplifyLoop(loop, tolerance))
    // A loop cannot go below a few points, so many tiny loops may never fit; stop well past any hull.
    if (out.reduce((sum, loop) => sum + loop.length, 0) <= maxPoints || !(tolerance > 0) || tolerance > 1000) return out
    tolerance *= 2
  }
}
