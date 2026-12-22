// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { opsMember } from './support/opsMember.js'

/**
 * Threads from the Library (`TODO/ui-080`), driven against `/`: the collapsed Threads section,
 * drag-to-place, the Inspector's thread fields and derived sizes, a second thread part, the
 * pair, a cutter tapping a block, and a reload. Runs the whole viewport × engine matrix: the
 * Library is a bottom sheet at phone width and a rail or a column wider, and a twisted thread's
 * rebuild, boolean and restore all go through the kernel worker.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'threads-snapshots')
const ROD = 'thread.rod'
const HOLE = 'thread.hole'
const NUT = 'thread.nut'
const PAIR = 'thread.pair'

/** @param {string} op */
const rowSelector = (op) => `[data-testid="library-row-${op}"], [data-testid="library-popout-row-${op}"]`

/**
 * Bring a Library row on screen, however this width shows the Library: the phone sheet and
 * the labelled column (a folded section), the rail's tiles, or a section pop-out.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} op
 */
async function openRow(page, op) {
  const tab = page.getByTestId('library-tab')
  if ((await tab.isVisible()) && (await tab.getAttribute('aria-expanded')) !== 'true') await tab.click()
  const section = op.slice(0, op.indexOf('.'))
  const toggle = page.getByTestId(`library-section-toggle-${section}`)
  const launcher = page.getByTestId(`library-launcher-${section}`)
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  } else if (await launcher.isVisible()) {
    if ((await launcher.getAttribute('aria-expanded')) !== 'true') await launcher.click()
  }
  const row = page.locator(rowSelector(op)).first()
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
 * Drag a Library row into the viewport with pointer events, mouse and touch alike.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ op: string, fx: number, fy: number, pointerType?: 'mouse' | 'touch' }} drop
 */
async function place(page, { op, fx, fy, pointerType = 'mouse' }) {
  await openRow(page, op)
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
            pointerId: 80,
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
  await field.scrollIntoViewIfNeeded()
  await field.fill(value)
  await field.press('Enter')
  await expect(field).toHaveValue(new RegExp(`^${value.replace('.', '\\.')}(\\b|$)`))
}

/** A millimetre value as a field shows it back. @param {number} valueMm */
const shown = (valueMm) => String(Number(valueMm.toFixed(2)))

/** @param {import('@playwright/test').Page} page @param {'x' | 'y' | 'z'} axis */
const sizeMm = async (page, axis) => Number.parseFloat(await page.getByTestId(`inspector-size-${axis}`).inputValue())

/** @param {import('@playwright/test').Page} page @param {string} testId */
async function expectTapTarget(page, testId) {
  const target = page.getByTestId(testId)
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  expect(box?.height ?? 0, `${testId} height`).toBeGreaterThanOrEqual(43.5)
  expect(box?.width ?? 0, `${testId} width`).toBeGreaterThanOrEqual(43.5)
}

/** @param {import('@playwright/test').Page} page @param {string} name */
async function snapshot(page, name) {
  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, name) })
}

/**
 * How many edges of a binary STL are not matched by a neighbour (corners welded at 0.001 mm).
 *
 * @param {Buffer} bytes
 */
function stlOpenEdges(bytes) {
  const edges = new Map()
  for (let i = 0; i < bytes.readUInt32LE(80); i++) {
    const keys = [0, 1, 2].map((v) => [0, 1, 2].map((c) => bytes.readFloatLE(84 + i * 50 + 12 + v * 12 + c * 4).toFixed(3)).join(','))
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      if (keys[a] !== keys[b]) edges.set(`${keys[a]}>${keys[b]}`, (edges.get(`${keys[a]}>${keys[b]}`) ?? 0) + 1)
    }
  }
  let open = 0
  for (const [edge, count] of edges) {
    if ((edges.get(edge.split('>').reverse().join('>')) ?? 0) !== count) open++
  }
  return open
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
})

test('the Library offers the four thread parts under Threads', async ({ page }, testInfo) => {
  for (const op of [ROD, HOLE, NUT, PAIR]) await openRow(page, op)
  await snapshot(page, `library-${testInfo.project.name}.png`)
})

test('a dragged rod lands upright and selected, and its fields rebuild it', async ({ page }, testInfo) => {
  await place(page, { op: ROD, fx: 0.45, fy: 0.3 })
  await expectBodyCount(page, 1)
  const [rod] = await sceneBodies(page)
  expect(rod.op).toBe(ROD)
  expect(rod.name).toBe('Threaded rod 1')
  expect(Math.hypot(rod.center[0], rod.center[1])).toBeGreaterThan(1)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-id', rod.id)

  await showInspector(page)
  // Axis up, underside on the grid.
  await expect.poll(() => sizeMm(page, 'z')).toBeCloseTo(20, 2)
  expect(rod.center[2]).toBeCloseTo(10, 2)
  await expect(page.getByTestId('thread-size')).toHaveValue('m6')
  await expect(page.getByTestId('thread-clearanceMm')).toHaveCount(0)

  await page.getByTestId('thread-size').selectOption({ label: 'M8' })
  await expect(page.getByTestId('thread-pitchMm')).toHaveValue(/^1\.25/)
  await expect(page.getByTestId('thread-majorDiameterMm')).toHaveValue(/^8/)
  await setNumber(page, 'thread-lengthMm', '25')
  await expect.poll(() => sizeMm(page, 'z')).toBeCloseTo(25, 2)
  await expect.poll(() => sizeMm(page, 'x')).toBeCloseTo(8, 2)

  // Pitch and starts move the derived lead; a pitch of its own makes the size Custom.
  await setNumber(page, 'thread-pitchMm', '1.5')
  await expect(page.getByTestId('thread-size')).toHaveValue('custom')
  await expect(page.getByTestId('thread-series')).toHaveCount(0)
  await page.getByTestId('thread-starts-increase').click()
  await expect(page.getByTestId('thread-starts')).toHaveValue('2')
  await expect(page.getByTestId('thread-readout-lead')).toHaveText('3 mm')
  await setNumber(page, 'thread-lengthMm', '30')
  await expect.poll(() => sizeMm(page, 'z')).toBeCloseTo(30, 2)
  await expect(page.getByTestId('thread-readout-minorDiameter')).toHaveText('6.38 mm')
  await expect(page.getByTestId('thread-readout-triangles')).toHaveText(/^[\d,]+$/)

  for (const testId of ['thread-size', 'thread-lengthMm', 'thread-starts-increase', 'thread-starts-decrease', 'thread-profile']) {
    await expectTapTarget(page, testId)
  }

  // A pitch the diameter cannot hold is explained beside the field, and nothing changes.
  const pitch = page.getByTestId('thread-pitchMm')
  await pitch.fill('20')
  await pitch.press('Enter')
  await expect(page.getByTestId('inspector-param-error')).toContainText('no core is left')
  await expect(pitch).toHaveValue(/^1\.5/)
  await expectBodyCount(page, 1)

  await snapshot(page, `rod-${testInfo.project.name}.png`)
})

test('a second thread part leaves the first where it was, and a reload keeps both and their edits', async ({ page }, testInfo) => {
  await place(page, { op: ROD, fx: 0.3, fy: 0.25 })
  await showInspector(page)
  await page.getByTestId('thread-size').selectOption({ label: 'M10' })
  await expect(page.getByTestId('thread-pitchMm')).toHaveValue(/^1\.5/)
  await expect.poll(async () => Number.isFinite((await sceneBodies(page))[0].volume)).toBe(true)
  const [first] = await sceneBodies(page)

  // The second Library drag (ui-072's repro at phone width), by touch.
  await place(page, { op: NUT, fx: 0.7, fy: 0.34, pointerType: 'touch' })
  await expectBodyCount(page, 2)
  const both = await sceneBodies(page)
  expect(both.map((body) => body.op)).toEqual([ROD, NUT])
  expect(both[0].id).toBe(first.id)
  expect(both[0].center).toEqual(first.center)
  expect(both[0].volume).toBeCloseTo(first.volume, 3)

  await showInspector(page)
  await expect(page.getByTestId('thread-widthMm')).toHaveValue(/^10/)
  await expect(page.getByTestId('thread-clearanceMm')).toHaveValue(/^0\.15/)
  await snapshot(page, `two-${testInfo.project.name}.png`)

  // Autosave, then a reload.
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expectBodyCount(page, 2)
  const restored = await sceneBodies(page)
  expect(restored.map((body) => body.name)).toEqual(['Threaded rod 1', 'Threaded nut 1'])
  await expect.poll(async () => (await sceneBodies(page))[0].volume).toBeCloseTo(first.volume, 3)
})

test('the rod and hole pair places both parts, and each part reads its own thread', async ({ page }, testInfo) => {
  await place(page, { op: PAIR, fx: 0.5, fy: 0.3 })
  await expectBodyCount(page, 1)
  await showInspector(page)
  await expect(page.getByTestId('thread-clearanceMm')).toHaveValue(/^0\.15/)
  await expect(page.getByTestId('thread-readout-lead')).toHaveText('1 mm')
  await snapshot(page, `pair-${testInfo.project.name}.png`)

  const part = page.getByTestId('inspector-part-hole')
  await part.scrollIntoViewIfNeeded()
  await part.click()
  await expect(page.getByTestId('inspector-breadcrumb')).toContainText('hole')
  await expect(page.getByTestId('thread-readout-lead')).toHaveText('1 mm')
  await expect(page.getByTestId('thread-readout-triangles')).toHaveText(/^[\d,]+$/)
})

test('a thread hole’s cutter taps a block and stays for the next one (core-064)', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  await place(page, { op: 'primitive.cuboid', fx: 0.35, fy: 0.3 })
  await place(page, { op: HOLE, fx: 0.7, fy: 0.3 })
  await expectBodyCount(page, 2)
  await closeLibrary(page)
  // Stand the cutter in the middle of the block, as typing the block's X and Y does.
  const [block] = await sceneBodies(page)
  await showInspector(page)
  await setNumber(page, 'inspector-position-x', shown(block.center[0]))
  await setNumber(page, 'inspector-position-y', shown(block.center[1]))
  await expect.poll(async () => (await sceneBodies(page)).every((body) => Number.isFinite(body.volume))).toBe(true)
  const [plain, cutter] = await sceneBodies(page)

  // The block first, then the cutter's `hole` part: the base, then what drills it.
  await page.evaluate(
    async ({ base, tool }) => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      const selection = useSelectionStore()
      // Shift-clicks (`toggle`) are the path that keeps a drilled-in part (`ui-040`).
      selection.selectPart(tool, 'hole')
      selection.toggle(tool)
      selection.toggle(base)
      selection.toggle(tool)
    },
    { base: plain.id, tool: cutter.id },
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '2')
  await closeLibrary(page)
  await (await opsMember(page, 'operation-subtract')).click()
  await expectBodyCount(page, 2)
  await expect.poll(async () => (await sceneBodies(page)).map((body) => body.op).sort()).toEqual(['boolean.subtract', HOLE])
  await expect
    .poll(async () => (await sceneBodies(page)).find((body) => body.op === 'boolean.subtract')?.volume ?? Number.NaN)
    .toBeLessThan(plain.volume - 100)
  await snapshot(page, `tapped-${testInfo.project.name}.png`)
})

test('a lone rod exports closed', async ({ page }) => {
  await place(page, { op: ROD, fx: 0.5, fy: 0.3 })
  await expectBodyCount(page, 1)
  await closeLibrary(page)
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await expect(page.getByTestId('export-popover')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-commit').click()])
  expect(stlOpenEdges(readFileSync(await download.path()))).toBe(0)
})

test('the first drag of a thread after dismissing the Align popover with Escape places it (ui-053)', async ({ page }) => {
  await place(page, { op: ROD, fx: 0.35, fy: 0.3 })
  await expectBodyCount(page, 1)
  await closeLibrary(page)
  await (await opsMember(page, 'operation-align')).click()
  await expect(page.getByTestId('align-popover')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('align-popover')).toHaveCount(0)

  await place(page, { op: NUT, fx: 0.65, fy: 0.3 })
  await expectBodyCount(page, 2)
})
