// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createVoxelGrid } from '../mesh/grid.js'
import { DEFAULT_CONVECTION_W_PER_M2K, solveThermal, solveThermalBlock, thermalSolutionTransferables } from './solveThermal.js'

/** A box of nx × ny × nz cells of side h, from a predicate on (i, j, k). */
function gridOf(/** @type {[number, number, number]} */ dims, h = 1, solid = (/** @type {number} */ _i, /** @type {number} */ _j, /** @type {number} */ _k) => true) {
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let i = 0; i < dims[0]; i++) {
    occupancy[i + dims[0] * (j + dims[1] * k)] = solid(i, j, k) ? 1 : 0
  }
  return createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: h, dims, occupancy })
}

/** The nodes of a grid on the lattice plane `axis` = `index` (`'last'`: the far side). */
function surfaceNodesOnFace(/** @type {import('../mesh/grid.js').VoxelGrid} */ grid, /** @type {'minusX' | 'plusX' | 'plusZ'} */ face) {
  const [nx, ny, nz] = grid.dims
  const axis = face.endsWith('X') ? 0 : 2
  const index = face.startsWith('minus') ? 0 : [nx, ny, nz][axis]
  const found = []
  for (let n = 0; n < grid.nodeCount; n++) {
    const point = grid.latticeOfNode[n]
    const ijk = [point % (nx + 1), Math.floor(point / (nx + 1)) % (ny + 1), Math.floor(point / ((nx + 1) * (ny + 1)))]
    if (ijk[axis] === index) found.push(n)
  }
  return Int32Array.from(found)
}

const K = 0.2 // W/(m·K), a printed plastic's order

/** @param {Awaited<ReturnType<typeof solveThermalBlock>>} s */
function ok(s) {
  if (!s.ok) throw new Error(s.reason)
  return s
}

describe('a bar between two temperatures', () => {
  it('is linear in x at every node, within 1e-6 °C, with the heat flow k·A·ΔT / L', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [20, 4, 4],
        cellSizeMm: 1,
        material: { conductivityWPerMK: K },
        fixed: [
          { face: 'minusX', temperatureC: 80 },
          { face: 'plusX', temperatureC: 20 },
        ],
        tolerance: 1e-12,
      }),
    )
    const { grid, result } = solution
    let worst = 0
    for (let n = 0; n < grid.nodeCount; n++) {
      const x = (grid.latticeOfNode[n] % 21)
      worst = Math.max(worst, Math.abs(result.temperatureC[n] - (80 - 3 * x)))
    }
    expect(worst).toBeLessThan(1e-6)
    // Q = k A ΔT / L = 0.2 W/mK × 16e-6 m² × 60 K / 0.02 m = 0.0096 W
    expect(result.heat.conductedIntoFixedW).toBeCloseTo(0, 9) // net: out at one end, in at the other
    expect(result.heat.balanceErrorW).toBeCloseTo(0, 9)
    expect(result.peak.max.valueC).toBeCloseTo(80, 6)
    expect(result.peak.min.valueC).toBeCloseTo(20, 6)
    expect(result.faces.minusX.heatIntoFixedW).toBeCloseTo(-0.0096, 6)
    expect(result.faces.plusX.heatIntoFixedW).toBeCloseTo(0.0096, 6)
  })

  it('a heat input at one end with the other held: the rise is P·L / (k·A)', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [20, 4, 4],
        cellSizeMm: 1,
        material: { conductivityWPerMK: K },
        fixed: [{ face: 'minusX', temperatureC: 25 }],
        heatInputs: [{ face: 'plusX', powerW: 0.01 }],
        tolerance: 1e-12,
      }),
    )
    // 0.01 W × 0.02 m / (0.2 × 16e-6 m²) = 62.5 K
    expect(solution.result.faces.plusX.meanTemperatureC).toBeCloseTo(87.5, 6)
    expect(solution.result.heat.inputW).toBeCloseTo(0.01, 12)
    expect(solution.result.faces.minusX.heatIntoFixedW).toBeCloseTo(0.01, 9)
  })
})

describe('a fin against the closed form', () => {
  // A 8 × 10 × 2 mm plate fin, root held at 80 °C, still air at 20 °C, h = 20 W/m²K on every face.
  const h = 20
  const L = 8e-3
  const w = 10e-3
  const t = 2e-3
  const area = w * t
  const perimeter = 2 * (w + t)
  const m = Math.sqrt((h * perimeter) / (K * area))
  const biot = h / (m * K)
  const theta0 = 60

  /** Convecting tip, 1D fin: θ(x) / θ0. */
  const profile = (/** @type {number} */ x) =>
    (Math.cosh(m * (L - x)) + biot * Math.sinh(m * (L - x))) / (Math.cosh(m * L) + biot * Math.sinh(m * L))

  it('the tip, the middle and the heat flow at the root are within 5 %', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [8, 10, 2],
        cellSizeMm: 0.5,
        material: { conductivityWPerMK: K },
        fixed: [{ face: 'minusX', temperatureC: 80 }],
        // Every face but the root, which is held: the 1D fin has no root face to cool.
        convection: ['plusX', 'minusY', 'plusY', 'minusZ', 'plusZ'].map((face) => ({ face: /** @type {any} */ (face), coefficientWPerM2K: h, ambientC: 20 })),
        tolerance: 1e-11,
      }),
    )
    const tip = solution.result.faces.plusX.meanTemperatureC
    expect(Math.abs(tip - 20) / (theta0 * profile(L))).toBeCloseTo(1, 1)
    expect(Math.abs((tip - 20) - theta0 * profile(L)) / (theta0 * profile(L))).toBeLessThan(0.05)
    // The mean over the nodes a quarter of the way along (x = 4 mm, the middle).
    const { grid, result } = solution
    let sum = 0
    let count = 0
    for (let n = 0; n < grid.nodeCount; n++) {
      if (grid.latticeOfNode[n] % 17 === 8) {
        sum += result.temperatureC[n]
        count++
      }
    }
    const middle = sum / count - 20
    expect(Math.abs(middle - theta0 * profile(L / 2)) / (theta0 * profile(L / 2))).toBeLessThan(0.05)
    // Q at the root: √(h P k A) θ0 (sinh mL + Bi cosh mL) / (cosh mL + Bi sinh mL)
    const q = Math.sqrt(h * perimeter * K * area) * theta0 * (Math.sinh(m * L) + biot * Math.cosh(m * L)) / (Math.cosh(m * L) + biot * Math.sinh(m * L))
    // The root supplies what the fin loses to the air (the heat the fixed face takes up is that, negative).
    const root = -solution.result.heat.fixedTemperatureW
    expect(Math.abs(root - q) / q).toBeLessThan(0.05)
    expect(solution.result.heat.convectedW).toBeCloseTo(root, 9)
    expect(solution.result.heat.balanceErrorW).toBeCloseTo(0, 9)
    // Heat leaves by the fin's own surface, and only by that.
    expect(solution.result.heat.convectedW).toBeGreaterThan(0)
  })
})

describe('convection alone', () => {
  it('a cube heated and convecting from its whole surface settles at ambient + P / (h·A)', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [10, 10, 10],
        cellSizeMm: 1,
        material: { conductivityWPerMK: 1000 }, // Biot number 1e-4: the body is isothermal to 0.01 K
        heatInputs: [{ face: 'plusZ', powerW: 0.6 }],
        convection: [{ coefficientWPerM2K: 10, ambientC: 22 }],
        tolerance: 1e-10,
      }),
    )
    // A = 6 × 100 mm² = 6e-4 m²; ΔT = 0.6 / (10 × 6e-4) = 100 K
    expect(solution.result.peak.max.valueC).toBeCloseTo(122, 1)
    expect(solution.result.peak.min.valueC).toBeCloseTo(122, 1)
    expect(solution.result.heat.convectedW).toBeCloseTo(0.6, 9)
    expect(solution.result.heat.fixedTemperatureW).toBe(0)
  })

  it('no heat anywhere: the body sits at ambient', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [4, 4, 4],
        cellSizeMm: 1,
        material: { conductivityWPerMK: K },
        convection: [{ coefficientWPerM2K: 10, ambientC: 23 }],
      }),
    )
    expect(solution.result.peak.max.valueC).toBeCloseTo(23, 6)
    expect(solution.result.peak.min.valueC).toBeCloseTo(23, 6)
  })

  it('takes a stated still-air coefficient when none is given, and says so with a wide warning', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [4, 4, 4],
        cellSizeMm: 1,
        material: { conductivityWPerMK: K },
        heatInputs: [{ face: 'plusZ', powerW: 0.01 }],
        convection: [{ ambientC: 20 }],
      }),
    )
    expect(DEFAULT_CONVECTION_W_PER_M2K).toBe(10)
    // 4 × 4 × 6 = 96 mm² = 9.6e-5 m²: ΔT ≈ 0.01 / (10 × 9.6e-5) = 10.4 K
    expect(solution.result.heat.convectedW).toBeCloseTo(0.01, 9)
    expect(solution.assumptions.join(' ')).toMatch(/10 W\/m²K/)
    expect(solution.warnings.join(' ')).toMatch(/dominates/i)
    expect(solution.warnings.join(' ')).toMatch(/2.*25/)
  })

  it('convection on one face only: faces not named lose no heat', async () => {
    const grid = gridOf([4, 4, 4])
    const top = surfaceNodesOnFace(grid, 'plusZ')
    const solution = await solveThermal({
      grid,
      material: { conductivityWPerMK: 1000 },
      heatInputs: [{ nodes: top, powerW: 0.1 }],
      convection: [{ nodes: top, coefficientWPerM2K: 25, ambientC: 20 }],
    }, { tolerance: 1e-10 })
    if (!solution.ok) throw new Error(solution.reason)
    // top face 16 mm² = 1.6e-5 m²: ΔT = 0.1 / (25 × 1.6e-5) = 250 K
    expect(solution.result.peak.max.valueC).toBeCloseTo(270, 0)
  })
})

describe('the region above the softening temperature', () => {
  it('counts the cells of a PLA bar hotter than its heat-deflection value, with the range', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [20, 2, 2],
        cellSizeMm: 1,
        material: { id: 'pla', conductivityWPerMK: 0.13 },
        fixed: [
          { face: 'minusX', temperatureC: 100 },
          { face: 'plusX', temperatureC: 20 },
        ],
        tolerance: 1e-12,
      }),
    )
    const s = solution.result.softening
    expect(s).not.toBeNull()
    if (s === null) return
    expect(s.temperatureC.value).toBeCloseTo(58.8, 6)
    // The cell mean is 100 − 4 (i + 0.5)... cell i has mean 100 − 4 (i + 0.5): above 58.8 for i = 0 … 9 (the 10th is 58)
    expect(s.cellCount).toBe(4 * 10)
    expect(s.fractionOfBody).toBeCloseTo(0.5, 12)
    expect(s.volumeMm3).toBeCloseTo(40, 9)
    expect(s.cells.length).toBe(solution.grid.elementCount)
    expect(s.cellCountAtLowEnd).toBeGreaterThanOrEqual(s.cellCount)
    expect(s.cellCountAtHighEnd).toBeLessThanOrEqual(s.cellCount)
    expect(s.peakMarginC).toBeCloseTo(58.8 - 100, 6)
  })

  it('a body that stays cool has no cell over and a positive margin', async () => {
    const solution = ok(
      await solveThermalBlock({
        sizeMm: [10, 2, 2],
        cellSizeMm: 1,
        material: { id: 'pla', conductivityWPerMK: 0.13 },
        fixed: [{ face: 'minusX', temperatureC: 30 }, { face: 'plusX', temperatureC: 40 }],
      }),
    )
    expect(solution.result.softening?.cellCount).toBe(0)
    expect(solution.result.softening?.peakMarginC).toBeGreaterThan(0)
  })

  it('takes a softening temperature given directly, and has none without either', async () => {
    const base = { sizeMm: /** @type {[number, number, number]} */ ([10, 2, 2]), cellSizeMm: 1, fixed: [{ face: /** @type {const} */ ('minusX'), temperatureC: 90 }, { face: /** @type {const} */ ('plusX'), temperatureC: 10 }] }
    const given = ok(await solveThermalBlock({ ...base, material: { conductivityWPerMK: 0.2, softeningTemperatureC: 50 } }))
    expect(given.result.softening?.temperatureC.value).toBe(50)
    const none = ok(await solveThermalBlock({ ...base, material: { conductivityWPerMK: 0.2 } }))
    expect(none.result.softening).toBeNull()
    expect(none.notChecked.join(' ')).toMatch(/softening/i)
  })
})

describe('refusals', () => {
  const grid = gridOf([4, 2, 2])
  const left = surfaceNodesOnFace(grid, 'minusX')
  const right = surfaceNodesOnFace(grid, 'plusX')
  const material = { conductivityWPerMK: K }

  it('refuses a body with no fixed temperature and no convection: the temperature level is undefined', async () => {
    const r = await solveThermal({ grid, material, fixedTemperatures: [], heatInputs: [{ nodes: right, powerW: 1 }], convection: [] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/fixed temperature|convection/i)
  })

  it('refuses a separate piece that nothing holds or cools, naming it', async () => {
    const two = gridOf([5, 1, 1], 1, (i) => i !== 2)
    const nodes = surfaceNodesOnFace(two, 'minusX')
    const r = await solveThermal({ grid: two, material, fixedTemperatures: [{ nodes, temperatureC: 20 }], heatInputs: [], convection: [] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/pieces/i)
  })

  it('refuses a zero, negative or missing conductivity', async () => {
    for (const k of [0, -1, Number.NaN, undefined]) {
      const r = await solveThermal({ grid, material: { conductivityWPerMK: /** @type {any} */ (k) }, fixedTemperatures: [{ nodes: left, temperatureC: 20 }] })
      expect(r.ok, String(k)).toBe(false)
      if (!r.ok) expect(r.reason).toMatch(/conductivity/i)
    }
  })

  it('refuses a heat input that lands on no face', async () => {
    const r = await solveThermal({ grid, material, fixedTemperatures: [{ nodes: left, temperatureC: 20 }], heatInputs: [{ nodes: [], powerW: 1, label: 'motor' }] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/motor.*no surface nodes/i)
  })

  it('refuses a node that is not in the grid, a bad power, a bad temperature, a bad coefficient', async () => {
    const fixed = [{ nodes: left, temperatureC: 20 }]
    const cases = [
      { fixedTemperatures: [{ nodes: [grid.nodeCount], temperatureC: 20 }] },
      { fixedTemperatures: fixed, heatInputs: [{ nodes: right, powerW: Number.NaN }] },
      { fixedTemperatures: [{ nodes: left, temperatureC: Number.POSITIVE_INFINITY }] },
      { fixedTemperatures: fixed, convection: [{ coefficientWPerM2K: -3, ambientC: 20 }] },
      { fixedTemperatures: fixed, convection: [{ coefficientWPerM2K: 0, ambientC: 20 }] },
      { fixedTemperatures: fixed, convection: [{ ambientC: Number.NaN }] },
      { fixedTemperatures: fixed, convection: [{ nodes: [], ambientC: 20 }] },
    ]
    for (const c of cases) {
      const r = await solveThermal({ grid, material, ...c })
      expect(r.ok, JSON.stringify(c)).toBe(false)
    }
  })

  it('refuses two different temperatures held on one node, and accepts the same twice', async () => {
    const clash = await solveThermal({ grid, material, fixedTemperatures: [{ nodes: left, temperatureC: 20 }, { nodes: left, temperatureC: 30 }] })
    expect(clash.ok).toBe(false)
    if (!clash.ok) expect(clash.reason).toMatch(/two different temperatures/i)
    const same = await solveThermal({ grid, material, fixedTemperatures: [{ nodes: left, temperatureC: 20 }, { nodes: left, temperatureC: 20 }] })
    expect(same.ok).toBe(true)
  })

  it('refuses an empty grid and an unknown material id', async () => {
    const empty = await solveThermal({ grid: gridOf([2, 2, 2], 1, () => false), material, fixedTemperatures: [] })
    expect(empty.ok).toBe(false)
    const unknown = await solveThermal({ grid, material: { id: 'unobtainium', conductivityWPerMK: K }, fixedTemperatures: [{ nodes: left, temperatureC: 20 }] })
    expect(unknown.ok).toBe(false)
  })

  it('a block refuses a face it does not have and a cell size that does not divide the sides', async () => {
    expect((await solveThermalBlock({ sizeMm: [4, 4, 4], cellSizeMm: 1, material, fixed: [{ face: /** @type {any} */ ('top'), temperatureC: 1 }] })).ok).toBe(false)
    expect((await solveThermalBlock({ sizeMm: [4, 4, 4], cellSizeMm: 3, material, fixed: [] })).ok).toBe(false)
  })
})

describe('a degenerate but legal problem', () => {
  it('a heat input on a held face goes straight to the fixed temperature and changes no temperature', async () => {
    const grid = gridOf([4, 2, 2])
    const left = surfaceNodesOnFace(grid, 'minusX')
    const solution = await solveThermal({
      grid,
      material: { conductivityWPerMK: K },
      fixedTemperatures: [{ nodes: left, temperatureC: 20 }],
      heatInputs: [{ nodes: left, powerW: 5 }],
    })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.result.peak.max.valueC).toBeCloseTo(20, 9)
  })

  it('a heat input with no sink anywhere in a convecting body is fine; with a clamped end too', async () => {
    const grid = gridOf([3, 3, 3])
    const all = surfaceNodesOnFace(grid, 'plusX')
    const solution = await solveThermal({ grid, material: { conductivityWPerMK: K }, heatInputs: [{ nodes: all, powerW: 0.01 }], convection: [{ ambientC: 20 }] })
    expect(solution.ok).toBe(true)
  })
})

describe('progress, cancellation and transfer', () => {
  it('reports progress that never goes backwards and ends at 1', async () => {
    const seen = /** @type {number[]} */ ([])
    const r = await solveThermalBlock(
      { sizeMm: [30, 4, 4], cellSizeMm: 1, material: { conductivityWPerMK: K }, fixed: [{ face: 'minusX', temperatureC: 80 }], convection: [{ ambientC: 20 }] },
      { onProgress: (f) => seen.push(f), sliceMs: 0 },
    )
    expect(r.ok).toBe(true)
    expect(seen.length).toBeGreaterThan(1)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    expect(seen.at(-1)).toBe(1)
  })

  it('an aborted signal resolves cancelled', async () => {
    const controller = new AbortController()
    controller.abort()
    const r = await solveThermalBlock({ sizeMm: [4, 4, 4], cellSizeMm: 1, material: { conductivityWPerMK: K }, convection: [{ ambientC: 20 }] }, { signal: controller.signal })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.cancelled).toBe(true)
  })

  it('lists the field buffers for postMessage, none for a refusal', async () => {
    const s = ok(await solveThermalBlock({ sizeMm: [4, 4, 4], cellSizeMm: 1, material: { id: 'pla', conductivityWPerMK: K }, convection: [{ ambientC: 20 }], heatInputs: [{ face: 'plusZ', powerW: 0.01 }] }))
    const list = thermalSolutionTransferables(s)
    expect(list).toContain(s.result.temperatureC.buffer)
    expect(list).toContain(s.result.cellTemperatureC.buffer)
    expect(thermalSolutionTransferables({ ok: false, reason: 'x' })).toEqual([])
  })
})
