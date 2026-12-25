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
 * - `{ id, optimise: problem, options }`: run `topopt/simp.js`'s `optimiseTopology(problem, options)`
 *   (`TODO/FIND-core-143`), with its plain-data options. Answered like a solve, its density, solid
 *   cells and surface transferred (`topologyTransferables`). With `options.decimateToleranceMm`
 *   (`TODO/ai-081`) the surface is decimated here too (`topopt/decimate.js`), so the collapse runs
 *   off the main thread and the answer carries `decimation`; with `options.faceMaps` as well
 *   (`TODO/FIND-core-153`) it is first moved onto the original's planes, and kept on them. A problem
 *   with a `cutAxis` (`TODO/FIND-core-154`) is held to straight cuts, and its `outline` is transferred too.
 * - `{ id, pockets: problem, options }` (`TODO/FIND-ai-086`): run `topopt/asPockets.js`'s
 *   `lightenAsPockets(problem, options)`: a layout, a fit and two stress solves an axis, all here, so nothing
 *   is given back unchecked. `options.budgetMs` ends it.
 * - `{ id, solve: problem, kind: 'modal', options }` (`TODO/ai-080`): run `fem/solveModal.js`'s
 *   `solveModal(problem, options)` instead; `options` may also carry `maxSteps`. Its mode shapes
 *   are transferred as a static solution's fields are.
 * - `{ id, cancel: true }`: stop that solve. It ends at its next slice and answers cancelled.
 *
 * Out:
 * - `{ id, progress, detail }`: a fraction 0 … 1 and `{ phase, iterations?, relativeResidual? }`
 *   (a modal solve's detail is `{ phase, steps?, change? }`).
 * - `{ id, done: true, solution }`: a solution or a refusal (a cancelled solve is a refusal with
 *   `cancelled: true`). A solution's field buffers are **transferred**, not copied
 *   (`staticSolutionTransferables`; the lesson of `core-085`).
 * - `{ id, error }`: the solve threw (a malformed problem), as a sentence.
 *
 * ## One at a time, newest first
 *
 * A worker runs one job, a solve or an optimisation. A job that arrives while another runs **stops the running one** (a
 * superseded solve is cancelled, not awaited) and waits only for it to reach its next slice; a
 * third that arrives meanwhile replaces the second, which is answered cancelled unrun. Every
 * request is answered, so a client never waits on work nobody will read.
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/analysisJob
 */

import { solveModal } from './fem/solveModal.js'
import { solveStatic, staticSolutionTransferables } from './fem/solveStatic.js'
import { asPocketsTransferables, lightenAsPockets } from './topopt/asPockets.js'
import { decimateTopologySurface } from './topopt/decimate.js'
import { optimiseTopology, topologyTransferables } from './topopt/simp.js'

/** @typedef {import('./fem/solveStatic.js').StaticProblem} StaticProblem */
/** @typedef {import('./topopt/simp.js').TopologyProblem} TopologyProblem */
/** @typedef {{ id: number, solve?: StaticProblem | ModalProblem, kind?: 'static' | 'modal', optimise?: TopologyProblem, pockets?: import('./topopt/asPockets.js').AsPocketsProblem, options?: Record<string, unknown> }} JobRequest */
/** @typedef {import('./fem/solveModal.js').ModalProblem} ModalProblem */
/** @typedef {import('./fem/solveModal.js').ModalSolveResult} ModalSolveResult */

/**
 * The buffers of a modal solution's mode shapes, for `postMessage(solution, transfer)`.
 *
 * @param {ModalSolveResult} solution
 * @returns {ArrayBuffer[]} Empty for a refusal.
 */
function modalSolutionTransferables(solution) {
  if (!solution.ok) return []
  /** @type {Set<ArrayBuffer>} */
  const buffers = new Set()
  for (const mode of [...solution.result.modes, ...solution.result.rigidBodyModes]) buffers.add(/** @type {ArrayBuffer} */ (mode.shape.buffer))
  return [...buffers]
}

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
  /** @type {JobRequest | null} */
  let waiting = null

  /** @param {JobRequest} request */
  async function run(request) {
    const { id } = request
    const controller = new AbortController()
    running = { id, controller }
    try {
      if (request.optimise !== undefined) {
        const optimised = await optimiseTopology(request.optimise, {
          ...plainTopologyOptions(request.options),
          signal: controller.signal,
          onProgress: (progress, detail) => post({ id, progress, detail }),
        })
        const solution = decimateTopologySurface(optimised, decimateToleranceOf(request.options), faceMapsOf(request.options))
        post({ id, done: true, solution }, topologyTransferables(solution))
      } else if (request.pockets !== undefined) {
        const solution = await lightenAsPockets(request.pockets, {
          ...plainPocketOptions(request.options),
          signal: controller.signal,
          onProgress: (progress, detail) => post({ id, progress, detail }),
        })
        post({ id, done: true, solution }, asPocketsTransferables(solution))
      } else {
        const options = {
          ...plainOptions(request.options),
          signal: controller.signal,
          onProgress: (/** @type {number} */ progress, /** @type {object} */ detail) => post({ id, progress, detail }),
        }
        if (request.kind === 'modal') {
          const solution = await solveModal(/** @type {ModalProblem} */ (request.solve), options)
          post({ id, done: true, solution }, modalSolutionTransferables(solution))
        } else {
          const solution = await solveStatic(/** @type {StaticProblem} */ (request.solve), options)
          post({ id, done: true, solution }, staticSolutionTransferables(solution))
        }
      }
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
      if (message?.solve === undefined && message?.optimise === undefined && message?.pockets === undefined) return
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
 * @returns {{ tolerance?: number, maxIterations?: number, maxSteps?: number, formulation?: any, sliceMs?: number }}
 */
function plainOptions(options) {
  if (!options || typeof options !== 'object') return {}
  /** @param {unknown} v */
  const num = (v) => (typeof v === 'number' ? v : undefined)
  return {
    tolerance: num(options.tolerance),
    maxIterations: num(options.maxIterations),
    maxSteps: num(options.maxSteps),
    sliceMs: num(options.sliceMs),
    formulation: typeof options.formulation === 'string' ? options.formulation : undefined,
  }
}

/**
 * The decimation tolerance an `optimise` request asks for, mm, or `undefined` for none.
 *
 * @param {Record<string, unknown> | undefined} options
 * @returns {number | undefined}
 */
export function decimateToleranceOf(options) {
  const value = options?.decimateToleranceMm
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

/**
 * The maps an `optimise` request asks its surface to be moved by before it is decimated, or `undefined`.
 *
 * @param {Record<string, unknown> | undefined} options
 * @returns {import('./topopt/extract.js').AxisMaps | undefined}
 */
export function faceMapsOf(options) {
  const value = options?.faceMaps
  return Array.isArray(value) && value.length === 3 ? /** @type {any} */ (value) : undefined
}

/**
 * @param {Record<string, unknown> | undefined} options
 * @returns {import('./topopt/asPockets.js').AsPocketsOptions}
 */
function plainPocketOptions(options) {
  /** @param {unknown} v */
  const num = (v) => (typeof v === 'number' ? v : undefined)
  return {
    budgetMs: num(options?.budgetMs),
    sliceMs: num(options?.sliceMs),
    designCellMm: num(options?.designCellMm),
    iterations: num(options?.iterations),
    checkCells: num(options?.checkCells),
  }
}

/**
 * @param {Record<string, unknown> | undefined} options
 * @returns {import('./topopt/simp.js').TopologyOptions}
 */
function plainTopologyOptions(options) {
  if (!options || typeof options !== 'object') return {}
  /** @param {unknown} v */
  const num = (v) => (typeof v === 'number' ? v : undefined)
  return {
    maxIterations: num(options.maxIterations),
    changeTolerance: num(options.changeTolerance),
    penalty: num(options.penalty),
    filterRadiusCells: num(options.filterRadiusCells),
    minStiffnessRatio: num(options.minStiffnessRatio),
    solveTolerance: num(options.solveTolerance),
    sliceMs: num(options.sliceMs),
    formulation: options.formulation === 'full' || options.formulation === 'incompatible' ? options.formulation : undefined,
    extract: typeof options.extract === 'boolean' ? options.extract : undefined,
    stressWeight: num(options.stressWeight),
  }
}
