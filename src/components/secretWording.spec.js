// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { createAiKeyStore } from '../storage/aiKey.js'
import { useFileMenuStore } from '../stores/fileMenu.js'
import { setAssistantDependencies, useAssistantStore } from '../stores/assistant.js'
import { setGistDependencies } from '../stores/gist.js'
import { setHostedDependencies } from '../stores/hosted.js'
import { setPersistenceDependencies } from '../stores/persistence.js'
import { setSnippetDependencies } from '../stores/snippet.js'
import { useSnippetMenuStore } from '../stores/snippetMenu.js'
import KeySheet from './ai/KeySheet.vue'
import ConnectDialog from './storage/ConnectDialog.vue'
import GistConnectDialog from './storage/GistConnectDialog.vue'
import SnippetConnectDialog from './storage/SnippetConnectDialog.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-188`: every screen where a secret is pasted says where it is kept, in one phrase that follows the
 * store that really holds it (`src/storage/secretPlace.js`). The Anthropic key and the repository token follow the
 * credential store (Keychain on iOS and macOS only, `TODO/io-053`); the gist and snippet tokens stay in web
 * storage (`TODO/ai-025`), so in the native app theirs reads "in this app".
 */

const q = (id) => document.body.querySelector(`[data-testid="${id}"]`)
const text = (id) => q(id).textContent.replace(/\s+/g, ' ').trim()
const flush = async () => {
  for (let i = 0; i < 6; i += 1) await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

/** The places a credential store can be, by where the page runs. */
const SCENARIOS = [
  { name: 'the plain browser', native: false, location: 'browser', platform: '', place: 'in this browser', from: 'from this browser' },
  { name: 'the iOS app', native: true, location: 'keychain', platform: 'ios', place: "in this device's Keychain", from: "from this device's Keychain" },
  { name: 'the macOS app', native: true, location: 'keychain', platform: 'macos', place: "in this Mac's Keychain", from: "from this Mac's Keychain" },
  { name: 'the Android app', native: true, location: 'browser', platform: 'android', place: 'in this app', from: 'from this app' },
  { name: 'the Windows app', native: true, location: 'browser', platform: 'windows', place: 'in this app', from: 'from this app' },
]

/** A credential store that reports where it is, over a Map. */
function store({ location, platform }) {
  const records = new Map()
  return {
    location,
    platform,
    async read(key) { return records.has(key) ? { ...records.get(key) } : null },
    async write(key, record) { records.set(key, { ...record }) },
    async clear(key) { records.delete(key) },
    close() {},
  }
}

function fillIn(id, value) {
  const input = q(id)
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeEach(() => {
  setActivePinia(createPinia())
  setPersistenceDependencies({
    backend: { load: async () => null, save: async () => {}, keepUnreadable: async () => {} },
    files: {
      capabilities: { mode: 'fallback', canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
      save: async () => ({ ok: true, mode: 'fallback', name: 'a.ndjson' }),
      open: async () => ({ ok: false, cancelled: true }),
      adopt() {},
      forgetHandle() {},
    },
  })
})

afterEach(() => {
  setAssistantDependencies(null)
  setHostedDependencies(null)
  setGistDependencies(null)
  setSnippetDependencies(null)
  setPersistenceDependencies(null)
  delete globalThis.__TAURI_INTERNALS__
})

describe.each(SCENARIOS)('in $name', (scenario) => {
  beforeEach(() => {
    if (scenario.native) globalThis.__TAURI_INTERNALS__ = {}
  })

  it('the key sheet says where the Anthropic key is kept, before and after it is saved', async () => {
    const credentials = store(scenario)
    setAssistantDependencies({
      keyStore: createAiKeyStore({ credentials }),
      fetch: vi.fn(async () => new Response(JSON.stringify({ input_tokens: 8 }), { status: 200, headers: { 'content-type': 'application/json' } })),
      isOnline: () => true,
    })
    const assistant = useAssistantStore()
    await assistant.start()
    mount(KeySheet, { attachTo: document.body })
    assistant.openKeySheet()
    await flush()
    expect(text('ai-key-note')).toContain(`Stored ${scenario.place}.`)
    expect(text('ai-key-note')).not.toMatch(/only in this browser/i)
    await assistant.saveKey('sk-ant-api03-UNIT-0123456789-abcdef')
    await flush()
    expect(text('ai-key-note')).toContain(`Stored ${scenario.place}.`)
  })

  it('the repository dialog says where the token is kept, before and after Connect', async () => {
    setHostedDependencies({
      client: {
        apiOrigin: 'https://api.github.com',
        async read() { return { exists: false, sha: null, text: null } },
        async write() { return { sha: 'sha-1' } },
      },
      credentials: store(scenario),
    })
    mount(ConnectDialog, { attachTo: document.body })
    useFileMenuStore().openConnect()
    await flush()
    expect(text('hosted-connect-dialog')).toContain(`It is stored ${scenario.place}`)
    expect(text('hosted-connect-dialog')).not.toContain('IndexedDB')
    fillIn('hosted-token', 'github_pat_UNIT_SENTINEL_not_a_real_token')
    fillIn('hosted-repo', 'octo/parts')
    await nextTick()
    q('hosted-connect-submit').click()
    await vi.waitFor(() => expect(q('hosted-connect-saved')).not.toBeNull())
    expect(text('hosted-connect-saved')).toContain(`Token saved ${scenario.place}.`)
  })

  it('the gist dialog says the token is kept in web storage: in this browser, or in this app in the native shell', async () => {
    const webPlace = scenario.native ? 'in this app' : 'in this browser'
    setGistDependencies({
      backend: { validateGistToken: vi.fn(async () => ({ login: 'octocat', expiresAt: null, broaderThanNeeded: false, tokenKind: 'fine-grained' })) },
      credentials: store({ location: 'browser', platform: '' }),
    })
    mount(GistConnectDialog, { attachTo: document.body })
    useFileMenuStore().openGistConnect()
    await flush()
    expect(text('gist-connect-help')).toContain(`It is kept ${webPlace} only`)
    fillIn('gist-connect-token', 'github_pat_UNIT_SENTINEL_gist')
    await nextTick()
    q('gist-connect-submit').click()
    await vi.waitFor(() => expect(q('gist-connect-status')).not.toBeNull())
    expect(text('gist-connect-status')).toContain(`Token saved ${webPlace}.`)
    q('gist-disconnect').click()
    await vi.waitFor(() => expect(q('gist-connect-note')).not.toBeNull())
    expect(text('gist-connect-note')).toContain(`The token is deleted ${scenario.native ? 'from this app' : 'from this browser'}.`)
  })

  it('the snippet dialog says the token is kept in web storage: in this browser, or in this app in the native shell', async () => {
    const webPlace = scenario.native ? 'in this app' : 'in this browser'
    setSnippetDependencies({
      backend: { validateSnippetToken: vi.fn(async () => ({ username: 'tanuki', expiresAt: null, tokenKind: 'fine-grained' })) },
      credentials: store({ location: 'browser', platform: '' }),
    })
    mount(SnippetConnectDialog, { attachTo: document.body })
    useSnippetMenuStore().openConnect()
    await flush()
    expect(text('snippet-connect-help')).toContain(`It is kept ${webPlace} only`)
    fillIn('snippet-connect-token', 'glpat-UNIT_SENTINEL_snippet')
    await nextTick()
    q('snippet-connect-submit').click()
    await vi.waitFor(() => expect(q('snippet-connect-status')).not.toBeNull())
    expect(text('snippet-connect-status')).toContain(`Token saved ${webPlace}.`)
    q('snippet-disconnect').click()
    await vi.waitFor(() => expect(q('snippet-connect-note')).not.toBeNull())
    expect(text('snippet-connect-note')).toContain(`The token is deleted ${scenario.native ? 'from this app' : 'from this browser'}.`)
  })
})
