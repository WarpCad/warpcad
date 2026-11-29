// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { withRowSettings } from './support/libraryRow.js'

/**
 * Hinges from the Library (`TODO/ui-165`), driven against `/`: the collapsed Hinges section and
 * its Pin choice, drag-to-place, the Inspector's hinge fields and bolt-length readout, the pose
 * turning side B, a second hinge, a box subtracted by and unioned with a hinge's parts in both
 * picking orders, and a reload. Runs the whole viewport x engine matrix: the Library is a bottom
 * sheet at phone width and a rail or a column wider, and a hinge's rebuild, booleans and restore
 * all go through the kernel worker.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'hinges-snapshots')
const HINGE = 'hinge.butt'
const CLEVIS = 'hinge.clevis'
/** The hardware a bolted clevis carries besides its two halves. */
const KEPT_PARTS = ['clevis', 'tang', 'bolt', 'washer', 'springWasher', 'nut']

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
 * A body's own part names and one part's world box, read off the live document.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 * @param {string} [part]
 */
function partsOf(page, id, part) {
  return page.evaluate(
    async ({ id, part }) => {
      const { useDocumentStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
      const { boundsOf, pick } = await /** @type {any} */ (window).__e2eImport('/src/core/kernel/group.js')
      const body = useDocumentStore().raw.bodies().find((/** @type {any} */ candidate) => candidate.id === id)
      if (!body) return { names: [], bounds: null }
      return { names: Object.keys(body.geometry.parts ?? {}), bounds: part ? boundsOf(pick(body.geometry, part)) : null }
    },
    { id, part },
  )
}

/**
 * Pick a Library row's Pin before the drag, wherever the row's settings live at this width.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} op
 * @param {string} pin
 */
async function choosePin(page, op, pin) {
  await openRow(page, op)
  await withRowSettings(page, op, () => page.getByTestId(`library-choice-${op}`).selectOption(pin))
}

/**
 * Select bodies the way a person ticks them: the order here is the order picked.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ id: string, part?: string }[]} picks
 */
async function pickInOrder(page, picks) {
  await page.evaluate(async (picks) => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    const selection = useSelectionStore()
    picks.forEach((pick, index) => {
      if (pick.part) selection.selectPart(pick.id, pick.part, index > 0)
      else if (index === 0) selection.select(pick.id)
      else selection.toggle(pick.id)
    })
  }, picks)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', String(picks.length))
}

/** @param {import('@playwright/test').Page} page @param {string} id */
async function selectBody(page, id) {
  await page.evaluate(async (id) => {
    const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
    useSelectionStore().select(id)
  }, id)
}

/** @param {import('@playwright/test').Page} page */
const volumesFinite = (page) => expect.poll(async () => (await sceneBodies(page)).every((body) => Number.isFinite(body.volume))).toBe(true)

/**
 * Place a box and a bolted M5 clevis with a split washer, stand the box over the pivot, and
 * return both bodies.
 *
 * @param {import('@playwright/test').Page} page
 */
async function boxAndClevis(page) {
  await place(page, { op: 'primitive.cuboid', fx: 0.3, fy: 0.3 })
  await choosePin(page, CLEVIS, 'bolt')
  await place(page, { op: CLEVIS, fx: 0.68, fy: 0.32 })
  await expectBodyCount(page, 2)
  await showInspector(page)
  await page.getByTestId('hinge-boltSize').selectOption('m5')
  await page.getByTestId('hinge-springWasher').selectOption('split')
  await volumesFinite(page)
  const [box, clevis] = await sceneBodies(page)
  // Stand the box on the pivot: select it, then type its position as the clevis's.
  await selectBody(page, box.id)
  await setNumber(page, 'inspector-position-x', shown(clevis.center[0]))
  await setNumber(page, 'inspector-position-y', shown(clevis.center[1]))
  await setNumber(page, 'inspector-position-z', shown(clevis.center[2]))
  await volumesFinite(page)
  return { box: (await sceneBodies(page))[0], clevis: (await sceneBodies(page))[1] }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
})

test('the Library offers Hinge and Clevis pivot under Hinges, each with a Pin choice', async ({ page }, testInfo) => {
  for (const op of [HINGE, CLEVIS]) await openRow(page, op)
  await withRowSettings(page, HINGE, async () => {
    const pin = page.getByTestId(`library-choice-${HINGE}`)
    await expect(pin.locator('option')).toHaveText(['Print-in-place hinge', 'Bolted hinge'])
    await expect(pin).toHaveValue('printInPlace')
  })
  await withRowSettings(page, CLEVIS, async () => {
    const pin = page.getByTestId(`library-choice-${CLEVIS}`)
    await expect(pin.locator('option')).toHaveText(['Bolted clevis pivot', 'Print-in-place clevis pivot'])
    await expect(pin).toHaveValue('bolt')
  })
  await snapshot(page, `library-${testInfo.project.name}.png`)
})

test('a dragged bolted clevis lands selected; M5 and a split washer read M5 x 20; the pose turns side B', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  await choosePin(page, CLEVIS, 'bolt')
  await place(page, { op: CLEVIS, fx: 0.5, fy: 0.3 })
  await expectBodyCount(page, 1)
  const [clevis] = await sceneBodies(page)
  expect(clevis.op).toBe(CLEVIS)
  expect(clevis.name).toBe('Clevis pivot 1')
  expect(Math.hypot(clevis.center[0], clevis.center[1])).toBeGreaterThan(1)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-id', clevis.id)

  await showInspector(page)
  await expect(page.getByTestId('hinge-pin')).toHaveValue('bolt')
  // A bolted hinge shows no printed-pin fields; the headings group the rest.
  await expect(page.getByTestId('hinge-pinDiameterMm')).toHaveCount(0)
  for (const heading of ['type', 'size', 'lugs', 'clearances', 'hardware', 'pose']) {
    await expect(page.getByTestId(`inspector-heading-${heading}`)).toHaveCount(1)
  }
  // Derived defaults show their number until one is typed.
  await expect(page.getByTestId('hinge-knuckleDiameterMm')).toHaveValue(/^15/)
  await expect(page.getByTestId('hinge-clevisLugThicknessMm')).toHaveValue(/^9\.5/)

  await page.getByTestId('hinge-boltSize').selectOption('m5')
  await page.getByTestId('hinge-springWasher').selectOption('split')
  await expect(page.getByTestId('hinge-readout-boltLength')).toHaveText('M5 × 20 (needs ≥ 19.6 mm)')
  for (const testId of ['hinge-pin', 'hinge-boltSize', 'hinge-springWasher', 'hinge-angleDeg']) await expectTapTarget(page, testId)

  const flat = await partsOf(page, clevis.id, 'tang')
  expect(flat.names).toEqual(expect.arrayContaining(KEPT_PARTS))
  await setNumber(page, 'hinge-angleDeg', '90')
  await expect
    .poll(async () => {
      const turned = (await partsOf(page, clevis.id, 'tang')).bounds
      return turned ? [turned[1][1] - turned[0][1], turned[1][2] - turned[0][2]] : null
    })
    .toEqual([
      expect.closeTo(flat.bounds[1][2] - flat.bounds[0][2], 1),
      expect.closeTo(flat.bounds[1][1] - flat.bounds[0][1], 1),
    ])
  await snapshot(page, `clevis-${testInfo.project.name}.png`)
})

test('a second hinge leaves the first where it was, and a reload keeps both and their edits', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  await choosePin(page, CLEVIS, 'bolt')
  await place(page, { op: CLEVIS, fx: 0.3, fy: 0.25 })
  await showInspector(page)
  await page.getByTestId('hinge-boltSize').selectOption('m5')
  await page.getByTestId('hinge-springWasher').selectOption('split')
  await setNumber(page, 'hinge-angleDeg', '90')
  await volumesFinite(page)
  const [first] = await sceneBodies(page)

  // The second Library drag (ui-072's repro at phone width), by touch, from the other row.
  await choosePin(page, HINGE, 'printInPlace')
  await place(page, { op: HINGE, fx: 0.7, fy: 0.34, pointerType: 'touch' })
  await expectBodyCount(page, 2)
  const both = await sceneBodies(page)
  expect(both.map((body) => body.op)).toEqual([CLEVIS, HINGE])
  expect(both[0].id).toBe(first.id)
  expect(both[0].center).toEqual(first.center)
  expect(both[1].name).toBe('Hinge 1')

  await showInspector(page)
  await expect(page.getByTestId('hinge-pin')).toHaveValue('printInPlace')
  await expect(page.getByTestId('hinge-boltSize')).toHaveCount(0)
  await expect(page.getByTestId('hinge-knuckles')).toHaveValue('5')
  await page.getByTestId('hinge-knuckles-decrease').click()
  await page.getByTestId('hinge-knuckles-decrease').click()
  await expect(page.getByTestId('hinge-knuckles')).toHaveValue('3')
  await expectTapTarget(page, 'hinge-knuckles-decrease')
  await volumesFinite(page)
  await snapshot(page, `two-${testInfo.project.name}.png`)

  // Autosave, then a reload.
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expectBodyCount(page, 2)
  const restored = await sceneBodies(page)
  expect(restored.map((body) => body.name)).toEqual(['Clevis pivot 1', 'Hinge 1'])
  await selectBody(page, restored[0].id)
  await showInspector(page)
  await expect(page.getByTestId('hinge-boltSize')).toHaveValue('m5')
  await expect(page.getByTestId('hinge-springWasher')).toHaveValue('split')
  await expect(page.getByTestId('hinge-angleDeg')).toHaveValue('90')
  await selectBody(page, restored[1].id)
  await expect(page.getByTestId('hinge-knuckles')).toHaveValue('3')
})

for (const order of /** @type {const} */ (['clevis first', 'box first'])) {
  test(`a box takes the pivot’s keep-out and joins its clevis, with the ${order}; the tang and hardware survive`, async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    const { box, clevis } = await boxAndClevis(page)
    await closeLibrary(page)

    // Subtract keepOutB from the box: the box first, the hinge's hidden part as the tool. The
    // hinge stays whole for the union (core-064).
    await pickInOrder(page, [{ id: box.id }, { id: clevis.id, part: 'keepOutB' }])
    await page.getByTestId('operation-subtract').click()
    await expectBodyCount(page, 2)
    await expect.poll(async () => (await sceneBodies(page)).map((body) => body.op).sort()).toEqual(['boolean.subtract', CLEVIS])
    await volumesFinite(page)
    const carved = (await sceneBodies(page)).find((body) => body.op === 'boolean.subtract')
    expect(carved?.volume ?? Number.NaN).toBeLessThan(box.volume - 50)
    expect((await partsOf(page, clevis.id)).names).toEqual(expect.arrayContaining([...KEPT_PARTS, 'keepOutA', 'keepOutB']))

    // Union the carved box with the clevis part, picked in either order.
    const picks = [{ id: clevis.id, part: 'clevis' }, { id: /** @type {string} */ (carved?.id) }]
    await pickInOrder(page, order === 'clevis first' ? picks : [picks[1], picks[0]])
    await page.getByTestId('operation-union').click()
    await expectBodyCount(page, 1)
    await volumesFinite(page)
    const [united] = await sceneBodies(page)
    expect((await partsOf(page, united.id)).names).toEqual(expect.arrayContaining(KEPT_PARTS))
    await snapshot(page, `union-${order.replace(' ', '-')}-${testInfo.project.name}.png`)
  })
}
