// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, loadScene, shot } from './support.js'

/**
 * Docs media for `docs/checking-fit.md` (`TODO/ui-174`): a see-through case over a Raspberry Pi 5,
 * so the board and its jacks show through it. Laptop only.
 *
 * The still asserts its end state first (the readout reads 30 % and the cube is drawn translucent),
 * so a tap that silently did nothing fails instead of publishing a picture of a solid case.
 */
test.describe('docs media: checking fit', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('checking-fit-see-through still', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'pi-5-case.ndjson', 2)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('cube-1')
    })
    await expect(page.getByTestId('color-see-through')).toBeVisible()
    await page.getByTestId('color-see-through').click()
    await expect(page.getByTestId('color-opacity-value')).toHaveText('30 %')
    const drawn = await page.evaluate(() => /** @type {any} */ (window).__e2eBodyMaterials('cube-1'))
    expect(drawn[0]).toMatchObject({ transparent: true })
    await shot(page, 'checking-fit-see-through.png')
  })

  test('checking-fit-section still', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'pi-5-case.ndjson', 2)
    await page.getByTestId('section-toggle').click()
    await expect(page.getByTestId('section-panel')).toBeVisible()
    await page.getByTestId('section-offset-mm').fill('10')
    await page.getByTestId('section-offset-mm').press('Enter')
    await expect(page.getByTestId('section-chip')).toHaveText('Section Z = 10 mm')
    await shot(page, 'checking-fit-section.png')
  })
})
