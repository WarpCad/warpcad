// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import SideChooser from './SideChooser.vue'

/** @param {Record<string, unknown>} [props] */
const mountChooser = (props = {}) => mount(SideChooser, { props: { modelValue: '-x', label: 'Held at', testid: 'side', ...props }, attachTo: document.body })

describe('SideChooser (TODO/ui-208)', () => {
  it('is a labelled radiogroup of six buttons, one pressed, with the axis in each name', () => {
    const wrapper = mountChooser({ modelValue: '+y' })
    expect(wrapper.attributes('role')).toBe('radiogroup')
    expect(wrapper.attributes('aria-label')).toBe('Held at')
    const radios = wrapper.findAll('[role="radio"]')
    expect(radios.map((r) => r.attributes('data-value'))).toEqual(['-x', '+x', '-y', '+y', '-z', '+z'])
    expect(radios.map((r) => r.attributes('aria-checked'))).toEqual(['false', 'false', 'false', 'true', 'false', 'false'])
    expect(radios.map((r) => r.text())).toEqual(['\u2212X', '+X', '\u2212Y', '+Y', '\u2212Z', '+Z'])
    expect(radios[0]?.attributes('aria-label')).toBe('Minus X')
    expect(radios[0]?.attributes('data-testid')).toBe('side-minus-x')
    expect(radios[3]?.attributes('data-testid')).toBe('side-plus-y')
  })

  it('carries an axis class on each button, for the axis colour', () => {
    const radios = mountChooser().findAll('[role="radio"]')
    expect(radios.map((r) => r.classes().find((c) => /--[xyz]$/.test(c)))).toEqual([
      'side-chooser__option--x',
      'side-chooser__option--x',
      'side-chooser__option--y',
      'side-chooser__option--y',
      'side-chooser__option--z',
      'side-chooser__option--z',
    ])
  })

  it('only the chosen button is a Tab stop, and the first is when none is chosen', () => {
    expect(mountChooser({ modelValue: '-z' }).findAll('[role="radio"]').map((r) => r.attributes('tabindex'))).toEqual(['-1', '-1', '-1', '-1', '0', '-1'])
    expect(mountChooser({ modelValue: '' }).findAll('[role="radio"]').map((r) => r.attributes('tabindex'))).toEqual(['0', '-1', '-1', '-1', '-1', '-1'])
  })

  it('a tap emits the side', async () => {
    const wrapper = mountChooser()
    await wrapper.get('[data-testid="side-plus-z"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([['+z']])
  })

  it('arrow keys move the choice and the focus, and wrap', async () => {
    const wrapper = mountChooser({ modelValue: '-x' })
    await wrapper.get('[data-value="-x"]').trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['+z'])
    await wrapper.get('[data-value="-x"]').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.emitted('update:modelValue')?.[1]).toEqual(['+x'])
    expect(document.activeElement?.getAttribute('data-value')).toBe('+x')
    wrapper.unmount()
  })

  it('with axes it offers X, Y and Z', () => {
    const wrapper = mountChooser({ axes: true, modelValue: 'y' })
    const radios = wrapper.findAll('[role="radio"]')
    expect(radios.map((r) => r.attributes('data-value'))).toEqual(['x', 'y', 'z'])
    expect(radios.map((r) => r.text())).toEqual(['X', 'Y', 'Z'])
    expect(radios[1]?.attributes('aria-checked')).toBe('true')
    expect(radios[1]?.attributes('data-testid')).toBe('side-y')
  })
})

describe('SideChooser with several sides (TODO/ui-210)', () => {
  it('is a group of checkboxes, each a Tab stop, that adds and removes sides in the chooser’s order', async () => {
    const wrapper = mount(SideChooser, { props: { modelValue: ['+z'], multiple: true, label: 'Keep solid', testid: 'keep' } })
    expect(wrapper.attributes('role')).toBe('group')
    const boxes = wrapper.findAll('[role="checkbox"]')
    expect(boxes.map((box) => box.attributes('aria-checked'))).toEqual(['false', 'false', 'false', 'false', 'false', 'true'])
    expect(boxes.map((box) => box.attributes('tabindex'))).toEqual(['0', '0', '0', '0', '0', '0'])
    await wrapper.get('[data-testid="keep-minus-x"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([['-x', '+z']])
    await wrapper.get('[data-testid="keep-plus-z"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[]])
  })
})
