// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FIRST_FRAME_TIMEOUT_MS } from './firstFrame.js'
import { PAINT_GRACE_MS, startLoadTimings } from './loadTimings.js'

/**
 * A browser stand-in: a settable clock, hand-fired animation frames and mutations.
 *
 * @param {Record<string, any>} [over]
 */
function browser(over = {}) {
  const clock = { now: 40 }
  /** @type {Record<string, any>} */
  const viewport = { webgl: 'lost', frames: 0 }
  /** @type {(() => void)[]} */
  const frames = []
  /** @type {(() => void)[]} */
  const mutations = []
  /** @type {Record<string, (() => void)[]>} */
  const listeners = {}
  /** @type {{ name: string, startTime: number }[]} */
  const marks = []
  /** @type {Record<string, any[]>} */
  const entries = {
    navigation: [{ type: 'navigate', responseStart: 12, activationStart: 0 }],
    paint: [{ name: 'first-contentful-paint', startTime: 90 }],
    'visibility-state': [{ name: 'visible' }],
    ...over.entries,
  }
  const win = {
    innerWidth: 1440,
    navigator: { serviceWorker: { controller: null }, connection: { effectiveType: '4g' }, ...over.navigator },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (/** @type {() => void} */ fn) => frames.push(fn),
    setTimeout: (/** @type {() => void} */ fn, /** @type {number} */ ms) => setTimeout(fn, ms),
    clearTimeout: (/** @type {any} */ id) => clearTimeout(id),
    MutationObserver: class {
      constructor(/** @type {() => void} */ fn) {
        mutations.push(fn)
      }
      observe() {}
      disconnect() {
        mutations.length = 0
      }
    },
    performance: {
      now: () => clock.now,
      mark: (/** @type {string} */ name, /** @type {{ startTime: number }} */ options) => marks.push({ name, startTime: options.startTime }),
      getEntriesByType: (/** @type {string} */ type) => entries[type] ?? [],
    },
    ...over.win,
  }
  const doc = {
    visibilityState: 'visible',
    documentElement: {},
    querySelector: () => ({ getAttribute: (/** @type {string} */ name) => (name === 'data-webgl' ? viewport.webgl : String(viewport.frames)) }),
    addEventListener: (/** @type {string} */ type, /** @type {() => void} */ fn) => (listeners[type] ??= []).push(fn),
    removeEventListener: () => {},
    ...over.doc,
  }
  return {
    win: /** @type {any} */ (win),
    doc: /** @type {any} */ (doc),
    marks,
    clock,
    viewport,
    mutate: () => [...mutations].forEach((fn) => fn()),
    frame: () => frames.splice(0).forEach((fn) => fn()),
    hide() {
      doc.visibilityState = 'hidden'
      for (const fn of listeners.visibilitychange ?? []) fn()
    },
  }
}

/** Boots, mounts, draws the first frame and runs the two animation frames after it. */
function load(/** @type {ReturnType<typeof browser>} */ b) {
  const timings = startLoadTimings({ win: b.win, doc: b.doc })
  b.clock.now = 70
  timings.mounted()
  b.clock.now = 200
  b.viewport.webgl = 'ready'
  b.viewport.frames = 1
  b.mutate()
  b.clock.now = 216
  b.frame()
  b.clock.now = 232
  b.frame()
  return timings
}

/** @param {any} report @returns {Record<string, number>} */
const values = (report) => Object.fromEntries(report.stages.map((/** @type {any} */ s) => [s.name, s.value]))

afterEach(() => vi.useRealTimers())

describe('startLoadTimings (TODO/perf-007)', () => {
  it('records each stage in milliseconds from navigation start, and marks each in the timeline', async () => {
    const b = browser()
    const report = await load(b).report
    expect(values(report)).toEqual({ 'load.ttfb': 12, 'load.fcp': 90, 'load.boot': 40, 'load.mounted': 70, 'load.frame': 200, 'load.shown': 232 })
    expect(report?.noFrame).toBe(false)
    expect(b.marks.map((m) => m.name).sort()).toEqual(
      ['boot', 'fcp', 'frame', 'mounted', 'shown', 'ttfb'].map((n) => `warpcad:load:${n}`),
    )
    expect(b.marks.find((m) => m.name === 'warpcad:load:frame')?.startTime).toBe(200)
  })

  it('does not count a frame until the viewport is ready and has drawn', async () => {
    const b = browser()
    const timings = startLoadTimings({ win: b.win, doc: b.doc })
    timings.mounted()
    b.viewport.frames = 3
    b.mutate()
    b.frame()
    b.frame()
    expect(b.marks.map((m) => m.name)).not.toContain('warpcad:load:frame')
  })

  it('subtracts activationStart for a prerendered page, never below zero', async () => {
    const b = browser({ entries: { navigation: [{ type: 'navigate', responseStart: 12, activationStart: 50 }] } })
    const report = await load(b).report
    expect(values(report)).toMatchObject({ 'load.ttfb': 0, 'load.boot': 0, 'load.mounted': 20, 'load.frame': 150, 'load.shown': 182 })
    expect(report?.attributes.nav).toBe('prerender')
  })

  it('reports nothing when the tab was hidden before the frame was shown', async () => {
    const hiddenLater = browser()
    const timings = startLoadTimings({ win: hiddenLater.win, doc: hiddenLater.doc })
    hiddenLater.hide()
    hiddenLater.viewport.webgl = 'ready'
    hiddenLater.viewport.frames = 1
    hiddenLater.mutate()
    hiddenLater.frame()
    hiddenLater.frame()
    expect(await timings.report).toBeNull()

    expect(await load(browser({ doc: { visibilityState: 'hidden' } })).report).toBeNull()
    expect(await load(browser({ entries: { 'visibility-state': [{ name: 'hidden' }, { name: 'visible' }] } })).report).toBeNull()
  })

  it('names the browser engine in one word, never the user agent itself (TODO/perf-008)', async () => {
    const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:142.0) Gecko/20100101 Firefox/142.0'
    const b = browser()
    b.win.navigator = { ...b.win.navigator, userAgent }
    const report = await load(b).report
    expect(report?.attributes.browser).toBe('firefox')
    expect(JSON.stringify(report)).not.toContain('Mozilla')
  })

  it('reads first or repeat visit at the start, before a service worker can take over', async () => {
    const b = browser()
    const timings = load(b)
    b.win.navigator.serviceWorker.controller = {}
    expect((await timings.report)?.attributes.visit).toBe('first')
    const repeat = browser({ navigator: { serviceWorker: { controller: {} } } })
    expect((await load(repeat).report)?.attributes.visit).toBe('repeat')
  })

  it('describes the load with fixed words', async () => {
    expect((await load(browser()).report)?.attributes).toEqual({ visit: 'first', nav: 'navigate', form: 'laptop', installed: 'no', network: '4g', browser: 'unknown' })
    for (const [width, form] of [[390, 'phone'], [640, 'phone'], [641, 'tablet'], [1099, 'tablet'], [1100, 'laptop']]) {
      expect((await load(browser({ win: { innerWidth: width } })).report)?.attributes.form).toBe(form)
    }
    const app = browser({ win: { matchMedia: () => ({ matches: true }) } })
    expect((await load(app).report)?.attributes.installed).toBe('yes')
    const odd = browser({ navigator: { connection: { effectiveType: 'wifi-of-bob' } }, entries: { navigation: [{ type: 'mystery', responseStart: 1 }] } })
    expect((await load(odd).report)?.attributes).toMatchObject({ network: 'unknown', nav: 'navigate' })
  })

  /** A browser whose first-contentful-paint entry has not been delivered yet. */
  function latePaint() {
    /** @type {any[]} */
    const paint = []
    /** @type {((list: any) => void)[]} */
    const observers = []
    const b = browser({
      entries: { paint },
      win: {
        PerformanceObserver: class {
          constructor(/** @type {(list: any) => void} */ fn) {
            observers.push(fn)
          }
          observe() {}
          disconnect() {}
        },
      },
    })
    return {
      ...b,
      deliver() {
        paint.push({ name: 'first-contentful-paint', startTime: 205 })
        observers.forEach((fn) => fn({ getEntries: () => paint }))
      },
    }
  }

  it('waits for a first-contentful-paint the browser delivers after the frame is shown', async () => {
    const b = latePaint()
    const timings = load(b)
    b.hide() // after the frame was shown: the numbers are already good
    b.deliver()
    const report = await timings.report
    expect(values(report)['load.fcp']).toBe(205)
    expect(b.marks.map((m) => m.name)).toContain('warpcad:load:fcp')
  })

  it('gives up on a first-contentful-paint that never comes, and reports the rest', async () => {
    vi.useFakeTimers()
    const b = latePaint()
    const timings = load(b)
    vi.advanceTimersByTime(PAINT_GRACE_MS)
    expect(Object.keys(values(await timings.report))).toEqual(['load.ttfb', 'load.boot', 'load.mounted', 'load.frame', 'load.shown'])
  })

  it('does not throw without first-contentful-paint, effectiveType, or a navigation entry', async () => {
    const b = browser({ navigator: { connection: undefined, serviceWorker: undefined }, entries: { navigation: [], paint: [] } })
    const report = await load(b).report
    expect(Object.keys(values(report))).toEqual(['load.boot', 'load.mounted', 'load.frame', 'load.shown'])
    expect(report?.attributes).toMatchObject({ network: 'unknown', visit: 'first' })
  })

  it('reports no_frame when nothing is drawn within the first-frame timeout', async () => {
    vi.useFakeTimers()
    const b = browser()
    const timings = startLoadTimings({ win: b.win, doc: b.doc })
    timings.mounted()
    b.clock.now = FIRST_FRAME_TIMEOUT_MS + 40
    vi.advanceTimersByTime(FIRST_FRAME_TIMEOUT_MS)
    const report = await timings.report
    expect(report?.noFrame).toBe(true)
    expect(Object.keys(values(report))).not.toContain('load.frame')
    expect(b.marks.map((m) => m.name)).toContain('warpcad:load:no_frame')
  })

  it('never throws, whatever the browser lacks or breaks', async () => {
    const broken = browser({ win: { performance: undefined, MutationObserver: undefined } })
    expect(() => load(broken)).not.toThrow()
    expect(await load(broken).report).toBeNull()
    const throwing = browser()
    throwing.win.performance.mark = () => {
      throw new Error('no marks here')
    }
    expect(() => load(throwing)).not.toThrow()
    expect(() => startLoadTimings({ win: undefined, doc: undefined })).not.toThrow()
  })
})
