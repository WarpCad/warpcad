// SPDX-License-Identifier: AGPL-3.0-or-later
import jscad from '@jscad/modeling'
import { describe, expect, it, vi } from 'vitest'

import { createVoxelGrid, nodePositionMm } from '../mesh/grid.js'
import { voxelize } from '../mesh/voxelize.js'
import { solveBlock, solveStatic, staticSolutionTransferables } from './solveStatic.js'

// The refinement study and the cancel case each run several solves: seconds under a loaded full run.
vi.setConfig({ testTimeout: 60_000 })

const E = 3250
const NU = 0.35
const MATERIAL = { modulusMpa: E, poissonRatio: NU }

/** A grid of an nx × ny × nz box of cells of side h, from a predicate on (i, j, k). */
function gridOf(/** @type {[number, number, number]} */ dims, h = 1, solid = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => true) {
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let i = 0; i < dims[0]; i++) {
    occupancy[i + dims[0] * (j + dims[1] * k)] = solid(i, j, k) ? 1 : 0
  }
  return createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: h, dims, occupancy })
}

/** The nodes of a grid on the lattice plane `axis` = `index`. */
function nodesOnPlane(/** @type {import('../mesh/grid.js').VoxelGrid} */ grid, /** @type {0 | 1 | 2} */ axis, /** @type {number} */ index) {
  const [nx, ny] = grid.dims
  const px = nx + 1, py = ny + 1
  const found = []
  for (let n = 0; n < grid.nodeCount; n++) {
    const point = grid.latticeOfNode[n]
    const ijk = [point % px, Math.floor(point / px) % py, Math.floor(point / (px * py))]
    if (ijk[axis] === index) found.push(n)
  }
  return Int32Array.from(found)
}

describe('the patch test: a uniform stress is reproduced exactly', () => {
  it('a block on rollers pulled by a uniform traction: σ_xx = p in every cell, u = p·x / E, v = −ν·p·y / E', async () => {
    const p = 2.5
    const solution = await solveBlock({
      sizeMm: [2, 1.5, 1],
      cellSizeMm: 0.5,
      material: MATERIAL,
      supports: [{ face: 'minusX', fix: ['x'] }, { face: 'minusY', fix: ['y'] }, { face: 'minusZ', fix: ['z'] }],
      loads: [{ face: 'plusX', forceN: [p * 1.5 * 1, 0, 0] }],
      tolerance: 1e-12,
    })
    if (!solution.ok) throw new Error(solution.reason)
    const { grid } = solution
    const { stressMpa, displacementMm } = solution.result
    for (let e = 0; e < grid.elementCount; e++) {
      expect(stressMpa[6 * e]).toBeCloseTo(p, 9)
      for (let c = 1; c < 6; c++) expect(Math.abs(stressMpa[6 * e + c])).toBeLessThan(1e-9)
    }
    const at = new Float64Array(3)
    for (let n = 0; n < grid.nodeCount; n++) {
      nodePositionMm(grid, n, at)
      expect(displacementMm[3 * n]).toBeCloseTo((p * at[0]) / E, 12)
      expect(displacementMm[3 * n + 1]).toBeCloseTo((-NU * p * at[1]) / E, 12)
      expect(displacementMm[3 * n + 2]).toBeCloseTo((-NU * p * at[2]) / E, 12)
    }
    // Equilibrium: the supports push back with the load.
    expect(solution.result.reactionN[0]).toBeCloseTo(-p * 1.5, 9)
    expect(solution.result.appliedN[0]).toBeCloseTo(p * 1.5, 12)
  })

  it('one cell on rollers: u = F·L / (E·A) exactly', async () => {
    const solution = await solveBlock({
      sizeMm: [2, 2, 2],
      cellSizeMm: 2,
      material: MATERIAL,
      supports: [{ face: 'minusZ', fix: ['z'] }, { face: 'minusX', fix: ['x'] }, { face: 'minusY', fix: ['y'] }],
      loads: [{ face: 'plusZ', forceN: [0, 0, 40] }],
      tolerance: 1e-12,
    })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.grid.elementCount).toBe(1)
    expect(solution.result.faces.plusZ.meanDisplacementMm.z).toBeCloseTo((40 * 2) / (E * 4), 12)
    expect(solution.result.peak.vonMises.valueMpa).toBeCloseTo(10, 9)
  })
})

describe('a cantilever against Euler–Bernoulli, δ = F·L³ / (3·E·I)', () => {
  const F = 20
  const L = 100
  const exact = (F * L ** 3) / (3 * E * ((10 * 10 ** 3) / 12))

  /** @param {number} h @param {'full' | 'incompatible'} [formulation] */
  async function tip(h, formulation) {
    const solution = await solveBlock({
      sizeMm: [L, 10, 10],
      cellSizeMm: h,
      material: MATERIAL,
      supports: [{ face: 'minusX' }],
      loads: [{ face: 'plusX', forceN: [0, 0, -F] }],
      formulation,
    })
    if (!solution.ok) throw new Error(solution.reason)
    return -solution.result.faces.plusX.meanDisplacementMm.z
  }

  it('converges on refinement: each finer mesh is closer, and the finest of these is within 5 %', async () => {
    const sizes = [5, 2.5, 2, 10 / 6]
    const errors = []
    for (const h of sizes) errors.push(Math.abs((await tip(h)) - exact) / exact)
    for (let i = 1; i < errors.length; i++) expect(errors[i]).toBeLessThanOrEqual(errors[i - 1] + 1e-4)
    expect(errors[errors.length - 1]).toBeLessThan(0.05)
    // Two cells through the depth is already within 5 %: incompatible modes do not lock in bending.
    expect(errors[0]).toBeLessThan(0.05)
  })

  it('full 2 × 2 × 2 integration locks: about 14 % too stiff at two cells through the depth, against about 1 % with incompatible modes', async () => {
    const locked = await tip(5, 'full')
    const enriched = await tip(5)
    expect(locked / exact).toBeLessThan(0.9)
    expect(enriched / exact).toBeGreaterThan(0.98)
  })

  it("voxelize's default cut of this bar is the corpus's default mesh: 140 × 14 × 14 cells of 10/14 mm", () => {
    const body = jscad.primitives.cuboid({ size: [L, 10, 10], center: [L / 2, 5, 5] })
    const cut = voxelize(body)
    if (!cut.ok) throw new Error(cut.reason)
    expect(cut.grid.dims).toEqual([140, 14, 14])
    expect(cut.cellSizeMm).toBeCloseTo(10 / 14, 12)
  })
})

describe('a bar in tension, clamped at one end', () => {
  it('stretches F·L / (E·A) within 1 %', async () => {
    const solution = await solveBlock({
      sizeMm: [100, 10, 10],
      cellSizeMm: 2.5,
      material: MATERIAL,
      supports: [{ face: 'minusX' }],
      loads: [{ face: 'plusX', forceN: [500, 0, 0] }],
    })
    if (!solution.ok) throw new Error(solution.reason)
    const exact = (500 * 100) / (E * 100)
    expect(Math.abs(solution.result.faces.plusX.meanDisplacementMm.x - exact) / exact).toBeLessThan(0.01)
  })
})

describe('the stress across the print layers', () => {
  /** @param {[number, number, number]} buildDirection @param {any} [material] */
  const bend = (buildDirection, material = MATERIAL) =>
    solveBlock({
      sizeMm: [40, 5, 5],
      cellSizeMm: 2.5,
      material,
      supports: [{ face: 'minusX' }],
      loads: [{ face: 'plusX', forceN: [0, 0, -10] }],
      buildDirection,
    })

  it('is the bending stress itself when the arm is printed standing up, and small when printed flat', async () => {
    const standing = await bend([1, 0, 0])
    const flat = await bend([0, 0, 1])
    if (!standing.ok || !flat.ok) throw new Error('refused')
    const peakXX = Math.max(...Array.from({ length: standing.grid.elementCount }, (_, e) => standing.result.stressMpa[6 * e]))
    expect(standing.result.peak.layerNormal.valueMpa).toBeCloseTo(peakXX, 9)
    // Printed flat, only the clamp's hold on the Poisson contraction pulls across the layers (about a fifth).
    expect(flat.result.peak.layerNormal.valueMpa).toBeLessThan(0.25 * standing.result.peak.layerNormal.valueMpa)
    // von Mises does not depend on how it was printed.
    expect(flat.result.peak.vonMises.valueMpa).toBeCloseTo(standing.result.peak.vonMises.valueMpa, 9)
  })

  it("is judged against core-136's across-layer allowable when a table material is named", async () => {
    const solution = await bend([1, 0, 0], { id: 'pla' })
    if (!solution.ok) throw new Error(solution.reason)
    const check = solution.result.layerCheck
    if (check === null) throw new Error('no layer check')
    // PLA: 52.3 MPa in the layer plane × the across-layer factor 0.70.
    expect(check.allowableMpa.value).toBeCloseTo(52.3 * 0.7, 6)
    expect(check.peakMpa).toBeCloseTo(solution.result.peak.layerNormal.valueMpa, 12)
    expect(check.margin).toBeCloseTo(check.allowableMpa.value / check.peakMpa, 12)
    expect(solution.material.modulusMpa).toBe(3250)
    expect(solution.assumptions.join(' ')).toMatch(/Poisson/)
  })

  it('reports where each peak is, at a cell centre in mm', async () => {
    const solution = await bend([1, 0, 0])
    if (!solution.ok) throw new Error(solution.reason)
    const { vonMises } = solution.result.peak
    // Near the root of the arm (within two cells of the clamp), on its top or bottom fibre.
    expect(vonMises.atMm?.[0]).toBeLessThanOrEqual(3.75)
    expect([1.25, 3.75]).toContain(vonMises.atMm?.[2])
    expect(solution.result.peak.displacement.atMm?.[0]).toBeCloseTo(40, 9)
  })
})

describe('what is refused, and what is answered as zero', () => {
  const grid = () => gridOf([4, 2, 2])

  it('refuses a body with no supports: it would move as a rigid body', async () => {
    const g = grid()
    const solution = await solveStatic({ grid: g, material: MATERIAL, supports: [], loads: [{ nodes: nodesOnPlane(g, 0, 4), forceN: [1, 0, 0] }] })
    expect(solution.ok).toBe(false)
    if (solution.ok) return
    expect(solution.reason).toMatch(/not held|no support/i)
    expect(solution.reason).toMatch(/rigid/i)
  })

  it('refuses supports that leave a turn free (one line of pinned nodes) and names it', async () => {
    const g = grid()
    // The edge at x = 0, z = 0: pinned in all three directions, a hinge about y.
    const line = Int32Array.from(Array.from(nodesOnPlane(g, 0, 0)).filter((n) => Math.floor(g.latticeOfNode[n] / (5 * 3)) === 0))
    const solution = await solveStatic({ grid: g, material: MATERIAL, supports: [{ nodes: line }], loads: [{ nodes: nodesOnPlane(g, 0, 4), forceN: [0, 0, -1] }] })
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.reason).toMatch(/turn about y/i)
  })

  it('refuses a load that lands on no nodes, naming it', async () => {
    const g = grid()
    const solution = await solveStatic({
      grid: g,
      material: MATERIAL,
      supports: [{ nodes: nodesOnPlane(g, 0, 0) }],
      loads: [{ nodes: new Int32Array(0), forceN: [0, 0, -1], label: 'hook tip' }],
    })
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.reason).toMatch(/hook tip.*no (surface )?nodes/i)
  })

  it('refuses two islands when one has no support, and says which and where', async () => {
    // Two 2-cell bars with an empty column of cells between them.
    const g = gridOf([5, 1, 1], 1, (i) => i !== 2)
    const solution = await solveStatic({
      grid: g,
      material: MATERIAL,
      supports: [{ nodes: nodesOnPlane(g, 0, 0) }],
      loads: [{ nodes: nodesOnPlane(g, 0, 2), forceN: [0, 0, -1] }],
    })
    expect(solution.ok).toBe(false)
    if (solution.ok) return
    expect(solution.reason).toMatch(/2 pieces|two pieces|island/i)
    expect(solution.reason).toMatch(/2 cells/)
    expect(solution.reason).toMatch(/3\.5|4/)
  })

  it('answers a zero load with zero displacement and zero stress, and says so', async () => {
    const g = grid()
    const solution = await solveStatic({ grid: g, material: MATERIAL, supports: [{ nodes: nodesOnPlane(g, 0, 0) }], loads: [{ nodes: nodesOnPlane(g, 0, 4), forceN: [0, 0, 0] }] })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.result.displacementMm.every((v) => v === 0)).toBe(true)
    expect(solution.result.vonMisesMpa.every((v) => v === 0)).toBe(true)
    expect(solution.result.peak.vonMises).toEqual({ valueMpa: 0, element: -1, atMm: null })
    expect(solution.notes.join(' ')).toMatch(/no load/i)
  })

  it('refuses a material with no modulus and a node number outside the grid', async () => {
    const g = grid()
    const supports = [{ nodes: nodesOnPlane(g, 0, 0) }]
    const loads = [{ nodes: nodesOnPlane(g, 0, 4), forceN: /** @type {[number, number, number]} */ ([0, 0, -1]) }]
    const a = await solveStatic({ grid: g, material: { poissonRatio: 0.3 }, supports, loads })
    expect(a.ok).toBe(false)
    const b = await solveStatic({ grid: g, material: MATERIAL, supports: [{ nodes: Int32Array.from([9999]) }], loads })
    expect(b.ok).toBe(false)
    if (!b.ok) expect(b.reason).toMatch(/9999/)
    const c = await solveStatic({ grid: g, material: { id: 'unobtainium' }, supports, loads })
    expect(c.ok).toBe(false)
    if (!c.ok) expect(c.reason).toMatch(/unobtainium/)
  })
})

describe('progress and cancellation', () => {
  const problem = () => {
    const g = gridOf([40, 4, 4], 1)
    return { grid: g, material: MATERIAL, supports: [{ nodes: nodesOnPlane(g, 0, 0) }], loads: [{ nodes: nodesOnPlane(g, 0, 40), forceN: /** @type {[number, number, number]} */ ([0, 0, -1]) }] }
  }

  it('reports progress that never goes back and ends at 1', async () => {
    /** @type {number[]} */
    const seen = []
    const solution = await solveStatic(problem(), { onProgress: (f) => seen.push(f), sliceMs: 0 })
    expect(solution.ok).toBe(true)
    expect(seen.length).toBeGreaterThan(2)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    expect(seen[seen.length - 1]).toBe(1)
  })

  it('stops when its signal is aborted mid-solve, and says it was cancelled', async () => {
    const controller = new AbortController()
    let calls = 0
    const solution = await solveStatic(problem(), {
      signal: controller.signal,
      sliceMs: 0,
      onProgress: (f, detail) => {
        if (detail.phase === 'solve' && ++calls === 2) controller.abort()
      },
    })
    expect(solution.ok).toBe(false)
    if (!solution.ok) {
      expect(solution.cancelled).toBe(true)
      expect(solution.reason).toMatch(/cancel/i)
    }
  })

  it('does not start when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const solution = await solveStatic(problem(), { signal: controller.signal })
    expect(solution.ok === false && solution.cancelled).toBe(true)
  })
})

describe('the multigrid solve (TODO/perf-013)', () => {
  /** Walls one and two cells thick round square holes, held at one end and pushed down at the other. */
  const walls = () => {
    const g = gridOf([60, 5, 25], 0.5, (i, _j, k) => i < 2 || i > 57 || i % 12 < 2 || k % 12 < 1)
    return { grid: g, material: { id: 'pla' }, supports: [{ nodes: nodesOnPlane(g, 0, 0) }], loads: [{ nodes: nodesOnPlane(g, 0, 60), forceN: /** @type {[number, number, number]} */ ([0, 3, -20]) }] }
  }
  const rollers = () => {
    const g = gridOf([24, 9, 7], 1)
    return {
      grid: g,
      material: MATERIAL,
      supports: [{ nodes: nodesOnPlane(g, 0, 0), fix: /** @type {('x' | 'y' | 'z')[]} */ (['x']) }, { nodes: nodesOnPlane(g, 1, 0), fix: /** @type {('x' | 'y' | 'z')[]} */ (['y']) }, { nodes: nodesOnPlane(g, 2, 0), fix: /** @type {('x' | 'y' | 'z')[]} */ (['z']) }],
      loads: [{ nodes: nodesOnPlane(g, 0, 24), forceN: /** @type {[number, number, number]} */ ([40, 0, 0]) }],
    }
  }
  const sheet = () => {
    const g = gridOf([40, 30, 1], 1)
    return { grid: g, material: MATERIAL, supports: [{ nodes: nodesOnPlane(g, 0, 0) }], loads: [{ nodes: nodesOnPlane(g, 0, 40), forceN: /** @type {[number, number, number]} */ ([0, 0, -0.2]) }] }
  }

  it.each([['thin walls', walls], ['rollers', rollers], ['a sheet one cell thick', sheet]])('%s: the figures are Jacobi’s, in a tenth of the iterations or so', async (_name, problem) => {
    const fast = await solveStatic(problem())
    const plain = await solveStatic(problem(), { preconditioner: 'jacobi' })
    if (!fast.ok || !plain.ok) throw new Error('refused')
    expect(fast.method).toMatch(/multigrid/i)
    expect(plain.method).toMatch(/Jacobi/)
    expect(fast.result.relativeResidual).toBeLessThan(1e-8)
    const { vonMises, displacement } = fast.result.peak
    expect(vonMises.valueMpa / plain.result.peak.vonMises.valueMpa).toBeCloseTo(1, 5)
    expect(displacement.valueMm / plain.result.peak.displacement.valueMm).toBeCloseTo(1, 5)
    let apart = 0
    for (let e = 0; e < fast.elementCount; e++) apart = Math.max(apart, Math.abs(fast.result.vonMisesMpa[e] - plain.result.vonMisesMpa[e]))
    expect(apart / vonMises.valueMpa).toBeLessThan(1e-5)
    expect(fast.result.iterations).toBeLessThan(60)
    expect(fast.result.iterations).toBeLessThan(plain.result.iterations / 3)
  })

  it('goes on with Jacobi when the set-up fails or its solve stops, and says which it was', async () => {
    const plain = await solveStatic(rollers(), { preconditioner: 'jacobi' })
    if (!plain.ok) throw new Error(plain.reason)
    for (const outcome of [
      { ok: false, reason: 'not-positive-definite' },
      { ok: true, bytes: 0, precondition: (/** @type {Float64Array} */ _r, /** @type {Float64Array} */ z) => z.fill(NaN) },
      { ok: true, bytes: 0, precondition: (/** @type {Float64Array} */ r, /** @type {Float64Array} */ z) => z.fill(0).set([r[0]]) },
    ]) {
      vi.resetModules()
      vi.doMock('./multigrid.js', () => ({ createMultigrid: async () => outcome }))
      const { solveStatic: other } = await import('./solveStatic.js')
      const solution = await other(rollers())
      vi.doUnmock('./multigrid.js')
      if (!solution.ok) throw new Error(solution.reason)
      expect(solution.method).toMatch(/Jacobi/)
      expect(solution.result.relativeResidual).toBeLessThan(1e-8)
      expect(solution.result.peak.displacement.valueMm).toBeCloseTo(plain.result.peak.displacement.valueMm, 9)
      // A set-up that failed spent nothing, so the count is Jacobi's own.
      if (!outcome.ok) expect(solution.result.iterations).toBe(plain.result.iterations)
    }
  })

  it('hands over to Jacobi at 300 iterations, counts both, and never reports progress backwards', async () => {
    const plain = await solveStatic(walls(), { preconditioner: 'jacobi' })
    if (!plain.ok) throw new Error(plain.reason)
    let applied = 0
    // Plain conjugate gradient: a sound preconditioner that is nowhere near done at 300 on these walls.
    const precondition = (/** @type {Float64Array} */ r, /** @type {Float64Array} */ z) => {
      applied++
      z.set(r)
    }
    vi.resetModules()
    vi.doMock('./multigrid.js', () => ({ createMultigrid: async () => ({ ok: true, bytes: 0, precondition }) }))
    const { solveStatic: other } = await import('./solveStatic.js')
    /** @type {{ fraction: number, iterations: number | undefined }[]} */
    const seen = []
    const solution = await other(walls(), { sliceMs: 0, onProgress: (fraction, detail) => seen.push({ fraction, iterations: detail.iterations }) })
    vi.doUnmock('./multigrid.js')
    if (!solution.ok) throw new Error(solution.reason)
    // One application to start and one an iteration, short of the last: it ran the whole 300.
    expect(applied).toBeGreaterThanOrEqual(300)
    expect(applied).toBeLessThanOrEqual(301)
    expect(solution.method).toMatch(/Jacobi/)
    expect(solution.result.iterations).toBeGreaterThan(300)
    expect(solution.result.relativeResidual).toBeLessThan(1e-8)
    expect(solution.result.peak.vonMises.valueMpa / plain.result.peak.vonMises.valueMpa).toBeCloseTo(1, 5)
    expect(solution.result.peak.displacement.valueMm / plain.result.peak.displacement.valueMm).toBeCloseTo(1, 5)
    for (let n = 1; n < seen.length; n++) expect(seen[n].fraction).toBeGreaterThanOrEqual(seen[n - 1].fraction)
    expect(seen.at(-1)).toMatchObject({ fraction: 1, iterations: solution.result.iterations })
  })

  it('holds both solves to maxIterations between them, and refuses as before', async () => {
    const solution = await solveStatic(walls(), { maxIterations: 3 })
    expect(solution).toMatchObject({ ok: false })
    expect(!solution.ok && solution.reason).toMatch(/did not converge in 3 iterations/)
  })

  it('hears a cancel while the bigger cells are made', async () => {
    const controller = new AbortController()
    const solution = await solveStatic(walls(), { signal: controller.signal, sliceMs: 0, onProgress: (_f, detail) => detail.phase === 'prepare' && setTimeout(() => controller.abort(), 0) })
    expect(solution).toMatchObject({ ok: false, cancelled: true })
  })
})

describe('the result', () => {
  it('is plain typed arrays a worker can transfer, each over its own buffer', async () => {
    const solution = await solveBlock({ sizeMm: [4, 2, 2], cellSizeMm: 1, material: MATERIAL, supports: [{ face: 'minusX' }], loads: [{ face: 'plusX', forceN: [0, 0, -1] }] })
    if (!solution.ok) throw new Error(solution.reason)
    const buffers = staticSolutionTransferables(solution)
    expect(buffers.length).toBe(6)
    expect(new Set(buffers).size).toBe(6)
    expect(solution.result.displacementMm.length).toBe(solution.grid.nodeCount * 3)
    expect(solution.result.vonMisesMpa.length).toBe(solution.grid.elementCount)
    expect(solution.notChecked.join(' ')).toMatch(/stair/i)
    expect(solution.notChecked.join(' ')).toMatch(/across the layers|orthotropic/i)
  })
})
