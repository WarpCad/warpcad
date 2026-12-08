// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { test, expect } from '@playwright/test'

import { agentCall, installFakeWebMcp, registeredNames } from './support/fakeWebMcp.js'

/**
 * A turn follows its body, and a turn's angle can follow a variable (`TODO/core-118`), driven
 * against `/`, the running app.
 *
 * - **By hand.** Turn a cube with the Inspector's Rotation Z, then open History and change the
 *   Move that came before it. The cube lands where the edited Move puts it and stays turned on
 *   that spot — before, the turn swung it about the point it had been at when it was turned.
 *   The Rotate row's Edit form offers its angles and no Center, because a turn made this way is
 *   about the body's own centre.
 * - **Through an assistant** (the tool registry over the fake WebMCP, `./support/fakeWebMcp.js`):
 *   a choice, a formula reading it, and `bind_param` on the turn's Z angle. Switching the choice
 *   turns the bar, and the Inspector's Rotation Z — the readout a person sees — follows.
 *
 * Engines: all three (the viewport, the kernel and the fold are all involved). Viewports: all
 * three, a snapshot at each (`test-results/rotate-follows-body-snapshots/`).
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'rotate-follows-body-snapshots')

test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/** At phone width the sheet has two views; put the Inspector one up. */
async function showInspectorView(/** @type {import('@playwright/test').Page} */ page) {
  const tab = page.getByTestId('inspector-view-inspector')
  if (await tab.isVisible()) await tab.click()
}

/**
 * Select a body from the object list — the no-raycast route every device has.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
async function selectByName(page, name) {
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
    await expect(inspector).toHaveAttribute('data-open', 'true')
  }
  await showInspectorView(page)
  const list = page.getByTestId('object-list')
  if (!(await list.isVisible())) await page.getByTestId('inspector-objects-header').click()
  await list.getByText(name, { exact: true }).first().click()
  await expect(page.getByTestId('inspector-name')).toHaveText(name)
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 * @returns {Promise<number>}
 */
async function fieldNumber(page, testId) {
  const raw = await page.getByTestId(testId).inputValue()
  return Number(raw.replace(/[°\s]|mm/g, ''))
}

/**
 * Type a value into an Inspector number field and commit it with Enter.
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
  await expect.poll(() => fieldNumber(page, testId)).toBeCloseTo(Number(value), 3)
}

/** @param {import('@playwright/test').Page} page */
async function openHistory(page) {
  if (await page.getByTestId('timeline-panel').isVisible()) return
  await page.getByTestId('timeline-toggle').click()
  await expect(page.getByTestId('timeline-panel')).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
async function closeHistory(page) {
  if (!(await page.getByTestId('timeline-panel').isVisible())) return
  await page.getByTestId('timeline-close').click()
  await expect(page.getByTestId('timeline-panel')).toHaveCount(0)
}

/**
 * The History rows, read through the assistant's own `get_timeline` — ids only, for locating a
 * row on screen.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{ id: string, op: string }[]>}
 */
async function historyRows(page) {
  const result = await agentCall(page, 'get_timeline', {})
  return result.rows
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function openApp(page, testInfo) {
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect.poll(() => registeredNames(page)).toContain('bind_param')
  testInfo.annotations.push({ type: 'project', description: testInfo.project.name })
}

test('a turned cube stays turned on the spot when the Move before it is edited in History', async ({ page }, testInfo) => {
  await openApp(page, testInfo)
  const placed = await agentCall(page, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [20, 20, 20] }, name: 'Block' })
  expect(placed.applied?.[0]?.bodyId, JSON.stringify(placed)).toBeTruthy()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

  // By hand: a Move (Position X) and then a turn (Rotation Z), in the Inspector.
  await selectByName(page, 'Block')
  await setNumber(page, 'inspector-position-x', '20')
  await setNumber(page, 'inspector-rotation-z', '90')
  const before = { x: await fieldNumber(page, 'inspector-position-x'), y: await fieldNumber(page, 'inspector-position-y') }
  expect(before.x).toBeCloseTo(20, 3)

  const rows = await historyRows(page)
  const move = rows.find((row) => row.op === 'transform.translate')
  const turn = rows.find((row) => row.op === 'transform.rotate')
  expect(move, JSON.stringify(rows)).toBeDefined()
  expect(turn, JSON.stringify(rows)).toBeDefined()

  await openHistory(page)
  // The Rotate row offers its angles, and no Center: it turns about the body's own centre.
  await page.locator(`[data-step-id="${turn?.id}"]`).click()
  await page.getByTestId('timeline-edit').click()
  await expect(page.getByTestId('timeline-field-angles-2')).toBeVisible()
  await expect(page.locator('[data-testid^="timeline-field-center"]')).toHaveCount(0)
  await expect(page.getByTestId('timeline-field-pivot')).toHaveCount(0)
  await page.getByTestId('timeline-cancel').click()

  // Edit the Move: 30 mm further along X.
  await page.locator(`[data-step-id="${move?.id}"]`).click()
  await page.getByTestId('timeline-edit').click()
  await page.getByTestId('timeline-field-vector-0').fill('50')
  await page.getByTestId('timeline-apply').click()
  await expect(page.getByTestId('timeline-edit-form')).toHaveCount(0)
  await page.screenshot({ path: join(SNAPSHOT_DIR, `history-edit-${testInfo.project.name}.png`) })
  await closeHistory(page)

  // Where the edited Move puts it, still turned, and not swung sideways about the old spot.
  await selectByName(page, 'Block')
  await expect.poll(() => fieldNumber(page, 'inspector-position-x')).toBeCloseTo(50, 3)
  expect(await fieldNumber(page, 'inspector-position-y')).toBeCloseTo(before.y, 3)
  expect(await fieldNumber(page, 'inspector-rotation-z')).toBeCloseTo(90, 3)
  await page.screenshot({ path: join(SNAPSHOT_DIR, `turned-block-${testInfo.project.name}.png`) })
})

test('an assistant binds a turn’s angle to a choice, and the bar turns when the choice changes', async ({ page }, testInfo) => {
  await openApp(page, testInfo)
  const placed = await agentCall(page, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [40, 10, 10] }, name: 'Camera bar' })
  const barId = placed.applied?.[0]?.bodyId
  expect(barId, JSON.stringify(placed)).toBeTruthy()

  const camera = await agentCall(page, 'define_variable', {
    name: 'camera',
    kind: 'enum',
    value: 'module',
    options: [
      { value: 'module', label: 'Camera Module' },
      { value: 'hq', label: 'HQ Camera' },
    ],
  })
  expect(camera.error, JSON.stringify(camera)).toBeUndefined()
  const turnFormula = await agentCall(page, 'define_formula', { name: 'turn', formula: 'if(camera == "hq", 180, 90)', unit: 'deg' })
  expect(turnFormula.error, JSON.stringify(turnFormula)).toBeUndefined()

  const turned = await agentCall(page, 'operate', { op: 'transform.rotate', operands: [{ id: barId }], params: { deltaDeg: [0, 0, 90] } })
  const turnId = turned.applied?.[0]?.recordIds?.[0]
  expect(turnId, JSON.stringify(turned)).toBeTruthy()

  const bound = await agentCall(page, 'bind_param', { id: turnId, path: 'angles.2', name: 'turn' })
  expect(bound.error, JSON.stringify(bound)).toBeUndefined()

  await selectByName(page, 'Camera bar')
  await expect.poll(() => fieldNumber(page, 'inspector-rotation-z')).toBeCloseTo(90, 3)
  /** @param {any} scene */
  const barSize = (scene) => scene.bodies.find((/** @type {any} */ body) => body.id === barId)?.sizeMm
  expect(barSize((await agentCall(page, 'describe_scene', {})))?.slice(0, 2)).toEqual([10, 40])

  const switched = await agentCall(page, 'set_variable', { name: 'camera', value: 'hq' })
  expect(switched.error, JSON.stringify(switched)).toBeUndefined()
  await expect.poll(() => fieldNumber(page, 'inspector-rotation-z')).toBeCloseTo(180, 3)
  expect(barSize(await agentCall(page, 'describe_scene', {}))?.slice(0, 2)).toEqual([40, 10])
  await page.screenshot({ path: join(SNAPSHOT_DIR, `bound-angle-${testInfo.project.name}.png`) })
})
