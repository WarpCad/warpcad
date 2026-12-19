// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { openApp, shot } from './support.js'
import * as t from './tutorial-support.js'

/**
 * Follows `docs/tutorial-variable-bracket.md`: variables, two Aligned cubes, four bound holes,
 * then new values that the whole bracket follows. Laptop, Chromium only.
 */
test.describe('docs media: variable bracket tutorial', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop-only')

  test('the bracket follows its variables and exports', async ({ page }) => {
    test.setTimeout(240_000)
    await openApp(page)
    await t.zoom(page, -550)

    // 1. The variables.
    const add = async (name, value, formula = false) => {
      await page.getByTestId('variable-add').click()
      await page.getByTestId('variable-add-name').fill(name)
      if (formula) {
        await page.getByTestId('variable-add-kind').selectOption({ label: 'Formula' })
        await page.getByTestId('variable-formula-input').fill(value)
      } else await page.getByTestId('variable-add-value').fill(value)
      await page.getByTestId('variable-add-create').click()
      await expect(page.getByTestId(`variable-row-${name}`)).toBeVisible()
    }
    for (const [name, value] of [['length', '60'], ['width', '30'], ['height', '40'], ['thickness', '4'], ['screw', '4']]) await add(name, value)
    await add('hole', 'screw + 0.5', true)
    for (const [name, min, max] of [['length', 40, 100], ['width', 24, 60], ['height', 30, 80], ['thickness', 3, 8], ['screw', 3, 5]]) {
      await t.type(page, `variable-min-${name}`, min)
      await t.type(page, `variable-max-${name}`, max)
    }

    const bind = async (field, name) => {
      await page.getByTestId(`param-bind-${field}`).click()
      await page.getByTestId(`param-bind-option-${name}`).click()
      await expect(page.getByTestId(`param-chip-${field}`)).toHaveAttribute('data-variable', name)
    }

    // 2. The base.
    await t.place(page, 'primitive.cuboid')
    await bind('size-x', 'length')
    await bind('size-y', 'width')
    await bind('size-z', 'thickness')
    await t.position(page, [0, 0, 2])
    const base = await t.bodyAt(page, [-30, -15, 0, 30, 15, 4])
    await t.deselect(page)

    // 3. The upright, aligned to the base.
    await t.place(page, 'primitive.cuboid')
    await bind('size-x', 'thickness')
    await bind('size-y', 'width')
    await bind('size-z', 'height')
    const [upright] = (await t.bodies(page)).filter((b) => b.id !== base.id)
    await t.deselect(page)
    await t.tick(page, upright.id, base.id)
    await page.getByTestId('operation-align').click()
    for (const button of ['x-inside-minus', 'y-center', 'z-outside-plus']) await page.getByTestId(`align-${button}`).click()
    await page.keyboard.press('Escape')
    await t.bodyAt(page, [-30, -15, 4, -26, 15, 44])
    await t.deselect(page)
    const ids = (await t.bodies(page)).map((b) => b.id)
    await t.tick(page, base.id, ...ids.filter((id) => id !== base.id))
    let bracket = await t.operate(page, 'union')
    await t.deselect(page)
    await shot(page, 'tutorial-bracket-solid.png', { clip: await t.middle(page) })

    // 4. The holes: two down through the base, two sideways through the upright.
    const cutters = []
    for (const [at, height, turned] of [[[-4, 0, 0], 30], [[12, 0, 0], 30], [[-35, -8, 25], 60, true], [[-35, 8, 25], 60, true]]) {
      const before = new Set((await t.bodies(page)).map((b) => b.id))
      await t.place(page, 'primitive.cylinder')
      await bind('diameter', 'hole')
      await t.type(page, 'inspector-param-height', height)
      if (turned) await t.type(page, 'inspector-rotation-y', 90)
      await t.position(page, at)
      cutters.push((await t.bodies(page)).find((b) => !before.has(b.id)).id)
      await t.deselect(page)
    }
    await t.tick(page, bracket.id, ...cutters)
    bracket = await t.operate(page, 'subtract')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    expect(bracket.bounds).toEqual([-30, -15, 0, 30, 15, 44])
    await t.deselect(page)
    await shot(page, 'tutorial-bracket-holes.png', { clip: await t.middle(page) })

    // 5. New numbers; the upright stays flush on the base.
    await t.type(page, 'variable-value-thickness', 6)
    await t.type(page, 'variable-value-length', 80)
    await t.type(page, 'variable-value-screw', 3)
    bracket = await t.bodyAt(page, [-40, -15, -1, 40, 15, 45])
    await shot(page, 'tutorial-bracket-changed.png', { clip: await t.middle(page) })

    // 6. Back to the first values, name it and export it.
    await t.type(page, 'variable-value-thickness', 4)
    await t.type(page, 'variable-value-length', 60)
    await t.type(page, 'variable-value-screw', 4)
    bracket = await t.bodyAt(page, [-30, -15, 0, 30, 15, 44])
    await t.openObjects(page)
    await page.getByTestId(`objects-row-${bracket.id}`).click()
    await t.rename(page, 'Wall bracket')
    expect(await t.exportSelection(page)).toBe('wall-bracket.stl')
    await t.keepExample(page, 'wall-bracket.warpcad')
  })
})
