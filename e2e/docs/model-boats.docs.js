// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { loadScene, openApp, settle, shot } from './support.js'

/**
 * Docs media for `docs/model-boats.md` (`TODO/ai-083`), played by the **scripted provider**, never a
 * model, a key or the network. The panel wears its Scripted badge, which is honest: the figures in the
 * reply are a recording of what `analyse_hull` returned for a 1.5 kg box barge with the battery 100 mm
 * behind the middle; the hull the turn placed and the waterline drawn on it are real. Laptop only.
 *
 * - "Where does it float?": the reply (`hull-reply.png`).
 * - **Show on part**: the waterline on the hull (`hull-waterline.png`).
 */

test.describe('docs: model boats', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider is dev-only: E2E_DEV=1 npm run docs:screenshots:update -- e2e/docs/model-boats.docs.js')

  test('hull-reply and hull-waterline stills', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'hull-float.json'), 'utf8'))
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, script)
    await page.context().route('https://api.anthropic.com/**', (route) => {
      throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
    })
    await openApp(page)
    await page.getByTestId('assistant-button').click()
    await expect(page.getByTestId('assistant-panel')).toBeVisible()
    const notNow = page.getByTestId('ai-card-dismiss')
    if (await notNow.isVisible()) await notNow.click()
    await page.getByTestId('ai-input').fill('All up it weighs 1.5 kg with the battery 100 mm behind the middle. Where does it float?')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
    await expect(page.getByTestId('ai-transcript')).toContainText('40.9 mm deep')
    await shot(page, 'hull-reply.png')
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__e2eWaterline.info().shown)).toBe(true)
    await shot(page, 'hull-waterline.png')
  })
})

// Not dev-only: the panel is the app's own, so it runs in the production build.
test.describe('docs: model boats, without the Assistant', () => {
  // `TODO/ui-207`: the same hull by hand, no Assistant: Analyse → Where does it float?, 1 kg, Check, Show on part.
  test('hull-panel still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await openApp(page)
    await loadScene(page, 'barge-box.ndjson', 1)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('barge-1')
    })
    const button = page.getByTestId('inspector-analyse-hull')
    await button.scrollIntoViewIfNeeded()
    await button.click()
    const weight = page.getByTestId('analysis-panel-hull-weight')
    await weight.fill('1')
    await weight.press('Enter')
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stable')
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    // `TODO/ui-213`: Show on part folds the panel; the picture is of its figures.
    await page.getByTestId('analysis-panel-fold').click()
    // The panel scrolls inside itself above the navigation controls (`TODO/ui-221`): end at its buttons.
    await page.getByTestId('analysis-panel').evaluate((node) => node.scrollTo(0, node.scrollHeight))
    await settle(page)
    await shot(page, 'hull-panel.png')
  })
})
