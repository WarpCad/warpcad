// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The shared-project build worker (`TODO/FIND-core-123`): one project per worker, built with
 * `./sharedBuild.js`'s {@link runSharedBuildJob} while the page stays live.
 *
 * A thin shell, like `./export.worker.js` and `./kernel/evaluation.worker.js`: the protocol only.
 * It is its own worker rather than a job on the evaluation worker because a running fold can be
 * stopped only by `terminate()`, and **Cancel** and the time limit must not take the live scene's
 * worker (its queue and its geometry cache, `TODO/core-086`) down with it.
 *
 * ## Protocol
 *
 * Out, once loaded: `{ ready: true }` — so the client can tell a worker that never loaded (fall
 * back to the old path) from one that died building (refuse the link).
 * In: `{ text }`, the project text the link carried.
 * Out: `{ ok: true, result }` (its packed geometry transferred), or `{ ok: false, error }`.
 *
 * Text from a link is data: it is parsed and folded, never run.
 *
 * @module core/sharedBuild.worker
 */

import { runSharedBuildJob, sharedBuildTransferables } from './sharedBuild.js'

// `self` inside a worker is a `DedicatedWorkerGlobalScope`; the project's DOM typings describe the window one.
const scope = /** @type {any} */ (self)

scope.addEventListener('message', (/** @type {MessageEvent} */ event) => {
  const text = event.data?.text
  if (typeof text !== 'string') {
    scope.postMessage({ ok: false, error: 'no project text' })
    return
  }
  try {
    const result = runSharedBuildJob(text)
    scope.postMessage({ ok: true, result }, sharedBuildTransferables(result))
  } catch (error) {
    scope.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) })
  }
})

scope.postMessage({ ready: true })
