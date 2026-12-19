// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect } from '@playwright/test'
import { join } from 'node:path'
import { humanDrag, settle } from './support.js'

/**
 * The hands of the tutorial specs (`tutorial-*.docs.js`, `examples.docs.js`): each helper is one
 * thing a tutorial page tells the reader to do, through the same control the page names. A spec
 * that follows a page with them fails when a step on the page stops working.
 */

/** Where `WRITE_EXAMPLES=1` puts the gallery's project files (`examples/gallery/`). */
export const GALLERY_DIR = join(process.cwd(), 'examples', 'gallery')

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {{ id: string, name: string, op: string, bounds: number[], volume: number }} Body */

/** @param {Page} page @returns {Promise<Body[]>} every body, once the kernel has measured it */
export async function bodies(page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll('[data-testid="scene-bodies"] li')].every((n) => n.hasAttribute('data-body-volume')),
  )
  return page.$$eval('[data-testid="scene-bodies"] li', (nodes) =>
    nodes.map((n) => ({
      id: n.getAttribute('data-body-id') ?? '',
      op: n.getAttribute('data-body-op') ?? '',
      name: '',
      bounds: (n.getAttribute('data-body-bounds') ?? '').split(',').map(Number),
      volume: Number(n.getAttribute('data-body-volume')),
    })),
  )
}

/**
 * Wait until a body has these bounds (mm), then return it.
 *
 * @param {Page} page
 * @param {number[]} bounds `[minX, minY, minZ, maxX, maxY, maxZ]`
 * @returns {Promise<Body>}
 */
export async function bodyAt(page, bounds) {
  const near = (/** @type {Body} */ b) => b.bounds.every((v, i) => Math.abs(v - bounds[i]) < 0.06)
  await expect
    .poll(async () => (await bodies(page)).map((b) => (near(b) ? 'match' : b.bounds.join(','))), { timeout: 30_000 })
    .toContain('match')
  return /** @type {Body} */ ((await bodies(page)).find(near))
}

/**
 * Drag a Library row into the 3D view and let go.
 *
 * @param {Page} page
 * @param {string} op e.g. `'primitive.cuboid'`
 * @param {{ fx?: number, fy?: number }} [at] where to let go, as fractions of the canvas
 */
export async function place(page, op, { fx = 0.14, fy = 0.62 } = {}) {
  const before = await page.getByTestId('viewport').getAttribute('data-body-count')
  const row = page.getByTestId(`library-row-${op}`)
  await row.scrollIntoViewIfNeeded()
  const from = await row.boundingBox()
  const view = await page.getByTestId('viewport-canvas').boundingBox()
  if (!from || !view) throw new Error(`no row or canvas for ${op}`)
  await humanDrag(
    page,
    { x: from.x + from.width / 2, y: from.y + from.height / 2 },
    { x: view.x + view.width * fx, y: view.y + view.height * fy },
    { steps: 6, ms: 60 },
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(Number(before) + 1), { timeout: 30_000 })
}

/** Unfold a Library section that starts closed. @param {Page} page @param {string} id */
export async function openSection(page, id) {
  const toggle = page.getByTestId(`library-section-toggle-${id}`)
  await toggle.scrollIntoViewIfNeeded()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
}

/** Type a value into a field and press Enter. @param {Page} page @param {string} testId @param {number | string} value */
export async function type(page, testId, value) {
  const field = page.getByTestId(testId)
  await field.fill(String(value))
  await field.press('Enter')
  await settle(page)
}

/** Type the Inspector's Position X, Y and Z (mm). @param {Page} page @param {number[]} xyz */
export async function position(page, xyz) {
  for (const [i, axis] of ['x', 'y', 'z'].entries()) await type(page, `inspector-position-${axis}`, xyz[i])
}

/** Click empty space in the 3D view, so nothing is selected. @param {Page} page */
export async function deselect(page) {
  const view = await page.getByTestId('viewport-canvas').boundingBox()
  if (!view) throw new Error('no canvas')
  // A point that is empty in one scene may hold a part in another, so try a few.
  const viewport = page.getByTestId('viewport')
  for (const [fx, fy] of [[0.04, 0.5], [0.96, 0.6], [0.6, 0.92]]) {
    if ((await viewport.getAttribute('data-selected-count')) === '0') break
    await page.mouse.click(view.x + view.width * fx, view.y + view.height * fy)
    await page.waitForTimeout(250)
  }
  await expect(viewport).toHaveAttribute('data-selected-count', '0')
  await settle(page)
}

/** Show the Inspector's Objects list. @param {Page} page */
export async function openObjects(page) {
  if (!(await page.getByTestId('object-list').isVisible())) await page.getByTestId('inspector-objects-header').click()
  await expect(page.getByTestId('object-list')).toBeVisible()
}

/** Tick shapes in the Objects list, in this order. @param {Page} page @param {...string} ids */
export async function tick(page, ...ids) {
  for (const id of ids) {
    await openObjects(page)
    await page.getByTestId(`objects-check-${id}`).click()
  }
}

/**
 * Press an Operations toolbar button and return the body it made.
 *
 * @param {Page} page
 * @param {'union' | 'subtract'} operation
 * @returns {Promise<Body>}
 */
export async function operate(page, operation) {
  const before = new Set((await bodies(page)).map((b) => b.id))
  await page.getByTestId(`operation-${operation}`).click()
  await expect.poll(async () => (await bodies(page)).some((b) => !before.has(b.id)), { timeout: 60_000 }).toBe(true)
  await settle(page)
  return /** @type {Body} */ ((await bodies(page)).find((b) => !before.has(b.id)))
}

/** Rename the selected shape in the Inspector. @param {Page} page @param {string} name */
export async function rename(page, name) {
  await page.getByTestId('inspector-name-edit').click()
  await type(page, 'inspector-name-input', name)
  await expect(page.getByTestId('inspector-name')).toHaveText(name)
}

/** File ▾ → Export… → Selection, STL, Export. Returns the file name. @param {Page} page */
export async function exportSelection(page) {
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await page.getByTestId('export-scope-selection').check()
  await page.getByTestId('export-format-stl').check()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-commit').click()])
  return download.suggestedFilename()
}

/**
 * With `WRITE_EXAMPLES=1`, download a copy of the project into `examples/gallery/`. The gallery's
 * links are made from these files (`node scripts/example-links.mjs --write`).
 *
 * @param {Page} page
 * @param {string} fileName
 */
export async function keepExample(page, fileName) {
  if (!process.env.WRITE_EXAMPLES) return
  await page.getByTestId('file-menu-button').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('file-save').click()])
  await download.saveAs(join(GALLERY_DIR, fileName))
}

/** Zoom with the mouse wheel over the 3D view; negative comes closer. @param {Page} page @param {number} delta */
export async function zoom(page, delta) {
  const view = await page.getByTestId('viewport-canvas').boundingBox()
  if (!view) throw new Error('no canvas')
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2)
  await page.mouse.wheel(0, delta)
  await settle(page)
}

/**
 * The part of the 3D view a tutorial still shows: the middle, clear of the toolbar, the navigation
 * pad and the view cube.
 *
 * @param {Page} page
 */
export async function middle(page) {
  const view = await page.getByTestId('viewport-canvas').boundingBox()
  if (!view) throw new Error('no canvas')
  return { x: view.x + view.width * 0.14, y: view.y + view.height * 0.2, width: view.width * 0.72, height: view.height * 0.55 }
}
