// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { opsMember } from './support/opsMember.js'

/**
 * `TODO/FIND-core-111`: faces that miss flush by under 0.01 mm count as flush, so Subtract cuts
 * through instead of leaving a skin as thick as the miss. Driven against `/`, the running app.
 *
 * The scene is `testing-057`'s case (`e2e/fixtures/cubes-near-flush.ndjson`, opened through
 * File > Open): two 40 mm cubes overlapping 20 mm in X, the second 0.001 mm off in Y. Then, the
 * way a user would: tap the base's row in Objects, tick the tool, press Subtract, and read the
 * result's Size in the Inspector. Before the rule it read X 40 (a 0.001 mm skin ran the full
 * width); now it reads 20.
 *
 * Viewports: all three. Engines: all three (a Subtract round trip through the kernel worker and
 * WebGL, `CLAUDE.md` Browser Support). Firefox may fail at launch in this sandbox
 * (`TROUBLESHOOTING.md`, 2026-09-17).
 */

const FIXTURE = join(process.cwd(), 'e2e', 'fixtures', 'cubes-near-flush.ndjson')

/** @param {import('@playwright/test').Page} page */
const viewport = (page) => page.getByTestId('viewport')

test.beforeEach(async ({ page }) => {
  // No File System Access API, so File > Open falls back to the plain <input type=file> chooser.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true })
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true })
  })
  await page.goto('/')
  await expect(viewport(page)).toBeVisible()
})

/** @param {import('@playwright/test').Page} page */
async function openScene(page) {
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  const chooser = await chooserEvent
  await chooser.setFiles({ name: 'cubes-near-flush.ndjson', mimeType: 'text/plain', buffer: readFileSync(FIXTURE) })
  await expect(viewport(page)).toHaveAttribute('data-body-count', '2')
}

/**
 * Show the Objects list, opening the Inspector sheet first where this viewport keeps it closed.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openObjectList(page) {
  const list = page.getByTestId('object-list')
  if (await list.isVisible()) return
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
    await expect(inspector).toHaveAttribute('data-open', 'true')
  }
  if (!(await list.isVisible())) await page.getByTestId('inspector-objects-header').click()
  await expect(list).toBeVisible()
}

test('Subtract with a tool 0.001 mm off flush cuts through: Size X reads 20, not 40', async ({ page }) => {
  await openScene(page)

  // Base first (a tap on its row), then the tool (its tick): the first picked is the base.
  await openObjectList(page)
  await page.getByTestId('objects-row-base').click()
  await expect(viewport(page)).toHaveAttribute('data-selected-id', 'base')
  await openObjectList(page)
  await page.getByTestId('objects-check-tool').click()
  await expect(viewport(page)).toHaveAttribute('data-selected-count', '2')

  await (await opsMember(page, 'operation-subtract')).click()
  await expect(page.getByTestId('operation-pending')).toHaveCount(0, { timeout: 20_000 })
  const cut = page.locator('[data-testid="scene-bodies"] li[data-body-op="boolean.subtract"]')
  await expect(cut).toHaveCount(1, { timeout: 20_000 })
  await expect(viewport(page)).toHaveAttribute('data-body-count', '1')
  const id = /** @type {string} */ (await cut.getAttribute('data-body-id'))

  // The flush volume: half the base, 20 × 40 × 40, with no 0.001 mm skin left on.
  await expect(cut).toHaveAttribute('data-body-volume', /.+/, { timeout: 30_000 })
  expect(Number(await cut.getAttribute('data-body-volume'))).toBeCloseTo(32000, 1)

  await openObjectList(page)
  await page.getByTestId(`objects-row-${id}`).click()
  await expect(viewport(page)).toHaveAttribute('data-selected-id', id)
  await expect(page.getByTestId('inspector-size-x')).toHaveValue('20')
  await expect(page.getByTestId('inspector-size-y')).toHaveValue('40')
  await expect(page.getByTestId('inspector-size-z')).toHaveValue('40')
})
