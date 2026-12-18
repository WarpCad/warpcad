// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'

import { createCredentialSession } from './credentialSession.js'

const TOKEN = 'github_pat_UNIT_SENTINEL_session_not_a_real_token'

/** A fake credential store and a service description, for the shared session. */
function setup(overrides = {}) {
  const records = new Map()
  const credentials = {
    read: vi.fn(async (key) => (records.has(key) ? { ...records.get(key) } : null)),
    write: vi.fn(async (key, record) => {
      records.set(key, { ...record })
    }),
    clear: vi.fn(async (key) => {
      records.delete(key)
    }),
    close() {},
  }
  const state = { name: '', failure: /** @type {any} */ ('unset') }
  const session = createCredentialSession({
    credentials,
    key: 'k',
    validate: vi.fn(async () => ({ name: 'octocat' })),
    recordOf: (info) => ({ name: info.name }),
    accept: (record) => {
      state.name = record.name
      return true
    },
    reset: () => {
      state.name = ''
    },
    failureOf: () => ({ ok: false, kind: 'rejected', message: 'Rejected.' }),
    storageFailure: () => ({ ok: false, kind: 'storage', message: 'Not stored.' }),
    noteFailure: (failure) => {
      state.failure = failure
    },
    ...overrides,
  })
  return { session, credentials, records, state }
}

describe('createCredentialSession', () => {
  it('trims, validates before storing, stores, and holds the token', async () => {
    const { session, records, state } = setup()
    const result = await session.connect(`  ${TOKEN} `)
    expect(result).toEqual({ ok: true, info: { name: 'octocat' } })
    expect(records.get('k')).toEqual({ token: TOKEN, name: 'octocat' })
    expect(session.token()).toBe(TOKEN)
    expect(state.name).toBe('octocat')
    expect(state.failure).toBeNull()
  })

  it('stores nothing and holds nothing when the probe refuses, with fixed wording', async () => {
    const { session, credentials, state } = setup({ validate: async () => { throw new Error(`boom ${TOKEN}`) } })
    const result = await session.connect(TOKEN)
    expect(result).toEqual({ ok: false, kind: 'rejected', message: 'Rejected.' })
    expect(JSON.stringify(result)).not.toContain(TOKEN)
    expect(credentials.write).not.toHaveBeenCalled()
    expect(session.token()).toBe('')
    expect(state.failure).toMatchObject({ kind: 'rejected' })
  })

  it('reports a token the browser would not store as a storage failure, not as connected', async () => {
    const { session, credentials } = setup()
    credentials.write.mockRejectedValueOnce(new Error('quota'))
    const result = await session.connect(TOKEN)
    expect(result).toMatchObject({ ok: false, kind: 'storage' })
    expect(session.token()).toBe('')
  })

  it('restores a stored record without validating, once', async () => {
    const { session, credentials, records, state } = setup()
    records.set('k', { token: TOKEN, name: 'stored' })
    await Promise.all([session.start(), session.start()])
    expect(credentials.read).toHaveBeenCalledTimes(1)
    expect(session.token()).toBe(TOKEN)
    expect(state.name).toBe('stored')
  })

  it('ignores a stored record without a well-formed token', async () => {
    const { session, records } = setup()
    records.set('k', { token: 'has spaces', name: 'x' })
    await session.start()
    expect(session.token()).toBe('')
  })

  it('disconnect forgets the token and deletes the record', async () => {
    const { session, records, state } = setup()
    await session.connect(TOKEN)
    await session.disconnect()
    expect(session.token()).toBe('')
    expect(records.has('k')).toBe(false)
    expect(state.name).toBe('')
  })
})
