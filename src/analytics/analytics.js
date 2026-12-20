// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one place Google Analytics 4 is touched (`TODO/build-007`, `TODO/build-046`,
 * `docs/decisions/analytics.md`).
 *
 * Page views only, sent with our own `fetch`: one POST to the collect endpoint per load. No Google
 * script runs in this origin, which holds the user's API key and tokens, and no cookie or storage is
 * read or written. The measurement ID is baked in by `vite.config.js` from build configuration
 * (`__GA_MEASUREMENT_ID__`, `''` unless the build was given one); with none, nothing here runs and
 * the page makes no request. It is also inert in a development build, on localhost or any non-https
 * page (preview servers), in an automated browser, and when the visitor sends Do Not Track or Global
 * Privacy Control.
 *
 * The privacy rules live here, not at a call site: of this page only the origin and path are sent,
 * and of a referring page only the origin. The URL hash (`#/gist/<id>`, `#/help/…`), the query, the
 * document title and content, project names and the AI key never enter the request.
 *
 * @module analytics/analytics
 */
import { isMeasurableVisit } from '../core/visitGates.js'

/** Where the page view goes; the build allows exactly this host in `connect-src`. */
export const COLLECT_URL = 'https://www.google-analytics.com/g/collect'

const ID_PATTERN = /^G-[A-Z0-9]{4,20}$/

/**
 * The origin of the page that linked here, or `''` when there is none, it is this app, or it is not
 * a web address. A referrer's path and query belong to another site and can name a person.
 *
 * @param {unknown} referrer `document.referrer`
 * @param {string} ownOrigin
 * @returns {string}
 */
function otherOrigin(referrer, ownOrigin) {
  if (typeof referrer !== 'string' || !/^https?:\/\//.test(referrer)) return ''
  try {
    const { origin } = new URL(referrer)
    return origin === ownOrigin ? '' : `${origin}/`
  } catch {
    return ''
  }
}

/**
 * The `/g/collect` address for one page view. The client ID is new on each load and kept nowhere,
 * so two visits cannot be joined.
 *
 * @param {string} measurementId
 * @param {any} win `window`
 * @param {any} doc `document`
 * @returns {string}
 */
function pageViewUrl(measurementId, win, doc) {
  const { origin, pathname } = win.location
  const seconds = Math.floor(Date.now() / 1000)
  const params = new URLSearchParams({
    v: '2',
    tid: measurementId,
    cid: `${Math.floor(Math.random() * 2 ** 31)}.${seconds}`,
    sid: String(seconds),
    sct: '1',
    _ss: '1', // starts a session, so the view is counted as a visit
    npa: '1', // no ad personalisation
    en: 'page_view',
    dl: `${origin}${pathname}`,
  })
  const referrer = otherOrigin(doc.referrer, origin)
  if (referrer) params.set('dr', referrer)
  if (win.navigator?.language) params.set('ul', win.navigator.language.toLowerCase())
  if (win.screen) params.set('sr', `${win.screen.width}x${win.screen.height}`)
  return `${COLLECT_URL}?${params}`
}

/**
 * Starts page-view measurement. Sends one `page_view` and nothing else.
 *
 * @param {object} [options]
 * @param {string} [options.id] A GA4 measurement ID; defaults to the build-time define.
 * @param {boolean} [options.prod] Whether this is a production build; injected in tests.
 * @param {any} [options.win] `window`; injected in tests.
 * @param {any} [options.doc] `document`; injected in tests.
 * @returns {boolean} Whether the page view was sent (or scheduled for the load event).
 */
export function initAnalytics({
  id = typeof __GA_MEASUREMENT_ID__ === 'string' ? __GA_MEASUREMENT_ID__ : '',
  prod = import.meta.env.PROD,
  win = globalThis.window,
  doc = globalThis.document,
} = {}) {
  const measurementId = typeof id === 'string' ? id.trim() : ''
  if (!ID_PATTERN.test(measurementId) || !doc || !isMeasurableVisit({ prod, win })) return false

  // Built once, here, so a later hash or address change cannot enter the request.
  const url = pageViewUrl(measurementId, win, doc)

  const send = () => {
    try {
      // `no-cors`: nothing is read back. `omit`: no cookie goes to Google. `keepalive`: the request
      // survives a tab closed right after load.
      win.fetch(url, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true }).catch(() => {})
    } catch {
      // Analytics must never be the reason the app fails to boot.
    }
  }
  // After load, so it never competes with first paint (`TODO/build-002`).
  if (doc.readyState === 'complete') send()
  else win.addEventListener('load', send, { once: true })
  return true
}
