// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A wing's planform for the vortex-lattice solver (`TODO/FIND-core-146`): span, chord at
 * stations, sweep, dihedral, twist and section camber, in **SI units** (metres, degrees for angles
 * a person types).
 *
 * ## The frame
 *
 * x runs downstream (leading edge to trailing edge), y along the span from the plane of symmetry
 * out to the right tip, z up. A planform lists the stations of the **right half**, root to tip;
 * the left half is its mirror image (a symmetric wing in symmetric flight).
 *
 * ## Three ways in
 *
 * - From numbers: a list of {@link PlanformStation}s, or a {@link PlanformShape} (a trapezoid or an
 *   ellipse) through {@link planformFromShape}.
 * - From a wing body's own sketch and loft parameters ({@link planformFromSketchParams}): a sketch
 *   whose slices each carry a NACA 4-digit outline (`TODO/sketch-008`, scenario 17's wing).
 * - From sections cut through any closed wing body ({@link planformFromSections}, `core-135`).
 *
 * Millimetres cross into this module only through {@link mmToM}, at those two readers.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/aero/planform
 */

import { naca4Ordinates, parseNaca4 } from '../../../sketch/curves.js'
import { sliceTransformMm } from '../../../sketch/profile.js'
import { sectionOf, sectionToWorld } from '../sectionProperties.js'

/** @typedef {import('../massProperties.js').Refusal} Refusal */
/** @typedef {[number, number, number]} Vec3Mm */

/**
 * A section's mean (camber) line, in chord fractions: `zOverC` above the chord line at each
 * `xOverC`, from 0 (leading edge) to 1 (trailing edge), increasing.
 *
 * @typedef {object} CamberLine
 * @property {number[]} xOverC
 * @property {number[]} zOverC
 */

/**
 * One spanwise station of the right half wing. Between stations every number runs in a straight line.
 *
 * @typedef {object} PlanformStation
 * @property {number} yM Distance from the plane of symmetry, m (≥ 0). Stations run root to tip.
 * @property {number} chordM ≥ 0; zero is a pointed tip.
 * @property {number} [leadingEdgeXM] Where the leading edge is, downstream, m (sweep). Default 0.
 * @property {number} [zM] Height of the leading edge, m (dihedral). Default 0.
 * @property {number} [twistDeg] Incidence about the leading edge, nose up positive, degrees. Default 0.
 * @property {CamberLine | { naca: string }} [camber] Flat (a thin flat plate) when absent.
 */

/**
 * @typedef {object} Planform
 * @property {PlanformStation[]} stations Root to tip of the right half.
 */

/**
 * A planform described by a few numbers.
 *
 * - `trapezoid`: straight taper from `rootChordM` to `tipChordM` (equal for a rectangle).
 * - `ellipse`: chord `rootChordM·√(1 − (2y/b)²)`, a pointed tip.
 *
 * Both sweep the quarter-chord line back by `sweepDeg`, raise it by `dihedralDeg`, and twist in a
 * straight line from 0 at the root to `tipTwistDeg` at the tip (negative is washout).
 *
 * @typedef {object} PlanformShape
 * @property {'trapezoid' | 'ellipse'} shape
 * @property {number} spanM Tip to tip.
 * @property {number} rootChordM
 * @property {number} [tipChordM] Trapezoid only; default the root chord.
 * @property {number} [sweepDeg]
 * @property {number} [dihedralDeg]
 * @property {number} [tipTwistDeg]
 * @property {CamberLine | { naca: string }} [camber]
 */

/**
 * A station read anywhere along the span: every number interpolated, and the camber line as a
 * function of the chord fraction.
 *
 * @typedef {object} StationAt
 * @property {number} yM
 * @property {number} chordM
 * @property {number} leadingEdgeXM
 * @property {number} zM
 * @property {number} twistDeg
 * @property {(xOverC: number) => number} camberAt Height of the mean line above the chord, in chord fractions.
 */

/**
 * @typedef {object} PlanformRead
 * @property {true} ok
 * @property {Planform} planform
 * @property {'sketch' | 'sections'} source Which reader made it.
 * @property {string[]} notes What was assumed, in sentences.
 */

/** Millimetres to metres, named at the boundary (CLAUDE.md, Units and spaces). @param {number} valueMm */
const mmToM = (valueMm) => valueMm / 1000

const RAD = Math.PI / 180

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * The mean line of a NACA 4-digit section, sampled at cosine-spaced chord fractions with the
 * camber's peak among them.
 *
 * @param {string} code e.g. `'2412'`.
 * @param {number} [samples] Default 41.
 * @returns {CamberLine}
 * @throws {import('../../../sketch/curves.js').CurveParamError} For a malformed code.
 */
export function nacaCamberLine(code, samples = 41) {
  const { camberAt } = parseNaca4(code)
  const xs = new Set([0, 1])
  for (let k = 1; k < samples - 1; k++) xs.add((1 - Math.cos((Math.PI * k) / (samples - 1))) / 2)
  if (camberAt > 0 && camberAt < 1) xs.add(camberAt)
  const xOverC = [...xs].sort((a, b) => a - b)
  return { xOverC, zOverC: xOverC.map((x) => naca4Ordinates(code, x).yCamber + 0) }
}

/**
 * @param {unknown} camber
 * @param {string} where
 * @returns {CamberLine | null | string} The line, `null` for flat, or what is wrong with it.
 */
function camberLineOf(camber, where) {
  if (camber === undefined || camber === null) return null
  const value = /** @type {Record<string, any>} */ (camber)
  if (typeof value.naca === 'string') {
    try {
      return nacaCamberLine(value.naca)
    } catch (error) {
      return `${where}.camber: ${/** @type {Error} */ (error).message}`
    }
  }
  const { xOverC, zOverC } = value
  if (!Array.isArray(xOverC) || !Array.isArray(zOverC) || xOverC.length < 2 || xOverC.length !== zOverC.length) {
    return `${where}.camber must be { naca: "2412" } or { xOverC, zOverC }, two lists of the same length (at least 2).`
  }
  if (![...xOverC, ...zOverC].every(isFiniteNumber)) return `${where}.camber holds a number that is not finite.`
  for (let i = 1; i < xOverC.length; i++) {
    if (!(xOverC[i] > xOverC[i - 1])) return `${where}.camber.xOverC must increase.`
  }
  if (xOverC[0] !== 0 || xOverC[xOverC.length - 1] !== 1) return `${where}.camber.xOverC must run from 0 to 1.`
  return { xOverC, zOverC }
}

/**
 * Why a planform cannot be solved, as one sentence, or `null` when it can.
 *
 * @param {Planform} planform
 * @returns {string | null}
 */
export function planformProblem(planform) {
  const stations = planform?.stations
  if (!Array.isArray(stations) || stations.length < 2) return 'A wing needs at least two stations, root and tip.'
  for (const [index, s] of stations.entries()) {
    const where = `stations[${index}]`
    for (const key of /** @type {const} */ (['yM', 'chordM'])) {
      if (!isFiniteNumber(s?.[key])) return `${where}.${key} must be a finite number of metres.`
    }
    for (const key of /** @type {const} */ (['leadingEdgeXM', 'zM', 'twistDeg'])) {
      if (s[key] !== undefined && !isFiniteNumber(s[key])) return `${where}.${key} must be a finite number.`
    }
    if (s.yM < 0) return `${where}.yM must not be negative: stations run from the plane of symmetry (y = 0) out.`
    if (s.chordM < 0) return `${where}.chordM must not be negative.`
    const camber = camberLineOf(s.camber, where)
    if (typeof camber === 'string') return camber
  }
  if (stations.every((s) => s.yM === stations[0].yM)) {
    return `The wing has no span: every station is at y = ${stations[0].yM} m.`
  }
  for (let i = 1; i < stations.length; i++) {
    if (!(stations[i].yM > stations[i - 1].yM)) return 'The stations must run root to tip in order of yM, each further out than the last.'
  }
  if (stations.every((s) => s.chordM === 0)) return 'The wing has no chord at any station, so no area to lift with.'
  return null
}

/**
 * @typedef {object} NormalStation
 * @property {number} yM
 * @property {number} chordM
 * @property {number} leadingEdgeXM
 * @property {number} zM
 * @property {number} twistDeg
 * @property {CamberLine | null} camber
 */

/** @type {WeakMap<Planform, NormalStation[]>} */
const normalCache = new WeakMap()

/**
 * Every default filled in and camber resolved to a line. Assumes {@link planformProblem} passed.
 *
 * @param {Planform} planform
 * @returns {NormalStation[]}
 */
function normalStations(planform) {
  const cached = normalCache.get(planform)
  if (cached) return cached
  const stations = planform.stations.map((s, index) => {
    const camber = camberLineOf(s.camber, `stations[${index}]`)
    return {
      yM: s.yM,
      chordM: s.chordM,
      leadingEdgeXM: s.leadingEdgeXM ?? 0,
      zM: s.zM ?? 0,
      twistDeg: s.twistDeg ?? 0,
      camber: typeof camber === 'string' ? null : camber,
    }
  })
  normalCache.set(planform, stations)
  return stations
}

/**
 * @param {CamberLine | null} line
 * @param {number} x
 * @returns {number}
 */
function camberLineAt(line, x) {
  if (!line) return 0
  const { xOverC: xs, zOverC: zs } = line
  if (x <= xs[0]) return zs[0]
  if (x >= xs[xs.length - 1]) return zs[zs.length - 1]
  let lo = 0
  let hi = xs.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (xs[mid] <= x) lo = mid
    else hi = mid
  }
  const t = (x - xs[lo]) / (xs[hi] - xs[lo])
  return zs[lo] + t * (zs[hi] - zs[lo])
}

/**
 * The planform at any spanwise position, every number in a straight line between the stations
 * either side (clamped to the root and the tip).
 *
 * @param {Planform} planform One {@link planformProblem} accepts.
 * @param {number} yM
 * @returns {StationAt}
 */
export function stationAt(planform, yM) {
  const stations = normalStations(planform)
  let i = 0
  while (i < stations.length - 2 && yM > stations[i + 1].yM) i++
  const a = stations[i]
  const b = stations[i + 1]
  const t = Math.min(1, Math.max(0, (yM - a.yM) / (b.yM - a.yM)))
  /** @param {number} p @param {number} q */
  const mix = (p, q) => p + t * (q - p)
  return {
    yM,
    chordM: mix(a.chordM, b.chordM),
    leadingEdgeXM: mix(a.leadingEdgeXM, b.leadingEdgeXM),
    zM: mix(a.zM, b.zM),
    twistDeg: mix(a.twistDeg, b.twistDeg),
    camberAt: (x) => mix(camberLineAt(a.camber, x), camberLineAt(b.camber, x)),
  }
}

/**
 * The reference numbers the coefficients are made with: the whole wing's span and area (both
 * halves, projected on the x–y plane), aspect ratio and mean chord.
 *
 * @param {Planform} planform One {@link planformProblem} accepts.
 * @returns {{ spanM: number, areaM2: number, aspectRatio: number, meanChordM: number }}
 */
export function planformReference(planform) {
  const stations = normalStations(planform)
  let half = 0
  for (let i = 1; i < stations.length; i++) {
    half += ((stations[i].chordM + stations[i - 1].chordM) / 2) * (stations[i].yM - stations[i - 1].yM)
  }
  const spanM = 2 * stations[stations.length - 1].yM
  const areaM2 = 2 * half
  return { spanM, areaM2, aspectRatio: (spanM * spanM) / areaM2, meanChordM: areaM2 / spanM }
}

/** Stations read between two neighbouring slices of a sketch wing, so the solver sees the loft's shape. */
const LOFT_SUBDIVISIONS = 8

/** How many stations an ellipse is drawn with: straight lines between them read its area to 0.1 %. */
const ELLIPSE_STATIONS = 65

/**
 * A planform from a few numbers ({@link PlanformShape}).
 *
 * @param {PlanformShape} shape
 * @returns {Planform}
 * @throws {RangeError} Naming the number that is wrong.
 */
export function planformFromShape(shape) {
  const { spanM, rootChordM, sweepDeg = 0, dihedralDeg = 0, tipTwistDeg = 0 } = shape ?? {}
  if (shape?.shape !== 'trapezoid' && shape?.shape !== 'ellipse') {
    throw new RangeError(`A planform shape must be "trapezoid" or "ellipse"; got ${JSON.stringify(shape?.shape)}.`)
  }
  const tipChordM = shape.tipChordM ?? rootChordM
  /** @type {[string, unknown][]} */
  const nonNegative = [
    ['spanM', spanM],
    ['rootChordM', rootChordM],
    ['tipChordM', tipChordM],
  ]
  for (const [field, value] of nonNegative) {
    if (!isFiniteNumber(value) || value < 0) throw new RangeError(`${field} must be a finite number of metres, not negative; got ${value}.`)
  }
  for (const [field, value] of /** @type {[string, unknown][]} */ ([
    ['sweepDeg', sweepDeg],
    ['dihedralDeg', dihedralDeg],
    ['tipTwistDeg', tipTwistDeg],
  ])) {
    if (!isFiniteNumber(value) || Math.abs(value) >= 90) throw new RangeError(`${field} must be a finite number of degrees under 90; got ${value}.`)
  }
  const camber = camberLineOf(shape.camber, 'shape')
  if (typeof camber === 'string') throw new RangeError(camber)
  const halfSpan = /** @type {number} */ (spanM) / 2
  /** @param {number} eta Fraction of the half span. @param {number} chordM */
  const station = (eta, chordM) => {
    const yM = eta * halfSpan
    /** @type {PlanformStation} */
    const s = {
      yM,
      chordM,
      leadingEdgeXM: yM * Math.tan(sweepDeg * RAD) - 0.25 * chordM,
      zM: yM * Math.tan(dihedralDeg * RAD),
      twistDeg: eta * tipTwistDeg,
    }
    if (camber) s.camber = camber
    return s
  }
  if (shape.shape === 'trapezoid') return { stations: [station(0, /** @type {number} */ (rootChordM)), station(1, tipChordM)] }
  /** @type {PlanformStation[]} */
  const stations = []
  for (let k = 0; k < ELLIPSE_STATIONS; k++) {
    const phi = (k / (ELLIPSE_STATIONS - 1)) * (Math.PI / 2)
    const eta = k === ELLIPSE_STATIONS - 1 ? 1 : Math.sin(phi)
    stations.push(station(eta, k === ELLIPSE_STATIONS - 1 ? 0 : /** @type {number} */ (rootChordM) * Math.cos(phi)))
  }
  return { stations }
}

/**
 * A planform from whatever a caller gave: stations, or a shape. A refusal names what is wrong.
 *
 * @param {Planform | PlanformShape} input
 * @returns {{ ok: true, planform: Planform } | Refusal}
 */
export function normalizePlanform(input) {
  /** @type {Planform} */
  let planform
  if (input && typeof input === 'object' && 'shape' in input) {
    try {
      planform = planformFromShape(input)
    } catch (error) {
      return { ok: false, reason: /** @type {Error} */ (error).message }
    }
  } else {
    planform = /** @type {Planform} */ (input)
  }
  const problem = planformProblem(planform)
  return problem ? { ok: false, reason: problem } : { ok: true, planform }
}

// --- from a sketch's own numbers ----------------------------------------------

/**
 * The airfoil outline of one slice: the first solid polyline whose `source` is a NACA 4-digit curve.
 *
 * @param {any} slice
 * @returns {any | null}
 */
function airfoilOf(slice) {
  const profiles = Array.isArray(slice?.profiles) ? slice.profiles : []
  return profiles.find((/** @type {any} */ p) => p?.kind === 'polyline' && p.role === 'solid' && p.source?.curve === 'naca4') ?? null
}

/**
 * A planform read off a wing body's sketch parameters (`src/sketch/profile.js`): a Loft (or a
 * linear extrusion) of slices that each carry a NACA 4-digit outline (`TODO/sketch-008`).
 *
 * The sketch's local Z is the span, X the chord (leading edge to trailing edge, the flow
 * direction) and Y up, the side the airfoil's camber bulges to. The lowest slice is the root, and
 * the body is read as the **right half** of a wing, its mirror the other half. Each slice's leading
 * edge is the curve's `atMm` moved by the slice's `rotateDeg` and `offsetMm`, as the body is built
 * (`sliceTransformMm`), so `offsetMm` X is sweep and `offsetMm` Y dihedral; `rotateDeg` is
 * counter-clockwise seen from +Z, so incidence (nose up) is `−rotateDeg`.
 *
 * Between two slices a Loft joins corresponding points with straight lines, so the stations between
 * them (eight per pair) move the leading and trailing edges in straight lines and read the twist off
 * them, as the body is built, rather than turning the twist itself in a straight line.
 *
 * @param {import('../../../sketch/profile.js').SketchParams | Record<string, any>} params
 * @returns {PlanformRead | Refusal} Refused, saying to cut sections instead, when a slice has no
 *   airfoil outline.
 */
export function planformFromSketchParams(params) {
  const method = params?.extrusion?.method
  if (method !== 'loft' && method !== 'linear') {
    return { ok: false, reason: `A wing is read from a Loft or a linear extrusion of airfoil slices; this sketch is a ${String(method)}.` }
  }
  const slices = Array.isArray(params.slices) ? [...params.slices].sort((a, b) => a.zMm - b.zMm) : []
  if (slices.length === 0) return { ok: false, reason: 'The sketch has no slices.' }
  const used = method === 'linear' ? [slices[0]] : slices
  /** @type {{ zMm: number, leMm: [number, number], teMm: [number, number], chordMm: number, camber: CamberLine }[]} */
  const read = []
  for (const slice of used) {
    const airfoil = airfoilOf(slice)
    if (!airfoil) {
      return {
        ok: false,
        reason: `The slice at Z = ${slice?.zMm} mm has no airfoil outline (a NACA curve), so the wing cannot be read from its numbers; read it from sections cut through the body instead.`,
      }
    }
    const chordMm = airfoil.source.params?.chordMm
    const [ax, ay] = airfoil.source.atMm ?? [0, 0]
    if (!isFiniteNumber(chordMm) || !(chordMm > 0)) return { ok: false, reason: `The airfoil at Z = ${slice.zMm} mm has no chord.` }
    /** @type {CamberLine} */
    let camber
    try {
      camber = nacaCamberLine(airfoil.source.params?.code)
    } catch (error) {
      return { ok: false, reason: `The airfoil at Z = ${slice.zMm} mm is malformed: ${/** @type {Error} */ (error).message}` }
    }
    const [le, te] = sliceTransformMm(slice, [
      [ax, ay],
      [ax + chordMm, ay],
    ])
    read.push({ zMm: slice.zMm, leMm: [le[0], le[1]], teMm: [te[0], te[1]], chordMm, camber })
  }

  /** @type {Planform} */
  const planform = { stations: [] }
  /**
   * @param {number} zMm
   * @param {[number, number]} le
   * @param {[number, number]} te
   * @param {CamberLine} camber
   */
  const push = (zMm, le, te, camber) => {
    planform.stations.push({
      yM: mmToM(zMm - read[0].zMm),
      chordM: mmToM(Math.hypot(te[0] - le[0], te[1] - le[1])),
      leadingEdgeXM: mmToM(le[0]),
      zM: mmToM(le[1]),
      twistDeg: Math.atan2(le[1] - te[1], te[0] - le[0]) / RAD + 0,
      camber,
    })
  }
  if (method === 'linear') {
    // A linear extrusion turns its one outline about the sketch origin as it rises: a true rotation.
    const heightMm = Number(params.extrusion.heightMm)
    const turnRad = Number(params.extrusion.twistDeg ?? 0) * RAD
    const [root] = read
    /** @param {[number, number]} p @param {number} a @returns {[number, number]} */
    const turn = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)]
    for (let k = 0; k <= LOFT_SUBDIVISIONS; k++) {
      const t = k / LOFT_SUBDIVISIONS
      push(root.zMm + t * heightMm, turn(root.leMm, t * turnRad), turn(root.teMm, t * turnRad), root.camber)
    }
  } else {
    // A Loft joins corresponding points of neighbouring slices with straight lines, so between two
    // slices the leading and trailing edges move in straight lines too, and the twist does not: a
    // section half-way along a 2° turn is turned less than 1°. Read it the way the body is built.
    push(read[0].zMm, read[0].leMm, read[0].teMm, read[0].camber)
    for (let i = 1; i < read.length; i++) {
      const a = read[i - 1]
      const b = read[i]
      for (let k = 1; k <= LOFT_SUBDIVISIONS; k++) {
        const t = k / LOFT_SUBDIVISIONS
        /** @param {[number, number]} p @param {[number, number]} q @returns {[number, number]} */
        const lerp2 = (p, q) => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]
        const le = lerp2(a.leMm, b.leMm)
        const te = lerp2(a.teMm, b.teMm)
        const chordMm = Math.hypot(te[0] - le[0], te[1] - le[1])
        const camber =
          k === LOFT_SUBDIVISIONS
            ? b.camber
            : {
                xOverC: a.camber.xOverC,
                zOverC: a.camber.xOverC.map(
                  (x, j) => ((1 - t) * a.chordMm * a.camber.zOverC[j] + t * b.chordMm * camberLineAt(b.camber, x)) / chordMm + 0,
                ),
              }
        push(a.zMm + t * (b.zMm - a.zMm), le, te, camber)
      }
    }
  }
  const problem = planformProblem(planform)
  if (problem) return { ok: false, reason: problem }
  return {
    ok: true,
    planform,
    source: 'sketch',
    notes: [
      `Read as the right half of a wing, root at the slice at Z = ${read[0].zMm} mm, the other half its mirror image.`,
      'Span along the sketch’s Z, chord along its X, lift towards its Y.',
    ],
  }
}

// --- from sections cut through the body ------------------------------------------

/** How far inside each end the first and last cuts are made, as a fraction of the span. */
const END_INSET = 1e-3
/** Camber samples read off a cut section. */
const SECTION_CAMBER_SAMPLES = 33

/** @param {readonly number[]} a @param {readonly number[]} b */
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {readonly number[]} a */
const length3 = (a) => Math.sqrt(dot3(a, a))

/**
 * @typedef {object} SectionsOptions
 * @property {Readonly<Vec3Mm>} rootMm A point on the root section, world mm. The cuts run from here…
 * @property {Readonly<Vec3Mm>} tipMm …to here; their difference is the span axis.
 * @property {Readonly<Vec3Mm>} flowAxis Downstream, leading edge to trailing edge.
 * @property {Readonly<Vec3Mm>} upAxis The lift side.
 * @property {number} [stations] How many cuts, root and tip included; default 9.
 */

/**
 * One section's outline in the wing's own 2D frame (x downstream, z up, metres from the root
 * point) read as leading edge, chord, incidence and mean line.
 *
 * The leading and trailing edges are the two points farthest apart; the trailing edge is the
 * downstream one. A blunt trailing edge (a short base nearly square to the chord) is read to its
 * middle; a knife edge (closed finding `core-093`) is one point and needs nothing more.
 *
 * @param {[number, number][]} points Closed loop, metres, either winding.
 * @returns {{ leadingEdgeXM: number, zM: number, chordM: number, twistDeg: number, camber: CamberLine }}
 */
function readAirfoil(points) {
  const n = points.length
  let best = -1
  let iL = 0
  let iT = 0
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = points[i][0] - points[j][0]
      const dz = points[i][1] - points[j][1]
      const d = dx * dx + dz * dz
      if (d > best) {
        best = d
        iL = i
        iT = j
      }
    }
  }
  if (points[iL][0] > points[iT][0]) [iL, iT] = [iT, iL]
  const next = (/** @type {number} */ i) => (i + 1) % n
  const prev = (/** @type {number} */ i) => (i - 1 + n) % n

  // A blunt trailing edge: a neighbour of iT a short step away, nearly square to the chord.
  let tA = iT
  let tB = iT
  const chord0 = Math.sqrt(best)
  const ex = (points[iT][0] - points[iL][0]) / chord0
  const ez = (points[iT][1] - points[iL][1]) / chord0
  for (const nb of [next(iT), prev(iT)]) {
    const dx = points[nb][0] - points[iT][0]
    const dz = points[nb][1] - points[iT][1]
    const step = Math.hypot(dx, dz)
    if (step > 0 && step < 0.03 * chord0 && Math.abs(dx * ex + dz * ez) < 0.25 * step) {
      ;[tA, tB] = nb === next(iT) ? [iT, nb] : [nb, iT]
      break
    }
  }
  const L = points[iL]
  const T = /** @type {[number, number]} */ ([(points[tA][0] + points[tB][0]) / 2, (points[tA][1] + points[tB][1]) / 2])
  const chordM = Math.hypot(T[0] - L[0], T[1] - L[1])
  const cx = (T[0] - L[0]) / chordM
  const cz = (T[1] - L[1]) / chordM
  /** @param {[number, number]} p @returns {[number, number]} ξ along the chord, η square to it (up), chord fractions. */
  const local = (p) => [((p[0] - L[0]) * cx + (p[1] - L[1]) * cz) / chordM, ((p[1] - L[1]) * cx - (p[0] - L[0]) * cz) / chordM]

  // The two surfaces, each leading edge to trailing edge.
  /** @type {[number, number][]} */
  const chainA = []
  for (let i = iL; ; i = next(i)) {
    chainA.push(local(points[i]))
    if (i === tA) break
  }
  /** @type {[number, number][]} */
  const chainB = []
  for (let i = tB; ; i = next(i)) {
    chainB.push(local(points[i]))
    if (i === iL) break
  }
  chainB.reverse()

  /** @param {[number, number][]} chain @param {number} xi */
  const heightAt = (chain, xi) => {
    for (let k = 1; k < chain.length; k++) {
      const [x0, z0] = chain[k - 1]
      const [x1, z1] = chain[k]
      if ((xi >= x0 && xi <= x1) || (xi <= x0 && xi >= x1)) return x1 === x0 ? (z0 + z1) / 2 : z0 + ((xi - x0) / (x1 - x0)) * (z1 - z0)
    }
    // Past the chain's end (a blunt edge's corner sits a hair short of the chord's end).
    return Math.abs(chain[0][0] - xi) < Math.abs(chain[chain.length - 1][0] - xi) ? chain[0][1] : chain[chain.length - 1][1]
  }
  const xOverC = []
  const zOverC = []
  for (let k = 0; k < SECTION_CAMBER_SAMPLES; k++) {
    const xi = k === SECTION_CAMBER_SAMPLES - 1 ? 1 : (1 - Math.cos((Math.PI * k) / (SECTION_CAMBER_SAMPLES - 1))) / 2
    xOverC.push(xi)
    zOverC.push(k === 0 || k === SECTION_CAMBER_SAMPLES - 1 ? 0 : (heightAt(chainA, xi) + heightAt(chainB, xi)) / 2 + 0)
  }
  return {
    leadingEdgeXM: L[0],
    zM: L[1],
    chordM,
    twistDeg: Math.atan2(L[1] - T[1], T[0] - L[0]) / RAD + 0,
    camber: { xOverC, zOverC },
  }
}

/**
 * A planform read off sections cut through a closed wing body with `core-135`'s
 * {@link sectionOf}: at `stations` planes square to the span axis, from the root point to the tip
 * point (the end cuts a hair inside, so they cut the body rather than touch its end faces). A cut
 * that misses the body reads a zero chord. The body is read as the right half of a wing.
 *
 * Each section's largest outline is read for leading edge, chord, incidence and mean line (a
 * blunt trailing edge to its middle; a knife edge, closed finding `core-093`, as its one point).
 *
 * @param {import('@jscad/modeling').geometries.geom3.Geom3 | import('../../kernel/group.js').Group} geometry Document millimetres.
 * @param {SectionsOptions} options World millimetres.
 * @returns {PlanformRead | Refusal}
 */
export function planformFromSections(geometry, options) {
  const { rootMm, tipMm, stations: count = 9 } = options
  const span = [tipMm[0] - rootMm[0], tipMm[1] - rootMm[1], tipMm[2] - rootMm[2]]
  const spanLengthMm = length3(span)
  if (!(spanLengthMm > 1e-9)) return { ok: false, reason: 'The root and tip points are the same point, so the wing has no span to cut along.' }
  if (!(Number.isInteger(count) && count >= 2 && count <= 200)) return { ok: false, reason: `stations must be a whole number from 2 to 200; got ${count}.` }
  const s = span.map((v) => v / spanLengthMm)
  const f0 = options.flowAxis
  const fs = dot3(f0, s)
  const fRaw = [f0[0] - fs * s[0], f0[1] - fs * s[1], f0[2] - fs * s[2]]
  const fLen = length3(fRaw)
  if (!(fLen > 1e-9)) return { ok: false, reason: 'The flow axis runs along the span; it must cross it.' }
  /** @type {Vec3Mm} */
  const flow = [fRaw[0] / fLen, fRaw[1] / fLen, fRaw[2] / fLen]
  const u0 = options.upAxis
  const us = dot3(u0, s)
  const uf = dot3(u0, flow)
  const uRaw = [u0[0] - us * s[0] - uf * flow[0], u0[1] - us * s[1] - uf * flow[1], u0[2] - us * s[2] - uf * flow[2]]
  const uLen = length3(uRaw)
  if (!(uLen > 1e-9)) return { ok: false, reason: 'The up axis lies in the plane of the span and the flow; it must cross it.' }
  const up = [uRaw[0] / uLen, uRaw[1] / uLen, uRaw[2] / uLen]

  /** @type {PlanformStation[]} */
  const out = []
  for (let k = 0; k < count; k++) {
    const t = k / (count - 1)
    const cut = Math.min(1 - END_INSET, Math.max(END_INSET, t)) * spanLengthMm
    /** @type {Vec3Mm} */
    const pointMm = [rootMm[0] + cut * s[0], rootMm[1] + cut * s[1], rootMm[2] + cut * s[2]]
    const section = sectionOf(geometry, { pointMm, normal: /** @type {Vec3Mm} */ (s), uAxis: flow })
    if (!section.ok) return { ok: false, reason: `Cutting the wing ${Math.round(cut * 100) / 100} mm from the root: ${section.reason}` }
    const yM = k === count - 1 ? mmToM(spanLengthMm) : mmToM(t * spanLengthMm)
    const outline = section.loops.filter((loop) => !loop.hole).sort((a, b) => b.areaMm2 - a.areaMm2)[0]
    if (!outline) {
      if (k === 0) return { ok: false, reason: 'The root cut misses the body; check the root point.' }
      const last = out[out.length - 1]
      out.push({ yM, chordM: 0, leadingEdgeXM: /** @type {number} */ (last.leadingEdgeXM) + 0.25 * last.chordM, zM: last.zM, twistDeg: last.twistDeg })
      continue
    }
    /** @type {[number, number][]} */
    const points = []
    for (const uv of outline.pointsMm) {
      const world = sectionToWorld(section.frame, uv)
      const rel = [world[0] - pointMm[0], world[1] - pointMm[1], world[2] - pointMm[2]]
      /** @type {[number, number]} */
      const p = [mmToM(dot3(rel, flow)), mmToM(dot3(rel, up))]
      const before = points[points.length - 1]
      if (!before || Math.hypot(p[0] - before[0], p[1] - before[1]) > 1e-9) points.push(p)
    }
    if (points.length > 2 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) <= 1e-9) points.pop()
    out.push({ yM, ...readAirfoil(points) })
  }
  // Each section was read relative to its own cut point, which differs from the root point only
  // along the span, square to the flow and up axes: so every station shares the root's x and z.
  /** @type {Planform} */
  const planform = { stations: out }
  const problem = planformProblem(planform)
  if (problem) return { ok: false, reason: problem }
  return {
    ok: true,
    planform,
    source: 'sections',
    notes: [
      `Read from ${count} sections cut square to the span, as the right half of a wing; the other half is its mirror image.`,
      'Each section’s largest outline gives its chord, incidence and mean line; thickness is not used.',
    ],
  }
}
