// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Tilt a body about one of its edges and find what it hits (`TODO/FIND-core-114`): the engine, on
 * geometry alone, kept in the kernel so the evaluation worker can hold a preparation between calls.
 *
 * `src/core/tilt.js` picks the bodies (pruning the ones out of reach) and talks to the worker; this
 * module does the geometry, in the worker or, when there is none, on the main thread.
 *
 * ## The pose
 *
 * An edge is a line through `fromMm` running towards `toMm`. A positive angle turns anticlockwise
 * looking from `toMm` back towards `fromMm` (the right-hand rule about `toMm − fromMm`).
 * {@link tiltPose} writes the rigid 4×4 (JSCAD's column-major `mat4`) into a matrix the caller
 * owns, so a slider can ask for one per event without allocating.
 *
 * ## Prepare once, check often
 *
 * {@link prepareTiltIn} does the expensive part once for an angle range:
 *
 * - **Parts.** The moving body's drawn parts; every fixed body's drawn parts, and its hidden ones
 *   with `includeHidden` (the Pi's `clearance-ethernet`). Empty and flat parts are left out, by the
 *   rule `./overlap.js` uses, so the two cannot disagree about what holds material.
 * - **Clip.** Each fixed part's box, swept into the moving body's frame over the range (the box of
 *   its corners' arcs) and padded by {@link TILT_CLIP_PAD_MM}, is the only place the moving body
 *   can ever meet that part. The moving body is cut to each such box once (the pieces the quick
 *   check intersects) and to their union (the body the exact check hands `core-113`). Outside the
 *   union the moving body never meets a fixed part at any angle in range, so the answers are the
 *   uncut body's.
 * - **Step.** {@link TILT_SWEEP_STEP_MM} divided by the clipped body's reach (its farthest point
 *   from the edge) is the sweep's sample step: no point that could hit anything moves further
 *   between two samples, so no feature thicker than that slips between them.
 *
 * The preparation stays here under the id the page minted, until {@link releaseTiltPreparation}
 * or until {@link MAX_TILT_PREPARATIONS} newer ones push it out.
 *
 * ## Quick and exact
 *
 * - **Quick** ({@link quickTiltHits}): per fixed part, its box turned into the moving frame is
 *   tested against each piece's box, and a boolean intersection is run only where they meet. The
 *   fixed part is turned, not the moving body, so nothing is rebuilt per angle but what is tested.
 *   Names only, no geometry.
 * - **Exact** ({@link exactTiltCheck}): `core-113`'s `overlapsAmong` on the clipped moving body
 *   posed at the angle against each fixed body, with the overlap solids and volumes. Each fixed
 *   part is intersected with its own piece, posed, not the whole clipped body (`TODO/FIND-perf-009`):
 *   the piece holds all of the body that part can reach, so the overlap is the same solid, and a
 *   part wrapped round one corner of a detailed body no longer pays for the rest of it. Gaps are
 *   still measured from the whole clipped body.
 *
 * Both count a hit by `core-113`'s rule: an intersection of at least {@link OVERLAP_EPSILON_MM3}
 * and at least {@link FLUSH_TOLERANCE_MM} thick (2V/A, which no rotation changes).
 *
 * Framework-free and DOM-free.
 *
 * @module core/kernel/tilt
 */

import modeling from '@jscad/modeling'

import { UserFacingError } from '../userError.js'
import { hiddenNamesOf, isGroup, pick } from './group.js'
import { FLUSH_TOLERANCE_MM, OVERLAP_EPSILON_MM3, intersectionOf, memoBoundsOf } from './measure.js'
import { CLEARANCE_PREFIX, overlapsAmong } from './overlap.js'
import * as booleans from './retessellate.js'

const { geometries, measurements, primitives, transforms } = modeling
const { geom3 } = geometries

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('./group.js').Group} Group */
/** @typedef {import('./group.js').BoundsMm} BoundsMm */
/** @typedef {import('./overlap.js').PartRef} PartRef */
/** @typedef {import('./overlap.js').OverlapReport} OverlapReport */
/** @typedef {[number, number, number]} Vec3Mm */

/** The angle range when none is given, degrees. */
export const TILT_DEFAULT_RANGE_DEG = Object.freeze(/** @type {const} */ ([-45, 45]))
/** The most fixed bodies one preparation checks; the rest are reported as not checked. */
export const MAX_TILT_FIXED_BODIES = 8
/** How far, mm, the clip region reaches past each swept fixed box. */
export const TILT_CLIP_PAD_MM = 0.5
/** The most any point of the clipped body moves between two sweep samples, mm. */
export const TILT_SWEEP_STEP_MM = 0.2
/** The sweep bisects each interval end until it is known to within this, degrees. */
export const TILT_ANGLE_TOLERANCE_DEG = 0.01
/** Preparations kept at once; the least recently used goes first. */
export const MAX_TILT_PREPARATIONS = 4

/** An edge shorter than this, mm, has no direction to turn about. */
const MIN_EDGE_LENGTH_MM = 1e-9
const DEG = Math.PI / 180

/**
 * @typedef {object} TiltEdge
 * @property {ArrayLike<number>} fromMm A point on the edge, world mm.
 * @property {ArrayLike<number>} toMm A second point; the edge runs from `fromMm` towards it.
 */

/**
 * The rigid motion that turns a body `angleDeg` about `edge`, written into `out` (column-major,
 * JSCAD's `mat4`). Allocates nothing.
 *
 * @template {number[] | Float64Array | Float32Array} M
 * @param {TiltEdge} edge
 * @param {number} angleDeg Positive turns anticlockwise looking from `toMm` back to `fromMm`.
 * @param {M} out A 16-element matrix the caller owns.
 * @returns {M} `out`.
 * @throws {UserFacingError} `tilt/zero-length-edge` for an edge whose ends coincide, or that is not
 *   finite.
 */
export function tiltPose(edge, angleDeg, out) {
  const px = edge.fromMm[0]
  const py = edge.fromMm[1]
  const pz = edge.fromMm[2]
  let ux = edge.toMm[0] - px
  let uy = edge.toMm[1] - py
  let uz = edge.toMm[2] - pz
  const length = Math.sqrt(ux * ux + uy * uy + uz * uz)
  if (!(length > MIN_EDGE_LENGTH_MM) || !Number.isFinite(length) || !Number.isFinite(px + py + pz)) {
    throw new UserFacingError('tilt/zero-length-edge', 'A tilt needs an edge with two distinct ends to turn about.')
  }
  ux /= length
  uy /= length
  uz /= length
  const radians = angleDeg * DEG
  const c = Math.cos(radians)
  const s = Math.sin(radians)
  const t = 1 - c
  // Rodrigues: R = cI + s[u]× + (1 − c)uuᵀ, stored column by column.
  const r00 = c + ux * ux * t
  const r10 = uy * ux * t + uz * s
  const r20 = uz * ux * t - uy * s
  const r01 = ux * uy * t - uz * s
  const r11 = c + uy * uy * t
  const r21 = uz * uy * t + ux * s
  const r02 = ux * uz * t + uy * s
  const r12 = uy * uz * t - ux * s
  const r22 = c + uz * uz * t
  out[0] = r00
  out[1] = r10
  out[2] = r20
  out[3] = 0
  out[4] = r01
  out[5] = r11
  out[6] = r21
  out[7] = 0
  out[8] = r02
  out[9] = r12
  out[10] = r22
  out[11] = 0
  // The edge stays put: t = p − R·p.
  out[12] = px - (r00 * px + r01 * py + r02 * pz)
  out[13] = py - (r10 * px + r11 * py + r12 * pz)
  out[14] = pz - (r20 * px + r21 * py + r22 * pz)
  out[15] = 1
  return out
}

/**
 * Why an angle range cannot be tilted over, or `undefined`.
 *
 * @param {unknown} rangeDeg
 * @returns {string | undefined}
 */
export function tiltRangeProblem(rangeDeg) {
  const range = /** @type {number[]} */ (rangeDeg)
  if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isFinite)) return 'a tilt range is two finite angles in degrees'
  if (!(range[0] < range[1])) return 'a tilt range runs from a smaller angle to a larger one'
  if (range[0] < -180 || range[1] > 180) return 'a tilt range stays within −180° and 180°'
  return undefined
}

/**
 * The box a box sweeps out turning about an edge between two angles: the box around its eight
 * corners' arcs, which holds every turned copy (each is the hull of its turned corners). Padded on
 * every side by `padMm`.
 *
 * @param {BoundsMm} box
 * @param {TiltEdge} edge
 * @param {number} fromDeg
 * @param {number} toDeg
 * @param {number} [padMm]
 * @returns {BoundsMm}
 */
export function sweptBoxMm(box, edge, fromDeg, toDeg, padMm = 0) {
  const ex = edge.toMm[0] - edge.fromMm[0]
  const ey = edge.toMm[1] - edge.fromMm[1]
  const ez = edge.toMm[2] - edge.fromMm[2]
  const length = Math.hypot(ex, ey, ez)
  if (!(length > MIN_EDGE_LENGTH_MM)) throw new UserFacingError('tilt/zero-length-edge', 'A tilt needs an edge with two distinct ends to turn about.')
  const u = [ex / length, ey / length, ez / length]
  const p = [edge.fromMm[0], edge.fromMm[1], edge.fromMm[2]]
  const from = fromDeg * DEG
  const to = toDeg * DEG
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let corner = 0; corner < 8; corner += 1) {
    const q = [box[corner & 1][0], box[(corner >> 1) & 1][1], box[(corner >> 2) & 1][2]]
    const v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
    const along = v[0] * u[0] + v[1] * u[1] + v[2] * u[2]
    // The corner's circle: centre on the edge, radius vector e1, and e2 = u × e1 a quarter-turn on.
    const centre = [p[0] + along * u[0], p[1] + along * u[1], p[2] + along * u[2]]
    const e1 = [v[0] - along * u[0], v[1] - along * u[1], v[2] - along * u[2]]
    const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]]
    for (let axis = 0; axis < 3; axis += 1) {
      // centre + e1 cos φ + e2 sin φ = centre + R cos(φ − ψ) on this axis.
      const a = e1[axis]
      const b = e2[axis]
      const radius = Math.hypot(a, b)
      const atFrom = a * Math.cos(from) + b * Math.sin(from)
      const atTo = a * Math.cos(to) + b * Math.sin(to)
      let hi = Math.max(atFrom, atTo)
      let lo = Math.min(atFrom, atTo)
      if (radius > 0) {
        const psi = Math.atan2(b, a)
        if (angleWithin(psi, from, to)) hi = radius
        if (angleWithin(psi + Math.PI, from, to)) lo = -radius
      }
      min[axis] = Math.min(min[axis], centre[axis] + lo)
      max[axis] = Math.max(max[axis], centre[axis] + hi)
    }
  }
  return [
    [min[0] - padMm, min[1] - padMm, min[2] - padMm],
    [max[0] + padMm, max[1] + padMm, max[2] + padMm],
  ]
}

/** @param {number} angle @param {number} from @param {number} to Radians, `from ≤ to`. */
function angleWithin(angle, from, to) {
  if (to - from >= 2 * Math.PI) return true
  const turn = 2 * Math.PI
  const offset = (((angle - from) % turn) + turn) % turn
  return offset <= to - from
}

/** @param {BoundsMm} a @param {BoundsMm} b @returns {boolean} Whether the boxes share no volume. */
export function boxesApart(a, b) {
  for (let axis = 0; axis < 3; axis += 1) {
    if (a[0][axis] >= b[1][axis] || b[0][axis] >= a[1][axis]) return true
  }
  return false
}

/** @param {BoundsMm} a @param {BoundsMm} b @returns {BoundsMm} */
export function widenBox(a, b) {
  return [
    [Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1]), Math.min(a[0][2], b[0][2])],
    [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1]), Math.max(a[1][2], b[1][2])],
  ]
}

/**
 * @typedef {object} MaterialPart
 * @property {string} [part] The group part; absent for a plain solid.
 * @property {boolean} material Drawn, not added by `includeHidden`.
 * @property {Geom3} solid
 * @property {BoundsMm} box
 */

/**
 * The parts of a body that hold material, by `./overlap.js`'s rule: drawn parts, plus hidden ones
 * with `includeHidden`; empty, flat and zero-volume parts left out.
 *
 * @param {Geom3 | Group} geometry
 * @param {boolean} includeHidden
 * @returns {MaterialPart[]}
 */
export function tiltPartsOf(geometry, includeHidden) {
  /** @type {{ part?: string, material: boolean, solid: Geom3 }[]} */
  const candidates = !isGroup(geometry)
    ? [{ material: true, solid: geometry }]
    : [
        ...geometry.names.map((part) => ({ part, material: true, solid: geometry.parts[part] })),
        ...(includeHidden ? hiddenNamesOf(geometry).map((part) => ({ part, material: false, solid: geometry.parts[part] })) : []),
      ]
  /** @type {MaterialPart[]} */
  const parts = []
  for (const candidate of candidates) {
    if (geom3.toPolygons(candidate.solid).length === 0) continue
    const box = memoBoundsOf(candidate.solid)
    if (box[1][0] - box[0][0] <= 0 || box[1][1] - box[0][1] <= 0 || box[1][2] - box[0][2] <= 0) continue
    if (Math.abs(measurements.measureVolume(candidate.solid)) <= OVERLAP_EPSILON_MM3) continue
    parts.push({ ...candidate, box })
  }
  return parts
}

/**
 * @typedef {object} TiltSideIn
 * @property {string} id
 * @property {string} name
 * @property {Geom3 | Group} geometry
 */

/**
 * @typedef {object} TiltPrepareRequest
 * @property {string} id The preparation id later calls name.
 * @property {TiltSideIn} moving
 * @property {TiltSideIn[]} fixed At most {@link MAX_TILT_FIXED_BODIES}, already pruned.
 * @property {TiltEdge} edge
 * @property {[number, number]} rangeDeg
 * @property {boolean} [includeHidden]
 */

/**
 * @typedef {object} TiltSummary What a preparation reports back.
 * @property {PartRef[]} parts Every fixed part checked; hits are indices into this list.
 * @property {number[]} seated The parts the moving body already overlaps at 0°.
 * @property {number} reachMm The clipped body's farthest point from the edge, mm; 0 when nothing
 *   could ever hit.
 * @property {number} stepDeg The sweep's largest sample step.
 */

/**
 * @typedef {object} FixedPart
 * @property {number} body Index into the preparation's fixed bodies.
 * @property {PartRef} ref
 * @property {Geom3} solid World space.
 * @property {BoundsMm} box World space.
 * @property {readonly Geom3[]} holes The fixed body's holes, taken out of a material part's hits.
 * @property {{ part?: string, solid: Geom3, box: BoundsMm }[]} pieces The moving body's parts
 *   (`part` names which) cut to where this part can reach, moving frame; empty when it never can.
 */

/**
 * @typedef {object} Preparation
 * @property {TiltEdge} edge
 * @property {[number, number]} rangeDeg
 * @property {boolean} includeHidden
 * @property {{ id: string, name: string, geometry: Geom3 | Group }} moving Clipped.
 * @property {readonly Geom3[]} movingHoles Moving frame.
 * @property {TiltSideIn[]} fixed
 * @property {FixedPart[]} parts
 * @property {Map<string, number>} index `${bodyId}\u0000${part}` → index into `parts`.
 * @property {TiltSummary} summary
 */

/** @type {Map<string, Preparation>} */
const preparations = new Map()

/** A scratch pose and inverse, reused by every check on this thread. */
const scratchPose = new Float64Array(16)

/**
 * Prepare a tilt and keep it under `request.id`. See the module comment.
 *
 * @param {TiltPrepareRequest} request
 * @returns {TiltSummary}
 * @throws {UserFacingError} For a zero-length edge or a bad range.
 */
export function prepareTiltIn(request) {
  const { edge, id } = request
  tiltPose(edge, 0, scratchPose)
  const rangeProblem = tiltRangeProblem(request.rangeDeg)
  if (rangeProblem !== undefined) throw new UserFacingError('tilt/bad-range', `${rangeProblem}.`)
  const [fromDeg, toDeg] = request.rangeDeg
  const includeHidden = request.includeHidden === true
  const movingGeometry = request.moving.geometry
  const movingParts = tiltPartsOf(movingGeometry, false)
  const movingHoles = isGroup(movingGeometry) ? movingGeometry.holes : []

  /** @type {FixedPart[]} */
  const parts = []
  /** @type {BoundsMm[]} */
  const regions = []
  request.fixed.forEach((side, body) => {
    const holes = isGroup(side.geometry) ? side.geometry.holes : []
    for (const part of tiltPartsOf(side.geometry, includeHidden)) {
      // Where the part sits, seen from the moving body as it turns: the opposite turn.
      const reach = sweptBoxMm(part.box, edge, -toDeg, -fromDeg, TILT_CLIP_PAD_MM)
      /** @type {FixedPart['pieces']} */
      const pieces = []
      for (const moving of movingParts) {
        if (boxesApart(moving.box, reach)) continue
        const piece = clipToBox(moving.solid, reach)
        if (piece === null) continue
        pieces.push({ ...(moving.part === undefined ? {} : { part: moving.part }), solid: piece, box: memoBoundsOf(piece) })
      }
      if (pieces.length > 0) regions.push(reach)
      /** @type {PartRef} */
      const ref = {
        id: side.id,
        name: side.name,
        ...(part.part === undefined ? {} : { part: part.part }),
        ...(part.part?.startsWith(CLEARANCE_PREFIX) === true ? { clearance: /** @type {true} */ (true) } : {}),
      }
      parts.push({ body, ref, solid: part.solid, box: part.box, holes: part.material ? holes : [], pieces })
    }
  })

  const clipped = clipToRegions(movingGeometry, regions)
  const reachMm = reachOf(clipped, edge)
  const spanDeg = toDeg - fromDeg
  const stepDeg = reachMm > 0 ? Math.min(spanDeg, TILT_SWEEP_STEP_MM / reachMm / DEG) : spanDeg
  /** @type {Map<string, number>} */
  const index = new Map(parts.map((part, i) => [partKey(part.ref.id, part.ref.part), i]))
  /** @type {Preparation} */
  const preparation = {
    edge: { fromMm: [edge.fromMm[0], edge.fromMm[1], edge.fromMm[2]], toMm: [edge.toMm[0], edge.toMm[1], edge.toMm[2]] },
    rangeDeg: [fromDeg, toDeg],
    includeHidden,
    moving: { id: request.moving.id, name: request.moving.name, geometry: clipped },
    movingHoles,
    fixed: request.fixed,
    parts,
    index,
    summary: { parts: parts.map((part) => part.ref), seated: [], reachMm, stepDeg },
  }
  preparation.summary.seated = quickHitsOf(preparation, 0)
  preparations.delete(id)
  preparations.set(id, preparation)
  while (preparations.size > MAX_TILT_PREPARATIONS) preparations.delete(/** @type {string} */ (preparations.keys().next().value))
  return preparation.summary
}

/** @param {string} id @param {string | undefined} part */
function partKey(id, part) {
  return `${id}\u0000${part ?? ''}`
}

/**
 * @param {Geom3} solid
 * @param {BoundsMm} box
 * @returns {Geom3 | null} The part of `solid` inside `box`, or `null` when nothing is.
 */
function clipToBox(solid, box) {
  const cutter = cuboidOf(box)
  const piece = booleans.intersect(solid, cutter)
  if (geom3.toPolygons(piece).length === 0) return null
  if (Math.abs(measurements.measureVolume(piece)) <= OVERLAP_EPSILON_MM3) return null
  return piece
}

/** @param {BoundsMm} box @returns {Geom3} */
function cuboidOf(box) {
  return primitives.cuboid({
    size: [box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]],
    center: [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2, (box[0][2] + box[1][2]) / 2],
  })
}

/**
 * The moving body cut to the union of the regions any fixed part can reach: drawn parts only (a
 * group's hidden parts are never the moving side's material), holes cut the same way.
 *
 * @param {Geom3 | Group} geometry
 * @param {BoundsMm[]} regions
 * @returns {Geom3 | Group}
 */
function clipToRegions(geometry, regions) {
  if (regions.length === 0) return geom3.create()
  const region = regions.length === 1 ? cuboidOf(regions[0]) : booleans.union(regions.map(cuboidOf))
  /** @param {Geom3} solid */
  const clip = (solid) => booleans.intersect(solid, region)
  if (!isGroup(geometry)) return clip(geometry)
  if (geometry.names.length === 0) return geom3.create()
  const drawn = pick(geometry, geometry.names.join(','))
  /** @type {Record<string, Geom3>} */
  const parts = {}
  for (const name of drawn.names) parts[name] = clip(drawn.parts[name])
  return Object.freeze({ ...drawn, parts: Object.freeze(parts), holes: Object.freeze(drawn.holes.map(clip)) })
}

/**
 * The farthest any corner of a body lies from the edge's line, mm.
 *
 * @param {Geom3 | Group} geometry
 * @param {TiltEdge} edge
 * @returns {number}
 */
function reachOf(geometry, edge) {
  const p = edge.fromMm
  const ex = edge.toMm[0] - p[0]
  const ey = edge.toMm[1] - p[1]
  const ez = edge.toMm[2] - p[2]
  const length = Math.hypot(ex, ey, ez)
  const ux = ex / length
  const uy = ey / length
  const uz = ez / length
  let farthest = 0
  const solids = isGroup(geometry) ? geometry.names.map((name) => geometry.parts[name]) : [geometry]
  for (const solid of solids) {
    for (const polygon of geom3.toPolygons(solid)) {
      for (const vertex of polygon.vertices) {
        const vx = vertex[0] - p[0]
        const vy = vertex[1] - p[1]
        const vz = vertex[2] - p[2]
        const along = vx * ux + vy * uy + vz * uz
        const squared = vx * vx + vy * vy + vz * vz - along * along
        if (squared > farthest) farthest = squared
      }
    }
  }
  return Math.sqrt(farthest)
}

/**
 * The preparation kept under an id, counted as a use.
 *
 * @param {string} id
 * @returns {Preparation}
 * @throws {UserFacingError} `tilt/unknown-preparation`.
 */
function preparationOf(id) {
  const preparation = preparations.get(id)
  if (preparation === undefined) {
    throw new UserFacingError('tilt/unknown-preparation', `There is no tilt preparation "${id}" here; prepare the tilt again.`)
  }
  preparations.delete(id)
  preparations.set(id, preparation)
  return preparation
}

/**
 * @param {Preparation} preparation
 * @param {number} angleDeg
 */
function assertInRange(preparation, angleDeg) {
  const [fromDeg, toDeg] = preparation.rangeDeg
  if (!Number.isFinite(angleDeg) || angleDeg < fromDeg - 1e-9 || angleDeg > toDeg + 1e-9) {
    throw new UserFacingError('tilt/out-of-range', `${angleDeg}° is outside the prepared range, ${fromDeg}° to ${toDeg}°.`)
  }
}

/**
 * Which fixed parts the moving body overlaps at one angle: indices into the summary's `parts`.
 *
 * @param {Preparation} preparation
 * @param {number} angleDeg
 * @returns {number[]}
 */
function quickHitsOf(preparation, angleDeg) {
  // World into the moving body's frame: the opposite turn.
  const inverse = tiltPose(preparation.edge, -angleDeg, scratchPose)
  const matrix = /** @type {any} */ (inverse)
  /** @type {number[]} */
  const hits = []
  for (let i = 0; i < preparation.parts.length; i += 1) {
    const part = preparation.parts[i]
    if (part.pieces.length === 0) continue
    const turnedBox = turnedBoxOf(part.box, inverse)
    let turned = /** @type {Geom3 | null} */ (null)
    /** @type {Geom3[] | null} */
    let minus = null
    for (const piece of part.pieces) {
      if (boxesApart(turnedBox, piece.box)) continue
      if (turned === null) {
        turned = transforms.transform(matrix, part.solid)
        minus = [...preparation.movingHoles, ...part.holes.map((hole) => transforms.transform(matrix, hole))]
      }
      const hit = intersectionOf(piece.solid, turned, /** @type {Geom3[]} */ (minus))
      if (hit === null || hit.volumeMm3 <= OVERLAP_EPSILON_MM3 || hit.thicknessMm < FLUSH_TOLERANCE_MM) continue
      hits.push(i)
      break
    }
  }
  return hits
}

/**
 * The world box of a box turned by a rigid 4×4: around its eight turned corners.
 *
 * @param {BoundsMm} box
 * @param {ArrayLike<number>} m
 * @returns {BoundsMm}
 */
function turnedBoxOf(box, m) {
  let x0 = Infinity
  let y0 = Infinity
  let z0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  let z1 = -Infinity
  for (let corner = 0; corner < 8; corner += 1) {
    const x = box[corner & 1][0]
    const y = box[(corner >> 1) & 1][1]
    const z = box[(corner >> 2) & 1][2]
    const tx = m[0] * x + m[4] * y + m[8] * z + m[12]
    const ty = m[1] * x + m[5] * y + m[9] * z + m[13]
    const tz = m[2] * x + m[6] * y + m[10] * z + m[14]
    if (tx < x0) x0 = tx
    if (tx > x1) x1 = tx
    if (ty < y0) y0 = ty
    if (ty > y1) y1 = ty
    if (tz < z0) z0 = tz
    if (tz > z1) z1 = tz
  }
  return [
    [x0, y0, z0],
    [x1, y1, z1],
  ]
}

/**
 * Quick check: which parts are hit at one angle. Names only.
 *
 * @param {string} id
 * @param {number} angleDeg Within the prepared range.
 * @returns {number[]} Indices into the summary's `parts`.
 * @throws {UserFacingError} `tilt/unknown-preparation`, `tilt/out-of-range`.
 */
export function quickTiltHits(id, angleDeg) {
  const preparation = preparationOf(id)
  assertInRange(preparation, angleDeg)
  return quickHitsOf(preparation, angleDeg)
}

/**
 * Quick checks at many angles, for the sweep.
 *
 * @param {string} id
 * @param {readonly number[]} anglesDeg Each within the prepared range.
 * @returns {number[][]} Per angle, indices into the summary's `parts`.
 * @throws {UserFacingError} `tilt/unknown-preparation`, `tilt/out-of-range`.
 */
export function sampleTiltHits(id, anglesDeg) {
  const preparation = preparationOf(id)
  for (const angle of anglesDeg) assertInRange(preparation, angle)
  return anglesDeg.map((angle) => quickHitsOf(preparation, angle))
}

/**
 * @typedef {object} ExactTiltCheck
 * @property {number[]} hits Indices into the summary's `parts`.
 * @property {OverlapReport} report `core-113`'s report, one pair per fixed body that any part of
 *   the moving body can reach, the moving (clipped) body as `a`.
 */

/**
 * Exact check: `core-113`'s overlaps of the clipped moving body, posed at the angle, against each
 * fixed body it can reach, with the overlap solids and volumes.
 *
 * @param {string} id
 * @param {number} angleDeg Within the prepared range.
 * @returns {ExactTiltCheck}
 * @throws {UserFacingError} `tilt/unknown-preparation`, `tilt/out-of-range`.
 */
export function exactTiltCheck(id, angleDeg) {
  const preparation = preparationOf(id)
  assertInRange(preparation, angleDeg)
  const pose = Array.from(tiltPose(preparation.edge, angleDeg, scratchPose))
  const matrix = /** @type {any} */ (pose)
  /** @type {import('./overlap.js').StandIn} */
  const standIn = (a, b) => {
    const index = preparation.index.get(partKey(b.id, b.part))
    const piece = index === undefined ? undefined : preparation.parts[index].pieces.find((candidate) => candidate.part === a.part)
    return piece === undefined ? undefined : transforms.transform(matrix, piece.solid)
  }
  const reachable = new Set(preparation.parts.filter((part) => part.pieces.length > 0).map((part) => part.body))
  /** @type {OverlapReport} */
  const report = { pairs: [], overlaps: [] }
  preparation.fixed.forEach((side, body) => {
    if (!reachable.has(body)) return
    const answer = overlapsAmong([preparation.moving, side], { includeHidden: preparation.includeHidden, poses: { [preparation.moving.id]: pose } }, standIn)
    report.pairs.push(...answer.pairs)
    report.overlaps.push(...answer.overlaps)
  })
  /** @type {Set<number>} */
  const hits = new Set()
  for (const overlap of report.overlaps) {
    const index = preparation.index.get(partKey(overlap.b.id, overlap.b.part))
    if (index !== undefined) hits.add(index)
  }
  return { hits: [...hits].sort((p, q) => p - q), report }
}

/**
 * Forget a preparation. Unknown ids are ignored.
 *
 * @param {string} id
 */
export function releaseTiltPreparation(id) {
  preparations.delete(id)
}
