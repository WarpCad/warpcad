// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — duck-typed fakes of the storage boundary; the modules under test are typechecked.
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { leaningLoft, unbuildableProjectText } from '../core/__fixtures__/unbuildable.js'
import { createDocument } from '../core/document.js'
import UnbuiltBanner from '../components/display/UnbuiltBanner.vue'
import { parseProject, serializeProject } from '../core/project.js'
import { useDocumentStore } from './document.js'
import { useExportDialogStore } from './exportDialog.js'
import { setPersistenceDependencies, usePersistenceStore } from './persistence.js'
import { useShareStore } from './share.js'
import { useSharedExportStore } from './sharedExport.js'
import { useTimelineStore } from './timeline.js'
import { useUnbuiltStore } from './unbuilt.js'

/**
 * `TODO/core-204`: every way a project with a step this build can't build comes in, what the user
 * reads about it, and what is kept in the browser and written to a file afterwards.
 */

const STEP = "step 2 (Chamfer Top (+Z) 3 mm on Loft 1)"
const OPEN_TEXT = `1 step can't be built, so the model is shown without it: ${STEP}.`
const EXPORT_TEXT = `1 step can't be built, so the exported file won't include it: ${STEP}.`

const cube = (id, x) => ({ id, op: 'primitive.cuboid', name: id, params: { size: [10, 10, 10], center: [x, 0, 5] } })

/** @param {{ text: string, savedAt: number } | null} stored */
function fakeStorage(stored = null) {
  const backend = {
    stored,
    saves: [],
    unreadable: [],
    async load() {
      return backend.stored
    },
    async save(record) {
      backend.saves.push(record)
      backend.stored = record
    },
    async keepUnreadable(record) {
      backend.unreadable.push(record)
    },
  }
  const files = {
    capabilities: { mode: 'fallback', canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
    currentName: null,
    saved: [],
    async save(text) {
      files.saved.push(text)
      return { ok: true, mode: 'fallback', name: 'x.warpcad' }
    },
    async open() {
      return null
    },
    adopt() {},
    forgetHandle() {},
  }
  setPersistenceDependencies({ backend, files })
  return { backend, files }
}

const upright = () => {
  const record = structuredClone(leaningLoft)
  record.params.slices[1].profiles[0].centerMm = [0, 0]
  return record
}

describe('a project with a step this build cannot build, in the app (TODO/core-204)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.useRealTimers()
    setPersistenceDependencies(null)
  })

  it('restores after a reload, says which step, and leaves the stored copy alone', async () => {
    const text = unbuildableProjectText()
    const { backend } = fakeStorage({ text, savedAt: 1 })
    const persistence = usePersistenceStore()
    await persistence.start()
    expect(useDocumentStore().bodies.map((body) => body.id)).toEqual(['loft-1', 'cube-1'])
    expect(persistence.chipTone).not.toBe('error')
    expect(backend.unreadable).toEqual([])
    expect(useUnbuiltStore().text).toBe(OPEN_TEXT)

    await vi.advanceTimersByTimeAsync(5000)
    expect(backend.stored.text).toBe(text)

    // After an edit the stored copy has both the edit and the step.
    useDocumentStore().append(cube('cube-9', 90))
    await nextTick()
    await vi.advanceTimersByTimeAsync(5000)
    const kept = parseProject(backend.stored.text).entries
    expect(kept.map((entry) => entry.record.id)).toEqual(['loft-1', 'loft-1-chamfer', 'loft-1-move', 'cube-1', 'cube-9'])
    expect(kept[1]).toEqual(parseProject(text).entries[1])
    expect(backend.stored.text).not.toContain('leftBroken')
  })

  it('opens from a file, autosaves exactly what was opened, and downloads it unchanged', async () => {
    const text = unbuildableProjectText()
    const { backend, files } = fakeStorage()
    const persistence = usePersistenceStore()
    await persistence.start()
    expect(await persistence.openText(text, 'post.warpcad')).toMatchObject({ ok: true, name: 'post.warpcad', steps: 4 })
    await vi.advanceTimersByTimeAsync(5000)
    for (const record of backend.saves) expect(record.text).toBe(text)
    await persistence.saveFile()
    expect(files.saved).toEqual([text])
  })

  it('merges with a copy that has the same step without calling it a conflict', async () => {
    const text = unbuildableProjectText()
    fakeStorage()
    const persistence = usePersistenceStore()
    await persistence.start()
    await persistence.openText(text, 'post.warpcad')
    const parsed = parseProject(text)
    const theirs = createDocument()
    theirs.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    theirs.append(cube('cube-9', 90), { origin: 'local' })
    const outcome = await persistence.mergeText(serializeProject(theirs), 'copy.warpcad')
    expect(outcome).toMatchObject({ ok: true })
    expect(useDocumentStore().bodies.map((body) => body.id)).toEqual(['loft-1', 'cube-1', 'cube-9'])
    expect(useDocumentStore().raw.brokenSteps().map((step) => step.id)).toEqual(['loft-1-chamfer'])
    expect(serializeProject(useDocumentStore().raw)).not.toContain('leftBroken')
  })

  it('the banner names the step, shows it in History, and goes when dismissed or repaired', async () => {
    fakeStorage()
    const documentStore = useDocumentStore()
    const persistence = usePersistenceStore()
    await persistence.start()
    const banner = mount(UnbuiltBanner)
    expect(banner.find('[data-testid="unbuilt-banner"]').exists()).toBe(false)

    await persistence.openText(unbuildableProjectText(), 'post.warpcad')
    await nextTick()
    expect(banner.get('[data-testid="unbuilt-banner-text"]').text()).toBe(`${OPEN_TEXT} Nothing was removed from your project.`)
    await banner.get('[data-testid="unbuilt-banner-show"]').trigger('click')
    expect(useTimelineStore().open).toBe(true)
    expect(useTimelineStore().selectedId).toBe('loft-1-chamfer')

    await banner.get('[data-testid="unbuilt-banner-dismiss"]').trigger('click')
    expect(banner.find('[data-testid="unbuilt-banner"]').exists()).toBe(false)
    // Opening again says it again.
    await persistence.openText(unbuildableProjectText(), 'post.warpcad')
    await nextTick()
    expect(banner.find('[data-testid="unbuilt-banner"]').exists()).toBe(true)

    documentStore.revise([{ id: 'loft-1', record: upright() }])
    await nextTick()
    expect(banner.find('[data-testid="unbuilt-banner"]').exists()).toBe(false)
    expect(useUnbuiltStore().exportText).toBe('')
    documentStore.undo()
    await nextTick()
    expect(banner.find('[data-testid="unbuilt-banner"]').exists()).toBe(true)
  })

  it('counts and names several steps, and only the first three', async () => {
    fakeStorage()
    await usePersistenceStore().start()
    const text = unbuildableProjectText((document) => {
      for (const id of ['a', 'b', 'c']) document.append({ id, op: 'primitive.sphere', name: `Ball ${id}`, params: { diameter: 5, center: [0, 90, 0] } }, { origin: 'local' })
    }).replaceAll('"diameter":5', '"diameter":-5')
    await usePersistenceStore().openText(text, 'post.warpcad')
    expect(useUnbuiltStore().text).toMatch(/^4 steps can't be built, so the model is shown without them: step 2 \(.*\), step 5 \(.*\), step 6 \(.*\) and 1 more\.$/)
  })

  it('the Export popover says the file will be missing it', async () => {
    fakeStorage()
    await usePersistenceStore().start()
    const dialog = useExportDialogStore()
    expect(dialog.unbuiltNote).toBe('')
    await usePersistenceStore().openText(unbuildableProjectText(), 'post.warpcad')
    expect(dialog.unbuiltNote).toBe(EXPORT_TEXT)
  })

  it('a shared link opens, and the Shared view and its export say so', async () => {
    fakeStorage()
    const share = useShareStore()
    const text = unbuildableProjectText()
    const records = text.trim().split('\n').map((line) => JSON.parse(line))
    await share.show(share.begin(), { ok: true, records, name: 'Post', note: '' })
    expect(share.phase).toBe('ready')
    expect(share.unbuiltText).toBe(OPEN_TEXT)
    expect(useSharedExportStore().unbuiltNote).toBe(EXPORT_TEXT)
    // The viewer's own project has no such step, so its banner stays away.
    expect(useUnbuiltStore().text).toBe('')
  })
})
