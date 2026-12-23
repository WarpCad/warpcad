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

describe('AnalysisPanel — Where does it float? (TODO/ui-207)', () => {
  beforeEach(() => {
    useDocumentStore().append({ id: 'barge', op: 'primitive.cuboid', name: 'Barge', params: { size: [300, 100, 60], center: [0, 0, 30] } })
    useSelectionStore().select('barge')
  })

  const hullPanel = async () => {
    const wrapper = mountPanel()
    const panel = useAnalysisPanelStore()
    panel.start('hull', 'barge')
    await nextTick()
    return { wrapper, panel }
  }
  const type = async (wrapper, testid, text) => {
    const input = wrapper.get(`[data-testid="${testid}"]`)
    await input.setValue(text)
    await input.trigger('blur')
  }

  it('opens on its inputs with Check disabled and no result', async () => {
    const { wrapper } = await hullPanel()
    expect(wrapper.get('[data-testid="analysis-panel"]').attributes('data-kind')).toBe('hull')
    expect(wrapper.get('[data-testid="analysis-panel-hull-weight"]').element.value).toBe('')
    expect(wrapper.get('[data-testid="analysis-panel-hull-check"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="analysis-panel-hull-water-fresh"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.find('[data-testid="analysis-panel-verdict"]').exists()).toBe(false)
  })

  it('Check stays disabled and the field invalid for a zero weight', async () => {
    const { wrapper } = await hullPanel()
    await type(wrapper, 'analysis-panel-hull-weight', '0')
    expect(wrapper.get('[data-testid="analysis-panel-hull-weight"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-hull-check"]').attributes('disabled')).toBeDefined()
  })

  it('shows the verdict, draught and the sealing note after Check; salt lowers the draught and the result goes stale on the change', async () => {
    const { wrapper } = await hullPanel()
    await type(wrapper, 'analysis-panel-hull-weight', '1')
    await wrapper.get('[data-testid="analysis-panel-hull-inputs"]').trigger('submit')
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel-verdict"]').text()).toBe('Stable')
    const numbers = () => Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))
    expect(numbers().Draught).toBe('33.3 mm')
    expect(wrapper.get('[data-testid="analysis-panel-note"]').text()).toContain('must be sealed')
    expect(wrapper.get('[data-testid="analysis-panel-verdict"]').attributes('data-stale')).toBe('false')
    await wrapper.get('[data-testid="analysis-panel-hull-water-salt"]').trigger('click')
    expect(wrapper.get('[data-testid="analysis-panel-verdict"]').attributes('data-stale')).toBe('true')
    await wrapper.get('[data-testid="analysis-panel-hull-inputs"]').trigger('submit')
    await nextTick()
    expect(numbers().Draught).toBe('32.5 mm')
  })

  it('a hull that sinks shows the tool’s sentence and the most it carries, and Show on part is not offered', async () => {
    const { wrapper } = await hullPanel()
    await type(wrapper, 'analysis-panel-hull-weight', '20')
    await wrapper.get('[data-testid="analysis-panel-hull-inputs"]').trigger('submit')
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel-verdict"]').text()).toBe('Sinks')
    expect(wrapper.get('[data-testid="analysis-panel-summary"]').text()).toContain('It sinks')
    expect(wrapper.get('[data-testid="analysis-panel-note"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-show-on-part"]').exists()).toBe(false)
  })

  it('Show on part draws the waterline loops, and reads Hide marker', async () => {
    const { wrapper } = await hullPanel()
    await type(wrapper, 'analysis-panel-hull-weight', '1')
    await wrapper.get('[data-testid="analysis-panel-hull-inputs"]').trigger('submit')
    await nextTick()
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    const marker = useAnalysisMarkerStore()
    expect(marker.isShown(PANEL_MARKER_ID)).toBe(true)
    expect(marker.pathsMm.length).toBeGreaterThan(0)
    expect(marker.label).toContain('33.3')
    expect(wrapper.get('[data-testid="analysis-panel-show-on-part"]').text()).toBe('Hide marker')
  })
})

describe('AnalysisPanel — Strength check (TODO/ui-208)', () => {
  beforeEach(() => {
    useDocumentStore().append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [60, 12, 6], center: [0, 0, 0] } })
    useSelectionStore().select('bar')
  })

  const strengthPanel = async () => {
    const wrapper = mountPanel()
    const panel = useAnalysisPanelStore()
    panel.start('strength', 'bar')
    await nextTick()
    return { wrapper, panel }
  }
  const type = async (wrapper, testid, text) => {
    const input = wrapper.get(`[data-testid="${testid}"]`)
    await input.setValue(text)
    await input.trigger('blur')
  }

  it('opens on its inputs: Clamped chosen, −X held, kg, Down, Check off, no result', async () => {
    const { wrapper } = await strengthPanel()
    expect(wrapper.get('[data-testid="analysis-panel"]').attributes('data-kind')).toBe('strength')
    expect(wrapper.get('[data-testid="analysis-panel-strength-held-cantilever"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-strength-side-minus-x"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-strength-unit-kg"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-strength-direction"]').element.value).toBe('-z')
    expect(wrapper.get('[data-testid="analysis-panel-strength-check"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="analysis-panel-number"]').exists()).toBe(false)
  })

  it('2 kg on the clamped bar reads Load 19.6 N and Peak stress 16.3 MPa, and Show on part marks the clamped end', async () => {
    const { wrapper } = await strengthPanel()
    await type(wrapper, 'analysis-panel-strength-load', '2')
    await wrapper.get('[data-testid="analysis-panel-strength-inputs"]').trigger('submit')
    await nextTick()
    const numbers = Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))
    expect(numbers).toEqual({ Load: '19.6 N', 'Peak stress': '16.3 MPa' })
    expect(wrapper.get('[data-testid="analysis-panel-margins"]').text()).toContain('PLA')
    expect(wrapper.find('[data-testid="analysis-panel-assumptions"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-not-checked"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-verdict"]').exists()).toBe(false)
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    const marker = useAnalysisMarkerStore()
    expect(marker.isShown(PANEL_MARKER_ID)).toBe(true)
    expect(marker.label).toBe('16.3 MPa')
    expect(marker.pointMm[0]).toBeCloseTo(-30, 1)
  })

  it('changing a choice greys the answer; a column asks for its ends and drops Direction; a beam offers axes', async () => {
    const { wrapper } = await strengthPanel()
    await type(wrapper, 'analysis-panel-strength-load', '2')
    await wrapper.get('[data-testid="analysis-panel-strength-inputs"]').trigger('submit')
    await nextTick()
    await wrapper.get('[data-testid="analysis-panel-strength-unit-N"]').trigger('click')
    expect(wrapper.get('[data-testid="analysis-panel-strength-result"]').attributes('data-stale')).toBe('true')
    await wrapper.get('[data-testid="analysis-panel-strength-held-beam"]').trigger('click')
    expect(wrapper.find('[data-testid="analysis-panel-strength-axis-x"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-strength-side-minus-x"]').exists()).toBe(false)
    await wrapper.get('[data-testid="analysis-panel-strength-held-column"]').trigger('click')
    expect(wrapper.find('[data-testid="analysis-panel-strength-direction"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="analysis-panel-strength-ends"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="analysis-panel-strength-check"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="analysis-panel-strength-ends"]').setValue('fixed-free')
    expect(wrapper.get('[data-testid="analysis-panel-strength-check"]').attributes('disabled')).toBeUndefined()
  })

  it('holds-a-person adds the load-test line', async () => {
    const { wrapper } = await strengthPanel()
    await type(wrapper, 'analysis-panel-strength-load', '2')
    await wrapper.get('[data-testid="analysis-panel-strength-person"]').setValue(true)
    await wrapper.get('[data-testid="analysis-panel-strength-inputs"]').trigger('submit')
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel-load-test"]').text()).toContain('load-tested')
  })
})
