// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { assembleOperator } from '../fem/assemble.js'
import { hex8Stiffness } from '../fem/hex8.js'
import { solvePcg } from '../linalg/pcg.js'
import { createVoxelGrid } from '../mesh/grid.js'
import { createDensityFilter } from './filters.js'
import { solveScaled } from './innerSolve.js'
import { createObjective } from './objective.js'
import { optimiseTopology } from './simp.js'

/** The iterations of every solve, in order. */
const iterations = vi.hoisted(() => /** @type {number[]} */ ([]))
vi.mock('../linalg/pcg.js', async (original) => {
  const real = /** @type {typeof import('../linalg/pcg.js')} */ (await original())
  return {
    ...real,
    /** @param {Parameters<typeof real.solvePcg>} args */
    solvePcg: async (...args) => {
      const solved = await real.solvePcg(...args)
      iterations.push(solved.iterations)
      return solved
    },
  }
})
beforeEach(() => { iterations.length = 0 })

const DIMS = /** @type {[number, number, number]} */ ([20, 6, 10])
const P = 3
const VOID = 1e-9

/**
 * A block held at x = 0 and pushed down on its far end.
 *
 * @param {(i: number, j: number, k: number) => number} density
 */
function blockOf(density) {
  const [nx, ny, nz] = DIMS
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: DIMS, occupancy: new Uint8Array(nx * ny * nz).fill(1) })
  const held = new Uint8Array(grid.nodeCount * 3)
  /** @type {number[]} */
  const near = []
  /** @type {number[]} */
  const far = []
  for (let n = 0; n < grid.nodeCount; n++) {
    const x = grid.latticeOfNode[n] % (nx + 1)
    if (x === 0) {
      near.push(n)
      held.fill(1, 3 * n, 3 * n + 3)
    } else if (x === nx) far.push(n)
  }
  const ke = hex8Stiffness(1, 3250, 0.35, {})
  const scale = new Float64Array(grid.elementCount)
  const operator = assembleOperator(grid, ke, held, scale)
  const objective = createObjective({ grid, ke, operator, scale, passive: new Uint8Array(grid.elementCount), filter: createDensityFilter(grid, 1.5), overhang: null, minStiffness: VOID })
  objective.physical(Float64Array.from(grid.elementCell, (cell) => density(cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / (nx * ny)))))
  objective.setScale(P)
  const b = new Float64Array(operator.size)
  for (const n of far) b[operator.equationOf[3 * n + 2]] = -1
  return { grid, ke, scale, operator, objective, b, near, far }
}

/** An I-beam's flanges and a one-cell web, with full crumbs adrift in what is empty. */
const beam = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) =>
  i < 2 || i > 17 || k < 2 || k > 7 || j === 3 ? 1 : i % 5 === 0 && j === 0 && k === 5 ? 1 : 0

describe('solveScaled', () => {
  it('gives the compliance and the gradient of the Jacobi solve, in a quarter of its iterations or fewer', async () => {
    const block = blockOf(beam)
    const jacobi = await solvePcg(block.operator, block.b, { tolerance: 1e-6 })
    const fast = await solveScaled(block, block.b, { tolerance: 1e-6 })
    expect(jacobi.converged && fast.converged).toBe(true)
    expect(fast.iterations).toBeLessThan(jacobi.iterations / 4)
    const wanted = await block.objective.evaluate(jacobi.x, P)
    const gradient = Float64Array.from(block.objective.dc)
    const got = await block.objective.evaluate(fast.x, P)
    expect(Number(got) / Number(wanted)).toBeCloseTo(1, 7)
    const largest = Math.max(...gradient.map(Math.abs))
    for (let e = 0; e < gradient.length; e++) expect(Math.abs(block.objective.dc[e] - gradient[e]) / largest).toBeLessThan(1e-5)
  })

  it('starts from the displacement it is given: the answer costs nothing the second time', async () => {
    const block = blockOf(beam)
    const first = await solveScaled(block, block.b, { tolerance: 1e-6 })
    const again = await solveScaled(block, block.b, { tolerance: 1.1e-6, x0: first.x })
    expect(again.converged).toBe(true)
    expect(again.iterations).toBe(0)
  })

  it('falls back to Jacobi when multigrid cannot be set up', async () => {
    const block = blockOf(beam)
    const jacobi = await solvePcg(block.operator, block.b, { tolerance: 1e-6 })
    const solved = await solveScaled(block, block.b, { tolerance: 1e-6 }, async () => ({ ok: false, reason: 'too-large' }))
    expect(solved.converged).toBe(true)
    expect(solved.iterations).toBe(jacobi.iterations)
  })

  it.each([
    ['gets nowhere', (/** @type {Float64Array} */ r, /** @type {Float64Array} */ z) => { for (let i = 0; i < r.length; i++) z[i] = (1 + (i % 97) * 50) * r[i] }],
    ['is not positive', (/** @type {Float64Array} */ r, /** @type {Float64Array} */ z) => { for (let i = 0; i < r.length; i++) z[i] = -r[i] }],
    ['gives no number', (/** @type {Float64Array} */ _r, /** @type {Float64Array} */ z) => { z.fill(Number.NaN) }],
  ])('falls back to Jacobi when multigrid %s', async (_what, precondition) => {
    const block = blockOf(beam)
    const jacobi = await solvePcg(block.operator, block.b, { tolerance: 1e-6 })
    const solved = await solveScaled(block, block.b, { tolerance: 1e-6 }, async () => ({ ok: true, bytes: 0, precondition }))
    expect(solved.converged).toBe(true)
    let dot = 0
    let plain = 0
    for (let i = 0; i < block.b.length; i++) {
      dot += block.b[i] * solved.x[i]
      plain += block.b[i] * jacobi.x[i]
    }
    expect(dot / plain).toBeCloseTo(1, 7)
  })

  it('answers cancelled, whether the set-up or the solve hears it', async () => {
    const block = blockOf(beam)
    const controller = new AbortController()
    controller.abort()
    expect((await solveScaled(block, block.b, { tolerance: 1e-6, signal: controller.signal })).reason).toBe('cancelled')
    const during = await solveScaled(block, block.b, { tolerance: 1e-6 }, async () => ({ ok: false, reason: 'cancelled' }))
    expect(during).toMatchObject({ converged: false, reason: 'cancelled' })
  })
})

describe('optimiseTopology solves its steps by multigrid (TODO/perf-014)', () => {
  it('no step of a mesh layout takes 60 iterations, where Jacobi takes hundreds', async () => {
    const { grid, near, far } = blockOf(() => 1)
    const steps = 12
    const outcome = await optimiseTopology(
      { grid, material: { modulusMpa: 3250, poissonRatio: 0.35 }, volumeFraction: 0.4, loads: [{ nodes: far, forceN: [0, 0, -1] }], supports: [{ nodes: near }] },
      { maxIterations: steps, extract: false },
    )
    expect(outcome.ok).toBe(true)
    // The first is the full block's, the last the printed cells'.
    const inner = iterations.slice(1, 1 + steps)
    expect(inner).toHaveLength(steps)
    expect(Math.max(...inner)).toBeLessThan(60)
  })
})
