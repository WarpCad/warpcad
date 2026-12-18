// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — drives duck-typed fakes of the gist and snippet clients and the credential store.
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useFileMenuStore } from '../../stores/fileMenu.js'
import { setGistDependencies } from '../../stores/gist.js'
import { setSnippetDependencies } from '../../stores/snippet.js'
import { useSnippetMenuStore } from '../../stores/snippetMenu.js'
import GistConnectDialog from './GistConnectDialog.vue'
import SnippetConnectDialog from './SnippetConnectDialog.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-187` — a token's expiry date is the day the provider named, in UTC, whatever the
 * viewer's timezone. The gist dialog used to format in local time, so a token expiring at
 * 02:30 UTC on 27 Nov read as 26 Nov for anyone west of UTC.
 */

const TOKEN = 'github_pat_UNIT_SENTINEL_expiry_not_a_real_token'
const q = (id) => document.body.querySelector(`[data-testid="${id}"]`)
const flush = async () => {
  for (let i = 0; i < 6; i += 1) await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

function memoryCredentials() {
  const records = new Map()
  return {
    async read(key) {
      return records.has(key) ? { ...records.get(key) } : null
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

let savedTz
beforeAll(() => {
  savedTz = process.env.TZ
  process.env.TZ = 'America/Los_Angeles'
})
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ
  else process.env.TZ = savedTz
})

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  setGistDependencies(null)
  setSnippetDependencies(null)
})

async function submitToken(testidPrefix) {
  const input = q(`${testidPrefix}-connect-token`)
  input.value = TOKEN
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  q(`${testidPrefix}-connect-submit`).click()
  await flush()
}

describe('the connect dialogs, west of UTC', () => {
  it('the test environment really is west of UTC', () => {
    expect(new Date('2026-11-27T02:30:00.000Z').getDate()).toBe(26)
  })

  it('the gist dialog shows the UTC day of the expiry, not the local one', async () => {
    setGistDependencies({
      backend: {
        validateGistToken: vi.fn(async () => ({ login: 'octocat', expiresAt: '2026-11-27T02:30:00.000Z', broaderThanNeeded: false, tokenKind: 'fine-grained' })),
        createGist: vi.fn(), updateGist: vi.fn(), deleteGist: vi.fn(), readGist: vi.fn(),
      },
      credentials: memoryCredentials(),
    })
    mount(GistConnectDialog, { attachTo: document.body })
    useFileMenuStore().openGistConnect()
    await flush()
    await submitToken('gist')
    expect(q('gist-connect-kind').textContent).toContain('expires 27 Nov 2026')
  })

  it('the snippet dialog shows the day GitLab named', async () => {
    setSnippetDependencies({
      backend: {
        validateSnippetToken: vi.fn(async () => ({ username: 'tanuki', expiresAt: '2027-12-01', tokenKind: 'fine-grained' })),
        createSnippet: vi.fn(), updateSnippet: vi.fn(), deleteSnippet: vi.fn(), readSnippet: vi.fn(),
      },
      credentials: memoryCredentials(),
    })
    mount(SnippetConnectDialog, { attachTo: document.body })
    useSnippetMenuStore().openConnect()
    await flush()
    await submitToken('snippet')
    expect(q('snippet-connect-kind').textContent).toContain('expires 1 Dec 2027')
  })
})
