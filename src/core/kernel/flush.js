// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The flush rule for booleans (`TODO/FIND-core-111`, owner decision 2026-12-05).
 *
 * ## The defect
 *
 * Two 40 mm cubes overlapping 20 mm in X, the tool offset 0.001 mm in Y, then Subtract: the
 * kernel is exact for the numbers entered, so a 0.001 mm skin stays along the tool's missed
 * face, and Size reads the uncut 40 mm instead of 20. From 0.00002 mm up (just past the
 * kernel's own 1e-5 mm coplanarity epsilon) every such miss leaves its skin. A skin that thin
 * is never intended. Thicker ones can be (sacrificial layers, living hinges), so they stay.
 *
 * ## The rule
 *
 * A face of an operand that lies within {@link FLUSH_TOLERANCE_MM} of a parallel face of the
 * base, overlaps it, and would leave a thin artifact there, is moved onto the base face's plane
 * before the boolean runs. Only the operand's vertices on that face move, each straight along
 * the base face's normal, by less than the tolerance. The base never moves, so no face of the
 * result that came from the base differs from what was entered, and the stored document is
 * never changed: this runs on the derived geometry the fold hands a `boolean.*` builder.
 *
 * Why before rather than removing the skin after: the kernel then cuts or joins two coincident
 * faces, which it already does cleanly (the 0 mm case). Peeling a thin slab off a finished result
 * would mean finding it among arbitrary faces and re-closing the hole it left.
 *
 * ### The moved operand stays one closed surface
 *
 * A corner's new position is a function of its old position alone ({@link moved}), so every
 * polygon that shares a corner moves it identically. That is not enough on its own: an operand
 * that is itself a boolean result (the Library's `hinge.butt` leaves, `TODO/FIND-core-111`'s
 * defect) is full of T-junctions, where one polygon's corner lies partway along a neighbour's
 * side. Move one end of that side and not the corner on it, or the corner and not the side's
 * ends, and the side no longer passes through the corner: a crack, which the kernel then joins
 * into a result with open edges and a wrong volume (+234 mm³ on that hinge). So before anything
 * moves, every side that a move touches (an end moves, or a corner on it does) gets every operand
 * corner that lies on it inserted ({@link edgeCorners}). Inserting a corner already on a side
 * displaces nothing, and once both polygons along a side carry the same corners, moving those
 * corners keeps them matched. A side nothing moves on stays straight on both sides, as it was.
 *
 * A polygon that changed is kept whole if it is still flat and convex, and is otherwise
 * ear-clipped ({@link pushMoved}): a corner inserted on a side and left behind while the side's
 * end moves makes the polygon very slightly concave, which a fan from one corner would fold.
 *
 * Which faces would leave an artifact depends on the boolean ({@link FlushOp}):
 *
 * - **Subtract**: a tool face just **inside** the base. Facing the same way as the base face,
 *   it would leave a skin, so the cut now goes through (and a tool that would leave only a
 *   skin leaves nothing). Facing it, it would nick a sliver off the base face, so it no longer
 *   does. A tool face just outside the base changes nothing and is left alone.
 * - **Intersect**: the same faces, for the same reason: a near-flush face reads flush, and a
 *   sliver thinner than the tolerance is empty, because the two solids only touch.
 * - **Union**: a tool face facing the **same way** as the base face, on either side of it,
 *   which would leave a step; it lies level instead. Two faces that face each other across a
 *   hairline gap are **not** closed: a gap leaves no thin solid behind, and recipes clear
 *   faces on purpose (a captive hinge pin's lowest facet sits 4.3 µm above a body flush with
 *   its leaf, `TODO/core-097`; closing it left that join open, `TODO/core-102`).
 *
 * Only the three registry booleans apply it. Recipes, splits and groups call the kernel's own
 * booleans internally on geometry they built to exact dimensions, and are left alone.
 *
 * ## Limits
 *
 * Faces are paired only when parallel to within {@link PARALLEL_COS} (about 0.8°), so a face
 * that merely passes near a base face at an angle is never flattened onto it. A corner moves when
 * it lies on a moving face's own plane and inside that face's box, so a coplanar neighbour of a
 * moving face, partly inside the box, is bent rather than moved whole; the step it takes is under
 * the tolerance and closed by the T-junction insertion above.
 *
 * ## Cost
 *
 * Base faces and moving faces are found through a uniform grid ({@link BoxGrid}), so the work
 * grows with the operands' polygon counts and the pairs whose boxes genuinely overlap, not with
 * base faces times tool faces (`TODO/FIND-core-111`: two dense coplanar faces, 160k × 40k
 * triangles, took 176 s by the earlier normal-only index).
 *
 * Framework-free: `@jscad/modeling` only.
 *
 * @module core/kernel/flush
 */

import modeling from '@jscad/modeling'

// See group.js: default import, not named, so this runs under raw Node ESM too.
const { geometries } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.poly3.Poly3} Poly3 */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {'union' | 'subtract' | 'intersect'} FlushOp Which boolean the operands are for. */

/**
 * Faces that miss flush by less than this, mm, count as flush (`TODO/FIND-core-111`, owner decision
 * 2026-12-05): a skin or a gap that thin is never intended. Stated once, here, so the boolean rule
 * and the overlap check (`TODO/FIND-core-113`, which reads it through `measure.js`) cannot disagree
 * about it.
 */
export const FLUSH_TOLERANCE_MM = 0.01


/** How parallel two faces must be to pair: |cos| of the angle between their normals (≈ 0.81°). */
const PARALLEL_COS = 0.9999

/** A tool face already this close to the base plane, mm, is flush as it stands: nothing to move. */
const ALREADY_FLUSH_MM = 1e-9

/**
 * How close, mm, a corner must be to a moved face's own plane and box to move with it, and to a
 * side to count as lying on it. The kernel's own T-junction corners sit within 1e-15 mm of the
 * side they meet (measured on `hinge.butt`'s leaf).
 */
const ON_FACE_MM = 1e-6

/** Below this, mm, a moved polygon still counts as flat, and a corner as in line with a side. */
const FLAT_MM = 1e-9

/** Below this sine, three corners of a polygon seen along its normal count as in line. */
const IN_LINE_SIN = 1e-9

/** At most this many grid cells along one axis of a {@link BoxGrid}. */
const MAX_AXIS_CELLS = 1024

/** A box spanning more cells than this is kept on a {@link BoxGrid}'s short list of large ones. */
const LARGE_BOX_CELLS = 4096

/**
 * @typedef {object} Plane
 * @property {Vec3} normal Unit length.
 * @property {number} w `normal · point` for any point of the plane, mm.
 */

/**
 * @typedef {object} Box
 * @property {Vec3} min
 * @property {Vec3} max
 */

/**
 * @typedef {object} BaseFace
 * @property {Vec3} normal
 * @property {number} w
 * @property {Vec3} min
 * @property {Vec3} max
 */

/**
 * @typedef {object} FlushFace One tool polygon that moves.
 * @property {Plane} target The base plane its corners move onto.
 * @property {Plane} own Its own plane, before it moves.
 * @property {Vec3} min Its box.
 * @property {Vec3} max
 */

/**
 * The operand `tool` with every face that lies within `toleranceMm` of a parallel, overlapping
 * face of `base`, and would leave a thin artifact in `op` (see the module doc), moved onto that
 * face's plane. Neither argument is modified. Returns `tool` itself when nothing is near flush,
 * so a boolean with no near miss runs on exactly the geometry it always did. A closed `tool`
 * comes back closed.
 *
 * @param {FlushOp} op
 * @param {Geom3} base
 * @param {Geom3} tool
 * @param {number} [toleranceMm]
 * @returns {Geom3}
 */
export function snapToFlush(op, base, tool, toleranceMm = FLUSH_TOLERANCE_MM) {
  if (!geometries.geom3.isA(base) || !geometries.geom3.isA(tool)) return tool
  const basePolygons = geometries.geom3.toPolygons(base)
  const toolPolygons = geometries.geom3.toPolygons(tool)
  if (basePolygons.length === 0 || toolPolygons.length === 0) return tool
  const baseBox = boxOfPolygons(basePolygons)
  if (!boxesWithin(baseBox, boxOfPolygons(toolPolygons), toleranceMm)) return tool

  const faces = flushFacesOf(op, basePolygons, baseBox, toolPolygons, toleranceMm)
  if (faces.length === 0) return tool
  const polygons = movedPolygons(toolPolygons, faces)
  if (polygons === null) return tool
  const result = geometries.geom3.create(polygons)
  // Booleans take the base's colour, but an operand keeps its own until then.
  const color = /** @type {{ color?: number[] }} */ (tool).color
  return color === undefined ? result : Object.assign(result, { color })
}

/**
 * A boolean's operands with the flush rule applied: the base as entered, each other operand
 * snapped to it ({@link snapToFlush}). Operands are snapped to the base only, not to each other.
 *
 * @param {FlushOp} op
 * @param {Geom3[]} inputs Base first.
 * @param {number} [toleranceMm]
 * @returns {Geom3[]}
 */
export function flushOperands(op, inputs, toleranceMm = FLUSH_TOLERANCE_MM) {
  if (inputs.length < 2) return inputs
  const [base, ...others] = inputs
  return [base, ...others.map((other) => snapToFlush(op, base, other, toleranceMm))]
}

/**
 * Each tool polygon that sits within tolerance of a parallel, overlapping base face, on the side
 * `op` would leave an artifact on ({@link leavesArtifact}), with the plane it lands on. A polygon
 * near more than one base face lands on the nearest.
 *
 * @param {FlushOp} op
 * @param {Poly3[]} basePolygons
 * @param {Box} baseBox
 * @param {Poly3[]} toolPolygons
 * @param {number} toleranceMm
 * @returns {FlushFace[]}
 */
function flushFacesOf(op, basePolygons, baseBox, toolPolygons, toleranceMm) {
  /** @type {BaseFace[]} */
  const baseFaces = []
  for (const polygon of basePolygons) {
    const vertices = /** @type {Vec3[]} */ (polygon.vertices)
    const plane = planeOf(vertices)
    if (plane !== null) baseFaces.push({ normal: plane.normal, w: plane.w, ...boxOf(vertices) })
  }
  /** @type {BoxGrid | null} Built on the first tool polygon near the base, not before. */
  let grid = null

  /** @type {FlushFace[]} */
  const faces = []
  for (const polygon of toolPolygons) {
    const vertices = /** @type {Vec3[]} */ (polygon.vertices)
    const box = boxOf(vertices)
    if (!boxesWithin(baseBox, box, toleranceMm)) continue
    const own = planeOf(vertices)
    if (own === null) continue
    grid ??= new BoxGrid(baseFaces, toleranceMm)
    /** @type {BaseFace | null} */
    let best = null
    let bestFar = Infinity
    for (const index of grid.near(box, toleranceMm)) {
      const candidate = baseFaces[index]
      const facing = dot(candidate.normal, own.normal)
      if (Math.abs(facing) < PARALLEL_COS) continue
      if (!boxesWithin(candidate, box, toleranceMm)) continue
      // Signed: negative is behind the base face, inside the base.
      let lowest = Infinity
      let highest = -Infinity
      for (const vertex of vertices) {
        const above = dot(candidate.normal, vertex) - candidate.w
        lowest = Math.min(lowest, above)
        highest = Math.max(highest, above)
      }
      const far = Math.max(highest, -lowest)
      if (far < toleranceMm && far < bestFar && leavesArtifact(op, facing > 0, highest)) {
        best = candidate
        bestFar = far
      }
    }
    if (best === null || bestFar <= ALREADY_FLUSH_MM) continue
    faces.push({ target: { normal: best.normal, w: best.w }, own, min: box.min, max: box.max })
  }
  return faces
}

/**
 * Whether a near-flush tool face would leave a thin artifact in `op`, so is worth moving.
 *
 * @param {FlushOp} op
 * @param {boolean} sameWay The tool face faces the same way as the base face.
 * @param {number} highestMm The tool face's farthest corner in front of the base face (negative
 *   when the whole face is behind it, inside the base).
 * @returns {boolean}
 */
function leavesArtifact(op, sameWay, highestMm) {
  // A union's step comes from a same-way face on either side; a gap across opposed faces leaves
  // no solid behind and is kept. A subtract's skin or nick, or an intersect's sliver, needs the
  // tool face inside the base.
  if (op === 'union') return sameWay
  return highestMm <= ALREADY_FLUSH_MM
}

/**
 * The tool's polygons with `faces` moved, or `null` when no corner moves. Each side a move
 * touches first takes every tool corner lying on it (the T-junction insertion in the module
 * doc), so the result is closed wherever the tool was.
 *
 * @param {Poly3[]} toolPolygons
 * @param {FlushFace[]} faces
 * @returns {Poly3[] | null}
 */
function movedPolygons(toolPolygons, faces) {
  const faceGrid = new BoxGrid(faces, ON_FACE_MM)
  const shift = (/** @type {Vec3} */ vertex) => moved(vertex, faces, faceGrid)

  // Every corner's new position (the same array when it stays), and every corner that moves.
  const shifted = toolPolygons.map((polygon) => polygon.vertices.map((vertex) => shift(/** @type {Vec3} */ (vertex))))
  /** @type {Box[]} */
  const movers = []
  shifted.forEach((corners, index) => {
    corners.forEach((corner, at) => {
      const vertex = /** @type {Vec3} */ (toolPolygons[index].vertices[at])
      if (corner !== vertex) movers.push({ min: vertex, max: vertex })
    })
  })
  if (movers.length === 0) return null
  const moverGrid = new BoxGrid(movers, ON_FACE_MM)

  // Which sides a move touches: an end moves, or a corner lying on the side does.
  /** @type {(boolean[] | null)[]} */
  const touchedSides = []
  /** @type {Box} */
  const reach = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  toolPolygons.forEach((polygon, index) => {
    const vertices = /** @type {Vec3[]} */ (polygon.vertices)
    const corners = shifted[index]
    /** @type {boolean[] | null} */
    let sides = null
    for (let at = 0; at < vertices.length; at += 1) {
      const next = (at + 1) % vertices.length
      const start = vertices[at]
      const end = vertices[next]
      const touched =
        corners[at] !== start ||
        corners[next] !== end ||
        moverGrid.near(segmentBox(start, end), ON_FACE_MM).some((mover) => alongSide(movers[mover].min, start, end) !== null)
      if (!touched) continue
      sides ??= vertices.map(() => false)
      sides[at] = true
      grow(reach, segmentBox(start, end))
    }
    touchedSides.push(sides)
  })

  // Every tool corner that could lie on a touched side, to insert.
  /** @type {Box[]} */
  const nearby = []
  for (const polygon of toolPolygons) {
    for (const vertex of /** @type {Vec3[]} */ (polygon.vertices)) {
      if (boxesWithin(reach, { min: vertex, max: vertex }, ON_FACE_MM)) nearby.push({ min: vertex, max: vertex })
    }
  }
  const cornerGrid = new BoxGrid(nearby, ON_FACE_MM)

  /** @type {Poly3[]} */
  const polygons = []
  toolPolygons.forEach((polygon, index) => {
    const sides = touchedSides[index]
    if (sides === null) {
      polygons.push(polygon)
      return
    }
    const vertices = /** @type {Vec3[]} */ (polygon.vertices)
    /** @type {Vec3[]} */
    const from = []
    /** @type {Vec3[]} */
    const to = []
    for (let at = 0; at < vertices.length; at += 1) {
      from.push(vertices[at])
      to.push(shifted[index][at])
      if (!sides[at]) continue
      for (const corner of edgeCorners(vertices[at], vertices[(at + 1) % vertices.length], nearby, cornerGrid)) {
        from.push(corner)
        to.push(shift(corner))
      }
    }
    pushMoved(polygons, from, to)
  })
  return polygons
}

/**
 * Where one tool corner ends up: unmoved (the same array) unless it lies on a face that moves,
 * else projected onto every plane its faces land on. Membership is decided from the corner's
 * original position alone, so every polygon sharing the corner moves it identically. Projecting
 * along perpendicular normals in turn is exact, and three passes settle the rare corner caught
 * between two planes that are not.
 *
 * @param {Vec3} vertex
 * @param {FlushFace[]} faces
 * @param {BoxGrid} grid Over `faces`.
 * @returns {Vec3}
 */
function moved(vertex, faces, grid) {
  /** @type {Plane[]} */
  const landing = []
  for (const index of grid.near({ min: vertex, max: vertex }, ON_FACE_MM)) {
    const face = faces[index]
    if (Math.abs(dot(face.own.normal, vertex) - face.own.w) > ON_FACE_MM) continue
    if (!boxesWithin(face, { min: vertex, max: vertex }, ON_FACE_MM)) continue
    if (!landing.some((target) => samePlane(target, face.target))) landing.push(face.target)
  }
  if (landing.length === 0) return vertex
  /** @type {Vec3} */
  let point = [vertex[0], vertex[1], vertex[2]]
  for (let pass = 0; pass < (landing.length === 1 ? 1 : 3); pass += 1) {
    for (const target of landing) {
      const off = dot(target.normal, point) - target.w
      point = [point[0] - off * target.normal[0], point[1] - off * target.normal[1], point[2] - off * target.normal[2]]
    }
  }
  return point
}

/**
 * The tool corners lying strictly inside the side from `start` to `end`, in order along it, each
 * position once.
 *
 * @param {Vec3} start
 * @param {Vec3} end
 * @param {Box[]} corners Point boxes.
 * @param {BoxGrid} grid Over `corners`.
 * @returns {Vec3[]}
 */
function edgeCorners(start, end, corners, grid) {
  /** @type {[number, Vec3][]} */
  const hits = []
  for (const index of grid.near(segmentBox(start, end), ON_FACE_MM)) {
    const corner = corners[index].min
    const along = alongSide(corner, start, end)
    if (along !== null) hits.push([along, corner])
  }
  hits.sort((left, right) => left[0] - right[0])
  /** @type {Vec3[]} */
  const inside = []
  for (const [, corner] of hits) {
    const last = inside[inside.length - 1]
    if (last === undefined || Math.hypot(corner[0] - last[0], corner[1] - last[1], corner[2] - last[2]) > FLAT_MM) inside.push(corner)
  }
  return inside
}

/**
 * How far along the side from `start` to `end` a point lies (0 to 1), or `null` unless it lies on
 * the side within {@link ON_FACE_MM} and clear of both ends by as much.
 *
 * @param {Vec3} point
 * @param {Vec3} start
 * @param {Vec3} end
 * @returns {number | null}
 */
function alongSide(point, start, end) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz
  if (!(lengthSquared > 0)) return null
  const along = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy + (point[2] - start[2]) * dz) / lengthSquared
  const length = Math.sqrt(lengthSquared)
  if (along * length <= ON_FACE_MM || (1 - along) * length <= ON_FACE_MM) return null
  const off = Math.hypot(start[0] + dx * along - point[0], start[1] + dy * along - point[1], start[2] + dz * along - point[2])
  return off <= ON_FACE_MM ? along : null
}

/**
 * Append a polygon some of whose corners moved, `from` its old corners (in order, with any corners
 * inserted on its sides) `to` their new positions. A corner the move left in line with its
 * neighbours is dropped; what remains is kept whole if still flat and convex, and ear-clipped
 * otherwise. A polygon the move collapsed to no area (an operand thinner than the tolerance) is
 * dropped.
 *
 * @param {Poly3[]} polygons
 * @param {Vec3[]} from
 * @param {Vec3[]} to
 */
function pushMoved(polygons, from, to) {
  const loop = to.slice()
  for (let removed = true; removed && loop.length >= 3; ) {
    removed = false
    for (let at = 0; at < loop.length && loop.length >= 3; at += 1) {
      const before = loop[(at + loop.length - 1) % loop.length]
      const after = loop[(at + 1) % loop.length]
      if (distanceToSegment(loop[at], before, after) > FLAT_MM) continue
      loop.splice(at, 1)
      at -= 1
      removed = true
    }
  }
  if (loop.length < 3) return
  const plane = planeOf(loop)
  if (plane === null) return
  if (loop.every((vertex) => Math.abs(dot(plane.normal, vertex) - plane.w) <= FLAT_MM) && isConvex(loop, plane.normal)) {
    polygons.push(geometries.poly3.create(loop))
    return
  }
  // Seen along the polygon's normal before it moved: every move is along a base face's normal,
  // parallel or perpendicular to it, so this view keeps the outline simple.
  const facing = planeOf(from)?.normal ?? plane.normal
  earClip(polygons, loop, facing)
}

/**
 * Triangulate a simple polygon by ear clipping, seen along `normal`, keeping its winding. Three
 * corners in line in that view but not in space (a side the move tilted towards the viewer) are
 * clipped as the thin triangle they make, which is what closes the polygon onto its neighbour.
 *
 * @param {Poly3[]} polygons
 * @param {Vec3[]} loop
 * @param {Vec3} normal
 */
function earClip(polygons, loop, normal) {
  const helper = Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = unit(cross(normal, /** @type {Vec3} */ (helper)))
  const v = cross(normal, u)
  const flat = loop.map((vertex) => [dot(u, vertex), dot(v, vertex)])
  let area = 0
  for (let at = 0; at < flat.length; at += 1) {
    const a = flat[at]
    const b = flat[(at + 1) % flat.length]
    area += a[0] * b[1] - b[0] * a[1]
  }
  const sign = area >= 0 ? 1 : -1
  const emit = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) => {
    const triangle = [loop[a], loop[b], loop[c]]
    if (planeOf(triangle) !== null) polygons.push(geometries.poly3.create(triangle))
  }

  const order = loop.map((_, at) => at)
  while (order.length > 3) {
    let clipped = false
    for (let k = 0; k < order.length; k += 1) {
      const a = order[(k + order.length - 1) % order.length]
      const b = order[k]
      const c = order[(k + 1) % order.length]
      const turn = sign * turnSine(flat[a], flat[b], flat[c])
      if (turn < -IN_LINE_SIN) continue
      if (turn > IN_LINE_SIN && order.some((other) => other !== a && other !== b && other !== c && inTriangle(flat[other], flat[a], flat[b], flat[c], sign))) {
        continue
      }
      emit(a, b, c)
      order.splice(k, 1)
      clipped = true
      break
    }
    // Not reached for an outline that is simple, which a sub-tolerance move of a convex polygon
    // is; a fan keeps the surface rather than dropping it.
    if (!clipped) break
  }
  for (let k = 1; k + 1 < order.length; k += 1) emit(order[0], order[k], order[k + 1])
}

/**
 * The sine of the turn from `a`→`b` to `b`→`c` in 2D, positive to the left.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @param {number[]} c
 * @returns {number}
 */
function turnSine(a, b, c) {
  const ux = b[0] - a[0]
  const uy = b[1] - a[1]
  const vx = c[0] - b[0]
  const vy = c[1] - b[1]
  const lengths = Math.hypot(ux, uy) * Math.hypot(vx, vy)
  return lengths > 0 ? (ux * vy - uy * vx) / lengths : 0
}

/**
 * Whether `p` lies inside or on the 2D triangle `a b c`, wound the way `sign` says.
 *
 * @param {number[]} p
 * @param {number[]} a
 * @param {number[]} b
 * @param {number[]} c
 * @param {number} sign
 * @returns {boolean}
 */
function inTriangle(p, a, b, c, sign) {
  const side = (/** @type {number[]} */ s, /** @type {number[]} */ t) => sign * ((t[0] - s[0]) * (p[1] - s[1]) - (t[1] - s[1]) * (p[0] - s[0]))
  return side(a, b) >= 0 && side(b, c) >= 0 && side(c, a) >= 0
}

/**
 * Whether every corner of a flat loop turns the same way about `normal`.
 *
 * @param {Vec3[]} loop
 * @param {Vec3} normal
 * @returns {boolean}
 */
function isConvex(loop, normal) {
  for (let at = 0; at < loop.length; at += 1) {
    const a = loop[(at + loop.length - 1) % loop.length]
    const b = loop[at]
    const c = loop[(at + 1) % loop.length]
    const turn = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - b[0], c[1] - b[1], c[2] - b[2]])
    if (dot(turn, normal) <= 0) return false
  }
  return true
}

/**
 * @param {Vec3} point
 * @param {Vec3} start
 * @param {Vec3} end
 * @returns {number} mm.
 */
function distanceToSegment(point, start, end) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const lengthSquared = dx * dx + dy * dy + dz * dz
  const along = lengthSquared > 0 ? Math.min(1, Math.max(0, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy + (point[2] - start[2]) * dz) / lengthSquared)) : 0
  return Math.hypot(start[0] + dx * along - point[0], start[1] + dy * along - point[1], start[2] + dz * along - point[2])
}

/**
 * A uniform grid over boxes, so a search asks only the boxes near it rather than every one
 * (`TODO/FIND-core-111`'s cost finding). Cells are sized per axis from the median box extent,
 * so long thin faces (the kernel's sweep-line strips) span few cells; a box that would span many
 * goes on a short list every search reads. A search spanning more cells than there are boxes
 * reads every box instead. Callers still test each box returned: the grid only narrows.
 */
export class BoxGrid {
  /**
   * @param {Box[]} boxes
   * @param {number} minCellMm No cell is smaller than this along any axis.
   */
  constructor(boxes, minCellMm) {
    this.boxes = boxes
    /** @type {Box} */
    this.bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
    for (const box of boxes) grow(this.bounds, box)
    this.stamp = new Uint32Array(boxes.length)
    this.mark = 0
    /** @type {number[]} */
    this.hits = []
    /** @type {number[]} */
    this.large = []
    /** @type {Map<number, number[]>} */
    this.cells = new Map()
    /** @type {Vec3} */
    this.size = [1, 1, 1]
    /** @type {Vec3} */
    this.count = [1, 1, 1]
    if (boxes.length === 0) return

    const limit = Math.min(MAX_AXIS_CELLS, Math.max(1, Math.ceil(2 * Math.cbrt(boxes.length))))
    const step = Math.max(1, Math.floor(boxes.length / 1024))
    for (let axis = 0; axis < 3; axis += 1) {
      /** @type {number[]} */
      const extents = []
      for (let index = 0; index < boxes.length; index += step) extents.push(boxes[index].max[axis] - boxes[index].min[axis])
      extents.sort((left, right) => left - right)
      const span = this.bounds.max[axis] - this.bounds.min[axis]
      const size = Math.max(extents[extents.length >> 1], span / limit, minCellMm)
      this.size[axis] = size > 0 && Number.isFinite(size) ? size : 1
      this.count[axis] = Math.min(limit, Math.floor(span / this.size[axis])) + 1
    }
    boxes.forEach((box, index) => {
      const range = this.rangeOf(box, 0)
      if ((range[1] - range[0] + 1) * (range[3] - range[2] + 1) * (range[5] - range[4] + 1) > LARGE_BOX_CELLS) {
        this.large.push(index)
        return
      }
      this.visit(range, (key) => {
        const cell = this.cells.get(key)
        if (cell === undefined) this.cells.set(key, [index])
        else cell.push(index)
      })
    })
  }

  /**
   * Indexes of every box that may come within `padMm` of `box`, each once. The array is reused by
   * the next call.
   *
   * @param {Box} box
   * @param {number} padMm
   * @returns {number[]}
   */
  near(box, padMm) {
    const hits = this.hits
    hits.length = 0
    if (this.boxes.length === 0 || !boxesWithin(this.bounds, box, padMm)) return hits
    const range = this.rangeOf(box, padMm)
    if ((range[1] - range[0] + 1) * (range[3] - range[2] + 1) * (range[5] - range[4] + 1) > this.boxes.length) {
      for (let index = 0; index < this.boxes.length; index += 1) hits.push(index)
      return hits
    }
    this.mark += 1
    const { stamp, mark } = this
    const take = (/** @type {number} */ index) => {
      if (stamp[index] === mark) return
      stamp[index] = mark
      hits.push(index)
    }
    this.visit(range, (key) => this.cells.get(key)?.forEach(take))
    this.large.forEach(take)
    return hits
  }

  /**
   * @param {Box} box
   * @param {number} padMm
   * @returns {number[]} `[x0, x1, y0, y1, z0, z1]`, inclusive and clamped to the grid.
   */
  rangeOf(box, padMm) {
    /** @type {number[]} */
    const range = []
    for (let axis = 0; axis < 3; axis += 1) {
      const cell = (/** @type {number} */ value) =>
        Math.min(this.count[axis] - 1, Math.max(0, Math.floor((value - this.bounds.min[axis]) / this.size[axis])))
      range.push(cell(box.min[axis] - padMm), cell(box.max[axis] + padMm))
    }
    return range
  }

  /**
   * @param {number[]} range From {@link BoxGrid#rangeOf}.
   * @param {(key: number) => void} each
   */
  visit(range, each) {
    for (let x = range[0]; x <= range[1]; x += 1) {
      for (let y = range[2]; y <= range[3]; y += 1) {
        for (let z = range[4]; z <= range[5]; z += 1) each((x * this.count[1] + y) * this.count[2] + z)
      }
    }
  }
}

/**
 * A polygon's plane by Newell's method, which stays well defined for a polygon with collinear
 * corners; `null` for one with no area.
 *
 * @param {Vec3[]} vertices
 * @returns {Plane | null}
 */
export function planeOf(vertices) {
  let nx = 0
  let ny = 0
  let nz = 0
  for (let index = 0; index < vertices.length; index += 1) {
    const a = vertices[index]
    const b = vertices[(index + 1) % vertices.length]
    nx += (a[1] - b[1]) * (a[2] + b[2])
    ny += (a[2] - b[2]) * (a[0] + b[0])
    nz += (a[0] - b[0]) * (a[1] + b[1])
  }
  const length = Math.hypot(nx, ny, nz)
  // Newell's vector is twice the area; below this the polygon is a sliver with no facing.
  if (!(length > 1e-12)) return null
  /** @type {Vec3} */
  const normal = [nx / length, ny / length, nz / length]
  let w = 0
  for (const vertex of vertices) w += dot(normal, vertex)
  return { normal, w: w / vertices.length }
}

/**
 * @param {Plane} a
 * @param {Plane} b
 * @returns {boolean}
 */
function samePlane(a, b) {
  return dot(a.normal, b.normal) > 1 - 1e-12 && Math.abs(a.w - b.w) <= FLAT_MM
}

/**
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @returns {number}
 */
export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/**
 * @param {ArrayLike<number>} a
 * @param {ArrayLike<number>} b
 * @returns {Vec3}
 */
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/**
 * @param {Vec3} a
 * @returns {Vec3}
 */
function unit(a) {
  const length = Math.hypot(a[0], a[1], a[2])
  return [a[0] / length, a[1] / length, a[2] / length]
}

/**
 * @param {Vec3[]} vertices
 * @returns {Box}
 */
export function boxOf(vertices) {
  /** @type {Vec3} */
  const min = [Infinity, Infinity, Infinity]
  /** @type {Vec3} */
  const max = [-Infinity, -Infinity, -Infinity]
  for (const vertex of vertices) {
    for (let axis = 0; axis < 3; axis += 1) {
      if (vertex[axis] < min[axis]) min[axis] = vertex[axis]
      if (vertex[axis] > max[axis]) max[axis] = vertex[axis]
    }
  }
  return { min, max }
}

/**
 * @param {Vec3} start
 * @param {Vec3} end
 * @returns {Box}
 */
function segmentBox(start, end) {
  return boxOf([start, end])
}

/**
 * @param {Poly3[]} polygons
 * @returns {Box}
 */
function boxOfPolygons(polygons) {
  /** @type {Box} */
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  for (const polygon of polygons) grow(box, boxOf(/** @type {Vec3[]} */ (polygon.vertices)))
  return box
}

/**
 * @param {Box} box Widened in place.
 * @param {Box} other
 */
function grow(box, other) {
  for (let axis = 0; axis < 3; axis += 1) {
    box.min[axis] = Math.min(box.min[axis], other.min[axis])
    box.max[axis] = Math.max(box.max[axis], other.max[axis])
  }
}

/**
 * Whether two boxes come within `padMm` of each other on every axis.
 *
 * @param {{ min: ArrayLike<number>, max: ArrayLike<number> }} a
 * @param {{ min: ArrayLike<number>, max: ArrayLike<number> }} b
 * @param {number} padMm
 * @returns {boolean}
 */
export function boxesWithin(a, b, padMm) {
  for (let axis = 0; axis < 3; axis += 1) {
    if (a.min[axis] > b.max[axis] + padMm || b.min[axis] > a.max[axis] + padMm) return false
  }
  return true
}
