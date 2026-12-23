// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createVoxelGrid, nodePositionMm } from '../mesh/grid.js'
import { elementStresses, layerStress, maxPrincipal, vonMises } from './stress.js'

const E = 3250
const NU = 0.35

/** σ in Voigt order xx, yy, zz, xy, yz, zx. */
const voigt = (/** @type {number[]} */ s) => Float64Array.from(s)

describe('vonMises', () => {
  it('is |σ| in uniaxial stress, √3·τ in pure shear and 0 under hydrostatic pressure', () => {
    expect(vonMises(voigt([12, 0, 0, 0, 0, 0]), 0)).toBeCloseTo(12, 12)
    expect(vonMises(voigt([0, 0, -7, 0, 0, 0]), 0)).toBeCloseTo(7, 12)
    expect(vonMises(voigt([0, 0, 0, 5, 0, 0]), 0)).toBeCloseTo(5 * Math.sqrt(3), 12)
    expect(vonMises(voigt([0, 0, 0, 0, 0, 5]), 0)).toBeCloseTo(5 * Math.sqrt(3), 12)
    expect(vonMises(voigt([-3, -3, -3, 0, 0, 0]), 0)).toBeCloseTo(0, 12)
  })

  it('reads at an offset, six numbers a cell', () => {
    expect(vonMises(voigt([1, 2, 3, 4, 5, 6, 9, 0, 0, 0, 0, 0]), 6)).toBeCloseTo(9, 12)
  })
})

describe('maxPrincipal', () => {
  it('is σ in uniaxial tension, τ in pure shear, −p under hydrostatic pressure, and the largest of a diagonal', () => {
    expect(maxPrincipal(voigt([12, 0, 0, 0, 0, 0]), 0)).toBeCloseTo(12, 12)
    expect(maxPrincipal(voigt([0, 0, 0, 5, 0, 0]), 0)).toBeCloseTo(5, 12)
    expect(maxPrincipal(voigt([-3, -3, -3, 0, 0, 0]), 0)).toBeCloseTo(-3, 12)
    expect(maxPrincipal(voigt([-1, 4, 2, 0, 0, 0]), 0)).toBeCloseTo(4, 12)
    expect(maxPrincipal(voigt([-7, -9, -8, 0, 0, 0]), 0)).toBeCloseTo(-7, 12)
  })

  it('matches the eigenvalues of a full tensor: [[2, 1, 0], [1, 2, 0], [0, 0, 5]] has 1, 3 and 5; rotated shear too', () => {
    expect(maxPrincipal(voigt([2, 2, 5, 1, 0, 0]), 0)).toBeCloseTo(5, 12)
    expect(maxPrincipal(voigt([2, 2, 0, 1, 0, 0]), 0)).toBeCloseTo(3, 12)
    // σ_xx = 10 and τ_zx = 10: (10 ± √(100 + 400)) / 2.
    expect(maxPrincipal(voigt([10, 0, 0, 0, 0, 10]), 0)).toBeCloseTo((10 + Math.sqrt(500)) / 2, 12)
  })
})

describe('layerStress: the stress on the plane of the print layers', () => {
  const out = new Float64Array(2)

  it('is all normal when the stress runs along the build direction, and zero when it lies in the layers', () => {
    layerStress(voigt([0, 0, 20, 0, 0, 0]), 0, [0, 0, 1], out)
    expect(out[0]).toBeCloseTo(20, 12)
    expect(out[1]).toBeCloseTo(0, 12)
    layerStress(voigt([20, 0, 0, 0, 0, 0]), 0, [0, 0, 1], out)
    expect(out[0]).toBeCloseTo(0, 12)
    expect(out[1]).toBeCloseTo(0, 12)
  })

  it('splits a uniaxial stress at 45° to the layers into σ/2 normal and σ/2 shear', () => {
    // σ along (1, 0, 1)/√2: σ_ij = σ·d_i·d_j.
    layerStress(voigt([10, 0, 10, 0, 0, 10]), 0, [0, 0, 1], out)
    expect(out[0]).toBeCloseTo(10, 12)
    expect(out[1]).toBeCloseTo(10, 12)
    // The same stress, as 20 along the diagonal: σ_nn = 20 cos² 45° = 10, τ = 20 sin 45° cos 45° = 10.
  })

  it('reads shear between layers: τ_xz on a part printed with +Z up', () => {
    layerStress(voigt([0, 0, 0, 0, 0, 6]), 0, [0, 0, 1], out)
    expect(out[0]).toBeCloseTo(0, 12)
    expect(out[1]).toBeCloseTo(6, 12)
  })

  it('takes any build direction (any length, either sign)', () => {
    layerStress(voigt([8, 0, 0, 0, 0, 0]), 0, [-3, 0, 0], out)
    expect(out[0]).toBeCloseTo(8, 12)
    layerStress(voigt([0, 8, 0, 0, 0, 0]), 0, [0, 2, 0], out)
    expect(out[0]).toBeCloseTo(8, 12)
  })
})

describe('elementStresses', () => {
  // A 3 × 2 × 2 block of 0.5 mm cells, displaced by a uniform strain: every cell reads D·ε.
  const occupancy = new Uint8Array(12).fill(1)
  const grid = createVoxelGrid({ originMm: [1, 2, 3], cellSizeMm: 0.5, dims: [3, 2, 2], occupancy })
  const g = [[1e-3, 0, 0], [0, -NU * 1e-3, 0], [0, 0, -NU * 1e-3]]
  const u = new Float64Array(grid.nodeCount * 3)
  const p = new Float64Array(3)
  for (let n = 0; n < grid.nodeCount; n++) {
    nodePositionMm(grid, n, p)
    for (let r = 0; r < 3; r++) u[3 * n + r] = g[r][0] * p[0] + g[r][1] * p[1] + g[r][2] * p[2]
  }

  it('recovers a uniaxial stress E·ε exactly in every cell, with its von Mises and layer readings', () => {
    const s = elementStresses(grid, u, { modulusMpa: E, poissonRatio: NU }, [1, 0, 0])
    expect(s.stressMpa.length).toBe(grid.elementCount * 6)
    for (let e = 0; e < grid.elementCount; e++) {
      expect(s.stressMpa[6 * e]).toBeCloseTo(E * 1e-3, 9)
      for (let c = 1; c < 6; c++) expect(Math.abs(s.stressMpa[6 * e + c])).toBeLessThan(1e-9)
      expect(s.vonMisesMpa[e]).toBeCloseTo(E * 1e-3, 9)
      expect(s.maxPrincipalMpa[e]).toBeCloseTo(E * 1e-3, 9)
      // Printed standing along x, so this pull is straight across the layers.
      expect(s.layerNormalMpa[e]).toBeCloseTo(E * 1e-3, 9)
      expect(s.layerShearMpa[e]).toBeCloseTo(0, 9)
    }
  })

  it('returns plain typed arrays, each over a buffer of its own (so a worker can transfer them)', () => {
    const s = elementStresses(grid, u, { modulusMpa: E, poissonRatio: NU }, [0, 0, 1])
    const fields = [s.stressMpa, s.vonMisesMpa, s.maxPrincipalMpa, s.layerNormalMpa, s.layerShearMpa]
    expect(new Set(fields.map((a) => a.buffer)).size).toBe(5)
    for (const a of fields) {
      expect(a).toBeInstanceOf(Float64Array)
      expect(a.byteLength).toBe(a.buffer.byteLength)
    }
  })

  it('reads zero everywhere from zero displacement', () => {
    const s = elementStresses(grid, new Float64Array(grid.nodeCount * 3), { modulusMpa: E, poissonRatio: NU }, [0, 0, 1])
    expect(s.vonMisesMpa.every((v) => v === 0)).toBe(true)
  })
})
