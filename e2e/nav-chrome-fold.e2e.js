// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * The navigation controls collapse to one popup icon (`TODO/ui-202`), and the fold is remembered
 * (`TODO/ui-163`). Driven against `/`, on all three viewports and all three engines: the cluster sits
 * over the WebGL canvas, the taps are touch input, and the fold is persisted to `localStorage`.
 *
 * Phone and tablet start as the icon (the Library has stepped down to icons, launchers or a sheet);
 * the laptop starts open and folds to the same icon with the pad's own button.
 *
 * The owner's case is an iPad in landscape ("the orbit controls at the bottom left take up a lot of
 * room"), so the tablet projects also run the 1180x820 landscape size.
 */

/** @param {import('@playwright/test').Page} page */
async function ready(page) {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expect(page.getByTestId('navigation-chrome')).toBeVisible()
}

/** A tap where the project has touch, a click where it has not (Firefox, laptop). */
async function tapAt(page, hasTouch, x, y) {
  if (hasTouch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

/** Tap the centre of a test id's box. */
async function tapTestId(page, hasTouch, testid) {
  const box = await page.getByTestId(testid).boundingBox()
  if (!box) throw new Error(`${testid} has no box`)
  await tapAt(page, hasTouch, box.x + box.width / 2, box.y + box.height / 2)
}

/** @param {import('@playwright/test').Page} page */
async function azimuth(page) {
  return Number(await page.getByTestId('viewport').getAttribute('data-camera-azimuth'))
}

/**
 * A one-finger drag over the canvas, as pointer events with `pointerType: 'touch'` (the same
 * handlers a finger drives, on engines that cannot emulate a real touch).
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ dx: number, dy: number }} delta
 */
async function dragCanvasOneFinger(page, { dx, dy }) {
  await page.evaluate(
    ({ dx, dy }) => {
      const canvas = document.querySelector('[data-testid="viewport-canvas"]')
      if (!canvas) throw new Error('no canvas')
      const box = canvas.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      const fire = (type, cx, cy) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            isPrimary: true,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: cx,
            clientY: cy,
            bubbles: true,
            cancelable: true,
          }),
        )
      fire('pointerdown', x, y)
      fire('pointermove', x + dx / 2, y + dy / 2)
      fire('pointermove', x + dx, y + dy)
      fire('pointerup', x + dx, y + dy)
    },
    { dx, dy },
  )
  await page.waitForTimeout(80)
}

/** What the browser's hit test finds at a point, as a test id or tag. */
function hitAt(page, x, y) {
  return page.evaluate(
    ([px, py]) => {
      const el = document.elementFromPoint(px, py)
      if (!el) return 'nothing'
      const owner = el.closest('[data-testid]')
      return owner ? owner.getAttribute('data-testid') : el.tagName
    },
    [x, y],
  )
}

/** Whether this project is the laptop one, where the Library has its labels and the cluster starts open. */
const isLaptop = (/** @type {import('@playwright/test').TestInfo} */ info) => info.project.name.endsWith('-laptop')

/** @param {import('@playwright/test').Page} page */
async function elevation(page) {
  return Number(await page.getByTestId('viewport').getAttribute('data-camera-elevation'))
}

/**
 * The inline form (labelled Library): fold to the icon, check the icon, tap the old pad area, pan,
 * open the popup, unfold, reload while folded. Shared by the laptop and the landscape-iPad case.
 *
 * @param {import('@playwright/test').Page} page
 * @param {boolean} hasTouch
 */
async function foldAndUnfold(page, hasTouch) {
  const chrome = page.getByTestId('navigation-chrome')
  const toggle = page.getByTestId('nav-expand-toggle')
  const fold = page.getByTestId('nav-fold')

  // Open by default (a first visit finds the pad), with the fold button inside the cluster.
  await expect(page.getByTestId('nav-step-right')).toBeVisible()
  await expect(toggle).toHaveCount(0)
  await expect(fold).toBeVisible()
  await expect(fold).toHaveAttribute('aria-label', 'Hide navigation controls')
  const open = await chrome.boundingBox()
  const foldBox = await fold.boundingBox()
  if (!open || !foldBox) throw new Error('no cluster box')
  expect(foldBox.x + foldBox.width, 'the fold button is in the cluster').toBeLessThanOrEqual(open.x + open.width + 0.5)
  expect(foldBox.width, 'fold button tap size').toBeGreaterThanOrEqual(36)

  // A drag mode chosen before the fold must survive it, and show on the icon.
  await tapTestId(page, hasTouch, 'nav-mode-pan')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-drag-mode', 'pan')
  const padBox = await page.getByTestId('nav-reset').boundingBox()
  if (!padBox) throw new Error('no pad box')
  const oldPad = { x: padBox.x + padBox.width / 2, y: padBox.y + padBox.height / 2 }
  const before = await azimuth(page)

  await tapTestId(page, hasTouch, 'nav-fold')

  // Feedback: one icon, no bigger than 60 px each way, aria-expanded false, showing the mode.
  await expect(toggle).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle).toHaveAttribute('aria-label', 'Navigation controls')
  await expect(page.getByTestId('nav-expand-word')).toHaveText('Pan')
  await expect(page.getByTestId('nav-step-right')).toBeHidden()
  await expect(fold).toBeHidden()
  const folded = await chrome.boundingBox()
  const toggleBox = await toggle.boundingBox()
  if (!folded || !toggleBox) throw new Error('no folded box')
  expect(folded.width, 'folded cluster width').toBeLessThanOrEqual(60)
  expect(folded.height, 'folded cluster height').toBeLessThanOrEqual(60)
  expect(toggleBox.width, 'folded control stays a tap target').toBeGreaterThanOrEqual(44 - 0.5)

  // The canvas under the old pad takes a tap and no pad button is pressed.
  expect(await hitAt(page, oldPad.x, oldPad.y)).not.toMatch(/^nav-/)
  expect(await hitAt(page, oldPad.x, oldPad.y)).not.toBe('navigation-chrome')
  await tapAt(page, hasTouch, oldPad.x, oldPad.y)
  await page.waitForTimeout(150)
  expect(await azimuth(page)).toBeCloseTo(before, 1)

  // A one-finger drag still works while folded (the mode is Pan, so the target moves).
  const targetBefore = await page.getByTestId('viewport').getAttribute('data-camera-target')
  await dragCanvasOneFinger(page, { dx: 90, dy: 30 })
  await expect
    .poll(async () => page.getByTestId('viewport').getAttribute('data-camera-target'), { timeout: 5000 })
    .not.toBe(targetBefore)

  // The icon opens the popup: the whole cluster, in the drag mode it was left in, with the way back inline.
  await tapTestId(page, hasTouch, 'nav-expand-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('nav-step-right')).toBeVisible()
  await expect(page.getByTestId('nav-fold')).toHaveCount(0)
  await expect(page.getByTestId('nav-mode-pan')).toHaveAttribute('aria-pressed', 'true')
  await tapTestId(page, hasTouch, 'nav-unfold')
  await expect(toggle).toHaveCount(0)
  await expect(page.getByTestId('nav-step-right')).toBeVisible()
  await expect(page.getByTestId('nav-fold')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('warpcad.navFolded'))).toBe('0')

  // Fold again, reload: still the icon, and stored under the documented key.
  await tapTestId(page, hasTouch, 'nav-fold')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expect(toggle).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('nav-step-right')).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('warpcad.navFolded'))).toBe('1')
  await tapTestId(page, hasTouch, 'nav-expand-toggle')
  await expect(page.getByTestId('nav-step-right')).toBeVisible()

  // And the popup's pad is the working pad: Orbit mode, then a step moves the azimuth.
  await tapTestId(page, hasTouch, 'nav-mode-orbit')
  await expect(page.getByTestId('nav-step-right')).toBeVisible()
  await tapTestId(page, hasTouch, 'nav-step-left')
  await expect.poll(() => azimuth(page), { timeout: 5000 }).not.toBeCloseTo(before, 1)
}

test.describe('navigation controls: one popup icon (TODO/ui-202)', () => {
  test('a fresh load is the icon at phone and tablet and the open cluster at laptop', async ({ page }, info) => {
    await ready(page)
    const toggle = page.getByTestId('nav-expand-toggle')
    if (isLaptop(info)) {
      await expect(page.getByTestId('nav-step-right')).toBeVisible()
      await expect(page.getByTestId('nav-fold')).toBeVisible()
      await expect(toggle).toHaveCount(0)
      await expect(page.getByTestId('navigation-chrome')).toHaveScreenshot('nav-open.png', { maxDiffPixelRatio: 0.02, animations: 'disabled' })
      return
    }
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-label', 'Navigation controls')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('nav-expand-word')).toHaveText('Orbit')
    await expect(page.getByTestId('nav-step-right')).toBeHidden()
    const box = await toggle.boundingBox()
    if (!box) throw new Error('no icon box')
    expect(box.width, 'one --tap square').toBeGreaterThanOrEqual(43.5)
    expect(box.width).toBeLessThanOrEqual(60)
    expect(box.height).toBeLessThanOrEqual(60)
    const chrome = await page.getByTestId('navigation-chrome').boundingBox()
    if (!chrome) throw new Error('no chrome box')
    expect(chrome.width, 'the corner holds the icon alone').toBeLessThanOrEqual(60)
    expect(chrome.height).toBeLessThanOrEqual(60)
    await expect(page.getByTestId('navigation-chrome')).toHaveScreenshot(`nav-icon.png`, { maxDiffPixelRatio: 0.02, animations: 'disabled' })
  })

  test('opens above the icon, ▲ moves the camera and leaves it open, a tap on a body closes it and selects', async ({
    page,
    hasTouch,
  }, info) => {
    test.skip(isLaptop(info), 'the laptop starts open; its popup is the folded case below')
    await ready(page)
    await page.evaluate(async () => {
      const documentModule = await window.__e2eImport('/src/stores/document.js')
      documentModule.useDocumentStore().append({
        id: 'cubeA',
        op: 'primitive.cuboid',
        name: 'Cube 1',
        params: { size: [40, 40, 40], center: [0, 0, 20] },
      })
    })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    const toggle = page.getByTestId('nav-expand-toggle')

    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const popup = page.getByTestId('nav-popup')
    await expect(popup).toBeVisible()
    const popupBox = await popup.boundingBox()
    const iconBox = await toggle.boundingBox()
    if (!popupBox || !iconBox) throw new Error('no boxes')
    expect(popupBox.y + popupBox.height, 'the popup sits above the icon').toBeLessThanOrEqual(iconBox.y + 0.5)
    expect(popupBox.x, 'inside the screen').toBeGreaterThanOrEqual(0)
    for (const id of ['nav-mode-orbit', 'nav-mode-pan', 'nav-mode-select', 'nav-settings-gear', 'nav-step-up', 'nav-reset', 'nav-zoom-in', 'nav-zoom-out', 'nav-fold']) {
      await expect(page.getByTestId(id)).toBeVisible()
    }
    await expect(popup).toHaveScreenshot(`nav-popup.png`, { maxDiffPixelRatio: 0.02, animations: 'disabled' })

    // ▲ five times is the normal use: the camera moves and the popup stays.
    const before = await elevation(page)
    for (let i = 0; i < 3; i += 1) await tapTestId(page, hasTouch, 'nav-step-up')
    await expect.poll(() => elevation(page), { timeout: 5000 }).not.toBeCloseTo(before, 0)
    await expect(popup).toBeVisible()
    await tapTestId(page, hasTouch, 'nav-zoom-in')
    await expect(popup).toBeVisible()

    // A mode chosen inside shows on the icon, and does not close it.
    await tapTestId(page, hasTouch, 'nav-mode-pan')
    await expect(popup).toBeVisible()
    await expect(page.getByTestId('nav-expand-word')).toHaveText('Pan')
    await tapTestId(page, hasTouch, 'nav-mode-orbit')

    // A tap on the body: the popup closes and the press still reaches the canvas.
    const canvas = await page.getByTestId('viewport-canvas').boundingBox()
    if (!canvas) throw new Error('no canvas box')
    await tapAt(page, hasTouch, canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.4)
    await expect(popup).toBeHidden()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-id', 'cubeA')
  })

  test('closes on a second tap on the icon and on Escape, with focus back on the icon', async ({ page, hasTouch }, info) => {
    test.skip(isLaptop(info), 'the laptop starts open')
    await ready(page)
    const toggle = page.getByTestId('nav-expand-toggle')
    const popup = page.getByTestId('nav-popup')
    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(popup).toBeVisible()
    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(popup).toBeHidden()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(popup).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expect(toggle).toBeFocused()
  })

  test('the popup and a Library or Operations pop-out close each other', async ({ page, hasTouch }, info) => {
    test.skip(isLaptop(info), 'the pop-outs belong to the narrower Library tiers')
    await ready(page)
    const popup = page.getByTestId('nav-popup')
    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(popup).toBeVisible()
    await page.evaluate(async () => {
      const layout = await window.__e2eImport('/src/stores/panelLayout.js')
      layout.usePanelLayoutStore().openPopout = 'library-section:basic'
    })
    await expect(popup).toBeHidden()
    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(popup).toBeVisible()
    expect(
      await page.evaluate(async () => (await window.__e2eImport('/src/stores/panelLayout.js')).usePanelLayoutStore().openPopout),
    ).toBe('nav:chrome')
  })

  test('at laptop width the pad folds to the same icon, keeps the canvas tappable and the mode, and is remembered across a reload', async ({
    page,
    hasTouch,
  }, info) => {
    test.skip(!isLaptop(info), 'phone and tablet start as the icon')
    await ready(page)
    await foldAndUnfold(page, hasTouch)
  })

  test('a one-finger drag orbits while the cluster is the icon', async ({ page, hasTouch }, info) => {
    await ready(page)
    if (isLaptop(info)) await tapTestId(page, hasTouch, 'nav-fold')
    await expect(page.getByTestId('nav-expand-toggle')).toHaveAttribute('aria-expanded', 'false')
    const before = await azimuth(page)
    await dragCanvasOneFinger(page, { dx: 120, dy: 0 })
    await expect.poll(() => azimuth(page), { timeout: 5000 }).not.toBeCloseTo(before, 0)
  })

  test('a corrupt stored value leaves the form the width calls for', async ({ page }, info) => {
    await page.addInitScript(() => localStorage.setItem('warpcad.navFolded', 'garbage'))
    await ready(page)
    if (isLaptop(info)) await expect(page.getByTestId('nav-step-right')).toBeVisible()
    else await expect(page.getByTestId('nav-expand-toggle')).toBeVisible()
  })

  test('at 1180x820 landscape (the iPad) the Library is labelled, the pad starts open and folds to the icon', async ({ page, hasTouch }, info) => {
    test.skip(!info.project.name.endsWith('-tablet'), 'the landscape iPad case lives in the tablet projects')
    await page.setViewportSize({ width: 1180, height: 820 })
    await ready(page)
    await foldAndUnfold(page, hasTouch)
  })

  test('on a phone a sheet closes an open popup, and the icon rides above the sheet', async ({ page, hasTouch }, info) => {
    test.skip(!info.project.name.endsWith('-phone'), 'the sheet raises the icon at phone width only')
    await ready(page)
    await page.evaluate(async () => {
      const documentModule = await window.__e2eImport('/src/stores/document.js')
      documentModule.useDocumentStore().append({
        id: 'cubeA',
        op: 'primitive.cuboid',
        name: 'Cube 1',
        params: { size: [40, 40, 40], center: [0, 0, 20] },
      })
    })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    const toggle = page.getByTestId('nav-expand-toggle')
    const popup = page.getByTestId('nav-popup')
    const inspector = page.getByTestId('inspector')

    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(popup).toBeVisible()
    const resting = await toggle.boundingBox()
    await tapTestId(page, hasTouch, 'inspector-tab')
    await expect(inspector).toHaveAttribute('data-open', 'true')
    await expect(popup).toBeHidden()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const lifted = await toggle.boundingBox()
    if (!resting || !lifted) throw new Error('no icon box')
    expect(lifted.y, 'the sheet lifts the icon').toBeLessThan(resting.y)
    const sheet = await inspector.boundingBox()
    if (sheet) expect(lifted.y + lifted.height, 'above the sheet').toBeLessThanOrEqual(sheet.y + 0.5)

    // Open over the sheet, then close the sheet: the popup does not come back by itself.
    await tapTestId(page, hasTouch, 'nav-expand-toggle')
    await expect(page.getByTestId('nav-step-right')).toBeVisible()
    await tapTestId(page, hasTouch, 'inspector-tab')
    await expect(inspector).toHaveAttribute('data-open', 'false')
    await expect(popup).toBeHidden()
    await expect(toggle).toBeVisible()
  })
})
