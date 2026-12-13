// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Standard thread pitches for the `thread.*` recipes (TODO/core-074): ISO metric coarse and
 * fine, and the Unified UNC and UNF series.
 *
 * The fastener tables (`./fastener-specs.js`, `./nut-specs.js`) carry no pitch at all — a bolt
 * there is a placeholder cylinder — so this is new data. It is keyed with **the same size
 * spelling** those tables use (`m5`, `#10`, `1/4`, without a head suffix), so a recipe given
 * `size: 'm5'` here means the M5 the fastener Library means. A custom `pitchMm` on a record
 * always wins over this table.
 *
 * ## Sources
 *
 * The values were taken from two Wikipedia tables (read 2026-11-28):
 *
 * - Metric: Wikipedia, "ISO metric screw thread", the preferred-sizes table (ISO 262 subset),
 *   <https://en.wikipedia.org/wiki/ISO_metric_screw_thread>. Coarse pitch, then the fine
 *   pitch(es) in the order that table lists them; `fine` selects the first one listed.
 * - Unified: Wikipedia, "Unified Thread Standard", the UNC/UNF table and its numbered-size
 *   rule (major diameter = 0.060 in + 0.013 in × number),
 *   <https://en.wikipedia.org/wiki/Unified_Thread_Standard>. Stored as the standard states
 *   them — inches and threads per inch — and converted here, once. `#0` has no UNC pitch.
 *
 * Every pitch below was then checked on 2026-12-05 (`TODO/testing-055`), with no mismatch:
 *
 * - Metric: ISO 261:1998, Table 2,
 *   <https://cdn.standards.iteh.ai/samples/4165/ec50482690954e82931c52fdce3bc8bb/ISO-261-1998.pdf>.
 *   ISO 261 lists further fine pitches that this table leaves out.
 * - Unified: NBS Handbook H28 (1969), Part I, Table 2.7,
 *   <https://nvlpubs.nist.gov/nistpubs/Legacy/hb/nbshandbook28-1969p1.pdf>.
 *
 * ISO 262 and ASME B1.1 themselves have not been read.
 *
 * @module core/kernel/tables/thread-pitches
 */

import { inchToMm } from './bolt-specs.js'

/** The series a size can be asked for: `coarse` (ISO coarse / UNC) or `fine` (first ISO fine / UNF). */
export const THREAD_SERIES = Object.freeze(/** @type {const} */ (['coarse', 'fine']))

/** @typedef {typeof THREAD_SERIES[number]} ThreadSeries */

/**
 * @typedef {object} MetricThreadRow
 * @property {'metric'} system
 * @property {number} majorDiameterMm
 * @property {number} coarsePitchMm
 * @property {readonly number[]} finePitchesMm In the source's order.
 */

/**
 * @typedef {object} UnifiedThreadRow
 * @property {'unified'} system
 * @property {number} majorDiameterIn
 * @property {number | null} uncTpi Threads per inch, or null where the series has no such size.
 * @property {number} unfTpi
 */

/** @typedef {MetricThreadRow | UnifiedThreadRow} ThreadPitchRow */

/**
 * @param {number} majorDiameterMm
 * @param {number} coarsePitchMm
 * @param {...number} finePitchesMm
 * @returns {MetricThreadRow}
 */
const metric = (majorDiameterMm, coarsePitchMm, ...finePitchesMm) =>
  Object.freeze({ system: /** @type {const} */ ('metric'), majorDiameterMm, coarsePitchMm, finePitchesMm: Object.freeze(finePitchesMm) })

/**
 * @param {number} majorDiameterIn
 * @param {number | null} uncTpi
 * @param {number} unfTpi
 * @returns {UnifiedThreadRow}
 */
const unified = (majorDiameterIn, uncTpi, unfTpi) => Object.freeze({ system: /** @type {const} */ ('unified'), majorDiameterIn, uncTpi, unfTpi })

/**
 * Every standard size, by its fastener-table key.
 *
 * @type {Readonly<Record<string, ThreadPitchRow>>}
 */
export const threadPitches = Object.freeze({
  m1: metric(1, 0.25, 0.2),
  'm1.2': metric(1.2, 0.25, 0.2),
  'm1.4': metric(1.4, 0.3, 0.2),
  'm1.6': metric(1.6, 0.35, 0.2),
  'm1.8': metric(1.8, 0.35, 0.2),
  m2: metric(2, 0.4, 0.25),
  'm2.5': metric(2.5, 0.45, 0.35),
  m3: metric(3, 0.5, 0.35),
  'm3.5': metric(3.5, 0.6, 0.35),
  m4: metric(4, 0.7, 0.5),
  m5: metric(5, 0.8, 0.5),
  m6: metric(6, 1, 0.75),
  m7: metric(7, 1, 0.75),
  m8: metric(8, 1.25, 1, 0.75),
  m10: metric(10, 1.5, 1.25, 1),
  m12: metric(12, 1.75, 1.5, 1.25),
  m14: metric(14, 2, 1.5),
  m16: metric(16, 2, 1.5),
  m18: metric(18, 2.5, 2, 1.5),
  m20: metric(20, 2.5, 2, 1.5),
  m22: metric(22, 2.5, 2, 1.5),
  m24: metric(24, 3, 2),
  m27: metric(27, 3, 2),
  m30: metric(30, 3.5, 2),
  m33: metric(33, 3.5, 2),
  m36: metric(36, 4, 3),
  m39: metric(39, 4, 3),
  m42: metric(42, 4.5, 3),
  m45: metric(45, 4.5, 3),
  m48: metric(48, 5, 3),
  m52: metric(52, 5, 4),
  m56: metric(56, 5.5, 4),
  m60: metric(60, 5.5, 4),
  m64: metric(64, 6, 4),
  '#0': unified(0.06, null, 80),
  '#1': unified(0.073, 64, 72),
  '#2': unified(0.086, 56, 64),
  '#3': unified(0.099, 48, 56),
  '#4': unified(0.112, 40, 48),
  '#5': unified(0.125, 40, 44),
  '#6': unified(0.138, 32, 40),
  '#8': unified(0.164, 32, 36),
  '#10': unified(0.19, 24, 32),
  '#12': unified(0.216, 24, 28),
  '1/4': unified(0.25, 20, 28),
  '5/16': unified(0.3125, 18, 24),
  '3/8': unified(0.375, 16, 24),
  '7/16': unified(0.4375, 14, 20),
  '1/2': unified(0.5, 13, 20),
  '9/16': unified(0.5625, 12, 18),
  '5/8': unified(0.625, 11, 18),
  '3/4': unified(0.75, 10, 16),
  '7/8': unified(0.875, 9, 14),
  1: unified(1, 8, 12),
})

/**
 * @typedef {object} StandardThread
 * @property {string} size The table key.
 * @property {ThreadSeries} series
 * @property {number} majorDiameterMm
 * @property {number} pitchMm
 */

/**
 * A standard size's major diameter and pitch, in millimetres. The key is matched without
 * regard to case (`M5` is `m5`).
 *
 * @param {string} size
 * @param {ThreadSeries} series
 * @returns {StandardThread | undefined} Undefined when the size is not in the table, or the
 *   series has no pitch for it (`#0` coarse).
 */
export function standardThread(size, series) {
  const key = String(size).trim().toLowerCase()
  if (!Object.hasOwn(threadPitches, key)) return undefined
  const row = threadPitches[key]
  if (row.system === 'metric') {
    const pitchMm = series === 'coarse' ? row.coarsePitchMm : row.finePitchesMm[0]
    return pitchMm === undefined ? undefined : { size: key, series, majorDiameterMm: row.majorDiameterMm, pitchMm }
  }
  const tpi = series === 'coarse' ? row.uncTpi : row.unfTpi
  if (tpi === null) return undefined
  return { size: key, series, majorDiameterMm: inchToMm(row.majorDiameterIn), pitchMm: inchToMm(1) / tpi }
}
