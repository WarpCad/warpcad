// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'
import AnalyseSection from './AnalyseSection.vue'
import Inspector from './Inspector.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-206`: the Inspector's Analyse section. It shows for exactly one whole body, so its buttons
 * need no disabled state; Will it tip? opens the analysis panel on that body, and a second press closes it.
 */

let pinia
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  const doc = useDocumentStore()
  doc.append({ id: 'tower', op: 'primitive.cuboid', name: 'Tower', params: { size: [60, 60, 200], center: [0, 0, 100] } })
  doc.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Raspberry Pi 1', params: {} })
})

describe('AnalyseSection', () => {
  it('Will it tip? opens the panel on the body, and pressing it again closes it', async () => {
    useSelectionStore().select('tower')
    const wrapper = mount(AnalyseSection, { props: { bodyId: 'tower' }, global: { plugins: [pinia] } })
    const button = wrapper.get('[data-testid="inspector-analyse-tipping"]')
    expect(button.text()).toBe('Will it tip?')
    expect(button.attributes('aria-expanded')).toBe('false')
    await button.trigger('click')
    const panel = useAnalysisPanelStore()
    expect(panel.kind).toBe('tipping')
    expect(panel.bodyId).toBe('tower')
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(panel.open).toBe(false)
  })
})

describe('AnalyseSection — Where does it float? (TODO/ui-207)', () => {
  it('opens the hull panel on the body, after Will it tip?, and a second press closes it', async () => {
    useSelectionStore().select('tower')
    const wrapper = mount(AnalyseSection, { props: { bodyId: 'tower' }, global: { plugins: [pinia] } })
    const buttons = wrapper.findAll('button').map((node) => node.attributes('data-testid'))
    expect(buttons).toEqual(['inspector-analyse-tipping', 'inspector-analyse-hull', 'inspector-analyse-strength', 'inspector-analyse-stress', 'inspector-analyse-wing', 'inspector-analyse-lighten'])
    const button = wrapper.get('[data-testid="inspector-analyse-hull"]')
    expect(button.text()).toBe('Where does it float?')
    await button.trigger('click')
    const panel = useAnalysisPanelStore()
    expect(panel.kind).toBe('hull')
    expect(panel.bodyId).toBe('tower')
    await button.trigger('click')
    expect(panel.open).toBe(false)
  })
})

describe('AnalyseSection — Strength check (TODO/ui-208)', () => {
  it('opens the strength panel on the body, and a second press closes it', async () => {
    useSelectionStore().select('tower')
    const wrapper = mount(AnalyseSection, { props: { bodyId: 'tower' }, global: { plugins: [pinia] } })
    const button = wrapper.get('[data-testid="inspector-analyse-strength"]')
    expect(button.text()).toBe('Strength check')
    await button.trigger('click')
    const panel = useAnalysisPanelStore()
    expect(panel.kind).toBe('strength')
    expect(panel.bodyId).toBe('tower')
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(panel.open).toBe(false)
  })
})

describe('the Inspector shows Analyse for exactly one whole body', () => {
  const mountInspector = () => mount(Inspector, { global: { plugins: [pinia] } })

  it('shows it for one body', async () => {
    useSelectionStore().select('tower')
    const wrapper = mountInspector()
    await nextTick()
    expect(wrapper.find('[data-testid="inspector-analyse"]').exists()).toBe(true)
  })

  it('leaves it out for nothing, two bodies, or a drilled-into part', async () => {
    const selection = useSelectionStore()
    const wrapper = mountInspector()
    await nextTick()
    expect(wrapper.find('[data-testid="inspector-analyse"]').exists()).toBe(false)
    selection.select('tower')
    selection.toggle('pi')
    await nextTick()
    expect(wrapper.find('[data-testid="inspector-analyse"]').exists()).toBe(false)
    selection.selectPart('pi', 'ethernet')
    await nextTick()
    expect(wrapper.find('[data-testid="inspector-analyse"]').exists()).toBe(false)
  })
})

describe('AnalyseSection — Stress analysis (TODO/ui-209)', () => {
  it('opens the stress panel on the body, and a second press closes it', async () => {
    useSelectionStore().select('tower')
    const wrapper = mount(AnalyseSection, { props: { bodyId: 'tower' }, global: { plugins: [pinia] } })
    const button = wrapper.get('[data-testid="inspector-analyse-stress"]')
    expect(button.text()).toBe('Stress analysis')
    await button.trigger('click')
    const panel = useAnalysisPanelStore()
    expect(panel.kind).toBe('stress')
    expect(panel.bodyId).toBe('tower')
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(panel.open).toBe(false)
  })
})

describe('AnalyseSection — Wing loads (TODO/ui-211)', () => {
  it('opens the wing panel on the body, and a second press closes it', async () => {
    useSelectionStore().select('tower')
    const wrapper = mount(AnalyseSection, { props: { bodyId: 'tower' }, global: { plugins: [pinia] } })
    const button = wrapper.get('[data-testid="inspector-analyse-wing"]')
    expect(button.text()).toBe('Wing loads')
    await button.trigger('click')
    const panel = useAnalysisPanelStore()
    expect(panel.kind).toBe('wing')
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(panel.open).toBe(false)
  })
})
