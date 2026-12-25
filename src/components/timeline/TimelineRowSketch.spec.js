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

  it('Cancel changes nothing and selects that body too', async () => {
    await pressEdit()
    const version = documentStore.version
    useSketchEditorCommands().cancel()
    expect(documentStore.version).toBe(version)
    expect(useSelectionStore().ids).toEqual([documentStore.bodies[0].id])
  })
})
