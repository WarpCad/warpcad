// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One step's solve in the topology optimiser (`./simp.js`, `TODO/perf-014`): K·u = f with the stiffness of each cell as
 * the layout has it now, from full to 10⁹ times softer.
 *
 * Conjugate gradient preconditioned by multigrid (`../fem/multigrid.js`), set up afresh for these cells: that costs a
 * few iterations' time, and one left from an earlier step takes hundreds. When it cannot be set up or gets nowhere,
 * Jacobi's preconditioner has the rest. Either way the answer is to `tolerance` on the true residual.
 *
 * A layout held to cuts does not come here: it is one cell thick, and its factor (`../fem/factorStiffness.js`) is exact.
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/topopt/innerSolve
 */
import { createMultigrid } from '../fem/multigrid.js'
import { solvePcg } from '../linalg/pcg.js'

/** Smaller than for a single solve: it is factored at every step, and at 18,000 cells that was most of the set-up. */
const COARSEST_NODES = 1500
/** For a layout of thin walls ({@link createScaledSolver}'s caller): factoring 1,500 there took a quarter of the run, and 500 cost 5 iterations more a solve. */
export const THIN_COARSEST_NODES = 500
/** Tens are usual: more, and it is getting nowhere. */
const MULTIGRID_MAX_ITERATIONS = 300

/**
 * @typedef {object} ScaledSystem
 * @property {import('../mesh/grid.js').VoxelGrid} grid
 * @property {Float64Array} ke The 24 × 24 stiffness of a full cell.
 * @property {Float64Array} scale One a cell: the factors `operator` was assembled with.
 * @property {import('../fem/assemble.js').VoxelOperator} operator
 */

/**
 * @param {ScaledSystem} system
 * @param {Float64Array} b
 * @param {Pick<import('../linalg/pcg.js').PcgOptions, 'tolerance' | 'x0' | 'signal' | 'sliceMs'>} options
 * @param {typeof createMultigrid} [setUp] For a spec: one that fails.
 * @returns {Promise<import('../linalg/pcg.js').PcgResult>} `iterations` counts both preconditioners'.
 */
export async function solveScaled(system, b, options, setUp = createMultigrid) {
  return createScaledSolver(system, setUp)(b, options)
}

/**
 * The same for several right-hand sides with one step's stiffness: the preconditioner is set up once, at the first.
 *
 * @param {ScaledSystem} system Its `scale` must not change between the solves.
 * @param {typeof createMultigrid} [setUp]
 * @param {number} [coarsestNodes]
 * @returns {(b: Float64Array, options: Parameters<typeof solveScaled>[2]) => ReturnType<typeof solveScaled>}
 */
export function createScaledSolver({ grid, ke, scale, operator }, setUp = createMultigrid, coarsestNodes = COARSEST_NODES) {
  /** @type {Awaited<ReturnType<typeof createMultigrid>> | undefined} */
  let multigrid
  return async (b, options) => {
    multigrid ??= await setUp(grid, ke, operator, { elementScale: scale, coarsestNodes, signal: options.signal, sliceMs: options.sliceMs })
    if (!multigrid.ok) {
      if (multigrid.reason !== 'cancelled') return solvePcg(operator, b, options)
      return { x: Float64Array.from(options.x0 ?? new Float64Array(operator.size)), converged: false, reason: 'cancelled', iterations: 0, relativeResidual: Number.NaN }
    }
    const solved = await solvePcg(operator, b, { ...options, preconditioner: multigrid.precondition, maxIterations: MULTIGRID_MAX_ITERATIONS })
    if (solved.converged || solved.reason === 'cancelled') return solved
    // From where it got to, if it got anywhere.
    const x0 = solved.reason === 'iteration-cap' && solved.relativeResidual < 1 ? solved.x : options.x0
    const rest = await solvePcg(operator, b, { ...options, x0 })
    return { ...rest, iterations: solved.iterations + rest.iterations }
  }
}
