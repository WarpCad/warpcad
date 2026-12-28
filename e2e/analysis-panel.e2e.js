// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { test, expect } from '@playwright/test'

import { LOAD_LINES_PARAM } from '../src/core/analysis/loadLine.js'
import { buildMeshAsset } from '../src/io/meshAsset.js'
import { meshPartDefinition } from '../src/io/meshPart.js'
import { clickAssistant } from './support/assistantEntry.js'
import { expectNavClear } from './support/navChrome.js'
import { wingPanelParams } from './support/wingPanel.js'

/**
 * The Inspector's **Analyse** section and the analysis panel (`TODO/ui-206`), driven against `/`, the
 * running app, with no Assistant key: the example of `docs/strength-checks.md`'s "Will it tip over?"
 * section done by hand. Drag a cube in, size it 60 × 60 × 200, tap **Will it tip?**: **Stands**, tip
 * angle 16.7°. **Show on part** marks the edge, **Tilt it** opens the Tilt test on that edge at that
 * angle, an edit to Z = 100 re-runs it at 31°, and selecting nothing closes it. Nothing in the
 * project changes along the way.
 *
 * Every engine and viewport: the panel is a bottom sheet on a phone, and the marker and the Tilt
 * test's copy are drawn over WebGL.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'analysis-panel-snapshots')

test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/** @param {import('@playwright/test').Page} page */
async function openLibrary(page) {
  const rows = page.getByTestId('library-rows')
  if (!(await rows.isVisible())) {
    await page.getByTestId('library-tab').click()
    await expect(rows).toBeVisible()
  }
}

/** @param {import('@playwright/test').Page} page */
async function closeLibrary(page) {
  const tab = page.getByTestId('library-tab')
  if (!(await tab.isVisible())) return
  if (await page.getByTestId('library-rows').isVisible()) await tab.click()
  await expect(page.getByTestId('library-rows')).toBeHidden()
}

/**
 * Drag a Library row into the viewport with real `PointerEvent`s (`formula.e2e.js`'s helper).
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ op: string, fx: number, fy: number }} options
 */
async function dragRowIntoViewport(page, { op, fx, fy }) {
  await page.evaluate(
    ({ op, fx, fy }) => {
      const row = document.querySelector(`[data-testid="library-row-${op}"]`)
      const view = document.querySelector('[data-testid="viewport"]')
      if (!row || !view) throw new Error(`missing row ${op} or viewport`)
      const from = row.getBoundingClientRect()
      const to = view.getBoundingClientRect()
      const startX = from.left + from.width / 2
      const startY = from.top + from.height / 2
      const endX = to.left + to.width * fx
      const endY = to.top + to.height * fy
      const fire = (/** @type {EventTarget} */ target, /** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 41,
            pointerType: 'mouse',
            isPrimary: true,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          }),
        )
      fire(row, 'pointerdown', startX, startY)
      for (const t of [0.25, 0.5, 0.75, 1]) fire(window, 'pointermove', startX + (endX - startX) * t, startY + (endY - startY) * t)
      fire(window, 'pointerup', endX, endY)
    },
    { op, fx, fy },
  )
  await page.waitForTimeout(400)
}

/** At phone and tablet width the Inspector is a sheet: open it on its Inspector view. @param {import('@playwright/test').Page} page */
async function showInspector(page) {
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
    await expect(inspector).toHaveAttribute('data-open', 'true')
  }
  const tab = page.getByTestId('inspector-view-inspector')
  if (await tab.isVisible()) await tab.click()
}

/** Fold the Inspector sheet back to its tab, where it is a sheet. @param {import('@playwright/test').Page} page */
async function foldInspector(page) {
  const inspector = page.getByTestId('inspector')
  const tab = page.getByTestId('inspector-tab')
  if ((await inspector.getAttribute('data-open')) === 'true' && (await tab.isVisible())) {
    await tab.click()
    await expect(inspector).not.toHaveAttribute('data-open', 'true')
  }
}

/** Type into a numeric Inspector field and commit with Enter. @param {import('@playwright/test').Page} page @param {string} testId @param {string} value */
async function setField(page, testId, value) {
  await showInspector(page)
  const field = page.getByTestId(testId)
  await field.scrollIntoViewIfNeeded()
  await field.click()
  await field.fill(value)
  await page.keyboard.press('Enter')
}

/** @param {import('@playwright/test').Page} page */
const documentVersion = (page) =>
  page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    return useDocumentStore().version
  })

/** @param {import('@playwright/test').Page} page */
async function tapWillItTip(page) {
  await showInspector(page)
  const button = page.getByTestId('inspector-analyse-tipping')
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

/** The panel's number for one label. @param {import('@playwright/test').Page} page @param {string} label */
const number = (page, label) => page.locator(`[data-testid="analysis-panel-number"][data-label="${label}"]`)

/**
 * `TODO/ui-213`: the marker Show on part drew, ring AND label, is clear of the panel and inside the view.
 * It waits until two readings a frame apart agree, so the camera has finished framing the body.
 *
 * @param {import('@playwright/test').Page} page
 */
async function expectMarkerClearOfPanel(page) {
  const read = () =>
    page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const rect = (/** @type {string} */ id) => {
        const element = document.querySelector(`[data-testid="${id}"]`)
        if (element === null) return null
        const { left, top, right, bottom } = element.getBoundingClientRect()
        return { left: Math.round(left), top: Math.round(top), right: Math.round(right), bottom: Math.round(bottom) }
      }
      return { panel: rect('analysis-panel'), view: rect('viewport'), ring: rect('viewport-analysis-marker'), label: rect('viewport-analysis-marker-label') }
    })
  let last = ''
  let boxes = await read()
  await expect
    .poll(async () => {
      boxes = await read()
      const now = JSON.stringify(boxes)
      const settled = boxes.ring !== null && now === last
      last = now
      return settled
    })
    .toBe(true)
  const { panel, view, ring, label } = /** @type {any} */ (boxes)
  for (const [name, box] of [['ring', ring], ['label', label]]) {
    const overlaps = box.left < panel.right && box.right > panel.left && box.top < panel.bottom && box.bottom > panel.top
    expect(overlaps, `the marker's ${name} ${JSON.stringify(box)} is under the panel ${JSON.stringify(panel)}`).toBe(false)
    expect(box.left >= view.left && box.right <= view.right && box.top >= view.top && box.bottom <= view.bottom, `the marker's ${name} ${JSON.stringify(box)} is outside the view`).toBe(true)
  }
}

/**
 * How far `text` in a field's own font passes the room inside its padding, px.
 *
 * @param {import('@playwright/test').Locator} field
 * @param {string} text
 */
const textOverflowPx = (field, text) =>
  field.evaluate((element, text) => {
    const style = getComputedStyle(element)
    const context = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'))
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    // From the border box: Firefox's `clientWidth` of an input already leaves the padding out.
    const sides = ['borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight']
    const room = sides.reduce((width, side) => width - parseFloat(/** @type {any} */ (style)[side]), /** @type {HTMLElement} */ (element).offsetWidth)
    return context.measureText(text).width - room
  }, text)

/** @param {import('@playwright/test').Page} page */
async function noHorizontalScroll(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

test.describe('TODO/ui-206 — Analyse → Will it tip?, without the Assistant', () => {
  test('a 60 × 60 × 200 box stands and tips at 16.7°; Show on part, Tilt it, an edit and a deselect', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')

    // 1. A cube, sized to stand on its end.
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await setField(page, 'inspector-param-size-x', '60')
    await setField(page, 'inspector-param-size-y', '60')
    await setField(page, 'inspector-param-size-z', '200')
    await expect(page.getByTestId('inspector-param-size-z')).toHaveValue('200')
    const before = await documentVersion(page)

    // 2. Analyse → Will it tip?
    await tapWillItTip(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-kind', 'tipping')
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')
    await expect(number(page, 'Tip angle')).toHaveText('16.7°')
    await expect(number(page, 'Push to tip')).toHaveText('0.3 × its weight')
    await expect(number(page, 'Centre of mass height')).toHaveText('100 mm')
    await expect(page.getByTestId('analysis-panel-summary')).toContainText('Friction was not checked')
    await expect(page.getByTestId('analysis-panel-summary')).not.toContainText('describe_body')
    // The panel is on screen, inside the view, and the Inspector sheet has folded to its tab.
    const box = await panel.boundingBox()
    const view = /** @type {NonNullable<Awaited<ReturnType<import('@playwright/test').Locator['boundingBox']>>>} */ (await page.getByTestId('viewport').boundingBox())
    expect(box).not.toBeNull()
    expect(/** @type {any} */ (box).x).toBeGreaterThanOrEqual(view.x - 1)
    expect(/** @type {any} */ (box).x + /** @type {any} */ (box).width).toBeLessThanOrEqual(view.x + view.width + 1)
    if (await page.getByTestId('inspector-tab').isVisible()) await expect(page.getByTestId('inspector')).not.toHaveAttribute('data-open', 'true')
    await noHorizontalScroll(page)
    // Every button in the panel is a full tap target.
    for (const id of ['analysis-panel-show-on-part', 'analysis-panel-tilt-it', 'analysis-panel-done']) {
      const button = await page.getByTestId(id).boundingBox()
      expect(/** @type {any} */ (button).height).toBeGreaterThanOrEqual(43.5)
    }
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-panel.png`) })

    // 3. Show on part marks the edge it tips over; Hide marker takes it away.
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await expect(page.getByTestId('viewport-analysis-marker-label')).toHaveText('Tips at 16.7°')
    await expect(page.getByTestId('analysis-panel-show-on-part')).toHaveText('Hide marker')
    await expectMarkerClearOfPanel(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-marker.png`) })
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeHidden()

    // 4. Tilt it: the Tilt test opens on that edge at the tip angle, and the panel goes.
    await page.getByTestId('analysis-panel-tilt-it').click()
    await expect(panel).toBeHidden()
    await expect(page.getByTestId('tilt-panel')).toBeVisible()
    // The field reads the whole figure, one decimal, and the widest one it can show fits it (TODO/ui-231).
    const degrees = page.getByTestId('tilt-degrees')
    await expect(degrees).toHaveValue('16.7')
    for (const text of ['16.7', '-44.8']) expect(await textOverflowPx(degrees, text), `"${text}" is cut off`).toBeLessThanOrEqual(0)
    // Only the field is rounded: going in and out of it, or a touch of the slider's focus, moves nothing.
    const angle = () =>
      page.evaluate(async () => {
        const { useTiltTestStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/tiltTest.js')
        return useTiltTestStore().angleDeg
      })
    const tipDeg = await angle()
    expect(tipDeg).not.toBe(16.7)
    await degrees.focus()
    await degrees.press('Enter')
    await degrees.focus()
    await degrees.blur()
    await page.getByTestId('tilt-slider').focus()
    await page.getByTestId('tilt-slider').blur()
    expect(await angle()).toBe(tipDeg)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-tilt.png`) })
    await page.getByTestId('tilt-done').click()
    await expect(page.getByTestId('tilt-panel')).toBeHidden()
    expect(await documentVersion(page)).toBe(before)

    // 5. Open it again and halve the height: it re-runs, at atan(30 / 50) = 31.0°.
    await tapWillItTip(page)
    await expect(number(page, 'Tip angle')).toHaveText('16.7°')
    await setField(page, 'inspector-param-size-z', '100')
    // On a phone the panel stepped aside while the Inspector sheet was open; folding it brings it back.
    await foldInspector(page)
    await expect(panel).toBeVisible()
    await expect(number(page, 'Tip angle')).toHaveText('31°')

    // 6. Nothing selected: it closes.
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().clear()
    })
    await expect(panel).toBeHidden()
  })

  test('Escape closes the panel, and two selected bodies show no Analyse section', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.35, fy: 0.4 })
    await closeLibrary(page)
    await tapWillItTip(page)
    await expect(page.getByTestId('analysis-panel')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('analysis-panel')).toBeHidden()

    // A second body beside it (how it got there is not what this checks).
    await page.evaluate(async () => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      useDocumentStore().append({ id: 'second', op: 'primitive.cuboid', name: 'Second', params: { size: [10, 10, 10], center: [80, 0, 5] } }, { origin: 'local' })
    })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      const selection = useSelectionStore()
      const [a, b] = useDocumentStore().bodies.map((/** @type {any} */ body) => body.id)
      selection.select(a)
      selection.toggle(b)
    })
    await showInspector(page)
    await expect(page.getByTestId('inspector-analyse')).toHaveCount(0)
  })
})

/** @param {import('@playwright/test').Page} page */
async function tapWhereDoesItFloat(page) {
  await showInspector(page)
  const button = page.getByTestId('inspector-analyse-hull')
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

/** Type a weight into the hull panel and press Enter (which commits it and runs Check). @param {import('@playwright/test').Page} page @param {string} value */
async function typeWeight(page, value) {
  const field = page.getByTestId('analysis-panel-hull-weight')
  await field.click()
  await field.fill(value)
  await page.keyboard.press('Enter')
}

test.describe('TODO/ui-207 — Analyse → Where does it float?, without the Assistant', () => {
  test('a 300 × 100 × 60 box hull at 1 kg draws 33.3 mm and is Stable; salt, Show on part and a sinking weight', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await setField(page, 'inspector-param-size-x', '300')
    await setField(page, 'inspector-param-size-y', '100')
    await setField(page, 'inspector-param-size-z', '60')
    await expect(page.getByTestId('inspector-param-size-z')).toHaveValue('60')
    const before = await documentVersion(page)

    // Inputs first, nothing run yet: Check is off until there is a weight.
    await tapWhereDoesItFloat(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-kind', 'hull')
    await expect(page.getByTestId('analysis-panel-hull-weight')).toBeFocused()
    await expect(page.getByTestId('analysis-panel-hull-check')).toBeDisabled()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveCount(0)
    await typeWeight(page, '0')
    await expect(page.getByTestId('analysis-panel-hull-weight')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByTestId('analysis-panel-hull-check')).toBeDisabled()

    // 1 kg, fresh water: Enter runs it.
    await typeWeight(page, '1')
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stable')
    await expect.poll(async () => parseFloat((await number(page, 'Draught').textContent()) ?? '')).toBeCloseTo(33.3, 1)
    await expect(page.getByTestId('analysis-panel-note')).toContainText('must be sealed')
    await expect(page.getByTestId('analysis-panel-summary')).toContainText('Stable')
    await noHorizontalScroll(page)
    // The inputs stack at phone width, and sit on one row above it.
    const weightBox = /** @type {any} */ (await page.getByTestId('analysis-panel-hull-weight').boundingBox())
    const speedBox = /** @type {any} */ (await page.getByTestId('analysis-panel-hull-speed').boundingBox())
    if (info.project.name.endsWith('phone')) expect(speedBox.y).toBeGreaterThan(weightBox.y + weightBox.height - 1)
    else expect(Math.abs(speedBox.y - weightBox.y)).toBeLessThan(4)
    const panelBox = /** @type {any} */ (await panel.boundingBox())
    const view = /** @type {any} */ (await page.getByTestId('viewport').boundingBox())
    expect(panelBox.x).toBeGreaterThanOrEqual(view.x - 1)
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(view.x + view.width + 1)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-hull-panel.png`) })

    // Salt: the answer goes stale until Check is pressed again, then the draught drops.
    await page.getByTestId('analysis-panel-hull-water-salt').click()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveAttribute('data-stale', 'true')
    await page.getByTestId('analysis-panel-hull-check').click()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveAttribute('data-stale', 'false')
    await expect.poll(async () => parseFloat((await number(page, 'Draught').textContent()) ?? '')).toBeCloseTo(32.5, 1)

    // Show on part draws the waterline.
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await expect(page.getByTestId('analysis-panel-show-on-part')).toHaveText('Hide marker')
    expect(
      await page.evaluate(async () => {
        const { useAnalysisMarkerStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/analysisMarker.js')
        return useAnalysisMarkerStore().pathsMm.length
      }),
    ).toBeGreaterThan(0)
    await expectMarkerClearOfPanel(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-hull-marker.png`) })
    // The panel folded out of the waterline's way; See the figures brings the inputs back.
    await page.getByTestId('analysis-panel-fold').click()

    // 20 kg is more than the box displaces: it sinks, and says the most it carries (1.8 L is 1.8 kg).
    await page.getByTestId('analysis-panel-hull-water-fresh').click()
    await typeWeight(page, '20')
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Sinks')
    await expect(number(page, 'Most it can carry')).toHaveText('1.8 kg')
    await expect(page.getByTestId('analysis-panel-note')).toContainText('must be sealed')
    await expect(page.getByTestId('analysis-panel-show-on-part')).toHaveCount(0)
    await expect(page.getByTestId('viewport-analysis-marker')).toBeHidden()

    // Nothing in the project changed.
    expect(await documentVersion(page)).toBe(before)
    await page.getByTestId('analysis-panel-done').click()
    await expect(panel).toBeHidden()
  })

  test('Will it tip? still opens with the inputs slot added, and the two share one panel', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    await tapWillItTip(page)
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-kind', 'tipping')
    await expect(page.getByTestId('analysis-panel-hull-inputs')).toHaveCount(0)
    await tapWhereDoesItFloat(page)
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-kind', 'hull')
    await expect(page.getByTestId('analysis-panel-hull-inputs')).toBeVisible()
  })
})

/** @param {import('@playwright/test').Page} page */
async function tapStrengthCheck(page) {
  await showInspector(page)
  const button = page.getByTestId('inspector-analyse-strength')
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

test.describe('TODO/ui-208 — Analyse → Strength check, without the Assistant', () => {
  test('the 60 × 12 × 6 bar clamped at −X with 2 kg reads 19.6 N and 16.3 MPa at the clamped end; column needs Ends', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await setField(page, 'inspector-param-size-x', '60')
    await setField(page, 'inspector-param-size-y', '12')
    await setField(page, 'inspector-param-size-z', '6')
    await expect(page.getByTestId('inspector-param-size-z')).toHaveValue('6')
    const before = await documentVersion(page)

    // Inputs first: nothing run, Check off until there is a load.
    await tapStrengthCheck(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-kind', 'strength')
    await expect(page.getByTestId('analysis-panel-strength-held-cantilever')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('analysis-panel-strength-side-minus-x')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('analysis-panel-strength-load')).toBeFocused()
    await expect(page.getByTestId('analysis-panel-strength-check')).toBeDisabled()
    await expect(number(page, 'Peak stress')).toHaveCount(0)

    // The side chooser is six tap-sized buttons in a 3 × 2 grid. All six are read in one go: read one
    // at a time, a panel that scrolled between two reads looked like a third row (`TODO/testing-082`).
    const boxes = await page.locator('[data-testid^="analysis-panel-strength-side-"]').evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height } = button.getBoundingClientRect()
        return { x, y, width, height }
      }))
    expect(boxes).toHaveLength(6)
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(43.5)
      expect(box.width).toBeGreaterThanOrEqual(43.5)
    }
    expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(3)
    expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(2)

    // 2 kg, down, held at −X: Enter in the load runs it.
    const load = page.getByTestId('analysis-panel-strength-load')
    await load.fill('2')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Load')).toHaveText('19.6 N')
    await expect.poll(async () => parseFloat((await number(page, 'Peak stress').textContent()) ?? '')).toBeCloseTo(16.3, 1)
    await expect(page.getByTestId('analysis-panel-where')).toContainText('top face')
    await expect(page.getByTestId('analysis-panel-margins')).toContainText('PLA')
    await expect(page.getByTestId('analysis-panel-margins')).toContainText('PETG')
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveCount(0)
    await noHorizontalScroll(page)
    const panelBox = /** @type {any} */ (await panel.boundingBox())
    const view = /** @type {any} */ (await page.getByTestId('viewport').boundingBox())
    expect(panelBox.x).toBeGreaterThanOrEqual(view.x - 1)
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(view.x + view.width + 1)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-strength-panel.png`) })

    // Show on part marks the clamped end: the body's minimum x.
    const bounds = await page.evaluate(() => {
      const body = document.querySelector('[data-testid^="scene-body-"]')
      return (body?.getAttribute('data-body-bounds') ?? '').split(',').map(Number)
    })
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    const markerX = await page.evaluate(async () => {
      const { useAnalysisMarkerStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/analysisMarker.js')
      return useAnalysisMarkerStore().pointMm[0]
    })
    expect(markerX).toBeCloseTo(bounds[0], 1)
    // `TODO/ui-213`: the panel has folded out of the marker's way, Hide marker still on it.
    await expectMarkerClearOfPanel(page)
    await expect(page.getByTestId('analysis-panel-show-on-part')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-strength-marker.png`) })
    await page.getByTestId('analysis-panel-fold').click()
    await expect(panel).toHaveAttribute('data-folded', 'false')

    // Changing an input greys the answer; Check again refreshes it.
    await page.getByTestId('analysis-panel-strength-unit-N').click()
    await expect(page.getByTestId('analysis-panel-strength-result')).toHaveAttribute('data-stale', 'true')
    await page.getByTestId('analysis-panel-strength-check').click()
    await expect(page.getByTestId('analysis-panel-strength-result')).toHaveAttribute('data-stale', 'false')
    await expect(number(page, 'Load')).toHaveText('2 N')

    // A column's ends are never assumed: Check stays off until one is chosen, and Direction goes away.
    await page.getByTestId('analysis-panel-strength-held-column').click()
    await expect(page.getByTestId('analysis-panel-strength-direction')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-strength-check')).toBeDisabled()
    await page.getByTestId('analysis-panel-strength-ends').selectOption('fixed-free')
    await expect(page.getByTestId('analysis-panel-strength-check')).toBeEnabled()
    await page.getByTestId('analysis-panel-strength-check').click()
    await expect(number(page, 'Peak stress')).toBeVisible()

    // Nothing in the project changed.
    expect(await documentVersion(page)).toBe(before)
    await page.getByTestId('analysis-panel-done').click()
    await expect(panel).toBeHidden()
  })

  test('a beam rests on the ends of an axis and loads its middle; switching analyses resets the form', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    await setField(page, 'inspector-param-size-x', '60')
    await setField(page, 'inspector-param-size-y', '12')
    await setField(page, 'inspector-param-size-z', '6')
    await expect(page.getByTestId('inspector-param-size-z')).toHaveValue('6')

    await tapStrengthCheck(page)
    await page.getByTestId('analysis-panel-strength-held-beam').click()
    // A beam's chooser offers the three axes, not six sides.
    await expect(page.getByTestId('analysis-panel-strength-axis-x')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('analysis-panel-strength-side-minus-x')).toHaveCount(0)
    await page.getByTestId('analysis-panel-strength-load').fill('2')
    await page.keyboard.press('Enter')
    // 19.6 N at the middle of 60 mm on two supports: F L / 4 over 72 mm³ is about 4.1 MPa.
    await expect.poll(async () => parseFloat((await number(page, 'Peak stress').textContent()) ?? '')).toBeCloseTo(4.1, 1)
    // A load that runs along the supports is refused with a sentence, not run.
    await page.getByTestId('analysis-panel-strength-direction').selectOption('+x')
    await page.getByTestId('analysis-panel-strength-check').click()
    await expect(page.getByTestId('analysis-panel-error')).toContainText('across its length')

    // Another analysis takes the panel, and coming back starts the form afresh.
    await tapWillItTip(page)
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-kind', 'tipping')
    await expect(page.getByTestId('analysis-panel-strength-inputs')).toHaveCount(0)
    await tapStrengthCheck(page)
    await expect(page.getByTestId('analysis-panel-strength-held-cantilever')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('analysis-panel-strength-load')).toHaveValue('')
  })
})

/** Type the force and commit it (the field commits on blur or Enter). @param {import('@playwright/test').Page} page @param {string} text */
async function typeForce(page, text) {
  const force = page.getByTestId('analysis-panel-stress-force')
  await force.fill(text)
  await force.blur()
}

/** @param {import('@playwright/test').Page} page */
async function tapStressAnalysis(page) {
  await showInspector(page)
  const button = page.getByTestId('inspector-analyse-stress')
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

/**
 * The L-shaped bracket the docs build (`e2e/docs/fixtures/l-bracket.ndjson`): a 40 × 20 × 4 mm arm and a
 * 4 × 20 × 34 mm back plate at its −X end, joined into one body, selected.
 *
 * @param {import('@playwright/test').Page} page
 */
async function addBracket(page) {
  await page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const documentStore = useDocumentStore()
    const local = { origin: 'local' }
    documentStore.append({ id: 'base-1', op: 'primitive.cuboid', name: 'Arm', params: { size: [40, 20, 4], center: [0, 0, 2] } }, local)
    documentStore.append({ id: 'plate-1', op: 'primitive.cuboid', name: 'Back plate', params: { size: [4, 20, 34], center: [-18, 0, 17] } }, local)
    documentStore.append({ id: 'bracket-1', op: 'boolean.union', name: 'Bracket', target: 'base-1', operands: ['plate-1'], consumes: ['base-1', 'plate-1'] }, local)
    useSelectionStore().select('bracket-1')
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
}

/** Start watching for the progress bar, so a fast solve cannot slip past a poll. @param {import('@playwright/test').Page} page */
async function watchProgress(page) {
  await page.evaluate(() => {
    const w = /** @type {any} */ (window)
    w.__sawProgress = false
    w.__progressSeen?.disconnect()
    w.__progressSeen = new MutationObserver(() => {
      if (document.querySelector('[data-testid="analysis-panel-progress"]')) w.__sawProgress = true
    })
    w.__progressSeen.observe(document.body, { childList: true, subtree: true })
  })
}

/**
 * An 80 × 30 × 10 mm bar as Lighten's mesh leaves it: 2 mm bevels on two edges of each end, a different two at +X,
 * with the middles the original's end faces had. No Lighten run, so the test is quick.
 */
async function landedBar() {
  const ring = (/** @type {number} */ x, /** @type {number[]} */ y, /** @type {number[]} */ z) => [x, y[0], z[0], x, y[1], z[0], x, y[1], z[1], x, y[0], z[1]]
  const positions = Float32Array.from([...ring(-40, [-15, 9], [0, 8]), ...ring(-38, [-15, 15], [0, 10]), ...ring(38, [-15, 15], [0, 10]), ...ring(40, [-9, 15], [2, 10])])
  const quads = [[0, 3, 2, 1], [12, 13, 14, 15]]
  for (const a of [0, 4, 8]) for (let i = 0; i < 4; i += 1) quads.push([a + i, a + ((i + 1) % 4), a + 4 + ((i + 1) % 4), a + 4 + i])
  const record = await buildMeshAsset({ positions, indices: Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) })
  const definition = /** @type {any} */ (meshPartDefinition({ record, name: 'Light', triangleCount: 28 }))
  definition.records[1].params[LOAD_LINES_PARAM] = { minusX: [-40, 0, 5], plusX: [40, 0, 5] }
  return definition
}

test.describe('TODO/core-214 — Strength check on a lightened mesh acts where the original faces had their middles', () => {
  test('a straight 200 lb pull is refused as not bending, and a load downwards reads a stress', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await page.evaluate(async (definition) => {
      const load = /** @type {any} */ (window).__e2eImport
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().importPart(definition, () => [{ id: 'light', op: definition.op, name: 'Light 1', params: {} }])
      useSelectionStore().select('light')
    }, await landedBar())
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

    await tapStrengthCheck(page)
    await page.getByTestId('analysis-panel-strength-unit-lb').click()
    await page.getByTestId('analysis-panel-strength-direction').selectOption({ label: 'Towards +X' })
    await page.getByTestId('analysis-panel-strength-load').fill('200')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('analysis-panel-error')).toContainText('nothing bends it')

    await page.getByTestId('analysis-panel-strength-direction').selectOption({ label: 'Down (−Z)' })
    await page.getByTestId('analysis-panel-strength-check').click()
    await expect(number(page, 'Peak stress')).toHaveText(/^[\d.]+ MPa$/)
    await expect(page.getByTestId('analysis-panel-error')).toHaveCount(0)
  })
})

/**
 * An 80 × 30 × 10 mm bar, selected, changed by the boolean steps given, held at −X with 200 lb in the panel.
 *
 * @param {import('@playwright/test').Page} page
 * @param {object[]} records Appended after the bar `bar`; the last one is selected.
 */
async function checkCutBar(page, records) {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await page.evaluate(async (records) => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const documentStore = useDocumentStore()
    const bar = { id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [80, 30, 10], center: [0, 0, 5] } }
    for (const record of [bar, ...records]) documentStore.append(/** @type {any} */ (record), { origin: 'local' })
    useSelectionStore().select(/** @type {any} */ (records[records.length - 1]).id)
  }, records)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await tapStrengthCheck(page)
  await page.getByTestId('analysis-panel-strength-unit-lb').click()
  // The field commits on blur; until then Check is off.
  await page.getByTestId('analysis-panel-strength-load').fill('200')
  await page.getByTestId('analysis-panel-strength-load').blur()
}

/** Choose a direction, check, and read the peak stress. @param {import('@playwright/test').Page} page @param {string} direction @param {string} peak */
async function expectPeak(page, direction, peak) {
  await page.getByTestId('analysis-panel-strength-direction').selectOption({ label: direction })
  await page.getByTestId('analysis-panel-strength-check').click()
  await expect(page.getByTestId('analysis-panel-strength-result')).toHaveAttribute('data-stale', 'false')
  await expect(number(page, 'Peak stress')).toHaveText(peak)
}

test.describe('TODO/core-215 — Strength check on a bar with a rounded end corner, or a narrow groove', () => {
  // The plain bar reads 47.4 MPa sideways and 142 MPa down.
  test('one end corner rounded r 2 reads as the plain bar does, and says the part is also cut parallel to its end', async ({ page }) => {
    await checkCutBar(page, [
      { id: 'corner', op: 'primitive.cuboid', name: 'Corner', params: { size: [2, 2, 10], center: [39, 14, 5] } },
      { id: 'cut', op: 'boolean.subtract', name: 'Cut', target: 'bar', operands: ['corner'], consumes: ['bar', 'corner'] },
      { id: 'rod', op: 'primitive.cylinder', name: 'Rod', params: { diameter: 4, height: 10, center: [38, 13, 5] } },
      { id: 'rounded', op: 'boolean.union', name: 'Rounded', target: 'cut', operands: ['rod'], consumes: ['cut', 'rod'] },
    ])
    await expectPeak(page, 'Towards +Y', '47.5 MPa')
    await expect(page.getByTestId('analysis-panel-assumptions')).toContainText('not square to the end of the part')
    await expectPeak(page, 'Down (−Z)', '142 MPa')
  })

  test('a 2 mm groove 5 mm deep near the held end is found between the sections', async ({ page }) => {
    await checkCutBar(page, [
      { id: 'tool', op: 'primitive.cuboid', name: 'Tool', params: { size: [2, 40, 10], center: [-35, 0, 10] } },
      { id: 'grooved', op: 'boolean.subtract', name: 'Grooved', target: 'bar', operands: ['tool'], consumes: ['bar', 'tool'] },
    ])
    await expectPeak(page, 'Down (−Z)', '1590 MPa')
    await expect(page.getByTestId('analysis-panel-where')).toContainText('where the depth steps from 10 to 5 mm')
  })
})

test.describe('TODO/ui-209 — Analyse → Stress analysis, without the Assistant', () => {
  test('the bracket held at −X and pushed down 222 N at +X shows a progress bar, a peak stress, colours, and Stop', async ({ page }, info) => {
    test.setTimeout(240_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)
    const before = await documentVersion(page)

    await tapStressAnalysis(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-kind', 'stress')
    await expect(page.getByTestId('analysis-panel-stress-mode-static')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('analysis-panel-stress-direction')).toHaveValue('-z')
    await expect(page.getByTestId('analysis-panel-stress-material-pla')).toHaveAttribute('aria-checked', 'true')
    // Nothing is held until a face is chosen, so Run is off, and nothing has run.
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeDisabled()
    await expect(number(page, 'Peak stress')).toHaveCount(0)

    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeDisabled()
    await page.getByTestId('analysis-panel-stress-load-face-minus-x').click()
    await typeForce(page, '222')
    // The held face is not a face to load as well.
    await expect(page.getByTestId('analysis-panel-stress-same')).toBeVisible()
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeDisabled()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeEnabled()
    await page.getByTestId('analysis-panel-stress-material-petg').click()
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-stress-inputs.png`) })

    // Run: a progress bar with Stop while the worker solves, then the Assistant's card.
    await watchProgress(page)
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(panel).toHaveAttribute('data-status', /running|done/)
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__sawProgress), { timeout: 30_000 }).toBe(true)
    await expect(number(page, 'Peak stress')).toBeVisible({ timeout: 180_000 })
    await expect(number(page, 'Peak stress')).toHaveText(/^[\d.]+ MPa$/)
    await expect(page.getByTestId('analysis-panel-where')).not.toBeEmpty()
    await expect(page.getByTestId('analysis-panel-progress')).toHaveCount(0)
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-stress-result.png`) })

    // Show on part colours the body, with the legend.
    const field = () =>
      page.evaluate(async () => {
        const { useResultFieldStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/resultField.js')
        return useResultFieldStore().shown
      })
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('result-legend')).toBeVisible()
    expect(await field()).toBe(true)
    await expect(page.getByTestId('analysis-panel-show-on-part')).toHaveText('Hide colours')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-stress-colours.png`) })
    // The panel folds to its title row and buttons while the colours are on (`TODO/ui-213`), and See the figures unfolds it.
    await expect(panel).toHaveAttribute('data-folded', 'true')
    await expect(number(page, 'Peak stress')).toBeHidden()
    await expect(page.getByTestId('analysis-panel-show-on-part')).toBeInViewport({ ratio: 1 })
    await page.getByTestId('analysis-panel-fold').click()
    await expect(panel).toHaveAttribute('data-folded', 'false')
    await expect(number(page, 'Peak stress')).toBeVisible()
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('result-legend')).toBeHidden()
    expect(await field()).toBe(false)
    await page.getByTestId('analysis-panel-show-on-part').click()
    expect(await field()).toBe(true)
    // Colours back on, so the panel is folded again: See the figures opens it for the next run.
    await expect(panel).toHaveAttribute('data-folded', 'true')
    await page.getByTestId('analysis-panel-fold').click()

    // Run again, and Stop: the earlier result and its colours go, and it says so.
    await watchProgress(page)
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(page.getByTestId('analysis-panel-stop')).toBeVisible()
    expect(await field()).toBe(false)
    await page.getByTestId('analysis-panel-stop').click()
    await expect(page.getByTestId('analysis-panel-stopped')).toHaveText('Stopped; nothing was changed.')
    await expect(panel).toHaveAttribute('data-status', 'stopped')
    await expect(number(page, 'Peak stress')).toHaveCount(0)
    await expect(page.getByTestId('result-legend')).toBeHidden()
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeEnabled()

    // Nothing in the project changed.
    expect(await documentVersion(page)).toBe(before)
    await page.getByTestId('analysis-panel-done').click()
    await expect(panel).toBeHidden()
  })

  test('Vibration hides the load fields and runs with Stop; an edit during a run discards its answer', async ({ page }) => {
    test.setTimeout(240_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)

    await tapStressAnalysis(page)
    await page.getByTestId('analysis-panel-stress-mode-modal').click()
    await expect(page.getByTestId('analysis-panel-stress-force')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-stress-load-face-plus-x')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeDisabled()
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    // Vibration runs the same way: a bar and Stop.
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(page.getByTestId('analysis-panel-progress')).toBeVisible()
    await page.getByTestId('analysis-panel-stop').click()
    await expect(page.getByTestId('analysis-panel-stopped')).toBeVisible()

    // Back to Stress; an edit while it solves discards the answer, in the tool's own words (or, if the
    // solve beat the edit, the panel drops the finished one).
    await page.getByTestId('analysis-panel-stress-mode-static').click()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    await typeForce(page, '222')
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(page.getByTestId('analysis-panel-stop')).toBeVisible()
    await page.evaluate(async () => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      const documentStore = useDocumentStore()
      const record = documentStore.raw.recordOf('base-1')
      documentStore.revise([{ id: 'base-1', record: { ...record, params: { ...record.params, size: [44, 20, 4], center: [2, 0, 2] } } }])
    })
    await expect(page.getByTestId('analysis-panel-error')).toContainText('changed', { timeout: 180_000 })
    await expect(number(page, 'Peak stress')).toHaveCount(0)
    await expect(page.getByTestId('result-legend')).toBeHidden()
  })

  test('Vibration on the bracket finishes and gives its lowest frequency (TODO/perf-011)', async ({ page }) => {
    test.setTimeout(240_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)
    await tapStressAnalysis(page)
    await page.getByTestId('analysis-panel-stress-mode-modal').click()
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await page.getByTestId('analysis-panel-stress-run').click()
    const frequency = number(page, 'Lowest frequency')
    // The run stops itself at two minutes with an error, so an answer at all is under the cap.
    await expect(frequency).toBeVisible({ timeout: 180_000 })
    await expect(page.getByTestId('analysis-panel-error')).toHaveCount(0)
    await expect(frequency).toHaveText(/^[\d.,]+ Hz$/)
    expect(Number.parseFloat((await frequency.innerText()).replaceAll(',', ''))).toBeCloseTo(741, -2)
  })

  test('closing the panel stops a run; opening another analysis does too', async ({ page }) => {
    test.setTimeout(240_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)
    await tapStressAnalysis(page)
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    await typeForce(page, '222')
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(page.getByTestId('analysis-panel-stop')).toBeVisible()
    await tapWillItTip(page)
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-kind', 'tipping')
    await expect(page.getByTestId('analysis-panel-progress')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-stress-inputs')).toHaveCount(0)
    // Coming back starts the form afresh: nothing held, nothing run.
    await tapStressAnalysis(page)
    await expect(page.getByTestId('analysis-panel-stress-run')).toBeDisabled()
    await page.getByTestId('analysis-panel-done').click()
    await expect(page.getByTestId('analysis-panel')).toBeHidden()
  })
})

/** @param {import('@playwright/test').Page} page */
async function tapLighten(page) {
  await showInspector(page)
  const button = page.getByTestId('inspector-analyse-lighten')
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

/** The bracket's held face, loaded face, 222 N down, the bolted face kept, and 40 %. @param {import('@playwright/test').Page} page */
async function fillLighten(page) {
  await page.getByTestId('analysis-panel-lighten-held-minus-x').click()
  await page.getByTestId('analysis-panel-lighten-load-face-plus-x').click()
  const force = page.getByTestId('analysis-panel-lighten-force')
  await force.fill('222')
  await force.blur()
  await page.getByTestId('analysis-panel-lighten-keep-solid-minus-x').click()
  await page.getByTestId('analysis-panel-lighten-keep').fill('40')
  await expect(page.getByTestId('analysis-panel-lighten-keep-percent')).toHaveValue('40')
}

/** The project as one Undo must restore it: every record, and what is hidden. @param {import('@playwright/test').Page} page */
const projectContents = (page) =>
  page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const raw = useDocumentStore().raw
    return JSON.stringify([raw.records, raw.viewHidden()])
  })

/** Each body's name, whether it is hidden, and whether it is selected. @param {import('@playwright/test').Page} page */
const bodiesNow = (page) =>
  page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const selected = [...useSelectionStore().ids]
    return useDocumentStore().bodies.map((/** @type {any} */ body) => ({ name: body.name, hidden: body.viewHidden === true, selected: selected.includes(body.id) }))
  })

/** Triangles of the see-through preview the view has drawn, 0 for none. @param {import('@playwright/test').Page} page */
const previewTriangles = (page) => page.evaluate(() => /** @type {any} */ (window).__e2eLightenPreview.triangles())

/** The panel's own last buttons come into view by scrolling inside it. @param {import('@playwright/test').Page} page */
async function expectPanelActionsReachable(page) {
  for (const id of ['analysis-panel-lighten-run', 'analysis-panel-done']) {
    const button = page.getByTestId(id)
    await button.scrollIntoViewIfNeeded()
    await expect(button).toBeInViewport({ ratio: 1 })
  }
}

test.describe('TODO/ui-221 — from tablet width up the panel stops above the navigation controls', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) <= 640, 'the panel is a bottom sheet on a phone (ui-215)')

  test('the Lighten form and Wing loads leave every navigation button on top, in a short window too', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addWingAndSpar(page)

    await tapLighten(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toHaveAttribute('data-kind', 'lighten')
    await foldInspector(page)
    await expectNavClear(page, 'analysis-panel', 'the Lighten form')
    await expectPanelActionsReachable(page)
    // What opens above the pad is clear too: the gear's preset list and the Section panel.
    if (await page.getByTestId('nav-settings-gear').isVisible()) {
      await page.getByTestId('nav-settings-gear').click()
      await expectNavClear(page, 'analysis-panel', 'the gear menu open')
      await page.getByTestId('nav-settings-gear').click()
      await page.getByTestId('section-toggle').click()
      await expect(page.getByTestId('section-panel')).toBeVisible()
      await expectNavClear(page, 'analysis-panel', 'the Section panel open')
      await page.getByTestId('section-off').click()
    }
    // History's dock moves the controls up without changing their size; the panel follows them.
    if ((page.viewportSize()?.width ?? 0) >= 1100) {
      await page.getByTestId('timeline-toggle').click()
      await expectNavClear(page, 'analysis-panel', 'the Lighten form with History open')
      await page.getByTestId('timeline-toggle').click()
    }
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-clear-lighten.png`) })

    // A shorter laptop window: the panel is shorter, still usable, and still clear of the controls.
    const full = page.viewportSize() ?? { width: 1440, height: 900 }
    if (full.width >= 1100) {
      await page.setViewportSize({ width: 1280, height: 720 })
      await expectNavClear(page, 'analysis-panel', 'the Lighten form at 1280 x 720')
      expect((await panel.boundingBox())?.height).toBeGreaterThanOrEqual(240)
      await expectPanelActionsReachable(page)
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-clear-720.png`) })
      // Too short for both at full height: the panel keeps a usable 240px rather than shrinking to a sliver.
      await page.setViewportSize({ width: 1280, height: 560 })
      await expect.poll(async () => Math.round((await panel.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(240)
      await expectPanelActionsReachable(page)
      await page.setViewportSize(full)
    }

    await page.getByTestId('analysis-panel-done').click()
    await tapWingLoads(page)
    await foldInspector(page)
    const mass = page.getByTestId('analysis-panel-wing-mass')
    await mass.fill('1')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Lift')).toBeVisible()
    await expectNavClear(page, 'analysis-panel', 'Wing loads before Show on part')
  })
})

/**
 * `TODO/ui-225`: each of the panel's buttons is whole and on top with the panel scrolled to its head and
 * to its foot, with no scroll of its own. Playwright's click scrolls for you, so it could not prove this.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} ids
 * @param {string} state
 */
async function expectActionsHeld(page, ids, state) {
  for (const end of ['head', 'foot']) {
    await expect
      .poll(
        () =>
          page.getByTestId('analysis-panel').evaluate(
            (panel, { ids, end }) => {
              panel.scrollTop = end === 'head' ? 0 : panel.scrollHeight
              const frame = panel.getBoundingClientRect()
              return ids.filter((id) => {
                const button = /** @type {Element} */ (panel.querySelector(`[data-testid="${id}"]`))
                const box = button.getBoundingClientRect()
                const x = box.left + box.width / 2
                return box.bottom > frame.bottom || ![box.top + 4, box.bottom - 4].every((y) => button.contains(document.elementFromPoint(x, y)))
              })
            },
            { ids, end },
          ),
        { message: `${state}: panel buttons out of sight, scrolled to its ${end}` },
      )
      .toEqual([])
  }
  await page.getByTestId('analysis-panel').evaluate((panel) => (panel.scrollTop = 0))
}

/**
 * Whatever scrolls inside the panel comes to rest clear of the buttons held at its foot.
 *
 * @param {import('@playwright/test').Locator} target
 * @param {string} state
 */
async function expectScrollsClearOfActions(target, state) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'nearest' }))
  const onTop = await target.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 4))
  })
  expect(onTop, `${state}: under the held buttons after scrolling`).toBe(true)
}

test.describe('TODO/ui-225 — the panel holds its buttons at its foot', () => {
  test('Done and Show on part stay in sight for every analysis, at full height and at the 240 px floor', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    const panel = page.getByTestId('analysis-panel')

    await tapStrengthCheck(page)
    await foldInspector(page)
    await expectActionsHeld(page, ['analysis-panel-done'], 'the Strength check form')
    await page.getByTestId('analysis-panel-strength-load').fill('2')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Peak stress')).toBeVisible()
    await expectActionsHeld(page, ['analysis-panel-show-on-part', 'analysis-panel-done'], 'a Strength check result')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-held-strength.png`) })
    await page.getByTestId('analysis-panel-show-on-part').click()
    await page.getByTestId('analysis-panel-fold').click()
    await expect(panel).toHaveAttribute('data-folded', 'false')
    await expectActionsHeld(page, ['analysis-panel-fold', 'analysis-panel-show-on-part', 'analysis-panel-done'], 'the figures unfolded with the marker up')
    await page.getByTestId('analysis-panel-show-on-part').click()

    await tapWhereDoesItFloat(page)
    await foldInspector(page)
    await typeWeight(page, '0.001')
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stable')
    await expectActionsHeld(page, ['analysis-panel-show-on-part', 'analysis-panel-done'], 'a float result')

    await tapStressAnalysis(page)
    await foldInspector(page)
    await expectActionsHeld(page, ['analysis-panel-done'], 'the Stress analysis form')

    // Wing loads reads a wing, so one replaces the cube as the selection.
    await page.getByTestId('analysis-panel-done').click()
    await page.evaluate(async (params) => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useDocumentStore().append({ id: 'wing-1', op: 'primitive.sketch', name: 'Wing', params }, { origin: 'local' })
      useDocumentStore().append({ id: 'spar-1', op: 'primitive.cuboid', name: 'Spar', params: { size: [10, 10, 500], center: [30, 0, 250] } }, { origin: 'local' })
      useSelectionStore().select('wing-1')
    }, wingPanelParams())
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '3')
    await tapWingLoads(page)
    await foldInspector(page)
    await page.getByTestId('analysis-panel-wing-spar').selectOption('spar-1')
    await page.getByTestId('analysis-panel-wing-mass').fill('1')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Lift')).toBeVisible()
    await expectActionsHeld(page, ['analysis-panel-show-on-part', 'analysis-panel-done'], 'a Wing loads result')

    await tapLighten(page)
    await foldInspector(page)
    await expectActionsHeld(page, ['analysis-panel-done'], 'the Lighten form')

    // A short window: from tablet width up too short for the panel and the navigation controls both, so it keeps
    // 240 px; a phone's sheet is half of it.
    const full = page.viewportSize() ?? { width: 1440, height: 900 }
    await page.setViewportSize(full.width >= 1100 ? { width: 1280, height: 560 } : { width: full.width, height: 560 })
    await tapStrengthCheck(page)
    await foldInspector(page)
    const load = page.getByTestId('analysis-panel-strength-load')
    await load.fill('2')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Peak stress')).toBeVisible()
    await expect.poll(async () => Math.round((await panel.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(240)
    await expectActionsHeld(page, ['analysis-panel-show-on-part', 'analysis-panel-done'], 'a short window')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-held-short.png`) })
    await expectScrollsClearOfActions(page.getByTestId('analysis-panel-strength-check'), 'Check')
    await expectScrollsClearOfActions(page.getByTestId('analysis-panel-assumptions').locator('summary'), 'Assumptions')
    // The keyboard too: no control Tab lands on is left behind the held buttons.
    await panel.evaluate((el) => (el.scrollTop = 0))
    await load.focus()
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press('Tab')
      const hidden = await panel.evaluate((el) => {
        const focused = /** @type {HTMLElement} */ (document.activeElement)
        if (!el.contains(focused)) return null
        const box = focused.getBoundingClientRect()
        return focused.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 4)) ? null : (focused.dataset.testid ?? focused.tagName)
      })
      expect(hidden, `focus after ${step + 1} Tab is out of sight`).toBeNull()
    }
  })
})

test.describe('TODO/ui-210 — Analyse → Lighten, without the Assistant', () => {
  test('the bracket at 40 %: a preview, Apply lands one body and hides the original, one Undo restores it; Discard changes nothing', async ({ page }, info) => {
    // Two real optimisations, the second coarse. Measured 2026-12-24: about 200 s for the first on Firefox with
    // the machine to itself; the app itself stops one at 5 minutes.
    const RUN_MS = 420_000
    test.setTimeout(RUN_MS + 300_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)
    const before = await projectContents(page)
    const version = await documentVersion(page)

    await tapLighten(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toHaveAttribute('data-kind', 'lighten')
    await expect(page.getByTestId('analysis-panel-lighten-run')).toBeDisabled()
    await fillLighten(page)
    // `TODO/ui-214`: Prints on starts as it sits (−Z); this bracket prints on its back. A tap-sized target.
    await expect(page.getByTestId('analysis-panel-lighten-bed-minus-z')).toHaveAttribute('aria-checked', 'true')
    const onItsBack = page.getByTestId('analysis-panel-lighten-bed-minus-x')
    await onItsBack.click()
    await expect(onItsBack).toHaveAttribute('aria-checked', 'true')
    expect((await onItsBack.boundingBox())?.height).toBeGreaterThanOrEqual(43.5)
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-inputs.png`) })

    // Lighten: a progress bar with Stop, then the figures and the see-through shape. Nothing is written.
    await watchProgress(page)
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__sawProgress), { timeout: 30_000 }).toBe(true)
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: RUN_MS })
    // `TODO/FIND-core-156`: printed on its back, cuts along two axes are over the limit, so this is the mesh, and why.
    await expect(page.getByTestId('analysis-panel-lands')).toHaveAttribute('data-as', 'mesh')
    await expect(page.getByTestId('analysis-panel-lands')).toHaveText(/^A mesh, not editable: .+\.$/)
    await expect(number(page, 'Old mass')).toHaveText(/^[\d.]+ g$/)
    const oldMass = parseFloat((await number(page, 'Old mass').textContent()) ?? '')
    const newMass = parseFloat((await number(page, 'New mass').textContent()) ?? '')
    expect(newMass).toBeGreaterThan(oldMass * 0.25)
    expect(newMass).toBeLessThan(oldMass * 0.55)
    await expect(number(page, 'Peak stress')).toHaveText(/^[\d.]+ MPa$/)
    await expect(page.getByTestId('analysis-panel-margins')).toContainText('PLA')
    await expect(page.getByTestId('analysis-panel-assumptions')).toContainText('Printed with its −X face on the bed')
    await expect(page.getByTestId('analysis-panel-not-checked')).toBeAttached()
    expect(await previewTriangles(page)).toBeGreaterThan(50)
    expect(await documentVersion(page)).toBe(version)
    await noHorizontalScroll(page)
    // `TODO/ui-225`: Discard and Apply are held too. A 1440 x 900 window fits them anyway, so a shorter one.
    const full = page.viewportSize() ?? { width: 1440, height: 900 }
    await page.setViewportSize({ width: full.width, height: 560 })
    await expectActionsHeld(page, ['analysis-panel-discard', 'analysis-panel-apply'], 'a Lighten preview')
    await page.setViewportSize(full)
    await page.getByTestId('analysis-panel-apply').scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-preview.png`) })
    // On a phone the sheet covers the part: See the shape tucks the figures away, Apply and Discard staying.
    if ((page.viewportSize()?.width ?? 1000) <= 640) {
      await page.getByTestId('analysis-panel-fold').click()
      await expect(number(page, 'New mass')).toBeHidden()
      await expect(page.getByTestId('analysis-panel-apply')).toBeInViewport({ ratio: 1 })
      await expect(page.getByTestId('analysis-panel-discard')).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-shape.png`) })
    }

    // Apply: one more body, selected and named after the original, which is hidden.
    await page.getByTestId('analysis-panel-apply').click()
    await expect(panel).toBeHidden()
    await expect(page.getByTestId('lighten-toast')).toHaveText(/^Lightened: [\d.]+ g to [\d.]+ g\. Undo to put it back\./)
    expect(await bodiesNow(page)).toEqual([
      { name: 'Bracket', hidden: true, selected: false },
      { name: 'Bracket (lightened)', hidden: false, selected: true },
    ])
    expect(await previewTriangles(page)).toBe(0)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-applied.png`) })

    // In the object list: two rows, the original's eye off.
    await showInspector(page)
    const list = page.getByTestId('object-list')
    if (!(await list.isVisible())) await page.getByTestId('inspector-objects-header').click()
    await expect(list.locator('[data-testid^="objects-eye-"]')).toHaveCount(2)
    await expect(page.getByTestId('objects-eye-bracket-1')).toHaveAttribute('data-eye', 'hidden')
    await foldInspector(page)

    // One Undo, with the button a person uses.
    await page.getByTestId('undo-button').click()
    expect(await projectContents(page)).toBe(before)
    expect(await bodiesNow(page)).toEqual([{ name: 'Bracket', hidden: false, selected: true }])

    // A second run, then Discard: nothing in the project changes. Discard does not care how fine the mesh
    // is, so this run is a coarse one (the e2e build's hook); the first ran at the default.
    await page.evaluate(() => void (/** @type {any} */ (window).__e2eLightenCells = 1200))
    const again = await documentVersion(page)
    await tapLighten(page)
    await fillLighten(page)
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-discard')).toBeVisible({ timeout: RUN_MS })
    await page.getByTestId('analysis-panel-discard').click()
    await expect(page.getByTestId('analysis-panel-discard')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-lighten-force')).toHaveValue('222')
    expect(await previewTriangles(page)).toBe(0)
    expect(await documentVersion(page)).toBe(again)
    expect(await projectContents(page)).toBe(before)
    await page.getByTestId('analysis-panel-done').click()
    await expect(panel).toBeHidden()
  })
})

/** Every body's volume, mm³. @param {import('@playwright/test').Page} page */
const volumesNow = (page) =>
  page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    return useDocumentStore().bodies.map((/** @type {any} */ body) => body.volumeMm3)
  })

/**
 * Pick the first pocket's outline with Select, and drag one of its points a little towards its middle with the mouse.
 *
 * @param {import('@playwright/test').Page} page
 */
async function dragAPocketPoint(page) {
  await page.getByTestId('sketch-tool-select').click()
  const outline = page.getByTestId('sketch-profile-p1')
  await expect(outline).toBeVisible()
  const start = await outline.evaluate((node) => {
    const path = /** @type {SVGPathElement} */ (node)
    const at = path.getPointAtLength(0).matrixTransform(/** @type {DOMMatrix} */ (path.getScreenCTM()))
    return { x: at.x, y: at.y }
  })
  await page.mouse.click(start.x, start.y)
  await expect(outline).toHaveAttribute('data-selected', 'true')
  await expect(page.getByTestId('sketch-vertex-handles')).toBeAttached()
  const dot = await page.getByTestId('sketch-vertex-0').boundingBox()
  const whole = await outline.boundingBox()
  if (!dot || !whole) throw new Error('no outline to drag')
  const from = { x: dot.x + dot.width / 2, y: dot.y + dot.height / 2 }
  const middle = { x: whole.x + whole.width / 2, y: whole.y + whole.height / 2 }
  const away = Math.hypot(middle.x - from.x, middle.y - from.y)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + ((middle.x - from.x) * 14) / away, from.y + ((middle.y - from.y) * 14) / away, { steps: 8 })
  await page.mouse.up()
}

test.describe('TODO/FIND-ai-086 — Lighten lands pockets a person can edit', () => {
  test('a block: "Editable" comes first, Apply cuts the pockets, History opens their sketch, a dragged point changes the part, and two Undos bring the block back', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(RUN_MS + 180_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    // The optimiser, the fit and both stress checks are real, on coarser cells: what is tested is the way through.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      const { setAnalysisClientDependencies } = await load('/src/core/analysis/analysisClient.js')
      setAnalysisClientDependencies({ pocketOptions: { designCellMm: 1.25, iterations: 40, checkCells: 6000 } })
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    const before = await projectContents(page)

    // Held at the left, loaded down at the right, printed on its front: pockets go in from the front.
    await tapLighten(page)
    await fillLighten(page)
    await page.getByTestId('analysis-panel-lighten-bed-minus-y').click()
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-stage')).toHaveText(/pockets/, { timeout: RUN_MS })
    await noHorizontalScroll(page)
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: RUN_MS })
    const line = page.getByTestId('analysis-panel-lands')
    await expect(line).toHaveText(/^Editable: \d+ pockets? in one sketch$/)
    await expect(line).toHaveAttribute('data-as', 'features')
    const top = async (/** @type {import('@playwright/test').Locator} */ locator) => (await locator.boundingBox())?.y ?? NaN
    expect(await top(line)).toBeLessThan(await top(number(page, 'New mass')))
    expect(await previewTriangles(page)).toBeGreaterThan(50)
    expect(await projectContents(page)).toBe(before)
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-editable.png`) })

    await page.getByTestId('analysis-panel-apply').click()
    await expect(page.getByTestId('analysis-panel')).toBeHidden()
    expect(await bodiesNow(page)).toEqual([{ name: 'Block (lightened)', hidden: false, selected: true }])
    const [lightened] = await volumesNow(page)
    expect(lightened).toBeLessThan(60 * 20 * 30 * 0.45)

    // History, the sketch named Pockets, Edit: its outlines, on the block's front.
    await page.getByTestId('timeline-toggle').click()
    await page.getByTestId('timeline-rows').getByText('Pockets', { exact: false }).first().click()
    await page.getByTestId('timeline-edit').click()
    const view = page.getByTestId('viewport')
    await expect(view).toHaveAttribute('data-sketch-mode', 'true')
    await expect(page.getByTestId('timeline-panel')).toBeHidden()
    await dragAPocketPoint(page)
    await expect(view).toHaveAttribute('data-sketch-preview', 'ok')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-pockets-sketch.png`) })
    await page.getByTestId('sketch-done').click()
    await expect(view).toHaveAttribute('data-sketch-mode', 'false')
    await expect.poll(async () => Math.abs((await volumesNow(page))[0] - lightened)).toBeGreaterThan(1)
    expect(await bodiesNow(page)).toEqual([{ name: 'Block (lightened)', hidden: false, selected: true }])

    // One Undo for the drag, one for the pockets.
    await page.getByTestId('undo-button').click()
    await expect.poll(async () => (await volumesNow(page))[0]).toBeCloseTo(lightened, 3)
    await page.getByTestId('undo-button').click()
    expect(await projectContents(page)).toBe(before)
    expect(await bodiesNow(page)).toEqual([{ name: 'Block', hidden: false, selected: true }])
  })
})

test.describe('TODO/FIND-core-156 — Lighten cuts a bracket along two axes', () => {
  test('the bracket as it sits: "in two sketches", Apply lands both in its place, and one Undo takes both back', async ({ page }, info) => {
    const RUN_MS = 420_000
    test.setTimeout(RUN_MS + 120_000)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)
    // Every stage is real. Only the two checks are on coarser cells.
    await page.evaluate(async () => {
      const { setAnalysisClientDependencies } = await /** @type {any} */ (window).__e2eImport('/src/core/analysis/analysisClient.js')
      setAnalysisClientDependencies({ pocketOptions: { checkCells: 20_000 } })
    })
    const before = await projectContents(page)

    await tapLighten(page)
    await fillLighten(page)
    await expect(page.getByTestId('analysis-panel-lighten-bed-minus-z')).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-stage')).toHaveText('Laying out pockets along y and z', { timeout: RUN_MS })
    await expect(page.getByTestId('analysis-panel-use-mesh')).toBeVisible()
    await noHorizontalScroll(page)
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: RUN_MS })
    const line = page.getByTestId('analysis-panel-lands')
    await expect(line).toHaveText(/^Editable: \d+ pockets in two sketches$/)
    await expect(line).toHaveAttribute('data-as', 'features')
    expect(await projectContents(page)).toBe(before)
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-two-axes.png`) })

    await page.getByTestId('analysis-panel-apply').click()
    await expect(page.getByTestId('analysis-panel')).toBeHidden()
    expect(await bodiesNow(page)).toEqual([{ name: 'Bracket (lightened)', hidden: false, selected: true }])
    await page.getByTestId('timeline-toggle').click()
    const rows = page.getByTestId('timeline-rows')
    await expect(rows.getByText('Pockets along Y', { exact: false }).first()).toBeVisible()
    await expect(rows.getByText('Pockets along Z', { exact: false }).first()).toBeVisible()
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-two-axes-history.png`) })
    await page.getByTestId('timeline-toggle').click()

    await page.getByTestId('undo-button').click()
    expect(await projectContents(page)).toBe(before)
    expect(await bodiesNow(page)).toEqual([{ name: 'Bracket', hidden: false, selected: true }])
  })
})

test.describe('TODO/FIND-ui-216 — Use the mesh now, while Lighten looks for pockets', () => {
  test('the block: pressed in the pocket stage it gives the mesh and why, Apply and Undo; Stop still throws both away; the next run finds its pockets', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(3 * RUN_MS)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    // Coarse cells for the mesh, so it is soon ready. The search for pockets is left as a person has it: long.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    const before = await projectContents(page)
    const version = await documentVersion(page)
    const useMesh = page.getByTestId('analysis-panel-use-mesh')
    const stop = page.getByTestId('analysis-panel-stop')
    const toThePocketStage = async () => {
      await page.getByTestId('analysis-panel-lighten-run').click()
      await expect(stop).toBeVisible()
      await expect(useMesh).toBeVisible({ timeout: RUN_MS })
      await expect(page.getByTestId('analysis-panel-stage')).toHaveText(/pockets/)
    }

    await tapLighten(page)
    await fillLighten(page)
    await toThePocketStage()
    // It is on screen as it arrives, with nothing scrolled for it: a phone's sheet is shorter than the form above it.
    await expect(useMesh).toBeInViewport({ ratio: 1 })
    await expect(stop).toBeInViewport({ ratio: 1 })
    expect(
      await useMesh.evaluate((element) => {
        const at = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(at.left + at.width / 2, at.bottom - 4))
      }),
    ).toBe(true)
    // Beside Stop, or wrapped under it, at tap size and inside the panel's row.
    const box = await useMesh.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(43.5)
    expect((await stop.boundingBox())?.height).toBeGreaterThanOrEqual(43.5)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0)
    await noHorizontalScroll(page)
    // `TODO/ui-215`: a taller progress row, and the phone's navigation toggle still sits above the panel.
    if ((page.viewportSize()?.width ?? 1000) <= 640) await expectNavOpens(page, 'Lighten looking for pockets')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-use-mesh.png`) })

    await useMesh.click()
    // The search ends at once: the mesh and why, well inside the time the search had left.
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: 30_000 })
    await expect(useMesh).toHaveCount(0)
    const line = page.getByTestId('analysis-panel-lands')
    await expect(line).toHaveAttribute('data-as', 'mesh')
    await expect(line).toHaveText('A mesh, not editable: you chose not to wait for pockets.')
    // `TODO/FIND-core-175`: its stress is the finer cells', worked out before the button came, so nothing says it reads low.
    await expect(number(page, 'Peak stress')).toHaveText(/^[\d.]+ MPa$/)
    await expect(page.getByTestId('analysis-panel-note')).toHaveCount(0)
    await expect(number(page, 'New mass')).toHaveText(/^[\d.]+ g$/)
    await expect(page.getByTestId('analysis-panel-discard')).toBeVisible()
    expect(await previewTriangles(page)).toBeGreaterThan(50)
    expect(await documentVersion(page)).toBe(version)
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-use-mesh-preview.png`) })

    await page.getByTestId('analysis-panel-apply').click()
    await expect(page.getByTestId('analysis-panel')).toBeHidden()
    expect(await bodiesNow(page)).toEqual([
      { name: 'Block', hidden: true, selected: false },
      { name: 'Block (lightened)', hidden: false, selected: true },
    ])
    await page.getByTestId('undo-button').click()
    expect(await projectContents(page)).toBe(before)
    expect(await bodiesNow(page)).toEqual([{ name: 'Block', hidden: false, selected: true }])

    // Stop, in the same stage, keeps nothing.
    const again = await documentVersion(page)
    await tapLighten(page)
    await fillLighten(page)
    await toThePocketStage()
    await stop.click()
    await expect(page.getByTestId('analysis-panel-stopped')).toBeVisible()
    await expect(useMesh).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-apply')).toHaveCount(0)
    expect(await documentVersion(page)).toBe(again)

    // Both ended searches left the worker free: the next run goes through to its pockets.
    await page.evaluate(async () => {
      const { setAnalysisClientDependencies } = await /** @type {any} */ (window).__e2eImport('/src/core/analysis/analysisClient.js')
      setAnalysisClientDependencies({ pocketOptions: { designCellMm: 1.25, iterations: 40, checkCells: 6000 } })
    })
    await page.getByTestId('analysis-panel-lighten-bed-minus-y').click()
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: RUN_MS })
    await expect(line).toHaveAttribute('data-as', 'features')
    await page.getByTestId('analysis-panel-done').or(page.getByTestId('analysis-panel-discard')).first().click()
  })
})

test.describe('TODO/FIND-core-197 — Lighten says when the faces that stay need support', () => {
  test('the bracket printed on +X has the sentence in the note with Apply ready; on −Z there is no note', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(3 * RUN_MS)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addBracket(page)
    // Coarse cells, and the mesh taken without waiting for pockets: the note is the mesh's.
    await page.evaluate(() => void (/** @type {any} */ (window).__e2eLightenCells = 1200))
    const note = page.getByTestId('analysis-panel-note')
    const apply = page.getByTestId('analysis-panel-apply')
    const takeTheMesh = async (/** @type {string} */ bed) => {
      await page.getByTestId(`analysis-panel-lighten-bed-${bed}`).click()
      await page.getByTestId('analysis-panel-lighten-run').click()
      await page.getByTestId('analysis-panel-use-mesh').click({ timeout: RUN_MS })
      await expect(apply).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('analysis-panel-lands')).toHaveAttribute('data-as', 'mesh')
    }

    await tapLighten(page)
    await fillLighten(page)
    await takeTheMesh('plus-x')
    await expect(note).toHaveText(
      /^Printed on its \+X face, the part needs support: about [\d,]+ mm² under its held, loaded and kept faces has nothing to print on\. The part as it is would need support that way up too\./,
    )
    await expect(apply).toBeEnabled()
    await note.scrollIntoViewIfNeeded()
    await expect(note).toBeInViewport({ ratio: 1 })
    await expect(apply).toBeInViewport({ ratio: 1 })
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-support.png`) })

    await page.getByTestId('analysis-panel-discard').click()
    await takeTheMesh('minus-z')
    await expect(note).toHaveCount(0)
  })
})

test.describe('TODO/FIND-core-198 — Lighten says when more is kept than prints that way up', () => {
  test('the shelf at 80 %: on +X the note says how much hangs, what prints and which beds; on −Y there is no note', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(3 * RUN_MS)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    // Coarse cells, and the mesh taken without waiting for pockets: the note is the mesh's. Not the 1,200 of the tests
    // above: on those only the held face of this part hangs, and nothing is kept over the share that prints.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      Object.assign(window, { __e2eLightenCells: 2500 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      const document = useDocumentStore()
      const origin = { origin: 'local' }
      document.append({ id: 'wall-1', op: 'primitive.cuboid', name: 'Wall', params: { size: [6, 40, 50], center: [-20, 0, 25] } }, origin)
      document.append({ id: 'shelf-1', op: 'primitive.cuboid', name: 'Shelf', params: { size: [40, 40, 6], center: [3, 0, 25] } }, origin)
      document.append({ id: 'bracket-1', op: 'boolean.union', name: 'Bracket', target: 'wall-1', operands: ['shelf-1'], consumes: ['wall-1', 'shelf-1'] }, origin)
      useSelectionStore().select('bracket-1')
    })
    const note = page.getByTestId('analysis-panel-note')
    const apply = page.getByTestId('analysis-panel-apply')
    const takeTheMesh = async (/** @type {string} */ bed) => {
      await page.getByTestId(`analysis-panel-lighten-bed-${bed}`).click()
      await page.getByTestId('analysis-panel-lighten-run').click()
      await page.getByTestId('analysis-panel-use-mesh').click({ timeout: RUN_MS })
      await expect(apply).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('analysis-panel-lands')).toHaveAttribute('data-as', 'mesh')
    }

    await tapLighten(page)
    await fillLighten(page)
    const force = page.getByTestId('analysis-panel-lighten-force')
    await force.fill('60')
    await force.blur()
    await page.getByTestId('analysis-panel-lighten-keep').fill('80')
    await expect(page.getByTestId('analysis-panel-lighten-keep-percent')).toHaveValue('80')
    await takeTheMesh('plus-x')
    // One sentence group: how much, the share that prints on these cells, and the two beds that take all of it.
    await expect(note).toHaveText(
      /^Printed on its \+X face, the part needs support: about [\d,]+ mm² has nothing to print on(, [^.]+ of it under its held, loaded and kept faces)?\. Up to about \d\d % can be kept that way up with no support, except under (its held, loaded and kept|those) faces\. With its −Y or \+Y face on the bed, 80 % can be kept with no support\.$/,
    )
    await expect(apply).toBeEnabled()
    await note.scrollIntoViewIfNeeded()
    await expect(note).toBeInViewport({ ratio: 1 })
    await expect(apply).toBeInViewport({ ratio: 1 })
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-over-share.png`) })

    await page.getByTestId('analysis-panel-discard').click()
    await takeTheMesh('minus-y')
    // No other note is expected of this part on these cells.
    await expect(note).toHaveCount(0)
  })
})

/** @param {import('@playwright/test').Page} page */
async function tapWingLoads(page) {
  await showInspector(page)
  const button = page.getByTestId('inspector-analyse-wing')
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

/**
 * Scenario 17's wing panel (the sketch the recorded turn builds, `e2e/fixtures/ai/airfoil-wing.json`) and a
 * 10 mm square spar 500 mm along its span, with the wing selected.
 *
 * @param {import('@playwright/test').Page} page
 */
async function addWingAndSpar(page) {
  await page.evaluate(async (params) => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const documentStore = useDocumentStore()
    const local = { origin: 'local' }
    documentStore.append({ id: 'wing-1', op: 'primitive.sketch', name: 'Wing', params }, local)
    documentStore.append({ id: 'spar-1', op: 'primitive.cuboid', name: 'Spar', params: { size: [10, 10, 500], center: [30, 0, 250] } }, local)
    useSelectionStore().select('wing-1')
  }, wingPanelParams())
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
}

test.describe('TODO/ui-211 — Analyse → Wing loads, without the Assistant', () => {
  test('scenario 17’s wing panel at 1 kg and 4 g lifts 39.2 N; a spar adds its stress and the g it fails at', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addWingAndSpar(page)
    const before = await documentVersion(page)

    // Inputs first: no mass, so Check is off and nothing has run.
    await tapWingLoads(page)
    const panel = page.getByTestId('analysis-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('data-kind', 'wing')
    const mass = page.getByTestId('analysis-panel-wing-mass')
    await expect(mass).toBeFocused()
    await expect(mass).toHaveValue('')
    await expect(page.getByTestId('analysis-panel-wing-factor')).toHaveValue('4')
    await expect(page.getByTestId('analysis-panel-wing-span')).toHaveAttribute('placeholder', '400')
    await expect(page.getByTestId('analysis-panel-wing-spar').locator('option')).toHaveText(['None', 'Spar'])
    await expect(page.getByTestId('analysis-panel-wing-material-pla')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-wing-check')).toBeDisabled()

    // 1 kg at 4 g: Enter in the mass runs it.
    await mass.fill('1')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Lift')).toBeVisible()
    expect(parseFloat((await number(page, 'Lift').textContent()) ?? '')).toBeCloseTo(39.2, 1)
    expect(parseFloat((await number(page, 'Lift per half').textContent()) ?? '')).toBeCloseTo(19.6, 1)
    await expect(number(page, 'Root moment')).toHaveText(/^[\d.]+ N·m$/)
    await expect(number(page, 'Stall speed (estimate)')).toHaveText(/^[\d.]+ m\/s$/)
    await expect(number(page, 'Peak stress')).toHaveCount(0)
    await expect(page.getByTestId('analysis-panel-assumptions')).toBeAttached()
    await expect(page.getByTestId('analysis-panel-not-checked')).toBeAttached()

    // Show on part marks the wing's root; choosing a spar greys the answer until Check.
    await page.getByTestId('analysis-panel-show-on-part').scrollIntoViewIfNeeded()
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker-label')).toHaveText('Wing root')
    // `TODO/ui-213`: the panel folds to its title row and buttons at every width, and See the figures unfolds it.
    await expectMarkerClearOfPanel(page)
    await expect(panel).toHaveAttribute('data-folded', 'true')
    await expect(page.getByTestId('analysis-panel-show-on-part')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-wing-folded.png`) })
    await page.getByTestId('analysis-panel-fold').click()
    await expect(panel).toHaveAttribute('data-folded', 'false')
    await page.getByTestId('analysis-panel-wing-spar').selectOption('spar-1')
    await expect(page.getByTestId('analysis-panel-strength-result')).toHaveAttribute('data-stale', 'true')
    await expect(page.getByTestId('analysis-panel-wing-material-pla')).toHaveAttribute('aria-checked', 'true')
    const span = page.getByTestId('analysis-panel-wing-span')
    await span.fill('1000')
    await span.blur()
    await page.getByTestId('analysis-panel-wing-check').click()
    await expect(page.getByTestId('analysis-panel-strength-result')).toHaveAttribute('data-stale', 'false')
    await expect(number(page, 'Peak stress')).toHaveText(/^[\d.]+ MPa$/)
    await expect(number(page, 'Fails at, PLA')).toHaveText(/^[\d.]+ g \(/)
    await expect(number(page, 'Fails at, PETG')).toHaveText(/^[\d.]+ g \(/)
    await expect(page.getByTestId('analysis-panel-margins')).toContainText('PLA')
    await expect(page.getByTestId('analysis-panel-note')).toContainText('PLA softens')
    await page.getByTestId('analysis-panel-show-on-part').scrollIntoViewIfNeeded()
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker-label')).toHaveText(/MPa$/)
    await expect(page.getByTestId('analysis-panel-show-on-part')).toHaveText('Hide marker')
    // The same with the marker on the chosen spar, the case that hid the ring at 820 x 1180.
    await expectMarkerClearOfPanel(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-wing-spar-marker.png`) })
    await page.getByTestId('analysis-panel-fold').click()

    // Layout: inside the view, no sideways scroll, tap-sized controls.
    await noHorizontalScroll(page)
    const panelBox = /** @type {any} */ (await panel.boundingBox())
    const view = /** @type {any} */ (await page.getByTestId('viewport').boundingBox())
    expect(panelBox.x).toBeGreaterThanOrEqual(view.x - 1)
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(view.x + view.width + 1)
    for (const id of ['analysis-panel-wing-spar', 'analysis-panel-wing-mass', 'analysis-panel-wing-check', 'analysis-panel-done']) {
      const box = /** @type {any} */ (await page.getByTestId(id).boundingBox())
      expect(box.height).toBeGreaterThanOrEqual(43.5)
    }
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-wing-panel.png`) })
    await panel.evaluate((element) => void (element.scrollTop = 0))
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-wing-inputs.png`) })

    // Nothing in the project changed.
    expect(await documentVersion(page)).toBe(before)
    await page.getByTestId('analysis-panel-done').click()
    await expect(panel).toBeHidden()
  })
})

/**
 * `TODO/ui-215`: the navigation toggle is the topmost thing at its own centre, a tap on it opens the popup inside
 * the window, and neither it nor the popup covers a marker on the part. Leaves the popup closed.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} state What the panel is doing, for the failure message.
 */
async function expectNavOpens(page, state) {
  const toggle = page.getByTestId('nav-expand-toggle')
  await expect
    .poll(
      () =>
        toggle.evaluate((element) => {
          const box = element.getBoundingClientRect()
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          return element.contains(hit) ? 'the toggle' : (hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? 'something else')
        }),
      { message: `${state}: what is on top at the navigation toggle` },
    )
    .toBe('the toggle')
  await toggle.click()
  const popup = page.getByTestId('nav-popup')
  await expect(popup).toBeVisible()
  await expect(page.getByTestId('nav-zoom-in')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('nav-mode-orbit')).toBeInViewport({ ratio: 1 })
  const boxes = await page.evaluate(() => {
    const rect = (/** @type {string} */ id) => {
      const element = document.querySelector(`[data-testid="${id}"]`)
      if (element === null) return null
      const { left, top, right, bottom } = element.getBoundingClientRect()
      return { left, top, right, bottom }
    }
    return { toggle: rect('nav-expand-toggle'), popup: rect('nav-popup'), ring: rect('viewport-analysis-marker'), label: rect('viewport-analysis-marker-label') }
  })
  for (const chrome of /** @type {const} */ (['toggle', 'popup'])) {
    for (const marked of /** @type {const} */ (['ring', 'label'])) {
      const a = boxes[chrome]
      const b = boxes[marked]
      if (a === null || b === null || b.right === b.left) continue
      const overlaps = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
      expect(overlaps, `${state}: the navigation ${chrome} ${JSON.stringify(a)} covers the marker's ${marked} ${JSON.stringify(b)}`).toBe(false)
    }
  }
  await toggle.click()
  await expect(popup).toBeHidden()
}

test.describe('TODO/ui-215 — on a phone the navigation toggle sits above the panel', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 640, 'the panel is a bottom sheet on a phone only')

  test('a short panel and the tallest one, folded and unfolded', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
    await closeLibrary(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    const panel = page.getByTestId('analysis-panel')

    await tapWillItTip(page)
    await expect(page.getByTestId('analysis-panel-verdict')).toBeVisible()
    await expectNavOpens(page, 'Will it tip?')

    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(panel).toHaveAttribute('data-folded', 'true')
    await expectMarkerClearOfPanel(page)
    await expectNavOpens(page, 'Will it tip?, folded')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-folded.png`) })
    await page.getByTestId('analysis-panel-fold').click()
    await expect(panel).toHaveAttribute('data-folded', 'false')
    await expectNavOpens(page, 'Will it tip?, unfolded with its marker')
    await page.getByTestId('analysis-panel-done').click()
    await expect(panel).toBeHidden()

    // The tallest: the Lighten form fills the sheet to its limit.
    await tapLighten(page)
    await expect(panel).toHaveAttribute('data-kind', 'lighten')
    expect((await panel.boundingBox())?.height).toBeGreaterThan((page.viewportSize()?.height ?? 0) * 0.45)
    await expectNavOpens(page, 'the Lighten form')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-tall.png`) })
    // The panel steps aside for History's sheet (`TODO/ui-222`), and the chrome sits above that sheet.
    await page.getByTestId('timeline-toggle').click()
    await expectNavOpens(page, 'the Lighten form with History open')
    await page.getByTestId('timeline-toggle').click()
    await page.getByTestId('nav-expand-toggle').click()
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-tall-popup.png`) })
  })

  test('Wing loads, the panel the finding was measured with', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addWingAndSpar(page)
    await tapWingLoads(page)
    const panel = page.getByTestId('analysis-panel')
    const mass = page.getByTestId('analysis-panel-wing-mass')
    await mass.fill('1')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Lift')).toBeVisible()
    await expectNavOpens(page, 'Wing loads')
    await page.getByTestId('analysis-panel-show-on-part').scrollIntoViewIfNeeded()
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(panel).toHaveAttribute('data-folded', 'true')
    await expectMarkerClearOfPanel(page)
    await expectNavOpens(page, 'Wing loads, folded')
    await page.getByTestId('nav-expand-toggle').click()
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-nav-wing-folded-popup.png`) })
  })
})

/** Open History from the header and wait for its list. @param {import('@playwright/test').Page} page */
async function openHistory(page) {
  await page.getByTestId('timeline-toggle').click()
  await expect(page.getByTestId('timeline-panel')).toBeVisible()
}

/**
 * `TODO/ui-222`: History's first row is what a finger would hit, not only "visible": a sheet drawn over
 * it leaves `toBeVisible` passing.
 *
 * @param {import('@playwright/test').Page} page
 */
async function expectHistoryOnTop(page) {
  const row = page.getByTestId('timeline-row-1')
  await expect
    .poll(() =>
      row.evaluate((element) => {
        element.scrollIntoView({ block: 'nearest' })
        const box = element.getBoundingClientRect()
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return element.contains(hit) ? 'the row' : (hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? 'something else')
      }),
    )
    .toBe('the row')
}

/** A cube on the bed, selected. @param {import('@playwright/test').Page} page */
async function addCube(page) {
  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.cuboid', fx: 0.5, fy: 0.4 })
  await closeLibrary(page)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
}

/** @param {import('@playwright/test').Page} page */
const panelStatus = (page) =>
  page.evaluate(async () => {
    const { useAnalysisPanelStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/analysisPanel.js')
    return useAnalysisPanelStore().status
  })

test.describe('TODO/ui-222 — on a phone the panel steps aside for the History sheet', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 640, 'History is a dock from tablet width up')

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  })

  test('History opens over Will it tip?; closing it by either button brings the panel back', async ({ page }, info) => {
    await addCube(page)
    const panel = page.getByTestId('analysis-panel')
    await tapWillItTip(page)
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')

    await openHistory(page)
    await expectHistoryOnTop(page)
    await expect(panel).toBeHidden()
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-history-over-panel.png`) })
    // Escape belongs to nothing while the panel is away: its session is not ended unseen.
    await page.keyboard.press('Escape')
    await page.getByTestId('timeline-close').click()
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')

    await openHistory(page)
    await expectHistoryOnTop(page)
    // The newest row is where the project already is: selecting it previews nothing and ends nothing.
    await page.getByTestId('timeline-row-1').click()
    await page.getByTestId('timeline-toggle').click()
    await expect(panel).toBeVisible()
    await expectNavOpens(page, 'Will it tip? after History')
  })

  test('typed values and a finished result are there on return', async ({ page }) => {
    await addCube(page)
    await tapStrengthCheck(page)
    const load = page.getByTestId('analysis-panel-strength-load')
    await load.fill('2')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Load')).toHaveText('19.6 N')
    const stress = await number(page, 'Peak stress').textContent()

    await openHistory(page)
    await expectHistoryOnTop(page)
    await page.getByTestId('timeline-close').click()
    await expect(load).toHaveValue('2')
    await expect(number(page, 'Load')).toHaveText('19.6 N')
    await expect(number(page, 'Peak stress')).toHaveText(stress ?? '')
  })

  test('a long run keeps going behind History and its result is there on return', async ({ page }) => {
    test.setTimeout(300_000)
    await addBracket(page)
    await tapStressAnalysis(page)
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    await typeForce(page, '222')
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(page.getByTestId('analysis-panel-stop')).toBeVisible()

    await openHistory(page)
    await expectHistoryOnTop(page)
    expect(await panelStatus(page)).toBe('running')
    await expect.poll(() => panelStatus(page), { timeout: 180_000 }).toBe('done')
    await expectHistoryOnTop(page)
    await page.getByTestId('timeline-close').click()
    await expect(number(page, 'Peak stress')).toHaveText(/^[\d.]+ MPa$/)
  })

  test('the Inspector’s sheet, then History; History, then the Inspector and an analysis', async ({ page }) => {
    await addCube(page)
    const panel = page.getByTestId('analysis-panel')
    const inspector = page.getByTestId('inspector')
    await tapWillItTip(page)
    await expect(panel).toBeVisible()
    await showInspector(page)
    await expect(panel).toBeHidden()
    await openHistory(page)
    await expectHistoryOnTop(page)
    await expect(panel).toBeHidden()
    // Closing History gives the panel back: the Inspector does not open over it again.
    await page.getByTestId('timeline-close').click()
    await expect(panel).toBeVisible()
    await expect(inspector).not.toHaveAttribute('data-open', 'true')
    // The same when it is the Library that hands the slot back.
    await openLibrary(page)
    await closeLibrary(page)
    await expect(panel).toBeVisible()
    await expect(inspector).not.toHaveAttribute('data-open', 'true')
    await page.getByTestId('analysis-panel-done').click()

    // The Inspector's tab takes the slot back from History, so a panel opened next is seen.
    await openHistory(page)
    await tapWillItTip(page)
    await expect(page.getByTestId('timeline-panel')).toBeHidden()
    await expect(panel).toBeVisible()
  })

  test('turned to tablet width with both open, the panel shows beside History’s dock; back again, History is on top', async ({ page }) => {
    await addCube(page)
    const panel = page.getByTestId('analysis-panel')
    await tapWillItTip(page)
    await expect(panel).toBeVisible()
    const phone = /** @type {{ width: number, height: number }} */ (page.viewportSize())
    await openHistory(page)
    await expect(panel).toBeHidden()

    await page.setViewportSize({ width: 820, height: 1180 })
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')
    await expectHistoryOnTop(page)

    await page.setViewportSize(phone)
    await expect(panel).toBeHidden()
    await expectHistoryOnTop(page)
  })
})

const CHAT_KEY = 'sk-ant-api03-E2EPANELSENTINEL-0123456789-abcdefghij'
const CHAT_CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' }

/**
 * The Messages API stubbed through routing (never a live model or a real key), as `ai-chat.e2e.js` does it:
 * key tests succeed, and each message request takes the next of `steps`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Array<{ text?: string, call?: { name: string, input: object } }>} steps
 */
async function stubAssistant(page, steps) {
  await page.route('https://api.anthropic.com/**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CHAT_CORS })
    if (request.url().endsWith('/count_tokens')) {
      return route.fulfill({ status: 200, headers: { ...CHAT_CORS, 'content-type': 'application/json' }, body: '{"input_tokens":8}' })
    }
    const step = steps.shift()
    if (step === undefined) return route.fulfill({ status: 500, headers: CHAT_CORS, body: '{}' })
    /** @type {Array<Record<string, any>>} */
    const events = [{ type: 'message_start', message: { model: 'claude-opus-5-5', usage: { input_tokens: 1200, output_tokens: 1 } } }]
    const block = step.call
      ? { start: { type: 'tool_use', id: `toolu_panel_${steps.length}`, name: step.call.name, input: {} }, delta: { type: 'input_json_delta', partial_json: JSON.stringify(step.call.input) } }
      : { start: { type: 'text', text: '' }, delta: { type: 'text_delta', text: step.text ?? '' } }
    events.push(
      { type: 'content_block_start', index: 0, content_block: block.start },
      { type: 'content_block_delta', index: 0, delta: block.delta },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: step.call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 40 } },
      { type: 'message_stop' },
    )
    const body = events.map((data) => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`).join('')
    return route.fulfill({ status: 200, headers: { ...CHAT_CORS, 'content-type': 'text/event-stream' }, body })
  })
}

/** Store a key through the real key sheet, then close the chat again. @param {import('@playwright/test').Page} page */
async function connectAssistant(page) {
  await clickAssistant(page)
  await page.getByTestId('ai-key-input').fill(CHAT_KEY)
  await page.getByTestId('ai-key-save').click()
  await expect(page.getByTestId('ai-key-status-text')).toContainText('Connected')
  await page.getByTestId('ai-key-done').click()
  await closeAssistant(page)
}

/** @param {import('@playwright/test').Page} page */
async function openAssistant(page) {
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
async function closeAssistant(page) {
  await page.getByTestId('assistant-close').click()
  await expect(page.getByTestId('assistant-panel')).toBeHidden()
}

/**
 * `TODO/ui-226`: what a finger would hit above the Assistant's sheet, on a grid. None of it may be the
 * Analyse panel's.
 *
 * @param {import('@playwright/test').Page} page
 */
async function expectNoPanelAboveSheet(page) {
  await expect
    .poll(() =>
      page.getByTestId('assistant-panel').evaluate((sheet) => {
        const top = sheet.getBoundingClientRect().top
        const hits = []
        for (let y = 2; y < top - 1; y += 4) {
          for (let x = 8; x < window.innerWidth; x += 24) {
            if (document.elementFromPoint(x, y)?.closest('[data-testid="analysis-panel"]')) hits.push(y)
          }
        }
        return hits.length === 0 ? 'none' : `${hits.length} points, from y ${Math.min(...hits)} to ${Math.max(...hits)}, sheet top ${Math.round(top)}`
      }),
    )
    .toBe('none')
}

test.describe('TODO/ui-226 — on a phone the panel steps aside for the Assistant’s sheet', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 640, 'phone only: wider, the panel is not along the foot')

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  })

  test('nothing of Lighten shows above the sheet at Half, Fold or Tall; closing brings it back as typed', async ({ page }, info) => {
    await stubAssistant(page, [])
    await connectAssistant(page)
    await addBracket(page)
    await tapLighten(page)
    await fillLighten(page)
    const panel = page.getByTestId('analysis-panel')

    await openAssistant(page)
    for (const height of ['half', 'peek', 'full']) {
      await page.getByTestId(`ai-sheet-${height}`).click()
      await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-sheet', height)
      await expectNoPanelAboveSheet(page)
      await expect(panel).toBeHidden()
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-assistant-${height}.png`) })
    }
    await closeAssistant(page)
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('analysis-panel-lighten-keep-percent')).toHaveValue('40')
    await expect(page.getByTestId('analysis-panel-lighten-force')).toHaveValue('222')
    await expectNavOpens(page, 'the Lighten form after the Assistant')
  })

  test('a Lighten run started first carries on behind the sheet and its shape is there on return', async ({ page }) => {
    const RUN_MS = 300_000
    test.setTimeout(RUN_MS + 180_000)
    await stubAssistant(page, [])
    await connectAssistant(page)
    // A block on coarse cells (`FIND-ai-086`'s): the run is real, and short.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      const { setAnalysisClientDependencies } = await load('/src/core/analysis/analysisClient.js')
      setAnalysisClientDependencies({ pocketOptions: { designCellMm: 1.25, iterations: 40, checkCells: 6000 } })
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    await tapLighten(page)
    await fillLighten(page)
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-stop')).toBeVisible()

    await openAssistant(page)
    await expectNoPanelAboveSheet(page)
    await expect.poll(() => panelStatus(page), { timeout: RUN_MS }).toBe('done')
    await expectNoPanelAboveSheet(page)
    await closeAssistant(page)
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible()
    await expect.poll(() => previewTriangles(page)).toBeGreaterThan(0)
  })

  test('an AI turn resizes the body behind the sheet: the panel comes back with the new figures, not the Inspector', async ({ page }) => {
    /** @type {Array<{ text?: string, call?: { name: string, input: object } }>} */
    const steps = []
    await stubAssistant(page, steps)
    await connectAssistant(page)
    await addCube(page)
    await tapWillItTip(page)
    await expect(number(page, 'Tip angle')).toHaveText('45°')
    const id = await page.evaluate(async () => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      return useDocumentStore().bodies[0].id
    })
    steps.push({ call: { name: 'set_params', input: { id, params: [{ name: 'size', value: [60, 60, 200] }] } } }, { text: 'Resized.' })

    await openAssistant(page)
    await page.getByTestId('ai-input').fill('make it 60 by 60 by 200')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
    await expect(page.getByTestId('ai-assistant-message').last()).toHaveText('Resized.')
    await expectNoPanelAboveSheet(page)
    await closeAssistant(page)
    await expect(page.getByTestId('analysis-panel')).toBeVisible()
    await expect(number(page, 'Tip angle')).toHaveText('16.7°')
    await expect(page.getByTestId('inspector')).not.toHaveAttribute('data-open', 'true')
  })

  test('History, then the Assistant over it: closing the Assistant gives the panel back', async ({ page }) => {
    await stubAssistant(page, [])
    await connectAssistant(page)
    await addCube(page)
    await tapWillItTip(page)
    await openHistory(page)
    await openAssistant(page)
    await expectNoPanelAboveSheet(page)
    await closeAssistant(page)
    await expect(page.getByTestId('analysis-panel')).toBeVisible()
    await expect(page.getByTestId('timeline-panel')).toBeHidden()
    await expect(page.getByTestId('inspector')).not.toHaveAttribute('data-open', 'true')
  })

  test('turned to tablet width with the Assistant open, the panel shows again; back, it steps aside', async ({ page }) => {
    await stubAssistant(page, [])
    await connectAssistant(page)
    await addCube(page)
    const panel = page.getByTestId('analysis-panel')
    await tapWillItTip(page)
    const phone = /** @type {{ width: number, height: number }} */ (page.viewportSize())
    await openAssistant(page)
    await expect(panel).toBeHidden()

    await page.setViewportSize({ width: 820, height: 1180 })
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('assistant-panel')).toBeVisible()

    await page.setViewportSize(phone)
    await expect(panel).toBeHidden()
    await expectNoPanelAboveSheet(page)
    await closeAssistant(page)
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')
  })
})

/**
 * `TODO/ui-232`: `target` is whole and on top inside the panel, above the held buttons, read where it is.
 * Nothing here scrolls, unlike a Playwright click or `scrollIntoViewIfNeeded`.
 *
 * @param {import('@playwright/test').Locator} target
 * @param {string} state
 */
async function expectInPanelView(target, state) {
  await expect
    .poll(
      () =>
        target.evaluate((el) => {
          const panel = /** @type {Element} */ (el.closest('[data-testid="analysis-panel"]'))
          const box = el.getBoundingClientRect()
          const frame = panel.getBoundingClientRect()
          const held = /** @type {Element} */ (panel.querySelector('.analysis-panel__actions')).getBoundingClientRect()
          const x = box.left + box.width / 2
          const onTop = [box.top + 2, box.bottom - 2].every((y) => el.contains(document.elementFromPoint(x, y)))
          return box.top >= frame.top && box.bottom <= held.top + 1 && onTop ? 'in view' : `${Math.round(box.top)}..${Math.round(box.bottom)} in a panel ${Math.round(frame.top)}..${Math.round(held.top)}`
        }),
      { message: `${state}: not in view without a scroll` },
    )
    .toBe('in view')
}

/** @param {import('@playwright/test').Page} page @returns {Promise<number>} The panel's own scroll, once two frames have passed. */
const panelScroll = (page) =>
  page.getByTestId('analysis-panel').evaluate(async (panel) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return Math.round(panel.scrollTop)
  })

/** @param {import('@playwright/test').Page} page @param {number} top */
async function scrollPanel(page, top) {
  await page.getByTestId('analysis-panel').evaluate((panel, value) => (panel.scrollTop = value), top)
  return panelScroll(page)
}

/** A 60 × 12 × 6 bar, selected, with the Strength check open. @param {import('@playwright/test').Page} page */
async function openBarStrength(page) {
  await page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    useDocumentStore().append({ id: 'bar-1', op: 'primitive.cuboid', name: 'Bar', params: { size: [60, 12, 6], center: [0, 0, 3] } }, { origin: 'local' })
    useSelectionStore().select('bar-1')
  })
  await tapStrengthCheck(page)
  await foldInspector(page)
}

/** The edit an undo or an AI turn makes: nobody asked for a new answer. @param {import('@playwright/test').Page} page */
const lengthenBar = (page) =>
  page.evaluate(async () => {
    const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const documentStore = useDocumentStore()
    const record = documentStore.raw.recordOf('bar-1')
    documentStore.revise([{ id: 'bar-1', record: { ...record, params: { ...record.params, size: [80, 12, 6] } } }])
  })

test.describe('TODO/core-200 — a margin below 1 is said on the Strength check card', () => {
  test('the 60 × 12 × 6 bar says it would break at 10 kg, and says nothing at 2 kg', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openBarStrength(page)
    const load = page.getByTestId('analysis-panel-strength-load')
    const line = page.getByTestId('analysis-panel-warning')
    await load.fill('2')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Load')).toHaveText('19.6 N')
    await expect(line).toHaveCount(0)

    await load.fill('10')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Load')).toHaveText('98.1 N')
    await expect(line).toHaveText(
      /^At this load the part would break, printed as placed \(PLA margin 0\.\d+ and PETG margin 0\.\d+, below 1\)\. Lower the load or make the part bigger\.$/,
    )
    await expect(line).toHaveAttribute('role', 'alert')
    await line.scrollIntoViewIfNeeded()
    await expectInPanelView(line, 'the whole line')
    // Wrapped, not cut off: nothing of it runs past its own box.
    expect(await line.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-strength-below-one.png`) })
  })
})

test.describe('TODO/ui-238 — nothing scrolling behind shows beside the held buttons', () => {
  test('after a Strength check, the held row covers the panel’s whole inner width', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await openBarStrength(page)
    await page.getByTestId('analysis-panel-strength-load').fill('10')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Load')).toHaveText('98.1 N')
    const panel = page.getByTestId('analysis-panel')
    for (const fold of ['analysis-panel-assumptions', 'analysis-panel-not-checked']) await page.getByTestId(fold).locator('summary').click()

    // A list item scrolled behind the held row: its bullet hangs left of the list, in the panel's own padding.
    const beside = await panel.evaluate((element) => {
      const row = /** @type {Element} */ (element.querySelector('.analysis-panel__actions'))
      element.scrollTop = 0
      const top = row.getBoundingClientRect().top
      const item = [...element.querySelectorAll('li')].find((line) => line.getBoundingClientRect().top > top)
      if (item === undefined) return null
      element.scrollTop += item.getBoundingClientRect().top - top - 8
      const box = row.getBoundingClientRect()
      const inner = element.getBoundingClientRect().left + element.clientLeft
      const y = item.getBoundingClientRect().top + 4
      return {
        behind: y > box.top && y < box.bottom,
        uncovered: { left: box.left - inner, right: inner + element.clientWidth - box.right },
        // Left only: at the right WebKit's overlay scrollbar takes the hit, over the row and **Done** alike.
        onTop: row.contains(document.elementFromPoint(inner + 2, y)),
      }
    })
    expect(beside, 'no list item below the held row').not.toBeNull()
    expect(beside?.behind, 'no list item is behind the held row').toBe(true)
    expect(Math.abs(beside?.uncovered.left ?? NaN), 'uncovered at the row’s left, px').toBeLessThan(0.5)
    expect(Math.abs(beside?.uncovered.right ?? NaN), 'uncovered at the row’s right, px').toBeLessThan(0.5)
    expect(beside?.onTop, 'the row is not what is on top in the panel’s left padding').toBe(true)
    await noHorizontalScroll(page)
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    await panel.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-held-foot.png`) })
  })
})

test.describe('TODO/ui-232 — a new answer comes into view in the Analyse panel', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  })

  test('a Strength check: by Check, by Enter and after folding; not for a stale result or an edit', async ({ page }, info) => {
    await openBarStrength(page)
    const load = page.getByTestId('analysis-panel-strength-load')
    const figure = number(page, 'Load')
    const where = page.getByTestId('analysis-panel-where')
    await load.fill('2')
    await load.blur()
    await page.getByTestId('analysis-panel-strength-check').click()
    await expect(figure).toHaveText('19.6 N')
    await expectInPanelView(figure, 'after Check, the first figure')
    await expectInPanelView(where, 'after Check, where')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-arrives-strength.png`) })

    // Back up to the form and ask again, by Enter: the answer is the same, and it comes into view again.
    await scrollPanel(page, 0)
    await load.focus()
    await page.keyboard.press('Enter')
    await expectInPanelView(figure, 'after Enter, the first figure')
    await expectInPanelView(where, 'after Enter, where')
    await expect(load).toBeFocused()

    // A new value typed and taken by Enter: the field still has the focus, and this answer was asked for.
    await scrollPanel(page, 0)
    await load.fill('3')
    await page.keyboard.press('Enter')
    await expect(figure).toHaveText('29.4 N')
    await expectInPanelView(figure, 'after typing and Enter, the first figure')

    // Folded for the marker, then unfolded: still where the figures are.
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-folded', 'true')
    await panelScroll(page)
    await page.getByTestId('analysis-panel-fold').click()
    await expectInPanelView(figure, 'unfolded, the first figure')
    await page.getByTestId('analysis-panel-show-on-part').click()

    // A result that only goes stale, and an edit that works it out again, leave the panel where it is.
    for (const [at, unit] of /** @type {const} */ ([[0, 'N'], [40, 'lb']])) {
      const before = await scrollPanel(page, at)
      // Less only where the panel is too tall to scroll that far.
      expect(before, 'the panel moved by itself').toBeLessThanOrEqual(at)
      // Pressed where it is: a Playwright click would scroll the panel to it first.
      await page.getByTestId(`analysis-panel-strength-unit-${unit}`).evaluate((button) => /** @type {HTMLButtonElement} */ (button).click())
      await expect(page.getByTestId('analysis-panel-strength-result')).toHaveAttribute('data-stale', 'true')
      expect(await panelScroll(page), 'a result going stale moved the panel').toBe(before)
    }
    const stress = await number(page, 'Peak stress').textContent()
    const before = await scrollPanel(page, 0)
    await lengthenBar(page)
    await expect(number(page, 'Peak stress')).not.toHaveText(stress ?? '')
    expect(await panelScroll(page), 'an edit to the body moved the panel').toBe(before)

    // Another analysis starts at its head.
    await scrollPanel(page, 10_000)
    await tapStressAnalysis(page)
    await foldInspector(page)
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-kind', 'stress')
    // At its title, give or take the few pixels the form's focused field asks for.
    await expectInPanelView(page.getByTestId('analysis-panel').locator('h2'), 'a new session, its title')
  })

  test('a refusal comes into view too', async ({ page }) => {
    await openBarStrength(page)
    await page.getByTestId('analysis-panel-strength-held-beam').click()
    await page.getByTestId('analysis-panel-strength-direction').selectOption('+x')
    await page.getByTestId('analysis-panel-strength-load').fill('2')
    await page.getByTestId('analysis-panel-strength-load').blur()
    await page.getByTestId('analysis-panel-strength-check').click()
    const error = page.getByTestId('analysis-panel-error')
    await expect(error).toBeVisible()
    await expectInPanelView(error, 'the refusal')
  })

  test('a long run: its result, Stopped, and nothing moves under someone typing', async ({ page }, info) => {
    test.setTimeout(420_000)
    await addBracket(page)
    await tapStressAnalysis(page)
    await foldInspector(page)
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    await typeForce(page, '222')
    const run = page.getByTestId('analysis-panel-stress-run')
    await run.click()
    await expect.poll(() => panelStatus(page), { timeout: 180_000 }).toBe('done')
    await expectInPanelView(number(page, 'Load'), 'after Run, the first figure')
    await expectInPanelView(page.getByTestId('analysis-panel-where'), 'after Run, where')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-arrives-stress.png`) })

    await run.click()
    await page.getByTestId('analysis-panel-stop').click()
    await expectInPanelView(page.getByTestId('analysis-panel-stopped'), 'the Stopped line')

    // Another force typed while the run solves: its answer arrives stale, and the field stays put.
    await run.click()
    await expect(page.getByTestId('analysis-panel-stop')).toBeVisible()
    const force = page.getByTestId('analysis-panel-stress-force')
    await force.fill('333')
    const before = await panelScroll(page)
    await expect.poll(() => panelStatus(page), { timeout: 180_000 }).toBe('done')
    expect(await panelScroll(page), 'the answer moved the panel under the person typing').toBe(before)
    await expect(force).toBeFocused()
  })

  test('a Lighten preview opens at its first line, and Discard brings the form back at its head', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(RUN_MS + 180_000)
    // A block on coarse cells (`FIND-ai-086`'s): the run is real, and short.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      const { setAnalysisClientDependencies } = await load('/src/core/analysis/analysisClient.js')
      setAnalysisClientDependencies({ pocketOptions: { designCellMm: 1.25, iterations: 40, checkCells: 6000 } })
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    await tapLighten(page)
    await foldInspector(page)
    await fillLighten(page)
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect.poll(() => panelStatus(page), { timeout: RUN_MS }).toBe('done')
    await expectInPanelView(page.getByTestId('analysis-panel-lands'), 'the preview’s first line')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-arrives-lighten.png`) })
    await scrollPanel(page, 60)
    await page.getByTestId('analysis-panel-discard').click()
    await expect(page.getByTestId('analysis-panel-lighten-run')).toBeVisible()
    expect(await panelScroll(page), 'the form did not come back at its head').toBe(0)
  })

  test('on a phone, an answer that arrives behind History is in view on return, and a position is kept', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) > 640, 'History is a dock from tablet width up')
    test.setTimeout(300_000)
    await page.setViewportSize({ width: 320, height: 568 })
    await addBracket(page)
    await tapStressAnalysis(page)
    await foldInspector(page)
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    await typeForce(page, '222')
    await page.getByTestId('analysis-panel-stress-run').click()
    await openHistory(page)
    await expect.poll(() => panelStatus(page), { timeout: 180_000 }).toBe('done')
    await page.getByTestId('timeline-close').click()
    const figure = page.getByTestId('analysis-panel-strength-result').locator('dt').first()
    await expectInPanelView(figure, 'on return, the first figure’s name')

    const before = await scrollPanel(page, 20)
    await openHistory(page)
    await page.getByTestId('timeline-close').click()
    await expect(page.getByTestId('analysis-panel')).toBeVisible()
    expect(await panelScroll(page), 'the panel did not come back as it was left').toBe(before)
  })
})

/**
 * `TODO/ui-227`: the Library's tab and its first shape are what a finger would hit, so the sheet can be used
 * and closed again. `toBeVisible` passes for a row drawn under the panel.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} state
 */
async function expectLibraryOnTop(page, state) {
  for (const testId of ['library-tab', 'library-row-primitive.cuboid']) {
    const element = page.getByTestId(testId)
    await expect
      .poll(
        () =>
          element.evaluate((node) => {
            node.scrollIntoView({ block: 'nearest' })
            const box = node.getBoundingClientRect()
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
            return node.contains(hit) ? 'it' : (hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? 'something else')
          }),
        { message: `${state}: what is on top at ${testId}` },
      )
      .toBe('it')
  }
}

test.describe('TODO/ui-227 — on a phone the panel steps aside for the Library’s sheet', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 640, 'phone only: wider, the Library is a column')

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  })

  for (const size of [null, { width: 320, height: 568 }]) {
    const at = size === null ? 'the reference phone' : `${size.width}x${size.height}`
    test(`the Library opens over Will it tip? and its tab closes it again, at ${at}`, async ({ page }, info) => {
      if (size !== null) await page.setViewportSize(size)
      await addCube(page)
      const panel = page.getByTestId('analysis-panel')
      await tapWillItTip(page)
      await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')

      await page.getByTestId('library-tab').click()
      await expectLibraryOnTop(page, `Will it tip? at ${at}`)
      await expect(panel).toBeHidden()
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-library-over-panel-${size?.width ?? 'ref'}.png`) })
      // A real click, which Playwright refuses to make through anything drawn over the tab.
      await page.getByTestId('library-tab').click()
      await expect(page.getByTestId('library-rows')).toBeHidden()
      await expect(panel).toBeVisible()
      await expect(page.getByTestId('analysis-panel-verdict')).toHaveText('Stands')
    })
  }

  test('typed values are there on return, and History or the Inspector taking the slot hands it back', async ({ page }) => {
    await addCube(page)
    const panel = page.getByTestId('analysis-panel')
    await tapStrengthCheck(page)
    const load = page.getByTestId('analysis-panel-strength-load')
    await load.fill('2')
    await page.keyboard.press('Enter')
    await expect(number(page, 'Load')).toHaveText('19.6 N')

    // The panel comes back scrolled as it was left (`TODO/ui-232`).
    const left = await scrollPanel(page, 30)
    await openLibrary(page)
    await expect(panel).toBeHidden()
    await closeLibrary(page)
    await expect(panel).toBeVisible()
    expect(await panelScroll(page), 'the panel moved while the Library was open').toBe(left)

    // History folds the Library and takes its place; closing History leaves nothing over the panel.
    await openLibrary(page)
    await expect(panel).toBeHidden()
    await openHistory(page)
    await expect(page.getByTestId('library-rows')).toBeHidden()
    await expect(panel).toBeHidden()
    await page.getByTestId('timeline-close').click()
    await expect(panel).toBeVisible()

    // The Inspector's tab folds the Library too.
    await openLibrary(page)
    await page.getByTestId('inspector-tab').click()
    await expect(page.getByTestId('library-rows')).toBeHidden()
    await expect(panel).toBeHidden()
    await foldInspector(page)
    await expect(panel).toBeVisible()
    await expect(load).toHaveValue('2')
    await expect(number(page, 'Load')).toHaveText('19.6 N')
  })

  test('widening to tablet with the Library open brings the panel back', async ({ page }) => {
    await addCube(page)
    const panel = page.getByTestId('analysis-panel')
    await tapWillItTip(page)
    await openLibrary(page)
    await expect(panel).toBeHidden()

    const phone = page.viewportSize()
    await page.setViewportSize({ width: 820, height: 1180 })
    await expect(panel).toBeVisible()
    // Back at phone width the sheet is still open, so the panel steps aside again.
    await page.setViewportSize(phone ?? { width: 390, height: 844 })
    await expect(panel).toBeHidden()
    await closeLibrary(page)
    await expect(panel).toBeVisible()
  })

  test('a shape dragged from the sheet is placed and selected, which ends the panel', async ({ page }) => {
    await addCube(page)
    await tapWillItTip(page)
    await openLibrary(page)
    await dragRowIntoViewport(page, { op: 'primitive.sphere', fx: 0.3, fy: 0.25 })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    // The new shape is the selection, so the session ends, as for any change of selection.
    await closeLibrary(page)
    await expect(page.getByTestId('analysis-panel')).toBeHidden()
    await expect.poll(() => panelStatus(page)).toBe('idle')
  })
})

test.describe('TODO/FIND-core-174 — Lighten on a bed the part cannot be printed on', () => {
  test('a post on a base on its −X face is refused, naming the −Z face, and lightening on that face works', async ({ page }) => {
    const RUN_MS = 300_000
    test.setTimeout(2 * RUN_MS)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    // Every stage is real, on coarse cells: the refusal turns on which cells can be printed, not on their size.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      const { setAnalysisClientDependencies } = await load('/src/core/analysis/analysisClient.js')
      setAnalysisClientDependencies({ pocketOptions: { designCellMm: 1.25, iterations: 40, checkCells: 6000 } })
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      const documentStore = useDocumentStore()
      const local = { origin: 'local' }
      documentStore.append({ id: 'base-1', op: 'primitive.cuboid', name: 'Base', params: { size: [60, 30, 12], center: [0, 0, 6] } }, local)
      documentStore.append({ id: 'post-1', op: 'primitive.cuboid', name: 'Post', params: { size: [14, 18, 32], center: [-15, 4, 26] } }, local)
      documentStore.append({ id: 'part-1', op: 'boolean.union', name: 'Post on a base', target: 'base-1', operands: ['post-1'], consumes: ['base-1', 'post-1'] }, local)
      useSelectionStore().select('part-1')
    })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    const before = await projectContents(page)

    // Held and kept at the foot, the post's end pushed sideways, printed on a side.
    await tapLighten(page)
    await page.getByTestId('analysis-panel-lighten-held-minus-z').click()
    await page.getByTestId('analysis-panel-lighten-load-face-plus-z').click()
    const force = page.getByTestId('analysis-panel-lighten-force')
    await force.fill('150')
    await force.blur()
    await page.getByTestId('analysis-panel-lighten-direction').selectOption('+x')
    await page.getByTestId('analysis-panel-lighten-keep-solid-minus-z').click()
    await page.getByTestId('analysis-panel-lighten-bed-minus-x').click()
    await page.getByTestId('analysis-panel-lighten-run').click()

    const refusal = page.getByTestId('analysis-panel-error')
    await expect(refusal).toContainText('Printed on its \u2212X face, the part needs support.', { timeout: RUN_MS })
    await expect(refusal).toContainText('Print it on its \u2212Z face instead.')
    await refusal.scrollIntoViewIfNeeded()
    await expect(refusal).toBeInViewport({ ratio: 1 })
    await noHorizontalScroll(page)
    expect(await projectContents(page)).toBe(before)

    await page.getByTestId('analysis-panel-lighten-bed-minus-z').click()
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: RUN_MS })
    await expect(refusal).toHaveCount(0)
  })
})

test.describe('TODO/core-184 — Lighten says when the margin is below 1', () => {
  test('the block at 1000 N and at 5000 N: the line says what to do about each, and Apply stays on', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(3 * RUN_MS)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    // Coarse cells, and the mesh as soon as it is ready (`ui-216`): the line does not turn on how it lands.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    const warning = page.getByTestId('analysis-panel-warning')
    const apply = page.getByTestId('analysis-panel-apply')
    const runAt = async (/** @type {string} */ newtons) => {
      const force = page.getByTestId('analysis-panel-lighten-force')
      await force.fill(newtons)
      await force.blur()
      await page.getByTestId('analysis-panel-lighten-run').click()
      await page.getByTestId('analysis-panel-use-mesh').click({ timeout: RUN_MS })
      await expect(apply).toBeVisible({ timeout: RUN_MS })
      await warning.scrollIntoViewIfNeeded()
      await expect(warning).toBeInViewport({ ratio: 1 })
      // The line quotes the figure the card shows above it.
      const figure = /PLA margin (\S+) \(/.exec(await page.getByTestId('analysis-panel-margins').innerText())?.[1]
      expect(Number(figure)).toBeLessThan(1)
      await expect(warning).toContainText(`At this load the part would break (PLA margin ${figure}, below 1)`)
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-under-margin-${newtons}.png`) })
      await expect(apply).toBeEnabled()
      await apply.scrollIntoViewIfNeeded()
      await expect(apply).toBeInViewport({ ratio: 1 })
    }

    await tapLighten(page)
    await fillLighten(page)
    await runAt('1000')
    await expect(warning).toContainText('Keep more of the volume, or keep the part as it is and check it with Stress analysis.')
    await page.getByTestId('analysis-panel-discard').click()
    await expect(warning).toHaveCount(0)

    await runAt('5000')
    await expect(warning).toContainText('and so would the part as it is, so keeping more of the volume is not enough. Lower the load or make the part bigger.')
    await apply.click()
    await expect(page.getByTestId('lighten-toast')).toBeVisible()
    expect(await bodiesNow(page)).toEqual([
      { name: 'Block', hidden: true, selected: false },
      { name: 'Block (lightened)', hidden: false, selected: true },
    ])
  })
})

test.describe('TODO/core-186 — Lighten tells the peak at the faces from the rest', () => {
  test('the block at 2000 N: which peak is which, beside the margin and its warning, and Apply stays on', async ({ page }, info) => {
    const RUN_MS = 300_000
    test.setTimeout(2 * RUN_MS)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    // Coarse cells for the shape. Its stress is checked on the cells a person's run has.
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      Object.assign(window, { __e2eLightenCells: 1200 })
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    await tapLighten(page)
    await fillLighten(page)
    const force = page.getByTestId('analysis-panel-lighten-force')
    await force.fill('2000')
    await force.blur()
    await page.getByTestId('analysis-panel-lighten-bed-minus-y').click()
    await page.getByTestId('analysis-panel-lighten-run').click()
    await page.getByTestId('analysis-panel-use-mesh').click({ timeout: RUN_MS })
    const apply = page.getByTestId('analysis-panel-apply')
    await expect(apply).toBeVisible({ timeout: RUN_MS })
    // The sentence names the peak the card shows, and a lower figure farther off.
    const note = page.getByTestId('analysis-panel-footnote')
    const peak = /** @type {string} */ (await number(page, 'Peak stress').innerText()).replace(' MPa', '')
    await expect(note).toContainText(`The ${peak} MPa peak is within 5 mm of where the part is held or loaded`)
    await expect(note).toContainText(`The margin uses ${peak}`)
    const away = Number(/farther away the highest is ([\d.]+) MPa/.exec(await note.innerText())?.[1])
    expect(away).toBeGreaterThan(0)
    expect(away).toBeLessThan(Number(peak))
    const warning = page.getByTestId('analysis-panel-warning')
    await expect(warning).toContainText('At this load the part would break')
    // The sentence is under the warning, so it has pushed none of it down (`TODO/core-184`).
    await expect(warning).toBeInViewport({ ratio: 1 })
    await note.scrollIntoViewIfNeeded()
    await expect(note).toBeInViewport({ ratio: 1 })
    await noHorizontalScroll(page)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-lighten-clear-peak.png`) })
    await expect(apply).toBeEnabled()
    await apply.scrollIntoViewIfNeeded()
    await expect(apply).toBeInViewport({ ratio: 1 })
  })
})

/**
 * `TODO/ui-234`: the forms that focus a field as they appear. Focusing scrolled the panel to the field, so in a
 * short window Strength check, switched to from another analysis, opened past its title and first choices. The
 * laptop projects run at 1280 × 720, where it was found; phone and tablet run at their own size.
 */
const FOCUSING_FORMS = [
  { kind: 'strength', tap: tapStrengthCheck, field: 'analysis-panel-strength-load' },
  { kind: 'stress', tap: tapStressAnalysis, field: 'analysis-panel-stress-force' },
  { kind: 'wing', tap: tapWingLoads, field: 'analysis-panel-wing-mass' },
  { kind: 'hull', tap: tapWhereDoesItFloat, field: 'analysis-panel-hull-weight' },
]

test.describe('TODO/ui-234 — an Analyse form opens at its head, not scrolled to the field it focuses', () => {
  test.beforeEach(async ({ page, viewport }) => {
    if ((viewport?.width ?? 0) > 1000) await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await addWingAndSpar(page)
  })

  for (const form of FOCUSING_FORMS) {
    for (const from of ['closed', 'Will it tip?']) {
      test(`${form.kind}, opened from ${from}: the title is in view, and the field has the focus`, async ({ page }, info) => {
        const panel = page.getByTestId('analysis-panel')
        if (from !== 'closed') {
          await tapWillItTip(page)
          await expect(panel).toHaveAttribute('data-kind', 'tipping')
        }
        await form.tap(page)
        await foldInspector(page)
        await expect(panel).toHaveAttribute('data-kind', form.kind)
        await expect(page.getByTestId(form.field)).toBeFocused()
        expect(await panelScroll(page), 'the form did not open at its head').toBe(0)
        await expectInPanelView(panel.locator('.sheet__head'), 'the title row')
        await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-head-${form.kind}-${from === 'closed' ? 'closed' : 'switched'}.png`) })
        // Typing still lands in the field, and brings it into view where it opened under the fold.
        await page.keyboard.type('2')
        await expect(page.getByTestId(form.field)).toHaveValue('2')
        await expectInPanelView(page.getByTestId(form.field), 'the field typed into')
      })
    }
  }
})

/**
 * `TODO/ui-237`: in a short phone window the lifted navigation toggle, and then the panel itself, reached
 * over the Operations toolbar.
 */
test.describe('TODO/ui-237 — in a short phone window nothing reaches over the Operations toolbar', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 640, 'the panel is along the foot on a phone only')

  /**
   * What is wrong on screen, in words; empty when nothing is: a toolbar button or the toggle something else
   * would take the tap of, the panel over the toolbar, or its title or held button out of reach.
   *
   * @param {import('@playwright/test').Page} page
   */
  const problems = (page) =>
    page.evaluate(() => {
      const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.querySelector(`[data-testid="${id}"]`))
      const found = []
      const check = (/** @type {Element} */ element, /** @type {string} */ name) => {
        const box = element.getBoundingClientRect()
        const at = `${name} at ${Math.round(box.left)},${Math.round(box.top)} to ${Math.round(box.right)},${Math.round(box.bottom)}`
        if (box.top < 0 || box.left < 0 || box.right > window.innerWidth || box.bottom > window.innerHeight) found.push(`${at} is outside the window`)
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        if (!element.contains(hit)) found.push(`${at} is under ${hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? hit?.tagName}`)
      }
      const toolbar = byId('operations-toolbar')
      for (const button of toolbar.querySelectorAll('button')) if (button.getBoundingClientRect().width > 0) check(button, button.dataset.testid ?? 'a toolbar button')
      const toggle = byId('nav-expand-toggle')
      check(toggle, 'the navigation toggle')
      const panel = byId('analysis-panel')
      const p = panel.getBoundingClientRect()
      const t = toolbar.getBoundingClientRect()
      if (p.left < t.right && p.right > t.left && p.top < t.bottom && p.bottom > t.top) found.push(`the panel (${Math.round(p.top)}) is over the toolbar (foot ${Math.round(t.bottom)})`)
      const nav = toggle.getBoundingClientRect()
      if (p.left < nav.right && p.right > nav.left && p.top < nav.bottom && p.bottom > nav.top) found.push('the panel and the navigation toggle overlap')
      panel.scrollTop = 0
      check(/** @type {Element} */ (panel.querySelector('.sheet__title, .sheet__head h2, .sheet__head')), 'the panel title')
      const done = byId('analysis-panel-done')
      // Held in sight, except beside the toolbar, where it scrolls with the rest.
      if (getComputedStyle(/** @type {Element} */ (done.parentElement)).position !== 'sticky') done.scrollIntoView({ block: 'nearest' })
      check(done, 'Done')
      if (done.getBoundingClientRect().height < 43.5) found.push('Done is shorter than a tap target')
      panel.scrollTop = 0
      return found
    })

  /** @param {import('@playwright/test').Page} page @param {boolean} up */
  async function setStrip(page, up) {
    await page.evaluate(async (value) => {
      const { useAppUpdateStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/appUpdate.js')
      useAppUpdateStore().needRefresh = value
    }, up)
    await expect(page.getByTestId('pwa-update-toast')).toHaveCount(up ? 1 : 0)
  }

  /** A selected bar and one analysis of it open, the Inspector folded, at `size`. @param {import('@playwright/test').Page} page @param {string} kind @param {{ width: number, height: number }} size */
  async function openAt(page, kind, size) {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await page.evaluate(async () => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      useDocumentStore().append({ id: 'bar', op: 'primitive.cuboid', name: 'bar', params: { size: [60, 12, 6], center: [0, 0, 3] } }, { origin: 'local' })
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('bar')
    })
    // The Inspector's sheet is too short in some of these windows to tap in; the button is pressed where it is.
    await page.getByTestId(`inspector-analyse-${kind}`).dispatchEvent('click')
    await page.setViewportSize(size)
    await foldInspector(page)
    await expect(page.getByTestId('analysis-panel')).toBeVisible()
  }

  for (const size of [{ width: 320, height: 568 }, { width: 320, height: 480 }, { width: 568, height: 320 }]) {
    for (const kind of ['tipping', 'strength']) {
      test(`${kind} at ${size.width} × ${size.height}, the strip down, up and down again`, async ({ page }, info) => {
        await openAt(page, kind, size)
        for (const up of [false, true, false]) {
          await setStrip(page, up)
          await expect.poll(() => problems(page), { message: up ? 'strip up' : 'strip down' }).toEqual([])
          if (kind === 'strength') {
            // At least one control is reached by scrolling the panel.
            const control = page.getByTestId('analysis-panel-strength-held-cantilever')
            await control.evaluate((element) => element.scrollIntoView({ block: 'start' }))
            await expect
              .poll(() =>
                control.evaluate((element) => {
                  const box = element.getBoundingClientRect()
                  return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
                }),
              )
              .toBe(true)
          }
          await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-short-${size.width}x${size.height}-${kind}-strip-${up ? 'up' : 'down'}.png`) })
        }
        // The popup the toggle opens is all on screen.
        await page.getByTestId('nav-expand-toggle').click()
        const popup = await page.getByTestId('nav-popup').boundingBox()
        expect(popup && popup.x >= 0 && popup.y >= 0 && popup.x + popup.width <= size.width && popup.y + popup.height <= size.height, JSON.stringify(popup)).toBe(true)
        // It does not open over its own toggle: a second tap closes it.
        await page.getByTestId('nav-expand-toggle').click()
        await expect(page.getByTestId('nav-popup')).toBeHidden()
      })
    }
  }

  /**
   * Whether all of `target` can be scrolled into the panel, clear of any held buttons, with a tap at its
   * centre, near its top and near its bottom landing on it.
   *
   * @param {import('@playwright/test').Locator} target
   */
  const wholeAfterScroll = (target) =>
    target.evaluate((element) => {
      const panel = /** @type {HTMLElement} */ (element.closest('[data-testid="analysis-panel"]'))
      element.scrollIntoView({ block: 'nearest' })
      const actions = /** @type {HTMLElement} */ (panel.querySelector('.analysis-panel__actions'))
      const box = element.getBoundingClientRect()
      const held = getComputedStyle(actions).position === 'sticky' && !actions.contains(element)
      const limit = held ? actions.getBoundingClientRect().top : panel.getBoundingClientRect().bottom
      const hit = [box.top + 3, box.top + box.height / 2, box.bottom - 3].every((y) => element.contains(document.elementFromPoint(box.left + box.width / 2, y)))
      return box.height >= 43.5 && box.top >= panel.getBoundingClientRect().top && box.bottom <= limit + 0.5 && hit
    })

  for (const width of [568, 480]) {
    test(`beside the toolbar at ${width} × 320 with the strip up, a whole control and each button scroll into view`, async ({ page }) => {
      await openAt(page, 'tipping', { width, height: 320 })
      await setStrip(page, true)
      for (const name of ['analysis-panel-show-on-part', 'analysis-panel-tilt-it', 'analysis-panel-done']) {
        await expect.poll(() => wholeAfterScroll(page.getByTestId(name)), { message: name }).toBe(true)
      }
      await expect.poll(() => wholeAfterScroll(page.getByTestId('analysis-panel-assumptions').locator('summary'))).toBe(true)
      await page.getByTestId('analysis-panel-done').click()
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByTestId('inspector-analyse-strength').dispatchEvent('click')
      await page.setViewportSize({ width, height: 320 })
      await foldInspector(page)
      for (const name of ['analysis-panel-strength-held-cantilever', 'analysis-panel-strength-load', 'analysis-panel-done']) {
        await expect.poll(() => wholeAfterScroll(page.getByTestId(name)), { message: name }).toBe(true)
      }
    })
  }

  test('beside the toolbar at 568 × 320, a marker shown on the part stays clear of the folded panel', async ({ page }) => {
    await openAt(page, 'tipping', { width: 568, height: 320 })
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('analysis-panel')).toHaveAttribute('data-folded', 'true')
    await expectMarkerClearOfPanel(page)
    await expect.poll(() => problems(page)).toEqual([])
  })

  test('with room to lift it, the toggle stays at the view’s left above the panel', async ({ page }) => {
    await openAt(page, 'tipping', { width: 390, height: 844 })
    const toggle = await page.getByTestId('nav-expand-toggle').boundingBox()
    const panel = await page.getByTestId('analysis-panel').boundingBox()
    expect(toggle?.x).toBeLessThanOrEqual(10)
    expect((toggle?.y ?? 0) + (toggle?.height ?? 0)).toBeLessThanOrEqual(panel?.y ?? 0)
  })
})
