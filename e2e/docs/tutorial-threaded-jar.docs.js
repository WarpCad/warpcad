// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, shot } from './support.js'
import * as t from './tutorial-support.js'

/**
 * Follows `docs/tutorial-threaded-jar.md`: a jar with an M36 neck and a lid with the matching
 * thread. Laptop, Chromium only.
 */
test.describe('docs media: threaded jar tutorial', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('jar and lid are built as the page says and export', async ({ page }) => {
    test.setTimeout(240_000)
    await openApp(page)
    await t.zoom(page, -550)

    const cylinder = async (diameter, height, at) => {
      const before = new Set((await t.bodies(page)).map((b) => b.id))
      await t.place(page, 'primitive.cylinder')
      await t.type(page, 'inspector-param-diameter', diameter)
      await t.type(page, 'inspector-param-height', height)
      await t.position(page, at)
      const body = (await t.bodies(page)).find((b) => !before.has(b.id))
      await t.deselect(page)
      return body
    }
    const thread = async (op, settings) => {
      const before = new Set((await t.bodies(page)).map((b) => b.id))
      await t.openSection(page, 'thread')
      await t.place(page, op)
      await settings()
      await expect(page.getByTestId('inspector-param-error')).toHaveCount(0)
      const body = (await t.bodies(page)).find((b) => !before.has(b.id))
      await t.deselect(page)
      return body
    }

    // 1-2. The body and its neck.
    const body = await cylinder(42, 24, [0, 0, 12])
    const neck = await thread('thread.rod', async () => {
      await page.getByTestId('thread-size').selectOption('m36')
      await t.type(page, 'thread-lengthMm', 10)
      await t.position(page, [0, 0, 28])
    })
    await t.tick(page, body.id, neck.id)
    let jar = await t.operate(page, 'union')
    await t.deselect(page)
    await shot(page, 'tutorial-jar-neck.png', { clip: await t.middle(page) })

    // 3. Hollow it.
    const cavity = await cylinder(26, 40, [0, 0, 23])
    await t.tick(page, jar.id, cavity.id)
    jar = await t.operate(page, 'subtract')
    expect(jar.bounds).toEqual([-21, -21, 0, 21, 21, 33])
    await t.rename(page, 'Jar')
    await t.deselect(page)
    await shot(page, 'tutorial-jar-hollow.png', { clip: await t.middle(page) })

    // 4. The lid, beside the jar: a disc, and a round nut on it.
    const disc = await cylinder(42, 3, [60, 0, 1.5])
    const nut = await thread('thread.nut', async () => {
      await page.getByTestId('thread-shape').selectOption('round')
      await t.type(page, 'thread-widthMm', 42)
      await page.getByTestId('thread-size').selectOption('m36')
      await t.type(page, 'thread-lengthMm', 10)
      await t.type(page, 'thread-clearanceMm', 0.3)
      await t.position(page, [60, 0, 7])
    })
    await t.tick(page, disc.id, nut.id)
    const lid = await t.operate(page, 'union')
    expect(lid.bounds).toEqual([39, -21, 0, 81, 21, 12])
    await t.rename(page, 'Lid')

    // 5. Export each part.
    expect(await t.exportSelection(page)).toBe('lid.stl')
    await t.deselect(page)
    await t.tick(page, jar.id)
    expect(await t.exportSelection(page)).toBe('jar.stl')
    await t.deselect(page)
    await shot(page, 'tutorial-jar-finished.png', { clip: await t.middle(page) })
    await t.keepExample(page, 'jar-and-lid.warpcad')
  })
})
