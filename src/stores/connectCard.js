// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the **Connect an agent** card shows (`TODO/ai-058`). UI state only, never document state.
 *
 * The card shows when a live host was found (the bridge is not `unavailable`), no agent is
 * connected, the user has not pressed **Not now** this session, and no agent has ever connected on
 * this origin (remembered in `localStorage`; unreadable storage reads as "never").
 *
 * @module stores/connectCard
 */

import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { useAiChatStore } from './aiChat.js'

/** The `localStorage` key that remembers an agent has connected on this origin. */
export const CONNECTED_ONCE_KEY = 'warpcad.agentConnectedOnce'

/** @returns {boolean} */
function readSeen() {
  try {
    return globalThis.localStorage?.getItem(CONNECTED_ONCE_KEY) === '1'
  } catch {
    return false
  }
}

export const useConnectCardStore = defineStore('connectCard', () => {
  const chat = useAiChatStore()
  const dismissed = ref(false)
  const seen = ref(readSeen())

  watch(
    () => chat.bridge,
    (state) => {
      if (state !== 'connected') return
      seen.value = true
      try {
        globalThis.localStorage?.setItem(CONNECTED_ONCE_KEY, '1')
      } catch {
        // Storage blocked: the card simply returns next load.
      }
    },
    { immediate: true, flush: 'sync' }
  )

  /** The card is on offer: a host was found, nobody has connected yet, **Not now** not pressed. */
  const offered = computed(() => !dismissed.value && !seen.value)
  const visible = computed(() => offered.value && chat.bridge !== 'unavailable' && chat.bridge !== 'connected' && chat.bridge !== 'paused')

  /** **Not now**: hide for this session. */
  function dismiss() {
    dismissed.value = true
  }

  return { dismissed, seen, offered, visible, dismiss }
})
