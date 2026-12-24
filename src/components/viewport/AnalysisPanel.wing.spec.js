// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisMarkerStore } from '../../stores/analysisMarker.js'
import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { useDocumentStore } from '../../stores/document.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useSelectionStore } from '../../stores/selection.js'
import AnalysisPanel from './AnalysisPanel.vue'

enableAutoUnmount(afterEach)

/** `TODO/ui-211`: the **Wing loads** form and its result in the analysis panel. */

let pinia
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  const doc = useDocumentStore()
  doc.append({ id: 'wing', op: 'primitive.cuboid', name: 'Wing', params: { size: [120, 10, 200], center: [60, 0, 100] } })
  doc.append({ id: 'spar', op: 'primitive.cuboid', name: 'Spar', params: { size: [8, 8, 500], center: [30, 0, 250] } })
  useSelectionStore().select('wing')
})

async function open() {
  const wrapper = mount(AnalysisPanel, { global: { plugins: [pinia], stubs: { teleport: true } } })
  const panel = useAnalysisPanelStore()
  panel.start('wing', 'wing')
  await nextTick()
  const get = (id) => wrapper.get(`[data-testid="${id}"]`)
  const type = async (id, text) => {
    await get(id).setValue(text)
    await get(id).trigger('blur')
  }
  return { wrapper, panel, get, type }
}

const numbers = (wrapper) => Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))

describe('AnalysisPanel — Wing loads (TODO/ui-211)', () => {
  it('opens on its inputs, with the span’s default as its placeholder and no Material until a spar is chosen', async () => {
    const { wrapper, get, type } = await open()
    expect(get('analysis-panel-wing-mass').element.value).toBe('')
    expect(get('analysis-panel-wing-factor').element.value).toBe('4')
    expect(get('analysis-panel-wing-span').attributes('placeholder')).toBe('400')
    expect(get('analysis-panel-wing-spar').findAll('option').map((option) => option.text())).toEqual(['None', 'Spar'])
    expect(wrapper.find('[data-testid="analysis-panel-wing-material-pla"]').exists()).toBe(false)
    expect(get('analysis-panel-wing-check').attributes('disabled')).toBeDefined()
    await type('analysis-panel-wing-mass', '1')
    expect(get('analysis-panel-wing-check').attributes('disabled')).toBeUndefined()
    await get('analysis-panel-wing-spar').setValue('spar')
    expect(wrapper.find('[data-testid="analysis-panel-wing-material-pla"]').exists()).toBe(true)
  })

  it('holds the load factor between 1 and 10', async () => {
    const { panel, type } = await open()
    await type('analysis-panel-wing-factor', '25')
    expect(panel.wingInputs.loadFactor).toBe(10)
    await type('analysis-panel-wing-factor', '0')
    expect(panel.wingInputs.loadFactor).toBe(1)
  })

  it('Check gives the lift with units and the folded lists, and Show on part marks the wing root, or the spar', async () => {
    const { wrapper, get, type, panel } = await open()
    await type('analysis-panel-wing-mass', '1')
    panel.check()
    await nextTick()
    expect(numbers(wrapper)).toMatchObject({ Lift: '39.2 N', 'Lift per half': '19.6 N' })
    expect(numbers(wrapper)['Stall speed (estimate)']).toMatch(/m\/s$/)
    expect(numbers(wrapper)['Peak stress']).toBeUndefined()
    expect(get('analysis-panel-assumptions').attributes('open')).toBeUndefined()
    expect(get('analysis-panel-not-checked').findAll('li').length).toBeGreaterThan(0)
    const marker = useAnalysisMarkerStore()
    await get('analysis-panel-show-on-part').trigger('click')
    expect(marker.label).toBe('Wing root')
    expect(marker.bodyId).toBe('wing')

    panel.wingInputs.sparId = 'spar'
    panel.check()
    await nextTick()
    expect(numbers(wrapper)['Peak stress']).toMatch(/MPa$/)
    expect(numbers(wrapper)['Fails at, PLA']).toMatch(/ g \(/)
    expect(get('analysis-panel-note').text()).toContain('PLA softens')
    await get('analysis-panel-show-on-part').trigger('click')
    expect(marker.label).toMatch(/MPa$/)
    expect(marker.bodyId).toBe('spar')
  })

  it('the sheet folds while the marker is shown, See the figures unfolds it, and the next Show on part folds it again', async () => {
    usePanelLayoutStore().bodyWidthPx = 1440
    const { get, type, panel } = await open()
    await type('analysis-panel-wing-mass', '1')
    panel.check()
    await nextTick()
    const sheet = () => get('analysis-panel')
    expect(sheet().attributes('data-folded')).toBe('false')
    await get('analysis-panel-show-on-part').trigger('click')
    expect(sheet().attributes('data-folded')).toBe('true')
    await get('analysis-panel-fold').trigger('click')
    expect(sheet().attributes('data-folded')).toBe('false')
    await get('analysis-panel-show-on-part').trigger('click')
    expect(sheet().attributes('data-folded')).toBe('false')
    await get('analysis-panel-show-on-part').trigger('click')
    expect(sheet().attributes('data-folded')).toBe('true')
  })
})
