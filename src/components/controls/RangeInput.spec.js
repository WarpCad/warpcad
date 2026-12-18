// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import RangeInput from './RangeInput.vue'

describe('RangeInput (TODO/ui-185)', () => {
  it('is a range input that shows the model and emits it as a number', async () => {
    const wrapper = mount(RangeInput, { props: { modelValue: 40 }, attrs: { min: 5, max: 100, step: 5, 'data-testid': 'opacity', 'aria-label': 'Opacity' } })
    const input = /** @type {HTMLInputElement} */ (wrapper.element)
    expect(input.type).toBe('range')
    expect(input.value).toBe('40')
    expect(wrapper.attributes('data-testid')).toBe('opacity')
    expect(wrapper.attributes('aria-label')).toBe('Opacity')
    await wrapper.setValue(55)
    expect(wrapper.emitted('update:modelValue')).toEqual([[55]])
  })

  it('without a model it takes :value and an @input listener', async () => {
    const onInput = vi.fn()
    const wrapper = mount(RangeInput, { attrs: { value: 3, min: 0, max: 10, onInput } })
    expect(/** @type {HTMLInputElement} */ (wrapper.element).value).toBe('3')
    await wrapper.trigger('input')
    expect(onInput).toHaveBeenCalledTimes(1)
  })
})
