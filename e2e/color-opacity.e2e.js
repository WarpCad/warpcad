// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { snapViaGizmo } from './support/snapViaGizmo.js'

/**
 * Setting a body's or a part's opacity from the Inspector's Color control (`TODO/ui-174`), driven
 * against `/`: the Opacity slider and the See-through chip under the swatch.
 *
 * Three kinds of evidence on purpose. The Inspector's readout and the scene list say what the
 * *document* holds; `window.__e2eBodyMaterials` (the e2e build's own hook, `Viewport.vue`) says
 * what each mesh is *drawn with*; and a pixel off the canvas says what the *GPU* made of it: a red
 * box inside a white cube only shows once the cube is see-through (`TODO/testing-015`'s pattern).
 *
 * Every project the rotation reaches, as the change is in the WebGL blend path and in new layout. The layout is
 * asserted by geometry (tap size, full width, no sideways scroll), not by a per-project baseline picture: a new
 * baseline fails every pair that has not recorded it yet (`TODO/OWNER.md` carries the question). Bodies are
 * seeded through the stores; everything under test (select, drill, slider, chip, Undo, reload)
 * is the real control.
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

/** @param {import('@playwright/test').Page} page */
async function openApp(page) {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
}

/**
 * Make the Inspector reachable where a phone keeps it in a sheet.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openInspector(page) {
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
  }
}

/**
 * Select a body (and a part of it, to drill in) and make the Inspector's Color section reachable
 * where a phone keeps it in a sheet.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 * @param {string} [part]
 */
async function select(page, id, part) {
  // `select` alone keeps the address a body was drilled to, so the whole body is picked from nothing.
  await withStores(
    page,
    ({ selection }, { id, part }) => {
      selection.select(null)
      if (part) selection.selectPart(id, part)
      else selection.select(id)
    },
    { id, part },
  )
  await openInspector(page)
  await expect(page.getByTestId('color-opacity')).toBeVisible()
  await expect(page.getByTestId('color-opacity')).toHaveCount(1)
}

/**
 * What the body's meshes are drawn with.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 * @returns {Promise<{ part: string | null, color: string, opacity: number, transparent: boolean, depthWrite: boolean }[]>}
 */
function materials(page, id) {
  return page.evaluate((id) => /** @type {any} */ (window).__e2eBodyMaterials(id), id)
}

/**
 * What the meshes are drawn with while nothing is selected: a selected part with no colour of its
 * own wears the amber selection palette, which is not what these checks are about. The selection
 * comes back afterwards.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 * @param {string} [part] The part to drill back into.
 */
async function drawnDeselected(page, id, part) {
  await withStores(page, ({ selection }) => selection.select(null))
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
  const drawn = await materials(page, id)
  await select(page, id, part)
  return drawn
}

/** @param {import('@playwright/test').Page} page */
const opacityReadout = (page) => page.getByTestId('color-opacity-value')

/**
 * The mean colour of a patch of the rendered canvas, around its middle.
 *
 * @param {import('@playwright/test').Page} page
 */
async function sampleMiddle(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  return page.evaluate(() => {
    const source = /** @type {HTMLCanvasElement} */ (document.querySelector('[data-testid="viewport-canvas"]'))
    const off = document.createElement('canvas')
    off.width = source.width
    off.height = source.height
    const ctx = /** @type {CanvasRenderingContext2D} */ (off.getContext('2d'))
    ctx.drawImage(source, 0, 0)
    const radius = Math.round(Math.min(source.width, source.height) / 16)
    const cx = Math.round(source.width / 2)
    const cy = Math.round(source.height / 2)
    const { data } = ctx.getImageData(cx - radius, cy - radius, radius * 2, radius * 2)
    let r = 0
    let g = 0
    let b = 0
    const n = data.length / 4
    for (let i = 0; i < data.length; i += 4) {
      r += data[i]
      g += data[i + 1]
      b += data[i + 2]
    }
    return { r: r / n, g: g / n, b: b / n }
  })
}

/**
 * Pick a theme through **File ▾ → Appearance…**, the way a person does, and close the sheet.
 *
 * @param {import('@playwright/test').Page} page
 * @param {'light' | 'dark'} mode
 */
async function chooseTheme(page, mode) {
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-appearance').click()
  await expect(page.getByTestId('appearance-sheet')).toBeVisible()
  const button = page.getByTestId(`appearance-theme-${mode}`)
  await button.scrollIntoViewIfNeeded()
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('appearance-close').click()
  await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  await openApp(page)
})

test('See-through makes a cube 30 % opaque: readout, material, Undo, Redo and a reload', async ({ page }) => {
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [0, 0, 20] } }),
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await select(page, 'cube')
  await expect(opacityReadout(page)).toHaveText('100 %')
  await expect(page.getByTestId('color-see-through')).toHaveAttribute('aria-pressed', 'false')
  expect((await materials(page, 'cube'))[0]).toMatchObject({ transparent: false, opacity: 1 })

  await page.getByTestId('color-see-through').click()
  await expect(opacityReadout(page)).toHaveText('30 %')
  await expect(page.getByTestId('color-see-through')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('color-opacity')).toHaveValue('30')
  await expect(page.getByTestId('undo-button')).toHaveAttribute('aria-label', /^Undo: Recolor Cube/)
  expect((await materials(page, 'cube'))[0]).toMatchObject({ transparent: true, depthWrite: false })
  expect((await materials(page, 'cube'))[0].opacity).toBeCloseTo(0.3, 6)
  // The Objects list marks it, over a checkerboard (with nothing selected the list is the whole Inspector).
  await withStores(page, ({ selection }) => selection.select(null))
  await openInspector(page)
  await expect(page.getByTestId('objects-swatch-cube')).toBeVisible()
  await expect(page.getByTestId('objects-swatch-cube')).toHaveAttribute('aria-label', '30 % opaque')
  await select(page, 'cube')

  // Undo makes it opaque again, Redo brings the 30 % back.
  await page.getByTestId('undo-button').click()
  await expect(opacityReadout(page)).toHaveText('100 %')
  expect((await materials(page, 'cube'))[0]).toMatchObject({ transparent: false, opacity: 1 })
  await page.getByTestId('redo-button').click()
  await expect(opacityReadout(page)).toHaveText('30 %')

  // Autosave, then reload: still 30 %.
  await page.waitForTimeout(1200)
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await select(page, 'cube')
  await expect(opacityReadout(page)).toHaveText('30 %')
  expect((await materials(page, 'cube'))[0].opacity).toBeCloseTo(0.3, 6)

  // The chip goes back to 100 % from anything below it, and Reset clears colour and opacity together.
  await page.getByTestId('color-see-through').click()
  await expect(opacityReadout(page)).toHaveText('100 %')
  await page.getByTestId('color-opacity').fill('60')
  await expect(opacityReadout(page)).toHaveText('60 %')
  await page.getByTestId('inspector-color-reset').click()
  await expect(opacityReadout(page)).toHaveText('100 %')
  await expect(page.getByTestId('inspector-color-value')).toHaveText('Default')
})

test('the slider previews while dragged and writes one Undo step on release', async ({ page }) => {
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [0, 0, 20] } }),
  )
  await select(page, 'cube')
  const undoBefore = await page.getByTestId('undo-button').getAttribute('aria-label')
  const slider = page.getByTestId('color-opacity')
  // The `input` stream of a drag, then no `change` yet.
  for (const value of ['90', '70', '50']) {
    await slider.evaluate((input, value) => {
      const el = /** @type {HTMLInputElement} */ (input)
      el.value = value
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
  }
  await expect(opacityReadout(page)).toHaveText('50 %')
  expect((await materials(page, 'cube'))[0].opacity).toBeCloseTo(0.5, 6)
  // Nothing written yet.
  await expect(page.getByTestId('undo-button')).toHaveAttribute('aria-label', undoBefore ?? '')
  await slider.evaluate((input) => input.dispatchEvent(new Event('change', { bubbles: true })))
  await expect(page.getByTestId('undo-button')).toHaveAttribute('aria-label', /^Undo: Recolor Cube/)
  // One Undo takes the whole drag back, not one step per `input`.
  await page.getByTestId('undo-button').click()
  await expect(opacityReadout(page)).toHaveText('100 %')
  await expect(page.getByTestId('undo-button')).toHaveAttribute('aria-label', undoBefore ?? '')
})

test('one jack of a Pi 5 set to 50 % alone; the whole board see-through keeps each part its colour', async ({ page }) => {
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Raspberry Pi 1', params: { model: 5 } }),
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  const before = await materials(page, 'pi')
  const ethernetBefore = before.find((entry) => entry.part === 'ethernet')
  expect(ethernetBefore, 'a Pi 5 has an ethernet part').toBeTruthy()

  await select(page, 'pi', 'ethernet')
  await expect(page.getByTestId('inspector-color-note')).toContainText('ethernet')
  await page.getByTestId('color-opacity').fill('50')
  await expect(opacityReadout(page)).toHaveText('50 %')
  const after = await drawnDeselected(page, 'pi', 'ethernet')
  const ethernet = after.find((entry) => entry.part === 'ethernet')
  expect(ethernet).toMatchObject({ transparent: true })
  expect(ethernet?.opacity).toBeCloseTo(0.5, 6)
  // Its own colour, not the theme's, and no other part moved.
  expect(ethernet?.color).toBe(ethernetBefore?.color)
  for (const entry of after.filter((entry) => entry.part !== 'ethernet')) {
    const was = before.find((candidate) => candidate.part === entry.part)
    expect(entry.opacity, entry.part ?? '').toBeCloseTo(was?.opacity ?? 1, 6)
    expect(entry.color, entry.part ?? '').toBe(was?.color)
  }
  // Its own entry, with no colour of its own (`TODO/FIND-ai-073`): the recipe's still paints it.
  await expect(page.locator('[data-body-id="pi"]')).toHaveAttribute('data-body-part-colors', /(^|;)ethernet=(;|$)/)

  // The whole board: every part keeps its own colour, at 30 %.
  await select(page, 'pi')
  await page.getByTestId('color-see-through').click()
  await expect(opacityReadout(page)).toHaveText('30 %')
  await expect(page.getByTestId('inspector-color-value')).toHaveText('Own colours')
  const whole = await drawnDeselected(page, 'pi')
  for (const entry of whole.filter((entry) => entry.part !== 'ethernet')) {
    const was = before.find((candidate) => candidate.part === entry.part)
    expect(entry.color, `${entry.part} keeps its colour`).toBe(was?.color)
    expect(entry.opacity, `${entry.part} is 30 %`).toBeCloseTo(0.3, 6)
  }
  // The part with an opacity of its own is not painted by the whole-body one.
  expect(whole.find((entry) => entry.part === 'ethernet')?.opacity).toBeCloseTo(0.5, 6)

  // Reset puts the whole board's parts back; one Undo each way is one step.
  await page.getByTestId('inspector-color-reset').click()
  await expect(opacityReadout(page)).toHaveText('100 %')
  const reset = await drawnDeselected(page, 'pi')
  for (const entry of reset.filter((entry) => entry.part !== 'ethernet')) {
    const was = before.find((candidate) => candidate.part === entry.part)
    expect(entry.opacity, entry.part ?? '').toBeCloseTo(was?.opacity ?? 1, 6)
  }
})

test('a see-through white cube shows the red box inside it, and not before', async ({ page }) => {
  await withStores(page, ({ documentStore }) => {
    documentStore.append({ id: 'inner', op: 'primitive.cuboid', name: 'Inner', params: { size: [60, 60, 100], center: [0, 0, 50] } })
    documentStore.append({ id: 'case', op: 'primitive.cuboid', name: 'Case', params: { size: [120, 120, 120], center: [0, 0, 60] } })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await select(page, 'inner')
  await page.getByTestId('inspector-color-input').fill('#ff0000')
  await select(page, 'case')
  await page.getByTestId('inspector-color-input').fill('#ffffff')
  // Nothing selected, so the selection glow is not in the pixels.
  await withStores(page, ({ selection }) => selection.select(null))
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
  const solid = await sampleMiddle(page)

  await select(page, 'case')
  await page.getByTestId('color-see-through').click()
  await expect(opacityReadout(page)).toHaveText('30 %')
  await withStores(page, ({ selection }) => selection.select(null))
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
  const seeThrough = await sampleMiddle(page)

  const redness = (/** @type {{ r: number, g: number, b: number }} */ c) => c.r - (c.g + c.b) / 2
  expect(redness(seeThrough), `see-through ${JSON.stringify(seeThrough)} vs solid ${JSON.stringify(solid)}`).toBeGreaterThan(
    redness(solid) + 25,
  )
})

test('the opacity row is full width with a tap-size slider and chip, and nothing scrolls sideways', async ({ page }) => {
  await withStores(page, ({ documentStore }) =>
    documentStore.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [0, 0, 20] } }),
  )
  await select(page, 'cube')
  for (const testId of ['color-opacity', 'color-see-through']) {
    const box = await page.getByTestId(testId).boundingBox()
    expect(box, testId).not.toBeNull()
    expect(box?.height ?? 0, `${testId} height`).toBeGreaterThanOrEqual(44)
  }
  const row = await page.getByTestId('color-opacity-row').boundingBox()
  const slider = await page.getByTestId('color-opacity').boundingBox()
  expect(slider?.width ?? 0).toBeGreaterThanOrEqual((row?.width ?? 0) - 1)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('seen from below, a 90 % case still lies over the box inside it (translucent draw order)', async ({ page }) => {
  await withStores(page, ({ documentStore }) => {
    documentStore.append({ id: 'inner', op: 'primitive.cuboid', name: 'Inner', params: { size: [60, 60, 40], center: [0, 0, 30] } })
    documentStore.append({ id: 'case', op: 'primitive.cuboid', name: 'Case', params: { size: [120, 120, 120], center: [0, 0, 60] } })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  // Its centre is below the case's, as a board's is in a case: seen from below it is then the nearer
  // centre, the order three.js alone would draw it last in, over the case.
  // The board in a real case is itself translucent (a Pi's PCB is 75 %): an opaque box is drawn
  // first whatever the order, so it could not tell the two orders apart.
  await select(page, 'inner')
  await page.getByTestId('inspector-color-input').fill('#ff0000')
  await page.getByTestId('color-opacity').fill('75')
  await expect(opacityReadout(page)).toHaveText('75 %')
  await select(page, 'case')
  await page.getByTestId('inspector-color-input').fill('#ffffff')
  await page.getByTestId('color-opacity').fill('90')
  await expect(opacityReadout(page)).toHaveText('90 %')
  await withStores(page, ({ selection }) => selection.select(null))
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
  const nav = page.getByTestId('nav-expand-toggle')
  if ((await nav.isVisible()) && (await nav.getAttribute('aria-expanded')) === 'false') await nav.click()
  await snapViaGizmo(page, 'bottom')
  await page.waitForTimeout(600)
  const below = await sampleMiddle(page)
  // The case's near wall is the nearer surface, drawn last: the white shows, the red box hardly.
  // Drawn the other way round (the box over the case) the middle reads fully red.
  expect(below.r - (below.g + below.b) / 2, `from below ${JSON.stringify(below)}`).toBeLessThan(60)
})

// `TODO/FIND-ai-073`: a body with no colour of its own made see-through keeps the theme's colour,
// and follows the theme when it is switched. The slider used to save the colour on screen, so a
// cube made see-through in Light kept Light's blue in Dark.
test('the slider changes only the opacity, and a see-through cube with no colour follows a theme switch', async ({ page }) => {
  await withStores(page, ({ documentStore }) => {
    documentStore.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [0, 0, 20] } })
    // A reference with no override at all: whatever colour the theme draws an uncoloured body in.
    documentStore.append({ id: 'ref', op: 'primitive.cuboid', name: 'Ref', params: { size: [20, 20, 20], center: [80, 0, 10] } })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await chooseTheme(page, 'light')
  const lightBody = (await materials(page, 'ref'))[0].color
  expect((await materials(page, 'cube'))[0].color).toBe(lightBody)

  await select(page, 'cube')
  await page.getByTestId('color-opacity').fill('50')
  await expect(opacityReadout(page)).toHaveText('50 %')
  const light = (await drawnDeselected(page, 'cube'))[0]
  expect(light.opacity).toBeCloseTo(0.5, 6)
  expect(light.color, 'only the opacity changed').toBe(lightBody)
  // No colour was saved: the Inspector still says Default.
  await expect(page.getByTestId('inspector-color-value')).toHaveText('Default')

  await withStores(page, ({ selection }) => selection.select(null))
  await chooseTheme(page, 'dark')
  const darkBody = (await materials(page, 'ref'))[0].color
  expect(darkBody, 'the two themes draw a body differently').not.toBe(lightBody)
  await expect.poll(async () => (await materials(page, 'cube'))[0].color, { message: 'follows the theme' }).toBe(darkBody)
  expect((await materials(page, 'cube'))[0].opacity).toBeCloseTo(0.5, 6)

  // And it survives a reload as no colour: still the theme's, still 50 %.
  await page.waitForTimeout(1200)
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await expect.poll(async () => (await materials(page, 'cube'))[0]?.color).toBe((await materials(page, 'ref'))[0].color)
  expect((await materials(page, 'cube'))[0].opacity).toBeCloseTo(0.5, 6)
})
