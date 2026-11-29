// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `thread.rod` composite recipe — an external helical thread: a threaded rod, stud or boss
 * (TODO/core-074).
 *
 * One record: `profile.thread` on the external side (the basic profile, no clearance), named
 * **`rod`**. Axis local Z, centred, mid-length at Z = 0, the first crest on +X at the bottom
 * face. The params are `./thread.common.js`'s; `clearanceMm` is accepted (so a rod and its
 * `thread.hole` can share one record) and changes nothing here. The Library row and Inspector
 * fields are `../../thread/catalogue.js`'s.
 *
 * @module core/kernel/recipes/thread.rod
 */

import { resolveThread } from './thread.common.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

const OP = 'thread.rod'

/**
 * Expand a `thread.rod` document line into the record that builds it.
 *
 * @param {Record<string, unknown>} params See `./thread.common.js`.
 * @param {unknown} [_tables] Unused — the pitch table is imported, not injected.
 * @returns {OpRecord[]}
 * @throws {import('../../thread/profile.js').ThreadParameterError}
 */
export function rod(params, _tables) {
  const resolved = resolveThread(params, { op: OP })
  return [{ id: 'rod', op: 'profile.thread', params: { side: 'external', ...resolved.params }, name: 'rod' }]
}
