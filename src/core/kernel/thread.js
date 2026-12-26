// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Build a true helical thread (TODO/core-074): the `profile.thread` op behind `thread.rod`,
 * `thread.hole` and `thread.nut`.
 *
 * `../thread/helix.js` gives the slice rings (the transverse section turned once per lead, the
 * end chamfer clamped into each ring, and a nut's fixed collar loop); this module walls them
 * ring to ring, triangle by triangle, and caps the ends with earcut — what `extrudeFromSlices`
 * does for `gear.worm`, which core-047 measured closed with no repair, except that the walls are
 * built here so that a hole's walls split each twisted quad on **the same diagonal** as a
 * solid's ({@link pushWalls}): a nut's bore is then exactly the `thread.hole` cutter's surface.
 * That diagonal is the one whose ends stand at about the same bearing, which depends on the hand
 * ({@link threadWallDiagonal}): until core-103 a right hand took the other, two ring steps wide,
 * and its crest dipped four times as far inside the major circle as a left hand's (M4 81 µm
 * against 20). Now either hand's crest dips no further than one ring step's chord.
 * **No 3D boolean**: a nut's bore is the hole in its slices, not a subtract, because a boolean
 * on a twisted mesh is what has left this kernel open before (core-045, core-047, core-048,
 * core-062 in `docs/decisions/gears.md`).
 *
 * ## The manifold check
 *
 * The built solid is checked for open edges before it is returned ({@link assertClosedThread},
 * the same welded-edge walk `openEdgesOf` gives the assistant's printability check). A thread
 * that fails it is refused with a {@link ThreadManifoldError} — a code, a count and where —
 * never returned as a bad mesh. It caught one real fault while this was built: an M20 × 40
 * internal buttress whose section had two points 0.2 µm apart, inside the export's weld radius
 * (fixed in `../thread/profile.js`'s `minPointGapMm`).
 *
 * ## Cost (measured 2026-11-28, Node 22 on the author's Mac, warm, best of 7, fold included)
 *
 * At 48 segments per turn — 481 rings for M6 × 10, 769 for M20 × 40. M20 still defaults to 48;
 * since core-100 an M6 defaults to 32 (`defaultSegmentsPerTurn`), so it costs about a third less:
 *
 * | | Section points | Triangles | Fold | of which the closed check |
 * |---|---|---|---|---|
 * | `thread.rod` M6 × 10 | 48 | 46 172 | 16 ms | 10 ms |
 * | `thread.hole` M6 × 10 | 62 | 59 640 | 19 ms | 13 ms |
 * | `thread.nut` M6 × 10 | 62 + 6 | 65 416 | 22 ms | 15 ms |
 * | `thread.rod` M20 × 40 | 48 | 73 820 | 24 ms | 16 ms |
 * | `thread.hole` M20 × 40 | 62 | 95 352 | 32 ms | 23 ms |
 * | `thread.nut` M20 × 40 | 62 + 6 | 104 584 | 38 ms | 25 ms |
 *
 * Times vary about ±10 % run to run (a second run read 18-40 ms). core-103's change of diagonal
 * left every triangle count as it is, and re-measured 2026-12-03 the folds read 17-38 ms. The task's budget, M6 × 10
 * under 150 ms and M20 × 40 under 1 s, is held by
 * `recipes/thread.rod.spec.js`. The kernel runs in the evaluation worker like every other op,
 * so none of it is on the main thread.
 *
 * @module core/kernel/thread
 */

import modeling from '@jscad/modeling'

import { threadRings } from '../thread/helix.js'
import { MIN_COLLAR_WALL_MM, THREAD_SIDES, ThreadParameterError, collarWallMm, threadDimensions } from '../thread/profile.js'
import { UserFacingError } from '../userError.js'
import { segmentsFor } from './tessellation.js'
import { openEdgesOf } from './watertight.js'

const { extrusions, geometries, maths } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {import('../thread/helix.js').Vec3Mm} Vec3Mm */
/** @typedef {import('../thread/helix.js').CollarOuter} CollarOuter */

const OP = 'profile.thread'

/** The collar shapes a nut may have. */
export const COLLAR_SHAPES = Object.freeze(/** @type {const} */ (['hex', 'round']))

/** A thread whose built surface is not closed: refused rather than returned. */
export class ThreadManifoldError extends UserFacingError {
  /**
   * @param {string} message
   * @param {number} openEdges
   * @param {Vec3Mm[]} where Midpoints of up to five open edges, mm.
   */
  constructor(message, openEdges, where) {
    super('thread/not-manifold', message)
    this.name = 'ThreadManifoldError'
    /** @type {number} */
    this.openEdges = openEdges
    /** @type {Vec3Mm[]} */
    this.where = where
  }
}

/**
 * Throw unless `solid` is closed: every edge walked once each way.
 *
 * @param {Geom3} solid
 * @param {string} op Prefixes the message.
 * @returns {void}
 * @throws {ThreadManifoldError}
 */
export function assertClosedThread(solid, op) {
  const { openEdges, where } = openEdgesOf(solid)
  if (openEdges > 0) {
    throw new ThreadManifoldError(
      `${op}: the thread did not close — ${openEdges} open edge${openEdges === 1 ? '' : 's'}; ` +
        'try a different segmentsPerTurn, and report it, since no setting should do this',
      openEdges,
      /** @type {Vec3Mm[]} */ (where)
    )
  }
}

/**
 * The sides of a closed loop, in order; reversed, a hole.
 *
 * @param {Vec3Mm[]} loop
 * @param {boolean} reverse
 * @returns {[Vec3Mm, Vec3Mm][]}
 */
function edgesOf(loop, reverse) {
  const n = loop.length
  /** @type {[Vec3Mm, Vec3Mm][]} */
  const edges = new Array(n)
  for (let i = 0; i < n; i++) {
    edges[i] = reverse ? [loop[(n - i) % n], loop[(n - i - 1 + n) % n]] : [loop[i], loop[(i + 1) % n]]
  }
  return edges
}

/**
 * The smallest triangle kept, mm² — `extrudeWalls`' own threshold, so a wall over an edge that
 * the chamfer clamp shrank to nothing (a square thread's radial edge at the end face) is
 * dropped exactly as `extrudeFromSlices` would drop it.
 */
const MIN_TRIANGLE_AREA_MM2 = ((maths.constants.EPS * maths.constants.EPS) / 2) * Math.sin(Math.PI / 3)

/**
 * Add a triangle, unless it is too small to keep ({@link MIN_TRIANGLE_AREA_MM2}). A Loft's walls
 * (`./loft.js`) use it too.
 *
 * @param {Poly3[]} polygons
 * @param {Vec3Mm} a
 * @param {Vec3Mm} b
 * @param {Vec3Mm} c
 */
export function pushTriangle(polygons, a, b, c) {
  const triangle = geometries.poly3.create([a, b, c])
  const area = geometries.poly3.measureArea(triangle)
  if (Number.isFinite(area) && area > MIN_TRIANGLE_AREA_MM2) polygons.push(triangle)
}

/**
 * Which diagonal splits a wall quad `a b c d` = `p[i]ᵏ p[i+1]ᵏ p[i+1]ᵏ⁺¹ p[i]ᵏ⁺¹`:
 * `'ac'` is `p[i]ᵏ`–`p[i+1]ᵏ⁺¹`, `'bd'` is `p[i+1]ᵏ`–`p[i]ᵏ⁺¹`.
 *
 * @typedef {'ac' | 'bd'} WallDiagonal
 */

/**
 * The diagonal that keeps a thread’s crest round (core-103): the one whose two ends
 * stand at about the same bearing. The section is sampled once per ring step of bearing
 * (`../thread/profile.js`), and going up one ring turns it one step: CCW on a right hand, CW on
 * a left. So on a right hand `p[i+1]ᵏ` and `p[i]ᵏ⁺¹` stand at about the same bearing and `a–c`
 * spans two steps; on a left hand it is the other way round. A diagonal two steps wide cuts
 * four times as deep inside the crest circle as one a single step wide (the chord), and a
 * right-hand M4 lost 3.7 % of its volume to it.
 *
 * @param {'right' | 'left'} hand
 * @returns {WallDiagonal}
 */
export function threadWallDiagonal(hand) {
  return hand === 'right' ? 'bd' : 'ac'
}

/**
 * The walls between two rings of one loop. Each twisted quad `p[i]ᵏ p[i+1]ᵏ p[i+1]ᵏ⁺¹ p[i]ᵏ⁺¹`
 * is not planar, so **which diagonal** splits it changes the surface: the thread's own walls
 * take the one its hand needs ({@link threadWallDiagonal}); a collar's walls, which do not
 * twist, take `a–c`. A hole's walls are the solid's triangles on the same diagonal turned
 * inward, so a nut's bore is the `thread.hole` cutter's surface triangle for triangle —
 * `extrudeWalls` on a reversed loop would pick the other diagonal and leave the bore 0.2 % off
 * the cutter.
 *
 * @param {Poly3[]} polygons
 * @param {Vec3Mm[]} lower
 * @param {Vec3Mm[]} upper
 * @param {boolean} hole Face toward the axis.
 * @param {WallDiagonal} diagonal
 */
function pushWalls(polygons, lower, upper, hole, diagonal) {
  const n = lower.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const [a, b, c, d] = [lower[i], lower[j], upper[j], upper[i]]
    if (diagonal === 'bd') {
      if (hole) {
        pushTriangle(polygons, a, d, b)
        pushTriangle(polygons, b, d, c)
      } else {
        pushTriangle(polygons, a, b, d)
        pushTriangle(polygons, b, c, d)
      }
    } else if (hole) {
      pushTriangle(polygons, a, c, b)
      pushTriangle(polygons, a, d, c)
    } else {
      pushTriangle(polygons, a, b, c)
      pushTriangle(polygons, a, c, d)
    }
  }
}

/**
 * The collar a record asks for, checked.
 *
 * @param {unknown} value
 * @returns {CollarOuter}
 */
function collarOf(value) {
  const outer = /** @type {Record<string, unknown>} */ (value)
  if (typeof value !== 'object' || value === null) throw new ThreadParameterError(`${OP}: outer must be { shape, widthMm }`, 'outer')
  if (!COLLAR_SHAPES.includes(/** @type {any} */ (outer.shape))) {
    throw new ThreadParameterError(`${OP}: outer.shape must be 'hex' or 'round', got ${String(outer.shape)}`, 'shape')
  }
  const widthMm = outer.widthMm
  if (typeof widthMm !== 'number' || !Number.isFinite(widthMm) || !(widthMm > 0)) {
    throw new ThreadParameterError(`${OP}: outer.widthMm must be a finite number of millimetres, more than 0, got ${String(widthMm)}`, 'widthMm')
  }
  return { shape: /** @type {'hex' | 'round'} */ (outer.shape), widthMm }
}

/**
 * Build a `profile.thread` record: a thread rod (`side: 'external'`), a hole cutter
 * (`side: 'internal'`), or — `internal` with `outer` — a collar with the thread as its bore.
 * The params are `../thread/profile.js`'s, resolved (the recipes resolve sizes and defaults).
 *
 * @param {Record<string, any>} params
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy Samples a round collar only.
 * @returns {Geom3}
 * @throws {ThreadParameterError} a param that cannot be built.
 * @throws {ThreadManifoldError} a built surface that is not closed.
 */
export function buildThread(params, policy) {
  const { side, outer: outerParam, ...threadParams } = params
  if (!THREAD_SIDES.includes(side)) {
    throw new ThreadParameterError(`${OP}: side must be 'external' or 'internal', got ${String(side)}`, 'side')
  }
  if (outerParam !== undefined && side !== 'internal') {
    throw new ThreadParameterError(`${OP}: outer (a collar) needs side 'internal' — a nut's thread is internal`, 'outer')
  }
  const dims = threadDimensions(/** @type {any} */ (threadParams), { op: OP })
  /** @type {CollarOuter | undefined} */
  let outer
  if (outerParam !== undefined) {
    outer = collarOf(outerParam)
    const wallMm = collarWallMm(dims, outer)
    if (wallMm < MIN_COLLAR_WALL_MM - 1e-12) {
      throw new ThreadParameterError(
        `${OP}: a ${outer.widthMm} mm collar leaves a ${wallMm.toFixed(3)} mm wall round the thread — at least ${MIN_COLLAR_WALL_MM} mm is needed`,
        'widthMm'
      )
    }
    if (outer.shape === 'round') outer = { ...outer, segments: segmentsFor(outer.widthMm / 2, policy) }
  }

  const { rings } = threadRings(dims, side, { outer })
  /** @type {Poly3[]} */
  const polygons = []
  const diagonal = threadWallDiagonal(dims.hand)
  for (let k = 0; k + 1 < rings.length; k++) {
    const [lower, upper] = [rings[k], rings[k + 1]]
    if (lower.outer && upper.outer) {
      pushWalls(polygons, lower.outer, upper.outer, false, 'ac')
      pushWalls(polygons, lower.inner, upper.inner, true, diagonal)
    } else {
      pushWalls(polygons, lower.inner, upper.inner, false, diagonal)
    }
  }
  // The end faces: earcut over the ring's loops (a collar's with the thread as its hole), as
  // `extrudeFromSlices` caps — the top as it comes, the bottom turned to face down.
  const capOf = (/** @type {import('../thread/helix.js').ThreadRing} */ ring) =>
    extrusions.slice.toPolygons(
      extrusions.slice.create(ring.outer ? [...edgesOf(ring.outer, false), ...edgesOf(ring.inner, true)] : edgesOf(ring.inner, false))
    )
  for (const polygon of capOf(rings[rings.length - 1])) polygons.push(polygon)
  for (const polygon of capOf(rings[0])) polygons.push(geometries.poly3.invert(polygon))
  const solid = geometries.geom3.create(polygons)
  assertClosedThread(solid, OP)
  return solid
}
