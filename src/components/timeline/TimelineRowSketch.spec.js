// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — a hand-built document; the component is typechecked.
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { pocketRecords } from '../../core/analysis/topopt/pockets.js'
import { useSketchEditorCommands } from '../../composables/useSketchEditorCommands.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useSketchEditorStore } from '../../stores/sketchEditor.js'
import { useTimelineStore } from '../../stores/timeline.js'
import TimelineRow from './TimelineRow.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/FIND-ai-086`: a sketch a Subtract has used is on no body a person can select, so History is the one way
 * back to its outlines. Before this, **Edit** on its row opened a form with nothing in it.
 */
describe('TimelineRow — Edit on a sketch step', () => {
  let documentStore
  let sketchId
  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    documentStore.append({ id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size: [40, 10, 10], center: [0, 0, 5] } })
    const cut = { axis: 'y', fromMm: -6, toMm: 6, pockets: [{ role: 'solid', pointsMm: [[-5, 3], [5, 3], [5, 7], [-5, 7]] }] }
    const records = pocketRecords(documentStore.raw, { id: 'part', terminal: 'part', name: 'Block', ref: 'part' }, cut)
    documentStore.appendAll(records, { origin: 'local', label: 'Lighten' })
    sketchId = records[0].id
  })

  async function pressEdit() {
    const timeline = useTimelineStore()
    timeline.setOpen(true)
    const row = timeline.rows.find((entry) => entry.id === sketchId)
    const wrapper = mount(TimelineRow, { props: { row, selected: true } })
    await wrapper.get('[data-testid="timeline-edit"]').trigger('click')
    return { wrapper, timeline }
  }

  it('opens the sketch editor on its outlines, puts History away, and shows no empty form', async () => {
    const { wrapper, timeline } = await pressEdit()
    const editor = useSketchEditorStore()
    expect(editor.active).toBe(true)
    expect(editor.bodyId).toBe(sketchId)
    expect(editor.draft.slices[0].profiles).toHaveLength(1)
    expect(timeline.open).toBe(false)
    expect(wrapper.find('[data-testid="timeline-edit-form"]').exists()).toBe(false)
  })

  it('Done rebuilds the body it was cut from, as one undo step, and selects that body', async () => {
    await pressEdit()
    const editor = useSketchEditorStore()
    const volume = () => documentStore.bodies[0].volumeMm3
    const before = volume()
    const [slice] = editor.draft.slices
    // The pocket's right side moved out by 2 mm: 2 × 4 × 10 mm more is cut.
    const [profile] = slice.profiles
    editor.draft = { ...editor.draft, slices: [{ ...slice, profiles: [{ ...profile, pointsMm: [[-5, 3], [7, 3], [7, 7], [-5, 7]] }] }] }
    expect(useSketchEditorCommands().done()).toBe(true)
    expect(volume()).toBeCloseTo(before - 80, 3)
    expect(useSelectionStore().ids).toEqual([documentStore.bodies[0].id])
    documentStore.undo()
    expect(volume()).toBeCloseTo(before, 6)
  })

  // `TODO/FIND-ui-219`: Edit opens the editor, which has no place for where the sketch is, so the row keeps the
  // Position boxes behind their own button.
  async function pressPosition() {
    const timeline = useTimelineStore()
    timeline.setOpen(true)
    const row = timeline.rows.find((entry) => entry.id === sketchId)
    const wrapper = mount(TimelineRow, { props: { row, selected: true } })
    await wrapper.get('[data-testid="timeline-position"]').trigger('click')
    return { wrapper, timeline }
  }

  it('Position opens the three boxes in the row, and leaves the editor closed', async () => {
    const { wrapper, timeline } = await pressPosition()
    expect(timeline.open).toBe(true)
    expect(useSketchEditorStore().active).toBe(false)
    expect(wrapper.findAll('[data-testid^="timeline-field-center-"]')).toHaveLength(3)
    expect(wrapper.get('[data-testid="timeline-position"]').attributes('disabled')).toBeDefined()
  })

  it('Apply moves a used sketch and rebuilds the body it was cut from, as one undo step', async () => {
    const { wrapper } = await pressPosition()
    const volume = () => documentStore.bodies[0].volumeMm3
    const before = volume()
    const x = wrapper.get('[data-testid="timeline-field-center-0"]')
    // 18 mm along X: 3 mm of the 10 mm pocket now hangs off the end, so 3 × 4 × 10 mm less is cut.
    await x.setValue(String(Number(x.element.value) + 18))
    await wrapper.get('[data-testid="timeline-edit-form"]').trigger('submit')
    expect(volume()).toBeCloseTo(before + 120, 3)
    documentStore.undo()
    expect(volume()).toBeCloseTo(before, 6)
  })

  it('a cube’s row has no Position button: its Edit form already has one', () => {
    const row = useTimelineStore().rows.find((entry) => entry.id === 'part')
    const wrapper = mount(TimelineRow, { props: { row, selected: true } })
    expect(wrapper.find('[data-testid="timeline-position"]').exists()).toBe(false)
  })

  it('Cancel changes nothing and selects that body too', async () => {
    await pressEdit()
    const version = documentStore.version
    useSketchEditorCommands().cancel()
    expect(documentStore.version).toBe(version)
    expect(useSelectionStore().ids).toEqual([documentStore.bodies[0].id])
  })
})
