// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import TextArea from './TextArea.vue'

describe('TextArea (TODO/ui-185)', () => {
  it('is a textarea with the text-input class the styles restyle, showing the value and emitting edits', async () => {
    const wrapper = mount(TextArea, { props: { modelValue: 'abc' }, attrs: { rows: 4, 'data-testid': 'note', maxlength: 20 } })
    expect(wrapper.element.tagName).toBe('TEXTAREA')
    expect(wrapper.classes()).toContain('text-input')
    expect(wrapper.attributes('rows')).toBe('4')
    expect(wrapper.attributes('data-testid')).toBe('note')
    expect(wrapper.attributes('maxlength')).toBe('20')
    expect(/** @type {HTMLTextAreaElement} */ (wrapper.element).value).toBe('abc')
    await wrapper.setValue('abcd')
    expect(wrapper.emitted('update:modelValue')).toEqual([['abcd']])
  })

  it('takes a :value and listeners without a model, and exposes focus(), select(), value and el', async () => {
    const onKeydown = vi.fn()
    const wrapper = mount(TextArea, { attrs: { value: 'fixed', readonly: true, onKeydown }, attachTo: document.body })
    const vm = /** @type {any} */ (wrapper.vm)
    expect(vm.value).toBe('fixed')
    vm.focus()
    expect(document.activeElement).toBe(wrapper.element)
    expect(vm.el).toBe(wrapper.element)
    await wrapper.trigger('keydown', { key: 'Enter' })
    expect(onKeydown).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('carries the mono and fixed classes only when asked', () => {
    expect(mount(TextArea, { props: { mono: true, fixed: true } }).classes()).toEqual(expect.arrayContaining(['text-area--mono', 'text-area--fixed']))
    expect(mount(TextArea).classes()).not.toContain('text-area--mono')
    expect(mount(TextArea).classes()).not.toContain('text-area--fixed')
  })

  it('invalid sets aria-invalid, and is absent otherwise (TODO/ui-198)', () => {
    expect(mount(TextArea, { props: { invalid: true } }).attributes('aria-invalid')).toBe('true')
    expect(mount(TextArea, { props: {} }).attributes('aria-invalid')).toBeUndefined()
  })
})
