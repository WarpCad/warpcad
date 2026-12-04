// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Everything a load-time metric may be called and say (`TODO/perf-007`,
 * `docs/decisions/load-statistics.md`). The recorder (`src/loadTimings.js`) writes from these lists
 * and the sender's scrubber (`scrubMetric` in `errorReporting.js`) allows nothing outside them.
 *
 * @module core/loadMetrics
 */

/** The stages, each a time in milliseconds from navigation start, in the order they usually happen. */
export const LOAD_STAGES = Object.freeze(['load.ttfb', 'load.fcp', 'load.boot', 'load.mounted', 'load.frame', 'load.shown'])

/** Counted once for a load that drew no frame in time. */
export const NO_FRAME_METRIC = 'load.no_frame'

/** Each attribute and the fixed words it may carry. Never free text. */
export const LOAD_ATTRIBUTES = Object.freeze({
  visit: Object.freeze(['first', 'repeat']),
  nav: Object.freeze(['navigate', 'reload', 'back_forward', 'prerender']),
  form: Object.freeze(['phone', 'tablet', 'laptop']),
  installed: Object.freeze(['yes', 'no']),
  network: Object.freeze(['slow-2g', '2g', '3g', '4g', 'unknown']),
  browser: Object.freeze(['chromium', 'firefox', 'webkit', 'unknown']),
})

/**
 * The engine behind a user agent, in one of the `browser` words (`TODO/perf-008`). Sentry cannot
 * add this itself: with user info off, the SDK tells it not to read the request's user agent. Only
 * the word is sent, never the string.
 *
 * It names the engine, not the product: every browser on an iPhone or iPad is WebKit, and says
 * `CriOS`, `FxiOS` or `EdgiOS` rather than `Chrome/` or `Firefox/`.
 *
 * @param {string | undefined} userAgent `navigator.userAgent`
 * @returns {'chromium' | 'firefox' | 'webkit' | 'unknown'}
 */
export function browserEngine(userAgent) {
  const agent = String(userAgent ?? '')
  if (/Firefox\//.test(agent)) return 'firefox'
  // `HeadlessChrome/` contains `Chrome/`. Tested before WebKit, which Chromium's string also names.
  if (/Chrom(e|ium)\//.test(agent)) return 'chromium'
  return /AppleWebKit\//.test(agent) ? 'webkit' : 'unknown'
}

/**
 * @typedef {object} LoadReport
 * @property {{ name: string, value: number }[]} stages the stages this load reached
 * @property {boolean} noFrame whether no frame was drawn in time
 * @property {Record<string, string>} attributes
 */
