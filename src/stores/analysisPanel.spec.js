// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisPanelStore } from './analysisPanel.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTiltTestStore } from './tiltTest.js'
import { useTimelineStore } from './timeline.js'

/**
 * `TODO/ui-206`: the Analyse panel's session. It runs the tool's own `run()` from the one registry, so
 * the panel reads what the Assistant is told, and it never writes the document.
 */

const LOCAL = { origin: 'local' }

/** @param {string} id @param {number[]} size @param {number[]} center */
const cube = (id, size, center) => ({ id, op: 'primitive.cuboid', name: id, params: { size, center } })

function setUp() {
  const documentStore = useDocumentStore()
  documentStore.append(cube('tower', [60, 60, 200], [0, 0, 100]), LOCAL)
  documentStore.append(cube('other', [10, 10, 10], [200, 0, 5]), LOCAL)
  const selection = useSelectionStore()
  selection.select('tower')
  return { documentStore, selection, panel: useAnalysisPanelStore() }
}

/** @param {any} documentStore @param {string} id @param {number[]} size @param {number[]} center */
function resize(documentStore, id, size, center) {
  const record = /** @type {any} */ (documentStore.raw.recordOf(id))
  documentStore.revise([{ id, record: { ...record, params: { ...record.params, size, center } } }])
}

beforeEach(() => setActivePinia(createPinia()))

describe('the Analyse panel session', () => {
  it('opens on one body and gives the tipping tool’s own result, writing nothing', () => {
    const { documentStore, panel } = setUp()
    const version = documentStore.version
    panel.start('tipping', 'tower')
    expect(panel.open).toBe(true)
    expect(panel.kind).toBe('tipping')
    expect(panel.bodyId).toBe('tower')
    expect(panel.status).toBe('done')
    expect(panel.result?.verdict).toBe('stands')
    expect(panel.result?.tipAngleDeg).toBeCloseTo(16.7, 1)
    expect(documentStore.version).toBe(version)
  })

  it('does not open on a body that is not in the model', () => {
    const { panel } = setUp()
    panel.start('tipping', 'nothing-here')
    expect(panel.open).toBe(false)
  })

  it('re-runs when the body changes, and not when another one does', async () => {
    const { documentStore, panel } = setUp()
    panel.start('tipping', 'tower')
    const first = panel.result
    resize(documentStore, 'other', [12, 12, 12], [200, 0, 6])
    await nextTick()
    expect(panel.result).toBe(first)
    resize(documentStore, 'tower', [60, 60, 100], [0, 0, 50])
    await nextTick()
    expect(panel.result).not.toBe(first)
    expect(panel.result?.tipAngleDeg).toBeCloseTo((Math.atan(30 / 50) * 180) / Math.PI, 2)
  })

  it('closes when the selection is anything but that one body', async () => {
    const { selection, panel } = setUp()
    panel.start('tipping', 'tower')
    selection.toggle('other')
    await nextTick()
    expect(panel.open).toBe(false)
    selection.select('tower')
    panel.start('tipping', 'tower')
    selection.clear()
    await nextTick()
    expect(panel.open).toBe(false)
  })

  it('closes on a History preview, the sketch editor, and the body leaving the model', async () => {
    const { documentStore, panel } = setUp()
    panel.start('tipping', 'tower')
    useTimelineStore().selectRow('tower')
    await nextTick()
    expect(panel.open).toBe(false)
    useTimelineStore().endPreview()
    useSelectionStore().select('tower')
    await nextTick()

    panel.start('tipping', 'tower')
    useSketchEditorStore().active = true
    await nextTick()
    expect(panel.open).toBe(false)
    useSketchEditorStore().active = false
    await nextTick()

    panel.start('tipping', 'tower')
    documentStore.deleteBodies(['tower'])
    await nextTick()
    expect(panel.open).toBe(false)
  })

  it('close puts everything away', () => {
    const { panel } = setUp()
    panel.start('tipping', 'tower')
    panel.close()
    expect(panel.open).toBe(false)
    expect(panel.kind).toBeNull()
    expect(panel.result).toBeNull()
    expect(panel.status).toBe('idle')
  })

  it('Tilt it closes the panel and opens the Tilt test on the edge it tips over, at the tip angle', () => {
    const { panel } = setUp()
    panel.start('tipping', 'tower')
    const angle = /** @type {any} */ (panel.result).tilt.angleDeg
    panel.tiltIt()
    expect(panel.open).toBe(false)
    const tilt = useTiltTestStore()
    expect(tilt.step).toBe('tilt')
    expect(tilt.movingId).toBe('tower')
    expect(tilt.angleDeg).toBeCloseTo(angle, 6)
    const edge = /** @type {NonNullable<typeof tilt.edge>} */ (tilt.edge)
    // The tower tips towards −Y first: over its bottom edge at y = −30.
    expect([edge.fromMm[1], edge.toMm[1], edge.fromMm[2], edge.toMm[2]]).toEqual([-30, -30, 0, 0])
  })

  it('Tilt it does nothing without a tilt in the result', () => {
    const { panel } = setUp()
    panel.tiltIt()
    expect(useTiltTestStore().step).toBe('off')
  })

  it('the panel and the Tilt test never share the view', async () => {
    const { panel } = setUp()
    const tilt = useTiltTestStore()
    tilt.arm('tower')
    panel.start('tipping', 'tower')
    expect(tilt.step).toBe('off')
    tilt.arm('tower')
    await nextTick()
    expect(panel.open).toBe(false)
  })
})
