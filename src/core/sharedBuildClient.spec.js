// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — FakeWorker duck-types just the slice of the `Worker` interface the client uses.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { runSharedBuildJob } from './sharedBuild.js'
import { SHARED_BUILD_TIME_LIMIT_MS, buildSharedProject, setSharedBuildWorkerFactory } from './sharedBuildClient.js'

/**
 * `TODO/FIND-core-123`: the client for the shared-project build worker. Every build gets its own
 * worker, so **Cancel** and the time limit can stop it the only way a running fold can be stopped —
 * `terminate()` — without touching the live scene's evaluation worker. The worker is mocked at the
 * boundary (`CLAUDE.md`); the fake runs the real job on the other side of it.
 */

const TEXT = JSON.stringify({ id: 'box', op: 'primitive.cuboid', name: 'Box', params: { size: [10, 10, 10] } })

/** A `Worker` that announces itself and answers out of band, as `sharedBuild.worker.js` does. */
class FakeWorker {
  /** @param {'answer' | 'silent' | 'load-error' | 'crash'} behaviour */
  constructor(behaviour) {
    this.behaviour = behaviour
    this.listeners = { message: [], error: [] }
    this.posted = []
    this.terminated = false
    queueMicrotask(() => {
      if (this.terminated) return
      if (behaviour === 'load-error') this.emit('error', new Event('error'))
      else this.emit('message', { data: { ready: true } })
    })
  }

  addEventListener(type, listener) {
    this.listeners[type]?.push(listener)
  }

  removeEventListener(type, listener) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((entry) => entry !== listener)
  }

  terminate() {
    this.terminated = true
  }

  emit(type, event) {
    for (const listener of [...(this.listeners[type] ?? [])]) listener(event)
  }

  postMessage(message) {
    this.posted.push(message)
    if (this.behaviour === 'silent' || this.behaviour === 'load-error') return
    setTimeout(() => {
      if (this.terminated) return
      if (this.behaviour === 'crash') {
        this.emit('error', new Event('error'))
        return
      }
      try {
        this.emit('message', { data: { ok: true, result: runSharedBuildJob(message.text) } })
      } catch (error) {
        this.emit('message', { data: { ok: false, error: error.message } })
      }
    }, 0)
  }
}

/** @param {ConstructorParameters<typeof FakeWorker>[0] | 'construct'} behaviour */
function useFakeWorker(behaviour) {
  /** @type {FakeWorker[]} */
  const made = []
  setSharedBuildWorkerFactory(() => {
    if (behaviour === 'construct') throw new Error('no module workers here')
    const worker = new FakeWorker(behaviour)
    made.push(worker)
    return worker
  })
  return made
}

afterEach(() => {
  setSharedBuildWorkerFactory(null)
  vi.useRealTimers()
})

describe('buildSharedProject (TODO/FIND-core-123)', () => {
  it('names a time limit generous enough for an honest project and short enough to stop a runaway one', () => {
    expect(SHARED_BUILD_TIME_LIMIT_MS).toBeGreaterThanOrEqual(10_000)
    expect(SHARED_BUILD_TIME_LIMIT_MS).toBeLessThanOrEqual(60_000)
  })

  it('builds in a worker of its own and lets it go once answered', async () => {
    const made = useFakeWorker('answer')
    const outcome = await buildSharedProject(TEXT)
    expect(outcome.status).toBe('built')
    expect(outcome.result.builds.map((entry) => entry.id)).toEqual(['box'])
    expect(made).toHaveLength(1)
    expect(made[0].posted).toEqual([{ text: TEXT }])
    expect(made[0].terminated).toBe(true)
  })

  it('a second build gets a fresh worker', async () => {
    const made = useFakeWorker('answer')
    await buildSharedProject(TEXT)
    await buildSharedProject(TEXT)
    expect(made).toHaveLength(2)
  })

  it('reports a project the worker refused, with its reason', async () => {
    useFakeWorker('answer')
    const outcome = await buildSharedProject('not a project')
    expect(outcome.status).toBe('refused')
    expect(outcome.error).not.toBe('')
  })

  it('stops at the time limit: the worker is terminated and the outcome says why', async () => {
    vi.useFakeTimers()
    const made = useFakeWorker('silent')
    const pending = buildSharedProject(TEXT)
    await vi.advanceTimersByTimeAsync(SHARED_BUILD_TIME_LIMIT_MS - 1)
    expect(made[0].terminated).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await expect(pending).resolves.toEqual({ status: 'too-slow' })
    expect(made[0].terminated).toBe(true)
  })

  it('takes a shorter limit when asked', async () => {
    vi.useFakeTimers()
    useFakeWorker('silent')
    const pending = buildSharedProject(TEXT, { timeLimitMs: 50 })
    await vi.advanceTimersByTimeAsync(50)
    await expect(pending).resolves.toEqual({ status: 'too-slow' })
  })

  it('stops on Cancel: the worker is terminated at once, and a late answer changes nothing', async () => {
    const made = useFakeWorker('answer')
    const controller = new AbortController()
    const pending = buildSharedProject(TEXT, { signal: controller.signal })
    controller.abort()
    await expect(pending).resolves.toEqual({ status: 'cancelled' })
    expect(made[0].terminated).toBe(true)
  })

  it('an already-cancelled request never starts a worker', async () => {
    const made = useFakeWorker('answer')
    const controller = new AbortController()
    controller.abort()
    await expect(buildSharedProject(TEXT, { signal: controller.signal })).resolves.toEqual({ status: 'cancelled' })
    expect(made).toHaveLength(0)
  })

  it('says there is no worker when none can be made, so the caller can take the old path', async () => {
    useFakeWorker('construct')
    await expect(buildSharedProject(TEXT)).resolves.toEqual({ status: 'no-worker' })
  })

  it('a worker that cannot load its module is no worker either', async () => {
    const made = useFakeWorker('load-error')
    await expect(buildSharedProject(TEXT)).resolves.toEqual({ status: 'no-worker' })
    expect(made[0].terminated).toBe(true)
  })

  it('a worker that dies mid-build is a refusal, never a fall back to building here', async () => {
    const made = useFakeWorker('crash')
    const outcome = await buildSharedProject(TEXT)
    expect(outcome.status).toBe('refused')
    expect(made[0].terminated).toBe(true)
  })

  it('in Node, with no Worker at all, there is no worker', async () => {
    await expect(buildSharedProject(TEXT)).resolves.toEqual({ status: 'no-worker' })
  })
})
