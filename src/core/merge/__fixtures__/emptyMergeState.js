// SPDX-License-Identifier: AGPL-3.0-or-later
import { emptyRegisters } from '../state.js'

/**
 * A merge state with nothing in it, for the merge specs. The app builds its states from a document
 * and never starts from nothing, so this lives with the specs (`TODO/core-131`).
 *
 * @param {string | null} [projectId]
 * @returns {import('../state.js').MergeState}
 */
export function emptyMergeState(projectId = null) {
  return {
    projectId,
    entries: new Map(),
    dead: new Map(),
    registers: emptyRegisters(),
    parts: new Map(),
    viewHidden: new Map(),
    prompts: new Map(),
  }
}
