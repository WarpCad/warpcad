// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A **fake GitLab.com snippet API** (`TODO/io-044`), answered from memory. No real network and no
 * real token ever: the tokens a spec uses are sentinels, and the fake knows only the tokens in its
 * `tokens` map.
 *
 * One handler, {@link answerGitLab}, serves two front ends: {@link fakeGitLabFetch}, a `fetch` for
 * unit specs (`src/storage/gitlabSnippetBackend.spec.js`), and {@link routeFakeGitLab}, Playwright
 * route interception for the app-level specs `io-045` adds.
 *
 * It follows `docs/decisions/snippet-storage.md`: the measured parts (CORS `*` on the API, reads
 * through `/api/v4/snippets/:id/files/HEAD/:path/raw`, `raw_url` values that are not on the API)
 * and the documented parts not yet exercised with a real token, which are **assumptions** here,
 * as in the client:
 *
 * - `GET /personal_access_tokens/self` answers a legacy token with its `scopes`, and a
 *   fine-grained one with `scopes: []` (or 403 when it lacks the permission to read itself).
 * - The write probe, `POST /snippets` with an empty body, answers **400** to a token that may
 *   create snippets (validation fails, nothing is created) and 403 to one that may not.
 * - `GET /user` answers the username, or 403 to a fine-grained token without that permission.
 * - `PUT /snippets/:id` takes `files[]` actions and answers the snippet's JSON with a new
 *   `updated_at`. There is no precondition: a write always lands on whatever is there.
 *
 * Every request is recorded (`requests`, with the `PRIVATE-TOKEN` and `Authorization` headers) so
 * a spec can assert where the token went. `redirects` (`TODO/io-045`) makes a route answer 302 to
 * another origin, so a spec can check that nothing follows it.
 *
 * @module e2e/support/fakeGitlabApi
 */

export const GITLAB = 'https://gitlab.com'
const API_PREFIX = '/api/v4'

/** Legacy scopes that may create snippets (`api` is the only one). */
const LEGACY_WRITE_SCOPES = ['api']

/**
 * @typedef {object} FakeGitLabToken
 * @property {string} username
 * @property {'fine-grained' | 'legacy'} kind
 * @property {string[]} [scopes] A legacy token's scopes (`['api']`, `['read_api']`, …).
 * @property {string | null} [expiresAt] `YYYY-MM-DD`.
 * @property {boolean} [snippets] A fine-grained token's user Snippet permission (default true).
 * @property {boolean} [readSelf] Whether `GET /personal_access_tokens/self` answers (default true).
 * @property {boolean} [readUser] Whether `GET /user` answers (default true).
 */

/**
 * @typedef {object} FakeSnippet
 * @property {number} id
 * @property {string} title
 * @property {string} description
 * @property {'private' | 'public' | 'internal'} visibility
 * @property {string} owner
 * @property {Record<string, string>} files
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {object} FakeGitLabRequest
 * @property {string} method
 * @property {string} url
 * @property {string | undefined} privateToken
 * @property {string | undefined} authorization
 * @property {any} body
 */

/**
 * A new, empty fake. Mutate its fields to make the host misbehave.
 *
 * @param {{ tokens?: Record<string, FakeGitLabToken> }} [options]
 */
export function fakeGitLab(options = {}) {
  return {
    /** @type {Map<number, FakeSnippet>} */
    snippets: new Map(),
    /** @type {Record<string, FakeGitLabToken>} */
    tokens: options.tokens ?? {},
    nextId: 4100001,
    /** Milliseconds; each write moves it on by one second, so every `updated_at` differs. */
    clock: Date.parse('2026-12-05T10:00:00.000Z'),
    /** `ok`, or `rate-limited` for every unauthenticated read (429, as GitLab answers). */
    mode: /** @type {'ok' | 'rate-limited'} */ ('ok'),
    /** @type {FakeGitLabRequest[]} */
    requests: [],
    /** @type {string[]} */
    escaped: [],
    /**
     * `TODO/io-045` (`TODO/VERIFY.md` io-044 #2): answer a matching request with **302** to another
     * origin, the way a hostile or misconfigured host might. Keyed by `'<METHOD> <path>'` where the
     * path is under `/api/v4` (`'GET /snippets/4100001'`), or `'<METHOD> *'` for every request of
     * that method; the value is the `Location`. The client must follow none of them.
     *
     * @type {Map<string, string>}
     */
    redirects: new Map(),
  }
}

/** @typedef {ReturnType<typeof fakeGitLab>} FakeGitLab */

/**
 * @typedef {object} FakeGitLabAnswer
 * @property {number} status
 * @property {Record<string, string>} headers
 * @property {string} body
 */

const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ratelimit-reset, retry-after, ratelimit-limit' }

/**
 * @param {number} status
 * @param {unknown} [body]
 * @param {Record<string, string>} [headers]
 * @returns {FakeGitLabAnswer}
 */
function json(status, body, headers = {}) {
  return {
    status,
    headers: { ...CORS, 'content-type': 'application/json', ...headers },
    body: body === undefined ? '' : JSON.stringify(body),
  }
}

/** @param {FakeGitLab} fake */
function tick(fake) {
  fake.clock += 1000
  return new Date(fake.clock).toISOString()
}

/**
 * The snippet's JSON, the way the API answers it.
 *
 * @param {FakeSnippet} snippet
 */
export function snippetJson(snippet) {
  const paths = Object.keys(snippet.files)
  return {
    id: snippet.id,
    title: snippet.title,
    description: snippet.description,
    visibility: snippet.visibility,
    author: { username: snippet.owner },
    created_at: snippet.createdAt,
    updated_at: snippet.updatedAt,
    project_id: null,
    web_url: `${GITLAB}/-/snippets/${snippet.id}`,
    raw_url: `${GITLAB}/-/snippets/${snippet.id}/raw`,
    file_name: paths[0] ?? null,
    files: paths.map((path) => ({ path, raw_url: `${GITLAB}/-/snippets/${snippet.id}/raw/main/${encodeURIComponent(path)}` })),
  }
}

/**
 * Whether `account` may write snippets.
 *
 * @param {FakeGitLabToken} account
 */
function canWrite(account) {
  if (account.kind === 'legacy') return (account.scopes ?? []).some((scope) => LEGACY_WRITE_SCOPES.includes(scope))
  return account.snippets !== false
}

/**
 * @param {FakeSnippet | undefined} snippet
 * @param {FakeGitLabToken | undefined} account
 */
function visibleTo(snippet, account) {
  if (!snippet) return false
  return snippet.visibility === 'public' || (account !== undefined && account.username === snippet.owner)
}

/**
 * Seed a snippet directly (another device's write, or one made outside WarpCad).
 *
 * @param {FakeGitLab} fake
 * @param {{ owner: string, files: Record<string, string>, title?: string, description?: string,
 *   visibility?: 'private' | 'public' }} seed
 * @returns {FakeSnippet}
 */
export function seedSnippet(fake, seed) {
  const at = tick(fake)
  /** @type {FakeSnippet} */
  const snippet = {
    id: fake.nextId++,
    title: seed.title ?? Object.keys(seed.files)[0] ?? 'snippet',
    description: seed.description ?? '',
    visibility: seed.visibility ?? 'private',
    owner: seed.owner,
    files: { ...seed.files },
    createdAt: at,
    updatedAt: at,
  }
  fake.snippets.set(snippet.id, snippet)
  return snippet
}

/**
 * Change a snippet's files as another device would: a new `updated_at`, no other trace.
 *
 * @param {FakeGitLab} fake
 * @param {number | string} id
 * @param {Record<string, string | null>} files
 */
export function writeAsAnotherDevice(fake, id, files) {
  const snippet = fake.snippets.get(Number(id))
  if (!snippet) throw new Error('no such fake snippet')
  for (const [path, content] of Object.entries(files)) {
    if (content === null) delete snippet.files[path]
    else snippet.files[path] = content
  }
  snippet.updatedAt = tick(fake)
}

/**
 * Apply `files[]` actions, all or nothing.
 *
 * @param {FakeSnippet} snippet
 * @param {unknown} actions
 * @returns {Record<string, string> | null} The new files, or null when an action is not valid.
 */
function applyActions(snippet, actions) {
  if (!Array.isArray(actions) || actions.length === 0) return null
  const files = { ...snippet.files }
  for (const action of actions) {
    if (action === null || typeof action !== 'object') return null
    const { action: kind, file_path: path, content, previous_path: previous } = /** @type {any} */ (action)
    if (typeof path !== 'string' || path === '') return null
    if (kind === 'create') {
      if (Object.hasOwn(files, path) || typeof content !== 'string' || content === '') return null
      files[path] = content
    } else if (kind === 'update') {
      if (!Object.hasOwn(files, path) || typeof content !== 'string' || content === '') return null
      files[path] = content
    } else if (kind === 'delete') {
      if (!Object.hasOwn(files, path)) return null
      delete files[path]
    } else if (kind === 'move') {
      if (typeof previous !== 'string' || !Object.hasOwn(files, previous) || Object.hasOwn(files, path)) return null
      files[path] = typeof content === 'string' && content !== '' ? content : files[previous]
      delete files[previous]
    } else {
      return null
    }
  }
  const count = Object.keys(files).length
  return count === 0 || count > 10 ? null : files
}

/**
 * Answer one request to `https://gitlab.com`.
 *
 * @param {FakeGitLab} fake
 * @param {{ method: string, url: string, headers: Record<string, string>, body: string | null }} request
 * @returns {FakeGitLabAnswer}
 */
export function answerGitLab(fake, request) {
  const method = request.method.toUpperCase()
  const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name.toLowerCase(), value]))
  /** @type {any} */
  let body = null
  try {
    body = request.body ? JSON.parse(request.body) : null
  } catch {
    body = null
  }
  fake.requests.push({ method, url: request.url, privateToken: headers['private-token'], authorization: headers.authorization, body })

  const url = new URL(request.url)
  if (url.origin !== GITLAB || !url.pathname.startsWith(`${API_PREFIX}/`)) return json(404, { message: '404 Not Found' })
  const path = url.pathname.slice(API_PREFIX.length)
  const location = fake.redirects.get(`${method} ${path}`) ?? fake.redirects.get(`${method} *`)
  if (location !== undefined) return { status: 302, headers: { ...CORS, location }, body: '' }
  const token = headers['private-token']
  const account = token === undefined ? undefined : fake.tokens[token]
  if (token !== undefined && account === undefined) return json(401, { message: '401 Unauthorized' })

  if (path === '/personal_access_tokens/self' && method === 'GET') {
    if (!account) return json(401, { message: '401 Unauthorized' })
    if (account.readSelf === false) return json(403, { message: '403 Forbidden' })
    return json(200, {
      id: 1,
      name: 'warpcad',
      revoked: false,
      active: true,
      user_id: 1,
      scopes: account.kind === 'legacy' ? (account.scopes ?? ['api']) : [],
      expires_at: account.expiresAt ?? null,
    })
  }

  if (path === '/user' && method === 'GET') {
    if (!account) return json(401, { message: '401 Unauthorized' })
    if (account.readUser === false) return json(403, { message: '403 Forbidden' })
    return json(200, { id: 1, username: account.username })
  }

  if (path === '/snippets' && method === 'POST') {
    if (!account) return json(401, { message: '401 Unauthorized' })
    if (!canWrite(account)) return json(403, { message: '403 Forbidden' })
    if (typeof body?.title !== 'string' || body.title.trim() === '') return json(400, { error: 'title is missing' })
    if (!Array.isArray(body.files) || body.files.length === 0 || body.files.length > 10) return json(400, { error: 'files is invalid' })
    if (body.visibility !== undefined && body.visibility !== 'private' && body.visibility !== 'public') return json(400, { error: 'visibility does not have a valid value' })
    /** @type {Record<string, string>} */
    const files = {}
    for (const file of body.files) {
      if (typeof file?.file_path !== 'string' || typeof file?.content !== 'string' || file.content === '' || Object.hasOwn(files, file.file_path)) {
        return json(400, { error: 'files is invalid' })
      }
      files[file.file_path] = file.content
    }
    const snippet = seedSnippet(fake, {
      owner: account.username,
      files,
      title: body.title,
      description: typeof body.description === 'string' ? body.description : '',
      visibility: body.visibility ?? 'private',
    })
    return json(201, snippetJson(snippet))
  }

  const raw = /^\/snippets\/(\d+)\/files\/([^/]+)\/([^/]+)\/raw$/.exec(path)
  if (raw && method === 'GET') {
    if (fake.mode === 'rate-limited' && !account) return json(429, { message: 'Retry later' }, { 'retry-after': '60' })
    const snippet = fake.snippets.get(Number(raw[1]))
    const file = decodeURIComponent(raw[3])
    if (!visibleTo(snippet, account) || !snippet || !Object.hasOwn(snippet.files, file)) return json(404, { message: '404 Not Found' })
    if (raw[2] !== 'HEAD' && raw[2] !== 'main') return json(404, { message: '404 Not Found' })
    const content = snippet.files[file]
    return {
      status: 200,
      headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8', 'content-length': String(new TextEncoder().encode(content).byteLength) },
      body: content,
    }
  }

  const one = /^\/snippets\/(\d+)$/.exec(path)
  if (one) {
    const snippet = fake.snippets.get(Number(one[1]))
    if (method === 'GET') {
      if (fake.mode === 'rate-limited' && !account) return json(429, { message: 'Retry later' }, { 'retry-after': '60' })
      if (!snippet || !visibleTo(snippet, account)) return json(404, { message: '404 Snippet Not Found' })
      return json(200, snippetJson(snippet))
    }
    if (!account) return json(401, { message: '401 Unauthorized' })
    if (!canWrite(account)) return json(403, { message: '403 Forbidden' })
    if (!snippet || snippet.owner !== account.username) return json(404, { message: '404 Snippet Not Found' })
    if (method === 'PUT') {
      /** @type {Record<string, string> | null} */
      let files = snippet.files
      if (body?.files !== undefined) files = applyActions(snippet, body.files)
      if (files === null) return json(400, { error: 'files is invalid' })
      if (body?.visibility !== undefined && body.visibility !== 'private' && body.visibility !== 'public') return json(400, { error: 'visibility does not have a valid value' })
      snippet.files = files
      if (typeof body?.title === 'string' && body.title.trim() !== '') snippet.title = body.title
      if (typeof body?.description === 'string') snippet.description = body.description
      if (body?.visibility !== undefined) snippet.visibility = body.visibility
      snippet.updatedAt = tick(fake)
      return json(200, snippetJson(snippet))
    }
    if (method === 'DELETE') {
      fake.snippets.delete(snippet.id)
      return { status: 204, headers: { ...CORS }, body: '' }
    }
  }

  return json(404, { message: '404 Not Found' })
}

/**
 * A `fetch` that answers from `fake` (unit specs). Any origin but `https://gitlab.com` is recorded
 * in `escaped` and fails like a blocked request.
 *
 * @param {FakeGitLab} fake
 * @returns {(url: string | URL, init?: RequestInit) => Promise<any>}
 */
export function fakeGitLabFetch(fake) {
  return async (url, init = {}) => {
    const href = String(url)
    if (!href.startsWith(`${GITLAB}/`)) {
      fake.escaped.push(href)
      throw new TypeError('Failed to fetch')
    }
    const answer = answerGitLab(fake, {
      method: init.method ?? 'GET',
      url: href,
      headers: /** @type {Record<string, string>} */ (init.headers ?? {}),
      body: typeof init.body === 'string' ? init.body : null,
    })
    const bytes = new TextEncoder().encode(answer.body)
    return {
      ok: answer.status >= 200 && answer.status < 300,
      status: answer.status,
      url: href,
      headers: { get: (/** @type {string} */ name) => answer.headers[String(name).toLowerCase()] ?? null },
      body: null,
      async text() {
        return answer.body
      },
      async json() {
        return JSON.parse(answer.body)
      },
      async arrayBuffer() {
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      },
    }
  }
}

/**
 * Answer every request to `https://gitlab.com` from `fake` (Playwright). Call on a page or a whole
 * context before navigating.
 *
 * @param {import('@playwright/test').Page | import('@playwright/test').BrowserContext} target
 * @param {FakeGitLab} fake
 */
export async function routeFakeGitLab(target, fake) {
  await target.route(`${GITLAB}/**`, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...CORS,
          'access-control-allow-methods': 'GET, POST, PUT, DELETE',
          'access-control-allow-headers': 'PRIVATE-TOKEN, Content-Type, Accept',
        },
      })
      return
    }
    const answer = answerGitLab(fake, { method: request.method(), url: request.url(), headers: request.headers(), body: request.postData() })
    // A redirect is fulfilled as one, `Location` and all: the browser, not the fake, decides
    // whether it is followed (with `redirect: 'manual'` it must not be).
    await route.fulfill({ status: answer.status, headers: answer.headers, body: answer.body })
  })
}

/**
 * Record anything that tried to leave for an external origin the fake does not answer.
 *
 * @param {import('@playwright/test').Page} page
 * @param {FakeGitLab} fake
 */
export function watchGitLabEscapes(page, fake) {
  page.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('http://localhost:') || url.startsWith('http://127.0.0.1:') || url.startsWith('data:') || url.startsWith('blob:')) return
    if (url.startsWith(`${GITLAB}/`)) return
    fake.escaped.push(url)
  })
}
