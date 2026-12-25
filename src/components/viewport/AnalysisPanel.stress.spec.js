// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { createResultField, registerResultField } from '../../core/analysis/resultField.js'
import { PANEL_MARKER_ID, useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { useDocumentStore } from '../../stores/document.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useResultFieldStore } from '../../stores/resultField.js'
import { useSelectionStore } from '../../stores/selection.js'
import AnalysisPanel from './AnalysisPanel.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-209`: the panel's Stress analysis. `analyse_stress` is mocked at its boundary (it solves in
 * the analysis worker); the panel's own work is what is checked: the inputs, Run turning into a progress
 * bar with Stop, Vibration hiding the load fields, and Show on part colouring the body.
 */

const tool = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../../ai/tools/stress.js', async (importOriginal) => ({ ...(await importOriginal()), createStressTool: () => tool }))

let pinia
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  tool.run.mockReset()
  useDocumentStore().append({ id: 'bracket', op: 'primitive.cuboid', name: 'Bracket', params: { size: [40, 20, 4], center: [0, 0, 2] } })
  useSelectionStore().select('bracket')
})

const mountPanel = () => mount(AnalysisPanel, { global: { plugins: [pinia], stubs: { teleport: true } } })

/** A result with a real field behind its handle, as the tool leaves one. */
function resultWithField() {
  const handle = registerResultField(createResultField({ bodyId: 'bracket', quantity: 'von Mises stress', unit: 'MPa', originMm: [-20, -10, 0], cellMm: 10, dims: [4, 2, 1], values: [1, 2, 3, 4, 5, 6, 7, 8] }))
  return {
    mode: 'static',
    body: { id: 'bracket' },
    load: { newtons: 222 },
    peak: { stressMPa: 8, atMm: [15, 5, 2], where: 'at the +X end' },
    field: handle,
    assumptions: ['Material PETG.'],
    notChecked: ['Fatigue.'],
  }
}

async function open() {
  const wrapper = mountPanel()
  const panel = useAnalysisPanelStore()
  panel.start('stress', 'bracket')
  await nextTick()
  return { wrapper, panel }
}

/** @param {any} wrapper @param {string} id */
const choose = (wrapper, id) => wrapper.get(`[data-testid="${id}"]`).trigger('click')

async function fill(wrapper) {
  await choose(wrapper, 'analysis-panel-stress-held-minus-x')
  await choose(wrapper, 'analysis-panel-stress-load-face-plus-x')
  const force = wrapper.get('[data-testid="analysis-panel-stress-force"]')
  await force.setValue('222')
  await force.trigger('blur')
}

describe('AnalysisPanel — Stress analysis (TODO/ui-209)', () => {
  it('opens on its inputs: Stress, no face held, N, Down, PLA, Run off, no result', async () => {
    const { wrapper } = await open()
    expect(wrapper.get('[data-testid="analysis-panel"]').attributes('data-kind')).toBe('stress')
    expect(wrapper.get('[data-testid="analysis-panel-stress-mode-static"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-stress-unit-N"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-stress-material-pla"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-stress-direction"]').element.value).toBe('-z')
    expect(wrapper.find('[data-testid="analysis-panel-stress-held-minus-x"][aria-checked="true"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="analysis-panel-stress-run"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="analysis-panel-number"]').exists()).toBe(false)
    expect(tool.run).not.toHaveBeenCalled()
  })

  it('Vibration hides the load fields and the person boxes, and needs only the held face', async () => {
    const { wrapper } = await open()
    await choose(wrapper, 'analysis-panel-stress-mode-modal')
    for (const id of ['load-face-plus-x', 'force', 'unit-N', 'direction', 'person', 'overhead']) {
      expect(wrapper.find(`[data-testid="analysis-panel-stress-${id}"]`).exists()).toBe(false)
    }
    expect(wrapper.get('[data-testid="analysis-panel-stress-run"]').attributes('disabled')).toBeDefined()
    await choose(wrapper, 'analysis-panel-stress-held-minus-x')
    expect(wrapper.get('[data-testid="analysis-panel-stress-run"]').attributes('disabled')).toBeUndefined()
    await choose(wrapper, 'analysis-panel-stress-mode-static')
    expect(wrapper.find('[data-testid="analysis-panel-stress-force"]').exists()).toBe(true)
  })

  it('says why Run is off when the held face is also the load face', async () => {
    const { wrapper } = await open()
    await choose(wrapper, 'analysis-panel-stress-held-minus-x')
    await choose(wrapper, 'analysis-panel-stress-load-face-minus-x')
    expect(wrapper.get('[data-testid="analysis-panel-stress-same"]').text()).toContain('different face')
  })

  it('Run becomes a progress bar with Stop while it solves, and Stop says Stopped', async () => {
    const { wrapper, panel } = await open()
    tool.run.mockReturnValue({ pending: new Promise(() => {}) })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-stress-inputs"]').trigger('submit')
    await nextTick()
    expect(wrapper.find('[data-testid="analysis-panel-stress-run"]').exists()).toBe(false)
    const bar = wrapper.get('[data-testid="analysis-panel-progress"]')
    expect(bar.attributes('role')).toBe('progressbar')
    expect(bar.attributes('aria-valuenow')).toBe('0')
    tool.run.mock.calls[0][0].onProgress(0.4)
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel-progress"]').attributes('aria-valuenow')).toBe('40')
    // The progress row is Lighten's too; its Use the mesh now is not Stress analysis's (TODO/FIND-ui-216).
    expect(wrapper.find('[data-testid="analysis-panel-use-mesh"]').exists()).toBe(false)
    await wrapper.get('[data-testid="analysis-panel-stop"]').trigger('click')
    expect(wrapper.find('[data-testid="analysis-panel-progress"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="analysis-panel-stopped"]').text()).toBe('Stopped; nothing was changed.')
    expect(wrapper.get('[data-testid="analysis-panel-stress-run"]').attributes('disabled')).toBeUndefined()
    expect(panel.status).toBe('stopped')
  })

  it('shows the Assistant’s card body, folded lists, and Show on part colours the body and reads Hide colours', async () => {
    const { wrapper } = await open()
    tool.run.mockReturnValue({ pending: Promise.resolve(resultWithField()) })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-stress-inputs"]').trigger('submit')
    await nextTick()
    await nextTick()
    const numbers = Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))
    expect(numbers).toEqual({ Load: '222 N', 'Peak stress': '8 MPa' })
    expect(wrapper.get('[data-testid="analysis-panel-where"]').text()).toContain('at the +X end')
    expect(wrapper.find('[data-testid="analysis-panel-assumptions"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-not-checked"]').exists()).toBe(true)
    const button = wrapper.get('[data-testid="analysis-panel-show-on-part"]')
    expect(button.text()).toBe('Show on part')
    const field = useResultFieldStore()
    await button.trigger('click')
    expect(field.isShown(PANEL_MARKER_ID)).toBe(true)
    expect(field.quantity).toBe('von Mises stress')
    expect(wrapper.get('[data-testid="analysis-panel-show-on-part"]').text()).toBe('Hide colours')
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    expect(field.shown).toBe(false)
    // Closing the panel takes the colours off the part.
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    expect(field.shown).toBe(true)
    await wrapper.get('[data-testid="analysis-panel-done"]').trigger('click')
    expect(field.shown).toBe(false)
  })

  it.each([390, 820, 1440])('at %i px the sheet folds while the colours are on, and See the figures unfolds it', async (widthPx) => {
    usePanelLayoutStore().bodyWidthPx = widthPx
    const { wrapper } = await open()
    tool.run.mockReturnValue({ pending: Promise.resolve(resultWithField()) })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-stress-inputs"]').trigger('submit')
    await nextTick()
    await nextTick()
    const sheet = () => wrapper.get('[data-testid="analysis-panel"]')
    const fold = () => wrapper.get('[data-testid="analysis-panel-fold"]')
    expect(sheet().attributes('data-folded')).toBe('false')
    expect(wrapper.find('[data-testid="analysis-panel-fold"]').exists()).toBe(false)
    await wrapper.get('[data-testid="analysis-panel-show-on-part"]').trigger('click')
    expect(sheet().attributes('data-folded')).toBe('true')
    expect(fold().text()).toBe('See the figures')
    expect(fold().attributes('aria-expanded')).toBe('false')
    await fold().trigger('click')
    expect(sheet().attributes('data-folded')).toBe('false')
    expect(fold().text()).toBe('See the part')
    await fold().trigger('click')
    expect(sheet().attributes('data-folded')).toBe('true')
    // The legend's Close (the colours coming off) unfolds it for good.
    useResultFieldStore().hide()
    await nextTick()
    expect(sheet().attributes('data-folded')).toBe('false')
  })
})
