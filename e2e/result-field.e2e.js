// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { test, expect } from '@playwright/test'

import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/render-012` — a result field drawn on a body, with its legend, driven against the real app at
 * `/`. The producer (`analyse_stress`, `TODO/ai-080`) does not exist, so a fixture field is attached
 * to the strength card the scripted `check_strength` turn leaves (`window.__e2eResultField`, the e2e
 * build's hook in `Viewport.vue`), and the real **Show on part** button is pressed.
 *
 * It asserts: the legend's minimum, maximum and peak; the part is drawn in field colours (the
 * body's own material goes invisible and the display mesh is drawn); the legend overlaps neither
 * the view cube, the Operations toolbar nor the navigation chrome; **Deflection** toggles the bend;
 * **Close** brings the gizmo back and the body's own colour back exactly; **Hide colours** does the
 * same; a second show after Close works.
 *
 * Engines: all three (vertex colours on a WebGL mesh). Viewports: all three, a snapshot at each in
 * `test-results/result-field-snapshots/`. Scripted mode is dev-only, as `analysis-result-card.e2e.js`.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'result-field-snapshots')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/** @param {string} name */
const transcript = (name) => JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', `${name}.json`), 'utf8'))

/**
 * Select bodies through the app's own selection store (the click path is covered by the selection specs).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} ids
 */
async function selectBodies(page, ids) {
  await page.evaluate(async (list) => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const store = useSelectionStore()
    store.clear()
    for (const id of list) store.toggle(id)
  }, ids)
}

const BAR = 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?'

/**
 * Run the scripted strength turn and wait for the card.
 *
 * @param {import('@playwright/test').Page} page
 */
async function runTurn(page, recorded = transcript('strength-check')) {
  await page.addInitScript((value) => {
    /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
  }, recorded)
  await page.context().route('https://api.anthropic.com/**', (route) => {
    throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  await page.getByTestId('ai-input').fill(BAR)
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
  await expect(page.getByTestId('analysis-card')).toBeVisible()
}

/**
 * A fixture field over the bar's bounds: stress rises linearly along x from 0 to 16.3 MPa; each
 * cell bends down in z with the square of its distance along x. One cell has no value (drawn neutral).
 *
 * @param {number[]} bounds `[minx, miny, minz, maxx, maxy, maxz]`, millimetres
 */
function fixtureField(bounds) {
  const cellMm = 3
  const originMm = [bounds[0], bounds[1], bounds[2]]
  const dims = [0, 1, 2].map((axis) => Math.max(1, Math.ceil((bounds[axis + 3] - bounds[axis]) / cellMm)))
  const count = dims[0] * dims[1] * dims[2]
  const values = new Array(count)
  const displacementMm = new Array(count * 3).fill(0)
  for (let k = 0; k < dims[2]; k += 1) {
    for (let j = 0; j < dims[1]; j += 1) {
      for (let i = 0; i < dims[0]; i += 1) {
        const index = i + dims[0] * (j + dims[1] * k)
        const t = dims[0] > 1 ? i / (dims[0] - 1) : 0
        values[index] = 16.3 * t
        displacementMm[index * 3 + 2] = -2 * t * t
      }
    }
  }
  values[0] = null
  return { quantity: 'von Mises stress', unit: 'MPa', originMm, cellMm, dims, values, displacementMm }
}

/**
 * Whether two on-screen boxes share any area.
 *
 * @param {{x: number, y: number, width: number, height: number}} a
 * @param {{x: number, y: number, width: number, height: number}} b
 */
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

test.describe('TODO/render-012 — a result field on a body', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('Show on part colours the bar and shows the legend; Deflection bends it; Close restores the gizmo and the exact colour', async ({ page }, info) => {
    await runTurn(page)
    const body = page.locator('[data-testid^="scene-body-"]').first()
    const bodyId = /** @type {string} */ (await body.getAttribute('data-body-id'))
    const bounds = /** @type {string} */ (await body.getAttribute('data-body-bounds')).split(',').map(Number)

    const material = () => page.evaluate((id) => /** @type {any} */ (window).__e2eBodyMaterials(id), bodyId)
    await selectBodies(page, [bodyId])
    // Selected, so the gizmo is up; the colour compared is the selected one.
    await expect.poll(async () => (await material())[0].color).toBe('#d4802a')
    const before = await material()
    expect(before.length).toBeGreaterThan(0)
    const gizmo = page.getByTestId('transform-gizmo')
    await expect(gizmo).toBeVisible()

    // No field yet: the button is the ui-205 marker, and there is no legend.
    await expect(page.getByTestId('analysis-show-on-part')).toHaveText('Show on part')
    await expect(page.getByTestId('result-legend')).toHaveCount(0)

    const handle = await page.evaluate((input) => /** @type {any} */ (window).__e2eResultField.attach(input), fixtureField(bounds))
    expect(handle).toMatch(/^field-/)
    await page.getByTestId('analysis-show-on-part').click()

    // The legend: range, peak, units.
    const legend = page.getByTestId('result-legend')
    await expect(legend).toBeVisible()
    await expect(page.getByTestId('result-legend-min')).toHaveText('0 MPa')
    await expect(page.getByTestId('result-legend-max')).toHaveText('16.3 MPa')
    await expect(page.getByTestId('result-legend-peak')).toHaveText('Peak 16.3 MPa')
    await expect(page.getByTestId('analysis-show-on-part')).toHaveText('Hide colours')

    // The part is drawn from the field: a display mesh exists, its colours span the scale, the gizmo is gone.
    const drawn = await page.evaluate(() => /** @type {any} */ (window).__e2eResultField.info())
    expect(drawn.bodyId).toBe(bodyId)
    expect(drawn.meshes).toBeGreaterThan(0)
    expect(drawn.vertices).toBeGreaterThan(8)
    expect(drawn.min).toBeCloseTo(0, 3)
    expect(drawn.max).toBeCloseTo(16.3, 2)
    expect(drawn.deflection).toBe(false)
    await expect(gizmo).toHaveCount(0)

    // The legend overlaps no other chrome at this viewport.
    const box = /** @type {any} */ (await legend.boundingBox())
    for (const id of ['view-cube', 'operations-toolbar', 'navigation-chrome']) {
      const other = page.getByTestId(id)
      if (!(await other.count()) || !(await other.first().isVisible())) continue
      const otherBox = /** @type {any} */ (await other.first().boundingBox())
      expect(overlaps(box, otherBox), `${id} ${JSON.stringify(otherBox)} vs legend ${JSON.stringify(box)}`).toBe(false)
    }
    // Close is tap size, and the legend stays inside the viewport.
    const closeBox = /** @type {any} */ (await page.getByTestId('result-field-close').boundingBox())
    expect(closeBox.width).toBeGreaterThanOrEqual(44 - 0.5)
    expect(closeBox.height).toBeGreaterThanOrEqual(44 - 0.5)
    const viewBox = /** @type {any} */ (await page.getByTestId('viewport').boundingBox())
    expect(box.x).toBeGreaterThanOrEqual(viewBox.x - 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(viewBox.x + viewBox.width + 0.5)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `field-${info.project.name}.png`) })

    // Deflection toggles the bend.
    const deflection = page.getByTestId('result-field-deflection')
    await expect(deflection).toHaveAttribute('aria-pressed', 'false')
    await deflection.click()
    await expect(deflection).toHaveAttribute('aria-pressed', 'true')
    expect((await page.evaluate(() => /** @type {any} */ (window).__e2eResultField.info())).deflection).toBe(true)
    expect((await page.evaluate(() => /** @type {any} */ (window).__e2eResultField.info())).deflectionScale).toBeGreaterThan(0)
    await deflection.click()
    expect((await page.evaluate(() => /** @type {any} */ (window).__e2eResultField.info())).deflection).toBe(false)

    // Close: the legend, the display mesh and the dimming go; the gizmo and the exact colour return.
    await page.getByTestId('result-field-close').click()
    await expect(page.getByTestId('result-legend')).toHaveCount(0)
    await expect(gizmo).toBeVisible()
    expect(await material()).toEqual(before)
    expect(await page.evaluate(() => /** @type {any} */ (window).__e2eResultField.info())).toBeNull()
    await expect(page.getByTestId('analysis-show-on-part')).toHaveText('Show on part')

    // Show again, then Hide colours from the card: the same clean return.
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('result-legend')).toBeVisible()
    await expect(gizmo).toHaveCount(0)
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('result-legend')).toHaveCount(0)
    await expect(gizmo).toBeVisible()
    expect(await material()).toEqual(before)
  })

  test('with two bodies selected the Operations toolbar (its tallest, operand line) does not reach the legend', async ({ page }) => {
    // The recorded turn places the bar; a second create in the same turn adds a neighbour.
    const recorded = transcript('strength-check')
    const first = recorded.turns[0].calls[0]
    recorded.turns[0].calls.unshift({ name: first.name, input: { ...first.input, positionMm: [0, 30, 0] } })
    await runTurn(page, recorded)
    const bodies = page.locator('[data-testid^="scene-body-"]')
    await expect(bodies).toHaveCount(2)
    const ids = await bodies.evaluateAll((nodes) => nodes.map((node) => /** @type {string} */ (node.getAttribute('data-body-id'))))
    const bounds = /** @type {string} */ (await bodies.last().getAttribute('data-body-bounds')).split(',').map(Number)
    await page.evaluate((input) => /** @type {any} */ (window).__e2eResultField.attach(input), { ...fixtureField(bounds), bodyId: ids[1] })
    await selectBodies(page, ids)
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('result-legend')).toBeVisible()
    const legendBox = /** @type {any} */ (await page.getByTestId('result-legend').boundingBox())
    const toolbar = page.getByTestId('operations-toolbar')
    await expect(toolbar).toBeVisible()
    const toolbarBox = /** @type {any} */ (await toolbar.boundingBox())
    expect(overlaps(legendBox, toolbarBox), `toolbar ${JSON.stringify(toolbarBox)} legend ${JSON.stringify(legendBox)}`).toBe(false)
  })
})
