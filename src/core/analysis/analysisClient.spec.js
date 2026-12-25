// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it } from 'vitest'

import { QUICK_POCKETS, pocketsProblem } from './__fixtures__/pocketsProblem.js'
import { optimiseOffThread, pocketsOffThread, setAnalysisClientDependencies, solveModalOffThread, solveStaticOffThread } from './analysisClient.js'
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

/**
 * A stand-in for `new Worker(…)` that runs the real runner in this thread, with each message
 * structured-cloned across (transfer lists honoured, so a transferred buffer really detaches).
 */
function fakeWorker() {
  /** @type {Record<string, ((event: any) => void)[]>} */
  const listeners = { message: [], error: [] }
  const emit = (/** @type {string} */ type, /** @type {any} */ event) => { for (const f of [...listeners[type]]) f(event) }
  const state = { terminated: false, received: /** @type {any[]} */ ([]) }
  const runner = createAnalysisRunner((message, transfer = []) => {
    if (state.terminated) return
    const data = structuredClone(message, { transfer })
    setTimeout(() => { if (!state.terminated) emit('message', { data }) }, 0)
  })
  const worker = {
    state,
    /** @param {any} message @param {Transferable[]} [transfer] */
    postMessage(message, transfer = []) {
      const data = structuredClone(message, { transfer })
      state.received.push(data)
      setTimeout(() => { if (!state.terminated) runner.handle(data) }, 0)
    },
    /** @param {string} type @param {(event: any) => void} f */
    addEventListener(type, f) { listeners[type]?.push(f) },
    /** @param {string} type @param {(event: any) => void} f */
    removeEventListener(type, f) { listeners[type] = (listeners[type] ?? []).filter((g) => g !== f) },
    terminate() { state.terminated = true },
    /** Make it die, as a worker whose script threw would. */
    crash() { emit('error', { message: 'boom' }) },
  }
  setTimeout(() => emit('message', { data: { ready: true } }), 0)
  return worker
}

afterEach(() => setAnalysisClientDependencies(null))

describe('solveStaticOffThread', () => {
  it('solves in the worker, with progress, and the result arrives as typed arrays', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    /** @type {number[]} */
    const progress = []
    const solution = await solveStaticOffThread(armProblem(8), { onProgress: (f) => progress.push(f), sliceMs: 0 })
    expect(solution.ok).toBe(true)
    if (!solution.ok) return
    expect(solution.result.displacementMm).toBeInstanceOf(Float64Array)
    expect(solution.result.peak.vonMises.valueMpa).toBeGreaterThan(0)
    expect(progress.length).toBeGreaterThan(0)
    expect(worker.state.received[0].solve).toBeDefined()
  })

  it("copies the problem by default, and with transfer hands over the grid's buffers (they detach here)", async () => {
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (fakeWorker()) })
    const kept = armProblem(6)
    await solveStaticOffThread(kept)
    expect(kept.grid.elementNodes.byteLength).toBeGreaterThan(0)
    const given = armProblem(6)
    const solution = await solveStaticOffThread(given, { transfer: true })
    expect(solution.ok).toBe(true)
    expect(given.grid.elementNodes.byteLength).toBe(0)
  })

  it('a newer solve supersedes the outstanding one: the old resolves superseded at once and the worker is told to stop it', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    /** @type {() => void} */
    let solving = () => {}
    const started = new Promise((resolve) => { solving = () => resolve(undefined) })
    const first = solveStaticOffThread(armProblem(), { sliceMs: 0, onProgress: (f, detail) => { if (detail.phase === 'solve') solving() } })
    await started
    const second = solveStaticOffThread(armProblem(6))
    const old = await first
    expect(old.ok === false && 'superseded' in old && old.superseded).toBe(true)
    expect((await second).ok).toBe(true)
    expect(worker.state.received.some((m) => m.cancel === true)).toBe(true)
  })

  it('cancels when the signal aborts: resolves cancelled without waiting for the worker', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const controller = new AbortController()
    const pending = solveStaticOffThread(armProblem(), {
      signal: controller.signal,
      sliceMs: 0,
      onProgress: (f, detail) => { if (detail.phase === 'solve') controller.abort() },
    })
    const solution = await pending
    expect(solution.ok === false && 'cancelled' in solution && solution.cancelled).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(worker.state.received.some((m) => m.cancel === true)).toBe(true)
  })

  it('solves on this thread when no worker can be made (Node, a blocked worker), with the same answer shape', async () => {
    setAnalysisClientDependencies({ makeWorker: () => { throw new Error('no Worker here') } })
    const solution = await solveStaticOffThread(armProblem(6))
    expect(solution.ok).toBe(true)
  })

  it('refuses what was outstanding when the worker dies, and makes a fresh worker next time', async () => {
    const workers = [fakeWorker(), fakeWorker()]
    let made = 0
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (workers[made++]) })
    /** @type {() => void} */
    let solving = () => {}
    const started = new Promise((resolve) => { solving = () => resolve(undefined) })
    const pending = solveStaticOffThread(armProblem(), { sliceMs: 0, onProgress: (f, detail) => { if (detail.phase === 'solve') solving() } })
    await started
    workers[0].crash()
    const solution = await pending
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.reason).toMatch(/stopped/i)
    expect(workers[0].state.terminated).toBe(true)
    expect((await solveStaticOffThread(armProblem(6))).ok).toBe(true)
    expect(made).toBe(2)
  })
})

describe('solveModalOffThread (TODO/ai-080)', () => {
  /** The arm, held at its root, as a modal problem: PLA's density. */
  const modalProblem = () => {
    const { grid, material, supports } = armProblem(20)
    return { grid, material: { ...material, densityTonnePerMm3: 1.24e-9 }, supports, modeCount: 2 }
  }

  it('runs a modal solve in the worker: the request says so, and the mode shapes arrive as typed arrays', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const solution = await solveModalOffThread(modalProblem())
    expect(worker.state.received.find((message) => message.solve !== undefined)?.kind).toBe('modal')
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.result.modes).toHaveLength(2)
    expect(solution.result.modes[0].shape).toBeInstanceOf(Float64Array)
    expect(solution.result.modes[0].frequencyHz).toBeGreaterThan(0)
  })

  it('gives the same answer on this thread when there is no worker', async () => {
    setAnalysisClientDependencies({ makeWorker: () => null })
    const here = await solveModalOffThread(modalProblem())
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const there = await solveModalOffThread(modalProblem())
    if (!here.ok || !there.ok) throw new Error('refused')
    expect(there.result.modes[0].frequencyHz).toBeCloseTo(here.result.modes[0].frequencyHz, 9)
  })

  it('shares the one stream: a static solve supersedes an outstanding modal one', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const first = solveModalOffThread(modalProblem())
    const second = solveStaticOffThread(armProblem(20))
    expect(await first).toMatchObject({ ok: false, superseded: true })
    expect((await second).ok).toBe(true)
  })
})

describe('optimiseOffThread (TODO/ai-081)', () => {
  /** A 12 × 5 × 5 cantilever as an optimisation: held at its root (kept), a tip load, 70 % of the volume. */
  const optimiseProblem = () => {
    const length = 12
    const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: [length, 5, 5], occupancy: new Uint8Array(length * 25).fill(1) })
    const root = []
    const tip = []
    for (let n = 0; n < grid.nodeCount; n++) {
      const i = grid.latticeOfNode[n] % (length + 1)
      if (i === 0) root.push(n)
      if (i === length) tip.push(n)
    }
    const kept = new Uint8Array(grid.elementCount)
    for (let e = 0; e < grid.elementCount; e++) if (grid.elementCell[e] % length === 0) kept[e] = 1
    return {
      grid,
      material: { modulusMpa: 3250, poissonRatio: 0.35 },
      supports: [{ nodes: Int32Array.from(root) }],
      loads: [{ nodes: Int32Array.from(tip), forceN: /** @type {[number, number, number]} */ ([0, 0, -5]) }],
      kept,
      volumeFraction: 0.7,
      maxOverhangDeg: null,
    }
  }
  const options = { maxIterations: 10, decimateToleranceMm: 0.25 }

  it('runs core-143 in the worker, decimates the surface there, and the arrays arrive typed', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const solution = await optimiseOffThread(optimiseProblem(), options)
    const request = worker.state.received.find((message) => message.optimise !== undefined)
    expect(request?.options).toMatchObject({ maxIterations: 10, decimateToleranceMm: 0.25 })
    if (!solution.ok) throw new Error(solution.reason)
    expect(solution.solid).toBeInstanceOf(Uint8Array)
    expect(solution.surface?.positions).toBeInstanceOf(Float64Array)
    expect(solution.decimation?.toleranceMm).toBe(0.25)
    expect(solution.decimation?.trianglesAfter).toBe(/** @type {any} */ (solution.surface).triangleCount)
    expect(solution.decimation?.trianglesAfter).toBeLessThan(/** @type {any} */ (solution.decimation).trianglesBefore)
  })

  it('gives the same answer on this thread when there is no worker', async () => {
    setAnalysisClientDependencies({ makeWorker: () => null })
    const here = await optimiseOffThread(optimiseProblem(), options)
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const there = await optimiseOffThread(optimiseProblem(), options)
    if (!here.ok || !there.ok) throw new Error('refused')
    expect(there.compliance).toBeCloseTo(here.compliance, 9)
    expect(there.surface?.triangleCount).toBe(here.surface?.triangleCount)
    expect(there.surface?.volumeMm3).toBeCloseTo(/** @type {number} */ (here.surface?.volumeMm3), 9)
  })

  it('takes a cut axis there and back: the outline arrives typed, the same as on this thread (core-154)', async () => {
    const problem = { ...optimiseProblem(), cutAxis: /** @type {const} */ ('y'), volumeFraction: 0.8 }
    const cutOptions = { maxIterations: 20, stressWeight: 0.25 }
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const there = await optimiseOffThread(problem, cutOptions)
    expect(worker.state.received.find((message) => message.optimise !== undefined)?.options).toMatchObject({ stressWeight: 0.25 })
    setAnalysisClientDependencies({ makeWorker: () => null })
    const here = await optimiseOffThread(problem, cutOptions)
    if (!there.ok || !here.ok) throw new Error('refused')
    expect(there.outline?.density).toBeInstanceOf(Float64Array)
    expect(there.outline).toEqual(here.outline)
    expect(there.outline).toMatchObject({ axis: 'y', dims: [12, 5], fromMm: 0, toMm: 5 })
  })

  it('shares the one stream: a static solve supersedes an outstanding optimisation', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const first = optimiseOffThread(optimiseProblem(), options)
    const second = solveStaticOffThread(armProblem(12))
    expect(await first).toMatchObject({ ok: false, superseded: true })
    expect((await second).ok).toBe(true)
  })

  it('cancels when the signal aborts', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
    const controller = new AbortController()
    const pending = optimiseOffThread(optimiseProblem(), { ...options, signal: controller.signal })
    controller.abort()
    expect(await pending).toMatchObject({ ok: false, cancelled: true })
  })
})

describe('pocketsOffThread (TODO/ai-086)', () => {
  it('runs in the worker and gives the same answer as on this thread', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker), pocketOptions: QUICK_POCKETS })
    const there = /** @type {any} */ (await pocketsOffThread(pocketsProblem(), { budgetMs: 60_000 }))
    expect(worker.state.received.find((message) => message.pockets !== undefined)?.options).toMatchObject({ budgetMs: 60_000, ...QUICK_POCKETS })
    setAnalysisClientDependencies({ makeWorker: () => null, pocketOptions: QUICK_POCKETS })
    const here = /** @type {any} */ (await pocketsOffThread(pocketsProblem(), { budgetMs: 60_000 }))
    expect(there.ok, there.reason).toBe(true)
    expect(there.cut).toEqual(here.cut)
    expect(there.stress).toEqual(here.stress)
    expect(there.preview.positions).toBeInstanceOf(Float32Array)
  }, 60_000)

  it('cancels when the signal aborts, and tells the worker', async () => {
    const worker = fakeWorker()
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker), pocketOptions: QUICK_POCKETS })
    const controller = new AbortController()
    const pending = pocketsOffThread(pocketsProblem(), { signal: controller.signal })
    controller.abort()
    expect(await pending).toMatchObject({ ok: false, cancelled: true })
    expect(worker.state.received.some((message) => message.cancel === true)).toBe(true)
  })
})
