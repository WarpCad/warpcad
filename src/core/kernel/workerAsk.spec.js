// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — FakeWorker duck-types the slice of Worker the asker uses.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WORKER_PREEMPTED, WORKER_TIME_LIMIT, createWorkerAsker } from './workerAsk.js'

class FakeWorker {
  constructor() {
    /** @type {Record<string, Set<(event: any) => void>>} */
    this.listeners = {}
    this.posted = /** @type {{ message: any, transfer: any }[]} */ ([])
    this.terminated = false
  }
  addEventListener(type, fn) {
    ;(this.listeners[type] ??= new Set()).add(fn)
  }
  removeEventListener(type, fn) {
    this.listeners[type]?.delete(fn)
  }
  postMessage(message, transfer) {
    this.posted.push({ message, transfer })
  }
  terminate() {
    this.terminated = true
  }
  emit(type, event = {}) {
    for (const fn of [...(this.listeners[type] ?? [])]) fn(event)
  }
  reply(id, data) {
    this.emit('message', { data: { id, ...data } })
  }
}

/** @returns {{ made: FakeWorker[], make: () => FakeWorker }} */
function factory() {
  const made = /** @type {FakeWorker[]} */ ([])
  return {
    made,
    make() {
      const worker = new FakeWorker()
      made.push(worker)
      return worker
    },
  }
}

describe('createWorkerAsker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('settles a request with the reply that carries its id, and passes the transfer list on', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make))
    const buffer = new ArrayBuffer(4)
    const pending = asker.ask({ kind: 'x' }, [buffer])
    const { message, transfer } = made[0].posted[0]
    expect(message.kind).toBe('x')
    expect(transfer).toEqual([buffer])
    made[0].reply(message.id + 99, { ok: true, result: 'other' })
    made[0].reply(message.id, { ok: true, result: 42 })
    await expect(pending).resolves.toBe(42)
  })

  it('rejects with the worker’s own error text when it answers not ok', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make))
    const pending = asker.ask({})
    made[0].reply(made[0].posted[0].message.id, { ok: false, error: 'bad file' })
    await expect(pending).rejects.toThrow('bad file')
  })

  it('an error event rejects every outstanding request, and the next ask gets a fresh worker', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { stoppedMessage: 'it stopped' })
    const first = asker.ask({})
    const second = asker.ask({})
    // The worker has been alive and answering before it dies.
    const third = asker.ask({})
    made[0].reply(made[0].posted[2].message.id, { ok: true, result: 1 })
    await third
    made[0].emit('error')
    await expect(first).rejects.toThrow('it stopped')
    await expect(second).rejects.toThrow('it stopped')
    expect(made[0].terminated).toBe(true)
    const next = asker.ask({})
    expect(made).toHaveLength(2)
    made[1].reply(made[1].posted[0].message.id, { ok: true, result: 'fresh' })
    await expect(next).resolves.toBe('fresh')
  })

  it('a worker that dies before it ever answered is reported unavailable (its module did not load)', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make))
    expect(asker.isAvailable()).toBe(true)
    const pending = asker.ask({})
    made[0].emit('error')
    await expect(pending).rejects.toThrow()
    expect(asker.isAvailable()).toBe(false)
  })

  it('messageerror rejects every outstanding request', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { stoppedMessage: 'unreadable reply' })
    const pending = asker.ask({})
    made[0].emit('messageerror')
    await expect(pending).rejects.toThrow('unreadable reply')
  })

  it('a silent worker rejects at the time limit with the way out, and is replaced', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { timeLimitMs: 1000, timeLimitMessage: 'too slow — try a smaller file' })
    const pending = asker.ask({})
    const caught = pending.catch((error) => error)
    await vi.advanceTimersByTimeAsync(1001)
    expect((await caught).message).toBe('too slow — try a smaller file')
    expect(made[0].terminated).toBe(true)
    expect(asker.isAvailable()).toBe(true)
    void asker.ask({}).catch(() => {})
    expect(made).toHaveLength(2)
  })

  it('the other requests a time-limit stop takes with it reject as preempted, not as a broken worker', async () => {
    const { make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { timeLimitMs: 1000 })
    const slow = asker.ask({}).catch((error) => error)
    await vi.advanceTimersByTimeAsync(500)
    const bystander = asker.ask({}).catch((error) => error)
    await vi.advanceTimersByTimeAsync(501)
    expect((await slow).name).toBe(WORKER_TIME_LIMIT)
    expect((await bystander).name).toBe(WORKER_PREEMPTED)
    expect(asker.isAvailable()).toBe(true)
  })

  it('a postMessage that throws rejects that request and leaves no timer to stop the worker later', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { timeLimitMs: 1000 })
    asker.isAvailable()
    const real = made[0].postMessage.bind(made[0])
    made[0].postMessage = () => {
      throw new DOMException('could not be cloned', 'DataCloneError')
    }
    await expect(asker.ask({})).rejects.toThrow('could not be cloned')
    made[0].postMessage = real
    await vi.advanceTimersByTimeAsync(500)
    const later = asker.ask({})
    await vi.advanceTimersByTimeAsync(600) // past the failed request's would-be deadline
    expect(made[0].terminated).toBe(false)
    made[0].reply(made[0].posted[0].message.id, { ok: true, result: 'fine' })
    await expect(later).resolves.toBe('fine')
  })

  it('a reply in time clears the timer', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { timeLimitMs: 1000 })
    const pending = asker.ask({})
    made[0].reply(made[0].posted[0].message.id, { ok: true, result: 1 })
    await expect(pending).resolves.toBe(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(made[0].terminated).toBe(false)
  })

  it('abandon rejects the outstanding requests with the given error and terminates the worker', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make))
    const pending = asker.ask({})
    asker.abandon(new Error('superseded'))
    await expect(pending).rejects.toThrow('superseded')
    expect(made[0].terminated).toBe(true)
  })

  it('dispose terminates the worker and settles what was outstanding', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make))
    const pending = asker.ask({})
    asker.dispose()
    expect(made[0].terminated).toBe(true)
    await expect(pending).rejects.toThrow()
  })

  it('is unavailable when no worker can be made, and says so on ask', async () => {
    const asker = createWorkerAsker(() => {
      throw new Error('no Worker here')
    })
    expect(asker.isAvailable()).toBe(false)
    await expect(asker.ask({})).rejects.toThrow()
  })

  it('maps an error reply through unpackError', async () => {
    const { made, make } = factory()
    const asker = createWorkerAsker(/** @type {any} */ (make), { unpackError: (raw) => Object.assign(new Error(raw.message), { name: raw.name }) })
    const pending = asker.ask({})
    made[0].reply(made[0].posted[0].message.id, { ok: false, error: { name: 'ExportError', message: 'nope' } })
    await expect(pending).rejects.toMatchObject({ name: 'ExportError', message: 'nope' })
  })
})
