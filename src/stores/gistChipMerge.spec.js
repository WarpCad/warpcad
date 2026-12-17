// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — duck-typed fakes of the storage boundary; the store under test is typed.
import { createPinia, getActivePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'

import { serializeProject } from '../core/project.js'
import { useDocumentStore } from './document.js'
import { setPersistenceDependencies, usePersistenceStore } from './persistence.js'

/**
 * `TODO/io-047` — a merge that brings nothing in leaves the chip's gist or snippet count as it was.
 * A merge moves the document's version whatever it brings, and the chip counts versions.
 */

const cube = (id, x) => ({ id, op: 'primitive.cuboid', name: id, params: { size: [10, 10, 10], center: [x, 0, 5] } })

const GIST = { id: 'aa5a315d61ae9438b18d', public: false, lastRevision: 'b'.repeat(40), owner: 'octocat' }
const SNIPPET = { id: '4242', public: false, updatedAt: null, owner: 'tanuki' }

/** A save target whose one file the spec can rewrite. */
function fakeFiles() {
  const disk = { text: '', lastModified: 1000 }
  const files = {
    capabilities: { mode: 'native', canSaveInPlace: true, saveLabel: 'Save', saveAsLabel: 'Save As…', openLabel: 'Open…' },
    currentName: 'bracket.ndjson',
    async save() {
      return { ok: true, mode: 'native', name: 'bracket.ndjson' }
    },
    async open() {
      return { ok: true, name: 'bracket.ndjson', text: disk.text, handle: {}, lastModified: disk.lastModified }
    },
    adopt() {},
    forgetHandle() {},
    async readCurrent(known) {
      if (known && known.lastModified === disk.lastModified) return { ok: true, name: 'bracket.ndjson', text: '', lastModified: disk.lastModified }
      return { ok: true, name: 'bracket.ndjson', text: disk.text, lastModified: disk.lastModified }
    },
  }
  return { files, disk }
}

let env

beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  env = fakeFiles()
  setPersistenceDependencies({ backend: { async load() { return null }, async save() {}, async keepUnreadable() {} }, files: env.files })
})
afterEach(() => {
  usePersistenceStore().stop()
  setPersistenceDependencies(null)
  vi.useRealTimers()
})

/** Let a merge finish and its notice leave the chip. */
async function settle(promise) {
  await vi.advanceTimersByTimeAsync(100)
  const result = await promise
  await vi.advanceTimersByTimeAsync(10_000)
  return result
}

/** A project with two steps, just written to its gist or snippet. Returns the written text. */
function published(kind) {
  const documentStore = useDocumentStore()
  documentStore.append(cube('cube-1', 0))
  documentStore.append(cube('cube-2', 20))
  const raw = toRaw(documentStore.raw)
  if (kind === 'snippet') raw.setSnippet(SNIPPET, { origin: 'snippet' })
  else raw.setGist(GIST, { origin: 'gist' })
  documentStore.refresh()
  const persistence = usePersistenceStore()
  if (kind === 'snippet') persistence.noteSnippetSaved(Date.now())
  else persistence.noteGistSaved(Date.now())
  return serializeProject(documentStore.raw)
}

describe.each(['gist', 'snippet'])('the %s chip after a merge (TODO/io-047)', (kind) => {
  const noun = kind === 'gist' ? 'Gist' : 'Snippet'

  it('a merge that brings nothing in leaves the chip on Saved to …', async () => {
    const copy = published(kind)
    const persistence = usePersistenceStore()
    const before = persistence.chipText
    expect(before).toMatch(new RegExp(`^Saved to ${kind} · \\d\\d:\\d\\d$`))

    const result = await settle(persistence.mergeText(copy, `the ${kind}`))

    expect(result).toMatchObject({ ok: true })
    expect(persistence.chipText).toBe(before)
    expect(persistence.chipTone).toBe('saved')
  })

  it('an unsaved change made before a no-op merge is still counted, once', async () => {
    const copy = published(kind)
    useDocumentStore().append(cube('cube-3', 40))
    const persistence = usePersistenceStore()

    await settle(persistence.mergeText(copy, `the ${kind}`))

    expect(persistence.chipText).toBe(`${noun}: 1 change not saved`)
  })

  it('a merge that does bring something in is counted', async () => {
    const written = published(kind)
    const mine = getActivePinia()
    // Another copy of the written project, one step further on.
    setActivePinia(createPinia())
    env.disk.text = written
    await settle(usePersistenceStore().openFile())
    useDocumentStore().append(cube('cube-3', 40))
    const newer = serializeProject(useDocumentStore().raw)
    setActivePinia(mine)
    const persistence = usePersistenceStore()

    await settle(persistence.mergeText(newer, `the ${kind}`))

    expect(useDocumentStore().raw.entries).toHaveLength(3)
    expect(persistence.chipText).toBe(`${noun}: 1 change not saved`)
  })
})

/** The written project, opened on another device and taken one step further, as that device would save it to the gist. */
async function newerCopy(written) {
  const mine = getActivePinia()
  setActivePinia(createPinia())
  env.disk.text = written
  await settle(usePersistenceStore().openFile())
  useDocumentStore().append(cube('cube-3', 40))
  const newer = serializeProject(useDocumentStore().raw)
  setActivePinia(mine)
  return newer
}

describe.each(['gist', 'snippet'])('the %s chip after merging its own newer copy (TODO/io-051)', (kind) => {
  const noun = kind === 'gist' ? 'Gist' : 'Snippet'

  it('level with the copy, merging it in leaves the chip on Saved to …', async () => {
    const newer = await newerCopy(published(kind))
    const persistence = usePersistenceStore()
    expect(persistence.chipText).toMatch(new RegExp(`^Saved to ${kind} · `))

    const result = await settle(persistence.mergeText(newer, `the ${kind}`, { remoteCopy: true }))

    expect(result).toMatchObject({ ok: true })
    expect(useDocumentStore().raw.entries).toHaveLength(3)
    expect(persistence.chipText).toMatch(new RegExp(`^Saved to ${kind} · \\d\\d:\\d\\d$`))
    expect(persistence.chipTone).toBe('saved')
  })

  it('with a step unsaved before the merge, that step is still counted', async () => {
    const newer = await newerCopy(published(kind))
    useDocumentStore().append(cube('cube-4', 60))
    const persistence = usePersistenceStore()

    await settle(persistence.mergeText(newer, `the ${kind}`, { remoteCopy: true }))

    expect(useDocumentStore().raw.entries).toHaveLength(4)
    expect(persistence.chipText).toMatch(new RegExp(`^${noun}: \\d+ changes? not saved$`))
  })

  it('a Merge file… of a file that is not the copy is still counted', async () => {
    const newer = await newerCopy(published(kind))
    const persistence = usePersistenceStore()

    await settle(persistence.mergeText(newer, 'a-file.ndjson'))

    expect(persistence.chipText).toBe(`${noun}: 1 change not saved`)
  })
})

describe('the file on disk (TODO/io-047)', () => {
  it('a rewrite that brings nothing in does not move the gist chip', async () => {
    const text = published('gist')
    env.disk.text = text
    const persistence = usePersistenceStore()
    await settle(persistence.openFile())
    persistence.noteGistSaved(Date.now())
    const before = persistence.chipText

    // Different bytes, the same project.
    env.disk.text = `${text}\n`
    env.disk.lastModified += 1000
    await settle(persistence.checkDiskFile())

    expect(persistence.diskChanged).toBe(false)
    expect(persistence.chipText).toBe(before)
  })
})
