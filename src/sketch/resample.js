// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Loft numerics: make every slice's outline wall-able to the next (`TODO/sketch-001`).
 *
 * `@jscad/modeling`'s `extrudeFromSlices` walls slice *n* to slice *n + 1* **by vertex
 * index**. So every ring must have the same vertex count, the same winding, and
 * corresponding start points, or the skin twists or tears — `src/core/kernel/fillet.js`
 * already met the "cannot wall two rings of different lengths" version of this. For each
 * slice's single Solid outline this module:
 *
 * 1. normalizes the winding to counter-clockwise;
 * 2. rotates the vertex list to a **corresponding** start — the first ring at whichever
 *    corner of it makes the walls lean least (`TODO/core-178`), every later one at the vertex that best
 *    matches the ring below — so the skin does not twist (`TODO/sketch-008`; see the
 *    correspondence note further down). Outlines symmetric in the same direction are lined up on that
 *    line instead, vertex or not, so the walls are even to both sides (`TODO/core-192`);
 * 3. resamples to N points — **keeping every original vertex**, at stations shared by all the
 *    rings, so index i corresponds on each: the same fraction of the way round, or, between
 *    two outlines with matching corners, the same place on the same side (`TODO/core-168`),
 *    looking past points that only lie along a straight side (`TODO/core-172`). A
 *    corner is never rounded off by the resample, and a requested N below what keeps every
 *    vertex is raised to it rather than honoured by dropping corners.
 *
 * Framework-free and kernel-free: plain point lists in, plain point lists out.
 *
 * @module sketch/resample
 */

import { wallsCross } from './loftWalls.js'
import { signedAreaMm2 } from './profile.js'

/** @typedef {import('./profile.js').Vec2Mm} Vec2Mm */

/** The most points a Loft ring is ever resampled to. */
export const MAX_LOFT_POINTS = 256

/** Below this, in mm², an outline encloses nothing. */
const AREA_EPS_MM2 = 1e-9

/**
 * The same ring, counter-clockwise.
 *
 * @param {readonly Vec2Mm[]} pointsMm
 * @returns {Vec2Mm[]} A new array when reversed; the input when already CCW.
 */
export function normalizeCcw(pointsMm) {
  return signedAreaMm2(pointsMm) < 0 ? [...pointsMm].reverse() : /** @type {Vec2Mm[]} */ (pointsMm)
}

/**
 * The ring rotated to start at the vertex whose direction from the centroid is closest
 * to +X. Choosing by *angle* rather than by distance to the ray keeps the choice stable
 * for rings of very different sizes, which is exactly the Loft case.
 *
 * @param {readonly Vec2Mm[]} pointsMm
 * @returns {Vec2Mm[]}
 */
export function rotateToPlusX(pointsMm) {
  let cx = 0
  let cy = 0
  for (const point of pointsMm) {
    cx += point[0]
    cy += point[1]
  }
  cx /= pointsMm.length
  cy /= pointsMm.length
  let start = 0
  let bestAngle = Infinity
  pointsMm.forEach((point, index) => {
    const angle = Math.abs(Math.atan2(point[1] - cy, point[0] - cx))
    if (angle < bestAngle - 1e-12) {
      bestAngle = angle
      start = index
    }
  })
  return [...pointsMm.slice(start), ...pointsMm.slice(0, start)]
}

/**
 * Resample a closed ring to `count` points by arc length, keeping every original vertex.
 *
 * @param {readonly Vec2Mm[]} pointsMm A closed ring, without a repeated closing point.
 * @param {number} count Wanted point count; raised to the ring's vertex count if lower.
 * @returns {Vec2Mm[]}
 * @throws {Error} For a ring that encloses no area (collinear or coincident points).
 */
export function resampleClosed(pointsMm, count) {
  const ring = pointsMm.filter((point, index) => {
    const next = pointsMm[(index + 1) % pointsMm.length]
    return Math.hypot(next[0] - point[0], next[1] - point[1]) > 1e-12
  })
  if (ring.length < 3 || Math.abs(signedAreaMm2(ring)) <= AREA_EPS_MM2) {
    throw new Error('resample: this outline encloses no area — its points are collinear or coincident')
  }
  const total = Math.max(ring.length, Math.round(count))
  const extra = total - ring.length
  const lengths = ring.map((point, index) => {
    const next = ring[(index + 1) % ring.length]
    return Math.hypot(next[0] - point[0], next[1] - point[1])
  })
  const perimeter = lengths.reduce((sum, length) => sum + length, 0)

  // Largest-remainder apportionment of the extra points over the edges.
  const ideal = lengths.map((length) => (extra * length) / perimeter)
  const given = ideal.map(Math.floor)
  let left = extra - given.reduce((sum, value) => sum + value, 0)
  const byRemainder = ideal.map((value, index) => [value - Math.floor(value), index]).sort((a, b) => b[0] - a[0])
  for (let k = 0; left > 0; k += 1, left -= 1) given[byRemainder[k % byRemainder.length][1]] += 1

  /** @type {Vec2Mm[]} */
  const out = []
  ring.forEach((point, index) => {
    const next = ring[(index + 1) % ring.length]
    out.push([point[0], point[1]])
    const between = given[index]
    for (let step = 1; step <= between; step += 1) {
      const t = step / (between + 1)
      out.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t])
    }
  })
  return out
}

/**
 * @typedef {object} LoftRing
 * @property {number} zMm
 * @property {Vec2Mm[]} pointsMm
 */

/**
 * A slice's outline as {@link loftRings} takes it.
 *
 * @typedef {object} LoftOutline
 * @property {number} zMm
 * @property {Vec2Mm[]} pointsMm As the body is built from it, Twist and Offset applied.
 * @property {Vec2Mm[]} [untwistedMm] The same points before the slice's Twist, in the same order;
 *   absent for a slice that has none.
 */

// --- correspondence (TODO/sketch-008) ----------------------------------------
//
// sketch-001 started every ring "toward +X" independently and resampled each to N by its own
// edge lengths. Two airfoils showed both halves of that to be wrong: on a cambered section the
// vertex nearest the centroid's +X ray is an upper-surface point a few stations ahead of the
// trailing edge, not the trailing edge; and two rings of different point counts, each topped
// up to N on its own, put index i at different chord stations — 16 % of chord apart for an
// 80-point root and a 61-point tip. The skin then runs diagonally and the wing's volume drifts.
//
// Now: ring 0 starts at an airfoil's trailing edge, or at whichever outer corner of a polygon or
// vertex of any other outline suits the rings above best (see below). Each later
// ring starts at whichever vertex makes it **match the ring below best** (shape compared at even
// arc-length steps, after removing position and size), so a swept, tapered or washed-out tip still
// pairs trailing edge to trailing edge, however its point list happened to start. Then every ring
// is resampled at one **shared set of arc-length fractions** — the union of all the rings' own
// vertex fractions — so index i is the same fraction of the way round on every ring, and every
// original vertex is still kept exactly.
//
// Where ring 0 starts matters more than it looks (TODO/core-178). Joined by distance, two rings
// line up exactly only at their starts, so another start is another solid. "Farthest +X" is the other
// end of a mirrored outline, so a Loft and its mirror image came out different, and a rectangle's
// two right-hand corners tied, which left it to whichever was drawn first. So the ends of the
// farthest +X **and** −X sides are all tried, and the one whose walls carry the outline sideways
// least ({@link wallTravel}) is kept: an L of 15 × 20 mm under a 16 × 6 mm rectangle makes 703 mm³
// where it was pinched to 450. An exact tie still goes to the old start; where the two outlines are
// symmetric in the same direction, the walls are then made even about it (see TODO/core-192 below).
//
// The ends of the +X and −X sides are other corners once both outlines are turned, so the solid still
// depended on how they faced (TODO/core-191). Now a polygon tries the ends of its farthest side in
// **every** direction, which are the corners of its convex hull, and a curve with a sharp far end, as
// a wing section has, starts there whichever way it points.
//
// The others have no corner of their own to start at: circles and regular polygons, smooth outlines
// without a sharp far end (rounded rectangles, ellipses), and outlines of more than
// {@link MAX_HULL_STARTS} hull corners, such as gears. For those the rings above say where
// (TODO/core-212). Every vertex could be the one, and a plan for each can be too slow, so they are ranked
// by how badly the rings match from there ({@link startMatcher}) and only the first of them are planned: as
// many as {@link RANKED_PAIR_PLANS} allows. The bottoms of that mismatch come before the vertices beside
// them, because an outline that is even about a half turn, as a Z is, has two alike, and the neighbours of
// two would leave no room for a third. A 5 mm radius circle under an L of 15 × 20 mm, 6 mm up, made 582 or 610 mm³ by which way
// the L faced, and makes 618 now.

/** Below this fraction of a perimeter, two rings' vertices count as the same station. */
const SHARED_STATION_EPS = 1e-3
/** How many even arc-length samples the start-vertex match compares. */
const MATCH_SAMPLES = 64
/** Two starts of the bottom ring this close, as a share of what is compared, are equally good. */
const START_TIE_RATIO = 1e-6
/**
 * The most hull corners the bottom ring is tried from: all that a convex outline of real corners
 * can have ({@link CORNER_TURN_RAD} each). Every start is a whole plan, and a gear has a hundred.
 */
const MAX_HULL_STARTS = 14
/**
 * How much planning goes into an outline that any vertex could start, in neighbouring pairs of rings: 64
 * starts for two slices, 32 for three. With less, a few Lofts of three slices still depended on facing.
 */
const RANKED_PAIR_PLANS = 64
/** The fewest starts planned then, however many slices there are. */
const MIN_RANKED_STARTS = 8
/** Below this {@link wallTravel}, joined points sit exactly over each other. */
const NO_TRAVEL = 1e-12
/**
 * How much of a turn between two rings joined corner to corner counts as travel. All of it and a
 * rectangle drawn turned 60° slips to its next corner; none of it and one turned 30° can slip to
 * a corner that suits its proportions better. From 0.4 to 0.6 makes next to no difference.
 */
const DRAWN_TURN_SHARE = 0.5

/**
 * Cumulative arc-length fraction of each vertex of a closed ring, from its vertex 0.
 *
 * @param {readonly Vec2Mm[]} ring
 * @returns {number[]} `[0, …]`, each in `[0, 1)`.
 */
function vertexFractions(ring) {
  const lengths = ring.map((point, index) => {
    const next = ring[(index + 1) % ring.length]
    return Math.hypot(next[0] - point[0], next[1] - point[1])
  })
  const total = lengths.reduce((sum, length) => sum + length, 0)
  /** @type {number[]} */
  const out = []
  let walked = 0
  for (let index = 0; index < ring.length; index += 1) {
    out.push(walked / total)
    walked += lengths[index]
  }
  return out
}

/**
 * The point `fraction` of the way round a closed ring, by arc length.
 *
 * @param {readonly Vec2Mm[]} ring
 * @param {readonly number[]} fractions {@link vertexFractions} of the ring.
 * @param {number} fraction In `[0, 1)`.
 * @returns {Vec2Mm}
 */
function pointAtFraction(ring, fractions, fraction) {
  // Binary search for the edge whose start fraction is the last one ≤ fraction.
  let lo = 0
  let hi = ring.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (fractions[mid] <= fraction) lo = mid
    else hi = mid - 1
  }
  const a = ring[lo]
  const b = ring[(lo + 1) % ring.length]
  const from = fractions[lo]
  const to = lo + 1 < ring.length ? fractions[lo + 1] : 1
  const t = to > from ? (fraction - from) / (to - from) : 0
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/**
 * The ends of a ring's farthest +X side and of its farthest −X one, or the single vertex there. The
 * one the bottom ring starts at when nothing tells them apart comes first: farthest +X, and of
 * several level ones the nearest to their middle, then first in the list.
 *
 * @param {readonly Vec2Mm[]} ring Counter-clockwise.
 * @returns {number[]} Indexes into `ring`, each once.
 */
function sideEnds(ring) {
  const xs = ring.map((point) => point[0])
  const maxX = Math.max(...xs)
  const minX = Math.min(...xs)
  const level = (maxX - minX) * 1e-9
  const right = ring.filter((point) => point[0] >= maxX - level)
  const left = ring.filter((point) => point[0] <= minX + level)
  /** @param {readonly Vec2Mm[]} side */
  const ends = (side) => [
    side.reduce((low, point) => (point[1] < low[1] ? point : low)),
    side.reduce((high, point) => (point[1] > high[1] ? point : high)),
  ]
  const usual = rotateToPlusX(right)[0]
  const starts = [...new Set([...ends(right), ...ends(left)])]
  // Stable, so only the usual start moves.
  starts.sort((a, b) => Number(b === usual) - Number(a === usual))
  return starts.map((point) => ring.indexOf(point))
}

/**
 * The corners of a ring's convex hull, leaving out points along its sides, or none when there are
 * more than {@link MAX_HULL_STARTS}.
 *
 * @param {readonly Vec2Mm[]} ring
 * @param {readonly number[]} reach How far each vertex lies from one point inside the hull.
 * @returns {number[]} Indexes into `ring`, each once.
 */
function hullCorners(ring, reach) {
  // The vertex farthest from anywhere is a corner of the hull. From there, each next corner is the
  // one with every other vertex to its left, and of several in line the last.
  const farthest = Math.max(...reach)
  const first = reach.indexOf(farthest)
  const level = farthest * farthest * 1e-9
  /** @type {number[]} */
  const hull = []
  let at = first
  do {
    if (hull.length === MAX_HULL_STARTS) return []
    hull.push(at)
    const [x, y] = ring[at]
    let next = -1
    let dx = 0
    let dy = 0
    ring.forEach((point, index) => {
      if (index === at) return
      const px = point[0] - x
      const py = point[1] - y
      const left = dx * py - dy * px
      if (next < 0 || left < -level || (left <= level && Math.hypot(px, py) > Math.hypot(dx, dy))) {
        next = index
        dx = px
        dy = py
      }
    })
    at = next
  } while (at !== first)
  return hull
}

/**
 * The vertices the bottom ring may start at, the one that keeps an exact tie first. {@link sideEnds}
 * depend on how the ring faces; what is added to them, or put in their place, does not.
 *
 * On a curve with one sharp far end only that end counts. An airfoil's trailing edge always lies
 * farther out than its leading edge, whichever way the section points.
 *
 * @param {readonly Vec2Mm[]} ring Counter-clockwise.
 * @param {(() => number[]) | null} ranked The vertices to try when any could be the start, best first;
 *   `null` leaves such an outline with its farthest +X and −X ends alone.
 * @returns {Iterable<number>[]} Indexes into `ring`, in groups: the next is for when the walls from
 *   every start in those before it would cross.
 */
function startCandidates(ring, ranked) {
  const ends = sideEnds(ring)
  const [cx, cy] = centroidMm(ring)
  const reach = ring.map((point) => Math.hypot(point[0] - cx, point[1] - cy))
  if (isPolygon(ring)) {
    // A square is a rectangle first, and those start right from any corner.
    const hull = ring.length > 4 && isRegular(ring) ? [] : hullCorners(ring, reach)
    return [hull.length > 0 ? new Set([...ends, ...hull]) : anyStart(ends, ranked)]
  }
  /** @param {readonly number[]} vertices */
  const outermost = (vertices) => {
    const farthest = Math.max(...vertices.map((vertex) => reach[vertex]))
    return vertices.filter((vertex) => reach[vertex] >= farthest * (1 - START_TIE_RATIO))
  }
  const count = ring.length
  const far = outermost(ring.map((_, vertex) => vertex))
  const oneEnd = far.length === 1 || (far.length === 2 && [1, count - 1].includes(far[1] - far[0]))
  const sharp = far.every((at) => turnRadAt(ring[(at + count - 1) % count], ring[at], ring[(at + 1) % count]) >= CORNER_TURN_RAD)
  if (!oneEnd || !sharp) return [anyStart(outermost(ends), ranked)]
  const others = hullCorners(ring, reach)
  return others.length > 0 ? [far, others] : [far]
}

/**
 * The starts to plan from when any vertex could be one. They are ranked only when more than `first` is
 * asked for.
 *
 * @param {readonly number[]} first
 * @param {(() => number[]) | null} ranked {@link startCandidates}'s.
 * @returns {Generator<number, void, void>} Each once.
 */
function* anyStart(first, ranked) {
  yield* first
  for (const start of ranked?.() ?? []) if (!first.includes(start)) yield start
}

/**
 * Which vertices of a ring to try as its start: the bottoms of the mismatch, where both neighbours match
 * worse, then the others, each from the best matched.
 *
 * @param {readonly number[]} mismatch Of each vertex, in order round the ring.
 * @param {number} most How many to return.
 * @returns {number[]} Indexes into the ring.
 */
function bestMatched(mismatch, most) {
  const count = mismatch.length
  const bottom = mismatch.map((off, at) => off < mismatch[(at + count - 1) % count] && off <= mismatch[(at + 1) % count])
  const order = [...mismatch.keys()].sort((a, b) => Number(bottom[b]) - Number(bottom[a]) || mismatch[a] - mismatch[b])
  return order.slice(0, most)
}

/**
 * The centre of the area a ring encloses. Unlike the mean of its vertices, it does not move when a
 * point is added along a side.
 *
 * @param {readonly Vec2Mm[]} ring
 * @returns {Vec2Mm}
 */
function centroidMm(ring) {
  const [originX, originY] = ring[0]
  let twiceArea = 0
  let sumX = 0
  let sumY = 0
  for (let index = 1; index + 1 < ring.length; index += 1) {
    const ax = ring[index][0] - originX
    const ay = ring[index][1] - originY
    const bx = ring[index + 1][0] - originX
    const by = ring[index + 1][1] - originY
    const cross = ax * by - ay * bx
    twiceArea += cross
    sumX += (ax + bx) * cross
    sumY += (ay + by) * cross
  }
  return [originX + sumX / (3 * twiceArea), originY + sumY / (3 * twiceArea)]
}

/**
 * @typedef {object} ShapeSignature
 * @property {Float64Array} samples x and y of each in turn: a fine outline keeps hundreds of these.
 * @property {number} cx
 * @property {number} cy
 * @property {number} scale
 */

/**
 * A ring sampled at {@link MATCH_SAMPLES} even arc-length steps from vertex `start`,
 * centred on its mean and scaled to unit RMS radius — position and size removed, so only
 * shape and orientation are compared. Also returns the centre and scale it used, so the
 * ring's own vertices can be put in the same frame.
 *
 * @param {readonly Vec2Mm[]} ring
 * @param {number} start
 * @returns {ShapeSignature}
 */
function shapeSignature(ring, start) {
  const rolled = [...ring.slice(start), ...ring.slice(0, start)]
  const fractions = vertexFractions(rolled)
  /** @type {Vec2Mm[]} */
  const raw = []
  for (let k = 0; k < MATCH_SAMPLES; k += 1) raw.push(pointAtFraction(rolled, fractions, k / MATCH_SAMPLES))
  let cx = 0
  let cy = 0
  for (const point of raw) {
    cx += point[0]
    cy += point[1]
  }
  cx /= raw.length
  cy /= raw.length
  let sumSq = 0
  for (const point of raw) sumSq += (point[0] - cx) ** 2 + (point[1] - cy) ** 2
  const scale = Math.sqrt(sumSq / raw.length) || 1
  const samples = new Float64Array(2 * MATCH_SAMPLES)
  raw.forEach((point, k) => {
    samples[2 * k] = (point[0] - cx) / scale
    samples[2 * k + 1] = (point[1] - cy) / scale
  })
  return { samples, cx, cy, scale }
}

/**
 * How far apart two matched shapes lie: the sum of the squares over their samples.
 *
 * @param {ShapeSignature} one
 * @param {ShapeSignature} other
 * @param {number} [enough] Stop once the sum is this large.
 * @returns {number}
 */
function shapesApart(one, other, enough = Infinity) {
  let sum = 0
  for (let k = 0; k < 2 * MATCH_SAMPLES && sum < enough; k += 2) {
    sum += (one.samples[k] - other.samples[k]) ** 2 + (one.samples[k + 1] - other.samples[k + 1]) ** 2
  }
  return sum
}

/**
 * The start vertex of `ring` that corresponds to the one `target` was sampled from.
 *
 * Two passes. A **coarse** one picks the start whose even arc-length samples best match the
 * reference's — that alone is only good to a vertex or so where stations crowd (an airfoil's
 * trailing edge), because a one-station shift and a 2° washout cost about the same. So a
 * **fine** one then takes the best-fit rotation between the two matched shapes, undoes it,
 * and starts at the ring's vertex nearest the reference's start point — the trailing edge,
 * exactly, on a twisted tip.
 *
 * @param {ShapeSignature} target Of the reference ring, from its start.
 * @param {readonly Vec2Mm[]} ring
 * @param {(start: number) => ShapeSignature} signatureFrom {@link shapeSignature} of `ring`.
 * @returns {number} Index into `ring`.
 */
function matchingStart(target, ring, signatureFrom) {
  let best = 0
  let bestCost = Infinity
  for (let start = 0; start < ring.length; start += 1) {
    const cost = shapesApart(signatureFrom(start), target, bestCost)
    if (cost < bestCost - 1e-12) {
      bestCost = cost
      best = start
    }
  }
  // Best-fit rotation taking the ring's matched samples onto the reference's (2D Procrustes).
  const matched = signatureFrom(best)
  let cross = 0
  let dot = 0
  for (let k = 0; k < 2 * MATCH_SAMPLES; k += 2) {
    const [bx, by] = [matched.samples[k], matched.samples[k + 1]]
    const [ax, ay] = [target.samples[k], target.samples[k + 1]]
    dot += bx * ax + by * ay
    cross += bx * ay - by * ax
  }
  const turnRad = Math.atan2(cross, dot)
  const cos = Math.cos(turnRad)
  const sin = Math.sin(turnRad)
  const [anchorX, anchorY] = target.samples
  let start = best
  let nearest = Infinity
  ring.forEach((point, index) => {
    const x = (point[0] - matched.cx) / matched.scale
    const y = (point[1] - matched.cy) / matched.scale
    const distance = Math.hypot(x * cos - y * sin - anchorX, x * sin + y * cos - anchorY)
    if (distance < nearest - 1e-12) {
      nearest = distance
      start = index
    }
  })
  return start
}

/**
 * Drop zero-length edges, and refuse a ring that encloses nothing.
 *
 * @param {readonly Vec2Mm[]} pointsMm
 * @returns {Vec2Mm[]}
 */
function cleanRing(pointsMm) {
  const ring = pointsMm.filter((point, index) => {
    const next = pointsMm[(index + 1) % pointsMm.length]
    return Math.hypot(next[0] - point[0], next[1] - point[1]) > 1e-12
  })
  if (ring.length < 3 || Math.abs(signedAreaMm2(ring)) <= AREA_EPS_MM2) {
    throw new Error('resample: this outline encloses no area — its points are collinear or coincident')
  }
  return ring
}

/**
 * The shared stations: every ring's vertex fractions, merged where two *different* rings put
 * a vertex at (nearly) the same fraction. Each station records, per ring, which of that ring's
 * vertices sits there, or `-1`. A corner never shares a station with a point on a straight side:
 * with one just before a corner, the other ring's corner would be joined to it.
 *
 * @param {readonly number[][]} fractionsByRing
 * @param {readonly SideFlags[]} [sideFlags] Per ring, its points on a straight side.
 * @returns {{ fraction: number, vertexOf: number[] }[]}
 */
function sharedStations(fractionsByRing, sideFlags = []) {
  const all = fractionsByRing
    .flatMap((fractions, ring) => fractions.map((fraction, vertex) => ({ fraction, ring, vertex, along: sideFlags[ring]?.[vertex] ?? false })))
    .sort((a, b) => a.fraction - b.fraction || a.ring - b.ring)
  /** @type {{ fraction: number, vertexOf: number[] }[]} */
  const stations = []
  let lastAlong = false
  for (const entry of all) {
    const last = stations[stations.length - 1]
    if (last && entry.along === lastAlong && entry.fraction - last.fraction < SHARED_STATION_EPS && last.vertexOf[entry.ring] === -1) {
      last.vertexOf[entry.ring] = entry.vertex
      continue
    }
    const vertexOf = fractionsByRing.map(() => -1)
    vertexOf[entry.ring] = entry.vertex
    stations.push({ fraction: entry.fraction, vertexOf })
    lastAlong = entry.along
  }
  return stations
}

// --- corner to corner (TODO/core-168) ----------------------------------------
//
// Distance round the outline is the right match for smooth curves, whose points are only
// samples. It is wrong for corners: 20 × 10 mm and 16 × 6 mm rectangles have their second
// corner 0.333 and 0.364 of the way round, so each corner was joined to the middle of the
// other's side and the edge between them was cut off. Equal point counts do not tell the two
// cases apart, because two airfoils can have as many points in different places.
//
// What does is how the walls come out. A wall whose lower and upper edges run the same way is
// flat; one that joins unlike directions is warped. So each neighbouring pair of slices is
// paired both ways and the **warp** compared (0 = every wall flat), after taking out the turn
// between the two slices so a Twist does not count. In-order pairing replaces distance pairing
// only when it is clearly the flatter: at most half the warp, for any outline. Smooth outlines
// measured 0.66 and up, and rectangles, Ls and rounded rectangles of any proportions 0.
//
// Outlines made of real corners get more room. Leaning sides (a rectangle to a trapezoid)
// warp in either pairing, yet corner to corner is still what is meant. There, in-order pairing
// is dropped only when it is at least twice as warped, which means that the corners do not
// correspond at all (a chamfer at opposite ends of two rectangles).
//
// In order, a wrong first vertex is worse than by distance: every wall leans to the next corner.
// {@link matchingStart} compares shapes by distance, so it can miss when proportions differ (an
// L with an arm 4.7 mm thick instead of 4.9, a flat hexagon), or stop part way along a rounded
// corner. {@link lineUpShift} checks its answer by the points themselves.

/** In-order pairing must have at most this share of the distance pairing's warp. */
const IN_ORDER_WARP_RATIO = 0.5
/** The same, when both outlines are made of real corners. */
const IN_ORDER_WARP_RATIO_CORNERS = 2
/**
 * A vertex turning at least this much is a real corner. Between a regular 14-gon's turn (25.7°)
 * and a 15-gon's (24°), so that no regular outline sits on the line and flips with rounding.
 */
const CORNER_TURN_RAD = (25 * Math.PI) / 180
/** Below this warp the distance pairing's walls are flat already and there is nothing to mend. */
const FLAT_WARP = 1e-9
/**
 * An outline of fewer points than this is a polygon whatever its angles: the shortest airfoil
 * is 8 points. So dragging a corner of a triangle, a rectangle or an L nearly straight never
 * changes how it is joined.
 */
const MIN_CURVE_POINTS = 8
/** Two starts whose turns differ by more than this are different corners, not one rounded one. */
const OTHER_CORNER_RAD = Math.PI / 4
/** A start on another corner is right only if it leaves the outline turned less than this. */
const UNTURNED_RAD = Math.PI / 8
/** Below this share of the steps' lengths, what is left of them all fits no turn. */
const NO_FIT_RATIO = 1e-9

/**
 * How sharply the outline turns at `point`, either way: 0 straight on, π straight back.
 *
 * @param {Vec2Mm} before
 * @param {Vec2Mm} point
 * @param {Vec2Mm} after
 * @returns {number}
 */
function turnRadAt(before, point, after) {
  const inX = point[0] - before[0]
  const inY = point[1] - before[1]
  const outX = after[0] - point[0]
  const outY = after[1] - point[1]
  return Math.abs(Math.atan2(inX * outY - inY * outX, inX * outX + inY * outY))
}

/**
 * Whether a ring is made of real corners, convex or concave, rather than points along a curve.
 *
 * @param {readonly Vec2Mm[]} ring
 * @returns {boolean}
 */
function isPolygon(ring) {
  if (ring.length < MIN_CURVE_POINTS) return true
  return ring.every((point, index) => {
    const before = ring[(index + ring.length - 1) % ring.length]
    const after = ring[(index + 1) % ring.length]
    return turnRadAt(before, point, after) >= CORNER_TURN_RAD
  })
}

/**
 * How far the walls between two rings, joined index to index, join unlike directions: the mean
 * |sine| of the angle between each lower step and the upper one, weighted by both lengths,
 * about the single turn that fits all of them best. `0` when every wall is flat, at most `1`.
 * That turn comes back too, since a rectangle joined to its next corner is flat but turned 90°. It is
 * `null`, and the warp 1, when none fits better than another: an L joined to itself three corners on
 * has steps that cancel out, and the angle of what rounding leaves is no turn (`TODO/core-191`).
 *
 * @param {readonly Vec2Mm[]} lower
 * @param {readonly Vec2Mm[]} upper The same length as `lower`.
 * @param {number} [shift] Join `lower[i]` to `upper[i + shift]`, wrapping round; 0 or more.
 * @returns {{ warp: number, turnRad: number | null }}
 */
function wallWarp(lower, upper, shift = 0) {
  const count = lower.length
  /** @type {[number, number][]} */
  const steps = []
  let dot = 0
  let cross = 0
  let weight = 0
  for (let index = 0; index < count; index += 1) {
    const from = lower[index]
    const to = lower[(index + 1) % count]
    const above = upper[(index + shift) % count]
    const aboveNext = upper[(index + shift + 1) % count]
    const ax = to[0] - from[0]
    const ay = to[1] - from[1]
    const bx = aboveNext[0] - above[0]
    const by = aboveNext[1] - above[1]
    const along = ax * bx + ay * by
    const across = ax * by - ay * bx
    steps.push([along, across])
    dot += along
    cross += across
    weight += Math.hypot(ax, ay) * Math.hypot(bx, by)
  }
  const fit = Math.hypot(dot, cross)
  if (fit <= weight * NO_FIT_RATIO) return { warp: 1, turnRad: null }
  const cos = dot / fit
  const sin = cross / fit
  const warp = steps.reduce((sum, [along, across]) => sum + Math.abs(across * cos - along * sin), 0) / weight
  return { warp, turnRad: Math.atan2(sin, cos) }
}

/**
 * How many vertices further on `upper` should start so that its points, taken in order, lie
 * nearest to `lower`'s once both are centred. `0` keeps the start {@link matchingStart} found,
 * and so does any answer that would undo a real twist: another corner is taken only when the
 * outline is hardly turned from there. So does one where either start has no turn to go by.
 *
 * @param {readonly Vec2Mm[]} lower
 * @param {readonly Vec2Mm[]} upper The same length as `lower`.
 * @returns {number}
 */
function lineUpShift(lower, upper) {
  const count = lower.length
  let cx = 0
  let cy = 0
  for (const point of lower) {
    cx += point[0] / count
    cy += point[1] / count
  }
  // With `lower` centred, where `upper` is centred and how big it is cancel out: the nearest
  // start is the one with the largest sum of dot products.
  let best = 0
  let bestSum = -Infinity
  for (let shift = 0; shift < count; shift += 1) {
    let sum = 0
    for (let index = 0; index < count; index += 1) {
      const above = upper[(index + shift) % count]
      sum += (lower[index][0] - cx) * above[0] + (lower[index][1] - cy) * above[1]
    }
    if (shift === 0 || sum > bestSum + Math.abs(bestSum) * 1e-6) {
      best = shift
      bestSum = sum
    }
  }
  if (best === 0) return 0
  const { turnRad } = wallWarp(lower, upper, best)
  const { turnRad: startTurnRad } = wallWarp(lower, upper)
  if (turnRad === null || startTurnRad === null) return 0
  const otherCorner = Math.cos(turnRad - startTurnRad) < Math.cos(OTHER_CORNER_RAD)
  return otherCorner && Math.abs(turnRad) > UNTURNED_RAD ? 0 : best
}

/**
 * How two neighbouring rings are joined.
 *
 * @typedef {object} Joint
 * @property {number | null} shift How many vertices further on the upper ring should start to be
 *   joined vertex by vertex, or `null` to join by distance.
 * @property {boolean} matched Whether corner meets corner. By distance it can too, when the
 *   proportions agree.
 */

/**
 * Whether two neighbouring rings should be joined vertex by vertex, in order, rather than by
 * distance round the outline (see the note above), and from which vertex of the upper one.
 *
 * @param {readonly Vec2Mm[]} lower
 * @param {readonly Vec2Mm[]} upper Started at the vertex corresponding to `lower`'s first.
 * @returns {Joint}
 */
function jointBetween(lower, upper) {
  const count = lower.length
  if (upper.length !== count) return { shift: null, matched: false }
  const lowerFractions = vertexFractions(lower)
  const upperFractions = vertexFractions(upper)
  const stations = sharedStations([lowerFractions, upperFractions])
  // Already vertex to vertex: distance and order agree, so leave the rings exactly as they are.
  if (stations.length === count) return { shift: null, matched: true }
  /** @param {readonly Vec2Mm[]} ring @param {readonly number[]} fractions @param {number} which */
  const at = (ring, fractions, which) =>
    stations.map(({ fraction, vertexOf }) =>
      vertexOf[which] >= 0 ? ring[vertexOf[which]] : pointAtFraction(ring, fractions, fraction)
    )
  const byDistance = wallWarp(at(lower, lowerFractions, 0), at(upper, upperFractions, 1)).warp
  if (byDistance <= FLAT_WARP) return { shift: null, matched: true }
  const shift = lineUpShift(lower, upper)
  const ratio = isPolygon(lower) && isPolygon(upper) ? IN_ORDER_WARP_RATIO_CORNERS : IN_ORDER_WARP_RATIO
  const inOrder = wallWarp(lower, upper, shift).warp <= ratio * byDistance
  return { shift: inOrder ? shift : null, matched: inOrder }
}

// --- points on a straight side (TODO/core-172) -------------------------------
//
// A point in the middle of a straight side is not a corner, but it is counted as one above, so a
// rectangle drawn with 5 points was joined to one of 4 by distance and lost its edges. Such points
// are found first, the outlines are matched on what is left, and each point then goes the same
// share of the way along the matching side of every other ring. All of them stay in the outline.
//
// A point is on a side when it lies within a thousandth of the side's length from the straight
// line between the side's ends. A share of the *side* because neither an absolute distance nor an
// angle will do: the first changes with the drawing's scale, and a point 0.01 mm off line turns
// the outline by 0.1° in the middle of a side and by 45° just beside its end. The narrowest corner
// of the finest circle ({@link MAX_LOFT_POINTS} points) stands six times farther out.
//
// Smooth outlines are left whole. An airfoil's underside or a flat ellipse can pass that test
// point after point, and there the points are samples of a curve, which distance matches better.
// So the points are only looked past when what is left is a polygon by {@link isPolygon}'s rule:
// fewer than {@link MIN_CURVE_POINTS} corners, or real ones all round.
//
// Rounded corners make an outline a curve by that rule, so a point in the middle of a rounded
// rectangle's side still pinched the Loft: 4559 mm³ instead of 4754 from 60 × 20 to 20 × 20 mm, 6 mm
// tall (TODO/core-181). No outline says by itself which it is, because a slot and a flat-bottomed
// section look alike. Two of them do: what is left of both must be as many steps that run the same way
// all round ({@link sidesRunAlike}). That holds for sides and arcs of any lengths and radii, and
// for two sections only when they are one shape at two sizes, which distance matches as well.

/**
 * Per vertex of a ring, whether it is a point on a straight side instead of a corner.
 *
 * @typedef {readonly boolean[]} SideFlags
 */

/** How far off its side's straight line a point may be, as a share of the side's length. */
const STRAIGHT_SIDE_RATIO = 1e-3
/**
 * Beside an arc, also how far off it may be as a share of the way to the side's nearer end. The
 * first chord of a fine arc stands within a thousandth of a long side, but at 0.7° or more to it
 * ({@link MAX_LOFT_POINTS} points to the circle); this is 0.3°.
 */
const BESIDE_ARC_RATIO = 5e-3
/**
 * Two outlines' steps run the same way at up to this {@link wallWarp}. Exact arcs give 0, and ones
 * 10 mm across or more typed to 0.01 mm less than this.
 */
const ALIKE_WARP = 1e-3

/**
 * Which vertices only lie along a straight side. All `false` for an outline that is a curve, and
 * for one that would be left with fewer than three corners.
 *
 * @param {readonly Vec2Mm[]} ring Without zero-length edges, in either winding.
 * @returns {boolean[]}
 */
export function onStraightSide(ring) {
  const flags = inLine(ring, Infinity)
  return isPolygon(ring.filter((_, vertex) => !flags[vertex])) ? flags : ring.map(() => false)
}

/**
 * Which vertices lie in line with their side, be the outline a polygon or a curve. All `false` when
 * fewer than three corners would be left.
 *
 * @param {readonly Vec2Mm[]} ring Without zero-length edges, in either winding.
 * @param {number} nearEndRatio How far off the line a point may be, as a share of the way to the
 *   nearer end of the side; on top of {@link STRAIGHT_SIDE_RATIO}.
 * @returns {boolean[]}
 */
function inLine(ring, nearEndRatio) {
  const count = ring.length
  const none = ring.map(() => false)
  const flags = [...none]
  /** The nearest vertex still held to be a corner. @param {number} from @param {1 | -1} step */
  const corner = (from, step) => {
    let index = from
    do index = (index + step + count) % count
    while (flags[index])
    return index
  }
  /**
   * How far off the line the points of the side that would run through `index` lie, as a share of
   * its length. Infinity when `index` really turns, or when the side would run back on itself.
   *
   * @param {number} index
   */
  const offSide = (index) => {
    const start = corner(index, -1)
    const end = corner(index, 1)
    if (turnRadAt(ring[start], ring[index], ring[end]) >= CORNER_TURN_RAD) return Infinity
    const dx = ring[end][0] - ring[start][0]
    const dy = ring[end][1] - ring[start][1]
    const lengthSq = dx * dx + dy * dy
    let worst = 0
    let reached = 0
    for (let at = (start + 1) % count; at !== end; at = (at + 1) % count) {
      const x = ring[at][0] - ring[start][0]
      const y = ring[at][1] - ring[start][1]
      const along = (x * dx + y * dy) / lengthSq
      if (!(along > reached && along < 1)) return Infinity
      reached = along
      const off = Math.abs(x * dy - y * dx) / lengthSq
      if (off > nearEndRatio * Math.min(along, 1 - along)) return Infinity
      worst = Math.max(worst, off)
    }
    return worst
  }
  // The straightest point first, so the answer does not depend on where the list starts.
  let corners = count
  const offs = ring.map((_, index) => offSide(index))
  for (;;) {
    let straightest = -1
    let least = STRAIGHT_SIDE_RATIO
    for (let index = 0; index < count; index += 1) {
      if (offs[index] < least) {
        least = offs[index]
        straightest = index
      }
    }
    if (straightest < 0) return flags
    if (corners === 3) return none
    flags[straightest] = true
    corners -= 1
    // Only the corners at the two ends of its side now have another side running through them.
    offs[straightest] = Infinity
    for (const step of /** @type {const} */ ([-1, 1])) {
      const end = corner(straightest, step)
      offs[end] = offSide(end)
    }
  }
}

/**
 * Whether two outlines are made of as many steps, each running the same way as the other's from some
 * first vertex on, once a turn of the whole outline is taken out: rounded rectangles of any
 * proportions and radii, with as many chords to a corner.
 *
 * @param {readonly Vec2Mm[]} lower
 * @param {readonly Vec2Mm[]} upper
 * @returns {boolean}
 */
function sidesRunAlike(lower, upper) {
  return lower.length === upper.length && upper.some((_, shift) => wallWarp(lower, upper, shift).warp <= ALIKE_WARP)
}

/**
 * How one ring's own fractions of the way round line up with the scale all the rings share:
 * `own[i]` sits at `shared[i]`, evenly in between. Both start at 0, ascend, and end at 1 without
 * listing it. `null` where they are the same thing, which is every ring joined by distance.
 *
 * @typedef {{ own: readonly number[], shared: readonly number[] } | null} RingScale
 */

/**
 * @param {readonly number[]} from Ascending knots from 0; 1 is implied at the end.
 * @param {readonly number[]} to Where each knot goes.
 * @param {number} value In `[0, 1)`.
 * @returns {number}
 */
function carry(from, to, value) {
  let edge = from.length - 1
  while (from[edge] > value) edge -= 1
  const fromEnd = edge + 1 < from.length ? from[edge + 1] : 1
  const toEnd = edge + 1 < to.length ? to[edge + 1] : 1
  return to[edge] + ((value - from[edge]) / (fromEnd - from[edge])) * (toEnd - to[edge])
}

/**
 * Where each of a ring's vertices sits on the shared scale. A vertex within
 * {@link SHARED_STATION_EPS} of a knot lands on it: the scale can stretch a side, which would
 * otherwise pull apart two vertices that distance counts as one station. A point on a straight side
 * never does, since those knots are corners.
 *
 * @param {RingScale} scale
 * @param {readonly number[]} fractions {@link vertexFractions} of the ring.
 * @param {SideFlags} sideFlags
 * @param {RingScale} [corners] The knots to land on, where some of the scale's are not corners.
 * @returns {number[]}
 */
function toShared(scale, fractions, sideFlags, corners = scale) {
  if (scale === null || corners === null) return [...fractions]
  let used = -1
  return fractions.map((fraction, vertex) => {
    if (sideFlags[vertex]) return carry(scale.own, scale.shared, fraction)
    const knot = corners.own.findIndex((own, index) => index > used && Math.abs(own - fraction) < SHARED_STATION_EPS)
    if (knot < 0) return carry(scale.own, scale.shared, fraction)
    used = knot
    return corners.shared[knot]
  })
}

// --- Twist (TODO/core-173) ---------------------------------------------------
//
// Matching sees shapes, not angles, so once a twist brought the next corner nearer than an
// outline's own, the solid jumped to it: past 64.65° for a 20 × 10 mm rectangle under a 16 × 6 mm
// one, 45° for a square. But the typed Twist is known. So corners are matched on the outlines
// **before** their twist, and the points they are built from turn afterwards.
//
// Only what lies between two slices counts, so 270° is joined as −90° is, and equal twists on every
// slice turn the whole solid. A turn *drawn* into an outline is not known, and is matched as ever.
//
// Two cases are matched as they stand, twist and all, exactly as before:
//
// - **Round outlines.** A turned circle is the same circle, and holding its points to their
//   twist would only pinch the walls.
// - **Walls that would cross.** Ruled walls narrow as the turn grows and run through each other
//   at a turn that depends on the outlines, mostly past 130° (see `loftWalls.js`). Only the pair
//   they lie between goes back.

/** The fewest points a Circle is ever drawn with: the draft resolution's smallest. */
const MIN_ROUND_POINTS = 12
/** How far a round outline's radii and sides may differ, as a share of its radius. */
const ROUND_RATIO = 1e-3

/**
 * Whether a ring is a circle: many points, evenly spaced and all as far from the centre.
 *
 * @param {readonly Vec2Mm[]} ring
 * @returns {boolean}
 */
function isRound(ring) {
  return ring.length >= MIN_ROUND_POINTS && isRegular(ring)
}

/**
 * Whether a ring's points are evenly spaced and all as far from the centre.
 *
 * @param {readonly Vec2Mm[]} ring
 * @returns {boolean}
 */
function isRegular(ring) {
  let cx = 0
  let cy = 0
  for (const point of ring) {
    cx += point[0] / ring.length
    cy += point[1] / ring.length
  }
  const radius = Math.hypot(ring[0][0] - cx, ring[0][1] - cy)
  const side = 2 * radius * Math.sin(Math.PI / ring.length)
  return ring.every((point, index) => {
    const next = ring[(index + 1) % ring.length]
    return (
      Math.abs(Math.hypot(point[0] - cx, point[1] - cy) - radius) <= ROUND_RATIO * radius &&
      Math.abs(Math.hypot(next[0] - point[0], next[1] - point[1]) - side) <= ROUND_RATIO * radius
    )
  })
}

/**
 * One slice's outline, clean and counter-clockwise, as it is built and as it was before its Twist,
 * vertex for vertex. The two are the same list when it has none.
 *
 * @typedef {object} TwistedRing
 * @property {Vec2Mm[]} built
 * @property {Vec2Mm[]} untwisted
 */

/**
 * @param {LoftOutline} outline
 * @returns {TwistedRing}
 */
function twistedRing({ pointsMm, untwistedMm }) {
  const built = cleanRing(normalizeCcw(pointsMm))
  if (untwistedMm === undefined) return { built, untwisted: built }
  const untwisted = cleanRing(normalizeCcw(untwistedMm))
  // A turn keeps lengths, so both lists drop the same vertices; rounding could part them only on
  // an edge of a millionth of a micrometre, and then the twist is left out of the matching.
  return { built, untwisted: untwisted.length === built.length ? untwisted : built }
}

/**
 * Every ring started at its corresponding vertex, and where its vertices sit on the shared scale.
 *
 * @typedef {object} LoftPlan
 * @property {Vec2Mm[][]} started
 * @property {SideFlags[]} sideFlags Per started ring; empty lists when every vertex is a corner.
 * @property {readonly boolean[]} counted {@link planLoftFrom}'s.
 * @property {RingScale[]} scales
 * @property {{ fraction: number, vertexOf: number[] }[]} stations
 * @property {Joint[]} joints One per neighbouring pair, from the bottom.
 * @property {TwistedRing[]} turned Each ring from its start, as built and before its twist.
 */

/**
 * Which vertex of a pair's upper ring corresponds to one of its lower ring, and how far apart the two
 * shapes then lie ({@link shapesApart}). `null` for a lower vertex the pair looks past.
 *
 * @typedef {(pair: number, lowerVertex: number) => { start: number, off: number } | null} StartMatcher
 */

/** @template T @param {readonly T[]} perVertex @param {SideFlags} flags @returns {T[]} */
const atCorners = (perVertex, flags) => perVertex.filter((_, vertex) => !flags[vertex])

/**
 * The start matching of every neighbouring pair of rings, on the vertices it counts, each worked out once:
 * the starts tried for the bottom ring mostly meet the same corners again higher up.
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {readonly boolean[]} asTheyStand {@link planLoftFrom}'s.
 * @param {readonly SideFlags[]} flagsByRing {@link planLoftFrom}'s.
 * @param {readonly boolean[]} counted {@link planLoftFrom}'s.
 * @returns {StartMatcher}
 */
function startMatcher(rings, asTheyStand, flagsByRing, counted) {
  /** @template T @param {(key: number) => T} make @returns {(key: number) => T} */
  const once = (make) => {
    /** @type {T[]} */
    const made = []
    return (key) => (made[key] ??= make(key))
  }
  /** @param {'built' | 'untwisted'} view @param {boolean} all Count the points on straight sides too. */
  const shapes = (view, all) =>
    once((level) => {
      const ring = rings[level][view]
      const flags = all ? [] : (flagsByRing[level] ?? [])
      const corners = atCorners(ring, flags)
      return { vertices: atCorners([...ring.keys()], flags), corners, signatureFrom: once((start) => shapeSignature(corners, start)) }
    })
  const views = [false, true].map((all) => ({ built: shapes('built', all), untwisted: shapes('untwisted', all) }))
  const pairs = asTheyStand.map((stands, pair) => {
    const shape = views[counted[pair] ? 1 : 0][stands ? 'built' : 'untwisted']
    return once((lowerVertex) => {
      const lower = shape(pair)
      const corner = lower.vertices.indexOf(lowerVertex)
      if (corner < 0) return null
      const target = lower.signatureFrom(corner)
      const { vertices, corners, signatureFrom } = shape(pair + 1)
      const start = matchingStart(target, corners, signatureFrom)
      return { start: vertices[start], off: shapesApart(signatureFrom(start), target) }
    })
  })
  return (pair, lowerVertex) => pairs[pair](lowerVertex)
}

/**
 * Start and join the rings, matching each pair on its corners only, the vertices not flagged, unless it
 * is counted.
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {readonly boolean[]} asTheyStand Per neighbouring pair, from the bottom: match them with
 *   their twist on, instead of before it.
 * @param {readonly SideFlags[]} flagsByRing {@link onStraightSide} of each; empty, every vertex is
 *   a corner.
 * @param {readonly boolean[]} counted Per neighbouring pair: match it on every vertex, flagged or not.
 * @param {number} bottomVertex Which of its vertices the bottom ring starts at: a corner of its pair.
 * @param {StartMatcher | readonly Joint[]} match Of the same rings; or how each pair is joined, when
 *   every ring is already listed from its corresponding corner: nothing is matched then.
 * @returns {LoftPlan | null} `null` when a ring would start at a point that the pair above looks past.
 *   Only a counted pair can lead there.
 */
function planLoftFrom(rings, asTheyStand, flagsByRing, counted, bottomVertex, match) {
  /** @type {Vec2Mm[][]} */
  const started = []
  /** @type {SideFlags[]} */
  const sideFlags = []
  /** @type {Joint[]} */
  const joints = []
  // Each ring's vertices on the shared scale. By distance that is their fraction of the way
  // round; a ring joined in order takes the positions of the ring below, corner for corner. A
  // ring above that keeps the scale of the one it stands on, so its own joint is still exactly
  // by distance, whatever happened further down.
  /** @type {RingScale[]} */
  const scales = []
  /** @type {number[][]} */
  const positions = []
  /** @template T @param {readonly T[]} list @param {number} first */
  const from = (list, first) => [...list.slice(first), ...list.slice(0, first)]
  /** @type {TwistedRing[]} */
  const turned = []
  /** Which of its vertices the ring starts at. */
  let first = bottomVertex
  for (const [level, ring] of rings.entries()) {
    const flags = flagsByRing[level] ?? []
    const pair = level - 1
    // What the pair below this ring looks past, on this ring and on the one under it.
    const passed = counted[pair] ? [] : flags
    const passedUnder = counted[pair] ? [] : (sideFlags[pair] ?? [])
    /** @type {Joint | null} */
    let joint = null
    if (level > 0) {
      if (typeof match === 'function') {
        const matched = match(pair, first)
        if (matched === null) return null
        const view = asTheyStand[pair] ? 'built' : 'untwisted'
        const vertices = atCorners([...ring[view].keys()], passed)
        const corners = from(vertices, vertices.indexOf(matched.start))
        joint = jointBetween(atCorners(turned[pair][view], passedUnder), corners.map((vertex) => ring[view][vertex]))
        first = corners[joint.shift ?? 0]
      } else {
        joint = match[pair]
        first = 0
      }
      joints.push(joint)
    }
    turned.push({ built: from(ring.built, first), untwisted: from(ring.untwisted, first) })
    started.push(turned[level].built)
    sideFlags.push(from(flags, first))
    const fractions = vertexFractions(started[level])
    const passedHere = counted[pair] ? [] : sideFlags[level]
    if (joint === null) {
      scales.push(null)
      positions.push(fractions)
      continue
    }
    const inOrder = joint.shift !== null
    // The vertices this pair joins, on the scale of the upper ring and on the shared one.
    const corners = {
      own: inOrder ? atCorners(fractions, passedHere) : atCorners(vertexFractions(started[pair]), passedUnder),
      shared: atCorners(positions[pair], passedUnder),
    }
    const uneven = counted.includes(true)
    if (!inOrder) scales.push(scales[pair])
    else scales.push(uneven ? withKnotsBelow(scales[pair], positions[pair], corners) : corners)
    positions.push(toShared(scales[level], fractions, passedHere, uneven ? corners : undefined))
  }
  const stations = sharedStations(positions, besideCorners(positions, sideFlags, counted))
  return { started, sideFlags, counted, scales, stations, joints, turned }
}

/**
 * The scale of a ring joined in order, bent wherever the scale of the ring below is. A counted pair can
 * put a point on a side elsewhere than its share of the way along; so the pairs above still join each
 * point of a side to the same share of the other.
 *
 * @param {RingScale} below
 * @param {readonly number[]} positionsBelow The vertices of the ring below, on the shared scale.
 * @param {{ own: readonly number[], shared: readonly number[] }} atJoined The two rings' joined vertices only.
 * @returns {RingScale}
 */
function withKnotsBelow(below, positionsBelow, { own, shared }) {
  /** @param {number} at On the shared scale. @returns {number} On the ring below's own. */
  const under = (at) => (below === null ? at : carry(below.shared, below.own, at))
  const knots = [...new Set([...(below?.shared ?? []), ...positionsBelow])].sort((a, b) => a - b)
  const joined = shared.map(under)
  return { own: knots.map((at) => carry(joined, own, under(at))), shared: knots }
}

/**
 * The flags again, without those of the points on a straight side that a counted pair joins to a
 * corner: they share its station.
 *
 * @param {readonly number[][]} positions Per ring, its vertices on the shared scale.
 * @param {SideFlags[]} sideFlags Per ring.
 * @param {readonly boolean[]} counted {@link planLoftFrom}'s.
 * @returns {SideFlags[]} `sideFlags` itself when no pair is counted.
 */
function besideCorners(positions, sideFlags, counted) {
  if (!counted.includes(true)) return sideFlags
  const flags = sideFlags.map((along) => [...along])
  /** @param {number} from @param {number} to */
  const hand = (from, to) => {
    const corners = atCorners(positions[from], flags[from])
    flags[to] = flags[to].map((along, vertex) => along && !corners.some((corner) => Math.abs(corner - positions[to][vertex]) < SHARED_STATION_EPS))
  }
  // Up, then down, so that it carries through several counted pairs in a row.
  counted.forEach((all, pair) => all && hand(pair, pair + 1))
  for (let pair = counted.length - 1; pair >= 0; pair -= 1) if (counted[pair]) hand(pair + 1, pair)
  return flags
}

/**
 * The points of one ring at the shared stations.
 *
 * @param {readonly Vec2Mm[]} ring From its start.
 * @param {readonly number[]} ringFractions {@link vertexFractions} of it.
 * @param {RingScale} scale
 * @param {number} fraction On the shared scale.
 * @param {number} vertex The ring's own vertex there, or `-1`.
 * @returns {Vec2Mm}
 */
function pointAtStation(ring, ringFractions, scale, fraction, vertex) {
  if (vertex >= 0) return [ring[vertex][0], ring[vertex][1]]
  return pointAtFraction(ring, ringFractions, scale === null ? fraction % 1 : carry(scale.shared, scale.own, fraction % 1))
}

/**
 * The mean round a ring of the product of two offsets, from their values at its points: how far
 * they agree in direction, and how far one is turned from the other. Exact, because both change
 * evenly along each step.
 *
 * @param {readonly Vec2Mm[]} one
 * @param {readonly Vec2Mm[]} other
 * @param {readonly number[]} shares Per point, the share of the way round to the next one.
 * @returns {{ dot: number, cross: number }}
 */
function meanProduct(one, other, shares) {
  let dot = 0
  let cross = 0
  shares.forEach((share, index) => {
    const next = (index + 1) % shares.length
    const [ax, ay] = one[index]
    const [bx, by] = one[next]
    const [px, py] = other[index]
    const [qx, qy] = other[next]
    // ∫ (a + (b − a)t)·(p + (q − p)t) dt over 0…1 is (a·(2p + q) + b·(p + 2q)) / 6.
    dot += (share * (ax * (2 * px + qx) + ay * (2 * py + qy) + bx * (px + 2 * qx) + by * (py + 2 * qy))) / 6
    cross += (share * (ax * (2 * py + qy) - ay * (2 * px + qx) + bx * (py + 2 * qy) - by * (px + 2 * qx))) / 6
  })
  return { dot, cross }
}

/**
 * One ring of a plan at every station, as built or as it was before its twist.
 *
 * @param {LoftPlan} plan
 * @param {number} level Which ring, from the bottom.
 * @param {'built' | 'untwisted'} view
 * @returns {Vec2Mm[]}
 */
function ringAtStations({ turned, scales, stations }, level, view) {
  const fractions = vertexFractions(turned[level].built)
  return stations.map(({ fraction, vertexOf }) =>
    pointAtStation(turned[level][view], fractions, scales[level], fraction, vertexOf[level])
  )
}

/**
 * Whether any walls of a plan would cross. A Twist is left out, as it is when corners are matched, so
 * that no start is chosen for the sake of one; {@link loftRings} looks at the twisted walls. With more
 * stations than {@link MAX_LOFT_POINTS} the rings are not built from them, so there is nothing to see.
 *
 * @param {LoftPlan} plan
 * @param {readonly boolean[]} asTheyStand {@link planLoftFrom}'s.
 * @returns {boolean}
 */
function planCrosses(plan, asTheyStand) {
  if (plan.stations.length > MAX_LOFT_POINTS) return false
  return asTheyStand.some((stands, index) => {
    const view = stands ? 'built' : 'untwisted'
    return wallsCross(ringAtStations(plan, index, view), ringAtStations(plan, index + 1, view))
  })
}

/**
 * How far the walls carry the outline sideways from each ring to the next: the mean square distance
 * between joined points once both rings are centred and brought to one size, added up over the
 * pairs. `0` when every ring is the same shape, joined to itself.
 *
 * Between rings joined corner to corner, a turn of the whole outline counts only
 * {@link DRAWN_TURN_SHARE}: the corners say which goes with which, so it was drawn. By distance
 * nothing says so, and a turn counts like any other travel. A slice's Twist never does, unless the
 * pair is matched as it stands.
 *
 * @param {LoftPlan} plan
 * @param {readonly boolean[]} asTheyStand {@link planLoftFrom}'s.
 * @returns {number}
 */
function wallTravel(plan, asTheyStand) {
  /** @param {number} level @param {'built' | 'untwisted'} view */
  const centred = (level, view) => {
    const [cx, cy] = centroidMm(plan.turned[level][view])
    const offsets = ringAtStations(plan, level, view).map(([x, y]) => /** @type {Vec2Mm} */ ([x - cx, y - cy]))
    const from = vertexFractions(offsets)
    return { offsets, shares: from.map((start, index) => (index + 1 < from.length ? from[index + 1] : 1) - start) }
  }
  return plan.joints.reduce((total, { matched }, index) => {
    const view = asTheyStand[index] ? 'built' : 'untwisted'
    const lower = centred(index, view)
    const upper = centred(index + 1, view)
    const shares = lower.shares.map((share, at) => (share + upper.shares[at]) / 2)
    const { dot, cross } = meanProduct(lower.offsets, upper.offsets, shares)
    const sizes = meanProduct(lower.offsets, lower.offsets, shares).dot * meanProduct(upper.offsets, upper.offsets, shares).dot
    const agree = matched ? dot + (1 - DRAWN_TURN_SHARE) * (Math.hypot(dot, cross) - dot) : dot
    return total + 2 - (2 * agree) / Math.sqrt(sizes)
  }, 0)
}

/**
 * Start and join the rings from the one of {@link startCandidates} whose walls travel least. One whose
 * walls cross is passed over while there is another whose walls do not (`TODO/core-191`): more starts to
 * choose from must not pinch a Loft that was sound.
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {readonly boolean[]} asTheyStand {@link planLoftFrom}'s.
 * @param {boolean} ranked Whether to rank the starts of an outline that could start anywhere, or to keep
 *   to its farthest +X and −X ends.
 * @param {readonly SideFlags[]} [flagsByRing] {@link planLoftFrom}'s.
 * @param {readonly boolean[]} [counted] {@link planLoftFrom}'s.
 * @returns {LoftPlan | null} `null` when {@link planLoftFrom} has none from any start.
 */
function planLoft(rings, asTheyStand, ranked, flagsByRing = [], counted = []) {
  // The bottom ring starts by the same rule as the pair it belongs to.
  const bottom = rings[0][asTheyStand[0] ? 'built' : 'untwisted']
  const vertices = atCorners([...bottom.keys()], counted[0] ? [] : (flagsByRing[0] ?? []))
  const corners = vertices.map((vertex) => bottom[vertex])
  const match = startMatcher(rings, asTheyStand, flagsByRing, counted)
  /** How far apart the pairs lie in all, each matched from where the one below it was. @param {number} corner */
  const mismatch = (corner) => {
    let total = 0
    let at = vertices[corner]
    for (let pair = 0; pair < asTheyStand.length; pair += 1) {
      const matched = match(pair, at)
      if (matched === null) return Number.MAX_VALUE
      total += matched.off
      at = matched.start
    }
    return total
  }
  const best = () =>
    bestMatched(
      corners.map((_, corner) => mismatch(corner)),
      Math.max(MIN_RANKED_STARTS, Math.floor(RANKED_PAIR_PLANS / asTheyStand.length)),
    )
  /** @type {LoftPlan | null} */
  let usual = null
  const groups = startCandidates(corners, ranked ? best : null)
  for (const group of groups) {
    /** @type {{ plan: LoftPlan, travel: number }[]} */
    let tried = []
    for (const corner of group) {
      const plan = planLoftFrom(rings, asTheyStand, flagsByRing, counted, vertices[corner], match)
      if (plan === null) continue
      const travel = wallTravel(plan, asTheyStand)
      tried.push({ plan, travel })
      // The same shape all the way up: nothing can beat it, and it saves matching a circle twice.
      if (travel <= NO_TRAVEL) break
    }
    while (tried.length > 0) {
      // The first that no other beats by more than a tie.
      const { plan } = tried.reduce((best, other) => (other.travel < best.travel * (1 - START_TIE_RATIO) ? other : best))
      const only = usual === null && tried.length === 1 && group === groups[groups.length - 1]
      if (only || !planCrosses(plan, asTheyStand)) return plan
      usual ??= plan
      tried = tried.filter((other) => other.plan !== plan)
    }
  }
  return usual
}

/**
 * Per neighbouring pair of a plan with every vertex counted, whether it already joins corner to
 * corner. {@link Joint}'s `matched` cannot tell a corner from a point on a straight side: one of each
 * can keep the walls flat enough to pass. So where both outlines have the same number of corners,
 * every corner must sit at a station with one of the other's (`TODO/core-180`). Where the numbers
 * differ some corner has to join a point on a side, and the drawn order says which.
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {LoftPlan} plan
 * @param {readonly SideFlags[]} flagsByRing {@link onStraightSide} of each ring.
 * @returns {boolean[]}
 */
function cornersMeet(rings, plan, flagsByRing) {
  const cornerAt = rings.map(({ built }, level) => {
    const flags = flagsByRing[level]
    const first = built.indexOf(plan.started[level][0])
    return plan.stations.map(({ vertexOf }) => vertexOf[level] >= 0 && !flags[(vertexOf[level] + first) % flags.length])
  })
  const corners = flagsByRing.map((flags) => flags.filter((along) => !along).length)
  return plan.joints.map(
    ({ matched }, index) =>
      matched && (corners[index] !== corners[index + 1] || cornerAt[index].every((corner, at) => corner === cornerAt[index + 1][at]))
  )
}

/**
 * The points to look past, with those on the straight sides of rounded outlines added wherever such
 * an outline has a neighbour whose sides and arcs run the same way ({@link sidesRunAlike}).
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {readonly boolean[]} asTheyStand {@link planLoft}'s. A pair whose walls would cross keeps
 *   its points.
 * @param {readonly SideFlags[]} flagsByRing {@link onStraightSide} of each ring.
 * @returns {readonly SideFlags[]} `flagsByRing` itself when there are none.
 */
function withRoundedSides(rings, asTheyStand, flagsByRing) {
  const found = rings.map(({ untwisted }, level) =>
    flagsByRing[level].includes(true) || isPolygon(untwisted) ? flagsByRing[level] : inLine(untwisted, BESIDE_ARC_RATIO)
  )
  const more = found.map((flags, level) => flags !== flagsByRing[level] && flags.includes(true))
  if (!more.includes(true)) return flagsByRing
  const corners = rings.map(({ untwisted }, level) => untwisted.filter((_, vertex) => !found[level][vertex]))
  const alike = asTheyStand.map(
    (stands, index) => !stands && (more[index] || more[index + 1]) && sidesRunAlike(corners[index], corners[index + 1])
  )
  if (!alike.includes(true)) return flagsByRing
  return found.map((flags, level) => (alike[level - 1] || alike[level] ? flags : flagsByRing[level]))
}

// --- symmetric in the same direction (TODO/core-192) --------------------------
//
// Joined by distance, rings line up exactly only at their starts, and a start is a vertex. Where two
// outlines are each their own mirror image, the walls are too only if the outlines line up **on** the
// line of symmetry, and a rectangle has no vertex there. Started at a corner instead, a hexagon of
// 6 mm radius under a 10 × 20 mm rectangle, 6 mm up, came out leaning at 729 mm³, and the same two
// the other way up at 871.
//
// So once the plan is chosen, a pair joined by distance is lined up again where the line crosses
// each outline. The rest of the way round needs nothing: a mirrored outline has as far to go on
// either side. Corners already joined to corners stay as they are, which also keeps an outline
// *drawn* turned over its like (a square under a diamond) a turned one. Nothing changes unless every
// outline of the Loft is symmetric in the same direction.
//
// Only the direction counts, never where the lines lie: each outline is lined up on the one through its
// own centre. A slice's offset only leans the walls, so moving one must not change which points they
// join. A Twist turns an outline about the sketch's origin, not its own centre, so it moves the centre as
// well, and only the turn is taken out, for each pair as it was when the pair was matched.

/**
 * How far from its mirror image a point may lie, as a share of the outline's reach. Rounding only:
 * an outline that is nearly even is joined as any other.
 */
const MIRROR_RATIO = 1e-6

/**
 * An outline about its centre, for finding lines of symmetry.
 *
 * @typedef {object} CentredRing
 * @property {Vec2Mm[]} offsets The outline's points from its centre.
 * @property {number} reach How far the farthest one lies.
 * @property {boolean} round Whether it is a circle: even about every line through its centre, near enough.
 */

/**
 * @param {readonly Vec2Mm[]} ring
 * @returns {CentredRing}
 */
function centredRing(ring) {
  const [cx, cy] = centroidMm(ring)
  const offsets = ring.map(([x, y]) => /** @type {Vec2Mm} */ ([x - cx, y - cy]))
  return { offsets, reach: Math.max(...offsets.map(([x, y]) => Math.hypot(x, y))), round: isRound(ring) }
}

/**
 * The lines an outline is its own mirror image in, point for point. All pass through its centre.
 *
 * @param {CentredRing} ring
 * @returns {Vec2Mm[]} The unit direction of each.
 */
function mirrorLines({ offsets, reach }) {
  const count = offsets.length
  const limit = MIRROR_RATIO * reach
  /** Where the line would cross: a vertex, or the middle of a side. @param {number} twice */
  const crossing = (twice) => {
    const [ax, ay] = offsets[(twice >> 1) % count]
    const [bx, by] = offsets[((twice + 1) >> 1) % count]
    return /** @type {Vec2Mm} */ ([(ax + bx) / 2, (ay + by) / 2])
  }
  /** @type {Vec2Mm[]} */
  const lines = []
  // A mirror swaps vertex i with vertex `sum − i`, for one sum or another.
  for (let sum = 0; sum < count; sum += 1) {
    const [near, far] = [crossing(sum), crossing(sum + count)].sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    const length = Math.hypot(...far)
    if (length <= limit || Math.abs(near[0] * far[1] - near[1] * far[0]) > 2 * limit * length) continue
    const ux = far[0] / length
    const uy = far[1] / length
    const mirrored = offsets.every(([x, y], index) => {
      const along = 2 * (x * ux + y * uy)
      const [otherX, otherY] = offsets[(sum - index + count) % count]
      return Math.hypot(along * ux - x - otherX, along * uy - y - otherY) <= limit
    })
    if (mirrored) lines.push([ux, uy])
  }
  return lines
}

/**
 * A direction that every outline is symmetric in, each about its own centre, or `null`. Any one will do
 * where there are several: evenly joined about one, the outlines are evenly joined about them all.
 *
 * @param {readonly (readonly Vec2Mm[])[]} rings
 * @returns {Vec2Mm | null}
 */
function sharedMirrorDirection(rings) {
  /** Points along a straight side do not make an outline uneven. @param {readonly Vec2Mm[]} ring */
  const corners = (ring) => {
    const flags = inLine(ring, BESIDE_ARC_RATIO)
    return ring.filter((_, vertex) => !flags[vertex])
  }
  const all = rings.map(centredRing)
  // Circles have no line of their own to offer, and are joined evenly to each other as they are.
  const others = all.filter(({ round }) => !round)
  if (others.length === 0) return null
  /** @type {Vec2Mm[]} */
  let shared = []
  for (const [index, ring] of others.entries()) {
    const found = mirrorLines(ring)
    const lines = found.length > 0 ? found : mirrorLines(centredRing(corners(rings[all.indexOf(ring)])))
    shared = index === 0 ? lines : shared.filter(([ux, uy]) => lines.some(([x, y]) => Math.abs(ux * y - uy * x) <= MIRROR_RATIO))
    if (shared.length === 0) return null
  }
  return shared[0]
}

/**
 * Where a line crosses an outline: at vertex `after`, or `share` of the way from it to the next.
 *
 * @typedef {{ after: number, share: number }} Crossing
 */

/**
 * The two places a line of symmetry crosses an outline, the one farther along the line first.
 *
 * @param {CentredRing} ring
 * @param {Vec2Mm} direction Of the line, through the outline's centre.
 * @returns {Crossing[]} Empty when it crosses anywhere else too.
 */
function lineCrossings({ offsets, reach, round }, [ux, uy]) {
  // The points of a circle lie anywhere, so one all but on the line is taken to be on it.
  const limit = (round ? ROUND_RATIO : MIRROR_RATIO) * reach
  const sides = offsets.map(([x, y]) => {
    const off = ux * y - uy * x
    return Math.abs(off) <= limit ? 0 : off
  })
  /** @type {(Crossing & { along: number })[]} */
  const found = []
  sides.forEach((side, after) => {
    const next = (after + 1) % sides.length
    if (side !== 0 && side * sides[next] >= 0) return
    const share = side === 0 ? 0 : side / (side - sides[next])
    const x = offsets[after][0] + (offsets[next][0] - offsets[after][0]) * share
    const y = offsets[after][1] + (offsets[next][1] - offsets[after][1]) * share
    found.push({ after, share, along: x * ux + y * uy })
  })
  return found.length === 2 ? found.sort((a, b) => b.along - a.along) : []
}

/**
 * How far a ring's Twist turned it.
 *
 * @param {TwistedRing} ring
 * @returns {number} Radians, to within whole turns.
 */
function twistRad({ built, untwisted }) {
  if (built === untwisted) return 0
  // Between the first vertex and the one farthest from it: the longest chord there gives the best angle.
  const [[x, y]] = untwisted
  const away = untwisted.map((point) => Math.hypot(point[0] - x, point[1] - y))
  const far = away.indexOf(Math.max(...away))
  const before = Math.atan2(untwisted[far][1] - y, untwisted[far][0] - x)
  return Math.atan2(built[far][1] - built[0][1], built[far][0] - built[0][0]) - before
}

/**
 * Every ring turned so that each pair lies as it was matched: without its Twist, or, for a pair matched
 * as it stands, with it. Neither one of a plan's two views does for all the pairs beside a circle.
 *
 * @param {readonly TwistedRing[]} rings
 * @param {readonly boolean[]} asTheyStand {@link planLoftFrom}'s.
 * @returns {Vec2Mm[][]}
 */
function asMatched(rings, asTheyStand) {
  let turnRad = 0
  return rings.map((ring, level) => {
    const { built, untwisted } = ring
    if (asTheyStand[level - 1]) turnRad += twistRad(ring) - twistRad(rings[level - 1])
    if (turnRad === 0) return untwisted
    if (turnRad === twistRad(ring)) return built
    const cos = Math.cos(turnRad)
    const sin = Math.sin(turnRad)
    return untwisted.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos])
  })
}

/**
 * The same plan with its pairs that are joined by distance lined up on the outlines' lines of symmetry,
 * or the plan itself where they already are, or where every pair is joined corner to corner. `null` when no
 * direction is common to all of them, when a pair joined corner to corner is not even about it, when it
 * would take more than {@link MAX_LOFT_POINTS} stations, or when the new walls would cross with their Twist on.
 *
 * @param {LoftPlan} plan
 * @param {readonly boolean[]} asTheyStand {@link planLoftFrom}'s.
 * @returns {LoftPlan | null}
 */
function evenedOut(plan, asTheyStand) {
  const { counted, joints, scales, sideFlags, started, turned } = plan
  if (joints.every(({ matched }) => matched)) return plan
  const matchedRings = asMatched(turned, asTheyStand)
  const direction = sharedMirrorDirection(matchedRings)
  if (direction === null) return null

  const crossings = matchedRings.map((ring) => lineCrossings(centredRing(ring), direction))
  if (crossings.some((found) => found.length === 0)) return null
  // Where the plan has them on the scale all its rings share, to see which it joins already.
  const places = crossings.map((found, level) => {
    const fractions = vertexFractions(started[level])
    return found.map(({ after, share }) => {
      const to = after + 1 < fractions.length ? fractions[after + 1] : 1
      const fraction = fractions[after] + (to - fractions[after]) * share
      const scale = scales[level]
      return scale === null ? fraction : carry(scale.own, scale.shared, fraction)
    })
  })
  /** @param {number} one @param {number} other @param {number} within */
  const together = (one, other, within) => {
    const apart = Math.abs(one - other)
    return Math.min(apart, 1 - apart) <= within
  }
  /** Which crossing each ring is to start at. */
  const picked = [0]
  let even = true
  for (const [index, { matched }] of joints.entries()) {
    // Corners a station apart are joined as one, so no closer than that can be asked of a pair of them.
    const within = matched ? SHARED_STATION_EPS : MIRROR_RATIO
    const joined = places[index + 1].findIndex((place) => together(place, places[index][picked[index]], within))
    if (joined < 0 && matched) return null
    if (joined < 0) even = false
    picked.push(joined < 0 ? 0 : joined)
  }
  if (even) return plan

  const starts = crossings.map((found, level) => found[picked[level]])
  /** The ring from its crossing, which is added to it where there is no vertex. @param {readonly Vec2Mm[]} ring @param {Crossing} start */
  const from = (ring, { after, share }) => {
    if (share === 0) return [...ring.slice(after), ...ring.slice(0, after)]
    const [x, y] = ring[after]
    const [nextX, nextY] = ring[(after + 1) % ring.length]
    /** @type {Vec2Mm} */
    const added = [x + (nextX - x) * share, y + (nextY - y) * share]
    return [added, ...ring.slice(after + 1), ...ring.slice(0, after + 1)]
  }
  const rings = turned.map((ring, level) => ({ built: from(ring.built, starts[level]), untwisted: from(ring.untwisted, starts[level]) }))
  // Joined to one another, the crossings count as corners, on a straight side or not.
  const flags = sideFlags.map((along, level) => {
    if (along.length === 0) return along
    const { after, share } = starts[level]
    return [false, ...along.slice(after + 1), ...along.slice(0, share === 0 ? after : after + 1)]
  })
  /** @param {number} pair @param {number} level */
  const cornerCount = (pair, level) => atCorners(rings[level].built, counted[pair] ? [] : flags[level]).length
  if (joints.some(({ shift }, pair) => shift !== null && cornerCount(pair, pair) !== cornerCount(pair, pair + 1))) return null
  const joined = joints.map(({ shift, matched }) => ({ shift: shift === null ? null : 0, matched }))
  const lined = /** @type {LoftPlan} */ (planLoftFrom(rings, asTheyStand, flags, counted, 0, joined))
  // No outline has a vertex on the line there: the crossings have served.
  const stations = starts.every(({ share }) => share > 0) ? lined.stations.slice(1) : lined.stations
  if (stations.length > MAX_LOFT_POINTS) return null
  // The rings are still listed from the vertex they were.
  const usual = lined.started[0].indexOf(started[0][0])
  const first = stations.findIndex(({ vertexOf }) => vertexOf[0] === usual)
  const listed = {
    ...lined,
    stations: [...stations.slice(first), ...stations.slice(0, first).map(({ fraction, vertexOf }) => ({ fraction: fraction + 1, vertexOf }))],
  }
  // Leaning walls can follow a Twist a little farther one way than even ones do, so here it counts:
  // a Loft whose Twist was followed keeps the walls that follow it.
  return planCrosses(listed, asTheyStand.map(() => true)) ? null : listed
}

/**
 * The plan matched on corners alone when that joins a pair corner to corner which counting every
 * vertex does not, and otherwise exactly the plan with every vertex counted. In the first, a pair that
 * only every vertex joins corner to corner is still matched on all of them, so no pair decides for
 * another (`TODO/core-195`).
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {readonly boolean[]} asTheyStand {@link planLoft}'s.
 * @param {boolean} ranked {@link planLoft}'s.
 * @returns {LoftPlan}
 */
function cornerPlan(rings, asTheyStand, ranked) {
  const plan = /** @type {LoftPlan} */ (planLoft(rings, asTheyStand, ranked))
  /** @param {readonly SideFlags[]} flagsByRing @returns {LoftPlan | null} */
  const mended = (flagsByRing) => {
    if (!flagsByRing.some((flags) => flags.includes(true))) return null
    const meet = cornersMeet(rings, plan, flagsByRing)
    /** @param {readonly boolean[]} counted @returns {LoftPlan | null} */
    const tried = (counted) => {
      const onCorners = planLoft(rings, asTheyStand, ranked, flagsByRing, counted)
      if (!onCorners?.joints.some(({ shift }, pair) => shift !== null && !meet[pair])) return null
      // A pair that would lose the corners it has is matched on every vertex again, and only that one.
      const loses = onCorners.joints.map(({ matched }, pair) => !matched && meet[pair])
      if (loses.some((lost, pair) => lost && !counted[pair])) return tried(loses.map((lost, pair) => lost || counted[pair]))
      if (loses.includes(true) || onCorners.stations.length > MAX_LOFT_POINTS) return null
      // The walls as they are built, Twist and all: sound ones are never given up for crossing ones.
      const built = asTheyStand.map(() => true)
      return counted.includes(true) && planCrosses(onCorners, built) && !planCrosses(plan, built) ? null : onCorners
    }
    return tried(asTheyStand.map(() => false))
  }
  const flagsByRing = rings.map(({ untwisted }) => onStraightSide(untwisted))
  const rounded = withRoundedSides(rings, asTheyStand, flagsByRing)
  return (rounded === flagsByRing ? null : mended(rounded)) ?? mended(flagsByRing) ?? plan
}

/**
 * The plan to build: even to both sides where the outlines are symmetric in the same direction. Their line
 * of symmetry says where to start then, so the starts are ranked only when that settles nothing
 * (`TODO/core-212`).
 *
 * @param {readonly TwistedRing[]} rings Ascending Z.
 * @param {readonly boolean[]} asTheyStand {@link planLoft}'s.
 * @returns {LoftPlan}
 */
function chooseLoftPlan(rings, asTheyStand) {
  const symmetric = sharedMirrorDirection(asMatched(rings, asTheyStand)) !== null
  const even = symmetric ? evenedOut(cornerPlan(rings, asTheyStand, false), asTheyStand) : null
  if (even !== null) return even
  const plan = cornerPlan(rings, asTheyStand, true)
  return (symmetric ? evenedOut(plan, asTheyStand) : null) ?? plan
}

/**
 * Every Loft slice's outline, ready to wall: sorted by Z, CCW, started at corresponding
 * vertices, and resampled to one shared count so index i is the same station on every ring
 * (see the correspondence notes above). Neighbours whose corners match are joined corner to
 * corner, whatever points lie along their straight sides; the rest by distance round the outline.
 * A slice's Twist never changes which corners are joined, up to where the walls would cross.
 *
 * @param {readonly LoftOutline[]} rings One outline per slice, in any order.
 * @param {number} resolution Wanted points per ring; `0` means automatic (as few as keep
 *   every ring's own vertices). Capped at {@link MAX_LOFT_POINTS}, and never below what
 *   keeps every ring's vertices.
 * @param {(lower: number[]) => void} [onUnfollowed] Told which neighbouring pairs were joined with
 *   the Twist on because their walls would have crossed (`TODO/ui-230`): each pair's lower slice,
 *   counted from the bottom. Not called when there is none. The rings are the same either way.
 * @returns {LoftRing[]}
 * @throws {Error} When two slices share a Z, or a ring encloses no area.
 */
export function loftRings(rings, resolution, onUnfollowed) {
  const sorted = [...rings].sort((a, b) => a.zMm - b.zMm)
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index].zMm === sorted[index - 1].zMm) {
      throw new Error(`resample: two slices are at the same Z (${sorted[index].zMm} mm) — Loft needs each at its own height`)
    }
  }
  const largest = Math.max(...sorted.map((ring) => ring.pointsMm.length))
  if (largest > MAX_LOFT_POINTS) {
    throw new Error(`resample: a Loft outline has ${largest} points — the limit is ${MAX_LOFT_POINTS}`)
  }

  const outlines = sorted.map(twistedRing)
  const twisted = outlines.map(({ built, untwisted }) => built !== untwisted)
  const round = outlines.map(({ untwisted }, index) => (twisted[index] || twisted[index - 1] || twisted[index + 1] ? isRound(untwisted) : false))
  const asTheyStand = outlines.slice(1).map((_, index) => round[index] || round[index + 1])
  /** @type {Set<number>} */
  const unfollowed = new Set()
  for (;;) {
    const joined = resampledRings(sorted, chooseLoftPlan(outlines, asTheyStand), resolution, largest)
    // Sending one pair back can move the points of the others, so look again until none crosses.
    const crossing = asTheyStand.map(
      (stands, index) => !stands && (twisted[index] || twisted[index + 1]) && wallsCross(joined[index].pointsMm, joined[index + 1].pointsMm)
    )
    if (!crossing.includes(true)) {
      if (unfollowed.size > 0) onUnfollowed?.([...unfollowed].sort((a, b) => a - b))
      return joined
    }
    crossing.forEach((crosses, index) => {
      if (crosses) {
        asTheyStand[index] = true
        unfollowed.add(index)
      }
    })
  }
}

/**
 * The rings of a plan, all with one point count.
 *
 * @param {readonly LoftOutline[]} sorted Ascending Z.
 * @param {LoftPlan} plan
 * @param {number} resolution {@link loftRings}'s.
 * @param {number} largest The most points any outline was given with.
 * @returns {LoftRing[]}
 */
function resampledRings(sorted, { started, scales, stations }, resolution, largest) {
  const fractionsByRing = started.map(vertexFractions)
  const wanted = Math.min(MAX_LOFT_POINTS, Math.max(resolution > 0 ? resolution : 0, stations.length))
  if (stations.length > MAX_LOFT_POINTS) {
    // Too many distinct stations to share: each ring keeps its own vertices and is topped up
    // on its own (sketch-001's resample), from the corresponding start found above.
    const count = Math.min(MAX_LOFT_POINTS, Math.max(resolution > 0 ? resolution : largest, largest))
    return sorted.map((ring, index) => ({ zMm: ring.zMm, pointsMm: resampleClosed(started[index], count) }))
  }

  // Top up to the wanted count by splitting the widest gaps between stations.
  const fractions = stations.map((station) => station.fraction)
  /** @type {(number[] | null)[]} */
  const owners = stations.map((station) => station.vertexOf)
  while (fractions.length < wanted) {
    let widest = 0
    let widestGap = -1
    for (let index = 0; index < fractions.length; index += 1) {
      const next = index + 1 < fractions.length ? fractions[index + 1] : 1 + fractions[0]
      if (next - fractions[index] > widestGap) {
        widestGap = next - fractions[index]
        widest = index
      }
    }
    fractions.splice(widest + 1, 0, fractions[widest] + widestGap / 2)
    owners.splice(widest + 1, 0, null)
  }

  return sorted.map((ring, ringIndex) => {
    const own = started[ringIndex]
    const ownFractions = fractionsByRing[ringIndex]
    return {
      zMm: ring.zMm,
      pointsMm: fractions.map((fraction, index) => {
        const vertex = owners[index]?.[ringIndex] ?? -1
        return pointAtStation(own, ownFractions, scales[ringIndex], fraction, vertex)
      }),
    }
  })
}
