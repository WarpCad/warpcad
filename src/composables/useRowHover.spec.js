// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { PRESS_FOCUS_MS, useRowHover } from './useRowHover.js'

/** @returns {{ rules: ReturnType<typeof useRowHover>, unmount: () => void }} */
function mountRules() {
  let rules
  const wrapper = mount(
    defineComponent({
      setup() {
        rules = useRowHover()
        return () => h('div')
      },
    }),
    { attachTo: document.body },
  )
  return { rules, unmount: () => wrapper.unmount() }
}

/** A pointer event shaped as the rules read it. */
function pointer(pointerType, x = 0, y = 0) {
  return /** @type {PointerEvent} */ ({ pointerType, clientX: x, clientY: y })
}

/** A real pointerdown on the window, as the capture listener sees it. */
function press(pointerType, x, y) {
  const event = new MouseEvent('pointerdown', { clientX: x, clientY: y, bubbles: true })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  document.body.dispatchEvent(event)
}

describe('useRowHover', () => {
  afterEach(() => vi.restoreAllMocks())

  describe('isRealMouse', () => {
    it('accepts a mouse', () => {
      const { rules, unmount } = mountRules()
      expect(rules.isRealMouse(pointer('mouse', 5, 5))).toBe(true)
      unmount()
    })

    it('rejects touch and pen', () => {
      const { rules, unmount } = mountRules()
      expect(rules.isRealMouse(pointer('touch'))).toBe(false)
      expect(rules.isRealMouse(pointer('pen'))).toBe(false)
      unmount()
    })

    it('rejects the phantom mouse within 2 px of a touch, and a pen', () => {
      const { rules, unmount } = mountRules()
      press('touch', 100, 100)
      expect(rules.isRealMouse(pointer('mouse', 100, 100))).toBe(false)
      expect(rules.isRealMouse(pointer('mouse', 101, 99))).toBe(false)
      press('pen', 200, 200)
      expect(rules.isRealMouse(pointer('mouse', 200, 201))).toBe(false)
      unmount()
    })

    it('accepts a mouse 2 px or more away, and forgets the phantom after it', () => {
      const { rules, unmount } = mountRules()
      press('touch', 100, 100)
      expect(rules.isRealMouse(pointer('mouse', 102, 100))).toBe(true)
      expect(rules.isRealMouse(pointer('mouse', 100, 100))).toBe(true)
      unmount()
    })

    it('a mouse press never makes a phantom', () => {
      const { rules, unmount } = mountRules()
      press('mouse', 50, 50)
      expect(rules.isRealMouse(pointer('mouse', 50, 50))).toBe(true)
      unmount()
    })

    it('stops listening on unmount', () => {
      const { rules, unmount } = mountRules()
      unmount()
      press('touch', 10, 10)
      expect(rules.isRealMouse(pointer('mouse', 10, 10))).toBe(true)
    })
  })

  describe('focus', () => {
    it('is keyboard focus when nothing was pressed', () => {
      const { rules, unmount } = mountRules()
      expect(rules.isKeyboardFocus()).toBe(true)
      unmount()
    })

    it('is a press\'s own focus within PRESS_FOCUS_MS of the press', () => {
      const now = vi.spyOn(performance, 'now').mockReturnValue(10_000)
      const { rules, unmount } = mountRules()
      rules.notePress()
      now.mockReturnValue(10_000 + PRESS_FOCUS_MS - 1)
      expect(rules.isKeyboardFocus()).toBe(false)
      unmount()
    })

    it('is keyboard focus again after PRESS_FOCUS_MS', () => {
      const now = vi.spyOn(performance, 'now').mockReturnValue(10_000)
      const { rules, unmount } = mountRules()
      rules.notePress()
      now.mockReturnValue(10_000 + PRESS_FOCUS_MS)
      expect(rules.isKeyboardFocus()).toBe(true)
      unmount()
    })
  })
})
