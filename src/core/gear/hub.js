// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shaft attachments for the gear recipes (TODO/core-048): the one place that reads the
 * `boreFit` / `dFlatMm` / `keywayMm` / `nutTrap` / `hub` / `setScrew` / `lighteningHoles`
 * params, checks them, and turns them into a small plan of millimetre numbers and 2D loops.
 * The recipes use it to refuse a bad request by name and to decide which named parts a gear
 * has; the kernel (`src/core/kernel/shaft.js`) uses it to build them.
 *
 * ## Frame
 *
 * The gear's axis is Z. A **side** is `'top'` (+Z) or `'bottom'` (−Z). Angles are degrees,
 * CCW seen from +Z, from +X. `boreAngleDeg` turns the whole shaft: the D-flat is at that
 * angle, the keyway is **opposite** it (so the two can be combined without meeting), and a
 * nut trap's corners and a set screw (unless it names its own `angleDeg`) follow it.
 *
 * ## Walls
 *
 * Nothing may come within {@link MIN_WALL_MM} of anything else, and the bore (keyway
 * included) and the lightening holes keep `rootMarginMm` — one module, from the recipes —
 * inside the root circle.
 *
 * ## A cone (TODO/core-087)
 *
 * A bevel gear narrows from its large end (`'top'`) to its small end (`'bottom'`), so its
 * recipe passes `cone`: the root circle and margin at the top face, `rootRadiusMm` and
 * `rootMarginMm` being the bottom face's, with the cut limit running linearly between them.
 * Then only the top face takes a hub (bounded by the top root circle) or a nut trap, a nut
 * trap must fit inside the cut limit at its own floor wherever that falls inside the body,
 * and lightening holes are refused: a straight hole through a conical web crosses the flanks.
 * The bore runs the whole length, so it stays bounded by the bottom (smallest) root circle.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/gear/hub
 */

import { FIT_CLEARANCE_MM } from '../kernel/tables/fit-clearances.js'
import { nutSpecs } from '../kernel/tables/nut-specs.js'
import { metricFitDiameterMm } from '../kernel/tables/screw-specs.js'
import { GearParameterError } from './dimensions.js'

/** @typedef {[number, number]} Vec2Mm */
/** @typedef {'top' | 'bottom'} ShaftSide */

/**
 * @typedef {object} ShaftBore
 * @property {number} radiusMm Half the cut diameter, fit clearance included.
 * @property {number | null} flatMm Distance from the axis to the D-flat.
 * @property {{ widthMm: number, depthMm: number } | null} keyway
 * @property {number} angleDeg
 * @property {number} maxRadiusMm The farthest the cut reaches from the axis.
 */

/** @typedef {{ side: ShaftSide, radiusMm: number, lengthMm: number }} ShaftHub */

/**
 * @typedef {object} ShaftPocket A nut trap on a face, on the axis.
 * @property {4 | 6} corners
 * @property {number} acrossFlatsMm
 * @property {number} circumradiusMm
 * @property {number} depthMm
 * @property {ShaftSide} side
 * @property {number} angleDeg
 */

/**
 * @typedef {object} ShaftSetScrew A radial hole through a hub into the bore.
 * @property {ShaftSide} side The hub it goes through.
 * @property {number} angleDeg
 * @property {number} holeRadiusMm
 * @property {number} axisHeightMm Above the gear face the hub stands on.
 * @property {number} reachMm How far the cutter runs from the axis — past the hub.
 * @property {number} hubLengthMm
 * @property {{ centerRadiusMm: number, thicknessMm: number, widthMm: number, bottomMm: number, topMm: number } | null} slot
 *   The nut's slot, open at the hub's end; heights are above the gear face, `topMm` past it.
 */

/**
 * @typedef {object} ShaftPlan
 * @property {ShaftBore | null} bore
 * @property {ShaftHub[]} hubs Bottom first.
 * @property {ShaftPocket | null} pocket
 * @property {ShaftSetScrew | null} setScrew
 * @property {{ count: number, radiusMm: number, onRadiusMm: number } | null} lightening
 */

/** The thinnest wall any two features may leave between them — one nozzle width. */
export const MIN_WALL_MM = 0.4

/** Most lightening holes one gear takes: a cap on the work a hostile record can ask for. */
const MAX_LIGHTENING_HOLES = 48

/** Longest hub, mm — the gear's own thickness cap. */
const MAX_HUB_LENGTH_MM = 1000

/** The shaft params past `boreMm`; any one of them leaves the plain-gear expansion. */
export const SHAFT_PARAMS = Object.freeze(
  /** @type {const} */ (['boreFit', 'boreAngleDeg', 'dFlatMm', 'keywayMm', 'nutTrap', 'hub', 'setScrew', 'lighteningHoles'])
)

const DEG_TO_RAD = Math.PI / 180
const SAME_POINT_MM = 1e-9

/** A shaft or hub feature that cannot be built. `param` names the offending value. */
export class GearShaftError extends GearParameterError {
  /**
   * @param {string} message
   * @param {string} param
   */
  constructor(message, param) {
    super(message)
    this.name = 'GearShaftError'
    /** @type {string} */
    this.param = param
  }
}

/**
 * @param {Record<string, unknown>} params
 * @returns {boolean} Whether any shaft param past `boreMm` is given.
 */
export function hasShaftFeatures(params) {
  return SHAFT_PARAMS.some((key) => params[key] !== undefined)
}

/**
 * @typedef {object} ShaftCone A gear that narrows from its top face to its bottom one.
 * @property {number} topRootRadiusMm The root circle at the top face; `rootRadiusMm` is the bottom's.
 * @property {number} topRootMarginMm The margin kept inside it there.
 */

/**
 * Check the shaft params and resolve them into millimetres.
 *
 * @param {Record<string, unknown>} params `boreMm` and {@link SHAFT_PARAMS}; others are ignored.
 * @param {{ op: string, thicknessMm: number, rootRadiusMm: number, rootMarginMm: number, cone?: ShaftCone }} gear
 *   `op` prefixes every message; the root circle bounds what may be cut, less the margin.
 *   `cone` makes it a bevel gear's (see the module doc).
 * @returns {ShaftPlan}
 * @throws {GearShaftError}
 */
export function shaftPlan(params, { op, thicknessMm, rootRadiusMm, rootMarginMm, cone }) {
  /** @type {(param: string, reason: string) => never} */
  const refuse = (param, reason) => {
    throw new GearShaftError(`${op}: ${param} ${reason}`, param)
  }
  const read = reader(refuse)
  const cutLimitMm = rootRadiusMm - rootMarginMm
  const mm = (/** @type {number} */ value) => `${value.toFixed(3)} mm`
  /** The cut limit `heightMm` above the bottom face: constant, or linear up a cone. */
  const cutLimitAt = (/** @type {number} */ heightMm) => {
    if (!cone) return cutLimitMm
    const t = heightMm / thicknessMm
    const topMm = cone.topRootRadiusMm - cone.topRootMarginMm
    if (!(t > 0)) return cutLimitMm
    if (t >= 1) return topMm
    return cutLimitMm * (1 - t) + topMm * t
  }
  const hubRootRadiusMm = cone ? cone.topRootRadiusMm : rootRadiusMm

  if (cone && params.lighteningHoles !== undefined) {
    refuse('lighteningHoles', 'would cross the flanks — a straight hole through a bevel gear’s conical web; a bevel gear takes none')
  }

  // The bore.
  const boreMm = params.boreMm === undefined ? 0 : read.number(params.boreMm, 'boreMm', { min: 0 })
  if (!(boreMm > 0)) {
    for (const key of /** @type {const} */ (['boreFit', 'boreAngleDeg', 'dFlatMm', 'keywayMm'])) {
      if (params[key] !== undefined) refuse(key, 'shapes the bore — give boreMm too')
    }
  }
  const angleDeg = params.boreAngleDeg === undefined ? 0 : read.number(params.boreAngleDeg, 'boreAngleDeg')
  /** @type {ShaftBore | null} */
  let bore = null
  if (boreMm > 0) {
    const fit = params.boreFit === undefined ? undefined : read.fit(params.boreFit, 'boreFit')
    const radiusMm = (boreMm + (fit ? FIT_CLEARANCE_MM[fit] : 0)) / 2
    if (radiusMm > cutLimitMm) {
      refuse('boreMm', `${boreMm} comes within ${mm(rootMarginMm)} of the root circle (radius ${mm(rootRadiusMm)})`)
    }
    let flatMm = null
    if (params.dFlatMm !== undefined) {
      const depth = read.number(params.dFlatMm, 'dFlatMm', { above: 0 })
      if (!(depth < radiusMm)) refuse('dFlatMm', `${depth} must be less than the bore radius (${mm(radiusMm)})`)
      flatMm = radiusMm - depth
    }
    let keyway = null
    let maxRadiusMm = radiusMm
    if (params.keywayMm !== undefined) {
      const given = read.object(params.keywayMm, 'keywayMm', ['width', 'depth'])
      const widthMm = read.number(given.width, 'keywayMm.width', { above: 0 })
      const depthMm = read.number(given.depth, 'keywayMm.depth', { above: 0 })
      if (!(widthMm < 2 * radiusMm)) refuse('keywayMm.width', `${widthMm} must be less than the bore (${mm(2 * radiusMm)})`)
      maxRadiusMm = Math.hypot(radiusMm + depthMm, widthMm / 2)
      if (maxRadiusMm > cutLimitMm) {
        refuse('keywayMm.depth', `${depthMm} comes within ${mm(rootMarginMm)} of the root circle (radius ${mm(rootRadiusMm)})`)
      }
      keyway = { widthMm, depthMm }
    }
    bore = { radiusMm, flatMm, keyway, angleDeg, maxRadiusMm }
  }
  const boreReachMm = bore ? bore.maxRadiusMm : 0

  // The hub, or one on each face.
  /** @type {ShaftHub[]} */
  const hubs = []
  if (params.hub !== undefined) {
    const given = read.object(params.hub, 'hub', ['diameterMm', 'lengthMm', 'side'])
    const diameterMm = read.number(given.diameterMm, 'hub.diameterMm', { above: 0 })
    const lengthMm = read.number(given.lengthMm, 'hub.lengthMm', { above: 0 })
    if (lengthMm > MAX_HUB_LENGTH_MM) refuse('hub.lengthMm', `must be ${MAX_HUB_LENGTH_MM} or less, got ${lengthMm}`)
    const side = given.side === undefined ? 'top' : read.oneOf(given.side, 'hub.side', ['top', 'bottom', 'both'])
    if (cone && side !== 'top') {
      refuse('hub.side', `must be 'top' on a bevel gear — its hub stands behind the large end, got ${side}`)
    }
    const radiusMm = diameterMm / 2
    if (bore && radiusMm < boreReachMm + MIN_WALL_MM) {
      refuse('hub.diameterMm', `${diameterMm} leaves the hub no wall round the bore (at least ${mm(2 * (boreReachMm + MIN_WALL_MM))})`)
    }
    if (radiusMm > hubRootRadiusMm - MIN_WALL_MM) {
      refuse(
        'hub.diameterMm',
        `${diameterMm} does not fit inside the root circle${cone ? ' at the large end' : ''} (at most ${mm(2 * (hubRootRadiusMm - MIN_WALL_MM))})`
      )
    }
    for (const s of /** @type {const} */ (['bottom', 'top'])) {
      if (side === s || side === 'both') hubs.push({ side: s, radiusMm, lengthMm })
    }
  }
  const hubOn = (/** @type {ShaftSide} */ side) => hubs.find((hub) => hub.side === side)

  // The nut trap on a face.
  /** @type {ShaftPocket | null} */
  let pocket = null
  if (params.nutTrap !== undefined) {
    const given = read.object(params.nutTrap, 'nutTrap', ['spec', 'shape', 'side', 'fit', 'depthMm'])
    const nut = nutSpecs[read.size(given.spec, 'nutTrap.spec', (key) => Object.hasOwn(nutSpecs, key))]
    const shape = given.shape === undefined ? 'hex' : read.oneOf(given.shape, 'nutTrap.shape', ['hex', 'square'])
    const side = given.side === undefined ? 'top' : read.oneOf(given.side, 'nutTrap.side', ['top', 'bottom'])
    if (cone && side !== 'top') {
      refuse('nutTrap.side', `must be 'top' on a bevel gear — the small end narrows toward the apex and has no face to hold a nut, got ${side}`)
    }
    const fit = given.fit === undefined ? 'close' : read.fit(given.fit, 'nutTrap.fit')
    const acrossFlatsMm = nut.acrossFlatsMm + FIT_CLEARANCE_MM[fit]
    const depthMm = given.depthMm === undefined ? nut.heightMm : read.number(given.depthMm, 'nutTrap.depthMm', { above: 0 })
    const corners = shape === 'hex' ? 6 : 4
    const circumradiusMm = acrossFlatsMm / 2 / Math.cos(Math.PI / corners)
    const hub = hubOn(side)
    if (bore && acrossFlatsMm / 2 <= boreReachMm) {
      refuse('nutTrap.spec', `${String(given.spec)} is no wider than the bore (${mm(2 * boreReachMm)}) — use a larger nut or a smaller bore`)
    }
    // On a cone the face a trap opens in is the top one, where the gear is widest.
    const roomMm = hub ? hub.radiusMm - MIN_WALL_MM : cutLimitAt(thicknessMm)
    if (circumradiusMm > roomMm) {
      refuse('nutTrap.spec', `${String(given.spec)} (${mm(2 * circumradiusMm)} across corners) does not fit in the ${hub ? 'hub' : 'gear'}`)
    }
    const axialMm = (hub?.lengthMm ?? 0) + thicknessMm
    // A cone narrows below its top face: the trap must still fit where its floor is.
    const floorMm = axialMm - depthMm
    if (cone && floorMm < thicknessMm && circumradiusMm > cutLimitAt(floorMm)) {
      refuse(
        'nutTrap.depthMm',
        `${depthMm} runs the ${String(given.spec)} trap (${mm(2 * circumradiusMm)} across corners) out of the narrowing gear — ` +
          `it is ${mm(2 * cutLimitAt(floorMm))} across there; make it shallower or use a smaller nut`
      )
    }
    if (depthMm > axialMm - MIN_WALL_MM) {
      refuse('nutTrap.depthMm', `${depthMm} must leave a floor — at most ${mm(axialMm - MIN_WALL_MM)} on this face`)
    }
    pocket = { corners, acrossFlatsMm, circumradiusMm, depthMm, side, angleDeg }
  }

  // The set screw through a hub.
  /** @type {ShaftSetScrew | null} */
  let setScrew = null
  if (params.setScrew !== undefined) {
    const given = read.object(params.setScrew, 'setScrew', ['spec', 'angleDeg', 'nutTrap'])
    const hub = hubOn('top') ?? hubOn('bottom')
    if (!hub) refuse('setScrew', 'needs a hub to go through — without one it would have to be drilled through the teeth')
    if (!bore) refuse('setScrew', 'presses on a shaft — give boreMm too')
    const key = read.size(
      given.spec,
      'setScrew.spec',
      (size) => metricFitDiameterMm(size) !== undefined && Object.hasOwn(nutSpecs, size)
    )
    if (given.nutTrap !== undefined && typeof given.nutTrap !== 'boolean') {
      refuse('setScrew.nutTrap', `must be true or false, got ${String(given.nutTrap)}`)
    }
    const trapped = given.nutTrap === true
    const holes = /** @type {NonNullable<ReturnType<typeof metricFitDiameterMm>>} */ (metricFitDiameterMm(key))
    // With a nut the screw passes freely into it; without one it cuts its own thread.
    const holeRadiusMm = (trapped ? holes.close : holes.tap) / 2
    const screwAngleDeg = given.angleDeg === undefined ? angleDeg : read.number(given.angleDeg, 'setScrew.angleDeg')
    const insideMm = bore.flatMm ?? bore.radiusMm
    if (!(holeRadiusMm < insideMm)) {
      refuse('setScrew.spec', `${String(given.spec)} is too large for a ${mm(2 * bore.radiusMm)} bore`)
    }
    if (pocket && pocket.side === hub.side) {
      if (cone) {
        refuse('nutTrap', `would open in the end of the set screw's hub, the only face a bevel gear has for one — drop it, or give the set screw its own nut (setScrew.nutTrap)`)
      }
      refuse('nutTrap.side', `'${pocket.side}' is the set screw's hub — put the nut trap on the other face`)
    }
    const axisHeightMm = hub.lengthMm / 2
    const nut = nutSpecs[key]
    const halfAxialMm = trapped ? nut.acrossCornersMm / 2 : holeRadiusMm
    if (axisHeightMm - halfAxialMm < MIN_WALL_MM) {
      refuse('hub.lengthMm', `${hub.lengthMm} is too short for the set screw (at least ${mm(2 * (halfAxialMm + MIN_WALL_MM))})`)
    }
    let slot = null
    if (trapped) {
      const widthMm = nut.acrossFlatsMm + FIT_CLEARANCE_MM.close
      const thickMm = nut.heightMm + FIT_CLEARANCE_MM.close
      const centerRadiusMm = (boreReachMm + hub.radiusMm) / 2
      const fitsWall = hub.radiusMm - boreReachMm >= thickMm + 2 * MIN_WALL_MM
      const cornerMm = Math.hypot(centerRadiusMm + thickMm / 2, widthMm / 2)
      if (!fitsWall || cornerMm > hub.radiusMm - MIN_WALL_MM) {
        refuse('hub.diameterMm', `${2 * hub.radiusMm} is too small to hold the set screw's ${String(given.spec)} nut`)
      }
      slot = { centerRadiusMm, thicknessMm: thickMm, widthMm, bottomMm: axisHeightMm - halfAxialMm, topMm: hub.lengthMm + 1 }
    }
    if (bore.keyway) {
      // The hole's window must fall on the round (or flat) bore, not across the keyway's sides.
      const apart = Math.abs(((((screwAngleDeg - bore.angleDeg) % 360) + 360) % 360) - 180) * DEG_TO_RAD
      const half = (/** @type {number} */ offset) => Math.asin(Math.min(1, offset / bore.radiusMm))
      if (apart < half(bore.keyway.widthMm / 2) + half(holeRadiusMm) + DEG_TO_RAD) {
        refuse('setScrew.angleDeg', `${screwAngleDeg} runs the screw into the keyway — turn it away`)
      }
    }
    setScrew = {
      side: hub.side,
      angleDeg: screwAngleDeg,
      holeRadiusMm,
      axisHeightMm,
      reachMm: hub.radiusMm + 1,
      hubLengthMm: hub.lengthMm,
      slot,
    }
  }

  // The ring of holes in the web.
  let lightening = null
  if (params.lighteningHoles !== undefined) {
    const given = read.object(params.lighteningHoles, 'lighteningHoles', ['count', 'diameterMm', 'onRadiusMm'])
    const count = read.number(given.count, 'lighteningHoles.count', { above: 0 })
    if (!Number.isInteger(count) || count > MAX_LIGHTENING_HOLES) {
      refuse('lighteningHoles.count', `must be a whole number from 1 to ${MAX_LIGHTENING_HOLES}, got ${count}`)
    }
    const radiusMm = read.number(given.diameterMm, 'lighteningHoles.diameterMm', { above: 0 }) / 2
    const onRadiusMm = read.number(given.onRadiusMm, 'lighteningHoles.onRadiusMm', { above: 0 })
    if (onRadiusMm + radiusMm > cutLimitMm) {
      refuse('lighteningHoles.onRadiusMm', `${onRadiusMm} brings the holes within ${mm(rootMarginMm)} of the root circle`)
    }
    const innerMm = Math.max(boreReachMm, ...hubs.map((hub) => hub.radiusMm), pocket?.circumradiusMm ?? 0)
    if (onRadiusMm - radiusMm < innerMm + MIN_WALL_MM) {
      refuse('lighteningHoles.onRadiusMm', `${onRadiusMm} runs the holes into the bore, hub or nut trap (reach ${mm(innerMm)})`)
    }
    if (count > 1 && 2 * onRadiusMm * Math.sin(Math.PI / count) < 2 * radiusMm + MIN_WALL_MM) {
      refuse('lighteningHoles.count', `${count} holes of ${mm(2 * radiusMm)} overlap on that circle`)
    }
    lightening = { count, radiusMm, onRadiusMm }
  }

  return { bore, hubs, pocket, setScrew, lightening }
}

/**
 * Readers for untrusted values; each refuses by name.
 *
 * @param {(param: string, reason: string) => never} refuse
 */
function reader(refuse) {
  /**
   * @template {string} T
   * @param {unknown} value
   * @param {string} name
   * @param {readonly T[]} allowed
   * @returns {T}
   */
  const oneOf = (value, name, allowed) => {
    if (!allowed.includes(/** @type {T} */ (value))) {
      refuse(name, `must be ${allowed.map((a) => `'${a}'`).join(' or ')}, got ${String(value)}`)
    }
    return /** @type {T} */ (value)
  }
  return {
    oneOf,
    /** @param {unknown} value @param {string} name */
    fit: (value, name) => oneOf(value, name, /** @type {const} */ (['close', 'loose'])),
    /**
     * @param {unknown} value
     * @param {string} name
     * @param {{ min?: number, above?: number }} [bounds]
     * @returns {number}
     */
    number(value, name, { min, above } = {}) {
      if (typeof value !== 'number' || !Number.isFinite(value)) refuse(name, `must be a finite number, got ${String(value)}`)
      const n = /** @type {number} */ (value)
      if (min !== undefined && n < min) refuse(name, `must be ${min} or more, got ${n}`)
      if (above !== undefined && !(n > above)) refuse(name, `must be more than ${above}, got ${n}`)
      return n
    },
    /**
     * @param {unknown} value
     * @param {string} name
     * @param {readonly string[]} keys
     * @returns {Record<string, unknown>}
     */
    object(value, name, keys) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) refuse(name, `must be an object with ${keys.join(', ')}`)
      const given = /** @type {Record<string, unknown>} */ (value)
      for (const key of Object.keys(given)) {
        if (!keys.includes(key)) refuse(`${name}.${key}`, `is not one of ${keys.join(', ')}`)
      }
      return given
    },
    /**
     * A table size such as `'M3'`, matched without regard to case.
     *
     * @param {unknown} value
     * @param {string} name
     * @param {(key: string) => boolean} known
     * @returns {string}
     */
    size(value, name, known) {
      const key = typeof value === 'string' ? value.toLowerCase() : ''
      if (!known(key)) refuse(name, `is not a size this op has a table row for, got ${String(value)}`)
      return key
    },
  }
}

/**
 * @param {number} radiusMm
 * @param {number} segments
 * @returns {Vec2Mm[]} A CCW circle starting on +X, sampled as `profile.circle` samples one.
 */
export function circleLoopMm(radiusMm, segments) {
  return Array.from({ length: segments }, (_, i) => {
    const a = (2 * Math.PI * i) / segments
    return /** @type {Vec2Mm} */ ([radiusMm * Math.cos(a), radiusMm * Math.sin(a)])
  })
}

/**
 * @param {Vec2Mm[]} points
 * @param {number} angleDeg
 * @returns {Vec2Mm[]}
 */
function turned(points, angleDeg) {
  if (angleDeg === 0) return points
  const c = Math.cos(angleDeg * DEG_TO_RAD)
  const s = Math.sin(angleDeg * DEG_TO_RAD)
  return points.map(([x, y]) => [x * c - y * s, x * s + y * c])
}

/** Drop a point that repeats its neighbour, the first and last included. */
function withoutRepeats(/** @type {Vec2Mm[]} */ points) {
  return points.filter((p, i) => {
    const next = points[(i + 1) % points.length]
    return Math.hypot(p[0] - next[0], p[1] - next[1]) > SAME_POINT_MM
  })
}

/**
 * The part of a convex loop on one side of the line `x = atMm` (`keep` = −1 below, +1 above).
 *
 * @param {Vec2Mm[]} loop
 * @param {number} atMm
 * @param {1 | -1} keep
 * @returns {Vec2Mm[]}
 */
function clipX(loop, atMm, keep) {
  /** @type {Vec2Mm[]} */
  const out = []
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]
    const dp = keep * (p[0] - atMm)
    const dq = keep * (q[0] - atMm)
    if (dp >= 0) out.push(p)
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
      const t = dp / (dp - dq)
      out.push([atMm, p[1] + t * (q[1] - p[1])])
    }
  })
  return withoutRepeats(out)
}

/**
 * Where the keyway leaves a loop on −X: the loop with the slot added, and the slot alone.
 *
 * @param {Vec2Mm[]} loop CCW, bore frame.
 * @param {number} radiusMm
 * @param {{ widthMm: number, depthMm: number }} keyway
 */
function keyed(loop, radiusMm, { widthMm, depthMm }) {
  const half = widthMm / 2
  const endX = -(radiusMm + depthMm)
  const swallowed = (/** @type {Vec2Mm} */ [x, y]) => x < 0 && Math.abs(y) < half
  /** @type {Vec2Mm[]} */
  const out = []
  /** @type {Vec2Mm | null} */
  let enter = null
  /** @type {Vec2Mm | null} */
  let leave = null
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]
    if (!swallowed(p)) out.push(p)
    if (p[0] + q[0] >= 0) return
    const atY = (/** @type {number} */ y) => /** @type {Vec2Mm} */ ([p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), y])
    // CCW runs downward on −X: in at +half, out at −half.
    if (p[1] >= half && q[1] < half) {
      enter = atY(half)
      out.push(enter, [endX, half], [endX, -half])
    }
    if (p[1] > -half && q[1] <= -half) {
      leave = atY(-half)
      out.push(leave)
    }
  })
  const from = /** @type {Vec2Mm} */ (/** @type {unknown} */ (enter))
  const to = /** @type {Vec2Mm} */ (/** @type {unknown} */ (leave))
  const arc = loop.filter(swallowed).reverse()
  return {
    loop: withoutRepeats(out),
    slot: withoutRepeats([from, [endX, half], [endX, -half], to, ...arc]),
  }
}

/** The bore circle, flat cut off, in the bore's own frame. */
function flattened(/** @type {ShaftBore} */ bore, /** @type {number} */ segments) {
  const round = circleLoopMm(bore.radiusMm, segments)
  return bore.flatMm === null ? round : clipX(round, bore.flatMm, -1)
}

/**
 * @param {ShaftBore} bore
 * @param {number} segments Full-circle sample count.
 * @returns {Vec2Mm[]} The outline of the cut, CCW.
 */
export function boreLoopMm(bore, segments) {
  const flat = flattened(bore, segments)
  const loop = bore.keyway ? keyed(flat, bore.radiusMm, bore.keyway).loop : flat
  return turned(loop, bore.angleDeg)
}

/**
 * @param {ShaftBore} bore With a flat.
 * @param {number} segments
 * @returns {Vec2Mm[]} The segment of the round bore the D-flat leaves standing, CCW.
 */
export function dFlatLoopMm(bore, segments) {
  return turned(clipX(circleLoopMm(bore.radiusMm, segments), /** @type {number} */ (bore.flatMm), 1), bore.angleDeg)
}

/**
 * @param {ShaftBore} bore With a keyway.
 * @param {number} segments
 * @returns {Vec2Mm[]} The slot beyond the bore circle, CCW.
 */
export function keywayLoopMm(bore, segments) {
  const keyway = /** @type {NonNullable<ShaftBore['keyway']>} */ (bore.keyway)
  return turned(keyed(flattened(bore, segments), bore.radiusMm, keyway).slot, bore.angleDeg)
}

/**
 * @param {ShaftPocket} pocket
 * @returns {Vec2Mm[]} The nut trap's hexagon or square, CCW, a flat facing the bore angle's ±Y.
 */
export function pocketLoopMm(pocket) {
  const loop = circleLoopMm(pocket.circumradiusMm, pocket.corners)
  return turned(loop, pocket.angleDeg + (pocket.corners === 4 ? 45 : 0))
}
