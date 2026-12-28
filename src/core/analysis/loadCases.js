// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Load cases on a printed body (`TODO/ai-078`, `docs/decisions/3d-print-analysis.md`, Phase 1):
 * where a body is most stressed under a stated load, by hand formula, compared with each material
 * for two print orientations. The geometry is read from the body itself, by plane cuts
 * (`./sectionProperties.js`); the formulas are `core-137`'s (`./formulas/`); the allowables are
 * `core-136`'s (`./materials.js`). Nothing here guesses a support, a load point or an end condition:
 * a missing one is a refusal with a sentence.
 *
 * ## The cases
 *
 * - **cantilever**: held at one point, a point load at another. The member is the straight line
 *   between them. Sections are cut square to it at {@link STATIONS} stations; the moment at a
 *   station x from the held point is F⊥·(L − x), so σ = M·c / I (`cantileverPointLoad`).
 * - **beam**: simply supported at two points, a point load between them. M(x) is the triangle
 *   of a point load at a from the first support: F·b·x / L before it, F·a·(L − x) / L after.
 * - **column**: base and top; a load along the axis. P / A on the smallest section, and Euler's
 *   critical load on the weakest second moment (`eulerBuckling`), with a stated end condition.
 * - **snap_fit**: an arm from its root to the hook, a deflection rather than a force
 *   (`snapFitStrain`), compared with each material's allowable strain.
 * - **gear_tooth**: Lewis bending (`lewisBendingStress`) from the gear's own parameters.
 * - **pressure**: the hoop stress of a tube cut square to its axis (`hoopStress`). No margin is
 *   computed for it at all (`docs/decisions/3d-print-analysis.md`, Safety); the caller adds the
 *   fixed warning.
 *
 * ## A line that is not square to the end it starts from (`TODO/core-215`)
 *
 * The middle of an end that has lost a corner is a little off the member's axis, so the line is tilted. A cut square to
 * it near an end runs out through that end and holds a part of the section: half of it, however small the tilt. So such
 * a cut is moved along to where it clears the end ({@link endFaceOf}), and keeps the larger of the two moments. Any
 * tilted cut also smears a step, and misses what a groove or a neck leaves. So the member is cut a second time parallel
 * to the end's face, which is square to a straight part, and the worst of both is the answer. Those second cuts count
 * whatever they hold, since all of the moment passes through it. A line more than 45° off every face at its ends has no
 * end to clear, and a line square to its end has one set, as ever.
 *
 * ## Between the stations
 *
 * A groove, a notch or a cross hole can be narrower than the gap between two stations. So the whole member is also read
 * at every corner of the body along it (`./sectionProfile.js`), and where a place is weaker than both of its
 * neighbouring stations by more than {@link HIDDEN_RATIO}, it is cut as well ({@link hiddenBetween}). Past the outermost
 * stations it must be weaker than the member's own end too: an end that is only rounded or bevelled is not a groove. A
 * body with no such place has the cuts it always had, and a place found can only raise the answer. A rib or collar that
 * fits between two stations is not weaker than they are, so its corners are not read.
 *
 * ## Stress raisers
 *
 * Between two stations whose depth (the section's extent across the bending axis) differs by more
 * than {@link STEP_RATIO}, the step is located by bisection and its fillet radius is read as the
 * length over which the depth changes (a sharp corner reads zero). K_t is Peterson's shoulder fillet
 * in bending (`shoulderFilletBendingKt`), applied to the nominal stress on the small side. That chart
 * is for a symmetric step; a one-sided step is read with it, and said so.
 *
 * ## Orientation
 *
 * Two candidates: the body as placed (the build direction given, else +Z), and the other way round:
 * a member standing on end if it lies down as placed, laid down if it stands; a gear flat if it
 * stands on edge, on edge if it lies flat. Each is judged by `printedAllowables` for the stress
 * direction the case puts in the part.
 *
 * Units: N, mm, MPa; points and directions in world millimetres. Framework-free and DOM-free
 * (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/loadCases
 */

import { triangleSoup } from '../kernel/meshQuery.js'
import {
  cantileverPointLoad,
  eulerBuckling,
  hoopStress,
  lewisBendingStress,
  sectionBendingProperties,
  shoulderFilletBendingKt,
  simplySupportedCentralLoad,
  snapFitStrain,
} from './formulas/index.js'
import { closedShellsOf, massPropertiesOf } from './massProperties.js'
import { knownMaterials, printedAllowables } from './materials.js'
import { sectionProfileOf } from './sectionProfile.js'
import { sectionFrameOf, sectionOf, sectionToWorld } from './sectionProperties.js'

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../kernel/group.js').Group} Group */
/** @typedef {import('./massProperties.js').Refusal} Refusal */
/** @typedef {import('./sectionProperties.js').SectionProperties} SectionProperties */
/** @typedef {import('./materialData.js').Figure} Figure */

/** The load cases, in the order a person meets them. */
export const LOAD_CASES = Object.freeze(['cantilever', 'beam', 'column', 'snap_fit', 'gear_tooth', 'pressure'])

/** Euler's effective-length factor K for each end condition (`./formulas/buckling.js`). */
export const END_CONDITIONS = Object.freeze({ 'pinned-pinned': 1, 'fixed-free': 2, 'fixed-fixed': 0.5, 'fixed-pinned': 0.7 })

/** Sections cut along a member. */
const STATIONS = 24
/** Adjacent sections whose depths differ by more than this are a step (an inside corner). */
const STEP_RATIO = 1.05
/** A place between two stations this much weaker than both is cut too. */
const HIDDEN_RATIO = 1.02
/** A side runs along a member's cuts when it is this many times nearer to square to them than to the other set's. */
const SIDE_SHARE = 0.1
/** Sides of the other kind under this share of the area are none. */
const FEW_SIDES = 0.01
/** Bisection stops when the step is located to within this, mm. */
const LOCATE_MM = 0.02
/** Below this share of sections on the body, the line is not a member: refused rather than read. */
const MIN_ON_BODY = 0.5
/** How far off a section's extent a point on the member may lie and still be on it, mm. */
const ON_SECTION_MM = 1
/** How far off a flat end the point given for it may lie, mm (`./sidePoint.js`'s for a side). */
const ON_END_MM = 0.01
/** An end face looks along the member to within 45° (its cosine); a face further round is a side of it. */
const END_FACE_COS = Math.SQRT1_2
/** Faces whose normals are within this cosine (0.8°) are one face. */
const ONE_FACE_COS = 1 - 1e-4
/** One less the cosine of a tilt too small to matter: 1.4 millionths of a radian. */
const SQUARE = 1e-12
/** Said when a member was cut a second way ({@link Member}). */
const ALONG_END = 'That line is not square to the end of the part, so the part is also cut parallel to that end, and the worst section of all is used.'
/** Extreme fibres within this fraction of each other are a tie, reported on the tension side. */
const FIBRE_TIE = 0.005
/** A peak this close to the held point is described as at the held end, mm. */
const HELD_END_MM = 0.5
/** A fillet shorter than this is read as a sharp corner, mm. */
const SHARP_MM = 0.05
/** A load within this angle of square to the member is read as square to it (cos of 80°). */
const AXIAL_FLAG_COS = Math.cos((80 * Math.PI) / 180)

/**
 * @typedef {object} GearSpec The gear's own parameters (the caller reads them from the body).
 * @property {number} teeth
 * @property {number} moduleMm
 * @property {number} faceWidthMm
 * @property {number} pressureAngleDeg
 * @property {number} helixAngleDeg
 * @property {number} profileShift
 */

/**
 * @typedef {object} LoadCaseRequest World millimetres, newtons, megapascals.
 * @property {string} loadCase One of {@link LOAD_CASES}.
 * @property {Vec3[]} [heldAtMm] Where it is held: one point (cantilever, column base, snap-fit root) or two (beam supports).
 * @property {Vec3} [loadAtMm] Where the load acts; for `pressure`, a point on the tube's axis where it is cut.
 * @property {number} [loadN] The force, N.
 * @property {Vec3} [loadDirection] The way the force acts (or the snap-fit deflects); default straight down, −Z.
 * @property {number} [deflectionMm] The snap-fit's undercut, mm.
 * @property {string} [endCondition] A key of {@link END_CONDITIONS}.
 * @property {number} [pressureMPa] Internal gauge pressure, MPa.
 * @property {Vec3} [axisDirection] The tube's axis, for `pressure`.
 * @property {number} [torqueNmm] The gear's torque, N·mm, instead of a tangential `loadN`.
 * @property {GearSpec} [gear]
 * @property {Vec3} [buildDirection] The printer's up as placed; default +Z.
 */

/**
 * @typedef {object} Margin A ratio of allowable to demand: 1 is where it breaks; no safety factor.
 * @property {number} value
 * @property {number} min
 * @property {number} max
 */

/**
 * @typedef {object} OrientationRow
 * @property {'as placed' | 'turned'} orientation
 * @property {number} layerAngleDeg The stress's angle from the layer plane.
 * @property {Figure} [allowableStressMPa]
 * @property {Figure} [allowableStrain]
 * @property {Margin} margin Short-term.
 * @property {Margin} [sustainedMargin] A load held for months (creep).
 * @property {Margin} [fatigueMargin] A load repeated 10⁶–10⁷ times.
 * @property {Margin | null} [criticalLoadN] Column only: Euler's load, N, as a range; `null` when it crushes before it buckles.
 * @property {string} [governedBy] Column only: buckling or crushing.
 * @property {number | null} [deflectionMm] The largest deflection, mm, where the formula gives one.
 */

/**
 * @typedef {object} LoadCaseResult
 * @property {true} ok
 * @property {string} loadCase
 * @property {{ name: string, equation: string, source: string }} formula
 * @property {{ stressMPa?: number, strain?: number, atMm: Vec3, where: string, side?: 'tension' | 'compression' }} peak
 * @property {object | null} section The section the peak is on.
 * @property {object | null} stressConcentration
 * @property {{ id: string, name: string, orientations: OrientationRow[] }[]} [materials] Absent for `pressure`.
 * @property {object} [orientation] Absent for `pressure`.
 * @property {object} [tube] `pressure` only: the equivalent radii.
 * @property {string[]} assumptions
 * @property {string[]} notChecked
 * @property {string[]} flags Where the case strays outside a formula's limits.
 */

/**
 * Check a closed body under one load case. Refuses, with a sentence, an open body, a missing or
 * malformed support or load point, a zero load, and a geometry the case cannot read.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @param {LoadCaseRequest} request
 * @returns {LoadCaseResult | Refusal}
 */
export function checkLoadCase(geometry, request) {
  if (!LOAD_CASES.includes(request.loadCase)) {
    return refusal(`Unknown load case "${request.loadCase}"; use one of ${LOAD_CASES.join(', ')}.`)
  }
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return closed
  const buildDirection = request.buildDirection ?? /** @type {Vec3} */ ([0, 0, 1])
  if (!isDirection(buildDirection)) return refusal('buildDirection must be a non-zero direction [x, y, z].')
  const loadDirection = request.loadDirection ?? /** @type {Vec3} */ ([0, 0, -1])
  if (!isDirection(loadDirection)) return refusal('loadDirection must be a non-zero direction [x, y, z].')
  const context = { geometry, request, buildDirection: unit(buildDirection), loadDirection: unit(loadDirection) }
  switch (request.loadCase) {
    case 'cantilever':
    case 'beam':
      return bending(context)
    case 'column':
      return column(context)
    case 'snap_fit':
      return snapFit(context)
    case 'gear_tooth':
      return gearTooth(context)
    default:
      return pressure(context)
  }
}

/** @typedef {{ geometry: Geom3 | Group, request: LoadCaseRequest, buildDirection: Vec3, loadDirection: Vec3, soups?: import('../kernel/meshQuery.js').TriangleSoup[] }} Context */

/** @param {string} reason @returns {Refusal} */
const refusal = (reason) => ({ ok: false, reason })

// ---------------------------------------------------------------------------------------------
// The member: a straight line from a held point, cut square at stations.

/**
 * @typedef {object} Member
 * @property {Vec3} originMm The held point (the first support).
 * @property {Vec3} axis Unit, from the held point towards the load (or the second support).
 * @property {number} lengthMm
 * @property {Vec3} normal Unit, the way its cuts face: along the axis, or square to the face of an end.
 * @property {number} fromMm The first place along it where a cut clears the end it starts from; 0 when square to it.
 * @property {number} toMm The last where one clears the other end.
 */

/**
 * The flat end of a member at one of its points.
 *
 * @param {Context} context
 * @param {Vec3} at On the end, to within {@link ON_END_MM}.
 * @param {Vec3} inward Unit, along the member and into it.
 * @returns {{ normal: Vec3, cornersMm: Vec3[] } | null} The face's inward normal, and its outline round the point (all
 *   its outlines when the point is between them: another leg's foot in the same plane is no part of this end). No
 *   corners when the line is square to it. `null` for no flat end: a round one, or an edge between two faces.
 */
function endFaceOf(context, at, inward) {
  /** @type {Vec3 | null} */
  let normal = null
  /** @type {Vec3} */
  let onFaceMm = at
  let cos = END_FACE_COS
  for (const { count, positions: p, normals: n } of soupsOf(context)) {
    for (let t = 0; t < count; t += 1) {
      const along = -(n[3 * t] * inward[0] + n[3 * t + 1] * inward[1] + n[3 * t + 2] * inward[2])
      if (!(along > END_FACE_COS)) continue
      const off = (p[9 * t] - at[0]) * n[3 * t] + (p[9 * t + 1] - at[1]) * n[3 * t + 1] + (p[9 * t + 2] - at[2]) * n[3 * t + 2]
      if (Math.abs(off) > ON_END_MM) continue
      if (normal !== null && Math.abs(n[3 * t] * normal[0] + n[3 * t + 1] * normal[1] + n[3 * t + 2] * normal[2]) < ONE_FACE_COS) return null
      if (!(along > cos)) continue
      cos = along
      normal = [-n[3 * t], -n[3 * t + 1], -n[3 * t + 2]]
      onFaceMm = add(at, scale(normal, -off))
    }
  }
  if (normal === null) return null
  if (cos >= 1 - SQUARE) return { normal, cornersMm: [] }
  const face = sectionOf(context.geometry, { pointMm: onFaceMm, normal })
  if (!face.ok || face.empty) return null
  const outlines = face.loops.filter((loop) => !loop.hole).map((loop) => loop.pointsMm)
  const own = outlines.filter((points) => [0, 1].every((k) => points.some((point) => point[k] <= 0) && points.some((point) => point[k] >= 0)))
  return { normal, cornersMm: (own.length > 0 ? own : outlines).flat().map((point) => sectionToWorld(face.frame, point)) }
}

/**
 * The member with its cuts facing one way, and how far in from each end they clear it.
 *
 * @param {{ from: Vec3, to: Vec3, axis: Vec3, lengthMm: number }} line
 * @param {Vec3} normal
 * @param {Vec3[]} startMm The corners of the end it starts from; none when it is square to it.
 * @param {Vec3[]} endMm Those of the other end.
 * @returns {Member}
 */
function memberCut({ from, to, axis, lengthMm }, normal, startMm, endMm) {
  const pace = dot(axis, normal)
  const start = Math.max(0, ...startMm.map((corner) => dot(sub(corner, from), normal))) / pace
  const end = Math.max(0, ...endMm.map((corner) => dot(sub(to, corner), normal))) / pace
  // Short and tilted so far that no cut clears both: the place where it is out of each by the same share.
  const share = Math.min(1, lengthMm / (start + end))
  return { originMm: from, axis, lengthMm, normal, fromMm: start * share, toMm: lengthMm - end * share }
}

/**
 * @param {Context} context
 * @param {{ points: number, what: string }} held
 * @returns {{ member: Member, alongEnd: Member | null, held: Vec3[] } | Refusal} `alongEnd` is the same member cut parallel
 *   to the end it starts from (the other end where that one is not flat), when its line is not square to it.
 */
function memberOf(context, held) {
  const { request } = context
  const points = request.heldAtMm
  if (!Array.isArray(points) || points.length === 0) {
    return refusal(
      `Say where it is held: give heldAtMm, ${held.what}, in world millimetres. If the user has not said where it is clamped or fixed, ask them; do not guess.`,
    )
  }
  if (points.length !== held.points) {
    return refusal(`A ${request.loadCase.replace('_', '-')} needs ${held.points === 1 ? 'one point' : 'two points'} in heldAtMm (${held.what}); got ${points.length}.`)
  }
  if (!points.every(isPoint)) return refusal('Each point in heldAtMm must be [x, y, z] in millimetres.')
  if (request.loadCase !== 'beam' || request.loadAtMm !== undefined) {
    if (request.loadAtMm === undefined) {
      return refusal(
        'Say where the load acts: give loadAtMm, the point in world millimetres where the weight hangs, the push lands or the hook catches. If the user has not said, ask them; do not guess.',
      )
    }
    if (!isPoint(request.loadAtMm)) return refusal('loadAtMm must be [x, y, z] in millimetres.')
  }
  const to = request.loadCase === 'beam' ? points[1] : /** @type {Vec3} */ (request.loadAtMm)
  const span = sub(to, points[0])
  const lengthMm = length(span)
  if (!(lengthMm > 1e-6)) {
    return refusal(
      request.loadCase === 'beam'
        ? 'The two supports are at the same point; give two different points in heldAtMm.'
        : 'The held point and the load point are the same; give two different points.',
    )
  }
  const axis = scale(span, 1 / lengthMm)
  const line = { from: points[0], to, axis, lengthMm }
  const start = endFaceOf(context, points[0], axis)
  const end = endFaceOf(context, to, scale(axis, -1))
  const corners = /** @type {const} */ ([start?.cornersMm ?? [], end?.cornersMm ?? []])
  const flat = start ?? end
  const alongEnd = flat === null || flat.cornersMm.length === 0 ? null : memberCut(line, start === null ? scale(flat.normal, -1) : flat.normal, ...corners)
  return { member: memberCut(line, axis, ...corners), alongEnd, held: points }
}

/**
 * The section across the member at x (moved in to where it clears the member's ends), with u the bending axis (so
 * `aboutU` is the bending properties and +v points to `-bendDirection`).
 *
 * @param {Context} context
 * @param {Member} member
 * @param {Vec3} bendAxis Unit, square to the member: the axis the section bends about.
 * @param {number} xMm From the held point.
 * @param {boolean} [anyMetal] Take a cut the line passes beside; by default only one that is not square to it.
 * @returns {{ xMm: number, cutMm: number, section: SectionProperties | null, depthMm: number }}
 */
function stationAt(context, member, bendAxis, xMm, anyMetal = member.normal !== member.axis) {
  const cutMm = Math.min(Math.max(xMm, member.fromMm), member.toMm)
  const section = sectionOf(context.geometry, { pointMm: add(member.originMm, scale(member.axis, cutMm)), normal: member.normal, uAxis: bendAxis })
  if (!section.ok || section.empty || !section.extremeFibreMm) return { xMm, cutMm, section: null, depthMm: 0 }
  // The plane cuts the whole body; a station of the member itself must run through this cut, not beside it.
  if (!anyMetal && !onSection(section)) return { xMm, cutMm, section: null, depthMm: 0 }
  const fibre = section.extremeFibreMm.aboutU
  return { xMm, cutMm, section, depthMm: fibre.positiveMm + fibre.negativeMm }
}

/**
 * Whether the frame's origin (the point on the member) lies within the cut's extent, give or take
 * {@link ON_SECTION_MM}.
 *
 * @param {SectionProperties} section
 * @returns {boolean}
 */
function onSection(section) {
  let minU = Infinity
  let minV = Infinity
  let maxU = -Infinity
  let maxV = -Infinity
  for (const loop of section.loops) {
    for (const [u, v] of loop.pointsMm) {
      minU = Math.min(minU, u)
      maxU = Math.max(maxU, u)
      minV = Math.min(minV, v)
      maxV = Math.max(maxV, v)
    }
  }
  return minU - ON_SECTION_MM <= 0 && maxU + ON_SECTION_MM >= 0 && minV - ON_SECTION_MM <= 0 && maxV + ON_SECTION_MM >= 0
}

/**
 * @param {Context} context
 * @param {Member} member
 * @param {Vec3} bendAxis
 * @param {number[]} xs
 */
function stationsAt(context, member, bendAxis, xs) {
  return xs.map((x) => stationAt(context, member, bendAxis, x))
}

/** @typedef {Omit<import('./sectionProfile.js').ProfileCut, 'hMm'>} Reading */

/**
 * What a cut is judged weak by: larger is weaker.
 *
 * @typedef {(cut: Reading, xMm: number) => number} Weakness
 */

/**
 * The weak places hidden between a run of stations, or between the outermost and the member's ends, each cut.
 *
 * @param {Context} context
 * @param {Member} member
 * @param {Vec3} bendAxis
 * @param {ReturnType<typeof stationAt>[]} every The stations, in order along the member. One the line passes beside is no
 *   neighbour: a slot deeper than half the bar leaves its metal beside the line, and all of the moment goes through it.
 * @param {Weakness[]} weaknesses A place is hidden by each on its own.
 * @returns {{ found: ReturnType<typeof stationAt>[], pairs: [ReturnType<typeof stationAt>, ReturnType<typeof stationAt>][] }}
 *   `pairs`: each with the stations beside it, to read its corners.
 */
function hiddenBetween(context, member, bendAxis, every, weaknesses) {
  const stations = every.filter((station) => station.section !== null)
  const pace = dot(member.axis, member.normal)
  const frame = sectionFrameOf({ pointMm: member.originMm, normal: member.normal, uAxis: bendAxis })
  const cuts = sectionProfileOf(soupsOf(context), frame, member.fromMm * pace, member.toMm * pace)
    .map((cut) => ({ ...cut, xMm: cut.hMm / pace }))
  /** @type {ReturnType<typeof stationAt>[]} */
  const found = []
  /** @type {[ReturnType<typeof stationAt>, ReturnType<typeof stationAt>][]} */
  const pairs = []
  let next = 0
  for (let index = 0; index <= stations.length; index += 1) {
    const first = next
    while (next < cuts.length && (index === stations.length || cuts[next].xMm < stations[index].cutMm)) next += 1
    if (next === first) continue
    const between = cuts.slice(first, next)
    // Past the outermost stations, the last place read before the member's end stands in for one.
    const sides = [readingOf(stations[index - 1]) ?? between[0], readingOf(stations[index]) ?? between[between.length - 1]]
    // Where the depth steps between the two, `stepBetween` reads the thin side at the corner already.
    const steps = Math.max(sides[0].depthMm, sides[1].depthMm) > STEP_RATIO * Math.min(sides[0].depthMm, sides[1].depthMm)
    /** @type {Set<number>} */
    const places = new Set()
    for (const weakness of weaknesses) {
      const worstBeside = Math.max(...sides.map((side) => weakness(side, side.xMm)))
      const over = between.map((cut) => {
        const weak = weakness(cut, cut.xMm)
        const asSection = weak > HIDDEN_RATIO * Math.max(...sides.map((side) => weakness(side, cut.xMm)))
        return asSection || (!steps && weak > HIDDEN_RATIO * worstBeside) ? weak : 0
      })
      for (const peak of peaksOver(over)) places.add(between[peak].xMm)
    }
    const here = [...places].sort((p, q) => p - q).map((xMm) => stationAt(context, member, bendAxis, xMm, true)).filter((station) => station.section !== null)
    if (here.length === 0) continue
    found.push(...here)
    const row = [stations[index - 1], ...here, stations[index]].filter((station) => station !== undefined)
    for (let k = 0; k + 1 < row.length; k += 1) pairs.push([row[k], row[k + 1]])
  }
  return { found, pairs }
}

/**
 * Which sets of cuts to search for hidden places. A slanted cut across a plain step holds a part of each side and reads
 * weaker than both, so where the body's sides all run one of the two ways, only the set square to them is searched. A
 * body with sides of both kinds, or of neither, is searched both ways: its steps may read high, and no groove is lost.
 *
 * @param {Context} context
 * @param {Member} member
 * @param {Member | null} alongEnd
 * @returns {Member[]}
 */
function searchedOf(context, member, alongEnd) {
  if (alongEnd === null) return [member]
  let square = 0
  let slanted = 0
  for (const { count, normals: n, areas } of soupsOf(context)) {
    for (let t = 0; t < count; t += 1) {
      /** @param {Vec3} way */
      const out = (way) => Math.abs(n[3 * t] * way[0] + n[3 * t + 1] * way[1] + n[3 * t + 2] * way[2])
      const offSquare = out(member.normal)
      const offSlanted = out(alongEnd.normal)
      if (offSquare < SIDE_SHARE * offSlanted) square += areas[t]
      else if (offSlanted < SIDE_SHARE * offSquare) slanted += areas[t]
    }
  }
  if (square < FEW_SIDES * slanted) return [alongEnd]
  if (slanted < FEW_SIDES * square) return [member]
  return [member, alongEnd]
}

/**
 * A station's section, as the search reads one.
 *
 * @param {ReturnType<typeof stationAt> | undefined} station
 * @returns {(Reading & { xMm: number }) | null} `null` for no section there.
 */
function readingOf(station) {
  const section = station?.section
  if (!station || !section?.principal || !section.extremeFibreMm) return null
  const fibre = section.extremeFibreMm.aboutU
  return {
    xMm: station.xMm,
    areaMm2: section.areaMm2,
    secondMomentMm4: /** @type {number} */ (section.IxxMm4),
    weakestMm4: section.principal.I2Mm4,
    extremeFibreMm: Math.max(fibre.positiveMm, fibre.negativeMm),
    depthMm: station.depthMm,
  }
}

/**
 * @param {number[]} values
 * @returns {number[]} The index of the largest value in each run of values over zero.
 */
function peaksOver(values) {
  /** @type {number[]} */
  const peaks = []
  let inRun = false
  values.forEach((value, index) => {
    const over = value > 0
    if (over && !inRun) peaks.push(index)
    else if (over && value > values[peaks[peaks.length - 1]]) peaks[peaks.length - 1] = index
    inRun = over
  })
  return peaks
}

/**
 * The body's closed shells as triangles, once per check.
 *
 * @param {Context} context
 * @returns {import('../kernel/meshQuery.js').TriangleSoup[]} None for a body that is not closed, which its cuts refuse.
 */
function soupsOf(context) {
  if (context.soups === undefined) {
    const closed = closedShellsOf(context.geometry)
    context.soups = closed.ok ? closed.shells.map(triangleSoup) : []
  }
  return context.soups
}

/**
 * The extreme fibre of a station's section, as a world point, and which side it is.
 *
 * @param {SectionProperties} section
 * @param {1 | -1} tensionSide +1 when tension is on +v.
 * @returns {{ atMm: Vec3, side: 'tension' | 'compression', cMm: number }}
 */
function fibreOf(section, tensionSide) {
  const fibre = /** @type {NonNullable<SectionProperties['extremeFibreMm']>} */ (section.extremeFibreMm).aboutU
  const v = section.frame.vAxis
  const centroid = /** @type {Vec3} */ (section.centroidWorldMm)
  // The farther fibre carries the larger stress; within half a percent it is a tie, and a tie goes
  // to the tension side, where a print cracks.
  const tie = Math.abs(fibre.positiveMm - fibre.negativeMm) <= FIBRE_TIE * Math.max(fibre.positiveMm, fibre.negativeMm)
  const positive = tie ? tensionSide > 0 : fibre.positiveMm > fibre.negativeMm
  const cMm = positive ? fibre.positiveMm : fibre.negativeMm
  const atMm = add(centroid, scale(v, positive ? cMm : -cMm))
  return { atMm, side: (positive ? 1 : -1) === tensionSide ? 'tension' : 'compression', cMm }
}

/**
 * A step in depth between stations, located and read as an inside corner.
 *
 * @param {Context} context
 * @param {Member} member
 * @param {Vec3} bendAxis
 * @param {ReturnType<typeof stationAt>} a
 * @param {ReturnType<typeof stationAt>} b
 * @param {boolean} [anyMetal] As in {@link stationAt}: for a place the search found.
 * @returns {{ smallXMm: number, small: ReturnType<typeof stationAt>, largeDepthMm: number, smallDepthMm: number, filletRadiusMm: number } | null}
 */
function stepBetween(context, member, bendAxis, a, b, anyMetal) {
  if (a.section === null || b.section === null) return null
  const ratio = Math.max(a.depthMm, b.depthMm) / Math.min(a.depthMm, b.depthMm)
  if (!(ratio > STEP_RATIO)) return null
  const [small, large] = a.depthMm < b.depthMm ? [a, b] : [b, a]
  const near = (/** @type {number} */ depth, /** @type {number} */ target) => Math.abs(depth - target) <= 0.01 * target
  // The last x (from the small side) where the depth is still the small one.
  let lo = small.xMm
  let hi = large.xMm
  let lastSmall = small
  while (Math.abs(hi - lo) > LOCATE_MM) {
    const mid = stationAt(context, member, bendAxis, (lo + hi) / 2, anyMetal)
    if (mid.section !== null && near(mid.depthMm, small.depthMm)) {
      lo = mid.xMm
      lastSmall = mid
    } else hi = mid.xMm
  }
  // The first x (from there) where the depth is the large one.
  let from = lo
  let to = large.xMm
  while (Math.abs(to - from) > LOCATE_MM) {
    const mid = stationAt(context, member, bendAxis, (from + to) / 2, anyMetal)
    if (mid.section !== null && near(mid.depthMm, large.depthMm)) to = mid.xMm
    else from = mid.xMm
  }
  const transition = Math.abs(to - lo)
  return {
    smallXMm: lastSmall.xMm,
    small: lastSmall,
    largeDepthMm: large.depthMm,
    smallDepthMm: small.depthMm,
    filletRadiusMm: transition < SHARP_MM ? 0 : transition,
  }
}

/**
 * Cantilever and simply supported beam.
 *
 * @param {Context} context
 * @returns {LoadCaseResult | Refusal}
 */
function bending(context) {
  const { request } = context
  const isBeam = request.loadCase === 'beam'
  const found = memberOf(context, isBeam ? { points: 2, what: 'the two points it rests on' } : { points: 1, what: 'the point where it is clamped or fixed' })
  if ('ok' in found) return found
  const { member, alongEnd } = found
  if (isBeam && request.loadAtMm === undefined) {
    return refusal('Say where the load acts: give loadAtMm, a point in world millimetres between the two supports. If the user has not said, ask them; do not guess.')
  }
  const loadN = request.loadN
  const reason = forceReason(loadN)
  if (reason) return refusal(reason)
  const F = /** @type {number} */ (loadN)

  // The load's part square to the member bends it; its part along the member is P / A.
  const along = dot(context.loadDirection, member.axis)
  const square = sub(context.loadDirection, scale(member.axis, along))
  const squareSize = length(square)
  if (squareSize < 1e-6) {
    return refusal(
      `The load runs along the member, so nothing bends it; ${isBeam ? 'a beam' : 'a cantilever'} is loaded across its length. Use loadCase column for a push along it, or give the loadDirection the load really acts in.`,
    )
  }
  const bendDirection = scale(square, 1 / squareSize)
  const bendAxis = unit(cross(member.axis, bendDirection))
  const Fsquare = F * squareSize
  const Faxial = F * along

  // Where the load sits along the member.
  const L = member.lengthMm
  /** @type {number} */
  let aMm = L
  if (isBeam) {
    aMm = dot(sub(/** @type {Vec3} */ (request.loadAtMm), member.originMm), member.axis)
    if (!(aMm > 1e-6 && aMm < L - 1e-6)) {
      return refusal(`The load must lie between the two supports: it is ${round(aMm)} mm along a ${round(L)} mm span. Give a loadAtMm between them.`)
    }
  }
  /** @type {(x: number) => number} The bending moment at x from the held point, N·mm. */
  const momentAt = isBeam ? (x) => (x <= aMm ? (Fsquare * (L - aMm) * x) / L : (Fsquare * aMm * (L - x)) / L) : (x) => Fsquare * (L - x)

  // Stations: the cantilever's from the held point up to the load; the beam's between the supports, plus one under the load.
  const xs = isBeam
    ? [...Array.from({ length: STATIONS - 1 }, (_, index) => (L * (index + 1)) / STATIONS), aMm].sort((p, q) => p - q)
    : Array.from({ length: STATIONS }, (_, index) => (L * index) / STATIONS)
  const stations = stationsAt(context, member, bendAxis, xs)
  const cut = stations.filter((station) => station.section !== null)
  if (cut.length === 0) {
    return refusal('The line from the held point to the load point does not pass through the body; give points on the body, in world millimetres (describe_body gives its bounds).')
  }
  // Mostly through air, the line is not the member, and its sections read far too strong.
  if (cut.length < stations.length * MIN_ON_BODY) {
    return refusal(
      `Most of the line from ${isBeam ? 'one support to the other' : 'the held point to the load point'} runs outside the body (${stations.length - cut.length} of ${stations.length} sections miss it), so it is not one straight member and the formula would read it wrongly. ` +
        'Give heldAtMm where the loaded member starts (for a hook or bracket, at the inside corner or on the plate directly behind it) and loadAtMm on the same member.',
    )
  }
  // Tension is on −bendDirection (+v) for a cantilever, on +bendDirection for a beam.
  /** @type {1 | -1} */
  const tensionSide = isBeam ? -1 : 1
  /** @param {ReturnType<typeof stationAt>} station */
  const stressAt = (station) => {
    const section = /** @type {SectionProperties} */ (station.section)
    const props = sectionBendingProperties(section, 'aboutU')
    if (props.ok !== true) return null
    const M = Math.max(momentAt(station.xMm), momentAt(station.cutMm))
    const axial = Math.abs(Faxial) / section.areaMm2
    return { M, props, stressMPa: (M * props.extremeFibreMm) / props.secondMomentMm4 + axial, axialMPa: axial }
  }

  /** @type {Weakness} */
  const stressOf = (at, xMm) => (momentAt(xMm) * at.extremeFibreMm) / at.secondMomentMm4 + Math.abs(Faxial) / at.areaMm2
  const searched = searchedOf(context, member, alongEnd)
  const runs = (alongEnd === null ? [member] : [member, alongEnd]).map((way) => {
    const at = way === member ? stations : stationsAt(context, way, bendAxis, xs)
    const hidden = searched.includes(way) ? hiddenBetween(context, way, bendAxis, at, [stressOf]) : { found: [], pairs: [] }
    const beside = at.slice(1).map((station, index) => ({ before: at[index], after: station, anyMetal: undefined }))
    return { member: way, stations: [...at, ...hidden.found], pairs: [...beside, ...hidden.pairs.map(([before, after]) => ({ before, after, anyMetal: true }))] }
  })
  /** @type {{ station: ReturnType<typeof stationAt>, stressMPa: number, nominalMPa: number, kt: any } | null} */
  let worst = null
  for (const station of runs.flatMap((each) => each.stations)) {
    if (station.section === null) continue
    const stress = stressAt(station)
    if (stress === null) continue
    if (worst === null || stress.stressMPa > worst.stressMPa) worst = { station, stressMPa: stress.stressMPa, nominalMPa: stress.stressMPa, kt: null }
  }
  /** @type {any} */
  let concentration = null
  for (const { way, before, after, anyMetal } of runs.flatMap((each) => each.pairs.map((pair) => ({ way: each.member, ...pair })))) {
    const step = stepBetween(context, way, bendAxis, before, after, anyMetal)
    if (step === null) continue
    const stress = stressAt(step.small)
    if (stress === null) continue
    const kt = shoulderFilletBendingKt({
      largeDepthMm: step.largeDepthMm,
      smallDepthMm: step.smallDepthMm,
      filletRadiusMm: step.filletRadiusMm,
      nominalStressMPa: stress.stressMPa,
    })
    if (kt.ok !== true) continue
    const peak = /** @type {number} */ (kt.result.peakStressMPa)
    if (worst === null || peak > worst.stressMPa) {
      worst = { station: step.small, stressMPa: peak, nominalMPa: stress.stressMPa, kt }
      const fibre = fibreOf(/** @type {SectionProperties} */ (step.small.section), tensionSide)
      concentration = {
        kt: kt.result.kt,
        atMm: fibre.atMm,
        largeDepthMm: step.largeDepthMm,
        smallDepthMm: step.smallDepthMm,
        filletRadiusMm: step.filletRadiusMm,
        nominalStressMPa: stress.stressMPa,
        formula: kt.formula,
        source: kt.source,
        flags: kt.validity.flags,
        assumptions: [
          ...kt.validity.assumptions,
          'The fillet radius is read as the length over which the section’s depth changes; a sharp corner reads zero.',
          'Peterson’s chart is for a step on both sides; a step on one side is read with it.',
        ],
      }
    }
  }
  if (worst === null) return refusal('No section along the member could be read; check the held and load points lie on the body.')

  const section = /** @type {SectionProperties} */ (worst.station.section)
  const fibre = fibreOf(section, tensionSide)
  const props = /** @type {any} */ (sectionBendingProperties(section, 'aboutU'))
  const formula = isBeam
    ? Math.abs(aMm - L / 2) <= 1e-6 * L
      ? simplySupportedCentralLoad({ loadN: Fsquare, spanMm: L, secondMomentMm4: props.secondMomentMm4, extremeFibreMm: props.extremeFibreMm })
      : null
    : cantileverPointLoad({ loadN: Fsquare, lengthMm: L - worst.station.xMm, secondMomentMm4: props.secondMomentMm4, extremeFibreMm: props.extremeFibreMm })
  const formulaInfo =
    formula !== null && formula.ok === true
      ? { name: formula.formula, equation: formula.equation, source: formula.source }
      : {
          name: 'Simply supported, point load between the supports',
          equation: 'M(x) = F·b·x / L before the load, F·a·(L − x) / L after; σ = M·c / I',
          source: 'Euler–Bernoulli beam theory; Young & Budynas, Roark’s Formulas for Stress and Strain, 7th ed. (McGraw-Hill, 2002), table 8.1',
        }

  const empty = stations.length - cut.length
  const flags = [...(formula?.ok === true ? formula.validity.flags : []), ...(concentration?.flags ?? [])]
  if (empty > 0) {
    flags.push(
      `${empty} of ${stations.length} sections along the member miss the body: it is not one straight member between those points, so the hand formula describes it loosely.`,
    )
  }
  const assumptions = [
    `The member is the straight line from ${isBeam ? 'the first support to the second' : 'the held point to the load point'} (${round(L)} mm); sections are cut square to it, each the whole cut of the body by that plane.`,
    ...(alongEnd === null ? [] : [ALONG_END]),
    isBeam
      ? 'Both supports are simple: free to rotate, holding it up but not clamping it.'
      : 'The held end is fully fixed: it neither moves nor turns. A screw or a soft clamp lets it turn a little, which moves the stress, not the answer’s order.',
    'A point load, applied slowly and held still; no impact.',
    // The tool computes each material's deflection itself, below, so the formula's "no modulus" line does not apply.
    ...(formula?.ok === true ? formula.validity.assumptions.filter((line) => !/^No modulus was given/.test(line)) : []),
    ...(formula?.ok === true ? ['Each deflection treats the member as having the peak’s section all along it, with that material’s modulus for that orientation.'] : []),
    'The compressive strength is taken as equal to the tensile one; a print usually cracks first on its tension side.',
  ]
  if (request.loadDirection === undefined) assumptions.push('The load acts straight down (−Z, its weight). Give loadDirection if it does not.')
  if (Math.abs(along) > AXIAL_FLAG_COS) {
    assumptions.push(
      `The load is ${round((Math.acos(Math.min(1, Math.abs(along))) * 180) / Math.PI)}° from the member, so its part along the member (${round(Math.abs(Faxial))} N) adds P / A to the bending stress.`,
    )
  }
  if (concentration !== null) assumptions.push(...concentration.assumptions)

  const at = worst.station.xMm
  const corner = worst.kt !== null ? `at the inside corner where the depth steps from ${round(concentration.largeDepthMm)} to ${round(concentration.smallDepthMm)} mm, ` : ''
  const where = isBeam
    ? `${corner}${round(at)} mm from the first support${Math.abs(at - aMm) < 1e-6 ? ', under the load' : ''}, on the ${sideWords(fibre.atMm, section)} (${fibre.side})`
    : `${corner}${at < HELD_END_MM ? 'at the held end' : `${round(at)} mm from the held end`}, on the ${sideWords(fibre.atMm, section)} (${fibre.side})`

  const orientation = orientationOf({ keyAxis: member.axis, stressAlongKey: true, buildDirection: context.buildDirection })
  const materials = forceMargins(orientation, worst.stressMPa, (allowables) => {
    if (formula === null || formula.ok !== true) return null
    const withModulus = isBeam
      ? simplySupportedCentralLoad({ loadN: Fsquare, spanMm: L, secondMomentMm4: props.secondMomentMm4, extremeFibreMm: props.extremeFibreMm, modulusMPa: allowables.modulusMpa.value })
      : cantileverPointLoad({ loadN: Fsquare, lengthMm: L, secondMomentMm4: props.secondMomentMm4, extremeFibreMm: props.extremeFibreMm, modulusMPa: allowables.modulusMpa.value })
    return withModulus.ok === true ? withModulus.result.deflectionMm : null
  })

  return {
    ok: true,
    loadCase: request.loadCase,
    formula: formulaInfo,
    peak: { stressMPa: worst.stressMPa, atMm: fibre.atMm, where, side: fibre.side },
    section: sectionSummary(section, props, fibre.cMm, worst.station.xMm),
    stressConcentration: concentration,
    materials,
    orientation: orientation.summary(materials),
    assumptions,
    notChecked: [
      'The clamp, screws or wall plug at the held end, which often give before the plastic.',
      'Twisting, and bending about the other axis.',
      'Holes and notches across the member, and corners where its width (not its depth) changes.',
      'Layer lines as notches on the tension face, and the difference between printing it flat or on edge.',
      'Creep and fatigue beyond the knock-downs in the sustained and fatigue margins.',
      'Impact, temperature above room temperature, moisture and UV.',
    ],
    flags,
  }
}

/**
 * @param {Context} context
 * @returns {LoadCaseResult | Refusal}
 */
function column(context) {
  const { request } = context
  const found = memberOf(context, { points: 1, what: 'the point at its base (the end it stands on)' })
  if ('ok' in found) return found
  const { member, alongEnd } = found
  const reason = forceReason(request.loadN)
  if (reason) return refusal(reason)
  if (request.endCondition === undefined || !Object.hasOwn(END_CONDITIONS, request.endCondition)) {
    return refusal(
      `${request.endCondition === undefined ? 'No end condition was given' : `Unknown end condition "${request.endCondition}"`}: it moves the buckling load by 16 times, so it is never assumed. ` +
        `Give endCondition: pinned-pinned (both ends free to turn), fixed-free (fixed at the base, free at the top), fixed-fixed (both fixed) or fixed-pinned. Ask the user how each end is held if they have not said.`,
    )
  }
  const K = END_CONDITIONS[/** @type {keyof typeof END_CONDITIONS} */ (request.endCondition)]
  const along = Math.abs(dot(context.loadDirection, member.axis))
  if (along < 0.5) {
    return refusal('A column is loaded along its length; this load is more across it than along it. Use cantilever or beam for a sideways load, or give the loadDirection it really acts in.')
  }
  const P = /** @type {number} */ (request.loadN) * along
  // Sections at the middle of each of the stations' spans, clear of the end faces.
  const xs = Array.from({ length: STATIONS }, (_, index) => (member.lengthMm * (index + 0.5)) / STATIONS)
  const anyAxis = perpendicularTo(member.axis)
  const stations = stationsAt(context, member, anyAxis, xs)
  const cut = stations.filter((station) => station.section !== null)
  if (cut.length === 0) {
    return refusal('The line from the base to the top does not pass through the body; give points on the body, in world millimetres.')
  }
  if (cut.length < xs.length * MIN_ON_BODY) {
    return refusal(
      `Most of the line from the base to the top runs outside the body (${xs.length - cut.length} of ${xs.length} sections miss it), so it is not one straight column. Give heldAtMm and loadAtMm at the two ends of the same leg or post.`,
    )
  }
  /** @type {Weakness[]} */
  const weaknesses = [(at) => 1 / at.weakestMm4, (at) => 1 / at.areaMm2]
  const all = [...stations]
  const searched = searchedOf(context, member, alongEnd)
  if (searched.includes(member)) all.push(...hiddenBetween(context, member, anyAxis, stations, weaknesses).found)
  if (alongEnd !== null) {
    const more = stationsAt(context, alongEnd, anyAxis, xs)
    all.push(...more)
    if (searched.includes(alongEnd)) all.push(...hiddenBetween(context, alongEnd, anyAxis, more, weaknesses).found)
  }
  let weakest = cut[0]
  let smallest = cut[0]
  for (const station of all) {
    if (station.section === null) continue
    const s = /** @type {SectionProperties} */ (station.section)
    if ((s.principal?.I2Mm4 ?? Infinity) < (/** @type {SectionProperties} */ (weakest.section).principal?.I2Mm4 ?? Infinity)) weakest = station
    if (s.areaMm2 < /** @type {SectionProperties} */ (smallest.section).areaMm2) smallest = station
  }
  const weakSection = /** @type {SectionProperties} */ (weakest.section)
  const smallSection = /** @type {SectionProperties} */ (smallest.section)
  const I = /** @type {NonNullable<SectionProperties['principal']>} */ (weakSection.principal).I2Mm4
  const stressMPa = P / smallSection.areaMm2

  const orientation = orientationOf({ keyAxis: member.axis, stressAlongKey: true, buildDirection: context.buildDirection })
  /** @type {string[]} */
  const flags = []
  const materials = knownMaterials().map((id) => {
    const rows = orientation.candidates.map((candidate) => {
      const allowables = /** @type {any} */ (printedAllowables({ material: id, buildDirection: candidate.buildDirection, stressDirection: candidate.stressDirection }))
      /** @param {'value' | 'min' | 'max'} end */
      const euler = (end) =>
        eulerBuckling({
          modulusMPa: allowables.modulusMpa[end],
          secondMomentMm4: I,
          areaMm2: weakSection.areaMm2,
          lengthMm: member.lengthMm,
          strengthMPa: allowables.allowableStressMpa[end],
          effectiveLengthFactor: K,
        })
      const value = euler('value')
      const crushing = ratio(allowables.allowableStressMpa, stressMPa)
      /** @type {Margin | null} */
      let criticalLoadN = null
      /** @type {Margin} */
      let margin = crushing
      let governedBy = 'crushing'
      if (value.ok === true) {
        const low = euler('min')
        const high = euler('max')
        criticalLoadN = {
          value: value.result.criticalLoadN,
          min: low.ok === true ? low.result.criticalLoadN : value.result.criticalLoadN,
          max: high.ok === true ? high.result.criticalLoadN : value.result.criticalLoadN,
        }
        const buckling = { value: criticalLoadN.value / P, min: criticalLoadN.min / P, max: criticalLoadN.max / P }
        if (buckling.value < crushing.value) {
          margin = buckling
          governedBy = 'buckling'
        }
      } else if (!flags.includes(value.reason)) flags.push(value.reason)
      return {
        orientation: candidate.name,
        layerAngleDeg: allowables.layerAngleDeg,
        allowableStressMPa: allowables.allowableStressMpa,
        margin,
        governedBy,
        criticalLoadN,
        sustainedMargin: ratio(allowables.sustainedAllowableStressMpa, stressMPa),
      }
    })
    return { id, name: /** @type {any} */ (printedAllowables({ material: id, buildDirection: [0, 0, 1], stressDirection: [1, 0, 0] })).name, orientations: rows }
  })
  const where = `the smallest section, ${round(smallest.xMm)} mm from the base`
  return {
    ok: true,
    loadCase: 'column',
    formula: { name: 'Euler column buckling, and P / A', equation: 'P_cr = π²·E·I / (K·L)²; σ = P / A', source: 'Euler (1744); Budynas & Nisbett, Shigley’s Mechanical Engineering Design, 10th ed. (McGraw-Hill, 2015), ch. 4' },
    peak: { stressMPa, atMm: /** @type {Vec3} */ (smallSection.centroidWorldMm), where, side: 'compression' },
    section: {
      areaMm2: smallSection.areaMm2,
      holes: smallSection.holes,
      islands: smallSection.islands,
      secondMomentMm4: I,
      centroidMm: weakSection.centroidWorldMm,
      atMm: /** @type {Vec3} */ (weakSection.centroidWorldMm),
      distanceMm: weakest.xMm,
    },
    stressConcentration: null,
    materials,
    orientation: orientation.summary(materials),
    assumptions: [
      `The column is the straight line from the base to the top (${round(member.lengthMm)} mm), loaded along it; the weakest I (${round(I)} mm⁴) and smallest area (${round(smallSection.areaMm2)} mm²) found on the sections cut along it are used.`,
      ...(alongEnd === null ? [] : [ALONG_END]),
      `End condition ${request.endCondition}, K = ${K}.`,
      'A straight, centrally loaded column; any initial bow or off-centre load lowers the buckling load.',
      'Crushing is judged against the tensile allowable, since no printed compressive figure is in the table.',
      ...(request.loadDirection === undefined ? ['The load acts straight down (−Z). Give loadDirection if it does not.'] : []),
    ],
    notChecked: [
      'The joints at each end, and racking sideways.',
      'Bending from a load that is not along the axis.',
      'Creep under a load held for months, beyond the sustained margin on crushing.',
      'Impact, temperature above room temperature, moisture and UV.',
    ],
    flags,
  }
}

/**
 * @param {Context} context
 * @returns {LoadCaseResult | Refusal}
 */
function snapFit(context) {
  const { request } = context
  const found = memberOf(context, { points: 1, what: 'the root of the arm, where it joins the part' })
  if ('ok' in found) return found
  const { member } = found
  if (typeof request.deflectionMm !== 'number' || !Number.isFinite(request.deflectionMm) || request.deflectionMm <= 0) {
    return refusal('A snap-fit is checked by how far it bends, not by a force: give deflectionMm, the undercut the hook must pass, in millimetres (more than zero).')
  }
  const along = dot(context.loadDirection, member.axis)
  const square = sub(context.loadDirection, scale(member.axis, along))
  if (length(square) < 1e-6) return refusal('A snap-fit arm bends across its length; give the loadDirection it deflects in, square to the arm.')
  const bendDirection = unit(square)
  const bendAxis = unit(cross(member.axis, bendDirection))
  // Just beyond the root, clear of the face it grows from.
  const xMm = Math.min(0.5, member.lengthMm / 100)
  const root = stationAt(context, member, bendAxis, xMm)
  if (root.section === null) return refusal('The arm’s root (heldAtMm) is not on the body; give the point where the arm joins the part, in world millimetres.')
  const strain = snapFitStrain({ thicknessMm: root.depthMm, lengthMm: member.lengthMm, deflectionMm: request.deflectionMm })
  if (strain.ok !== true) return refusal(strain.reason)
  const fibre = fibreOf(root.section, 1)
  const orientation = orientationOf({ keyAxis: member.axis, stressAlongKey: true, buildDirection: context.buildDirection })
  const epsilon = strain.result.strainFraction
  const materials = knownMaterials().map((id) => ({
    id,
    name: nameOf(id),
    orientations: orientation.candidates.map((candidate) => {
      const allowables = /** @type {any} */ (printedAllowables({ material: id, buildDirection: candidate.buildDirection, stressDirection: candidate.stressDirection }))
      return { orientation: candidate.name, layerAngleDeg: allowables.layerAngleDeg, allowableStrain: allowables.allowableStrain, margin: ratio(allowables.allowableStrain, epsilon) }
    }),
  }))
  const props = /** @type {any} */ (sectionBendingProperties(root.section, 'aboutU'))
  return {
    ok: true,
    loadCase: 'snap_fit',
    formula: { name: strain.formula, equation: strain.equation, source: strain.source },
    peak: { strain: epsilon, atMm: fibre.atMm, where: `at the root of the arm, on the ${sideWords(fibre.atMm, root.section)}`, side: 'tension' },
    section: sectionSummary(root.section, props, fibre.cMm, xMm),
    stressConcentration: null,
    materials,
    orientation: orientation.summary(materials),
    assumptions: [
      `The arm is the straight line from its root to the hook (${round(member.lengthMm)} mm), of constant section; its thickness (${round(root.depthMm)} mm) is read just beyond the root, across the way it bends.`,
      ...strain.validity.assumptions,
      'The allowable strain is the strength over the modulus, the linear strain at which it breaks; a snap that is used many times should stay well under it.',
      ...(request.loadDirection === undefined ? ['It deflects straight down (−Z). Give loadDirection if it does not.'] : []),
    ],
    notChecked: [
      'A sharp corner at the root, which concentrates the strain: round it with a fillet.',
      'The mating and release forces (they need the lead-in angle and friction).',
      'Repeated use and relaxation: a snap held deflected loses its grip over time.',
      'Temperature, moisture and the layer lines across the root.',
    ],
    flags: strain.validity.flags,
  }
}

/**
 * @param {Context} context
 * @returns {LoadCaseResult | Refusal}
 */
function gearTooth(context) {
  const { request } = context
  const gear = request.gear
  if (gear === undefined) return refusal('A gear-tooth check needs the gear’s teeth, module and face width.')
  if (request.loadN === undefined && request.torqueNmm === undefined) {
    return refusal('Give the tooth load: load (the force at the pitch circle, in N, kg or lb) or torqueNmm (the torque on this gear, N·mm).')
  }
  if (request.loadN !== undefined) {
    const reason = forceReason(request.loadN)
    if (reason) return refusal(reason)
  }
  const lewis = lewisBendingStress({
    teeth: gear.teeth,
    moduleMm: gear.moduleMm,
    pressureAngleDeg: gear.pressureAngleDeg,
    faceWidthMm: gear.faceWidthMm,
    ...(request.loadN !== undefined ? { tangentialLoadN: request.loadN } : { torqueNmm: request.torqueNmm }),
    helixAngleDeg: gear.helixAngleDeg,
    profileShift: gear.profileShift,
  })
  if (lewis.ok !== true) return refusal(lewis.reason)
  const mass = massPropertiesOf(context.geometry)
  if (mass.ok !== true) return mass
  const axis = gearAxisOf(mass)
  const orientation = orientationOf({ keyAxis: axis, stressAlongKey: false, buildDirection: context.buildDirection })
  const stressMPa = lewis.result.stressMPa
  const materials = forceMargins(orientation, stressMPa, () => null)
  const rootRadiusMm = (gear.moduleMm * gear.teeth) / 2 - 1.25 * gear.moduleMm
  const toward = orientation.candidates[0].stressDirection
  return {
    ok: true,
    loadCase: 'gear_tooth',
    formula: { name: lewis.formula, equation: lewis.equation, source: lewis.source },
    peak: {
      stressMPa,
      atMm: add(mass.centroidMm, scale(toward, rootRadiusMm)),
      where: `at a tooth root, on the root circle (${round(rootRadiusMm)} mm from the axis); the point given is the tooth most loaded across the layers as placed`,
      side: 'tension',
    },
    section: null,
    stressConcentration: null,
    materials,
    orientation: orientation.summary(materials),
    assumptions: [
      `The gear’s own parameters: ${gear.teeth} teeth, module ${gear.moduleMm} mm, ${gear.pressureAngleDeg}° pressure angle, ${round(gear.faceWidthMm)} mm face width.`,
      'One tooth carries the whole load, at its tip (the Lewis assumption).',
      ...lewis.validity.assumptions,
    ],
    notChecked: [
      'Wear and heat from the teeth rubbing, which usually end a printed gear before bending does.',
      'Contact (pitting) stress, and the mesh: backlash and print tolerance.',
      'The bore, key or set screw that drives it.',
      'Layer lines across the tooth root when it is not printed flat.',
    ],
    flags: lewis.validity.flags,
  }
}

/**
 * @param {Context} context
 * @returns {LoadCaseResult | Refusal}
 */
function pressure(context) {
  const { request } = context
  if (typeof request.pressureMPa !== 'number' || !Number.isFinite(request.pressureMPa) || request.pressureMPa <= 0) {
    return refusal('Give the pressure inside: pressure, more than zero, in MPa, bar, kPa or psi.')
  }
  if (request.axisDirection === undefined || !isDirection(request.axisDirection)) {
    return refusal('Give axisDirection, the direction the tube runs, as [x, y, z]. If you do not know it, describe_body gives its size.')
  }
  if (request.loadAtMm === undefined || !isPoint(request.loadAtMm)) {
    return refusal('Give loadAtMm, a point on the tube’s axis where its wall should be read, in world millimetres.')
  }
  const section = sectionOf(context.geometry, { pointMm: request.loadAtMm, normal: request.axisDirection })
  if (!section.ok) return section
  const outlines = section.loops.filter((loop) => !loop.hole)
  const bores = section.loops.filter((loop) => loop.hole)
  if (section.empty || outlines.length !== 1 || bores.length !== 1) {
    return refusal(
      `A pressure check needs a tube: one outline round one bore where it is cut. This cut has ${outlines.length} outline${outlines.length === 1 ? '' : 's'} and ${bores.length} bore${bores.length === 1 ? '' : 's'}; give a loadAtMm on the axis and the axisDirection it runs in.`,
    )
  }
  const outerRadiusMm = Math.sqrt(outlines[0].areaMm2 / Math.PI)
  const innerRadiusMm = Math.sqrt(-bores[0].areaMm2 / Math.PI)
  const wallThicknessMm = outerRadiusMm - innerRadiusMm
  const hoop = hoopStress({ pressureMPa: request.pressureMPa, innerRadiusMm, wallThicknessMm })
  if (hoop.ok !== true) return refusal(hoop.reason)
  const centre = /** @type {Vec3} */ (section.centroidWorldMm)
  return {
    ok: true,
    loadCase: 'pressure',
    formula: { name: hoop.formula, equation: hoop.equation, source: hoop.source },
    peak: { stressMPa: hoop.result.hoopStressMPa, atMm: add(centre, scale(section.frame.uAxis, innerRadiusMm)), where: 'on the bore’s surface, all the way round', side: 'tension' },
    section: { areaMm2: section.areaMm2, holes: section.holes, islands: section.islands, atMm: centre },
    tube: { innerRadiusMm, outerRadiusMm, wallThicknessMm },
    stressConcentration: null,
    assumptions: [
      'The radii are those of circles with the same areas as the cut’s outline and bore; a tube that is not round reads as its average.',
      'A long, straight tube away from its ends; the ends and any fitting are where it usually fails.',
      ...hoop.validity.assumptions,
    ],
    notChecked: [
      'Leakage between the layers.',
      'Creep rupture under steady pressure.',
      'Layer adhesion: a burst along a layer, which this formula cannot see.',
      'Threads, seals and fittings.',
      'The ends and caps.',
    ],
    flags: hoop.validity.flags,
  }
}

// ---------------------------------------------------------------------------------------------
// Orientation and margins.

/**
 * @typedef {object} Candidate
 * @property {'as placed' | 'turned'} name
 * @property {Vec3} buildDirection
 * @property {Vec3} stressDirection
 * @property {string} description
 */

/**
 * The two print orientations a case compares.
 *
 * @param {{ keyAxis: Vec3, stressAlongKey: boolean, buildDirection: Vec3 }} spec `keyAxis` is the
 *   member (stress along it) or the gear's axis (stress square to it).
 */
function orientationOf({ keyAxis, stressAlongKey, buildDirection }) {
  const across = Math.abs(dot(buildDirection, keyAxis))
  // Square to the key axis, as close to the build direction as can be.
  const squareToKey = (/** @type {Vec3} */ build) => {
    const off = sub(build, scale(keyAxis, dot(build, keyAxis)))
    return length(off) > 1e-6 ? unit(off) : perpendicularTo(keyAxis)
  }
  const good = stressAlongKey ? squareToKey(buildDirection) : keyAxis
  const bad = stressAlongKey ? keyAxis : squareToKey(buildDirection)
  const placedIsGood = stressAlongKey ? across < Math.SQRT1_2 : across >= Math.SQRT1_2
  const words = stressAlongKey
    ? { good: 'lying down, the member along the bed', bad: 'standing on end, the member upright' }
    : { good: 'flat on the bed, its axis upright', bad: 'on its edge, its axis along the bed' }
  const stressFor = (/** @type {Vec3} */ build) => (stressAlongKey ? keyAxis : squareToKey(build))
  /** @type {Candidate[]} */
  const candidates = [
    { name: 'as placed', buildDirection, stressDirection: stressFor(buildDirection), description: `as placed (${placedIsGood ? words.good : words.bad})` },
    {
      name: 'turned',
      buildDirection: placedIsGood ? bad : good,
      stressDirection: stressFor(placedIsGood ? bad : good),
      description: placedIsGood ? words.bad : words.good,
    },
  ]
  return {
    candidates,
    /**
     * The recommendation, judged on the first material's short-term margin.
     *
     * @param {{ orientations: { orientation: string, layerAngleDeg: number, margin: Margin }[] }[]} materials
     */
    summary(materials) {
      const first = materials[0].orientations
      const placed = first[0]
      const turned = first[1]
      const recommended = turned.margin.value > placed.margin.value * (1 + 1e-9) ? 'turned' : 'as placed'
      const factor = Math.min(placed.margin.value, turned.margin.value) / Math.max(placed.margin.value, turned.margin.value)
      const advice =
        recommended === 'as placed'
          ? `Print it as placed, ${placedIsGood ? words.good : words.bad}: the stress runs ${round(placed.layerAngleDeg)}° from the layers. Turned ${candidates[1].description}, it would be about ${factor.toPrecision(2)} times as strong.`
          : `Turn it before printing: ${stressAlongKey ? 'lay it down' : 'lay it flat'}, ${candidates[1].description}. As placed the stress runs ${round(placed.layerAngleDeg)}° across the layers, where it is about ${factor.toPrecision(2)} times as strong.`
      return {
        recommended,
        advice,
        candidates: candidates.map((candidate, index) => ({
          name: candidate.name,
          description: candidate.description,
          buildDirection: candidate.buildDirection,
          layerAngleDeg: first[index].layerAngleDeg,
        })),
      }
    },
  }
}

/**
 * Margins of a stress against each material's short-term, sustained and fatigue allowables, for
 * each candidate orientation.
 *
 * @param {ReturnType<typeof orientationOf>} orientation
 * @param {number} stressMPa
 * @param {(allowables: any) => number | null} deflection
 */
function forceMargins(orientation, stressMPa, deflection) {
  return knownMaterials().map((id) => ({
    id,
    name: nameOf(id),
    orientations: orientation.candidates.map((candidate) => {
      const allowables = /** @type {any} */ (printedAllowables({ material: id, buildDirection: candidate.buildDirection, stressDirection: candidate.stressDirection }))
      return {
        orientation: candidate.name,
        layerAngleDeg: allowables.layerAngleDeg,
        allowableStressMPa: allowables.allowableStressMpa,
        margin: ratio(allowables.allowableStressMpa, stressMPa),
        sustainedMargin: ratio(allowables.sustainedAllowableStressMpa, stressMPa),
        fatigueMargin: ratio(allowables.fatigueAllowableStressMpa, stressMPa),
        deflectionMm: deflection(allowables),
      }
    }),
  }))
}

/**
 * @param {{ value: number, min: number, max: number }} allowable
 * @param {number} demand
 * @returns {Margin}
 */
function ratio(allowable, demand) {
  return { value: allowable.value / demand, min: allowable.min / demand, max: allowable.max / demand }
}

/** @param {string} id @returns {string} */
function nameOf(id) {
  const row = /** @type {any} */ (printedAllowables({ material: id, buildDirection: [0, 0, 1], stressDirection: [1, 0, 0] }))
  return row.name
}

/**
 * The gear's axis: the principal axis whose moment differs most from the other two.
 *
 * @param {import('./massProperties.js').MassProperties} mass
 * @returns {Vec3}
 */
function gearAxisOf(mass) {
  const [a, b, c] = mass.principalMomentsMm5
  const odd = [Math.abs(a - b) + Math.abs(a - c), Math.abs(b - a) + Math.abs(b - c), Math.abs(c - a) + Math.abs(c - b)]
  const index = odd.indexOf(Math.max(...odd))
  return unit(/** @type {Vec3} */ (mass.principalAxes[index]))
}

/**
 * @param {SectionProperties} section
 * @param {any} props `sectionBendingProperties` about u.
 * @param {number} cMm
 * @param {number} distanceMm
 */
function sectionSummary(section, props, cMm, distanceMm) {
  const fibre = /** @type {NonNullable<SectionProperties['extremeFibreMm']>} */ (section.extremeFibreMm).aboutU
  return {
    areaMm2: section.areaMm2,
    holes: section.holes,
    islands: section.islands,
    secondMomentMm4: props.secondMomentMm4,
    extremeFibreMm: cMm,
    depthMm: fibre.positiveMm + fibre.negativeMm,
    atMm: /** @type {Vec3} */ (section.centroidWorldMm),
    distanceMm,
  }
}

/**
 * The face a fibre lies on, in words: top, bottom, or the ±X / ±Y face.
 *
 * @param {Vec3} atMm
 * @param {SectionProperties} section
 * @returns {string}
 */
function sideWords(atMm, section) {
  const out = sub(atMm, /** @type {Vec3} */ (section.centroidWorldMm))
  const magnitudes = out.map(Math.abs)
  const axis = magnitudes.indexOf(Math.max(...magnitudes))
  if (axis === 2) return out[2] > 0 ? 'top face' : 'bottom face'
  return `${out[axis] > 0 ? '+' : '−'}${'XY'[axis]} face`
}

/**
 * @param {unknown} value
 * @returns {string | null}
 */
function forceReason(value) {
  if (value === undefined) return 'Give the load: load, its size and unit (N, kg or lb). If the user has not said how heavy, ask them; do not guess.'
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'The load must be a finite number of newtons, kilograms or pounds.'
  if (value <= 0) return `The load must be more than zero; got ${value} N. A load of nothing stresses nothing, so there is nothing to check.`
  return null
}

// ---------------------------------------------------------------------------------------------
// Small vector helpers (world millimetres or unit directions).

/** @param {unknown} value @returns {value is Vec3} */
function isPoint(value) {
  return Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
}
/** @param {unknown} value @returns {value is Vec3} */
function isDirection(value) {
  return isPoint(value) && length(value) > 1e-12
}
/** @param {readonly number[]} a @param {readonly number[]} b @returns {Vec3} */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
/** @param {readonly number[]} a @param {readonly number[]} b @returns {Vec3} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
/** @param {readonly number[]} a @param {number} k @returns {Vec3} */
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
/** @param {readonly number[]} a @param {readonly number[]} b @returns {number} */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {readonly number[]} a @param {readonly number[]} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** @param {readonly number[]} a @returns {number} */
const length = (a) => Math.hypot(a[0], a[1], a[2])
/** @param {readonly number[]} a @returns {Vec3} */
const unit = (a) => scale(a, 1 / length(a))
/** @param {Vec3} a Unit. @returns {Vec3} Unit, square to `a`. */
function perpendicularTo(a) {
  const magnitudes = a.map(Math.abs)
  const axis = magnitudes.indexOf(Math.min(...magnitudes))
  /** @type {Vec3} */
  const along = [0, 0, 0]
  along[axis] = 1
  return unit(sub(along, scale(a, dot(along, a))))
}
/** @param {number} value @returns {number} */
const round = (value) => Number(value.toPrecision(3))
