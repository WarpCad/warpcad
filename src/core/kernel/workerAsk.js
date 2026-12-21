// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one "post a request to a worker, keep it outstanding, settle it on the reply" helper
 * (`TODO/io-059`). The image, mesh and export clients are built on it; the shared-build client
 * keeps its own one-worker-per-build lifecycle but follows the same rules, so a new client
 * starts here.
 *
 * What it owns, so no client has to:
 *
 * - the outstanding map, keyed by request id (a reply is matched by `event.data.id`);
 * - `error` **and** `messageerror` (a reply that cannot be deserialized) reject every
 *   request in flight, terminate the worker and let the next {@link WorkerAsker.ask} make a
 *   fresh one. A worker that dies before it ever answered (its module did not load) is
 *   instead reported unavailable, so a client falls back to the main thread;
 * - an optional per-request time limit: a silent worker rejects with a message that offers the
 *   way out, and is replaced, since a stuck job cannot be interrupted any other way;
 * - transferables: `ask(message, transfer)` passes the list to `postMessage`.
 *
 * Wire shape: the worker is sent `{ id, ...message }` and answers `{ id, ok, result | error }`.
 *
 * @module core/kernel/workerAsk
 */

/** The `name` of the error a request rejects with when it ran past its time limit. */
export const WORKER_TIME_LIMIT = 'WorkerTimeLimit'

/**
 * The `name` of the error the *other* outstanding requests reject with when one request ran past its
 * time limit and the worker was stopped for it. The worker is not broken: the next `ask` gets a fresh one.
 */
export const WORKER_PREEMPTED = 'WorkerPreempted'

/**
 * @typedef {object} WorkerAskerOptions
 * @property {number} [timeLimitMs] Reject a request the worker has not answered by then.
 * @property {string} [stoppedMessage] The sentence for a worker that died with requests in flight.
 * @property {string} [timeLimitMessage] The sentence for a request that ran past `timeLimitMs`.
 * @property {(raw: any) => Error} [unpackError] How an `{ ok: false, error }` reply becomes an Error.
 */

/**
 * @typedef {object} WorkerAsker
 * @property {(message: Record<string, any>, transfer?: Transferable[]) => Promise<any>} ask
 *   One request. Rejects when the worker dies, goes silent past the limit, or cannot be made.
 * @property {() => boolean} isAvailable Whether a worker can be made (makes it if it must).
 * @property {(error?: Error) => void} abandon Reject what is outstanding with `error` and terminate
 *   the worker (a real cancellation); the next `ask` makes a fresh one.
 * @property {() => void} dispose Terminate the worker and settle what was outstanding.
 */

/**
 * @param {() => Worker} makeWorker Constructs a worker; may throw.
 * @param {WorkerAskerOptions} [options]
 * @returns {WorkerAsker}
 */
export function createWorkerAsker(makeWorker, options = {}) {
  const stoppedMessage = options.stoppedMessage ?? 'the worker stopped unexpectedly — try again'
  const timeLimitMessage = options.timeLimitMessage ?? 'the worker took too long and was stopped'
  const unpackError = options.unpackError ?? ((raw) => new Error(String(raw)))
  /** @type {Worker | null} */
  let worker = null
  let unavailable = false
  let answered = false
  let nextId = 0
  /** @type {Map<number, { resolve: (value: any) => void, reject: (error: Error) => void, timer: any }>} */
  const outstanding = new Map()

  /** @param {Error} error */
  function failAll(error) {
    const entries = [...outstanding.values()]
    outstanding.clear()
    for (const entry of entries) {
      clearTimeout(entry.timer)
      entry.reject(error)
    }
  }

  function stopWorker() {
    const stopped = worker
    worker = null
    stopped?.terminate()
  }

  /** @returns {Worker | null} */
  function resolveWorker() {
    if (unavailable) return null
    if (worker) return worker
    /** @type {Worker} */
    let made
    try {
      made = makeWorker()
    } catch {
      unavailable = true
      return null
    }
    worker = made
    answered = false
    /** @param {MessageEvent} event */
    const onMessage = (event) => {
      if (worker !== made) return
      const entry = outstanding.get(event.data?.id)
      if (!entry) return
      answered = true
      outstanding.delete(event.data.id)
      clearTimeout(entry.timer)
      if (event.data.ok) entry.resolve(event.data.result)
      else entry.reject(unpackError(event.data.error))
    }
    /** A dead worker answers nothing: settle what it was asked and let the next ask start over. */
    const onDeath = () => {
      if (worker !== made) return
      if (!answered) unavailable = true
      stopWorker()
      failAll(new Error(stoppedMessage))
    }
    made.addEventListener('message', onMessage)
    made.addEventListener('error', onDeath)
    made.addEventListener('messageerror', onDeath)
    return made
  }

  return {
    ask(message, transfer) {
      const active = resolveWorker()
      if (!active) return Promise.reject(new Error('no worker could be made'))
      const id = (nextId += 1)
      return new Promise((resolve, reject) => {
        /** @type {any} */
        let timer
        if (options.timeLimitMs !== undefined) {
          timer = setTimeout(() => {
            // A stuck job cannot be interrupted, so the worker goes; its other requests go with it.
            if (!outstanding.has(id)) return
            outstanding.delete(id)
            const late = new Error(timeLimitMessage)
            late.name = WORKER_TIME_LIMIT
            reject(late)
            stopWorker()
            const preempted = new Error(stoppedMessage)
            preempted.name = WORKER_PREEMPTED
            failAll(preempted)
          }, options.timeLimitMs)
        }
        outstanding.set(id, { resolve, reject, timer })
        try {
          active.postMessage({ id, ...message }, transfer ?? [])
        } catch (error) {
          // Never sent (a DataCloneError, say): forget it, so its timer cannot stop the worker later.
          outstanding.delete(id)
          clearTimeout(timer)
          reject(error)
        }
      })
    },
    isAvailable() {
      return resolveWorker() !== null
    },
    abandon(error = new Error('superseded')) {
      stopWorker()
      failAll(error)
    },
    dispose() {
      stopWorker()
      failAll(new Error('the worker was disposed'))
    },
  }
}
