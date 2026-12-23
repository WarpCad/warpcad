// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The analysis worker's protocol (`TODO/FIND-core-141`), kept apart from the worker shell
 * (`./analysis.worker.js`) so it is unit-tested in Node with no `Worker`, as
 * `kernel/evaluationJob.js` is for the evaluation worker.
 *
 * ## Messages
 *
 * In:
 * - `{ id, solve: problem, options }`: run `fem/solveStatic.js`'s `solveStatic(problem, options)`.
 *   `options` carries only plain data (`tolerance`, `maxIterations`, `formulation`, `sliceMs`).
 * - `{ id, cancel: true }`: stop that solve. It ends at its next slice and answers cancelled.
 *
 * Out:
 * - `{ id, progress, detail }`: a fraction 0 … 1 and `{ phase, iterations?, relativeResidual? }`.
 * - `{ id, done: true, solution }`: a solution or a refusal (a cancelled solve is a refusal with
 *   `cancelled: true`). A solution's field buffers are **transferred**, not copied
 *   (`staticSolutionTransferables`; the lesson of `core-085`).
 * - `{ id, error }`: the solve threw (a malformed problem), as a sentence.
 *
 * ## One at a time, newest first
 *
 * A worker runs one solve. A solve that arrives while another runs **stops the running one** (a
 * superseded solve is cancelled, not awaited) and waits only for it to reach its next slice; a
 * third that arrives meanwhile replaces the second, which is answered cancelled unrun. Every
 * request is answered, so a client never waits on work nobody will read.
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/analysisJob
 */

import { solveStatic, staticSolutionTransferables } from './fem/solveStatic.js'

/** @typedef {import('./fem/solveStatic.js').StaticProblem} StaticProblem */

/**
 * @typedef {object} AnalysisRunner
 * @property {(message: any) => void} handle Take one incoming message.
 */

/** @param {number} id */
const cancelledAnswer = (id) => ({ id, done: true, solution: { ok: false, cancelled: true, reason: 'The solve was cancelled before it started.' } })

/**
 * @param {(message: any, transfer?: Transferable[]) => void} post How to answer (the worker's `postMessage`).
 * @returns {AnalysisRunner}
 */
export function createAnalysisRunner(post) {
  /** @type {{ id: number, controller: AbortController } | null} */
  let running = null
  /** @type {{ id: number, solve: StaticProblem, options?: Record<string, unknown> } | null} */
  let waiting = null

  /** @param {{ id: number, solve: StaticProblem, options?: Record<string, unknown> }} request */
  async function run(request) {
    const { id } = request
    const controller = new AbortController()
    running = { id, controller }
    try {
      const solution = await solveStatic(request.solve, {
        ...plainOptions(request.options),
        signal: controller.signal,
        onProgress: (progress, detail) => post({ id, progress, detail }),
      })
      post({ id, done: true, solution }, staticSolutionTransferables(solution))
    } catch (error) {
      post({ id, error: error instanceof Error ? error.message : String(error) })
    } finally {
      running = null
    }
    const next = waiting
    waiting = null
    if (next !== null) void run(next)
  }

  return {
    handle(message) {
      const id = message?.id
      if (message?.cancel === true) {
        if (running !== null && running.id === id) running.controller.abort()
        else if (waiting?.id === id) {
          waiting = null
          post(cancelledAnswer(id))
        }
        return
      }
      if (message?.solve === undefined) return
      if (running === null) {
        void run(message)
        return
      }
      running.controller.abort()
      if (waiting !== null) post(cancelledAnswer(waiting.id))
      waiting = message
    },
  }
}

/**
 * @param {Record<string, unknown> | undefined} options
 * @returns {{ tolerance?: number, maxIterations?: number, formulation?: any, sliceMs?: number }}
 */
function plainOptions(options) {
  if (!options || typeof options !== 'object') return {}
  /** @param {unknown} v */
  const num = (v) => (typeof v === 'number' ? v : undefined)
  return {
    tolerance: num(options.tolerance),
    maxIterations: num(options.maxIterations),
    sliceMs: num(options.sliceMs),
    formulation: typeof options.formulation === 'string' ? options.formulation : undefined,
  }
}
