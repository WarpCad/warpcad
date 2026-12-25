// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'
import { expectMarkerAboveAssistant } from './support/markerClear.js'

/**
 * `TODO/ai-082` — the **plumbing** of `analyse_wing`: a recorded turn (the scripted provider,
 * `src/ai/providers/scripted.js`) places an airfoil wing and a spar and calls the tool in the real
 * app at `/`. The tool runs for real, here, in the page: the vortex-lattice loads and the spar's
 * section check are computed, not recorded; the reply text is the recording. It proves the tool is
 * offered, runs through the real agent loop, leaves the document alone, that the result card marks
 * the spar root, and that the tool is listed to a WebMCP agent. It does not prove a model would
 * choose to call it, or choose a sensible span: `src/ai/tools/wing.spec.js` holds the numbers.
 *
 * Engines: all three (kernel worker, canvas, the card's marker). Viewports: the default rotation;
 * the Assistant sheet is unchanged, so no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'wing-loads.json'), 'utf8'))

/** @param {import('@playwright/test').Page} page */
async function askAboutTheSpar(page) {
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
  await page.getByTestId('ai-input').fill('The plane weighs 1 kg. Can the spar take a 4 g pull-up?')
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 60_000 })
}

test.describe('TODO/ai-082 — analyse_wing through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn asks about a 4 g pull-up: the activity row names the tool with the numbers, the reply carries them, and nothing is added', async ({ page }) => {
    await askAboutTheSpar(page)

    // The activity row names the tool and it succeeded (an error row offers a next step).
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Analysed wing/ }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    // The row's summary is the tool's own, computed in this browser: lift about 20 N a half wing, a root moment near 4 N·m.
    const summary = row.locator('[data-testid="ai-activity-summary"]')
    await expect(summary).toContainText('39.2 N')
    await expect(summary).toContainText('19.6 N a half wing')
    await expect(summary).toContainText('N·m')
    await expect(summary).toContainText('MPa')
    await expect(summary).not.toContainText(/\bsafe\b/i)

    // The reply carries the numbers with units, the assumptions and what was not checked.
    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('19.6 N on each half wing')
    await expect(reply).toContainText('4.43 N·m')
    await expect(reply).toContainText('Not checked')
    await expect(reply).not.toContainText(/\bsafe\b/i)

    // Read-only: only the wing and the spar the turn placed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  })

  test('the result card marks the spar root: Show on part draws the marker at the held end, with the peak stress as its label', async ({ page }) => {
    await askAboutTheSpar(page)
    const card = page.getByTestId('analysis-card')
    await expect(card).toBeVisible()
    await expect(card.getByTestId('analysis-number').first()).toContainText('N')
    await expect(card.getByTestId('analysis-where')).toContainText('held end')
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await expect(page.getByTestId('viewport-analysis-marker')).toContainText('MPa')
  })

  test('Show on part puts the whole marker above the Assistant sheet at Half, from Half and from Tall (ui-217)', async ({ page }) => {
    await askAboutTheSpar(page)
    const button = page.getByTestId('analysis-show-on-part')
    await button.click()
    await expectMarkerAboveAssistant(page)

    // From Tall the card drops the sheet to Half first: the framing has to read the height it lands on.
    const tall = page.getByTestId('ai-sheet-full')
    if (!(await tall.isVisible())) return
    await button.click()
    await tall.click()
    await button.click()
    await expect(page.getByTestId('ai-sheet-half')).toHaveAttribute('aria-pressed', 'true')
    await expectMarkerAboveAssistant(page)
  })

  test('Undo AI turn takes the wing and the spar back; the tool itself had changed nothing', async ({ page }) => {
    await askAboutTheSpar(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    await page.getByTestId('ai-undo-turn').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })
})
