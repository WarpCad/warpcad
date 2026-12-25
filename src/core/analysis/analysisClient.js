// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Main-thread client for the stress-analysis worker (`TODO/FIND-core-141`), after the pattern of
 * `kernel/evaluationClient.js`: one long-lived worker, made on first use, a factory seam for tests,
 * and the same answer on the main thread when no worker can be made.
 *
 * ## One stream, newest wins
 *
 * {@link solveStaticOffThread} and {@link solveModalOffThread} (`TODO/ai-080`) share one stream. A
 * call made while an earlier one is outstanding
 * **supersedes** it: the earlier promise resolves `superseded` at once, and the worker is told to
 * stop that solve (it ends at its next slice; it is never awaited). An aborted `signal` resolves
 * `cancelled` at once and tells the worker the same. Progress arrives through `onProgress`.
 *
 * ## Transfer
 *
 * The answer's fields (displacement, stress, von Mises, …) are transferred from the worker, never
 * copied, and arrive as plain `Float64Array`s: keep them out of reactive state (`CLAUDE.md`,
 * Performance). The problem is copied by default, since a caller may solve the same grid again
 * with another load; `transfer: true` hands the grid's buffers over instead (they detach here).
 *
 * ## The fallback
 *
 * No `Worker` (Node, where the unit suite and the MCP server run), a worker that cannot be built or
 * never loads: the solve runs on this thread through the same `solveStatic`, which still yields
 * every slice, so it can be cancelled and the page still paints between slices. A worker that dies
 * mid-solve refuses that solve; the next call makes a fresh worker.
 *
 * @module core/analysis/analysisClient
 */

import { decimateToleranceOf, faceMapsOf } from './analysisJob.js'
import { solveModal } from './fem/solveModal.js'
import { solveStatic } from './fem/solveStatic.js'
import { lightenAsPockets } from './topopt/asPockets.js'
import { decimateTopologySurface } from './topopt/decimate.js'
import { optimiseTopology } from './topopt/simp.js'

/** @typedef {import('./fem/solveStatic.js').StaticProblem} StaticProblem */
/** @typedef {import('./fem/solveStatic.js').StaticSolveResult} StaticSolveResult */
/** @typedef {import('./fem/solveStatic.js').SolveDetail} SolveDetail */
/** @typedef {import('./fem/hex8.js').Hex8Formulation} Hex8Formulation */

/** @typedef {import('./fem/solveModal.js').ModalProblem} ModalProblem */
/** @typedef {import('./fem/solveModal.js').ModalSolveResult} ModalSolveResult */

/** @typedef {import('./topopt/simp.js').TopologyProblem} TopologyProblem */
/** @typedef {import('./topopt/simp.js').TopologyOutcome & { decimation?: { method: string, toleranceMm: number, trianglesBefore: number, trianglesAfter: number } }} OptimiseOutcome */

/** @typedef {import('./topopt/asPockets.js').AsPocketsProblem} AsPocketsProblem */
/** @typedef {import('./topopt/asPockets.js').AsPockets | import('./topopt/asPockets.js').AsPocketsRefusal | { ok: false, reason: string, code?: undefined, cancelled?: true, superseded?: true }} OffThreadPocketsResult */

/** @typedef {{ ok: false, superseded: true, reason: string }} Superseded */
/** @typedef {StaticSolveResult | Superseded} OffThreadResult */
/** @typedef {ModalSolveResult | Superseded} OffThreadModalResult */
/** @typedef {OptimiseOutcome | Superseded} OffThreadOptimiseResult */

/**
 * @typedef {object} OffThreadOptions
 * @property {AbortSignal} [signal] Aborting it resolves the call `cancelled`.
 * @property {(fraction: number, detail: any) => void} [onProgress] A static solve's detail is a
 *   {@link SolveDetail}; a modal solve's is `{ phase, steps?, change? }`.
 * @property {boolean} [transfer] Hand the grid's buffers to the worker instead of copying them.
 * @property {number} [tolerance]
 * @property {number} [maxIterations]
 * @property {Hex8Formulation} [formulation]
 * @property {number} [sliceMs]
 * @property {number} [maxSteps] Modal only: subspace steps.
 * @property {number} [changeTolerance] Optimise only (`TODO/ai-081`): core-143's stopping rule.
 * @property {number} [stressWeight] Optimise only, with a `cutAxis`: the stress against the stiffness.
 * @property {number} [decimateToleranceMm] Optimise only: decimate the surface to this, mm
 *   (`topopt/decimate.js`), in the worker.
 * @property {import('./topopt/extract.js').AxisMaps} [faceMaps] Optimise only, with `decimateToleranceMm`:
 *   move the surface onto these planes first and keep it on them (`TODO/FIND-core-153`).
 * @property {number} [budgetMs] Pockets only: when to stop, ms from the start.
 */

/**
 * @typedef {object} AnalysisClientDependencies
 * @property {(() => Worker | null) | null} [makeWorker] Constructs the worker; may throw or return
 *   `null` for none. Default: the real module worker when `Worker` exists.
 * @property {{ designCellMm?: number, iterations?: number, checkCells?: number }} [pocketOptions] Coarser cells and fewer
 *   steps for {@link pocketsOffThread}, where a spec needs it to finish and not to be right.
 */

/** @type {AnalysisClientDependencies} */
let dependencies = {}
/** @type {Worker | null} */
let worker = null
let workerReady = false
let unavailable = false
let nextId = 0

/**
 * @typedef {object} Outstanding
 * @property {number} id
 * @property {(result: any, answered?: boolean) => void} finish
 * @property {OffThreadOptions['onProgress']} onProgress
 * @property {(() => void) | null} retryHere Solve on this thread instead, if the worker never loaded; `null` once the problem was transferred.
 */

/** @type {Outstanding | null} */
let outstanding = null

/**
 * Replace how the worker is made (the test seam, `CLAUDE.md`: mock the worker at the boundary).
 * `null` restores the default. Any worker in use is terminated.
 *
 * @param {AnalysisClientDependencies | null} next
 * @returns {void}
 */
export function setAnalysisClientDependencies(next) {
  worker?.terminate()
  worker = null
  workerReady = false
  unavailable = false
  outstanding = null
  dependencies = next ?? {}
}

/** @returns {Worker | null} */
function resolveWorker() {
  if (unavailable) return null
  if (worker) return worker
  try {
    const made =
      dependencies.makeWorker !== undefined && dependencies.makeWorker !== null
        ? dependencies.makeWorker()
        : typeof Worker === 'undefined'
          ? null
          : // The form Vite understands in both the dev server and the production build.
            new Worker(new URL('./analysis.worker.js', import.meta.url), { type: 'module', name: 'warpcad-analysis' })
    if (made === null) {
      unavailable = true
      return null
    }
    worker = made
  } catch {
    unavailable = true
    return null
  }
  workerReady = false
  worker.addEventListener('message', onMessage)
  worker.addEventListener('error', onError)
  return worker
}

/** @param {MessageEvent} event */
function onMessage(event) {
  const data = event.data ?? {}
  if (data.ready === true) {
    workerReady = true
    return
  }
  const current = outstanding
  if (current === null || data.id !== current.id) return
  if (data.progress !== undefined) current.onProgress?.(data.progress, data.detail ?? { phase: 'solve' })
  else if (data.done === true) current.finish(data.solution, true)
  else if (data.error !== undefined) current.finish({ ok: false, reason: `The analysis could not run: ${data.error}` }, true)
}

/** A worker that never loaded: solve here from now on. One that died solving: refuse that solve. */
function onError() {
  const loaded = workerReady
  worker?.terminate()
  worker = null
  workerReady = false
  if (!loaded) unavailable = true
  const current = outstanding
  if (current === null) return
  if (!loaded && current.retryHere !== null) current.retryHere()
  else current.finish({ ok: false, reason: 'The analysis worker stopped unexpectedly; try again.' }, true)
}

/**
 * The buffers of a problem's typed arrays, each once.
 *
 * @param {StaticProblem | ModalProblem | TopologyProblem} problem
 * @returns {ArrayBuffer[]}
 */
function problemBuffers(problem) {
  /** @type {Set<ArrayBuffer>} */
  const buffers = new Set()
  /** @param {unknown} a */
  const add = (a) => {
    if (ArrayBuffer.isView(a) && a.buffer instanceof ArrayBuffer) buffers.add(a.buffer)
  }
  const g = problem.grid
  for (const a of [g.occupancy, g.elementCell, g.elementNodes, g.nodeOfLattice, g.latticeOfNode]) add(a)
  for (const s of problem.supports ?? []) add(s.nodes)
  for (const l of /** @type {StaticProblem} */ (problem).loads ?? []) add(l.nodes)
  for (const m of /** @type {ModalProblem} */ (problem).pointMasses ?? []) add(m.nodes)
  add(/** @type {TopologyProblem} */ (problem).kept)
  return [...buffers]
}

/**
 * Solve a static problem in the analysis worker (or on this thread when there is none). Never
 * rejects: a refusal, a cancel or a superseded call resolves with `ok: false` and a reason.
 *
 * @param {StaticProblem} problem
 * @param {OffThreadOptions} [options]
 * @returns {Promise<OffThreadResult>}
 */
export function solveStaticOffThread(problem, options = {}) {
  return solveOffThread('static', problem, options)
}

/**
 * Natural frequencies and mode shapes (`fem/solveModal.js`) in the analysis worker, or on this
 * thread when there is none (`TODO/ai-080`). The same stream as {@link solveStaticOffThread}: a
 * newer call of either kind supersedes it. Never rejects.
 *
 * @param {ModalProblem} problem
 * @param {OffThreadOptions} [options]
 * @returns {Promise<OffThreadModalResult>}
 */
export function solveModalOffThread(problem, options = {}) {
  return solveOffThread('modal', problem, options)
}

/**
 * Topology optimisation (`topopt/simp.js`, core-143) in the analysis worker, its surface decimated
 * there when `decimateToleranceMm` is given, or both on this thread when there is no worker
 * (`TODO/ai-081`). The same stream as the solves: a newer call of any kind supersedes it. Never
 * rejects. A problem with a `cutAxis` is held to straight-through cuts and answers with an `outline`
 * (`TODO/FIND-core-154`).
 *
 * @param {TopologyProblem} problem
 * @param {OffThreadOptions} [options]
 * @returns {Promise<OffThreadOptimiseResult>}
 */
export function optimiseOffThread(problem, options = {}) {
  return solveOffThread('optimise', problem, options)
}

/**
 * A lightening as pockets cut straight through the original, checked against the mesh (`topopt/asPockets.js`,
 * `TODO/FIND-ai-086`), in the analysis worker or on this thread when there is none. The same stream as the solves.
 * Never rejects. The problem is copied: `transfer` is not heard.
 *
 * @param {AsPocketsProblem} problem
 * @param {OffThreadOptions} [options]
 * @returns {Promise<OffThreadPocketsResult>}
 */
export function pocketsOffThread(problem, options = {}) {
  return solveOffThread('pockets', problem, { ...options, transfer: false })
}

/**
 * @param {'static' | 'modal' | 'optimise' | 'pockets'} kind
 * @param {StaticProblem | ModalProblem | TopologyProblem | AsPocketsProblem} problem
 * @param {OffThreadOptions} options
 * @returns {Promise<any>}
 */
function solveOffThread(kind, problem, options) {
  const { signal, onProgress } = options
  if (outstanding !== null) {
    const previous = outstanding
    previous.finish({ ok: false, superseded: true, reason: 'A newer analysis replaced this one before it finished.' })
  }
  if (signal?.aborted) return Promise.resolve({ ok: false, cancelled: true, reason: 'The solve was cancelled before it started.' })
  const solveOptions =
    kind === 'optimise'
      ? {
          maxIterations: options.maxIterations,
          changeTolerance: options.changeTolerance,
          formulation: options.formulation,
          sliceMs: options.sliceMs,
          stressWeight: options.stressWeight,
          decimateToleranceMm: options.decimateToleranceMm,
          faceMaps: options.faceMaps,
        }
      : kind === 'pockets'
      ? { budgetMs: options.budgetMs, sliceMs: options.sliceMs, ...dependencies.pocketOptions }
      : {
          tolerance: options.tolerance,
          maxIterations: options.maxIterations,
          formulation: options.formulation,
          sliceMs: options.sliceMs,
          ...(kind === 'modal' ? { maxSteps: options.maxSteps } : {}),
        }

  return new Promise((resolve) => {
    const id = (nextId += 1)
    /** Aborts a solve running on this thread, when it came to that. */
    const local = new AbortController()
    let settled = false
    /** @param {any} result @param {boolean} [answered] True when the worker gave this answer. */
    const finish = (result, answered = false) => {
      if (settled) return
      settled = true
      signal?.removeEventListener('abort', onAbort)
      if (outstanding?.id === id) {
        // Settled here first (superseded, cancelled): tell the worker to stop that solve.
        if (!answered) worker?.postMessage({ id, cancel: true })
        outstanding = null
      }
      local.abort()
      resolve(result)
    }
    const onAbort = () => finish({ ok: false, cancelled: true, reason: 'The solve was cancelled before it finished.' })
    signal?.addEventListener('abort', onAbort)

    const here = () => {
      /** @type {Promise<any>} */
      const running =
        kind === 'optimise'
          ? optimiseTopology(/** @type {TopologyProblem} */ (problem), { ...solveOptions, signal: local.signal, onProgress }).then((outcome) =>
              decimateTopologySurface(outcome, decimateToleranceOf(solveOptions), faceMapsOf(solveOptions)),
            )
          : kind === 'pockets'
          ? lightenAsPockets(/** @type {AsPocketsProblem} */ (problem), { ...solveOptions, signal: local.signal, onProgress })
          : kind === 'modal'
            ? solveModal(/** @type {ModalProblem} */ (problem), { ...solveOptions, signal: local.signal, onProgress })
            : solveStatic(/** @type {StaticProblem} */ (problem), { ...solveOptions, signal: local.signal, onProgress })
      running.then(finish, (error) =>
        finish({ ok: false, reason: `The analysis could not run: ${error instanceof Error ? error.message : String(error)}` }),
      )
    }
    const active = resolveWorker()
    if (active === null) {
      outstanding = { id, finish, onProgress, retryHere: null }
      here()
      return
    }
    const transfer = options.transfer === true ? problemBuffers(/** @type {StaticProblem} */ (problem)) : []
    outstanding = { id, finish, onProgress, retryHere: transfer.length > 0 ? null : here }
    active.postMessage(
      kind === 'optimise' || kind === 'pockets' ? { id, [kind]: problem, options: solveOptions } : { id, solve: problem, ...(kind === 'modal' ? { kind } : {}), options: solveOptions },
      transfer,
    )
  })
}
