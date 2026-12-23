// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-085` — the **plumbing** of `analyse_tipping`: a recorded turn (the scripted provider,
 * `src/ai/providers/scripted.js`) places a 60 x 60 x 200 mm box standing on its end and calls the tool
 * in the real app at `/`. The tool runs for real, here, in the page: the tip angle, the edge and the
 * summary are computed, not recorded; the reply text is the recording. It proves the tool is offered,
 * runs through the real agent loop, names itself in the activity row, and leaves the document alone.
 * It does not prove a model would choose it over `measure`: `src/ai/tools/tipping.spec.js` holds the
 * numbers.
 *
 * Engines: the default rotation (plain math, no WebGL of its own). The Assistant sheet is unchanged, so
 * no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'tipping-box.json'), 'utf8'))

/** @param {import('@playwright/test').Page} page */
async function askAboutTipping(page) {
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
  await page.getByTestId('ai-input').fill('Make a box 60 by 60 by 200 mm standing on its end. How far can I tilt it before it falls over?')
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 60_000 })
}

test.describe('TODO/ai-085 — analyse_tipping through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn asks how far a tall box can tip: the activity row names the tool with the figure, the reply carries it, and only the box is added', async ({ page }) => {
    await askAboutTipping(page)

    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Checked tipping/ }).first()
    await expect(row).toBeVisible()
    // The row's summary is the tool's own, computed in this browser.
    const summary = row.locator('[data-testid="ai-activity-summary"]')
    await expect(summary).toContainText('tips at 16.7')
    await expect(summary).toContainText('towards −Y')
    await expect(summary).toContainText('Friction was not checked')

    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('16.7 degrees')
    await expect(reply).toContainText('Not checked')

    // Read-only: only the box the turn placed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })

  test('Undo AI turn takes the box back; the tool itself had changed nothing', async ({ page }) => {
    await askAboutTipping(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await page.getByTestId('ai-undo-turn').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })
})
