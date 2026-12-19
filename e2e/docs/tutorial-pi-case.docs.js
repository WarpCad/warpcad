// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, shot } from './support.js'
import * as t from './tutorial-support.js'

/**
 * Follows `docs/tutorial-pi-case.md` step by step, with the numbers on the page, and takes its
 * pictures. Laptop, Chromium only.
 */
test.describe('docs media: Pi case tutorial', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('the case is built as the page says and exports', async ({ page }) => {
    test.setTimeout(240_000)
    await openApp(page)
    await t.zoom(page, -550)

    // 1. The board.
    await page.getByTestId('library-choice-raspberrypi.bplus').selectOption('5')
    await t.place(page, 'raspberrypi.bplus')
    await t.position(page, [0, 0, 13])
    const pi = await t.bodyAt(page, [-45.25, -28.5, 3.46, 45.25, 28.5, 22.54])
    await t.deselect(page)
    await shot(page, 'tutorial-pi-board.png', { clip: await t.middle(page) })

    // 2. The tray.
    const cube = async (size, at) => {
      await t.place(page, 'primitive.cuboid')
      for (const [i, axis] of ['x', 'y', 'z'].entries()) await t.type(page, `inspector-param-size-${axis}`, size[i])
      await t.position(page, at)
      const body = await t.bodyAt(page, [0, 1, 2].map((i) => at[i] - size[i] / 2).concat([0, 1, 2].map((i) => at[i] + size[i] / 2)))
      await t.deselect(page)
      return body
    }
    const outer = await cube([97, 63, 16], [0, 0, 8])
    const cavity = await cube([93, 59, 16], [0, 0, 10])
    await t.tick(page, outer.id, cavity.id)
    const tray = await t.operate(page, 'subtract')
    await t.deselect(page)
    await shot(page, 'tutorial-pi-tray.png', { clip: await t.middle(page) })

    // 3. Four standoffs, each with a pilot hole.
    const standoffs = []
    for (const [x, y] of [[-39.25, -24], [18.75, -24], [-39.25, 25], [18.75, 25]]) {
      await t.place(page, 'primitive.tube')
      await t.type(page, 'inspector-param-innerDiameter', 2.2)
      await t.type(page, 'inspector-param-diameter', 6)
      await t.type(page, 'inspector-param-height', 4)
      await t.position(page, [x, y, 3])
      standoffs.push(await t.bodyAt(page, [x - 3, y - 3, 1, x + 3, y + 3, 5]))
      await t.deselect(page)
    }
    await t.tick(page, tray.id, ...standoffs.map((s) => s.id))
    let shell = await t.operate(page, 'union')
    await t.deselect(page)
    await shot(page, 'tutorial-pi-standoffs.png', { clip: await t.middle(page) })

    // 4. The ports: one Subtract per keep-out, and the Pi stays.
    await t.tick(page, shell.id)
    for (const port of ['usbc', 'hdmi1', 'hdmi2', 'usb1', 'usb2', 'ethernet']) {
      await t.openObjects(page)
      const keepOut = page.getByTestId(`objects-part-check-${pi.id}-clearance-${port}`)
      if (!(await keepOut.isVisible())) await page.getByTestId(`objects-expand-${pi.id}`).click()
      await keepOut.click()
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '2')
      const cut = await t.operate(page, 'subtract')
      expect(cut.volume, `the ${port} opening takes material away`).toBeLessThan(shell.volume - 10)
      shell = cut
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    }
    await t.deselect(page)
    await shot(page, 'tutorial-pi-ports.png', { clip: await t.middle(page) })

    // 5. The microSD slot.
    const slot = await cube([6, 14, 6], [-47.5, 0.5, 5])
    await t.tick(page, shell.id, slot.id)
    const finished = await t.operate(page, 'subtract')
    expect(finished.volume).toBeLessThan(shell.volume - 100)
    expect(finished.bounds).toEqual([-48.5, -31.5, 0, 48.5, 31.5, 16])

    // 6. Name it and export it.
    await t.rename(page, 'Pi 5 case')
    expect(await t.exportSelection(page)).toBe('pi-5-case.stl')
    await t.deselect(page)
    await shot(page, 'tutorial-pi-finished.png', { clip: await t.middle(page) })
    await t.keepExample(page, 'pi-5-case.warpcad')
  })
})
