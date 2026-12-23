// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import ResultLegend from './ResultLegend.vue'

enableAutoUnmount(afterEach)

/** `TODO/FIND-render-012` — the legend chip while a result field colours a body. */

const props = (extra = {}) => ({ quantity: 'von Mises stress', unit: 'MPa', min: 0.04, max: 16.3, peak: 16.3, deflection: false, canDeflect: true, ...extra })

describe('ResultLegend', () => {
  it('names the quantity and shows the range with its units, and the peak', () => {
    const wrapper = mount(ResultLegend, { props: props() })
    expect(wrapper.get('[data-testid="result-legend"]').attributes('aria-label')).toContain('von Mises stress')
    expect(wrapper.get('[data-testid="result-legend-min"]').text()).toBe('0.04 MPa')
    expect(wrapper.get('[data-testid="result-legend-max"]').text()).toBe('16.3 MPa')
    expect(wrapper.get('[data-testid="result-legend-peak"]').text()).toBe('Peak 16.3 MPa')
    expect(wrapper.find('[data-testid="result-legend-scale"]').exists()).toBe(true)
  })

  it('rounds to three significant figures', () => {
    const wrapper = mount(ResultLegend, { props: props({ min: 0.123456, max: 1234.5678, peak: 1234.5678 }) })
    expect(wrapper.get('[data-testid="result-legend-min"]').text()).toBe('0.123 MPa')
    expect(wrapper.get('[data-testid="result-legend-max"]').text()).toBe('1230 MPa')
  })

  it('says there is nothing to show for an empty field', () => {
    const wrapper = mount(ResultLegend, { props: props({ min: Number.NaN, max: Number.NaN, peak: Number.NaN, canDeflect: false }) })
    expect(wrapper.get('[data-testid="result-legend-peak"]').text()).toBe('No values')
    expect(wrapper.find('[data-testid="result-legend-min"]').exists()).toBe(false)
  })

  it('Deflection is a toggle that reports its state and asks to change it', async () => {
    const wrapper = mount(ResultLegend, { props: props() })
    const button = wrapper.get('[data-testid="result-field-deflection"]')
    expect(button.attributes('aria-pressed')).toBe('false')
    await button.trigger('click')
    expect(wrapper.emitted('toggle-deflection')).toHaveLength(1)
    await wrapper.setProps({ deflection: true })
    expect(wrapper.get('[data-testid="result-field-deflection"]').attributes('aria-pressed')).toBe('true')
  })

  it('has no Deflection toggle when the result carries no displacement', () => {
    const wrapper = mount(ResultLegend, { props: props({ canDeflect: false }) })
    expect(wrapper.find('[data-testid="result-field-deflection"]').exists()).toBe(false)
  })

  it('Close asks to return to the part’s own colours and has an accessible name', async () => {
    const wrapper = mount(ResultLegend, { props: props() })
    const close = wrapper.get('[data-testid="result-field-close"]')
    expect(close.attributes('aria-label')).toBe('Close result colours')
    await close.trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
