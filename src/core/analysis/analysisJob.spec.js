// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { QUICK_POCKETS, pocketsProblem } from './__fixtures__/pocketsProblem.js'
import { createAnalysisRunner } from './analysisJob.js'
import { createVoxelGrid } from './mesh/grid.js'

/** A clamped 60 × 3 × 3 arm with a tip load, slow enough to cancel mid-solve. */
function armProblem(length = 60) {
  const dims = /** @type {[number, number, number]} */ ([length, 3, 3])
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims, occupancy: new Uint8Array(length * 9).fill(1) })
  const px = length + 1
  const root = []
  const tip = []
  for (let n = 0; n < grid.nodeCount; n++) {
    const i = grid.latticeOfNode[n] % px
    if (i === 0) root.push(n)
    if (i === length) tip.push(n)
  }
  return {
    grid,
    material: { modulusMpa: 3250, poissonRatio: 0.35 },
    supports: [{ nodes: Int32Array.from(root) }],
    loads: [{ nodes: Int32Array.from(tip), forceN: /** @type {[number, number, number]} */ ([0, 0, -5]) }],
  }
}

/** A runner whose posts are recorded, with a promise for the next `done` of an id. */
function recorded() {
  /** @type {{ message: any, transfer: Transferable[] }[]} */
  const posts = []
  /** @type {Map<number, (message: any) => void>} */
  const waiting = new Map()
  const runner = createAnalysisRunner((message, transfer = []) => {
    posts.push({ message, transfer })
    if (message.progress !== undefined && message.detail?.phase === 'solve') started.get(message.id)?.()
    if (message.done || message.error !== undefined) waiting.get(message.id)?.(message)
  })
  /** @type {Map<number, () => void>} */
  const started = new Map()
  /** @param {number} id @returns {Promise<any>} */
  const doneOf = (id) => new Promise((resolve) => waiting.set(id, resolve))
  /** @param {number} id @returns {Promise<void>} Resolves at the id's first progress in the solve phase. */
  const solvingOf = (id) => new Promise((resolve) => started.set(id, resolve))
  return { runner, posts, doneOf, solvingOf }
}

describe('createAnalysisRunner (the worker side)', () => {
  it('solves, posting progress and then the solution with its result buffers in the transfer list', async () => {
    const { runner, posts, doneOf } = recorded()
    const done = doneOf(1)
    runner.handle({ id: 1, solve: armProblem(8), options: { sliceMs: 0 } })
    const message = await done
    expect(message.solution.ok).toBe(true)
    const progress = posts.filter((p) => p.message.progress !== undefined)
    expect(progress.length).toBeGreaterThan(0)
    expect(progress[0].message.id).toBe(1)
    const last = posts[posts.length - 1]
    const r = message.solution.result
    expect(last.transfer).toEqual(expect.arrayContaining([r.displacementMm.buffer, r.stressMpa.buffer, r.vonMisesMpa.buffer]))
  })

  it('cancels the running solve on a cancel message: it ends cancelled', async () => {
    const { runner, doneOf, solvingOf } = recorded()
    const done = doneOf(2)
    const solving = solvingOf(2)
    runner.handle({ id: 2, solve: armProblem(), options: { sliceMs: 0 } })
    await solving
    runner.handle({ id: 2, cancel: true })
    const message = await done
    expect(message.solution.ok).toBe(false)
    expect(message.solution.cancelled).toBe(true)
  })

  it('a newer solve stops the one running (a superseded solve is cancelled, not awaited)', async () => {
    const { runner, doneOf, solvingOf } = recorded()
    const first = doneOf(3)
    const second = doneOf(4)
    const solving = solvingOf(3)
    runner.handle({ id: 3, solve: armProblem(), options: { sliceMs: 0 } })
    await solving
    runner.handle({ id: 4, solve: armProblem(6), options: {} })
    expect((await first).solution.cancelled).toBe(true)
    expect((await second).solution.ok).toBe(true)
  })

  it('answers a malformed request with an error rather than throwing', async () => {
    const { runner, doneOf } = recorded()
    const done = doneOf(5)
    // A grid with no arrays behind it: the solver throws, and the runner answers with the sentence.
    runner.handle({ id: 5, solve: { grid: { elementCount: 3, nodeCount: 8 }, material: { modulusMpa: 1000 }, supports: [], loads: [] } })
    expect(typeof (await done).error).toBe('string')
  })

  it('ignores a cancel for a solve it is not running', () => {
    const { runner, posts } = recorded()
    runner.handle({ id: 99, cancel: true })
    expect(posts).toEqual([])
  })
})

/** A stubby slab cantilever for the optimiser (core-143): one cell thick, held at x = 0, loaded at the far bottom corner. */
function bracketProblem() {
  const [nx, ny] = [8, 4]
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: [nx, ny, 1], occupancy: new Uint8Array(nx * ny).fill(1) })
  /** @param {(i: number, j: number, k: number) => boolean} keep */
  const nodes = (keep) => {
    /** @type {number[]} */
    const found = []
    for (let k = 0; k <= 1; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if (keep(i, j, k)) found.push(grid.nodeOfLattice[i + (nx + 1) * (j + (ny + 1) * k)])
    return Int32Array.from(found)
  }
  return {
    grid,
    material: { modulusMpa: 1, poissonRatio: 0.3 },
    volumeFraction: 0.5,
    maxOverhangDeg: null,
    supports: [
      { nodes: nodes((i) => i === 0), fix: /** @type {('x' | 'y' | 'z')[]} */ (['x', 'y']) },
      { nodes: nodes((_i, _j, k) => k === 0), fix: /** @type {('x' | 'y' | 'z')[]} */ (['z']) },
    ],
    loads: [{ nodes: nodes((i, j) => i === nx && j === 0), forceN: /** @type {[number, number, number]} */ ([0, -1, 0]) }],
  }
}

describe('createAnalysisRunner: topology optimisation (core-143)', () => {
  it('optimises, posting progress by iteration and the result with its buffers in the transfer list', async () => {
    const { runner, posts, doneOf } = recorded()
    const done = doneOf(11)
    runner.handle({ id: 11, optimise: bracketProblem(), options: { maxIterations: 5, sliceMs: 0 } })
    const message = await done
    expect(message.solution.ok).toBe(true)
    expect(message.solution.kind).toBe('mesh')
    expect(posts.some((p) => p.message.id === 11 && p.message.detail?.phase === 'iterate')).toBe(true)
    const last = posts[posts.length - 1]
    expect(last.transfer).toEqual(expect.arrayContaining([message.solution.density.buffer, message.solution.solid.buffer]))
  })

  it('holds a problem with a cut axis to an outline, and transfers it (core-154)', async () => {
    const { runner, posts, doneOf } = recorded()
    const done = doneOf(14)
    const problem = bracketProblem()
    // The whole wall and the whole far face, so the load spans the slab.
    const far = Int32Array.from(Array.from({ length: problem.grid.nodeCount }, (_, n) => n).filter((n) => problem.grid.latticeOfNode[n] % 9 === 8))
    const loads = [{ nodes: far, forceN: /** @type {[number, number, number]} */ ([0, -1, 0]) }]
    runner.handle({ id: 14, optimise: { ...problem, loads, volumeFraction: 0.8, cutAxis: 'z' }, options: { maxIterations: 20 } })
    const { solution } = await done
    expect(solution).toMatchObject({ ok: true, outline: { axis: 'z', plane: ['x', 'y'], dims: [8, 4] } })
    expect(posts.some((p) => p.message.id === 14 && p.message.detail?.phase === 'iterate')).toBe(true)
    expect(posts[posts.length - 1].transfer).toEqual(expect.arrayContaining([solution.outline.density.buffer, solution.outline.kept.buffer]))
  })

  it('a newer request stops a running optimisation: it ends cancelled', async () => {
    const { runner, doneOf } = recorded()
    const first = doneOf(12)
    const second = doneOf(13)
    runner.handle({ id: 12, optimise: bracketProblem(), options: { maxIterations: 200, changeTolerance: 0, sliceMs: 0 } })
    runner.handle({ id: 13, solve: armProblem(6), options: {} })
    expect((await first).solution.cancelled).toBe(true)
    expect((await second).solution.ok).toBe(true)
  })
})

describe('createAnalysisRunner: a lightening as pockets (ai-086)', () => {
  it('answers with the cut and its checked stress, its phases in the progress, and the arrays in the transfer list', async () => {
    const { runner, posts, doneOf } = recorded()
    const done = doneOf(1)
    runner.handle({ id: 1, pockets: pocketsProblem(), options: { ...QUICK_POCKETS } })
    const { solution } = await done
    expect(solution.ok, solution.reason).toBe(true)
    expect(solution.stress.clearMpa).toBeGreaterThan(0)
    const phases = new Set(posts.filter(({ message }) => message.progress !== undefined).map(({ message }) => message.detail.phase))
    expect([...phases]).toEqual(['mesh', 'layout', 'fit', 'check', 'meshCheck'])
    const { transfer } = /** @type {any} */ (posts.at(-1))
    expect(transfer).toContain(solution.preview.positions.buffer)
    expect(new Set(transfer).size).toBe(transfer.length)
  }, 60_000)

  it('a cancel stops it, and a budget of its own ends it with its own code', async () => {
    const { runner, doneOf } = recorded()
    const stopped = doneOf(1)
    runner.handle({ id: 1, pockets: pocketsProblem(), options: { ...QUICK_POCKETS } })
    runner.handle({ id: 1, cancel: true })
    expect((await stopped).solution).toMatchObject({ ok: false, cancelled: true })
    const late = doneOf(2)
    runner.handle({ id: 2, pockets: pocketsProblem(), options: { ...QUICK_POCKETS, budgetMs: 1 } })
    expect((await late).solution).toMatchObject({ ok: false, code: 'time' })
  }, 60_000)
})
