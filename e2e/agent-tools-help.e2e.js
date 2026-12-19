// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { createToolRegistry } from '../src/ai/tools/index.js'

/**
 * The agent tool reference is reachable (`warpcad.github.io TODO/docs-058`): open `/`, open Help,
 * find **Agent tool reference** in the contents, open it, and see an entry per registered tool. A
 * docs page only, so Chromium at the three viewports; `scripts/agent-tools.spec.js` holds the text
 * to the registry, this holds the page to the app.
 */
test.describe('Help: agent tool reference', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'chromium-only: a docs page, no engine-sensitive path')

  test('opens from the contents, lists every tool, and does not widen the page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-sheet')).toBeVisible()
    const toggle = page.getByTestId('help-contents-toggle')
    if (await toggle.isVisible()) await toggle.click()
    const entry = page.getByTestId('help-contents-agent-tools')
    await expect(entry).toContainText('Agent tool reference')
    await entry.click()

    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'agent-tools')
    const content = page.getByTestId('help-content')
    for (const tool of createToolRegistry().tools) {
      await expect(content.locator('h3', { hasText: tool.name }).first(), tool.name).toBeAttached()
    }
    const last = content.getByRole('heading', { name: 'Operations operate takes' })
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeVisible()
    // Wide tables scroll in their own box; the page itself never scrolls sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  })

  test('a cold link opens the reference', async ({ page }) => {
    await page.goto('/#/help/agent-tools')
    await expect(page.getByTestId('help-sheet')).toHaveAttribute('data-page', 'agent-tools')
    await expect(page.getByTestId('help-current-page')).toContainText('Agent tool reference')
  })
})
