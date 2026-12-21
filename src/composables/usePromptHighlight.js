// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/ui-092`, part 3: what the Prompts view and the Inspector's **Made by… ›** link share —
 * a request's live parts, read from the document store's prompt index (never a lineage walk in
 * a component), and a writer for the hover highlight that only ever clears what it lit itself.
 *
 * @module composables/usePromptHighlight
 */

import { computed, onBeforeUnmount } from 'vue'

import { isBodyDrawn } from '../core/visibility.js'
import { useDocumentStore } from '../stores/document.js'
import { useHoverHighlightStore } from '../stores/hoverHighlight.js'

/**
 * One live part of a request, as a Prompts view row lists it.
 *
 * @typedef {object} PromptPart
 * @property {string} bodyId
 * @property {import('../core/prompt.js').PromptRole} role
 * @property {string} name
 * @property {boolean} drawn `false` when the user hid it (`TODO/ui-089`): it lights nothing.
 */

/**
 * A request's parts, from `documentStore.promptIndex` (built once per document version).
 *
 * @returns {{
 *   partsOf: (promptId: string) => PromptPart[],
 *   drawnIdsOf: (promptIds: readonly string[]) => string[],
 * }}
 */
export function usePromptParts() {
  const documentStore = useDocumentStore()
  const bodiesById = computed(() => new Map(documentStore.bodies.map((body) => [body.id, body])))

  /** @param {string} promptId */
  function partsOf(promptId) {
    const entries = documentStore.promptIndex.byPrompt.get(promptId) ?? []
    /** @type {PromptPart[]} */
    const parts = []
    for (const { bodyId, role } of entries) {
      const body = bodiesById.value.get(bodyId)
      if (!body) continue
      parts.push({ bodyId, role, name: body.name, drawn: isBodyDrawn(body) })
    }
    return parts
  }

  /** @param {readonly string[]} promptIds */
  function drawnIdsOf(promptIds) {
    /** @type {Set<string>} */
    const ids = new Set()
    for (const promptId of promptIds) for (const part of partsOf(promptId)) if (part.drawn) ids.add(part.bodyId)
    return [...ids]
  }

  return { partsOf, drawnIdsOf }
}

/**
 * What a prompt surface wants lit: one body (a part row), several (a request), or nothing.
 *
 * @typedef {{ bodyId: string } | { bodyIds: readonly string[] } | null} PromptHighlight
 */

/**
 * Write the hover highlight for one prompt surface. Only what this surface lit is ever cleared:
 * the object list and the repair dialog share the store. Clears itself on unmount.
 *
 * When a row may light is `useRowHover`'s question, not this writer's.
 *
 * @returns {{ show: (want: PromptHighlight) => void, clear: () => void }}
 */
export function usePromptHighlight() {
  const hover = useHoverHighlightStore()
  /** Whether this surface's set is the one lit; the store may prune it to a new value. */
  let ownsMany = false
  /** @type {string | null} The body this surface lit as the single target. */
  let ownTarget = null

  /** @param {PromptHighlight} want */
  function show(want) {
    if (want === null) {
      clear()
      return
    }
    if ('bodyId' in want) {
      dropMany()
      hover.setHover(want.bodyId)
      ownTarget = hover.target?.bodyId === want.bodyId ? want.bodyId : null
      return
    }
    dropTarget()
    if (want.bodyIds.length === 0) {
      dropMany()
      return
    }
    hover.setHoverMany(want.bodyIds)
    ownsMany = hover.many !== null
  }

  function dropMany() {
    if (ownsMany && hover.many !== null) hover.clearHoverMany()
    ownsMany = false
  }

  function dropTarget() {
    if (ownTarget !== null) hover.clearHover({ bodyId: ownTarget, partName: null })
    ownTarget = null
  }

  function clear() {
    dropMany()
    dropTarget()
  }

  onBeforeUnmount(clear)

  return { show, clear }
}
