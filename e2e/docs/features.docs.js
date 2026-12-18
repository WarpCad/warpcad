// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, humanDrag, settle, shot } from './support.js'

/**
 * Docs media for `docs/features.md` (warpcad.github.io `TODO/docs-060`): the three areas no other
 * still shows as a part in the 3D view (a gear pair, a threaded rod with its cutter, a hinge).
 * Each is dragged out of the Library the way the page says. Laptop, Chromium only.
 */
test.describe('docs media: feature overview', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  /**
   * Open the app, drag one Library row into the 3D view, clear the selection so no gizmo covers
   * the part, and zoom in.
   *
   * @param {import('@playwright/test').Page} page
   * @param {string} section Library section id
   * @param {string} feature feature type of the row
   * @param {number} zoom presses of the Zoom in button
   * @param {string} [threadSize] a thread size to pick before deselecting
   */
  async function place(page, section, feature, zoom, threadSize) {
    await openApp(page)
    const toggle = page.getByTestId(`library-section-toggle-${section}`)
    await toggle.scrollIntoViewIfNeeded()
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    const row = page.getByTestId(`library-row-${feature}`)
    await row.scrollIntoViewIfNeeded()
    const from = await row.boundingBox()
    const view = await page.getByTestId('viewport').boundingBox()
    await humanDrag(page, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, { x: view.x + view.width * 0.5, y: view.y + view.height * 0.55 })
    const viewport = page.getByTestId('viewport')
    await expect(viewport).toHaveAttribute('data-body-count', '1')
    await expect(page.locator('[data-testid="scene-bodies"] li')).toHaveAttribute('data-body-volume', /\d/)
    if (threadSize) await page.getByTestId('thread-size').selectOption(threadSize)
    await page.mouse.click(view.x + view.width * 0.8, view.y + view.height * 0.55)
    await expect(viewport).toHaveAttribute('data-selected-count', '0')
    for (let i = 0; i < zoom; i++) await page.getByTestId('nav-zoom-in').click()
    await page.mouse.move(0, 0)
    await settle(page)
  }

  // The picture names are literals on purpose: `docs-media.spec.js` finds them by scanning for `shot(..., 'x.png')`.
  test('features-gears still', async ({ page }) => {
    await place(page, 'gear', 'gear.pair', 3)
    await shot(page, 'features-gears.png', { locator: page.getByTestId('viewport') })
  })

  test('features-threads still', async ({ page }) => {
    await place(page, 'thread', 'thread.pair', 6, 'm16')
    await shot(page, 'features-threads.png', { locator: page.getByTestId('viewport') })
  })

  test('features-hinges still', async ({ page }) => {
    await place(page, 'hinge', 'hinge.butt', 4)
    await shot(page, 'features-hinges.png', { locator: page.getByTestId('viewport') })
  })
})
