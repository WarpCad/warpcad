// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one question **ask once** (`TODO/io-056`): before the first write to, or delete of, a gist
 * or snippet that the open project names but this browser has never written. The publishers
 * (`gistPublish.js`, `snippetPublish.js`) await {@link ask}, so every entry point is covered;
 * `components/storage/WriteTargetDialog.vue` shows {@link pending} and answers.
 *
 * @module stores/targetConfirm
 */

import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

/**
 * @typedef {object} TargetQuestion
 * @property {'gist' | 'snippet'} kind
 * @property {'update' | 'stop'} action
 * @property {string} title The remote copy's own title, one plain line. Untrusted: render as text.
 * @property {string | null} updatedAt The remote copy's last change (ISO), when the service said.
 */

export const useTargetConfirmStore = defineStore('targetConfirm', () => {
  /** The question on screen, or `null`. */
  const pending = shallowRef(/** @type {TargetQuestion | null} */ (null))
  /** @type {((yes: boolean) => void) | null} */
  let settle = null

  /** Answer the question on screen; a no-op with none. @param {boolean} yes */
  function answer(yes) {
    const resolve = settle
    settle = null
    pending.value = null
    resolve?.(yes)
  }

  /**
   * Ask. A question already on screen is answered no first.
   *
   * @param {TargetQuestion} question
   * @returns {Promise<boolean>}
   */
  function ask(question) {
    answer(false)
    pending.value = question
    return new Promise((resolve) => {
      settle = resolve
    })
  }

  return { pending, ask, answer }
})
