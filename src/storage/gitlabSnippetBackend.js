// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The GitLab snippet client (`TODO/io-044`): publish a project as a GitLab.com personal snippet,
 * update it, delete it, and read a public one **with no token**. The shape mirrors the gist client
 * (`gistBackend.js`); the research and the options rejected are in
 * `docs/decisions/snippet-storage.md`. The screens are `io-045`'s.
 *
 * Framework-free: no Vue, no DOM beyond `fetch`/`TextEncoder`/`TextDecoder`, no storage. The
 * credential lives in `tokenStorage.js` under `GITLAB_SNIPPET_CREDENTIAL_KEY`.
 *
 * ## What is shared, and what is not
 *
 * Shared (imported, not copied): {@link HostedError} (`SnippetError` extends it, so `instanceof`
 * and `isTransient` hold), the token shape check (`isWellFormedToken`: printable ASCII, no space,
 * so no CR/LF can reach a header), and from `snippetCommon.js` the transport wrapper, the file-name
 * rule, the project-file choice and the byte-capped read. Not shared: GitHub's headers and status
 * classifier (GitLab answers 429, not 403, when it limits; and 400, not 422, when a body is not
 * valid), and every message.
 *
 * ## The credential rules, enforced here
 *
 * 1. **One origin**, `https://gitlab.com`, a constant, and only under `/api/v4/`. The token goes in
 *    `PRIVATE-TOKEN` and nowhere else (never `Authorization`, never a URL). Every read, the file
 *    included, goes through the API: a snippet's `raw_url` values are on `gitlab.com/-/snippets/…`,
 *    which sends no CORS header (measured), and are never fetched. **No redirect is followed**, on
 *    any request, anonymous reads included (`redirect: 'manual'`): a browser strips `Authorization`
 *    on a cross-origin redirect but re-sends a custom header such as `PRIVATE-TOKEN`, so a followed
 *    redirect would hand the token to whatever origin it named. A redirect answer is refused as
 *    `untrusted-host` with fixed wording and its body unread (A8).
 * 2. **No server text in any error.** Every message is fixed wording from this module. A failed
 *    response's body is not read at all. A thrown `fetch` (whose text can quote the request)
 *    becomes `offline` with no cause attached. Nothing here logs anything.
 * 3. **Fields are validated before a URL is built**: the token's shape, the snippet id
 *    (`isSnippetId`), every file name (`isFileName`, then `encodeURIComponent` as one segment).
 * 4. **Only a fine-grained token.** A legacy personal access token needs the `api` scope to write
 *    snippets, which is full access to the account; any legacy token is refused (`legacy-token`).
 *
 * ## Stale writes: no revision list, so compare before writing
 *
 * The Snippets API has no revision list and `PUT` takes no precondition, so the gist client's
 * `parent` check (`TODO/io-038`) has no equivalent. {@link updateSnippet} takes the `base` this
 * device last wrote or read (`updated_at` and the project file's text), re-reads the snippet with
 * the token, and writes **nothing** when either differs: it returns `{ stale: true, current }` and
 * the caller merges onto `current` and calls again with `current` as the base. The window left —
 * a write by another device between that re-read and the `PUT` — is recorded in the decision record.
 *
 * ## Assumptions (documented by GitLab, not yet exercised with a real token)
 *
 * A1-A6 cover the six "Not yet measured" items in `docs/decisions/snippet-storage.md`; A7 and A8
 * are further assumptions. `e2e/support/fakeGitlabApi.js` answers as they say (redirects are faked
 * in the unit spec). `TODO/OWNER.md` K8 asks for a throwaway token to check them.
 *
 * - **A1 (items 1, 3): legacy or fine-grained.** `GET /personal_access_tokens/self` answers a legacy
 *   token with its `scopes` (always one or more of {@link LEGACY_SCOPES}) and a fine-grained one with
 *   none of them. A fine-grained token without permission to read itself answers 403; that is not a
 *   failure (the expiry is then unknown). A legacy token can always read itself, so a 403 there is
 *   never a legacy token.
 * - **A2 (item 2): the write probe.** `POST /snippets` with an empty body answers **400** (a missing
 *   field) to a token that may create snippets, and creates nothing; 403 to a token that may not;
 *   401 to a rejected one. Permission is checked before the body, as with GitHub's 422 probe.
 * - **A3 (item 3): the account.** `GET /user` answers `username`; a fine-grained token without the
 *   permission to read the account answers 403, and the username is then `null`.
 * - **A4 (item 4): what a write returns.** `POST` (201) and `PUT` (200) answer the snippet's JSON,
 *   with the `id`, `files[].path` and a new `updated_at` that a following `GET` repeats.
 * - **A5 (item 5): size.** No smaller cut-off than `io-016`'s cap applies to a raw read. The cap is
 *   enforced here on `Content-Length` and again on the bytes, whatever GitLab does.
 * - **A6 (item 6): caching.** An authenticated `GET /snippets/:id` and its raw file are not served
 *   stale from a cache. If they were, the stale-write check could pass on an old answer.
 * - **A7: rate limits.** A limit answers 429 with `Retry-After` (seconds) or `RateLimit-Reset`
 *   (epoch seconds).
 * - **A8: no redirects.** No `/api/v4/` endpoint this module calls answers with a redirect, the raw
 *   file read included (GitLab documents none; not yet measured). If one ever did, that operation
 *   fails as `untrusted-host` rather than following it, which is safe but would need a fix here.
 *
 * @module storage/gitlabSnippetBackend
 */

import { GITLAB_ORIGIN, isSnippetId, snippetIdOf, snippetPageUrl } from '../core/gitlabLink.js'
import { isProjectFileName } from '../core/projectFile.js'
import { MAX_DECOMPRESSED_BYTES } from '../core/shareLink.js'
import { HostedError, isWellFormedToken } from './hostedBackend.js'
import {
  cappedBytes,
  chooseProjectFile,
  decodeUtf8,
  fetchOf,
  isFileName,
  isRecord,
  readJson,
  request,
} from './snippetCommon.js'

/** The API root: the only place a request goes. */
export const GITLAB_API = `${GITLAB_ORIGIN}/api/v4`

/** GitLab's limit on files in one snippet (`docs/decisions/snippet-storage.md`). */
export const MAX_SNIPPET_FILES = 10

/** Largest project file read from a snippet, in bytes (`io-016`'s decompressed cap). */
export const MAX_SNIPPET_PROJECT_BYTES = MAX_DECOMPRESSED_BYTES

/**
 * The scopes a legacy personal access token can carry (GitLab's token scope list). A token that
 * reports any of them is a legacy token and is refused (assumption A1).
 */
export const LEGACY_SCOPES = Object.freeze([
  'api',
  'read_api',
  'read_user',
  'create_runner',
  'manage_runner',
  'k8s_proxy',
  'self_rotate',
  'read_repository',
  'write_repository',
  'read_registry',
  'write_registry',
  'read_virtual_registry',
  'write_virtual_registry',
  'read_observability',
  'write_observability',
  'ai_features',
  'mcp',
  'sudo',
  'admin_mode',
  'read_service_ping',
])

const MAX_TITLE_CHARS = 255
const MAX_DESCRIPTION_CHARS = 1000
const USERNAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,254}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const VISIBILITIES = Object.freeze(['private', 'public', 'internal'])

/**
 * `invalid`: refused before any request, or a body GitLab called not valid (400, 422).
 * `too-many-files`: the write would pass {@link MAX_SNIPPET_FILES}, refused before anything is
 * written (`TODO/io-046`).
 * `legacy-token`: a legacy personal access token, refused. `empty`, `no-project-file`, `ambiguous`,
 * `too-large`, `untrusted-host`: a readable snippet that does not hold one readable project;
 * `untrusted-host` is also any answer that redirects, on any request. The rest are
 * `hostedBackend.js`'s kinds with the same meaning.
 *
 * @typedef {'unauthorized' | 'forbidden' | 'rate-limited' | 'not-found' | 'conflict' | 'offline'
 *   | 'server' | 'malformed' | 'invalid' | 'too-many-files'
 *   | 'legacy-token' | 'empty' | 'no-project-file' | 'ambiguous'
 *   | 'too-large' | 'untrusted-host'} SnippetFailureKind
 */

/** @type {Record<SnippetFailureKind, string>} Fixed wording; never the server's, never a token. */
const MESSAGES = {
  unauthorized: 'GitLab rejected this token. It may have expired or been revoked',
  forbidden: 'This token lacks the Snippet permission (a fine-grained token with user Snippet access)',
  'rate-limited': 'GitLab is limiting requests right now',
  'not-found': 'That snippet was not found. It may have been deleted, or it is private',
  conflict: 'The snippet changed while it was being updated',
  offline: 'No network',
  server: 'GitLab is having trouble right now',
  malformed: "GitLab's answer could not be read",
  invalid: 'That request is not valid',
  'too-many-files': 'A GitLab snippet holds at most 10 files',
  'legacy-token': 'This is a legacy GitLab token. Make a fine-grained token with only the Snippet permission',
  empty: 'That snippet is empty',
  'no-project-file': 'That snippet has no WarpCad project file',
  ambiguous: 'That snippet has more than one project file and none is named project.warpcad or project.ndjson',
  'too-large': 'That project is too large',
  'untrusted-host': 'That snippet points somewhere WarpCad will not read from',
}

/**
 * A snippet failure, normalised. `message` is this module's own wording, safe to show as-is.
 *
 * @extends {HostedError<SnippetFailureKind>}
 */
export class SnippetError extends HostedError {
  /**
   * @param {SnippetFailureKind} kind
   * @param {string} message
   * @param {{ status?: number, retryAfterMs?: number }} [details]
   */
  constructor(kind, message, details) {
    super(kind, message, details)
    this.name = 'SnippetError'
  }
}

/**
 * @param {SnippetFailureKind} kind
 * @param {{ status?: number, retryAfterMs?: number, message?: string }} [details]
 * @returns {SnippetError}
 */
function fail(kind, { message, ...details } = {}) {
  return new SnippetError(kind, message ?? MESSAGES[kind], details)
}

/* -------------------------------------------------------------- validation */

/**
 * @param {unknown} token
 * @returns {string}
 */
function checkToken(token) {
  if (!isWellFormedToken(token)) throw fail('invalid', { message: 'That does not look like an access token' })
  return token
}

/**
 * @param {unknown} id
 * @returns {string}
 */
function checkId(id) {
  if (!isSnippetId(id)) throw fail('invalid', { message: 'That is not a GitLab snippet id' })
  return id
}

/**
 * @param {unknown} files
 * @param {boolean} allowDelete Whether `null` (remove the file, update only) is allowed.
 * @returns {Array<[string, string | null]>}
 */
function checkFiles(files, allowDelete) {
  if (!isRecord(files)) throw fail('invalid', { message: 'There are no files to publish' })
  const entries = Object.entries(files)
  if (entries.length === 0) throw fail('invalid', { message: 'There are no files to publish' })
  if (entries.length > MAX_SNIPPET_FILES) throw fail('too-many-files')
  /** @type {Array<[string, string | null]>} */
  const out = []
  for (const [name, content] of entries) {
    if (!isFileName(name)) throw fail('invalid', { message: 'A file name is not valid for a snippet' })
    if (content === null && allowDelete) out.push([name, null])
    else if (typeof content === 'string' && content.length > 0) out.push([name, content])
    else throw fail('invalid', { message: 'A snippet file cannot be empty' })
  }
  return out
}

/**
 * @param {unknown} title
 * @returns {string}
 */
function checkTitle(title) {
  if (typeof title !== 'string' || title.trim() === '' || title.length > MAX_TITLE_CHARS) {
    throw fail('invalid', { message: 'The snippet title is not valid' })
  }
  return title
}

/**
 * @param {unknown} description
 * @returns {string}
 */
function checkDescription(description) {
  if (typeof description !== 'string' || description.length > MAX_DESCRIPTION_CHARS) {
    throw fail('invalid', { message: 'The snippet description is not valid' })
  }
  return description
}

/**
 * @param {unknown} base
 * @returns {SnippetBase}
 */
function checkBase(base) {
  const updatedAt = isRecord(base) ? (base.updatedAt ?? null) : undefined
  if (!isRecord(base) || typeof base.text !== 'string' || (updatedAt !== null && typeof updatedAt !== 'string')) {
    throw fail('invalid', { message: 'An update needs what this device last wrote or read' })
  }
  return { updatedAt, text: base.text }
}

/* --------------------------------------------------------------- transport */

/**
 * The headers for one request: the token in `PRIVATE-TOKEN` only, when there is one.
 *
 * @param {string | null} token
 * @param {Record<string, string>} [extra]
 * @returns {Record<string, string>}
 */
function gitlabHeaders(token, extra = {}) {
  return { Accept: 'application/json', ...(token === null ? {} : { 'PRIVATE-TOKEN': token }), ...extra }
}

/** Fixed wording for a redirect answer, whatever the request was. */
const REDIRECT_MESSAGE = 'GitLab answered with a redirect, which WarpCad does not follow'

/**
 * One request to the API that **follows no redirect** (rule 1). A browser drops only
 * `Authorization` on a cross-origin redirect, not `PRIVATE-TOKEN`, so a followed redirect could
 * carry the token to another origin before any check on the answer ran. With `redirect: 'manual'`
 * nothing is re-sent; the answer (an opaque redirect in a browser, the 3xx itself elsewhere, or one
 * a `fetch` followed anyway) is refused as `untrusted-host` before its body is read. Anonymous
 * reads go through here too, so no answer from off the API is ever trusted (assumption A8).
 *
 * @param {typeof globalThis.fetch} fetchImpl
 * @param {string} url Under {@link GITLAB_API}.
 * @param {RequestInit} init
 * @returns {Promise<any>}
 */
async function send(fetchImpl, url, init) {
  const response = await request(fetchImpl, url, { ...init, redirect: 'manual' }, fail)
  const status = Number(response.status)
  if (response.type === 'opaqueredirect' || response.redirected === true || [301, 302, 303, 307, 308].includes(status)) {
    throw fail('untrusted-host', { message: REDIRECT_MESSAGE, ...(status > 0 ? { status } : {}) })
  }
  return response
}

/**
 * @param {any} response
 * @returns {number | undefined}
 */
function retryAfterMsOf(response) {
  const after = Number(response.headers?.get?.('retry-after'))
  if (Number.isFinite(after) && after > 0) return after * 1000
  const reset = Number(response.headers?.get?.('ratelimit-reset'))
  if (Number.isFinite(reset) && reset > 0) return Math.max(0, reset * 1000 - Date.now())
  return undefined
}

/**
 * A non-OK response as a `SnippetError`, by status alone: the body is never read.
 *
 * @param {any} response
 * @param {{ read?: boolean }} [context]
 * @returns {SnippetError}
 */
function failureOf(response, { read = false } = {}) {
  const status = Number(response.status)
  if (status === 400 || status === 422) return fail('invalid', { status })
  if (status === 401) return fail('unauthorized', { status })
  if (status === 403) return read ? fail('forbidden', { status, message: 'GitLab refused to show that snippet' }) : fail('forbidden', { status })
  if (status === 404) return fail('not-found', { status })
  if (status === 409) return fail('conflict', { status })
  if (status === 413) return fail('too-large', { status })
  if (status === 429) return fail('rate-limited', { status, retryAfterMs: retryAfterMsOf(response) })
  if (status >= 500) return fail('server', { status })
  return fail('malformed', { status })
}

/**
 * @param {string} id A checked snippet id.
 * @returns {string}
 */
const snippetUrl = (id) => `${GITLAB_API}/snippets/${id}`

/**
 * A file read through the API (`HEAD`: `master` answered 404 when measured).
 *
 * @param {string} id A checked snippet id.
 * @param {string} fileName A checked file name.
 * @returns {string}
 */
const rawFileUrl = (id, fileName) => `${snippetUrl(id)}/files/HEAD/${encodeURIComponent(fileName)}/raw`

/**
 * The file names a snippet body lists that this module will put in a URL; any other is ignored.
 *
 * @param {unknown[]} files
 * @returns {string[]}
 */
function fileNamesOf(files) {
  return files.map((file) => (isRecord(file) ? file.path : undefined)).filter(isFileName)
}

/**
 * @param {unknown} value
 * @returns {SnippetVisibility | null}
 */
function visibilityOf(value) {
  return typeof value === 'string' && VISIBILITIES.includes(value) ? /** @type {SnippetVisibility} */ (value) : null
}

/**
 * The publish result from a snippet body, trusting nothing in it: the id must be a snippet id (and
 * the expected one), and the page URL is built, not taken from `web_url`.
 *
 * @param {unknown} body
 * @param {string | null} expectedId
 * @returns {SnippetPublished}
 */
function publishedOf(body, expectedId) {
  const id = isRecord(body) ? snippetIdOf(body.id) : null
  if (!isRecord(body) || id === null || (expectedId !== null && id !== expectedId)) throw fail('malformed')
  return {
    id,
    url: snippetPageUrl(id),
    updatedAt: typeof body.updated_at === 'string' ? body.updated_at : null,
    visibility: visibilityOf(body.visibility),
    fileNames: Array.isArray(body.files) ? fileNamesOf(body.files) : [],
  }
}

/* ------------------------------------------------------------------ public */

/** @typedef {'private' | 'public' | 'internal'} SnippetVisibility */

/**
 * @typedef {object} SnippetTokenInfo
 * @property {string | null} username The GitLab account, or `null` when the token may not read it (A3).
 * @property {string | null} expiresAt `YYYY-MM-DD`, when GitLab says (A1).
 * @property {'fine-grained'} tokenKind Always: a legacy token is refused.
 */

/**
 * @typedef {object} SnippetPublished
 * @property {string} id The snippet id.
 * @property {string} url The snippet's page, `https://gitlab.com/-/snippets/<id>`.
 * @property {string | null} updatedAt The snippet's `updated_at` after the write: the base for the
 *   next update, with the text written.
 * @property {SnippetVisibility | null} visibility
 * @property {string[]} fileNames
 */

/**
 * What this device last wrote or read: the base an update is checked against.
 *
 * @typedef {object} SnippetBase
 * @property {string | null} updatedAt `null` when unknown; the text is then compared alone.
 * @property {string} text The project file's text.
 */

/**
 * @typedef {object} SnippetRead
 * @property {string} id
 * @property {string} title The snippet's title ('' when none).
 * @property {string} description The snippet's description ('' when none).
 * @property {SnippetVisibility | null} visibility
 * @property {string} text The project file's text, unparsed.
 * @property {string | null} updatedAt
 * @property {string} fileName The file that was chosen.
 * @property {string[]} fileNames Every file in the snippet whose name this module accepts.
 * @property {string} url The snippet's page.
 */

/**
 * @typedef {({ stale: false } & SnippetPublished) | { stale: true, current: SnippetRead }} SnippetUpdate
 */

/**
 * Check a token is a fine-grained token that can write snippets, and whose it is: read the token
 * (refuse a legacy one), probe `POST /snippets` with an empty body (400 = may write, nothing is
 * created), then read the account. Assumptions A1-A3.
 *
 * @param {{ token: string, fetch?: typeof globalThis.fetch }} options
 * @returns {Promise<SnippetTokenInfo>}
 */
export async function validateSnippetToken({ token, fetch: injected }) {
  const checked = checkToken(token)
  const fetchImpl = fetchOf(injected, 'GitLab snippet storage')

  /** @type {string | null} */
  let expiresAt = null
  const self = await send(fetchImpl, `${GITLAB_API}/personal_access_tokens/self`, { method: 'GET', headers: gitlabHeaders(checked) })
  if (self.ok) {
    const body = await readJson(self, fail)
    if (!isRecord(body) || (body.scopes !== undefined && body.scopes !== null && !Array.isArray(body.scopes))) throw fail('malformed')
    const scopes = Array.isArray(body.scopes) ? body.scopes : []
    if (scopes.some((scope) => LEGACY_SCOPES.includes(scope))) throw fail('legacy-token', { status: self.status })
    expiresAt = typeof body.expires_at === 'string' && DATE_PATTERN.test(body.expires_at) ? body.expires_at : null
  } else if (self.status !== 403) {
    throw failureOf(self)
  }

  const probe = await send(fetchImpl, `${GITLAB_API}/snippets`, {
    method: 'POST',
    headers: gitlabHeaders(checked, { 'Content-Type': 'application/json' }),
    body: '{}',
  })
  if (probe.ok) throw fail('malformed', { status: probe.status })
  if (probe.status !== 400) throw failureOf(probe)

  /** @type {string | null} */
  let username = null
  const user = await send(fetchImpl, `${GITLAB_API}/user`, { method: 'GET', headers: gitlabHeaders(checked) })
  if (user.ok) {
    const body = await readJson(user, fail)
    if (!isRecord(body) || typeof body.username !== 'string' || !USERNAME_PATTERN.test(body.username)) throw fail('malformed')
    username = body.username
  } else if (user.status !== 403) {
    throw failureOf(user)
  }
  return { username, expiresAt, tokenKind: 'fine-grained' }
}

/**
 * Create a snippet. **Private by default**; public only when `public` is exactly `true`. GitLab has
 * no unlisted snippet, and `internal` is not offered on GitLab.com. The title defaults to the
 * project file's name.
 *
 * @param {{ token: string, files: Record<string, string>, title?: string, description?: string,
 *   public?: boolean, fetch?: typeof globalThis.fetch }} options
 * @returns {Promise<SnippetPublished>}
 */
export async function createSnippet({ token, files, title, description, public: isPublic, fetch: injected }) {
  const checked = checkToken(token)
  const entries = checkFiles(files, false)
  const names = entries.map(([name]) => name)
  /** @type {Record<string, unknown>} */
  const body = {
    title: checkTitle(title === undefined ? (names.find(isProjectFileName) ?? names[0]) : title),
    visibility: isPublic === true ? 'public' : 'private',
    files: entries.map(([name, content]) => ({ file_path: name, content })),
  }
  if (description !== undefined) body.description = checkDescription(description)
  const fetchImpl = fetchOf(injected, 'GitLab snippet storage')
  const response = await send(fetchImpl, `${GITLAB_API}/snippets`, {
    method: 'POST',
    headers: gitlabHeaders(checked, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  })
  if (!response.ok) throw failureOf(response)
  return publishedOf(await readJson(response, fail), null)
}

/**
 * Update a snippet in place, **only** over what this device last wrote or read. It re-reads the
 * snippet with the token; when its `updated_at` or project text differs from `base`, nothing is
 * written and the current read comes back (`stale: true`) for the caller to merge onto and retry.
 * Otherwise each file becomes a `files[]` action: `update` when the snippet has it, `create` when
 * it does not, and `delete` for a `null` the snippet has (one it lacks is skipped). No visibility is
 * sent.
 *
 * @param {{ token: string, id: string, files: Record<string, string | null>, base: SnippetBase,
 *   title?: string, description?: string, fetch?: typeof globalThis.fetch }} options
 * @returns {Promise<SnippetUpdate>}
 */
export async function updateSnippet({ token, id, files, base, title, description, fetch: injected }) {
  const checked = checkToken(token)
  const snippetId = checkId(id)
  const entries = checkFiles(files, true)
  const expected = checkBase(base)
  /** @type {Record<string, unknown>} */
  const body = {}
  if (title !== undefined) body.title = checkTitle(title)
  if (description !== undefined) body.description = checkDescription(description)
  const fetchImpl = fetchOf(injected, 'GitLab snippet storage')

  const current = await readSnippet({ id: snippetId, token: checked, fetch: fetchImpl })
  if ((expected.updatedAt !== null && current.updatedAt !== expected.updatedAt) || current.text !== expected.text) {
    return { stale: true, current }
  }

  const existing = new Set(current.fileNames)
  /** @type {Array<Record<string, string>>} */
  const actions = []
  let count = existing.size
  for (const [name, content] of entries) {
    if (content === null) {
      if (!existing.has(name)) continue
      actions.push({ action: 'delete', file_path: name })
      count -= 1
    } else if (existing.has(name)) {
      actions.push({ action: 'update', file_path: name, content })
    } else {
      actions.push({ action: 'create', file_path: name, content })
      count += 1
    }
  }
  if (actions.length === 0 || count < 1) throw fail('invalid', { message: 'There are no files to publish' })
  if (count > MAX_SNIPPET_FILES) throw fail('too-many-files')

  const response = await send(fetchImpl, snippetUrl(snippetId), {
    method: 'PUT',
    headers: gitlabHeaders(checked, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ files: actions, ...body }),
  })
  if (!response.ok) throw failureOf(response)
  return { stale: false, ...publishedOf(await readJson(response, fail), snippetId) }
}

/**
 * Delete a snippet (**Stop sharing**). Resolves on success. A 404 rejects as `not-found`; the
 * caller may treat that as already stopped.
 *
 * @param {{ token: string, id: string, fetch?: typeof globalThis.fetch }} options
 * @returns {Promise<void>}
 */
export async function deleteSnippet({ token, id, fetch: injected }) {
  const checked = checkToken(token)
  const snippetId = checkId(id)
  const fetchImpl = fetchOf(injected, 'GitLab snippet storage')
  const response = await send(fetchImpl, snippetUrl(snippetId), { method: 'DELETE', headers: gitlabHeaders(checked) })
  if (!response.ok) throw failureOf(response)
}

/**
 * Read a snippet's project file. Returns the text unparsed — the caller loads it through **Open…**'s
 * path, so every existing validator applies.
 *
 * - **No `token`**: anonymous, for a public snippet (a private one answers `not-found`).
 * - **With `token`**: the owner's read, sent on both requests in `PRIVATE-TOKEN`.
 *
 * Two requests, both on the API: the snippet's JSON, then the chosen file through
 * `/files/HEAD/<name>/raw`. The file is chosen by the same fixed rule as a gist's; every other file
 * is ignored, never read. The size is capped at `io-016`'s cap on `Content-Length` and again on the
 * bytes.
 *
 * @param {{ id: string, token?: string, fetch?: typeof globalThis.fetch }} options
 * @returns {Promise<SnippetRead>}
 */
export async function readSnippet({ id, token, fetch: injected }) {
  const snippetId = checkId(id)
  const checkedToken = token === undefined ? null : checkToken(token)
  const fetchImpl = fetchOf(injected, 'GitLab snippet storage')
  const response = await send(fetchImpl, snippetUrl(snippetId), { method: 'GET', headers: gitlabHeaders(checkedToken) })
  if (!response.ok) throw failureOf(response, { read: true })
  const body = await readJson(response, fail)
  if (!isRecord(body) || snippetIdOf(body.id) !== snippetId || !Array.isArray(body.files)) throw fail('malformed')

  if (body.files.length === 0) throw fail('empty')
  const fileNames = fileNamesOf(body.files)
  if (fileNames.length === 0) throw fail('no-project-file')
  const fileName = chooseProjectFile(fileNames, fail)

  const raw = await send(fetchImpl, rawFileUrl(snippetId, fileName), { method: 'GET', headers: gitlabHeaders(checkedToken, { Accept: 'text/plain' }) })
  if (!raw.ok) throw failureOf(raw, { read: true })
  if (typeof raw.url === 'string' && raw.url !== '' && !raw.url.startsWith(`${GITLAB_API}/`)) throw fail('untrusted-host')
  const text = decodeUtf8(await cappedBytes(raw, MAX_SNIPPET_PROJECT_BYTES, fail), fail)

  return {
    id: snippetId,
    title: typeof body.title === 'string' ? Array.from(body.title).slice(0, MAX_TITLE_CHARS).join('') : '',
    description: typeof body.description === 'string' ? Array.from(body.description).slice(0, MAX_DESCRIPTION_CHARS).join('') : '',
    visibility: visibilityOf(body.visibility),
    text,
    updatedAt: typeof body.updated_at === 'string' ? body.updated_at : null,
    fileName,
    fileNames,
    url: snippetPageUrl(snippetId),
  }
}
