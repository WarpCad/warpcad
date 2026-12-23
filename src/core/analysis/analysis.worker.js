// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stress-analysis worker (`TODO/FIND-core-141`): a voxel solve runs here, off the main thread
 * (`CLAUDE.md`, Architecture and Performance). A thin shell, like `kernel/evaluation.worker.js`: the
 * protocol and its queue are `./analysisJob.js`, unit-tested without a `Worker`.
 *
 * It is a worker of its own rather than a job on the evaluation worker: a solve takes seconds, and
 * the live scene's rebuilds must not queue behind it.
 *
 * Out, once loaded: `{ ready: true }`, so the client can tell a worker that never loaded (solve on
 * the main thread instead) from one that died solving (refuse that solve).
 *
 * @module core/analysis/analysis.worker
 */

import { createAnalysisRunner } from './analysisJob.js'

// `self` inside a worker is a `DedicatedWorkerGlobalScope`; the project's DOM typings describe the window one.
const scope = /** @type {any} */ (self)

const runner = createAnalysisRunner((message, transfer = []) => scope.postMessage(message, transfer))

scope.addEventListener('message', (/** @type {MessageEvent} */ event) => runner.handle(event.data))

scope.postMessage({ ready: true })
