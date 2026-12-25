// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A lightening's loads at unit size, so its layout does not depend on how large they are (`TODO/FIND-core-167`).
 *
 * In a linear analysis every movement and stress goes with the load, so the best layout is the same at 1 N and at
 * 300 N, and nothing in the optimiser is measured against a fixed size. Its arithmetic is rounded, though, and 100 N
 * rounds otherwise than 222 N. That first difference, about one part in 10¹³, grows as the steps go on: held to cuts,
 * a 60 × 20 × 30 mm block came out up to 20 % more stressed at one load than at another. So the loads are divided by
 * their largest component before anything is solved, and the figures multiplied back after.
 *
 * Proportional loads must then be the same numbers, not nearly the same: 0.6 of 222.411 N over 222.411 N is not
 * always 0.6. Each component is therefore rounded to a multiple of 2⁻³², about 2·10⁻¹⁰ of the largest, which is far
 * below what the solves are converged to (`fem/solveStatic.js`, 10⁻⁸).
 *
 * Only for loads that all grow together. One of a fixed size, such as the part's own weight, would have to be divided
 * by the same scale as the rest; there is none today.
 *
 * Framework-free and worker-safe. N.
 *
 * @module core/analysis/topopt/unitLoads
 */

/** @typedef {[number, number, number]} Vec3 */

/** Steps in the largest component. A power of two, so 1 and the simple shares of it (½, ¼) stay exact. */
const STEPS = 2 ** 32

/**
 * @template {{ forceN: Vec3 }} L
 * @param {readonly L[]} loads
 * @returns {{ loads: L[], scaleN: number }} The same loads with a largest component of 1, and what to multiply a
 *   movement or a stress by to have it at the loads given (work, by its square). Loads that are all zero, or not all
 *   finite numbers, come back as they are with a scale of 1, for the solver to refuse or answer.
 */
export function unitLoads(loads) {
  let scaleN = 0
  for (const load of loads) {
    const force = load?.forceN
    if (!Array.isArray(force) || force.length !== 3 || !force.every(Number.isFinite)) return { loads: [...loads], scaleN: 1 }
    for (const component of force) scaleN = Math.max(scaleN, Math.abs(component))
  }
  if (scaleN === 0) return { loads: [...loads], scaleN: 1 }
  return {
    loads: loads.map((load) => ({ ...load, forceN: /** @type {Vec3} */ (load.forceN.map((component) => Math.round((component / scaleN) * STEPS) / STEPS)) })),
    scaleN,
  }
}
