// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { test, expect } from '@playwright/test'

import { PRESSURE_WARNING } from '../src/ai/tools/strength.js'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ui-205` — a `check_strength` result as a **card** in the Assistant, and its **Show on part**
 * marker, driven against the real app at `/` with the scripted provider (`src/ai/providers/scripted.js`;
 * the recordings `e2e/fixtures/ai/strength-check.json` and `strength-pressure.json`). The scripted
 * turn proves the card and the marker, not that a model would call the tool.
 *
 * What it asserts: the card appears under the reply with its numbers and units; **Show on part**
 * puts a labelled marker on the view and the button reads **Hide marker**, which takes it away
 * again; editing or deleting the body, and the next turn, each take it away; the marker takes no
 * pointer events; a pressure result shows the full warning; the card never scrolls sideways; the
 * Activity row and **Undo AI turn** are still reachable with the card in the transcript (the `ui-142`
 * Half sheet); the marker sits above the sheet on a phone and a tablet.
 *
 * Engines: all three (the marker is projected from the WebGL camera; the key is kept in IndexedDB).
 * Viewports: all three, with a snapshot at each in `test-results/analysis-result-card-snapshots/`.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'analysis-result-card-snapshots')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/** @param {string} name */
const transcript = (name) => JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', `${name}.json`), 'utf8'))

/**
 * Open the app with a scripted transcript, send one message, and wait for the turn to finish.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} fixture
 * @param {string} message
 */
async function runTurn(page, fixture, message) {
  await page.addInitScript((value) => {
    /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
  }, transcript(fixture))
  await page.context().route('https://api.anthropic.com/**', (route) => {
    throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  await page.getByTestId('ai-input').fill(message)
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
  await expect(page.getByTestId('analysis-card')).toBeVisible()
}

/**
 * The running app's own document store, to edit with and to read back — never to press the button.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(api: any) => any} fn
 */
async function documentStore(page, fn) {
  const handle = await page.evaluateHandle(async () => {
    const module = await window.__e2eImport('/src/stores/document.js')
    return { store: module.useDocumentStore() }
  })
  try {
    return await handle.evaluate(fn)
  } finally {
    await handle.dispose()
  }
}

const BAR = 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?'

test.describe('TODO/ui-205 — the strength check card and its marker', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('the card appears under the reply with its numbers, units and no pass mark; Show on part marks the critical point and Hide marker removes it', async ({ page }, info) => {
    await runTurn(page, 'strength-check', BAR)
    const card = page.getByTestId('analysis-card')
    await expect(card.getByTestId('analysis-number')).toHaveText(['19.6 N', '16.3 MPa'])
    await expect(card).toContainText('PLA')
    await expect(card).toContainText('not a pass')
    await expect(page.getByTestId('viewport-analysis-marker')).toHaveCount(0)

    // At least tap size, and the card does not scroll sideways.
    const button = page.getByTestId('analysis-show-on-part')
    await expect(button).toHaveText('Show on part')
    const box = await button.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44 - 1)
    expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)

    await button.click()
    const marker = page.getByTestId('viewport-analysis-marker')
    await expect(marker).toBeVisible()
    await expect(page.getByTestId('viewport-analysis-marker-label')).toHaveText('16.3 MPa')
    await expect(button).toHaveText('Hide marker')
    // Only the camera moved: the body is still the one body, still drawn, and nothing is selected.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('inspector')).not.toHaveAttribute('data-selected-id', /.+/)
    // It takes no pointer event: a drag or pinch over it still reaches the canvas (ACCEPTANCE 7).
    expect(await marker.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none')

    // On a phone or tablet the sheet is a Half sheet over the view, and the marker sits above it.
    const ring = await marker.locator('.analysis-marker__ring').boundingBox()
    const sheet = await page.getByTestId('assistant-panel').boundingBox()
    const view = await page.getByTestId('viewport').boundingBox()
    expect(ring).not.toBeNull()
    expect(view).not.toBeNull()
    expect(ring.x).toBeGreaterThanOrEqual(view.x - 1)
    expect(ring.x + ring.width).toBeLessThanOrEqual(view.x + view.width + 1)
    expect(ring.y).toBeGreaterThanOrEqual(view.y - 1)
    if (info.project.name.includes('phone') || info.project.name.includes('tablet')) {
      expect(ring.y + ring.height).toBeLessThanOrEqual(sheet.y + 1)
    }
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-marker.png`) })

    await button.click()
    await expect(marker).toHaveCount(0)
    await expect(button).toHaveText('Show on part')
  })

  test('the marker goes when the body is edited, when it is deleted, and when the next turn starts', async ({ page }) => {
    await runTurn(page, 'strength-check', BAR)
    const button = page.getByTestId('analysis-show-on-part')
    const marker = page.getByTestId('viewport-analysis-marker')
    const id = await documentStore(page, (api) => api.store.bodies[0].id)

    await button.click()
    await expect(marker).toBeVisible()
    await documentStore(page, (api) => api.store.renameBody(api.store.bodies[0].id, 'Edited bar'))
    await expect(marker).toHaveCount(0)
    await expect(button).toHaveText('Show on part')

    await button.click()
    await expect(marker).toBeVisible()
    await documentStore(page, (api) => api.store.deleteBodies([api.store.bodies[0].id]))
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
    await expect(marker).toHaveCount(0)
    expect(id).toBeTruthy()
  })

  test('the next turn removes the marker, and the activity row and Undo AI turn are still there', async ({ page }) => {
    await runTurn(page, 'strength-check', BAR)
    const marker = page.getByTestId('viewport-analysis-marker')
    await page.getByTestId('analysis-show-on-part').click()
    await expect(marker).toBeVisible()
    await expect(page.getByTestId('ai-undo-turn')).toBeVisible()
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Checked strength/ }).first()
    await expect(row).toBeVisible()

    await page.getByTestId('ai-input').fill('And in PETG?')
    await page.getByTestId('ai-send').click()
    await expect(marker).toHaveCount(0)
  })

  test('a pressure result shows the whole fixed warning in the card, with nothing to fold it', async ({ page }, info) => {
    await runTurn(page, 'strength-pressure', 'Is this tube OK at 5 bar of air?')
    const warning = page.getByTestId('analysis-warning')
    await expect(warning).toBeVisible()
    await expect(warning).toHaveText(PRESSURE_WARNING)
    // Every word is on screen: the paragraph is not clipped by its box.
    expect(await warning.evaluate((element) => element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expect(page.getByTestId('analysis-card').locator('details, [aria-expanded]')).toHaveCount(0)
    await expect(page.getByTestId('analysis-card')).not.toContainText(/\bsafe\b/i)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-pressure.png`) })
  })
})
