// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, loadScene, shot, startMovie, endMovie, setCaption, humanDrag } from './support.js'

/**
 * Docs media for `docs/checking-fit.md`: a see-through case over a Raspberry Pi 5 (`TODO/ui-174`), a
 * section cut, and the Tilt test (`TODO/ui-177`) on a case with a screw post under the ethernet
 * jack. Laptop only.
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

  test('checking-fit-tilt-test still', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'tilt-pi-case.ndjson', 2)
    await openTilt(page)
    await expect(page.getByTestId('tilt-panel')).toHaveAttribute('data-sweep', 'done', { timeout: 30_000 })
    await page.getByTestId('tilt-degrees').fill('10')
    await page.getByTestId('tilt-degrees').press('Enter')
    await expect(page.getByTestId('tilt-hits')).toContainText(/At 10°: Raspberry Pi 1 › ethernet \(\d+ mm³\)/)
    await shot(page, 'checking-fit-tilt-test.png')
  })

  test('@movie checking-fit-tilt-test movie', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'tilt-pi-case.ndjson', 2)
    await selectCase(page)
    await startMovie(page, 'checking-fit-tilt-test')
    await setCaption(page, 'Select the case, then Tilt test')
    await page.waitForTimeout(1200)
    await clickAt(page, await centreOf(page.getByTestId('op-tilt-test')))
    await setCaption(page, 'Tap the edge it rocks on')
    await page.waitForTimeout(1200)
    await clickAt(page, await edgePoint(page))
    await expect(page.getByTestId('tilt-panel')).toHaveAttribute('data-sweep', 'done', { timeout: 30_000 })
    await setCaption(page, 'Drag Tilt: what it hits turns red')
    await page.waitForTimeout(1200)
    const box = await page.getByTestId('tilt-slider').boundingBox()
    const y = box.y + box.height / 2
    const zero = box.x + box.width / 2
    const degree = (box.width - 44) / 90
    await humanDrag(page, { x: zero, y }, { x: zero + 10 * degree, y }, { steps: 40, ms: 3000 })
    await expect(page.getByTestId('tilt-hits')).toContainText('mm³')
    await page.waitForTimeout(2500)
    await setCaption(page, 'Done: nothing in the project changed')
    await clickAt(page, await centreOf(page.getByTestId('tilt-done')))
    await page.waitForTimeout(1500)
    await endMovie(page, 'checking-fit-tilt-test', { fps: 10, width: 640 })
  })
})

/** @param {import('@playwright/test').Page} page */
async function selectCase(page) {
  await page.evaluate(async () => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    useSelectionStore().select('case')
  })
  await expect(page.getByTestId('op-tilt-test')).toBeEnabled()
}

/** Where the case's far bottom edge (away from the jacks) is on screen. @param {import('@playwright/test').Page} page */
const edgePoint = (page) =>
  page.evaluate(async () => {
    const { useTiltTestStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/tiltTest.js')
    return useTiltTestStore().screenPointOf([-14, 28, -8])
  })

/** @param {import('@playwright/test').Page} page */
async function openTilt(page) {
  await selectCase(page)
  await page.getByTestId('op-tilt-test').click()
  await expect(page.getByTestId('tilt-banner')).toBeVisible()
  const at = await edgePoint(page)
  await page.mouse.click(at.x, at.y)
  await expect(page.getByTestId('tilt-panel')).toBeVisible()
}

/** @param {import('@playwright/test').Locator} locator */
async function centreOf(locator) {
  const box = await locator.boundingBox()
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/**
 * Move the pointer there as a person would, then click.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ x: number, y: number }} at
 */
async function clickAt(page, at) {
  await page.mouse.move(at.x, at.y, { steps: 20 })
  await page.waitForTimeout(200)
  await page.mouse.down()
  await page.mouse.up()
}
