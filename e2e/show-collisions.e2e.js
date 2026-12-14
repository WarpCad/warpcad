// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { nextFrames, snapshotCanvas } from './support/canvasSnapshot.js'
import { isPhone, openLibrary, pointer, sleep, usesTrustedTouch } from './support/humanInput.js'

/**
 * **Show collisions** (`TODO/ui-178`), driven against `/`: a gizmo drag of a cube into a Pi 5 tints
 * the jack while the pointer is still down, the release draws the overlap and names it, Undo clears
 * it, a typed position does the same, a Library drop does too, and the ⚙ switch turns all of it off
 * and is remembered. Trusted CDP touch where the project has it, a mouse elsewhere.
 *
 * The whole viewport x engine matrix: gizmo drag math, a WebGL overlay, worker answers, touch.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'show-collisions-snapshots')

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
      // The Tilt test's projector is how a spec finds a world point on screen.
      tilt: (await load('/src/stores/tiltTest.js')).useTiltTestStore(),
      boundsOf: (await load('/src/core/kernel/group.js')).boundsOf,
    }
  })
  try {
    return await handle.evaluate(fn, arg)
  } finally {
    await handle.dispose()
  }
}

/**
 * A Pi 5 moved so its Ethernet jack is over the origin (or `atMm` along −X and +Y, which is up the
 * screen in the starting view), and a 6 mm cube 6 mm above the jack, selected.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} [atMm]
 * @returns {Promise<{ topMm: number, halfXMm: number, halfYMm: number }>} The jack's top and half-size.
 */
const seed = (page, atMm = 0) =>
  withStores(page, (api, atMm) => {
    api.documentStore.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } })
    const jack = () => api.boundsOf(api.documentStore.raw.bodies().find((body) => body.id === 'pi').geometry.parts.ethernet)
    const [min, max] = jack()
    api.documentStore.append({
      id: 'pi-move',
      op: 'transform.translate',
      target: 'pi',
      supersedes: 'pi',
      params: { vector: [-atMm - (min[0] + max[0]) / 2, atMm - (min[1] + max[1]) / 2, 0], rotation: [0, 0, 0] },
    })
    api.documentStore.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [6, 6, 6], center: [0, 0, max[2] + 9] } })
    api.selection.select('cube')
    return { topMm: max[2], halfXMm: (max[0] - min[0]) / 2, halfYMm: (max[1] - min[1]) / 2 }
  }, atMm)

/** @param {import('@playwright/test').Page} page @param {number[]} pointMm */
async function screenPoint(page, pointMm) {
  await nextFrames(page)
  return withStores(page, (api, p) => api.tilt.screenPointOf(p), pointMm)
}

/**
 * How red the canvas is at a world point: red less the stronger of green and blue.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number[]} pointMm
 */
async function rednessAt(page, pointMm) {
  const at = await screenPoint(page, pointMm)
  await snapshotCanvas(page, 'collision')
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  if (!box) throw new Error('no canvas')
  return page.evaluate(
    ({ fx, fy }) => {
      const image = /** @type {any} */ (window).__canvasSnaps.collision
      const offset = (Math.round(fy * image.height) * image.width + Math.round(fx * image.width)) * 4
      return image.data[offset] - Math.max(image.data[offset + 1], image.data[offset + 2])
    },
    { fx: (at.x - box.x) / box.width, fy: (at.y - box.y) / box.height },
  )
}

/**
 * Press the gizmo's Z arm and drag it so the body moves down by about `downMm`, and hold there.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} info
 * @param {number} downMm
 * @returns {Promise<() => Promise<void>>} Releases.
 */
async function dragDown(page, info, downMm) {
  await expect(page.getByTestId('gizmo-grab-arm-z')).toBeAttached()
  await nextFrames(page)
  const from = await screenPoint(page, [0, 0, 0])
  const to = await screenPoint(page, [0, 0, -downMm])
  const start = await page.getByTestId('gizmo-grab-arm-z').evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  })
  // An arm drag moves the pointer's screen travel in millimetres, and the Z arm is drawn
  // foreshortened by the default view's elevation, so it takes that much more travel.
  const reach = 1 / Math.cos((35.26 * Math.PI) / 180)
  const end = { x: start.x + (to.x - from.x) * reach, y: start.y + (to.y - from.y) * reach }
  const cdp = usesTrustedTouch(info) ? await page.context().newCDPSession(page) : null
  const steps = 16
  const at = (/** @type {number} */ i) => ({ x: start.x + ((end.x - start.x) * i) / steps, y: start.y + ((end.y - start.y) * i) / steps })
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] })
  else {
    await page.mouse.move(start.x, start.y, { steps: 3 })
    await page.mouse.down()
  }
  for (let i = 1; i <= steps; i += 1) {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...at(i), id: 1 }] })
    else await page.mouse.move(at(i).x, at(i).y)
    await sleep(25)
  }
  return async () => {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.up()
  }
}

/** Open the ⚙ menu, unfolding the pad first where an open sheet has folded it. */
async function openViewSettings(page, press) {
  if (!(await page.getByTestId('nav-settings-gear').isVisible())) await press(page.getByTestId('nav-expand-toggle'))
  await press(page.getByTestId('nav-settings-gear'))
  const toggle = page.getByTestId('show-collisions')
  await expect(toggle).toBeVisible()
  return toggle
}

const state = (page) => page.getByTestId('collision-state')

test.describe('Show collisions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  })

  test('a gizmo drag into a Pi 5 tints the jack, the release names the overlap, and Undo clears it', async ({ page }, info) => {
    const { topMm, halfXMm, halfYMm } = await seed(page)
    await expect(state(page)).toHaveAttribute('data-on', 'true')
    // The jack's top corner farthest across the screen from the cube, so neither the cube nor its
    // selection highlight is drawn there: only the tint can redden it.
    const corner = [halfXMm - 1.5, halfYMm - 1.5, topMm]
    const before = await rednessAt(page, corner)

    const release = await dragDown(page, info, 14)
    await expect(state(page)).toHaveAttribute('data-tints', /Pi 5 › ethernet/)
    await expect(page.getByTestId('collision-chip')).toHaveCount(0)
    await expect.poll(() => rednessAt(page, corner)).toBeGreaterThan(before + 60)

    await release()
    const chip = page.getByTestId('collision-chip')
    await expect(chip).toContainText('Hits Pi 5 › ethernet')
    await expect(state(page)).toHaveAttribute('data-tints', '')
    await expect(state(page)).not.toHaveAttribute('data-solids', '0')
    const cube = await withStores(page, (api) => api.boundsOf(api.documentStore.raw.bodies().find((body) => body.id === 'cube').geometry))
    // Inside both the moved cube and the jack: the exact overlap is drawn through everything.
    const shared = [0, 0, (cube[0][2] + Math.min(cube[1][2], topMm)) / 2]
    await expect.poll(() => rednessAt(page, shared)).toBeGreaterThan(60)

    // The chip never covers the navigation pad.
    const pad = await page.getByTestId('navigation-chrome').boundingBox()
    const at = await chip.boundingBox()
    if (!pad || !at) throw new Error('no chip or pad')
    expect(at.x >= pad.x + pad.width || at.x + at.width <= pad.x || at.y >= pad.y + pad.height || at.y + at.height <= pad.y, `chip over the pad: ${JSON.stringify({ at, pad })}`).toBe(true)
    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}.png`) })

    await page.getByTestId('undo-button').click()
    await expect(chip).toHaveCount(0)
    await expect(state(page)).toHaveAttribute('data-solids', '0')
    await expect.poll(() => rednessAt(page, corner)).toBeLessThan(before + 30)
  })

  test('a typed position does the same, and the red goes with the next selection', async ({ page }) => {
    const { topMm } = await seed(page)
    const z = page.getByTestId('inspector-position-z')
    await z.fill(String(Math.round(topMm)))
    await z.press('Enter')
    await expect(page.getByTestId('collision-chip')).toContainText('Hits Pi 5 › ethernet')
    await expect.poll(() => rednessAt(page, [0, 0, topMm - 1])).toBeGreaterThan(60)
    await withStores(page, (api) => api.selection.select('pi'))
    await expect(page.getByTestId('collision-chip')).toHaveCount(0)
    await expect(state(page)).toHaveAttribute('data-solids', '0')
  })

  test('dragging a new shape out of the Library tints what it is over, and names it on the drop', async ({ page }, info) => {
    // A phone's open Library covers the lower half of the view, so the Pi goes higher up.
    const atMm = isPhone(info) ? 70 : 0
    await seed(page, atMm)
    await withStores(page, (api) => api.selection.clear())
    const { press } = await pointer(page, info)
    await openLibrary(page, press)
    const row = page.getByTestId('library-row-primitive.cuboid')
    await row.scrollIntoViewIfNeeded()
    const box = await row.boundingBox()
    if (!box) throw new Error('no cuboid row')
    const from = { x: box.x + 24, y: box.y + box.height / 2 }
    const to = await screenPoint(page, [-atMm, atMm, 0])
    const cdp = usesTrustedTouch(info) ? await page.context().newCDPSession(page) : null
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 1 }] })
    else {
      await page.mouse.move(from.x, from.y, { steps: 3 })
      await page.mouse.down()
    }
    await sleep(120)
    for (let i = 1; i <= 20; i += 1) {
      const point = { x: from.x + ((to.x - from.x) * i) / 20, y: from.y + ((to.y - from.y) * i) / 20 }
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, id: 1 }] })
      else await page.mouse.move(point.x, point.y)
      await sleep(25)
    }
    await expect(state(page)).toHaveAttribute('data-tints', /Pi 5/)
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.up()
    await expect(page.getByTestId('collision-chip')).toContainText('Hits Pi 5')
    await expect(state(page)).toHaveAttribute('data-tints', '')
  })

  test('switched off in the ⚙ menu nothing turns red, and the setting is remembered', async ({ page }, info) => {
    const { topMm, halfXMm, halfYMm } = await seed(page)
    const corner = [halfXMm - 1.5, halfYMm - 1.5, topMm]
    const before = await rednessAt(page, corner)
    const z = page.getByTestId('inspector-position-z')
    await z.fill(String(Math.round(topMm + 1)))
    await z.press('Enter')
    await expect(page.getByTestId('collision-chip')).toBeVisible()

    const { press } = await pointer(page, info)
    const toggle = await openViewSettings(page, press)
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    const row = await toggle.boundingBox()
    expect(row?.height ?? 0).toBeGreaterThanOrEqual(43.5)
    await press(toggle)
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId('collision-chip')).toHaveCount(0)
    await expect(state(page)).toHaveAttribute('data-solids', '0')
    await press(page.getByTestId('nav-settings-gear'))

    await page.getByTestId('undo-button').click()
    const release = await dragDown(page, info, 14)
    await sleep(600)
    await expect(state(page)).toHaveAttribute('data-tints', '')
    expect(await rednessAt(page, corner)).toBeLessThan(before + 30)
    await release()
    await sleep(600)
    await expect(page.getByTestId('collision-chip')).toHaveCount(0)
    await expect(state(page)).toHaveAttribute('data-solids', '0')

    await page.reload()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await expect(state(page)).toHaveAttribute('data-on', 'false')
    await expect(await openViewSettings(page, press)).toHaveAttribute('aria-checked', 'false')
  })
})
