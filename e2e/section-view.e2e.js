// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { nextFrames, snapshotCanvas } from './support/canvasSnapshot.js'
import { snapViaGizmo } from './support/snapViaGizmo.js'
import { expectSectionPressed, sectionToggle } from './support/navChrome.js'

/**
 * A section plane in the live viewport (`TODO/FIND-render-010`), driven against `/`.
 *
 * There is no user control yet (`TODO/ui-175` adds it and extends this spec), so the section is
 * set through the e2e build's own hook, `window.__e2eSection` (`Viewport.vue`): `set(state | null)`
 * and `plane()`, which reports the active plane. Everything else is the real app: the cube is
 * drawn by the viewport, the pixels are the GPU's, and the click goes through the real pointer
 * path and picking.
 *
 * Every project the rotation reaches: clipping planes and back-face caps are WebGL paths, which
 * diverge across engines. The cube is seeded through the document store, as other specs do.
 */

/**
 * The running app's own stores, for setup only.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(api: any, arg: any) => any} fn
 * @param {any} [arg]
 */
async function withStores(page, fn, arg) {
  const handle = await page.evaluateHandle(async () => {
    const documentModule = await window.__e2eImport('/src/stores/document.js')
    const selectionModule = await window.__e2eImport('/src/stores/selection.js')
    return { documentStore: documentModule.useDocumentStore(), selection: selectionModule.useSelectionStore() }
  })
  try {
    return await handle.evaluate(fn, arg)
  } finally {
    await handle.dispose()
  }
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {any} state
 */
async function setSection(page, state) {
  await page.evaluate((state) => /** @type {any} */ (window).__e2eSection.set(state), state)
  await nextFrames(page)
}

/**
 * Wait until a view snap's camera animation has finished: the camera readouts stop changing.
 *
 * @param {import('@playwright/test').Page} page
 */
async function settleCamera(page) {
  const view = page.getByTestId('viewport')
  const read = () =>
    view.evaluate((el) => ['azimuth', 'elevation', 'distance', 'target'].map((k) => el.getAttribute(`data-camera-${k}`)).join('|'))
  let last = ''
  await expect
    .poll(
      async () => {
        const now = await read()
        const stable = now === last
        last = now
        return stable
      },
      { intervals: [120, 120, 120, 250], timeout: 10_000 },
    )
    .toBe(true)
  await nextFrames(page)
}

/** @param {import('@playwright/test').Page} page */
function sectionPlane(page) {
  return page.evaluate(() => /** @type {any} */ (window).__e2eSection.plane())
}

/**
 * The box, in snapshot pixels, around everything that differs from the `base` snapshot: the
 * body's silhouette, whatever the grid and the theme draw around it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} base
 * @param {string} key
 * @returns {Promise<{ top: number, bottom: number, left: number, right: number, count: number, width: number }>}
 */
function silhouette(page, base, key) {
  return page.evaluate(
    ({ base, key }) => {
      const first = window.__canvasSnaps[base]
      const second = window.__canvasSnaps[key]
      let top = Infinity
      let bottom = -Infinity
      let left = Infinity
      let right = -Infinity
      let count = 0
      for (let y = 0; y < first.height; y += 1) {
        for (let x = 0; x < first.width; x += 1) {
          const index = (y * first.width + x) * 4
          const delta =
            Math.abs(first.data[index] - second.data[index]) +
            Math.abs(first.data[index + 1] - second.data[index + 1]) +
            Math.abs(first.data[index + 2] - second.data[index + 2])
          if (delta <= 60) continue
          count += 1
          if (y < top) top = y
          if (y > bottom) bottom = y
          if (x < left) left = x
          if (x > right) right = x
        }
      }
      return { top, bottom, left, right, count, width: first.width }
    },
    { base, key },
  )
}

/**
 * The mean colour of a small patch of a stored snapshot.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} key
 * @param {number} cx
 * @param {number} cy
 */
function patchColor(page, key, cx, cy) {
  return page.evaluate(
    ({ key, cx, cy }) => {
      const snap = window.__canvasSnaps[key]
      const radius = 3
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let y = Math.round(cy) - radius; y <= Math.round(cy) + radius; y += 1) {
        for (let x = Math.round(cx) - radius; x <= Math.round(cx) + radius; x += 1) {
          const index = (y * snap.width + x) * 4
          r += snap.data[index]
          g += snap.data[index + 1]
          b += snap.data[index + 2]
          n += 1
        }
      }
      return { r: r / n, g: g / n, b: b / n }
    },
    { key, cx, cy },
  )
}

/**
 * A snapshot pixel as a page point, for a real click.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} snapWidth
 * @param {number} xPx
 * @param {number} yPx
 */
async function pagePoint(page, snapWidth, xPx, yPx) {
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  if (!box) throw new Error('no canvas')
  const scale = box.width / snapWidth
  return { x: box.x + xPx * scale, y: box.y + yPx * scale }
}

test('a z section at half height cuts the top off a cube, shows the cut face and lets a click through', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  expect(await sectionPlane(page)).toBeNull()

  // Side-on, the cube's top half is a band of pixels the cut must take away.
  await snapViaGizmo(page, 'front')
  await settleCamera(page)
  await snapshotCanvas(page, 'front-empty')
  // 60 mm tall, standing 10 mm off the grid so the cut face never meets the grid's own plane.
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [60, 60, 60], center: [0, 0, 40] } }),
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await snapshotCanvas(page, 'front-whole')
  const whole = await silhouette(page, 'front-empty', 'front-whole')
  const wholeHeight = whole.bottom - whole.top
  expect(wholeHeight, 'the cube is drawn').toBeGreaterThan(20)

  // Control: a click on the upper half selects the cube while it is whole.
  const upper = await pagePoint(page, whole.width, (whole.left + whole.right) / 2, whole.top + wholeHeight * 0.2)
  await page.mouse.click(upper.x, upper.y)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
  await withStores(page, ({ selection }) => selection.select(null))
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')

  await setSection(page, { axis: 'z', offsetMm: 40, flipped: false, scope: 'all' })
  const plane = await sectionPlane(page)
  expect(plane).toMatchObject({ axis: 'z', offsetMm: 40, flipped: false, scope: 'all', normal: [0, 0, -1], caps: 1 })
  expect(plane.constant).toBeCloseTo(40, 9)

  // The top half is gone: the silhouette keeps its bottom edge and loses about half its height.
  await snapshotCanvas(page, 'front-cut')
  const cut = await silhouette(page, 'front-empty', 'front-cut')
  const cutHeight = cut.bottom - cut.top
  expect(Math.abs(cut.bottom - whole.bottom), 'the bottom edge stays').toBeLessThanOrEqual(3)
  expect(cutHeight / wholeHeight).toBeGreaterThan(0.35)
  expect(cutHeight / wholeHeight).toBeLessThan(0.65)

  // A click where the top half was picks nothing: the ray goes through the cut-away half.
  await page.mouse.click(upper.x, upper.y)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
  // With the section off, the same click selects the cube again.
  await setSection(page, null)
  await page.mouse.click(upper.x, upper.y)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
  await withStores(page, ({ selection }) => selection.select(null))
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')

  // From above, the cut face shows the section colour (red) where the body colour (blue) was.
  await setSection(page, { axis: 'z', offsetMm: 40, flipped: false, scope: 'all' })
  await snapViaGizmo(page, 'top')
  await settleCamera(page)
  await snapshotCanvas(page, 'top-cut')
  await setSection(page, null)
  expect(await sectionPlane(page)).toBeNull()
  await snapshotCanvas(page, 'top-whole')
  const top = await silhouette(page, 'top-cut', 'top-whole')
  expect(top.count, 'turning the section off changes the picture').toBeGreaterThan(50)
  const cx = (top.left + top.right) / 2
  const cy = (top.top + top.bottom) / 2
  const cutFace = await patchColor(page, 'top-cut', cx, cy)
  const topFace = await patchColor(page, 'top-whole', cx, cy)
  expect(cutFace.r - cutFace.b, `cut face ${JSON.stringify(cutFace)} reads red`).toBeGreaterThan(30)
  expect(cutFace.r - cutFace.g).toBeGreaterThan(30)
  expect(topFace.b - topFace.r, `top face ${JSON.stringify(topFace)} reads as the body`).toBeGreaterThan(cutFace.b - cutFace.r + 40)
})

/**
 * How many pixels read as the cut face in `alone` (a few in from its edge, and not the grid's red
 * axis, which `empty` also has), and how many of those no longer do in `other`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ empty: string, alone: string, other: string }} keys
 * @returns {Promise<{ face: number, lost: number }>}
 */
function cutFaceLost(page, keys) {
  return page.evaluate((keys) => {
    const [empty, alone, other] = [keys.empty, keys.alone, keys.other].map((key) => window.__canvasSnaps[key])
    const red = (snap, i) => snap.data[i] - snap.data[i + 2] > 30 && snap.data[i] - snap.data[i + 1] > 30
    const drawn = (i) => [0, 1, 2].reduce((sum, c) => sum + Math.abs(alone.data[i + c] - empty.data[i + c]), 0) > 60
    const { width, height } = alone
    const isFace = (x, y) => {
      const i = (y * width + x) * 4
      return red(alone, i) && drawn(i)
    }
    const margin = 2
    let face = 0
    let lost = 0
    for (let y = margin; y < height - margin; y += 1) {
      for (let x = margin; x < width - margin; x += 1) {
        let inside = true
        for (let dy = -margin; inside && dy <= margin; dy += 1) {
          for (let dx = -margin; inside && dx <= margin; dx += 1) inside = isFace(x + dx, y + dy)
        }
        if (!inside) continue
        face += 1
        if (!red(other, (y * width + x) * 4)) lost += 1
      }
    }
    return { face, lost }
  }, keys)
}

test('the cut face of a part standing on another is drawn over the face they share (TODO/testing-080)', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await snapshotCanvas(page, 'seam-empty')
  // The post's floor and the slab's top are both at z = 6. The cut is above the slab.
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'post', op: 'primitive.cuboid', name: 'Post', params: { size: [40, 40, 20], center: [0, 0, 16] } }),
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await setSection(page, { axis: 'z', offsetMm: 16, flipped: false, scope: 'all' })
  await snapshotCanvas(page, 'seam-alone')
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'slab', op: 'primitive.cuboid', name: 'Slab', params: { size: [80, 60, 6], center: [0, 0, 3] } }),
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await nextFrames(page)
  await snapshotCanvas(page, 'seam-on-slab')
  const { face, lost } = await cutFaceLost(page, { empty: 'seam-empty', alone: 'seam-alone', other: 'seam-on-slab' })
  expect(face, 'the cut face is on screen').toBeGreaterThan(200)
  // The slab is entirely below the post, so it can hide none of the post's cut face.
  expect(lost, `${lost} of ${face} cut-face pixels show the slab`).toBe(0)
})

// --- the Section control (`TODO/FIND-ui-175`) -----------------------------------------------

/**
 * Seed a board and a case over it, both real bodies in the document. The case is hollow in spirit
 * only (a cube): the spec is about the control, not the cut's geometry.
 *
 * @param {import('@playwright/test').Page} page
 */
async function seedBoardAndCase(page) {
  await withStores(page, ({ documentStore }) => {
    documentStore.append({ id: 'board', op: 'primitive.cuboid', name: 'Board', params: { size: [60, 40, 6], center: [0, 0, 3] } })
    documentStore.append({ id: 'case', op: 'primitive.cuboid', name: 'Case', params: { size: [70, 50, 30], center: [0, 0, 21] } })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
}

test('the Section button needs a body, then opens a panel whose axis, offset, flip and Off drive the cut', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  // The button is in the navigation controls (`TODO/ui-203`): inside the popup at phone and tablet.
  const toggle = await sectionToggle(page)
  await expect(toggle).toBeDisabled()
  await expect(toggle).toHaveAttribute('title', /Add a body/)

  await seedBoardAndCase(page)
  await expect(toggle).toBeEnabled()
  await expect(page.getByTestId('section-panel')).toHaveCount(0)
  // The badge on the collapsed icon appears only while a cut is on.
  const badge = page.getByTestId('nav-section-badge')
  await expect(badge).toHaveCount(0)

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('section-panel')).toBeVisible()
  if (await page.getByTestId('nav-expand-toggle').isVisible()) await expect(badge).toBeVisible()
  // Z by default, at the centre of the scene (0..36 mm tall): 18 mm.
  await expect(page.getByTestId('section-axis-z')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('section-chip')).toHaveText('Section Z = 18 mm')
  await expect.poll(() => sectionPlane(page)).toMatchObject({ axis: 'z', offsetMm: 18, flipped: false, scope: 'all' })

  // A typed offset moves the plane and the chip.
  const field = page.getByTestId('section-offset-mm')
  await field.fill('12.5')
  await field.press('Enter')
  await expect(page.getByTestId('section-chip')).toHaveText('Section Z = 12.5 mm')
  await expect.poll(() => sectionPlane(page)).toMatchObject({ offsetMm: 12.5 })

  await page.getByTestId('section-flip').click()
  await expect.poll(() => sectionPlane(page)).toMatchObject({ flipped: true })

  await page.getByTestId('section-axis-x').click()
  await expect(page.getByTestId('section-chip')).toHaveText('Section X = 0 mm')
  await expect.poll(() => sectionPlane(page)).toMatchObject({ axis: 'x', offsetMm: 0 })

  // Off removes the cut and the panel.
  await page.getByTestId('section-off').click()
  await expect(page.getByTestId('section-panel')).toHaveCount(0)
  await expect(badge).toHaveCount(0)
  await expectSectionPressed(page, false)
  expect(await sectionPlane(page)).toBeNull()

  // Esc does the same from the keyboard, and Shift+S turns it back on.
  await page.keyboard.press('Shift+S')
  await expect(page.getByTestId('section-panel')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('section-panel')).toHaveCount(0)
  expect(await sectionPlane(page)).toBeNull()
})

test('Only selected cuts the selected body and leaves the board whole; nothing selected says so', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await seedBoardAndCase(page)
  await (await sectionToggle(page)).click()
  await page.getByTestId('section-selected-only').check()
  await expect(page.getByTestId('section-chip')).toHaveText('Section: nothing selected')

  await withStores(page, ({ selection }) => selection.select('case'))
  await expect(page.getByTestId('section-chip')).toHaveText('Section Z = 18 mm')
  await expect.poll(() => sectionPlane(page)).toMatchObject({ scope: 'selected' })
  await page.getByTestId('section-selected-only').uncheck()
  await expect.poll(() => sectionPlane(page)).toMatchObject({ scope: 'all' })
})

test('dragging the handle moves the plane and the offset field follows, by touch pointers alone', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await seedBoardAndCase(page)
  await snapViaGizmo(page, 'front')
  await settleCamera(page)
  await (await sectionToggle(page)).click()
  const handle = page.getByTestId('section-handle')
  await expect(handle).toBeVisible()
  const before = Number(await page.getByTestId('section-plane').getAttribute('data-section-mm'))

  // A finger: pointer events with pointerType touch, never the mouse or the keyboard.
  const moved = await handle.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const fire = (type, dy) =>
      el.dispatchEvent(
        new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y + dy }),
      )
    fire('pointerdown', 0)
    for (let step = 1; step <= 6; step += 1) fire('pointermove', -step * 4)
    fire('pointerup', -24)
    return true
  })
  expect(moved).toBe(true)
  // Front view, Z is up the screen: dragging up raises the plane.
  await expect
    .poll(async () => Number(await page.getByTestId('section-plane').getAttribute('data-section-mm')))
    .toBeGreaterThan(before + 1)
  const after = Number(await page.getByTestId('section-plane').getAttribute('data-section-mm'))
  const typed = Number(await page.getByTestId('section-offset-mm').inputValue())
  expect(typed).toBeCloseTo(after, 1)
})

test('opening the Split sheet turns Section off and says so', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await seedBoardAndCase(page)
  await (await sectionToggle(page)).click()
  await expect(page.getByTestId('section-panel')).toBeVisible()
  await withStores(page, async ({ selection }) => {
    selection.select('case')
    const split = await window.__e2eImport('/src/stores/splitSheet.js')
    await split.useSplitSheetStore().open()
  })
  await expect(page.getByTestId('section-panel')).toHaveCount(0)
  await expect(page.getByTestId('section-chip')).toHaveText('Section off while Split is open')
  // Inline (laptop) the button is on screen to read; collapsed, the Split sheet covers the icon (the
  // disabled-with-reason state is the NavigationChrome unit spec's).
  if (!(await page.getByTestId('nav-expand-toggle').isVisible())) await expect(page.getByTestId('section-toggle')).toBeDisabled()
})
