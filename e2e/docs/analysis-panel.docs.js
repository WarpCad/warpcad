// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { endMovie, loadScene, openApp, settle, shot, startMovie } from './support.js'

/**
 * Docs media for the Inspector's **Analyse** section and the analysis panel (`TODO/ui-206`), embedded in
 * `docs/strength-checks.md`, "Will it tip over?" → **Without the Assistant**: the 60 × 60 × 200 mm tower
 * (`e2e/docs/fixtures/tower.ndjson`), Analyse → Will it tip? (`tipping-panel.png`, and the movie
 * `tipping-panel`: Will it tip?, Show on part, Tilt it). No provider and no key: it is the app's own
 * panel, so it runs in the production build. Laptop only.
 */

/**
 * Select the tower and open Analyse → Will it tip? from the Inspector, as the docs' steps do.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openTipping(page) {
  await openApp(page)
  await loadScene(page, 'tower.ndjson', 1)
  await page.evaluate(async () => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    useSelectionStore().select('tower-1')
  })
  const button = page.getByTestId('inspector-analyse-tipping')
  await button.scrollIntoViewIfNeeded()
  await button.click()
  await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')
}

test.describe('docs media: Will it tip?, without the Assistant', () => {
  test('tipping-panel still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await openTipping(page)
    await shot(page, 'tipping-panel.png')
  })

  test('tipping-panel', { tag: '@movie' }, async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await openApp(page)
    await loadScene(page, 'tower.ndjson', 1)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('tower-1')
    })
    await settle(page)
    await startMovie(page, 'tipping-panel')
    const button = page.getByTestId('inspector-analyse-tipping')
    await button.scrollIntoViewIfNeeded()
    await page.waitForTimeout(900)
    await button.click()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')
    await page.waitForTimeout(1800)
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await page.waitForTimeout(2000)
    await page.getByTestId('analysis-panel-tilt-it').click()
    await expect(page.getByTestId('tilt-panel')).toBeVisible()
    await page.waitForTimeout(2200)
    await endMovie(page, 'tipping-panel', { fps: 8, width: 720 })
  })
})
