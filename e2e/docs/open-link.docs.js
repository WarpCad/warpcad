// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, shot } from './support.js'

/**
 * Docs media for `docs/sharing.md` (`TODO/ui-191`): **File ▾ → Open link…** at phone width, with a gist link in its
 * field and the Paste button beside Cancel and Open. Phone only, Chromium only, like every docs still.
 */
test.describe('docs media: Open link', () => {
  test.skip(({ viewport }) => viewport?.width !== 390, 'phone only')

  test('open-link.png: the Open link dialog holding a gist link', async ({ page }) => {
    await openApp(page)
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-open-link').click()
    await expect(page.getByTestId('open-link-dialog')).toBeVisible()
    const field = page.getByTestId('open-link-input')
    await field.fill('https://app.warpcad.com/#/gist/4f9c2a7d1b8e4c0f9a3d5e6b7c8d9e0f')
    await field.blur()
    await shot(page, 'open-link.png')
  })
})
