// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Split a main-thread watch into the click's own work, the landing's, and the wait between them
 * (`TODO/core-085`, `TODO/testing-048`). Pure: no DOM, no Playwright, so it also runs inside
 * nothing but a unit test.
 *
 * The click ends {@link CLICK_SETTLE_MS} after its cut job is posted to the evaluation worker,
 * which is the app's last act for the click. It was a fixed 1500 ms window until `testing-048`:
 * on a loaded machine WebKit's main thread then stalls 70 to 170 ms about a second after the post,
 * while it runs no script and draws nothing, and only when the worker was really given the job
 * (0 of 21 loaded runs with the job withheld). It is not the click's own work, so it is
 * counted in the wait. What inside the engine pauses the thread has not been identified.
 */

/** What follows the post and is still the click's: the frames that paint the pending line. */
export const CLICK_SETTLE_MS = 250

/**
 * @typedef {object} MainThreadWatch
 * @property {number} startedAt Page time the watch started, just before the click, in ms.
 * @property {number} postedAt Page time the last cut job had been posted; 0 if none was.
 * @property {number} landedAt Page time the result's row appeared; 0 if the watch had no landing.
 * @property {number[][]} entries `[startMs, lengthMs]` of each long task or timer gap.
 */

/**
 * `clickMs` is the longest entry that starts before the click ends — the task that posts the job
 * starts before it, however long it runs. With no job posted, everything before the landing is the
 * click's, so a cut built on this thread cannot hide in a wait. `landingMs` is the longest from the
 * task that added the landing's row onwards (the row is added inside that task). `idleMs` is the
 * longest between the two, the worker's time. Without a landing, click and landing are both the
 * whole window's longest.
 *
 * @param {MainThreadWatch} watch
 * @returns {{ clickMs: number, landingMs: number, idleMs: number, postedAfterMs: number, landedAfterMs: number, over30: string }}
 */
export function readMainThread({ startedAt, postedAt, landedAt, entries }) {
  const longest = (/** @type {number[][]} */ list) => Math.max(0, ...list.map(([, length]) => length))
  const over30 = entries
    .filter(([, length]) => length > 30)
    .map(([start, length]) => `${(start - startedAt).toFixed(0)}+${length.toFixed(0)}`)
    .join(' ')
  const postedAfterMs = postedAt === 0 ? Number.NaN : postedAt - startedAt
  if (landedAt === 0) return { clickMs: longest(entries), landingMs: longest(entries), idleMs: 0, postedAfterMs, landedAfterMs: Number.NaN, over30 }
  const holding = entries.filter(([start, length]) => start <= landedAt && landedAt <= start + length + 1)
  const landingStart = Math.min(landedAt, ...holding.map(([start]) => start))
  const clickEnd = postedAt === 0 ? landingStart : Math.min(landingStart, postedAt + CLICK_SETTLE_MS)
  return {
    clickMs: longest(entries.filter(([start]) => start < clickEnd)),
    landingMs: longest(entries.filter(([start]) => start >= landingStart)),
    idleMs: longest(entries.filter(([start]) => start >= clickEnd && start < landingStart)),
    postedAfterMs,
    landedAfterMs: landedAt - startedAt,
    over30,
  }
}
