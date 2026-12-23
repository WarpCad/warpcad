// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useAiChatStore } from './aiChat.js'
import { useAnalysisMarkerStore } from './analysisMarker.js'
import { useDocumentStore } from './document.js'

const cube = { id: 'c1', op: 'primitive.cuboid', name: 'Bar', params: { size: [60, 12, 6], center: [0, 0, 3] } }

function setup() {
  setActivePinia(createPinia())
  const documentStore = useDocumentStore()
  documentStore.raw.append(cube, { origin: 'mcp' })
  documentStore.refresh()
  return { documentStore, marker: useAnalysisMarkerStore(), chat: useAiChatStore() }
}

describe('analysis marker store (TODO/ui-205)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('shows a result once and asks the viewport to frame the body', () => {
    const { marker } = setup()
    expect(marker.show({ itemId: 't1', bodyId: 'c1', pointMm: [-30, 0, 3], label: '16.3 MPa' })).toBe(true)
    expect(marker.isShown('t1')).toBe(true)
    expect(marker.isShown('t2')).toBe(false)
    expect(marker.frameRevision).toBe(1)
    expect(marker.frameBounds?.[0][0]).toBeCloseTo(-30)
    marker.hide()
    expect(marker.isShown('t1')).toBe(false)
    expect(marker.pointMm).toBeNull()
  })

  it('shows nothing for a body that is not in the document', () => {
    const { marker } = setup()
    expect(marker.show({ itemId: 't1', bodyId: 'gone', pointMm: [0, 0, 0], label: '1 MPa' })).toBe(false)
    expect(marker.shownFor).toBe('')
  })

  it('goes when the document is edited, and writes nothing to it', async () => {
    const { marker, documentStore } = setup()
    marker.show({ itemId: 't1', bodyId: 'c1', pointMm: [0, 0, 0], label: '1 MPa' })
    await nextTick()
    expect(marker.shownFor).toBe('t1')
    const before = documentStore.version
    expect(documentStore.version).toBe(before)
    documentStore.raw.append({ ...cube, id: 'c2' }, { origin: 'mcp' })
    documentStore.refresh()
    await nextTick()
    expect(marker.shownFor).toBe('')
  })

  it('goes when the next turn starts', async () => {
    const { marker, chat } = setup()
    marker.show({ itemId: 't1', bodyId: 'c1', pointMm: [0, 0, 0], label: '1 MPa' })
    chat.running = true
    await nextTick()
    expect(marker.shownFor).toBe('')
  })

  it('carries a waterline’s outlines and caption with the point, and clears them with it (TODO/ai-083)', () => {
    const { marker } = setup()
    const loop = /** @type {[number, number, number][]} */ ([
      [0, 0, 3],
      [10, 0, 3],
      [0, 0, 3],
    ])
    expect(marker.pathsMm).toEqual([])
    expect(marker.show({ itemId: 't1', bodyId: 'c1', pointMm: [0, 0, 3], label: '3 mm draught', pathsMm: [loop], caption: 'Waterline' })).toBe(true)
    expect(marker.pathsMm).toEqual([loop])
    expect(marker.caption).toBe('Waterline')
    marker.hide()
    expect(marker.pathsMm).toEqual([])
    expect(marker.caption).toBe('Most stressed point')
  })
})
