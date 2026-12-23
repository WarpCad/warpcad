// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The angle at which a part standing on a flat, level surface tips over (`TODO/ai-085`).
 *
 * ## What is measured
 *
 * - **The surface** is the plane z = the body's lowest z, the body standing as modelled (Z up).
 * - **The contacts** are the vertices of the closed shells `massPropertiesOf` measures
 *   ({@link closedShellsOf}) within {@link CONTACT_TOLERANCE_MM} of that plane, the flush
 *   tolerance of `core-111`.
 * - **The base** (support polygon) is the 2D convex hull of the contacts in XY. One point and a
 *   line are bases too, and say so.
 * - **The centre of mass** is the solid centroid (uniform density), or the mass-weighted point of
 *   `pointMasses` when they are given (the whole weight, the part's own included).
 *
 * ## The angle
 *
 * Over each base edge, d is the XY distance from the centre of mass to the edge's line, positive
 * inside the base, and h the centre of mass's height above the surface. Turning the part about that
 * edge by atan2(d, h) brings the centre of mass straight over it: that is the tip angle. d / h (its
 * tangent) is the `pushFraction`: the sideways push at the centre of mass's height, as a fraction of
 * the part's weight, that starts it over that edge. A negative d means the centre of mass is already
 * outside the base: the part falls, and its angle is negative by how far past the edge it is.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure). Units: millimetres, degrees; every
 * point in world millimetres; directions as XY unit vectors.
 *
 * @module core/analysis/tipping
 */

import modeling from '@jscad/modeling'

import { closedShellsOf, massPropertiesOf } from './massProperties.js'

const { geometries } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../kernel/group.js').Group} Group */
/** @typedef {[number, number, number]} Vec3Mm */
/** @typedef {[number, number]} Vec2 */

/** How far above the lowest point a vertex still touches the surface, mm (`core-111`'s flush tolerance). */
export const CONTACT_TOLERANCE_MM = 0.01
/** Two contacts closer than this in XY are one point, mm. */
const SAME_POINT_MM = 1e-6
/** A contact within this of the line through its neighbours does not make a corner of the base, mm. */
const COLLINEAR_MM = 1e-6
const DEG = 180 / Math.PI

/**
 * @typedef {object} PointMass
 * @property {number} massKg A weight, kilograms, greater than zero.
 * @property {Vec3Mm} positionMm Where it sits, world mm.
 */

/**
 * @typedef {object} TipDirection
 * @property {Vec2} vectorXY A world XY unit vector the part goes towards, or `[0, 0]` when it can go any way.
 * @property {string} words The same in words: "towards −X", "towards +X and −Y, 30° off +X".
 */

/**
 * @typedef {object} TipEdge One way the part can tip.
 * @property {'edge' | 'end'} kind `edge`: about a side of the base; `end`: over one end of a line
 *   base, about the horizontal axis through `pointMm` square to the line.
 * @property {Vec3Mm} [fromMm] An `edge`'s start, on the surface, world mm (the base runs anticlockwise seen from above).
 * @property {Vec3Mm} [toMm] An `edge`'s end, on the surface, world mm.
 * @property {Vec3Mm} [pointMm] An `end`'s pivot point, on the surface, world mm.
 * @property {number} lengthMm The edge's length, mm (0 for an `end`).
 * @property {number} distanceMm d: from the centre of mass to the edge's line in XY, positive inside the base, mm.
 * @property {number} tipAngleDeg atan2(d, h), degrees; negative when the centre of mass is already past it.
 * @property {number} pushFraction d / h: the sideways push at the centre of mass's height, as a fraction of the weight, that starts it over this edge.
 * @property {TipDirection} towards The way the part goes over this edge.
 */

/**
 * @typedef {object} Tipping
 * @property {true} ok
 * @property {number} surfaceZMm The surface the part stands on, world z, mm.
 * @property {number} contactCount Distinct contact points in XY.
 * @property {{ kind: 'polygon' | 'line' | 'point', pointsMm: Vec3Mm[], areaMm2: number }} base The support
 *   polygon's corners anticlockwise seen from above (two for a line, one for a point), world mm on the surface.
 * @property {Vec3Mm} centreOfMassMm World mm.
 * @property {number} heightMm h: the centre of mass above the surface, mm.
 * @property {'stands' | 'balances' | 'falls'} verdict `balances` when the centre of mass is within
 *   {@link CONTACT_TOLERANCE_MM} of the critical edge's line (a point or line base it sits over).
 * @property {number} tipAngleDeg The smallest tip angle, degrees (0 balanced, negative when it falls).
 * @property {number} pushFraction The critical edge's d / h.
 * @property {TipDirection} tipsTowards The way it goes first.
 * @property {TipEdge} [critical] The edge it goes over first; absent for a point base.
 * @property {TipEdge[]} edges Every way it can tip, smallest angle first.
 * @property {string} [note] A sentence for a point or line base.
 */

/** @typedef {Tipping | { ok: false, reason: string }} TippingResult */

/** @param {number} value @returns {number} Never `-0`. */
const clean = (value) => value + 0

/**
 * @param {Vec2} o
 * @param {Vec2} a
 * @param {Vec2} b
 * @returns {number} Twice the signed area of o, a, b: positive when b is left of o → a.
 */
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/**
 * The convex hull of points in XY, anticlockwise, by Andrew's monotone chain; a corner within
 * {@link COLLINEAR_MM} of the line through its neighbours is dropped.
 *
 * @param {Vec2[]} points Distinct.
 * @returns {Vec2[]}
 */
function convexHullXY(points) {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1])
  if (sorted.length <= 1) return sorted
  /** @param {Vec2[]} chain @param {Vec2} point */
  const turnsLeft = (chain, point) => {
    const a = chain[chain.length - 2]
    const b = chain[chain.length - 1]
    const span = Math.hypot(point[0] - a[0], point[1] - a[1])
    return cross(a, b, point) > COLLINEAR_MM * span
  }
  /** @type {Vec2[]} */
  const lower = []
  for (const point of sorted) {
    while (lower.length >= 2 && !turnsLeft(lower, point)) lower.pop()
    lower.push(point)
  }
  /** @type {Vec2[]} */
  const upper = []
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index]
    while (upper.length >= 2 && !turnsLeft(upper, point)) upper.pop()
    upper.push(point)
  }
  lower.pop()
  upper.pop()
  const hull = [...lower, ...upper]
  return hull.length === 0 ? [sorted[0]] : hull
}

/**
 * A direction in XY in words, by its axes: "towards −X", or "towards +X and −Y, 30° off +X" when it
 * is more than half a degree off an axis.
 *
 * @param {Vec2} vector A unit vector, or `[0, 0]`.
 * @returns {string}
 */
export function directionWords(vector) {
  const [x, y] = vector
  if (Math.hypot(x, y) < 1e-12) return 'any way'
  const xWord = `${x >= 0 ? '+' : '−'}X`
  const yWord = `${y >= 0 ? '+' : '−'}Y`
  const offX = Math.atan2(Math.abs(y), Math.abs(x)) * DEG
  if (offX <= 0.5) return `towards ${xWord}`
  if (offX >= 89.5) return `towards ${yWord}`
  const [major, minor, off] = offX <= 45 ? [xWord, yWord, offX] : [yWord, xWord, 90 - offX]
  return `towards ${major} and ${minor}, ${Math.round(off * 10) / 10}° off ${major}`
}

/** @param {Vec2} vector @returns {TipDirection} */
const direction = (vector) => ({ vectorXY: [clean(vector[0]), clean(vector[1])], words: directionWords(vector) })

/**
 * How a part standing on its lowest points, on a flat and level surface, tips over: its base, its
 * centre of mass, and the tip angle over each base edge, smallest first. Refused with a sentence,
 * never NaN: a body that is not a closed solid (`massPropertiesOf`'s sentence), a flat sheet with
 * no height to tip, a centre of mass below the surface.
 *
 * @param {Geom3 | Group} geometry Document millimetres, Z up.
 * @param {{ pointMasses?: PointMass[] }} [options] The whole weight as point masses; absent, the
 *   solid centroid (uniform density).
 * @returns {TippingResult}
 */
export function tippingOf(geometry, options = {}) {
  const measured = massPropertiesOf(geometry)
  if (!measured.ok) return measured
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return closed

  // The surface, and the vertices that touch it.
  let surfaceZ = Infinity
  /** @type {Vec3Mm[]} */
  const vertices = []
  for (const shell of closed.shells) {
    for (const polygon of geometries.geom3.toPolygons(shell)) {
      for (const vertex of polygon.vertices) {
        vertices.push([vertex[0], vertex[1], vertex[2]])
        if (vertex[2] < surfaceZ) surfaceZ = vertex[2]
      }
    }
  }
  if (!Number.isFinite(surfaceZ)) return { ok: false, reason: 'It has no solid geometry to measure.' }
  /** @type {Vec2[]} */
  const contacts = []
  const seen = new Set()
  for (const vertex of vertices) {
    if (vertex[2] > surfaceZ + CONTACT_TOLERANCE_MM) continue
    const key = `${Math.round(vertex[0] / SAME_POINT_MM)},${Math.round(vertex[1] / SAME_POINT_MM)}`
    if (seen.has(key)) continue
    seen.add(key)
    contacts.push([vertex[0], vertex[1]])
  }

  // The centre of mass.
  /** @type {Vec3Mm} */
  let centre = [measured.centroidMm[0], measured.centroidMm[1], measured.centroidMm[2]]
  const masses = options.pointMasses ?? []
  if (masses.length > 0) {
    const total = masses.reduce((sum, entry) => sum + entry.massKg, 0)
    if (!(total > 0)) return { ok: false, reason: 'The masses weigh nothing: give each a weight in kilograms greater than zero.' }
    centre = /** @type {Vec3Mm} */ ([0, 1, 2].map((axis) => masses.reduce((sum, entry) => sum + entry.massKg * entry.positionMm[axis], 0) / total))
  }
  const height = centre[2] - surfaceZ
  if (height < -CONTACT_TOLERANCE_MM) {
    return {
      ok: false,
      reason: `The centre of mass is ${Math.round(-height * 100) / 100} mm below the surface the part stands on, which cannot be: check the masses' positions (world millimetres, Z up).`,
    }
  }
  if (height <= CONTACT_TOLERANCE_MM) {
    return { ok: false, reason: 'It is a flat sheet: its centre of mass is on the surface it lies on, so it has no height to tip over.' }
  }

  const hull = convexHullXY(contacts)
  /** @type {Vec2} */
  const c = [centre[0], centre[1]]
  /** @param {Vec2} point @returns {Vec3Mm} */
  const onSurface = (point) => [clean(point[0]), clean(point[1]), clean(surfaceZ)]

  /**
   * @param {Vec2} from
   * @param {Vec2} to
   * @returns {TipEdge}
   */
  const sideOf = (from, to) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    /** @type {Vec2} */
    const inward = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length]
    const d = inward[0] * (c[0] - from[0]) + inward[1] * (c[1] - from[1])
    return {
      kind: 'edge',
      fromMm: onSurface(from),
      toMm: onSurface(to),
      lengthMm: length,
      distanceMm: clean(d),
      tipAngleDeg: clean(Math.atan2(d, height) * DEG),
      pushFraction: clean(d / height),
      towards: direction([-inward[0], -inward[1]]),
    }
  }

  /** @type {Tipping['base']} */
  let base
  /** @type {TipEdge[]} */
  let edges
  /** @type {string | undefined} */
  let note
  /** @type {Pick<Tipping, 'tipAngleDeg' | 'pushFraction' | 'tipsTowards' | 'verdict'> & { critical?: TipEdge }} */
  let answer

  if (hull.length === 1) {
    // On one point: over it it balances, anywhere else it is already falling.
    base = { kind: 'point', pointsMm: [onSurface(hull[0])], areaMm2: 0 }
    edges = []
    const offset = Math.hypot(c[0] - hull[0][0], c[1] - hull[0][1])
    note =
      'It stands on a single point, so it balances at best and tips at 0°: any push sends it over. A round part (a sphere, a cone on its side) rolls rather than tips.'
    answer =
      offset <= CONTACT_TOLERANCE_MM
        ? { verdict: 'balances', tipAngleDeg: 0, pushFraction: 0, tipsTowards: direction([0, 0]) }
        : {
            verdict: 'falls',
            tipAngleDeg: clean(-Math.atan2(offset, height) * DEG),
            pushFraction: clean(-offset / height),
            tipsTowards: direction([(c[0] - hull[0][0]) / offset, (c[1] - hull[0][1]) / offset]),
          }
  } else {
    if (hull.length === 2) {
      // On a line: both sides of it, and over each end along it.
      const [a, b] = hull
      base = { kind: 'line', pointsMm: [onSurface(a), onSurface(b)], areaMm2: 0 }
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      /** @param {Vec2} at @param {Vec2} other @returns {TipEdge} */
      const endOf = (at, other) => {
        /** @type {Vec2} */
        const along = [(other[0] - at[0]) / length, (other[1] - at[1]) / length]
        const d = along[0] * (c[0] - at[0]) + along[1] * (c[1] - at[1])
        return {
          kind: 'end',
          pointMm: onSurface(at),
          lengthMm: 0,
          distanceMm: clean(d),
          tipAngleDeg: clean(Math.atan2(d, height) * DEG),
          pushFraction: clean(d / height),
          towards: direction([-along[0], -along[1]]),
        }
      }
      edges = [sideOf(a, b), sideOf(b, a), endOf(a, b), endOf(b, a)]
      note =
        'It stands on a line, so across the line it balances at best and tips at 0°; along the line each end still has its own angle. A round part lying on its side (a cylinder) rolls rather than tips.'
    } else {
      let twiceArea = 0
      for (let index = 0; index < hull.length; index += 1) {
        const p = hull[index]
        const q = hull[(index + 1) % hull.length]
        twiceArea += p[0] * q[1] - q[0] * p[1]
      }
      base = { kind: 'polygon', pointsMm: hull.map(onSurface), areaMm2: twiceArea / 2 }
      edges = hull.map((point, index) => sideOf(point, hull[(index + 1) % hull.length]))
    }
    edges.sort((p, q) => p.tipAngleDeg - q.tipAngleDeg)
    const critical = edges[0]
    const verdict = critical.distanceMm < -CONTACT_TOLERANCE_MM ? 'falls' : critical.distanceMm <= CONTACT_TOLERANCE_MM ? 'balances' : 'stands'
    answer = { verdict, tipAngleDeg: critical.tipAngleDeg, pushFraction: critical.pushFraction, tipsTowards: critical.towards, critical }
  }

  return {
    ok: true,
    surfaceZMm: clean(surfaceZ),
    contactCount: contacts.length,
    base,
    centreOfMassMm: [clean(centre[0]), clean(centre[1]), clean(centre[2])],
    heightMm: height,
    ...answer,
    edges,
    ...(note === undefined ? {} : { note }),
  }
}
