// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-077` — the **plumbing** of `list_print_materials`: a recorded turn (the scripted
 * provider, `src/ai/providers/scripted.js`) calls the tool in the real app at `/`, and the
 * Assistant shows the activity row and the reply. It proves the tool is offered and runs through
 * the real agent loop, not that a model would choose to call it; the figures in the reply are a
 * recording, and `src/ai/tools/materials.spec.js` holds the tool's own numbers.
 *
 * Engines: all three (the Assistant path stores its key in IndexedDB, as `ai-scripted.e2e.js`).
 * Viewports: the default rotation; the Assistant sheet is unchanged, so no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'strength-materials.json'), 'utf8'))

test.describe('TODO/ai-077 — list_print_materials through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn reads the material table: an activity row names the tool, the reply gives ranges with units', async ({ page }) => {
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

    await page.getByTestId('ai-input').fill('Compare PLA and PETG for a part loaded across its layers.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })

    // The activity row names the tool and it succeeded (an error row would say so).
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /list_print_materials|print materials/i }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    // The reply carries ranges, units, and which figure is least certain.
    const transcript = page.getByTestId('ai-transcript')
    await expect(transcript).toContainText('25 to 49 MPa')
    await expect(transcript).toContainText('55 to 60 °C')
    await expect(transcript).toContainText('least certain')
    // Read-only: nothing in the document changed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })
})
