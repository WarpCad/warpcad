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
 * through the real agent loop and the worker, cuts its pockets in the block's own place
 * (`TODO/FIND-ai-086`), and that **Undo AI turn** takes them back; and that a block whose kept face is in the
 * way gets a mesh, with the reason, that survives a reload. It does not prove a model would choose to call it.
 * `src/ai/tools/lighten.spec.js` holds the tool's own numbers.
 *
 * Engines: all three (a worker, a typed-array transfer, a WebGL result). Viewports: the default
 * rotation; the Assistant sheet is unchanged, so no new snapshot.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'lighten-part.json'), 'utf8'))

/** The same turn with a side kept that every straight pocket would go through, so a mesh lands. */
const meshScript = JSON.parse(JSON.stringify(script))
meshScript.turns[1].calls[0].input.keep = [{ side: 'plusY' }, { side: 'minusX' }]
meshScript.turns[2].text = 'Cube 1 is now 17.6 g, down from 44.6 g in PLA. It is a mesh, not editable: the side to keep is in the way of straight pockets.'

/**
 * Coarser cells for the search for pockets: the optimiser, the fit and both stress checks still run, for seconds.
 *
 * @param {import('@playwright/test').Page} page
 */
const coarsePockets = (page) =>
  page.evaluate(async () => {
    const { setAnalysisClientDependencies } = await /** @type {any} */ (window).__e2eImport('/src/core/analysis/analysisClient.js')
    setAnalysisClientDependencies({ pocketOptions: { designCellMm: 1.25, iterations: 40, checkCells: 6000 } })
  })

test.describe('TODO/ai-081 — lighten_part through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn lightens a block: the activity row names it, the reply gives grams, its pockets are cut in place, and Undo AI turn restores the original', async ({ page }) => {
    test.setTimeout(240_000)
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, script)
    await page.context().route('https://api.anthropic.com/**', (route) => {
      throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
    })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await coarsePockets(page)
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
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText(/Editable: \d+ pockets? in one sketch/)
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('44.6 g to 17.6 g')
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('MPa')
    await expect(row).toHaveAttribute('data-check', '')

    // The reply carries grams before and after, the assumptions and what was not checked.
    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('44.6 g')
    await expect(reply).toContainText('17.6 g')
    await expect(reply).toContainText('Not checked')
    await expect(reply).not.toContainText(/\bsafe\b/i)

    // One body, cut in the block's own place: nothing hidden beside it.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.locator('[data-testid="scene-bodies"] li')).toHaveAttribute('data-body-op', 'boolean.subtract')

    // Undo AI turn takes the whole turn back, the block it placed included.
    await page.getByTestId('ai-undo-turn').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })

  test('a side to keep in the way of straight pockets: a mesh lands beside the hidden block, the row says why, and it survives a reload', async ({ page }) => {
    test.setTimeout(240_000)
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, meshScript)
    await page.context().route('https://api.anthropic.com/**', (route) => {
      throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
    })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await coarsePockets(page)
    await clickAssistant(page)
    await page.getByTestId('ai-input').fill('Lighten this bracket to 40 % of its volume. Keep the screw faces and the shelf face. It prints with the back face on the bed.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 200_000 })
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Lightened/ }).first()
    await expect(row.locator('[data-testid="ai-activity-summary"]')).toContainText('A mesh, not editable: a face that must stay is in the way of pockets cut straight through.')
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
