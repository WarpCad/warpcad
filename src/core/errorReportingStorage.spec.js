// SPDX-License-Identifier: AGPL-3.0-or-later
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { scrubBreadcrumb, scrubEvent } from './errorReporting.js'
import { GIST_RAW_HOST, createGist, deleteGist, readGist, updateGist, validateGistToken } from '../storage/gistBackend.js'
import { GITLAB_API, createSnippet, deleteSnippet, readSnippet, updateSnippet, validateSnippetToken } from '../storage/gitlabSnippetBackend.js'
import { createHostedClient, GITHUB_API_ORIGIN } from '../storage/hostedBackend.js'

// Names a user must never see leave the device. Every URL below is scrubbed and none may survive.
const SECRETS = ['4901234', 'secret-hinge', 'private-cad', 'acme', 'abcdef0123456789abcdef0123456789']
const TOKEN = 'ghp_' + 'A'.repeat(36)
const GITLAB_TOKEN = 'glpat-' + 'A'.repeat(20)

/** @type {string[]} */
const requested = []
/** A fetch that records the URL and answers 500, so each call stops after its first request. */
const recording = /** @type {any} */ (async (/** @type {string} */ url) => {
  requested.push(String(url))
  return new Response('{}', { status: 500 })
})

/** Runs `run`, swallowing the failure the 500 produces. @param {() => Promise<unknown>} run */
const attempt = async (run) => {
  try {
    await run()
  } catch {
    // The failure is expected; only the recorded request matters.
  }
}

/** @param {string} url @returns {void} */
function expectNoName(url) {
  const crumb = scrubBreadcrumb({ category: 'fetch', type: 'http', data: { url, method: 'GET', status_code: 200 } })
  const event = scrubEvent({ message: 'boom', breadcrumbs: [{ category: 'fetch', data: { url } }] })
  for (const secret of SECRETS) {
    expect(JSON.stringify(crumb), `${url} keeps ${secret} in a breadcrumb`).not.toContain(secret)
    expect(JSON.stringify(event), `${url} keeps ${secret} in an event`).not.toContain(secret)
  }
}

describe('every storage client\'s URLs leave only an origin (TODO/core-122)', () => {
  it('the real GitHub contents and repository URLs the hosted client requests', async () => {
    requested.length = 0
    const client = createHostedClient({ fetch: recording })
    const connection = { token: TOKEN, owner: 'acme', repo: 'private-cad', path: 'parts/secret-hinge.warpcad' }
    await attempt(() => client.read(connection))
    await attempt(() => client.write(connection, { text: '{}', sha: null, message: 'm' }))
    expect(requested.length).toBeGreaterThan(0)
    expect(requested.some((url) => url.includes('/repos/acme/private-cad/contents/parts/secret-hinge.warpcad'))).toBe(true)
    for (const url of requested) expectNoName(url)
  })

  it('the real gist API URLs, and the raw host', async () => {
    requested.length = 0
    const id = 'abcdef0123456789abcdef0123456789'
    await attempt(() => validateGistToken({ token: TOKEN, fetch: recording }))
    await attempt(() => createGist({ token: TOKEN, files: { 'secret-hinge.warpcad': '{}' }, description: 'd', fetch: recording }))
    await attempt(() => updateGist({ token: TOKEN, id, files: { 'secret-hinge.warpcad': '{}' }, description: 'd', fetch: recording }))
    await attempt(() => deleteGist({ token: TOKEN, id, fetch: recording }))
    await attempt(() => readGist({ id, token: TOKEN, fetch: recording }))
    expect(requested.length).toBeGreaterThan(0)
    for (const url of [...requested, `https://${GIST_RAW_HOST}/acme/${id}/raw/abc/secret-hinge.warpcad`, `https://gist.github.com/acme/${id}`]) expectNoName(url)
  })

  it('the real GitLab snippet API URLs, and the raw file URL', async () => {
    requested.length = 0
    await attempt(() => validateSnippetToken({ token: GITLAB_TOKEN, fetch: recording }))
    await attempt(() => createSnippet({ token: GITLAB_TOKEN, files: { 'acme-secret-hinge.warpcad': '{}' }, title: 't', description: 'd', fetch: recording }))
    await attempt(() => updateSnippet({ token: GITLAB_TOKEN, id: '4901234', files: { 'acme-secret-hinge.warpcad': '{}' }, base: /** @type {any} */ ({}), title: 't', description: 'd', fetch: recording }))
    await attempt(() => deleteSnippet({ token: GITLAB_TOKEN, id: '4901234', fetch: recording }))
    await attempt(() => readSnippet({ id: '4901234', token: GITLAB_TOKEN, fetch: recording }))
    expect(requested.some((url) => url.startsWith(`${GITLAB_API}/snippets/4901234`))).toBe(true)
    // `rawFileUrl()` is private to the module and reached only after a valid snippet answer; its shape is fixed here.
    for (const url of [...requested, `${GITLAB_API}/snippets/4901234/files/HEAD/acme-secret-hinge.warpcad/raw`, 'https://gitlab.com/-/snippets/4901234']) expectNoName(url)
  })

  it('a real URL of the reduced kind keeps its origin so a failing host can still be told apart', () => {
    for (const url of [`${GITLAB_API}/snippets/4901234`, `${GITHUB_API_ORIGIN}/repos/acme/private-cad/contents/x`]) {
      const crumb = /** @type {any} */ (scrubBreadcrumb({ category: 'fetch', data: { url } }))
      expect(crumb.data.url).toBe(`${new URL(url).origin}/…`)
    }
  })
})

describe('guard: a new storage backend cannot be left out of the scrubber check (TODO/core-122)', () => {
  // The hosts this spec exercises above. A host written into src/storage/ that is not here fails the guard:
  // add its client's URL builders to the cases above, then list it.
  const COVERED_HOSTS = new Set(['api.github.com', 'gist.github.com', 'gist.githubusercontent.com', 'gitlab.com'])
  const COVERED_FILES = new Set(['gistBackend.js', 'gitlabSnippetBackend.js', 'hostedBackend.js', 'snippetCommon.js'])

  /** Non-spec source files of `src/storage/` that name a network host or call `fetch`. */
  const networkFiles = () => {
    const dir = join(process.cwd(), 'src', 'storage')
    return readdirSync(dir)
      .filter((name) => name.endsWith('.js') && !/\.(spec|e2e)\.js$/.test(name))
      .map((name) => ({ name, code: readFileSync(join(dir, name), 'utf8').split('\n').filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line)).join('\n') }))
      .filter(({ code }) => /https?:\/\/[a-z]|\bfetch(?:Impl)?\(/.test(code))
  }

  it('every storage file that reaches a network is one this spec drives', () => {
    const unlisted = networkFiles().map(({ name }) => name).filter((name) => !COVERED_FILES.has(name))
    expect(unlisted, 'a storage file reaches the network but is not covered by errorReportingStorage.spec.js').toEqual([])
  })

  it('every host a storage file names is one this spec drives', () => {
    const hosts = new Set()
    for (const { code } of networkFiles()) for (const match of code.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(match[1].toLowerCase())
    const unlisted = [...hosts].filter((host) => !COVERED_HOSTS.has(host))
    expect(unlisted).toEqual([])
  })
})
