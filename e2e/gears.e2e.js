// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { opsMember } from './support/opsMember.js'

/**
 * Gears from the Library (`TODO/ui-057`), driven against `/`: the collapsed Gears section,
 * drag-to-place, the Inspector's gear fields, derived sizes and Shaft & hub group, a pair
 * and one of its parts, and a reload. Runs the whole viewport × engine matrix: the Library
 * is a bottom sheet at phone width and a rail or a column wider, and placing, rebuilding in
 * the kernel and restoring a project all differ by engine.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'gears-snapshots')
const SPUR = 'gear.spur'
const GEAR_OPS = [
  'gear.spur',
  'gear.ring',
  'gear.rack',
  'gear.bevel',
  'gear.worm',
  'gear.wormWheel',
  'gear.pair',
  'gear.bevelPair',
  'gear.wormPair',
  'gear.planetary',
]

/** @param {string} op */
const rowSelector = (op) => `[data-testid="library-row-${op}"], [data-testid="library-popout-row-${op}"]`

/**
 * Bring the gear rows on screen, however this width shows the Library: the phone sheet and
 * the labelled column (a folded section), the rail's tiles, or a section pop-out.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openGears(page) {
  const tab = page.getByTestId('library-tab')
  if ((await tab.isVisible()) && (await tab.getAttribute('aria-expanded')) !== 'true') await tab.click()
  const toggle = page.getByTestId('library-section-toggle-gear')
  const launcher = page.getByTestId('library-launcher-gear')
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  } else if (await launcher.isVisible()) {
    if ((await launcher.getAttribute('aria-expanded')) !== 'true') await launcher.click()
  }
  const row = page.locator(rowSelector(SPUR)).first()
  await row.scrollIntoViewIfNeeded()
  await expect(row).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
async function closeLibrary(page) {
  const tab = page.getByTestId('library-tab')
  if (!(await tab.isVisible())) return
  if ((await tab.getAttribute('aria-expanded')) === 'true') await tab.click()
  await expect(tab).toHaveAttribute('aria-expanded', 'false')
}

/** @param {import('@playwright/test').Page} page */
async function showInspector(page) {
  await closeLibrary(page)
  const sheet = page.getByTestId('inspector-sheet')
  if (!(await sheet.isVisible())) await page.getByTestId('inspector-tab').click()
  await expect(sheet).toBeVisible()
}

/**
 * Drag a gear row into the viewport with pointer events, mouse and touch alike.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ op: string, fx: number, fy: number, pointerType?: 'mouse' | 'touch' }} drop
 */
async function placeGear(page, { op, fx, fy, pointerType = 'mouse' }) {
  await openGears(page)
  await page.locator(rowSelector(op)).first().scrollIntoViewIfNeeded()
  await page.evaluate(
    ({ selector, fx, fy, pointerType }) => {
      const row = [...document.querySelectorAll(selector)].find((node) => node.getClientRects().length > 0)
      const view = document.querySelector('[data-testid="viewport"]')
      if (!row || !view) throw new Error(`missing ${selector} or viewport`)
      const from = row.getBoundingClientRect()
      const to = view.getBoundingClientRect()
      const startX = from.left + from.width / 2
      const startY = from.top + from.height / 2
      const endX = to.left + to.width * fx
      const endY = to.top + to.height * fy
      const fire = (/** @type {EventTarget} */ target, /** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 57,
            pointerType,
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
      // A touch tile starts dragging once the finger has moved, so move in steps.
      for (const t of [0.1, 0.25, 0.5, 0.75, 1]) {
        fire(window, 'pointermove', startX + (endX - startX) * t, startY + (endY - startY) * t)
      }
      fire(window, 'pointerup', endX, endY)
    },
    { selector: rowSelector(op), fx, fy, pointerType },
  )
  await page.waitForTimeout(300)
}

/** @param {import('@playwright/test').Page} page @param {number} count */
const expectBodyCount = (page, count) =>
  expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(count))

/** @param {import('@playwright/test').Page} page */
function sceneBodies(page) {
  return page.$$eval('[data-testid="scene-bodies"] li', (nodes) =>
    nodes.map((node) => ({
      id: node.getAttribute('data-body-id') ?? '',
      op: node.getAttribute('data-body-op') ?? '',
      name: node.getAttribute('data-body-name') ?? '',
      center: (node.getAttribute('data-body-center') ?? '').split(',').map(Number),
      volume: Number(node.getAttribute('data-body-volume') ?? 'NaN'),
    })),
  )
}

/**
 * Type a value into a numeric field and commit it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 * @param {string} value
 */
async function setNumber(page, testId, value) {
  const field = page.getByTestId(testId)
  await field.fill(value)
  await field.press('Enter')
  await expect(field).toHaveValue(new RegExp(`^${value.replace('.', '\\.')}(\\b|$)`))
}

/** @param {import('@playwright/test').Page} page @param {'x' | 'y' | 'z'} axis */
const sizeMm = async (page, axis) => Number.parseFloat(await page.getByTestId(`inspector-size-${axis}`).inputValue())

/** @param {import('@playwright/test').Page} page @param {string} testId */
async function expectTapTarget(page, testId) {
  const box = await page.getByTestId(testId).boundingBox()
  expect(box?.height ?? 0, `${testId} height`).toBeGreaterThanOrEqual(43.5)
  expect(box?.width ?? 0, `${testId} width`).toBeGreaterThanOrEqual(43.5)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
})

test('the Library offers every gear under Gears', async ({ page }) => {
  await openGears(page)
  for (const op of GEAR_OPS) {
    const row = page.locator(rowSelector(op)).first()
    await row.scrollIntoViewIfNeeded()
    await expect(row, op).toBeVisible()
  }
})

test('a dragged spur gear lands flat and selected, and its fields rebuild it', async ({ page }, testInfo) => {
  await placeGear(page, { op: SPUR, fx: 0.45, fy: 0.3 })
  await expectBodyCount(page, 1)
  const [gear] = await sceneBodies(page)
  expect(gear.op).toBe(SPUR)
  expect(gear.name).toBe('Spur gear 24T 1')
  expect(Math.hypot(gear.center[0], gear.center[1])).toBeGreaterThan(1)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-id', gear.id)

  await showInspector(page)
  // Flat on the grid, axis up: 8 mm tall with its underside on the plane.
  expect(await sizeMm(page, 'z')).toBeCloseTo(8, 2)
  expect(gear.center[2]).toBeCloseTo(4, 2)

  await setNumber(page, 'gear-teeth', '36')
  await setNumber(page, 'gear-moduleMm', '1.4')
  await expect(page.getByTestId('gear-moduleMm-note')).toHaveText('circularPitch ≈ 4.398 mm')
  await expect(page.getByTestId('gear-readout-pitchDiameter')).toHaveText('50.4 mm')
  await expect(page.getByTestId('gear-readout-outsideDiameter')).toHaveText('53.2 mm')
  // The built solid agrees with the readout.
  await expect.poll(() => sizeMm(page, 'x')).toBeCloseTo(53.2, 1)

  await page.getByTestId('gear-shaft-toggle').click()
  await setNumber(page, 'gear-boreMm', '4')
  await expectBodyCount(page, 1)

  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, `spur-${testInfo.project.name}.png`) })
})

test('the tooth stepper, the pressure-angle picks and the undercut warning', async ({ page }) => {
  await placeGear(page, { op: SPUR, fx: 0.5, fy: 0.3 })
  await showInspector(page)

  await expectTapTarget(page, 'gear-teeth-increase')
  await expectTapTarget(page, 'gear-teeth-decrease')
  await expectTapTarget(page, 'gear-teeth')
  await page.getByTestId('gear-teeth-increase').click()
  await expect(page.getByTestId('gear-teeth')).toHaveValue('25')
  await page.getByTestId('gear-teeth-decrease').click()
  await expect(page.getByTestId('gear-teeth')).toHaveValue('24')

  await expect(page.getByTestId('gear-readout-warning')).toHaveCount(0)
  await setNumber(page, 'gear-teeth', '10')
  await expect(page.getByTestId('gear-readout-warning')).toContainText('Undercut')

  await expectTapTarget(page, 'gear-pressureAngleDeg-pick-25')
  await page.getByTestId('gear-pressureAngleDeg-pick-25').click()
  await expect(page.getByTestId('gear-pressureAngleDeg')).toHaveValue('25')
  await expect(page.getByTestId('gear-pressureAngleDeg-pick-25')).toHaveAttribute('aria-pressed', 'true')

  // A size the recipe refuses is explained beside the field, and nothing changes.
  await page.getByTestId('gear-shaft-toggle').click()
  const bore = page.getByTestId('gear-boreMm')
  await bore.fill('40')
  await bore.press('Enter')
  await expect(page.getByTestId('inspector-param-error')).toContainText('boreMm')
  await expect(bore).toHaveValue(/^8/)
})

test('the shaft and hub features switch on, refuse by name and switch off', async ({ page }, testInfo) => {
  await placeGear(page, { op: SPUR, fx: 0.5, fy: 0.3 })
  await showInspector(page)
  await page.getByTestId('gear-shaft-toggle').click()
  const volume = async () => (await sceneBodies(page))[0].volume
  await expect.poll(async () => Number.isFinite(await volume())).toBe(true)
  const plain = await volume()

  // No hub yet: the set screw is refused in the recipe's words and stays off.
  await page.getByTestId('gear-setScrew-on').click()
  await expect(page.getByTestId('gear-shaft-error')).toContainText('hub')
  await expect(page.getByTestId('gear-setScrew-on')).not.toBeChecked()

  await page.getByTestId('gear-keywayMm-on').check()
  await expect(page.getByTestId('gear-keywayMm-width')).toHaveValue(/^2/)
  await expect.poll(volume).toBeLessThan(plain)

  await page.getByTestId('gear-hub-on').check()
  await expect(page.getByTestId('gear-hub-diameterMm')).toBeVisible()
  await expect.poll(volume).toBeGreaterThan(plain)
  await setNumber(page, 'gear-hub-lengthMm', '10')
  await page.getByTestId('gear-setScrew-on').check()
  await expect(page.getByTestId('gear-setScrew-spec')).toHaveValue('m3')
  await page.getByTestId('gear-boreFit').selectOption('loose')
  await expect(page.getByTestId('gear-boreFit')).toHaveValue('loose')

  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.getByTestId('gear-setScrew-on').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(SNAPSHOT_DIR, `shaft-${testInfo.project.name}.png`) })

  await page.getByTestId('gear-setScrew-on').uncheck()
  await page.getByTestId('gear-hub-on').uncheck()
  await page.getByTestId('gear-keywayMm-on').uncheck()
  await page.getByTestId('gear-boreFit').selectOption('')
  await expect.poll(volume).toBeCloseTo(plain, 2)
})

test('a second gear leaves the first where it was, and a reload keeps both and their edits', async ({ page }) => {
  await placeGear(page, { op: SPUR, fx: 0.3, fy: 0.25 })
  await showInspector(page)
  await setNumber(page, 'gear-teeth', '30')
  // A composite's volume is measured in the worker, so it arrives a moment after the body.
  await expect.poll(async () => Number.isFinite((await sceneBodies(page))[0].volume)).toBe(true)
  const [first] = await sceneBodies(page)

  await placeGear(page, { op: 'gear.rack', fx: 0.7, fy: 0.34, pointerType: 'touch' })
  await expectBodyCount(page, 2)
  const both = await sceneBodies(page)
  expect(both.map((body) => body.op)).toEqual([SPUR, 'gear.rack'])
  expect(both[0].id).toBe(first.id)
  expect(both[0].center).toEqual(first.center)
  expect(both[0].volume).toBeCloseTo(first.volume, 3)

  // Autosave, then a reload.
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expectBodyCount(page, 2)
  const restored = await sceneBodies(page)
  expect(restored.map((body) => body.name)).toEqual(both.map((body) => body.name))
  await expect.poll(async () => (await sceneBodies(page))[0].volume).toBeCloseTo(first.volume, 3)
})

test('the spur row’s Helical tooth style places a helical gear', async ({ page }) => {
  await openGears(page)
  const choice = page.getByTestId(`library-choice-${SPUR}`)
  test.skip(!(await choice.isVisible()), 'the icon rail offers a row’s choices in its pop-out, covered at the other widths')
  await choice.selectOption('20')
  await placeGear(page, { op: SPUR, fx: 0.5, fy: 0.3 })
  await expectBodyCount(page, 1)
  const [gear] = await sceneBodies(page)
  expect(gear.name).toBe('Helical gear 24T 1')
  await showInspector(page)
  await expect(page.getByTestId('gear-helixAngleDeg')).toHaveValue('20')
})

test('a gear pair reads its centre distance, and a selected part reads its own gear', async ({ page }) => {
  await placeGear(page, { op: 'gear.pair', fx: 0.5, fy: 0.3 })
  await expectBodyCount(page, 1)
  await showInspector(page)
  await expect(page.getByTestId('gear-readout-centreDistance')).toHaveText('42 mm')
  await expect(page.getByTestId('gear-readout-ratio')).toContainText('24 : 18')

  const part = page.getByTestId('inspector-part-pinion')
  await part.scrollIntoViewIfNeeded()
  await part.click()
  await expect(page.getByTestId('gear-readout-pitchDiameter')).toHaveText('36 mm')
  await expect(page.getByTestId('gear-readout-centreDistance')).toHaveCount(0)
})

test('every other gear places, selects and reads out its sizes', async ({ page }) => {
  test.setTimeout(120_000)
  let count = 0
  for (const op of GEAR_OPS.filter((candidate) => candidate !== SPUR)) {
    await placeGear(page, { op, fx: 0.5, fy: 0.3 })
    await expectBodyCount(page, ++count)
    await showInspector(page)
    await expect(page.getByTestId('inspector-readouts'), op).toBeVisible()
    await expect(page.getByTestId('gear-moduleMm'), op).toHaveValue('2')
  }
})

test('a planetary set reads its ring and ratios, and refuses a count that will not space (core-049)', async ({ page }, testInfo) => {
  await placeGear(page, { op: 'gear.planetary', fx: 0.5, fy: 0.3 })
  await expectBodyCount(page, 1)
  const [set] = await sceneBodies(page)
  expect(set.name).toBe('Planetary set 12:18 1')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-id', set.id)

  await showInspector(page)
  await expect(page.getByTestId('gear-readout-ringTeeth')).toHaveText('48')
  await expect(page.getByTestId('gear-readout-ratioRingFixed')).toHaveText('5 : 1')
  await expect(page.getByTestId('gear-readout-ratioCarrierFixed')).toHaveText('4 : 1, reversed')
  await expect(page.getByTestId('gear-readout-ratioSunFixed')).toHaveText('1.25 : 1')
  // It rests on the grid on its carrier: 8 mm gears, a 0.5 mm gap and a 4 mm plate.
  expect(await sizeMm(page, 'z')).toBeCloseTo(12.5, 2)

  // Five of these planets would touch: refused with the nearest set, and nothing changes.
  const planets = page.getByTestId('gear-planets')
  await planets.fill('5')
  await planets.press('Enter')
  await expect(page.getByTestId('inspector-param-error')).toContainText('17-tooth sun')
  await expect(planets).toHaveValue('3')
  await expect(page.getByTestId('gear-readout-ringTeeth')).toHaveText('48')

  // A one-tap count these teeth take.
  await expectTapTarget(page, 'gear-planets-pick-4')
  await expect(page.getByTestId('gear-planets-pick-5')).toHaveCount(0)
  await page.getByTestId('gear-planets-pick-4').click()
  await expect(planets).toHaveValue('4')

  // With four planets a tooth step is two, so the spacing stays equal.
  await page.getByTestId('gear-sunTeeth-increase').click()
  await expect(page.getByTestId('gear-sunTeeth')).toHaveValue('14')
  await expect(page.getByTestId('gear-readout-ringTeeth')).toHaveText('50')
  await expect(page.getByTestId('inspector-param-error')).toHaveCount(0)

  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, `planetary-${testInfo.project.name}.png`) })

  const part = page.getByTestId('inspector-part-planet-2')
  await part.scrollIntoViewIfNeeded()
  await part.click()
  await expect(page.getByTestId('gear-readout-pitchDiameter')).toHaveText('36 mm')
  await expect(page.getByTestId('gear-readout-ringTeeth')).toHaveCount(0)
})

/**
 * Read a binary STL: how many separate closed pieces it holds, and how many edges are not
 * matched by a neighbour (corners welded at 0.001 mm).
 *
 * @param {Buffer} bytes
 */
function stlShells(bytes) {
  const parent = new Map()
  const find = (/** @type {string} */ key) => {
    while (parent.get(key) !== key) {
      parent.set(key, parent.get(parent.get(key)))
      key = parent.get(key)
    }
    return key
  }
  const edges = new Map()
  const corners = []
  for (let i = 0; i < bytes.readUInt32LE(80); i++) {
    const keys = [0, 1, 2].map((v) => [0, 1, 2].map((c) => bytes.readFloatLE(84 + i * 50 + 12 + v * 12 + c * 4).toFixed(3)).join(','))
    for (const key of keys) if (!parent.has(key)) parent.set(key, key)
    parent.set(find(keys[1]), find(keys[0]))
    parent.set(find(keys[2]), find(keys[0]))
    corners.push(keys[0])
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      if (keys[a] !== keys[b]) edges.set(`${keys[a]}>${keys[b]}`, (edges.get(`${keys[a]}>${keys[b]}`) ?? 0) + 1)
    }
  }
  let open = 0
  for (const [edge, count] of edges) {
    if ((edges.get(edge.split('>').reverse().join('>')) ?? 0) !== count) open++
  }
  return { shells: new Set(corners.map(find)).size, open }
}

for (const { op, pieces } of [
  { op: 'gear.planetary', pieces: 9 },
  { op: 'gear.pair', pieces: 2 },
]) {
  test(`a placed ${op} exports as ${pieces} separate closed pieces (core-088)`, async ({ page }) => {
    await placeGear(page, { op, fx: 0.5, fy: 0.3 })
    await expectBodyCount(page, 1)
    await closeLibrary(page)
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-export').click()
    await expect(page.getByTestId('export-popover')).toBeVisible()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-commit').click()])
    const path = await download.path()
    expect(stlShells(readFileSync(path))).toEqual({ shells: pieces, open: 0 })
  })
}

test('the first drag of a gear after dismissing the Align popover with Escape places it (ui-053)', async ({ page }) => {
  await placeGear(page, { op: SPUR, fx: 0.35, fy: 0.3 })
  await expectBodyCount(page, 1)
  await closeLibrary(page)
  await (await opsMember(page, 'operation-align')).click()
  await expect(page.getByTestId('align-popover')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('align-popover')).toHaveCount(0)

  await placeGear(page, { op: 'gear.ring', fx: 0.65, fy: 0.3 })
  await expectBodyCount(page, 2)
})

/** A saved project holding one herringbone gear with a relief groove, as a script writes it. */
const GROOVED_PROJECT = `${JSON.stringify({
  id: 'gear-1',
  op: SPUR,
  name: 'Herringbone gear 24T 1',
  params: { teeth: 24, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 25, herringbone: true, grooveMm: 2, boreMm: 8 },
})}\n`

test('a grooved herringbone gear opens, edits its groove, exports closed and drops it (core-062)', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true })
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true })
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')

  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  await (await chooserEvent).setFiles({ name: 'grooved.ndjson', mimeType: 'text/plain', buffer: Buffer.from(GROOVED_PROJECT) })
  await expectBodyCount(page, 1)
  const volume = async () => (await sceneBodies(page))[0].volume
  await expect.poll(async () => Number.isFinite(await volume())).toBe(true)
  const grooved = await volume()

  await page.evaluate(async () => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    useSelectionStore().select('gear-1')
  })
  await showInspector(page)
  const groove = page.getByTestId('gear-grooveMm')
  await expect(groove).toHaveValue(/^2/)
  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await groove.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(SNAPSHOT_DIR, `groove-${testInfo.project.name}.png`) })

  // A wider groove takes more of the teeth away.
  await setNumber(page, 'gear-grooveMm', '4')
  await expect.poll(volume).toBeLessThan(grooved - 100)
  const wide = await volume()

  // Half the thickness is too much: refused in the recipe's words, and nothing changes.
  await groove.fill('5')
  await groove.press('Enter')
  await expect(page.getByTestId('inspector-param-error')).toContainText('less than half of thicknessMm')
  await expect(groove).toHaveValue(/^4/)

  await closeLibrary(page)
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await expect(page.getByTestId('export-popover')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-commit').click()])
  expect(stlShells(readFileSync(await download.path()))).toEqual({ shells: 1, open: 0 })

  // Herringbone off removes the groove with it, leaving a full-width helical gear.
  await showInspector(page)
  await page.getByTestId('gear-herringbone').selectOption({ label: 'No' })
  await expect(page.getByTestId('gear-grooveMm')).toHaveCount(0)
  await expect(page.getByTestId('inspector-param-error')).toHaveCount(0)
  await expect.poll(volume).toBeGreaterThan(wide + 100)
})

test('a bevel gear takes a hub, a set screw and a nut trap behind its large end (core-087)', async ({ page }, testInfo) => {
  await placeGear(page, { op: 'gear.bevel', fx: 0.5, fy: 0.3 })
  await showInspector(page)
  await page.getByTestId('gear-shaft-toggle').click()
  const volume = async () => (await sceneBodies(page))[0].volume
  await expect.poll(async () => Number.isFinite(await volume())).toBe(true)
  const plain = await volume()
  const plainHeight = await sizeMm(page, 'z')

  // The old Hub length field, then the Hub switch that takes its length over.
  await setNumber(page, 'gear-hubLengthMm', '10')
  // Each read waits for its own change: the volume is empty while the gear rebuilds.
  await expect.poll(volume).toBeGreaterThan(plain)
  const wideHub = await volume()
  await page.getByTestId('gear-hub-on').check()
  await expect(page.getByTestId('gear-hub-lengthMm')).toHaveValue(/^10/)
  await expect(page.getByTestId('gear-hubLengthMm')).toHaveCount(0)
  await expect(page.getByTestId('gear-hub-side')).toHaveCount(0)
  await expect.poll(volume).toBeLessThan(wideHub)
  const narrowHub = await volume()
  await setNumber(page, 'gear-hub-diameterMm', '20')
  await expect.poll(volume).toBeGreaterThan(narrowHub)
  const hubbed = await volume()
  expect(await sizeMm(page, 'z')).toBeCloseTo(plainHeight + 10, 2)

  await page.getByTestId('gear-setScrew-on').check()
  await expect(page.getByTestId('gear-setScrew-spec')).toHaveValue('m3')
  await expect.poll(volume).toBeLessThan(hubbed)

  // The set screw's hub is the only face a nut trap could open in: refused, in words.
  await page.getByTestId('gear-nutTrap-on').click()
  await expect(page.getByTestId('gear-shaft-error')).toContainText('only face a bevel gear has')
  await expect(page.getByTestId('gear-nutTrap-on')).not.toBeChecked()

  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.getByTestId('gear-setScrew-on').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(SNAPSHOT_DIR, `bevel-hub-${testInfo.project.name}.png`) })

  await closeLibrary(page)
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await expect(page.getByTestId('export-popover')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-commit').click()])
  expect(stlShells(readFileSync(await download.path()))).toEqual({ shells: 1, open: 0 })

  // A nut trap in the hub's end once the screw is gone; then everything off again.
  await showInspector(page)
  await page.getByTestId('gear-setScrew-on').uncheck()
  await expect.poll(volume).toBeCloseTo(hubbed, 2)
  await page.getByTestId('gear-nutTrap-on').check()
  await expect(page.getByTestId('gear-nutTrap-side')).toHaveCount(0)
  await expect.poll(volume).toBeLessThan(hubbed)
  await page.getByTestId('gear-nutTrap-on').uncheck()
  await page.getByTestId('gear-hub-on').uncheck()
  await expect(page.getByTestId('gear-hubLengthMm')).toHaveValue(/^0/)
  await expect.poll(volume).toBeCloseTo(plain, 2)
})
