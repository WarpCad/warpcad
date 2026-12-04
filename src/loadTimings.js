// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Times one page load (`TODO/perf-007`, `docs/decisions/load-statistics.md`). Each stage is written
 * to the browser's User Timing as `warpcad:load:<stage>` on every build, so DevTools shows it with
 * no account. Sending is not done here: `sendLoadMetrics` in `core/errorReporting.js` takes the
 * report. Nothing in this file may stop the app from booting, so every entry point swallows errors.
 *
 * @module loadTimings
 */
import { LOAD_ATTRIBUTES, LOAD_STAGES, NO_FRAME_METRIC, browserEngine } from './core/loadMetrics.js'
import { FIRST_FRAME_TIMEOUT_MS } from './firstFrame.js'

/** The prefix of every User Timing mark. */
export const LOAD_MARK_PREFIX = 'warpcad:load:'

/** How long after the frame is shown to wait for a first-contentful-paint entry not yet delivered. */
export const PAINT_GRACE_MS = 1000

/** Widest window counted as a phone and as a tablet, matching the layout's own media queries. */
const PHONE_MAX_PX = 640
const TABLET_MAX_PX = 1099

/** @typedef {import('./core/loadMetrics.js').LoadReport} LoadReport */

/** @param {string} metric `load.frame` → `warpcad:load:frame` */
const markName = (metric) => LOAD_MARK_PREFIX + metric.slice('load.'.length)

/**
 * @param {any} win
 * @param {any} navigation the navigation timing entry, if the browser has one
 * @returns {Record<string, string>} the fixed-word attributes, read now: before `startPwa`, because
 *   the worker claims the page during a first visit and would make it look like a repeat.
 */
function describeLoad(win, navigation) {
  const nav = win.navigator ?? {}
  const type = navigation?.activationStart > 0 ? 'prerender' : String(navigation?.type)
  const effective = String(nav.connection?.effectiveType)
  const width = win.innerWidth
  const installed = win.matchMedia?.('(display-mode: standalone)')?.matches === true || nav.standalone === true
  return {
    visit: nav.serviceWorker?.controller ? 'repeat' : 'first',
    nav: LOAD_ATTRIBUTES.nav.includes(type) ? type : 'navigate',
    form: width <= PHONE_MAX_PX ? 'phone' : width <= TABLET_MAX_PX ? 'tablet' : 'laptop',
    installed: installed ? 'yes' : 'no',
    network: LOAD_ATTRIBUTES.network.includes(effective) ? effective : 'unknown',
    browser: browserEngine(nav.userAgent),
  }
}

/**
 * Starts timing; call as `main.js`'s first statement, which is the `load.boot` moment.
 *
 * `report` resolves once the first frame has been on screen for an animation frame (and the browser
 * has delivered its first-contentful-paint entry, or {@link PAINT_GRACE_MS} has passed), or after
 * {@link FIRST_FRAME_TIMEOUT_MS} with no frame. It resolves `null` when the numbers would be wrong:
 * the tab was hidden at some point before then (browsers pause animation frames in hidden tabs), or
 * the browser lacks what is needed to measure.
 *
 * @param {object} [options]
 * @param {any} [options.win] `window`; injected in tests.
 * @param {any} [options.doc] `document`; injected in tests.
 * @returns {{ mounted: () => void, report: Promise<LoadReport | null> }}
 */
export function startLoadTimings({ win = globalThis.window, doc = globalThis.document } = {}) {
  const nothing = { mounted: () => {}, report: Promise.resolve(null) }
  try {
    const perf = win.performance
    const booted = perf.now()
    const navigation = perf.getEntriesByType('navigation')[0]
    const attributes = describeLoad(win, navigation)
    const activation = navigation?.activationStart ?? 0
    /** @type {Map<string, number>} timeline times, before the prerender subtraction */
    const times = new Map()
    /** @param {string} metric @param {number} time */
    const mark = (metric, time) => {
      times.set(metric, time)
      try {
        perf.mark(markName(metric), { startTime: time })
      } catch {
        // A browser without `startTime` loses the DevTools entry, not the number.
      }
    }
    const readPaint = () => {
      if (!times.has('load.fcp')) {
        const paint = perf.getEntriesByType('paint').find((/** @type {any} */ entry) => entry.name === 'first-contentful-paint')
        if (paint) mark('load.fcp', paint.startTime)
      }
      return times.has('load.fcp')
    }
    /**
     * The paint entry is delivered some time after the pixels are, often after the first frame's two
     * animation frames. Calls `then` once it is in, or after the grace period without it.
     *
     * @param {() => void} then
     */
    const whenPainted = (then) => {
      if (readPaint() || !win.PerformanceObserver) return then()
      let settled = false
      const settle = () => {
        if (settled) return
        settled = true
        observer.disconnect()
        win.clearTimeout(grace)
        then()
      }
      const observer = new win.PerformanceObserver(() => {
        if (readPaint()) settle()
      })
      const grace = win.setTimeout(settle, PAINT_GRACE_MS)
      try {
        observer.observe({ type: 'paint', buffered: true })
      } catch {
        settle()
      }
    }

    let hidden = doc.visibilityState === 'hidden' || perf.getEntriesByType('visibility-state').some((/** @type {any} */ entry) => entry.name === 'hidden')
    const onVisibility = () => {
      if (doc.visibilityState === 'hidden') hidden = true
    }
    doc.addEventListener('visibilitychange', onVisibility)

    if (navigation?.responseStart > 0) mark('load.ttfb', navigation.responseStart)
    mark('load.boot', booted)

    /** @type {(report: LoadReport | null) => void} */
    let resolve = () => {}
    /** @type {Promise<LoadReport | null>} */
    const report = new Promise((done) => (resolve = done))
    let drawn = false
    /** @param {boolean} noFrame */
    const finish = (noFrame) => {
      // Hidden is judged now: a tab hidden after the frame was shown spoils nothing.
      doc.removeEventListener('visibilitychange', onVisibility)
      if (hidden) return resolve(null)
      try {
        whenPainted(() => {
          try {
            const stages = LOAD_STAGES.flatMap((name) => {
              const time = times.get(name)
              return time === undefined ? [] : [{ name, value: Math.max(0, time - activation) }]
            })
            resolve({ stages, noFrame, attributes })
          } catch {
            resolve(null)
          }
        })
      } catch {
        resolve(null)
      }
    }

    // The same test `bench/bundle-load.mjs` calls *frame*, so lab and field compare there.
    const hasDrawn = () => {
      const viewport = doc.querySelector('[data-testid="viewport"]')
      return viewport?.getAttribute('data-webgl') === 'ready' && Number(viewport.getAttribute('data-frames-rendered') ?? 0) >= 1
    }
    const observer = new win.MutationObserver(() => check())
    const timeout = win.setTimeout(() => {
      if (drawn) return
      drawn = true
      observer.disconnect()
      mark(NO_FRAME_METRIC, perf.now())
      finish(true)
    }, FIRST_FRAME_TIMEOUT_MS)
    const check = () => {
      try {
        if (drawn || !hasDrawn()) return
        drawn = true
        // The frame counter changes on every drawn frame: stop watching at once.
        observer.disconnect()
        win.clearTimeout(timeout)
        mark('load.frame', perf.now())
        win.requestAnimationFrame(() =>
          win.requestAnimationFrame(() => {
            mark('load.shown', perf.now())
            finish(false)
          }),
        )
      } catch {
        resolve(null)
      }
    }
    observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-frames-rendered', 'data-webgl'] })

    return {
      mounted: () => {
        try {
          mark('load.mounted', perf.now())
          check()
        } catch {
          // Timing must never be the reason the app fails to boot.
        }
      },
      report,
    }
  } catch {
    return nothing
  }
}
