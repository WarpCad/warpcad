// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { readZip } from '../src/core/zip.js'
import { closeLibrary, isPhone, openLibrary, pointer, sleep, usesTrustedTouch, viewportPoint } from './support/humanInput.js'

/**
 * **Share a project by link** (`TODO/io-016`, Stage 2), driven against `/` — the real root view,
 * the real Share button and sheet, and a cold open of `/#/share/v1/…` in a **fresh browser
 * context** (no IndexedDB, no service worker), the way a link from a text message opens.
 *
 * This spec is also the **cold-link contract**: once a share link is in someone's Messages it is
 * a public URL, like `testing-012`'s `#/help/<slug>`, and it must mount at boot. `perf-003`
 * (deferring code not used at boot) is directly at risk of breaking it, and points here.
 *
 * The five cases the task names:
 *   1. build a cube and a sphere, **Share → Copy link**, open the link in a fresh context: both
 *      bodies are in the Shared view and the editor chrome is absent;
 *   2. **Make my own copy to edit**: the editor holds both, and editing works;
 *   3. a context that already has a saved session: opening a link leaves the autosave record
 *      byte-identical, and the copy button asks the existing **Replace the project?** question;
 *   4. a truncated link shows the "looks incomplete" screen, not the editor;
 *   5. a link for the project already open offers **Merge their changes**, not Replace.
 * Plus: the empty-scene precondition, `#/help/<slug>` and `#/share/…` coexisting, a touch orbit in
 * the Shared view (`ui-072`'s re-run) and no horizontal scroll at any width.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`, Browser Support / Responsive Layout)
 *
 * **All three engines and all three viewports**: it touches IndexedDB, WebGL, touch input and
 * `CompressionStream`, and WebKit is where an iPhone receiving the link lives. A snapshot of the
 * Share sheet and of the Shared view is written at each project
 * (`test-results/share-link-snapshots/`) for a person to look at — a pixel baseline of a WebGL
 * scene is not stable across engines, so the layout claims are measured instead.
 *
 * The clipboard and `navigator.share` are mocked at the boundary (`CLAUDE.md`): the page's
 * `writeText` records what it was given, and `navigator.share` is removed, so **Copy link** is
 * the route in every engine, except in the one test that stubs Send….
 *
 * Driven by hand (not here): `TODO/ACCEPTANCE.md` scenario 29, on a real iPhone receiving the
 * link in Messages.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'share-link-snapshots')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/** The clipboard and the OS share sheet, at the boundary. */
const MOCK_BOUNDARY = () => {
  /** @type {any} */ (window).__copied = []
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (/** @type {string} */ text) => /** @type {any} */ (window).__copied.push(text) },
  })
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined })
}

/** Drop points: on a phone the Library sheet covers the lower half and the toolbar the top-left. */
const DROPS = (/** @type {import('@playwright/test').TestInfo} */ info) =>
  isPhone(info) ? { a: [0.3, 0.22], b: [0.7, 0.2], c: [0.5, 0.26] } : { a: [0.3, 0.45], b: [0.62, 0.38], c: [0.48, 0.62] }

/** @param {import('@playwright/test').Page} page @param {number} count */
const expectBodyCount = (page, count) => expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(count))

/** @param {import('@playwright/test').Page} page */
async function openApp(page, path = '/') {
  await page.addInitScript(MOCK_BOUNDARY)
  await page.goto(path)
}

/** @param {import('@playwright/test').Page} page */
async function editorReady(page) {
  await expect(page.getByTestId('app-header')).toBeVisible()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
}

/**
 * A fresh browser context — its own IndexedDB, no service worker — at the same size as the test's.
 *
 * @param {import('@playwright/test').Browser} browser
 * @param {import('@playwright/test').TestInfo} info
 * @param {string | undefined} baseURL
 */
async function freshContext(browser, info, baseURL) {
  return browser.newContext({
    baseURL,
    viewport: info.project.use.viewport,
    hasTouch: info.project.use.hasTouch,
    serviceWorkers: 'block',
  })
}

/**
 * Place a Cube and a Sphere by dragging them out of the Library, at human pace.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Awaited<ReturnType<typeof pointer>>} input
 * @param {import('@playwright/test').TestInfo} info
 * @param {string[]} [ops]
 */
async function placeShapes(page, input, info, ops = ['primitive.cuboid', 'primitive.sphere']) {
  const drops = DROPS(info)
  const at = [drops.a, drops.b, drops.c]
  const before = Number(await page.getByTestId('viewport').getAttribute('data-body-count'))
  await openLibrary(page, input.press)
  for (const [index, op] of ops.entries()) {
    const p = await viewportPoint(page, at[index][0], at[index][1])
    await input.dragRow(page.getByTestId(`library-row-${op}`), p.x, p.y)
  }
  await expectBodyCount(page, before + ops.length)
  await closeLibrary(page, input.press)
}

/**
 * **Share → Copy link**, and the link's hash (`#/share/v1/…`) from what reached the clipboard.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Awaited<ReturnType<typeof pointer>>} input
 */
async function copyLink(page, input) {
  await openShareSheet(page, input)
  await expect(page.getByTestId('share-copy')).toBeEnabled()
  await expect(page.getByTestId('share-send')).toHaveCount(0)
  await expect(page.getByTestId('share-disclosure')).toHaveText(
    "Anyone with this link can open and copy this project, including its notes. It can't be taken back.",
  )
  await input.press(page.getByTestId('share-copy'))
  await expect(page.getByTestId('share-toast')).toHaveText(/^Link copied, \d+\.\d KB$/)
  await expect(page.getByTestId('share-sheet')).toHaveCount(0)
  const copied = await page.evaluate(() => /** @type {any} */ (window).__copied.at(-1))
  expect(copied).toMatch(/^Here's a model I made in WarpCad: .+\nhttps:\/\/app\.warpcad\.com\/#\/share\/v1\/[A-Za-z0-9_-]+$/)
  return /** @type {string} */ (copied).slice(copied.indexOf('#'))
}

/** The stored autosave record, read straight from IndexedDB (`src/storage/indexeddb.js`). @param {import('@playwright/test').Page} page */
const readAutosave = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('warpcad')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          if (!db.objectStoreNames.contains('projects')) return resolve(null)
          const get = db.transaction('projects', 'readonly').objectStore('projects').get('autosave')
          get.onsuccess = () => {
            resolve(get.result ?? null)
            db.close()
          }
          get.onerror = () => reject(get.error)
        }
      }),
  )

/** No page-level horizontal scroll at this width (`CLAUDE.md`, Responsive Layout). @param {import('@playwright/test').Page} page */
async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

/**
 * The header row itself fits: the page not scrolling is not enough, because the bar clips (Firefox
 * also counts the bar's end padding), and a clipped Assistant button is just as unreachable.
 *
 * @param {import('@playwright/test').Page} page
 */
async function expectHeaderFits(page) {
  const bar = await page.getByTestId('app-header').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
  expect(bar.scroll, 'the header row is wider than the header').toBeLessThanOrEqual(bar.client)
  const width = /** @type {{ width: number }} */ (page.viewportSize()).width
  // The Assistant button, or on a phone with the live bridge the grouped AI menu trigger (`ui-078`).
  for (const locator of [page.getByTestId('assistant-button').or(page.getByTestId('ai-menu-button')), page.getByTestId('file-menu-button')]) {
    const id = 'header control'
    const box = await locator.boundingBox()
    expect(box && box.x + box.width, `${id} is pushed off the row`).toBeLessThanOrEqual(width)
  }
}

/**
 * Open the Share sheet: the header's Share button, or **File ▾ → Share…** where the button is not
 * in the row (the dev host's phone header, which its Live MCP entry fills).
 *
 * @param {import('@playwright/test').Page} page
 * @param {Awaited<ReturnType<typeof pointer>>} input
 */
async function openShareSheet(page, input) {
  const button = page.getByTestId('share-open')
  if (await button.isVisible()) {
    await input.press(button)
  } else {
    await input.press(page.getByTestId('file-menu-button'))
    await input.press(page.getByTestId('file-share'))
  }
  await expect(page.getByTestId('share-sheet')).toBeVisible()
}

/** The editor's chrome — none of it may be in the Shared view. @param {import('@playwright/test').Page} page */
async function expectNoEditorChrome(page) {
  for (const testid of ['app-header', 'library-panel', 'inspector', 'timeline-panel', 'file-menu-button', 'share-open', 'operations-toolbar', 'assistant-button', 'transform-gizmo']) {
    await expect(page.getByTestId(testid), `${testid} is in the Shared view`).toHaveCount(0)
  }
}

/**
 * Drag across the canvas — trusted touch where the engine has it, a mouse otherwise.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} info
 */
async function dragCanvas(page, info) {
  const from = await viewportPoint(page, 0.4, 0.5)
  const to = await viewportPoint(page, 0.7, 0.55)
  if (usesTrustedTouch(info)) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 1 }] })
    for (let i = 1; i <= 12; i += 1) {
      const t = i / 12
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, id: 1 }] })
      await sleep(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (let i = 1; i <= 12; i += 1) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12)
      await sleep(16)
    }
    await page.mouse.up()
  }
}

/**
 * A link made in the page by the app's own encoder, for a project with a cube and a sphere.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
function makeLinkHash(page, name) {
  return page.evaluate(async (title) => {
    const { createDocument } = await window.__e2eImport('/src/core/document.js')
    const { serializeProject } = await window.__e2eImport('/src/core/project.js')
    const { parseNdjson } = await window.__e2eImport('/src/core/ndjson.js')
    const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
    const doc = createDocument()
    doc.append({ id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [-15, 0, 10] } }, { origin: 'local' })
    doc.append({ id: 'sphere-1', op: 'primitive.sphere', name: 'Sphere 1', params: { diameter: 20, center: [15, 0, 10] } }, { origin: 'local' })
    const url = await encodeShareLink(parseNdjson(serializeProject(doc)).records, { name: title })
    return url.slice(url.indexOf('#'))
  }, name)
}

test.describe('share a project by link', () => {
  test('1. build a cube and a sphere, Copy link, open it cold: both bodies, no editor chrome', { tag: '@smoke' }, async ({ page, browser, baseURL }, info) => {
    await openApp(page)
    await editorReady(page)
    const input = await pointer(page, info)

    // Precondition: an empty scene has Share, dimmed, with the reason — beside it at laptop width,
    // in the sheet a tap opens below that (the header has no room for the words).
    const share = page.getByTestId('share-open')
    await expect(share).toHaveAttribute('aria-disabled', 'true')
    await expect(page.getByTestId('share-reason')).toHaveText('Add a shape first')
    if (info.project.name.endsWith('-laptop')) await expect(page.getByTestId('share-reason')).toBeVisible()
    if (await share.isVisible()) {
      await input.press(share)
      await expect(page.getByTestId('share-empty')).toBeVisible()
      await expect(page.getByTestId('share-copy')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('share-sheet')).toHaveCount(0)
    } else {
      // The dev host's phone header: File ▾ → Share…, dimmed with the same reason.
      await input.press(page.getByTestId('file-menu-button'))
      await expect(page.getByTestId('file-share-reason')).toHaveText('Add a shape first')
      await page.keyboard.press('Escape')
    }
    await expectHeaderFits(page)

    await placeShapes(page, input, info)
    await expect(share).not.toHaveAttribute('aria-disabled', 'true')
    await expectNoHorizontalScroll(page)
    await expectHeaderFits(page)

    // The sheet, then a snapshot of it, then Copy link.
    await openShareSheet(page, input)
    await expect(page.getByTestId('share-name')).toHaveValue('Untitled')
    await page.getByTestId('share-name').fill('Phone stand')
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-share-sheet.png`) })
    await page.keyboard.press('Escape')
    const hash = await copyLink(page, input)

    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      await openApp(other, `/${hash}`)
      const view = other.getByTestId('shared-view')
      await expect(view).toHaveAttribute('data-state', 'ready')
      await expect(other.getByTestId('shared-title')).toHaveText('Phone stand')
      await expect(other.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
      await expectBodyCount(other, 2)
      const ops = await other.$$eval('[data-testid="scene-bodies"] li', (nodes) => nodes.map((n) => n.getAttribute('data-body-op')).sort())
      expect(ops).toEqual(['primitive.cuboid', 'primitive.sphere'])
      await expect(other.getByTestId('navigation-chrome')).toBeVisible()
      await expect(other.getByTestId('orientation-gizmo')).toBeVisible()
      await expect(other.getByTestId('shared-copy')).toBeVisible()
      await expect(other.getByTestId('shared-save-file')).toBeVisible()
      // A long link has no gist behind it, so nothing to view on GitHub (`TODO/ui-171`).
      await expect(other.getByTestId('shared-gist-link')).toHaveCount(0)
      await expectNoEditorChrome(other)
      // The address bar no longer carries the project.
      expect(new URL(other.url()).hash).toBe('')
      await expectNoHorizontalScroll(other)

      // `ui-072` re-run: a drag turns the model; tapping a body selects nothing.
      const azimuth = await other.getByTestId('viewport').getAttribute('data-camera-azimuth')
      await dragCanvas(other, info)
      await expect(other.getByTestId('viewport')).not.toHaveAttribute('data-camera-azimuth', String(azimuth))
      const centre = await viewportPoint(other, 0.5, 0.5)
      await other.mouse.click(centre.x, centre.y)
      await expect(other.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
      // No selection box either: no Select mode, and a Ctrl-drag box selects nothing (it would be
      // judged against the hidden live document).
      await expect(other.getByTestId('nav-mode-select')).toHaveCount(0)
      const corner = await viewportPoint(other, 0.1, 0.15)
      const across = await viewportPoint(other, 0.9, 0.7)
      await other.keyboard.down('Control')
      await other.mouse.move(corner.x, corner.y)
      await other.mouse.down()
      await other.mouse.move(across.x, across.y, { steps: 8 })
      await other.mouse.up()
      await other.keyboard.up('Control')
      await expect(other.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')

      // The action is in the thumb zone at phone width, beside the title from 641px.
      const action = await other.getByTestId('shared-copy').boundingBox()
      const title = await other.getByTestId('shared-title').boundingBox()
      const size = other.viewportSize()
      if (!action || !title || !size) throw new Error('missing boxes')
      expect(action.height).toBeGreaterThanOrEqual(44)
      if (isPhone(info)) {
        expect(action.y).toBeGreaterThan(size.height * 0.75)
        expect(action.width).toBeGreaterThan(size.width - 40)
      } else {
        expect(action.y).toBeLessThan(title.y + title.height + 40)
      }
      await other.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-shared-view.png`) })
    } finally {
      await context.close()
    }
  })

  test('2. Make my own copy to edit: the editor holds both, and editing works', async ({ page, browser, baseURL }, info) => {
    await openApp(page)
    await editorReady(page)
    const hash = await makeLinkHash(page, 'Phone stand')
    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      await openApp(other, `/${hash}`)
      await expect(other.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      const input = await pointer(other, info)
      await input.press(other.getByTestId('shared-copy'))
      // A first-time visitor (empty IndexedDB) is asked nothing.
      await expect(other.getByTestId('file-open-confirm')).toHaveCount(0)
      await editorReady(other)
      await expectBodyCount(other, 2)
      await expect(other.getByTestId('shared-view')).toHaveCount(0)
      // Editing works: a third shape, and it autosaves.
      await placeShapes(other, input, info, ['primitive.cylinder'])
      await expect(other.getByTestId('save-status')).toHaveAttribute('data-tone', 'saved', { timeout: 8000 })
      const stored = /** @type {any} */ (await readAutosave(other))
      expect(stored?.text).toContain('primitive.cylinder')
      await expectNoHorizontalScroll(other)
      await expectHeaderFits(other)

      // `#/help/<slug>` and `#/share/…` coexist: a help link opens Help after a share was loaded…
      await other.evaluate(() => {
        window.location.hash = '#/help/save-load'
      })
      await expect(other.getByTestId('help-sheet')).toBeVisible()
      await other.getByTestId('help-close').click()
      await expect(other.getByTestId('help-sheet')).toHaveCount(0)
      // …and a share link pasted into the open tab opens the Shared view again.
      await other.evaluate((next) => {
        window.location.hash = next
      }, hash)
      await expect(other.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      await expect(other.getByTestId('help-sheet')).toHaveCount(0)
    } finally {
      await context.close()
    }
  })

  test('3. a saved session is untouched by opening a link, and the copy asks Replace the project?', async ({ page, browser, baseURL }, info) => {
    const context = await freshContext(browser, info, baseURL)
    try {
      const mine = await context.newPage()
      await openApp(mine)
      await editorReady(mine)
      const input = await pointer(mine, info)
      await placeShapes(mine, input, info, ['primitive.cylinder'])
      await expect(mine.getByTestId('save-status')).toHaveAttribute('data-tone', 'saved', { timeout: 8000 })
      const before = await readAutosave(mine)
      expect(before).not.toBeNull()
      const hash = await makeLinkHash(mine, 'Their project')
      await mine.close()

      const viewer = await context.newPage()
      await openApp(viewer, `/${hash}`)
      await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      // Longer than the autosave debounce, then everything that would flush: hidden, then back.
      await sleep(1200)
      await viewer.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
        document.dispatchEvent(new Event('visibilitychange'))
        window.dispatchEvent(new Event('pagehide'))
      })
      await sleep(400)
      expect(await readAutosave(viewer)).toEqual(before)

      // The hidden live session has a body: a Ctrl-drag box over the whole view still selects nothing.
      const corner = await viewportPoint(viewer, 0.05, 0.1)
      const across = await viewportPoint(viewer, 0.95, 0.75)
      await viewer.keyboard.down('Control')
      await viewer.mouse.move(corner.x, corner.y)
      await viewer.mouse.down()
      await viewer.mouse.move(across.x, across.y, { steps: 8 })
      await viewer.mouse.up()
      await viewer.keyboard.up('Control')
      await expect(viewer.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')

      const vinput = await pointer(viewer, info)
      await vinput.press(viewer.getByTestId('shared-copy'))
      const confirm = viewer.getByTestId('file-open-confirm')
      await expect(confirm).toBeVisible()
      await expect(confirm).toContainText('Replace the project?')
      await expect(viewer.getByTestId('file-open-confirm-save')).toBeVisible()
      await vinput.press(viewer.getByTestId('file-open-confirm-cancel'))
      await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      expect(await readAutosave(viewer)).toEqual(before)
    } finally {
      await context.close()
    }
  })

  test('4. a truncated link shows the "looks incomplete" screen, not the editor', async ({ page, browser, baseURL }, info) => {
    await openApp(page)
    await editorReady(page)
    const hash = await makeLinkHash(page, 'Phone stand')
    const truncated = hash.slice(0, Math.floor(hash.length * 0.6))
    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      await openApp(other, `/${truncated}`)
      await expect(other.getByTestId('shared-incomplete')).toBeVisible()
      await expect(other.getByTestId('shared-incomplete')).toContainText('This link looks incomplete')
      await expect(other.getByTestId('viewport')).toHaveCount(0)
      await expect(other.getByTestId('app-header')).toHaveCount(0)
      await expectNoHorizontalScroll(other)
      const input = await pointer(other, info)
      await input.press(other.getByTestId('shared-start'))
      await editorReady(other)
      await expectBodyCount(other, 0)
      expect(new URL(other.url()).hash).toBe('')
    } finally {
      await context.close()
    }
  })

  test('5. a link for the project already open offers Merge their changes, not Replace', async ({ page }, info) => {
    await openApp(page)
    await editorReady(page)
    const input = await pointer(page, info)
    await placeShapes(page, input, info, ['primitive.cuboid'])
    await expect(page.getByTestId('save-status')).toHaveAttribute('data-tone', 'saved', { timeout: 8000 })
    // The sender's newer copy of this same project: edited on another device (another replica,
    // the same project id) with a sphere added, then shared.
    const hash = await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const { createDocument } = await window.__e2eImport('/src/core/document.js')
      const { parseProject, serializeProject } = await window.__e2eImport('/src/core/project.js')
      const { parseNdjson } = await window.__e2eImport('/src/core/ndjson.js')
      const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
      const parsed = parseProject(serializeProject(useDocumentStore().raw))
      const elsewhere = createDocument({ resolution: parsed.resolution })
      elsewhere.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed.merge === undefined ? {} : { merge: parsed.merge })
      elsewhere.append({ id: 'their-sphere', op: 'primitive.sphere', name: 'Sphere 1', params: { diameter: 20, center: [40, 0, 10] } }, { origin: 'local' })
      const url = await encodeShareLink(parseNdjson(serializeProject(elsewhere)).records, { name: 'Phone stand v2' })
      return url.slice(url.indexOf('#'))
    })
    await expectBodyCount(page, 1)

    // Opened in the tab that already has the project (a link pasted into the address bar).
    await page.evaluate((next) => {
      window.location.hash = next
    }, hash)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await expectBodyCount(page, 2)
    await input.press(page.getByTestId('shared-copy'))
    const confirm = page.getByTestId('file-open-confirm')
    await expect(confirm).toBeVisible()
    await expect(confirm).toContainText('Merge their changes?')
    await expect(page.getByTestId('file-open-confirm-replace')).toHaveText('Open theirs instead')
    await expect(page.getByTestId('file-open-confirm-save')).toHaveCount(0)
    await input.press(page.getByTestId('file-open-confirm-merge'))
    await editorReady(page)
    await expectBodyCount(page, 2)
    await expect(page.getByTestId('merge-toast')).toBeVisible()
    await expect(page.getByTestId('merge-toast-text')).toContainText('Phone stand v2')
    await expect(page.getByTestId('merge-undo')).toBeVisible()
  })

  test('5b. the copy replaces the open project, so Save asks where instead of writing over its file (TODO/io-055)', async ({ page }, info) => {
    test.skip(!info.project.name.startsWith('chromium'), 'File System Access is Chromium only; the other engines download')
    // Each picker call hands out a new file; `__files` records what was written to each.
    await page.addInitScript(() => {
      const files = (/** @type {any} */ (window).__files = [])
      Object.defineProperty(window, 'showOpenFilePicker', { configurable: true, value: async () => [] })
      Object.defineProperty(window, 'showSaveFilePicker', {
        configurable: true,
        value: async () => {
          const file = { name: `file-${files.length + 1}.warpcad`, writes: /** @type {string[]} */ ([]) }
          files.push(file)
          return {
            name: file.name,
            createWritable: async () => ({ write: async (/** @type {string} */ text) => void file.writes.push(text), close: async () => {} }),
          }
        },
      })
    })
    await openApp(page)
    await editorReady(page)
    const input = await pointer(page, info)
    await placeShapes(page, input, info, ['primitive.cylinder'])
    const written = () => page.evaluate(() => /** @type {any} */ (window).__files.map((file) => file.writes.length))
    const save = async () => {
      await input.press(page.getByTestId('file-menu-button'))
      await input.press(page.getByTestId('file-save').first())
    }
    await save()
    await expect.poll(written).toEqual([1])

    const hash = await makeLinkHash(page, 'Their project')
    await page.evaluate((next) => {
      window.location.hash = next
    }, hash)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await input.press(page.getByTestId('shared-copy'))
    await input.press(page.getByTestId('file-open-confirm-replace'))
    await editorReady(page)
    await expectBodyCount(page, 2)

    await save()
    await expect.poll(written).toEqual([1, 1])
  })

  test('6. the project description opens as a popup over the model; View the model dismisses it, About brings it back; no description, no popup (ui-091)', async ({ page, browser, baseURL }, info) => {
    test.setTimeout(120_000)
    await openApp(page)
    await editorReady(page)
    const input = await pointer(page, info)
    await placeShapes(page, input, info)

    // The sender's hint before there is a description, then File ▾ → Project settings… → Description.
    await openShareSheet(page, input)
    await expect(page.getByTestId('description-hint-text')).toHaveText('Add a description for the people you are sending this to')
    await expect(page.getByTestId('description-hint-edit')).toHaveText('Add…')
    // Add… closes the sheet and opens Project settings.
    await input.press(page.getByTestId('description-hint-edit'))
    await expect(page.getByTestId('share-sheet')).toHaveCount(0)
    await expect(page.getByTestId('project-settings-dialog')).toBeVisible()
    await page.getByTestId('project-settings-description').fill('Fan duct for a **120 mm** fan to a 40 mm hose.\n\n- Print the three parts upright\n- The elbow needs *supports*')
    await input.press(page.getByTestId('project-settings-save'))
    await expect(page.getByTestId('project-settings-dialog')).toHaveCount(0)

    await openShareSheet(page, input)
    await expect(page.getByTestId('description-hint-line')).toHaveText('Fan duct for a 120 mm fan to a 40 mm hose.')
    await expect(page.getByTestId('description-hint-edit')).toHaveText('Edit…')
    // The button's layout height (`offsetHeight`), not `boundingBox()`: that comes back through the
    // browser's float32 pipeline and read 43.999969 for a button laid out at exactly 44px.
    expect(await page.getByTestId('description-hint-edit').evaluate((el) => /** @type {HTMLElement} */ (el).offsetHeight)).toBeGreaterThanOrEqual(44)
    await expectNoHorizontalScroll(page)
    await page.keyboard.press('Escape')
    const hash = await copyLink(page, input)

    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      await openApp(other, `/${hash}`)
      await expect(other.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      // It opens itself: the reader has done nothing yet.
      const popup = other.getByTestId('shared-about')
      await expect(popup).toBeVisible()
      await expect(popup).toHaveAttribute('role', 'dialog')
      await expect(popup).toHaveAttribute('aria-modal', 'true')
      await expect(other.getByTestId('shared-about-text').locator('strong')).toHaveText('120 mm')
      await expect(other.getByTestId('shared-about-text').locator('li')).toHaveCount(2)
      await expect(other.getByTestId('shared-about-close')).toBeFocused()
      await expectNoHorizontalScroll(other)
      await other.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-shared-about-popup.png`) })

      // A finger can dismiss it; the model is there underneath; About brings it back; Esc dismisses.
      const tapTarget = await other.getByTestId('shared-about-close').boundingBox()
      expect(tapTarget?.height ?? 0).toBeGreaterThanOrEqual(44)
      const reader = await pointer(other, info)
      await reader.press(other.getByTestId('shared-about-close'))
      await expect(popup).toHaveCount(0)
      await expect(other.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
      await expectBodyCount(other, 2)
      await expect(other.getByTestId('shared-about-open')).toBeFocused()
      await reader.press(other.getByTestId('shared-about-open'))
      await expect(popup).toBeVisible()
      await other.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      // Opening a link never wrote the reader's storage.
      expect(await readAutosave(other)).toBeNull()
    } finally {
      await context.close()
    }

    // A project with no description: no popup and no About button.
    const plain = await freshContext(browser, info, baseURL)
    try {
      const page2 = await plain.newPage()
      await openApp(page2)
      await editorReady(page2)
      const noText = await makeLinkHash(page2, 'Plain')
      await page2.goto(`/${noText}`)
      await expect(page2.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      await expect(page2.getByTestId('shared-about')).toHaveCount(0)
      await expect(page2.getByTestId('shared-about-open')).toHaveCount(0)
    } finally {
      await plain.close()
    }
  })

  test('Send… hands the OS share sheet a message and the link; cancelling it says nothing', async ({ page }, info) => {
    await page.addInitScript(() => {
      /** @type {any} */ (window).__shared = []
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (/** @type {any} */ data) => {
          /** @type {any} */ (window).__shared.push(data)
          if (/** @type {any} */ (window).__cancelShare) throw new DOMException('cancelled', 'AbortError')
        },
      })
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    })
    await page.goto('/')
    await editorReady(page)
    const input = await pointer(page, info)
    await placeShapes(page, input, info, ['primitive.cuboid'])

    await page.evaluate(() => {
      /** @type {any} */ (window).__cancelShare = true
    })
    await openShareSheet(page, input)
    await page.getByTestId('share-name').fill('Phone stand')
    await expect(page.getByTestId('share-send')).toBeEnabled()
    await input.press(page.getByTestId('share-send'))
    await expect(page.getByTestId('share-problem')).toHaveCount(0)
    await expect(page.getByTestId('share-sheet')).toBeVisible()

    await page.evaluate(() => {
      /** @type {any} */ (window).__cancelShare = false
    })
    await input.press(page.getByTestId('share-send'))
    await expect(page.getByTestId('share-sheet')).toHaveCount(0)
    const shared = await page.evaluate(() => /** @type {any} */ (window).__shared.at(-1))
    expect(shared.title).toBe('Phone stand')
    expect(shared.text).toBe("Here's a model I made in WarpCad: Phone stand")
    expect(shared.url).toMatch(/^https:\/\/app\.warpcad\.com\/#\/share\/v1\//)
  })
})

/**
 * **Export STL… from the Shared view** (`TODO/ui-166`): a visitor downloads parts without making
 * a copy. All three engines and viewports (WebGL, the export worker, downloads, touch).
 */

const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [-30, 0, 10] } }
const CYLINDER = { id: 'cyl-1', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 40, height: 20, center: [20, 0, 10] } }

/**
 * A link to a project made of these records, by the app's own encoder.
 *
 * @param {import('@playwright/test').Page} page An app page.
 * @param {object[]} records
 * @param {{ hide?: string[], name?: string }} [options]
 */
function linkTo(page, records, { hide = [], name = 'Closet fan duct' } = {}) {
  return page.evaluate(
    async ([list, hidden, title]) => {
      const { createDocument } = await window.__e2eImport('/src/core/document.js')
      const { serializeProject } = await window.__e2eImport('/src/core/project.js')
      const { parseNdjson } = await window.__e2eImport('/src/core/ndjson.js')
      const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
      const doc = createDocument({ resolution: 'normal' })
      for (const record of list) doc.append(record, { origin: 'local' })
      for (const id of hidden) doc.setViewHidden(id, { hidden: true }, { origin: 'local' })
      const url = await encodeShareLink(parseNdjson(serializeProject(doc)).records, { name: title })
      return url.slice(url.indexOf('#'))
    },
    /** @type {const} */ ([records, hide, name]),
  )
}

/**
 * Open a link cold, in a fresh context, with its parts on screen.
 *
 * @param {{ page: import('@playwright/test').Page, browser: import('@playwright/test').Browser, baseURL?: string }} fixtures
 * @param {import('@playwright/test').TestInfo} info
 * @param {object[]} records
 * @param {{ hide?: string[], name?: string, init?: () => void }} [options]
 */
async function openShared({ page, browser, baseURL }, info, records, options = {}) {
  await openApp(page)
  await editorReady(page)
  const hash = await linkTo(page, records, options)
  const context = await freshContext(browser, info, baseURL)
  const viewer = await context.newPage()
  if (options.init) await viewer.addInitScript(options.init)
  await openApp(viewer, `/${hash}`)
  await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
  await expect(viewer.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  return { context, viewer, input: await pointer(viewer, info) }
}

/** @param {import('@playwright/test').Page} page @param {string} name */
const partRow = (page, name) => page.getByTestId('shared-export-part').filter({ hasText: name })

/**
 * Press **Export** and take the file the browser gets.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Awaited<ReturnType<typeof pointer>>} input
 */
async function exportDownload(page, input) {
  const waiting = page.waitForEvent('download')
  await input.press(page.getByTestId('shared-export-commit'))
  const download = await waiting
  const bytes = new Uint8Array(readFileSync(await download.path()))
  await expect(page.getByTestId('shared-export')).toHaveCount(0)
  return { name: download.suggestedFilename(), bytes }
}

/** The triangles of a binary STL. @param {Uint8Array} bytes */
function stlTriangles(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(80, true)
  expect(bytes.byteLength).toBe(84 + count * 50)
  return Array.from({ length: count }, (_, t) =>
    [0, 1, 2].map((v) => [0, 1, 2].map((axis) => view.getFloat32(84 + t * 50 + 12 + v * 12 + axis * 4, true))),
  )
}

/** Edges not shared by exactly two triangles running opposite ways. @param {number[][][]} triangles */
function openEdges(triangles) {
  const edges = new Map()
  for (const triangle of triangles) {
    const ids = triangle.map((vertex) => vertex.map((value) => Math.round(value * 1000)).join(','))
    for (let i = 0; i < 3; i += 1) {
      const [from, to] = [ids[i], ids[(i + 1) % 3]]
      if (from === to) continue
      const forward = from < to
      const key = forward ? `${from}|${to}` : `${to}|${from}`
      const entry = edges.get(key) ?? { uses: 0, net: 0 }
      edges.set(key, { uses: entry.uses + 1, net: entry.net + (forward ? 1 : -1) })
    }
  }
  return [...edges.values()].filter(({ uses, net }) => uses !== 2 || net !== 0).length
}

/** Every control of the sheet is a 44px target. @param {import('@playwright/test').Page} page */
async function expectTapTargets(page) {
  const sheet = page.getByTestId('shared-export')
  const targets = sheet.locator('button, select, [data-testid="shared-export-part"], [data-testid^="shared-export-layout-"]')
  for (const target of await targets.all()) {
    const box = await target.boundingBox()
    const label = await target.evaluate((el) => el.getAttribute('data-testid') ?? el.textContent)
    expect(box?.height, `${label} is short`).toBeGreaterThanOrEqual(43.5)
    expect(box?.width, `${label} is narrow`).toBeGreaterThanOrEqual(43.5)
  }
}

test.describe('export STL from the shared view', () => {
  test('one part at Print: only it is written, finer than Same as design, closed and 40 mm across', async ({ page, browser, baseURL }, info) => {
    const { context, viewer, input } = await openShared({ page, browser, baseURL }, info, [CUBE, CYLINDER])
    try {
      await input.press(viewer.getByTestId('shared-export-open'))
      await expect(viewer.getByTestId('shared-export-summary')).toHaveText('Exports 2 parts as closet-fan-duct-stl.zip')
      await expect(viewer.getByTestId('shared-export-resolution')).toHaveValue('print')
      await viewer.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-shared-export.png`) })
      await expectTapTargets(viewer)
      await expectNoHorizontalScroll(viewer)
      await input.press(viewer.getByTestId('shared-export-none'))
      await expect(viewer.getByTestId('shared-export-blocked')).toHaveText('Tick a part to export')
      await expect(viewer.getByTestId('shared-export-commit')).toBeDisabled()
      await input.press(partRow(viewer, 'Cylinder 1'))
      await expect(viewer.getByTestId('viewport')).toHaveAttribute('data-hover-bodies', 'cyl-1')
      await expect(viewer.getByTestId('shared-export-summary')).toHaveText('Exports Cylinder 1 as cylinder-1.stl')
      const atPrint = await exportDownload(viewer, input)
      expect(atPrint.name).toBe('cylinder-1.stl')
      await expect(viewer.getByTestId('shared-status')).toHaveText(/^Exported cylinder-1\.stl — [\d,]+ triangles$/)
      await expect(viewer.getByTestId('viewport')).toHaveAttribute('data-hover-bodies', '')
      const fine = stlTriangles(atPrint.bytes)
      const xs = fine.flat().map((vertex) => vertex[0])
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(40, 3)
      expect(openEdges(fine)).toBe(0)

      await input.press(viewer.getByTestId('shared-export-open'))
      await input.press(partRow(viewer, 'Cube 1'))
      await viewer.getByTestId('shared-export-resolution').selectOption('design')
      const asDesign = await exportDownload(viewer, input)
      expect(fine.length).toBeGreaterThan(stlTriangles(asDesign.bytes).length)

      // Tapping the model still selects nothing, and nothing was stored (io-016).
      await input.press(viewer.getByTestId('viewport'))
      await expect(viewer.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
      expect(await readAutosave(viewer)).toBeNull()
    } finally {
      await context.close()
    }
  })

  test('both parts: one closed STL each in a zip, or both in one file', async ({ page, browser, baseURL }, info) => {
    const { context, viewer, input } = await openShared({ page, browser, baseURL }, info, [CUBE, CYLINDER])
    try {
      await input.press(viewer.getByTestId('shared-export-open'))
      const zip = await exportDownload(viewer, input)
      expect(zip.name).toBe('closet-fan-duct-stl.zip')
      const files = readZip(zip.bytes)
      expect(files.map((file) => file.name)).toEqual(['cube-1.stl', 'cylinder-1.stl'])
      for (const file of files) expect(openEdges(stlTriangles(file.bytes))).toBe(0)

      await input.press(viewer.getByTestId('shared-export-open'))
      await input.press(viewer.getByTestId('shared-export-layout-combined'))
      const one = await exportDownload(viewer, input)
      expect(one.name).toBe('warpcad-scene.stl')
      expect(stlTriangles(one.bytes).length).toBe(files.reduce((sum, file) => sum + stlTriangles(file.bytes).length, 0))
    } finally {
      await context.close()
    }
  })

  test('a part hidden in the view starts unticked and stays out; a split part offers Print pieces', async ({ page, browser, baseURL }, info) => {
    const bar = { id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [300, 20, 20], center: [150, 60, 10] } }
    const split = { id: 'split-1', op: 'modify.splitWithJoint', target: 'bar', supersedes: 'bar', params: { axis: 'x', offsetMm: 150, joint: 'dowel', clearanceMm: 0.2 } }
    const { context, viewer, input } = await openShared({ page, browser, baseURL }, info, [CUBE, CYLINDER, bar, split], { hide: ['cyl-1'] })
    try {
      await input.press(viewer.getByTestId('shared-export-open'))
      await expect(partRow(viewer, 'Cylinder 1')).toContainText('hidden in the view')
      await expect(partRow(viewer, 'Cylinder 1').locator('input')).not.toBeChecked()
      const zip = await exportDownload(viewer, input)
      expect(readZip(zip.bytes).map((file) => file.name)).not.toContain('cylinder-1.stl')
      expect(readZip(zip.bytes)).toHaveLength(2)

      await input.press(viewer.getByTestId('shared-export-open'))
      await input.press(viewer.getByTestId('shared-export-layout-pieces'))
      const pieces = await exportDownload(viewer, input)
      expect(pieces.name).toBe('warpcad-print-pieces.zip')
      expect(readZip(pieces.bytes).filter((file) => file.name.endsWith('.stl')).length).toBeGreaterThanOrEqual(3)
    } finally {
      await context.close()
    }
  })

  test('a visitor with their own saved project gets the shared model, and their autosave is byte-identical', async ({ page, browser, baseURL }, info) => {
    const context = await freshContext(browser, info, baseURL)
    try {
      const mine = await context.newPage()
      await openApp(mine)
      await editorReady(mine)
      await placeShapes(mine, await pointer(mine, info), info, ['primitive.sphere'])
      await expect(mine.getByTestId('save-status')).toHaveAttribute('data-tone', 'saved', { timeout: 8000 })
      const before = await readAutosave(mine)
      expect(before).not.toBeNull()
      const hash = await linkTo(mine, [CUBE, CYLINDER])
      await mine.close()

      const viewer = await context.newPage()
      await openApp(viewer, `/${hash}`)
      await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      const input = await pointer(viewer, info)
      await input.press(viewer.getByTestId('shared-export-open'))
      const zip = await exportDownload(viewer, input)
      expect(readZip(zip.bytes).map((file) => file.name)).toEqual(['cube-1.stl', 'cylinder-1.stl'])
      await sleep(1200)
      expect(await readAutosave(viewer)).toEqual(before)
    } finally {
      await context.close()
    }
  })

  test('Cancel stops a slow export and nothing downloads; the next one works', async ({ page, browser, baseURL }, info) => {
    // The boundary: an export worker that is slow to be given its job.
    const init = () => {
      const flags = /** @type {any} */ (window)
      flags.__slowExport = true
      flags.__terminated = 0
      const Real = window.Worker
      // A plain function, not a subclass: it hands back a real worker with two methods wrapped.
      window.Worker = /** @type {any} */ (
        function (/** @type {any} */ url, /** @type {any} */ options) {
          const worker = new Real(url, options)
          if (options?.name !== 'warpcad-export') return worker
          const post = worker.postMessage.bind(worker)
          const terminate = worker.terminate.bind(worker)
          worker.postMessage = (/** @type {any} */ message) => {
            if (!(/** @type {any} */ (window).__slowExport)) post(message)
          }
          worker.terminate = () => {
            /** @type {any} */ (window).__terminated += 1
            terminate()
          }
          return worker
        }
      )
    }
    const { context, viewer, input } = await openShared({ page, browser, baseURL }, info, [CUBE, CYLINDER], { init })
    try {
      let downloads = 0
      viewer.on('download', () => (downloads += 1))
      await input.press(viewer.getByTestId('shared-export-open'))
      await input.press(viewer.getByTestId('shared-export-commit'))
      await expect(viewer.getByTestId('shared-export-pending')).toHaveText('Writing closet-fan-duct-stl.zip…')
      await expect(viewer.getByTestId('shared-export-commit')).toHaveText('Exporting…')
      await input.press(viewer.getByTestId('shared-export-cancel'))
      await expect(viewer.getByTestId('shared-export')).toHaveCount(0)
      await sleep(600)
      expect(downloads).toBe(0)
      expect(await viewer.evaluate(() => /** @type {any} */ (window).__terminated)).toBe(1)
      await viewer.evaluate(() => {
        /** @type {any} */ (window).__slowExport = false
      })
      await input.press(viewer.getByTestId('shared-export-open'))
      expect((await exportDownload(viewer, input)).name).toBe('closet-fan-duct-stl.zip')
    } finally {
      await context.close()
    }
  })

  test('thirty parts: the list scrolls, Export stays on screen and the model stays in view', async ({ page, browser, baseURL }, info) => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `peg-${i}`,
      op: 'primitive.cuboid',
      name: `Peg number ${i + 1}`,
      params: { size: [5, 5, 5], center: [(i % 6) * 12 - 30, Math.floor(i / 6) * 12 - 24, 2.5] },
    }))
    const { context, viewer, input } = await openShared({ page, browser, baseURL }, info, many)
    try {
      await input.press(viewer.getByTestId('shared-export-open'))
      await expect(viewer.getByTestId('shared-export-part')).toHaveCount(30)
      const { height } = /** @type {{ height: number }} */ (viewer.viewportSize())
      const sheet = /** @type {{ y: number, height: number }} */ (await viewer.getByTestId('shared-export').boundingBox())
      const commit = /** @type {{ y: number, height: number }} */ (await viewer.getByTestId('shared-export-commit').boundingBox())
      expect(commit.y + commit.height).toBeLessThanOrEqual(height)
      if (isPhone(info)) expect(sheet.y, 'some of the model stays visible').toBeGreaterThan(80)
      await expectNoHorizontalScroll(viewer)
      await viewer.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-shared-export-30.png`) })
      await input.press(partRow(viewer, 'Peg number 30'))
      await expect(partRow(viewer, 'Peg number 30').locator('input')).not.toBeChecked()
      expect(readZip((await exportDownload(viewer, input)).bytes)).toHaveLength(29)
    } finally {
      await context.close()
    }
  })
})
