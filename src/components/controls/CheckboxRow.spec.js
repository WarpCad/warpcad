// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import CheckboxRow from './CheckboxRow.vue'

describe('CheckboxRow (TODO/ui-185)', () => {
  it('is a label around a checkbox and the slot text; attributes go to the input, class to the row', () => {
    const wrapper = mount(CheckboxRow, {
      attrs: { class: 'mine', 'data-testid': 'box', disabled: true },
      slots: { default: 'Keep direction' },
    })
    expect(wrapper.element.tagName).toBe('LABEL')
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['checkbox-row', 'mine']))
    expect(wrapper.text()).toBe('Keep direction')
    const input = wrapper.get('input')
    expect(input.attributes('type')).toBe('checkbox')
    expect(input.attributes('data-testid')).toBe('box')
    expect(input.attributes('disabled')).toBeDefined()
    expect(wrapper.attributes('data-testid')).toBeUndefined()
  })

  it('takes a v-model: a boolean for one box', async () => {
    const wrapper = mount(CheckboxRow, { props: { modelValue: false, 'onUpdate:modelValue': () => {} }, slots: { default: 'Public' } })
    await wrapper.get('input').setValue(true)
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  })

  it('takes an array model with a value, and a radio group model', async () => {
    const group = mount(CheckboxRow, { props: { modelValue: ['a'], 'onUpdate:modelValue': () => {} }, attrs: { value: 'b' } })
    await group.get('input').setValue(true)
    expect(group.emitted('update:modelValue')).toEqual([[['a', 'b']]])

    const radio = mount(CheckboxRow, { props: { modelValue: 'secret', type: 'radio', 'onUpdate:modelValue': () => {} }, attrs: { value: 'public', name: 'who' } })
    expect(radio.get('input').attributes('type')).toBe('radio')
    await radio.get('input').setValue(true)
    expect(radio.emitted('update:modelValue')).toEqual([['public']])
  })

  it('without a model it is driven by :checked and @change, and row-attrs land on the label', async () => {
    const onChange = vi.fn()
    const wrapper = mount(CheckboxRow, {
      props: { rowAttrs: { 'data-testid': 'row', title: 'Why' } },
      attrs: { checked: true, onChange },
    })
    expect(wrapper.attributes('data-testid')).toBe('row')
    expect(wrapper.attributes('title')).toBe('Why')
    const input = /** @type {HTMLInputElement} */ (wrapper.get('input').element)
    expect(input.checked).toBe(true)
    await wrapper.get('input').setValue(false)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('carries the compact class only when asked', () => {
    expect(mount(CheckboxRow, { props: { compact: true } }).classes()).toContain('checkbox-row--compact')
    expect(mount(CheckboxRow).classes()).not.toContain('checkbox-row--compact')
  })
})
