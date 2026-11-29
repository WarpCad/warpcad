// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `thread.hole` composite recipe — an internal-thread **cutter**, meant to be subtracted
 * from a body to tap it (TODO/core-074).
 *
 * One record: `profile.thread` on the internal side, named **`hole`** — the solid a
 * `thread.rod` of the same params would be, grown by `clearanceMm` normal to every flank,
 * crest and root (`../../thread/profile.js`). Subtract it and the rod of the same record
 * screws in with that gap. Drawn translucent (`CUTTER_COLOR`). Axis local Z, centred, as `thread.rod`. `chamferMm` flares both
 * ends into a 45° countersink (the hole's lead-in). Make it longer than the body it taps so its
 * end faces are clear of the body's.
 *
 * `hole` is a **drill part** (`kernel/registry.js`'s `DRILL_PARTS`, the core-064 rule in
 * `src/core/booleanConsumes.js`): a Subtract that names the cutter's `hole` part leaves the
 * cutter in the scene, so one cutter taps several bodies, as one Raspberry Pi drills four
 * holes. A Subtract with the whole cutter uses it up, like any body. (`hardware.bolt`'s `tap`
 * is still used up: acceptance scenario 5.)
 *
 * The Library row and fields are `../../thread/catalogue.js`'s.
 *
 * @module core/kernel/recipes/thread.hole
 */

import { CUTTER_COLOR, resolveThread } from './thread.common.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

const OP = 'thread.hole'

/** The cutter's one part, which drills (core-064). */
export const THREAD_HOLE_DRILL_PARTS = Object.freeze(['hole'])

/**
 * Expand a `thread.hole` document line into the record that builds it.
 *
 * @param {Record<string, unknown>} params See `./thread.common.js`.
 * @param {unknown} [_tables] Unused.
 * @returns {OpRecord[]}
 * @throws {import('../../thread/profile.js').ThreadParameterError}
 */
export function hole(params, _tables) {
  const resolved = resolveThread(params, { op: OP })
  return [{ id: 'hole', op: 'profile.thread', params: { side: 'internal', ...resolved.params }, name: 'hole', ...CUTTER_COLOR }]
}
