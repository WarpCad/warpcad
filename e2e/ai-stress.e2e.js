// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-080` — the **plumbing** of `analyse_stress`: a recorded turn (the scripted provider,
 * `src/ai/providers/scripted.js`) places a bar and calls the tool in the real app at `/`. The solve
 * runs for real, in the analysis worker, so the activity row's numbers are computed here, not
 * recorded; the reply is the recording. Then **Show on part** on the result card colours the bar
 * (`render-012`) and the legend reads in MPa. It proves the tool is offered, runs through the real
 * agent loop and the worker, and that its field reaches the view; it does not prove a model would
 * choose to call it. `src/ai/tools/stress.spec.js` holds the tool's own numbers.
 *
 * Engines: all three (a worker, a typed-array transfer, a WebGL result). Viewports: the default
 * rotation; the Assistant sheet is unchanged, so no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'stress-analysis.json'), 'utf8'))

test.describe('TODO/ai-080 — analyse_stress through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn analyses a clamped bar: the activity row names the analysis with its peak, the reply gives MPa, and Show on part colours the bar', async ({ page }) => {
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

    await page.getByTestId('ai-input').fill('Clamp this bar at the left end, put 20 N down on the right end, and show me the stress in PLA.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 60_000 })

    // The activity row names the analysis and it succeeded (an error row offers a next step).
    const transcriptPanel = page.getByTestId('ai-transcript')
    const row = transcriptPanel.locator('[data-testid^="ai-activity-"]').filter({ hasText: /Analysed stress/ }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    // The row's summary is the tool's own, computed in this browser's worker.
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('MPa')
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('9.89 MPa')
    // No pass mark on a margin.
    await expect(row).toHaveAttribute('data-check', '')

    // The reply carries the numbers with units, the cross-check, the assumptions and what was not checked.
    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('9.89 MPa')
    await expect(reply).toContainText('12 MPa')
    await expect(reply).toContainText('Not checked')
    await expect(reply).not.toContainText(/\bsafe\b/i)

    // The result card: titled for the analysis, and Show on part colours the bar with a legend in MPa.
    const card = page.getByTestId('analysis-card').first()
    await expect(card).toBeVisible()
    await expect(card).toContainText('Stress analysis')
    await card.getByTestId('analysis-show-on-part').click()
    await expect(card).toHaveAttribute('data-shown', 'true')
    const legend = page.getByTestId('result-legend')
    await expect(legend).toBeVisible()
    await expect(page.getByTestId('result-legend-max')).toContainText('MPa')

    // Read-only: only the bar the turn placed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })

  test('TODO/ai-088: Stop on the next request leaves the finished turn’s row, card and Show on part as they were', async ({ page }) => {
    // The same recording, then a second request: one more solve that finishes, then one on a mesh at the cell cap, so Stop
    // lands while it works.
    const solve = script.turns[1]
    const call = solve.calls[0]
    const finer = { text: 'Again, on a finer mesh.', calls: [{ ...call, input: { ...call.input, cellCount: 100_000 } }] }
    const again = { ...script, turns: [...script.turns, solve, finer] }
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, again)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await clickAssistant(page)
    const panel = page.getByTestId('assistant-panel')
    await page.getByTestId('ai-input').fill('Show me the stress in this bar.')
    await page.getByTestId('ai-send').click()
    await expect(panel).toHaveAttribute('data-running', 'false', { timeout: 60_000 })
    const rows = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"][data-status]').filter({ hasText: /Analysed stress/ })
    await expect(rows.first()).toHaveAttribute('data-status', 'ok')
    await expect(page.getByTestId('analysis-card')).toHaveCount(1)

    await page.getByTestId('ai-input').fill('Do that again, finer.')
    await page.getByTestId('ai-send').click()
    await expect(rows.nth(2)).toHaveAttribute('data-status', 'running', { timeout: 30_000 })
    await page.getByTestId('ai-stop').click()
    await expect(panel).toHaveAttribute('data-running', 'false', { timeout: 60_000 })

    await expect(rows.nth(1)).toHaveAttribute('data-status', 'discarded')
    await expect(rows.nth(1)).toContainText('not kept')
    // The solve Stop interrupted says it was cancelled, as before.
    await expect(rows.nth(2)).toHaveAttribute('data-status', 'error')
    await expect(rows.first()).toHaveAttribute('data-status', 'ok')
    await expect(rows.first()).not.toContainText('not kept')
    await expect(page.getByTestId('analysis-card')).toHaveCount(1)
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('analysis-card')).toHaveAttribute('data-shown', 'true')
    await expect(page.getByTestId('result-legend')).toBeVisible()
  })
})
