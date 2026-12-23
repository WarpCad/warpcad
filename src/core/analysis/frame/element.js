// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One member of the frame solver (`TODO/FIND-core-138`): its local axes, its section, and its
 * 12 × 12 stiffness. Euler–Bernoulli beam theory (shear deformation ignored), with six degrees of
 * freedom a node in the order ux, uy, uz, rx, ry, rz. The matrix is the textbook one
 * (Przemieniecki, Theory of Matrix Structural Analysis, 1968, eq. 5.115; McGuire, Gallagher &
 * Ziemian, Matrix Structural Analysis, 2nd ed., 2000, §4.4).
 *
 * **Local axes.** x runs from the start node to the end node. The orientation vector (global Z by
 * default, global X for a member that runs along Z) lies in the local x–z plane, so on a level
 * member local z is up and local y is sideways. `secondMomentYMm4` resists bending about local y
 * (deflection along local z), `secondMomentZMm4` bending about local z (deflection along local y).
 * A rectangle's depth lies along local z.
 *
 * Units N, mm, MPa; rotations in radians. Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/frame/element
 */

import { circularSection, rectangularSection } from '../formulas/beam.js'

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ ok: false, reason: string }} Refusal */

/**
 * @typedef {object} MemberAxes
 * @property {true} ok
 * @property {number} lengthMm
 * @property {[Vec3, Vec3, Vec3]} axes The local x, y and z axes as unit vectors in global coordinates.
 */

/**
 * The section of one member. A truss bar needs only the area; a beam needs all four.
 *
 * @typedef {object} MemberSection
 * @property {true} ok
 * @property {number} areaMm2
 * @property {number | null} secondMomentYMm4 I about local y, mm⁴.
 * @property {number | null} secondMomentZMm4 I about local z, mm⁴.
 * @property {number | null} torsionConstantMm4 J, mm⁴ (the polar moment only for a round).
 */

/**
 * A section as given: a shape the solver measures, or the properties themselves.
 *
 * @typedef {{ shape: 'circle', diameterMm: number }
 *   | { shape: 'rectangle', widthMm: number, depthMm: number }
 *   | { areaMm2: number, secondMomentYMm4?: number, secondMomentZMm4?: number, torsionConstantMm4?: number }} SectionInput
 */

/**
 * What the element stiffness is built from.
 *
 * @typedef {object} ElementProperties
 * @property {'beam' | 'truss'} kind A truss bar is pin-ended and carries axial force only.
 * @property {number} lengthMm
 * @property {number} modulusMPa E.
 * @property {number} areaMm2
 * @property {number} [shearModulusMPa] G; a beam needs it, for torsion.
 * @property {number} [secondMomentYMm4]
 * @property {number} [secondMomentZMm4]
 * @property {number} [torsionConstantMm4]
 */

/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {Vec3} v @returns {number} */
const norm = (v) => Math.hypot(v[0], v[1], v[2])

/** An orientation vector closer than this (sine of the angle) to the member counts as along it. */
const PARALLEL_SINE = 1e-6

/**
 * The local axes of a member from its two end positions.
 *
 * @param {Readonly<Vec3>} startMm
 * @param {Readonly<Vec3>} endMm
 * @param {Readonly<Vec3>} [orientation] A direction in the local x–z plane; any non-zero length.
 * @returns {MemberAxes | Refusal}
 */
export function memberAxes(startMm, endMm, orientation) {
  /** @type {Vec3} */
  const d = [endMm[0] - startMm[0], endMm[1] - startMm[1], endMm[2] - startMm[2]]
  const lengthMm = norm(d)
  const scale = Math.max(1, norm(/** @type {Vec3} */ ([...startMm])), norm(/** @type {Vec3} */ ([...endMm])))
  if (!(lengthMm > 1e-9 * scale)) return { ok: false, reason: 'The member has zero length: its two ends are at the same point.' }
  /** @type {Vec3} */
  const x = [d[0] / lengthMm, d[1] / lengthMm, d[2] / lengthMm]

  /** @type {Vec3} */
  let ref
  if (orientation !== undefined) {
    ref = [orientation[0], orientation[1], orientation[2]]
    const n = norm(ref)
    if (!(n > 0) || !Number.isFinite(n)) return { ok: false, reason: 'The orientation vector must be three finite numbers, not all zero.' }
    if (norm(cross(x, ref)) / n < PARALLEL_SINE) {
      return { ok: false, reason: 'The orientation vector runs along the member, so it cannot set the member’s local z axis.' }
    }
  } else {
    ref = [0, 0, 1]
    if (norm(cross(x, ref)) < PARALLEL_SINE) ref = [1, 0, 0]
  }
  const along = dot(ref, x)
  /** @type {Vec3} */
  const zRaw = [ref[0] - along * x[0], ref[1] - along * x[1], ref[2] - along * x[2]]
  const zn = norm(zRaw)
  /** @type {Vec3} */
  const z = [zRaw[0] / zn, zRaw[1] / zn, zRaw[2] / zn]
  const y = cross(z, x)
  return { ok: true, lengthMm, axes: [x, y, z] }
}

/**
 * The torsion constant of a solid rectangle, J = a·b³·(16/3 − 3.36·(b/a)·(1 − b⁴/(12·a⁴))) with
 * a and b the half-sides, a ≥ b (Young & Budynas, Roark’s Formulas for Stress and Strain, 7th ed.,
 * table 10.7, case 4; within 0.2 % of the exact series for every aspect ratio).
 *
 * @param {number} sideAMm @param {number} sideBMm
 * @returns {number} mm⁴
 */
function rectangleTorsionConstantMm4(sideAMm, sideBMm) {
  const a = Math.max(sideAMm, sideBMm) / 2
  const b = Math.min(sideAMm, sideBMm) / 2
  return a * b ** 3 * (16 / 3 - 3.36 * (b / a) * (1 - b ** 4 / (12 * a ** 4)))
}

/**
 * @param {unknown} value
 * @param {string} what
 * @returns {string | null}
 */
function notPositiveOrMissing(value, what) {
  if (value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return `${what} must be a finite number greater than zero; got ${value}.`
  return null
}

/**
 * A member's section properties, from a shape or as given.
 *
 * @param {SectionInput | undefined} section
 * @returns {MemberSection | Refusal}
 */
export function memberSection(section) {
  if (!section || typeof section !== 'object') {
    return { ok: false, reason: 'No section was given: give a shape (circle or rectangle) or its area and second moments.' }
  }
  const s = /** @type {Record<string, unknown>} */ (section)
  if (s.shape === 'circle') {
    const c = circularSection({ diameterMm: /** @type {number} */ (s.diameterMm) })
    if (!c.ok) return { ok: false, reason: c.reason }
    return {
      ok: true,
      areaMm2: c.areaMm2,
      secondMomentYMm4: c.secondMomentMm4,
      secondMomentZMm4: c.secondMomentMm4,
      torsionConstantMm4: 2 * c.secondMomentMm4,
    }
  }
  if (s.shape === 'rectangle') {
    const widthMm = /** @type {number} */ (s.widthMm)
    const depthMm = /** @type {number} */ (s.depthMm)
    const r = rectangularSection({ widthMm, depthMm })
    if (!r.ok) return { ok: false, reason: r.reason }
    return {
      ok: true,
      areaMm2: r.areaMm2,
      secondMomentYMm4: r.secondMomentMm4,
      secondMomentZMm4: (depthMm * widthMm ** 3) / 12,
      torsionConstantMm4: rectangleTorsionConstantMm4(widthMm, depthMm),
    }
  }
  if (s.shape !== undefined) {
    return { ok: false, reason: `Unknown section shape "${String(s.shape)}"; use circle or rectangle, or give the properties.` }
  }
  if (typeof s.areaMm2 !== 'number' || !Number.isFinite(s.areaMm2) || s.areaMm2 <= 0) {
    return { ok: false, reason: `The section area must be a finite number greater than zero, in mm²; got ${s.areaMm2}.` }
  }
  for (const [key, what] of /** @type {const} */ ([
    ['secondMomentYMm4', 'The second moment of area about local y (mm⁴)'],
    ['secondMomentZMm4', 'The second moment of area about local z (mm⁴)'],
    ['torsionConstantMm4', 'The torsion constant (mm⁴)'],
  ])) {
    const reason = notPositiveOrMissing(s[key], what)
    if (reason) return { ok: false, reason }
  }
  return {
    ok: true,
    areaMm2: s.areaMm2,
    secondMomentYMm4: /** @type {number | undefined} */ (s.secondMomentYMm4) ?? null,
    secondMomentZMm4: /** @type {number | undefined} */ (s.secondMomentZMm4) ?? null,
    torsionConstantMm4: /** @type {number | undefined} */ (s.torsionConstantMm4) ?? null,
  }
}

/**
 * The 12 × 12 element stiffness in local axes, row-major, N/mm, N and N·mm.
 *
 * @param {ElementProperties} p
 * @returns {Float64Array}
 */
export function localStiffness(p) {
  const k = new Float64Array(144)
  /** @param {number} i @param {number} j @param {number} v */
  const set = (i, j, v) => {
    k[i * 12 + j] = v
    k[j * 12 + i] = v
  }
  const L = p.lengthMm
  const EA = (p.modulusMPa * p.areaMm2) / L
  set(0, 0, EA)
  set(6, 6, EA)
  set(0, 6, -EA)
  if (p.kind === 'truss') return k

  const GJ = (/** @type {number} */ (p.shearModulusMPa) * /** @type {number} */ (p.torsionConstantMm4)) / L
  set(3, 3, GJ)
  set(9, 9, GJ)
  set(3, 9, -GJ)

  // Bending in the local x–y plane, about z: uy1, rz1, uy2, rz2.
  const EIz = p.modulusMPa * /** @type {number} */ (p.secondMomentZMm4)
  set(1, 1, (12 * EIz) / L ** 3)
  set(7, 7, (12 * EIz) / L ** 3)
  set(1, 7, (-12 * EIz) / L ** 3)
  set(1, 5, (6 * EIz) / L ** 2)
  set(1, 11, (6 * EIz) / L ** 2)
  set(5, 7, (-6 * EIz) / L ** 2)
  set(7, 11, (-6 * EIz) / L ** 2)
  set(5, 5, (4 * EIz) / L)
  set(11, 11, (4 * EIz) / L)
  set(5, 11, (2 * EIz) / L)

  // Bending in the local x–z plane, about y: uz1, ry1, uz2, ry2. A positive ry turns +z toward −x
  // at the far end, so the coupling terms change sign.
  const EIy = p.modulusMPa * /** @type {number} */ (p.secondMomentYMm4)
  set(2, 2, (12 * EIy) / L ** 3)
  set(8, 8, (12 * EIy) / L ** 3)
  set(2, 8, (-12 * EIy) / L ** 3)
  set(2, 4, (-6 * EIy) / L ** 2)
  set(2, 10, (-6 * EIy) / L ** 2)
  set(4, 8, (6 * EIy) / L ** 2)
  set(8, 10, (6 * EIy) / L ** 2)
  set(4, 4, (4 * EIy) / L)
  set(10, 10, (4 * EIy) / L)
  set(4, 10, (2 * EIy) / L)
  return k
}

/**
 * The element stiffness in global axes, Tᵀ·k·T, where T applies the rotation (rows the local axes)
 * to each of the four three-component blocks.
 *
 * @param {Float64Array} kLocal From {@link localStiffness}.
 * @param {Readonly<[Vec3, Vec3, Vec3]>} axes From {@link memberAxes}.
 * @returns {Float64Array}
 */
export function globalStiffness(kLocal, axes) {
  const K = new Float64Array(144)
  for (let bi = 0; bi < 4; bi++) {
    for (let bj = 0; bj < 4; bj++) {
      // K_block = Rᵀ · k_block · R, with R[a][c] = axes[a][c]
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0
          for (let a = 0; a < 3; a++) {
            const ra = axes[a][r]
            if (ra === 0) continue
            for (let b = 0; b < 3; b++) sum += ra * kLocal[(bi * 3 + a) * 12 + bj * 3 + b] * axes[b][c]
          }
          K[(bi * 3 + r) * 12 + bj * 3 + c] = sum
        }
      }
    }
  }
  return K
}

/**
 * A member's twelve end displacements (or forces) from global into local axes.
 *
 * @param {Readonly<[Vec3, Vec3, Vec3]>} axes
 * @param {ArrayLike<number>} global Twelve values: ux, uy, uz, rx, ry, rz at the start, then the end.
 * @returns {Float64Array}
 */
export function toLocal(axes, global) {
  const out = new Float64Array(12)
  for (let b = 0; b < 4; b++) {
    const g = [global[b * 3], global[b * 3 + 1], global[b * 3 + 2]]
    for (let a = 0; a < 3; a++) out[b * 3 + a] = dot(axes[a], g)
  }
  return out
}
