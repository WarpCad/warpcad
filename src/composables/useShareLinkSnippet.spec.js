// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — duck-typed fakes at the boundary; the modules under test are typed.
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, toRaw } from 'vue'

import { fakeGitLab, fakeGitLabFetch, seedSnippet } from '../../e2e/support/fakeGitlabApi.js'
import { createDocument } from '../core/document.js'
import { serializeProject } from '../core/project.js'
import { snippetMessage } from '../core/snippetMessages.js'
import * as client from '../storage/gitlabSnippetBackend.js'
import { useDocumentStore } from '../stores/document.js'
import { useFileMenuStore } from '../stores/fileMenu.js'
import { setGistDependencies, useGistStore } from '../stores/gist.js'
import { setPersistenceDependencies, usePersistenceStore } from '../stores/persistence.js'
import { useShareStore } from '../stores/share.js'
import { useSharedOpenStore } from '../stores/sharedOpen.js'
import { setSnippetDependencies, useSnippetStore } from '../stores/snippet.js'
import { useTimelineStore } from '../stores/timeline.js'
import { useShareLink } from './useShareLink.js'

/**
 * `TODO/io-045` — the `#/snippet/<id>` route: read at boot beside `#/share/v1/` and `#/gist/`,
 * with **no token**, through the strict project reader, into the same Shared view. The real
 * GitLab client answers from the in-memory fake; nothing reaches a network.
 */

const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }
const CYLINDER = { id: 'cyl-1', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 16, height: 20, center: [-40, 0, 10] } }
const TOKEN = 'glpat-UNIT_SENTINEL_not_a_real_token'

function memoryBackend() {
  const backend = {
    stored: null,
    saves: [],
    async load() {
      return backend.stored
    },
    async save(record) {
      backend.saves.push(record)
      backend.stored = record
    },
    async keepUnreadable() {},
  }
  return backend
}

const files = {
  capabilities: { mode: 'fallback', canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
  currentName: null,
  save: async () => ({ ok: true, mode: 'fallback', name: 'x.warpcad' }),
  open: async () => ({ ok: false, cancelled: true }),
  adopt() {},
  forgetHandle() {},
}

function fakeEnv(initial) {
  const listeners = new Set()
  const env = {
    current: initial,
    cleared: 0,
    hash: () => env.current,
    clearHash() {
      env.cleared += 1
      env.current = ''
    },
    onHashChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    navigate(next) {
      env.current = next
      for (const listener of listeners) listener()
    },
  }
  return env
}

async function settle() {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

const memoryCredentials = () => {
  const records = new Map()
  return {
    records,
    read: async (key) => records.get(key) ?? null,
    write: async (key, value) => void records.set(key, { ...value }),
    clear: async (key) => void records.delete(key),
    close() {},
  }
}

/** A project as its owner saved it to a snippet. */
function publishedText(snippetId = null) {
  const doc = createDocument({ mintProjectId: () => 'senderproject0001' })
  doc.append(CUBE, { origin: 'local' })
  doc.append(CYLINDER, { origin: 'local' })
  if (snippetId !== null) doc.setSnippet({ id: snippetId, public: true, updatedAt: null, owner: 'warpcad-tester' }, { origin: 'snippet' })
  return serializeProject(doc)
}

let fake
let autosave

beforeEach(() => {
  setActivePinia(createPinia())
  fake = fakeGitLab({ tokens: { [TOKEN]: { username: 'warpcad-tester', kind: 'fine-grained' } } })
  const fetch = fakeGitLabFetch(fake)
  setSnippetDependencies({
    backend: {
      validateSnippetToken: (o) => client.validateSnippetToken({ ...o, fetch }),
      createSnippet: (o) => client.createSnippet({ ...o, fetch }),
      updateSnippet: (o) => client.updateSnippet({ ...o, fetch }),
      deleteSnippet: (o) => client.deleteSnippet({ ...o, fetch }),
      readSnippet: (o) => client.readSnippet({ ...o, fetch }),
    },
    credentials: memoryCredentials(),
  })
  setGistDependencies({
    backend: { validateGistToken: async () => ({}), createGist: async () => ({}), updateGist: async () => ({}), deleteGist: async () => {}, readGist: async () => { throw new Error('no gist here') } },
    credentials: { read: async () => null, write: async () => {}, clear: async () => {}, close() {} },
  })
  autosave = memoryBackend()
  setPersistenceDependencies({ backend: autosave, files })
})

afterEach(() => {
  expect(fake.escaped).toEqual([])
  usePersistenceStore().stop()
  setPersistenceDependencies(null)
  setSnippetDependencies(null)
  setGistDependencies(null)
})

async function boot(env) {
  useFileMenuStore()
  const scope = effectScope()
  scope.run(() => useShareLink({ env }))
  await usePersistenceStore().start()
  await settle()
  return scope
}

describe('the snippet route at boot', () => {
  it('reads a public snippet with no token and shows it in the Shared view; the hash is cleared; nothing is written', async () => {
    const seeded = seedSnippet(fake, { owner: 'someone', visibility: 'public', title: 'Phone stand', files: { 'phone-stand.warpcad': publishedText() } })
    const env = fakeEnv(`#/snippet/${seeded.id}`)
    const scope = await boot(env)
    const share = useShareStore()
    const snippet = useSnippetStore()
    expect(share.phase).toBe('ready')
    expect(share.name).toBe('Phone stand')
    expect(snippet.linkPhase).toBe('shown')
    expect(snippet.linkId).toBe(String(seeded.id))
    expect(useTimelineStore().previewBodies?.map((body) => body.id).sort()).toEqual(['cube-1', 'cyl-1'])
    expect(env.current).toBe('')
    expect(fake.requests.every((request) => request.privateToken === undefined)).toBe(true)
    expect(autosave.saves).toEqual([])
    expect(useGistStore().linkPhase).toBe('off')
    scope.stop()
  })

  it('a private or deleted snippet shows the full-screen message naming no service text', async () => {
    const seeded = seedSnippet(fake, { owner: 'someone', visibility: 'private', files: { 'a.warpcad': publishedText() } })
    const env = fakeEnv(`#/snippet/${seeded.id}`)
    const scope = await boot(env)
    expect(useShareStore().phase).toBe('incomplete')
    expect(useSnippetStore().linkPhase).toBe('failed')
    expect(useSnippetStore().linkMessage).toBe(snippetMessage('not-found', 'open'))
    expect(env.current).toBe(`#/snippet/${seeded.id}`)
    scope.stop()
  })

  it('a bad id never reaches GitLab', async () => {
    const env = fakeEnv('#/snippet/12abc')
    const scope = await boot(env)
    expect(fake.requests).toEqual([])
    expect(useSnippetStore().linkReason).toBe('invalid-link')
    scope.stop()
  })

  it('the owner opening their own link gets Open it to edit, and Make a copy owns no snippet', async () => {
    const seeded = seedSnippet(fake, { owner: 'warpcad-tester', visibility: 'public', files: { 'a.warpcad': 'placeholder' } })
    const text = publishedText(String(seeded.id))
    fake.snippets.get(seeded.id).files['a.warpcad'] = text
    autosave.stored = { text, savedAt: 1 }
    const env = fakeEnv(`#/snippet/${seeded.id}`)
    const scope = await boot(env)
    const snippet = useSnippetStore()
    expect(snippet.linkPhase).toBe('own-link')
    snippet.makeOwnCopy()
    const asked = useSharedOpenStore()
    expect(asked).toBeTruthy()
    expect(toRaw(useDocumentStore().raw).snippet()?.id).toBe(String(seeded.id))
    scope.stop()
  })

  it('a gist link or a long share link pasted over a snippet link ends the snippet link', async () => {
    const seeded = seedSnippet(fake, { owner: 'someone', visibility: 'public', files: { 'a.warpcad': publishedText() } })
    const env = fakeEnv(`#/snippet/${seeded.id}`)
    const scope = await boot(env)
    expect(useSnippetStore().linkPhase).toBe('shown')
    env.navigate('#/gist/aa11bb22cc33dd44ee55ff6677889900')
    await settle()
    expect(useSnippetStore().linkPhase).toBe('off')
    expect(useSnippetStore().linkId).toBe('')
    scope.stop()
  })
})
