// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `thread.nut` composite recipe — a hex or round collar with a real internal thread
 * (TODO/core-074).
 *
 * One record: `profile.thread` on the internal side with an `outer` collar, named **`nut`**.
 * It is the collar's prism less exactly the `thread.hole` cutter of the same params, but built
 * as **one walled stack of slices that have the thread as their hole** — never a 3D subtract, which
 * on a twisted bore is the boolean this kernel has failed to keep closed (`../thread.js`).
 *
 * Params: `./thread.common.js`'s, plus `shape` (`'hex'`, the default, corners on ±X, or
 * `'round'`) and `widthMm` (across flats, or the diameter). For a standard size that the nut
 * table (`../tables/nut-specs.js`, ISO 4032 metric and the imperial hex rows) has, `widthMm`
 * defaults to its across-flats and `lengthMm` to its height, so `{ size: 'm6' }` is a 10 mm,
 * 5.2 mm M6 nut; otherwise both are required. The wall between the internal major circle
 * (clearance included) and the flats must be at least `MIN_COLLAR_WALL_MM`. Axis local Z,
 * centred. No catalogue `ui` — `ui-080`.
 *
 * @module core/kernel/recipes/thread.nut
 */

import { nutSpecs } from '../tables/nut-specs.js'
import { MIN_COLLAR_WALL_MM, ThreadParameterError, collarWallMm } from '../../thread/profile.js'
import { THREAD_PARAMS, resolveThread } from './thread.common.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

const OP = 'thread.nut'

/** The params `thread.nut` takes: the thread's, then the collar's. */
export const NUT_PARAMS = Object.freeze([...THREAD_PARAMS, 'shape', 'widthMm'])

const SHAPES = Object.freeze(['hex', 'round'])

/**
 * The nut-table row for a thread size, under its metric key or its imperial `… hex` key.
 *
 * @param {unknown} size
 */
function nutRowOf(size) {
  if (typeof size !== 'string') return undefined
  const key = size.trim().toLowerCase()
  return nutSpecs[key] ?? nutSpecs[`${key} hex`]
}

/**
 * Expand a `thread.nut` document line into the record that builds it.
 *
 * @param {Record<string, unknown>} params See the module doc.
 * @param {unknown} [_tables] Unused.
 * @returns {OpRecord[]}
 * @throws {ThreadParameterError}
 */
export function nut(params, _tables) {
  const row = nutRowOf(params.size)
  const shape = params.shape ?? 'hex'
  if (!SHAPES.includes(/** @type {string} */ (shape))) {
    throw new ThreadParameterError(`${OP}: shape must be 'hex' or 'round', got ${String(shape)}`, 'shape')
  }
  const widthMm = params.widthMm ?? row?.acrossFlatsMm
  if (widthMm === undefined) {
    throw new ThreadParameterError(`${OP}: widthMm is required — the nut table has no row for this thread`, 'widthMm', 'thread/missing')
  }
  if (typeof widthMm !== 'number' || !Number.isFinite(widthMm) || !(widthMm > 0)) {
    throw new ThreadParameterError(`${OP}: widthMm must be a finite number of millimetres, more than 0, got ${String(widthMm)}`, 'widthMm')
  }
  /** @type {Record<string, unknown>} */
  const defaults = row === undefined ? {} : { lengthMm: row.heightMm }
  const resolved = resolveThread(params, { op: OP, extra: ['shape', 'widthMm'], defaults })
  const outer = { shape: /** @type {'hex' | 'round'} */ (shape), widthMm }
  const wallMm = collarWallMm(resolved.dims, outer)
  if (wallMm < MIN_COLLAR_WALL_MM - 1e-12) {
    throw new ThreadParameterError(
      `${OP}: a ${widthMm} mm ${shape === 'hex' ? 'across-flats' : 'round'} collar leaves a ${wallMm.toFixed(3)} mm wall round the thread — ` +
        `at least ${MIN_COLLAR_WALL_MM} mm is needed; widen widthMm`,
      'widthMm'
    )
  }
  return [{ id: 'nut', op: 'profile.thread', params: { side: 'internal', ...resolved.params, outer }, name: 'nut' }]
}
