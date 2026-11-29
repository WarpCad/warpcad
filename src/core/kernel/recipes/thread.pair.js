// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `thread.pair` composite recipe — a threaded rod and the cutter that taps its mate, from
 * one record (TODO/ui-080).
 *
 * Parts **`rod`** (`thread.rod`'s record) and **`hole`** (`thread.hole`'s, translucent, a drill
 * part: `kernel/registry.js`'s `DRILL_PARTS`), so the two cannot drift apart: one Size, one
 * Pitch, one Clearance. The rod is on the origin; the cutter is moved along +X so that
 * {@link PAIR_GAP_MM} stays clear between them. Params are `./thread.common.js`'s.
 *
 * @module core/kernel/recipes/thread.pair
 */

import { CUTTER_COLOR, resolveThread } from './thread.common.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

const OP = 'thread.pair'

/** The clear space between the rod and the cutter, mm. */
export const PAIR_GAP_MM = 4

/** The pair's one cutting part, which drills (core-064). */
export const THREAD_PAIR_DRILL_PARTS = Object.freeze(['hole'])

/**
 * Expand a `thread.pair` document line into the records that define it.
 *
 * @param {Record<string, unknown>} params See `./thread.common.js`.
 * @param {unknown} [_tables] Unused.
 * @returns {OpRecord[]}
 * @throws {import('../../thread/profile.js').ThreadParameterError}
 */
export function pair(params, _tables) {
  const { params: resolved, dims } = resolveThread(params, { op: OP })
  const offsetMm = dims.majorDiameterMm + dims.clearanceMm + dims.chamferMm + PAIR_GAP_MM
  return [
    { id: 'rod', op: 'profile.thread', params: { side: 'external', ...resolved }, name: 'rod' },
    { id: 'cutter', op: 'profile.thread', params: { side: 'internal', ...resolved } },
    { id: 'hole', op: 'transform.translate', target: 'cutter', params: { vector: [offsetMm, 0, 0] }, name: 'hole', ...CUTTER_COLOR },
  ]
}
