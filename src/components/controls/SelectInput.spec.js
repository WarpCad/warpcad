// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import SelectInput from './SelectInput.vue'

describe('SelectInput (TODO/ui-115)', () => {
  it('is a native select that shows the model value and emits the chosen one', async () => {
    const wrapper = mount(SelectInput, {
      props: { modelValue: 'y' },
      slots: { default: '<option value="x">X</option><option value="y">Y</option>' },
      attrs: { 'data-testid': 'axis' },
    })
    expect(wrapper.element.tagName).toBe('SELECT')
    expect(wrapper.attributes('data-testid')).toBe('axis')
    expect(/** @type {HTMLSelectElement} */ (wrapper.element).value).toBe('y')
    await wrapper.setValue('x')
    expect(wrapper.emitted('update:modelValue')).toEqual([['x']])
  })

  it('carries the dense class only when asked, and keeps a passed value and change handler', async () => {
    const onChange = vi.fn()
    const wrapper = mount(SelectInput, {
      props: { dense: true },
      attrs: { value: 'y', onChange },
      slots: { default: '<option value="x">X</option><option value="y">Y</option>' },
    })
    expect(wrapper.classes()).toContain('select-input--dense')
    expect(/** @type {HTMLSelectElement} */ (wrapper.element).value).toBe('y')
    const select = /** @type {HTMLSelectElement} */ (wrapper.element)
    select.value = 'x'
    await wrapper.trigger('change')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(mount(SelectInput).classes()).not.toContain('select-input--dense')
  })

  it('reports a typed option value as that type, not as text', async () => {
    const wrapper = mount({
      components: { SelectInput },
      data: () => ({ model: 4 }),
      template: '<SelectInput v-model="model"><option :value="4">Pi 4</option><option :value="5">Pi 5</option></SelectInput>',
    })
    await wrapper.find('select').setValue(5)
    expect(/** @type {any} */ (wrapper.vm).model).toBe(5)
  })

  it('invalid sets aria-invalid, and is absent otherwise (TODO/ui-198)', () => {
    expect(mount(SelectInput, { props: { invalid: true } }).attributes('aria-invalid')).toBe('true')
    expect(mount(SelectInput, { props: {} }).attributes('aria-invalid')).toBeUndefined()
  })
})
