// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * A box-select leaves the camera where it was (`TODO/ui-168`), driven against `/`.
 *
 * Engines and viewports: all three engines (chromium, firefox, webkit) at all three viewports
 * (phone, tablet, laptop), the full matrix from `playwright.config.js`. The box is a canvas
 * gesture, the camera readout comes from the WebGL scene, and the bug showed first on a tablet.
 *
 * Before the fix the first few pixels of a press (under `CLICK_SLOP_PX`) fell through to the orbit,
 * so a box-select turned the view by a degree or two. These specs read `data-camera-azimuth` and
 * `data-camera-elevation` before, part-way through and after the gesture. The control case orbits
 * on purpose, so a passing "unchanged" is not just a camera that never moves.
 *
 * Pointers are real `PointerEvent`s dispatched on the canvas, like `selection-inspector.e2e.js`,
 * so one helper drives every engine, with `pointerType` set to `mouse` or `touch`.
 */

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} op
 * @param {number} fx
 * @param {number} fy
 */
async function dropShape(page, op, fx, fy) {
  await page.evaluate(
    ({ op, fx, fy }) => {
      const row = document.querySelector(`[data-testid="library-row-${op}"]`)
      const view = document.querySelector('[data-testid="viewport"]')
      if (!row || !view) throw new Error(`missing row ${op} or viewport`)
      const from = row.getBoundingClientRect()
      const to = view.getBoundingClientRect()
      const startX = from.left + from.width / 2
      const startY = from.top + from.height / 2
      const endX = to.left + to.width * fx
      const endY = to.top + to.height * fy
      const fire = (target, type, x, y) =>
        target.dispatchEvent(
          new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true }),
        )
      fire(row, 'pointerdown', startX, startY)
      for (const t of [0.25, 0.5, 0.75, 1]) fire(window, 'pointermove', startX + (endX - startX) * t, startY + (endY - startY) * t)
      fire(window, 'pointerup', endX, endY)
    },
    { op, fx, fy },
  )
  await page.waitForTimeout(120)
}

/**
 * Two shapes at the positions `selection-inspector.e2e.js`'s marquee test already proves, then the
 * Library closed so a phone's sheet is not over the canvas.
 *
 * @param {import('@playwright/test').Page} page
 */
async function placeTwoShapes(page) {
  const rows = page.getByTestId('library-rows')
  if (!(await rows.isVisible())) await page.getByTestId('library-tab').click()
  await expect(rows).toBeVisible()
  await dropShape(page, 'primitive.cuboid', 0.28, 0.42)
  await dropShape(page, 'primitive.cylinder', 0.72, 0.3)
  // A phone keeps the Library behind a tab (its sheet covers the canvas); wider screens keep it open.
  const tab = page.getByTestId('library-tab')
  if ((await tab.isVisible()) && (await rows.isVisible())) {
    await tab.click()
    await expect(rows).toBeHidden()
  }
}

/** @param {import('@playwright/test').Page} page */
async function openNavChrome(page) {
  const toggle = page.getByTestId('nav-expand-toggle')
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  }
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {'orbit' | 'select'} mode
 */
async function setDragMode(page, mode) {
  await openNavChrome(page)
  await page.getByTestId(`nav-mode-${mode}`).click()
  await expect(page.getByTestId('navigation-chrome')).toHaveAttribute('data-drag-mode', mode)
}

/** @param {import('@playwright/test').Page} page */
async function camera(page) {
  const view = page.getByTestId('viewport')
  return {
    azimuth: await view.getAttribute('data-camera-azimuth'),
    elevation: await view.getAttribute('data-camera-elevation'),
  }
}

/**
 * Fire one pointer event on the canvas at a fraction of its box.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ type: 'pointerdown' | 'pointermove' | 'pointerup', fx: number, fy: number, pointerType?: string, ctrl?: boolean }} options
 */
async function fire(page, { type, fx, fy, pointerType = 'mouse', ctrl = false }) {
  await page.evaluate(
    ({ type, fx, fy, pointerType, ctrl }) => {
      const canvas = document.querySelector('[data-testid="viewport-canvas"]')
      if (!canvas) throw new Error('no canvas')
      const box = canvas.getBoundingClientRect()
      canvas.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 21,
          pointerType,
          isPrimary: true,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          ctrlKey: ctrl,
          clientX: box.left + box.width * fx,
          clientY: box.top + box.height * fy,
          bubbles: true,
          cancelable: true,
        }),
      )
    },
    { type, fx, fy, pointerType, ctrl },
  )
}

/**
 * Press, move in many small steps to the far corner (eased in, so the first several land under the
 * slop), reading the camera after several of them, then release.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ pointerType?: string, ctrl?: boolean }} options
 * @param {{ azimuth: string | null, elevation: string | null }} expected
 */
async function boxDragCameraStays(page, { pointerType = 'mouse', ctrl = false }, expected) {
  const [fromFx, fromFy, toFx, toFy] = [0.15, 0.18, 0.8, 0.5]
  await fire(page, { type: 'pointerdown', fx: fromFx, fy: fromFy, pointerType, ctrl })
  const steps = 60
  for (let i = 1; i <= steps; i++) {
    // Quadratic ease-in: the first moves are a fraction of a pixel to a few pixels, so several of
    // them land under the click slop, which is where the camera used to turn.
    const t = (i / steps) ** 2
    await fire(page, { type: 'pointermove', fx: fromFx + (toFx - fromFx) * t, fy: fromFy + (toFy - fromFy) * t, pointerType, ctrl })
    if (i === 3 || i === 6 || i === 10 || i === 30) {
      await page.waitForTimeout(60)
      expect(await camera(page), `camera after move ${i}`).toEqual(expected)
    }
  }
  await fire(page, { type: 'pointerup', fx: toFx, fy: toFy, pointerType, ctrl })
  await page.waitForTimeout(90)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await placeTwoShapes(page)
})

for (const pointerType of ['mouse', 'touch']) {
  test(`a Select-mode box drag selects both shapes and never turns the view (${pointerType})`, async ({ page }) => {
    await setDragMode(page, 'select')
    const before = await camera(page)
    await boxDragCameraStays(page, { pointerType }, before)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '2')
    expect(await camera(page)).toEqual(before)
  })
}

test('Ctrl or Cmd plus a mouse box drag selects both shapes and never turns the view', async ({ page }) => {
  // Dispatched pointer events carry `ctrlKey` the same on every engine, so Cmd on a Mac (`metaKey`)
  // is covered by the unit spec; the in-browser path is identical.
  const before = await camera(page)
  await boxDragCameraStays(page, { ctrl: true }, before)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '2')
  expect(await camera(page)).toEqual(before)
})

test('a click with a 2 to 3 px wobble on empty space leaves the view alone', async ({ page }) => {
  const before = await camera(page)
  const canvas = await page.getByTestId('viewport-canvas').boundingBox()
  if (!canvas) throw new Error('no canvas box')
  const px = (n) => n / canvas.width
  const py = (n) => n / canvas.height
  const [fx, fy] = [0.05, 0.9]
  await fire(page, { type: 'pointerdown', fx, fy })
  await fire(page, { type: 'pointermove', fx: fx + px(2), fy })
  await fire(page, { type: 'pointermove', fx: fx + px(2), fy: fy + py(1) })
  await fire(page, { type: 'pointermove', fx: fx + px(3), fy: fy + py(1) })
  await page.waitForTimeout(60)
  expect(await camera(page)).toEqual(before)
  await fire(page, { type: 'pointerup', fx: fx + px(3), fy: fy + py(1) })
  await page.waitForTimeout(90)
  expect(await camera(page)).toEqual(before)
})

test('control: a plain Orbit drag does turn the view', async ({ page }) => {
  const before = await camera(page)
  await fire(page, { type: 'pointerdown', fx: 0.05, fy: 0.9 })
  for (let i = 1; i <= 20; i++) await fire(page, { type: 'pointermove', fx: 0.05 + i * 0.008, fy: 0.9 })
  await fire(page, { type: 'pointerup', fx: 0.21, fy: 0.9 })
  await page.waitForTimeout(90)
  expect((await camera(page)).azimuth).not.toBe(before.azimuth)
})
