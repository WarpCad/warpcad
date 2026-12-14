// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where bodies overlap, part by part (`TODO/FIND-core-113`): the engine, on geometry alone.
 *
 * `src/core/overlap.js`'s `overlapsOf` resolves a document's bodies and hands them here, on the
 * main thread or, through the evaluation worker's `overlaps` job (`./evaluationJob.js`), off it.
 * One function either way, so the agent's `check_clearance` and the person's overlap view read
 * the same answer. It lives in `kernel/` so the worker job can import it without reaching back
 * out of the kernel.
 *
 * ## What is compared
 *
 * - **Pairs.** Every unordered pair among two to {@link MAX_OVERLAP_BODIES} bodies, in input order.
 * - **Parts.** A group is broken into its parts: the ones it draws (`names`), plus its hidden ones
 *   with `includeHidden` (labelled `clearance: true` when the name starts `clearance-`, the space a
 *   plug or a fan needs). A side that names `pieces` is exactly those parts. A plain solid is one
 *   part with no name.
 * - **Pruning.** Two bodies whose boxes are apart run no boolean at all; within a pair, each part
 *   is box-tested against each part of the other side before it is intersected.
 * - **Noise.** An intersection under {@link OVERLAP_EPSILON_MM3}, or thinner than
 *   {@link FLUSH_TOLERANCE_MM} (`core-111`'s flush rule), is a touch, not an overlap, and carries
 *   no geometry.
 * - **Empty and flat parts** (no polygons, a box flat on an axis, or a volume under the noise floor)
 *   hold no material and are left out: they overlap nothing and measure no gap.
 * - **Material.** Parts added only by `includeHidden` are space, not material: entering one is
 *   reported as an overlap, but the pair is `overlapping` only when material meets material, and
 *   the gap is measured between material.
 * - **Gap.** A pair with no material overlap reports its closest gap ({@link minimumDistance} on
 *   the parts side by side, unioned only when a group has holes: for bodies that do not
 *   interpenetrate, an internal face is never nearer the other body than the surface around it).
 * - **Poses.** `poses[id]` is a rigid 4×4 (JSCAD's column-major `mat4`) applied to that body's
 *   geometry before anything is measured. Kernel values are immutable, so the document's own
 *   geometry is never touched: `core-114`'s tilt check asks "do they hit with the case turned 12°?"
 *   this way. A scale, shear or mirror is refused ({@link rigidPoseProblem}).
 *
 * Framework-free and DOM-free.
 *
 * @module core/kernel/overlap
 */

import modeling from '@jscad/modeling'

import { UserFacingError } from '../userError.js'
import { combine, hiddenNamesOf, isGroup, mapGeometry } from './group.js'
import { FLUSH_TOLERANCE_MM, OVERLAP_EPSILON_MM3, intersectionOf, memoBoundsOf, minimumDistance } from './measure.js'
import { TriangleTree, triangleSoup } from './meshQuery.js'
import { packGeometry, unpackGeometry } from './transport.js'

export { FLUSH_TOLERANCE_MM, OVERLAP_EPSILON_MM3 }

const { geometries, measurements, transforms } = modeling
const { geom3 } = geometries

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('./group.js').Group} Group */
/** @typedef {import('./group.js').BoundsMm} BoundsMm */
/** @typedef {[number, number, number]} Vec3Mm */

/** The most bodies one request compares: 8 bodies are 28 pairs. */
export const MAX_OVERLAP_BODIES = 8

/** A hidden part named with this prefix is a clearance zone (`raspberrypi.bplus.js`'s `clearance-ethernet`). */
export const CLEARANCE_PREFIX = 'clearance-'

/**
 * One body to compare.
 *
 * @typedef {object} OverlapSide
 * @property {string} id
 * @property {string} name
 * @property {Geom3 | Group} geometry
 * @property {string} [pieces] Comma-separated part names: compare only these parts of a group.
 */

/**
 * @typedef {object} OverlapOptions
 * @property {boolean} [includeHidden] Also compare a group's hidden parts (clearance zones).
 * @property {Record<string, ArrayLike<number>>} [poses] Body id → a rigid 4×4, column-major, applied
 *   to that body before comparing. Never written to the document.
 */

/**
 * @typedef {object} BodyRef
 * @property {string} id
 * @property {string} name
 * @property {string} [pieces]
 */

/**
 * @typedef {object} PartRef
 * @property {string} id
 * @property {string} name
 * @property {string} [part] The group part; absent for a plain solid.
 * @property {true} [clearance] The part is a clearance zone.
 */

/**
 * @template G
 * @typedef {object} OverlapOf
 * @property {PartRef} a
 * @property {PartRef} b
 * @property {number} volumeMm3
 * @property {BoundsMm} boundsMm
 * @property {G} geometry The shared region.
 */

/** @typedef {OverlapOf<Geom3>} Overlap */

/**
 * @typedef {object} Touch
 * @property {PartRef} a
 * @property {PartRef} b
 * @property {true} touching Shared less than {@link OVERLAP_EPSILON_MM3}, or a region thinner than
 *   {@link FLUSH_TOLERANCE_MM}. No geometry.
 */

/**
 * @template G
 * @typedef {object} OverlapPairOf
 * @property {BodyRef} a
 * @property {BodyRef} b
 * @property {boolean} overlapping Material of one meets material of the other.
 * @property {boolean} touching No material overlap, but flush or within {@link FLUSH_TOLERANCE_MM}.
 * @property {OverlapOf<G>[]} overlaps Every non-empty overlap, clearance zones included.
 * @property {Touch[]} touches Part pairs that intersect only as noise or a flush sliver.
 * @property {number | null} gapMm The closest gap between material; `null` when overlapping or
 *   either side is empty; `0` when a touch shared a sliver.
 * @property {{ onA: Vec3Mm, onB: Vec3Mm } | null} closestMm Where, when a gap was measured.
 * @property {{ a?: string, b?: string }} [closestParts] The group part each end of the gap is on
 *   (`TODO/ui-176`); absent for plain solids.
 */

/** @typedef {OverlapPairOf<Geom3>} OverlapPair */

/**
 * @template G
 * @typedef {object} OverlapReportOf
 * @property {OverlapPairOf<G>[]} pairs One per unordered pair, in input order (1–2, 1–3, 2–3, …).
 * @property {OverlapOf<G>[]} overlaps Every pair's overlaps, flattened: the same objects.
 */

/** @typedef {OverlapReportOf<Geom3>} OverlapReport */
/** @typedef {OverlapReportOf<import('./transport.js').PackedGeometry>} PackedOverlapReport */

/** How far a pose's 3×3 may stray from orthonormal and still be called rigid. */
const RIGID_TOLERANCE = 1e-9

/**
 * Why a pose is not a rigid transform, or `undefined` when it is.
 *
 * @param {unknown} matrix
 * @returns {string | undefined}
 */
export function rigidPoseProblem(matrix) {
  const m = /** @type {ArrayLike<number>} */ (matrix)
  if (!(Array.isArray(matrix) || ArrayBuffer.isView(matrix)) || m.length !== 16 || !Array.from(m).every(Number.isFinite)) {
    return 'a pose is a 4×4 transform: 16 finite numbers, column-major'
  }
  if (Math.abs(m[3]) > RIGID_TOLERANCE || Math.abs(m[7]) > RIGID_TOLERANCE || Math.abs(m[11]) > RIGID_TOLERANCE || Math.abs(m[15] - 1) > RIGID_TOLERANCE) {
    return 'a pose must be rigid (rotation and translation only); this one has a projective row'
  }
  const columns = [
    [m[0], m[1], m[2]],
    [m[4], m[5], m[6]],
    [m[8], m[9], m[10]],
  ]
  /** @param {number[]} u @param {number[]} v */
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  for (let i = 0; i < 3; i += 1) {
    if (Math.abs(dot(columns[i], columns[i]) - 1) > RIGID_TOLERANCE) return 'a pose must be rigid (rotation and translation only); this one scales'
    for (let j = i + 1; j < 3; j += 1) {
      if (Math.abs(dot(columns[i], columns[j])) > RIGID_TOLERANCE) return 'a pose must be rigid (rotation and translation only); this one shears'
    }
  }
  const [c0, c1, c2] = columns
  const det = c0[0] * (c1[1] * c2[2] - c1[2] * c2[1]) - c1[0] * (c0[1] * c2[2] - c0[2] * c2[1]) + c2[0] * (c0[1] * c1[2] - c0[2] * c1[1])
  if (det < 0) return 'a pose must be rigid (rotation and translation only); this one mirrors'
  return undefined
}

/**
 * Why a request cannot be run, or `undefined` (`TODO/FIND-core-113`, item 1): two to
 * {@link MAX_OVERLAP_BODIES} bodies, none named twice, and a rigid pose only for a body asked about.
 * Checked before packing on the main thread and again in the engine.
 *
 * @param {readonly { id: string, pieces?: string }[]} sides
 * @param {OverlapOptions} [options]
 * @returns {{ code: string, message: string } | undefined}
 */
export function overlapRequestProblem(sides, options = {}) {
  if (sides.length < 2) return { code: 'overlaps/too-few', message: 'Overlaps are between two or more bodies; name at least two.' }
  if (sides.length > MAX_OVERLAP_BODIES) {
    return {
      code: 'overlaps/too-many',
      message: `Overlaps compare at most ${MAX_OVERLAP_BODIES} bodies at once (${(MAX_OVERLAP_BODIES * (MAX_OVERLAP_BODIES - 1)) / 2} pairs); ${sides.length} were named. Pick fewer.`,
    }
  }
  /** @type {Set<string>} */
  const seen = new Set()
  for (const side of sides) {
    const key = `${side.id}\u0000${side.pieces ?? ''}`
    if (seen.has(key)) {
      return {
        code: 'overlaps/named-twice',
        message: side.pieces === undefined ? `"${side.id}" is named twice; name each body once.` : `"${side.id}" with parts ${side.pieces} is named twice.`,
      }
    }
    seen.add(key)
  }
  for (const [id, pose] of Object.entries(options.poses ?? {})) {
    if (!sides.some((side) => side.id === id)) return { code: 'overlaps/pose-unknown', message: `A pose names "${id}", which is not one of the bodies being compared.` }
    const problem = rigidPoseProblem(pose)
    if (problem !== undefined) return { code: 'overlaps/pose-not-rigid', message: `The pose for "${id}": ${problem}.` }
  }
  return undefined
}

/**
 * @typedef {object} PreparedPart
 * @property {string} [part]
 * @property {boolean} clearance
 * @property {boolean} material Drawn or named, not added by `includeHidden`.
 * @property {Geom3} solid
 * @property {BoundsMm} box
 */

/**
 * @typedef {object} PreparedSide
 * @property {BodyRef} ref
 * @property {Geom3 | Group} geometry Posed.
 * @property {PreparedPart[]} parts Non-empty parts only.
 * @property {BoundsMm | null} box Around every part compared; `null` when there are none.
 * @property {readonly Geom3[]} holes A group's holes, taken out of its material parts' overlaps.
 */

/**
 * @param {OverlapSide} side
 * @param {OverlapOptions} options
 * @returns {PreparedSide}
 */
function prepare(side, options) {
  const pose = options.poses?.[side.id]
  const matrix = /** @type {any} */ (pose === undefined ? undefined : Array.from(pose))
  const geometry = matrix === undefined ? side.geometry : mapGeometry(side.geometry, (solid) => transforms.transform(matrix, solid))
  /** @type {{ part?: string, material: boolean, solid: Geom3 }[]} */
  let candidates
  if (!isGroup(geometry)) {
    candidates = [{ material: true, solid: geometry }]
  } else if (side.pieces !== undefined) {
    candidates = side.pieces.split(',').map((piece) => {
      const part = piece.trim()
      if (!Object.hasOwn(geometry.parts, part)) {
        throw new UserFacingError('overlaps/unknown-part', `${side.name} has no part named "${part}"; its parts are ${Object.keys(geometry.parts).join(', ')}.`)
      }
      return { part, material: true, solid: geometry.parts[part] }
    })
  } else {
    candidates = geometry.names.map((part) => ({ part, material: true, solid: geometry.parts[part] }))
    if (options.includeHidden === true) {
      for (const part of hiddenNamesOf(geometry)) candidates.push({ part, material: false, solid: geometry.parts[part] })
    }
  }
  /** @type {PreparedPart[]} */
  const parts = []
  /** @type {BoundsMm | null} */
  let box = null
  for (const candidate of candidates) {
    if (geom3.toPolygons(candidate.solid).length === 0) continue
    const partBox = memoBoundsOf(candidate.solid)
    // No material: a flat sheet, or a shell enclosing nothing. A BSP boolean reads an open sheet
    // as a half-space and would report half the other body as shared, so it never reaches one.
    if (partBox[1][0] - partBox[0][0] <= 0 || partBox[1][1] - partBox[0][1] <= 0 || partBox[1][2] - partBox[0][2] <= 0) continue
    if (Math.abs(measurements.measureVolume(candidate.solid)) <= OVERLAP_EPSILON_MM3) continue
    parts.push({ ...candidate, clearance: candidate.part?.startsWith(CLEARANCE_PREFIX) === true, box: partBox })
    box = box === null ? partBox : widen(box, partBox)
  }
  /** @type {BodyRef} */
  const ref = { id: side.id, name: side.name, ...(side.pieces === undefined ? {} : { pieces: side.pieces }) }
  return { ref, geometry, parts, box, holes: isGroup(geometry) ? geometry.holes : [] }
}

/** @param {BoundsMm} a @param {BoundsMm} b @returns {BoundsMm} */
function widen(a, b) {
  return [
    [Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1]), Math.min(a[0][2], b[0][2])],
    [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1]), Math.max(a[1][2], b[1][2])],
  ]
}

/** @param {BoundsMm} a @param {BoundsMm} b @returns {boolean} Whether the boxes share no volume. */
function apart(a, b) {
  for (let axis = 0; axis < 3; axis += 1) {
    if (a[0][axis] >= b[1][axis] || b[0][axis] >= a[1][axis]) return true
  }
  return false
}

/** @param {PreparedSide} side @param {PreparedPart} part @returns {PartRef} */
function partRef(side, part) {
  return {
    id: side.ref.id,
    name: side.ref.name,
    ...(part.part === undefined ? {} : { part: part.part }),
    ...(part.clearance ? { clearance: /** @type {true} */ (true) } : {}),
  }
}

/**
 * A side's material as one solid to measure a gap from: its material parts side by side (no union
 * needed, see the module comment), or the exact combine when the group has holes.
 *
 * @param {PreparedSide} side
 * @returns {Geom3 | null}
 */
function materialOf(side) {
  const material = side.parts.filter((part) => part.material)
  if (material.length === 0) return null
  if (side.holes.length > 0 && isGroup(side.geometry)) {
    return combine(side.geometry, material.map((part) => /** @type {string} */ (part.part)).join(','))
  }
  if (material.length === 1) return material[0].solid
  return geom3.create(material.flatMap((part) => geom3.toPolygons(part.solid)))
}

/**
 * Which of a side's material parts a point of its surface is on; `undefined` for a plain solid.
 *
 * @param {PreparedSide} side
 * @param {Vec3Mm} point
 * @returns {string | undefined}
 */
function partAt(side, point) {
  let best = Infinity
  /** @type {string | undefined} */
  let name
  const on = new Float64Array(3)
  for (const part of side.parts) {
    if (!part.material || part.part === undefined) continue
    // Nothing in a box farther than the best so far can be nearer.
    const outside = Math.hypot(...point.map((value, axis) => Math.max(part.box[0][axis] - value, 0, value - part.box[1][axis])))
    if (outside >= best) continue
    const distance = new TriangleTree(triangleSoup(part.solid)).closestPoint(point[0], point[1], point[2], best, on)
    if (distance < best) {
      best = distance
      name = part.part
    }
  }
  return name
}

/**
 * A smaller solid to intersect in place of one of side `a`'s parts, against one of side `b`'s
 * parts: it must hold every point of `a`'s part that could lie in `b`'s, posed as `a` is, so the
 * intersection is the same. `undefined` keeps the part itself. Kernel-internal (`TODO/FIND-perf-009`:
 * the tilt's exact check hands over each fixed part's piece of the moving body).
 *
 * @callback StandIn
 * @param {PartRef} a
 * @param {PartRef} b
 * @returns {Geom3 | undefined}
 */

/**
 * Every part of one side against every part of the other: the one intersection rule, for the
 * overlap report and for {@link hitsBetween}.
 *
 * @param {PreparedSide} a
 * @param {PreparedSide} b
 * @param {StandIn} [standIn]
 * @returns {{ overlaps: Overlap[], touches: Touch[], overlapping: boolean, touchedMaterial: boolean }}
 */
function intersectPair(a, b, standIn) {
  /** @type {Overlap[]} */
  const overlaps = []
  /** @type {Touch[]} */
  const touches = []
  let overlapping = false
  let touchedMaterial = false
  if (a.box !== null && b.box !== null && !apart(a.box, b.box)) {
    for (const partA of a.parts) {
      for (const partB of b.parts) {
        if (apart(partA.box, partB.box)) continue
        const minus = [...(partA.material ? a.holes : []), ...(partB.material ? b.holes : [])]
        const hit = intersectionOf(standIn?.(partRef(a, partA), partRef(b, partB)) ?? partA.solid, partB.solid, minus)
        if (hit === null) continue
        const material = partA.material && partB.material
        if (hit.volumeMm3 <= OVERLAP_EPSILON_MM3 || hit.thicknessMm < FLUSH_TOLERANCE_MM) {
          touches.push({ a: partRef(a, partA), b: partRef(b, partB), touching: true })
          if (material) touchedMaterial = true
          continue
        }
        overlaps.push({ a: partRef(a, partA), b: partRef(b, partB), volumeMm3: hit.volumeMm3, boundsMm: hit.boundsMm, geometry: hit.solid })
        if (material) overlapping = true
      }
    }
  }
  return { overlaps, touches, overlapping, touchedMaterial }
}

/**
 * @typedef {object} Hit
 * @property {PartRef} a The moving body's part.
 * @property {PartRef} b The part it runs into.
 * @property {number} volumeMm3
 * @property {Geom3} [geometry] The shared solid, with `geometry: true`.
 */

/**
 * What the moving bodies run into (`TODO/FIND-ui-178`): each moving side against each of the others,
 * by the same part and noise rules as {@link overlapsAmong}, and nothing else: no gaps are measured,
 * and moving bodies are not compared with each other.
 *
 * @param {readonly OverlapSide[]} moving
 * @param {readonly OverlapSide[]} others
 * @param {{ poses?: Record<string, ArrayLike<number>>, geometry?: boolean }} [options] `poses` turns
 *   or moves a side before comparing; `geometry` returns each shared solid.
 * @returns {Hit[]}
 */
export function hitsBetween(moving, others, options = {}) {
  const fixed = others.map((side) => prepare(side, options))
  /** @type {Hit[]} */
  const hits = []
  for (const side of moving) {
    const a = prepare(side, options)
    for (const b of fixed) {
      for (const overlap of intersectPair(a, b).overlaps) {
        hits.push({ a: overlap.a, b: overlap.b, volumeMm3: overlap.volumeMm3, ...(options.geometry === true ? { geometry: overlap.geometry } : {}) })
      }
    }
  }
  return hits
}

/**
 * @param {PreparedSide} a
 * @param {PreparedSide} b
 * @param {StandIn} [standIn]
 * @returns {OverlapPair}
 */
function pairOf(a, b, standIn) {
  const { overlaps, touches, overlapping, touchedMaterial } = intersectPair(a, b, standIn)
  /** @type {number | null} */
  let gapMm = null
  /** @type {{ onA: Vec3Mm, onB: Vec3Mm } | null} */
  let closestMm = null
  if (!overlapping) {
    if (touchedMaterial) {
      gapMm = 0
    } else {
      const solidA = materialOf(a)
      const solidB = materialOf(b)
      if (solidA !== null && solidB !== null) {
        const gap = minimumDistance(solidA, solidB)
        if (gap.distanceMm !== null) {
          gapMm = gap.distanceMm
          closestMm = { onA: gap.onAMm, onB: gap.onBMm }
        }
      }
    }
  }
  const touching = !overlapping && gapMm !== null && gapMm <= FLUSH_TOLERANCE_MM
  const onA = closestMm === null ? undefined : partAt(a, closestMm.onA)
  const onB = closestMm === null ? undefined : partAt(b, closestMm.onB)
  const closestParts =
    onA === undefined && onB === undefined ? {} : { closestParts: { ...(onA === undefined ? {} : { a: onA }), ...(onB === undefined ? {} : { b: onB }) } }
  return { a: a.ref, b: b.ref, overlapping, touching, overlaps, touches, gapMm, closestMm, ...closestParts }
}

/**
 * Where these bodies overlap, part by part, and the closest gap of every pair that does not.
 * See the module comment for the rules.
 *
 * @param {readonly OverlapSide[]} sides Two to {@link MAX_OVERLAP_BODIES}.
 * @param {OverlapOptions} [options]
 * @param {StandIn} [standIn] Kernel-internal: a smaller solid to intersect for a part pair. Gaps
 *   are still measured from the whole side.
 * @returns {OverlapReport}
 * @throws {UserFacingError} For a request {@link overlapRequestProblem} refuses, or a `pieces` name
 *   the group does not have.
 */
export function overlapsAmong(sides, options = {}, standIn = undefined) {
  const problem = overlapRequestProblem(sides, options)
  if (problem !== undefined) throw new UserFacingError(problem.code, problem.message)
  const prepared = sides.map((side) => prepare(side, options))
  /** @type {OverlapPair[]} */
  const pairs = []
  for (let i = 0; i < prepared.length; i += 1) {
    for (let j = i + 1; j < prepared.length; j += 1) pairs.push(pairOf(prepared[i], prepared[j], standIn))
  }
  return { pairs, overlaps: pairs.flatMap((pair) => pair.overlaps) }
}

/**
 * A report ready to cross the worker boundary: each overlap's solid packed into typed arrays, which
 * the sender transfers. `overlaps` holds the same packed objects as `pairs`, so each crosses once.
 *
 * @param {OverlapReport} report
 * @returns {PackedOverlapReport}
 */
export function packOverlapReport(report) {
  return mapReport(report, (solid) => packGeometry(solid))
}

/**
 * The inverse of {@link packOverlapReport}: every overlap's solid unpacked into a kernel solid.
 *
 * @param {PackedOverlapReport} packed
 * @returns {OverlapReport}
 */
export function unpackOverlapReport(packed) {
  return mapReport(packed, (solid) => /** @type {Geom3} */ (unpackGeometry(solid)))
}

/**
 * @template F, T
 * @param {OverlapReportOf<F>} report
 * @param {(geometry: F) => T} fn
 * @returns {OverlapReportOf<T>}
 */
function mapReport(report, fn) {
  const pairs = report.pairs.map((pair) => ({ ...pair, overlaps: pair.overlaps.map((overlap) => ({ ...overlap, geometry: fn(overlap.geometry) })) }))
  return { pairs, overlaps: pairs.flatMap((pair) => pair.overlaps) }
}
