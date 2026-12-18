// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, loadScene, clickViewportAt, shot } from './support.js'

/**
 * Docs media for `docs/3d-printing.md` (warpcad.github.io `TODO/docs-059`): the worked example's
 * tray for three Raspberry Pi 5 boards, too large for a 220 mm bed and then split. Following the
 * steps also checks what the page claims: the badge, the refusal of pins on the thin walls, and
 * the two files in the zip. Laptop, Chromium only.
 */
test.describe('docs media: 3D printing guide', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  /** @param {import('@playwright/test').Page} page */
  const selectTray = async (page) => {
    await openApp(page)
    await loadScene(page, 'three-pi-tray.ndjson', 1)
    await clickViewportAt(page, 0.5, 0.5)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
  }

  test('3d-printing stills', async ({ page }) => {
    await selectTray(page)
    await expect(page.getByTestId('inspector-fit-badge')).toHaveText('too large by 30 mm')
    await shot(page, '3d-printing-too-large.png')

    await page.getByTestId('op-split').click()
    await page.getByTestId('split-offset').fill('140')
    await page.getByTestId('split-apply').click()
    await expect(page.getByTestId('split-sheet')).toContainText('no room for a pin on the cut face')
    await page.getByTestId('split-joint').selectOption('tongue')
    await expect(page.getByTestId('split-piece-fit').nth(1)).toHaveAttribute('data-fit', 'fits')
    await shot(page, '3d-printing-split.png')

    await page.getByTestId('split-apply').click()
    await expect(page.getByTestId('inspector-fit-badge')).toHaveText('fits')
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-export').click()
    const download = page.waitForEvent('download')
    await page.getByTestId('export-print-pieces').click()
    expect((await download).suggestedFilename()).toBe('tray-print-pieces.zip')
    await expect(page.getByTestId('export-print-pieces-list')).toContainText('tray-a.stl')
    await expect(page.getByTestId('export-print-pieces-list')).toContainText('tray-b.stl')
    await expect(page.getByTestId('export-print-pieces-list')).toContainText('may need supports')
  })
})
