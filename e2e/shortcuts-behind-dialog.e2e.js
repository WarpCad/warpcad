// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * `TODO/ui-196` — the window-level shortcuts leave the scene alone while a modal dialog is open,
 * against the running app at `/`.
 *
 * The dialog is File ▾ → Project settings, with focus on its Cancel button: not a text field, so
 * only the open-modal guard stands between the key and the scene behind the scrim.
 *
 * **Engines and viewports.** Laptop and tablet (a tablet may have a hardware keyboard; a phone is
 * not claimed), on all three engines: focus on a clicked button and Delete/Backspace differ by
 * engine, and the body count is read from the WebGL scene.
 *
 * **Seeding.** The bodies are built through the document store, as `delete-body.e2e.js` does;
 * placement is not what is under test.
 */

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.endsWith('-phone'), 'hardware keys: laptop and tablet')
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  // Playwright's WebKit still treats an unclaimed Backspace as "go back" (to about:blank), which
  // Safari does not. Added after the app's own listeners, so they see the key untouched first.
  await page.evaluate(() => window.addEventListener('keydown', (event) => event.key === 'Backspace' && event.preventDefault()))
})

/**
 * The running app's own document store, to build the scene and to read back.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(documentStore: any) => any} fn
 */
async function withDocument(page, fn) {
  const handle = await page.evaluateHandle(async () => (await window.__e2eImport('/src/stores/document.js')).useDocumentStore())
  try {
    return await handle.evaluate(fn)
  } finally {
    await handle.dispose()
  }
}

/**
 * @param {import('@playwright/test').Locator} locator
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function press(locator, testInfo) {
  if (testInfo.project.use.hasTouch) await locator.tap()
  else await locator.click()
}

/**
 * Two cubes: Cube 1 hidden from the view (so Shift+H has something to show), Cube 2 selected.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function hideOneSelectTheOther(page, testInfo) {
  await withDocument(page, (documentStore) => {
    documentStore.append({ id: 'c1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [30, 30, 30], center: [-40, 0, 15] } })
    documentStore.append({ id: 'c2', op: 'primitive.cuboid', name: 'Cube 2', params: { size: [30, 30, 30], center: [40, 0, 15] } })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  const list = page.getByTestId('object-list')
  if (!(await list.isVisible())) {
    if (await page.getByTestId('inspector-tab').isVisible()) await press(page.getByTestId('inspector-tab'), testInfo)
    if (!(await list.isVisible())) await press(page.getByTestId('inspector-objects-header'), testInfo)
  }
  await press(page.getByTestId('objects-eye-c1'), testInfo)
  await expect(page.getByTestId('scene-body-c1')).toHaveAttribute('data-view-hidden', 'true')
  await press(page.getByTestId('objects-row-c2'), testInfo)
  await expect(page.getByTestId('inspector')).toHaveAttribute('data-selected-id', 'c2')
}

/** @param {import('@playwright/test').Page} page */
async function sceneState(page) {
  return {
    records: await withDocument(page, (documentStore) => documentStore.raw.records.length),
    names: await withDocument(page, (documentStore) => documentStore.bodies.map((/** @type {any} */ b) => b.name)),
    undo: await page.getByTestId('undo-button').getAttribute('data-undo-label'),
  }
}

test('with Project settings open, none of the shortcuts touches the scene behind it', async ({ page }, testInfo) => {
  await hideOneSelectTheOther(page, testInfo)
  const before = await sceneState(page)

  await press(page.getByTestId('file-menu-button'), testInfo)
  await press(page.getByTestId('project-settings'), testInfo)
  const dialog = page.getByTestId('project-settings-dialog')
  await expect(dialog).toBeVisible()
  const cancel = page.getByTestId('project-settings-cancel')
  await cancel.focus()

  for (const key of ['Backspace', 'Delete', 'ControlOrMeta+z', 'h', 'Shift+H', 'Shift+S', 'F2', 'ControlOrMeta+o', 'ControlOrMeta+Alt+n']) {
    await page.keyboard.press(key)
    expect(await sceneState(page), `${key} left the document alone`).toEqual(before)
    await expect(page.getByTestId('scene-body-c1'), `${key}: Cube 1 stays hidden`).toHaveAttribute('data-view-hidden', 'true')
    await expect(page.getByTestId('scene-body-c2'), `${key}: Cube 2 stays visible`).not.toHaveAttribute('data-view-hidden', 'true')
    await expect(page.getByTestId('section-toggle'), `${key}: Section stays off`).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('inspector-name-input'), `${key}: no rename started`).toHaveCount(0)
    await expect(page.getByTestId('file-open-confirm'), `${key}: no Open question`).toHaveCount(0)
    await expect(cancel, `${key}: focus stays in the dialog`).toBeFocused()
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await expect(page.getByTestId('inspector')).toHaveAttribute('data-selected-id', 'c2')
})

test('with no dialog open, the same shortcuts still work', async ({ page }, testInfo) => {
  await hideOneSelectTheOther(page, testInfo)

  await page.keyboard.press('Shift+S')
  await expect(page.getByTestId('section-toggle')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Shift+S')
  await expect(page.getByTestId('section-toggle')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Shift+H')
  await expect(page.getByTestId('scene-body-c1')).not.toHaveAttribute('data-view-hidden', 'true')
  await page.keyboard.press('F2')
  await expect(page.getByTestId('inspector-name-input')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('inspector-name-input')).toHaveCount(0)
  await page.keyboard.press('Backspace')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await expect(page.getByTestId('inspector')).toHaveAttribute('data-selected-id', 'c2')
  await page.keyboard.press('h')
  await expect(page.getByTestId('scene-body-c2')).toHaveAttribute('data-view-hidden', 'true')
})
