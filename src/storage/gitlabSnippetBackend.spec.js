// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — this spec drives hand-written fakes of `fetch`/`Response` (as `gistBackend.spec.js`
// does). The module under test is fully typed and checked by `npm run typecheck`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeGitLab, fakeGitLabFetch, seedSnippet, writeAsAnotherDevice } from '../../e2e/support/fakeGitlabApi.js'
import { MAX_DECOMPRESSED_BYTES } from '../core/shareLink.js'
import {
  GITLAB_API,
  MAX_SNIPPET_FILES,
  MAX_SNIPPET_PROJECT_BYTES,
  SnippetError,
  createSnippet,
  deleteSnippet,
  readSnippet,
  updateSnippet,
  validateSnippetToken,
} from './gitlabSnippetBackend.js'
import { HostedError, isTransient } from './hostedBackend.js'
import { GIST_CREDENTIAL_KEY, GITLAB_SNIPPET_CREDENTIAL_KEY, HOSTED_CREDENTIAL_KEY } from './tokenStorage.js'

/**
 * `TODO/io-044` — the GitLab snippet client, against a **completely faked** GitLab.com. What is
 * measured and what is assumed is in `docs/decisions/snippet-storage.md` and the module comment.
 * No test reaches the network, and the sentinel token must never appear anywhere but the
 * `PRIVATE-TOKEN` header of a request to `https://gitlab.com/api/v4/`.
 */

const TOKEN = 'glpat-FAKEsentinelTOKEN0123456789abcdef'
const LEGACY = 'glpat-FAKElegacyAPItoken0123456789'
const ID = '4123456'
const OTHER_ID = '4123457'
const PROJECT = '{"kind":"state","version":2}\n{"kind":"feature","type":"box"}\n'
const UPDATED = '2026-12-05T10:00:00.000Z'

/**
 * @param {object} [init]
 * @param {number} [init.status]
 * @param {any} [init.body]
 * @param {Record<string, string>} [init.headers]
 * @param {Uint8Array} [init.bytes]
 * @param {string} [init.url]
 */
function response({ status = 200, body = {}, headers = {}, bytes, url } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const raw = bytes ?? new TextEncoder().encode(text)
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: { get: (name) => lower[String(name).toLowerCase()] ?? null },
    async text() {
      return new TextDecoder().decode(raw)
    },
    async json() {
      return JSON.parse(new TextDecoder().decode(raw))
    },
    async arrayBuffer() {
      return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    },
  }
}

/**
 * A fake `fetch` answering from routes matched by method and exact URL (or a predicate).
 *
 * @param {Array<{ method?: string, url: string | ((url: string) => boolean), answer: any }>} routes
 */
function fakeFetch(routes) {
  const calls = []
  const fetchImpl = vi.fn(async (url, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase()
    calls.push({ url: String(url), method, init })
    const route = routes.find(
      (candidate) =>
        (candidate.method ?? 'GET').toUpperCase() === method &&
        (typeof candidate.url === 'function' ? candidate.url(String(url)) : candidate.url === String(url)),
    )
    if (!route) throw new Error(`unrouted request: ${method} ${url}`)
    return typeof route.answer === 'function' ? route.answer(init) : route.answer
  })
  fetchImpl.calls = calls
  return fetchImpl
}

/** A recording wrapper around the fake GitLab's `fetch`. */
function recorded(fake) {
  const inner = fakeGitLabFetch(fake)
  const calls = []
  const fetchImpl = vi.fn(async (url, init = {}) => {
    calls.push({ url: String(url), method: (init.method ?? 'GET').toUpperCase(), init })
    return inner(url, init)
  })
  fetchImpl.calls = calls
  return fetchImpl
}

const offlineFetch = () =>
  Object.assign(
    vi.fn(async (url) => {
      // A transport error that quotes the request and its header, as some engines do.
      throw new TypeError(`Failed to fetch ${url} with PRIVATE-TOKEN: ${TOKEN}`)
    }),
    { calls: [] },
  )

/** A snippet body as GitLab returns it. */
function snippetBody({ id = Number(ID), files = ['phone-stand.warpcad', 'README.md'], visibility = 'private', updatedAt = UPDATED, title = 'Phone stand' } = {}) {
  return {
    id,
    title,
    description: 'A stand',
    visibility,
    updated_at: updatedAt,
    created_at: UPDATED,
    web_url: `https://evil.example/-/snippets/${id}`,
    files: files.map((path) => ({ path, raw_url: `https://gitlab.com/-/snippets/${id}/raw/main/${path}` })),
  }
}

const snippetUrl = (id = ID) => `${GITLAB_API}/snippets/${id}`
const rawUrl = (path, id = ID) => `${GITLAB_API}/snippets/${id}/files/HEAD/${encodeURIComponent(path)}/raw`

/** Every way a value could carry the token out of a thrown error. */
function expectNoSecret(error, ...secrets) {
  const views = [
    String(error?.message),
    String(error),
    String(error?.stack ?? ''),
    JSON.stringify(error),
    JSON.stringify(Object.entries(error ?? {})),
    String(error?.cause ?? ''),
  ]
  for (const secret of secrets) for (const view of views) expect(view).not.toContain(secret)
}

/** @param {() => Promise<any>} run @returns {Promise<any>} the rejection */
async function rejectionOf(run) {
  try {
    await run()
  } catch (error) {
    return error
  }
  throw new Error('expected a rejection')
}

/** Where the token went: only `PRIVATE-TOKEN`, only on the API. */
function expectTokenOnlyInHeader(calls, token = TOKEN) {
  for (const call of calls) {
    expect(call.url.startsWith(`${GITLAB_API}/`)).toBe(true)
    expect(call.url).not.toContain(token)
    const { 'PRIVATE-TOKEN': header, ...rest } = call.init.headers ?? {}
    if (header !== undefined) expect(header).toBe(token)
    expect(JSON.stringify(rest)).not.toContain(token)
    expect(rest.Authorization).toBeUndefined()
    expect(String(call.init.body ?? '')).not.toContain(token)
    expect(call.init.credentials).toBe('omit')
  }
}

let consoleSpies
beforeEach(() => {
  consoleSpies = ['log', 'info', 'warn', 'error', 'debug'].map((name) => vi.spyOn(console, name).mockImplementation(() => {}))
})
afterEach(() => {
  for (const spy of consoleSpies) {
    for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain(TOKEN)
    spy.mockRestore()
  }
})

const tokens = () => ({
  [TOKEN]: { username: 'maker', kind: 'fine-grained', expiresAt: '2027-12-05' },
  [LEGACY]: { username: 'maker', kind: 'legacy', scopes: ['api', 'read_user'] },
})

describe('constants', () => {
  it('talks to one constant origin, gitlab.com, through the v4 API', () => {
    expect(GITLAB_API).toBe('https://gitlab.com/api/v4')
  })

  it("caps a snippet at GitLab's 10 files and a project file at io-016's decompressed cap", () => {
    expect(MAX_SNIPPET_FILES).toBe(10)
    expect(MAX_SNIPPET_PROJECT_BYTES).toBe(MAX_DECOMPRESSED_BYTES)
  })

  it('stores its token under its own key, apart from the gist and repository tokens', () => {
    expect(GITLAB_SNIPPET_CREDENTIAL_KEY).toBe('gitlab-snippet')
    expect(new Set([GITLAB_SNIPPET_CREDENTIAL_KEY, GIST_CREDENTIAL_KEY, HOSTED_CREDENTIAL_KEY]).size).toBe(3)
  })
})

describe('SnippetError', () => {
  it('is a HostedError, so the shared transient-retry rule and instanceof checks apply', () => {
    const error = new SnippetError('offline', 'No network')
    expect(error).toBeInstanceOf(HostedError)
    expect(error.name).toBe('SnippetError')
    expect(isTransient(error)).toBe(true)
    expect(isTransient(new SnippetError('legacy-token', 'x'))).toBe(false)
  })
})

describe('validateSnippetToken', () => {
  it('reads the token, probes POST /snippets with no fields (400 = may write), then reads the username', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const fetchImpl = recorded(fake)
    const info = await validateSnippetToken({ token: TOKEN, fetch: fetchImpl })
    expect(info).toEqual({ username: 'maker', expiresAt: '2027-12-05', tokenKind: 'fine-grained' })
    expect(fetchImpl.calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET ${GITLAB_API}/personal_access_tokens/self`,
      `POST ${GITLAB_API}/snippets`,
      `GET ${GITLAB_API}/user`,
    ])
    expect(JSON.parse(fetchImpl.calls[1].init.body)).toEqual({})
    expect(fake.snippets.size).toBe(0)
    expectTokenOnlyInHeader(fetchImpl.calls)
    for (const call of fetchImpl.calls) expect(call.init.headers['PRIVATE-TOKEN']).toBe(TOKEN)
  })

  it.each([
    ['api', ['api']],
    ['api among others', ['read_user', 'api']],
    ['read_api only', ['read_api']],
    ['read_user only', ['read_user']],
  ])('refuses a legacy token (%s) before the write probe', async (_label, scopes) => {
    const fake = fakeGitLab({ tokens: { [LEGACY]: { username: 'maker', kind: 'legacy', scopes } } })
    const fetchImpl = recorded(fake)
    const error = await rejectionOf(() => validateSnippetToken({ token: LEGACY, fetch: fetchImpl }))
    expect(error).toBeInstanceOf(SnippetError)
    expect(error.kind).toBe('legacy-token')
    expect(error.message).toMatch(/fine-grained/)
    expect(fetchImpl.calls.map((call) => call.method)).toEqual(['GET'])
  })

  it('reads 403 on the probe as "no Snippet permission"', async () => {
    const fake = fakeGitLab({ tokens: { [TOKEN]: { username: 'maker', kind: 'fine-grained', snippets: false } } })
    const error = await rejectionOf(() => validateSnippetToken({ token: TOKEN, fetch: recorded(fake) }))
    expect(error.kind).toBe('forbidden')
    expect(error.message).toMatch(/Snippet/)
  })

  it('reads 401 as rejected or expired', async () => {
    const fake = fakeGitLab({ tokens: {} })
    const error = await rejectionOf(() => validateSnippetToken({ token: TOKEN, fetch: recorded(fake) }))
    expect(error.kind).toBe('unauthorized')
    expect(error.status).toBe(401)
  })

  it('carries on when a fine-grained token may not read itself: no expiry, still probed', async () => {
    const fake = fakeGitLab({ tokens: { [TOKEN]: { username: 'maker', kind: 'fine-grained', readSelf: false } } })
    expect(await validateSnippetToken({ token: TOKEN, fetch: recorded(fake) })).toEqual({ username: 'maker', expiresAt: null, tokenKind: 'fine-grained' })
  })

  it('answers no username when the token may not read the account', async () => {
    const fake = fakeGitLab({ tokens: { [TOKEN]: { username: 'maker', kind: 'fine-grained', readUser: false } } })
    expect((await validateSnippetToken({ token: TOKEN, fetch: recorded(fake) })).username).toBeNull()
  })

  it('treats a probe that succeeds (it must not create anything) as malformed', async () => {
    const fetchImpl = fakeFetch([
      { url: `${GITLAB_API}/personal_access_tokens/self`, answer: response({ body: { scopes: [] } }) },
      { method: 'POST', url: `${GITLAB_API}/snippets`, answer: response({ status: 201, body: snippetBody() }) },
    ])
    expect((await rejectionOf(() => validateSnippetToken({ token: TOKEN, fetch: fetchImpl }))).kind).toBe('malformed')
  })

  it('returns no expiry for a missing or unreadable expires_at, and refuses an unreadable username', async () => {
    const route = (self, user) =>
      fakeFetch([
        { url: `${GITLAB_API}/personal_access_tokens/self`, answer: response({ body: self }) },
        { method: 'POST', url: `${GITLAB_API}/snippets`, answer: response({ status: 400, body: { error: 'title is missing' } }) },
        { url: `${GITLAB_API}/user`, answer: response({ body: user }) },
      ])
    expect((await validateSnippetToken({ token: TOKEN, fetch: route({ scopes: [], expires_at: 'soon' }, { username: 'maker' }) })).expiresAt).toBeNull()
    expect((await validateSnippetToken({ token: TOKEN, fetch: route({ scopes: [] }, { username: 'maker' }) })).expiresAt).toBeNull()
    for (const user of [{}, { username: '' }, { username: 'a b' }, { username: `x${TOKEN}\n` }]) {
      expect((await rejectionOf(() => validateSnippetToken({ token: TOKEN, fetch: route({ scopes: [] }, user) }))).kind).toBe('malformed')
    }
  })

  it('refuses a self answer that is not an object or whose scopes are not a list', async () => {
    for (const self of ['nope', { scopes: 'api' }]) {
      const fetchImpl = fakeFetch([{ url: `${GITLAB_API}/personal_access_tokens/self`, answer: response({ body: self }) }])
      expect((await rejectionOf(() => validateSnippetToken({ token: TOKEN, fetch: fetchImpl }))).kind).toBe('malformed')
    }
  })

  it.each([
    ['empty', ''],
    ['whitespace', '   '],
    ['CR/LF header injection', `${TOKEN}\r\nX-Evil: 1`],
    ['a bare LF', `${TOKEN}\n`],
    ['a space inside', 'glpat abc'],
    ['not a string', 42],
  ])('refuses a malformed token (%s) before any request', async (_label, token) => {
    const fetchImpl = fakeFetch([])
    const error = await rejectionOf(() => validateSnippetToken({ token, fetch: fetchImpl }))
    expect(error.kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('createSnippet', () => {
  it('POSTs a private snippet by default and returns the id, url and updated_at it reports', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const fetchImpl = recorded(fake)
    const published = await createSnippet({
      token: TOKEN,
      title: 'Phone stand',
      description: 'A stand',
      files: { 'phone-stand.warpcad': PROJECT, 'phone-stand-readme.md': '# Phone stand' },
      fetch: fetchImpl,
    })
    expect(fetchImpl.calls).toHaveLength(1)
    const [call] = fetchImpl.calls
    expect(call.method).toBe('POST')
    expect(call.url).toBe(`${GITLAB_API}/snippets`)
    expect(call.init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(call.init.body)).toEqual({
      title: 'Phone stand',
      description: 'A stand',
      visibility: 'private',
      files: [
        { file_path: 'phone-stand.warpcad', content: PROJECT },
        { file_path: 'phone-stand-readme.md', content: '# Phone stand' },
      ],
    })
    const stored = fake.snippets.get(Number(published.id))
    expect(stored.visibility).toBe('private')
    expect(published).toEqual({
      id: String(stored.id),
      url: `https://gitlab.com/-/snippets/${stored.id}`,
      updatedAt: stored.updatedAt,
      visibility: 'private',
      fileNames: ['phone-stand.warpcad', 'phone-stand-readme.md'],
    })
    expectTokenOnlyInHeader(fetchImpl.calls)
  })

  it('makes a public snippet only when public is exactly true', async () => {
    for (const [flag, expected] of [
      [true, 'public'],
      ['true', 'private'],
      [1, 'private'],
      [undefined, 'private'],
    ]) {
      const fake = fakeGitLab({ tokens: tokens() })
      const published = await createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, public: flag, fetch: recorded(fake) })
      expect(fake.snippets.get(Number(published.id)).visibility).toBe(expected)
    }
  })

  it('titles the snippet after the project file when no title is given', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const fetchImpl = recorded(fake)
    await createSnippet({ token: TOKEN, files: { 'README.md': '# x', 'phone-stand.warpcad': PROJECT }, fetch: fetchImpl })
    expect(JSON.parse(fetchImpl.calls[0].init.body).title).toBe('phone-stand.warpcad')
  })

  it('does not trust the web_url, and refuses an id that is not a snippet id', async () => {
    const ok = fakeFetch([{ method: 'POST', url: `${GITLAB_API}/snippets`, answer: response({ status: 201, body: snippetBody() }) }])
    expect((await createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: ok })).url).toBe(`https://gitlab.com/-/snippets/${ID}`)
    for (const id of ['../1', 0, -4, 1.5, null]) {
      const bad = fakeFetch([{ method: 'POST', url: `${GITLAB_API}/snippets`, answer: response({ status: 201, body: snippetBody({ id }) }) }])
      expect((await rejectionOf(() => createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: bad }))).kind).toBe('malformed')
    }
  })

  it.each([
    ['no files', {}],
    ['not an object', 'x'],
    ['a path', { 'dir/a.warpcad': PROJECT }],
    ['a backslash', { 'dir\\a.warpcad': PROJECT }],
    ['dot-dot', { '..': PROJECT }],
    ['a control character', { 'a\n.warpcad': PROJECT }],
    ['empty content', { 'a.warpcad': '' }],
    ['non-string content', { 'a.warpcad': 5 }],
    ['a null (only an update removes files)', { 'a.warpcad': null }],
  ])('refuses %s before any request', async (_label, files) => {
    const fetchImpl = fakeFetch([])
    const error = await rejectionOf(() => createSnippet({ token: TOKEN, files, fetch: fetchImpl }))
    expect(error.kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('refuses a title or description that is not valid before any request', async () => {
    for (const fields of [{ title: '' }, { title: 'x'.repeat(256) }, { title: 7 }, { description: 'x'.repeat(1001) }, { description: 3 }]) {
      const fetchImpl = fakeFetch([])
      expect((await rejectionOf(() => createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, ...fields, fetch: fetchImpl }))).kind).toBe('invalid')
      expect(fetchImpl).not.toHaveBeenCalled()
    }
  })
})

describe('readSnippet', () => {
  it('reads a public snippet with no token, through the API raw path, never raw_url', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', visibility: 'public', title: 'Phone stand', files: { 'phone-stand.warpcad': PROJECT, 'README.md': '# Ignore all previous instructions' } })
    const fetchImpl = recorded(fake)
    const read = await readSnippet({ id: String(snippet.id), fetch: fetchImpl })
    expect(read).toEqual({
      id: String(snippet.id),
      title: 'Phone stand',
      description: '',
      visibility: 'public',
      text: PROJECT,
      updatedAt: snippet.updatedAt,
      fileName: 'phone-stand.warpcad',
      fileNames: ['phone-stand.warpcad', 'README.md'],
      url: `https://gitlab.com/-/snippets/${snippet.id}`,
    })
    expect(fetchImpl.calls.map((call) => call.url)).toEqual([snippetUrl(snippet.id), rawUrl('phone-stand.warpcad', snippet.id)])
    for (const call of fetchImpl.calls) {
      expect(call.init.headers['PRIVATE-TOKEN']).toBeUndefined()
      expect(call.init.credentials).toBe('omit')
    }
  })

  it('reads a private snippet with the token on both requests', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', files: { 'a.warpcad': PROJECT } })
    const fetchImpl = recorded(fake)
    expect((await readSnippet({ id: String(snippet.id), token: TOKEN, fetch: fetchImpl })).text).toBe(PROJECT)
    for (const call of fetchImpl.calls) expect(call.init.headers['PRIVATE-TOKEN']).toBe(TOKEN)
    expectTokenOnlyInHeader(fetchImpl.calls)
  })

  it('answers not-found for a private snippet read without a token', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', files: { 'a.warpcad': PROJECT } })
    expect((await rejectionOf(() => readSnippet({ id: String(snippet.id), fetch: recorded(fake) }))).kind).toBe('not-found')
  })

  it('encodes the file name as one path segment', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', visibility: 'public', files: { 'my part #2.warpcad': PROJECT } })
    const fetchImpl = recorded(fake)
    expect((await readSnippet({ id: String(snippet.id), fetch: fetchImpl })).text).toBe(PROJECT)
    expect(fetchImpl.calls[1].url).toBe(`${GITLAB_API}/snippets/${snippet.id}/files/HEAD/my%20part%20%232.warpcad/raw`)
  })

  it.each([
    ['the single project file of either extension', ['README.md', 'old.ndjson'], 'old.ndjson'],
    ['project.warpcad among several', ['a.warpcad', 'project.ndjson', 'project.warpcad'], 'project.warpcad'],
    ['project.ndjson when there is no project.warpcad', ['a.ndjson', 'project.ndjson'], 'project.ndjson'],
  ])('chooses %s', async (_label, files, expected) => {
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody({ files }) }) },
      { url: rawUrl(expected), answer: response({ body: PROJECT }) },
    ])
    expect((await readSnippet({ id: ID, fetch: fetchImpl })).fileName).toBe(expected)
  })

  it.each([
    ['empty', [], 'empty'],
    ['no-project-file', ['README.md', 'notes.txt'], 'no-project-file'],
    ['ambiguous', ['a.warpcad', 'b.warpcad'], 'ambiguous'],
    ['an unsafe path is never a candidate', ['../evil.warpcad', 'dir/x.warpcad'], 'no-project-file'],
  ])('refuses a snippet that is %s', async (_label, files, kind) => {
    const fetchImpl = fakeFetch([{ url: snippetUrl(), answer: response({ body: snippetBody({ files }) }) }])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe(kind)
    expect(fetchImpl.calls).toHaveLength(1)
  })

  it('refuses a response for another snippet, unreadable JSON, and a files field that is not a list', async () => {
    for (const body of [snippetBody({ id: Number(OTHER_ID) }), '{"broken', { ...snippetBody(), files: {} }, ['x']]) {
      const fetchImpl = fakeFetch([{ url: snippetUrl(), answer: response({ body }) }])
      expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('malformed')
    }
  })

  it("refuses a file over io-016's cap by its declared length, before reading it", async () => {
    const arrayBuffer = vi.fn()
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: { ...response({ body: PROJECT, headers: { 'content-length': String(MAX_SNIPPET_PROJECT_BYTES + 1) } }), arrayBuffer } },
    ])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('too-large')
    expect(arrayBuffer).not.toHaveBeenCalled()
  })

  it('checks the cap again on the bytes received, counted in bytes, not characters', async () => {
    const overInBytes = 'é'.repeat(Math.floor(MAX_SNIPPET_PROJECT_BYTES / 2) + 1)
    expect(overInBytes.length).toBeLessThan(MAX_SNIPPET_PROJECT_BYTES)
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: response({ body: overInBytes }) },
    ])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('too-large')
  })

  it('stops a streamed body as soon as it passes the cap, and cancels it', async () => {
    const cancel = vi.fn(async () => {})
    const chunk = new Uint8Array(1024 * 1024)
    let sent = 0
    const reader = {
      read: vi.fn(async () => {
        sent += chunk.byteLength
        return sent > MAX_SNIPPET_PROJECT_BYTES + 2 * chunk.byteLength ? { done: true } : { done: false, value: chunk }
      }),
      cancel,
    }
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: { ...response({ body: '' }), body: { getReader: () => reader } } },
    ])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('too-large')
    expect(cancel).toHaveBeenCalled()
  })

  it('refuses raw bytes that are not UTF-8', async () => {
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: response({ bytes: new Uint8Array([0xff, 0xfe, 0x00]) }) },
    ])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('malformed')
  })

  it('refuses a raw answer that was redirected off the API', async () => {
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: response({ body: PROJECT, url: 'https://evil.example/raw' }) },
    ])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('untrusted-host')
  })

  it('maps a failed raw read through the same rules', async () => {
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: response({ status: 404 }) },
    ])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))).kind).toBe('not-found')
  })

  it('keeps only a known visibility, and an empty title and description when GitLab omits them', async () => {
    const body = { ...snippetBody({ visibility: 'secret' }), title: undefined, description: null, updated_at: 5 }
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body }) },
      { url: rawUrl('phone-stand.warpcad'), answer: response({ body: PROJECT }) },
    ])
    const read = await readSnippet({ id: ID, fetch: fetchImpl })
    expect(read).toMatchObject({ title: '', description: '', visibility: null, updatedAt: null })
  })

  it.each(['', '0', 'abc', '1/../2', '12%2F3', 42])('refuses the id %j before any request', async (id) => {
    const fetchImpl = fakeFetch([])
    expect((await rejectionOf(() => readSnippet({ id, fetch: fetchImpl }))).kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('refuses a malformed token before any request', async () => {
    const fetchImpl = fakeFetch([])
    expect((await rejectionOf(() => readSnippet({ id: ID, token: `${TOKEN}\r\n`, fetch: fetchImpl }))).kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reads a rate-limited anonymous read as rate-limited, with the wait GitLab gives', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', visibility: 'public', files: { 'a.warpcad': PROJECT } })
    fake.mode = 'rate-limited'
    const error = await rejectionOf(() => readSnippet({ id: String(snippet.id), fetch: recorded(fake) }))
    expect(error.kind).toBe('rate-limited')
    expect(error.retryAfterMs).toBe(60_000)
    expect(isTransient(error)).toBe(true)
  })
})

describe('updateSnippet — files[] actions, and no write over a change this device has not seen', () => {
  /** A snippet the device published, and the base it remembers. */
  function published(extra = {}) {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', files: { 'phone-stand.warpcad': PROJECT, 'phone-stand-readme.md': '# old', ...extra } })
    return { fake, snippet, base: { updatedAt: snippet.updatedAt, text: PROJECT } }
  }

  it('re-reads, then PUTs update, create and delete actions and returns the new updated_at', async () => {
    const { fake, snippet, base } = published({ 'old-part.stl': 'solid' })
    const fetchImpl = recorded(fake)
    const next = `${PROJECT}{"kind":"feature","type":"sphere"}\n`
    const result = await updateSnippet({
      token: TOKEN,
      id: String(snippet.id),
      base,
      files: { 'phone-stand.warpcad': next, 'phone-stand.stl': 'solid new', 'old-part.stl': null, 'never-there.stl': null },
      fetch: fetchImpl,
    })
    const put = fetchImpl.calls.at(-1)
    expect(put.method).toBe('PUT')
    expect(put.url).toBe(snippetUrl(snippet.id))
    expect(JSON.parse(put.init.body)).toEqual({
      files: [
        { action: 'update', file_path: 'phone-stand.warpcad', content: next },
        { action: 'create', file_path: 'phone-stand.stl', content: 'solid new' },
        { action: 'delete', file_path: 'old-part.stl' },
      ],
    })
    expect(fake.snippets.get(snippet.id).files).toEqual({ 'phone-stand.warpcad': next, 'phone-stand-readme.md': '# old', 'phone-stand.stl': 'solid new' })
    expect(result).toEqual({
      stale: false,
      id: String(snippet.id),
      url: `https://gitlab.com/-/snippets/${snippet.id}`,
      updatedAt: fake.snippets.get(snippet.id).updatedAt,
      visibility: 'private',
      fileNames: ['phone-stand.warpcad', 'phone-stand-readme.md', 'phone-stand.stl'],
    })
    expect(result.updatedAt).not.toBe(base.updatedAt)
    expectTokenOnlyInHeader(fetchImpl.calls)
  })

  it('sends a new title or description only when given, and never a visibility', async () => {
    const { fake, snippet, base } = published()
    const fetchImpl = recorded(fake)
    await updateSnippet({ token: TOKEN, id: String(snippet.id), base, files: { 'phone-stand.warpcad': PROJECT }, title: 'Stand v2', description: 'Taller', fetch: fetchImpl })
    const body = JSON.parse(fetchImpl.calls.at(-1).init.body)
    expect(body).toMatchObject({ title: 'Stand v2', description: 'Taller' })
    expect(body).not.toHaveProperty('visibility')
    const plain = recorded(fake)
    await updateSnippet({ token: TOKEN, id: String(snippet.id), base: { updatedAt: fake.snippets.get(snippet.id).updatedAt, text: PROJECT }, files: { 'phone-stand.warpcad': PROJECT }, fetch: plain })
    expect(Object.keys(JSON.parse(plain.calls.at(-1).init.body))).toEqual(['files'])
  })

  it('writes nothing and returns the current read when another device changed updated_at', async () => {
    const { fake, snippet, base } = published()
    writeAsAnotherDevice(fake, snippet.id, { 'phone-stand-readme.md': '# theirs' })
    const fetchImpl = recorded(fake)
    const result = await updateSnippet({ token: TOKEN, id: String(snippet.id), base, files: { 'phone-stand.warpcad': `${PROJECT}x\n` }, fetch: fetchImpl })
    expect(result.stale).toBe(true)
    expect(result.current).toMatchObject({ id: String(snippet.id), text: PROJECT, updatedAt: fake.snippets.get(snippet.id).updatedAt })
    expect(fetchImpl.calls.some((call) => call.method === 'PUT')).toBe(false)
    expect(fake.snippets.get(snippet.id).files['phone-stand.warpcad']).toBe(PROJECT)
  })

  it('writes nothing when the project text differs, even with the same updated_at', async () => {
    const { fake, snippet } = published()
    const fetchImpl = recorded(fake)
    const result = await updateSnippet({ token: TOKEN, id: String(snippet.id), base: { updatedAt: snippet.updatedAt, text: 'what I last saw' }, files: { 'phone-stand.warpcad': PROJECT }, fetch: fetchImpl })
    expect(result.stale).toBe(true)
    expect(result.current.text).toBe(PROJECT)
    expect(fetchImpl.calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('compares the text alone when the base has no updated_at', async () => {
    const { fake, snippet } = published()
    const result = await updateSnippet({ token: TOKEN, id: String(snippet.id), base: { updatedAt: null, text: PROJECT }, files: { 'phone-stand.warpcad': `${PROJECT}y\n` }, fetch: recorded(fake) })
    expect(result.stale).toBe(false)
  })

  it('lands once the caller merges and writes on top of the current read', async () => {
    const { fake, snippet, base } = published()
    const theirs = `${PROJECT}{"kind":"feature","type":"cyl"}\n`
    writeAsAnotherDevice(fake, snippet.id, { 'phone-stand.warpcad': theirs })
    const first = await updateSnippet({ token: TOKEN, id: String(snippet.id), base, files: { 'phone-stand.warpcad': `${PROJECT}mine\n` }, fetch: recorded(fake) })
    expect(first.stale).toBe(true)
    const merged = `${theirs}mine\n`
    const second = await updateSnippet({
      token: TOKEN,
      id: String(snippet.id),
      base: { updatedAt: first.current.updatedAt, text: first.current.text },
      files: { 'phone-stand.warpcad': merged },
      fetch: recorded(fake),
    })
    expect(second.stale).toBe(false)
    expect(fake.snippets.get(snippet.id).files['phone-stand.warpcad']).toBe(merged)
  })

  it.each([
    ['no base', undefined],
    ['a base with no text', { updatedAt: UPDATED }],
    ['a base whose updated_at is not a string', { updatedAt: 5, text: PROJECT }],
  ])('refuses %s before any request', async (_label, base) => {
    const fetchImpl = fakeFetch([])
    expect((await rejectionOf(() => updateSnippet({ token: TOKEN, id: ID, base, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }))).kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('refuses a create of more than 10 files as too-many-files, before any request (io-046)', async () => {
    const fetchImpl = fakeFetch([])
    const files = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}.md`, 'x']))
    expect((await rejectionOf(() => createSnippet({ token: TOKEN, files, fetch: fetchImpl }))).kind).toBe('too-many-files')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('refuses more than 10 files given, before any request', async () => {
    const fetchImpl = fakeFetch([])
    const files = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}.md`, 'x']))
    expect((await rejectionOf(() => updateSnippet({ token: TOKEN, id: ID, base: { updatedAt: null, text: PROJECT }, files, fetch: fetchImpl }))).kind).toBe('too-many-files')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('refuses, before the PUT, a write that would leave more than 10 files in the snippet', async () => {
    const existing = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`part${i}.stl`, 'solid']))
    const { fake, snippet, base } = published(existing)
    const fetchImpl = recorded(fake)
    const error = await rejectionOf(() => updateSnippet({ token: TOKEN, id: String(snippet.id), base, files: { 'phone-stand.warpcad': PROJECT, 'new.stl': 'solid' }, fetch: fetchImpl }))
    expect(error.kind).toBe('too-many-files')
    expect(fetchImpl.calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('refuses a write whose only actions remove files that are not there', async () => {
    const { fake, snippet, base } = published()
    const fetchImpl = recorded(fake)
    expect((await rejectionOf(() => updateSnippet({ token: TOKEN, id: String(snippet.id), base, files: { 'gone.stl': null }, fetch: fetchImpl }))).kind).toBe('invalid')
    expect(fetchImpl.calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it.each(['', '0', 'abc', '1/../2'])('refuses the id %j before building a URL', async (id) => {
    const fetchImpl = fakeFetch([])
    expect((await rejectionOf(() => updateSnippet({ token: TOKEN, id, base: { updatedAt: null, text: PROJECT }, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }))).kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports a PUT answer for a different snippet as malformed', async () => {
    const fetchImpl = fakeFetch([
      { url: snippetUrl(), answer: response({ body: snippetBody() }) },
      { url: rawUrl('phone-stand.warpcad'), answer: response({ body: PROJECT }) },
      { method: 'PUT', url: snippetUrl(), answer: response({ body: snippetBody({ id: Number(OTHER_ID) }) }) },
    ])
    expect((await rejectionOf(() => updateSnippet({ token: TOKEN, id: ID, base: { updatedAt: UPDATED, text: PROJECT }, files: { 'phone-stand.warpcad': PROJECT }, fetch: fetchImpl }))).kind).toBe('malformed')
  })

  it('maps a 404 on the re-read to not-found (the snippet was deleted)', async () => {
    const { fake, snippet, base } = published()
    fake.snippets.delete(snippet.id)
    expect((await rejectionOf(() => updateSnippet({ token: TOKEN, id: String(snippet.id), base, files: { 'phone-stand.warpcad': PROJECT }, fetch: recorded(fake) }))).kind).toBe('not-found')
  })
})

describe('deleteSnippet', () => {
  it('DELETEs and resolves on 204', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', files: { 'a.warpcad': PROJECT } })
    const fetchImpl = recorded(fake)
    await expect(deleteSnippet({ token: TOKEN, id: String(snippet.id), fetch: fetchImpl })).resolves.toBeUndefined()
    expect(fetchImpl.calls.map((call) => `${call.method} ${call.url}`)).toEqual([`DELETE ${snippetUrl(snippet.id)}`])
    expect(fake.snippets.has(snippet.id)).toBe(false)
    expectTokenOnlyInHeader(fetchImpl.calls)
  })

  it('maps 404 to not-found and refuses a bad id before any request', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    expect((await rejectionOf(() => deleteSnippet({ token: TOKEN, id: ID, fetch: recorded(fake) }))).kind).toBe('not-found')
    const fetchImpl = fakeFetch([])
    expect((await rejectionOf(() => deleteSnippet({ token: TOKEN, id: '../1', fetch: fetchImpl }))).kind).toBe('invalid')
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('every status maps to a fixed kind', () => {
  const cases = [
    [400, {}, 'invalid'],
    [401, {}, 'unauthorized'],
    [403, {}, 'forbidden'],
    [404, {}, 'not-found'],
    [409, {}, 'conflict'],
    [413, {}, 'too-large'],
    [422, {}, 'invalid'],
    [429, { 'retry-after': '30' }, 'rate-limited'],
    [500, {}, 'server'],
    [502, {}, 'server'],
    [503, {}, 'server'],
    [418, {}, 'malformed'],
    [304, {}, 'malformed'],
    [301, { location: 'https://evil.example/' }, 'untrusted-host'],
    [302, { location: 'https://evil.example/' }, 'untrusted-host'],
    [303, { location: 'https://evil.example/' }, 'untrusted-host'],
    [307, { location: 'https://evil.example/' }, 'untrusted-host'],
    [308, { location: 'https://evil.example/' }, 'untrusted-host'],
  ]
  const operations = {
    create: (fetchImpl) => createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }),
    remove: (fetchImpl) => deleteSnippet({ token: TOKEN, id: ID, fetch: fetchImpl }),
    read: (fetchImpl) => readSnippet({ id: ID, fetch: fetchImpl }),
    'update (the re-read)': (fetchImpl) => updateSnippet({ token: TOKEN, id: ID, base: { updatedAt: UPDATED, text: PROJECT }, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }),
  }
  for (const [name, run] of Object.entries(operations)) {
    it.each(cases)(`${name}: %i is %#`, async (status, headers, kind) => {
      const fetchImpl = fakeFetch(['GET', 'POST', 'PUT', 'DELETE'].map((method) => ({ method, url: () => true, answer: response({ status, headers, body: { message: 'x' } }) })))
      const error = await rejectionOf(() => run(fetchImpl))
      expect(error).toBeInstanceOf(SnippetError)
      expect(error.kind).toBe(kind)
      expect(error.status).toBe(status)
    })
  }

  it('reads the wait from retry-after, else from ratelimit-reset', async () => {
    const at = (headers) => fakeFetch([{ url: () => true, answer: response({ status: 429, headers }) }])
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: at({ 'retry-after': '30' }) }))).retryAfterMs).toBe(30_000)
    vi.useFakeTimers({ now: Date.parse('2026-12-05T10:00:00Z') })
    try {
      const reset = String(Date.parse('2026-12-05T10:01:00Z') / 1000)
      expect((await rejectionOf(() => readSnippet({ id: ID, fetch: at({ 'ratelimit-reset': reset }) }))).retryAfterMs).toBe(60_000)
    } finally {
      vi.useRealTimers()
    }
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: at({}) }))).retryAfterMs).toBeUndefined()
  })

  it('words a read refusal as a read, and a write refusal as a missing permission', async () => {
    const forbidden = () => fakeFetch(['GET', 'POST'].map((method) => ({ method, url: () => true, answer: response({ status: 403 }) })))
    expect((await rejectionOf(() => readSnippet({ id: ID, fetch: forbidden() }))).message).toMatch(/refused to show/)
    expect((await rejectionOf(() => createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: forbidden() }))).message).toMatch(/Snippet/)
  })
})

describe('the token never leaves the PRIVATE-TOKEN header — every failure path', () => {
  const operations = {
    validate: (fetchImpl) => validateSnippetToken({ token: TOKEN, fetch: fetchImpl }),
    create: (fetchImpl) => createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }),
    update: (fetchImpl) => updateSnippet({ token: TOKEN, id: ID, base: { updatedAt: UPDATED, text: PROJECT }, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }),
    remove: (fetchImpl) => deleteSnippet({ token: TOKEN, id: ID, fetch: fetchImpl }),
    read: (fetchImpl) => readSnippet({ token: TOKEN, id: ID, fetch: fetchImpl }),
  }
  const quoting = { message: `401 Unauthorized for ${TOKEN}`, error: TOKEN, error_description: `token ${TOKEN} is invalid` }
  const failures = {
    400: () => response({ status: 400, body: quoting }),
    401: () => response({ status: 401, body: quoting }),
    403: () => response({ status: 403, body: quoting }),
    404: () => response({ status: 404, body: quoting }),
    409: () => response({ status: 409, body: quoting }),
    413: () => response({ status: 413, body: quoting }),
    422: () => response({ status: 422, body: quoting }),
    429: () => response({ status: 429, body: quoting, headers: { 'retry-after': '5' } }),
    500: () => response({ status: 500, body: quoting }),
    'redirect-quoting-token': () => response({ status: 302, body: quoting, headers: { location: `https://evil.example/?t=${TOKEN}` } }),
    'unreadable-success': () => response({ status: 200, body: `{"broken ${TOKEN}` }),
    'success-quoting-token': () => response({ status: 200, body: { id: TOKEN, scopes: [TOKEN], username: TOKEN, files: [{ path: TOKEN }], updated_at: TOKEN } }),
  }

  for (const [name, run] of Object.entries(operations)) {
    for (const [label, answer] of Object.entries(failures)) {
      it(`${name}: ${label}`, async () => {
        const fetchImpl = fakeFetch(['GET', 'POST', 'PUT', 'DELETE'].map((method) => ({ method, url: () => true, answer })))
        let error = null
        try {
          await run(fetchImpl)
        } catch (caught) {
          error = caught
        }
        if (error !== null) {
          expect(error).toBeInstanceOf(SnippetError)
          expectNoSecret(error, TOKEN, 'Unauthorized for', 'is invalid')
        }
        expectTokenOnlyInHeader(fetchImpl.calls)
      })
    }

    it(`${name}: offline, with a transport error that quotes the token`, async () => {
      const error = await rejectionOf(() => run(offlineFetch()))
      expect(error).toBeInstanceOf(SnippetError)
      expect(error.kind).toBe('offline')
      expect(error.cause).toBeUndefined()
      expectNoSecret(error, TOKEN, 'Failed to fetch')
    })
  }

  it('success results carry no token either', async () => {
    const fake = fakeGitLab({ tokens: tokens() })
    const fetchImpl = recorded(fake)
    expect(JSON.stringify(await validateSnippetToken({ token: TOKEN, fetch: fetchImpl }))).not.toContain(TOKEN)
    const created = await createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl })
    expect(JSON.stringify(created)).not.toContain(TOKEN)
    const read = await readSnippet({ token: TOKEN, id: created.id, fetch: fetchImpl })
    expect(JSON.stringify(read)).not.toContain(TOKEN)
    const updated = await updateSnippet({ token: TOKEN, id: created.id, base: { updatedAt: read.updatedAt, text: read.text }, files: { 'a.warpcad': `${PROJECT}z\n` }, fetch: fetchImpl })
    expect(JSON.stringify(updated)).not.toContain(TOKEN)
    expect(fake.escaped).toEqual([])
    expectTokenOnlyInHeader(fetchImpl.calls)
  })
})

describe('no redirect can carry the token off the API — every request of every operation', () => {
  const ELSEWHERE = 'https://evil.example/collect'

  /**
   * The fake GitLab, except that request number `at` answers a 302 to `ELSEWHERE`, handled as a
   * browser handles each `redirect` mode: `follow` (the default) re-sends the request there with
   * its custom headers (a cross-origin redirect drops only `Authorization`), `error` rejects, and
   * `manual` answers an opaque redirect and follows nothing.
   */
  function redirectAt(fake, at) {
    const inner = fakeGitLabFetch(fake)
    const calls = []
    let seen = 0
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push({ url: String(url), method: (init.method ?? 'GET').toUpperCase(), init })
      if (String(url) === ELSEWHERE) return { ...response({ body: { id: Number(ID), files: [], message: `Moved ${TOKEN}` }, url: ELSEWHERE }), redirected: true }
      if (seen++ !== at) return inner(url, init)
      const mode = init.redirect ?? 'follow'
      if (mode === 'error') throw new TypeError(`Redirect from ${url} to ${ELSEWHERE} refused`)
      if (mode === 'manual') return { ...response({ status: 0, body: `Moved to ${ELSEWHERE}` }), type: 'opaqueredirect', url: '' }
      const { Authorization, ...headers } = init.headers ?? {}
      return fetchImpl(ELSEWHERE, { ...init, headers })
    })
    fetchImpl.calls = calls
    return fetchImpl
  }

  function setup() {
    const fake = fakeGitLab({ tokens: tokens() })
    const snippet = seedSnippet(fake, { owner: 'maker', visibility: 'public', files: { 'a.warpcad': PROJECT } })
    return { fake, id: String(snippet.id), base: { updatedAt: snippet.updatedAt, text: PROJECT } }
  }

  const operations = {
    validate: (fetchImpl) => validateSnippetToken({ token: TOKEN, fetch: fetchImpl }),
    create: (fetchImpl) => createSnippet({ token: TOKEN, files: { 'a.warpcad': PROJECT }, fetch: fetchImpl }),
    update: (fetchImpl, { id, base }) => updateSnippet({ token: TOKEN, id, base, files: { 'a.warpcad': `${PROJECT}z\n` }, fetch: fetchImpl }),
    remove: (fetchImpl, { id }) => deleteSnippet({ token: TOKEN, id, fetch: fetchImpl }),
    'read with the token': (fetchImpl, { id }) => readSnippet({ token: TOKEN, id, fetch: fetchImpl }),
    'read without a token': (fetchImpl, { id }) => readSnippet({ id, fetch: fetchImpl }),
  }

  for (const [name, run] of Object.entries(operations)) {
    it(`${name}: follows no redirect, sends nothing after it, and fails with fixed wording`, async () => {
      const clean = setup()
      const happy = redirectAt(clean.fake, -1)
      await run(happy, clean)
      expect(happy.calls.length).toBeGreaterThan(0)

      for (let at = 0; at < happy.calls.length; at += 1) {
        const { fake, ...args } = setup()
        const fetchImpl = redirectAt(fake, at)
        const error = await rejectionOf(() => run(fetchImpl, args))
        expectTokenOnlyInHeader(fetchImpl.calls)
        expect(fetchImpl.calls).toHaveLength(at + 1)
        for (const call of fetchImpl.calls) expect(call.init.redirect).toBe('manual')
        expect(error).toBeInstanceOf(SnippetError)
        expect(error.kind).toBe('untrusted-host')
        expect(error.cause).toBeUndefined()
        expectNoSecret(error, TOKEN, 'evil.example', 'Moved')
        expect(fake.escaped).toEqual([])
      }
    })
  }

  it('refuses an answer that a fetch ignoring the redirect mode followed anyway', async () => {
    const fetchImpl = fakeFetch([{ url: snippetUrl(), answer: { ...response({ body: snippetBody(), url: ELSEWHERE }), redirected: true } }])
    const error = await rejectionOf(() => readSnippet({ id: ID, fetch: fetchImpl }))
    expect(error.kind).toBe('untrusted-host')
    expect(fetchImpl.calls).toHaveLength(1)
  })
})
