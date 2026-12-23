// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The lumped mass of a voxel mesh (`TODO/FIND-core-142`), for the modal solver (`./solveModal.js`).
 *
 * Each cell's mass, ρ·h³, goes an eighth to each of its eight corners, so the mass matrix is
 * diagonal: one figure a node, the same on all three axes. A lumped mass is the usual partner of a
 * low-order brick in a vibration solve: it keeps the eigenproblem's mass side trivial to apply and
 * to invert, and on a regular mesh it lowers the frequencies a little where the stiffness's
 * discretisation raises them (Cook, Malkus, Plesha & Witt, Concepts and Applications of Finite
 * Element Analysis, 4th ed. (Wiley, 2002), §11.3).
 *
 * A point mass (a motor, a battery) is added to a set of nodes, spread by the area each node
 * carries over the whole cell faces the set covers, as `./assemble.js` spreads a load; a set that
 * covers no whole face shares it equally. Its rotary inertia is left out.
 *
 * Units: tonnes, the mass unit of the N–mm–MPa system (1 N = 1 t·mm/s²); density in tonnes per
 * mm³. Framework-free and worker-safe (`CLAUDE.md`, Project Structure).
 *
 * @module core/analysis/fem/mass
 */

import { distributeForce } from './assemble.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */

/**
 * Grams to tonnes: 1 g = 1e-6 t.
 *
 * @param {number} grams
 * @returns {number} tonnes
 */
export function gramsToTonnes(grams) {
  return grams * 1e-6
}

/**
 * Each node's share of the body's mass.
 *
 * @param {VoxelGrid} grid
 * @param {number} densityTonnePerMm3 ρ, t/mm³ (1.24 g/cm³ is 1.24e-9 t/mm³).
 * @returns {Float64Array} One a node, tonnes.
 * @throws {RangeError} For a density that is not a positive finite number.
 */
export function lumpedMassTonnes(grid, densityTonnePerMm3) {
  if (!(Number.isFinite(densityTonnePerMm3) && densityTonnePerMm3 > 0)) {
    throw new RangeError(`mass: the density must be a positive number of t/mm³, got ${densityTonnePerMm3}`)
  }
  const share = (densityTonnePerMm3 * grid.cellSizeMm ** 3) / 8
  const mass = new Float64Array(grid.nodeCount)
  const nodes = grid.elementNodes
  for (let i = 0; i < nodes.length; i++) mass[nodes[i]] += share
  return mass
}

/**
 * Add a point mass, spread over a set of nodes, into each node's mass.
 *
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes Node numbers, not empty.
 * @param {number} massTonnes The whole point mass, t (> 0).
 * @param {Float64Array} nodeMassTonnes One a node; added to.
 * @returns {{ byArea: boolean }} True when it went by area over whole cell faces; false when shared equally.
 * @throws {RangeError} For an empty set, a node not in the grid, or a mass that is not a positive finite number.
 */
export function addPointMassTonnes(grid, nodes, massTonnes, nodeMassTonnes) {
  if (!(Number.isFinite(massTonnes) && massTonnes > 0)) throw new RangeError(`mass: a point mass must be a positive number of tonnes, got ${massTonnes}`)
  if (!nodes || nodes.length === 0) throw new RangeError('mass: a point mass needs at least one node')
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    if (!(Number.isInteger(n) && n >= 0 && n < grid.nodeCount)) throw new RangeError(`mass: node ${n} is not in the grid (0 … ${grid.nodeCount - 1})`)
  }
  // The same spread as a load: a "force" of the mass along x, read back off the x components.
  const spread = new Float64Array(grid.nodeCount * 3)
  const { byArea } = distributeForce(grid, nodes, [massTonnes, 0, 0], spread)
  for (let n = 0; n < grid.nodeCount; n++) nodeMassTonnes[n] += spread[3 * n]
  return { byArea }
}
