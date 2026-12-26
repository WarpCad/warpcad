// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the topology optimiser's loop (`./simp.js`) minimises, and its gradient: from the design
 * densities through the density filter, the projection (only when the layout is held to straight cuts,
 * `./cuts.js`) and the overhang filter to the physical densities, then the compliance and, for cuts,
 * the stress. One implementation for both kinds of run, and one the specs can check against finite
 * differences.
 *
 * ## The projection
 *
 * Wang, Lazarov & Sigmund, "On projection methods, convergence and robust formulations in topology
 * optimization", Struct. Multidisc. Optim. 43 (2011) 767–784, eq. 9 with η = 0.5: a smooth step that
 * turns the filter's grey edges into an outline. `beta` is its sharpness; 1 is nearly a straight line.
 *
 * Framework-free and worker-safe; allocates only when created.
 *
 * @module core/analysis/topopt/objective
 */

import { powOf, tanhOf } from './sameMaths.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('../fem/assemble.js').VoxelOperator} VoxelOperator */
/** @typedef {import('./filters.js').DensityFilter} DensityFilter */
/** @typedef {import('./filters.js').OverhangFilter} OverhangFilter */
/** @typedef {import('./cuts.js').StressNorm} StressNorm */

/**
 * @typedef {object} ObjectiveInput
 * @property {VoxelGrid} grid
 * @property {Float64Array} ke The shared 24 × 24 element stiffness.
 * @property {VoxelOperator} operator Assembled with `scale`.
 * @property {Float64Array} scale One an element: the stiffness factors {@link Objective.setScale} writes.
 * @property {Uint8Array} passive One an element: 1 is always solid.
 * @property {DensityFilter} [filter] Of the grid's cells; not with `field`.
 * @property {OverhangFilter | null} [overhang]
 * @property {DesignField} [field] What a design is, when it is not a density a cell (`./columns.js`).
 * @property {number} minStiffness E_min / E.
 * @property {{ norm: StressNorm, weight: number } | null} [strength] Weigh the stress in: the loop then
 *   minimises ln C + weight · ln(norm), and `dc` is that gradient times C.
 */

/**
 * The way from the design densities to the printed ones, one a cell, and the gradient's way back.
 *
 * @typedef {object} DesignField
 * @property {number} size Densities in a design.
 * @property {(design: Float64Array, beta: number | null, xi: Float64Array) => void} apply Fill `xi`; no projection for a `beta` of `null`.
 * @property {(gXi: Float64Array, out: Float64Array) => void} backward Of the design last given to `apply`.
 */

/** @typedef {(rhs: Float64Array) => Promise<Float64Array | null>} AdjointSolve `null` when it gave up. */

/**
 * @typedef {object} Objective
 * @property {Float64Array} xi The physical densities, one an element.
 * @property {Float64Array} dc The gradient over the design densities, one a design.
 * @property {Float64Array} dv The volume's gradient over the design densities.
 * @property {(beta: number | null) => void} sharpen Set the projection's sharpness; `null` (the start): no projection.
 * @property {(design: Float64Array) => number} physical Fill `xi` from a design; returns its sum.
 * @property {(penalty: number) => void} setScale Fill `scale` from `xi`.
 * @property {(u: Float64Array, penalty: number, solve?: AdjointSolve) => Promise<number | null>} evaluate Fill
 *   `dc` and `dv` for the displacement `u` of the densities last given to `physical`; returns the
 *   compliance, or `null` when the adjoint solve gave up. Without `solve` the stress is left out.
 * @property {() => number} stressNorm The last stress norm, 0 when it was left out.
 */

/**
 * @param {ObjectiveInput} input
 * @returns {Objective}
 */
export function createObjective(input) {
  const { grid, ke, operator, scale, passive, minStiffness } = input
  const strength = input.strength ?? null
  const elements = grid.elementCount
  const field = input.field ?? createCellField(input)
  const xi = new Float64Array(elements)
  const dcXi = new Float64Array(elements)
  const dvXi = new Float64Array(elements)
  const dc = new Float64Array(field.size)
  const dv = new Float64Array(field.size)
  const stressXi = new Float64Array(strength === null ? 0 : elements)
  const local = new Float64Array(24)
  /** @type {number | null} */
  let beta = null
  let norm = 0

  return {
    xi,
    dc,
    dv,
    sharpen(value) { beta = value },
    stressNorm: () => norm,
    physical(design) {
      field.apply(design, beta, xi)
      let sum = 0
      for (let e = 0; e < elements; e++) sum += xi[e]
      return sum
    },
    setScale(penalty) {
      for (let e = 0; e < elements; e++) scale[e] = minStiffness + powOf(xi[e], penalty) * (1 - minStiffness)
    },
    async evaluate(u, penalty, solve) {
      // Strain energy of each cell at unit stiffness factor, and the compliance.
      let compliance = 0
      for (let e = 0; e < elements; e++) {
        for (let j = 0; j < 24; j++) {
          const c = operator.elementDofs[e * 24 + j]
          local[j] = c < 0 ? 0 : u[c]
        }
        let energy = 0
        for (let i = 0; i < 24; i++) {
          let s = 0
          for (let j = 0; j < 24; j++) s += ke[i * 24 + j] * local[j]
          energy += local[i] * s
        }
        compliance += scale[e] * energy
        dcXi[e] = passive[e] === 1 ? 0 : -penalty * powOf(xi[e], penalty - 1) * (1 - minStiffness) * energy
        dvXi[e] = passive[e] === 1 ? 0 : 1
      }
      norm = 0
      if (strength !== null && solve !== undefined) {
        const value = await strength.norm(u, xi, penalty, 1 - minStiffness, solve, stressXi)
        if (value === null) return null
        norm = value
        // A norm of 0 is a part with no cell clear of its ends: stiffness alone.
        if (norm > 0) for (let e = 0; e < elements; e++) if (passive[e] === 0) dcXi[e] += (strength.weight * compliance * stressXi[e]) / norm
      }
      field.backward(dcXi, dc)
      field.backward(dvXi, dv)
      return compliance
    },
  }
}

/**
 * The field of a layout with one density a cell.
 *
 * @param {Pick<ObjectiveInput, 'grid' | 'passive' | 'filter' | 'overhang'>} input
 * @returns {DesignField}
 */
function createCellField({ grid, passive, filter, overhang = null }) {
  if (filter === undefined) throw new Error('createObjective: a density filter or a field is needed')
  const elements = grid.elementCount
  const rho = new Float64Array(elements)
  const slope = new Float64Array(elements)
  const gRho = new Float64Array(elements)
  let sharp = false
  return {
    size: elements,
    apply(design, beta, xi) {
      sharp = beta !== null
      filter.apply(design, rho)
      if (beta !== null) {
        const half = tanhOf(beta / 2)
        for (let e = 0; e < elements; e++) {
          const t = tanhOf(beta * (rho[e] - 0.5))
          rho[e] = (half + t) / (2 * half)
          slope[e] = (beta * (1 - t * t)) / (2 * half)
        }
      }
      if (overhang !== null) overhang.apply(rho, xi)
      else for (let e = 0; e < elements; e++) xi[e] = passive[e] === 1 ? 1 : rho[e]
    },
    backward(gXi, out) {
      if (overhang !== null) overhang.backward(gXi, gRho)
      else gRho.set(gXi)
      if (sharp) for (let e = 0; e < elements; e++) gRho[e] *= slope[e]
      filter.backward(gRho, out)
    },
  }
}
