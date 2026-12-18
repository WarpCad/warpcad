// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — test doubles.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'

import ColorOpacity from './ColorOpacity.vue'
import { useColorPreviewStore } from '../../stores/colorPreview.js'
import { useDocumentStore } from '../../stores/document.js'

enableAutoUnmount(afterEach)

const THEME = 0x9fc0e8

/**
 * `TODO/ui-174` — the Opacity slider and See-through chip. Pinned here: preview while dragging,
 * one record on release, the chip's two states, the clamp before the store, and that a hidden
 * part's control is off. Reachability is `e2e/color-opacity.e2e.js`.
 */
describe('ColorOpacity (TODO/ui-174)', () => {
  let pinia
  let doc

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    doc = useDocumentStore()
    doc.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [10, 10, 10] } })
  })

  const mountControl = (props = {}) =>
    mount(ColorOpacity, { props: { bodyId: 'cube', name: 'Cube 1', themeColor: THEME, ...props }, global: { plugins: [pinia] } })
  const overrides = () => doc.raw.bodies()[0].colorOverrides
  const slider = (wrapper) => wrapper.get('[data-testid="color-opacity"]')
  const chip = (wrapper) => wrapper.get('[data-testid="color-see-through"]')
  const readout = (wrapper) => wrapper.get('[data-testid="color-opacity-value"]').text()

  async function drive(wrapper, value, type) {
    const input = slider(wrapper)
    input.element.value = String(value)
    await input.trigger(type)
  }

  it('is a 10 to 100 slider in steps of 5, reading 100 % on an untouched body', () => {
    const wrapper = mountControl()
    expect(slider(wrapper).attributes()).toMatchObject({ type: 'range', min: '10', max: '100', step: '5' })
    expect(slider(wrapper).element.value).toBe('100')
    expect(readout(wrapper)).toBe('100 %')
    expect(chip(wrapper).attributes('aria-pressed')).toBe('false')
  })

  it('previews on input and writes one record on change', async () => {
    const wrapper = mountControl()
    const before = doc.raw.records.length
    await drive(wrapper, 60, 'input')
    await drive(wrapper, 45, 'input')
    expect(doc.raw.records.length).toBe(before)
    expect(useColorPreviewStore().colorAlpha).toBeCloseTo(0.45, 12)
    expect(readout(wrapper)).toBe('45 %')
    await drive(wrapper, 45, 'change')
    expect(doc.raw.records.length).toBe(before + 1)
    // `TODO/FIND-ai-073`: no colour of its own, so none is written and the theme keeps colouring it.
    expect(overrides()).toEqual([{ colorAlpha: 0.45 }])
    expect(useColorPreviewStore().isActive).toBe(false)
  })

  it('clamps an out-of-range value before it reaches the store', async () => {
    const wrapper = mountControl()
    // jsdom clamps a range input's value itself, so hand the handler a raw one.
    Object.defineProperty(slider(wrapper).element, 'value', { value: '2', writable: true, configurable: true })
    await slider(wrapper).trigger('input')
    expect(useColorPreviewStore().colorAlpha).toBeCloseTo(0.1, 12)
    await slider(wrapper).trigger('change')
    expect(overrides()).toEqual([{ colorAlpha: 0.1 }])
  })

  it('See-through sets 30 %, and goes back to 100 % from anything below it', async () => {
    const wrapper = mountControl()
    await chip(wrapper).trigger('click')
    expect(overrides()).toEqual([{ colorAlpha: 0.3 }])
    expect(readout(wrapper)).toBe('30 %')
    expect(chip(wrapper).attributes('aria-pressed')).toBe('true')
    await chip(wrapper).trigger('click')
    expect(overrides()).toEqual([{ colorAlpha: 1 }])
    expect(readout(wrapper)).toBe('100 %')
    await drive(wrapper, 60, 'change')
    await chip(wrapper).trigger('click')
    expect(overrides()).toEqual([{ colorAlpha: 1 }])
  })

  it('a cancelled touch drag drops the preview', async () => {
    const wrapper = mountControl()
    await drive(wrapper, 40, 'input')
    await slider(wrapper).trigger('pointercancel')
    expect(useColorPreviewStore().isActive).toBe(false)
    expect(readout(wrapper)).toBe('100 %')
    expect(overrides()).toBeUndefined()
  })

  it('is off for a hidden part, and says why', () => {
    const wrapper = mountControl({ hidden: true })
    expect(slider(wrapper).attributes('disabled')).toBeDefined()
    expect(chip(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="color-opacity-note"]').text()).toMatch(/hidden part/i)
  })
})
