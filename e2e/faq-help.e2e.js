// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * The FAQ is reachable (`warpcad.github.io TODO/docs-062`): open `/`, open Help, find **Frequently
 * asked questions** in the contents and open it. A docs page only, so Chromium at the three
 * viewports; `scripts/help-faq.spec.js` holds the answers, this holds the page to the app.
 */
test.describe('Help: frequently asked questions', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'chromium-only: a docs page, no engine-sensitive path')

  test('opens from the contents, asks eight questions, and does not widen the page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-sheet')).toBeVisible()
    const toggle = page.getByTestId('help-contents-toggle')
    if (await toggle.isVisible()) await toggle.click()
    const entry = page.getByTestId('help-contents-faq')
    await expect(entry).toContainText('Frequently asked questions')
    await entry.click()

    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'faq')
    const content = page.getByTestId('help-content')
    await expect(content.locator('h2')).toHaveCount(8)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  })

  test('a cold link opens it, and an answer leads to its full page', async ({ page }) => {
    await page.goto('/#/help/faq')
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'faq')
    await page.getByTestId('help-content').getByRole('link', { name: 'Importing a model file' }).click()
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'import')
  })
})
