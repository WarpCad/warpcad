// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'
import { expectMarkerAboveAssistant } from './support/markerClear.js'

/**
 * `TODO/ai-083` — the **plumbing** of `analyse_hull`: a recorded turn (the scripted provider,
 * `src/ai/providers/scripted.js`) places a box-barge hull and calls the tool in the real app at `/`.
 * The tool runs for real, here, in the page: the floating position, the stability and the waterline
 * are computed, not recorded; the reply text is the recording. It proves the tool is offered, runs
 * through the real agent loop, leaves the document alone, that the result card's **Show on part**
 * draws the waterline on the hull (the outline's points land on the screen, at every viewport), and
 * that the tool is listed to a WebMCP agent (`e2e/webmcp.e2e.js`). It does not prove a model would
 * choose to call it or ask where the battery is: `src/ai/tools/hull.spec.js` holds the numbers.
 *
 * Engines: all three (canvas, the line drawn in WebGL). Viewports: the waterline drawing at all
 * three; the Assistant sheet is unchanged, so no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'hull-float.json'), 'utf8'))

/** @param {import('@playwright/test').Page} page */
async function askAboutTheHull(page) {
  await page.addInitScript((value) => {
    /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
  }, script)
  await page.context().route('https://api.anthropic.com/**', (route) => {
    throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  await page.getByTestId('ai-input').fill('All up it weighs 1.5 kg with the battery 100 mm behind the middle. Where does it float?')
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 60_000 })
}

test.describe('TODO/ai-083 — analyse_hull through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn asks where the boat floats: the activity row names the tool with the numbers, the reply carries them, and only the hull is added', async ({ page }) => {
    await askAboutTheHull(page)

    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Analysed hull/ }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    // The row's summary is the tool's own, computed in this browser.
    const summary = row.locator('[data-testid="ai-activity-summary"]')
    await expect(summary).toContainText('draught 40.9 mm')
    await expect(summary).toContainText('Stable (GM 24.6 mm)')
    await expect(summary).toContainText('-x end 19.4 mm lower')
    await expect(summary).toContainText('must be sealed')

    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('40.9 mm deep')
    await expect(reply).toContainText('stable')
    await expect(reply).toContainText('1.54 knots')
    await expect(reply).toContainText('Not checked')

    // Read-only: only the hull the turn placed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })

  test('the result card draws the waterline: Show on part puts the outline and a draught label on the hull, and pressing again takes them off', async ({ page }) => {
    await askAboutTheHull(page)
    const card = page.getByTestId('analysis-card')
    await expect(card).toBeVisible()
    await expect(card).toContainText('Hull waterline')
    await expect(card.getByTestId('analysis-number').first()).toContainText('mm')
    await expect(card.getByTestId('analysis-where')).toContainText('stable')
    await expect(card.getByTestId('analysis-note')).toContainText('must be sealed')
    expect(await page.evaluate(() => /** @type {any} */ (window).__e2eWaterline.info().shown)).toBe(false)

    const button = page.getByTestId('analysis-show-on-part')
    await button.click()
    const marker = page.getByTestId('viewport-analysis-marker')
    await expect(marker).toBeVisible()
    await expect(marker).toContainText('draught')
    await expect(marker).toHaveAttribute('aria-label', /^Waterline: /)
    // `TODO/ui-218`: the ring and its draught label are clear of the sheet, not on its edge.
    await expectMarkerAboveAssistant(page)
    // The outline is drawn, and its points land on the screen with the camera the person sees.
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__e2eWaterline.info().shown)).toBe(true)
    const info = await page.evaluate(() => /** @type {any} */ (window).__e2eWaterline.info())
    expect(info.loops).toBe(1)
    expect(info.points).toBeGreaterThanOrEqual(5)
    expect(info.onScreen).toBe(info.points)
    // A 400 mm hull framed in the view reads as a real outline, not a dot.
    expect(Math.max(...info.spanPx)).toBeGreaterThan(40)
    // The camera moved only to frame the hull: the selection and the body count are untouched.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')

    await button.click()
    await expect(marker).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__e2eWaterline.info().shown)).toBe(false)
  })

  test('Undo AI turn takes the hull back; the tool itself had changed nothing', async ({ page }) => {
    await askAboutTheHull(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await page.getByTestId('ai-undo-turn').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })
})
