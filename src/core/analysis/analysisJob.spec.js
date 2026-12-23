// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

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
