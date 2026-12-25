// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What pockets have to pass to stand in for a lightened mesh, and what they can be refused for (`./asPockets.js`,
 * `TODO/FIND-ai-086`). Apart from the solver, so the tool can put a refusal into words without loading it.
 *
 * @module core/analysis/topopt/pocketsGate
 */

/** How far over the mesh's peak the pockets' may be, as a share of it (OWNER.md Q305). */
export const MAX_OVER_MESH = 0.1
/** How far from a held or loaded face a stress counts, mm. */
export const CLEAR_MM = 5

/**
 * Everything a refusal can be for:
 *
 * - `shape`, `kept`, `along`, `span`: no axis can be cut along (`./cuts.js`); why the likeliest cannot.
 * - `layout`: the optimiser refused.
 * - `empty`, `cavity`, `open`, `volume`, `pieces`, `keptFace`: the fit refused (`./pockets.js`).
 * - `held`: the pockets take away the face it is held or loaded on.
 * - `solve`: the pocketed body could not be solved.
 * - `clear`: no part of it is {@link CLEAR_MM} clear of the held and loaded faces.
 * - `mesh`: the mesh could not be solved on the same cells.
 * - `stress`: over the gate.
 * - `time`: out of time.
 * - `cancelled`.
 */
export const POCKET_REFUSAL_CODES = Object.freeze(
  /** @type {const} */ (['shape', 'kept', 'along', 'span', 'layout', 'empty', 'cavity', 'open', 'volume', 'pieces', 'keptFace', 'held', 'solve', 'clear', 'mesh', 'stress', 'time', 'cancelled']),
)
/** @typedef {typeof POCKET_REFUSAL_CODES[number]} AsPocketsCode */


/**
 * Whether a peak may stand in for the mesh's. A figure that is not a positive number passes nothing.
 *
 * @param {number} clearMpa The pockets'.
 * @param {number} meshClearMpa
 * @returns {boolean}
 */
export function withinGate(clearMpa, meshClearMpa) {
  if (!(Number.isFinite(clearMpa) && clearMpa > 0 && Number.isFinite(meshClearMpa) && meshClearMpa > 0)) return false
  return clearMpa <= meshClearMpa * (1 + MAX_OVER_MESH) * (1 + 1e-12)
}

/**
 * What to multiply a stress by for the volume its cells got wrong, only ever against the pockets.
 *
 * A straight cut is the same in every layer of cells, so what its walls gain or lose by rounding does not average
 * out: a few percent of the volume at 60,000 cells. Where the pocketed part's cells hold more than it does its walls
 * are that much too thick, and the stress of a wall that bends goes with the square of its thickness, so its stress is
 * raised by that. Where the mesh's hold less than it does, the mesh's stress is too high, and it is lowered.
 *
 * @param {number} volumeError The cells' volume over the body's, less one.
 * @param {'pockets' | 'mesh'} whose
 * @returns {number} At least 1 for the pockets, at most 1 for the mesh.
 */
export function stressCorrection(volumeError, whose) {
  return (1 + (whose === 'pockets' ? Math.max(0, volumeError) : Math.min(0, volumeError))) ** 2
}
