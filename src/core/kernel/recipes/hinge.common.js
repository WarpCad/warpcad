// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What `hinge.butt` and `hinge.clevis` share (TODO/core-095): one resolved record
 * (`../../hinge/dimensions.js`) turned into op records. Like every composite this builds no
 * geometry and imports no `@jscad/modeling`; it emits primitives, booleans and transforms the
 * fold replays.
 *
 * ## Parts
 *
 * - **Side A** (`leafA`, `clevis`) and **side B** (`leafB`, `tang`): the printed halves. Each is
 *   one closed solid, and the two never touch at any pose in the range of motion. A captive pin
 *   or the male cones are fused into side A. Side B is built at pose 0° and then turned by the
 *   pose about the hinge axis.
 * - **`keepOutA`** and **`keepOutB`**, hidden drill parts (`kernel/registry.js`'s `DRILL_PARTS`).
 *   `keepOutB` is a cylinder of the keep-out radius over side B's knuckles, each extended by the
 *   axial gap, so subtracting it from the body side A is unioned to stops that body fusing to
 *   side B. It spares side A's own pin or cones, exactly: the same radius, facets and turn, so
 *   a body let in flush with a leaf keeps nothing in the clearance round them (TODO/core-102).
 *   The keep-out's faces there lie on the pin's or cones'. `keepOutA` is
 *   the same over side A's knuckles, plus side B's bore or sockets, and it turns with side B.
 *   A bolted or rod hinge's bore is in both.
 * - **Bolted only**: **`boltBore`** (hidden, a drill part): the bore, counterbore, nut trap or
 *   insert bore, and the clearance a proud head or nut needs, carried one knuckle Ø past the
 *   hinge's ends. Then **`bolt`**, **`nut`**, **`springWasher`** and **`washer`** (and
 *   `nutWasher` for a second plain washer), each the existing `hardware.*` record placed on the
 *   axis.
 * - **Rod only**: **`rod`**, the bought pin.
 *
 * Inside the halves the slab cut round the other side's knuckles reaches only half the axial
 * gap past them, so no cut face lies on a knuckle's end face. The keep-outs reach the full gap,
 * as the task specifies.
 *
 * @module core/kernel/recipes/hinge.common
 */

import { v1ColorToRecord } from '../colors.js'
import { CUTTER_COLOR } from './thread.common.js'
import { BORE_EXTENSION_RATIO } from '../../hinge/dimensions.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */
/** @typedef {import('../../hinge/dimensions.js').HingeDimensions} HingeDimensions */
/** @typedef {[number, number]} Span */

/** The parts of a hinge that drill (core-064): cutting with them leaves the hinge in place. */
export const HINGE_DRILL_PARTS = Object.freeze(['keepOutA', 'keepOutB', 'boltBore'])

/** How the bolt, nut, washers and rod are drawn. */
const HARDWARE_COLOR = Object.freeze(v1ColorToRecord('silver'))

/**
 * An append-only list of records with unique ids.
 */
export class HingeRecords {
  constructor() {
    /** @type {OpRecord[]} */
    this.records = []
    this.count = 0
  }

  /**
   * @param {string} prefix
   * @param {Omit<OpRecord, 'id'>} record
   * @returns {string} The new record's id.
   */
  push(prefix, record) {
    this.count += 1
    const id = `${prefix}-${this.count}`
    this.records.push(/** @type {OpRecord} */ ({ id, ...record }))
    return id
  }

  /**
   * A cylinder along the hinge axis (X) from `fromMm` to `toMm`.
   *
   * @param {number} diameterMm
   * @param {Span} span
   * @param {number} segments
   * @returns {string}
   */
  axisCylinder(diameterMm, [fromMm, toMm], segments) {
    const solid = this.push('cyl', { op: 'primitive.cylinder', params: { diameter: diameterMm, height: toMm - fromMm, segments } })
    const turned = this.push('cylX', { op: 'transform.rotate', target: solid, params: { angles: [0, 90, 0] } })
    return this.push('cylAt', { op: 'transform.translate', target: turned, params: { vector: [(fromMm + toMm) / 2, 0, 0] } })
  }

  /**
   * A box from three spans.
   *
   * @param {Span} x
   * @param {Span} y
   * @param {Span} z
   * @returns {string}
   */
  box(x, y, z) {
    return this.push('box', {
      op: 'primitive.cuboid',
      params: { size: [x[1] - x[0], y[1] - y[0], z[1] - z[0]], center: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2] },
    })
  }

  /**
   * A bore along the axis: round, or a teardrop whose point is at +Z (up, as printed) — the
   * circle plus a square of side r turned 45°, whose two upper sides are the circle's 45°
   * tangents and meet r√2 above the axis.
   *
   * @param {number} radiusMm
   * @param {Span} span
   * @param {'teardrop' | 'round'} shape
   * @param {number} segments A multiple of 8, so the tangent points are vertices.
   * @returns {string}
   */
  bore(radiusMm, span, shape, segments) {
    const round = this.axisCylinder(2 * radiusMm, span, segments)
    if (shape === 'round') return round
    const square = this.push('sq', { op: 'primitive.cuboid', params: { size: [span[1] - span[0], radiusMm, radiusMm] } })
    const turned = this.push('sq45', { op: 'transform.rotate', target: square, params: { angles: [45, 0, 0] } })
    const point = this.push('sqAt', { op: 'transform.translate', target: turned, params: { vector: [(span[0] + span[1]) / 2, 0, radiusMm / Math.SQRT2] } })
    return this.union([round, point])
  }

  /**
   * A cone along the axis, its base (radius `baseRadiusMm`) at `atMm`, pointing `direction`.
   *
   * @param {number} baseRadiusMm
   * @param {number} heightMm
   * @param {number} atMm
   * @param {1 | -1} direction
   * @param {number} segments
   * @returns {string}
   */
  axisCone(baseRadiusMm, heightMm, atMm, direction, segments) {
    const solid = this.push('cone', { op: 'primitive.cone', params: { diameter: 2 * baseRadiusMm, height: heightMm, segments } })
    const turned = this.push('coneX', { op: 'transform.rotate', target: solid, params: { angles: [0, direction * 90, 0] } })
    return this.push('coneAt', { op: 'transform.translate', target: turned, params: { vector: [atMm + (direction * heightMm) / 2, 0, 0] } })
  }

  /**
   * @param {string[]} ids
   * @returns {string}
   */
  union(ids) {
    if (ids.length === 1) return ids[0]
    return this.push('union', { op: 'boolean.union', params: {}, operands: ids })
  }

  /**
   * @param {string} base
   * @param {string[]} cutters
   * @returns {string}
   */
  subtract(base, cutters) {
    if (cutters.length === 0) return base
    return this.push('cut', { op: 'boolean.subtract', params: {}, target: base, operands: cutters })
  }

  /**
   * Give a solid its part name (and, for side B and its keep-out, the pose).
   *
   * @param {string} id
   * @param {string} name
   * @param {{ poseDeg?: number, hidden?: boolean, color?: Record<string, unknown> }} [options]
   */
  name(id, name, { poseDeg = 0, hidden = false, color } = {}) {
    this.records.push(/** @type {OpRecord} */ ({
      id: name,
      op: 'transform.rotate',
      target: id,
      params: { angles: [poseDeg, 0, 0] },
      name,
      ...(hidden ? { hidden: true } : {}),
      ...(color ?? {}),
    }))
  }
}

/**
 * The spans of one side's knuckles, each grown by `byMm` at both ends.
 *
 * @param {HingeDimensions} dims
 * @param {'A' | 'B'} side
 * @param {number} byMm
 * @returns {Span[]}
 */
export function spansOf(dims, side, byMm) {
  return dims.knuckles.filter((k) => k.side === side).map((k) => /** @type {Span} */ ([k.fromMm - byMm, k.toMm + byMm]))
}

/**
 * How far side B's knuckles (a butt hinge's leaf B, a clevis's tang disc) turn about the axis
 * before the pose, in degrees: half a facet less the pose, so after the pose a flat facet, not a
 * row of corners, is lowest.
 *
 * Posed off the bottom, side B shows only its knuckles at z = -R. With a row of corners there, a
 * body let in under side B with its top at -R touched a knuckle along its top front edge (y = 0):
 * an edge four faces share (two of the knuckle's bottom facets and the body's front and top),
 * which the export repair cannot close once keepOutA stops it at the knuckle's ends. A fixed turn
 * cannot help, since at any pose a whole number of facets the corners come back (TODO/core-104,
 * TODO/core-105). The flat facet is R (1 - cos(π/segments)) clear of that plane, 8.6 µm at the
 * butt hinge's R = 4 and 16 µm at the clevis's 7.5. The corners stay on R. At 0° the turn is half a
 * facet, so the side posed is the side at 0° turned, and its slab or block still sits flat at -R.
 *
 * @param {HingeDimensions} dims
 * @returns {number} In [0, 360 / segments).
 */
export function sideBTurnDeg(dims) {
  const facetDeg = 360 / dims.segments
  return (((facetDeg / 2 - dims.poseDeg) % facetDeg) + facetDeg) % facetDeg
}

/**
 * @typedef {object} HingeSides
 * @property {string} a Side A's solid at pose 0°, knuckles and slabs unioned, not yet cut.
 * @property {string} b Side B's.
 * @property {string} nameA
 * @property {string} nameB
 * @property {boolean} cutSlabs Whether each side is cut round the other side's knuckles (a butt hinge's leaves cross the axis line; a clevis's lugs never reach the tang).
 * @property {string[]} [cutBoth] Extra cutters for both sides (leaf screw holes), applied at pose 0°.
 */

/**
 * Everything after the two sides' plain solids: the slab cuts, the pin, the bores, the keep-outs,
 * the hardware and the names.
 *
 * @param {HingeRecords} r
 * @param {HingeDimensions} dims
 * @param {HingeSides} sides
 * @returns {OpRecord[]}
 */
export function finishHinge(r, dims, sides) {
  const { segments, keepOutRadiusMm, axialGapMm, lengthMm } = dims
  const half = lengthMm / 2
  const rk = 2 * keepOutRadiusMm
  const extensionMm = BORE_EXTENSION_RATIO * 2 * dims.knuckleRadiusMm
  const through = /** @type {Span} */ ([-half - extensionMm, half + extensionMm])

  /** @type {string[]} */
  let cutA = []
  /** @type {string[]} */
  let cutB = []
  if (sides.cutSlabs) {
    cutA = spansOf(dims, 'B', axialGapMm / 2).map((span) => r.axisCylinder(rk, span, segments))
    cutB = spansOf(dims, 'A', axialGapMm / 2).map((span) => r.axisCylinder(rk, span, segments))
  }
  /** @type {string[]} Added to side A after its cuts. */
  const addA = []
  /** @type {string[]} Cut from side B only. */
  const boreB = []
  /** @type {string[]} Cut from both: the bolt's or rod's bore. */
  const boreBoth = []
  /** @type {string[]} Spared from keepOutB. */
  const spareB = []
  /** @type {string[]} Added to keepOutA. */
  const extraKeepOutA = []
  /** @type {string[]} Added to both keep-outs. */
  const extraKeepOuts = []

  const pip = dims.printInPlace
  if (pip?.style === 'captive') {
    // Turned half a facet about the axis, so a flat facet, not a row of corners, is lowest. A
    // tangent leaf's top face is often at the pin's radius (-2 mm by default), and a body let in
    // flush with it would otherwise touch the pin along a line (TODO/core-097): an edge four
    // faces share, which no export repair can close. The facet clears that plane by
    // r (1 - cos(π/segments)), 4.3 µm by default; the pin's corners stay on its radius.
    const turned = (/** @type {Span} */ span) => {
      const pin = r.axisCylinder(2 * pip.pinRadiusMm, span, segments)
      return r.push('pinTurn', { op: 'transform.rotate', target: pin, params: { angles: [180 / segments, 0, 0] } })
    }
    addA.push(turned([-half, half]))
    const bore = r.bore(pip.boreRadiusMm, through, pip.bore, segments)
    boreB.push(bore)
    extraKeepOutA.push(bore)
    // keepOutB spares the pin itself: the same radius, facets and turn, so its faces lie on the
    // pin's. Sparing the pin plus half the clearance left a body flush with the leaf's top a
    // crescent under the pin, inside the gap round it (TODO/core-102).
    spareB.push(turned(through))
  } else if (pip?.style === 'cone') {
    for (const cone of pip.cones) {
      const male = r.axisCone(cone.baseRadiusMm, cone.heightMm, cone.atMm, cone.direction, segments)
      addA.push(male)
      const socket = r.axisCone(cone.socketBaseRadiusMm, cone.socketHeightMm, cone.atMm, cone.direction, segments)
      boreB.push(socket)
      extraKeepOutA.push(socket)
      // keepOutB spares the cone itself, as it spares the captive pin (TODO/core-102).
      spareB.push(male)
    }
  } else if (dims.rod) {
    const bore = r.axisCylinder(dims.rod.boreMm, through, segments)
    boreBoth.push(bore)
    extraKeepOuts.push(bore)
  }

  const bolt = dims.bolt
  /** @type {string | undefined} */
  let boltBore
  if (bolt) {
    /** @type {string[]} */
    const inner = []
    const lastSpan = dims.knuckles[dims.knuckles.length - 1]
    if (bolt.pilot) {
      inner.push(r.axisCylinder(bolt.boreMm, [through[0], bolt.pilot.fromMm + 0.01], segments))
      inner.push(r.axisCylinder(bolt.pilot.diameterMm, [bolt.pilot.fromMm - 0.5, through[1]], segments))
    } else {
      inner.push(r.axisCylinder(bolt.boreMm, through, segments))
    }
    if (bolt.counterbore) inner.push(r.axisCylinder(bolt.counterbore.diameterMm, [through[0], -half + bolt.counterbore.depthMm], segments))
    if (bolt.insert) inner.push(r.axisCylinder(bolt.insert.diameterMm, [half - bolt.insert.depthMm, through[1]], segments))
    /** @type {string[]} */
    const trapIds = []
    if (bolt.trap) {
      const heightMm = bolt.trap.depthMm + extensionMm
      const prism = r.push('trap', { op: 'primitive.hexagon', params: { diameter: bolt.trap.acrossCornersMm, height: heightMm } })
      const turned = r.push('trapX', { op: 'transform.rotate', target: prism, params: { angles: [0, 90, 0] } })
      trapIds.push(r.push('trapAt', { op: 'transform.translate', target: turned, params: { vector: [half - bolt.trap.depthMm + heightMm / 2, 0, 0] } }))
    }
    // A trap in a butt hinge's last knuckle cuts side B when that knuckle is B's.
    const trapSide = lastSpan.side
    boreBoth.push(...inner)
    if (trapSide === 'A') cutA.push(...trapIds)
    else cutB.push(...trapIds)
    const outer = bolt.clearances.map((c) => r.axisCylinder(c.diameterMm, [c.fromMm, c.toMm], segments))
    boltBore = r.union([...inner, ...trapIds, ...outer])
    extraKeepOuts.push(boltBore)
  }

  // Side A: cut round B's knuckles and bored, then its pin or cones fused on.
  let a = r.subtract(sides.a, [...cutA, ...boreBoth, ...(sides.cutBoth ?? [])])
  if (addA.length > 0) a = r.union([a, ...addA])
  const b = r.subtract(sides.b, [...cutB, ...boreB, ...boreBoth, ...(sides.cutBoth ?? [])])
  r.name(a, sides.nameA)
  r.name(b, sides.nameB, { poseDeg: dims.poseDeg })

  // The keep-outs.
  const keepA = r.union([...spansOf(dims, 'A', axialGapMm).map((span) => r.axisCylinder(rk, span, segments)), ...extraKeepOutA, ...extraKeepOuts])
  r.name(keepA, 'keepOutA', { poseDeg: dims.poseDeg, hidden: true, color: CUTTER_COLOR })
  const keepB = r.union([r.subtract(r.union(spansOf(dims, 'B', axialGapMm).map((span) => r.axisCylinder(rk, span, segments))), spareB), ...extraKeepOuts])
  r.name(keepB, 'keepOutB', { hidden: true, color: CUTTER_COLOR })

  if (bolt && boltBore) {
    r.name(boltBore, 'boltBore', { hidden: true, color: CUTTER_COLOR })
    placeHardware(r, dims, bolt)
  }
  if (dims.rod) r.name(r.axisCylinder(dims.rod.diameterMm, [-half, half], segments), 'rod', { color: HARDWARE_COLOR })
  return r.records
}

/**
 * The bolt, nut and washers, each the existing `hardware.*` record turned onto the axis.
 *
 * @param {HingeRecords} r
 * @param {HingeDimensions} dims
 * @param {import('../../hinge/dimensions.js').BoltPlan} bolt
 */
function placeHardware(r, dims, bolt) {
  /**
   * @param {string} op
   * @param {Record<string, unknown>} params
   * @param {number} offsetMm Where the part's own Z = 0 lands on X.
   * @param {string} name
   * @param {number} [poseDeg]
   */
  const place = (op, params, offsetMm, name, poseDeg = 0) => {
    const raw = r.push('hw', { op, params })
    const turned = r.push('hwX', { op: 'transform.rotate', target: raw, params: { angles: [0, 90, 0] } })
    const at = r.push('hwAt', { op: 'transform.translate', target: turned, params: { vector: [offsetMm, 0, 0] } })
    r.name(at, name, { poseDeg, color: HARDWARE_COLOR })
  }
  // hardware.bolt's head sits on Z = 0 to the head height, the thread above it.
  place('hardware.bolt', { type: bolt.type, spec: bolt.size, length: bolt.stockMm, fit: bolt.fit, segments: dims.segments }, bolt.headFaceMm - bolt.headHeightMm, 'bolt')
  let plain = 0
  for (const washer of bolt.washers) {
    const name = washer.type === 'plain' ? (plain++ === 0 ? 'washer' : 'nutWasher') : 'springWasher'
    place('hardware.washer', { spec: washer.spec, ...(washer.type === 'plain' ? {} : { type: washer.type }) }, washer.fromMm + washer.thicknessMm / 2, name)
  }
  if (bolt.nut) {
    const last = dims.knuckles[dims.knuckles.length - 1]
    const turnsWithB = bolt.nutStyle === 'trap' && last.side === 'B'
    place('hardware.nut', { spec: bolt.size, fit: 'close', ...(bolt.nutType === 'hex' ? {} : { type: bolt.nutType }) }, bolt.nut.fromMm + bolt.nut.heightMm / 2, 'nut', turnsWithB ? dims.poseDeg : 0)
  }
}
