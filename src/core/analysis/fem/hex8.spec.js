// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { hex8Stiffness as benchStiffness } from '../../../../bench/analysis-solve.mjs'
import { centroidStrainMatrix, hex8Stiffness, isotropicElasticity } from './hex8.js'

const E = 3250
const NU = 0.35

/** Node a = ix + 2·iy + 4·iz of a cube of side h centred on the origin: its position. */
function corner(/** @type {number} */ a, /** @type {number} */ h) {
  return [((a & 1) - 0.5) * h, (((a >> 1) & 1) - 0.5) * h, (((a >> 2) & 1) - 0.5) * h]
}

/** 24 nodal values of a displacement field u(x, y, z) at the corners of a cube of side h. */
function nodal(/** @type {(p: number[]) => number[]} */ field, /** @type {number} */ h) {
  const u = new Float64Array(24)
  for (let a = 0; a < 8; a++) {
    const v = field(corner(a, h))
    u[3 * a] = v[0]; u[3 * a + 1] = v[1]; u[3 * a + 2] = v[2]
  }
  return u
}

/** uᵀ·K·u / 2. */
function energy(/** @type {Float64Array} */ k, /** @type {Float64Array} */ u) {
  let s = 0
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) s += u[i] * k[i * 24 + j] * u[j]
  return s / 2
}

describe('isotropicElasticity', () => {
  it('gives σ = D·ε with Lamé constants, Voigt order xx, yy, zz, xy, yz, zx (engineering shear)', () => {
    const d = isotropicElasticity(E, NU)
    const lambda = (E * NU) / ((1 + NU) * (1 - 2 * NU))
    const mu = E / (2 * (1 + NU))
    expect(d[0]).toBeCloseTo(lambda + 2 * mu, 9)
    expect(d[1]).toBeCloseTo(lambda, 9)
    expect(d[3 * 6 + 3]).toBeCloseTo(mu, 9)
    expect(d[5 * 6 + 5]).toBeCloseTo(mu, 9)
    expect(d[0 * 6 + 3]).toBe(0)
  })

  it('refuses a modulus that is not positive and a Poisson ratio outside (−1, 0.5)', () => {
    expect(() => isotropicElasticity(0, 0.3)).toThrow(RangeError)
    expect(() => isotropicElasticity(E, 0.5)).toThrow(RangeError)
    expect(() => isotropicElasticity(E, -1)).toThrow(RangeError)
    expect(() => isotropicElasticity(Number.NaN, 0.3)).toThrow(RangeError)
  })
})

for (const formulation of /** @type {const} */ (['full', 'incompatible'])) {
  describe(`hex8Stiffness, ${formulation}`, () => {
    const h = 0.7
    const k = hex8Stiffness(h, E, NU, { formulation })

    it('is 24 × 24 and symmetric', () => {
      expect(k.length).toBe(576)
      let max = 0
      for (let i = 0; i < 576; i++) max = Math.max(max, Math.abs(k[i]))
      for (let i = 0; i < 24; i++) for (let j = 0; j < i; j++) {
        expect(Math.abs(k[i * 24 + j] - k[j * 24 + i])).toBeLessThan(1e-12 * max)
      }
    })

    it('has a positive diagonal and stores nothing for the six rigid-body motions', () => {
      for (let i = 0; i < 24; i++) expect(k[i * 25]).toBeGreaterThan(0)
      const motions = [
        (/** @type {number[]} */ p) => [1, 0, 0],
        () => [0, 1, 0],
        () => [0, 0, 1],
        (/** @type {number[]} */ p) => [0, -p[2], p[1]],
        (/** @type {number[]} */ p) => [p[2], 0, -p[0]],
        (/** @type {number[]} */ p) => [-p[1], p[0], 0],
      ]
      const scale = k[0]
      for (const motion of motions) {
        const u = nodal(motion, h)
        for (let i = 0; i < 24; i++) {
          let s = 0
          for (let j = 0; j < 24; j++) s += k[i * 24 + j] * u[j]
          expect(Math.abs(s)).toBeLessThan(1e-10 * scale)
        }
      }
    })

    it('passes the patch test on one cell: a uniform strain stores exactly ½·εᵀ·D·ε·V', () => {
      const d = isotropicElasticity(E, NU)
      // A general linear field: every strain component non-zero.
      const g = [[1e-3, 2e-4, -3e-4], [5e-4, -7e-4, 1e-4], [-2e-4, 6e-4, 4e-4]]
      const u = nodal((p) => [0, 1, 2].map((r) => g[r][0] * p[0] + g[r][1] * p[1] + g[r][2] * p[2]), h)
      const eps = [g[0][0], g[1][1], g[2][2], g[0][1] + g[1][0], g[1][2] + g[2][1], g[2][0] + g[0][2]]
      let w = 0
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) w += eps[i] * d[i * 6 + j] * eps[j]
      w *= h ** 3 / 2
      expect(energy(k, u)).toBeCloseTo(w, 12)
      expect(Math.abs(energy(k, u) - w) / w).toBeLessThan(1e-12)
    })
  })
}

describe('the two formulations', () => {
  it('full integration matches the verified element of bench/analysis-solve.mjs entry for entry', () => {
    const ours = hex8Stiffness(1.3, E, NU, { formulation: 'full' })
    const theirs = benchStiffness(1.3, E, NU)
    for (let i = 0; i < 576; i++) expect(ours[i]).toBeCloseTo(theirs[i], 8)
  })

  it('incompatible modes store the exact energy of pure bending; full integration locks (stores more)', () => {
    // Pure bending about y: u = κ·x·z at the nodes, the exact field's nodal values (the quadratic
    // parts of w vanish at the corners up to a rigid motion and the ν terms, which the modes carry).
    const h = 2
    const kappa = 1e-3
    const exact = (E * kappa ** 2 * h ** 5) / 24
    const u = nodal((p) => [kappa * p[0] * p[2], -NU * kappa * p[1] * p[2], -(kappa / 2) * (p[0] ** 2 + NU * (p[2] ** 2 - p[1] ** 2))], h)
    const incompatible = energy(hex8Stiffness(h, E, NU), u)
    const full = energy(hex8Stiffness(h, E, NU, { formulation: 'full' }), u)
    expect(Math.abs(incompatible - exact) / exact).toBeLessThan(1e-10)
    expect(full / exact).toBeGreaterThan(1.3)
  })

  it('defaults to incompatible modes', () => {
    const a = hex8Stiffness(1, E, NU)
    const b = hex8Stiffness(1, E, NU, { formulation: 'incompatible' })
    expect(Array.from(a)).toEqual(Array.from(b))
  })

  it('refuses a cell size that is not positive and an unknown formulation', () => {
    expect(() => hex8Stiffness(0, E, NU)).toThrow(RangeError)
    expect(() => hex8Stiffness(-1, E, NU)).toThrow(RangeError)
    // @ts-expect-error an unknown formulation
    expect(() => hex8Stiffness(1, E, NU, { formulation: 'reduced' })).toThrow(RangeError)
  })
})

describe('centroidStrainMatrix', () => {
  it('reads the strain of a linear field exactly at the centre (6 × 24, engineering shear)', () => {
    const h = 0.5
    const b = centroidStrainMatrix(h)
    expect(b.length).toBe(144)
    const g = [[1e-3, 2e-4, -3e-4], [5e-4, -7e-4, 1e-4], [-2e-4, 6e-4, 4e-4]]
    const u = nodal((p) => [0, 1, 2].map((r) => 7 + g[r][0] * p[0] + g[r][1] * p[1] + g[r][2] * p[2]), h)
    const expected = [g[0][0], g[1][1], g[2][2], g[0][1] + g[1][0], g[1][2] + g[2][1], g[2][0] + g[0][2]]
    for (let r = 0; r < 6; r++) {
      let s = 0
      for (let c = 0; c < 24; c++) s += b[r * 24 + c] * u[c]
      expect(s).toBeCloseTo(expected[r], 14)
    }
  })
})
