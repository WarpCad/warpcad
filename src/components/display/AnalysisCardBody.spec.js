// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { analysisCardOf } from '../../ai/analysisCard.js'
import { LOAD_TEST_LINE, PRESSURE_WARNING } from '../../ai/tools/strength.js'
import AnalysisResultCard from '../ai/AnalysisResultCard.vue'
import AnalysisCardBody from './AnalysisCardBody.vue'

enableAutoUnmount(afterEach)

/** `TODO/ui-208`: the chat card and the Analyse panel render one template from one result. */

const result = {
  body: { id: 'c1', op: 'primitive.cuboid' },
  load: { value: 2, unit: 'kg', newtons: 19.613 },
  peak: { stressMPa: 16.3, atMm: [-30, 0, 3], where: 'on the top face at the held end' },
  materials: [
    { id: 'pla', name: 'PLA', orientations: [{ orientation: 'as placed', margin: { value: 1.23, min: 1, max: 1.6 } }] },
    { id: 'petg', name: 'PETG', orientations: [{ orientation: 'as placed', margin: { value: 0.9, min: 0.7, max: 1.1 } }] },
  ],
  orientation: { recommended: 'as placed' },
  loadTest: LOAD_TEST_LINE,
  assumptions: ['A straight member.', 7],
  notChecked: ['Impact.'],
}

describe('AnalysisCardBody', () => {
  it('shows the numbers, where, margins and the load-test line from the card', () => {
    const wrapper = mount(AnalysisCardBody, { props: { card: analysisCardOf(result), prefix: 'analysis-panel' } })
    const numbers = Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))
    expect(numbers).toEqual({ Load: '19.6 N', 'Peak stress': '16.3 MPa' })
    expect(wrapper.get('[data-testid="analysis-panel-where"]').text()).toBe('Most stressed on the top face at the held end.')
    expect(wrapper.get('[data-testid="analysis-panel-margins"]').text()).toContain('PLA margin 1.23 (1 to 1.6)')
    expect(wrapper.get('[data-testid="analysis-panel-margins"]').text()).toContain('PETG margin 0.9 (0.7 to 1.1)')
    expect(wrapper.get('[data-testid="analysis-panel-load-test"]').text()).toBe(LOAD_TEST_LINE)
    expect(wrapper.find('[data-testid="analysis-panel-warning"]').exists()).toBe(false)
  })

  it('puts a footnote after the warnings, so it never pushes one down (TODO/core-186)', () => {
    const card = { ...analysisCardOf(result), warning: 'It would break.', footnote: 'Which peak is which.' }
    const wrapper = mount(AnalysisCardBody, { props: { card, prefix: 'analysis-panel' } })
    const at = (id) => wrapper.get(`[data-testid="analysis-panel-${id}"]`).element
    for (const id of ['warning', 'load-test']) {
      expect(at(id).compareDocumentPosition(at('footnote')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(at('footnote').textContent).toBe('Which peak is which.')
  })

  it('carries the pressure warning word for word, with no margins', () => {
    const card = analysisCardOf({ body: { id: 'c1' }, pressure: { megapascals: 0.5 }, peak: { stressMPa: 2.1, atMm: [0, 0, 3], where: 'in the wall' }, warning: PRESSURE_WARNING })
    const wrapper = mount(AnalysisCardBody, { props: { card } })
    expect(wrapper.get('[data-testid="analysis-warning"]').text()).toBe(PRESSURE_WARNING)
    expect(wrapper.find('[data-testid="analysis-margins"]').exists()).toBe(false)
  })

  it('keeps only the assumption and not-checked strings on the card', () => {
    const card = analysisCardOf(result)
    expect(card.assumptions).toEqual(['A straight member.'])
    expect(card.notChecked).toEqual(['Impact.'])
  })

  it('the chat card and the panel body read the same numbers and margins from one result', () => {
    setActivePinia(createPinia())
    const chat = mount(AnalysisResultCard, { props: { item: { kind: 'tool', id: 't1', name: 'check_strength', label: 'Checked strength', status: 'ok', bodyIds: [], analysis: result } } })
    const panel = mount(AnalysisCardBody, { props: { card: analysisCardOf(result), prefix: 'analysis-panel', compact: true } })
    const texts = (wrapper, id) => wrapper.findAll(`[data-testid="${id}"]`).map((node) => node.text())
    expect(texts(chat, 'analysis-number')).toEqual(texts(panel, 'analysis-panel-number'))
    expect(chat.get('[data-testid="analysis-margins"]').text()).toBe(panel.get('[data-testid="analysis-panel-margins"]').text())
    expect(chat.get('[data-testid="analysis-where"]').text()).toBe(panel.get('[data-testid="analysis-panel-where"]').text())
  })
})
