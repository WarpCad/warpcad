// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-081` — the **plumbing** of `lighten_part`: a recorded turn (the scripted provider,
 * `src/ai/providers/scripted.js`) places a block and calls the tool in the real app at `/`. The
 * optimisation runs for real, in the analysis worker, so the activity row and the new body are
 * computed here, not recorded; the reply is the recording. It proves the tool is offered, runs
 * through the real agent loop and the worker, lands one new mesh body beside a hidden original,
 * and that **Undo AI turn** takes it back. It does not prove a model would choose to call it.
 * `src/ai/tools/lighten.spec.js` holds the tool's own numbers.
 *
 * Engines: all three (a worker, a typed-array transfer, a WebGL result). Viewports: the default
 * rotation; the Assistant sheet is unchanged, so no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'lighten-part.json'), 'utf8'))

test.describe('TODO/ai-081 — lighten_part through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn lightens a block: the activity row names it, the reply gives grams, one new body appears, and Undo AI turn restores the original', async ({ page }) => {
    test.setTimeout(240_000)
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

    await page.getByTestId('ai-input').fill('Lighten this bracket to 40 % of its volume. Keep the screw faces and the shelf face. It prints with the back face on the bed.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 200_000 })

    // The activity row names the part it lightened and succeeded (an error row offers a next step).
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Lightened/ }).first()
    await expect(row).toBeVisible()
    await expect(row).toContainText('Lightened Cube 1')
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    // The row's summary is the tool's own, computed in this browser's worker.
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('44.6 g to 17.9 g')
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('MPa')
    await expect(row).toHaveAttribute('data-check', '')

    // The reply carries grams before and after, the assumptions and what was not checked.
    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('44.6 g')
    await expect(reply).toContainText('17.9 g')
    await expect(reply).toContainText('Not checked')
    await expect(reply).not.toContainText(/\bsafe\b/i)

    // The original stays, hidden, and one new body stands beside it.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')

    // Undo AI turn takes the whole turn back: the new body goes and the original is whole again.
    await page.getByTestId('ai-undo-turn').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })

  test('the lightened body survives a reload: the asset is saved with the project and restored with it', async ({ page }) => {
    test.setTimeout(240_000)
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, script)
    await page.context().route('https://api.anthropic.com/**', (route) => {
      throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
    })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await clickAssistant(page)
    await page.getByTestId('ai-input').fill('Lighten this bracket to 40 % of its volume. Keep the screw faces and the shelf face. It prints with the back face on the bed.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 200_000 })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    await expect(page.getByTestId('save-status')).toHaveAttribute('data-tone', 'saved', { timeout: 15_000 })

    const bodies = async () => {
      await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="scene-bodies"] li')].every((node) => node.hasAttribute('data-body-volume')))
      return page.$$eval('[data-testid="scene-bodies"] li', (nodes) =>
        nodes.map((node) => ({ name: node.getAttribute('data-body-name'), op: node.getAttribute('data-body-op'), bounds: node.getAttribute('data-body-bounds'), volume: node.getAttribute('data-body-volume') })),
      )
    }
    const before = await bodies()
    expect(before).toHaveLength(2)

    await page.reload()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    expect(await bodies()).toEqual(before)
  })
})
