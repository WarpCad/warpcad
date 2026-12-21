// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Main-thread client for the shared-project build worker (`TODO/FIND-core-123`).
 *
 * Every build gets **a worker of its own**, made for it and terminated when it ends, whichever way
 * it ends. A fold cannot be interrupted, so `terminate()` is the only way to stop one, and stopping
 * it must not cost the live scene's evaluation worker its queue or its geometry cache.
 *
 * ## How a build ends
 *
 * - `built`: the worker answered; its result seeds the main thread's fold (`sharedBuild.js`).
 * - `refused`: the project does not load (the same refusal **Open…** gives), or the worker died
 *   while building. Never retried here: a project that kills a worker would freeze this thread.
 * - `cancelled`: the caller's signal aborted — the Shared view's **Cancel**.
 * - `too-slow`: it ran past the time limit, {@link SHARED_BUILD_TIME_LIMIT_MS}.
 * - `no-worker`: no worker could be made, or it never loaded (no `Worker` in Node, a blocked module
 *   worker). The caller takes the old main-thread path, slower and blocking, as every other worker
 *   client in this codebase falls back (`exportClient.js`, `kernel/evaluationClient.js`).
 *
 * ## Not built on `workerAsk`, on purpose
 *
 * The long-lived clients (`sketch/imageClient.js`, `io/meshClient.js`, `exportClient.js`) share
 * `kernel/workerAsk.js`: one reusable worker, an outstanding map, crash and time-limit handling. This
 * client's lifecycle is the other one (a worker per build, terminated at its end), so it keeps its own
 * timer and follows the same rules. A new request/reply client starts from `createWorkerAsker`.
 *
 * ## The boundary, for tests
 *
 * {@link setSharedBuildWorkerFactory} replaces `new Worker(…)`, the seam `CLAUDE.md` means by
 * "always mock at the boundary: the kernel worker".
 *
 * @module core/sharedBuildClient
 */

/** @typedef {import('./sharedBuild.js').SharedBuildResult} SharedBuildResult */

/**
 * How long a shared project may take to build before the Shared view stops it and says so.
 *
 * Twenty seconds. The largest honest fixture measured (`chain-40`, 40 dependent subtracts) folds in
 * about 0.2 s in Node and an estimated 1 s on a phone at 4x slower, so this is about twenty times
 * the worst honest case on a slow phone. The page stays live and **Cancel** is on screen all the
 * while, so the limit is a backstop for a build nobody is watching, not the way out of a wait.
 */
export const SHARED_BUILD_TIME_LIMIT_MS = 20_000

/**
 * @typedef {{ status: 'built', result: SharedBuildResult }
 *   | { status: 'refused', error: string }
 *   | { status: 'cancelled' }
 *   | { status: 'too-slow' }
 *   | { status: 'no-worker' }} SharedBuildOutcome
 */

/** @type {(() => Worker) | null} */
let factory = null

/**
 * Replace how a worker is constructed. `null` restores the real one.
 *
 * @param {(() => Worker) | null} next
 * @returns {void}
 */
export function setSharedBuildWorkerFactory(next) {
  factory = next
}

/** @returns {Worker | null} A new worker, or `null` when one cannot be made. */
function makeWorker() {
  try {
    if (factory !== null) return factory()
    if (typeof Worker === 'undefined') return null
    // The form Vite understands in both the dev server and the production build.
    return new Worker(new URL('./sharedBuild.worker.js', import.meta.url), { type: 'module', name: 'warpcad-shared-build' })
  } catch {
    return null
  }
}

/**
 * Build a shared project's text in a worker of its own.
 *
 * @param {string} text The project text the link carried.
 * @param {{ signal?: AbortSignal, timeLimitMs?: number }} [options] `signal`: aborting it cancels
 *   the build. `timeLimitMs`: defaults to {@link SHARED_BUILD_TIME_LIMIT_MS}.
 * @returns {Promise<SharedBuildOutcome>} Never rejects.
 */
export function buildSharedProject(text, options = {}) {
  const { signal } = options
  const timeLimitMs = options.timeLimitMs ?? SHARED_BUILD_TIME_LIMIT_MS
  if (signal?.aborted) return Promise.resolve({ status: 'cancelled' })
  const worker = makeWorker()
  if (worker === null) return Promise.resolve({ status: 'no-worker' })

  return new Promise((resolve) => {
    let ready = false
    let settled = false
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer

    /** @param {SharedBuildOutcome} outcome */
    function finish(outcome) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      worker?.removeEventListener('message', onMessage)
      worker?.removeEventListener('error', onError)
      worker?.terminate()
      resolve(outcome)
    }

    function onAbort() {
      finish({ status: 'cancelled' })
    }

    /** @param {MessageEvent} event */
    function onMessage(event) {
      const data = event.data ?? {}
      if (data.ready === true) {
        ready = true
        return
      }
      if (data.ok === true) finish({ status: 'built', result: data.result })
      else finish({ status: 'refused', error: typeof data.error === 'string' && data.error !== '' ? data.error : 'the project could not be built' })
    }

    /** A worker that never loaded is no worker; one that died building refused the project. */
    function onError() {
      finish(ready ? { status: 'refused', error: 'the build stopped unexpectedly' } : { status: 'no-worker' })
    }

    signal?.addEventListener('abort', onAbort)
    worker.addEventListener('message', onMessage)
    worker.addEventListener('error', onError)
    timer = setTimeout(() => finish({ status: 'too-slow' }), timeLimitMs)
    worker.postMessage({ text })
  })
}
