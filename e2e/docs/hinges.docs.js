// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, startMovie, endMovie, humanDrag, shot, settle } from './support.js'

/**
 * Docs media for `docs/hinges.md` (`TODO/ui-165`): the Inspector for a placed bolted clevis pivot
 * as a still, and a movie of dragging the Clevis pivot row out of the Hinges section. Laptop,
 * Chromium only. Both assert their end state; not an acceptance check.
 */
test.describe('docs media: hinges', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  /**
   * Unfold the Hinges section, pick the bolted pin, and return the Clevis pivot row scrolled into view.
   *
   * @param {import('@playwright/test').Page} page
   */
  async function clevisRow(page) {
    const toggle = page.getByTestId('library-section-toggle-hinge')
    await toggle.scrollIntoViewIfNeeded()
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    const row = page.getByTestId('library-row-hinge.clevis')
    await row.scrollIntoViewIfNeeded()
    await page.getByTestId('library-choice-hinge.clevis').selectOption('bolt')
    await expect(row).toBeVisible()
    return row
  }

  /**
   * Drag the clevis row into the 3D view with the real mouse, and wait for it to be measured.
   *
   * @param {import('@playwright/test').Page} page
   * @param {import('@playwright/test').Locator} row
   */
  async function dragClevis(page, row) {
    const from = await row.boundingBox()
    const view = await page.getByTestId('viewport').boundingBox()
    await humanDrag(page, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, { x: view.x + view.width * 0.5, y: view.y + view.height * 0.55 })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
    await expect(page.locator('[data-testid="scene-bodies"] li')).toHaveAttribute('data-body-volume', /\d/)
  }

  // The picture names are literals on purpose: `docs-media.spec.js` finds them by scanning for `shot(..., 'x.png')`.
  test('hinges-clevis-inspector still', async ({ page }) => {
    // Tall enough for every field and the derived sizes at once.
    await page.setViewportSize({ width: 1440, height: 1900 })
    await openApp(page)
    await dragClevis(page, await clevisRow(page))
    await expect(page.getByTestId('hinge-readout-boltLength')).toHaveText('M5 × 20 (needs ≥ 19.6 mm)')
    await settle(page)
    await shot(page, 'hinges-clevis-inspector.png', { locator: page.getByTestId('inspector') })
  })

  test('hinges-between still', async ({ page }) => {
    await openApp(page)
    // Two touching housings, selected, as two placed and aligned cubes would be.
    await page.evaluate(async () => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      const store = useDocumentStore()
      store.append({ op: 'primitive.cuboid', id: 'camera', name: 'Camera housing', params: { size: [30, 50, 20], center: [-15, 0, 10] } }, { origin: 'local' })
      store.append({ op: 'primitive.cuboid', id: 'screen', name: 'Screen housing', params: { size: [30, 50, 20], center: [15, 0, 10] } }, { origin: 'local' })
      const selection = useSelectionStore()
      selection.select('camera')
      selection.toggle('screen')
    })
    await page.getByTestId('operation-hinge-between').click()
    const point = await page.evaluate(async () => {
      const { useHingeBetweenStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/hingeBetween.js')
      const hinge = useHingeBetweenStore()
      const edge = hinge.edgesOf('camera').find((/** @type {any} */ e) => Math.hypot(e.midMm[0], e.midMm[1], e.midMm[2] - 20) < 1e-6)
      return hinge.screenPointOf(edge.midMm)
    })
    await page.mouse.click(point.x, point.y)
    await expect(page.getByTestId('hinge-between-panel')).toHaveAttribute('data-picked', 'true')
    await page.mouse.move(5, 5)
    await settle(page)
    await shot(page, 'hinges-between.png', { locator: page.getByTestId('viewport') })
  })

  test('hinges-place', { tag: '@movie' }, async ({ page }) => {
    await openApp(page)
    const row = await clevisRow(page)
    await startMovie(page, 'hinges-place')
    await dragClevis(page, row)
    await expect(page.getByTestId('hinge-pin')).toHaveValue('bolt')
    // Move the pointer off the hinge and let the recording receive it and its Inspector.
    const view = await page.getByTestId('viewport').boundingBox()
    for (let step = 1; step <= 12; step++) {
      await page.mouse.move(view.x + view.width * (0.5 + step * 0.02), view.y + view.height * 0.55)
      await page.waitForTimeout(150)
    }
    await page.waitForTimeout(800)
    await endMovie(page, 'hinges-place', { fps: 10, width: 640 })
  })
})
