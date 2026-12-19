// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * The examples gallery and the four tutorials are reachable, and the gallery's links open
 * (`warpcad.github.io TODO/docs-061`): open `/`, open Help, follow the contents, then follow each
 * **Open … in WarpCad** link and see the model in the Shared view. The links name app.warpcad.com,
 * so the spec opens their `#` part on the build under test. Chromium at the three viewports: a docs
 * page and a route `share-link.e2e.js` already covers on every engine.
 */
test.describe('Help: examples and tutorials', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'chromium-only: docs pages, no engine-sensitive path')

  /** Each link's text, the title the Shared view shows, and the bodies in the model. */
  const EXAMPLES = [
    ['Open the Pi 5 case in WarpCad', 'Raspberry Pi 5 case', 2],
    ['Open the traced part in WarpCad', 'Part traced from a photo', 1],
    ['Open the wall bracket in WarpCad', 'Wall bracket', 1],
    ['Open the jar and lid in WarpCad', 'Jar with a screw lid', 2],
    ['Open the phone holder in WarpCad', 'Dovetail phone holder', 1],
    ['Open the planetary gear set in WarpCad', 'Planetary gear set', 1],
  ]

  /** @param {import('@playwright/test').Page} page @param {string} slug */
  async function openFromContents(page, slug) {
    const toggle = page.getByTestId('help-contents-toggle')
    const entry = page.getByTestId(`help-contents-${slug}`)
    if (!(await entry.isVisible()) && (await toggle.isVisible())) await toggle.click()
    await entry.click()
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', slug)
  }

  test('the contents open the gallery and each tutorial, without widening the page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    for (const slug of ['examples', 'tutorial-pi-case', 'tutorial-trace-a-photo', 'tutorial-variable-bracket', 'tutorial-threaded-jar']) {
      await openFromContents(page, slug)
      const content = page.getByTestId('help-content')
      await expect(content.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    }
  })

  test('every gallery link opens its model', async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto('/#/help/examples')
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'examples')
    const content = page.getByTestId('help-content')
    const hashes = []
    for (const [text] of EXAMPLES) {
      const href = await content.getByRole('link', { name: text }).getAttribute('href')
      expect(href, text).toContain('https://app.warpcad.com/#/share/v1/')
      hashes.push(new URL(/** @type {string} */ (href)).hash)
    }
    for (const [i, [, title, bodies]] of EXAMPLES.entries()) {
      // A fresh document each time, as a link from outside arrives.
      await page.goto('about:blank')
      await page.goto(`/${hashes[i]}`)
      await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
      await expect(page.getByTestId('shared-title')).toHaveText(/** @type {string} */ (title))
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(bodies), { timeout: 60_000 })
    }
  })
})
