// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAiChatStore } from './aiChat.js'
import { CONNECTED_ONCE_KEY, useConnectCardStore } from './connectCard.js'

/** @type {Record<string, string>} */
let store
beforeEach(() => {
  setActivePinia(createPinia())
  store = {}
  globalThis.localStorage = /** @type {Storage} */ (/** @type {unknown} */ ({ getItem: (/** @type {string} */ k) => store[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { store[k] = v } }))
})

describe('connect card store (TODO/ai-058)', () => {
  it('shows when a host was found (dev, preview, native), not when unavailable', () => {
    const chat = useAiChatStore()
    const card = useConnectCardStore()
    chat.bridge = 'unavailable'
    expect(card.visible).toBe(false)
    for (const state of ['idle', 'enabled', 'off', 'expired']) {
      chat.bridge = /** @type {any} */ (state)
      expect(card.visible).toBe(true)
    }
  })

  it('Not now hides it for the session', () => {
    const chat = useAiChatStore()
    chat.bridge = 'idle'
    const card = useConnectCardStore()
    card.dismiss()
    expect(card.visible).toBe(false)
  })

  it('the first connection hides it and is remembered; a reload does not bring it back', async () => {
    const chat = useAiChatStore()
    chat.bridge = 'idle'
    const card = useConnectCardStore()
    chat.bridge = 'connected'
    await nextTick()
    expect(card.visible).toBe(false)
    expect(store[CONNECTED_ONCE_KEY]).toBe('1')
    // A reload: a new store, the same localStorage.
    setActivePinia(createPinia())
    useAiChatStore().bridge = 'idle'
    expect(useConnectCardStore().visible).toBe(false)
  })

  it('Not now returns on the next load until an agent has connected', () => {
    const chat = useAiChatStore()
    chat.bridge = 'idle'
    useConnectCardStore().dismiss()
    setActivePinia(createPinia())
    useAiChatStore().bridge = 'idle'
    expect(useConnectCardStore().visible).toBe(true)
  })
})
