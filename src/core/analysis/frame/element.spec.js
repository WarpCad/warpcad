// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { globalStiffness, localStiffness, memberAxes, memberSection, toLocal } from './element.js'

/**
 * The beam element of the frame solver (`TODO/FIND-core-138`): its local axes, its section, and
 * its 12 × 12 Euler–Bernoulli stiffness, against the textbook matrix (Przemieniecki, Theory of
 * Matrix Structural Analysis, 1968, eq. 5.115; McGuire, Gallagher & Ziemian, Matrix Structural
 * Analysis, 2nd ed., 2000, §4.4). Units N, mm, MPa.
 */

/** @param {Float64Array} k @param {number} i @param {number} j */
const at = (k, i, j) => k[i * 12 + j]

/** @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** @param {Float64Array} k @param {number[]} u */
const times = (k, u) => Array.from({ length: 12 }, (_, i) => u.reduce((sum, uj, j) => sum + at(k, i, j) * uj, 0))

const BEAM = {
  kind: /** @type {const} */ ('beam'),
  lengthMm: 250,
  modulusMPa: 3300,
  shearModulusMPa: 1222.2,
  areaMm2: 200,
  secondMomentYMm4: 6666.7,
  secondMomentZMm4: 1666.7,
  torsionConstantMm4: 4577.6,
}

describe('memberAxes', () => {
  it('a member along X has local axes X, Y, Z and its length', () => {
    const a = memberAxes([0, 0, 0], [200, 0, 0])
    if (!a.ok) throw new Error(a.reason)
    expect(a.lengthMm).toBeCloseTo(200, 12)
    expect(a.axes[0]).toEqual([1, 0, 0])
    expect(a.axes[1][1]).toBeCloseTo(1, 12)
    expect(a.axes[2][2]).toBeCloseTo(1, 12)
  })

  it('a skew member has orthonormal, right-handed axes with x along the member', () => {
    const a = memberAxes([10, -20, 5], [130, 70, 95])
    if (!a.ok) throw new Error(a.reason)
    const [x, y, z] = a.axes
    expect(a.lengthMm).toBeCloseTo(Math.hypot(120, 90, 90), 9)
    expect(x[0]).toBeCloseTo(120 / a.lengthMm, 12)
    for (const v of a.axes) expect(dot(v, v)).toBeCloseTo(1, 12)
    expect(dot(x, y)).toBeCloseTo(0, 12)
    expect(dot(y, z)).toBeCloseTo(0, 12)
    expect(dot(x, z)).toBeCloseTo(0, 12)
    // x × y = z
    expect(x[1] * y[2] - x[2] * y[1]).toBeCloseTo(z[0], 12)
    expect(x[2] * y[0] - x[0] * y[2]).toBeCloseTo(z[1], 12)
    expect(x[0] * y[1] - x[1] * y[0]).toBeCloseTo(z[2], 12)
  })

  it('a vertical member, where the default up (Z) runs along it, takes local z along global X', () => {
    const a = memberAxes([0, 0, 0], [0, 0, 300])
    if (!a.ok) throw new Error(a.reason)
    expect(a.axes[0][2]).toBeCloseTo(1, 12)
    expect(a.axes[2][0]).toBeCloseTo(1, 12)
    expect(dot(a.axes[1], a.axes[1])).toBeCloseTo(1, 12)
  })

  it('an orientation vector sets the local x–z plane', () => {
    const a = memberAxes([0, 0, 0], [200, 0, 0], [0, 1, 0])
    if (!a.ok) throw new Error(a.reason)
    expect(a.axes[2][1]).toBeCloseTo(1, 12)
  })

  it('degenerate: a zero-length member and an orientation along the member are refused', () => {
    const zero = memberAxes([5, 5, 5], [5, 5, 5])
    expect(zero.ok).toBe(false)
    if (!zero.ok) expect(zero.reason).toMatch(/zero length/i)
    const along = memberAxes([0, 0, 0], [200, 0, 0], [3, 0, 0])
    expect(along.ok).toBe(false)
    if (!along.ok) expect(along.reason).toMatch(/orientation/i)
  })
})

describe('memberSection', () => {
  it('a solid round: A = π·d²/4, I = π·d⁴/64 about both axes, J = π·d⁴/32', () => {
    const s = memberSection({ shape: 'circle', diameterMm: 20 })
    if (!s.ok) throw new Error(s.reason)
    expect(s.areaMm2).toBeCloseTo((Math.PI * 400) / 4, 9)
    expect(s.secondMomentYMm4).toBeCloseTo((Math.PI * 160000) / 64, 9)
    expect(s.secondMomentZMm4).toBeCloseTo((Math.PI * 160000) / 64, 9)
    expect(s.torsionConstantMm4).toBeCloseTo((Math.PI * 160000) / 32, 9)
  })

  it('a rectangle: depth along local z, so I_y = b·h³/12 and I_z = h·b³/12', () => {
    const s = memberSection({ shape: 'rectangle', widthMm: 10, depthMm: 20 })
    if (!s.ok) throw new Error(s.reason)
    expect(s.areaMm2).toBeCloseTo(200, 12)
    expect(s.secondMomentYMm4).toBeCloseTo((10 * 20 ** 3) / 12, 9)
    expect(s.secondMomentZMm4).toBeCloseTo((20 * 10 ** 3) / 12, 9)
  })

  it('a rectangle’s torsion constant J = β·a·b³ within 0.5 % of the tabulated β (Timoshenko & Goodier, Theory of Elasticity, 3rd ed., table 10)', () => {
    // a/b = 1: β = 0.141; a/b = 2: β = 0.229; a/b = 4: β = 0.281
    for (const [a, b, beta] of [
      [10, 10, 0.141],
      [20, 10, 0.229],
      [40, 10, 0.281],
    ]) {
      const s = memberSection({ shape: 'rectangle', widthMm: b, depthMm: a })
      if (!s.ok) throw new Error(s.reason)
      const expected = beta * a * b ** 3
      expect(Math.abs(/** @type {number} */ (s.torsionConstantMm4) - expected) / expected).toBeLessThan(0.005)
      // and the same whichever side is the depth
      const turned = memberSection({ shape: 'rectangle', widthMm: a, depthMm: b })
      if (!turned.ok) throw new Error(turned.reason)
      expect(turned.torsionConstantMm4).toBeCloseTo(/** @type {number} */ (s.torsionConstantMm4), 9)
    }
  })

  it('explicit properties pass through', () => {
    const s = memberSection({ areaMm2: 50, secondMomentYMm4: 300, secondMomentZMm4: 200, torsionConstantMm4: 400 })
    expect(s).toEqual({ ok: true, areaMm2: 50, secondMomentYMm4: 300, secondMomentZMm4: 200, torsionConstantMm4: 400 })
    const areaOnly = memberSection({ areaMm2: 50 })
    expect(areaOnly).toEqual({ ok: true, areaMm2: 50, secondMomentYMm4: null, secondMomentZMm4: null, torsionConstantMm4: null })
  })

  it('degenerate: a zero area, a zero diameter, an unknown shape and no section are refused', () => {
    for (const bad of [{ areaMm2: 0 }, { shape: 'circle', diameterMm: 0 }, { shape: 'hexagon', sideMm: 3 }, undefined, { areaMm2: 10, secondMomentYMm4: -1 }]) {
      const s = memberSection(/** @type {any} */ (bad))
      expect(s.ok, JSON.stringify(bad)).toBe(false)
    }
    const s = memberSection({ areaMm2: 0 })
    if (!s.ok) expect(s.reason).toMatch(/area/i)
  })
})

describe('localStiffness', () => {
  const k = localStiffness(BEAM)
  const { lengthMm: L, modulusMPa: E, areaMm2: A, secondMomentYMm4: Iy, secondMomentZMm4: Iz } = BEAM

  it('is symmetric', () => {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) expect(at(k, i, j)).toBeCloseTo(at(k, j, i), 9)
  })

  it('has the textbook terms: EA/L, GJ/L, 12EI/L³, 6EI/L², 4EI/L and 2EI/L, with the signs of the x–z plane flipped', () => {
    expect(at(k, 0, 0)).toBeCloseTo((E * A) / L, 9)
    expect(at(k, 0, 6)).toBeCloseTo((-E * A) / L, 9)
    expect(at(k, 3, 3)).toBeCloseTo((BEAM.shearModulusMPa * BEAM.torsionConstantMm4) / L, 9)
    // bending in the local x–y plane (about z, I_z): uy1, rz1, uy2, rz2 = 1, 5, 7, 11
    expect(at(k, 1, 1)).toBeCloseTo((12 * E * Iz) / L ** 3, 9)
    expect(at(k, 1, 5)).toBeCloseTo((6 * E * Iz) / L ** 2, 9)
    expect(at(k, 5, 5)).toBeCloseTo((4 * E * Iz) / L, 9)
    expect(at(k, 5, 11)).toBeCloseTo((2 * E * Iz) / L, 9)
    expect(at(k, 1, 7)).toBeCloseTo((-12 * E * Iz) / L ** 3, 9)
    // bending in the local x–z plane (about y, I_y): uz1, ry1, uz2, ry2 = 2, 4, 8, 10
    expect(at(k, 2, 2)).toBeCloseTo((12 * E * Iy) / L ** 3, 9)
    expect(at(k, 2, 4)).toBeCloseTo((-6 * E * Iy) / L ** 2, 9)
    expect(at(k, 4, 4)).toBeCloseTo((4 * E * Iy) / L, 9)
    expect(at(k, 4, 10)).toBeCloseTo((2 * E * Iy) / L, 9)
    expect(at(k, 2, 10)).toBeCloseTo((-6 * E * Iy) / L ** 2, 9)
    // no coupling between axial, torsion and the two bending planes
    expect(at(k, 0, 1)).toBe(0)
    expect(at(k, 1, 2)).toBe(0)
    expect(at(k, 3, 4)).toBe(0)
  })

  it('a rigid-body translation and a rigid-body rotation produce no forces', () => {
    for (const u of [
      [1, 2, 3, 0, 0, 0, 1, 2, 3, 0, 0, 0],
      // a small rotation θ about local z: uy2 = θ·L, rz1 = rz2 = θ
      [0, 0, 0, 0, 0, 1e-3, 0, 1e-3 * L, 0, 0, 0, 1e-3],
      // about local y: uz2 = −θ·L, ry1 = ry2 = θ
      [0, 0, 0, 0, 1e-3, 0, 0, 0, -1e-3 * L, 0, 1e-3, 0],
      // about local x: a twist with no shear
      [0, 0, 0, 1e-3, 0, 0, 0, 0, 0, 1e-3, 0, 0],
    ]) {
      for (const f of times(k, u)) expect(f).toBeCloseTo(0, 6)
    }
  })

  it('a truss member carries only axial force', () => {
    const t = localStiffness({ kind: 'truss', lengthMm: L, modulusMPa: E, areaMm2: A })
    expect(at(t, 0, 0)).toBeCloseTo((E * A) / L, 9)
    expect(at(t, 6, 0)).toBeCloseTo((-E * A) / L, 9)
    let others = 0
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if (!((i === 0 || i === 6) && (j === 0 || j === 6))) others += Math.abs(at(t, i, j))
    expect(others).toBe(0)
  })
})

describe('globalStiffness and toLocal', () => {
  it('a member along Y puts its axial stiffness on global y', () => {
    const a = memberAxes([0, 0, 0], [0, 250, 0])
    if (!a.ok) throw new Error(a.reason)
    const K = globalStiffness(localStiffness(BEAM), a.axes)
    expect(at(K, 1, 1)).toBeCloseTo((BEAM.modulusMPa * BEAM.areaMm2) / BEAM.lengthMm, 9)
    expect(at(K, 0, 0)).toBeCloseTo((12 * BEAM.modulusMPa * BEAM.secondMomentZMm4) / BEAM.lengthMm ** 3, 9)
  })

  it('a skew member’s global stiffness is symmetric and gives no force for a rigid translation', () => {
    const a = memberAxes([0, 0, 0], [100, 150, 175])
    if (!a.ok) throw new Error(a.reason)
    const K = globalStiffness(localStiffness({ ...BEAM, lengthMm: a.lengthMm }), a.axes)
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) expect(at(K, i, j)).toBeCloseTo(at(K, j, i), 6)
    for (const f of times(K, [1, -2, 0.5, 0, 0, 0, 1, -2, 0.5, 0, 0, 0])) expect(f).toBeCloseTo(0, 6)
  })

  it('toLocal turns global end displacements into the member’s axes', () => {
    const a = memberAxes([0, 0, 0], [0, 0, 100])
    if (!a.ok) throw new Error(a.reason)
    const u = toLocal(a.axes, [0, 0, 2, 0, 0, 0, 0, 0, 3, 0, 0, 0])
    expect(u[0]).toBeCloseTo(2, 12)
    expect(u[6]).toBeCloseTo(3, 12)
    expect(u[1]).toBeCloseTo(0, 12)
  })
})
