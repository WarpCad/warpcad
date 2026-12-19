// SPDX-License-Identifier: AGPL-3.0-or-later
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { humanDrag, openApp, shot } from './support.js'
import * as t from './tutorial-support.js'

/**
 * Follows `docs/tutorial-trace-a-photo.md`: the practice photo the page offers for download,
 * scaled from its ruler, auto-traced and extruded. Laptop, Chromium only.
 *
 * The photo (`docs/images/tutorial-trace-photo.jpg`, a copy of the generated
 * `e2e/fixtures/trace-bracket.jpg`) is 5 px per mm, the ruler's 0 mark at image px (200, 915),
 * its 10 cm mark at (700, 915), and the part 120 × 100 mm with two 16 mm holes.
 */
const PHOTO = join(process.cwd(), 'docs', 'images', 'tutorial-trace-photo.jpg')

test.describe('docs media: trace a photo tutorial', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('the photo becomes a 120 x 100 x 4 mm part and exports', async ({ page }) => {
    test.setTimeout(180_000)
    await openApp(page)
    const viewport = page.getByTestId('viewport')
    const row = await page.getByTestId('library-row-primitive.sketch').boundingBox()
    const view = await viewport.boundingBox()
    if (!row || !view) throw new Error('no Sketch row or view')
    await humanDrag(page, { x: row.x + row.width / 2, y: row.y + row.height / 2 }, { x: view.x + view.width / 2, y: view.y + view.height * 0.4 }, { steps: 8, ms: 100 })
    await expect(viewport).toHaveAttribute('data-sketch-mode', 'true')
    await page.getByTestId('sketch-slices-toggle').click()
    await page.getByTestId('sketch-image-input').setInputFiles(PHOTO)
    await expect(viewport).toHaveAttribute('data-reference-image', 'shown')

    /** Client px per mm on the sketch plane. */
    const pxPerMm = async () => view.height / (2 * Number(await viewport.getAttribute('data-camera-distance')) * Math.tan((45 * Math.PI) / 360))
    const centre = { x: view.x + view.width / 2, y: view.y + view.height / 2 }
    let k = await pxPerMm()
    /** An image px of the photo at its provisional 1 px = 0.1 mm, centred on the sketch origin. */
    const provisional = (px, py) => ({ x: centre.x + (px - 700) * 0.1 * k, y: centre.y + (py - 500) * 0.1 * k })

    await page.getByTestId('sketch-image-scale').click()
    await humanDrag(page, provisional(200, 915), provisional(700, 915), { steps: 8, ms: 200 })
    await page.getByTestId('sketch-scale-length').fill('100')
    await page.getByTestId('sketch-scale-apply').click()
    await expect(page.getByTestId('sketch-image-badge')).toHaveText('1 px = 0.2 mm')
    await shot(page, 'tutorial-trace-scaled.png')

    // The photo grew about the ruler's 0 mark; tap inside the part's left arm.
    k = await pxPerMm()
    const zero = provisional(200, 915)
    const inside = { x: zero.x + (375 - 200) * 0.2 * k, y: zero.y + (450 - 915) * 0.2 * k }
    await page.getByTestId('sketch-image-trace').click()
    await page.mouse.click(inside.x, inside.y)
    await expect(page.getByTestId('sketch-trace-message')).toContainText('1 outline and 2 holes', { timeout: 30_000 })
    await page.getByTestId('sketch-trace-finish').click()
    await shot(page, 'tutorial-trace-outline.png')

    await page.getByTestId('sketch-extrude-toggle').click()
    await page.getByTestId('sketch-method-linear').click()
    await t.type(page, 'sketch-param-heightMm', 4)
    // Step 6: take the photo off before finishing, so the project stays small.
    await page.getByTestId('sketch-slices-toggle').click()
    await page.getByTestId('sketch-image-remove').click()
    await page.getByTestId('sketch-done').click()
    await expect(viewport).toHaveAttribute('data-body-count', '1', { timeout: 30_000 })

    const [part] = await t.bodies(page)
    const size = [0, 1, 2].map((i) => part.bounds[i + 3] - part.bounds[i])
    expect(size[0]).toBeGreaterThan(119)
    expect(size[0]).toBeLessThan(121)
    expect(size[1]).toBeGreaterThan(99)
    expect(size[1]).toBeLessThan(101)
    expect(size[2]).toBeCloseTo(4, 2)

    await t.openObjects(page)
    await page.getByTestId(`objects-row-${part.id}`).click()
    await t.rename(page, 'Traced part')
    expect(await t.exportSelection(page)).toBe('traced-part.stl')
    await t.deselect(page)
    await t.keepExample(page, 'traced-part.warpcad')
  })
})
