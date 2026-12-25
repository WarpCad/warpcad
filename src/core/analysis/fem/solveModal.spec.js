// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'

import { cantileverFirstFrequencyWithTipMass } from '../formulas/vibration.js'
import { createVoxelGrid } from '../mesh/grid.js'
import { assembleOperator } from './assemble.js'
import { hex8Stiffness } from './hex8.js'
import { lumpedMassTonnes } from './mass.js'
import { solveModal, solveModalBlock } from './solveModal.js'

// Each solve runs tens of conjugate-gradient solves: seconds under a loaded full run.
vi.setConfig({ testTimeout: 120_000 })

const E = 3250 // MPa, PLA in the layer plane (core-136)
const NU = 0.35
const RHO = 1.24e-9 // t/mm³, PLA 1.24 g/cm³
const MATERIAL = { modulusMpa: E, poissonRatio: NU, densityTonnePerMm3: RHO }

/** β₁L of a clamped–free beam, and of a free–free beam (Blevins, table 8-1). */
const CLAMPED_FREE_BETA_L = 1.875104069
const FREE_FREE_BETA_L = 4.730040745

/** f = (βL)² / (2π)·√(E·I / (ρ·A·L⁴)), Hz, for a beam of rectangular section b × d. */
function eulerBernoulliHz(/** @type {number} */ betaL, /** @type {{ lengthMm: number, widthMm: number, depthMm: number, modulusMpa: number, densityTonnePerMm3: number }} */ beam) {
  const { lengthMm: L, widthMm: b, depthMm: d, modulusMpa, densityTonnePerMm3 } = beam
  const I = (b * d ** 3) / 12
  return ((betaL ** 2) / (2 * Math.PI)) * Math.sqrt((modulusMpa * I) / (densityTonnePerMm3 * b * d * L ** 4))
}

/** A grid of an nx × ny × nz box of cells of side h. */
function gridOf(/** @type {[number, number, number]} */ dims, h = 1) {
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2]).fill(1)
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

/** φᵢᵀ·M·φⱼ over nodes, M the nodal mass (the same on each axis). */
function massInner(/** @type {Float64Array} */ a, /** @type {Float64Array} */ b, /** @type {Float64Array} */ nodeMass) {
  let s = 0
  for (let n = 0; n < nodeMass.length; n++) s += nodeMass[n] * (a[3 * n] * b[3 * n] + a[3 * n + 1] * b[3 * n + 1] + a[3 * n + 2] * b[3 * n + 2])
  return s
}

/** The mean of one axis of a shape over a set of nodes. */
function meanOf(/** @type {Float64Array} */ shape, /** @type {ArrayLike<number>} */ nodes, /** @type {0 | 1 | 2} */ axis) {
  let s = 0
  for (let i = 0; i < nodes.length; i++) s += shape[3 * nodes[i] + axis]
  return s / nodes.length
}

describe('a cantilever against Euler–Bernoulli theory', () => {
  // 100 mm long, 10 × 10 mm, clamped at x = 0, in cells of 2.5 mm (4 through the depth).
  const beam = { lengthMm: 100, widthMm: 10, depthMm: 10, ...MATERIAL }
  const solved = solveModalBlock({
    sizeMm: [100, 10, 10],
    cellSizeMm: 2.5,
    material: MATERIAL,
    supports: [{ face: 'minusX' }],
    modeCount: 3,
  })

  it('the first frequency is within 5 % of 0.5596·√(E·I / (ρ·A·L⁴))', async () => {
    const solution = await solved
    if (!solution.ok) throw new Error(solution.reason)
    const expected = eulerBernoulliHz(CLAMPED_FREE_BETA_L, beam)
    expect(expected).toBeCloseTo(261.5237, 3)
    const f1 = solution.result.modes[0].frequencyHz
    expect(Math.abs(f1 - expected) / expected, `f₁ = ${f1} Hz against ${expected} Hz`).toBeLessThan(0.05)
    expect(solution.result.rigidBodyModes).toEqual([])
    expect(solution.result.converged).toBe(true)
  })

  it('a square bar bends at one frequency in both planes: the first two are equal, and between them they move the tip in y and in z', async () => {
    const solution = await solved
    if (!solution.ok) throw new Error(solution.reason)
    const [m1, m2, m3] = solution.result.modes
    expect(Math.abs(m2.frequencyHz - m1.frequencyHz) / m1.frequencyHz).toBeLessThan(1e-6)
    // The third (second bending, about 6.27 × the first, or torsion) is well apart.
    expect(m3.frequencyHz / m1.frequencyHz).toBeGreaterThan(3)
    const tip = solution.result.faces.plusX.nodes
    const a = [meanOf(m1.shape, tip, 1), meanOf(m1.shape, tip, 2)]
    const b = [meanOf(m2.shape, tip, 1), meanOf(m2.shape, tip, 2)]
    // |sin| of the angle between the two tip motions: the pair spans the y–z plane.
    const sine = Math.abs(a[0] * b[1] - a[1] * b[0]) / (Math.hypot(...a) * Math.hypot(...b))
    expect(sine).toBeGreaterThan(0.99)
  })

  it('the mode shapes are mass-orthogonal, peak at 1, and the frequencies ascend', async () => {
    const solution = await solved
    if (!solution.ok) throw new Error(solution.reason)
    const nodeMass = lumpedMassTonnes(solution.grid, RHO)
    const { modes } = solution.result
    for (let i = 0; i < modes.length; i++) {
      const peak = Math.max(...Array.from({ length: solution.grid.nodeCount }, (_, n) => Math.hypot(modes[i].shape[3 * n], modes[i].shape[3 * n + 1], modes[i].shape[3 * n + 2])))
      expect(peak).toBeCloseTo(1, 12)
      expect(modes[i].modalMassTonnes).toBeCloseTo(massInner(modes[i].shape, modes[i].shape, nodeMass), 18)
      if (i > 0) expect(modes[i].frequencyHz).toBeGreaterThanOrEqual(modes[i - 1].frequencyHz)
      expect(modes[i].angularFrequencyRadPerS).toBeCloseTo(2 * Math.PI * modes[i].frequencyHz, 6)
      for (let j = 0; j < i; j++) {
        const cross = massInner(modes[i].shape, modes[j].shape, nodeMass) / Math.sqrt(modes[i].modalMassTonnes * modes[j].modalMassTonnes)
        expect(Math.abs(cross)).toBeLessThan(1e-6)
      }
    }
    // The clamped face does not move.
    for (const n of solution.result.faces.minusX.nodes) for (let d = 0; d < 3; d++) expect(Math.abs(modes[0].shape[3 * n + d])).toBe(0)
  })
})

/** The docs' L-bracket (40 × 20 × 4 mm arm, 4 × 20 × 34 mm plate, one body) in cells of side h, held at −X. */
function bracketProblem(/** @type {number} */ h) {
  /** @type {[number, number, number]} */
  const dims = [40 / h, 20 / h, 34 / h]
  const [nx, ny, nz] = dims
  const thick = 4 / h
  const occupancy = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (k < thick || i < thick) occupancy[i + nx * (j + ny * k)] = 1
  }
  const grid = createVoxelGrid({ originMm: [-20, -10, 0], cellSizeMm: h, dims, occupancy })
  return { grid, material: MATERIAL, supports: [{ nodes: nodesOnPlane(grid, 0, 0) }], modeCount: 6 }
}

describe('a thin bracket (TODO/perf-011): the stiffness is factored once and reused', () => {
  // Bounds on work, not on time: Jacobi's conjugate gradient takes hundreds of iterations a solve here.
  it('a subspace step costs a few iterations a solve, not hundreds', async () => {
    const solution = await solveModal(bracketProblem(1), { maxSteps: 1 })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.elementCount).toBe(5600)
    const { iterations, solves } = solution.result
    expect(solves).toBe(12)
    expect(iterations / solves, `${iterations} iterations in ${solves} solves`).toBeLessThanOrEqual(5)
  })

  it('it settles in a bounded number of steps, on the frequencies conjugate gradient alone gives', async () => {
    const problem = bracketProblem(2)
    const direct = await solveModal(problem)
    const iterative = await solveModal(problem, { maxFactorBytes: 0 })
    if (!direct.ok) throw new Error(direct.reason)
    if (!iterative.ok) throw new Error(iterative.reason)
    expect(direct.result.converged).toBe(true)
    expect(direct.result.steps).toBeLessThanOrEqual(40)
    expect(direct.result.iterations / direct.result.solves).toBeLessThanOrEqual(5)
    expect(iterative.result.iterations / iterative.result.solves).toBeGreaterThan(20)
    direct.result.modes.forEach((mode, i) => expect(mode.frequencyHz / iterative.result.modes[i].frequencyHz).toBeCloseTo(1, 7))
    expect(direct.method).toMatch(/factor/i)
    expect(iterative.method).not.toMatch(/factor/i)
  })

  it('a thin-walled box open at both ends (TODO/perf-012): the factored frequencies are those of the fallback when the factor does not fit', async () => {
    // 30 × 20 × 16 mm, walls one 2 mm cell thick. Half the size of perf-012's part, whose Jacobi fallback alone
    // took over 100 s under load (testing-078); factorStiffness.spec.js checks that part's factor still fits.
    /** @type {[number, number, number]} */
    const dims = [15, 10, 8]
    const [nx, ny, nz] = dims
    const occupancy = new Uint8Array(nx * ny * nz)
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (i === 0 || i === nx - 1 || j === 0 || j === ny - 1) occupancy[i + nx * (j + ny * k)] = 1
    }
    const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 2, dims, occupancy })
    const problem = { grid, material: MATERIAL, supports: [{ nodes: nodesOnPlane(grid, 0, 0) }], modeCount: 6 }
    const direct = await solveModal(problem)
    const fallback = await solveModal(problem, { maxFactorBytes: 100_000 })
    if (!direct.ok) throw new Error(direct.reason)
    if (!fallback.ok) throw new Error(fallback.reason)
    expect(direct.method).toMatch(/factor/i)
    expect(fallback.method).not.toMatch(/factor/i)
    expect(direct.result.converged).toBe(true)
    expect(fallback.result.converged).toBe(true)
    expect(direct.result.iterations / direct.result.solves).toBeLessThanOrEqual(5)
    expect(direct.result.modes.length).toBe(6)
    direct.result.modes.forEach((mode, i) => expect(mode.frequencyHz / fallback.result.modes[i].frequencyHz).toBeCloseTo(1, 7))
  })

  it('a slender rod settles too, though rounding keeps its solves above the 1e-10 conjugate gradient aims for', async () => {
    // 300 × 4 × 4 mm, a square bar: its frequencies come in pairs.
    const beam = { lengthMm: 300, widthMm: 4, depthMm: 4, ...MATERIAL }
    const solution = await solveModalBlock({ sizeMm: [300, 4, 4], cellSizeMm: 1, material: MATERIAL, supports: [{ face: 'minusX' }], modeCount: 4 })
    if (!solution.ok) throw new Error(solution.reason)
    const { modes, converged, steps, iterations, solves } = solution.result
    expect(converged).toBe(true)
    expect(steps).toBeLessThanOrEqual(40)
    expect(iterations / solves).toBeLessThanOrEqual(5)
    expect(modes[0].frequencyHz / eulerBernoulliHz(CLAMPED_FREE_BETA_L, beam)).toBeCloseTo(1, 1)
    expect(modes[1].frequencyHz / modes[0].frequencyHz).toBeCloseTo(1, 6)
    expect(modes[3].frequencyHz / modes[2].frequencyHz).toBeCloseTo(1, 6)
  })

  it('a factored solve that cannot reach its tolerance is refused, never reported as settled', async () => {
    const grid = gridOf([4, 1, 1], 1)
    const solution = await solveModal({ grid, material: MATERIAL, supports: [{ nodes: nodesOnPlane(grid, 0, 0) }], modeCount: 1 }, { tolerance: 1e-20 })
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.reason).toMatch(/did not converge in 20 iterations/)
  })

  it('a cancel while the stiffness is being factored is heard', async () => {
    const controller = new AbortController()
    /** @type {string[]} */
    const phases = []
    const solution = await solveModal(bracketProblem(1), {
      signal: controller.signal,
      sliceMs: 1,
      onProgress: (_, detail) => {
        phases.push(detail.phase)
        if (detail.phase === 'factor') controller.abort()
      },
    })
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.cancelled).toBe(true)
    expect(phases).toContain('factor')
    expect(phases).not.toContain('iterate')
  })
})

describe('a cantilever with a tip mass against core-137’s formula', () => {
  it('the drone arm (110 × 12 × 8 mm PETG) with a 30 g motor on its tip face: within 2 % of Rayleigh’s 41.95 Hz', async () => {
    const material = { modulusMpa: 2000, poissonRatio: NU, densityTonnePerMm3: 1.27e-9 }
    const solution = await solveModalBlock({
      sizeMm: [110, 12, 8],
      cellSizeMm: 2,
      material,
      supports: [{ face: 'minusX' }],
      pointMasses: [{ face: 'plusX', massG: 30 }],
      modeCount: 1,
    })
    if (!solution.ok) throw new Error(solution.reason)
    const formula = cantileverFirstFrequencyWithTipMass({
      modulusMPa: 2000,
      secondMomentMm4: (12 * 8 ** 3) / 12,
      lengthMm: 110,
      beamMassG: 110 * 12 * 8 * 1.27e-3,
      tipMassG: 30,
    })
    if (!formula.ok) throw new Error(formula.reason)
    const expected = formula.result.frequencyHz
    expect(expected).toBeCloseTo(41.95, 2)
    const f1 = solution.result.modes[0].frequencyHz
    expect(Math.abs(f1 - expected) / expected, `f₁ = ${f1} Hz against ${expected} Hz`).toBeLessThan(0.02)
    // It bends through the 8 mm depth (z), the softer way.
    const tip = solution.result.faces.plusX.nodes
    const shape = solution.result.modes[0].shape
    expect(Math.abs(meanOf(shape, tip, 2))).toBeGreaterThan(10 * Math.abs(meanOf(shape, tip, 1)))
    // The body's mass and the motor's, in grams.
    expect(solution.massG).toBeCloseTo(110 * 12 * 8 * 1.27e-3 + 30, 9)
  })
})

describe('a free–free bar: rigid-body modes reported as zero and kept apart', () => {
  const beam = { lengthMm: 100, widthMm: 10, depthMm: 10, ...MATERIAL }
  const solved = solveModalBlock({ sizeMm: [100, 10, 10], cellSizeMm: 2.5, material: MATERIAL, supports: [], modeCount: 2 })

  it('no supports is answered, not refused: six rigid-body modes at exactly 0 Hz, one for each motion', async () => {
    const solution = await solved
    if (!solution.ok) throw new Error(solution.reason)
    const rigid = solution.result.rigidBodyModes
    expect(rigid.length).toBe(6)
    for (const mode of rigid) expect(mode.frequencyHz).toBe(0)
    expect(rigid.map((m) => m.motion).sort()).toEqual(
      ['slide along x', 'slide along y', 'slide along z', 'turn about x', 'turn about y', 'turn about z'].sort(),
    )
    expect(solution.notes.join(' ')).toMatch(/rigid/i)
  })

  it('the first elastic mode is within 5 % of the free–free beam’s (βL = 4.7300), and the requested count is of elastic modes', async () => {
    const solution = await solved
    if (!solution.ok) throw new Error(solution.reason)
    const expected = eulerBernoulliHz(FREE_FREE_BETA_L, beam)
    expect(expected).toBeCloseTo(1664.141, 2)
    expect(solution.result.modes.length).toBe(2)
    const f1 = solution.result.modes[0].frequencyHz
    expect(Math.abs(f1 - expected) / expected, `f₁ = ${f1} Hz against ${expected} Hz`).toBeLessThan(0.05)
  })

  it('each elastic mode is mass-orthogonal to every rigid motion: it carries no net momentum', async () => {
    const solution = await solved
    if (!solution.ok) throw new Error(solution.reason)
    const nodeMass = lumpedMassTonnes(solution.grid, RHO)
    for (const mode of solution.result.modes) {
      for (const rigid of solution.result.rigidBodyModes) {
        const cross = massInner(mode.shape, rigid.shape, nodeMass) / Math.sqrt(mode.modalMassTonnes * massInner(rigid.shape, rigid.shape, nodeMass))
        expect(Math.abs(cross)).toBeLessThan(1e-6)
      }
    }
  })
})

describe('supports that leave some motions free', () => {
  it('a block on rollers on its base (z held only) keeps three motions: slide along x and y, turn about z', async () => {
    const grid = gridOf([4, 2, 2], 1)
    const solution = await solveModal({ grid, material: MATERIAL, supports: [{ nodes: nodesOnPlane(grid, 2, 0), fix: ['z'] }], modeCount: 2 })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.result.rigidBodyModes.map((m) => m.motion).sort()).toEqual(['slide along x', 'slide along y', 'turn about z'])
    for (const mode of solution.result.modes) expect(mode.frequencyHz).toBeGreaterThan(0)
  })
})

describe('more modes asked than the model has', () => {
  it('one cell clamped on its base has 12 unknowns: asked for 20, it gives all 12, says so, and their eigenvalues sum to the trace of M⁻¹·K', async () => {
    const h = 2
    const grid = gridOf([1, 1, 1], h)
    const base = nodesOnPlane(grid, 2, 0)
    const solution = await solveModal({ grid, material: MATERIAL, supports: [{ nodes: base }], modeCount: 20 })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.unknowns).toBe(12)
    expect(solution.result.modes.length).toBe(12)
    expect(solution.result.requested).toBe(20)
    expect(solution.notes.join(' ')).toMatch(/20/)
    expect(solution.notes.join(' ')).toMatch(/12/)
    // In the full space the Ritz values are the exact eigenvalues, whose sum is tr(M⁻¹·K).
    const held = new Uint8Array(grid.nodeCount * 3)
    for (const n of base) held.fill(1, 3 * n, 3 * n + 3)
    const operator = assembleOperator(grid, hex8Stiffness(h, E, NU), held)
    const diagonal = operator.diagonal()
    const nodeMass = (RHO * h ** 3) / 8
    let trace = 0
    for (let i = 0; i < diagonal.length; i++) trace += diagonal[i] / nodeMass
    let sum = 0
    for (const mode of solution.result.modes) sum += mode.angularFrequencyRadPerS ** 2
    expect(sum / trace).toBeCloseTo(1, 8)
  })
})

describe('refusals and units', () => {
  const grid = gridOf([4, 1, 1], 1)
  const clamp = { nodes: nodesOnPlane(grid, 0, 0) }

  it('a point mass that lands on no node is refused, naming it', async () => {
    const solution = await solveModal({ grid, material: MATERIAL, supports: [clamp], pointMasses: [{ nodes: [], massG: 30, label: 'motor' }] })
    expect(solution.ok).toBe(false)
    if (solution.ok) return
    expect(solution.reason).toMatch(/motor/)
    expect(solution.reason).toMatch(/no (surface )?nodes/i)
  })

  it('a point mass on a node outside the grid, or of no positive mass, is refused', async () => {
    const outside = await solveModal({ grid, material: MATERIAL, supports: [clamp], pointMasses: [{ nodes: [grid.nodeCount], massG: 30 }] })
    expect(outside.ok).toBe(false)
    const weightless = await solveModal({ grid, material: MATERIAL, supports: [clamp], pointMasses: [{ nodes: [0], massG: 0 }] })
    expect(weightless.ok).toBe(false)
    if (!weightless.ok) expect(weightless.reason).toMatch(/g\b|grams/)
  })

  it('a body held at every node has nothing free to vibrate: refused', async () => {
    const all = Int32Array.from({ length: grid.nodeCount }, (_, n) => n)
    const solution = await solveModal({ grid, material: MATERIAL, supports: [{ nodes: all }] })
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.reason).toMatch(/nothing.*free|no .*free/i)
  })

  it('a material with no density (and no table id) is refused, naming the unit', async () => {
    const solution = await solveModal({ grid, material: { modulusMpa: E, poissonRatio: NU }, supports: [clamp] })
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.reason).toMatch(/t\/mm³|tonnes per mm³/)
  })

  it('a mode count that is not a whole number from 1 is refused', async () => {
    for (const modeCount of [0, -1, 1.5, Number.NaN]) {
      const solution = await solveModal({ grid, material: MATERIAL, supports: [clamp], modeCount })
      expect(solution.ok, String(modeCount)).toBe(false)
    }
  })

  it('a table material takes its density from core-136’s table, converted g/cm³ → t/mm³', async () => {
    const solution = await solveModal({ grid, material: { id: 'petg' }, supports: [clamp], modeCount: 1 })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.material.densityTonnePerMm3).toBeCloseTo(1.27e-9, 20)
    expect(solution.assumptions.join(' ')).toMatch(/1\.27 g\/cm³/)
  })

  it('frequency goes as 1/√ρ: four times the density halves every frequency', async () => {
    const light = await solveModal({ grid, material: MATERIAL, supports: [clamp], modeCount: 3 })
    const heavy = await solveModal({ grid, material: { ...MATERIAL, densityTonnePerMm3: 4 * RHO }, supports: [clamp], modeCount: 3 })
    if (!light.ok) throw new Error(light.reason)
    if (!heavy.ok) throw new Error(heavy.reason)
    for (let i = 0; i < 3; i++) expect(heavy.result.modes[i].frequencyHz / light.result.modes[i].frequencyHz).toBeCloseTo(0.5, 6)
  })

  it('an aborted signal cancels the solve; progress never runs backwards and ends at 1', async () => {
    const controller = new AbortController()
    controller.abort()
    const cancelled = await solveModal({ grid, material: MATERIAL, supports: [clamp] }, { signal: controller.signal })
    expect(cancelled.ok).toBe(false)
    if (!cancelled.ok) expect(cancelled.cancelled).toBe(true)

    /** @type {number[]} */
    const fractions = []
    const solution = await solveModal({ grid, material: MATERIAL, supports: [clamp], modeCount: 2 }, { onProgress: (f) => fractions.push(f) })
    expect(solution.ok).toBe(true)
    for (let i = 1; i < fractions.length; i++) expect(fractions[i]).toBeGreaterThanOrEqual(fractions[i - 1])
    expect(fractions.at(-1)).toBe(1)
  })
})
