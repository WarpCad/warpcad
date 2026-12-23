// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisMarkerStore } from '../../stores/analysisMarker.js'
import { PANEL_MARKER_ID, useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useTiltTestStore } from '../../stores/tiltTest.js'
import AnalysisPanel from './AnalysisPanel.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-206`: the analysis panel lays out the tool's own result: verdict, numbers with units, the
 * person's part of the summary, folded lists, and Show on part / Tilt it / Done.
 */

let pinia
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  useDocumentStore().append({ id: 'tower', op: 'primitive.cuboid', name: 'Tower', params: { size: [60, 60, 200], center: [0, 0, 100] } })
  useSelectionStore().select('tower')
})

const mountPanel = () => mount(AnalysisPanel, { global: { plugins: [pinia], stubs: { teleport: true } } })

describe('AnalysisPanel', () => {
  it('is closed until an analysis opens', () => {
    expect(mountPanel().find('[data-testid="analysis-panel"]').exists()).toBe(false)
  })

  it('shows the tipping verdict and numbers with their units, and the lists folded', async () => {
    const wrapper = mountPanel()
    useAnalysisPanelStore().start('tipping', 'tower')
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel"]').attributes('data-kind')).toBe('tipping')
    expect(wrapper.get('[data-testid="analysis-panel-verdict"]').text()).toBe('Stands')
    const numbers = Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))
    expect(numbers).toEqual({ 'Tip angle': '16.7°', Tips: 'towards −Y', 'Push to tip': '0.3 × its weight', 'Centre of mass height': '100 mm' })
    const summary = wrapper.get('[data-testid="analysis-panel-summary"]').text()
    expect(summary).toContain('Friction was not checked')
    expect(summary).not.toContain('describe_body')
    for (const id of ['analysis-panel-assumptions', 'analysis-panel-not-checked']) {
      const fold = wrapper.get(`[data-testid="${id}"]`)
      expect(fold.attributes('open')).toBeUndefined()
      expect(fold.findAll('li').length).toBeGreaterThan(0)
    }
  })

  it('Show on part puts the marker on the edge, and the button reads Hide marker', async () => {
    const wrapper = mountPanel()
    useAnalysisPanelStore().start('tipping', 'tower')
    await nextTick()
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    const marker = useAnalysisMarkerStore()
    expect(marker.isShown(PANEL_MARKER_ID)).toBe(true)
    expect(marker.label).toBe('Tips at 16.7°')
    expect(marker.pathsMm).toHaveLength(1)
    expect(wrapper.get('[data-testid="analysis-panel-show-on-part"]').text()).toBe('Hide marker')
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    expect(marker.isShown(PANEL_MARKER_ID)).toBe(false)
  })

  it('Tilt it hands over to the Tilt test; Done closes', async () => {
    const wrapper = mountPanel()
    const panel = useAnalysisPanelStore()
    panel.start('tipping', 'tower')
    await nextTick()
    await wrapper.get('[data-testid="analysis-panel-tilt-it"]').trigger('click')
    expect(useTiltTestStore().step).toBe('tilt')
    expect(panel.open).toBe(false)
    useTiltTestStore().cancel()
    useSelectionStore().select('tower')
    panel.start('tipping', 'tower')
    await nextTick()
    await wrapper.get('[data-testid="analysis-panel-done"]').trigger('click')
    expect(panel.open).toBe(false)
  })

  it('shows the tool’s own sentence when it cannot check the body, with no marker or tilt', async () => {
    const wrapper = mountPanel()
    const panel = useAnalysisPanelStore()
    panel.start('tipping', 'tower')
    panel.status = 'failed'
    panel.error = 'It cannot be checked for tipping: it is not a closed solid.'
    panel.result = null
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel-error"]').text()).toContain('not a closed solid')
    expect(wrapper.find('[data-testid="analysis-panel-show-on-part"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="analysis-panel-tilt-it"]').exists()).toBe(false)
  })
})
