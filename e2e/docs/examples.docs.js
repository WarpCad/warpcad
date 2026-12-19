// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { openApp, settle, shot } from './support.js'
import * as t from './tutorial-support.js'

/**
 * The pictures of `docs/examples.md`: each gallery project file, opened through File ▸ Open.
 * Laptop, Chromium only. With `WRITE_EXAMPLES=1` the first test also builds the planetary gear set,
 * the one gallery model no tutorial makes.
 */
const root = process.cwd()

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} file repo-relative path of a gallery project
 * @param {number} count bodies it holds
 */
async function open(page, file, count) {
  await openApp(page)
  await page.getByTestId('file-menu-button').click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  await (await chooser).setFiles({ name: 'example.warpcad', mimeType: 'text/plain', buffer: readFileSync(join(root, file)) })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(count), { timeout: 60_000 })
  await t.bodies(page)
  await settle(page)
}

test.describe('docs media: examples gallery', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('planetary gear set', async ({ page }) => {
    test.setTimeout(180_000)
    if (process.env.WRITE_EXAMPLES) {
      await openApp(page)
      await t.openSection(page, 'gear')
      await t.place(page, 'gear.planetary', { fx: 0.5, fy: 0.5 })
      await t.keepExample(page, 'planetary-gears.warpcad')
      // Saved; a second run without the variable takes the picture from the file.
      return
    }
    await open(page, 'examples/gallery/planetary-gears.warpcad', 1)
    const clip = await t.middle(page)
    await shot(page, 'examples-gears.png', { clip: { ...clip, y: clip.y + 40 } })
  })

  test('Pi 5 case', async ({ page }) => {
    await open(page, 'examples/gallery/pi-5-case.warpcad', 2)
    await shot(page, 'examples-pi-case.png', { clip: await t.middle(page) })
  })

  test('traced part', async ({ page }) => {
    await open(page, 'examples/gallery/traced-part.warpcad', 1)
    await shot(page, 'examples-traced-part.png', { clip: await t.middle(page) })
  })

  test('wall bracket', async ({ page }) => {
    await open(page, 'examples/gallery/wall-bracket.warpcad', 1)
    await shot(page, 'examples-wall-bracket.png', { clip: await t.middle(page) })
  })

  test('jar and lid', async ({ page }) => {
    await open(page, 'examples/gallery/jar-and-lid.warpcad', 2)
    await shot(page, 'examples-jar.png', { clip: await t.middle(page) })
  })

  test('phone holder', async ({ page }) => {
    await open(page, 'examples/dovetail-phone-holder.ndjson', 1)
    await shot(page, 'examples-phone-holder.png', { clip: await t.middle(page) })
  })
})
