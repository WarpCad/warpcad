// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { nextFrames, snapshotCanvas } from './support/canvasSnapshot.js'
import { pointer, sleep, usesTrustedTouch } from './support/humanInput.js'
import { expectNavClear } from './support/navChrome.js'

/**
 * The **Tilt test** (`TODO/ui-177`), driven against `/`: gating of its toolbar button, the edge
 * tap, the slider and typed angles, the red tint and the exact overlap seen through the copy, the
 * tick marks, Include plug clearance, Done, Escape and an edit under it.
 *
 * The fixture is `core-114`'s unit fixture (a Pi 5 under a case with a screw post below the
 * ethernet jack), so its hit ranges are the ones `src/core/tilt.spec.js` works out by hand. The
 * whole viewport x engine matrix: a WebGL copy and overlay, worker results, touch.
 */

const FIXTURE = join(process.cwd(), 'e2e', 'fixtures', 'tilt-pi-case.ndjson')
const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'tilt-test-snapshots')

/** `core-114`'s hand-worked interval ends, degrees. */
const ETHERNET = [3.5539, 13.1782]
/** Where `core-114` first meets `clearance-ethernet`, degrees. */
const CLEARANCE_ETHERNET = 2.9096

/** The case's far bottom edge, mm: the side away from the jacks. */
const HINGE_MID = [-14, 28, -8]

/**
 * @param {import('@playwright/test').Page} page
 */
async function openFixture(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true })
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true })
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  const chooser = await chooserEvent
  await chooser.setFiles({ name: 'tilt-pi-case.ndjson', mimeType: 'text/plain', buffer: readFileSync(FIXTURE) })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
}

/**
 * The running app's own stores, for setup and for reading where things are on screen.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(api: any, arg: any) => any} fn
 * @param {any} [arg]
 */
async function withStores(page, fn, arg) {
  const handle = await page.evaluateHandle(async () => {
    const load = (/** @type {string} */ path) => /** @type {any} */ (window).__e2eImport(path)
    return {
      documentStore: (await load('/src/stores/document.js')).useDocumentStore(),
      selection: (await load('/src/stores/selection.js')).useSelectionStore(),
      tilt: (await load('/src/stores/tiltTest.js')).useTiltTestStore(),
    }
  })
  try {
    return await handle.evaluate(fn, arg)
  } finally {
    await handle.dispose()
  }
}

/** @param {import('@playwright/test').Page} page @param {string[]} ids */
const select = (page, ids) =>
  withStores(page, (api, ids) => {
    api.selection.clear()
    ids.forEach((id, index) => (index === 0 ? api.selection.select(id) : api.selection.toggle(id)))
  }, ids)

/**
 * The Tilt test button, opening its group first where the toolbar shows groups.
 *
 * @param {import('@playwright/test').Page} page
 */
async function tiltButton(page) {
  const button = page.getByTestId('op-tilt-test')
  if (!(await button.isVisible())) {
    const launcher = page.getByTestId('ops-group-arrange')
    if ((await launcher.isVisible()) && (await launcher.isEnabled())) await launcher.click()
  }
  return button
}

/** @param {import('@playwright/test').Page} page */
const documentVersion = (page) => withStores(page, (api) => api.documentStore.version)

/** Every body's centre and bounds as the view announces them. @param {import('@playwright/test').Page} page */
const sceneBodies = (page) =>
  page.$$eval('[data-testid="scene-bodies"] li', (nodes) =>
    nodes.map((node) => `${node.getAttribute('data-body-id')}:${node.getAttribute('data-body-bounds')}`),
  )

/**
 * Where a world point is on screen, once the view has drawn.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number[]} pointMm
 */
async function screenPoint(page, pointMm) {
  await nextFrames(page)
  const at = await withStores(page, (api, p) => api.tilt.screenPointOf(p), pointMm)
  expect(at, `${pointMm} has a place on screen`).not.toBeNull()
  return /** @type {{ x: number, y: number }} */ (at)
}

/**
 * Tap a screen point the way the project can: trusted touch, a touchscreen tap, or a mouse.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} info
 * @param {{ x: number, y: number }} at
 */
async function tapAt(page, info, at) {
  const covered = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-testid'), at)
  expect(covered, 'the edge is not under an overlay').toBe('viewport-canvas')
  if (usesTrustedTouch(info)) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y, id: 1 }] })
    await sleep(60)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else if (info.project.use.hasTouch) {
    await page.touchscreen.tap(at.x, at.y)
  } else {
    await page.mouse.click(at.x, at.y)
  }
}

/**
 * Select the case, press Tilt test and tap the case's far bottom edge.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} info
 */
async function openTilt(page, info) {
  const { press } = await pointer(page, info)
  await select(page, ['case'])
  await press(await tiltButton(page))
  await expect(page.getByTestId('tilt-banner')).toContainText('Tap the edge it rocks on')
  await tapAt(page, info, await screenPoint(page, HINGE_MID))
  const panel = page.getByTestId('tilt-panel')
  await expect(panel).toBeVisible()
  return { panel, press }
}

/**
 * The mark on the lifting side of the slider. Pushing the case down instead runs it into the
 * board, which marks the other side.
 *
 * @param {import('@playwright/test').Page} page
 */
const liftingTick = (page) => page.locator('[data-testid="tilt-tick"]:not([data-from^="-"])')

/** @param {import('@playwright/test').Page} page @param {string} value */
async function typeAngle(page, value) {
  const field = page.getByTestId('tilt-degrees')
  await field.fill(value)
  await field.press('Enter')
}

/**
 * Whether the canvas shows the overlap colour near the overlap's own screen point, through the copy.
 *
 * @param {import('@playwright/test').Page} page
 */
async function redAtOverlap(page) {
  const pointMm = await withStores(page, (api) => api.tilt.overlapPointMm())
  if (pointMm === null) return false
  const at = await screenPoint(page, pointMm)
  await snapshotCanvas(page, 'overlap')
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  if (!box) throw new Error('no canvas')
  return page.evaluate(
    ({ fx, fy }) => {
      const image = /** @type {any} */ (window).__canvasSnaps.overlap
      const css = getComputedStyle(document.documentElement).getPropertyValue('--scene-overlap').trim()
      const want = [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16))
      const cx = Math.round(fx * image.width)
      const cy = Math.round(fy * image.height)
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -6; dx <= 6; dx += 1) {
          const offset = ((cy + dy) * image.width + (cx + dx)) * 4
          if (want.every((value, i) => Math.abs(image.data[offset + i] - value) <= 4)) return true
        }
      }
      return false
    },
    { fx: (at.x - box.x) / box.width, fy: (at.y - box.y) / box.height },
  )
}

test.describe('Tilt test', () => {
  test('the button needs exactly one body and something else to check it against', async ({ page }) => {
    await openFixture(page)
    const hint = /select the one part that tilts/i

    await select(page, [])
    let button = await tiltButton(page)
    if (await button.isVisible()) {
      await expect(button).toBeDisabled()
      await expect(button).toHaveAttribute('title', hint)
    }
    await select(page, ['case', 'pi'])
    button = await tiltButton(page)
    await expect(button).toBeDisabled()
    await expect(button).toHaveAttribute('title', hint)

    await select(page, ['case'])
    button = await tiltButton(page)
    await expect(button).toBeEnabled()
    // Icons only, the button shares Hinge between's slot, so the toolbar is no taller for it.
    if ((await page.getByTestId('operations-toolbar').getAttribute('data-ops-tier')) === 'icons') {
      await expect(button).toBeVisible()
      await expect(page.getByTestId('operation-hinge-between')).toBeHidden()
    }

    await withStores(page, (api) => api.documentStore.setViewHidden('pi', { hidden: true }))
    await expect(await tiltButton(page)).toBeDisabled()
  })

  test('tap the edge, tilt, see what it hits, and leave the project alone', async ({ page }, info) => {
    test.slow()
    await openFixture(page)
    // Something done before the test, for Undo to take back after it.
    await withStores(page, (api) => {
      api.documentStore.append({ id: 'extra', op: 'primitive.cuboid', name: 'Extra', params: { size: [5, 5, 5], center: [200, 0, 0] } }, { origin: 'local' })
    })
    const version = await documentVersion(page)
    const bodies = await sceneBodies(page)

    const { panel, press } = await openTilt(page, info)
    await expect(panel).toHaveAttribute('data-edge', /^-14,-?\d+,-8;-14,-?\d+,-8$/)
    await expect(page.getByTestId('tilt-degrees')).toHaveValue('0')
    const hits = page.getByTestId('tilt-hits')
    await expect(hits).toContainText('Clear at 0°')

    // The tick marks, from the sweep.
    await expect(panel).toHaveAttribute('data-sweep', 'done', { timeout: 30_000 })
    const tick = liftingTick(page)
    await expect(tick).toHaveAttribute('data-parts', 'Pi 5 › ethernet')
    for (const [attribute, expected] of [['data-from', ETHERNET[0]], ['data-to', ETHERNET[1]]]) {
      const value = Number(await tick.getAttribute(/** @type {string} */ (attribute)))
      expect(Math.abs(value - /** @type {number} */ (expected))).toBeLessThanOrEqual(0.1)
    }

    await typeAngle(page, '14')
    await expect(hits).toContainText('Clear at 14°')

    await typeAngle(page, '10')
    await expect(hits).toContainText(/At 10°: Pi 5 › ethernet \(\d+(\.\d+)? mm³\)/)
    await expect.poll(() => redAtOverlap(page)).toBe(true)
    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-hit.png`) })

    await typeAngle(page, '0')
    await expect(hits).toContainText('Clear at 0°')
    await expect(panel).toHaveAttribute('data-hit-count', '0')

    // A tap on the tick range jumps to the middle of the hit.
    await press(tick)
    await expect(hits).toContainText(/At 8\.4°: Pi 5 › ethernet/)

    await press(page.getByTestId('tilt-include-clearance'))
    await expect(panel).toHaveAttribute('data-sweep', 'done', { timeout: 30_000 })
    // The USB plug zones are hit a little before the jack's, so the mark starts at or before it.
    const withClearance = liftingTick(page)
    await expect(withClearance).toHaveAttribute('data-parts', /clearance-ethernet/)
    expect(Number(await withClearance.getAttribute('data-from'))).toBeLessThanOrEqual(CLEARANCE_ETHERNET + 0.1)
    await typeAngle(page, '10')
    await expect(hits).toContainText('clearance-ethernet')

    await press(page.getByTestId('tilt-done'))
    await expect(panel).toBeHidden()
    expect(await sceneBodies(page)).toEqual(bodies)
    expect(await documentVersion(page)).toBe(version)
    await page.getByTestId('undo-button').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  })

  test('Change edge goes back a step, and Escape leaves from either step', async ({ page }, info) => {
    await openFixture(page)
    const version = await documentVersion(page)
    const { panel, press } = await openTilt(page, info)

    await press(page.getByTestId('tilt-change-edge'))
    await expect(panel).toBeHidden()
    await expect(page.getByTestId('tilt-banner')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('tilt-banner')).toBeHidden()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-id', 'case')

    await press(await tiltButton(page))
    await press(page.getByTestId('tilt-cancel'))
    await expect(page.getByTestId('tilt-banner')).toBeHidden()

    await openTilt(page, info)
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(page.getByTestId('tilt-banner')).toBeHidden()
    expect(await documentVersion(page)).toBe(version)
  })

  test('an edit while the test is open ends it and says why', async ({ page }, info) => {
    await openFixture(page)
    const { panel } = await openTilt(page, info)
    await withStores(page, (api) => {
      api.documentStore.append({ id: 'late', op: 'primitive.cuboid', name: 'Late', params: { size: [5, 5, 5], center: [200, 0, 0] } }, { origin: 'mcp' })
    })
    await expect(panel).toBeHidden()
    await expect(page.getByText('The model changed; start the Tilt test again')).toBeVisible()
  })

  test('the slider tilts the copy by drag, and the layout fits the width', async ({ page }, info) => {
    await openFixture(page)
    const { panel, press } = await openTilt(page, info)
    await expect(panel).toHaveAttribute('data-sweep', 'done', { timeout: 30_000 })
    const slider = page.getByTestId('tilt-slider')
    const box = await slider.boundingBox()
    const sheet = await panel.boundingBox()
    const size = page.viewportSize()
    if (!box || !sheet || !size) throw new Error('nothing to measure')

    // Tap-size targets, nothing off the side, and a bottom sheet on a phone.
    for (const id of ['tilt-slider', 'tilt-done', 'tilt-change-edge', 'tilt-degrees', 'tilt-tick']) {
      const target = await page.getByTestId(id).first().boundingBox()
      expect(target?.height ?? 0, `${id} height`).toBeGreaterThanOrEqual(38)
    }
    expect(sheet.x).toBeGreaterThanOrEqual(0)
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(size.width + 0.5)
    if (info.project.name.endsWith('-phone')) {
      expect(sheet.y + sheet.height).toBeGreaterThan(size.height - 70)
      expect(sheet.height).toBeLessThan(size.height * 0.4)
    } else {
      const toolbar = await page.getByTestId('operations-toolbar').boundingBox()
      expect(sheet.y).toBeGreaterThanOrEqual((toolbar?.y ?? 0) + (toolbar?.height ?? 0) - 0.5)
    }

    // Drag the thumb from 0° (the middle) towards +10°. A quarter of the track is 22.5°.
    const thumb = 44
    const x0 = box.x + box.width / 2
    const x1 = x0 + ((box.width - thumb) * 10) / 90
    const y = box.y + box.height / 2
    const hits = page.getByTestId('tilt-hits')
    if (usesTrustedTouch(info)) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y, id: 1 }] })
      for (let i = 1; i <= 8; i += 1) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y, id: 1 }] })
        await sleep(20)
      }
      // Red while the finger is still down.
      await expect(panel).not.toHaveAttribute('data-hit-count', '0')
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else if (info.project.use.hasTouch) {
      // This engine has a tap but no touch drag: a tap on the track jumps the thumb there.
      await page.touchscreen.tap(x1, y)
    } else {
      await page.mouse.move(x0, y)
      await page.mouse.down()
      await page.mouse.move(x1, y, { steps: 8 })
      await expect(panel).not.toHaveAttribute('data-hit-count', '0')
      await page.mouse.up()
    }
    await expect.poll(async () => Number.parseFloat(await page.getByTestId('tilt-degrees').inputValue())).toBeGreaterThan(5)
    await expect(hits).toContainText('ethernet')
    await expect(hits).toContainText('mm³')
    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-dragged.png`) })
    await press(page.getByTestId('tilt-done'))
  })
})

/**
 * The panel's controls, with no scroll inside it: each is the topmost element at its own centre. The
 * mark is left out, since it is there only after the sweep.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} state
 */
async function expectControlsInReach(page, state) {
  const ids = ['tilt-slider', 'tilt-degrees', 'tilt-change-edge', 'tilt-done']
  await expect
    .poll(
      () =>
        page.evaluate(
          (ids) =>
            ids.filter((id) => {
              const control = /** @type {Element} */ (document.querySelector(`[data-testid="${id}"]`))
              const box = control.getBoundingClientRect()
              return !control.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 4))
            }),
          ids,
        ),
      { message: `${state}: panel controls out of reach` },
    )
    .toEqual([])
}

/**
 * The checkbox and the hit line scroll into the panel, clear of the buttons held at its foot.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} state
 */
async function expectScrollsIntoReach(page, state) {
  for (const id of ['tilt-hits', 'tilt-include-clearance']) {
    const control = page.getByTestId(id)
    await control.evaluate((el) => el.scrollIntoView({ block: 'nearest' }))
    const onTop = await control.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
    })
    expect(onTop, `${state}: ${id} after scrolling`).toBe(true)
  }
  await page.getByTestId('tilt-slider').evaluate((el) => el.closest('[data-testid="tilt-panel"]')?.scrollTo(0, 0))
}

test.describe('TODO/ui-224 — from tablet width up the panel stops above the navigation controls', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) <= 640, 'the panel is a bottom sheet on a phone')

  test('every navigation button is on top, and the slider and buttons stay in sight', async ({ page }, info) => {
    await openFixture(page)
    const { panel } = await openTilt(page, info)
    await expect(panel).toHaveAttribute('data-sweep', 'done', { timeout: 30_000 })
    const full = page.viewportSize() ?? { width: 1440, height: 900 }
    const laptop = full.width >= 1100
    if (laptop) {
      // The gear's preset list opens higher than the pad itself.
      await page.getByTestId('nav-settings-gear').click()
      await expectNavClear(page, 'tilt-panel', 'the gear menu open')
      await page.getByTestId('nav-settings-gear').click()
      await page.setViewportSize({ width: 1280, height: 720 })
    }
    await expectNavClear(page, 'tilt-panel', 'the Tilt test')
    await expectControlsInReach(page, 'the Tilt test')
    // A hit line and the Section panel: the tallest the two get together.
    await typeAngle(page, '10')
    await expect(page.getByTestId('tilt-hits')).toContainText('At 10°')
    await expectControlsInReach(page, 'the Tilt test with a hit')
    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-clear.png`) })
    await expectScrollsIntoReach(page, 'the Tilt test')
    if (!laptop) return
    // A laptop window less its browser's own bars: the panel is shorter than its contents and scrolls.
    await page.setViewportSize({ width: 1280, height: 660 })
    await expectNavClear(page, 'tilt-panel', 'at 1280 x 660')
    await expectControlsInReach(page, 'at 1280 x 660')
    await expectScrollsIntoReach(page, 'at 1280 x 660')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-clear-660.png`) })
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.getByTestId('section-toggle').click()
    await expect(page.getByTestId('section-panel')).toBeVisible()
    await expect(panel).toBeVisible()
    await expectNavClear(page, 'tilt-panel', 'the Section panel open')
    await expectControlsInReach(page, 'the Section panel open')
    await page.getByTestId('section-off').click()
    // Too short for both: it keeps four tap targets' height, with the slider and buttons still in sight.
    await page.setViewportSize({ width: 1280, height: 560 })
    await expect.poll(async () => Math.round((await panel.boundingBox())?.height ?? 0)).toBe(176)
    await expectControlsInReach(page, 'at 1280 x 560')
    // Taller again: nothing of the short window's height is left behind.
    await page.setViewportSize(full)
    await expectNavClear(page, 'tilt-panel', 'the full window again')
    await expectControlsInReach(page, 'the full window again')
  })
})
