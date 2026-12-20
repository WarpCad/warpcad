// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The spec's own clock for a speed-stepped gizmo drag (`TODO/testing-070`).
 *
 * The app picks a drag's coarse or fine step from how fast the pointer moves,
 * timed with `performance.now()` as each `pointermove` is handled. Paced with
 * real timers, a busy machine delivers the moves late and a fling reads as a
 * creep. So for the length of a drag `performance.now()` stands still and moves
 * only when the spec advances it: the speed the app measures is then exactly
 * what the spec describes, however long each step really took.
 *
 * In the page, `window.__dragClock.advance(ms)` moves it on and
 * `window.__dragClock.restore()` hands the real one back. A rest is an advance
 * in the same task as the last move, ahead of the app's real stall timer, which
 * then reads the drag as stopped.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function holdDragClock(page) {
  await page.evaluate(() => {
    let nowMs = performance.now()
    performance.now = () => nowMs
    // @ts-ignore — test-only handle
    window.__dragClock = {
      advance: (/** @type {number} */ ms) => {
        nowMs += ms
      },
      // Deleting the own property uncovers `Performance.prototype.now` again.
      restore: () => Reflect.deleteProperty(performance, 'now'),
    }
  })
}
