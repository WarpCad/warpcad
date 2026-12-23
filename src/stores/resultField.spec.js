// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isProxy, nextTick } from 'vue'

import { clearResultFields, createResultField, registerResultField } from '../core/analysis/resultField.js'
import { useAiChatStore } from './aiChat.js'
import { useAnalysisMarkerStore } from './analysisMarker.js'
import { useDocumentStore } from './document.js'
import { useResultFieldStore } from './resultField.js'

/** `TODO/FIND-render-012` — which result field colours the view. UI state only. */

const cube = { id: 'c1', op: 'primitive.cuboid', name: 'Bar', params: { size: [60, 12, 6], center: [0, 0, 3] } }

/** A 2-cell field over the bar: the held end (x < 0) is the high one. */
const fieldFor = (bodyId = 'c1', extra = {}) =>
  createResultField({ bodyId, quantity: 'von Mises stress', unit: 'MPa', originMm: [-30, -6, 0], cellMm: 30, dims: [2, 1, 1], values: [16.3, 0.5], ...extra })

function setup() {
  setActivePinia(createPinia())
  const documentStore = useDocumentStore()
  documentStore.raw.append(cube, { origin: 'mcp' })
  documentStore.refresh()
  return { documentStore, store: useResultFieldStore(), marker: useAnalysisMarkerStore(), chat: useAiChatStore() }
}

describe('result field store (TODO/FIND-render-012)', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => clearResultFields())

  it('shows a registered field and puts the marker on its peak', () => {
    const { store, marker } = setup()
    const handle = registerResultField(fieldFor())
    expect(store.show({ itemId: 't1', handle })).toBe(true)
    expect(store.shown).toBe(true)
    expect(store.isShown('t1')).toBe(true)
    expect(store.bodyId).toBe('c1')
    expect(store.unit).toBe('MPa')
    expect(store.quantity).toBe('von Mises stress')
    expect(store.min).toBeCloseTo(0.5, 6)
    expect(store.max).toBeCloseTo(16.3, 5)
    expect(store.peak).toBeCloseTo(16.3, 5)
    expect(store.canDeflect).toBe(false)
    expect(marker.isShown('t1')).toBe(true)
    expect(marker.label).toBe('16.3 MPa')
    expect(marker.pointMm?.[0]).toBeCloseTo(-15, 9)
  })

  it('hands the viewport the field itself, never a reactive copy of its arrays', () => {
    const { store } = setup()
    const field = fieldFor()
    store.show({ itemId: 't1', handle: registerResultField(field) })
    expect(store.current()).toBe(field)
    expect(isProxy(store.current())).toBe(false)
  })

  it('shows nothing for a handle that is gone, or a body that is not in the document', () => {
    const { store } = setup()
    expect(store.show({ itemId: 't1', handle: 'field-missing' })).toBe(false)
    expect(store.show({ itemId: 't1', handle: registerResultField(fieldFor('gone')) })).toBe(false)
    expect(store.shown).toBe(false)
    expect(store.current()).toBeNull()
  })

  it('Close takes the colours and the marker away', () => {
    const { store, marker } = setup()
    store.show({ itemId: 't1', handle: registerResultField(fieldFor()) })
    store.hide()
    expect(store.shown).toBe(false)
    expect(store.current()).toBeNull()
    expect(marker.shownFor).toBe('')
  })

  it('Close leaves another result’s marker alone', () => {
    const { store, marker } = setup()
    store.show({ itemId: 't1', handle: registerResultField(fieldFor()) })
    marker.show({ itemId: 't2', bodyId: 'c1', pointMm: [0, 0, 0], label: '1 MPa' })
    store.hide()
    expect(marker.shownFor).toBe('t2')
  })

  it('Deflection toggles only with a displacement to show, and starts off on every show', () => {
    const { store } = setup()
    store.show({ itemId: 't1', handle: registerResultField(fieldFor('c1', { displacementMm: [0, 0, -0.2, 0, 0, 0] })) })
    expect(store.canDeflect).toBe(true)
    expect(store.deflection).toBe(false)
    store.toggleDeflection()
    expect(store.deflection).toBe(true)
    store.show({ itemId: 't2', handle: registerResultField(fieldFor()) })
    expect(store.deflection).toBe(false)
    store.toggleDeflection()
    expect(store.deflection).toBe(false)
  })

  it('counts each show, so the viewport repaints for a new field on the same body', () => {
    const { store } = setup()
    store.show({ itemId: 't1', handle: registerResultField(fieldFor()) })
    const first = store.revision
    store.show({ itemId: 't2', handle: registerResultField(fieldFor()) })
    expect(store.revision).toBeGreaterThan(first)
  })

  it('goes when the document is edited, since the field no longer matches the body', async () => {
    const { store, documentStore } = setup()
    store.show({ itemId: 't1', handle: registerResultField(fieldFor()) })
    await nextTick()
    documentStore.raw.append({ ...cube, id: 'c2' }, { origin: 'mcp' })
    documentStore.refresh()
    await nextTick()
    expect(store.shown).toBe(false)
  })

  it('goes when the next turn starts', async () => {
    const { store, chat } = setup()
    store.show({ itemId: 't1', handle: registerResultField(fieldFor()) })
    chat.running = true
    await nextTick()
    expect(store.shown).toBe(false)
  })
})
