// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one place the Sentry SDK is called (`TODO/build-004`, `docs/decisions/error-reporting.md`),
 * for error reports and for load-time metrics (`TODO/perf-007`, `docs/decisions/load-statistics.md`).
 *
 * Inert without `VITE_SENTRY_DSN`. The privacy rules live in {@link scrubEvent} and
 * {@link scrubBreadcrumb} only, not at call sites: no request bodies, no extras, no key-shaped
 * strings (the Anthropic key and GitHub token in `src/storage/tokenStorage.js`), no URL hash
 * fragments (`#/gist/<id>`), no gist id in an API or raw URL, no path in any breadcrumb URL (it is
 * reduced to its origin, so a backend added later is safe by default, `TODO/core-122`), no replay, no tracing. A metric's
 * rules live in {@link scrubMetric}. Never call `Sentry.setAttribute` or `setAttributes`: shared
 * attributes are merged into a metric after `beforeSendMetric`, so the scrubber would not see them.
 *
 * @module core/errorReporting
 */
import { LOAD_ATTRIBUTES, LOAD_STAGES, NO_FRAME_METRIC } from './loadMetrics.js'
import { UserFacingError } from './userError.js'
import { isMeasurableVisit } from './visitGates.js'

/** Key shapes the app stores: Anthropic `sk-ant-…`, GitHub `ghp_…` and `github_pat_…`, GitLab `glpat-…` tokens. */
const KEY_PATTERN = /sk-ant-[A-Za-z0-9_-]{8,}|\bgh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{8,}/
/** A URL carrying a fragment, a relative `/#/route`, or a bare `#/route` hash fragment. */
const FRAGMENT_PATTERN = /[a-z][a-z0-9+.-]*:\/\/[^\s#"']*#[^\s"']+|(?:^|[\s"'(\/])#\/[\w-]|\/#[\w-]/i
/**
 * A gist named by id on the API, the raw host or the gist site (`TODO/io-017`). The id is a
 * bearer capability for a secret gist, so a fetch breadcrumb or message naming one is dropped,
 * exactly as a `#/gist/<id>` fragment is. `POST /gists` names no id and is kept.
 */
const GIST_PATH_PATTERN = /api\.github\.com\/gists\/[0-9a-f]|gist\.githubusercontent\.com\/|gist\.github\.com\/[\w-]/i
/** Request headers that can carry credentials. */
const SECRET_HEADERS = new Set(['x-api-key', 'authorization', 'cookie', 'set-cookie', 'proxy-authorization', 'private-token'])
/** Integrations that record the screen or time the frame path; never enabled. */
const BLOCKED_INTEGRATIONS = new Set(['Console', 'BrowserTracing', 'Replay', 'ReplayCanvas', 'Feedback', 'BrowserProfiling'])
/** `Sentry.init`'s `dataCollection`: nothing optional is collected. */
export const DATA_COLLECTION = Object.freeze({
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
})
/** Bounds the walk over an event so a pathological object cannot stall the error path. */
const MAX_DEPTH = 12
const MAX_STRINGS = 5000

/**
 * @param {string} text
 * @returns {string} `text` without any `#fragment` of a URL.
 */
function stripFragment(text) {
  return text.replace(/(#[^\s"']*)/g, '')
}

/**
 * Every string value inside `value`, depth- and count-bounded, cycle-safe.
 *
 * @param {unknown} value
 * @returns {string[]}
 */
function stringsIn(value) {
  /** @type {string[]} */
  const found = []
  const seen = new WeakSet()
  /** @param {unknown} node @param {number} depth */
  const walk = (node, depth) => {
    if (found.length >= MAX_STRINGS || depth > MAX_DEPTH) return
    if (typeof node === 'string') found.push(node)
    else if (node !== null && typeof node === 'object') {
      if (seen.has(node)) return
      seen.add(node)
      for (const child of Object.values(node)) walk(child, depth + 1)
    }
  }
  walk(value, 0)
  return found
}

/**
 * Whether `text` contains a stored-key shape.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function containsSecret(text) {
  return KEY_PATTERN.test(text)
}

/**
 * Whether anything inside `value` is a key, a URL fragment or a gist named by id. Strings are tested one by one and
 * also joined, so a key split across two adjacent fields is still caught; a false positive only
 * drops one event, which is the safe direction.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function leaksPrivateText(value) {
  const strings = stringsIn(value)
  if (strings.some((text) => KEY_PATTERN.test(text) || FRAGMENT_PATTERN.test(text) || GIST_PATH_PATTERN.test(text))) return true
  return KEY_PATTERN.test(strings.join(''))
}

/**
 * @param {Record<string, any>} headers
 * @returns {Record<string, any>} Headers without credential carriers; the referrer loses its fragment.
 */
function cleanHeaders(headers) {
  /** @type {Record<string, any>} */
  const out = {}
  for (const [name, value] of Object.entries(headers)) {
    if (SECRET_HEADERS.has(name.toLowerCase())) continue
    out[name] = typeof value === 'string' && /^referer$/i.test(name) ? stripFragment(value) : value
  }
  return out
}

/** What replaces everything after an origin. A fixed label, never a part of the path. */
const ROUTE_LABEL = '/…'
/** Any `scheme://…` run in a string. */
const URL_IN_TEXT = /\b([a-z][a-z0-9+.-]*):\/\/[^\s"'<>)\]]*/gi

/**
 * @param {string} text
 * @returns {string} `text` with every absolute URL reduced to its origin plus {@link ROUTE_LABEL}: no path, query,
 *   credentials or fragment survive, whichever host it names.
 */
function reduceUrls(text) {
  return text.replace(URL_IN_TEXT, (match, scheme) => {
    try {
      const url = new URL(match)
      return `${url.protocol}//${url.host}${ROUTE_LABEL}`
    } catch {
      return `${scheme}://…`
    }
  })
}

/**
 * @param {unknown} value
 * @param {number} depth
 * @returns {unknown} A copy of `value` with every string reduced by {@link reduceUrls} and {@link redactPaths}.
 */
function reduceStrings(value, depth) {
  if (typeof value === 'string') return redactPaths(reduceUrls(value))
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => reduceStrings(item, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, reduceStrings(item, depth + 1)]))
}

/**
 * The scrubber for one breadcrumb (`beforeBreadcrumb`). Returns null to drop it.
 *
 * Every URL in what is kept is reduced to its origin and a fixed route label, so an account, a repository, a
 * snippet id or a file name in a path never leaves, for any storage backend (`TODO/core-122`).
 *
 * @param {Record<string, any> | null | undefined} breadcrumb
 * @returns {Record<string, any> | null}
 */
export function scrubBreadcrumb(breadcrumb) {
  if (breadcrumb === null || typeof breadcrumb !== 'object') return null
  if (leaksPrivateText(breadcrumb)) return null
  if (breadcrumb.data === null || typeof breadcrumb.data !== 'object') return /** @type {Record<string, any>} */ (reduceStrings(breadcrumb, 0))
  const data = { ...breadcrumb.data }
  for (const field of ['body', 'request_body', 'response_body', 'headers', 'request_headers', 'response_headers']) delete data[field]
  // A request made to the page's own origin is a relative path: keep none of it either.
  for (const field of ['url', 'from', 'to']) if (typeof data[field] === 'string' && data[field].startsWith('/') && data[field].length > 1) data[field] = ROUTE_LABEL
  return /** @type {Record<string, any>} */ (reduceStrings({ ...breadcrumb, data }, 0))
}

/** A double-quoted span: the app's messages quote body, part, variable and file name this way. */
const QUOTED_SPAN = /"[^"\n]*"/g
/** A Windows drive path, `C:\Users\…`, and a UNC path, `\\server\share\…`. */
const WINDOWS_PATH = /\b[A-Za-z]:\\[^\s"'<>|?*]+|\\\\[^\s"'<>|?*]+/g
/** An absolute POSIX path of two or more segments, or one under `~/`, after a space, quote, bracket or `=`. */
const POSIX_PATH = /(^|[\s("'=,;])((?:\/[^\s"'()<>,;\\/]+){1,}\/[^\s"'()<>,;\\/]*|~\/[^\s"'()<>,;\\]+)/g
/** A project file name: the document extensions the app saves and opens. */
const PROJECT_FILE_NAME = /[^\s"'\\/<>]+\.(?:warpcad|ndjson)\b(?!\.?[A-Za-z0-9])/gi

/**
 * @param {string} text
 * @returns {string} `text` with every double-quoted span replaced by `"…"`.
 */
function redactQuoted(text) {
  return text.replace(QUOTED_SPAN, '"…"')
}

/**
 * @param {string} text
 * @returns {string} `text` with absolute paths (POSIX, Windows, UNC, `~/`) replaced by `<path>` and every
 *   `*.warpcad` / `*.ndjson` name by `<file>`. A name with spaces in it loses only its last word to `<file>`.
 */
function redactPaths(text) {
  /** @param {string} found @returns {string} */
  const keepTail = (found) => {
    const tail = /[:.]+$/.exec(found)?.[0] ?? ''
    return `<path>${tail}`
  }
  return text
    .replace(WINDOWS_PATH, keepTail)
    .replace(POSIX_PATH, (_all, before, path) => `${before}${keepTail(path)}`)
    .replace(PROJECT_FILE_NAME, '<file>')
}

/**
 * @param {string} text
 * @returns {string} {@link redactQuoted}, then {@link redactPaths}.
 */
function redactText(text) {
  return redactPaths(redactQuoted(text))
}

/**
 * Removes document text an exception message may quote (`TODO/core-082`). A {@link UserFacingError}
 * reports its fixed `code` in place of its message; any other message loses its double-quoted spans, its absolute
 * paths and its project file names (`TODO/core-122`).
 *
 * @param {Record<string, any>} event
 * @param {unknown} original The thrown value Sentry hands `beforeSend` as `hint.originalException`.
 * @returns {void} Edits `event.exception.values` in place; the caller passes a copy.
 */
function scrubExceptions(event, original) {
  const values = event.exception?.values
  if (Array.isArray(values)) {
    event.exception = {
      ...event.exception,
      values: values.map((entry) => {
        if (entry === null || typeof entry !== 'object' || typeof entry.value !== 'string') return entry
        const reported = original instanceof UserFacingError && entry.value === original.message ? original.code : redactText(entry.value)
        return { ...entry, value: reported }
      }),
    }
  }
  if (typeof event.message === 'string') event.message = redactText(event.message)
}

/**
 * The scrubber for every outgoing event (`beforeSend`) — the single place privacy is decided.
 * Returns a cleaned copy, or null to drop the event. Never mutates its input.
 *
 * @param {Record<string, any> | null | undefined} event
 * @param {{ originalException?: unknown } | null} [hint] Sentry's hint; names the thrown value so a
 *   {@link UserFacingError} reports its code.
 * @returns {Record<string, any> | null}
 */
export function scrubEvent(event, hint) {
  if (event === null || event === undefined || typeof event !== 'object') return null
  const out = { ...event }
  delete out.extra
  if (out.request !== null && typeof out.request === 'object') {
    const request = { ...out.request }
    delete request.data
    delete request.cookies
    if (typeof request.url === 'string') request.url = stripFragment(request.url)
    if (request.headers !== null && typeof request.headers === 'object') request.headers = cleanHeaders(request.headers)
    out.request = request
  }
  if (Array.isArray(out.breadcrumbs)) {
    out.breadcrumbs = out.breadcrumbs.map(scrubBreadcrumb).filter((crumb) => crumb !== null)
  }
  if (leaksPrivateText(out)) return null
  scrubExceptions(out, hint?.originalException)
  return out
}

/** The metric names {@link scrubMetric} lets through. */
const METRIC_NAMES = new Set([...LOAD_STAGES, NO_FRAME_METRIC])
/** Attributes the SDK adds to every metric; they say which build and SDK sent it. */
const SDK_ATTRIBUTES = new Set(['sentry.release', 'sentry.environment', 'sentry.sdk.name', 'sentry.sdk.version'])

/**
 * The scrubber for every outgoing metric (`beforeSendMetric`). Drops a metric that is not a listed
 * load metric, and removes every attribute that is neither the SDK's own nor a listed attribute
 * carrying one of its listed words. Never mutates its input.
 *
 * @param {Record<string, any> | null | undefined} metric
 * @returns {Record<string, any> | null}
 */
export function scrubMetric(metric) {
  if (metric === null || typeof metric !== 'object' || !METRIC_NAMES.has(metric.name)) return null
  const listed = /** @type {Record<string, readonly string[]>} */ (LOAD_ATTRIBUTES)
  const attributes = Object.fromEntries(
    Object.entries(metric.attributes ?? {}).filter(
      ([name, value]) => SDK_ATTRIBUTES.has(name) || (Object.hasOwn(listed, name) && listed[name].includes(/** @type {string} */ (value))),
    ),
  )
  return { ...metric, attributes }
}

/** Errors kept while the SDK is still being fetched; the oldest is dropped past this. */
export const MAX_BUFFERED = 20

/** @type {Promise<boolean>} */
let ready = Promise.resolve(false)

/** The SDK once it has initialised. @type {typeof import('@sentry/vue') | null} */
let sdk = null

/**
 * Resolves once the SDK started by {@link initErrorReporting} has initialised (`true`) or failed
 * (`false`). Resolves `false` when reporting was never started.
 *
 * @returns {Promise<boolean>}
 */
export function errorReportingReady() {
  return ready
}

/**
 * Sends one load's timings as Sentry metrics, once the SDK has started. Call after
 * {@link initErrorReporting}; it fetches nothing itself, so the SDK still waits for the first frame.
 *
 * Sends nothing without a DSN, outside a measurable visit ({@link isMeasurableVisit}: production,
 * `https:`, not this machine, not automated, no Do Not Track or Global Privacy Control), or in the
 * native shell, whose App Store privacy label declares crash data only.
 *
 * @param {Promise<import('./loadMetrics.js').LoadReport | null>} report from `startLoadTimings`
 * @param {object} options
 * @param {boolean} options.native whether the page runs in the native shell
 * @param {Record<string, any>} [options.env] `import.meta.env`; injected in tests.
 * @param {any} [options.win] `window`; injected in tests.
 * @returns {Promise<boolean>} Whether anything was handed to the SDK. Never rejects.
 */
export async function sendLoadMetrics(report, { native, env = import.meta.env, win = globalThis.window }) {
  try {
    const dsn = typeof env.VITE_SENTRY_DSN === 'string' ? env.VITE_SENTRY_DSN.trim() : ''
    if (dsn === '' || native || !isMeasurableVisit({ prod: Boolean(env.PROD), win })) return false
    const [started, load] = await Promise.all([ready, report])
    if (!started || !sdk || !load) return false
    const { attributes } = load
    for (const { name, value } of load.stages) sdk.metrics.distribution(name, value, { unit: 'millisecond', attributes })
    if (load.noFrame) sdk.metrics.count(NO_FRAME_METRIC, 1, { attributes })
    return true
  } catch {
    // A statistic is never worth an error of its own.
    return false
  }
}

/**
 * Starts error reporting for `app`. Does nothing, and sends nothing, without a DSN. With one, the
 * SDK is fetched after boot (`TODO/perf-003`); errors raised until it lands (window `error`,
 * `unhandledrejection`, Vue's `app.config.errorHandler`, which still reaches any previous handler)
 * are kept, at most {@link MAX_BUFFERED}, and captured once after `Sentry.init`, through the
 * same `beforeSend` scrubber.
 *
 * @param {object} options
 * @param {import('vue').App | object} options.app The Vue app, before it is mounted.
 * @param {Record<string, any>} [options.env] `import.meta.env`; injected in tests.
 * @param {any} [options.target] Where `error` / `unhandledrejection` are heard; `globalThis` by default.
 * @param {(run: () => void) => void} [options.schedule] Calls `run` when the SDK may be fetched
 *   (`TODO/perf-006`: the first drawn frame, `src/firstFrame.js`). The listeners above are installed
 *   at once either way; only the `import('@sentry/vue')` waits. Runs `run` immediately by default.
 * @returns {boolean} Whether the SDK is being started (a DSN is set); `errorReportingReady()` says how it went.
 */
export function initErrorReporting({ app, env = import.meta.env, target = globalThis, schedule = (run) => run() }) {
  const dsn = typeof env.VITE_SENTRY_DSN === 'string' ? env.VITE_SENTRY_DSN.trim() : ''
  if (dsn === '') return false
  /** @type {unknown[]} */
  let buffer = []
  let loaded = false
  /** @param {unknown} error */
  const keep = (error) => {
    if (loaded) return
    buffer.push(error)
    if (buffer.length > MAX_BUFFERED) buffer.shift()
  }
  /** @param {any} event */
  const onError = (event) => keep(event?.error ?? event?.message ?? event)
  /** @param {any} event */
  const onRejection = (event) => keep(event?.reason ?? event)
  const listening = typeof target?.addEventListener === 'function'
  if (listening) {
    target.addEventListener('error', onError)
    target.addEventListener('unhandledrejection', onRejection)
  }
  const config = /** @type {any} */ (app)?.config
  const previous = config?.errorHandler
  if (config !== undefined && config !== null) {
    config.errorHandler = (/** @type {unknown} */ error, /** @type {unknown} */ instance, /** @type {string} */ info) => {
      keep(error)
      if (typeof previous === 'function') previous(error, instance, info)
    }
  }
  ready = (async () => {
    try {
      await new Promise((resolve) => schedule(() => resolve(undefined)))
      const Sentry = await import('@sentry/vue')
      Sentry.init({
        app: /** @type {any} */ (app),
        dsn,
        release: env.VITE_SENTRY_RELEASE || undefined,
        environment: env.MODE,
        // Sentry 11 replaced `sendDefaultPii` (gone from the SDK) with `dataCollection`, whose
        // defaults collect user info, cookies, headers, bodies and query strings. Everything off.
        dataCollection: /** @type {any} */ (DATA_COLLECTION),
        attachProps: false,
        tracesSampleRate: 0,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        maxBreadcrumbs: 20,
        integrations: (/** @type {{ name: string }[]} */ defaults) => [
          ...defaults.filter((integration) => integration.name !== 'Breadcrumbs' && !BLOCKED_INTEGRATIONS.has(integration.name)),
          Sentry.breadcrumbsIntegration({ dom: false, history: false, fetch: true, xhr: true, sentry: true }),
        ],
        beforeSend: /** @type {any} */ (scrubEvent),
        beforeBreadcrumb: /** @type {any} */ (scrubBreadcrumb),
        beforeSendMetric: /** @type {any} */ (scrubMetric),
      })
      sdk = Sentry
      loaded = true
      for (const error of buffer) Sentry.captureException(error)
      return true
    } catch {
      // Reporting must never be the reason the app fails to boot.
      return false
    } finally {
      loaded = true
      buffer = []
      if (listening) {
        target.removeEventListener('error', onError)
        target.removeEventListener('unhandledrejection', onRejection)
      }
    }
  })()
  return true
}
