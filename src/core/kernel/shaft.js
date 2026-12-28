// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Build a gear's shaft and hub features (TODO/core-048) from `src/core/gear/hub.js`'s plan.
 *
 * ## The toothed body never meets a 3D boolean
 *
 * Subtracting a pocket from an extruded gear, or unioning a hub onto its face, re-tessellates
 * the large non-convex cap. At many gear sizes that leaves edges the export repair cannot
 * close (measured while building this: 4 to 144 open edges, on some gears from 20 teeth up —
 * the same failure `gear.spur.js` records for its bore and `extrudeToApex` for its hub). So
 * the body is **assembled from its own faces**: the side walls of the plain (or twisted)
 * extrusion, then a straight wall per loop — bore, lightening holes, hub, nut trap — and a
 * flat face wherever a step needs one. Neighbouring pieces are built from the same loop
 * vertices, so they close without a boolean. The holes stay straight while a helical gear's
 * teeth twist.
 *
 * The set screw is built the same way, for the same reason (a boolean on its hub left open
 * edges at some angles): its hole is a window in the bore and hub walls and a tube between
 * them, and its nut slot is four walls and a floor. See {@link screwGeometry}.
 *
 * A bevel gear's loft (`profile.extrudeToApex`, TODO/core-087) is assembled here too when it
 * has a set screw or nut trap: its walls taper toward the apex, but every step this module
 * adds is a straight wall or a flat face on a loop, so nothing here depends on the walls being
 * upright. The plan (`hub.js`'s `cone` option) keeps the hub and trap on the large end.
 *
 * @module core/kernel/shaft
 */

import modeling from '@jscad/modeling'

import { boreLoopMm, circleLoopMm, dFlatLoopMm, keywayLoopMm, pocketLoopMm } from '../gear/hub.js'
import * as booleans from './retessellate.js'
import { segmentsFor } from './tessellation.js'

const { extrusions, geometries, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {import('../gear/hub.js').ShaftPlan} ShaftPlan */
/** @typedef {import('../gear/hub.js').ShaftSide} ShaftSide */
/** @typedef {import('../gear/hub.js').Vec2Mm} Vec2Mm */
/** @typedef {import('./tessellation.js').TessellationPolicy | undefined} Policy */
/** @typedef {[Vec2Mm, Vec2Mm]} Side2Mm */

/** The named parts a plan can have, in the order a recipe lists them. */
export const SHAFT_PIECES = Object.freeze(
  /** @type {const} */ (['bore', 'd-flat', 'keyway', 'nut-trap', 'hub', 'set-screw', 'lightening'])
)

/** @typedef {typeof SHAFT_PIECES[number]} ShaftPiece */

/** How near a vertex must be to a face's height to belong to it, mm. */
const ON_FACE_MM = 1e-5

/**
 * @param {number} radiusMm
 * @param {Policy} policy
 */
const circle = (radiusMm, policy) => circleLoopMm(radiusMm, segmentsFor(radiusMm, policy))

/**
 * @param {ShaftPlan} plan
 * @param {Policy} policy
 * @returns {Vec2Mm[] | null}
 */
const boreLoop = (plan, policy) => (plan.bore ? boreLoopMm(plan.bore, segmentsFor(plan.bore.radiusMm, policy)) : null)

/**
 * @param {ShaftPlan} plan
 * @param {Policy} policy
 * @returns {Vec2Mm[][]}
 */
function lighteningLoops(plan, policy) {
  const ring = plan.lightening
  if (!ring) return []
  const hole = circle(ring.radiusMm, policy)
  return circleLoopMm(ring.onRadiusMm, ring.count).map(([cx, cy]) => hole.map(([x, y]) => /** @type {Vec2Mm} */ ([x + cx, y + cy])))
}

/**
 * The straight wall under a CCW loop from `z0Mm` to `z1Mm`: facing out of a boss, into a hole.
 *
 * @param {readonly Vec2Mm[]} loop
 * @param {number} z0Mm
 * @param {number} z1Mm
 * @param {{ hole: boolean }} options
 * @returns {Poly3[]}
 */
function wall(loop, z0Mm, z1Mm, { hole }) {
  const run = hole ? [...loop].reverse() : loop
  return run.map((a, i) => {
    const b = run[(i + 1) % run.length]
    return geometries.poly3.create([
      [a[0], a[1], z0Mm],
      [b[0], b[1], z0Mm],
      [b[0], b[1], z1Mm],
      [a[0], a[1], z1Mm],
    ])
  })
}

/**
 * The sides of a CCW loop, wound for a face looking `facing` along Z.
 *
 * @param {readonly Vec2Mm[]} loop
 * @param {1 | -1} facing
 * @returns {Side2Mm[]}
 */
function sidesOf(loop, facing) {
  const run = facing > 0 ? loop : [...loop].reverse()
  return run.map((a, i) => /** @type {Side2Mm} */ ([a, run[(i + 1) % run.length]]))
}

/**
 * A flat face at `zMm` looking `facing` along Z: an outer boundary less its holes.
 *
 * @param {number} zMm
 * @param {1 | -1} facing
 * @param {readonly Side2Mm[]} outer Already wound for `facing`.
 * @param {readonly (readonly Vec2Mm[] | null)[]} holes CCW loops; `null` is no hole.
 * @returns {Poly3[]}
 */
function face(zMm, facing, outer, holes) {
  const sides = [...outer]
  for (const hole of holes) {
    if (hole) sides.push(...sidesOf(hole, /** @type {1 | -1} */ (-facing)))
  }
  const slice = extrusions.slice.create(sides.map(([a, b]) => [[a[0], a[1], zMm], [b[0], b[1], zMm]]))
  return extrusions.slice.toPolygons(slice)
}

/**
 * An extruded profile taken apart: its side walls, and the boundary of each cap — read off
 * the walls' own edges, so a face rebuilt on it shares their vertices exactly, twisted or not.
 *
 * @param {Geom3} body Extruded from `z = 0` to `heightMm`.
 * @param {number} heightMm
 */
function openUp(body, heightMm) {
  /** @type {Poly3[]} */
  const walls = []
  /** @type {Side2Mm[]} */
  const bottom = []
  /** @type {Side2Mm[]} */
  const top = []
  for (const polygon of geometries.geom3.toPolygons(body)) {
    const { vertices } = polygon
    const on = (/** @type {number} */ z) => (/** @type {number[]} */ v) => Math.abs(v[2] - z) < ON_FACE_MM
    if (vertices.every(on(0)) || vertices.every(on(heightMm))) continue
    walls.push(polygon)
    vertices.forEach((a, i) => {
      const b = vertices[(i + 1) % vertices.length]
      for (const [level, edges] of /** @type {const} */ ([[0, bottom], [heightMm, top]])) {
        // The cap runs each shared edge the other way.
        if (on(level)(a) && on(level)(b)) edges.push([[b[0], b[1]], [a[0], a[1]]])
      }
    })
  }
  return { walls, bottom, top }
}

/**
 * The set screw's cutter, standing on the hub of the face at `faceZMm`.
 *
 * @param {NonNullable<ShaftPlan['setScrew']>} screw
 * @param {number} faceZMm
 * @param {Policy} policy
 * @returns {Geom3}
 */
function setScrewCutter(screw, faceZMm, policy) {
  const { holeRadiusMm, reachMm, axisHeightMm, slot } = screw
  const hole = transforms.translate(
    [0, 0, axisHeightMm],
    transforms.rotateY(
      Math.PI / 2,
      primitives.cylinder({
        radius: holeRadiusMm,
        height: reachMm,
        segments: segmentsFor(holeRadiusMm, policy),
        center: [0, 0, reachMm / 2],
      })
    )
  )
  const cutter = slot
    ? booleans.union(
        hole,
        primitives.cuboid({
          size: [slot.thicknessMm, slot.widthMm, slot.topMm - slot.bottomMm],
          center: [slot.centerRadiusMm, 0, (slot.topMm + slot.bottomMm) / 2],
        })
      )
    : hole
  const outward = screw.side === 'top' ? cutter : transforms.mirrorZ(cutter)
  return transforms.translate([0, 0, faceZMm], transforms.rotateZ((screw.angleDeg * Math.PI) / 180, outward))
}

/** Two lateral offsets closer than this are one breakpoint, mm. */
const SAME_OFFSET_MM = 1e-9

/**
 * The set screw's hole and nut slot, worked in the screw's own frame: **d** out along the
 * screw, **w** across it, Z as the gear's. The hole is the cutter's polygon prism along d, so
 * on any vertical wall it is a window whose height depends on w alone. Both walls it passes
 * (bore and hub) are first given a vertex at every offset any of them or the hole bends at,
 * so the windows and the tube between them share every vertex.
 *
 * @param {NonNullable<ShaftPlan['setScrew']>} screw
 * @param {number} faceZMm The gear face the screw's hub stands on.
 * @param {readonly Vec2Mm[]} boreIn
 * @param {readonly Vec2Mm[]} rimIn
 * @param {Policy} policy
 */
function screwGeometry(screw, faceZMm, boreIn, rimIn, policy) {
  const facing = screw.side === 'top' ? 1 : -1
  const radius = screw.holeRadiusMm
  const axisZ = faceZMm + facing * screw.axisHeightMm
  const c = Math.cos((screw.angleDeg * Math.PI) / 180)
  const s = Math.sin((screw.angleDeg * Math.PI) / 180)
  const dOf = (/** @type {Vec2Mm} */ [x, y]) => x * c + y * s
  const wOf = (/** @type {Vec2Mm} */ [x, y]) => y * c - x * s
  const at = (/** @type {number} */ d, /** @type {number} */ w) => /** @type {Vec2Mm} */ ([d * c - w * s, d * s + w * c])

  // The upper half of the hole's section, by offset.
  const section = circle(radius, policy)
    .filter(([, h]) => h >= -SAME_OFFSET_MM)
    .sort((a, b) => a[0] - b[0])
  const halfHeight = (/** @type {number} */ w) => {
    const i = Math.max(1, section.findIndex(([x]) => x >= w - SAME_OFFSET_MM))
    const [x0, h0] = section[i - 1]
    const [x1, h1] = section[i]
    return Math.max(0, h0 + (Math.min(1, Math.max(0, (w - x0) / (x1 - x0))) * (h1 - h0)))
  }
  const reach = section[section.length - 1][0]
  const inStrip = (/** @type {number} */ w) => Math.abs(w) <= reach + SAME_OFFSET_MM
  const edgeFaces = (/** @type {Vec2Mm} */ a, /** @type {Vec2Mm} */ b) => dOf(a) + dOf(b) > 0

  const offsets = [...section.map(([w]) => w), ...[...boreIn, ...rimIn].filter((p) => dOf(p) > 0 && inStrip(wOf(p))).map(wOf)]
    .sort((a, b) => a - b)
    .filter((w, i, all) => i === 0 || w - all[i - 1] > SAME_OFFSET_MM)

  /** @returns {Vec2Mm[]} The loop with a vertex at every offset on the screw's side. */
  const refine = (/** @type {readonly Vec2Mm[]} */ loop) =>
    loop.flatMap((a, i) => {
      const b = loop[(i + 1) % loop.length]
      if (!edgeFaces(a, b)) return [a]
      const wa = wOf(a)
      const wb = wOf(b)
      const between = offsets
        .filter((w) => w > Math.min(wa, wb) + SAME_OFFSET_MM && w < Math.max(wa, wb) - SAME_OFFSET_MM)
        .map((w) => (w - wa) / (wb - wa))
        .sort((x, y) => x - y)
      return [a, ...between.map((t) => /** @type {Vec2Mm} */ ([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]))]
    })
  const bore = refine(boreIn)
  const rim = refine(rimIn)

  /** How far out along d a refined loop passes the offset `w`. */
  const depthAt = (/** @type {readonly Vec2Mm[]} */ loop, /** @type {number} */ w) => {
    const point = loop.find((p) => dOf(p) > 0 && Math.abs(wOf(p) - w) <= 2 * SAME_OFFSET_MM)
    if (!point) throw new Error('profile.extrudeShaft: the set screw hole misses a wall it should pass through')
    return dOf(point)
  }

  /**
   * A wall like {@link wall}'s, with the hole's window in it.
   *
   * @returns {Poly3[]}
   */
  const windowed = (/** @type {readonly Vec2Mm[]} */ loop, /** @type {number} */ z0, /** @type {number} */ z1, /** @type {boolean} */ hole) => {
    const run = hole ? [...loop].reverse() : loop
    return run.flatMap((a, i) => {
      const b = run[(i + 1) % run.length]
      /** @param {Vec2Mm} p @param {number} z */
      const lift = (p, z) => /** @type {[number, number, number]} */ ([p[0], p[1], z])
      /** Whether this vertex's upright carries the window's tip. */
      const tip = (/** @type {Vec2Mm} */ p) => dOf(p) > 0 && Math.abs(Math.abs(wOf(p)) - reach) <= 2 * SAME_OFFSET_MM
      if (edgeFaces(a, b) && inStrip(wOf(a)) && inStrip(wOf(b))) {
        const ha = tip(a) ? 0 : halfHeight(wOf(a))
        const hb = tip(b) ? 0 : halfHeight(wOf(b))
        return [
          geometries.poly3.create([lift(a, z0), lift(b, z0), lift(b, axisZ - hb), lift(a, axisZ - ha)]),
          geometries.poly3.create([lift(a, axisZ + ha), lift(b, axisZ + hb), lift(b, z1), lift(a, z1)]),
        ]
      }
      return [
        geometries.poly3.create([
          lift(a, z0),
          lift(b, z0),
          ...(tip(b) ? [lift(b, axisZ)] : []),
          lift(b, z1),
          lift(a, z1),
          ...(tip(a) ? [lift(a, axisZ)] : []),
        ]),
      ]
    })
  }

  /** The tube from `near(w)` to `far(w)` along d, facing into the hole. */
  const tube = (/** @type {(w: number) => number} */ near, /** @type {(w: number) => number} */ far) =>
    offsets.slice(1).flatMap((wb, i) => {
      const wa = offsets[i]
      return [1, -1].map((up) => {
        /** @param {number} d @param {number} w */
        const p = (d, w) => /** @type {[number, number, number]} */ ([...at(d, w), axisZ + up * halfHeight(w)])
        const ring = [p(near(wa), wa), p(far(wa), wa), p(far(wb), wb), p(near(wb), wb)]
        return geometries.poly3.create(up > 0 ? ring.reverse() : ring)
      })
    })

  const endZ = faceZMm + facing * screw.hubLengthMm
  /** @type {Poly3[]} */
  const inside = []
  /** @type {Vec2Mm[] | null} The slot's opening in the hub's end, CCW. */
  let opening = null
  if (!screw.slot) {
    inside.push(...tube((w) => depthAt(bore, w), (w) => depthAt(rim, w)))
  } else {
    const { centerRadiusMm, thicknessMm, widthMm, bottomMm } = screw.slot
    const dIn = centerRadiusMm - thicknessMm / 2
    const dOut = centerRadiusMm + thicknessMm / 2
    const half = widthMm / 2
    const floorZ = faceZMm + facing * bottomMm
    const [z0, z1] = [Math.min(floorZ, endZ), Math.max(floorZ, endZ)]
    opening = [at(dIn, -half), at(dOut, -half), at(dOut, half), at(dIn, half)]
    inside.push(...tube((w) => depthAt(bore, w), () => dIn), ...tube(() => dOut, (w) => depthAt(rim, w)))

    // The two faces the screw passes through, each with the section as a hole.
    const contour = [
      ...offsets.map((w) => /** @type {Vec2Mm} */ ([w, axisZ - halfHeight(w)])),
      ...offsets.slice(1, -1).reverse().map((w) => /** @type {Vec2Mm} */ ([w, axisZ + halfHeight(w)])),
    ]
    const rect = /** @type {Vec2Mm[]} */ ([[-half, z0], [half, z0], [half, z1], [-half, z1]])
    for (const [d, looking] of /** @type {const} */ ([[dIn, 1], [dOut, -1]])) {
      const sides = [...sidesOf(rect, looking), ...sidesOf(contour, /** @type {1 | -1} */ (-looking))]
      const slice = extrusions.slice.create(sides.map(([a, b]) => [[...at(d, a[0]), a[1]], [...at(d, b[0]), b[1]]]))
      inside.push(...extrusions.slice.toPolygons(slice))
    }
    for (const w of [-half, half]) {
      const ring = [[dIn, z0], [dIn, z1], [dOut, z1], [dOut, z0]].map(
        ([d, z]) => /** @type {[number, number, number]} */ ([...at(d, w), z])
      )
      inside.push(geometries.poly3.create(w < 0 ? ring : ring.reverse()))
    }
    // The floor, looking out of the slot's opening.
    inside.push(...face(floorZ, facing, sidesOf(opening, facing), []))
  }

  return { bore, rim, windowed, inside, opening }
}

/**
 * Assemble the gear with its features, in the extrusion's own frame (`z` 0 → `heightMm`, the
 * hubs beyond it).
 *
 * @param {Geom3} body The profile's plain or twisted extrusion, unbored.
 * @param {ShaftPlan} plan
 * @param {number} heightMm
 * @param {Policy} policy
 * @returns {Geom3} One closed solid.
 */
export function assembleShaft(body, plan, heightMm, policy) {
  const open = openUp(body, heightMm)
  const holes = lighteningLoops(plan, policy)
  const pocket = plan.pocket ? pocketLoopMm(plan.pocket) : null
  let bore = boreLoop(plan, policy)

  const screwSide = plan.setScrew?.side
  const screwHub = plan.hubs.find((h) => h.side === screwSide)
  const screw =
    plan.setScrew && screwHub && bore
      ? screwGeometry(plan.setScrew, screwSide === 'top' ? heightMm : 0, bore, circle(screwHub.radiusMm, policy), policy)
      : null
  if (screw) bore = screw.bore

  /** @type {Poly3[]} */
  const polygons = [...open.walls, ...(screw?.inside ?? [])]
  for (const hole of holes) polygons.push(...wall(hole, 0, heightMm, { hole: true }))

  /** @type {Record<ShaftSide, number>} Where the bore wall ends on each side. */
  const boreEnd = { bottom: 0, top: heightMm }

  for (const side of /** @type {const} */ (['bottom', 'top'])) {
    const facing = side === 'top' ? 1 : -1
    const faceZ = side === 'top' ? heightMm : 0
    const outline = side === 'top' ? open.top : open.bottom
    const hub = plan.hubs.find((h) => h.side === side)
    const endZ = faceZ + facing * (hub?.lengthMm ?? 0)
    const trap = plan.pocket?.side === side ? plan.pocket : null
    const opening = trap ? pocket : bore
    const screwed = screw && side === screwSide ? screw : null
    const rim = screwed ? screwed.rim : hub ? circle(hub.radiusMm, policy) : null
    boreEnd[side] = endZ

    if (!hub || !rim) {
      polygons.push(...face(faceZ, facing, outline, [opening, ...holes]))
    } else {
      // The step from the gear's face down to the hub's foot, the hub's wall, and its end.
      const [z0, z1] = [Math.min(faceZ, endZ), Math.max(faceZ, endZ)]
      polygons.push(...face(faceZ, facing, outline, [rim, ...holes]))
      polygons.push(...(screwed ? screwed.windowed(rim, z0, z1, false) : wall(rim, z0, z1, { hole: false })))
      polygons.push(...face(endZ, facing, sidesOf(rim, facing), [opening, screwed?.opening ?? null]))
    }

    if (trap && pocket) {
      const floorZ = endZ - facing * trap.depthMm
      polygons.push(...wall(pocket, Math.min(floorZ, endZ), Math.max(floorZ, endZ), { hole: true }))
      polygons.push(...face(floorZ, facing, sidesOf(pocket, facing), [bore]))
      boreEnd[side] = floorZ
    }
  }

  if (bore) {
    polygons.push(
      ...(screw
        ? screw.windowed(bore, boreEnd.bottom, boreEnd.top, true)
        : wall(bore, boreEnd.bottom, boreEnd.top, { hole: true }))
    )
  }
  return geometries.geom3.create(polygons)
}

/**
 * A prism over CCW loops (the first the outline, the rest holes) from `z0Mm` to `z1Mm`.
 *
 * @param {readonly Vec2Mm[]} outline
 * @param {number} z0Mm
 * @param {number} z1Mm
 * @param {Vec2Mm[] | null} [hole]
 * @returns {Geom3}
 */
function prism(outline, z0Mm, z1Mm, hole = null) {
  return geometries.geom3.create([
    ...wall(outline, z0Mm, z1Mm, { hole: false }),
    ...(hole ? wall(hole, z0Mm, z1Mm, { hole: true }) : []),
    ...face(z0Mm, -1, sidesOf(outline, -1), [hole]),
    ...face(z1Mm, 1, sidesOf(outline, 1), [hole]),
  ])
}

/**
 * One feature as its own solid — the hidden named part a boolean or a snap addresses: the
 * cut's shape for a negative (`bore`, `keyway`, `nut-trap`, `set-screw`, `lightening`), the
 * added material for a positive (`d-flat`, `hub`).
 *
 * @param {ShaftPiece} piece One the plan has.
 * @param {ShaftPlan} plan
 * @param {{ baseMm: number, thicknessMm: number }} gear Where the gear's body sits on Z.
 * @param {Policy} policy
 * @returns {Geom3}
 */
export function shaftFeature(piece, plan, { baseMm, thicknessMm }, policy) {
  const topMm = baseMm + thicknessMm
  const lengthOn = (/** @type {ShaftSide} */ side) => plan.hubs.find((h) => h.side === side)?.lengthMm ?? 0
  const lowMm = baseMm - lengthOn('bottom')
  const highMm = topMm + lengthOn('top')
  const segments = plan.bore ? segmentsFor(plan.bore.radiusMm, policy) : 0
  /** @type {() => Error} */
  const absent = () => new Error(`profile.shaftFeature: these params give the gear no ${piece}`)

  switch (piece) {
    case 'bore':
      if (!plan.bore) throw absent()
      return prism(boreLoopMm(plan.bore, segments), lowMm, highMm)
    case 'd-flat':
      if (plan.bore?.flatMm == null) throw absent()
      return prism(dFlatLoopMm(plan.bore, segments), lowMm, highMm)
    case 'keyway':
      if (!plan.bore?.keyway) throw absent()
      return prism(keywayLoopMm(plan.bore, segments), lowMm, highMm)
    case 'nut-trap': {
      if (!plan.pocket) throw absent()
      const { side, depthMm } = plan.pocket
      const [z0, z1] = side === 'top' ? [highMm - depthMm, highMm] : [lowMm, lowMm + depthMm]
      return prism(pocketLoopMm(plan.pocket), z0, z1)
    }
    case 'hub': {
      if (plan.hubs.length === 0) throw absent()
      const bore = boreLoop(plan, policy)
      return geometries.geom3.create(
        plan.hubs.flatMap((hub) => {
          const [z0, z1] = hub.side === 'top' ? [topMm, highMm] : [lowMm, baseMm]
          return geometries.geom3.toPolygons(prism(circle(hub.radiusMm, policy), z0, z1, bore))
        })
      )
    }
    case 'set-screw':
      if (!plan.setScrew) throw absent()
      return setScrewCutter(plan.setScrew, plan.setScrew.side === 'top' ? topMm : baseMm, policy)
    case 'lightening':
      if (!plan.lightening) throw absent()
      return geometries.geom3.create(
        lighteningLoops(plan, policy).flatMap((loop) => geometries.geom3.toPolygons(prism(loop, baseMm, topMm)))
      )
    default:
      throw new Error(`profile.shaftFeature: piece must be one of ${SHAFT_PIECES.join(', ')}, got ${String(piece)}`)
  }
}
