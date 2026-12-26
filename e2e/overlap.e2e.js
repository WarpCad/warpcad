// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { nextFrames, snapshotCanvas } from './support/canvasSnapshot.js'
import { isPhone, pointer } from './support/humanInput.js'
import { expectNavClear } from './support/navChrome.js'

/**
 * **Overlap** (`TODO/ui-176`), driven against `/`: the button's gate, the red drawn through a cube,
 * the list, the re-check after a typed move and an Undo, a Pi 5's jack with and without clearance
 * zones, a tapped row, and every way the check is put away. The closed findings it re-runs: the red
 * takes no clicks (`ui-041`) and asking about two bodies does not move the view (`ui-168`).
 *
 * The whole viewport x engine matrix: a depth-test-off WebGL overlay, worker results, a bottom sheet
 * at phone width.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'overlap-snapshots')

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

/** @param {import('@playwright/test').Page} page @param {string[]} ids */
const select = (page, ids) =>
  withStores(page, (api, ids) => {
    api.selection.clear()
    ids.forEach((id, index) => (index === 0 ? api.selection.select(id) : api.selection.toggle(id)))
  }, ids)

/** Two 10 mm cubes sharing 5 mm on X, and a third well away. @param {import('@playwright/test').Page} page */
const seedCubes = (page) =>
  withStores(page, (api) => {
    for (const [id, name, x] of [['a', 'Cube 1', 0], ['b', 'Cube 2', 5], ['far', 'Cube 3', -40]]) {
      api.documentStore.append({ id, op: 'primitive.cuboid', name, params: { size: [10, 10, 10], center: [x, 0, 5] } })
    }
  })

/** A Pi 5 and a box over the far end of its Ethernet jack. @param {import('@playwright/test').Page} page */
const seedPi = (page) =>
  withStores(page, (api) => {
    api.documentStore.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } })
    const pi = api.documentStore.raw.bodies().find((body) => body.id === 'pi')
    const [min, max] = api.boundsOf(pi.geometry.parts.ethernet)
    api.documentStore.append({
      id: 'box',
      op: 'primitive.cuboid',
      name: 'Box',
      params: { size: [4, max[1] - min[1] - 2, max[2] - min[2] - 2], center: [max[0], (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] },
    })
  })

/**
 * The Overlap button, opening its group first where the toolbar shows groups.
 *
 * @param {import('@playwright/test').Page} page
 */
async function overlapButton(page) {
  const button = page.getByTestId('op-overlap')
  if ((await button.count()) === 0) {
    const launcher = page.getByTestId('ops-group-arrange')
    if ((await launcher.isVisible()) && (await launcher.isEnabled())) await launcher.click()
  }
  return button
}

/** Select these and press Overlap, the way the project can. */
async function openOverlap(page, info, ids) {
  const { press } = await pointer(page, info)
  await select(page, ids)
  await press(await overlapButton(page))
  const results = page.getByTestId('overlap-results')
  await expect(results).toHaveAttribute('data-status', 'done')
  return { results, press }
}

/** @param {import('@playwright/test').Page} page @param {number[]} pointMm */
async function screenPoint(page, pointMm) {
  await nextFrames(page)
  return withStores(page, (api, p) => api.tilt.screenPointOf(p), pointMm)
}

/**
 * How red the canvas is at a world point: red less the stronger of green and blue, so a red blended
 * over a blue cube still reads well above what the cube alone does.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number[]} pointMm
 */
async function rednessAt(page, pointMm) {
  const at = await screenPoint(page, pointMm)
  // The list is teleported over the canvas's box at phone width.
  const hide = await page.addStyleTag({ content: '[data-testid=overlap-results]{visibility:hidden !important}' })
  await snapshotCanvas(page, 'overlap')
  await hide.evaluate((node) => node.remove())
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  if (!box) throw new Error('no canvas')
  return page.evaluate(
    ({ fx, fy }) => {
      const image = /** @type {any} */ (window).__canvasSnaps.overlap
      const offset = (Math.round(fy * image.height) * image.width + Math.round(fx * image.width)) * 4
      return image.data[offset] - Math.max(image.data[offset + 1], image.data[offset + 2])
    },
    { fx: (at.x - box.x) / box.width, fy: (at.y - box.y) / box.height },
  )
}

/** The middle of the two cubes' shared slab, inside both. */
const SHARED_MM = [2.5, 0, 5]

const cameraOf = (page) =>
  page.getByTestId('viewport').evaluate((el) => `${el.getAttribute('data-camera-target')} ${el.getAttribute('data-camera-distance')}`)

test.describe('Overlap', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  })

  test('the button needs two or more selected, and says so', async ({ page }) => {
    await seedCubes(page)
    const tier = await page.getByTestId('operations-toolbar').getAttribute('data-ops-tier')
    for (const ids of [[], ['a']]) {
      await select(page, ids)
      const button = await overlapButton(page)
      // The groups tier's launcher cannot open with nothing selected, so there is nothing to read.
      if ((await button.count()) === 0) continue
      await expect(button).toBeDisabled()
      await expect(button).toHaveAttribute('title', 'Select 2 or more solids')
      if (tier === 'icons') {
        // The icons-only toolbar has one slot for Overlap and Mirror: Mirror holds it until two.
        await expect(button).toBeHidden()
        await expect(page.getByTestId('operation-mirror')).toBeVisible()
      } else {
        await expect(button).toBeVisible()
      }
    }
    await select(page, ['a', 'b'])
    const button = await overlapButton(page)
    await expect(button).toBeVisible()
    await expect(button).toBeEnabled()
    if (tier === 'icons') await expect(page.getByTestId('operation-mirror')).toBeHidden()
  })

  test('draws the shared part red through both cubes and lists it, then follows a typed move and Undo', async ({ page }, info) => {
    await seedCubes(page)
    await select(page, ['a', 'b'])
    const before = await rednessAt(page, SHARED_MM)
    const camera = await cameraOf(page)

    const { results } = await openOverlap(page, info, ['a', 'b'])
    const rows = page.getByTestId('overlap-row')
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Cube 1 × Cube 2')
    await expect(rows).toContainText('500 mm³, 5.0 × 10.0 × 10.0 mm')
    await expect.poll(() => rednessAt(page, SHARED_MM)).toBeGreaterThan(before + 60)
    // ui-168: asking about two bodies does not move the view.
    expect(await cameraOf(page)).toBe(camera)
    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}.png`) })

    // Pick one checked body alone and move it: the check stays open and asks again.
    await select(page, ['b'])
    await expect(results).toBeVisible()
    const x = page.getByTestId('inspector-position-x')
    await x.fill('20')
    await x.press('Enter')
    await expect(page.getByTestId('overlap-summary')).toHaveText('No overlaps')
    await expect(page.getByTestId('overlap-gap')).toHaveText('closest gap 10 mm, Cube 1 to Cube 2')
    await expect(rows).toHaveCount(0)

    await page.getByTestId('undo-button').click()
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('500 mm³')

    // Anything that was not being checked puts it away.
    await select(page, ['far'])
    await expect(results).toHaveCount(0)
    await select(page, ['a', 'b'])
    await expect.poll(() => rednessAt(page, SHARED_MM)).toBeLessThan(before + 30)
  })

  test('the red takes no clicks, and Done, Escape, the button and an empty selection all close it', async ({ page }, info) => {
    await seedCubes(page)
    const { results, press } = await openOverlap(page, info, ['a', 'b'])

    // ui-041: a press on the red picks the body under it.
    await select(page, ['a', 'b'])
    const at = await screenPoint(page, SHARED_MM)
    if (!isPhone(info)) {
      await page.mouse.click(at.x, at.y)
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
      await expect(results).toBeVisible()
    }

    await press(page.getByTestId('overlap-close'))
    await expect(results).toHaveCount(0)

    await openOverlap(page, info, ['a', 'b'])
    await page.keyboard.press('Escape')
    await expect(results).toHaveCount(0)

    await openOverlap(page, info, ['a', 'b'])
    await press(await overlapButton(page))
    await expect(results).toHaveCount(0)

    await openOverlap(page, info, ['a', 'b'])
    await select(page, [])
    await expect(results).toHaveCount(0)
  })

  test('names the Pi part, adds the plug’s space with Include clearance zones, and a tapped row frames it', async ({ page }, info) => {
    await seedPi(page)
    const { press } = await openOverlap(page, info, ['pi', 'box'])
    const rows = page.getByTestId('overlap-row')
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Pi 5 › ethernet × Box')

    await press(page.getByTestId('overlap-include-hidden'))
    await expect(rows.filter({ hasText: 'clearance-ethernet' })).toContainText('plug clearance')
    await expect(rows.filter({ hasText: 'Pi 5 › ethernet × Box' })).toHaveCount(1)

    const camera = await cameraOf(page)
    await press(rows.first())
    await expect.poll(() => cameraOf(page)).not.toBe(camera)
  })

  test('sits under the toolbar, or along the bottom on a phone, clear of the other chrome', async ({ page }, info) => {
    await seedCubes(page)
    const { results } = await openOverlap(page, info, ['a', 'b'])
    const box = await results.boundingBox()
    const view = page.viewportSize()
    const toolbar = await page.getByTestId('operations-toolbar').boundingBox()
    const row = await page.getByTestId('overlap-row').boundingBox()
    expect(box && view && toolbar && row).toBeTruthy()
    expect(row.height).toBeGreaterThanOrEqual(43.5)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(view.width + 0.5)
    expect(box.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 0.5)
    if (isPhone(info)) {
      expect(box.width).toBeGreaterThanOrEqual(view.width - 1)
      // Above the two tabs, and the Inspector folded so the list is what is seen.
      expect(box.y + box.height).toBeLessThanOrEqual(view.height - 95)
      await expect(page.getByTestId('inspector')).toHaveAttribute('data-open', 'false')
      for (const testid of ['overlap-close', 'overlap-include-hidden', 'inspector-tab']) {
        const hit = await page.getByTestId(testid).evaluate((el) => {
          const r = el.getBoundingClientRect()
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          return top !== null && (el === top || el.contains(top) || top.contains(el))
        })
        expect(hit, `${testid} takes its own taps`).toBe(true)
      }
    } else {
      expect(box.x).toBeLessThan(view.width / 2)
    }
  })
})

test.describe('TODO/ui-224 — a long Overlap list stops above the navigation controls', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) <= 640, 'the list is a bottom sheet on a phone')

  test('fifteen overlaps leave every navigation button on top, and the list scrolls', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    await withStores(page, (api, ids) => {
      ids.forEach((id, index) => {
        api.documentStore.append({ id, op: 'primitive.cuboid', name: `Cube ${index + 1}`, params: { size: [10, 10, 10], center: [index, 0, 5] } })
      })
    }, ids)
    await openOverlap(page, info, ids)
    const rows = page.getByTestId('overlap-row')
    await expect(rows).toHaveCount(15)
    const full = page.viewportSize() ?? { width: 1440, height: 900 }
    if (full.width >= 1100) await page.setViewportSize({ width: 1280, height: 720 })
    await expectNavClear(page, 'overlap-results', 'fifteen overlaps')
    await rows.last().scrollIntoViewIfNeeded()
    await expect(rows.last()).toBeInViewport({ ratio: 1 })
    for (const id of ['overlap-close', 'overlap-include-hidden']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 })
    mkdirSync(SNAPSHOT_DIR, { recursive: true })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-clear.png`) })
    if (full.width < 1100) return
    for (const height of [660, 900]) {
      await page.setViewportSize({ width: 1280, height })
      await expectNavClear(page, 'overlap-results', `fifteen overlaps at 1280 x ${height}`)
    }
  })
})
