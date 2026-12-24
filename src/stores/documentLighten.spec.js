// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { writeLightened } from '../ai/tools/lighten.js'
import { buildMeshAsset } from '../io/meshAsset.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'

/**
 * `TODO/ui-210` — landing a lightened body by hand: one `local` step through the document store that
 * adds the body and hides the original, taken back whole by one Undo. A Hide is not an undo step of its
 * own (`TODO/ui-089`), so the step carries it.
 */

const bracket = { id: 'bracket', op: 'primitive.cuboid', name: 'Bracket', params: { size: [40, 10, 10], center: [0, 0, 5] } }

/** A tetrahedron, wound outwards, standing in for the optimiser's surface. */
async function landing(/** @type {any} */ extra = {}) {
  const positions = Float32Array.from([-20, -5, 0, 20, -5, 0, -20, 5, 0, -20, -5, 10])
  const indices = Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3])
  const record = await buildMeshAsset({ positions, indices })
  return { bodyId: 'bracket', name: 'Bracket (lightened)', exactName: true, record, triangleCount: 4, placeAt: /** @type {[number, number, number]} */ ([0, 0, 0]), ...extra }
}

function setUp() {
  const documentStore = useDocumentStore()
  documentStore.append(structuredClone(bracket))
  const selection = useSelectionStore()
  selection.select('bracket')
  return { documentStore, selection }
}

/** @param {any} documentStore @param {any} what */
const land = (documentStore, what) =>
  documentStore.replaceBody('bracket', (/** @type {any} */ document, /** @type {any} */ transaction) => writeLightened(document, what, transaction), { label: 'Lighten Bracket' })

beforeEach(() => setActivePinia(createPinia()))

describe('documentStore.replaceBody', () => {
  it('lands one local step: the new body named after the original, its colour, the original hidden', async () => {
    const { documentStore } = setUp()
    documentStore.setColorOverride('bracket', { color: 0x3366cc })
    const before = documentStore.raw.entries.length
    const made = land(documentStore, await landing({ colour: { color: 0x3366cc } }))
    expect(made.name).toBe('Bracket (lightened)')
    expect(documentStore.raw.entries.slice(before).every((/** @type {any} */ entry) => entry.origin === 'local')).toBe(true)
    expect(documentStore.undoLabel).toBe('Lighten Bracket')
    const bodies = documentStore.raw.bodies()
    expect(bodies).toHaveLength(2)
    expect(bodies.find((body) => body.id === 'bracket')?.viewHidden).toBe(true)
    expect(bodies.find((body) => body.id === made.id)?.colorOverrides?.[0]?.color).toBe(0x3366cc)
  })

  it('one Undo restores the records exactly, the original shown and selected; Redo lands it again', async () => {
    const { documentStore, selection } = setUp()
    documentStore.setColorOverride('bracket', { color: 0x3366cc })
    const records = JSON.stringify(documentStore.raw.records)
    const made = land(documentStore, await landing({ colour: { color: 0x3366cc } }))
    selection.select(made.id)

    expect(documentStore.undo().ok).toBe(true)
    expect(JSON.stringify(documentStore.raw.records)).toBe(records)
    expect(documentStore.raw.viewHidden()).toBeNull()
    expect(documentStore.bodies.map((body) => body.id)).toEqual(['bracket'])
    expect(selection.ids).toEqual(['bracket'])

    expect(documentStore.redo().ok).toBe(true)
    expect(documentStore.raw.viewHidden()).toEqual({ bracket: { body: true } })
    expect(documentStore.bodies.map((body) => body.id)).toContain(made.id)
    expect(selection.ids).toEqual([made.id])
    expect(documentStore.undo().ok).toBe(true)
    expect(documentStore.raw.viewHidden()).toBeNull()
  })

  it('an original that was hidden already stays hidden on Undo: the step hid nothing', async () => {
    const { documentStore } = setUp()
    documentStore.setViewHidden('bracket', { hidden: true })
    land(documentStore, await landing())
    documentStore.undo()
    expect(documentStore.raw.viewHidden()).toEqual({ bracket: { body: true } })
  })

  it('a landing that fails leaves the project as it was, the original shown (core-124)', async () => {
    const { documentStore, selection } = setUp()
    const records = JSON.stringify(documentStore.raw.records)
    const undoLabel = documentStore.undoLabel
    const what = await landing()
    expect(() =>
      documentStore.replaceBody('bracket', (document, transaction) => {
        writeLightened(document, what, transaction)
        throw new Error('no room')
      }, { label: 'Lighten Bracket' }),
    ).toThrow('no room')
    expect(JSON.stringify(documentStore.raw.records)).toBe(records)
    expect(documentStore.raw.viewHidden()).toBeNull()
    expect(documentStore.raw.userParts()).toEqual([])
    expect(documentStore.undoLabel).toBe(undoLabel)
    expect(selection.ids).toEqual(['bracket'])
    expect(documentStore.bodies.map((body) => body.id)).toEqual(['bracket'])
  })
})
