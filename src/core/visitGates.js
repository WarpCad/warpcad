// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether this page load is a visitor's, and one that has not asked not to be measured. Shared by
 * page views (`src/analytics/analytics.js`, `TODO/build-007`) and load timings (`errorReporting.js`,
 * `TODO/perf-007`), so the two cannot drift apart.
 *
 * @module core/visitGates
 */

/**
 * @param {string} hostname
 * @returns {boolean} Whether the host is this machine, not a visitor.
 */
function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost')
}

/**
 * True only for a production build served over `https:` from another machine, in a browser that is
 * not automated and sends neither Do Not Track nor Global Privacy Control.
 *
 * @param {object} options
 * @param {boolean} options.prod whether this is a production build
 * @param {any} options.win `window`
 * @returns {boolean}
 */
export function isMeasurableVisit({ prod, win }) {
  if (!prod || !win?.location) return false
  const { protocol, hostname } = win.location
  if (protocol !== 'https:' || isLocalHost(hostname)) return false
  const nav = win.navigator ?? {}
  return !(nav.webdriver === true || nav.doNotTrack === '1' || nav.globalPrivacyControl === true)
}
