// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — drives duck-typed fakes of the credential store and the file layer; the modules
// under test are fully typed and checked by `npm run typecheck`.
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, toRaw } from 'vue'

import { fakeGitLab, fakeGitLabFetch, seedSnippet, writeAsAnotherDevice } from '../../e2e/support/fakeGitlabApi.js'
import { createDocument } from '../core/document.js'
import { snippetLink } from '../core/gitlabLink.js'
import { parseProject, serializeProject } from '../core/project.js'
import { snippetMessage } from '../core/snippetMessages.js'
import { hasWrittenTarget, setWrittenTargetsStorage } from '../storage/writtenTargets.js'
import * as client from '../storage/gitlabSnippetBackend.js'
import { useDocumentStore } from './document.js'
import { useFileMenuStore } from './fileMenu.js'
import { setPersistenceDependencies, usePersistenceStore } from './persistence.js'
import { setSnippetDependencies, useSnippetStore } from './snippet.js'
import { SNIPPET_ORIGIN, createSnippetPublisher } from './snippetPublish.js'
import { useTargetConfirmStore } from './targetConfirm.js'

/**
 * `TODO/io-045` — saving a project as a GitLab snippet, saving to it again, and deleting it,
 * against the real document and persistence stores and the real GitLab client
 * (`gitlabSnippetBackend.js`) wired to the in-memory fake (`e2e/support/fakeGitlabApi.js`). No
 * real token, no network: a request to any other origin fails and is recorded in `fake.escaped`.
 */

const TOKEN = 'glpat-UNIT_SENTINEL_not_a_real_token'
const LEGACY = 'glpat-UNIT_SENTINEL_legacy_api_token'
const NAMELESS = 'glpat-UNIT_SENTINEL_cannot_read_user'
const OTHER = 'glpat-UNIT_SENTINEL_someone_else'
const USER = 'warpcad-tester'
const NOW = Date.UTC(2026, 11, 5, 14, 5)

const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Base', params: { size: [20, 20, 20], center: [0, 0, 10] } }
const CYLINDER = { id: 'cyl-1', op: 'primitive.cylinder', name: 'Back plate', params: { diameter: 16, height: 20, center: [-40, 0, 10] } }
const PHONE_ROW = { id: 'phone-1', op: 'primitive.sphere', name: 'Phone knob', params: { diameter: 8, center: [30, 0, 4] } }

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

function fakeFiles() {
  return {
    capabilities: { mode: 'fallback', canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
    currentName: null,
    save: async () => ({ ok: true, mode: 'fallback', name: 'phone-stand.warpcad' }),
    open: async () => ({ ok: false, cancelled: true }),
    adopt() {},
    forgetHandle() {},
  }
}

function memoryAutosave() {
  return { stored: null, async load() { return null }, async save() {}, async keepUnreadable() {} }
}

/** The real client, every call routed to `fetch`. @param {typeof globalThis.fetch} fetch */
function backendOf(fetch) {
  return {
    validateSnippetToken: (options) => client.validateSnippetToken({ ...options, fetch }),
    createSnippet: (options) => client.createSnippet({ ...options, fetch }),
    updateSnippet: (options) => client.updateSnippet({ ...options, fetch }),
    deleteSnippet: (options) => client.deleteSnippet({ ...options, fetch }),
    readSnippet: (options) => client.readSnippet({ ...options, fetch }),
  }
}

let fake
let credentials
/** Called before each request reaches the fake: a test's chance to act as another device. */
let beforeRequest = (_url, _init) => {}

function mount() {
  const scope = effectScope()
  const api = scope.run(() => createSnippetPublisher({ now: () => NOW }))
  return { scope, api }
}

function buildProject() {
  const documentStore = useDocumentStore()
  documentStore.append(structuredClone(CUBE))
  documentStore.append(structuredClone(CYLINDER))
  usePersistenceStore().projectName = 'Phone stand'
}

const raw = () => toRaw(useDocumentStore().raw)
const idsOf = (text) => parseProject(text).entries.map((entry) => entry.record.id).sort()
const onlySnippet = () => [...fake.snippets.values()].at(-1)
const projectFileIn = (snippet) => Object.entries(snippet.files).find(([name]) => name.endsWith('.warpcad'))

/** Another device's copy of the snippet's project, with one more body. @param {string} text */
function otherDevice(text) {
  const parsed = parseProject(text)
  const other = createDocument({ foldCache: null })
  other.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
  other.append(structuredClone(PHONE_ROW), { origin: 'local' })
  return serializeProject(other)
}

beforeEach(async () => {
  setActivePinia(createPinia())
  const items = new Map()
  setWrittenTargetsStorage({ getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) })
  fake = fakeGitLab({
    tokens: {
      [TOKEN]: { username: USER, kind: 'fine-grained', expiresAt: '2027-12-01' },
      [LEGACY]: { username: USER, kind: 'legacy', scopes: ['api'] },
      [NAMELESS]: { username: 'quiet-user', kind: 'fine-grained', readUser: false, readSelf: false },
      [OTHER]: { username: 'someone-else', kind: 'fine-grained' },
    },
  })
  const fetchFake = fakeGitLabFetch(fake)
  beforeRequest = () => {}
  const fetch = async (url, init) => {
    beforeRequest(String(url), init ?? {})
    return fetchFake(url, init)
  }
  credentials = memoryCredentials()
  setSnippetDependencies({ backend: backendOf(fetch), credentials })
  setPersistenceDependencies({ backend: memoryAutosave(), files: fakeFiles() })
})

afterEach(() => {
  expect(fake.escaped).toEqual([])
  // The token went only to gitlab.com, only in PRIVATE-TOKEN.
  for (const request of fake.requests) expect(request.authorization).toBeUndefined()
  usePersistenceStore().stop()
  setSnippetDependencies(null)
  setPersistenceDependencies(null)
  setWrittenTargetsStorage(undefined)
})

describe('connect', () => {
  it('validates with GitLab before storing, and keeps the token off the store', async () => {
    const store = useSnippetStore()
    const result = await store.connect(`  ${TOKEN}\n`)
    expect(result).toMatchObject({ ok: true, username: USER, expiresAt: '2027-12-01' })
    expect(store.connected).toBe(true)
    expect(store.username).toBe(USER)
    expect(credentials.records.get('gitlab-snippet')).toMatchObject({ token: TOKEN, username: USER })
    expect(JSON.stringify(store.$state)).not.toContain(TOKEN)
    // No snippet was created by the write probe.
    expect(fake.snippets.size).toBe(0)
  })

  it('refuses a legacy token and stores nothing', async () => {
    const store = useSnippetStore()
    const result = await store.connect(LEGACY)
    expect(result).toMatchObject({ ok: false, kind: 'legacy-token', message: snippetMessage('legacy-token', 'connect') })
    expect(store.connected).toBe(false)
    expect(credentials.records.size).toBe(0)
  })

  it('a token that may not read its account connects with no username and no expiry', async () => {
    const store = useSnippetStore()
    const result = await store.connect(NAMELESS)
    expect(result).toMatchObject({ ok: true, username: null, expiresAt: null })
    expect(store.connected).toBe(true)
    expect(store.username).toBeNull()
  })

  it('a rejected token says so in fixed words', async () => {
    const result = await useSnippetStore().connect('glpat-UNIT_SENTINEL_unknown')
    expect(result).toMatchObject({ ok: false, kind: 'unauthorized' })
    expect(result.message).toMatch(/GitLab rejected this token/)
  })

  it('restores a stored connection without the network, and Disconnect really deletes it', async () => {
    await useSnippetStore().connect(TOKEN)
    const requests = fake.requests.length
    setActivePinia(createPinia())
    const store = useSnippetStore()
    await store.start()
    expect(store.connected).toBe(true)
    expect(fake.requests.length).toBe(requests)
    await store.disconnect()
    expect(store.connected).toBe(false)
    expect(credentials.records.size).toBe(0)
  })
})

describe('publish', () => {
  beforeEach(async () => {
    await useSnippetStore().connect(TOKEN)
  })

  it('without a connected token, or an empty project, publishes nothing', async () => {
    const { scope, api } = mount()
    expect(await api.publish()).toMatchObject({ ok: false, kind: 'no-bodies' })
    buildProject()
    await useSnippetStore().disconnect()
    expect(api.canPublish.value).toBe(false)
    expect(await api.publish()).toMatchObject({ ok: false, kind: 'not-connected' })
    expect(fake.snippets.size).toBe(0)
    scope.stop()
  })

  it('is private by default: the field is set, and no share link is offered', async () => {
    buildProject()
    const before = serializeProject(raw())
    const { scope, api } = mount()
    const result = await api.publish({ name: 'Phone stand' })
    expect(result).toMatchObject({ ok: true, public: false, link: null, name: 'Phone stand' })
    const snippet = onlySnippet()
    expect(snippet.visibility).toBe('private')
    expect(snippet.title).toBe('Phone stand')
    const [fileName, text] = projectFileIn(snippet)
    expect(fileName).toBe('phone-stand.warpcad')
    expect(text).toBe(before)
    expect(raw().snippet()).toEqual({ id: String(snippet.id), public: false, updatedAt: snippet.updatedAt, owner: USER })
    expect(api.published.value).toBe(true)
    expect(api.shortLink.value).toBeNull()
    expect(api.pageUrl.value).toBe(`https://gitlab.com/-/snippets/${snippet.id}`)
    expect(usePersistenceStore().chipText).toMatch(/^Saved to snippet · /)
    scope.stop()
  })

  it('public only when asked: the link is the #/snippet/<id> short link', async () => {
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish({ public: true })
    const snippet = onlySnippet()
    expect(snippet.visibility).toBe('public')
    expect(result).toMatchObject({ ok: true, public: true, link: snippetLink(String(snippet.id)) })
    expect(api.shortLink.value).toBe(snippetLink(String(snippet.id)))
    scope.stop()
  })

  it('a staged note goes into the snippet beside the project file (io-040, within GitLab\'s 10)', async () => {
    buildProject()
    raw().setGistExtras([{ kind: 'note', name: 'print-settings', text: 'PLA, 0.2 mm' }], { origin: 'local' })
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result.ok).toBe(true)
    const names = Object.keys(onlySnippet().files)
    expect(names).toHaveLength(2)
    expect(names.some((name) => name.endsWith('.md'))).toBe(true)
    expect(names.length).toBeLessThanOrEqual(client.MAX_SNIPPET_FILES)
    scope.stop()
  })

  it('a rate limit or a refused write keeps the project unchanged and says so naming GitLab', async () => {
    buildProject()
    fake.tokens[TOKEN].snippets = false
    const { scope, api } = mount()
    const result = await api.publish()
    expect(result).toMatchObject({ ok: false, kind: 'forbidden', message: snippetMessage('forbidden', 'publish') })
    expect(result.message).toMatch(/Snippet/)
    expect(raw().snippet()).toBeNull()
    expect(useSnippetStore().lastErrorMessage).toBe(result.message)
    scope.stop()
  })
})

/** `TODO/FIND-io-048`: **Include STL files** goes through the same builder, within GitLab's ten files (io-046). */
describe('publish — Include STL files (io-048)', () => {
  beforeEach(async () => {
    await useSnippetStore().connect(TOKEN)
  })

  it('one ASCII STL per body beside the project file, at the level asked for', async () => {
    buildProject()
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'draft' })
    expect(result).toMatchObject({ ok: true, extras: ['phone-stand_base.stl', 'phone-stand_back-plate.stl'] })
    const files = onlySnippet().files
    expect(Object.keys(files).sort()).toEqual(['phone-stand.warpcad', 'phone-stand_back-plate.stl', 'phone-stand_base.stl'])
    expect(files['phone-stand_base.stl']).toMatch(/^solid /)
    scope.stop()
  })

  it('a hidden body gets no file and is named; a ticked one gets its file (io-050)', async () => {
    buildProject()
    useDocumentStore().setViewHidden('cyl-1', { hidden: true })
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'draft' })
    expect(result).toMatchObject({ ok: true, extras: ['phone-stand_base.stl'], stlHidden: ['Back plate'] })
    scope.stop()
  })

  it('more than ten files is refused before anything is sent, saying so', async () => {
    const documentStore = useDocumentStore()
    for (let i = 0; i < 10; i += 1) {
      documentStore.append({ id: `cube-${i}`, op: 'primitive.cuboid', name: `Block ${i}`, params: { size: [5, 5, 5], center: [i * 10, 0, 2.5] } })
    }
    usePersistenceStore().projectName = 'Blocks'
    const { scope, api } = mount()
    const result = await api.publish({ includeStl: true, stlQuality: 'draft' })
    expect(result).toMatchObject({ ok: false, kind: 'too-large' })
    expect(result.message).toBe('That would be 11 files, and a GitLab snippet holds at most 10. Untick Include STL files, or stage fewer files.')
    expect(fake.snippets.size).toBe(0)
    expect(api.busy.value).toBe(false)
    scope.stop()
  })
})

describe('update', () => {
  beforeEach(async () => {
    await useSnippetStore().connect(TOKEN)
    buildProject()
  })

  it('writes the changed project to the same snippet, and moves the field\'s updatedAt', async () => {
    const { scope, api } = mount()
    await api.publish()
    const id = String(onlySnippet().id)
    const firstAt = raw().snippet().updatedAt
    useDocumentStore().append(structuredClone(PHONE_ROW))
    const result = await api.update()
    expect(result).toMatchObject({ ok: true, id })
    expect(fake.snippets.size).toBe(1)
    expect(idsOf(projectFileIn(onlySnippet())[1])).toEqual(['cube-1', 'cyl-1', 'phone-1'])
    expect(raw().snippet().updatedAt).toBe(onlySnippet().updatedAt)
    expect(raw().snippet().updatedAt).not.toBe(firstAt)
    scope.stop()
  })

  it('a snippet another device saved to is merged in first, then written with the merged project (io-019)', async () => {
    const { scope, api } = mount()
    await api.publish()
    const snippet = onlySnippet()
    const [fileName, text] = projectFileIn(snippet)
    writeAsAnotherDevice(fake, snippet.id, { [fileName]: otherDevice(text) })
    const result = await api.update()
    expect(result.ok).toBe(true)
    expect(useDocumentStore().bodies.map((body) => body.name)).toContain('Phone knob')
    expect(idsOf(projectFileIn(onlySnippet())[1])).toEqual(['cube-1', 'cyl-1', 'phone-1'])
    scope.stop()
  })

  it('a write that lands between the read and the save is not lost: the stale answer is merged and written again', async () => {
    const { scope, api } = mount()
    await api.publish()
    const snippet = onlySnippet()
    const [fileName, text] = projectFileIn(snippet)
    let raws = 0
    beforeRequest = (url, init) => {
      // The update's own read is the first raw file read; the client's re-read is the second.
      if ((init.method ?? 'GET') === 'GET' && url.endsWith('/raw')) {
        raws += 1
        if (raws === 1) queueMicrotask(() => writeAsAnotherDevice(fake, snippet.id, { [fileName]: otherDevice(text) }))
      }
    }
    const result = await api.update()
    expect(result.ok).toBe(true)
    expect(idsOf(projectFileIn(onlySnippet())[1])).toEqual(['cube-1', 'cyl-1', 'phone-1'])
    expect(useDocumentStore().bodies.map((body) => body.name)).toContain('Phone knob')
    scope.stop()
  })

  it('a snippet that now holds a different project is refused: nothing merged, nothing written', async () => {
    const { scope, api } = mount()
    await api.publish()
    const snippet = onlySnippet()
    const [fileName] = projectFileIn(snippet)
    const stranger = createDocument()
    stranger.append({ ...structuredClone(PHONE_ROW), id: 'x-1' }, { origin: 'local' })
    writeAsAnotherDevice(fake, snippet.id, { [fileName]: serializeProject(stranger) })
    const written = onlySnippet().updatedAt
    const result = await api.update()
    expect(result).toMatchObject({ ok: false, kind: 'different-project' })
    expect(result.message).toMatch(/snippet/)
    expect(onlySnippet().updatedAt).toBe(written)
    scope.stop()
  })

  it('a revoked token says GitLab rejected it, and nothing is written', async () => {
    const { scope, api } = mount()
    await api.publish()
    delete fake.tokens[TOKEN]
    const result = await api.update()
    expect(result).toMatchObject({ ok: false, kind: 'unauthorized', message: snippetMessage('unauthorized', 'update') })
    scope.stop()
  })

  it('a snippet of another account (a file someone sent) is not published from here', async () => {
    const seeded = seedSnippet(fake, { owner: 'someone-else', files: { 'a.warpcad': serializeProject(raw()) } })
    raw().setSnippet({ id: String(seeded.id), public: false, updatedAt: seeded.updatedAt, owner: 'someone-else' }, { origin: SNIPPET_ORIGIN })
    const { scope, api } = mount()
    expect(api.published.value).toBe(false)
    expect(await api.update()).toMatchObject({ ok: false, kind: 'not-published' })
    expect(api.canPublish.value).toBe(true)
    scope.stop()
  })
})

describe('io-021 re-run: Save (Ctrl/Cmd+S) stays local', () => {
  it('the File menu\'s Save writes nothing to GitLab, and the chip counts what the snippet lacks', async () => {
    await useSnippetStore().connect(TOKEN)
    buildProject()
    const { scope, api } = mount()
    await api.publish()
    const requests = fake.requests.length
    useDocumentStore().append(structuredClone(PHONE_ROW))
    expect(usePersistenceStore().chipText).toMatch(/^Snippet: \d+ changes? not saved$/)
    await useFileMenuStore().saveLocal()
    expect(fake.requests.length).toBe(requests)
    scope.stop()
  })
})

describe('stop (delete)', () => {
  beforeEach(async () => {
    await useSnippetStore().connect(TOKEN)
    buildProject()
  })

  it('deletes the snippet and clears the field', async () => {
    const { scope, api } = mount()
    await api.publish({ public: true })
    expect(await api.stop()).toMatchObject({ ok: true, alreadyGone: false })
    expect(fake.snippets.size).toBe(0)
    expect(raw().snippet()).toBeNull()
    expect(api.published.value).toBe(false)
    scope.stop()
  })

  it('a snippet already deleted on GitLab counts as stopped', async () => {
    const { scope, api } = mount()
    await api.publish()
    fake.snippets.clear()
    expect(await api.stop()).toMatchObject({ ok: true, alreadyGone: true })
    expect(raw().snippet()).toBeNull()
    scope.stop()
  })
})

describe('the shared #/snippet/<id> link is read with no token', () => {
  it('readSnippet sends no PRIVATE-TOKEN even when connected', async () => {
    const store = useSnippetStore()
    await store.connect(TOKEN)
    const seeded = seedSnippet(fake, { owner: USER, visibility: 'public', files: { 'a.warpcad': 'x' } })
    fake.requests.length = 0
    const read = await store.readSnippet(String(seeded.id))
    expect(read.text).toBe('x')
    expect(fake.requests.map((request) => request.privateToken)).toEqual([undefined, undefined])
  })
})

describe('a snippet this browser has never written asks first (TODO/io-056)', () => {
  beforeEach(async () => {
    await useSnippetStore().connect(TOKEN)
    buildProject()
  })

  /** A snippet of this account that the open project claims, never written from this browser. */
  function received(text = serializeProject(raw())) {
    const seeded = seedSnippet(fake, { owner: USER, title: 'Bracket', files: { 'bracket.warpcad': text } })
    raw().setSnippet({ id: String(seeded.id), public: false, updatedAt: seeded.updatedAt, owner: USER }, { origin: SNIPPET_ORIGIN })
    useDocumentStore().refresh()
    return seeded
  }
  const writes = () => fake.requests.filter((request) => request.method === 'PUT' || request.method === 'DELETE')
  async function asked() {
    const confirm = useTargetConfirmStore()
    await vi.waitFor(() => expect(confirm.pending).not.toBeNull())
    return confirm
  }

  for (const action of /** @type {const} */ (['update', 'stop'])) {
    it(`${action}: names the snippet's own title and date, and writes nothing until answered`, async () => {
      const seeded = received()
      const { scope, api } = mount()
      const running = api[action]()
      const confirm = await asked()
      expect(confirm.pending).toEqual({ kind: 'snippet', action, title: 'Bracket', updatedAt: seeded.updatedAt })
      expect(writes()).toEqual([])
      confirm.answer(true)
      expect((await running).ok).toBe(true)
      expect(writes()).toHaveLength(1)
      scope.stop()
    })

    it(`${action}: Cancel writes nothing and keeps the field`, async () => {
      const seeded = received()
      const { scope, api } = mount()
      const running = api[action]()
      ;(await asked()).answer(false)
      expect(await running).toMatchObject({ ok: false, kind: 'cancelled' })
      expect(writes()).toEqual([])
      expect(raw().snippet().id).toBe(String(seeded.id))
      expect(useSnippetStore().lastErrorKind).toBe('')
      expect(hasWrittenTarget('snippet', String(seeded.id))).toBe(false)
      scope.stop()
    })

    it(`${action}: a snippet holding a different project is refused though updated_at matches`, async () => {
      const stranger = createDocument()
      stranger.append({ ...structuredClone(PHONE_ROW), id: 'x-1' }, { origin: 'local' })
      received(serializeProject(stranger))
      const { scope, api } = mount()
      expect(await api[action]()).toMatchObject({ ok: false, kind: 'different-project' })
      expect(writes()).toEqual([])
      expect(useTargetConfirmStore().pending).toBeNull()
      scope.stop()
    })

    it(`${action}: a snippet this browser saved does not ask`, async () => {
      const { scope, api } = mount()
      await api.publish()
      expect((await api[action]()).ok).toBe(true)
      expect(useTargetConfirmStore().pending).toBeNull()
      scope.stop()
    })
  }
})
