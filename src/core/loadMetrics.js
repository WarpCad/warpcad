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
})

/**
 * @typedef {object} LoadReport
 * @property {{ name: string, value: number }[]} stages the stages this load reached
 * @property {boolean} noFrame whether no frame was drawn in time
 * @property {Record<string, string>} attributes
 */
