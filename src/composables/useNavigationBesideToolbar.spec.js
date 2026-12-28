// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useNavigationBesideToolbar } from './useNavigationBesideToolbar.js'

/** @type {import('vue').EffectScope[]} */
const scopes = []

/** jsdom lays nothing out, so each part says where it is. @param {Record<string, string>} attributes @param {Partial<DOMRect>} box */
function part(attributes, box) {
  const element = document.createElement('div')
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  element.getBoundingClientRect = () => /** @type {DOMRect} */ (box)
  document.body.append(element)
  return element
}

/** A 320px phone view whose toolbar ends at 163, covered from `coveredTop` down. @param {number} coveredTop */
function view(coveredTop) {
  part({ 'data-testid': 'viewport' }, { left: 0 })
  part({ 'data-testid': 'operations-toolbar' }, { right: 154, bottom: 163, width: 146 })
  part({ class: 'viewport__covered' }, { top: coveredTop })
}

async function start() {
  const isOpen = ref(true)
  const scope = effectScope()
  scopes.push(scope)
  const left = /** @type {import('vue').Ref<number | null>} */ (scope.run(() => useNavigationBesideToolbar(() => isOpen.value)))
  await nextTick()
  return { isOpen, left }
}

describe('useNavigationBesideToolbar (TODO/ui-237)', () => {
  const realResizeObserver = globalThis.ResizeObserver
  beforeEach(() => {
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

  it('docks the toggle 8px past the toolbar when the lifted toggle would reach it, and lets go once closed', async () => {
    view(188) // lifted, the toggle would start at 136
    const { isOpen, left } = await start()
    expect(left.value).toBe(162)
    isOpen.value = false
    await nextTick()
    expect(left.value).toBeNull()
  })

  it('leaves the toggle lifted where it clears the toolbar by 4px', async () => {
    view(219) // lifted, the toggle starts at 167
    expect((await start()).left.value).toBeNull()
  })

  it('docks it on a phone held sideways, whatever room is below the toolbar', async () => {
    window.matchMedia = /** @type {any} */ (() => ({ matches: true }))
    view(400)
    expect((await start()).left.value).toBe(162)
    delete (/** @type {any} */ (window).matchMedia)
  })

  it('leaves it where there is no toolbar', async () => {
    part({ 'data-testid': 'viewport' }, { left: 0 })
    expect((await start()).left.value).toBeNull()
  })
})
