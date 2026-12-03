// SPDX-License-Identifier: AGPL-3.0-or-later
// The Hinge between session (TODO/core-098): armed on two bodies, an edge picked, Swap sides, one
// commit that one Undo takes back, Cancel appending nothing, and a refusal shown, not thrown.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

import { useDocumentStore } from './document.js'
import { useHingeBetweenStore } from './hingeBetween.js'
import { useSelectionStore } from './selection.js'

vi.setConfig({ testTimeout: 60_000 })

describe('useHingeBetweenStore', () => {
  /** @type {ReturnType<typeof useDocumentStore>} */
  let documentStore
  /** @type {ReturnType<typeof useSelectionStore>} */
  let selection
  /** @type {ReturnType<typeof useHingeBetweenStore>} */
  let hinge

  beforeEach(() => {
    setActivePinia(createPinia())
    documentStore = useDocumentStore()
    selection = useSelectionStore()
    hinge = useHingeBetweenStore()
    documentStore.append({ id: 'boxA', op: 'primitive.cuboid', name: 'Camera', params: { size: [30, 50, 20], center: [-15, 0, 10] } }, { origin: 'local' })
    documentStore.append({ id: 'boxB', op: 'primitive.cuboid', name: 'Screen', params: { size: [30, 50, 20], center: [15, 0, 10] } }, { origin: 'local' })
    selection.select('boxA')
    selection.toggle('boxB')
  })

  /** The index of box A's top edge shared with box B. */
  const sharedTop = () => hinge.edgesOf('boxA').findIndex((edge) => Math.hypot(edge.midMm[0], edge.midMm[1], edge.midMm[2] - 20) < 1e-6)

  it('arms on two bodies with their edges, and the Hinge button waits for a pick', () => {
    hinge.arm('boxA', 'boxB')
    expect(hinge.armed).toBe(true)
    expect(hinge.edgesOf('boxA')).toHaveLength(12)
    expect(hinge.edgesOf('boxB')).toHaveLength(12)
    expect(hinge.canCommit).toBe(false)
    expect(hinge.commit()).toBe(false)
  })

  it('a pick gives a frame; Swap sides turns it end for end', () => {
    hinge.arm('boxA', 'boxB')
    hinge.pick({ bodyId: 'boxA', index: sharedTop() })
    expect(hinge.canCommit).toBe(true)
    expect(hinge.frame?.yUnit.map((v) => Math.round(v) + 0)).toEqual([1, 0, 0])
    hinge.swap()
    expect([hinge.sideAId, hinge.sideBId]).toEqual(['boxB', 'boxA'])
    expect(hinge.frame?.yUnit.map((v) => Math.round(v) + 0)).toEqual([-1, 0, 0])
  })

  it('commits as one step: one body left with side A selected, and one Undo restores both boxes', () => {
    hinge.arm('boxA', 'boxB')
    hinge.pick({ bodyId: 'boxA', index: sharedTop() })
    expect(hinge.commit()).toBe(true)
    expect(hinge.armed).toBe(false)
    expect(documentStore.bodies).toHaveLength(1)
    const [result] = documentStore.bodies
    expect(result.partNames).toEqual(expect.arrayContaining(['clevis', 'tang', 'bolt']))
    expect(selection.ids).toEqual([result.id])
    expect(selection.partOf(result.id)).toBe('clevis')
    documentStore.undo()
    expect(documentStore.bodies.map((body) => body.id)).toEqual(['boxA', 'boxB'])
  })

  it('Cancel appends nothing', () => {
    const before = documentStore.raw.records.length
    hinge.arm('boxA', 'boxB')
    hinge.pick({ bodyId: 'boxA', index: sharedTop() })
    hinge.cancel()
    expect(hinge.armed).toBe(false)
    expect(documentStore.raw.records.length).toBe(before)
  })

  it('a refused edge appends nothing and keeps the session open with the reason', () => {
    const before = documentStore.raw.records.length
    hinge.arm('boxA', 'boxB')
    const far = hinge.edgesOf('boxA').findIndex((edge) => Math.hypot(edge.midMm[0] + 30, edge.midMm[1], edge.midMm[2] - 20) < 1e-6)
    hinge.pick({ bodyId: 'boxA', index: far })
    expect(hinge.commit()).toBe(false)
    expect(hinge.armed).toBe(true)
    expect(hinge.error).toMatch(/would not reach Screen/)
    expect(documentStore.raw.records.length).toBe(before)
  })

  it('a selection change ends the session', async () => {
    hinge.arm('boxA', 'boxB')
    selection.select('boxA')
    await nextTick()
    expect(hinge.armed).toBe(false)
  })
})
