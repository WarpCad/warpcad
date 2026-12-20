// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import TextInput from './TextInput.vue'

describe('TextInput (TODO/ui-115)', () => {
  it('shows the value and emits update:modelValue as the user types', async () => {
    const wrapper = mount(TextInput, { props: { modelValue: 'abc' } })
    const input = wrapper.get('input')
    expect(input.element.value).toBe('abc')
    await input.setValue('abcd')
    expect(wrapper.emitted('update:modelValue')).toEqual([['abcd']])
  })

  it('takes a type, and passes testid and placeholder through to the input', () => {
    const wrapper = mount(TextInput, {
      props: { type: 'password' },
      attrs: { 'data-testid': 'key', placeholder: 'sk-…' },
    })
    expect(wrapper.attributes('type')).toBe('password')
    expect(wrapper.attributes('data-testid')).toBe('key')
    expect(wrapper.attributes('placeholder')).toBe('sk-…')
  })

  it('is uncontrolled without a model value: it never sets the text, and the ref reads and clears it', async () => {
    const wrapper = mount(TextInput, { props: { type: 'password' }, attachTo: document.body })
    const input = wrapper.get('input')
    const vm = /** @type {any} */ (wrapper.vm)
    await input.setValue('secret')
    expect(vm.value).toBe('secret')
    await wrapper.setProps({ type: 'password' })
    expect(input.element.value).toBe('secret')
    vm.value = ''
    expect(input.element.value).toBe('')
    wrapper.unmount()
  })

  it('exposes focus() and select() and the element, and keeps attribute listeners', async () => {
    const onKeydown = vi.fn()
    const wrapper = mount(TextInput, { props: { modelValue: 'abc' }, attrs: { onKeydown }, attachTo: document.body })
    const vm = /** @type {any} */ (wrapper.vm)
    vm.focus()
    expect(document.activeElement).toBe(wrapper.get('input').element)
    expect(vm.el).toBe(wrapper.get('input').element)
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    expect(onKeydown).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('carries the mono and dense classes only when asked', () => {
    expect(mount(TextInput, { props: { mono: true, dense: true } }).classes()).toEqual(expect.arrayContaining(['text-input--mono', 'text-input--dense']))
    expect(mount(TextInput).classes()).toEqual(['text-input'])
  })

  it('invalid sets aria-invalid, and is absent otherwise (TODO/ui-198)', () => {
    expect(mount(TextInput, { props: { invalid: true } }).attributes('aria-invalid')).toBe('true')
    expect(mount(TextInput, { props: {} }).attributes('aria-invalid')).toBeUndefined()
  })
})
