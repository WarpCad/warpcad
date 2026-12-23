// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A vortex-lattice solver for a model wing (`TODO/FIND-core-146`, `docs/decisions/3d-print-analysis.md`,
 * "Wing loads"): lift coefficient, spanwise lift, induced drag, from a planform and a flight condition.
 *
 * ## The method
 *
 * The right half wing is cut into `spanwise` strips (spaced by a half sine, so they crowd the tip)
 * and each strip into `chordwise` panels on the section's mean (camber) line, twisted about the
 * leading edge. Each panel carries one horseshoe vortex: a bound segment on its quarter-chord line
 * and two trailing legs that follow the camber surface to the trailing edge, then run downstream
 * along +x to infinity. The flow through each panel's
 * three-quarter-chord point is made zero (the 1/4–3/4 rule). The left half is the mirror image,
 * folded into the same unknowns, so symmetric flight solves only half of them. A dense LU with
 * partial pivoting solves a few hundred unknowns; no sparse code.
 *
 * The geometry, and so the matrix, does not depend on the angle of attack, so the system is
 * solved once for each of two right-hand sides (the freestream's x and z parts); any angle, or the
 * angle for a lift coefficient asked for, is then a combination of the two.
 *
 * - **Lift**, per panel, from Kutta–Joukowski with the freestream: ρ·V²·γ·(V̂ × l).
 * - **Induced drag** in the Trefftz plane (more accurate than the near field): a sine series in
 *   Glauert's angle fitted to the strips' circulation, CDi = π·AR·Σ n·Aₙ², exact for an elliptic
 *   load. The discrete midpoint sum over-reads the span efficiency by O(1/N) (1.5 % at 40 strips).
 *
 * ## What it is not
 *
 * Inviscid, attached flow only: no stall, no separation, no profile drag beyond a coefficient a
 * caller gives (from a section table). Thickness is not modelled, only the mean line. XFOIL is not
 * used (the decision record). The result says so in `notes`.
 *
 * ## Units
 *
 * SI throughout: metres, m/s, kg/m³, newtons, pascals; angles a person types in degrees. A planform
 * read from a body converts from millimetres at its own boundary (`./planform.js`).
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/aero/vlm
 */

import { normalizePlanform, planformReference, stationAt } from './planform.js'

/** @typedef {import('../massProperties.js').Refusal} Refusal */
/** @typedef {import('./planform.js').Planform} Planform */
/** @typedef {import('./planform.js').PlanformShape} PlanformShape */

/** International Standard Atmosphere, sea level. */
export const SEA_LEVEL_DENSITY_KG_PER_M3 = 1.225
/** Strips across the half span, and panels along each chord, by default: 240 unknowns. */
const DEFAULT_SPANWISE = 40
const DEFAULT_CHORDWISE = 6
/** The most unknowns a dense solve is asked for: about a third of a second. */
const MAX_UNKNOWNS = 1000
const MAX_SPANWISE = 200
const MAX_CHORDWISE = 50
/** Past this section lift coefficient a model-size airfoil has likely stalled. */
const STALL_SECTION_CL = 1.2
/** Past this angle of attack, likewise. */
const STALL_ALPHA_DEG = 12
const RAD = Math.PI / 180
const FOUR_PI = 4 * Math.PI

/**
 * @typedef {object} FlightCondition
 * @property {number} airspeedMPerS ≥ 0. Zero gives zero force, with the coefficients still those of the wing.
 * @property {number} [densityKgPerM3] Default {@link SEA_LEVEL_DENSITY_KG_PER_M3}.
 * @property {number} [alphaDeg] Angle of attack of the root chord line's reference (x axis), degrees.
 * @property {number} [liftCoefficient] Or the lift coefficient to fly at; the angle is solved for. Give one of the two.
 * @property {number} [profileDragCoefficient] A section-table value, applied to the whole area; not computed.
 */

/**
 * @typedef {object} Panels
 * @property {number} [spanwise] Strips across the half span; default 40.
 * @property {number} [chordwise] Panels along each chord; default 6.
 */

/**
 * The spanwise distribution over the right half wing, root to tip. Every array but `edgeYM` has one
 * entry per strip; `edgeYM` and `edgeZM` have one more (the strips' edges).
 *
 * @typedef {object} SpanDistribution
 * @property {number[]} edgeYM
 * @property {number[]} edgeZM Height of the leading edge at each strip edge, m.
 * @property {number[]} yM Strip centres, m.
 * @property {number[]} widthM Strip widths across the span (projected on y), m.
 * @property {number[]} chordM Chord at the strip centre, m.
 * @property {number[]} circulationM2PerS The strip's whole bound circulation Γ, m²/s.
 * @property {number[]} liftPerSpanNPerM Lift per metre of span, N/m.
 * @property {number[]} sectionLiftCoefficient cl, the strip's lift over q·c·width.
 * @property {number[]} forceYN The strip's force, sideways (+y outboard), N.
 * @property {number[]} forceUpN The strip's force square to the flight path, in the plane of symmetry (lift), N.
 * @property {number[]} loadPointYM Where the strip's force acts, y, m.
 * @property {number[]} loadPointZM Where the strip's force acts, z, m.
 */

/**
 * @typedef {object} WingSolution
 * @property {number} alphaDeg
 * @property {number} liftCoefficient CL, on the whole wing's projected area.
 * @property {number} liftCurveSlopePerRad dCL/dα at the zero-lift angle (CL = slope · sin(α − α₀)).
 * @property {number} zeroLiftAlphaDeg α₀.
 * @property {number} liftN Whole wing.
 * @property {number} halfWingLiftN
 * @property {number} inducedDragN Whole wing, from the Trefftz plane.
 * @property {number} inducedDragCoefficient
 * @property {number | null} spanEfficiency e = CL²/(π·AR·CDi); `null` with no lift.
 * @property {number | null} profileDragN q·S·cd from the coefficient given, or `null`.
 * @property {number} dynamicPressurePa q = ½ρV².
 * @property {number} densityKgPerM3
 * @property {number} airspeedMPerS
 * @property {number} referenceAreaM2
 * @property {number} spanM
 * @property {number} aspectRatio
 * @property {number} meanChordM
 * @property {number} unknowns Panels on the half wing, the size of the dense solve.
 * @property {number} maxSectionLiftCoefficient The largest |cl| of any strip.
 * @property {SpanDistribution} span
 * @property {string[]} notes What the result assumes, in sentences.
 */

/**
 * @typedef {object} WingInput
 * @property {Planform | PlanformShape} planform
 * @property {FlightCondition} flight
 * @property {Panels} [panels]
 */

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * Velocity at P from a straight vortex segment Q₁→Q₂ of strength `strength`, **added** into `out`
 * (Biot–Savart; nothing when P is on the segment's line).
 *
 * @param {number} px @param {number} py @param {number} pz
 * @param {number} ax @param {number} ay @param {number} az
 * @param {number} bx @param {number} by @param {number} bz
 * @param {number} strength
 * @param {Float64Array} out
 * @param {number} cutoff2 Squared distance, relative to the segment's length, below which P is on the line.
 */
function addSegment(px, py, pz, ax, ay, az, bx, by, bz, strength, out, cutoff2) {
  const r1x = px - ax
  const r1y = py - ay
  const r1z = pz - az
  const r2x = px - bx
  const r2y = py - by
  const r2z = pz - bz
  const cx = r1y * r2z - r1z * r2y
  const cy = r1z * r2x - r1x * r2z
  const cz = r1x * r2y - r1y * r2x
  const c2 = cx * cx + cy * cy + cz * cz
  const r0x = bx - ax
  const r0y = by - ay
  const r0z = bz - az
  const r1 = Math.sqrt(r1x * r1x + r1y * r1y + r1z * r1z)
  const r2 = Math.sqrt(r2x * r2x + r2y * r2y + r2z * r2z)
  if (!(c2 > cutoff2 * (r0x * r0x + r0y * r0y + r0z * r0z)) || r1 === 0 || r2 === 0) return
  const k = (strength * (r0x * (r1x / r1 - r2x / r2) + r0y * (r1y / r1 - r2y / r2) + r0z * (r1z / r1 - r2z / r2))) / (FOUR_PI * c2)
  out[0] += k * cx
  out[1] += k * cy
  out[2] += k * cz
}

/**
 * Velocity at P from a semi-infinite vortex line leaving Q along +x to infinity, strength
 * `strength` (negative for one arriving from downstream), **added** into `out`.
 *
 * @param {number} px @param {number} py @param {number} pz
 * @param {number} qx @param {number} qy @param {number} qz
 * @param {number} strength
 * @param {Float64Array} out
 * @param {number} cutoff2 Squared distance below which P is on the line.
 */
function addLeg(px, py, pz, qx, qy, qz, strength, out, cutoff2) {
  const rx = px - qx
  const ry = py - qy
  const rz = pz - qz
  const d = ry * ry + rz * rz
  if (!(d > cutoff2)) return
  // x̂ × r = (0, −r_z, r_y), times (1 + x̂·r/|r|).
  const k = (strength * (1 + rx / Math.sqrt(rx * rx + d))) / (FOUR_PI * d)
  out[1] -= k * rz
  out[2] += k * ry
}

/**
 * LU factorization with partial pivoting, in place on a row-major n×n matrix.
 *
 * @param {number} n
 * @param {Float64Array} a
 * @param {Int32Array} pivot
 * @returns {boolean} false when the matrix is singular.
 */
function luFactor(n, a, pivot) {
  let scale = 0
  for (let i = 0; i < n * n; i++) scale = Math.max(scale, Math.abs(a[i]))
  const tiny = scale * 1e-14
  for (let k = 0; k < n; k++) {
    let p = k
    let max = Math.abs(a[k * n + k])
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(a[i * n + k])
      if (v > max) {
        max = v
        p = i
      }
    }
    if (!(max > tiny)) return false
    pivot[k] = p
    if (p !== k) {
      for (let j = 0; j < n; j++) {
        const t = a[k * n + j]
        a[k * n + j] = a[p * n + j]
        a[p * n + j] = t
      }
    }
    const d = a[k * n + k]
    for (let i = k + 1; i < n; i++) {
      const f = (a[i * n + k] /= d)
      if (f === 0) continue
      for (let j = k + 1; j < n; j++) a[i * n + j] -= f * a[k * n + j]
    }
  }
  return true
}

/**
 * Solve with a factorization from {@link luFactor}, overwriting `b` with x.
 *
 * @param {number} n
 * @param {Float64Array} a
 * @param {Int32Array} pivot
 * @param {Float64Array} b
 */
function luSolve(n, a, pivot, b) {
  for (let k = 0; k < n; k++) {
    const p = pivot[k]
    if (p !== k) {
      const t = b[k]
      b[k] = b[p]
      b[p] = t
    }
  }
  for (let i = 1; i < n; i++) {
    let s = b[i]
    for (let j = 0; j < i; j++) s -= a[i * n + j] * b[j]
    b[i] = s
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]
    for (let j = i + 1; j < n; j++) s -= a[i * n + j] * b[j]
    b[i] = s / a[i * n + i]
  }
}

/**
 * Why a flight condition or panel count cannot be used, or `null`.
 *
 * @param {FlightCondition} flight
 * @param {Panels | undefined} panels
 * @returns {string | null}
 */
function inputProblem(flight, panels) {
  if (!flight || typeof flight !== 'object') return 'A flight condition is needed: airspeedMPerS, and alphaDeg or liftCoefficient.'
  if (!isFiniteNumber(flight.airspeedMPerS) || flight.airspeedMPerS < 0) return 'airspeedMPerS must be a finite number of metres per second, not negative.'
  const density = flight.densityKgPerM3 ?? SEA_LEVEL_DENSITY_KG_PER_M3
  if (!isFiniteNumber(density) || !(density > 0)) return 'densityKgPerM3 must be a number greater than zero.'
  const hasAlpha = flight.alphaDeg !== undefined
  const hasCl = flight.liftCoefficient !== undefined
  if (hasAlpha === hasCl) return 'Give the angle of attack (alphaDeg) or the lift coefficient to fly at (liftCoefficient), one of the two.'
  if (hasAlpha && (!isFiniteNumber(flight.alphaDeg) || Math.abs(flight.alphaDeg) >= 90)) return 'alphaDeg must be a finite number of degrees under 90.'
  if (hasCl && !isFiniteNumber(flight.liftCoefficient)) return 'liftCoefficient must be a finite number.'
  const cd = flight.profileDragCoefficient
  if (cd !== undefined && (!isFiniteNumber(cd) || cd < 0)) return 'profileDragCoefficient must be a finite number, not negative.'
  const spanwise = panels?.spanwise ?? DEFAULT_SPANWISE
  const chordwise = panels?.chordwise ?? DEFAULT_CHORDWISE
  if (!Number.isInteger(spanwise) || spanwise < 1 || spanwise > MAX_SPANWISE) return `panels.spanwise must be a whole number from 1 to ${MAX_SPANWISE}.`
  if (!Number.isInteger(chordwise) || chordwise < 1 || chordwise > MAX_CHORDWISE) return `panels.chordwise must be a whole number from 1 to ${MAX_CHORDWISE}.`
  if (spanwise * chordwise > MAX_UNKNOWNS) return `panels.spanwise × panels.chordwise must be at most ${MAX_UNKNOWNS} unknowns.`
  return null
}

/**
 * Induced drag coefficient from a sine series in Glauert's angle φ (y = s·cos φ), fitted to the
 * strips' circulation **averaged over each strip** (so an elliptic load is one term exactly):
 * Γ(φ) = 2b·V·Σ Aₙ·sin(nφ), odd n only (a symmetric load), and CDi = π·AR·Σ n·Aₙ². Unit freestream.
 *
 * @param {number[]} edgeYM Strip edges, root (0) to tip.
 * @param {Float64Array} stripGamma Each strip's whole circulation, for V = 1.
 * @param {{ spanM: number, aspectRatio: number }} reference
 * @returns {number}
 */
function glauertInducedDrag(edgeYM, stripGamma, reference) {
  const N = stripGamma.length
  const s = edgeYM[N]
  const b = reference.spanM
  const phi = edgeYM.map((y) => Math.acos(Math.min(1, Math.max(-1, y / s))))
  /** ∫ sin φ · sin nφ dφ. @param {number} n @param {number} f */
  const integral = (n, f) => 0.5 * ((n === 1 ? f : Math.sin((n - 1) * f) / (n - 1)) - Math.sin((n + 1) * f) / (n + 1))
  const basis = new Float64Array(N * N)
  const rhs = new Float64Array(N)
  for (let j = 0; j < N; j++) {
    const width = edgeYM[j + 1] - edgeYM[j]
    for (let m = 0; m < N; m++) {
      const n = 2 * m + 1
      basis[j * N + m] = width > 0 ? (2 * b * s * (integral(n, phi[j]) - integral(n, phi[j + 1]))) / width : 0
    }
    rhs[j] = stripGamma[j]
  }
  const pivot = new Int32Array(N)
  if (!luFactor(N, basis, pivot)) return 0
  luSolve(N, basis, pivot, rhs)
  let sum = 0
  for (let m = 0; m < N; m++) sum += (2 * m + 1) * rhs[m] * rhs[m]
  return Math.PI * reference.aspectRatio * sum
}

/**
 * Induced drag, for a unit freestream and density, from the discrete trailing vortices in the
 * Trefftz plane: each strip edge sheds the difference of its neighbours' circulation from the
 * trailing edge, the left half the mirror image with the opposite sense, and the downwash is read
 * at each strip's middle. D = −ρ/2 · Σ Γ·w·s over both halves. Used for a wing with a gap at its
 * root, where the sine series does not apply.
 *
 * @param {Float64Array} teY Trailing edge at each strip edge, y.
 * @param {Float64Array} teZ …and z.
 * @param {Float64Array} stripGamma
 * @param {number} cutoff2
 * @returns {number}
 */
function discreteInducedDrag(teY, teZ, stripGamma, cutoff2) {
  const N = stripGamma.length
  const shed = new Float64Array(N + 1)
  for (let k = 0; k <= N; k++) shed[k] = (k === 0 ? 0 : stripGamma[k - 1]) - (k === N ? 0 : stripGamma[k])
  let drag = 0
  for (let j = 0; j < N; j++) {
    const py = (teY[j] + teY[j + 1]) / 2
    const pz = (teZ[j] + teZ[j + 1]) / 2
    const dy = teY[j + 1] - teY[j]
    const dz = teZ[j + 1] - teZ[j]
    const s = Math.hypot(dy, dz)
    if (!(s > 0)) continue
    let wy = 0
    let wz = 0
    for (let k = 0; k <= N; k++) {
      // An infinite line along +x through Q, strength G: G/(2π)·(0, −r_z, r_y)/(r_y² + r_z²); the
      // right half's line at +y, its mirror image at −y with the opposite sense.
      for (let side = 1; side >= -1; side -= 2) {
        const ry = py - side * teY[k]
        const rz = pz - teZ[k]
        const d = ry * ry + rz * rz
        if (d <= cutoff2) continue
        const k2 = (side * shed[k]) / (2 * Math.PI * d)
        wy -= k2 * rz
        wz += k2 * ry
      }
    }
    drag -= stripGamma[j] * ((wy * -dz + wz * dy) / s) * s
  }
  return drag
}

/**
 * Solve a wing: lift coefficient, spanwise lift, induced drag, at an angle of attack or at the
 * angle that gives a lift coefficient asked for. Inviscid, attached flow only (see the module note).
 *
 * @param {WingInput} input
 * @returns {{ ok: true, result: WingSolution } | Refusal}
 */
export function solveWing(input) {
  const read = normalizePlanform(input?.planform)
  if (!read.ok) return read
  const { planform } = read
  const flight = input.flight
  const problem = inputProblem(flight, input.panels)
  if (problem) return { ok: false, reason: problem }
  const N = input.panels?.spanwise ?? DEFAULT_SPANWISE
  const M = input.panels?.chordwise ?? DEFAULT_CHORDWISE
  const P = N * M
  const reference = planformReference(planform)
  const stations = planform.stations
  const yRoot = stations[0].yM
  const yTip = stations[stations.length - 1].yM
  const cutoff2 = (1e-9 * reference.spanM) ** 2

  // The camber surface's grid: (N + 1) strip edges × (M + 1) chordwise points.
  const G = M + 1
  const gx = new Float64Array((N + 1) * G)
  const gy = new Float64Array((N + 1) * G)
  const gz = new Float64Array((N + 1) * G)
  /** @type {number[]} */
  const edgeYM = []
  /** @type {number[]} */
  const edgeZM = []
  /** @type {import('./planform.js').StationAt[]} */
  const edgeStations = []
  /**
   * A point of the camber surface at a strip edge, x and z, twisted nose up about the leading edge.
   *
   * @param {import('./planform.js').StationAt} s
   * @param {number} xi Chord fraction.
   * @returns {[number, number]}
   */
  const surface = (s, xi) => {
    const theta = s.twistDeg * RAD
    const eta = s.camberAt(xi)
    return [
      s.leadingEdgeXM + s.chordM * (xi * Math.cos(theta) + eta * Math.sin(theta)),
      s.zM + s.chordM * (-xi * Math.sin(theta) + eta * Math.cos(theta)),
    ]
  }
  for (let k = 0; k <= N; k++) {
    const yM = k === N ? yTip : yRoot + (yTip - yRoot) * Math.sin((k * Math.PI) / (2 * N))
    const s = stationAt(planform, yM)
    edgeYM.push(yM)
    edgeZM.push(s.zM)
    edgeStations.push(s)
    for (let i = 0; i <= M; i++) {
      const [x, z] = surface(s, i / M)
      gx[k * G + i] = x
      gy[k * G + i] = yM
      gz[k * G + i] = z
    }
  }

  // Panels: bound vortex on the quarter-chord line, control point at three quarters, normal up.
  const A = new Float64Array(P * 3)
  const B = new Float64Array(P * 3)
  const C = new Float64Array(P * 3)
  const nrm = new Float64Array(P * 3)
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < M; i++) {
      const p = j * M + i
      const fl = j * G + i
      const rl = j * G + i + 1
      const fr = (j + 1) * G + i
      const rr = (j + 1) * G + i + 1
      /** @param {Float64Array} g @param {number} front @param {number} rear @param {number} f */
      const quarter = (g, front, rear, f) => g[front] + f * (g[rear] - g[front])
      A[3 * p] = quarter(gx, fl, rl, 0.25)
      A[3 * p + 1] = quarter(gy, fl, rl, 0.25)
      A[3 * p + 2] = quarter(gz, fl, rl, 0.25)
      B[3 * p] = quarter(gx, fr, rr, 0.25)
      B[3 * p + 1] = quarter(gy, fr, rr, 0.25)
      B[3 * p + 2] = quarter(gz, fr, rr, 0.25)
      C[3 * p] = (quarter(gx, fl, rl, 0.75) + quarter(gx, fr, rr, 0.75)) / 2
      C[3 * p + 1] = (quarter(gy, fl, rl, 0.75) + quarter(gy, fr, rr, 0.75)) / 2
      C[3 * p + 2] = (quarter(gz, fl, rl, 0.75) + quarter(gz, fr, rr, 0.75)) / 2
      // The normal is the camber surface's at the control point (the local slope of the mean line,
      // as the discrete-vortex method takes it, not the panel's corner-to-corner chord): the
      // chordwise tangent there, crossed with the spanwise run of the strip, up for a flat panel.
      const xc = (i + 0.75) / M
      const h = Math.min(1e-4, 0.25 / M)
      let tx = 0
      let tz = 0
      for (const s of [edgeStations[j], edgeStations[j + 1]]) {
        const [x1, z1] = surface(s, xc + h)
        const [x0, z0] = surface(s, xc - h)
        tx += x1 - x0
        tz += z1 - z0
      }
      const sx = (gx[fr] + gx[rr]) / 2 - (gx[fl] + gx[rl]) / 2
      const sy = gy[fr] - gy[fl]
      const sz = (gz[fr] + gz[rr]) / 2 - (gz[fl] + gz[rl]) / 2
      // t × s with t = (tx, 0, tz).
      let nx = -tz * sy
      let ny = tz * sx - tx * sz
      let nz = tx * sy
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz)
      nx /= len
      ny /= len
      nz /= len
      nrm[3 * p] = nx
      nrm[3 * p + 1] = ny
      nrm[3 * p + 2] = nz
    }
  }

  // Influence of each horseshoe and its mirror image on each control point's normal flow.
  // Horseshoe q (strip j, panel i) runs in from downstream infinity to the trailing edge of strip
  // edge j, forward along that edge's grid line on the camber surface to A, across the bound
  // segment to B, back along edge j + 1 to its trailing edge, and out downstream. Keeping the legs
  // on the surface matters on a twisted or cambered wing: a leg straight back from A would pass a
  // hair beside the control points behind it at another height (a narrow tip strip's load jumps).
  // The mirror image is the same path with y negated and the sense reversed (strength −1), so its
  // bound vortex also points +y.
  /**
   * @param {number} px @param {number} py @param {number} pz
   * @param {number} q
   * @param {number} mirror 1 for the right half's horseshoe, −1 for its image.
   * @param {Float64Array} out
   */
  const addHorseshoe = (px, py, pz, q, mirror, out) => {
    const j = Math.floor(q / M)
    const i = q - j * M
    const left = j * G
    const right = (j + 1) * G
    const strength = mirror
    addLeg(px, py, pz, gx[left + M], mirror * gy[left + M], gz[left + M], -strength, out, cutoff2)
    for (let m = M; m > i + 1; m--) {
      addSegment(px, py, pz, gx[left + m], mirror * gy[left + m], gz[left + m], gx[left + m - 1], mirror * gy[left + m - 1], gz[left + m - 1], strength, out, cutoff2)
    }
    const ax = A[3 * q]
    const ay = mirror * A[3 * q + 1]
    const az = A[3 * q + 2]
    const bx = B[3 * q]
    const by = mirror * B[3 * q + 1]
    const bz = B[3 * q + 2]
    addSegment(px, py, pz, gx[left + i + 1], mirror * gy[left + i + 1], gz[left + i + 1], ax, ay, az, strength, out, cutoff2)
    addSegment(px, py, pz, ax, ay, az, bx, by, bz, strength, out, cutoff2)
    addSegment(px, py, pz, bx, by, bz, gx[right + i + 1], mirror * gy[right + i + 1], gz[right + i + 1], strength, out, cutoff2)
    for (let m = i + 1; m < M; m++) {
      addSegment(px, py, pz, gx[right + m], mirror * gy[right + m], gz[right + m], gx[right + m + 1], mirror * gy[right + m + 1], gz[right + m + 1], strength, out, cutoff2)
    }
    addLeg(px, py, pz, gx[right + M], mirror * gy[right + M], gz[right + M], strength, out, cutoff2)
  }
  const matrix = new Float64Array(P * P)
  const v = new Float64Array(3)
  for (let r = 0; r < P; r++) {
    const px = C[3 * r]
    const py = C[3 * r + 1]
    const pz = C[3 * r + 2]
    for (let q = 0; q < P; q++) {
      v[0] = 0
      v[1] = 0
      v[2] = 0
      addHorseshoe(px, py, pz, q, 1, v)
      addHorseshoe(px, py, pz, q, -1, v)
      matrix[r * P + q] = v[0] * nrm[3 * r] + v[1] * nrm[3 * r + 1] + v[2] * nrm[3 * r + 2]
    }
  }
  const pivot = new Int32Array(P)
  if (!luFactor(P, matrix, pivot)) return { ok: false, reason: 'The panels make a singular system; the planform folds back on itself.' }
  // Unit freestream (cos α, 0, sin α): γ = cos α · γc + sin α · γs.
  const gammaC = new Float64Array(P)
  const gammaS = new Float64Array(P)
  for (let r = 0; r < P; r++) {
    gammaC[r] = -nrm[3 * r]
    gammaS[r] = -nrm[3 * r + 2]
  }
  luSolve(P, matrix, pivot, gammaC)
  luSolve(P, matrix, pivot, gammaS)

  // CL = (4/S)·Σγ·l_y = a·cos α + b·sin α = R·sin(α − α₀).
  let a = 0
  let b = 0
  for (let p = 0; p < P; p++) {
    const ly = B[3 * p + 1] - A[3 * p + 1]
    a += gammaC[p] * ly
    b += gammaS[p] * ly
  }
  a *= 4 / reference.areaM2
  b *= 4 / reference.areaM2
  const slope = Math.hypot(a, b)
  const zeroLiftRad = slope > 0 ? Math.atan2(-a, b) : 0
  let alphaRad
  if (flight.alphaDeg !== undefined) {
    alphaRad = flight.alphaDeg * RAD
  } else {
    const target = /** @type {number} */ (flight.liftCoefficient)
    if (target === 0) alphaRad = zeroLiftRad
    else if (!(slope > 0) || Math.abs(target) > slope * Math.sin(80 * RAD)) {
      return { ok: false, reason: `This wing cannot reach a lift coefficient of ${target} below 80° of incidence, even with the flow attached.` }
    } else alphaRad = zeroLiftRad + Math.asin(target / slope)
  }
  const cosA = Math.cos(alphaRad)
  const sinA = Math.sin(alphaRad)
  const V = flight.airspeedMPerS
  const rho = flight.densityKgPerM3 ?? SEA_LEVEL_DENSITY_KG_PER_M3
  const rhoV2 = rho * V * V
  const q = rhoV2 / 2

  // Per strip: circulation, lift and force, all for a unit freestream, then scaled.
  const gamma = new Float64Array(P)
  for (let p = 0; p < P; p++) gamma[p] = cosA * gammaC[p] + sinA * gammaS[p]
  /** @type {SpanDistribution} */
  const span = {
    edgeYM,
    edgeZM,
    yM: [],
    widthM: [],
    chordM: [],
    circulationM2PerS: [],
    liftPerSpanNPerM: [],
    sectionLiftCoefficient: [],
    forceYN: [],
    forceUpN: [],
    loadPointYM: [],
    loadPointZM: [],
  }
  const stripGamma = new Float64Array(N)
  let liftUnit = 0
  let maxCl = 0
  for (let j = 0; j < N; j++) {
    let g = 0
    let lift = 0
    let side = 0
    let zSum = 0
    for (let i = 0; i < M; i++) {
      const p = j * M + i
      const lx = B[3 * p] - A[3 * p]
      const ly = B[3 * p + 1] - A[3 * p + 1]
      const lz = B[3 * p + 2] - A[3 * p + 2]
      g += gamma[p]
      // V̂ × l = (−sin α·l_y, sin α·l_x − cos α·l_z, cos α·l_y); its part square to V̂ in the
      // plane of symmetry is l_y.
      lift += gamma[p] * ly
      side += gamma[p] * (sinA * lx - cosA * lz)
      zSum += (A[3 * p + 2] + B[3 * p + 2]) / 2
    }
    stripGamma[j] = g
    liftUnit += lift
    const width = edgeYM[j + 1] - edgeYM[j]
    const yMid = (edgeYM[j] + edgeYM[j + 1]) / 2
    const chord = stationAt(planform, yMid).chordM
    const cl = chord > 0 && width > 0 ? lift / (0.5 * chord * width) : 0
    maxCl = Math.max(maxCl, Math.abs(cl))
    span.yM.push(yMid)
    span.widthM.push(width)
    span.chordM.push(chord)
    span.circulationM2PerS.push(V * g + 0)
    span.liftPerSpanNPerM.push(width > 0 ? (rhoV2 * lift) / width + 0 : 0)
    span.sectionLiftCoefficient.push(cl + 0)
    span.forceYN.push(rhoV2 * side + 0)
    span.forceUpN.push(rhoV2 * lift + 0)
    span.loadPointYM.push(yMid)
    span.loadPointZM.push(zSum / M)
  }

  // Induced drag in the Trefftz plane. With the root on the plane of symmetry the strips' edges
  // are evenly spaced in Glauert's angle, and a sine series fitted to them gives the drag exactly
  // for an elliptic load; a wing with a gap at its root falls back to the discrete vortices.
  const teY = new Float64Array(N + 1)
  const teZ = new Float64Array(N + 1)
  for (let k = 0; k <= N; k++) {
    teY[k] = gy[k * G + M]
    teZ[k] = gz[k * G + M]
  }
  const inducedUnit =
    yRoot === 0
      ? glauertInducedDrag(edgeYM, stripGamma, reference)
      : discreteInducedDrag(teY, teZ, stripGamma, cutoff2) * (2 / reference.areaM2)

  const liftCoefficient = (4 * liftUnit) / reference.areaM2 + 0
  const inducedDragCoefficient = Math.max(0, inducedUnit) + 0
  const liftN = rhoV2 * 2 * liftUnit + 0
  const inducedDragN = q * reference.areaM2 * inducedDragCoefficient + 0
  const cd0 = flight.profileDragCoefficient
  const alphaDeg = alphaRad / RAD + 0
  const notes = [
    'Inviscid, attached flow (a vortex-lattice method): no stall and no separation, so lift keeps rising with angle; a real wing stops short of it.',
    'Thin wing: only each section’s mean line is modelled, not its thickness.',
    cd0 === undefined
      ? 'No profile drag: give profileDragCoefficient from a section table to add it.'
      : `Profile drag is the coefficient given (${cd0}), applied to the whole area, not computed.`,
  ]
  if (maxCl > STALL_SECTION_CL || Math.abs(alphaDeg) > STALL_ALPHA_DEG) {
    notes.push(
      `A section works at cl ${Math.round(maxCl * 100) / 100} at ${Math.round(alphaDeg * 10) / 10}° (past about ${STALL_SECTION_CL}, or ${STALL_ALPHA_DEG}°, for a model-size airfoil): a real wing has likely stalled there, which this result does not show.`,
    )
  }
  return {
    ok: true,
    result: {
      alphaDeg,
      liftCoefficient,
      liftCurveSlopePerRad: slope,
      zeroLiftAlphaDeg: zeroLiftRad / RAD + 0,
      liftN,
      halfWingLiftN: liftN / 2,
      inducedDragN,
      inducedDragCoefficient,
      spanEfficiency:
        liftCoefficient !== 0 && inducedDragCoefficient > 0
          ? (liftCoefficient * liftCoefficient) / (Math.PI * reference.aspectRatio * inducedDragCoefficient)
          : null,
      profileDragN: cd0 === undefined ? null : q * reference.areaM2 * cd0,
      dynamicPressurePa: q,
      densityKgPerM3: rho,
      airspeedMPerS: V,
      referenceAreaM2: reference.areaM2,
      spanM: reference.spanM,
      aspectRatio: reference.aspectRatio,
      meanChordM: reference.meanChordM,
      unknowns: P,
      maxSectionLiftCoefficient: maxCl,
      span,
      notes,
    },
  }
}
