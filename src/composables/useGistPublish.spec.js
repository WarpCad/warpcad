// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — drives hand-written duck-typed fakes of the gist backend and the credential
// store; the modules under test are fully typed and checked by `npm run typecheck`.
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, toRaw } from 'vue'

import { createDocument } from '../core/document.js'
import { gistLink, isGistRawUrl } from '../core/gistLink.js'
import { GIST_BUSY_MESSAGE, gistMessage } from '../core/gistMessages.js'
import { extraFileNamesOf } from '../core/gistReadme.js'
import { parseProject, serializeProject } from '../core/project.js'
import { defineVariable } from '../core/variables.js'
import { GistError } from '../storage/gistBackend.js'
import { hasWrittenTarget, setWrittenTargetsStorage } from '../storage/writtenTargets.js'
import { useDocumentStore } from '../stores/document.js'
import { useGistStlChoiceStore } from '../stores/gistStlChoice.js'
import { setGistDependencies, useGistStore } from '../stores/gist.js'
import { useMergeStore } from '../stores/merge.js'
import { setPersistenceDependencies, usePersistenceStore } from '../stores/persistence.js'
import { useTargetConfirmStore } from '../stores/targetConfirm.js'
import { useTimelineStore } from '../stores/timeline.js'
import { GIST_ORIGIN, useGistPublish } from './useGistPublish.js'

/**
 * `TODO/io-017` Stage 2 — publishing, updating and stopping a gist, against the real document and
 * persistence stores. Only the boundary is faked (`CLAUDE.md`): the gist client, the credential
 * store, IndexedDB and the file layer. No real token, no network.
 */

const TOKEN = 'github_pat_FAKEfake_0123456789abcdefGIST'
const ID = 'aa11bb22cc33dd44ee55ff6677889900'
const REV1 = '1'.repeat(40)
const REV2 = '2'.repeat(40)
const REV3 = '3'.repeat(40)
const NOW = Date.UTC(2026, 9, 28, 14, 5)

const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Base', params: { size: [20, 20, 20], center: [0, 0, 10] } }
const CYLINDER = { id: 'cyl-1', op: 'primitive.cylinder', name: 'Back plate', params: { diameter: 16, height: 20, center: [-40, 0, 10] } }

function memoryCredentials() {
  const records = new Map()
  return {
    records,
    async read(key) {
      const value = records.get(key)
      return value === undefined ? null : { ...value }
    },
    async write(key, record) {
      records.set(key, { ...record })
    },
    async clear(key) {
      records.delete(key)
    },
    close() {},
  }
}

/** `localStorage`, in memory: what this browser has written (`TODO/io-056`). */
function memoryStorage() {
  const items = new Map()
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) }
}

/** A gist that holds the project file last written to it, as GitHub does. */
function fakeBackend() {
  let held = ''
  const keep = (files) => {
    held = Object.entries(files).find(([name]) => /\.(warpcad|ndjson)$/.test(name))?.[1] ?? held
  }
  return {
    validateGistToken: vi.fn(async () => ({ login: 'octocat', expiresAt: null, broaderThanNeeded: false, tokenKind: 'fine-grained' })),
    createGist: vi.fn(async ({ files }) => {
      keep(files)
      return { id: ID, revision: REV1, url: `https://gist.github.com/${ID}`, rawUrls: {} }
    }),
    updateGist: vi.fn(async ({ files }) => {
      keep(files)
      return { id: ID, revision: REV2, url: `https://gist.github.com/${ID}`, rawUrls: {} }
    }),
    deleteGist: vi.fn(async () => {}),
    readGist: vi.fn(async () => ({ id: ID, description: '', text: held, revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' })),
  }
}

/** The file layer: records what **Download copy** would have downloaded. */
function fakeFiles() {
  const layer = {
    saved: /** @type {string[]} */ ([]),
    capabilities: { mode: 'fallback', canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
    currentName: null,
    async save(text) {
      layer.saved.push(text)
      return { ok: true, mode: 'fallback', name: 'phone-stand.warpcad' }
    },
    open: async () => ({ ok: false, cancelled: true }),
    adopt() {},
    forgetHandle() {},
  }
  return layer
}

function memoryBackend() {
  const store = {
    stored: null,
    saves: [],
    async load() {
      return store.stored
    },
    async save(record) {
      store.saves.push(record)
      store.stored = record
    },
    async keepUnreadable() {},
  }
  return store
}

let backend
let files
let autosave

/** The composable inside a scope, as a component's setup would hold it. */
function mount() {
  const scope = effectScope()
  const api = scope.run(() => useGistPublish({ now: () => NOW }))
  return { scope, api }
}

/** A project with two named bodies, called "Phone stand". */
function buildProject() {
  const documentStore = useDocumentStore()
  documentStore.append(CUBE)
  documentStore.append(CYLINDER)
  usePersistenceStore().projectName = 'Phone stand'
}

/** The README text the last call of `fn` carried. */
const readmeOf = (fn, name = 'phone-stand.md') => fn.mock.calls.at(-1)[0].files[name]

/**
 * Another device's copy of a published project (`TODO/io-019`): the gist's file read back into a
 * document of its own — its own replica, as a phone that opened the link holds it — one edit,
 * and the bytes that device's **Update gist** would have written.
 *
 * @param {string} text
 * @param {(document: ReturnType<typeof createDocument>) => void} edit
 */
function otherDevice(text, edit) {
  const parsed = parseProject(text)
  const other = createDocument({ foldCache: null })
  other.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
  edit(other)
  return serializeProject(other)
}

/** The record ids in a project file, sorted. @param {string} text */
const idsOf = (text) => parseProject(text).entries.map((entry) => entry.record.id).sort()

beforeEach(async () => {
  setActivePinia(createPinia())
  setWrittenTargetsStorage(memoryStorage())
  backend = fakeBackend()
  files = fakeFiles()
  autosave = memoryBackend()
  setGistDependencies({ backend, credentials: memoryCredentials() })
  setPersistenceDependencies({ backend: autosave, files })
  await useGistStore().connect(TOKEN)
  backend.validateGistToken.mockClear()
})

afterEach(() => {
  usePersistenceStore().stop()
  setGistDependencies(null)
  setPersistenceDependencies(null)
  setWrittenTargetsStorage(undefined)
})

describe('publish — the gates', () => {
  it('an empty project publishes nothing', async () => {
    const { scope, api } = mount()
    expect(api.canPublish.value).toBe(false)
    const result = await api.publish()
    expect(result).toMatchObject({ ok: false, kind: 'no-bodies' })
    expect(backend.createGist).not.toHaveBeenCalled()
    scope.stop()
  })

  it('without a connected token it publishes nothing and says to connect', async () => {
    await useGistStore().disconnect()
    buildProject()
    const { scope, api } = mount()
    expect(api.canPublish.value).toBe(false)
    const result = await api.publish()
    expect(result).toMatchObject({ ok: false, kind: 'not-connected' })
    expect(backend.createGist).not.toHaveBeenCalled()
    scope.stop()
  })
})

describe('publish — the two calls', () => {
  it('creates a secret gist with the project file and a placeholder README, then patches the real README', async () => {
    buildProject()
    const { scope, api } = mount()
    expect(api.canPublish.value).toBe(true)
    const result = await api.publish()

    expect(backend.createGist).toHaveBeenCalledTimes(1)
    const created = backend.createGist.mock.calls[0][0]
    expect(created.token).toBe(TOKEN)
    expect(created.public).toBe(false)
    expect(Object.keys(created.files).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad'])
    // The placeholder has no id yet, so no Open in WarpCad link.
    expect(created.files['phone-stand.md']).not.toContain('Open in WarpCad')
    expect(created.files['phone-stand.md']).toContain('# Phone stand')

    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    const patched = backend.updateGist.mock.calls[0][0]
    expect(patched.id).toBe(ID)
    expect(Object.keys(patched.files)).toEqual(['phone-stand.md'])
    const readme = patched.files['phone-stand.md']
    expect(readme).toContain(`[Open in WarpCad](${gistLink(ID)})`)
    const raw = `https://gist.githubusercontent.com/octocat/${ID}/raw/phone-stand.warpcad`
    expect(isGistRawUrl(raw)).toBe(true)
    expect(readme).toContain(`(<${raw}>)`)
    expect(readme).toContain('- Last published 2026-10-28 14:05 UTC')

    expect(result).toEqual({ ok: true, id: ID, link: gistLink(ID), revision: REV2, name: 'Phone stand' })
    expect(toRaw(useDocumentStore().raw).gist()).toEqual({ id: ID, public: false, lastRevision: REV2, owner: 'octocat' })
    expect(api.published.value).toBe(true)
    expect(api.shortLink.value).toBe(gistLink(ID))
    expect(api.pageUrl.value).toBe(`https://gist.github.com/${ID}`)
    expect(api.link()).toBe(gistLink(ID))
    const gist = useGistStore()
    expect(gist.publishState).toBe('idle')
    expect(gist.lastPublishedAt).toBe(NOW)
    expect(gist.lastErrorKind).toBe('')
    scope.stop()
  })

  it('the project file is byte-identical to Download copy', async () => {
    buildProject()
    await usePersistenceStore().saveFile()
    const downloaded = files.saved.at(-1)
    const { scope, api } = mount()
    await api.publish()
    expect(typeof downloaded).toBe('string')
    expect(backend.createGist.mock.calls[0][0].files['phone-stand.warpcad']).toBe(downloaded)
    scope.stop()
  })

  it('Make it public is only sent when asked for, and is recorded', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish({ public: true })
    expect(backend.createGist.mock.calls[0][0].public).toBe(true)
    expect(toRaw(useDocumentStore().raw).gist().public).toBe(true)
    scope.stop()
  })

  it('setting the field is not an undo step', async () => {
    buildProject()
    const documentStore = useDocumentStore()
    const label = documentStore.undoLabel
    const { scope, api } = mount()
    await api.publish()
    expect(documentStore.undoLabel).toBe(label)
    documentStore.undo()
    expect(toRaw(documentStore.raw).gist()?.id).toBe(ID)
    scope.stop()
  })

  it('a failed README patch still publishes: the gist exists and the link works, with a warning', async () => {
    backend.updateGist.mockRejectedValueOnce(new GistError('server', 'GitHub is having trouble right now'))
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result).toEqual({ ok: true, id: ID, link: gistLink(ID), revision: REV1, name: 'Phone stand', warning: 'readme' })
    expect(toRaw(useDocumentStore().raw).gist()).toEqual({ id: ID, public: false, lastRevision: REV1, owner: 'octocat' })
    expect(useGistStore().lastWarning).toBe('readme')
    scope.stop()
  })

  it('a failed create changes nothing and reports fixed wording', async () => {
    backend.createGist.mockRejectedValueOnce(new GistError('rate-limited', `limited; token ${TOKEN}`))
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result).toEqual({ ok: false, kind: 'rate-limited', message: 'GitHub is busy. Try again in a few minutes.' })
    expect(toRaw(useDocumentStore().raw).gist()).toBeNull()
    expect(backend.updateGist).not.toHaveBeenCalled()
    const gist = useGistStore()
    expect(gist.publishState).toBe('idle')
    expect(gist.lastErrorKind).toBe('rate-limited')
    expect(gist.lastErrorMessage).not.toContain(TOKEN)
    scope.stop()
  })

  it('reports publishing while the calls are in flight, and refuses a second call meanwhile', async () => {
    /** @type {(value: any) => void} */
    let release = () => {}
    backend.createGist.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
    buildProject()
    const { scope, api } = mount()
    const first = api.publish()
    // Busy from the tap itself, before anything has been sent.
    expect(useGistStore().publishState).toBe('publishing')
    await vi.waitFor(() => expect(backend.createGist).toHaveBeenCalled())
    expect(await api.publish()).toMatchObject({ ok: false, kind: 'busy' })
    release({ id: ID, revision: REV1, url: '', rawUrls: {} })
    expect((await first).ok).toBe(true)
    expect(useGistStore().publishState).toBe('idle')
    scope.stop()
  })

  it('a project replaced while the gist was being created never gets the field', async () => {
    /** @type {(value: any) => void} */
    let release = () => {}
    backend.createGist.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
    buildProject()
    const { scope, api } = mount()
    const pending = api.publish()
    await vi.waitFor(() => expect(backend.createGist).toHaveBeenCalled())
    useDocumentStore().load([], null, 'normal')
    release({ id: ID, revision: REV1, url: '', rawUrls: {} })
    const result = await pending
    expect(result).toMatchObject({ ok: true, id: ID, warning: 'project-changed' })
    expect(toRaw(useDocumentStore().raw).gist()).toBeNull()
    expect(backend.updateGist).not.toHaveBeenCalled()
    scope.stop()
  })

  it('an already-published project is updated, not published twice', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    expect(await api.publish()).toMatchObject({ ok: false, kind: 'already-published' })
    expect(backend.createGist).toHaveBeenCalledTimes(1)
    scope.stop()
  })
})

describe('the README carries the minimum', () => {
  it('lists body names only; never intent text or standing instructions, which stay in the project file', async () => {
    const documentStore = useDocumentStore()
    toRaw(documentStore.raw).append(CUBE, { origin: 'local', intent: 'SECRET-INTENT-TEXT' })
    documentStore.refresh()
    documentStore.append(CYLINDER)
    documentStore.setStandingInstructions('SECRET-STANDING-INSTRUCTIONS')
    usePersistenceStore().projectName = 'Phone stand'
    const { scope, api } = mount()
    await api.publish()
    const created = backend.createGist.mock.calls[0][0]
    for (const readme of [created.files['phone-stand.md'], readmeOf(backend.updateGist)]) {
      expect(readme).toContain('2 bodies: Base, Back plate')
      expect(readme).not.toContain('SECRET-INTENT-TEXT')
      expect(readme).not.toContain('SECRET-STANDING-INSTRUCTIONS')
      expect(readme).not.toContain(TOKEN)
    }
    // The owner chose to publish the whole project: the file itself still carries them.
    expect(created.files['phone-stand.warpcad']).toContain('SECRET-STANDING-INSTRUCTIONS')
    expect(created.description).not.toContain('SECRET')
    scope.stop()
  })
})

describe('update — the gist is read first, and merged in when it changed (io-019)', () => {
  /** The revision another device wrote: never one this session or this project published. */
  const THEIRS = 'f'.repeat(40)

  /**
   * A published project with one local step since. `gistText` is the project file as the gist
   * holds it after the publish — what another device that opened the link started from.
   */
  async function published() {
    buildProject()
    const mounted = mount()
    await mounted.api.publish()
    const gistText = backend.createGist.mock.calls[0][0].files['phone-stand.warpcad']
    backend.createGist.mockClear()
    backend.updateGist.mockClear()
    backend.updateGist.mockResolvedValue({ id: ID, revision: REV3, url: '', rawUrls: {} })
    useDocumentStore().append({ ...CUBE, id: 'cube-2', name: 'Lip', params: { size: [5, 5, 5], center: [40, 0, 2.5] } })
    return { ...mounted, gistText }
  }

  /** The gist as another device left it: `text` at {@link THEIRS}. @param {string} text */
  const theirGist = (text) => ({ id: ID, description: 'Phone stand', text, revision: THEIRS, updatedAt: null, fileName: 'phone-stand.warpcad' })

  const PHONE_ROW = { id: 'phone-1', op: 'primitive.sphere', name: 'Knob', params: { diameter: 8, center: [0, 30, 4] } }

  it('reads the gist first and, at the revision last published, patches the same id with both files', async () => {
    const { scope, api } = await published()
    const expected = serializeProject(toRaw(useDocumentStore().raw))
    const result = await api.update()
    // With the token: an authenticated read is not the 60 s public cache (`TODO/io-038`).
    expect(backend.readGist).toHaveBeenCalledWith({ id: ID, token: TOKEN })
    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    const patched = backend.updateGist.mock.calls[0][0]
    expect(patched.id).toBe(ID)
    expect(patched.token).toBe(TOKEN)
    expect(Object.keys(patched.files).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad'])
    // Exactly what Download copy would have written at that moment.
    expect(patched.files['phone-stand.warpcad']).toBe(expected)
    expect(patched.files['phone-stand.md']).toContain('3 bodies: Base, Back plate, Lip')
    expect(result).toEqual({ ok: true, id: ID, link: gistLink(ID), revision: REV3, name: 'Phone stand' })
    expect(toRaw(useDocumentStore().raw).gist().lastRevision).toBe(REV3)
    expect(backend.createGist).not.toHaveBeenCalled()
    scope.stop()
  })

  it('a gist another device updated is merged in first, then patched with the merged project', async () => {
    const { scope, api, gistText } = await published()
    const phone = otherDevice(gistText, (doc) => doc.append(structuredClone(PHONE_ROW), { origin: 'local' }))
    backend.readGist.mockResolvedValueOnce(theirGist(phone))
    /** What the open project held when the PATCH went out: the merge must already have landed. */
    let idsAtPatch = []
    let textAtPatch = ''
    backend.updateGist.mockImplementationOnce(async () => {
      idsAtPatch = useDocumentStore().raw.entries.map((entry) => entry.record.id).sort()
      textAtPatch = serializeProject(toRaw(useDocumentStore().raw))
      return { id: ID, revision: REV3, url: '', rawUrls: {} }
    })

    const result = await api.update()

    expect(result).toEqual({ ok: true, id: ID, link: gistLink(ID), revision: REV3, name: 'Phone stand' })
    // Both devices' steps, locally and in the gist.
    expect(idsAtPatch).toEqual(['cube-1', 'cube-2', 'cyl-1', 'phone-1'])
    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    const patched = backend.updateGist.mock.calls[0][0]
    expect(idsOf(patched.files['phone-stand.warpcad'])).toEqual(['cube-1', 'cube-2', 'cyl-1', 'phone-1'])
    // Exactly the merged project, serialised after the merge (Download copy's bytes at that moment).
    expect(patched.files['phone-stand.warpcad']).toBe(textAtPatch)
    expect(patched.files['phone-stand.md']).toContain('4 bodies')
    // The merge said what came in, with Undo merge — the strip every merge shows.
    expect(useMergeStore().notice).toMatchObject({ kind: 'toast', text: 'Merged 1 step from the gist', undoable: true })
    expect(toRaw(useDocumentStore().raw).gist().lastRevision).toBe(REV3)
    scope.stop()
  })

  it('a merge is not a local undo step: Undo still takes back the last local edit, not the phone\'s', async () => {
    const { scope, api, gistText } = await published()
    backend.readGist.mockResolvedValueOnce(theirGist(otherDevice(gistText, (doc) => doc.append(structuredClone(PHONE_ROW), { origin: 'local' }))))
    await api.update()
    useDocumentStore().undo()
    expect(useDocumentStore().raw.entries.map((entry) => entry.record.id).sort()).toEqual(['cube-1', 'cyl-1', 'phone-1'])
    scope.stop()
  })

  it('a gist that now holds a different project is refused: nothing merged, nothing written', async () => {
    const { scope, api } = await published()
    const stranger = createDocument({ foldCache: null })
    stranger.append({ id: 'ball-1', op: 'primitive.sphere', name: 'Ball', params: { diameter: 30, center: [0, 0, 15] } }, { origin: 'local' })
    backend.readGist.mockResolvedValueOnce(theirGist(serializeProject(stranger)))
    const before = serializeProject(toRaw(useDocumentStore().raw))

    const result = await api.update()

    expect(result).toEqual({ ok: false, kind: 'different-project', message: gistMessage('different-project', 'update') })
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(serializeProject(toRaw(useDocumentStore().raw))).toBe(before)
    expect(useMergeStore().notice).toBeNull()
    expect(useGistStore().lastErrorKind).toBe('different-project')
    scope.stop()
  })

  it('a gist whose project does not read is refused: nothing merged, nothing written', async () => {
    const { scope, api } = await published()
    backend.readGist.mockResolvedValueOnce(theirGist('{"id":"x","op":"primitive.cuboid"'))
    const before = serializeProject(toRaw(useDocumentStore().raw))
    expect(await api.update()).toMatchObject({ ok: false, kind: 'unreadable' })
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(serializeProject(toRaw(useDocumentStore().raw))).toBe(before)
    scope.stop()
  })

  it('a merge with conflicts shows the banner and writes nothing; the next Update publishes the result', async () => {
    const { scope, api, gistText } = await published()
    // Here: move the base. There: round its top edge. The phone's fillet folds second, and
    // conflicts with the move (`docs-022`).
    useDocumentStore().append({ id: 'move-1', op: 'transform.translate', target: 'cube-1', supersedes: 'cube-1', params: { vector: [5, 0, 0] } })
    const phone = otherDevice(gistText, (doc) => {
      doc.setStandingInstructions('Keep the top edge rounded', { origin: 'local' })
      doc.append({ id: 'fillet-1', op: 'modify.filletRim', target: 'cube-1', supersedes: 'cube-1', params: { face: 'top', radius: 2 } }, { origin: 'local' })
    })
    backend.readGist.mockResolvedValueOnce(theirGist(phone))

    const result = await api.update()

    expect(result).toEqual({ ok: false, kind: 'merge-conflict', message: gistMessage('merge-conflict', 'update') })
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(useMergeStore().notice).toMatchObject({ kind: 'banner', conflictIds: ['fillet-1'], undoable: true })
    // The gist's revision is now in this project, so it is not merged a second time…
    expect(toRaw(useDocumentStore().raw).gist().lastRevision).toBe(THEIRS)
    expect(useDocumentStore().raw.entries.map((entry) => entry.record.id)).toContain('fillet-1')

    // …and, once the person has looked, Update gist publishes what they have.
    backend.readGist.mockResolvedValueOnce(theirGist(phone))
    const again = await api.update()
    expect(again).toMatchObject({ ok: true, revision: REV3 })
    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    expect(idsOf(backend.updateGist.mock.calls[0][0].files['phone-stand.warpcad'])).toContain('fillet-1')
    scope.stop()
  })

  it('a rate-limited read says GitHub is busy and merges and writes nothing', async () => {
    const { scope, api } = await published()
    backend.readGist.mockRejectedValueOnce(new GistError('rate-limited', 'GitHub is limiting requests right now'))
    const before = serializeProject(toRaw(useDocumentStore().raw))
    expect(await api.update()).toEqual({ ok: false, kind: 'rate-limited', message: GIST_BUSY_MESSAGE })
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(serializeProject(toRaw(useDocumentStore().raw))).toBe(before)
    expect(useMergeStore().notice).toBeNull()
    scope.stop()
  })

  it('while History is previewing an earlier step it does not merge: refused, nothing written', async () => {
    const { scope, api, gistText } = await published()
    useTimelineStore().selectRow(CUBE.id)
    expect(useMergeStore().unavailableReason).not.toBe('')
    backend.readGist.mockResolvedValueOnce(theirGist(otherDevice(gistText, (doc) => doc.append(structuredClone(PHONE_ROW), { origin: 'local' }))))
    const before = serializeProject(toRaw(useDocumentStore().raw))

    expect(await api.update()).toEqual({ ok: false, kind: 'merge-unavailable', message: gistMessage('merge-unavailable', 'update') })
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(serializeProject(toRaw(useDocumentStore().raw))).toBe(before)
    scope.stop()
  })

  it('a project replaced while the gist was being read is not merged into or published', async () => {
    const { scope, api, gistText } = await published()
    let release
    backend.readGist.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve(theirGist(otherDevice(gistText, (doc) => doc.append(structuredClone(PHONE_ROW), { origin: 'local' })))))),
    )
    const pending = api.update()
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    useDocumentStore().load([{ record: { id: 'other-1', op: 'primitive.sphere', name: 'Other', params: { diameter: 5, center: [0, 0, 2.5] } }, origin: 'local' }])
    release()

    expect(await pending).toMatchObject({ ok: false, kind: 'not-published' })
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(useDocumentStore().raw.entries.map((entry) => entry.record.id)).toEqual(['other-1'])
    expect(useMergeStore().notice).toBeNull()
    scope.stop()
  })

  it('a cached read of a revision this session wrote earlier is not someone else\'s change: no merge', async () => {
    const { scope, api, gistText } = await published()
    // GitHub can serve a read up to 60 s old: the create's revision, not the README patch's.
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: gistText, revision: REV1, updatedAt: null, fileName: 'phone-stand.warpcad' })
    expect((await api.update()).ok).toBe(true)
    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    expect(useMergeStore().notice).toBeNull()
    scope.stop()
  })

  it('a renamed project replaces the old file instead of leaving two', async () => {
    const { scope, api } = await published()
    usePersistenceStore().projectName = 'Desk stand'
    await api.update()
    const patched = backend.updateGist.mock.calls[0][0]
    expect(patched.files['phone-stand.warpcad']).toBeNull()
    expect(typeof patched.files['desk-stand.warpcad']).toBe('string')
    scope.stop()
  })

  it('a gist published before .warpcad keeps its .ndjson file on Update under the same name (TODO/io-035)', async () => {
    const { scope, api } = await published()
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.ndjson' })
    await api.update()
    const patched = backend.updateGist.mock.calls[0][0]
    expect(Object.keys(patched.files).sort()).toEqual(['phone-stand.md', 'phone-stand.ndjson'])
    expect(patched.files['phone-stand.md']).toContain('raw/phone-stand.ndjson')
    scope.stop()
  })

  it('a legacy .ndjson gist renamed on Update moves to a .warpcad file and removes the old one', async () => {
    const { scope, api } = await published()
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.ndjson' })
    usePersistenceStore().projectName = 'Desk stand'
    await api.update()
    const patched = backend.updateGist.mock.calls[0][0]
    expect(patched.files['phone-stand.ndjson']).toBeNull()
    expect(typeof patched.files['desk-stand.warpcad']).toBe('string')
    scope.stop()
  })

  it('a gist deleted on GitHub says it cannot be found and keeps the field', async () => {
    const { scope, api } = await published()
    backend.readGist.mockRejectedValueOnce(new GistError('not-found', 'That gist was not found'))
    const result = await api.update()
    expect(result).toMatchObject({ ok: false, kind: 'not-found' })
    expect(result.message).toMatch(/can't be found/)
    expect(backend.updateGist).not.toHaveBeenCalled()
    expect(toRaw(useDocumentStore().raw).gist()?.id).toBe(ID)
    scope.stop()
  })

  it('a project with no published gist has nothing to update', async () => {
    buildProject()
    const { scope, api } = mount()
    expect(await api.update()).toMatchObject({ ok: false, kind: 'not-published' })
    expect(backend.readGist).not.toHaveBeenCalled()
    scope.stop()
  })
})

describe('update — a stale read never silently drops another device\'s revision (io-038)', () => {
  /** The revision the phone wrote seconds ago, which the read did not show. */
  const THEIRS = 'f'.repeat(40)
  /** A third device's revision, landing between the recovery read and the second write. */
  const THIRD = 'e'.repeat(40)
  const REV4 = '4'.repeat(40)
  const REV5 = '5'.repeat(40)
  const PHONE_ROW = { id: 'phone-1', op: 'primitive.sphere', name: 'Knob', params: { diameter: 8, center: [0, 30, 4] } }

  /** Published at {@link REV2}, one local step since; the read keeps answering REV2 (stale). */
  async function published() {
    buildProject()
    const mounted = mount()
    await mounted.api.publish()
    const gistText = backend.createGist.mock.calls[0][0].files['phone-stand.warpcad']
    backend.createGist.mockClear()
    backend.updateGist.mockReset()
    backend.readGist.mockReset()
    useDocumentStore().append({ ...CUBE, id: 'cube-2', name: 'Lip', params: { size: [5, 5, 5], center: [40, 0, 2.5] } })
    const phone = otherDevice(gistText, (doc) => doc.append(structuredClone(PHONE_ROW), { origin: 'local' }))
    const stale = { id: ID, description: 'Phone stand', text: gistText, revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' }
    // The head read is stale (REV2, what this project last published); a read by sha is exact.
    backend.readGist.mockImplementation(async ({ revision }) =>
      revision === THEIRS ? { ...stale, text: phone, revision: THEIRS } : revision === undefined ? stale : Promise.reject(new GistError('not-found', 'gone')),
    )
    return { ...mounted, gistText, phone }
  }

  const written = (revision, parent) => ({ id: ID, revision, parent, url: '', rawUrls: {} })
  const projectIn = (call) => backend.updateGist.mock.calls[call][0].files['phone-stand.warpcad']

  it('a write that landed on a revision the read never showed merges that revision by its sha and writes again', async () => {
    const { scope, api } = await published()
    backend.updateGist.mockResolvedValueOnce(written(REV3, THEIRS)).mockResolvedValueOnce(written(REV4, REV3))

    const result = await api.update()

    expect(result).toEqual({ ok: true, id: ID, link: gistLink(ID), revision: REV4, name: 'Phone stand' })
    expect(backend.readGist).toHaveBeenCalledWith({ id: ID, token: TOKEN, revision: THEIRS })
    expect(backend.updateGist).toHaveBeenCalledTimes(2)
    // The first write lacked the phone's sphere; the second, which the gist ends on, has it.
    expect(idsOf(projectIn(0))).not.toContain('phone-1')
    expect(idsOf(projectIn(1))).toEqual(['cube-1', 'cube-2', 'cyl-1', 'phone-1'])
    expect(useMergeStore().notice).toMatchObject({ kind: 'toast', text: 'Merged 1 step from the gist', undoable: true })
    expect(toRaw(useDocumentStore().raw).gist().lastRevision).toBe(REV4)
    expect(useGistStore().missedRevisions(ID)).toEqual([])
    scope.stop()
  })

  it('a second write does not delete the old README again, since it is already gone (io-043)', async () => {
    const { scope, api } = await published()
    const base = { id: ID, description: 'Phone stand', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad', readmeFile: 'README.md', fileNames: ['phone-stand.warpcad', 'README.md'] }
    const head = backend.readGist.getMockImplementation()
    backend.readGist.mockImplementation(async (arg) => (arg.revision === undefined ? { ...base, text: (await head(arg)).text } : head(arg)))
    backend.updateGist.mockResolvedValueOnce(written(REV3, THEIRS)).mockResolvedValueOnce(written(REV4, REV3))
    await api.update()
    expect(backend.updateGist).toHaveBeenCalledTimes(2)
    expect(backend.updateGist.mock.calls[0][0].files['README.md']).toBeNull()
    expect('README.md' in backend.updateGist.mock.calls[1][0].files).toBe(false)
    expect(typeof backend.updateGist.mock.calls[1][0].files['phone-stand.md']).toBe('string')
    scope.stop()
  })

  it('a write that landed on the revision it read, or on one this session wrote, is not written twice', async () => {
    const { scope, api } = await published()
    backend.updateGist.mockResolvedValueOnce(written(REV3, REV2))
    expect(await api.update()).toMatchObject({ ok: true, revision: REV3 })
    backend.updateGist.mockResolvedValueOnce(written(REV4, REV3))
    expect(await api.update()).toMatchObject({ ok: true, revision: REV4 })
    expect(backend.updateGist).toHaveBeenCalledTimes(2)
    expect(useMergeStore().notice).toBeNull()
    scope.stop()
  })

  it('a parent GitHub did not report is unknown, not a loss: one write, as before', async () => {
    const { scope, api } = await published()
    backend.updateGist.mockResolvedValueOnce(written(REV3, null))
    expect(await api.update()).toMatchObject({ ok: true, revision: REV3 })
    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    scope.stop()
  })

  it('if a third revision slips in again, it stops with a plain sentence, and the next Update merges it first', async () => {
    const { scope, api, phone } = await published()
    backend.updateGist.mockResolvedValueOnce(written(REV3, THEIRS)).mockResolvedValueOnce(written(REV4, THIRD))

    const result = await api.update()

    expect(result).toEqual({ ok: false, kind: 'missed-revision', message: gistMessage('missed-revision', 'update') })
    expect(result.message).toBe('Another device updated this gist a moment ago. Update gist again to merge its changes.')
    expect(useGistStore().lastErrorKind).toBe('missed-revision')
    expect(useGistStore().missedRevisions(ID)).toEqual([THIRD])

    // The next Update reads the third revision by its sha and merges it before it writes.
    const thirdText = otherDevice(phone, (doc) => doc.append({ id: 'tab-1', op: 'primitive.cuboid', name: 'Tab', params: { size: [3, 3, 3], center: [0, -30, 1.5] } }, { origin: 'local' }))
    backend.readGist.mockImplementation(async ({ revision }) =>
      revision === THIRD
        ? { id: ID, description: 'Phone stand', text: thirdText, revision: THIRD, updatedAt: null, fileName: 'phone-stand.warpcad' }
        : { id: ID, description: 'Phone stand', text: phone, revision: REV4, updatedAt: null, fileName: 'phone-stand.warpcad' },
    )
    backend.updateGist.mockResolvedValueOnce(written(REV5, REV4))
    expect(await api.update()).toMatchObject({ ok: true, revision: REV5 })
    expect(backend.readGist).toHaveBeenCalledWith({ id: ID, token: TOKEN, revision: THIRD })
    expect(idsOf(projectIn(2))).toEqual(['cube-1', 'cube-2', 'cyl-1', 'phone-1', 'tab-1'])
    expect(useGistStore().missedRevisions(ID)).toEqual([])
    scope.stop()
  })

  it('a missed revision that will not read (offline) is kept, and the next Update merges it before writing', async () => {
    const { scope, api, phone } = await published()
    backend.updateGist.mockResolvedValueOnce(written(REV3, THEIRS))
    backend.readGist.mockImplementation(async ({ revision }) => {
      if (revision === THEIRS) throw new GistError('offline', 'No network')
      return { id: ID, description: 'Phone stand', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' }
    })

    expect(await api.update()).toMatchObject({ ok: false, kind: 'offline' })
    expect(backend.updateGist).toHaveBeenCalledTimes(1)
    expect(useGistStore().missedRevisions(ID)).toEqual([THEIRS])
    // The gist is at this session's write now, so a fresh read shows REV3 — not a change to merge…
    backend.readGist.mockImplementation(async ({ revision }) =>
      revision === THEIRS
        ? { id: ID, description: 'Phone stand', text: phone, revision: THEIRS, updatedAt: null, fileName: 'phone-stand.warpcad' }
        : { id: ID, description: 'Phone stand', text: projectIn(0), revision: REV3, updatedAt: null, fileName: 'phone-stand.warpcad' },
    )
    backend.updateGist.mockResolvedValueOnce(written(REV4, REV3))
    // …but the phone's revision it replaced is, by its sha.
    expect(await api.update()).toMatchObject({ ok: true, revision: REV4 })
    expect(idsOf(projectIn(1))).toContain('phone-1')
    expect(useGistStore().missedRevisions(ID)).toEqual([])
    scope.stop()
  })
})

describe('stop sharing', () => {
  it('deletes the gist and clears the field', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    const result = await api.stop()
    expect(backend.deleteGist).toHaveBeenCalledWith({ token: TOKEN, id: ID })
    expect(result).toEqual({ ok: true, alreadyGone: false })
    expect(toRaw(useDocumentStore().raw).gist()).toBeNull()
    expect(api.published.value).toBe(false)
    expect(api.link()).toBeNull()
    scope.stop()
  })

  it('a gist already gone (404) counts as stopped', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    backend.deleteGist.mockRejectedValueOnce(new GistError('not-found', 'gone'))
    expect(await api.stop()).toEqual({ ok: true, alreadyGone: true })
    expect(toRaw(useDocumentStore().raw).gist()).toBeNull()
    scope.stop()
  })

  it('any other failure keeps the field, so the link is not forgotten while the gist still exists', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    backend.deleteGist.mockRejectedValueOnce(new GistError('offline', 'No network'))
    expect(await api.stop()).toMatchObject({ ok: false, kind: 'offline' })
    expect(toRaw(useDocumentStore().raw).gist()?.id).toBe(ID)
    scope.stop()
  })
})

describe('someone else\'s gist field (an opened file, not a published one)', () => {
  it('is not "published" for this account: Update refuses and Publish makes this account\'s own gist', async () => {
    buildProject()
    const raw = toRaw(useDocumentStore().raw)
    raw.setGist({ id: 'bb22cc33dd44ee55ff66778899001122', public: false, lastRevision: REV1, owner: 'someoneelse' }, { origin: GIST_ORIGIN })
    useDocumentStore().refresh()
    const { scope, api } = mount()
    expect(api.published.value).toBe(false)
    expect(api.canPublish.value).toBe(true)
    expect(await api.update()).toMatchObject({ ok: false, kind: 'not-published' })
    expect(await api.stop()).toMatchObject({ ok: false, kind: 'not-published' })
    expect(backend.deleteGist).not.toHaveBeenCalled()
    const result = await api.publish()
    expect(result.ok).toBe(true)
    expect(raw.gist()).toEqual({ id: ID, public: false, lastRevision: REV2, owner: 'octocat' })
    scope.stop()
  })
})

describe('nothing is uploaded on its own', () => {
  it('editing, autosave, a page hide, Open and a reload of a published project never call GitHub', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    for (const fn of Object.values(backend)) fn.mockClear()

    const documentStore = useDocumentStore()
    const persistence = usePersistenceStore()
    await persistence.start()
    documentStore.append({ ...CUBE, id: 'cube-9', name: 'Later', params: { size: [3, 3, 3], center: [70, 0, 1.5] } })
    await persistence.flush()
    persistence.onVisibilityChange('hidden')
    await new Promise((resolve) => setTimeout(resolve, 700))
    const text = serializeProject(toRaw(documentStore.raw))
    expect(text).toContain(ID)
    await persistence.openText(text, 'phone-stand.warpcad')

    // A fresh app restoring the same session.
    setActivePinia(createPinia())
    setGistDependencies({ backend, credentials: memoryCredentials() })
    setPersistenceDependencies({ backend: autosave, files })
    const again = effectScope()
    again.run(() => useGistPublish())
    await usePersistenceStore().start()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(toRaw(useDocumentStore().raw).gist()?.id).toBe(ID)

    for (const fn of Object.values(backend)) expect(fn).not.toHaveBeenCalled()
    again.stop()
    scope.stop()
  })
})

/*
 * `TODO/io-020`: the Share sheet's Name is the gist's title. The sheet passes it in; the project
 * was never saved, so `persistence.projectName` is empty here.
 */
describe('the Share sheet\'s name is the gist\'s title (io-020)', () => {
  function unsavedProject() {
    buildProject()
    usePersistenceStore().projectName = ''
  }

  it('publish({ name }) names the file, the README heading and the description, though the project was never saved', async () => {
    unsavedProject()
    const { scope, api } = mount()
    await api.publish({ name: 'Fan Duct' })

    const created = backend.createGist.mock.calls[0][0]
    expect(created.description).toBe('Fan Duct')
    expect(Object.keys(created.files).sort()).toEqual(['fan-duct.md', 'fan-duct.warpcad'])
    expect(created.files['fan-duct.md']).toContain('# Fan Duct')
    expect(backend.updateGist.mock.calls[0][0].files['fan-duct.md']).toContain('# Fan Duct')
    scope.stop()
  })

  it('a sheet name changed between publish and update renames the description, README and file, and removes the old file', async () => {
    unsavedProject()
    const { scope, api } = mount()
    await api.publish({ name: 'Fan Duct' })
    backend.createGist.mockClear()
    backend.updateGist.mockClear()
    backend.updateGist.mockResolvedValue({ id: ID, revision: REV3, url: '', rawUrls: {} })
    // The gist as GitHub has it: the file the publish above created.
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: '', revision: REV2, updatedAt: null, fileName: 'fan-duct.warpcad', readmeFile: 'fan-duct.md' })

    await api.update({ name: 'Desk stand' })
    const patched = backend.updateGist.mock.calls[0][0]
    expect(patched.description).toBe('Desk stand')
    expect(patched.files['fan-duct.md']).toBeNull()
    expect(patched.files['fan-duct.warpcad']).toBeNull()
    expect(typeof patched.files['desk-stand.warpcad']).toBe('string')
    expect(patched.files['desk-stand.md']).toContain('# Desk stand')
    scope.stop()
  })

  it('a blank sheet name publishes as Untitled, never an empty title', async () => {
    unsavedProject()
    const { scope, api } = mount()
    await api.publish({ name: '   ' })

    const created = backend.createGist.mock.calls[0][0]
    expect(created.description).toBe('Untitled')
    expect(created.files['project.md']).toContain('# Untitled')
    scope.stop()
  })
})

describe('File ▾ → Save to gist (io-021): an update with no name keeps the gist\'s title', () => {
  it('update() with no name reads the title from the gist, not the never-saved project\'s empty name', async () => {
    buildProject()
    usePersistenceStore().projectName = ''
    const { scope, api } = mount()
    await api.publish({ name: 'Fan Duct' })
    backend.updateGist.mockClear()
    backend.updateGist.mockResolvedValue({ id: ID, revision: REV3, url: '', rawUrls: {} })
    backend.readGist.mockResolvedValueOnce({ id: ID, description: 'Fan Duct', text: '', revision: REV2, updatedAt: null, fileName: 'fan-duct.warpcad' })

    const result = await api.update()
    const patched = backend.updateGist.mock.calls[0][0]
    expect(patched.description).toBe('Fan Duct')
    expect(Object.keys(patched.files).sort()).toEqual(['fan-duct.md', 'fan-duct.warpcad'])
    expect(result).toMatchObject({ ok: true, name: 'Fan Duct' })
    scope.stop()
  })

  it('a gist with no title falls back to the project name, as before', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    backend.updateGist.mockClear()
    backend.updateGist.mockResolvedValue({ id: ID, revision: REV3, url: '', rawUrls: {} })
    await api.update()
    expect(backend.updateGist.mock.calls[0][0].description).toBe('Phone stand')
    scope.stop()
  })
})

/** `TODO/io-022` — the prompts the README's **How this was made** lists, and the checkbox that leaves them out. */
describe('publish — how this was made (the prompts)', () => {
  /** Record a prompt the way an agent's write does: origin-tagged, naming the records it produced. */
  function recordPrompt(text, produced) {
    toRaw(useDocumentStore().raw).recordPrompt({ text, produced }, { origin: 'mcp' })
    useDocumentStore().refresh()
  }

  it('lists the prompt with the names of the bodies it produced, and counts it for the sheet', async () => {
    buildProject()
    recordPrompt('a 140 × 250 mm fan duct, 1.6 mm walls', ['cube-1'])
    const { scope, api } = mount()
    expect(api.promptCount.value).toBe(1)
    await api.publish()

    const created = backend.createGist.mock.calls[0][0].files['phone-stand.md']
    expect(created).toContain('## How this was made')
    expect(created).toContain('> a 140 × 250 mm fan duct, 1\\.6 mm walls')
    expect(created).toContain('- Made: Base')
    expect(created).not.toContain('Made: Base, Back plate')
    scope.stop()
  })

  it('leaves the section out when the checkbox is unticked, and the project file keeps the prompt', async () => {
    buildProject()
    recordPrompt('a fan duct', ['cube-1'])
    const { scope, api } = mount()
    await api.publish({ prompts: false })

    expect(backend.createGist.mock.calls[0][0].files['phone-stand.md']).not.toContain('How this was made')
    expect(backend.updateGist.mock.calls[0][0].files['phone-stand.md']).not.toContain('How this was made')
    expect(backend.createGist.mock.calls[0][0].files['phone-stand.warpcad']).toContain('a fan duct')
    scope.stop()
  })

  it('a prompt that produced no body is listed without a Made line', async () => {
    buildProject()
    recordPrompt('a plain request', ['not-a-body'])
    const { scope, api } = mount()
    await api.publish()

    const readme = backend.updateGist.mock.calls[0][0].files['phone-stand.md']
    expect(readme).toContain('> a plain request')
    expect(readme).not.toContain('Made:')
    scope.stop()
  })

  it('a project with no prompts has no section, and the count is zero', async () => {
    buildProject()
    const { scope, api } = mount()
    expect(api.promptCount.value).toBe(0)
    await api.publish()
    expect(backend.updateGist.mock.calls[0][0].files['phone-stand.md']).not.toContain('How this was made')
    scope.stop()
  })
})

/**
 * `TODO/io-023` — the README is the project's brief: the description, the request and the agent's
 * reply, and the variables with their ranges. Only the request and the reply are behind
 * **Include prompts in the README**.
 */
describe('publish — the project brief', () => {
  /** A project with a prompt, its reply, two variables and a description. */
  function buildBrief() {
    buildProject()
    const raw = toRaw(useDocumentStore().raw)
    const prompt = raw.recordPrompt({ text: 'a fan duct, inlet 40 to 120 mm', produced: ['cube-1'] }, { origin: 'mcp' })
    raw.addPromptResponse(prompt.id, 'Built it.\n\nProblems met: none.', { origin: 'mcp' })
    defineVariable(raw, { name: 'inlet_diameter', kind: 'number', value: 80, unit: 'mm', min: 40, max: 120 }, { origin: 'mcp' })
    defineVariable(raw, { name: 'flange', kind: 'boolean', value: true }, { origin: 'mcp' })
    raw.setDescription('A **wall** duct for a closet.', { origin: 'local' })
    useDocumentStore().refresh()
  }

  for (const path of ['publish', 'update']) {
    it(`${path}: the description, request, reply and variables, in that order`, async () => {
      buildBrief()
      const { scope, api } = mount()
      if (path === 'update') {
        await api.publish()
        backend.readGist.mockResolvedValue({ id: ID, description: 'Phone stand', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' })
        await api.update()
      } else {
        await api.publish()
      }
      const readme = readmeOf(backend.updateGist)
      const order = ['A **wall** duct for a closet\\.', '## How this was made', '> a fan duct, inlet 40 to 120 mm', '**Reply**', '> Built it\\.', '- Made: Base', '## Variables', '| inlet\\_diameter | 80 mm | 40–120 mm |', '| flange | yes | yes / no |']
      const at = order.map((marker) => readme.indexOf(marker))
      expect(at.every((index) => index >= 0)).toBe(true)
      expect([...at].sort((a, b) => a - b)).toEqual(at)
      scope.stop()
    })
  }

  it('unticked: the request and the reply are gone; the description and the variables stay', async () => {
    buildBrief()
    const { scope, api } = mount()
    await api.publish({ prompts: false })
    for (const readme of [backend.createGist.mock.calls[0][0].files['phone-stand.md'], readmeOf(backend.updateGist)]) {
      expect(readme).not.toContain('How this was made')
      expect(readme).not.toContain('a fan duct')
      expect(readme).not.toContain('Built it')
      expect(readme).toContain('A **wall** duct for a closet\\.')
      expect(readme).toContain('## Variables')
    }
    scope.stop()
  })
})

describe('an agent leaves the project ready to publish (io-040)', () => {
  const doc = () => toRaw(useDocumentStore().raw)

  it('the document\'s name titles the gist when the Share sheet has none and the project was never saved', async () => {
    buildProject()
    usePersistenceStore().projectName = ''
    doc().setName('Cable clip', { origin: 'mcp' })
    const { scope, api } = mount()
    await api.publish()
    const created = backend.createGist.mock.calls[0][0]
    expect(created.description).toBe('Cable clip')
    expect(Object.keys(created.files).sort()).toEqual(['cable-clip.md', 'cable-clip.warpcad'])
    expect(created.files['cable-clip.md']).toContain('# Cable clip')
    scope.stop()
  })

  it('precedence: a typed name wins over the document\'s, which wins over the file name', async () => {
    buildProject()
    doc().setName('Cable clip', { origin: 'mcp' })
    const { scope, api } = mount()
    await api.publish({ name: 'Typed' })
    expect(backend.createGist.mock.calls[0][0].description).toBe('Typed')
    scope.stop()

    const again = mount()
    expect(again.api.suggestedName.value).toBe('Cable clip')
    doc().setName('', { origin: 'mcp' })
    useDocumentStore().refresh()
    expect(again.api.suggestedName.value).toBe('Phone stand')
    again.scope.stop()
  })

  it('staged files are built at publish time: an ASCII STL and a note, listed on the README\'s Files line', async () => {
    buildProject()
    doc().setName('Cable clip', { origin: 'mcp' })
    doc().setGistExtras(
      [
        { kind: 'stl', name: 'cable-clip.stl', ids: [] },
        { kind: 'note', name: 'print-notes.md', text: 'Print at 0.2 mm. <b>no</b> @octocat' },
      ],
      { origin: 'mcp' }
    )
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result).toMatchObject({ ok: true, extras: ['cable-clip.stl', 'print-notes.md'] })
    const created = backend.createGist.mock.calls[0][0]
    expect(Object.keys(created.files).sort()).toEqual(['cable-clip.md', 'cable-clip.stl', 'cable-clip.warpcad', 'print-notes.md'])
    expect(created.files['cable-clip.stl']).toMatch(/^solid /)
    expect(created.files['cable-clip.stl']).toContain('facet normal')
    expect(created.files['print-notes.md']).toBe('Print at 0.2 mm. &lt;b&gt;no&lt;/b&gt; &#64;octocat\n')
    expect(created.files['cable-clip.md']).toContain('- Files: cable\\-clip\\.stl (ASCII STL, for printing), print\\-notes\\.md (notes)')
    expect(readmeOf(backend.updateGist, 'cable-clip.md')).toContain('- Files: cable\\-clip\\.stl')
    scope.stop()
  })

  it('an unticked file is left out of that publish only, and nothing is written back to the document', async () => {
    buildProject()
    doc().setGistExtras([{ kind: 'stl', name: 'a.stl', ids: [] }, { kind: 'note', name: 'b.md', text: 'hi' }], { origin: 'mcp' })
    const { scope, api } = mount()
    const result = await api.publish({ extras: ['b.md'] })
    expect(result).toMatchObject({ ok: true, extras: ['b.md'] })
    expect(Object.keys(backend.createGist.mock.calls[0][0].files).sort()).toEqual(['b.md', 'phone-stand.md', 'phone-stand.warpcad'])
    expect(readmeOf(backend.updateGist)).not.toContain('a\\.stl')
    expect(doc().gistExtras()).toHaveLength(2)
    scope.stop()
  })

  it('an STL whose bodies are gone is left out and named; the project and README still publish', async () => {
    buildProject()
    const { scope, api } = mount()
    // A staged id that is not a body on screen (a later step consumed it, or it was deleted).
    doc().setGistExtras([{ kind: 'stl', name: 'gone.stl', ids: ['no-such-body'] }], { origin: 'mcp' })
    const result = await api.publish()
    expect(result).toMatchObject({ ok: true, dropped: ['gone.stl'] })
    expect(Object.keys(backend.createGist.mock.calls[0][0].files).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad'])
    scope.stop()
  })

  it('the Also include list reports name, kind and approximate size, and is empty with nothing staged', async () => {
    buildProject()
    const { scope, api } = mount()
    expect(api.extraFiles.value).toEqual([])
    doc().setGistExtras([{ kind: 'note', name: 'n.md', text: 'hello' }], { origin: 'mcp' })
    useDocumentStore().refresh()
    expect(api.extraFiles.value).toEqual([{ name: 'n.md', kind: 'note', approxBytes: 5 }])
    scope.stop()
  })

  it('Update removes an extra the last publish wrote that is no longer staged, and keeps a file a person added', async () => {
    buildProject()
    doc().setGistExtras([{ kind: 'note', name: 'old.md', text: 'x' }], { origin: 'mcp' })
    const { scope, api } = mount()
    await api.publish()
    backend.updateGist.mockClear()
    doc().setGistExtras([], { origin: 'mcp' })
    backend.readGist.mockResolvedValue({
      id: ID,
      description: 'Phone stand',
      text: '',
      revision: REV2,
      updatedAt: null,
      fileName: 'phone-stand.warpcad',
      fileNames: ['phone-stand.warpcad', 'phone-stand.md', 'old.md', 'mine.md'],
      readmeFile: 'phone-stand.md',
      extraFiles: ['old.md'],
    })
    await api.update()
    const patched = backend.updateGist.mock.calls[0][0].files
    expect(patched['old.md']).toBeNull()
    expect('mine.md' in patched).toBe(false)
    expect(patched['phone-stand.md']).not.toContain('Files:')
    scope.stop()
  })
})

/** `TODO/io-043` — the README is named after the project, so gists tell apart; a person's files are never overwritten. */
describe('the README named after the project (io-043)', () => {
  const doc = () => toRaw(useDocumentStore().raw)
  /** The gist as GitHub holds it: `files` are every file name; the rest is what readGist found. */
  const remoteOf = (over) => ({
    id: ID,
    description: 'Phone stand',
    text: '',
    revision: REV2,
    updatedAt: null,
    fileName: 'phone-stand.warpcad',
    fileNames: ['phone-stand.warpcad', 'README.md'],
    readmeFile: 'README.md',
    extraFiles: [],
    ...over,
  })
  async function publishedGist() {
    buildProject()
    const mounted = mount()
    await mounted.api.publish()
    backend.createGist.mockClear()
    backend.updateGist.mockClear()
    backend.updateGist.mockResolvedValue({ id: ID, revision: REV3, url: '', rawUrls: {} })
    return mounted
  }

  it('create and both writes use <project>.md, and write no README.md', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    expect(Object.keys(backend.createGist.mock.calls[0][0].files)).not.toContain('README.md')
    expect(Object.keys(backend.updateGist.mock.calls[0][0].files)).toEqual(['phone-stand.md'])
    scope.stop()
  })

  it('two projects publish two different README names', async () => {
    buildProject()
    const first = mount()
    await first.api.publish()
    first.scope.stop()
    setActivePinia(createPinia())
    await useGistStore().connect(TOKEN)
    useDocumentStore().append(CUBE)
    usePersistenceStore().projectName = 'Fan duct'
    const second = mount()
    await second.api.publish()
    const readmes = backend.createGist.mock.calls.map((call) => Object.keys(call[0].files).filter((name) => name.endsWith('.md')))
    expect(readmes).toEqual([['phone-stand.md'], ['fan-duct.md']])
    second.scope.stop()
  })

  it('updating a gist that holds a generated README.md writes the new name, removes README.md and still removes an unstaged extra', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(remoteOf({ fileNames: ['phone-stand.warpcad', 'README.md', 'old.md'], extraFiles: ['old.md'] }))
    await api.update()
    const files = backend.updateGist.mock.calls[0][0].files
    expect(files['README.md']).toBeNull()
    expect(files['old.md']).toBeNull()
    expect(files['phone-stand.md']).toContain('# Phone stand')
    scope.stop()
  })

  it('a rename removes the old README and the old project file', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(remoteOf({ fileNames: ['phone-stand.warpcad', 'phone-stand.md'], readmeFile: 'phone-stand.md' }))
    await api.update({ name: 'Desk stand' })
    const files = backend.updateGist.mock.calls[0][0].files
    expect(files['phone-stand.md']).toBeNull()
    expect(files['phone-stand.warpcad']).toBeNull()
    expect(files['desk-stand.md']).toContain('# Desk stand')
    scope.stop()
  })

  it('an Update that keeps the README name writes no null for it', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(remoteOf({ fileNames: ['phone-stand.warpcad', 'phone-stand.md'], readmeFile: 'phone-stand.md' }))
    await api.update()
    expect(Object.values(backend.updateGist.mock.calls[0][0].files).filter((value) => value === null)).toEqual([])
    scope.stop()
  })

  it('a person\'s README.md (not generated) is left alone', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(remoteOf({ fileNames: ['phone-stand.warpcad', 'README.md'], readmeFile: null }))
    await api.update()
    const files = backend.updateGist.mock.calls[0][0].files
    expect('README.md' in files).toBe(false)
    expect(typeof files['phone-stand.md']).toBe('string')
    scope.stop()
  })

  it('rule 5: a person\'s <project>.md in the gist moves the README to <project>-readme.md and is never overwritten', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(remoteOf({ fileNames: ['phone-stand.warpcad', 'phone-stand.md'], readmeFile: null }))
    await api.update()
    const files = backend.updateGist.mock.calls[0][0].files
    expect('phone-stand.md' in files).toBe(false)
    expect(files['phone-stand-readme.md']).toContain('# Phone stand')
    scope.stop()
  })

  it('rule 5: a staged note named <project>.md moves the README to <project>-readme.md on publish', async () => {
    buildProject()
    doc().setGistExtras([{ kind: 'note', name: 'phone-stand.md', text: 'mine' }], { origin: 'mcp' })
    const { scope, api } = mount()
    await api.publish()
    const created = backend.createGist.mock.calls[0][0].files
    expect(created['phone-stand.md']).toBe('mine\n')
    expect(created['phone-stand-readme.md']).toContain('# Phone stand')
    expect(Object.keys(backend.updateGist.mock.calls[0][0].files)).toEqual(['phone-stand-readme.md'])
    scope.stop()
  })

  it('a staged note that is unticked for this publish does not take the README\'s name', async () => {
    buildProject()
    doc().setGistExtras([{ kind: 'note', name: 'phone-stand.md', text: 'mine' }], { origin: 'mcp' })
    const { scope, api } = mount()
    await api.publish({ extras: [] })
    expect(Object.keys(backend.createGist.mock.calls[0][0].files).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad'])
    scope.stop()
  })

  it('when a person holds all three names, no README is written and nothing of theirs is removed', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(
      remoteOf({ fileNames: ['phone-stand.warpcad', 'phone-stand.md', 'phone-stand-readme.md', 'README.md'], readmeFile: null }),
    )
    const result = await api.update()
    expect(result.ok).toBe(true)
    const files = backend.updateGist.mock.calls[0][0].files
    expect(Object.keys(files)).toEqual(['phone-stand.warpcad'])
    scope.stop()
  })

  it('a legacy .ndjson gist keeps its project file and takes the same stem for its README', async () => {
    const { scope, api } = await publishedGist()
    backend.readGist.mockResolvedValue(remoteOf({ fileName: 'phone-stand.ndjson', fileNames: ['phone-stand.ndjson', 'README.md'] }))
    await api.update()
    const files = backend.updateGist.mock.calls[0][0].files
    expect(typeof files['phone-stand.ndjson']).toBe('string')
    expect(files['README.md']).toBeNull()
    expect(files['phone-stand.md']).toContain('raw/phone-stand.ndjson')
    scope.stop()
  })

  it('a project titled README: the generated README.md is removed and readme.md written', async () => {
    const { scope, api } = await publishedGist()
    usePersistenceStore().projectName = 'README'
    backend.readGist.mockResolvedValue(remoteOf({ description: 'README', fileName: 'readme.warpcad', fileNames: ['readme.warpcad', 'README.md'] }))
    await api.update()
    const files = backend.updateGist.mock.calls[0][0].files
    expect(files['README.md']).toBeNull()
    expect(files['readme.md']).toContain('# README')
    expect(typeof files['readme.warpcad']).toBe('string')
    scope.stop()
  })
})

/**
 * `TODO/FIND-io-048` — **Include STL files**: a person's option, no agent. One ASCII STL per visible
 * body at the chosen quality, added to (never replacing) any staged ones; remembered per project, so
 * **File ▾ → Save to gist** (an update with no choice) honours it too.
 */
describe('Include STL files — a person\'s option (io-048)', () => {
  const doc = () => toRaw(useDocumentStore().raw)
  const filesOf = (fn) => fn.mock.calls.at(-1)[0].files
  const trianglesIn = (text) => text.split('facet normal').length - 1

  it('off by default: a plain publish writes only the project and its README, exactly as before', async () => {
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result.ok).toBe(true)
    expect(result.extras).toBeUndefined()
    expect(Object.keys(backend.createGist.mock.calls[0][0].files).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad'])
    scope.stop()
  })

  it('on: one ASCII STL per body, named from the body, listed with its quality on the README\'s Files line', async () => {
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'fine' })
    expect(result).toMatchObject({ ok: true, extras: ['phone-stand_base.stl', 'phone-stand_back-plate.stl'] })
    const created = backend.createGist.mock.calls[0][0].files
    expect(Object.keys(created).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad', 'phone-stand_back-plate.stl', 'phone-stand_base.stl'])
    expect(created['phone-stand_base.stl']).toMatch(/^solid /)
    expect(trianglesIn(created['phone-stand_base.stl'])).toBe(12)
    // The cube's file holds the cube only.
    expect(trianglesIn(created['phone-stand_back-plate.stl'])).toBeGreaterThan(12)
    const readme = readmeOf(backend.updateGist)
    expect(readme).toContain('- Files: phone\\-stand\\_base\\.stl (ASCII STL at Fine resolution, for printing), phone\\-stand\\_back\\-plate\\.stl (ASCII STL at Fine resolution, for printing)')
    expect(extraFileNamesOf(readme)).toEqual(['phone-stand_base.stl', 'phone-stand_back-plate.stl'])
    scope.stop()
  })

  it('the quality is the level the files are built at: Print writes more triangles than Draft, and the design is untouched', async () => {
    buildProject()
    const first = mount()
    await first.api.publish({ includeStl: true, stlQuality: 'draft' })
    const draft = trianglesIn(backend.createGist.mock.calls[0][0].files['phone-stand_back-plate.stl'])
    first.scope.stop()
    doc().setGist(null, { origin: 'gist' })
    useDocumentStore().refresh()
    const second = mount()
    await second.api.publish({ includeStl: true, stlQuality: 'print' })
    const print = trianglesIn(backend.createGist.mock.calls[1][0].files['phone-stand_back-plate.stl'])
    expect(print).toBeGreaterThan(draft)
    expect(useDocumentStore().resolution).toBe('normal')
    second.scope.stop()
  })

  it('the remembered choice is used when the call names none (File ▾ → Save to gist), on Create and on Update', async () => {
    buildProject()
    const choice = useGistStlChoiceStore()
    choice.setIncludeStl(true)
    choice.setStlQuality('draft')
    const { scope, api } = mount()
    await api.publish()
    expect(Object.keys(backend.createGist.mock.calls[0][0].files)).toContain('phone-stand_base.stl')
    backend.updateGist.mockClear()
    backend.readGist.mockResolvedValue({ id: ID, description: 'Phone stand', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' })
    await api.update()
    expect(Object.keys(filesOf(backend.updateGist))).toEqual(expect.arrayContaining(['phone-stand_base.stl', 'phone-stand_back-plate.stl']))
    expect(readmeOf(backend.updateGist)).toContain('at Draft resolution')
    scope.stop()
  })

  it('adds to agent-staged STLs, never replaces them, with no two files of one name; the staged one is built at the same level', async () => {
    buildProject()
    doc().setGistExtras([{ kind: 'stl', name: 'base.stl', ids: [] }, { kind: 'note', name: 'notes.md', text: 'hi' }], { origin: 'mcp' })
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'print' })
    expect(result.extras).toEqual(['base.stl', 'notes.md', 'phone-stand_base.stl', 'phone-stand_back-plate.stl'])
    const created = backend.createGist.mock.calls[0][0].files
    // The staged one is every body (ids: []), so it is the cube and the cylinder together.
    expect(trianglesIn(created['base.stl'])).toBe(trianglesIn(created['phone-stand_base.stl']) + trianglesIn(created['phone-stand_back-plate.stl']))
    expect(doc().gistExtras()).toHaveLength(2)
    scope.stop()
  })

  it('Update with the option turned off removes the STLs the earlier publish wrote, named by its README', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish({ includeStl: true, stlQuality: 'normal' })
    const written = readmeOf(backend.updateGist)
    backend.updateGist.mockClear()
    backend.readGist.mockResolvedValue({
      id: ID,
      description: 'Phone stand',
      text: '',
      revision: REV2,
      updatedAt: null,
      fileName: 'phone-stand.warpcad',
      fileNames: ['phone-stand.warpcad', 'phone-stand.md', 'phone-stand_base.stl', 'phone-stand_back-plate.stl', 'mine.stl'],
      readmeFile: 'phone-stand.md',
      extraFiles: extraFileNamesOf(written),
    })
    await api.update({ includeStl: false })
    const patched = filesOf(backend.updateGist)
    expect(patched['phone-stand_base.stl']).toBeNull()
    expect(patched['phone-stand_back-plate.stl']).toBeNull()
    expect('mine.stl' in patched).toBe(false)
    expect(patched['phone-stand.md']).not.toContain('Files:')
    scope.stop()
  })

  it('a body with no solid is left out and named in dropped; the rest still publish', async () => {
    buildProject()
    const documentStore = useDocumentStore()
    documentStore.append({ id: 'b', op: 'primitive.cuboid', name: 'Swallowed', params: { size: [4, 4, 4], center: [200, 0, 5] } })
    documentStore.append({ id: 'c', op: 'primitive.cuboid', name: 'Cutter', params: { size: [8, 8, 8], center: [200, 0, 5] } })
    documentStore.append({ id: 's', op: 'boolean.subtract', name: 'Emptied', target: 'b', operands: ['c'] })
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'normal' })
    expect(result).toMatchObject({ ok: true, dropped: ['phone-stand_emptied.stl'] })
    expect(result.extras).toEqual(expect.arrayContaining(['phone-stand_base.stl', 'phone-stand_back-plate.stl']))
    expect(result.extras).not.toContain('phone-stand_emptied.stl')
    expect(Object.keys(backend.createGist.mock.calls[0][0].files)).not.toContain('phone-stand_emptied.stl')
    expect(Object.keys(backend.createGist.mock.calls[0][0].files)).toContain('phone-stand.warpcad')
    scope.stop()
  })

  it('a level too fine for the file limit is refused before anything is sent, naming the file, its size and the level', async () => {
    buildProject()
    const scope = effectScope()
    const api = scope.run(() => useGistPublish({ now: () => NOW, limits: { gist: { service: 'GitHub', maxFiles: 300, maxFileBytes: 20_000, maxTotalBytes: null } } }))
    const result = await api.publish({ includeStl: true, stlQuality: 'print' })
    expect(result).toMatchObject({ ok: false, kind: 'too-large' })
    expect(result.message).toMatch(/^phone-stand_back-plate\.stl would be about .* at Print, over GitHub's 20 KB limit for one file\./)
    expect(backend.createGist).not.toHaveBeenCalled()
    expect(api.busy.value).toBe(false)
    scope.stop()
  })

  it('reports which STL files the publish wrote, so the result row can list them by name', async () => {
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'normal' })
    expect(result.stlFiles).toEqual(['phone-stand_base.stl', 'phone-stand_back-plate.stl'])
    expect(result.stlQuality).toBe('normal')
    scope.stop()
  })
})

describe('Include STL files — hidden bodies are named and can be ticked (io-050)', () => {
  const filesOf = (fn) => fn.mock.calls.at(-1)[0].files
  const hide = () => useDocumentStore().setViewHidden('cyl-1', { hidden: true })

  it('a publish with a hidden body names it in the result and the README', async () => {
    buildProject()
    hide()
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'draft' })
    expect(result).toMatchObject({ ok: true, stlHidden: ['Back plate'] })
    expect(result.dropped).toBeUndefined()
    expect(readmeOf(backend.updateGist)).toContain('- No STL for: Back plate')
    scope.stop()
  })

  it('a remembered tick writes the hidden body; a remembered untick leaves a visible one to the README only', async () => {
    buildProject()
    hide()
    const choice = useGistStlChoiceStore()
    choice.setIncludeStl(true)
    choice.setPart('cyl-1', true)
    choice.setPart('cube-1', false)
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result.stlFiles).toEqual(['phone-stand_back-plate.stl'])
    expect(result.stlHidden).toBeUndefined()
    expect(readmeOf(backend.updateGist)).toContain('- No STL for: Base')
    scope.stop()
  })

  it('hiding a body after the first save removes its STL on update and names it', async () => {
    buildProject()
    const { scope, api } = mount()
    await api.publish({ includeStl: true, stlQuality: 'draft' })
    const written = readmeOf(backend.updateGist)
    backend.updateGist.mockClear()
    backend.readGist.mockResolvedValue({
      id: ID,
      description: 'Phone stand',
      text: '',
      revision: REV2,
      updatedAt: null,
      fileName: 'phone-stand.warpcad',
      fileNames: ['phone-stand.warpcad', 'phone-stand.md', 'phone-stand_base.stl', 'phone-stand_back-plate.stl'],
      readmeFile: 'phone-stand.md',
      extraFiles: extraFileNamesOf(written),
    })
    hide()
    const result = await api.update({ includeStl: true, stlQuality: 'draft' })
    expect(filesOf(backend.updateGist)['phone-stand_back-plate.stl']).toBeNull()
    expect(result).toMatchObject({ ok: true, stlHidden: ['Back plate'] })
    scope.stop()
  })

  it('every body hidden: the update still saves the project and names them', async () => {
    buildProject()
    hide()
    useDocumentStore().setViewHidden('cube-1', { hidden: true })
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'draft' })
    expect(result).toMatchObject({ ok: true, stlFiles: [], stlHidden: ['Base', 'Back plate'] })
    expect(Object.keys(backend.createGist.mock.calls[0][0].files).sort()).toEqual(['phone-stand.md', 'phone-stand.warpcad'])
    scope.stop()
  })
})

describe('a gist this browser has never written asks first (TODO/io-056)', () => {
  const UPDATED = '2026-12-03T10:00:00Z'
  const field = () => toRaw(useDocumentStore().raw).gist()

  /** The open project, naming a gist a received file claims: never written from this browser. */
  function received() {
    buildProject()
    const value = { id: ID, public: false, lastRevision: REV2, owner: 'octocat' }
    toRaw(useDocumentStore().raw).setGist(value, { origin: GIST_ORIGIN })
    useDocumentStore().refresh()
    return value
  }

  /** What the gist holds: the project file `text`, titled Bracket. */
  function remoteHolds(text) {
    backend.readGist.mockResolvedValue({ id: ID, description: 'Bracket', text, revision: REV2, updatedAt: UPDATED, fileName: 'bracket.warpcad' })
  }
  const sameProjectText = () => serializeProject(toRaw(useDocumentStore().raw))
  function strangerText() {
    const stranger = createDocument({ foldCache: null })
    stranger.append({ ...CUBE, id: 'x-1' }, { origin: 'local' })
    return serializeProject(stranger)
  }

  async function asked() {
    const confirm = useTargetConfirmStore()
    await vi.waitFor(() => expect(confirm.pending).not.toBeNull())
    return confirm
  }

  for (const [action, call] of /** @type {const} */ ([['update', 'updateGist'], ['stop', 'deleteGist']])) {
    it(`${action}: names the gist's own title and date, and writes nothing until answered`, async () => {
      received()
      remoteHolds(sameProjectText())
      const { scope, api } = mount()
      const running = api[action]()
      const confirm = await asked()
      expect(confirm.pending).toEqual({ kind: 'gist', action, title: 'Bracket', updatedAt: UPDATED })
      expect(backend[call]).not.toHaveBeenCalled()
      confirm.answer(true)
      expect((await running).ok).toBe(true)
      expect(backend[call]).toHaveBeenCalledTimes(1)
      scope.stop()
    })

    it(`${action}: Cancel writes nothing, keeps the field and shows no error`, async () => {
      const before = received()
      remoteHolds(sameProjectText())
      const { scope, api } = mount()
      const running = api[action]()
      ;(await asked()).answer(false)
      expect(await running).toMatchObject({ ok: false, kind: 'cancelled' })
      expect(backend[call]).not.toHaveBeenCalled()
      expect(field()).toEqual(before)
      expect(useGistStore().lastErrorKind).toBe('')
      expect(useGistStore().publishState).toBe('idle')
      expect(hasWrittenTarget('gist', ID)).toBe(false)
      scope.stop()
    })

    it(`${action}: a gist holding a different project is refused though the revision matches`, async () => {
      received()
      remoteHolds(strangerText())
      const { scope, api } = mount()
      expect(await api[action]()).toMatchObject({ ok: false, kind: 'different-project' })
      expect(backend[call]).not.toHaveBeenCalled()
      expect(useTargetConfirmStore().pending).toBeNull()
      scope.stop()
    })

    it(`${action}: a gist whose project does not read is refused`, async () => {
      received()
      remoteHolds('not a project')
      const { scope, api } = mount()
      expect(await api[action]()).toMatchObject({ ok: false, kind: 'unreadable' })
      expect(backend[call]).not.toHaveBeenCalled()
      scope.stop()
    })

    it(`${action}: a gist this browser published does not ask`, async () => {
      buildProject()
      const { scope, api } = mount()
      await api.publish()
      expect((await api[action]()).ok).toBe(true)
      expect(useTargetConfirmStore().pending).toBeNull()
      scope.stop()
    })
  }

  it('one confirmed write is remembered: the next Update does not ask', async () => {
    received()
    remoteHolds(sameProjectText())
    const { scope, api } = mount()
    const running = api.update()
    ;(await asked()).answer(true)
    await running
    expect(hasWrittenTarget('gist', ID)).toBe(true)
    remoteHolds(sameProjectText())
    expect((await api.update()).ok).toBe(true)
    scope.stop()
  })

  it('another project opened while the question is up is not written over the gist', async () => {
    received()
    remoteHolds(sameProjectText())
    const { scope, api } = mount()
    const running = api.update()
    const confirm = await asked()
    useDocumentStore().loadRevision += 1
    confirm.answer(true)
    expect((await running).ok).toBe(false)
    expect(backend.updateGist).not.toHaveBeenCalled()
    scope.stop()
  })
})
