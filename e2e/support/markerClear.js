// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect } from '@playwright/test'

/**
 * The marker's ring and label are wholly on the part of the view the Assistant leaves (`TODO/ui-217`):
 * above its sheet at phone and tablet width, and anywhere in the view at laptop width, where it is a column.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function expectMarkerAboveAssistant(page) {
  const sheetAtTheFoot = (page.viewportSize()?.width ?? 0) < 1100
  await expect
    .poll(async () => {
      const view = await page.getByTestId('viewport').boundingBox()
      const sheet = await page.getByTestId('assistant-panel').boundingBox()
      const ring = await page.getByTestId('viewport-analysis-marker').boundingBox()
      const label = await page.getByTestId('viewport-analysis-marker-label').boundingBox()
      if (!view || !sheet || !ring || !label) return 'not drawn'
      const floor = sheetAtTheFoot ? sheet.y : view.y + view.height
      const bottom = Math.max(ring.y + ring.height, label.y + label.height)
      if (bottom > floor) return `marker bottom ${Math.round(bottom)} is under ${Math.round(floor)}`
      return Math.min(ring.y, label.y) >= view.y ? 'clear' : 'marker top is above the view'
    })
    .toBe('clear')
}
