// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Main-thread client for the model-import worker (`TODO/io-009`).
 *
 * {@link importModelFile} **supersedes** rather than queues (`CLAUDE.md` Performance): choosing
 * a second file while the first is still being read answers the first `{ superseded: true }`
 * and terminates the worker that was reading it — a real cancellation, since a 25 MB parse is
 * long enough to matter — then starts a fresh one for the new file. {@link cancelModelImport}
 * does the same with no new file (the Library row's cancel, or the panel closing).
 *
 * If a worker cannot be made (or fails to load its module), the same `./meshJob.js` function
 * runs on the main thread instead: slower, never failing — the image and export clients'
 * pattern. {@link setMeshWorkerFactory} is the test seam (`CLAUDE.md`: mock at the boundary).
 *
 * @module io/meshClient
 */

import { createWorkerAsker } from '../core/kernel/workerAsk.js'
import { importMeshFile } from './meshJob.js'

/** @typedef {import('./meshJob.js').MeshImportResult} MeshImportResult */
/** @typedef {{ superseded: true } | { superseded: false, result: MeshImportResult }} MeshImportOutcome */

/** @type {(() => Worker) | null} */
let factory = null
let generation = 0
let inFlight = false

/**
 * How long a model import may run before it is given up: measured parses are seconds, so three
 * minutes is generous (`bench/results/2026-11-15-io-031.md`: ~0.6 s for 240,960 triangles).
 */
export const MESH_IMPORT_TIME_LIMIT_MS = 180_000

function makeAsker() {
  return createWorkerAsker(
    () => factory?.() ?? new Worker(new URL('./mesh.worker.js', import.meta.url), { type: 'module', name: 'warpcad-mesh' }),
    {
      timeLimitMs: MESH_IMPORT_TIME_LIMIT_MS,
      stoppedMessage: 'the model reader stopped unexpectedly — try again',
      timeLimitMessage: 'the model reader took more than three minutes and was stopped — try a smaller or simpler file',
    }
  )
}

/** The request/reply plumbing and crash handling are `createWorkerAsker` (`TODO/io-059`). */
let asker = makeAsker()

/**
 * Replace how the worker is constructed; `null` restores the real one.
 *
 * @param {(() => Worker) | null} next
 * @returns {void}
 */
export function setMeshWorkerFactory(next) {
  factory = next
  asker.dispose()
  asker = makeAsker()
}

/**
 * Stop the import in flight, if any: it answers `{ superseded: true }`.
 *
 * @returns {void}
 */
export function cancelModelImport() {
  generation += 1
  if (inFlight) asker.abandon(new Error('superseded'))
}

/**
 * Parse, weld, validate and hash a chosen model file off the main thread. Never throws.
 *
 * @param {Blob & { name?: string }} file
 * @returns {Promise<MeshImportOutcome>}
 */
export async function importModelFile(file) {
  cancelModelImport()
  const mine = generation
  /** @type {MeshImportResult} */
  let result
  const active = asker.isAvailable()
  try {
    if (active) inFlight = true
    result = active ? await asker.ask({ kind: 'import', file }) : await importMeshFile(file)
  } catch (error) {
    if (mine !== generation) return { superseded: true }
    result = { ok: false, reason: `That model could not be read (${error instanceof Error ? error.message : String(error)})` }
  } finally {
    if (mine === generation) inFlight = false
  }
  if (mine !== generation) return { superseded: true }
  return { superseded: false, result }
}
