// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { useDocumentStore } from '../../stores/document.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useSelectionStore } from '../../stores/selection.js'
import AnalysisPanel from './AnalysisPanel.vue'

enableAutoUnmount(afterEach)

/** `TODO/ui-210`: what the panel shows for Lighten; the optimisation is mocked at its boundary. */

const long = vi.hoisted(() => ({ optimise: vi.fn() }))
vi.mock('../../ai/tools/lighten.js', async (importOriginal) => ({ ...(await importOriginal()), optimiseLighten: long.optimise }))

const outcome = {
  result: {
    original: { id: 'bracket', name: 'Bracket' },
    material: { id: 'pla', name: 'PLA' },
    load: { newtons: 222 },
    mass: { unit: 'g', beforeG: 182.4, afterG: 73.1 },
    stress: { peakMPa: 12.3, atMm: [0, 0, 0], where: 'near the held face' },
    assumptions: ['Material PLA.'],
    notChecked: ['Fatigue.'],
  },
  margin: { value: 2, min: 1.5, max: 3 },
  landing: {},
  mesh: { positions: new Float32Array(9), indices: new Uint32Array(3) },
  stale: () => null,
}

let pinia
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  long.optimise.mockReset()
  useDocumentStore().append({ id: 'bracket', op: 'primitive.cuboid', name: 'Bracket', params: { size: [40, 20, 4], center: [0, 0, 2] } })
  useSelectionStore().select('bracket')
})

async function open() {
  const wrapper = mount(AnalysisPanel, { global: { plugins: [pinia], stubs: { teleport: true } } })
  const panel = useAnalysisPanelStore()
  panel.start('lighten', 'bracket')
  await nextTick()
  return { wrapper, panel }
}

const at = (wrapper, id) => wrapper.get(`[data-testid="analysis-panel-lighten-${id}"]`)

async function fill(wrapper) {
  await at(wrapper, 'held-minus-x').trigger('click')
  await at(wrapper, 'load-face-plus-x').trigger('click')
  await at(wrapper, 'force').setValue('222')
  await at(wrapper, 'force').trigger('blur')
  await at(wrapper, 'keep-solid-minus-x').trigger('click')
}

describe('AnalysisPanel — Lighten (TODO/ui-210)', () => {
  it('opens on its inputs: nothing pressed, 50 % kept on the slider and in the field, Lighten off', async () => {
    const { wrapper } = await open()
    expect(at(wrapper, 'keep').element.value).toBe('50')
    expect(at(wrapper, 'keep').attributes()).toMatchObject({ min: '20', max: '80' })
    expect(at(wrapper, 'keep-percent').element.value).toBe('50')
    expect(at(wrapper, 'material-pla').attributes('aria-checked')).toBe('true')
    expect(at(wrapper, 'run').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="analysis-panel-apply"]').exists()).toBe(false)
    await fill(wrapper)
    expect(at(wrapper, 'run').attributes('disabled')).toBeUndefined()
    await at(wrapper, 'keep').setValue('40')
    expect(at(wrapper, 'keep-percent').element.value).toBe('40')
  })

  it('asks which side is on the bed: −Z to start, and the chosen one goes to the tool (TODO/ui-214)', async () => {
    const { wrapper } = await open()
    expect(at(wrapper, 'bed-minus-z').attributes('aria-checked')).toBe('true')
    long.optimise.mockReturnValue({ pending: new Promise(() => {}) })
    await fill(wrapper)
    await at(wrapper, 'bed-minus-x').trigger('click')
    expect(at(wrapper, 'bed-minus-x').attributes('aria-checked')).toBe('true')
    expect(at(wrapper, 'bed-minus-z').attributes('aria-checked')).toBe('false')
    await wrapper.get('[data-testid="analysis-panel-lighten-inputs"]').trigger('submit')
    expect(long.optimise.mock.calls[0][1].buildDirection).toEqual([1, 0, 0])
  })

  it('shows progress with Stop, then both masses, the share kept, the peak, its margin, and Apply and Discard', async () => {
    const { wrapper } = await open()
    let answer
    long.optimise.mockReturnValue({ pending: new Promise((resolve) => (answer = resolve)) })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-lighten-inputs"]').trigger('submit')
    expect(wrapper.find('[data-testid="analysis-panel-progress"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-stop"]').exists()).toBe(true)
    answer(outcome)
    await nextTick()
    await nextTick()
    const numbers = Object.fromEntries(wrapper.findAll('[data-testid="analysis-panel-number"]').map((node) => [node.attributes('data-label'), node.text()]))
    expect(numbers).toEqual({ Load: '222 N', 'New mass': '73.1 g', 'Old mass': '182 g', Kept: '40 %', 'Peak stress': '12.3 MPa' })
    expect(wrapper.get('[data-testid="analysis-panel-margins"]').text()).toContain('PLA margin 2 (1.5 to 3)')
    // The margin is across the layers whichever side is on the bed (TODO/ui-214): it must not say "as it sits".
    expect(wrapper.text()).toContain('printed and pulled across the layers, its weakest way')
    expect(wrapper.text()).not.toContain('printed as it sits')
    expect(wrapper.find('[data-testid="analysis-panel-assumptions"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-not-checked"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analysis-panel-done"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="analysis-panel-show-on-part"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="analysis-panel-apply"]').exists()).toBe(true)
    // Room beside the part at this width: nothing to fold.
    expect(wrapper.find('[data-testid="analysis-panel-fold"]').exists()).toBe(false)
    // The form folds away so the part is in sight, and Discard brings it back as it was filled in.
    expect(wrapper.find('[data-testid="analysis-panel-lighten-inputs"]').exists()).toBe(false)
    await wrapper.get('[data-testid="analysis-panel-discard"]').trigger('click')
    expect(at(wrapper, 'force').element.value).toBe('222')
    expect(wrapper.find('[data-testid="analysis-panel-apply"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="analysis-panel-number"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="analysis-panel-done"]').exists()).toBe(true)
  })

  it.each([
    ['says the tool’s line when the margin is below 1, and leaves Apply on (TODO/core-184)', 'At this load the part would break (PLA margin 0.46, below 1). Keep more of the volume, or keep the part as it is and check it with Stress analysis.'],
    ['has no warning when the answer carries none', undefined],
  ])('%s', async (_name, warning) => {
    const { wrapper } = await open()
    long.optimise.mockReturnValue({ pending: Promise.resolve({ ...outcome, result: { ...outcome.result, ...(warning === undefined ? {} : { warning }) } }) })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-lighten-inputs"]').trigger('submit')
    await nextTick()
    await nextTick()
    const line = wrapper.find('[data-testid="analysis-panel-warning"]')
    expect(line.exists() ? line.text() : undefined).toBe(warning)
    expect(wrapper.get('[data-testid="analysis-panel-apply"]').attributes('disabled')).toBeUndefined()
  })

  it.each([
    ['features', { as: 'features', line: 'Editable: 4 pockets in one sketch', moves: 'It moves 0.4 mm under the load, 20 % more than the mesh would (0.333 mm).' }, /cut the pockets/i],
    ['mesh', { as: 'mesh', code: 'shape', line: 'A mesh, not editable: this shape is not a straight extrusion between its loaded and held faces.' }, /hide the original/i],
  ])('says first whether the result is %s, above the masses, while Apply is still to come (TODO/FIND-ai-086)', async (as, lands, title) => {
    const { wrapper } = await open()
    let progress
    let answer
    long.optimise.mockImplementation((_document, _input, io) => {
      progress = io.onProgress
      return { pending: new Promise((resolve) => (answer = resolve)) }
    })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-lighten-inputs"]').trigger('submit')
    progress(0.6, 'Laying out pockets along y')
    await nextTick()
    expect(wrapper.get('[data-testid="analysis-panel-stage"]').text()).toBe('Laying out pockets along y')
    answer({ ...outcome, result: { ...outcome.result, lands } })
    await nextTick()
    await nextTick()
    const line = wrapper.get('[data-testid="analysis-panel-lands"]')
    expect(line.text()).toBe(lands.line)
    expect(line.attributes('data-as')).toBe(as)
    const first = wrapper.get('[data-testid="analysis-panel-number"]')
    expect(line.element.compareDocumentPosition(first.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(wrapper.find('[data-testid="analysis-panel-note"]').exists()).toBe(lands.moves !== undefined)
    if (lands.moves) expect(wrapper.get('[data-testid="analysis-panel-note"]').text()).toBe(lands.moves)
    expect(wrapper.get('[data-testid="analysis-panel-apply"]').attributes('title')).toMatch(title)
  })

  it('on a phone, See the shape folds the figures away and brings them back', async () => {
    usePanelLayoutStore().bodyWidthPx = 390
    const { wrapper } = await open()
    long.optimise.mockReturnValue({ pending: Promise.resolve(outcome) })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-lighten-inputs"]').trigger('submit')
    await nextTick()
    await nextTick()
    const sheet = () => wrapper.get('[data-testid="analysis-panel"]').attributes('data-folded')
    expect(sheet()).toBe('false')
    await wrapper.get('[data-testid="analysis-panel-fold"]').trigger('click')
    expect(sheet()).toBe('true')
    expect(wrapper.get('[data-testid="analysis-panel-fold"]').text()).toBe('See the figures')
    await wrapper.get('[data-testid="analysis-panel-discard"]').trigger('click')
    expect(sheet()).toBe('false')
  })

  it('offers Use the mesh now beside Stop once the mesh is ready, and it ends the search alone (TODO/FIND-ui-216)', async () => {
    const { wrapper } = await open()
    let io
    let answer
    long.optimise.mockImplementation((_document, _input, ctx) => {
      io = ctx
      return { pending: new Promise((resolve) => (answer = resolve)) }
    })
    await fill(wrapper)
    await wrapper.get('[data-testid="analysis-panel-lighten-inputs"]').trigger('submit')
    const useMesh = () => wrapper.find('[data-testid="analysis-panel-use-mesh"]')
    expect(useMesh().exists()).toBe(false)
    io.onMeshReady()
    await nextTick()
    expect(useMesh().text()).toBe('Use the mesh now')
    expect(useMesh().element.previousElementSibling.getAttribute('data-testid')).toBe('analysis-panel-stop')
    await useMesh().trigger('click')
    expect(io.meshNow.aborted).toBe(true)
    expect(io.signal.aborted).toBe(false)
    expect(useMesh().exists()).toBe(false)
    answer(outcome)
    await nextTick()
    await nextTick()
    expect(wrapper.find('[data-testid="analysis-panel-apply"]').exists()).toBe(true)
  })
})
