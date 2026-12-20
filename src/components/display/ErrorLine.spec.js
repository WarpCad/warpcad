// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ErrorLine from './ErrorLine.vue'

describe('ErrorLine (TODO/ui-197)', () => {
  it('announces itself as an alert, in the danger tone, by default', () => {
    const line = mount(ErrorLine, { props: { text: 'That did not work.' } })
    expect(line.element.tagName).toBe('P')
    expect(line.attributes('role')).toBe('alert')
    expect(line.classes()).toContain('error-line--danger')
    expect(line.text()).toBe('That did not work.')
  })

  it('takes the warn tone, and another role or none', () => {
    expect(mount(ErrorLine, { props: { text: 'x', tone: 'warn' } }).classes()).toContain('error-line--warn')
    expect(mount(ErrorLine, { props: { text: 'x', role: 'status' } }).attributes('role')).toBe('status')
    expect(mount(ErrorLine, { props: { text: 'x', role: '' } }).attributes('role')).toBeUndefined()
  })

  it('words a kernel message for a person (userReason)', () => {
    const line = mount(ErrorLine, { props: { text: 'primitive.cylinder: height must be a positive number of millimetres, got 0' } })
    expect(line.text()).toBe('Height must be more than 0 mm.')
  })

  it('takes an id for aria-describedby, and passes other attributes through', () => {
    const line = mount(ErrorLine, { props: { text: 'x', id: 'a-error' }, attrs: { 'data-testid': 'a', class: 'form__error' } })
    expect(line.attributes('id')).toBe('a-error')
    expect(line.attributes('data-testid')).toBe('a')
    expect(line.classes()).toContain('form__error')
  })
})
