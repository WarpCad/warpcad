// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * `TODO/perf-007`: every load writes its stages to User Timing, on any build, and a test browser
 * sends no metrics anywhere. Stages depend on WebGL and layout, so this runs on all nine projects.
 */
test.describe('load timings', () => {
  test('marks each stage of a load in order, and sends nothing', async ({ page }) => {
    /** @type {string[]} */
    const reports = []
    page.on('request', (request) => {
      if (/sentry\.io|\/envelope\//.test(request.url())) reports.push(request.url())
    })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')

    const read = () =>
      page.evaluate(() => ({
        marks: Object.fromEntries(
          performance
            .getEntriesByType('mark')
            .filter((entry) => entry.name.startsWith('warpcad:load:'))
            .map((entry) => [entry.name.slice('warpcad:load:'.length), entry.startTime]),
        ),
        painted: performance.getEntriesByType('paint').some((entry) => entry.name === 'first-contentful-paint'),
      }))
    // The paint entry is delivered asynchronously, so its mark can follow `shown`.
    await expect
      .poll(async () => {
        const { marks, painted } = await read()
        return marks.shown !== undefined && (!painted || marks.fcp !== undefined)
      })
      .toBe(true)
    const { marks, painted } = await read()

    const order = [marks.ttfb, marks.boot, marks.mounted, marks.frame, marks.shown]
    expect(order.every((time) => typeof time === 'number')).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(marks.no_frame).toBeUndefined()
    if (painted) {
      expect(marks.fcp).toBeGreaterThanOrEqual(marks.ttfb)
    }
    expect(reports).toEqual([])
  })

  test('names this engine in one word from its real user agent (TODO/perf-008)', async ({ page, browserName }) => {
    await page.goto('/')
    const named = await page.evaluate(async () => {
      const { browserEngine } = await /** @type {any} */ (window).__e2eImport('/src/core/loadMetrics.js')
      return browserEngine(navigator.userAgent)
    })
    expect(named).toBe(browserName)
  })
})
