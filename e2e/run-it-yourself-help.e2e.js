// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * Running your own copy is reachable (`warpcad.github.io TODO/docs-064`): open `/`, open Help, find
 * **Run it yourself** in the contents and open it. A docs page only, so Chromium at the three
 * viewports; `scripts/help-run-it-yourself.spec.js` holds the commands.
 */
test.describe('Help: run it yourself', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'chromium-only: a docs page, no engine-sensitive path')

  test('opens from the contents and does not widen the page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-sheet')).toBeVisible()
    const toggle = page.getByTestId('help-contents-toggle')
    if (await toggle.isVisible()) await toggle.click()
    const entry = page.getByTestId('help-contents-run-it-yourself')
    await expect(entry).toContainText('Run it yourself')
    await entry.click()

    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'run-it-yourself')
    await expect(page.getByTestId('help-content')).toContainText('git lfs install')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  })

  test('a cold link opens it, and the connect-an-agent chooser leads to it', async ({ page }) => {
    await page.goto('/#/help/run-it-yourself')
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'run-it-yourself')
    await page.goto('/#/help/connect-an-agent')
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'connect-an-agent')
    await page.getByTestId('help-content').getByRole('link', { name: 'checkout', exact: true }).click()
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'run-it-yourself')
  })
})
