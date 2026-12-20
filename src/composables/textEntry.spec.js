// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, ref } from 'vue'

import { shortcutBlocked } from './textEntry.js'
import { modalOpen, useFocusTrap } from './useFocusTrap.js'

/** `TODO/ui-196`: what a window-level shortcut leaves alone. */
describe('shortcutBlocked', () => {
  /** @type {import('vue').EffectScope[]} */
  const scopes = []
  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop()
    document.body.innerHTML = ''
  })

  /** @param {string} tag */
  const at = (tag) => {
    const element = document.body.appendChild(document.createElement(tag))
    return /** @type {KeyboardEvent} */ (/** @type {unknown} */ ({ target: element }))
  }

  const openTrap = () => {
    const open = ref(true)
    const scope = effectScope()
    scope.run(() => useFocusTrap(() => null, () => open.value))
    scopes.push(scope)
    return open
  }

  it('lets a shortcut through from a button with no modal open', () => {
    expect(modalOpen()).toBe(false)
    expect(shortcutBlocked(at('button'))).toBe(false)
  })

  it('blocks a text entry target', () => {
    expect(shortcutBlocked(at('input'))).toBe(true)
  })

  it('blocks every target while a modal is open, and stops when it closes', () => {
    const open = openTrap()
    expect(modalOpen()).toBe(true)
    expect(shortcutBlocked(at('button'))).toBe(true)
    open.value = false
    expect(modalOpen()).toBe(false)
    expect(shortcutBlocked(at('button'))).toBe(false)
  })

  it('stays blocked until the last of two stacked modals closes', () => {
    const first = openTrap()
    const second = openTrap()
    second.value = false
    expect(modalOpen()).toBe(true)
    first.value = false
    expect(modalOpen()).toBe(false)
  })
})
