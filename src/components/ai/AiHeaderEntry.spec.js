// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
/**
 * `TODO/testing-062` — on a phone with the live bridge, the Assistant is a row of the grouped AI
 * menu. Choosing a row removes it, so focus has to be handed to the menu's trigger before the sheet
 * opens: the sheet's focus trap returns focus to whatever had it, and a removed row sends it to
 * `<body>`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

import AiHeaderEntry from './AiHeaderEntry.vue'
import { useAiChatStore } from '../../stores/aiChat.js'
import { useAssistantStore } from '../../stores/assistant.js'

/** @type {import('@vue/test-utils').VueWrapper | null} */
let wrapper = null

beforeEach(() => {
  setActivePinia(createPinia())
  window.matchMedia = vi.fn(() => /** @type {any} */ ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  useAiChatStore().bridge = 'enabled'
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the grouped AI menu', () => {
  it.each([
    ['assistant-button', 'open'],
    ['live-mcp-button', 'openConnect'],
  ])('has focus on its trigger when %s opens its sheet', async (row, action) => {
    const assistant = useAssistantStore()
    /** @type {Element | null} */
    let focused = null
    vi.spyOn(assistant, /** @type {any} */ (action)).mockImplementation(() => {
      focused = document.activeElement
    })
    wrapper = mount(AiHeaderEntry, { attachTo: document.body })
    await wrapper.get('[data-testid="ai-menu-button"]').trigger('click')
    const button = wrapper.get(`[data-testid="${row}"]`)
    ;/** @type {HTMLElement} */ (button.element).focus()
    await button.trigger('click')
    await flushPromises()

    expect(focused).toBe(wrapper.get('[data-testid="ai-menu-button"]').element)
  })
})
