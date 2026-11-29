// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, startMovie, endMovie, humanDrag, shot, settle } from './support.js'

/**
 * Docs media for `docs/threads.md` (`TODO/ui-080`): the Inspector for a placed threaded rod as a
 * still, and a movie of dragging the rod out of the Threads section. Laptop, Chromium only. Both
 * assert their end state; not an acceptance check.
 */
test.describe('docs media: threads', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  /**
   * Unfold the Threads section and return the rod's row, scrolled into view.
   *
   * @param {import('@playwright/test').Page} page
   */
  async function rodRow(page) {
    const toggle = page.getByTestId('library-section-toggle-thread')
    await toggle.scrollIntoViewIfNeeded()
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    const row = page.getByTestId('library-row-thread.rod')
    await page.getByTestId('library-row-thread.pair').scrollIntoViewIfNeeded()
    await expect(row).toBeVisible()
    return row
  }

  /**
   * Drag the rod's row into the 3D view with the real mouse, and wait for it to be measured.
   *
   * @param {import('@playwright/test').Page} page
   * @param {import('@playwright/test').Locator} row
   */
  async function dragRod(page, row) {
    const from = await row.boundingBox()
    const view = await page.getByTestId('viewport').boundingBox()
    await humanDrag(page, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, { x: view.x + view.width * 0.5, y: view.y + view.height * 0.55 })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
    await expect(page.locator('[data-testid="scene-bodies"] li')).toHaveAttribute('data-body-volume', /\d/)
  }

  // The picture names are literals on purpose: `docs-media.spec.js` finds them by scanning for `shot(..., 'x.png')`.
  test('threads-inspector still', async ({ page }) => {
    // Tall enough for every field and the derived sizes at once.
    await page.setViewportSize({ width: 1440, height: 1650 })
    await openApp(page)
    await dragRod(page, await rodRow(page))
    await expect(page.getByTestId('thread-readout-triangles')).toBeVisible()
    await settle(page)
    await shot(page, 'threads-inspector.png', { locator: page.getByTestId('inspector') })
  })

  test('threads-place', { tag: '@movie' }, async ({ page }) => {
    await openApp(page)
    const row = await rodRow(page)
    await startMovie(page, 'threads-place')
    await dragRod(page, row)
    await expect(page.getByTestId('thread-size')).toHaveValue('m6')
    // A thread is a heavy mesh in headless rendering: move the pointer off it and let the
    // recording receive the placed rod and its Inspector before it stops.
    const view = await page.getByTestId('viewport').boundingBox()
    for (let step = 1; step <= 12; step++) {
      await page.mouse.move(view.x + view.width * (0.5 + step * 0.02), view.y + view.height * 0.55)
      await page.waitForTimeout(150)
    }
    await page.waitForTimeout(800)
    await endMovie(page, 'threads-place', { fps: 10, width: 640 })
  })
})
