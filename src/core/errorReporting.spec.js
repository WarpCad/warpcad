// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@sentry/vue', () => ({
  init: vi.fn(),
  captureException: vi.fn(),
  breadcrumbsIntegration: vi.fn((options) => ({ name: 'Breadcrumbs', options })),
  metrics: { distribution: vi.fn(), count: vi.fn() },
}))

import * as Sentry from '@sentry/vue'
import { UserFacingError } from './userError.js'
import { MAX_BUFFERED, errorReportingReady, initErrorReporting, scrubBreadcrumb, scrubEvent, scrubMetric, sendLoadMetrics } from './errorReporting.js'

// Shapes only, never a real credential.
const ANTHROPIC_KEY = 'sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAA'
const GITHUB_TOKEN = 'ghp_' + 'B'.repeat(36)

beforeEach(() => {
  vi.mocked(Sentry.init).mockClear()
  vi.mocked(Sentry.captureException).mockClear()
})

const DSN_ENV = { VITE_SENTRY_DSN: 'https://abc@o1.ingest.us.sentry.io/2' }

describe('initErrorReporting', () => {
  it('does not load or call Sentry without a DSN, and installs nothing', async () => {
    const target = new EventTarget()
    const add = vi.spyOn(target, 'addEventListener')
    const app = { config: /** @type {any} */ ({}) }
    expect(initErrorReporting({ app, env: {}, target })).toBe(false)
    expect(initErrorReporting({ app, env: { VITE_SENTRY_DSN: '' }, target })).toBe(false)
    expect(initErrorReporting({ app, env: { VITE_SENTRY_DSN: '   ' }, target })).toBe(false)
    expect(await errorReportingReady()).toBe(false)
    expect(Sentry.init).not.toHaveBeenCalled()
    expect(add).not.toHaveBeenCalled()
    expect(app.config.errorHandler).toBeUndefined()
  })

  it('initialises with privacy settings stated explicitly when a DSN is set (after the SDK import resolves)', async () => {
    const app = {}
    const env = { ...DSN_ENV, VITE_SENTRY_RELEASE: 'deadbeef', MODE: 'production' }
    expect(initErrorReporting({ app, env, target: new EventTarget() })).toBe(true)
    expect(Sentry.init).not.toHaveBeenCalled() // the SDK is fetched after boot, not during it
    expect(await errorReportingReady()).toBe(true)
    expect(Sentry.init).toHaveBeenCalledTimes(1)
    const options = /** @type {any} */ (vi.mocked(Sentry.init).mock.calls[0][0])
    expect(options.dsn).toBe(env.VITE_SENTRY_DSN)
    expect(options.app).toBe(app)
    expect(options.release).toBe('deadbeef')
    expect(options.environment).toBe('production')
    expect(options.sendDefaultPii).toBeUndefined() // gone in Sentry 11; dataCollection replaces it
    expect(options.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false })
    expect(options.attachProps).toBe(false)
    expect(options.tracesSampleRate).toBe(0)
    expect(options.replaysSessionSampleRate).toBe(0)
    expect(options.replaysOnErrorSampleRate).toBe(0)
    expect(options.beforeSend).toBe(scrubEvent)
    expect(options.beforeBreadcrumb).toBe(scrubBreadcrumb)
  })

  it('removes tracing, replay and feedback integrations and replaces breadcrumbs with a narrow set', async () => {
    initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })
    await errorReportingReady()
    const { integrations } = /** @type {any} */ (vi.mocked(Sentry.init).mock.calls[0][0])
    const defaults = ['Breadcrumbs', 'Console', 'BrowserTracing', 'Replay', 'ReplayCanvas', 'Feedback', 'GlobalHandlers', 'Vue'].map((/** @type {string} */ name) => ({ name }))
    const names = integrations(defaults).map((/** @type {{ name: string }} */ integration) => integration.name)
    expect(names).toEqual(expect.arrayContaining(['GlobalHandlers', 'Vue', 'Breadcrumbs']))
    for (const gone of ['Console', 'BrowserTracing', 'Replay', 'ReplayCanvas', 'Feedback']) expect(names).not.toContain(gone)
    expect(names.filter((/** @type {string} */ name) => name === 'Breadcrumbs')).toHaveLength(1)
    expect(Sentry.breadcrumbsIntegration).toHaveBeenLastCalledWith(
      expect.objectContaining({ dom: false, history: false }),
    )
  })

  it('never throws if the SDK does', async () => {
    vi.mocked(Sentry.init).mockImplementationOnce(() => {
      throw new Error('sdk exploded')
    })
    expect(() => initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })).not.toThrow()
    expect(await errorReportingReady()).toBe(false)
  })

  it('captures an error raised before the SDK landed exactly once after init, and stops listening', async () => {
    const target = new EventTarget()
    const previous = vi.fn()
    const app = { config: { errorHandler: previous } }
    initErrorReporting({ app, env: DSN_ENV, target })
    const early = new Error('before the sdk')
    const reason = new Error('rejected early')
    const vueError = new Error('in a component')
    target.dispatchEvent(Object.assign(new Event('error'), { error: early }))
    target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))
    app.config.errorHandler(vueError, null, 'render')
    expect(previous).toHaveBeenCalledWith(vueError, null, 'render') // the previous handler still runs
    expect(Sentry.captureException).not.toHaveBeenCalled()
    await errorReportingReady()
    expect(vi.mocked(Sentry.captureException).mock.calls.map((c) => c[0])).toEqual([early, reason, vueError])
    // After init the buffer is spent: nothing is captured twice by our own listeners.
    target.dispatchEvent(Object.assign(new Event('error'), { error: early }))
    app.config.errorHandler(vueError, null, 'render')
    expect(Sentry.captureException).toHaveBeenCalledTimes(3)
    expect(previous).toHaveBeenCalledTimes(2)
  })

  it('keeps at most MAX_BUFFERED early errors, newest last', async () => {
    const target = new EventTarget()
    initErrorReporting({ app: {}, env: DSN_ENV, target })
    for (let i = 0; i < MAX_BUFFERED + 5; i += 1) target.dispatchEvent(Object.assign(new Event('error'), { error: i }))
    await errorReportingReady()
    const kept = vi.mocked(Sentry.captureException).mock.calls.map((c) => c[0])
    expect(kept).toHaveLength(MAX_BUFFERED)
    expect(kept.at(-1)).toBe(MAX_BUFFERED + 4)
  })

  it('hands buffered errors to Sentry, whose beforeSend is the scrubber that drops a key-bearing event', async () => {
    initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })
    await errorReportingReady()
    const { beforeSend } = /** @type {any} */ (vi.mocked(Sentry.init).mock.calls[0][0])
    expect(beforeSend({ message: `failed with ${ANTHROPIC_KEY}` })).toBeNull()
  })
})

describe('initErrorReporting start scheduling (TODO/perf-006)', () => {
  it('does not import or init Sentry until the first-frame callback runs, and still reports a boot error once it does', async () => {
    const target = new EventTarget()
    /** @type {(() => void) | undefined} */
    let firstFrame
    const schedule = vi.fn((/** @type {() => void} */ run) => {
      firstFrame = run
    })
    expect(initErrorReporting({ app: {}, env: DSN_ENV, target, schedule })).toBe(true)
    expect(schedule).toHaveBeenCalledTimes(1)
    const bootError = new Error('thrown while booting')
    target.dispatchEvent(Object.assign(new Event('error'), { error: bootError }))
    await Promise.resolve()
    await Promise.resolve()
    expect(Sentry.init).not.toHaveBeenCalled()
    expect(Sentry.captureException).not.toHaveBeenCalled()
    firstFrame?.()
    expect(await errorReportingReady()).toBe(true)
    expect(Sentry.init).toHaveBeenCalledTimes(1)
    expect(vi.mocked(Sentry.captureException).mock.calls.map((c) => c[0])).toEqual([bootError])
  })

  it('keeps buffering errors raised after the first frame but before the SDK lands', async () => {
    const target = new EventTarget()
    /** @type {(() => void) | undefined} */
    let firstFrame
    initErrorReporting({ app: {}, env: DSN_ENV, target, schedule: (run) => (firstFrame = run) })
    firstFrame?.()
    const late = new Error('after first frame')
    target.dispatchEvent(Object.assign(new Event('error'), { error: late }))
    await errorReportingReady()
    expect(vi.mocked(Sentry.captureException).mock.calls.map((c) => c[0])).toEqual([late])
  })

  it('does not schedule anything without a DSN', () => {
    const schedule = vi.fn()
    initErrorReporting({ app: {}, env: {}, target: new EventTarget(), schedule })
    expect(schedule).not.toHaveBeenCalled()
  })
})

/** Whether the scrubber drops an event whose message is `text`: it holds a stored-key shape. */
const dropsAsSecret = (/** @type {string} */ text) => scrubEvent({ message: text }) === null

describe('stored key shapes', () => {
  it('drops an event that holds one', () => {
    expect(dropsAsSecret(`error with ${ANTHROPIC_KEY} inside`)).toBe(true)
    expect(dropsAsSecret(GITHUB_TOKEN)).toBe(true)
    expect(dropsAsSecret('github_pat_' + 'C'.repeat(30))).toBe(true)
  })

  it('does not drop ordinary text', () => {
    expect(dropsAsSecret('TypeError: x is undefined')).toBe(false)
    expect(dropsAsSecret('sk-ant-')).toBe(false)
    expect(dropsAsSecret('')).toBe(false)
  })
})

describe('scrubEvent', () => {
  it('passes an empty event through unharmed', () => {
    expect(scrubEvent({})).toEqual({})
  })

  it('returns null for a missing event', () => {
    expect(scrubEvent(null)).toBeNull()
    expect(scrubEvent(undefined)).toBeNull()
  })

  it('keeps an event with no breadcrumbs and no request', () => {
    const event = { message: 'boom', exception: { values: [{ type: 'Error', value: 'boom' }] } }
    expect(scrubEvent(event)).toEqual(event)
  })

  it('removes request.data, cookies, extra and secret-bearing headers', () => {
    const event = {
      message: 'boom',
      extra: { document: 'secret geometry' },
      request: {
        url: 'https://app.warpcad.com/',
        data: '{"messages":[]}',
        cookies: { a: 'b' },
        headers: { 'x-api-key': 'whatever', Authorization: 'Bearer x', Cookie: 'c=d', 'User-Agent': 'UA' },
      },
    }
    const out = /** @type {any} */ (scrubEvent(event))
    expect(out.extra).toBeUndefined()
    expect(out.request.data).toBeUndefined()
    expect(out.request.cookies).toBeUndefined()
    expect(out.request.headers).toEqual({ 'User-Agent': 'UA' })
    expect(out.request.url).toBe('https://app.warpcad.com/')
  })

  it('keeps the event but strips the fragment from request.url and the referrer', () => {
    const out = /** @type {any} */ (scrubEvent({
      message: 'boom',
      request: { url: 'https://app.warpcad.com/#/help/getting-started', headers: { Referer: 'https://app.warpcad.com/#/gist/abc123' } },
    }))
    expect(out).not.toBeNull()
    expect(out.request.url).toBe('https://app.warpcad.com/')
    expect(out.request.headers.Referer).toBe('https://app.warpcad.com/')
  })

  it('drops an event that contains a key anywhere', () => {
    expect(scrubEvent({ message: `failed with ${ANTHROPIC_KEY}` })).toBeNull()
    expect(scrubEvent({ exception: { values: [{ value: `bad ${GITHUB_TOKEN}` }] } })).toBeNull()
    expect(scrubEvent({ contexts: { deep: { er: { still: [ANTHROPIC_KEY] } } } })).toBeNull()
  })

  it('drops an event with a key-shaped string split across two fields', () => {
    expect(scrubEvent({ message: 'sk-ant-', transaction: 'api03-AAAAAAAAAAAAAAAA' })).toBeNull()
    expect(scrubEvent({ exception: { values: [{ type: 'ghp_', value: 'B'.repeat(36) }] } })).toBeNull()
  })

  it('never lets a share link, which is a whole project, through in a URL, breadcrumb or message', () => {
    const link = 'https://app.warpcad.com/#/share/v1/pVNNb9swDP0rBM8CBLRDDx0KFFgPG3YYsGMhULSskNEHDEmOA6P_vRSdNEm7ARuWg2lL5CN55OODS3rl'
    const out = /** @type {any} */ (scrubEvent({ message: 'boom', request: { url: link, headers: { Referer: link } } }))
    expect(out.request.url).toBe('https://app.warpcad.com/')
    expect(out.request.headers.Referer).toBe('https://app.warpcad.com/')
    expect(scrubEvent({ message: `failed to open ${link}` })).toBeNull()
    expect(scrubEvent({ message: 'route #/share/v1/pVNNb9swDP0 failed' })).toBeNull()
    expect(scrubBreadcrumb({ category: 'navigation', data: { to: link } })).toBeNull()
  })

  it('never lets a gist link through: the id is a bearer capability for a secret gist (TODO/io-017)', () => {
    const id = '0123456789abcdef0123456789abcdef'
    const link = `https://app.warpcad.com/#/gist/${id}`
    const out = /** @type {any} */ (scrubEvent({ message: 'boom', request: { url: link, headers: { Referer: link } } }))
    expect(out.request.url).toBe('https://app.warpcad.com/')
    expect(out.request.headers.Referer).toBe('https://app.warpcad.com/')
    expect(JSON.stringify(out)).not.toContain(id)
    expect(scrubEvent({ message: `failed to open ${link}` })).toBeNull()
    expect(scrubEvent({ message: `route #/gist/${id} failed` })).toBeNull()
    expect(scrubBreadcrumb({ category: 'navigation', data: { from: '/', to: `/#/gist/${id}` } })).toBeNull()
    expect(scrubBreadcrumb({ category: 'navigation', data: { to: link } })).toBeNull()
  })

  it('drops a fetch breadcrumb or event naming a gist by id on the API or the raw host (TODO/io-017)', () => {
    const id = '0123456789abcdef0123456789abcdef'
    for (const url of [
      `https://api.github.com/gists/${id}`,
      `https://api.github.com/gists/${id.slice(0, 20)}`,
      `https://gist.githubusercontent.com/octo/${id}/raw/abc/phone.ndjson`,
      `https://gist.github.com/${id}`,
      `https://gist.github.com/octo/${id}`,
    ]) {
      expect(scrubBreadcrumb({ category: 'fetch', data: { url, method: 'GET', status_code: 200 } })).toBeNull()
      expect(scrubEvent({ message: 'boom', breadcrumbs: [{ category: 'fetch', data: { url } }] })).toEqual({ message: 'boom', breadcrumbs: [] })
      expect(scrubEvent({ message: `GET ${url} failed` })).toBeNull()
    }
    // Creating a gist names no id yet; the breadcrumb is harmless and kept.
    expect(scrubBreadcrumb({ category: 'fetch', data: { url: 'https://api.github.com/gists', method: 'POST', status_code: 201 } })).not.toBeNull()
  })

  it('drops an event with a URL fragment outside request.url', () => {
    expect(scrubEvent({ message: 'at https://app.warpcad.com/#/gist/abc123 failed' })).toBeNull()
    expect(scrubEvent({ message: 'route #/gist/abc123 failed' })).toBeNull()
  })

  it('filters breadcrumbs: drops secret or fragment ones, strips bodies, keeps the rest', () => {
    const out = /** @type {any} */ (scrubEvent({
      message: 'boom',
      breadcrumbs: [
        { category: 'fetch', data: { url: 'https://api.anthropic.com/v1/messages', method: 'POST', status_code: 200, request_body: '{"x":1}', headers: { 'x-api-key': 'k' } } },
        { category: 'navigation', data: { from: '/#/gist/abc', to: '/#/gist/def' } },
        { category: 'console', message: `key ${ANTHROPIC_KEY}` },
        { category: 'ui.click', message: 'button.primary' },
      ],
    }))
    expect(out.breadcrumbs.map((/** @type {{ category: string }} */ crumb) => crumb.category)).toEqual(['fetch', 'ui.click'])
    expect(out.breadcrumbs[0].data).toEqual({ url: 'https://api.anthropic.com/…', method: 'POST', status_code: 200 })
  })

  it('tolerates an event that is empty after scrubbing, circular data and non-object breadcrumbs', () => {
    /** @type {Record<string, any>} */
    const circular = { a: 1 }
    circular.self = circular
    expect(() => scrubEvent({ contexts: { circular }, breadcrumbs: [null, 'x', {}] })).not.toThrow()
  })

  it('does not mutate its input', () => {
    const event = { extra: { a: 1 }, request: { data: 'x', url: 'https://a.test/#/h' } }
    scrubEvent(event)
    expect(event.extra).toEqual({ a: 1 })
    expect(event.request.data).toBe('x')
    expect(event.request.url).toBe('https://a.test/#/h')
  })
})

describe('scrubBreadcrumb', () => {
  it('drops a breadcrumb carrying a key or a fragment', () => {
    expect(scrubBreadcrumb({ message: ANTHROPIC_KEY })).toBeNull()
    expect(scrubBreadcrumb({ category: 'navigation', data: { to: 'https://x.test/#/gist/abc' } })).toBeNull()
  })

  it('removes request/response bodies and secret headers from network breadcrumbs', () => {
    const out = /** @type {any} */ (scrubBreadcrumb({ category: 'xhr', data: { url: 'https://api.github.com/gists', body: 'b', request_body: 'r', response_body: 's', headers: { a: 'b' }, status_code: 201 } }))
    expect(out.data).toEqual({ url: 'https://api.github.com/…', status_code: 201 })
  })

  it('passes an empty or data-less breadcrumb through', () => {
    expect(scrubBreadcrumb({})).toEqual({})
    expect(scrubBreadcrumb({ message: 'ok' })).toEqual({ message: 'ok' })
    expect(scrubBreadcrumb(null)).toBeNull()
  })
})

describe('scrubEvent: document text in exception messages (core-082)', () => {
  /** @param {string} type @param {string} value */
  const eventWith = (type, value) => ({ exception: { values: [{ type, value, stacktrace: { frames: [{ filename: 'app.js' }] } }] } })

  it('reports the code, not the message, for a UserFacingError', () => {
    const error = new UserFacingError('document.deleteBodies/already-deleted', 'document.deleteBodies: "Secret Lid" has already been deleted')
    const out = scrubEvent(eventWith(error.name, error.message), { originalException: error })
    expect(out?.exception.values[0].value).toBe('document.deleteBodies/already-deleted')
    expect(JSON.stringify(out)).not.toContain('Secret Lid')
    expect(out?.exception.values[0].stacktrace.frames).toHaveLength(1)
  })

  it('replaces a double-quoted span in a plain Error message with an ellipsis', () => {
    const out = scrubEvent(eventWith('Error', 'readZip: CRC mismatch for "secret.model"'))
    expect(out?.exception.values[0].value).toBe('readZip: CRC mismatch for "…"')
  })

  it('leaves a message with no quoted text unchanged', () => {
    const out = scrubEvent(eventWith('TypeError', "Cannot read properties of undefined (reading 'x')"))
    expect(out?.exception.values[0].value).toBe("Cannot read properties of undefined (reading 'x')")
  })

  it('also scrubs a top-level message', () => {
    expect(scrubEvent({ message: 'no part named "Hinge"' })?.message).toBe('no part named "…"')
  })

  it('does not mutate its input', () => {
    const event = eventWith('Error', 'x "y"')
    scrubEvent(event)
    expect(event.exception.values[0].value).toBe('x "y"')
  })
})

describe('scrubBreadcrumb: every URL is reduced to its origin (TODO/core-122)', () => {
  /** @param {string} url */
  const urlOf = (url) => /** @type {any} */ (scrubBreadcrumb({ category: 'fetch', data: { url, method: 'GET', status_code: 200 } }))?.data.url

  it('keeps only the origin of the GitLab snippet and GitHub contents URLs the storage clients build', () => {
    expect(urlOf('https://gitlab.com/api/v4/snippets/4901234/files/HEAD/acme-secret-hinge.warpcad/raw')).toBe('https://gitlab.com/…')
    expect(urlOf('https://api.github.com/repos/acme/private-cad/contents/parts/secret-hinge.warpcad')).toBe('https://api.github.com/…')
  })

  it('reduces a URL of a backend nobody has written yet, so it is safe by default', () => {
    expect(urlOf('https://git.example.org/api/projects/secret-hinge/files?private_token=abc')).toBe('https://git.example.org/…')
  })

  it('drops the query string, credentials in the authority and the port path', () => {
    expect(urlOf('https://user:pw@api.github.com:8443/user?access_token=x')).toBe('https://api.github.com:8443/…')
  })

  it('reduces a relative URL and leaves a non-URL string alone', () => {
    expect(urlOf('/assets/secret-hinge.warpcad')).toBe('/…')
    expect(urlOf('')).toBe('')
    expect(urlOf('not a url')).toBe('not a url')
  })

  it('reduces a URL named in the message or in any other string field, in any scheme', () => {
    const out = /** @type {any} */ (scrubBreadcrumb({ category: 'x', message: 'GET https://gitlab.com/api/v4/snippets/1/raw failed', data: { note: ['file:///Users/jane/x.warpcad'] } }))
    expect(JSON.stringify(out)).not.toMatch(/snippets|Users|jane|x\.warpcad/)
    expect(out.message).toBe('GET https://gitlab.com/… failed')
  })

  it('handles unicode names and a URL that will not parse', () => {
    expect(urlOf('https://gitlab.com/api/v4/snippets/1/files/HEAD/%E3%82%B9%E3%83%89.warpcad/raw')).toBe('https://gitlab.com/…')
    expect(urlOf('http://[bad/secret-hinge')).not.toContain('secret-hinge')
  })

  it('does not mutate its input', () => {
    const crumb = { category: 'fetch', data: { url: 'https://gitlab.com/api/v4/snippets/1' } }
    scrubBreadcrumb(crumb)
    expect(crumb.data.url).toBe('https://gitlab.com/api/v4/snippets/1')
  })
})

describe('credentials GitLab adds (TODO/core-122)', () => {
  const GITLAB_TOKEN = 'glpat-' + 'C'.repeat(20)

  it('recognises a GitLab personal access token shape, with the dash and underscore it may hold', () => {
    expect(dropsAsSecret(GITLAB_TOKEN)).toBe(true)
    expect(dropsAsSecret('glpat-ab_cd-' + 'D'.repeat(10))).toBe(true)
    expect(dropsAsSecret('glpat-short')).toBe(false)
    expect(scrubEvent({ message: `token ${GITLAB_TOKEN} rejected` })).toBeNull()
    expect(scrubBreadcrumb({ category: 'x', message: GITLAB_TOKEN })).toBeNull()
  })

  it('removes the PRIVATE-TOKEN header however it is cased', () => {
    const out = /** @type {any} */ (scrubEvent({ request: { headers: { 'PRIVATE-TOKEN': 'abc', 'Private-Token': 'abc', Accept: 'application/json' } } }))
    expect(out.request.headers).toEqual({ Accept: 'application/json' })
  })
})

describe('scrubEvent: absolute paths and project file names in exception text (TODO/core-122)', () => {
  /** @param {string} value */
  const valueOf = (value) => scrubEvent({ exception: { values: [{ type: 'Error', value }] } })?.exception.values[0].value

  it.each([
    ['could not read /Users/jane/Documents/WarpCad/x.warpcad', 'jane'],
    ['ENOENT: no such file /home/jane/parts/hinge', 'jane'],
    ['open (~/Documents/hinge) failed', 'hinge'],
    ['EACCES C:\\Users\\jane\\Documents\\hinge.txt', 'jane'],
    ['bad share \\\\fileserver\\cad\\hinge', 'fileserver'],
    ['could not read secret-hinge.warpcad', 'secret-hinge'],
    ['skipped backup.NDJSON twice', 'backup'],
    ['could not read /Users/日本語/部品.warpcad', '部品'],
  ])('redacts the path or name in %j', (text, secret) => {
    const out = valueOf(text)
    expect(out).not.toContain(secret)
    expect(out).toMatch(/<path>|<file>/)
  })

  it('also scrubs a top-level message', () => {
    expect(scrubEvent({ message: 'no file /Users/jane/x.warpcad' })?.message).not.toContain('jane')
  })

  it('leaves a URL, a fraction, a version and an ordinary message unchanged', () => {
    for (const text of ['GET https://app.warpcad.com/assets/index.js failed', 'ratio 1/2 of a/b', 'v1.2.3 of kernel', '', "Cannot read properties of undefined (reading 'x')"]) {
      expect(valueOf(text)).toBe(text)
    }
  })

  it('does not touch a UserFacingError code, which has no path in it', () => {
    const error = new UserFacingError('files/is-not-a-file-name-warpcad-can-save-under', '"/Users/jane/x" is bad')
    expect(valueOf(error.message)).not.toContain('jane')
    const out = scrubEvent({ exception: { values: [{ type: 'UserFacingError', value: error.message }] } }, { originalException: error })
    expect(out?.exception.values[0].value).toBe(error.code)
  })
})

describe('guard: no plain Error interpolates document text (core-082)', () => {
  it('every throw that interpolates a name, label, title or path is a UserFacingError or allow-listed', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const root = join(process.cwd(), 'src')
    /** @type {string[]} */
    const files = []
    /** @param {string} dir */
    const walk = (dir) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry)
        if (statSync(full).isDirectory()) walk(full)
        else if (/\.(js|vue)$/.test(entry) && !/\.(spec|e2e)\.js$/.test(entry)) files.push(full)
      }
    }
    walk(root)
    const pattern = /new (?:Error|RangeError|TypeError)\(`[^`]*\$\{[^}]*(?:name|Name|label|title|path)/
    // Messages that interpolate a parameter label, an operation name or a fixed identifier, never document text.
    const allowed = [
      /\$\{label\} must be/, /\$\{op\}: \$\{label\}/, /\$\{OP\}: \$\{label\}/, /transform: \$\{label\}/,
      /\$\{named\}/, /\$\{op\}: leadMm and \$\{name\}/, /\$\{op\}: give one name per operand/,
      /__e2eImport: no module at/, /piScenes:/, /`name must be text/,
    ]
    /** @type {string[]} */
    const offenders = []
    for (const file of files) {
      readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
        if (pattern.test(line) && !allowed.some((re) => re.test(line))) offenders.push(`${file.slice(root.length + 1)}:${index + 1}`)
      })
    }
    expect(offenders).toEqual([])
  })
})

describe('sendLoadMetrics (TODO/perf-007)', () => {
  const ENV = { ...DSN_ENV, PROD: true }
  const ATTRIBUTES = { visit: 'first', nav: 'navigate', form: 'phone', installed: 'no', network: '4g', browser: 'webkit' }
  const report = () => Promise.resolve({ stages: [{ name: 'load.frame', value: 812 }], noFrame: false, attributes: ATTRIBUTES })
  /** @param {Record<string, any>} [over] */
  const visitor = (over = {}) => ({
    location: { protocol: 'https:', hostname: 'app.warpcad.com' },
    navigator: { webdriver: false, doNotTrack: null, globalPrivacyControl: false },
    ...over,
  })

  beforeEach(() => {
    vi.mocked(Sentry.metrics.distribution).mockClear()
    vi.mocked(Sentry.metrics.count).mockClear()
  })

  /** Starts reporting, then offers the load report. @param {Record<string, any>} [options] */
  const send = async (options = {}) => {
    initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })
    return sendLoadMetrics(report(), { env: ENV, win: visitor(), native: false, ...options })
  }

  it('sends each stage as a millisecond distribution with the load attributes', async () => {
    expect(await send()).toBe(true)
    expect(Sentry.metrics.distribution).toHaveBeenCalledExactlyOnceWith('load.frame', 812, { unit: 'millisecond', attributes: ATTRIBUTES })
    expect(Sentry.metrics.count).not.toHaveBeenCalled()
  })

  it('counts a load that drew no frame', async () => {
    initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })
    await sendLoadMetrics(Promise.resolve({ stages: [], noFrame: true, attributes: ATTRIBUTES }), { env: ENV, win: visitor(), native: false })
    expect(Sentry.metrics.count).toHaveBeenCalledExactlyOnceWith('load.no_frame', 1, { attributes: ATTRIBUTES })
  })

  it.each([
    ['no DSN', { env: { PROD: true } }],
    ['a development build', { env: { ...DSN_ENV, PROD: false } }],
    ['plain http', { win: visitor({ location: { protocol: 'http:', hostname: 'app.warpcad.com' } }) }],
    ['this machine', { win: visitor({ location: { protocol: 'https:', hostname: 'localhost' } }) }],
    ['an automated browser', { win: visitor({ navigator: { webdriver: true } }) }],
    ['Do Not Track', { win: visitor({ navigator: { doNotTrack: '1' } }) }],
    ['Global Privacy Control', { win: visitor({ navigator: { globalPrivacyControl: true } }) }],
    ['the native shell', { native: true }],
  ])('sends nothing with %s', async (_name, options) => {
    expect(await send(options)).toBe(false)
    expect(Sentry.metrics.distribution).not.toHaveBeenCalled()
    expect(Sentry.metrics.count).not.toHaveBeenCalled()
  })

  it('sends nothing for a spoiled load, and never rejects', async () => {
    initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })
    expect(await sendLoadMetrics(Promise.resolve(null), { env: ENV, win: visitor(), native: false })).toBe(false)
    expect(await sendLoadMetrics(Promise.reject(new Error('recorder broke')), { env: ENV, win: visitor(), native: false })).toBe(false)
    expect(Sentry.metrics.distribution).not.toHaveBeenCalled()
  })

  it('passes beforeSendMetric to Sentry.init', async () => {
    initErrorReporting({ app: {}, env: DSN_ENV, target: new EventTarget() })
    await errorReportingReady()
    expect(/** @type {any} */ (vi.mocked(Sentry.init).mock.calls[0][0]).beforeSendMetric).toBe(scrubMetric)
  })
})

describe('scrubMetric (TODO/perf-007)', () => {
  const sdk = { 'sentry.release': 'abc', 'sentry.environment': 'production', 'sentry.sdk.name': 'sentry.javascript.vue', 'sentry.sdk.version': '11.11.0' }

  it('drops a metric the table does not name', () => {
    expect(scrubMetric({ name: 'project.bodies', value: 3, attributes: {} })).toBeNull()
    expect(scrubMetric(null)).toBeNull()
  })

  it('keeps the listed attributes and the SDK ones, and removes every other', () => {
    const metric = { name: 'load.frame', value: 5, attributes: { ...sdk, visit: 'repeat', form: 'tablet', 'user.id': 'u1', project: 'Bracket', network: 'Bob’s wifi' } }
    expect(scrubMetric(metric)?.attributes).toEqual({ ...sdk, visit: 'repeat', form: 'tablet' })
    expect(metric.attributes.project).toBe('Bracket') // the input is not mutated
  })
})

describe('guard: shared Sentry attributes bypass beforeSendMetric (TODO/perf-007)', () => {
  it('no source file calls setAttribute or setAttributes on Sentry', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const offenders = readdirSync(new URL('../', import.meta.url), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(js|vue)$/.test(file) && !file.endsWith('.spec.js'))
      .filter((file) => {
        const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
        if (!source.includes('@sentry/')) return false
        return /(?:Sentry|sdk|getCurrentScope\(\)|getGlobalScope\(\)|getIsolationScope\(\)|scope)\s*\??\.\s*setAttributes?\s*\(/.test(source)
      })
    expect(offenders).toEqual([])
  })
})
