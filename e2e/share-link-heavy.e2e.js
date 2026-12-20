// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { encodeShareLink } from '../src/core/shareLink.js'

/**
 * **A heavy shared project opens without freezing the tab** (`TODO/FIND-core-123`), driven against
 * `/` with a cold open of a generated `#/share/v1/…` link, the way a link from a message opens.
 *
 * A short link can stand for a lot of work: sixty spheres, each unioned into the last, is a link of
 * about 2,100 characters and a fold of about 7 s in Node. Before this task that fold ran on the main
 * thread, so the tab stopped answering until it was done. Now the project is built in a worker of
 * its own while the opening screen stays live, with a **Cancel** button that stops the build at
 * once and shows why, with **Start WarpCad** to reach the editor.
 *
 * The link is generated here by `encodeShareLink`, the very function the app's Share sheet uses, so
 * the spec opens exactly what a sender could send.
 *
 * What is measured, not assumed:
 *
 * - **The opening screen keeps moving**: a `requestAnimationFrame` loop started at page load
 *   records the longest gap between frames while the build runs. A frozen main thread shows as a
 *   gap of seconds.
 * - **Cancel answers**: the time from the click to the stopped screen.
 * - **Make my own copy → Replace keeps moving too** (`TODO/FIND-core-129`): the copy's load takes
 *   the values the worker built for the Shared view instead of building the project again on the
 *   main thread, so the same frame-gap bound holds from the Replace tap until the editor shows it.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`, Browser Support / Responsive Layout)
 *
 * **All three engines and all three viewports**: it is a worker, WASM-free kernel work, and the
 * Shared view's layout at every width, and WebKit is where an iPhone receiving the link lives. A
 * DOM snapshot of the opening screen is taken at each project.
 *
 * Driven by hand (not here): a real phone opening such a link (`TODO/ACCEPTANCE.md` scenario 29).
 */

/** How many unions the generated project chains: seconds of kernel work, a link of ~2 kB. */
const HEAVY_UNIONS = 60

/** The longest frame gap allowed while the worker builds. A main-thread fold measured seconds. */
const MAX_FRAME_GAP_MS = 400

/** How long Cancel may take to show the stopped screen. */
const CANCEL_ANSWER_MS = 1500

/**
 * A chain of sphere unions: each new sphere is unioned into the result so far, so every union is
 * bigger than the last.
 *
 * @param {number} unions
 * @returns {object[]}
 */
function heavyRecords(unions) {
  const records = [{ id: 's0', op: 'primitive.sphere', name: 'Sphere 0', params: { diameter: 20, center: [0, 0, 10] } }]
  let previous = 's0'
  for (let index = 1; index <= unions; index += 1) {
    records.push({ id: `s${index}`, op: 'primitive.sphere', name: `Sphere ${index}`, params: { diameter: 20, center: [index * 7, (index % 3) * 5, 10] } })
    records.push({ id: `u${index}`, op: 'boolean.union', name: `Union ${index}`, target: previous, operands: [`s${index}`], consumes: [previous, `s${index}`] })
    previous = `u${index}`
  }
  return records
}

/** @returns {Promise<string>} The heavy link's hash, `#/share/v1/…`. */
async function heavyHash() {
  const url = await encodeShareLink(heavyRecords(HEAVY_UNIONS), { name: 'Chain of spheres', note: '' })
  return url.slice(url.indexOf('#'))
}

/**
 * Installed before the app loads: a frame clock whose longest gap can be reset and read, and the
 * moment the opening screen first appeared.
 */
const FRAME_CLOCK = () => {
  const clock = /** @type {any} */ (window).__frames = { last: 0, maxGap: 0, openingAt: null, cancelSeen: false }
  const tick = (/** @type {number} */ now) => {
    if (clock.last !== 0) clock.maxGap = Math.max(clock.maxGap, now - clock.last)
    clock.last = now
    if (clock.openingAt === null && document.querySelector('[data-testid="shared-opening"]')) clock.openingAt = now
    if (document.querySelector('[data-testid="shared-cancel"]')) clock.cancelSeen = true
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

/** @param {import('@playwright/test').Page} page */
const frames = (page) => page.evaluate(() => ({ ...(/** @type {any} */ (window).__frames) }))

/** @param {import('@playwright/test').Page} page */
const resetFrameGap = (page) =>
  page.evaluate(() => {
    const clock = /** @type {any} */ (window).__frames
    clock.maxGap = 0
    clock.last = 0
  })

test.describe('a heavy share link (TODO/FIND-core-123)', () => {
  // The old main-thread fold could hold the tab for many seconds; give a red run room to say so.
  test.setTimeout(90_000)

  test('opens on a live screen with Cancel; Cancel answers, says why, and Start WarpCad reaches the editor', async ({ page }, info) => {
    const hash = await heavyHash()
    expect(hash.length).toBeLessThan(4000)
    await page.addInitScript(FRAME_CLOCK)
    const startedAt = Date.now()
    await page.goto(`/${hash}`)

    // Wait for the first of: Cancel on the opening screen (the fix), or the link done opening
    // either way (the freeze ran to its end). On a frozen tab this waits out the freeze.
    await page.waitForFunction(
      () => {
        const state = document.querySelector('[data-testid="shared-view"]')?.getAttribute('data-state')
        return document.querySelector('[data-testid="shared-cancel"]') !== null || state === 'ready' || state === 'incomplete'
      },
      undefined,
      { timeout: 80_000, polling: 100 }
    )
    const before = await frames(page)
    const state = await page.getByTestId('shared-view').getAttribute('data-state')
    info.annotations.push({
      type: 'heavy-link',
      description: `link ${hash.length} chars; state ${state} after ${Date.now() - startedAt} ms; opening screen painted: ${before.openingAt !== null}; longest frame gap so far ${Math.round(before.maxGap)} ms; Cancel seen: ${before.cancelSeen}`,
    })

    // The opening screen, with Cancel at tap size, while the worker builds.
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'opening')
    const cancel = page.getByTestId('shared-cancel')
    await expect(cancel).toBeVisible()
    const box = await cancel.boundingBox()
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)

    // It keeps moving: no long frame gap while the build runs.
    await resetFrameGap(page)
    await page.waitForTimeout(1500)
    const during = await frames(page)
    info.annotations.push({ type: 'frame-gap', description: `longest frame gap while building: ${Math.round(during.maxGap)} ms` })
    expect(during.maxGap).toBeLessThan(MAX_FRAME_GAP_MS)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'opening')
    await expect(page.getByTestId('shared-view')).toHaveScreenshot('share-link-heavy-opening.png', { maxDiffPixelRatio: 0.02 })

    // Cancel answers at once and says why.
    const clickedAt = Date.now()
    await cancel.click()
    const stopped = page.getByTestId('shared-incomplete')
    await expect(stopped).toBeVisible()
    const answerMs = Date.now() - clickedAt
    info.annotations.push({ type: 'cancel', description: `Cancel answered in ${answerMs} ms` })
    expect(answerMs).toBeLessThan(CANCEL_ANSWER_MS)
    await expect(stopped).toHaveAttribute('data-reason', 'cancelled')
    await expect(stopped).toContainText('Opening stopped')
    await expect(stopped).not.toContainText('looks incomplete')

    // ...and offers the editor, with nothing of the shared project in it.
    await page.getByTestId('shared-start').click()
    await expect(page.getByTestId('app-header')).toBeVisible()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
    expect(new URL(page.url()).hash).toBe('')
  })

  test('Make my own copy → Replace loads the heavy project without freezing the tab (TODO/FIND-core-129)', async ({ page }, info) => {
    test.setTimeout(150_000)
    await page.addInitScript(FRAME_CLOCK)
    // Something of the person's own first, so the copy asks **Replace the project?**: a light link's
    // copy, opened into the empty editor.
    const light = await encodeShareLink(heavyRecords(1), { name: 'Two spheres', note: '' })
    await page.goto(`/${light.slice(light.indexOf('#'))}`)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await page.getByTestId('shared-copy').click()
    await expect(page.getByTestId('shared-view')).toHaveCount(0)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

    // The heavy link, pasted into the open tab, built in the worker as before.
    const hash = await heavyHash()
    await page.evaluate((next) => {
      window.location.hash = next
    }, hash)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready', { timeout: 80_000 })
    await page.getByTestId('shared-copy').click()
    await expect(page.getByTestId('file-open-confirm')).toBeVisible()

    // Replace, and the frame clock from the tap until the editor holds the copy.
    await resetFrameGap(page)
    const tappedAt = Date.now()
    await page.getByTestId('file-open-confirm-replace').click()
    await expect(page.getByTestId('shared-view')).toHaveCount(0, { timeout: 80_000 })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1', { timeout: 80_000 })
    await expect(page.getByTestId('file-open-pending')).toHaveCount(0, { timeout: 80_000 })
    // A few frames after the load, so a gap that ended with it is counted.
    await page.waitForTimeout(300)
    const after = await frames(page)
    info.annotations.push({
      type: 'copy-frame-gap',
      description: `Replace to editor ${Date.now() - tappedAt} ms; longest frame gap ${Math.round(after.maxGap)} ms`,
    })
    expect(after.maxGap).toBeLessThan(MAX_FRAME_GAP_MS)
  })

  test('a light link still opens straight into the Shared view through the worker', async ({ page }) => {
    const url = await encodeShareLink(heavyRecords(1), { name: 'Two spheres', note: '' })
    await page.goto(`/${url.slice(url.indexOf('#'))}`)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await expect(page.getByTestId('shared-title')).toHaveText('Two spheres')
    await expect(page.getByTestId('shared-cancel')).toHaveCount(0)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })
})
