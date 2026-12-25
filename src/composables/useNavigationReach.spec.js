// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useNavigationReach } from './useNavigationReach.js'

/** @type {import('vue').EffectScope[]} */
const scopes = []

/** jsdom lays nothing out, so each part says where it is. @param {string} testid @param {number} top @param {Element} parent */
function part(testid, top, parent = document.body) {
  const element = document.createElement('div')
  element.dataset.testid = testid
  element.getBoundingClientRect = () => /** @type {DOMRect} */ ({ top, height: 40 })
  parent.append(element)
  return element
}

/** @param {boolean} open */
function start(open) {
  const isOpen = ref(open)
  const scope = effectScope()
  scopes.push(scope)
  const reach = /** @type {import('vue').Ref<number>} */ (scope.run(() => useNavigationReach(() => isOpen.value)))
  return { isOpen, reach }
}

describe('useNavigationReach (TODO/ui-221)', () => {
  const realResizeObserver = globalThis.ResizeObserver
  beforeEach(() => {
    window.innerHeight = 900
    globalThis.ResizeObserver = /** @type {any} */ (
      class {
        observe() {}
        disconnect() {}
      }
    )
  })
  afterEach(() => {
    scopes.splice(0).forEach((scope) => scope.stop())
    document.body.replaceChildren()
    globalThis.ResizeObserver = realResizeObserver
  })

  it('is how far up from the window’s foot the controls reach, and 0 once closed', async () => {
    part('navigation-chrome', 688)
    const { isOpen, reach } = start(true)
    await nextTick()
    expect(reach.value).toBe(212)
    isOpen.value = false
    await nextTick()
    expect(reach.value).toBe(0)
  })

  it('counts the gear menu that opens above the pad', async () => {
    const chrome = part('navigation-chrome', 688)
    const { reach } = start(true)
    await nextTick()
    const menu = part('nav-settings-panel', 400, chrome)
    await new Promise((resolve) => setTimeout(resolve))
    expect(reach.value).toBe(500)
    menu.remove()
    await new Promise((resolve) => setTimeout(resolve))
    expect(reach.value).toBe(212)
  })

  it('is 0 where there are no controls', async () => {
    const { reach } = start(true)
    await nextTick()
    expect(reach.value).toBe(0)
  })
})
