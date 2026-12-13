// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A read-only box in the Inspector is drawn as a readout, not as a field (`TODO/ui-170`): no
 * border and no field fill, so "you cannot type here" reads without comparing one row with
 * another. Every viewport and engine of `playwright.config.js`, in both themes, because it is
 * computed style on form controls, which the three engines draw differently.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'inspector-readonly-snapshots')

/** What `getComputedStyle` reports for `transparent` in all three engines. */
const NONE = 'rgba(0, 0, 0, 0)'

/** @param {import('@playwright/test').Page} page */
async function openLibrary(page) {
  const rows = page.getByTestId('library-rows')
  if (await rows.isVisible()) return
  await page.getByTestId('library-tab').click()
  await expect(rows).toBeVisible()
}

/**
 * Put the Library away so the Inspector can have the one phone-width sheet slot.
 *
 * @param {import('@playwright/test').Page} page
 */
async function closeLibrary(page) {
  const tab = page.getByTestId('library-tab')
  if (!(await tab.isVisible())) return
  if (await page.getByTestId('library-rows').isVisible()) await tab.click()
  await expect(page.getByTestId('library-rows')).toBeHidden()
}

/**
 * Drag a Library row into the viewport and release inside it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} op
 */
async function place(page, op) {
  await openLibrary(page)
  await page.getByTestId(`library-row-${op}`).scrollIntoViewIfNeeded()
  await page.evaluate((op) => {
    const row = document.querySelector(`[data-testid="library-row-${op}"]`)
    const view = document.querySelector('[data-testid="viewport"]')
    if (!row || !view) throw new Error(`missing row ${op} or viewport`)
    const from = row.getBoundingClientRect()
    const to = view.getBoundingClientRect()
    const start = [from.left + from.width / 2, from.top + from.height / 2]
    const end = [to.left + to.width * 0.4, to.top + to.height * 0.3]
    const fire = (target, type, x, y) =>
      target.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 7,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: x,
          clientY: y,
          bubbles: true,
          cancelable: true,
        }),
      )
    fire(row, 'pointerdown', start[0], start[1])
    for (const t of [0.25, 0.5, 0.75, 1]) {
      fire(window, 'pointermove', start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t)
    }
    fire(window, 'pointerup', end[0], end[1])
  }, op)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await closeLibrary(page)
}

/**
 * The computed border and fill of one box.
 *
 * @param {import('@playwright/test').Locator} box
 * @returns {Promise<{ border: string, background: string }>}
 */
function lookOf(box) {
  return box.evaluate((element) => {
    const style = getComputedStyle(element)
    return { border: style.borderTopColor, background: style.backgroundColor }
  })
}

/**
 * Every `readonly` text box currently in the Inspector's sheet, with its look.
 *
 * @param {import('@playwright/test').Page} page
 */
function readOnlyLooks(page) {
  return page.$$eval('[data-testid="inspector-sheet"] input[type="text"][readonly]', (nodes) =>
    nodes.map((node) => {
      const style = getComputedStyle(node)
      return { id: node.getAttribute('data-testid'), border: style.borderTopColor, background: style.backgroundColor }
    }),
  )
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
})

test('Size is drawn as a readout and Position and Rotation as fields, in both themes (TODO/ui-170)', async ({
  page,
}, testInfo) => {
  await place(page, 'primitive.cuboid')
  await expect(page.getByTestId('inspector-size-x')).toHaveValue('40')
  mkdirSync(SNAPSHOT_DIR, { recursive: true })

  for (const scheme of /** @type {const} */ (['dark', 'light'])) {
    await page.emulateMedia({ colorScheme: scheme })
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)

    for (const axis of ['x', 'y', 'z']) {
      const size = page.getByTestId(`inspector-size-${axis}`)
      await expect(size).toHaveAttribute('readonly', '')
      await expect.poll(() => lookOf(size)).toEqual({ border: NONE, background: NONE })
      for (const id of [`inspector-position-${axis}`, `inspector-rotation-${axis}`]) {
        const look = await lookOf(page.getByTestId(id))
        expect(look.border, `${id} border, ${scheme}`).not.toBe(NONE)
        expect(look.background, `${id} fill, ${scheme}`).not.toBe(NONE)
      }
    }

    await page
      .getByTestId('inspector-transform')
      .screenshot({ path: join(SNAPSHOT_DIR, `transform-${scheme}-${testInfo.project.name}.png`) })
  }

  // With no border left to change, the ring is what says where the keyboard is.
  const size = page.getByTestId('inspector-size-x')
  await size.focus()
  await expect(size).toHaveCSS('outline-style', 'solid')
})

test('every read-only box on a drilled-into part is drawn the same way (TODO/ui-170)', async ({
  page,
}, testInfo) => {
  await place(page, 'hardware.bolt')
  // Phone width: the sheet is already open on the selection once the Library is away.
  await page.getByTestId('inspector-part-head').click()
  await expect(page.getByTestId('inspector-breadcrumb-part')).toHaveText('head')
  await expect(page.getByTestId('inspector-position-x')).toHaveAttribute('readonly', '')

  for (const scheme of /** @type {const} */ (['dark', 'light'])) {
    await page.emulateMedia({ colorScheme: scheme })
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)

    await expect
      .poll(async () => (await readOnlyLooks(page)).filter((box) => box.border !== NONE || box.background !== NONE))
      .toEqual([])
    const ids = (await readOnlyLooks(page)).map((box) => box.id)
    // Not vacuous: the frozen pose, the size, and the whole part's choices are all there.
    expect(ids).toEqual(
      expect.arrayContaining(['inspector-position-x', 'inspector-rotation-z', 'inspector-size-y']),
    )
    expect(ids.some((id) => id?.startsWith('inspector-parent-param-'))).toBe(true)

    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page
      .getByTestId('inspector-transform')
      .screenshot({ path: join(SNAPSHOT_DIR, `part-${scheme}-${testInfo.project.name}.png`) })
  }
})
