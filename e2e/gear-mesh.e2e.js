// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expectMemberDisabled, expectMemberEnabled, expectMemberPresent, expectMemberTitle, opsMember } from './support/opsMember.js'

/**
 * The Operations toolbar's **Mesh** (`TODO/ui-058`), driven against `/`: two gears placed by
 * dragging, selected through the Inspector's object list (so the order is the one a person
 * picked), and the second moved onto the first's mesh position.
 *
 * Every viewport and every engine: the move is a kernel rebuild in the worker and a WebGL
 * re-render, and the popover's fit over the phone Inspector sheet is a layout claim
 * (`ui-036`'s lesson). The "it meshes" claim is not read off a screenshot: the two bodies are
 * intersected with the toolbar's own Intersect and the result's measured volume must be ≈ 0,
 * then that Intersect is undone.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'gear-mesh-snapshots')
const SPUR = 'gear.spur'
const CUBE = 'primitive.cuboid'
/** Two meshed gears only touch: what an intersection leaves is tessellation dust, mm³. */
const TOUCHING_MM3 = 0.5

/** @param {string} op */
const rowSelector = (op) => `[data-testid="library-row-${op}"], [data-testid="library-popout-row-${op}"]`

/**
 * Bring a Library section's rows on screen, however this width shows the Library.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} section
 * @param {string} op a row in it
 */
async function openSection(page, section, op) {
  const tab = page.getByTestId('library-tab')
  if ((await tab.isVisible()) && (await tab.getAttribute('aria-expanded')) !== 'true') await tab.click()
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

/**
 * Drag a Library row into the viewport with pointer events and release it there.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ section: string, op: string, fx: number, fy: number }} drop
 */
async function place(page, { section, op, fx, fy }) {
  await openSection(page, section, op)
  await page.evaluate(
    ({ selector, fx, fy }) => {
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
            pointerId: 58,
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
      for (const t of [0.1, 0.25, 0.5, 0.75, 1]) {
        fire(window, 'pointermove', startX + (endX - startX) * t, startY + (endY - startY) * t)
      }
      fire(window, 'pointerup', endX, endY)
    },
    { selector: rowSelector(op), fx, fy },
  )
  await page.waitForTimeout(300)
}

/**
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{ id: string, op: string, name: string, center: number[], volume: number }[]>}
 */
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

/** @param {import('@playwright/test').Page} page @param {string} id */
async function bodyById(page, id) {
  const body = (await sceneBodies(page)).find((candidate) => candidate.id === id)
  if (!body) throw new Error(`no body ${id}`)
  return body
}

/** @param {import('@playwright/test').Page} page @param {number} count */
const expectBodyCount = (page, count) => expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(count))

/** @param {import('@playwright/test').Page} page */
async function showInspector(page) {
  await closeLibrary(page)
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
    await expect(inspector).toHaveAttribute('data-open', 'true')
  }
}

/** @param {import('@playwright/test').Page} page */
async function openObjectList(page) {
  const list = page.getByTestId('object-list')
  if (await list.isVisible()) return
  await showInspector(page)
  if (!(await list.isVisible())) await page.getByTestId('inspector-objects-header').click()
  await expect(list).toBeVisible()
}

/**
 * Select bodies in this order: a tap on the first row, then a tick on each of the rest.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} ids
 */
async function selectInOrder(page, ids) {
  await openObjectList(page)
  const [first, ...rest] = ids
  const row = page.getByTestId(`objects-row-${first}`)
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
  for (const [index, id] of rest.entries()) {
    await openObjectList(page)
    const check = page.getByTestId(`objects-check-${id}`)
    await check.scrollIntoViewIfNeeded()
    await check.click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', String(index + 2))
  }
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

/**
 * Edit the selected gear's own params in the Inspector, and wait for the rebuild.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Record<string, string>} fields `gear-<param>` field values
 */
async function editSelectedGear(page, fields) {
  await showInspector(page)
  for (const [param, value] of Object.entries(fields)) await setNumber(page, `gear-${param}`, value)
}

/** @param {import('@playwright/test').Page} page @param {string} testId */
async function expectTapTarget(page, testId) {
  const box = await page.getByTestId(testId).boundingBox()
  expect(box?.height ?? 0, `${testId} height`).toBeGreaterThanOrEqual(43.5)
  expect(box?.width ?? 0, `${testId} width`).toBeGreaterThanOrEqual(43.5)
}

/**
 * The element on top at a control's centre is the control (or inside it): nothing — the phone
 * Inspector sheet above all — covers it (`ui-036`).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 */
async function expectUncovered(page, testId) {
  const box = await page.getByTestId(testId).boundingBox()
  expect(box).not.toBeNull()
  const hit = await page.evaluate(
    ({ x, y, testId }) => {
      const top = document.elementFromPoint(x, y)
      return Boolean(top?.closest(`[data-testid="${testId}"]`))
    },
    { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2, testId },
  )
  expect(hit, `${testId} is covered`).toBe(true)
}

/**
 * The volume the two selected gears share, measured by the app: Intersect them, read the
 * result's volume, and undo the Intersect, leaving the selection as it was.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string[]} ids in selection order
 */
async function sharedVolumeMm3(page, ids) {
  const before = (await sceneBodies(page)).length
  await (await opsMember(page, 'operation-intersect')).click()
  await expectBodyCount(page, before - 1)
  const result = (await sceneBodies(page)).find((body) => !ids.includes(body.id))
  expect(result).toBeDefined()
  const id = /** @type {{ id: string }} */ (result).id
  await expect.poll(async () => Number.isFinite((await bodyById(page, id)).volume), { timeout: 30_000 }).toBe(true)
  const volume = (await bodyById(page, id)).volume
  await page.getByTestId('undo-button').click()
  await expectBodyCount(page, before)
  await selectInOrder(page, ids)
  return volume
}

/** @param {readonly number[]} a @param {readonly number[]} b */
const planarDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/**
 * Place two spur gears by dragging, the second edited to `second`, and return them in drop order.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ first: { fx: number, fy: number }, second: { fx: number, fy: number }, secondFields?: Record<string, string> }} layout
 */
async function placeTwoGears(page, { first, second, secondFields = {} }) {
  // Drops stay in the upper band of the view: below about 40% the phone's Library sheet
  // covers it, as in `gears.e2e.js`.
  await place(page, { section: 'gear', op: SPUR, ...first })
  await place(page, { section: 'gear', op: SPUR, ...second })
  await expectBodyCount(page, 2)
  // The second drop is the selection: its fields are the Inspector's.
  if (Object.keys(secondFields).length > 0) await editSelectedGear(page, secondFields)
  await closeLibrary(page)
  const bodies = await sceneBodies(page)
  return { a: bodies[0], b: bodies[1] }
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
})

test('Mesh is there once a gear is, and needs exactly two gears selected', async ({ page }) => {
  const mesh = (await opsMember(page, 'op-mesh'))
  // Nothing in the scene is a gear: the toolbar does not carry a tool nothing can use.
  await expect(mesh).toHaveCount(0)

  await place(page, { section: 'gear', op: SPUR, fx: 0.35, fy: 0.3 })
  await expectBodyCount(page, 1)
  await expectMemberPresent(page, 'op-mesh')
  await expectMemberDisabled(page, 'op-mesh')
  await expectMemberTitle(page, 'op-mesh', 'Select two gears')

  await place(page, { section: 'primitive', op: CUBE, fx: 0.72, fy: 0.3 })
  await expectBodyCount(page, 2)
  const [gear, cube] = await sceneBodies(page)
  await selectInOrder(page, [gear.id, cube.id])
  await expectMemberDisabled(page, 'op-mesh')
  await expectMemberTitle(page, 'op-mesh', 'Select two gears')

  await place(page, { section: 'gear', op: SPUR, fx: 0.55, fy: 0.34 })
  await expectBodyCount(page, 3)
  const second = (await sceneBodies(page)).find((body) => body.op === SPUR && body.id !== gear.id)
  await selectInOrder(page, [gear.id, /** @type {{ id: string }} */ (second).id])
  await expectMemberEnabled(page, 'op-mesh')

  await selectInOrder(page, [gear.id, /** @type {{ id: string }} */ (second).id, cube.id])
  await expectMemberDisabled(page, 'op-mesh')
})

test('Mesh moves the second gear to the centre distance with its teeth interleaved, as one undo step', async ({ page }, testInfo) => {
  // The second dropped a fixed 20 × 10 px from the first, so the two overlap at every width (a
  // fraction of the view is many more millimetres on a laptop than on a phone).
  const view = await page.getByTestId('viewport').boundingBox()
  const { a, b } = await placeTwoGears(page, {
    first: { fx: 0.45, fy: 0.3 },
    second: { fx: 0.45 + 20 / (view?.width ?? 390), fy: 0.3 + 10 / (view?.height ?? 844) },
    // 12 teeth at module 2 keep a 19 mm root circle round the default 8 mm bore.
    secondFields: { teeth: '12' },
  })
  await selectInOrder(page, [a.id, b.id])
  // Dropped close together: they interpenetrate before the Mesh.
  expect(await sharedVolumeMm3(page, [a.id, b.id])).toBeGreaterThan(10)
  const before = await bodyById(page, b.id)

  await (await opsMember(page, 'op-mesh')).click()
  const popover = page.getByTestId('mesh-popover')
  await expect(popover).toBeVisible()
  await expect(page.getByTestId('mesh-operand-anchor')).toHaveText(a.name)
  await expect(page.getByTestId('mesh-operand-moving')).toHaveText(b.name)
  // core-044's distance for 24 and 12 teeth at module 2, and the ratio the small gear turns at.
  await expect(page.getByTestId('mesh-centre-distance')).toHaveAttribute('data-mm', '36')
  await expect(page.getByTestId('mesh-centre-distance')).toContainText('36 mm')
  await expect(page.getByTestId('mesh-ratio')).toContainText('−2 : 1')
  await expectTapTarget(page, 'mesh-commit')
  await expectTapTarget(page, 'mesh-swap')
  await expectUncovered(page, 'mesh-commit')
  await expectUncovered(page, 'mesh-swap')

  await page.getByTestId('mesh-commit').click()
  await expect.poll(async () => (await bodyById(page, b.id)).center.join(','), { timeout: 30_000 }).not.toBe(before.center.join(','))
  // The anchor never moves; the moved gear is the centre distance away and stays selected.
  expect((await bodyById(page, a.id)).center).toEqual(a.center)
  expect(planarDistance((await bodyById(page, b.id)).center, a.center)).toBeCloseTo(36, 1)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '2')
  await expect(page.getByTestId('mesh-status')).toContainText('Meshed')
  await expect(page.getByTestId('undo-button')).toHaveAttribute('data-undo-label', `Mesh ${b.name} to ${a.name}`)

  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, `meshed-${testInfo.project.name}.png`) })

  await page.keyboard.press('Escape')
  await expect(popover).toHaveCount(0)
  expect(await sharedVolumeMm3(page, [a.id, b.id])).toBeLessThan(TOUCHING_MM3)

  await page.getByTestId('undo-button').click()
  await expect.poll(async () => (await bodyById(page, b.id)).center.join(','), { timeout: 30_000 }).toBe(before.center.join(','))
  expect((await bodyById(page, a.id)).center).toEqual(a.center)
})

test('a pair of different modules shows why it cannot mesh, and Mesh stays disabled', async ({ page }) => {
  const { a, b } = await placeTwoGears(page, {
    first: { fx: 0.3, fy: 0.3 },
    second: { fx: 0.7, fy: 0.33 },
    secondFields: { moduleMm: '1.5' },
  })
  await selectInOrder(page, [a.id, b.id])
  await (await opsMember(page, 'op-mesh')).click()
  await expect(page.getByTestId('mesh-popover')).toBeVisible()
  await expect(page.getByTestId('mesh-reasons')).toContainText('Module 2 mm and 1.5 mm differ — gears only mesh with the same module.')
  await expect(page.getByTestId('mesh-commit')).toBeDisabled()
  const before = await bodyById(page, b.id)
  await page.keyboard.press('Escape')
  expect((await bodyById(page, b.id)).center).toEqual(before.center)
})

test('the second-picked gear moves even when it was dropped first, at an awkward angle; Swap swaps them', async ({ page }) => {
  const { a, b } = await placeTwoGears(page, { first: { fx: 0.28, fy: 0.35 }, second: { fx: 0.68, fy: 0.25 } })
  // Turn the first-dropped gear by hand before meshing, so its phase is nothing tidy.
  await selectInOrder(page, [a.id])
  await showInspector(page)
  await setNumber(page, 'inspector-rotation-z', '37')
  await expect.poll(async () => (await bodyById(page, a.id)).center.length).toBe(3)
  const aTurned = await bodyById(page, a.id)

  // Picked b first: b is the anchor and a — dropped first — is the one that moves.
  await selectInOrder(page, [b.id, a.id])
  await (await opsMember(page, 'op-mesh')).click()
  await expect(page.getByTestId('mesh-operand-anchor')).toHaveText(b.name)
  await expect(page.getByTestId('mesh-operand-moving')).toHaveText(a.name)

  // Swap turns the roles round in the popover only; closing it changes nothing.
  await page.getByTestId('mesh-swap').click()
  await expect(page.getByTestId('mesh-operand-anchor')).toHaveText(a.name)
  await expect(page.getByTestId('mesh-operand-moving')).toHaveText(b.name)
  await page.getByTestId('mesh-swap').click()
  await expect(page.getByTestId('mesh-operand-moving')).toHaveText(a.name)

  await expect(page.getByTestId('mesh-centre-distance')).toHaveAttribute('data-mm', '48')
  await page.getByTestId('mesh-commit').click()
  await expect.poll(async () => (await bodyById(page, a.id)).center.join(','), { timeout: 30_000 }).not.toBe(aTurned.center.join(','))
  expect((await bodyById(page, b.id)).center).toEqual(b.center)
  expect(planarDistance((await bodyById(page, a.id)).center, b.center)).toBeCloseTo(48, 1)
  await page.keyboard.press('Escape')
  expect(await sharedVolumeMm3(page, [b.id, a.id])).toBeLessThan(TOUCHING_MM3)
})
