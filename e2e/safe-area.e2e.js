// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { opsMember } from './support/opsMember.js'

/**
 * Safe-area insets (`TODO/ui-120`): on a notched phone no always-visible control sits under the
 * status bar, the Dynamic Island, the rounded corners or the home indicator, in portrait and
 * landscape, while the 3D view still runs edge to edge.
 *
 * Playwright's engines report zero `env(safe-area-inset-*)`, so the device itself cannot be
 * driven here. What is testable is the contract: the four `--layout-safe-*` custom properties
 * (`src/styles/semantic.css`) are the only place `env()` is read, and the chrome reads them. The
 * spec sets them on `<html>` to iPhone 15 values and asserts, by bounding box, that each piece
 * of chrome lies wholly inside the safe rectangle. A bar that paints its background under the
 * notch is fine; what must clear the inset is its content, so a bar is measured by its content
 * box (border box minus padding).
 *
 * Phone and tablet, portrait and landscape, with a screenshot at each; laptop asserts nothing
 * moved. Canvas is only a bounding box here: Chromium and WebKit.
 */

const PORTRAIT = { top: 59, right: 0, bottom: 34, left: 0 }
const LANDSCAPE = { top: 0, right: 59, bottom: 21, left: 59 }

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ top: number, right: number, bottom: number, left: number }} insets
 */
async function setInsets(page, insets) {
  await page.evaluate((i) => {
    const style = document.documentElement.style
    style.setProperty('--layout-safe-top', `${i.top}px`)
    style.setProperty('--layout-safe-right', `${i.right}px`)
    style.setProperty('--layout-safe-bottom', `${i.bottom}px`)
    style.setProperty('--layout-safe-left', `${i.left}px`)
  }, insets)
  // Two frames: let the layout settle before measuring.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

/**
 * The content box of the element with this test id (border box minus padding and border), or
 * null when it is absent or not displayed.
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 * @returns {Promise<{ left: number, top: number, right: number, bottom: number } | null>}
 */
function contentBox(page, testId) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`)
    if (!el) return null
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden') return null
    const px = (/** @type {string} */ v) => parseFloat(v) || 0
    return {
      left: rect.left + px(cs.paddingLeft) + px(cs.borderLeftWidth),
      top: rect.top + px(cs.paddingTop) + px(cs.borderTopWidth),
      right: rect.right - px(cs.paddingRight) - px(cs.borderRightWidth),
      bottom: rect.bottom - px(cs.paddingBottom) - px(cs.borderBottomWidth),
    }
  }, testId)
}

/**
 * @param {{ left: number, top: number, right: number, bottom: number }} box
 * @param {{ width: number, height: number }} size
 * @param {{ top: number, right: number, bottom: number, left: number }} insets
 */
function expectInside(box, size, insets) {
  const eps = 0.5
  expect(box.left).toBeGreaterThanOrEqual(insets.left - eps)
  expect(box.top).toBeGreaterThanOrEqual(insets.top - eps)
  expect(box.right).toBeLessThanOrEqual(size.width - insets.right + eps)
  expect(box.bottom).toBeLessThanOrEqual(size.height - insets.bottom + eps)
}

// The chrome that is always on screen. `phoneOnly` ones exist only at phone width; the rail
// only in the icons tier; a piece that is not displayed at this size is skipped, not failed.
const CHROME = ['app-header', 'library-tab', 'operations-toolbar', 'library-rail', 'navigation-chrome']

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport-canvas')).toBeVisible()
})

for (const orientation of ['portrait', 'landscape']) {
  test(`chrome clears the safe-area insets, ${orientation}`, async ({ page }, testInfo) => {
    const project = testInfo.project.name
    test.skip(project.endsWith('laptop'), 'laptop has no insets; see the laptop test')

    const base = testInfo.project.use.viewport
    if (!base) throw new Error('project has no viewport')
    const size = orientation === 'portrait' ? base : { width: base.height, height: base.width }
    await page.setViewportSize(size)
    await expect(page.getByTestId('viewport-canvas')).toBeVisible()

    const insets = orientation === 'portrait' ? PORTRAIT : LANDSCAPE
    const canvasBefore = await contentBox(page, 'viewport-canvas')
    await setInsets(page, insets)

    let measured = 0
    for (const id of CHROME) {
      const box = await contentBox(page, id)
      if (!box) continue
      measured += 1
      try {
        expectInside(box, size, insets)
      } catch (error) {
        throw new Error(`${id} ${JSON.stringify(box)} leaves the safe rectangle: ${error.message.split('\n')[0]}`)
      }
    }
    // The header and the nav chrome exist at every size; anything less means the test measured nothing.
    expect(measured).toBeGreaterThanOrEqual(3)

    // The canvas keeps the screen under the insets: its bottom edge stays on the screen edge. Its top
    // follows the header (which grows by the top inset), and in landscape its sides follow the
    // side columns, which widen by the side insets; in portrait there are no side insets to absorb.
    const canvasAfter = await contentBox(page, 'viewport-canvas')
    expect(canvasAfter?.bottom).toBe(canvasBefore?.bottom)
    if (orientation === 'portrait') {
      expect(canvasAfter?.left).toBe(canvasBefore?.left)
      expect(canvasAfter?.right).toBe(canvasBefore?.right)
    }

    await page.screenshot({ path: testInfo.outputPath(`safe-area-${orientation}.png`) })
  })
}

test('with zero insets nothing moves (laptop and any inset-free device)', async ({ page }, testInfo) => {
  const ids = [...CHROME, 'viewport-canvas']
  const before = {}
  for (const id of ids) before[id] = await contentBox(page, id)
  await setInsets(page, { top: 0, right: 0, bottom: 0, left: 0 })
  for (const id of ids) expect(await contentBox(page, id)).toEqual(before[id])
  await page.screenshot({ path: testInfo.outputPath('safe-area-zero.png') })
})

// `TODO/ui-184`: the phone's dock sheets sit above the Library's tab, never over it. The tab is
// `52px + --layout-safe-bottom` tall, so a sheet that ignored the inset covered the tab's top
// 34 px on an iPhone. Each sheet is opened through its store's own state (what arms it is
// covered by its own spec); only where it lands on the screen is measured here.
const DOCK_SHEETS = [
  { name: 'Repeat', testId: 'repeat-sheet', open: `{ const s = (await load('/src/stores/repeat.js')).useRepeatStore(); s.seed = { bodyId: 'e2e', path: [] }; s.armed = true }` },
  { name: 'Tilt test', testId: 'tilt-panel', open: `{ (await load('/src/stores/tiltTest.js')).useTiltTestStore().step = 'tilt' }` },
  { name: 'Hinge between', testId: 'hinge-between-panel', open: `{ (await load('/src/stores/hingeBetween.js')).useHingeBetweenStore().armed = true }` },
  { name: 'Overlap results', testId: 'overlap-results', open: `{ (await load('/src/stores/overlapCheck.js')).useOverlapCheckStore().open = true }` },
]

for (const insets of [PORTRAIT, { top: 0, right: 0, bottom: 0, left: 0 }]) {
  for (const sheet of DOCK_SHEETS) {
    test(`${sheet.name} clears the Library tab, bottom inset ${insets.bottom}px`, async ({ page }, testInfo) => {
      const base = testInfo.project.use.viewport
      test.skip(!base || base.width > 640, 'the sheets dock above the Library tab at phone width only')
      /** @type {string[]} */
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))

      await setInsets(page, insets)
      await page.evaluate(async (source) => {
        const load = (/** @type {string} */ path) => /** @type {any} */ (window).__e2eImport(path)
        await new Function('load', `return (async () => ${source})()`)(load)
      }, sheet.open)
      await expect(page.getByTestId(sheet.testId)).toBeVisible()
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

      const tab = await page.getByTestId('library-tab').boundingBox()
      const box = await page.getByTestId(sheet.testId).boundingBox()
      if (!tab || !box) throw new Error('the Library tab or the sheet has no box')
      // The tab's box grows by the inset (44px of tab plus the inset; the 52px token also covers an 8px gap).
      expect(tab.height).toBeGreaterThanOrEqual(44 + insets.bottom - 0.5)
      expect(box.y + box.height, `${sheet.name} bottom edge against the Library tab's top (${tab.y})`).toBeLessThanOrEqual(tab.y + 0.5)
      expect(errors).toEqual([])
      await page.screenshot({ path: testInfo.outputPath(`dock-${sheet.testId}-${insets.bottom}.png`) })
    })
  }
}

// `TODO/ui-189`: what is teleported to <body> clears the header too. Each overlay is measured
// against the header's own bottom edge, with a 62 px top inset (an iPhone's status bar and
// Dynamic Island). The phone Help sheet covers the header by design, so it only clears the inset.
const TOP_INSET = { top: 62, right: 0, bottom: 34, left: 0 }

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} source run with `load(path)` for the app's modules
 */
async function inApp(page, source) {
  await page.evaluate(async (body) => {
    const load = (/** @type {string} */ path) => /** @type {any} */ (window).__e2eImport(path)
    await new Function('load', `return (async () => ${body})()`)(load)
  }, source)
}

/**
 * The top of `locator` is at or below `floor` (default: the header's bottom edge).
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} locator
 * @param {string} name
 * @param {number} [floor]
 */
async function expectBelow(page, locator, name, floor) {
  await expect(locator).toBeVisible()
  const header = await page.getByTestId('app-header').boundingBox()
  if (!header) throw new Error('the header has no box')
  const limit = floor ?? header.y + header.height
  // Polled: a toast or sheet may still be sliding into place.
  await expect.poll(async () => (await locator.boundingBox())?.y ?? -1, { message: `${name} top` }).toBeGreaterThanOrEqual(limit - 0.5)
}

test.describe('overlays clear the header and the top inset', () => {
  test.beforeEach(async ({ page }) => {
    await setInsets(page, TOP_INSET)
  })

  test('Help: the sheet and its close button', async ({ page }, testInfo) => {
    const phone = (testInfo.project.use.viewport?.width ?? 0) <= 640
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expectBelow(page, page.getByTestId('help-close'), 'Help close button', phone ? TOP_INSET.top : undefined)
    const sheet = await page.getByTestId('help-sheet').boundingBox()
    const size = page.viewportSize()
    if (!sheet || !size) throw new Error('no Help sheet box')
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(size.height + 0.5)
    await page.screenshot({ path: testInfo.outputPath('overlay-help.png') })
  })

  test('a toast and a dialog', async ({ page }, testInfo) => {
    await inApp(page, `{ (await load('/src/stores/toasts.js')).useToastsStore().show({ text: 'Exported part.stl', testid: 'e2e-toast', lingerMs: null }) }`)
    await expectBelow(page, page.getByTestId('e2e-toast'), 'toast')
    await inApp(page, `{ (await load('/src/stores/projectSettings.js')).useProjectSettingsStore().open() }`)
    await expectBelow(page, page.getByTestId('project-settings-dialog'), 'dialog')
    await page.screenshot({ path: testInfo.outputPath('overlay-toast-dialog.png') })
  })

  test('the Appearance card sheet', async ({ page }, testInfo) => {
    test.skip((testInfo.project.use.viewport?.width ?? 0) <= 640, 'a bottom sheet at phone width')
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-appearance').click()
    await expectBelow(page, page.getByTestId('appearance-sheet'), 'Appearance sheet')
  })

  test('the Align and Fillet popovers, with a phone snapshot', async ({ page }, testInfo) => {
    await placeCube(page)
    for (const [button, popover] of [['operation-align', 'align-popover'], ['operation-fillet', 'fillet-chamfer-popover']]) {
      await (await opsMember(page, button)).click()
      await expectBelow(page, page.getByTestId(popover), popover)
      if (popover === 'align-popover' && testInfo.project.name.endsWith('phone')) {
        await page.screenshot({ path: testInfo.outputPath('overlay-align-phone.png') })
      }
      await page.keyboard.press('Escape')
      await expect(page.getByTestId(popover)).toHaveCount(0)
    }
  })
})

/**
 * Drag the Library's Cube row into the viewport (the drop selects it), then put the Library away.
 * @param {import('@playwright/test').Page} page
 */
async function placeCube(page) {
  if (!(await page.getByTestId('library-rows').isVisible())) await page.getByTestId('library-tab').click()
  const row = page.getByTestId('library-row-primitive.cuboid')
  await expect(row).toBeVisible()
  await page.evaluate(() => {
    const from = document.querySelector('[data-testid="library-row-primitive.cuboid"]')?.getBoundingClientRect()
    const to = document.querySelector('[data-testid="viewport"]')?.getBoundingClientRect()
    const target = document.querySelector('[data-testid="library-row-primitive.cuboid"]')
    if (!from || !to || !target) throw new Error('no Cube row or viewport')
    const fire = (/** @type {EventTarget} */ el, /** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y) =>
      el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true }))
    const [sx, sy] = [from.left + from.width / 2, from.top + from.height / 2]
    const [ex, ey] = [to.left + to.width * 0.5, to.top + to.height * 0.34]
    fire(target, 'pointerdown', sx, sy)
    for (const t of [0.25, 0.5, 0.75, 1]) fire(window, 'pointermove', sx + (ex - sx) * t, sy + (ey - sy) * t)
    fire(window, 'pointerup', ex, ey)
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
  if (await page.getByTestId('library-tab').isVisible() && await page.getByTestId('library-rows').isVisible()) await page.getByTestId('library-tab').click()
}
