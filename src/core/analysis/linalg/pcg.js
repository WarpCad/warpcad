// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Preconditioned conjugate gradient for symmetric positive-definite systems (`TODO/FIND-core-139`),
 * the solver a voxel stress analysis runs on.
 *
 * - **The matrix is a function.** The solver sees A only as `apply(x, out)` and, for the Jacobi
 *   preconditioner, its diagonal ({@link LinearOperator}). An assembled {@link import('./csr.js').CsrMatrix}
 *   (`csrOperator`) and a matrix-free element loop (a voxel mesh whose elements share one 24 × 24
 *   stiffness) both fit.
 * - **No per-iteration allocation.** Five vectors of the system's size are made once per solve; the
 *   loop runs on them in place (`CLAUDE.md`, Performance).
 * - **Progress and cancellation** take the shape the rest of `src/core` uses (`tilt.js`):
 *   `onProgress(fraction)` and an `AbortSignal`. A worker runs one job at a time and a synchronous
 *   loop never sees the message that would cancel it, so with a signal given the solver yields to
 *   the event loop every `sliceMs`, which lets a worker's `message` handler run and abort it. The
 *   kernel's other primitive still applies: a client can terminate the worker outright
 *   (`workerAsk.abandon`), and a latest-only queue refuses to start a superseded solve.
 * - **The answer transfers.** `x` is a `Float64Array` over a buffer of its own, so a worker posts it
 *   with `postMessage(result, [result.x.buffer])` and the main thread receives it without a copy
 *   (the lesson of `core-085` and `core-086`).
 *
 * Framework-free and worker-safe: imports only its siblings, no Node, DOM or framework globals.
 *
 * @module core/analysis/linalg/pcg
 */
import { axpy, dot, norm2, xpby } from './dense.js'

/** @typedef {import('./dense.js').LinearOperator} LinearOperator */

/**
 * Why the solve stopped:
 * - `converged`: the true residual ‖b − A·x‖ / ‖b‖ is below `tolerance`;
 * - `zero-rhs`: b = 0, so x = 0 with no iteration;
 * - `iteration-cap`: `maxIterations` ran out first (a singular or badly conditioned system);
 * - `not-positive-definite`: a search direction p had pᵀA·p ≤ 0, so A is not positive-definite
 *   (or p lies in its null space), and conjugate gradient cannot go on;
 * - `not-finite`: the residual became NaN or infinite;
 * - `cancelled`: the signal was aborted.
 *
 * @typedef {'converged' | 'zero-rhs' | 'iteration-cap' | 'not-positive-definite' | 'not-finite' | 'cancelled'} PcgReason
 */

/**
 * @typedef {object} PcgProgress
 * @property {number} iterations Iterations done so far.
 * @property {number} relativeResidual The recurrence's ‖r‖ / ‖b‖ (the true residual is checked at the end).
 */

/**
 * @typedef {object} PcgOptions
 * @property {number} [tolerance] Relative residual to reach, default 1e-8.
 * @property {number} [maxIterations] Default max(100, 2 × size).
 * @property {Float64Array} [x0] Starting guess, read and not changed. Default 0.
 * @property {'jacobi' | 'none' | ((r: Float64Array, z: Float64Array) => void)} [preconditioner]
 *   `jacobi` (the default) scales by the inverse diagonal, and falls back to none when the operator
 *   has no `diagonal`; a function writes M⁻¹·r into z.
 * @property {AbortSignal} [signal] Checked every iteration; aborting returns the iterate reached.
 * @property {(fraction: number, progress: PcgProgress) => void} [onProgress] Called about every
 *   `sliceMs`, and with 1 on convergence. The fraction is log(r₀ / r) over log(r₀ / target), the
 *   share of the residual's orders of magnitude covered so far.
 * @property {number} [sliceMs] How often to report progress and, with a signal, yield to the event
 *   loop. Default 100 ms.
 * @property {() => number} [now] The clock slices are timed by, in ms. Default `performance.now`.
 */

/**
 * @typedef {object} PcgResult
 * @property {Float64Array} x The solution (or the last iterate), in a buffer of its own: transferable.
 * @property {boolean} converged True for `converged` and `zero-rhs`.
 * @property {PcgReason} reason
 * @property {number} iterations
 * @property {number} relativeResidual The true ‖b − A·x‖ / ‖b‖ at the end; NaN when cancelled
 *   before the first iteration; 0 for `zero-rhs`.
 */

/** @returns {Promise<void>} Resolves after the event loop has run its waiting tasks (worker messages). */
export function yieldToEventLoop() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Solve A·x = b for a symmetric positive-definite A by preconditioned conjugate gradient.
 *
 * @param {LinearOperator} operator
 * @param {Float64Array} b Right-hand side, length `operator.size`; not changed.
 * @param {PcgOptions} [options]
 * @returns {Promise<PcgResult>} Never rejects for a system that fails to converge: the reason says
 *   why it stopped.
 * @throws {RangeError} (as a rejection) For `b` or `x0` of the wrong length.
 */
export async function solvePcg(operator, b, options = {}) {
  const n = operator.size
  if (b.length !== n) throw new RangeError(`solvePcg: b has length ${b.length}, the operator ${n}`)
  if (options.x0 !== undefined && options.x0.length !== n) throw new RangeError(`solvePcg: x0 has length ${options.x0.length}, the operator ${n}`)
  const tolerance = options.tolerance ?? 1e-8
  const maxIterations = options.maxIterations ?? Math.max(100, 2 * n)
  const sliceMs = options.sliceMs ?? 100
  const now = options.now ?? (() => performance.now())
  const { signal, onProgress } = options

  const x = new Float64Array(n)
  if (options.x0 !== undefined) x.set(options.x0)

  /** @param {PcgReason} reason @param {number} iterations @param {number} relativeResidual @returns {PcgResult} */
  const finish = (reason, iterations, relativeResidual) => ({
    x,
    converged: reason === 'converged' || reason === 'zero-rhs',
    reason,
    iterations,
    relativeResidual,
  })

  // A function, not a property read, so the type checker does not narrow `aborted` to its first value.
  const aborted = () => signal?.aborted === true
  if (aborted()) return finish('cancelled', 0, Number.NaN)
  const bNorm = norm2(b)
  if (bNorm === 0) {
    x.fill(0)
    onProgress?.(1, { iterations: 0, relativeResidual: 0 })
    return finish('zero-rhs', 0, 0)
  }

  const r = new Float64Array(n)
  const z = new Float64Array(n)
  const p = new Float64Array(n)
  const q = new Float64Array(n)
  const precondition = preconditionerFor(operator, options.preconditioner)

  /** r ← b − A·x, the true residual; returns ‖r‖. Uses q as scratch. */
  const trueResidual = () => {
    operator.apply(x, q)
    for (let i = 0; i < n; i++) r[i] = b[i] - q[i]
    return norm2(r)
  }

  const target = tolerance * bNorm
  let rNorm = trueResidual()
  if (rNorm < target) {
    onProgress?.(1, { iterations: 0, relativeResidual: rNorm / bNorm })
    return finish('converged', 0, rNorm / bNorm)
  }
  const logSpan = Math.log(rNorm / target)
  const startNorm = rNorm

  precondition(r, z)
  p.set(z)
  let rz = dot(r, z)
  let iterations = 0
  let sliceStart = now()
  /** @type {PcgReason} */
  let reason
  for (;;) {
    if (iterations >= maxIterations) { reason = 'iteration-cap'; break }
    operator.apply(p, q)
    const curvature = dot(p, q)
    if (!(curvature > 0)) { reason = Number.isFinite(curvature) ? 'not-positive-definite' : 'not-finite'; break }
    const alpha = rz / curvature
    axpy(alpha, p, x)
    axpy(-alpha, q, r)
    iterations++
    rNorm = norm2(r)
    if (!Number.isFinite(rNorm)) { reason = 'not-finite'; break }

    if (rNorm < target) {
      // The recurrence drifts from the true residual in floating point: confirm before stopping,
      // and if it has drifted, restart the directions from the true residual.
      rNorm = trueResidual()
      if (rNorm < target) { reason = 'converged'; break }
      precondition(r, z)
      p.set(z)
      rz = dot(r, z)
    } else {
      precondition(r, z)
      const rzNext = dot(r, z)
      xpby(z, rzNext / rz, p)
      rz = rzNext
    }

    if ((onProgress !== undefined || signal !== undefined) && now() - sliceStart >= sliceMs) {
      onProgress?.(Math.min(1, Math.max(0, Math.log(startNorm / rNorm) / logSpan)), { iterations, relativeResidual: rNorm / bNorm })
      // Let a waiting task (a worker's cancel message) run; the check below then hears it.
      if (signal !== undefined) await yieldToEventLoop()
      sliceStart = now()
    }
    if (aborted()) { reason = 'cancelled'; break }
  }

  const relativeResidual = reason === 'converged' ? rNorm / bNorm : trueResidual() / bNorm
  if (reason === 'converged') onProgress?.(1, { iterations, relativeResidual })
  return finish(reason, iterations, relativeResidual)
}

/**
 * @param {LinearOperator} operator
 * @param {PcgOptions['preconditioner']} choice
 * @returns {(r: Float64Array, z: Float64Array) => void} Writes M⁻¹·r into z.
 */
function preconditionerFor(operator, choice = 'jacobi') {
  if (typeof choice === 'function') return choice
  if (choice === 'jacobi' && operator.diagonal !== undefined) {
    const inverse = operator.diagonal()
    if (inverse.length !== operator.size) throw new RangeError(`solvePcg: the diagonal has length ${inverse.length}, the operator ${operator.size}`)
    // A zero or negative diagonal (an empty row, a matrix that is not positive-definite) is left
    // unscaled rather than divided by: the iteration then reports why it stopped.
    for (let i = 0; i < inverse.length; i++) inverse[i] = inverse[i] > 0 && Number.isFinite(inverse[i]) ? 1 / inverse[i] : 1
    return (r, z) => {
      for (let i = 0; i < r.length; i++) z[i] = inverse[i] * r[i]
    }
  }
  return (r, z) => { z.set(r) }
}
