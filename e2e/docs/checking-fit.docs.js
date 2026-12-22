// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { sectionToggle } from '../support/navChrome.js'
import { openApp, loadScene, shot, startMovie, endMovie, setCaption, humanDrag } from './support.js'

/**
 * Docs media for `docs/checking-fit.md`: a see-through case over a Raspberry Pi 5 (`TODO/ui-174`), a
 * section cut, the Tilt test (`TODO/ui-177`) on a case with a screw post under the ethernet jack,
 * Show collisions (`TODO/ui-178`) on a cube lowered into a USB jack,
 * and Overlap (`TODO/ui-176`) on a cube through that jack. Laptop only.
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
    await (await sectionToggle(page)).click()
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

  test('checking-fit-collisions still', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'pi-and-cube-above-usb.ndjson', 2)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('cube-1')
    })
    const z = page.getByTestId('inspector-position-z')
    await z.fill('18')
    await z.press('Enter')
    await expect(page.getByTestId('collision-chip')).toHaveText('Hits Raspberry Pi 1 › usb1')
    await shot(page, 'checking-fit-collisions.png')
  })

  test('checking-fit-overlap still', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'overlap-pi.ndjson', 2)
    await selectBoth(page)
    await page.getByTestId('op-overlap').click()
    await expect(page.getByTestId('overlap-row')).toContainText('Cube 1 × Raspberry Pi 1 › ethernet')
    await expect(page.getByTestId('overlap-row')).toContainText('336 mm³')
    await shot(page, 'checking-fit-overlap.png')
  })

  test('@movie checking-fit-overlap movie', async ({ page }) => {
    await openApp(page)
    await loadScene(page, 'overlap-pi.ndjson', 2)
    await selectBoth(page)
    await startMovie(page, 'checking-fit-overlap')
    await setCaption(page, 'Select both, then Overlap')
    await page.waitForTimeout(1200)
    await clickAt(page, await centreOf(page.getByTestId('op-overlap')))
    await expect(page.getByTestId('overlap-row')).toContainText('336 mm³')
    await setCaption(page, 'Red: where they hit, named in the list')
    await page.waitForTimeout(2500)
    await setCaption(page, 'Select the cube alone and drag it clear')
    await clickAt(page, await centreOf(page.getByTestId('objects-row-cube-1')))
    const arm = await centreOf(page.getByTestId('gizmo-grab-arm-x'))
    const [from, to] = await page.evaluate(async () => {
      const { useTiltTestStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/tiltTest.js')
      const at = useTiltTestStore().screenPointOf
      return [at([88, 10, 8]), at([93, 10, 8])]
    })
    await page.mouse.move(arm.x, arm.y, { steps: 15 })
    await humanDrag(page, arm, { x: arm.x + to.x - from.x, y: arm.y + to.y - from.y }, { steps: 30, ms: 2000 })
    await expect(page.getByTestId('overlap-summary')).toHaveText('No overlaps')
    await setCaption(page, 'No overlaps: the closest gap is listed')
    await page.waitForTimeout(3000)
    await endMovie(page, 'checking-fit-overlap', { fps: 10, width: 640 })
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

/** The cube first, then the Pi: the order the list names them in. @param {import('@playwright/test').Page} page */
async function selectBoth(page) {
  await page.evaluate(async () => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const selection = useSelectionStore()
    selection.select('cube-1')
    selection.toggle('pi')
  })
  await expect(page.getByTestId('op-overlap')).toBeEnabled()
}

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
