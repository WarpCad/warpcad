// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

enableAutoUnmount(afterEach)

import { PRESSURE_WARNING } from '../../ai/tools/strength.js'
import { useAiChatStore } from '../../stores/aiChat.js'
import { useAnalysisMarkerStore } from '../../stores/analysisMarker.js'
import { useDocumentStore } from '../../stores/document.js'
import { useResultFieldStore } from '../../stores/resultField.js'
import { clearResultFields, createResultField, registerResultField } from '../../core/analysis/resultField.js'
import AnalysisResultCard from './AnalysisResultCard.vue'

/** `TODO/ui-205` — the card for a `check_strength` result. */

const stress = {
  body: { id: 'c1', op: 'primitive.cuboid' },
  load: { value: 2, unit: 'kg', newtons: 19.613 },
  peak: { stressMPa: 16.3, atMm: [-30, 0, 3], where: 'on the top face at the held end' },
  materials: [{ id: 'pla', name: 'PLA', orientations: [{ orientation: 'as placed', margin: { value: 1.23, min: 1, max: 1.6 } }] }],
  orientation: { recommended: 'as placed' },
  summary: 'Peak stress 16.3 MPa',
}
const item = (analysis, id = 't1') => ({ kind: 'tool', id, name: 'check_strength', label: 'Checked strength', status: 'ok', bodyIds: [], analysis })

function setup(analysis) {
  setActivePinia(createPinia())
  const documentStore = useDocumentStore()
  documentStore.raw.append({ id: 'c1', op: 'primitive.cuboid', name: 'Bar', params: { size: [60, 12, 6], center: [0, 0, 3] } }, { origin: 'mcp' })
  documentStore.refresh()
  const wrapper = mount(AnalysisResultCard, { props: { item: item(analysis) } })
  return { wrapper, marker: useAnalysisMarkerStore(), chat: useAiChatStore() }
}

describe('AnalysisResultCard', () => {
  it('shows the numbers with their units and the margin, and no pass mark', () => {
    const { wrapper } = setup(stress)
    const text = wrapper.text()
    expect(wrapper.findAll('[data-testid="analysis-number"]').map((entry) => entry.text())).toEqual(['19.6 N', '16.3 MPa'])
    expect(text).toContain('PLA')
    expect(text).toContain('1.23 (1 to 1.6)')
    expect(text).toContain('No safety factor, and not a pass')
    expect(text).not.toMatch(/\bsafe\b|passes|will hold/i)
  })

  it('shows the pressure warning in full, with nothing that can fold it', () => {
    const { wrapper } = setup({ body: { id: 'c1' }, pressure: { megapascals: 0.5 }, peak: { stressMPa: 2.1, atMm: [0, 0, 3], where: 'in the wall' }, warning: PRESSURE_WARNING })
    expect(wrapper.get('[data-testid="analysis-warning"]').text()).toBe(PRESSURE_WARNING)
    expect(wrapper.find('details').exists()).toBe(false)
    expect(wrapper.findAll('button').map((button) => button.attributes('data-testid'))).not.toContain('analysis-warning-toggle')
    expect(wrapper.find('[data-testid="analysis-warning"]').attributes('hidden')).toBeUndefined()
  })

  it('has no marker button when the result gave no location', () => {
    const { wrapper } = setup({ ...stress, peak: { stressMPa: 16.3, where: 'at the root' } })
    expect(wrapper.find('[data-testid="analysis-show-on-part"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="analysis-card"]').exists()).toBe(true)
  })

  it('Show on part shows the marker, frames the body and reads Hide marker; pressing again hides it', async () => {
    const { wrapper, marker } = setup(stress)
    const button = wrapper.get('[data-testid="analysis-show-on-part"]')
    expect(button.text()).toBe('Show on part')
    await button.trigger('click')
    expect(marker.isShown('t1')).toBe(true)
    expect(marker.label).toBe('16.3 MPa')
    expect(marker.frameRevision).toBe(1)
    await nextTick()
    expect(button.text()).toBe('Hide marker')
    await button.trigger('click')
    expect(marker.isShown('t1')).toBe(false)
    await nextTick()
    expect(button.text()).toBe('Show on part')
  })

  it('drops a Tall sheet to Half, and leaves Peek and Half as they are', async () => {
    const { wrapper, chat } = setup(stress)
    chat.setSheet('full')
    await wrapper.get('[data-testid="analysis-show-on-part"]').trigger('click')
    expect(chat.sheet).toBe('half')
    await wrapper.get('[data-testid="analysis-show-on-part"]').trigger('click')
    chat.setSheet('peek')
    await wrapper.get('[data-testid="analysis-show-on-part"]').trigger('click')
    expect(chat.sheet).toBe('peek')
  })

  it('a result with a field colours the body instead, and the button reads Hide colours (TODO/FIND-render-012)', async () => {
    setActivePinia(createPinia())
    const documentStore = useDocumentStore()
    documentStore.raw.append({ id: 'c1', op: 'primitive.cuboid', name: 'Bar', params: { size: [60, 12, 6], center: [0, 0, 3] } }, { origin: 'mcp' })
    documentStore.refresh()
    const handle = registerResultField(
      createResultField({ bodyId: 'c1', quantity: 'von Mises stress', unit: 'MPa', originMm: [-30, -6, 0], cellMm: 30, dims: [2, 1, 1], values: [16.3, 0.5] }),
    )
    const wrapper = mount(AnalysisResultCard, { props: { item: item({ ...stress, field: handle }) } })
    const field = useResultFieldStore()
    const button = wrapper.get('[data-testid="analysis-show-on-part"]')
    expect(button.text()).toBe('Show on part')
    await button.trigger('click')
    expect(field.isShown('t1')).toBe(true)
    expect(useAnalysisMarkerStore().label).toBe('16.3 MPa')
    await nextTick()
    expect(button.text()).toBe('Hide colours')
    await button.trigger('click')
    expect(field.shown).toBe(false)
    await nextTick()
    expect(button.text()).toBe('Show on part')
    clearResultFields()
  })

  it('falls back to the marker when the field handle has been forgotten', async () => {
    const { wrapper, marker } = setup({ ...stress, field: 'field-forgotten' })
    await wrapper.get('[data-testid="analysis-show-on-part"]').trigger('click')
    expect(marker.isShown('t1')).toBe(true)
    expect(useResultFieldStore().shown).toBe(false)
  })

  it('renders nothing for a row that is not a strength result', () => {
    setActivePinia(createPinia())
    const wrapper = mount(AnalysisResultCard, { props: { item: item({ error: 'no' }) } })
    expect(wrapper.find('[data-testid="analysis-card"]').exists()).toBe(false)
  })

  it('shows a wing result: the loads, the spar’s figures, and Show on part on the spar (TODO/ui-211)', async () => {
    const { wrapper, marker } = setup({
      body: { id: 'w1' },
      lift: { totalN: 39.227, halfWingN: 19.613 },
      root: { shearN: 19.613, bendingMomentNm: 4.43 },
      stall: { levelSpeedMPerS: 12.3 },
      wing: { rootMidChordMm: [0, 0, 0] },
      spar: { body: { id: 'c1' }, peak: { stressMPa: 26.1, atMm: [-30, 0, 3], where: 'at the held end' }, materials: [], orientation: { recommended: 'as placed' } },
    })
    expect(wrapper.text()).toContain('Wing loads')
    expect(wrapper.findAll('[data-testid="analysis-number"]').map((entry) => entry.text()).slice(0, 2)).toEqual(['39.2 N', '19.6 N'])
    await wrapper.get('[data-testid="analysis-show-on-part"]').trigger('click')
    expect(marker.isShown('t1')).toBe(true)
    expect(marker.bodyId).toBe('c1')
    expect(marker.label).toBe('26.1 MPa')
  })
})
