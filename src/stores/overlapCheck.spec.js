// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useDocumentStore } from './document.js'
import { useOverlapCheckStore } from './overlapCheck.js'
import { useSelectionStore } from './selection.js'
import { boundsOf } from '../core/kernel/group.js'
import { translateRecord } from '../core/transform.js'

/**
 * `TODO/ui-176`: the Overlap check's session. No worker here, so the kernel job runs in this thread.
 */

const LOCAL = { origin: 'local' }

const cube = (/** @type {string} */ id, /** @type {string} */ name, /** @type {number[]} */ center, size = [10, 10, 10]) => ({
  id,
  op: 'primitive.cuboid',
  name,
  params: { size, center },
})

function setUp() {
  const documentStore = useDocumentStore()
  documentStore.append(cube('a', 'Cube 1', [0, 0, 0]), LOCAL)
  documentStore.append(cube('b', 'Cube 2', [5, 0, 0]), LOCAL)
  documentStore.append(cube('c', 'Cube 3', [40, 0, 0]), LOCAL)
  const selection = useSelectionStore()
  selection.select('a')
  selection.toggle('b')
  return { documentStore, selection, check: useOverlapCheckStore() }
}

const done = (/** @type {ReturnType<typeof useOverlapCheckStore>} */ check) => vi.waitFor(() => expect(check.status).toBe('done'))

/** Move one body along X, the way a gizmo release does. */
const move = (/** @type {ReturnType<typeof useDocumentStore>} */ documentStore, /** @type {string} */ id, /** @type {number} */ x) =>
  documentStore.append(translateRecord(documentStore.raw, id, [x, 0, 0]), LOCAL)

beforeEach(() => setActivePinia(createPinia()))

describe('the Overlap check', () => {
  it('opens on the selection and lists each overlap, writing nothing to the document', async () => {
    const { documentStore, check } = setUp()
    const version = documentStore.version
    check.start(['a', 'b'])
    expect(check.open).toBe(true)
    expect(check.status).toBe('running')
    await done(check)
    expect(check.rows.map((row) => [row.label, row.volume])).toEqual([['Cube 1 × Cube 2', '500 mm³']])
    expect(check.solids()).toHaveLength(1)
    expect(documentStore.version).toBe(version)
  })

  it('with no overlaps, says so with the closest gap', async () => {
    const { selection, check } = setUp()
    selection.toggle('b')
    selection.toggle('c')
    check.start(['a', 'c'])
    await done(check)
    expect(check.rows).toEqual([])
    expect(check.gapLine).toBe('closest gap 30 mm, Cube 1 to Cube 3')
  })

  it('re-runs on a committed move, keeping the old red until the new answer lands', async () => {
    const { documentStore, check } = setUp()
    check.start(['a', 'b'])
    await done(check)
    move(documentStore, 'b', 20)
    await nextTick()
    expect(check.status).toBe('running')
    expect(check.stale).toBe(true)
    expect(check.solids()).toHaveLength(1)
    await done(check)
    expect(check.rows).toEqual([])
    expect(check.solids()).toHaveLength(0)
    documentStore.undo()
    await nextTick()
    await done(check)
    expect(check.rows.map((row) => row.volume)).toEqual(['500 mm³'])
  })

  it('does not ask again for a change that leaves the checked bodies where they are', async () => {
    const { documentStore, check } = setUp()
    check.start(['a', 'b'])
    await done(check)
    move(documentStore, 'c', 3)
    await nextTick()
    expect(check.status).toBe('done')
  })

  it('stays open while one of the checked bodies is selected, and closes for anything else', async () => {
    const { selection, check } = setUp()
    check.start(['a', 'b'])
    await done(check)
    selection.select('b')
    await nextTick()
    expect(check.open).toBe(true)
    selection.select('c')
    await nextTick()
    expect(check.open).toBe(false)
    expect(check.rows).toEqual([])
    expect(check.solids()).toEqual([])

    selection.select('a')
    selection.toggle('b')
    check.start(['a', 'b'])
    selection.clear()
    await nextTick()
    expect(check.open).toBe(false)
  })

  it('drops an answer that arrives after it was closed', async () => {
    const { check } = setUp()
    check.start(['a', 'b'])
    check.close()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(check.rows).toEqual([])
    expect(check.status).toBe('idle')
  })

  it('closes when a checked body is gone from the model', async () => {
    const { documentStore, check } = setUp()
    check.start(['a', 'b'])
    await done(check)
    documentStore.undo()
    documentStore.undo()
    await nextTick()
    expect(check.open).toBe(false)
  })

  it('Include clearance zones asks again, and lists plug clearances but not other hidden parts', async () => {
    const documentStore = useDocumentStore()
    documentStore.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }, LOCAL)
    const ethernet = /** @type {any} */ (documentStore.raw.bodies()[0].geometry).parts.ethernet
    const [min, max] = boundsOf(ethernet)
    documentStore.append(cube('box', 'Box', [max[0], (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], [4, 6, 6]), LOCAL)
    const selection = useSelectionStore()
    selection.select('pi')
    selection.toggle('box')
    const check = useOverlapCheckStore()
    check.start(['pi', 'box'])
    await done(check)
    expect(check.rows.map((row) => row.label)).toEqual(['Pi 5 › ethernet × Box'])
    check.setIncludeHidden(true)
    await done(check)
    await vi.waitFor(() => expect(check.rows.map((row) => row.label)).toContain('Pi 5 › clearance-ethernet × Box'))
    expect(check.rows.every((row) => !/mount|hole/i.test(row.label))).toBe(true)
    expect(check.rows.find((row) => row.label.includes('clearance-ethernet'))?.clearance).toBe(true)
  })

  it('does not open on fewer than two bodies', () => {
    const { check } = setUp()
    check.start(['a'])
    expect(check.open).toBe(false)
  })
})
