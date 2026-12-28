// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The section properties of a plane cut through a body (`TODO/FIND-core-135`): area,
 * centroid, second moments of area, principal axes and extreme-fibre distances, the numbers
 * σ = M·c / I reads (`docs/decisions/3d-print-analysis.md`, Physics).
 *
 * ## The frame
 *
 * Every 2D result is in the plane's own frame, {@link SectionFrame}: an origin on the plane
 * and two unit axes `u`, `v` with `u × v = normal`. {@link sectionToWorld} and
 * {@link worldToSection} convert, so a caller never guesses which way `u` points. Without a
 * given `uAxis`, `u` is the world axis least aligned with the normal, with its normal
 * component removed (a z-normal plane reads u = +x, v = +y).
 *
 * ## How the cut is made
 *
 * The plane slices the closed shells the export writes (`closedShellsOf`, shared with
 * `./massProperties.js`, so an open body is refused with the same sentence). Corners are
 * welded by the serializer's snap grid (`CornerIdentity`, `../kernel/watertight.js`), and a
 * crossing point is keyed by the welded edge it lies on, so the two triangles that share an
 * edge produce the very same point and the segments join into closed loops exactly. Each
 * segment runs with the solid on its left seen from +normal, so outer loops wind
 * counter-clockwise and holes clockwise, and Green's theorem over every loop, signed, gives
 * the section's integrals with each hole already subtracted.
 *
 * ## Degenerate planes
 *
 * A corner within the weld tolerance of the plane is *on* it. Such a corner is read as lying
 * just to one side (a symbolic perturbation), so no crossing ever falls exactly on a vertex
 * and every triangle crosses the plane in 0 or 2 edges. When any corner is on the plane the
 * cut is made both ways, i.e. with the plane nudged a hair either side, and the larger area is
 * reported: a plane lying on a face reads that face (the cut of the closed solid), one on a
 * step reads the larger side, and one that only touches an edge or a vertex reads empty. Loops
 * that enclose no area (a sliver of zero thickness, a doubled edge) are dropped, so a result
 * never carries a zero-area loop (the concern `TODO/FIND-core-093` raised for thin readings).
 *
 * ## Units
 *
 * Millimetres in. Area mm², centroid and fibre distances mm, second moments mm⁴. `IxxMm4` is
 * ∫v² dA about the centroidal axis parallel to u, `IyyMm4` is ∫u² dA about the one parallel to
 * v, and `IxyMm4` is the product ∫u·v dA, all about the centroid.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/sectionProperties
 */

import modeling from '@jscad/modeling'

import { CornerIdentity } from '../kernel/watertight.js'
import { closedShellsOf } from './massProperties.js'

const { geometries, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../kernel/group.js').Group} Group */
/** @typedef {[number, number, number]} Vec3Mm */
/** @typedef {[number, number]} Vec2Mm */
/** @typedef {import('./massProperties.js').Refusal} Refusal */

/**
 * A cutting plane, world millimetres.
 *
 * @typedef {object} SectionPlane
 * @property {Readonly<Vec3Mm>} pointMm Any point on the plane; the frame's origin.
 * @property {Readonly<Vec3Mm>} normal Any non-zero length.
 * @property {Readonly<Vec3Mm>} [uAxis] Which way the frame's u runs; its normal component is removed.
 */

/**
 * The plane's 2D frame: `world = originMm + u·uAxis + v·vAxis`, with `uAxis × vAxis = normal`.
 *
 * @typedef {object} SectionFrame
 * @property {Vec3Mm} originMm
 * @property {Vec3Mm} uAxis Unit.
 * @property {Vec3Mm} vAxis Unit.
 * @property {Vec3Mm} normal Unit.
 */

/**
 * One closed loop of the cut.
 *
 * @typedef {object} SectionLoop
 * @property {Vec2Mm[]} pointsMm In the frame, mm; counter-clockwise for an outline, clockwise for a hole.
 * @property {number} areaMm2 Signed: positive for an outline, negative for a hole.
 * @property {boolean} hole
 */

/**
 * The farthest material from a centroidal axis, each side of it.
 *
 * @typedef {object} ExtremeFibre
 * @property {Vec2Mm} direction Unit, in the frame: the side called positive.
 * @property {number} positiveMm Farthest distance along `direction`, mm (≥ 0).
 * @property {number} negativeMm Farthest distance against it, mm (≥ 0).
 */

/**
 * @typedef {object} PrincipalAxes
 * @property {number} I1Mm4 The larger principal second moment, mm⁴.
 * @property {number} I2Mm4 The smaller, mm⁴.
 * @property {number} angleRad From u to `axis1`, counter-clockwise seen from +normal, in (−π/2, π/2].
 * @property {Vec2Mm} axis1 Unit, in the frame: the axis `I1Mm4` is about (the strong axis).
 * @property {Vec2Mm} axis2 Unit: `axis1` turned a quarter turn counter-clockwise.
 */

/**
 * @typedef {object} SectionProperties
 * @property {true} ok
 * @property {SectionFrame} frame
 * @property {boolean} empty The plane misses the body, or only touches it.
 * @property {SectionLoop[]} loops
 * @property {number} islands Outline loops.
 * @property {number} holes Hole loops.
 * @property {number} areaMm2
 * @property {Vec2Mm | null} centroidMm In the frame; `null` when empty.
 * @property {Vec3Mm | null} centroidWorldMm
 * @property {number} IxxMm4 ∫v² dA about the centroid, mm⁴.
 * @property {number} IyyMm4 ∫u² dA about the centroid, mm⁴.
 * @property {number} IxyMm4 ∫u·v dA about the centroid, mm⁴.
 * @property {PrincipalAxes | null} principal
 * @property {{ aboutU: ExtremeFibre, aboutV: ExtremeFibre, aboutAxis1: ExtremeFibre, aboutAxis2: ExtremeFibre } | null} extremeFibreMm
 *   Distances from each centroidal bending axis to the farthest material.
 */

/** @typedef {SectionProperties | Refusal} SectionResult */

/**
 * @param {readonly number[]} vector
 * @returns {number}
 */
function length3(vector) {
  return Math.hypot(vector[0], vector[1], vector[2])
}

/**
 * The plane's 2D frame (see {@link SectionFrame}).
 *
 * @param {SectionPlane} plane World millimetres.
 * @returns {SectionFrame}
 * @throws {RangeError} For a non-finite point, a zero normal, or a `uAxis` along the normal.
 */
export function sectionFrameOf(plane) {
  const { pointMm, normal: rawNormal } = plane
  if (![...pointMm, ...rawNormal].every(Number.isFinite)) {
    throw new RangeError('A section plane needs a finite point and normal, in millimetres.')
  }
  const size = length3(rawNormal)
  if (!(size > 0)) throw new RangeError('A section plane needs a non-zero normal.')
  /** @type {Vec3Mm} */
  const normal = [rawNormal[0] / size + 0, rawNormal[1] / size + 0, rawNormal[2] / size + 0]
  let along = plane.uAxis
  if (along === undefined) {
    // The world axis least aligned with the normal; the first such on a tie.
    const magnitudes = normal.map(Math.abs)
    const axis = magnitudes.indexOf(Math.min(...magnitudes))
    along = /** @type {Vec3Mm} */ ([0, 0, 0].map((_, index) => (index === axis ? 1 : 0)))
  } else if (!along.every(Number.isFinite)) {
    throw new RangeError('A section plane uAxis must be finite.')
  }
  const dot = along[0] * normal[0] + along[1] * normal[1] + along[2] * normal[2]
  const u = [along[0] - dot * normal[0], along[1] - dot * normal[1], along[2] - dot * normal[2]]
  const uSize = length3(u)
  if (!(uSize > 1e-9 * length3(along))) throw new RangeError('A section plane uAxis must not run along its normal.')
  /** @type {Vec3Mm} */
  const uAxis = [u[0] / uSize + 0, u[1] / uSize + 0, u[2] / uSize + 0]
  /** @type {Vec3Mm} */
  const vAxis = [
    normal[1] * uAxis[2] - normal[2] * uAxis[1] + 0,
    normal[2] * uAxis[0] - normal[0] * uAxis[2] + 0,
    normal[0] * uAxis[1] - normal[1] * uAxis[0] + 0,
  ]
  return { originMm: [pointMm[0], pointMm[1], pointMm[2]], uAxis, vAxis, normal }
}

/**
 * A point in the section frame, in world millimetres.
 *
 * @param {SectionFrame} frame
 * @param {Readonly<Vec2Mm>} uvMm
 * @returns {Vec3Mm}
 */
export function sectionToWorld(frame, uvMm) {
  const [u, v] = uvMm
  const { originMm: o, uAxis: a, vAxis: b } = frame
  return [o[0] + u * a[0] + v * b[0], o[1] + u * a[1] + v * b[1], o[2] + u * a[2] + v * b[2]]
}

/**
 * A world point projected into the section frame (its distance from the plane dropped).
 *
 * @param {SectionFrame} frame
 * @param {Readonly<Vec3Mm>} pointMm World millimetres.
 * @returns {Vec2Mm}
 */
export function worldToSection(frame, pointMm) {
  const { originMm: o, uAxis: a, vAxis: b } = frame
  const dx = pointMm[0] - o[0]
  const dy = pointMm[1] - o[1]
  const dz = pointMm[2] - o[2]
  return [dx * a[0] + dy * a[1] + dz * a[2], dx * b[0] + dy * b[1] + dz * b[2]]
}

/**
 * The section properties of `plane`'s cut through a closed body. A plane that misses the body
 * is an empty section, not an error; an open or non-manifold body is refused with a sentence.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @param {SectionPlane} plane World millimetres.
 * @returns {SectionResult}
 * @throws {RangeError} For a malformed plane ({@link sectionFrameOf}).
 */
export function sectionOf(geometry, plane) {
  const frame = sectionFrameOf(plane)
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return closed

  const meshes = closed.shells.map((shell) => weldedMesh(shell, frame))
  const touches = meshes.some((mesh) => mesh.touches)
  // Each mesh is sliced with on-plane corners read above the plane (+1), and, when any corner
  // is on it, below (−1) as well; the larger cut is the closed solid's.
  const above = sliceAll(meshes, frame, 1)
  if (typeof above === 'string') return { ok: false, reason: above }
  let loops = above
  if (touches) {
    const below = sliceAll(meshes, frame, -1)
    if (typeof below === 'string') return { ok: false, reason: below }
    if (totalArea(below) > totalArea(loops)) loops = below
  }
  if (totalArea(loops) < 0) {
    return { ok: false, reason: 'It is inside out (its faces point inward), so its section reads negative; flip it first.' }
  }
  return propertiesOf(frame, loops)
}

/**
 * @param {SectionLoop[]} loops
 * @returns {number}
 */
function totalArea(loops) {
  let sum = 0
  for (const loop of loops) sum += loop.areaMm2
  return sum
}

/**
 * One shell's polygons as welded corner ids, with each corner's signed distance from the plane.
 *
 * @typedef {object} WeldedMesh
 * @property {number[][]} polygons Corner ids per polygon, in winding order.
 * @property {Float64Array} position `3 × corners`: each corner's first-seen position, mm.
 * @property {Float64Array} distance Signed distance from the plane per corner, mm; 0 when on it.
 * @property {number} cornerCount
 * @property {number} tolerance The weld radius, mm.
 * @property {boolean} touches Some corner is on the plane.
 */

/**
 * @param {Geom3} shell
 * @param {SectionFrame} frame
 * @returns {WeldedMesh}
 */
function weldedMesh(shell, frame) {
  const source = geometries.geom3.toPolygons(shell)
  const epsilon = measurements.measureEpsilon(shell)
  const tolerance = epsilon > 0 ? epsilon : 1e-9
  const identity = new CornerIdentity(tolerance)
  /** @type {number[]} */
  const positions = []
  const polygons = source.map((polygon) =>
    polygon.vertices.map((vertex) => {
      const id = identity.idOf(vertex)
      if (id * 3 === positions.length) positions.push(vertex[0], vertex[1], vertex[2])
      return id
    })
  )
  const cornerCount = identity.size
  const position = Float64Array.from(positions)
  const distance = new Float64Array(cornerCount)
  const { originMm: o, normal: n } = frame
  let touches = false
  for (let id = 0; id < cornerCount; id += 1) {
    const d =
      (position[id * 3] - o[0]) * n[0] + (position[id * 3 + 1] - o[1]) * n[1] + (position[id * 3 + 2] - o[2]) * n[2]
    if (Math.abs(d) <= tolerance) {
      distance[id] = 0
      touches = true
    } else {
      distance[id] = d
    }
  }
  return { polygons, position, distance, cornerCount, tolerance, touches }
}

/**
 * @param {WeldedMesh[]} meshes
 * @param {SectionFrame} frame
 * @param {1 | -1} onPlaneSide Which side a corner on the plane is read as.
 * @returns {SectionLoop[] | string} The loops, or the sentence a refusal carries.
 */
function sliceAll(meshes, frame, onPlaneSide) {
  /** @type {SectionLoop[]} */
  const loops = []
  for (const mesh of meshes) {
    const sliced = sliceMesh(mesh, frame, onPlaneSide)
    if (typeof sliced === 'string') return sliced
    loops.push(...sliced)
  }
  return loops
}

/**
 * Slice one welded shell into the cut's closed loops.
 *
 * Every triangle of a polygon's fan whose corners fall both sides crosses in exactly two
 * edges. Walking the triangle's own winding, the edge that goes from above to below starts
 * the segment and the one from below to above ends it; with outward-facing triangles that
 * leaves the solid on the segment's left, seen from +normal.
 *
 * @param {WeldedMesh} mesh
 * @param {SectionFrame} frame
 * @param {1 | -1} onPlaneSide
 * @returns {SectionLoop[] | string}
 */
function sliceMesh(mesh, frame, onPlaneSide) {
  const { polygons, distance, cornerCount } = mesh
  /** @param {number} id @returns {boolean} */
  const isAbove = (id) => (distance[id] === 0 ? onPlaneSide > 0 : distance[id] > 0)
  /** @type {Map<number, number>} Edge key where a segment starts → edge key where it ends. */
  const next = new Map()
  /** @type {Map<number, [number, number]>} Edge key → its (lo, hi) corner ids. */
  const edgeOf = new Map()
  /** @param {number} a @param {number} b @returns {number} */
  const keyOf = (a, b) => {
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    const key = lo * cornerCount + hi
    if (!edgeOf.has(key)) edgeOf.set(key, [lo, hi])
    return key
  }

  for (const ids of polygons) {
    for (let corner = 1; corner + 1 < ids.length; corner += 1) {
      const a = ids[0]
      const b = ids[corner]
      const c = ids[corner + 1]
      // A fan triangle the weld collapsed has no area and no segment of its own to give.
      if (a === b || b === c || c === a) continue
      const sa = isAbove(a)
      const sb = isAbove(b)
      const sc = isAbove(c)
      if (sa === sb && sb === sc) continue
      /** @type {number | undefined} */
      let start
      /** @type {number | undefined} */
      let end
      for (const [from, fromAbove, to, toAbove] of /** @type {[number, boolean, number, boolean][]} */ ([
        [a, sa, b, sb],
        [b, sb, c, sc],
        [c, sc, a, sa],
      ])) {
        if (fromAbove && !toAbove) start = keyOf(from, to)
        else if (!fromAbove && toAbove) end = keyOf(from, to)
      }
      if (start === undefined || end === undefined) continue
      if (next.has(start)) return 'Not watertight: the cut met an edge shared by more than two faces; repair it first.'
      next.set(start, end)
    }
  }

  /** @type {SectionLoop[]} */
  const loops = []
  /** @type {Set<number>} */
  const visited = new Set()
  for (const first of next.keys()) {
    if (visited.has(first)) continue
    /** @type {Vec2Mm[]} */
    const points = []
    let key = first
    for (;;) {
      visited.add(key)
      points.push(crossingOf(mesh, frame, /** @type {[number, number]} */ (edgeOf.get(key))))
      const following = next.get(key)
      if (following === undefined) return 'Not watertight: the cut did not close into loops; repair it first.'
      key = following
      if (key === first) break
      if (visited.has(key)) return 'Not watertight: the cut crossed itself; repair it first.'
    }
    const loop = cleanLoop(points, mesh.tolerance)
    if (loop !== null) loops.push(loop)
  }
  return loops
}

/**
 * Where the plane crosses a welded edge, in the frame. Computed from the edge's corner ids in
 * a fixed order, so the two triangles sharing the edge get the identical point.
 *
 * @param {WeldedMesh} mesh
 * @param {SectionFrame} frame
 * @param {[number, number]} edge (lo, hi) corner ids.
 * @returns {Vec2Mm}
 */
function crossingOf(mesh, frame, [lo, hi]) {
  const { position: p, distance } = mesh
  const dLo = distance[lo]
  const dHi = distance[hi]
  // One end may sit on the plane (distance 0): then the crossing is that corner exactly.
  const t = dLo === dHi ? 0 : dLo / (dLo - dHi)
  /** @type {Vec3Mm} */
  const point = [
    p[lo * 3] + t * (p[hi * 3] - p[lo * 3]),
    p[lo * 3 + 1] + t * (p[hi * 3 + 1] - p[lo * 3 + 1]),
    p[lo * 3 + 2] + t * (p[hi * 3 + 2] - p[lo * 3 + 2]),
  ]
  return worldToSection(frame, point)
}

/**
 * Drop repeated and collinear points (a fan's diagonals all cross a flat face on one line, and
 * several crossings land on one corner on the plane), then the loop itself when it encloses
 * nothing: under one weld radius times its perimeter.
 *
 * @param {Vec2Mm[]} points
 * @param {number} tolerance mm.
 * @returns {SectionLoop | null}
 */
function cleanLoop(points, tolerance) {
  let ring = points
  for (let pass = 0; pass < 2 && ring.length >= 3; pass += 1) {
    /** @type {Vec2Mm[]} */
    const kept = []
    for (let index = 0; index < ring.length; index += 1) {
      const previous = kept.length > 0 ? kept[kept.length - 1] : ring[ring.length - 1]
      const point = ring[index]
      // The last point's neighbour is the first one kept: the first ones of all may have been dropped for the last.
      const following = ring[index + 1] ?? kept[0] ?? ring[0]
      const ax = point[0] - previous[0]
      const ay = point[1] - previous[1]
      const bx = following[0] - point[0]
      const by = following[1] - point[1]
      const span = Math.hypot(following[0] - previous[0], following[1] - previous[1])
      // Repeated, or within the weld radius of the line through its neighbours (and between them).
      if (Math.hypot(ax, ay) <= tolerance) continue
      if (span > 0 && Math.abs(ax * by - ay * bx) / span <= tolerance && ax * bx + ay * by > 0) continue
      kept.push(point)
    }
    ring = kept
  }
  if (ring.length < 3) return null
  let twiceArea = 0
  let perimeter = 0
  for (let index = 0; index < ring.length; index += 1) {
    const [x0, y0] = ring[index]
    const [x1, y1] = ring[(index + 1) % ring.length]
    twiceArea += x0 * y1 - x1 * y0
    perimeter += Math.hypot(x1 - x0, y1 - y0)
  }
  const areaMm2 = twiceArea / 2
  if (!(Math.abs(areaMm2) > tolerance * perimeter)) return null
  return { pointsMm: ring, areaMm2, hole: areaMm2 < 0 }
}

/**
 * Green's theorem over the signed loops, about a reference point near them for precision,
 * then the parallel-axis theorem to the centroid.
 *
 * @param {SectionFrame} frame
 * @param {SectionLoop[]} loops
 * @returns {SectionProperties}
 */
function propertiesOf(frame, loops) {
  const area = totalArea(loops)
  if (loops.length === 0 || !(area > 0)) {
    return {
      ok: true,
      frame,
      empty: true,
      loops: [],
      islands: 0,
      holes: 0,
      areaMm2: 0,
      centroidMm: null,
      centroidWorldMm: null,
      IxxMm4: 0,
      IyyMm4: 0,
      IxyMm4: 0,
      principal: null,
      extremeFibreMm: null,
    }
  }
  let minU = Infinity
  let minV = Infinity
  let maxU = -Infinity
  let maxV = -Infinity
  for (const loop of loops) {
    for (const [u, v] of loop.pointsMm) {
      if (u < minU) minU = u
      if (u > maxU) maxU = u
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
  }
  const ru = (minU + maxU) / 2
  const rv = (minV + maxV) / 2

  let a2 = 0 // 2A
  let su = 0 // 6 ∫u
  let sv = 0 // 6 ∫v
  let suu = 0 // 12 ∫u²
  let svv = 0 // 12 ∫v²
  let suv = 0 // 24 ∫uv
  for (const loop of loops) {
    const ring = loop.pointsMm
    for (let index = 0; index < ring.length; index += 1) {
      const x0 = ring[index][0] - ru
      const y0 = ring[index][1] - rv
      const following = ring[(index + 1) % ring.length]
      const x1 = following[0] - ru
      const y1 = following[1] - rv
      const cross = x0 * y1 - x1 * y0
      a2 += cross
      su += (x0 + x1) * cross
      sv += (y0 + y1) * cross
      suu += (x0 * x0 + x0 * x1 + x1 * x1) * cross
      svv += (y0 * y0 + y0 * y1 + y1 * y1) * cross
      suv += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * cross
    }
  }
  const A = a2 / 2
  const cu = su / 6 / A
  const cv = sv / 6 / A
  const Ixx = svv / 12 - A * cv * cv
  const Iyy = suu / 12 - A * cu * cu
  const Ixy = suv / 24 - A * cu * cv
  /** @type {Vec2Mm} */
  const centroidMm = [cu + ru, cv + rv]

  // Stationary I about an axis at angle θ from u: tan 2θ = −2·Ixy / (Ixx − Iyy); this root is the maximum.
  let angleRad = 0.5 * Math.atan2(-2 * Ixy, Ixx - Iyy)
  if (angleRad <= -Math.PI / 2) angleRad += Math.PI
  const mean = (Ixx + Iyy) / 2
  const radius = Math.hypot((Ixx - Iyy) / 2, Ixy)
  /** @type {Vec2Mm} */
  const axis1 = [Math.cos(angleRad), Math.sin(angleRad)]
  /** @type {Vec2Mm} */
  const axis2 = [-axis1[1], axis1[0]]

  /** @param {Vec2Mm} direction @returns {ExtremeFibre} */
  const fibre = (direction) => {
    let positive = 0
    let negative = 0
    for (const loop of loops) {
      for (const [u, v] of loop.pointsMm) {
        const along = (u - centroidMm[0]) * direction[0] + (v - centroidMm[1]) * direction[1]
        if (along > positive) positive = along
        if (-along > negative) negative = -along
      }
    }
    return { direction, positiveMm: positive, negativeMm: negative }
  }

  return {
    ok: true,
    frame,
    empty: false,
    loops,
    islands: loops.filter((loop) => !loop.hole).length,
    holes: loops.filter((loop) => loop.hole).length,
    areaMm2: A,
    centroidMm,
    centroidWorldMm: sectionToWorld(frame, centroidMm),
    IxxMm4: Ixx,
    IyyMm4: Iyy,
    IxyMm4: Ixy,
    principal: { I1Mm4: mean + radius, I2Mm4: mean - radius, angleRad, axis1, axis2 },
    extremeFibreMm: {
      // Bending about an axis, the fibres are measured across it: u's across is v, and so on.
      aboutU: fibre([0, 1]),
      aboutV: fibre([1, 0]),
      aboutAxis1: fibre(axis2),
      aboutAxis2: fibre(axis1),
    },
  }
}
