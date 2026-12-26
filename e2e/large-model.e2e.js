// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test'

import { navButton } from './support/navChrome.js'

/**
 * A large model stays drawn (`TODO/render-013`), driven against `/`. The camera's far plane was
 * fixed at 40 m while the camera goes to 100 m, so a model vanished when zoomed out, and one framed
 * from further than 40 m opened with all but its nearest corner missing.
 *
 * The probes read the canvas, not the store: the document holds the body either way. All three
 * engines and every viewport, since depth buffers differ and the framing distance follows the aspect.
 */

/** Magenta: neither the grid, the axis lines nor the background is close to it under any light. */
const MAGENTA = 0xff00ff

/**
 * A project of one cube standing on the grid, so no grid line is ever drawn in front of it.
 *
 * @param {number} sizeMm
 */
function cubeProject(sizeMm) {
  const cube = { id: 'big', op: 'primitive.cuboid', name: 'Big', params: { size: [sizeMm, sizeMm, sizeMm], center: [0, 0, sizeMm / 2] } }
  const paint = { id: 'paint', op: 'style.recolor', target: 'big', supersedes: 'big', colorOverride: MAGENTA }
  return `${JSON.stringify(cube)}\n${JSON.stringify(paint)}\n`
}

/**
 * Open a one-cube project through the File menu, which frames it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} sizeMm
 * @param {{ replacing?: boolean }} [options] the page already holds a project
 */
async function openCube(page, sizeMm, { replacing = false } = {}) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true })
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  // The browser still holds the project an earlier call opened, so it asks before the picker.
  if (replacing) await page.getByRole('button', { name: 'Replace', exact: true }).click()
  const chooser = await chooserEvent
  await chooser.setFiles({ name: `cube-${sizeMm}.ndjson`, mimeType: 'text/plain', buffer: Buffer.from(cubeProject(sizeMm)) })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1', { timeout: 30_000 })
}

/**
 * The cube's pixels in the canvas's drawing buffer: how many, and the box round them, as fractions
 * of the canvas. Read through the context three.js draws with (`preserveDrawingBuffer`).
 *
 * @param {import('@playwright/test').Page} page
 */
function drawnCube(page) {
  return page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('[data-testid="viewport-canvas"]'))
    const gl = /** @type {WebGL2RenderingContext} */ (canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
    const width = gl.drawingBufferWidth
    const height = gl.drawingBufferHeight
    const pixels = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    let count = 0
    let minX = width
    let minY = height
    let maxX = -1
    let maxY = -1
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
      if (!(r > 60 && b > 60 && r > 2 * g && b > 2 * g)) continue
      const x = (i / 4) % width
      const y = Math.floor(i / 4 / width)
      count += 1
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    return { share: count / (width * height), box: [minX / width, minY / height, maxX / width, maxY / height] }
  })
}

/** @param {import('@playwright/test').Page} page */
const cameraDistance = async (page) => Number(await page.getByTestId('viewport').getAttribute('data-camera-distance'))

test('a 5000 mm cube is still drawn after zooming out past 40 m', async ({ page }) => {
  await openCube(page, 5000)
  await expect.poll(async () => (await drawnCube(page)).share).toBeGreaterThan(0.01)
  const framedFromMm = await cameraDistance(page)
  const framed = await drawnCube(page)

  const zoomOut = await navButton(page, 'nav-zoom-out')
  for (let press = 0; press < 30 && (await cameraDistance(page)) <= 46959; press += 1) await zoomOut.click()
  const outMm = await cameraDistance(page)
  expect(outMm).toBeGreaterThan(46959)

  // The whole cube, not a corner of it: its area falls about as the square of the distance. Half
  // that, because the nearer faces of a cube this close looked bigger than its distance says.
  const expectedShare = framed.share * (framedFromMm / outMm) ** 2
  await expect.poll(async () => (await drawnCube(page)).share).toBeGreaterThan(expectedShare * 0.5)
})

test('a 20000 mm cube is drawn whole when it opens', async ({ page }) => {
  // The view frames a cube of any size the same way, so a 200 mm one, well inside the old far
  // plane, shows what "whole" looks like on this viewport.
  await openCube(page, 200)
  await expect.poll(async () => (await drawnCube(page)).share).toBeGreaterThan(0.02)
  const small = await drawnCube(page)
  const smallFromMm = await cameraDistance(page)

  await openCube(page, 20000, { replacing: true })
  // The body count was already 1, so wait on the new framing.
  await expect.poll(() => cameraDistance(page)).toBeGreaterThan(40000)
  // A portrait phone would frame it from past the camera's 100 m limit, so there it is seen from a
  // little closer than the 200 mm one, and covers that much more of the canvas.
  const closer = (100 * smallFromMm) / (await cameraDistance(page))
  const expectedShare = small.share * closer ** 2
  await expect.poll(async () => (await drawnCube(page)).share).toBeGreaterThan(expectedShare * 0.97)
  const large = await drawnCube(page)
  expect(large.share).toBeLessThan(expectedShare * 1.03)
  // All of it on the canvas, none of it cut off by an edge.
  const [left, bottom, right, top] = large.box
  expect(Math.min(left, bottom)).toBeGreaterThan(0.02)
  expect(Math.max(right, top)).toBeLessThan(0.98)
})
