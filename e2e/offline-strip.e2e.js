// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { clickAssistant } from './support/assistantEntry.js'
import { openNavChrome } from './support/navChrome.js'
import { opsMember } from './support/opsMember.js'

/**
 * `TODO/ui-223`: on a phone the strip at the foot (*"WarpCad is ready to work offline"*, or *"A new
 * version of WarpCad is available"*) shortens the app. The sheets placed from the window's foot have to
 * stand on the strip, not on the window, or they cover the tabs they dock above.
 *
 * Driven against `/` of the production build with the service worker on: a first visit raises the
 * offline strip by itself.
 */

const PREVIEW = process.env.E2E_PREVIEW === '1'

/** @typedef {import('@playwright/test').Page} Page */

/** Put boxes (or any features) in the document, as placed ones would be. @param {Page} page @param {object[]} features */
async function seed(page, features) {
  await page.evaluate(async (list) => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const store = useDocumentStore()
    for (const feature of list) store.append(feature, { origin: 'local' })
  }, features)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(features.length))
}

const box = (/** @type {string} */ id, /** @type {number} */ x, size = [10, 10, 10]) => ({
  id,
  op: 'primitive.cuboid',
  name: id,
  params: { size, center: [x, 0, size[2] / 2] },
})

/** @param {Page} page @param {string[]} ids */
async function select(page, ids) {
  await page.evaluate(async (list) => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const selection = useSelectionStore()
    selection.clear()
    list.forEach((id, i) => (i === 0 ? selection.select(id) : selection.toggle(id)))
  }, ids)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', String(ids.length))
}

/** Whether the element is what a tap at its middle would land on. @param {Page} page @param {string} testId */
function topmost(page, testId) {
  return page.evaluate((id) => {
    const element = document.querySelector(`[data-testid="${id}"]`)
    if (!element) return `no ${id}`
    const r = element.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (hit && element.contains(hit)) return 'topmost'
    return `covered by ${hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? hit?.tagName}`
  }, testId)
}

/** @param {Page} page @param {string} testId */
const expectTopmost = (page, testId) => expect.poll(() => topmost(page, testId), { message: testId }).toBe('topmost')

/** How far the sheet's foot is below the strip's top (0 or less is clear of it). @param {Page} page @param {string} sheetId */
function overStripPx(page, sheetId) {
  return page.evaluate((id) => {
    const sheet = document.querySelector(`[data-testid="${id}"]`)
    const strip = document.querySelector('.update-slot > *')
    if (!sheet) throw new Error(`no ${id}`)
    const foot = strip ? strip.getBoundingClientRect().top : window.innerHeight
    return Math.round(sheet.getBoundingClientRect().bottom - foot)
  }, sheetId)
}

/** @param {Page} page @param {string} sheetId */
const expectClearOfStrip = (page, sheetId) =>
  expect.poll(() => overStripPx(page, sheetId), { message: `${sheetId} over the strip, px` }).toBeLessThanOrEqual(0)

/** How far the Operations toolbar's foot is below the sheet's top (0 or less is clear of it). @param {Page} page @param {string} sheetId */
function overToolbarPx(page, sheetId) {
  return page.evaluate((id) => {
    const sheet = document.querySelector(`[data-testid="${id}"]`)
    const toolbar = document.querySelector('[data-testid="operations-toolbar"]')
    if (!sheet || !toolbar) throw new Error(`no ${id} or toolbar`)
    return Math.round(toolbar.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top)
  }, sheetId)
}

/** The panel is clear of the toolbar and the strip, and its foot buttons are what a tap lands on. @param {Page} page @param {string[]} buttons */
async function expectPanelBetween(page, buttons) {
  await expect.poll(() => overToolbarPx(page, 'analysis-panel'), { message: 'the Analyse panel over the toolbar, px' }).toBeLessThanOrEqual(0)
  await expectClearOfStrip(page, 'analysis-panel')
  for (const id of buttons) {
    await expectTopmost(page, id)
    expect((await page.getByTestId(id).boundingBox())?.height).toBeGreaterThanOrEqual(43.5)
  }
}

/** Open **Will it tip?** on one box from the Inspector, leaving the Inspector folded. @param {Page} page */
async function openTippingPanel(page) {
  await seed(page, [box('tall', 0, [60, 60, 200])])
  await select(page, ['tall'])
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true') await page.getByTestId('inspector-tab').click()
  const view = page.getByTestId('inspector-view-inspector')
  if (await view.isVisible()) await view.click()
  const button = page.getByTestId('inspector-analyse-tipping')
  await button.scrollIntoViewIfNeeded()
  await button.click()
  await expect(page.getByTestId('analysis-panel-verdict')).toBeVisible()
  if ((await inspector.getAttribute('data-open')) === 'true') await page.getByTestId('inspector-tab').click()
  await expect(inspector).not.toHaveAttribute('data-open', 'true')
  await expect(page.getByTestId('analysis-panel')).toBeVisible()
}

/** Raise the "new version" strip, which a second deploy would (`pwa-update` proves that part). @param {Page} page */
async function raiseUpdateStrip(page) {
  await page.evaluate(async () => {
    const { useAppUpdateStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/appUpdate.js')
    useAppUpdateStore().needRefresh = true
  })
  await expect(page.getByTestId('pwa-update-toast')).toBeVisible()
}

test.describe('TODO/ui-223 — on a phone the foot sheets stand on the offline strip', () => {
  test.skip(!PREVIEW, 'the service worker exists only in the production build — run with E2E_PREVIEW=1')
  test.use({ serviceWorkers: 'allow' })
  test.setTimeout(120_000)

  test.beforeEach(async ({ page }, info) => {
    test.skip(!info.project.name.endsWith('-phone'), 'the sheets dock at the foot at phone width only')
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await expect(page.getByTestId('pwa-offline-ready')).toBeVisible({ timeout: 60_000 })
  })

  test('the Analyse panel leaves the Inspector tab on top, and comes back down when the strip goes', async ({ page }) => {
    await openTippingPanel(page)
    await expectTopmost(page, 'inspector-tab')
    await expectTopmost(page, 'library-tab')
    await expectClearOfStrip(page, 'analysis-panel')

    await page.getByTestId('inspector-tab').click()
    await expect(page.getByTestId('inspector')).toHaveAttribute('data-open', 'true')
    await page.getByTestId('inspector-tab').click()

    await page.getByTestId('pwa-offline-ready-dismiss').click()
    await expect(page.getByTestId('pwa-offline-ready')).toBeHidden()
    await expect(page.getByTestId('analysis-panel')).toBeVisible()
    await expectTopmost(page, 'inspector-tab')
    // Back on the tabs: no gap left where the strip was.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const panel = document.querySelector('[data-testid="analysis-panel"]')?.getBoundingClientRect()
          const tab = document.querySelector('[data-testid="inspector-tab"]')?.getBoundingClientRect()
          return panel && tab ? Math.abs(Math.round(tab.top - panel.bottom)) : 99
        }),
      )
      .toBeLessThanOrEqual(2)
  })

  // `TODO/ui-229`: the smallest phone, where the panel standing on the strip reached up over the toolbar.
  test('at 320 x 568 the Analyse panel stays under the Operations toolbar, as the strip goes and comes', async ({ page }) => {
    await openTippingPanel(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await expectPanelBetween(page, ['analysis-panel-tilt-it', 'analysis-panel-done'])
    await page.getByTestId('pwa-offline-ready-dismiss').click()
    await expect(page.getByTestId('pwa-offline-ready')).toBeHidden()
    await expectPanelBetween(page, ['analysis-panel-tilt-it', 'analysis-panel-done'])
    await raiseUpdateStrip(page)
    await expectPanelBetween(page, ['analysis-panel-tilt-it', 'analysis-panel-done'])
    await expectTopmost(page, 'pwa-update-reload')
  })

  test('at 320 x 568 the tallest form, a Strength check result, scrolls inside the panel with its buttons held', async ({ page }) => {
    await seed(page, [box('bar', 0, [60, 12, 6])])
    await select(page, ['bar'])
    // The Inspector's sheet is too short here to tap in; the button is pressed where it is.
    await page.getByTestId('inspector-analyse-strength').dispatchEvent('click')
    await page.setViewportSize({ width: 320, height: 568 })
    const inspector = page.getByTestId('inspector')
    if ((await inspector.getAttribute('data-open')) === 'true') await page.getByTestId('inspector-tab').click()
    await page.getByTestId('analysis-panel-strength-load').fill('2')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('analysis-panel-strength-result')).toBeVisible()
    await expectPanelBetween(page, ['analysis-panel-show-on-part', 'analysis-panel-done'])
    const scrolled = await page.getByTestId('analysis-panel').evaluate((panel) => {
      panel.scrollTop = panel.scrollHeight
      return { top: panel.scrollTop, more: panel.scrollHeight - panel.clientHeight }
    })
    expect(scrolled.more).toBeGreaterThan(0)
    expect(scrolled.top).toBeGreaterThan(0)
    await expectPanelBetween(page, ['analysis-panel-show-on-part', 'analysis-panel-done'])
  })

  test('the two-button update strip at 320 px, coming while the panel is open', async ({ page }) => {
    await page.getByTestId('pwa-offline-ready-dismiss').click()
    await page.setViewportSize({ width: 320, height: 700 })
    await openTippingPanel(page)
    await raiseUpdateStrip(page)
    await expectTopmost(page, 'inspector-tab')
    await expectClearOfStrip(page, 'analysis-panel')
    await expectTopmost(page, 'pwa-update-reload')
  })

  test('the navigation popup over the Analyse panel docks above the strip', async ({ page }) => {
    await openTippingPanel(page)
    await openNavChrome(page)
    await expectClearOfStrip(page, 'nav-popup')
    await expectTopmost(page, 'pwa-offline-ready-dismiss')
  })

  test('the Tilt test sheet leaves the Library tab on top', async ({ page }) => {
    await openTippingPanel(page)
    await page.getByTestId('analysis-panel-tilt-it').click()
    await expect(page.getByTestId('tilt-panel')).toBeVisible()
    await expectTopmost(page, 'library-tab')
    await expectClearOfStrip(page, 'tilt-panel')
  })

  // The Inspector's tab is drawn over the list, not under it, so a hit test on the tab alone proves
  // nothing: the list has to end above it.
  test('the Overlap list ends above both tabs', async ({ page }) => {
    await seed(page, [box('a', 0), box('b', 5)])
    await select(page, ['a', 'b'])
    await (await opsMember(page, 'op-overlap')).click()
    await expect(page.getByTestId('overlap-results')).toHaveAttribute('data-status', 'done')
    await expectTopmost(page, 'library-tab')
    await expectTopmost(page, 'inspector-tab')
    await expectClearOfStrip(page, 'overlap-results')
    await expect
      .poll(() =>
        page.evaluate(() => {
          const list = document.querySelector('[data-testid="overlap-results"]')?.getBoundingClientRect()
          const tab = document.querySelector('[data-testid="inspector-tab"]')?.getBoundingClientRect()
          return list && tab ? Math.round(list.bottom - tab.top) : 999
        }),
      )
      .toBeLessThanOrEqual(2)
  })

  test('the Hinge between sheet leaves the Library tab on top', async ({ page }) => {
    await seed(page, [box('camera', -15, [30, 50, 20]), box('screen', 15, [30, 50, 20])])
    await select(page, ['camera', 'screen'])
    await (await opsMember(page, 'operation-hinge-between')).click()
    await expect(page.getByTestId('hinge-between-panel')).toBeVisible()
    await expectTopmost(page, 'library-tab')
    await expectClearOfStrip(page, 'hinge-between-panel')
  })

  test('the Repeat sheet leaves the Library tab on top', async ({ page }) => {
    await seed(page, [{ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } }])
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().selectPart('pi', 'hole1', false)
    })
    await (await opsMember(page, 'op-repeat')).click()
    await expect(page.getByTestId('repeat-sheet')).toBeVisible()
    await expectTopmost(page, 'library-tab')
    await expectClearOfStrip(page, 'repeat-sheet')
  })

  test('the Assistant sheet does not cover the strip', async ({ page }) => {
    await clickAssistant(page)
    await page.evaluate(async () => {
      const { useAssistantStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/assistant.js')
      useAssistantStore().view = 'chat'
    })
    await expect(page.getByTestId('assistant-panel')).toBeVisible()
    await expectTopmost(page, 'pwa-offline-ready-dismiss')
    await expectClearOfStrip(page, 'assistant-panel')
  })
})

/** Open the Assistant on its chat view, whatever the key says. @param {Page} page */
async function openChat(page) {
  await clickAssistant(page)
  await page.evaluate(async () => {
    const { useAssistantStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/assistant.js')
    useAssistantStore().view = 'chat'
  })
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
}

/** The gap between the sheet's foot and the strip's top, or the window's foot with no strip: 0 is standing on it. @param {Page} page */
const expectOnStrip = (page) =>
  expect.poll(() => overStripPx(page, 'assistant-panel'), { message: 'the Assistant sheet off the strip, px' }).toBe(0)

/** The message box and Send are on screen and what a tap lands on. @param {Page} page */
async function expectComposerInReach(page) {
  await expectTopmost(page, 'ai-input')
  await expectTopmost(page, 'ai-send')
}

/** Raise a keyboard that covers `px` of the layout viewport, as `visualViewport` reports it. @param {Page} page @param {number} px */
async function raiseKeyboard(page, px) {
  await page.evaluate((covered) => {
    const visual = /** @type {VisualViewport} */ (window.visualViewport)
    Object.defineProperty(visual, 'height', { configurable: true, get: () => window.innerHeight - covered })
    visual.dispatchEvent(new Event('resize'))
  }, px)
}

/** How far the sheet's foot is above the window's. @param {Page} page */
const sheetLiftPx = (page) =>
  page.evaluate(() => Math.round(window.innerHeight - (document.querySelector('[data-testid="assistant-panel"]')?.getBoundingClientRect().bottom ?? NaN)))

test.describe('TODO/ui-228 — at tablet width the Assistant sheet stands on the offline strip', () => {
  test.skip(!PREVIEW, 'the service worker exists only in the production build — run with E2E_PREVIEW=1')
  test.use({ serviceWorkers: 'allow' })
  test.setTimeout(120_000)

  test.beforeEach(async ({ page }, info) => {
    test.skip(!info.project.name.endsWith('-tablet'), 'from 641 to 1099 px, where the chat is a sheet')
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await expect(page.getByTestId('pwa-offline-ready')).toBeVisible({ timeout: 60_000 })
  })

  test('at 641, 820 and 1099 px, folded, half and tall, the strip can be pressed', async ({ page }) => {
    await openChat(page)
    for (const width of [641, 820, 1099]) {
      await page.setViewportSize({ width, height: 1180 })
      for (const height of ['peek', 'half', 'full']) {
        await page.getByTestId(`ai-sheet-${height}`).click()
        await expectOnStrip(page)
        await expectTopmost(page, 'pwa-offline-ready-dismiss')
        if (height !== 'peek') await expectComposerInReach(page)
      }
    }
    // 1100 px: the column beside the viewport, inside the app, so above the strip without the rule.
    await page.setViewportSize({ width: 1100, height: 900 })
    await expect(page.getByTestId('assistant-panel')).toHaveCSS('position', 'static')
    await expectTopmost(page, 'pwa-offline-ready-dismiss')
    await expectClearOfStrip(page, 'assistant-panel')
  })

  test('the sheet comes down when the strip goes, and up again for the update strip', async ({ page }) => {
    await openChat(page)
    await page.getByTestId('pwa-offline-ready-dismiss').click()
    await expect(page.getByTestId('pwa-offline-ready')).toBeHidden()
    await expect.poll(() => sheetLiftPx(page), { message: 'no strip: at the window’s foot' }).toBe(0)

    await raiseUpdateStrip(page)
    await expectOnStrip(page)
    await expectTopmost(page, 'pwa-update-reload')
    await expectTopmost(page, 'pwa-update-later')
    await expectComposerInReach(page)

    await page.getByTestId('pwa-update-later').click()
    await expect(page.getByTestId('pwa-update-toast')).toBeHidden()
    await expect.poll(() => sheetLiftPx(page), { message: 'the strip dismissed' }).toBe(0)
  })

  test('a raised keyboard lifts the sheet by the taller of the keyboard and the strip', async ({ page }) => {
    await openChat(page)
    await raiseKeyboard(page, 300)
    await expect.poll(() => sheetLiftPx(page), { message: 'with the strip' }).toBe(300)
    await expectComposerInReach(page)
    await page.getByTestId('pwa-offline-ready-dismiss').click()
    await expect(page.getByTestId('pwa-offline-ready')).toBeHidden()
    await expect.poll(() => sheetLiftPx(page), { message: 'without the strip' }).toBe(300)
  })

  test('on a short window the message box and Send stay in reach, inside the sheet', async ({ page }) => {
    await openChat(page)
    // A short split window and a phone held sideways (`TODO/ui-236`).
    for (const size of [{ width: 820, height: 600 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size)
      for (const height of ['half', 'full']) {
        await page.getByTestId(`ai-sheet-${height}`).click()
        await expectOnStrip(page)
        await expectTopmost(page, 'pwa-offline-ready-dismiss')
        await expectComposerInReach(page)
        const sheet = await page.getByTestId('assistant-panel').boundingBox()
        const send = await page.getByTestId('ai-send').boundingBox()
        expect(send.y + send.height, `Send inside the sheet, ${size.width}x${size.height} ${height}`).toBeLessThanOrEqual(sheet.y + sheet.height + 0.5)
      }
    }
  })
})
