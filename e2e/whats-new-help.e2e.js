// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * What's new is reachable (`warpcad.github.io TODO/docs-063`): the address warpcad.com links opens it,
 * and the contents list it. A docs page only, so Chromium at the three viewports;
 * `scripts/whats-new.spec.js` holds the releases.
 */
test.describe("Help: What's new", () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'chromium-only: a docs page, no engine-sensitive path')

  test('a cold link opens it, newest first, without widening the page, and a new feature leads to its page', async ({ page }) => {
    await page.goto('/#/help/whats-new')
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'whats-new')
    const content = page.getByTestId('help-content')
    await expect(content.locator('h2').filter({ hasText: '1.33.0' })).toBeVisible()
    await expect(content.locator('h2').last()).toContainText('1.29.0')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    await content.getByRole('link', { name: 'save a project as a GitLab snippet' }).click()
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'sharing')
  })

  test('the contents list it', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-sheet')).toBeVisible()
    const toggle = page.getByTestId('help-contents-toggle')
    if (await toggle.isVisible()) await toggle.click()
    await page.getByTestId('help-contents-whats-new').click()
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'whats-new')
  })
})
