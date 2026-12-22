// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { opsMember } from './support/opsMember.js'

/**
 * `TODO/FIND-ui-172`: a Subtract that leaves a skin from 0.01 mm up to 0.4 mm says so in the
 * Inspector, with the thickness. Driven against `/`, the running app, as `docs/booleans.md`'s
 * example has a user do it: two 40 mm cubes overlapping by 20 mm, the second 0.2 mm off in Y,
 * Subtract, select the result and read the note; Undo, set Y back to 0, Subtract again, no note.
 *
 * Viewports: all three, with no sideways scroll at any. Engines: all three (the note is worked out
 * by the evaluation worker from the Subtract's operands, `CLAUDE.md` Browser Support).
 */

const NOTE = 'This cut leaves a skin 0.2 mm thick.'

/** @param {import('@playwright/test').Page} page */
const viewport = (page) => page.getByTestId('viewport')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(viewport(page)).toBeVisible()
})

/**
 * Two cubes from the Library, dropped well apart.
 *
 * @param {import('@playwright/test').Page} page
 */
async function placeTwoCubes(page) {
  const tab = page.getByTestId('library-tab')
  const rows = page.getByTestId('library-rows')
  if ((await tab.isVisible()) && !(await rows.isVisible())) await tab.click()
  await expect(rows).toBeVisible()
  for (const [fx, fy] of [
    [0.28, 0.42],
    [0.72, 0.3],
  ]) {
    await page.evaluate(
      ({ fx, fy }) => {
        const row = /** @type {Element} */ (document.querySelector('[data-testid="library-row-primitive.cuboid"]'))
        const view = /** @type {Element} */ (document.querySelector('[data-testid="viewport"]'))
        const from = row.getBoundingClientRect()
        const to = view.getBoundingClientRect()
        const start = [from.left + from.width / 2, from.top + from.height / 2]
        const end = [to.left + to.width * fx, to.top + to.height * fy]
        const fire = (/** @type {EventTarget} */ target, /** @type {string} */ type, /** @type {number[]} */ at) =>
          target.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 7,
              pointerType: 'mouse',
              isPrimary: true,
              button: 0,
              buttons: type === 'pointerup' ? 0 : 1,
              clientX: at[0],
              clientY: at[1],
              bubbles: true,
              cancelable: true,
            }),
          )
        fire(row, 'pointerdown', start)
        for (const t of [0.25, 0.5, 0.75, 1]) fire(window, 'pointermove', [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t])
        fire(window, 'pointerup', end)
      },
      { fx, fy },
    )
    await page.waitForTimeout(150)
  }
  if ((await tab.isVisible()) && (await rows.isVisible())) await tab.click()
  await expect(viewport(page)).toHaveAttribute('data-body-count', '2')
}

/**
 * Show the Objects list, opening the Inspector sheet first where this viewport keeps it closed.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openObjectList(page) {
  const list = page.getByTestId('object-list')
  if (await list.isVisible()) return
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
    await expect(inspector).toHaveAttribute('data-open', 'true')
  }
  if (!(await list.isVisible())) await page.getByTestId('inspector-objects-header').click()
  await expect(list).toBeVisible()
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 */
async function selectBody(page, id) {
  await openObjectList(page)
  await page.getByTestId(`objects-row-${id}`).click()
  await expect(viewport(page)).toHaveAttribute('data-selected-id', id)
  await expect(viewport(page)).toHaveAttribute('data-selected-count', '1')
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 * @param {number} value
 */
async function typeIntoField(page, testId, value) {
  const field = page.getByTestId(testId)
  await field.click()
  await field.fill(String(value))
  await field.press('Enter')
  await expect(field).toHaveValue(String(value))
}

/**
 * Move a 40 mm cube to where the example has it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 * @param {[number, number, number]} position
 */
async function placeAt(page, id, [x, y, z]) {
  await selectBody(page, id)
  // A Library cube is already 40 mm.
  for (const axis of ['x', 'y', 'z']) await expect(page.getByTestId(`inspector-size-${axis}`)).toHaveValue('40')
  await typeIntoField(page, 'inspector-position-x', x)
  await typeIntoField(page, 'inspector-position-y', y)
  await typeIntoField(page, 'inspector-position-z', z)
}

/**
 * Subtract the second from the first, then select the result.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} base
 * @param {string} tool
 */
async function subtractAndSelect(page, base, tool) {
  await selectBody(page, base)
  await openObjectList(page)
  await page.getByTestId(`objects-check-${tool}`).click()
  await expect(viewport(page)).toHaveAttribute('data-selected-count', '2')
  await (await opsMember(page, 'operation-subtract')).click()
  const cut = page.locator('[data-testid="scene-bodies"] li[data-body-op="boolean.subtract"]')
  await expect(cut).toHaveCount(1, { timeout: 20_000 })
  await expect(viewport(page)).toHaveAttribute('data-body-count', '1')
  await selectBody(page, /** @type {string} */ (await cut.getAttribute('data-body-id')))
}

/** @param {import('@playwright/test').Page} page */
const bodyIds = (page) =>
  page.$$eval('[data-testid="scene-bodies"] li', (nodes) => nodes.map((node) => node.getAttribute('data-body-id') ?? ''))

test('a cut that leaves a 0.2 mm skin says so, and the note goes when the skin does', async ({ page }) => {
  // Two bodies are sized and placed field by field before the first cut.
  test.slow()
  await placeTwoCubes(page)
  const [base, tool] = await bodyIds(page)
  await placeAt(page, base, [0, 0, 20])
  await placeAt(page, tool, [20, 0.2, 20])

  await subtractAndSelect(page, base, tool)
  const note = page.getByTestId('inspector-thin-skin')
  await expect(note).toHaveText(NOTE, { timeout: 20_000 })
  await note.scrollIntoViewIfNeeded()
  await expect(note).toBeInViewport()

  // It wraps: nothing on the page, or in the panel, scrolls sideways.
  const overflow = await page.evaluate(() => {
    const sheet = /** @type {Element} */ (document.querySelector('[data-testid="inspector-sheet"]'))
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sheet: sheet.scrollWidth - sheet.clientWidth,
    }
  })
  expect(overflow).toEqual({ page: 0, sheet: 0 })

  // Back to the two cubes, the second flush in Y, and cut again.
  await page.getByTestId('undo-button').click()
  await expect(viewport(page)).toHaveAttribute('data-body-count', '2')
  await selectBody(page, tool)
  await expect(note).toHaveCount(0)
  await typeIntoField(page, 'inspector-position-y', 0)
  await subtractAndSelect(page, base, tool)
  await expect(page.getByTestId('inspector-size-x')).toHaveValue('20')
  await expect(note).toHaveCount(0)
})
