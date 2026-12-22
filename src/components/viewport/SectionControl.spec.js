// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — DOM test doubles.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import SectionControl from './SectionControl.vue'
import SectionPanel from './SectionPanel.vue'
import { resetOverlayStack, useOverlayStack } from '../../composables/useOverlayStack.js'
import { useSectionViewStore } from '../../stores/sectionView.js'

enableAutoUnmount(afterEach)

/**
 * The Section control (`TODO/ui-175`) and Escape (`TODO/ui-183`): the cut is a persistent mode on
 * the overlay stack, so a transient overlay opened over it takes the first Escape.
 */

/** @param {Element | Window} [target] */
function pressEscape(target = document.body) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

/** @type {ReturnType<typeof useSectionViewStore>} */
let section

beforeEach(() => {
  setActivePinia(createPinia())
  section = useSectionViewStore()
  section.bounds = [
    [0, 0, 0],
    [10, 10, 10],
  ]
})

afterEach(() => resetOverlayStack())

describe('SectionControl', () => {
  it('has no toggle of its own: the Section button is in the navigation controls', () => {
    const wrapper = mount(SectionControl)
    expect(wrapper.find('[data-testid="section-toggle"]').exists()).toBe(false)
  })

  it('shows the chip while a cut is on, and Shift+S toggles it', async () => {
    const wrapper = mount(SectionControl, { attachTo: document.body })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'S', shiftKey: true, bubbles: true, cancelable: true }))
    await nextTick()
    expect(section.on).toBe(true)
    expect(wrapper.find('[data-testid="section-chip"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('does not draw the panel itself', async () => {
    const wrapper = mount(SectionControl)
    section.toggle()
    await nextTick()
    expect(wrapper.find('[data-testid="section-panel"]').exists()).toBe(false)
  })

  it('turns the cut off on Escape when nothing else is open', async () => {
    mount(SectionControl)
    section.toggle()
    await nextTick()
    expect(pressEscape().defaultPrevented).toBe(true)
    expect(section.on).toBe(false)
  })

  it('leaves the cut on while a transient overlay is open, whichever opened first', async () => {
    mount(SectionControl)
    section.toggle()
    await nextTick()
    // Opened AFTER Section, and BEFORE it in a second case: Section is below it both times.
    const menu = { open: true }
    const { effectScope, reactive } = await import('vue')
    const state = reactive(menu)
    effectScope().run(() => useOverlayStack(() => state.open, () => (state.open = false)))
    await nextTick()
    pressEscape()
    expect(state.open).toBe(false)
    expect(section.on).toBe(true)
    pressEscape()
    expect(section.on).toBe(false)
  })

  it('Escape in the offset field ends the edit and keeps the cut; the next Escape turns it off', async () => {
    // The panel is a sibling now (it opens beside the navigation controls): mount both.
    const wrapper = mount({ components: { SectionControl, SectionPanel }, template: '<div><SectionControl /><SectionPanel /></div>' }, { attachTo: document.body })
    section.toggle()
    await nextTick()
    const field = wrapper.get('[data-testid="section-offset-mm"]')
    field.element.focus()
    field.element.value = '1.5'
    await field.trigger('input')
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    field.element.dispatchEvent(event)
    await nextTick()
    expect(section.on).toBe(true)
    field.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(section.on).toBe(false)
    wrapper.unmount()
  })
})
