// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { fakeGitLab, routeFakeGitLab, seedSnippet, watchGitLabEscapes, writeAsAnotherDevice } from './support/fakeGitlabApi.js'
import { pointer } from './support/humanInput.js'

/**
 * **Save and share a project as a GitLab snippet** (`TODO/io-045`), driven against `/`: the real
 * File menu, Save-as-snippet and connect dialogs, the Share sheet's GitLab group, and cold opens of
 * `/#/snippet/<id>` in **fresh browser contexts**.
 *
 * GitLab is a **fake** (`e2e/support/fakeGitlabApi.js`) by route interception: no real network and
 * no real token. The tokens typed here are sentinels the fake knows.
 *
 * The cases the task names (its Testing section):
 *   1. connect from **File ▾ → Save as snippet…**, save **private** (the default): no share link is
 *      offered, and the Share sheet says why; **Save to snippet** writes again at once; a change made
 *      on another device is merged in first (`io-019` re-run on GitLab); **Delete** removes it;
 *   2. connect from the Share sheet and save **public**: the tick says GitLab lists public snippets,
 *      the link is `#/snippet/<id>`, it opens cold with no token in a fresh context with **View on
 *      GitLab** in the header (`ui-171`'s pattern) and Export STL works from it (`ui-166` re-run);
 *   3. each failure message: a legacy token, a rejected token, a deleted snippet on Save, a deleted
 *      or private snippet's link, a rate-limited read;
 *   4. a GitLab route answering **302 to another origin** (`TODO/VERIFY.md` io-044 #2): nothing
 *      reaches that origin, with or without a token, and the screen says so in fixed words. Chromium
 *      and Firefox only: Playwright's WebKit cannot fulfill a route with a redirect status;
 *   5. a snippet already holding 10 files refuses one more with a sentence naming the limit, and
 *      saves once a file is deleted on GitLab (`io-046`);
 *   6. a received file that claims one of the owner's snippets asks first, on Save and on Delete;
 *      no PUT or DELETE before the answer (`TODO/io-056`).
 *
 * ## Engines and viewports
 *
 * All three engines and all three viewports: `fetch` to GitLab with a custom header, redirect
 * handling (which differs by engine), IndexedDB for the credential and autosave, and WebGL in the
 * Shared view. The Share sheet's GitLab group is compared with a baseline at each project.
 *
 * The clipboard is mocked at the boundary (`writeText` records).
 */

const TOKEN = 'glpat-E2E_SENTINEL_snippet_not_a_real_token'
const LEGACY = 'glpat-E2E_SENTINEL_legacy_api_token'
const USER = 'warpcad-tester'
const ELSEWHERE = 'https://elsewhere.invalid'

function newFake() {
  return fakeGitLab({
    tokens: {
      [TOKEN]: { username: USER, kind: 'fine-grained', expiresAt: '2027-12-01' },
      [LEGACY]: { username: USER, kind: 'legacy', scopes: ['api'] },
    },
  })
}

const MOCK_CLIPBOARD = () => {
  const copied = /** @type {string[]} */ ([])
  Object.defineProperty(window, '__copied', { configurable: true, value: copied })
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (/** @type {string} */ text) => copied.push(text),
      write: async (/** @type {ClipboardItem[]} */ items) => {
        for (const item of items) copied.push(await (await item.getType('text/plain')).text())
      },
    },
  })
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
}

/**
 * Route GitLab to the fake, record any escape, and record anything that reaches the redirect target.
 *
 * @param {import('@playwright/test').Page} page
 * @param {ReturnType<typeof newFake>} fake
 * @param {string[]} reached
 */
async function openApp(page, fake, path = '/', reached = []) {
  await routeFakeGitLab(page, fake)
  await page.route(`${ELSEWHERE}/**`, async (route) => {
    reached.push(route.request().url())
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' })
  })
  watchGitLabEscapes(page, fake)
  await page.addInitScript(MOCK_CLIPBOARD)
  await page.goto(path)
}

/** @param {import('@playwright/test').Page} page */
async function editorReady(page) {
  await expect(page.getByTestId('app-header')).toBeVisible()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
}

/** @param {import('@playwright/test').Page} page @param {number} count */
const expectBodyCount = (page, count) => expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(count))

/**
 * @param {import('@playwright/test').Browser} browser
 * @param {import('@playwright/test').TestInfo} info
 * @param {string | undefined} baseURL
 */
const freshContext = (browser, info, baseURL) =>
  browser.newContext({ baseURL, viewport: info.project.use.viewport, hasTouch: info.project.use.hasTouch, serviceWorkers: 'block' })

/** @param {Awaited<ReturnType<typeof pointer>>} input @param {import('@playwright/test').Locator} locator */
async function tap(input, locator) {
  await locator.scrollIntoViewIfNeeded()
  await input.press(locator)
}

/** Two bodies through the store (the gestures under test here are the saving ones). @param {import('@playwright/test').Page} page */
async function twoBodies(page) {
  await page.evaluate(async () => {
    const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
    const store = useDocumentStore()
    store.append({ id: 'base', op: 'primitive.cuboid', name: 'Base', params: { size: [10, 10, 2], center: [0, 0, 1] } })
    store.append({ id: 'plate', op: 'primitive.cuboid', name: 'Back plate', params: { size: [10, 2, 8], center: [0, -4, 5] } })
  })
  await expectBodyCount(page, 2)
}

/** @param {import('@playwright/test').Page} page */
async function openFileMenu(page) {
  await expect(page.getByTestId('file-menu')).toHaveCount(0)
  await page.getByTestId('file-menu-button').click()
  await expect(page.getByTestId('file-menu')).toBeVisible()
}

/** @param {import('@playwright/test').Page} page @param {Awaited<ReturnType<typeof pointer>>} input */
async function openShareSheet(page, input) {
  await expect(async () => {
    if (await page.getByTestId('share-sheet').isVisible()) return
    const button = page.getByTestId('share-open')
    if (await button.isVisible()) await input.press(button)
    else {
      await input.press(page.getByTestId('file-menu-button'))
      await tap(input, page.getByTestId('file-share'))
    }
    await expect(page.getByTestId('share-sheet')).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 15_000 })
}

/** @param {import('@playwright/test').Page} page */
async function closeShareSheet(page) {
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('share-sheet')).toHaveCount(0)
}

/**
 * Type a token into the open GitLab dialog and connect. Returns once connected, or with the error.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Awaited<ReturnType<typeof pointer>>} input
 * @param {string} token
 */
async function typeToken(page, input, token) {
  await expect(page.getByTestId('snippet-connect-dialog')).toBeVisible()
  await page.getByTestId('snippet-connect-token').fill(token)
  await tap(input, page.getByTestId('snippet-connect-submit'))
}

/** @param {import('@playwright/test').Page} page @param {Awaited<ReturnType<typeof pointer>>} input */
async function connectInDialog(page, input, token = TOKEN) {
  await typeToken(page, input, token)
  await expect(page.getByTestId('snippet-connect-status')).toContainText(`Connected as ${USER}`)
  await expect(page.getByTestId('snippet-connect-token')).toHaveCount(0)
  expect(await page.content()).not.toContain(token)
  await tap(input, page.getByTestId('snippet-connect-done'))
  await expect(page.getByTestId('snippet-connect-dialog')).toHaveCount(0)
}

/** @param {import('@playwright/test').Page} page */
const snippetFieldOf = (page) =>
  page.evaluate(async () => {
    const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
    return useDocumentStore().raw.snippet()
  })

/** @param {import('@playwright/test').Page} page */
async function expectNoHorizontalScroll(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

/** Every visible button, link and tick box in `scope` is at least 44px tall. @param {import('@playwright/test').Locator} scope */
async function expectTapTargets(scope) {
  const small = await scope.evaluate((root) =>
    Array.from(root.querySelectorAll('button, a, input[type="checkbox"]'))
      .map((el) => {
        const target = el.matches('input') ? /** @type {HTMLElement} */ (el.closest('label') ?? el) : el
        const box = target.getBoundingClientRect()
        return { id: el.getAttribute('data-testid') ?? el.textContent?.trim(), height: box.height, shown: box.width > 0 && box.height > 0 }
      })
      .filter((row) => row.shown && row.height < 44),
  )
  expect(small, 'tap targets under 44px').toEqual([])
}

/** Project text with one more body, built from `text` by the app's own reader and writer. @param {import('@playwright/test').Page} page @param {string} text */
const withAnotherBody = (page, text) =>
  page.evaluate(async (source) => {
    const { createDocument } = await window.__e2eImport('/src/core/document.js')
    const { parseProject, serializeProject } = await window.__e2eImport('/src/core/project.js')
    const parsed = parseProject(source)
    const other = createDocument({ foldCache: null })
    other.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    other.append({ id: 'phone-knob', op: 'primitive.sphere', name: 'Phone knob', params: { diameter: 8, center: [30, 0, 4] } }, { origin: 'local' })
    return serializeProject(other)
  }, text)

/** @param {ReturnType<typeof newFake>} fake */
const latest = (fake) => /** @type {import('./support/fakeGitlabApi.js').FakeSnippet} */ ([...fake.snippets.values()].at(-1))
/** @param {import('./support/fakeGitlabApi.js').FakeSnippet} snippet */
const projectEntry = (snippet) => /** @type {[string, string]} */ (Object.entries(snippet.files).find(([name]) => name.endsWith('.warpcad')))

test.describe('save and share a project as a GitLab snippet', () => {
  test('6. a received file naming your own snippet asks before the first save or delete (io-056)', async ({ page }, info) => {
    const fake = newFake()
    await page.addInitScript(() => Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true }))
    await openApp(page, fake)
    await editorReady(page)
    const input = await pointer(page, info)
    await twoBodies(page)

    // The tester's own snippet, and a received file that copied its project id and claims it.
    const victim = await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const { serializeProject } = await window.__e2eImport('/src/core/project.js')
      return serializeProject(useDocumentStore().raw)
    })
    const seeded = seedSnippet(fake, { owner: USER, title: 'Bracket', files: { 'bracket.warpcad': victim } })
    const forged = await page.evaluate(
      async ({ id, updatedAt, owner }) => {
        const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
        const { serializeProject } = await window.__e2eImport('/src/core/project.js')
        const store = useDocumentStore()
        store.raw.setSnippet({ id, public: false, updatedAt, owner }, { origin: 'snippet' })
        return serializeProject(store.raw)
      },
      { id: String(seeded.id), updatedAt: seeded.updatedAt, owner: USER },
    )
    const writes = () => fake.requests.filter((r) => r.method === 'PUT' || r.method === 'DELETE').map((r) => r.method)

    await openFileMenu(page)
    const chooserEvent = page.waitForEvent('filechooser')
    await page.getByTestId('file-open').click()
    await page.getByTestId('file-open-confirm-replace').click()
    await (await chooserEvent).setFiles({ name: 'received.warpcad', mimeType: 'text/plain', buffer: Buffer.from(forged) })
    await expect.poll(async () => (await snippetFieldOf(page))?.id).toBe(String(seeded.id))

    await openShareSheet(page, input)
    await tap(input, page.getByTestId('share-snippet-connect'))
    await connectInDialog(page, input)
    const confirm = page.getByTestId('write-target-confirm')

    await tap(input, page.getByTestId('share-snippet-update'))
    await expect(confirm).toContainText('This project says it is your snippet Bracket, last updated')
    await expectTapTargets(confirm)
    await expectNoHorizontalScroll(page)
    await page.waitForTimeout(300)
    expect(writes()).toEqual([])
    await tap(input, page.getByTestId('write-target-cancel'))
    await expect(confirm).toHaveCount(0)

    await tap(input, page.getByTestId('share-snippet-stop'))
    await tap(input, page.getByTestId('share-snippet-stop-yes'))
    await expect(confirm).toContainText('Delete it on GitLab?')
    expect(writes()).toEqual([])
    await tap(input, page.getByTestId('write-target-cancel'))
    await expect(page.getByTestId('share-snippet-error')).toHaveCount(0)
    expect(writes()).toEqual([])
    expect(fake.snippets.size).toBe(1)

    await tap(input, page.getByTestId('share-snippet-update'))
    await tap(input, page.getByTestId('write-target-yes'))
    await expect.poll(writes).toEqual(['PUT'])
    await expect(confirm).toHaveCount(0)
    expect(fake.escaped).toEqual([])
  })

  test('1. File ▾: connect, save private (no link), save again, merge another device\'s change, delete', async ({ page }, info) => {
    test.setTimeout(150_000)
    const fake = newFake()
    await openApp(page, fake)
    await editorReady(page)
    const input = await pointer(page, info)
    await twoBodies(page)

    // Not connected: the item reads Save as snippet… and the dialog offers the connect step.
    await openFileMenu(page)
    await expect(page.getByTestId('file-save-as-snippet')).toHaveText(/Save as snippet…/)
    await expect(page.getByTestId('snippet-connect-open')).toHaveText('Connect GitLab for snippets…')
    await expectNoHorizontalScroll(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await expect(page.getByTestId('save-snippet-dialog')).toBeVisible()
    await tap(input, page.getByTestId('save-snippet-connect'))
    await connectInDialog(page, input)

    // The form: Name, and Public unticked (private is the default).
    await expect(page.getByTestId('save-snippet-public')).not.toBeChecked()
    await expect(page.getByTestId('save-snippet-disclosure')).toContainText('Private')
    await expectTapTargets(page.getByTestId('save-snippet-dialog'))
    await page.getByTestId('save-snippet-name').fill('Phone stand')
    await tap(input, page.getByTestId('save-snippet-submit'))
    await expect(page.getByTestId('save-snippet-toast')).toContainText('Saved to snippet: Phone stand')
    // Private: no Copy link on the toast.
    await expect(page.getByTestId('save-snippet-toast-copy')).toHaveCount(0)
    await expect(page.getByTestId('save-snippet-dialog')).toHaveCount(0)
    const snippet = latest(fake)
    expect(snippet.visibility).toBe('private')
    expect(snippet.title).toBe('Phone stand')
    expect(await snippetFieldOf(page)).toMatchObject({ id: String(snippet.id), public: false, owner: USER })
    await expect(page.getByTestId('save-status')).toContainText('Saved to snippet')

    // The Share sheet: no link for a private snippet, and it says why.
    await openShareSheet(page, input)
    const group = page.getByTestId('share-snippet-group')
    await expect(group).toHaveAttribute('data-state', 'published')
    await expect(page.getByTestId('share-snippet-copy')).toHaveCount(0)
    await expect(page.getByTestId('share-snippet-private-note')).toContainText('only you')
    await expect(page.getByTestId('share-snippet-page')).toHaveAttribute('href', `https://gitlab.com/-/snippets/${snippet.id}`)
    await expectNoHorizontalScroll(page)
    await expectTapTargets(group)
    // The status chip carries the time of day: masked.
    await expect(group).toHaveScreenshot('snippet-group-private.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.03,
      mask: [page.getByTestId('share-snippet-status')],
    })
    await closeShareSheet(page)

    // Save to snippet: the item saves at once.
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      useDocumentStore().append({ id: 'third', op: 'primitive.cuboid', name: 'Third', params: { size: [4, 4, 4], center: [20, 0, 2] } })
    })
    await expectBodyCount(page, 3)
    await openFileMenu(page)
    await expect(page.getByTestId('file-save-as-snippet')).toHaveText(/Save to snippet/)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await expect(page.getByTestId('save-snippet-toast')).toContainText('Saved to snippet')
    await expect(page.getByTestId('save-snippet-dialog')).toHaveCount(0)
    expect(projectEntry(latest(fake))[1]).toContain('"third"')

    // Another device saves to the same snippet; Save to snippet merges that first (io-019).
    const [fileName, text] = projectEntry(latest(fake))
    writeAsAnotherDevice(fake, snippet.id, { [fileName]: await withAnotherBody(page, text) })
    await openFileMenu(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await expect(page.getByTestId('save-snippet-toast')).toContainText('Saved to snippet')
    await expectBodyCount(page, 4)
    expect(projectEntry(latest(fake))[1]).toContain('"phone-knob"')
    expect(projectEntry(latest(fake))[1]).toContain('"third"')

    // Delete it: asks first, then the snippet and the field are gone.
    await openShareSheet(page, input)
    await tap(input, page.getByTestId('share-snippet-stop'))
    await tap(input, page.getByTestId('share-snippet-stop-yes'))
    await expect(group).toHaveAttribute('data-state', 'connected')
    expect(fake.snippets.size).toBe(0)
    expect(await snippetFieldOf(page)).toBeNull()

    expect(fake.escaped).toEqual([])
    for (const request of fake.requests) expect(request.authorization).toBeUndefined()
  })

  test('2. Share sheet: save public, open the link cold with no token, View on GitLab, Export STL', async ({ page, browser, baseURL }, info) => {
    test.setTimeout(150_000)
    const fake = newFake()
    await openApp(page, fake)
    await editorReady(page)
    const input = await pointer(page, info)
    await twoBodies(page)

    await openShareSheet(page, input)
    const group = page.getByTestId('share-snippet-group')
    await expect(group).toHaveAttribute('data-state', 'off')
    await tap(input, page.getByTestId('share-snippet-connect'))
    await connectInDialog(page, input)
    await expect(group).toHaveAttribute('data-state', 'connected')
    await expect(page.getByTestId('share-snippet-disclosure')).toContainText('Private')
    await tap(input, page.getByTestId('share-snippet-public'))
    await expect(page.getByTestId('share-snippet-disclosure')).toContainText('GitLab lists public snippets')
    await expectTapTargets(group)
    await expect(group).toHaveScreenshot('snippet-group-connected.png', { animations: 'disabled', maxDiffPixelRatio: 0.03 })
    await tap(input, page.getByTestId('share-snippet-publish'))
    await expect(group).toHaveAttribute('data-state', 'published')
    const snippet = latest(fake)
    expect(snippet.visibility).toBe('public')
    const link = `https://app.warpcad.com/#/snippet/${snippet.id}`
    await expect(page.getByTestId('share-snippet-link-text')).toHaveValue(link)
    await tap(input, page.getByTestId('share-snippet-copy'))
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__copied.at(-1))).toBe(link)
    await expectNoHorizontalScroll(page)

    // Cold, in a fresh context: no token anywhere, the model in the Shared view, View on GitLab.
    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      const before = fake.requests.length
      await openApp(other, fake, `/#/snippet/${snippet.id}`)
      await expect(other.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      await expect(other.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
      const view = other.getByTestId('shared-snippet-link')
      await expect(view).toHaveText('View on GitLab')
      await expect(view).toHaveAttribute('href', `https://gitlab.com/-/snippets/${snippet.id}`)
      await expect(view).toHaveAttribute('target', '_blank')
      await expect(other.getByTestId('shared-gist-link')).toHaveCount(0)
      for (const request of fake.requests.slice(before)) expect(request.privateToken).toBeUndefined()
      await expectNoHorizontalScroll(other)
      // ui-166 re-run: Export STL from the shared link.
      const by = await pointer(other, info)
      await tap(by, other.getByTestId('shared-export-open'))
      // Two parts: one STL each, in a zip.
      await expect(other.getByTestId('shared-export-summary')).toContainText('Exports 2 parts')
      const waiting = other.waitForEvent('download')
      await tap(by, other.getByTestId('shared-export-commit'))
      expect((await waiting).suggestedFilename()).toMatch(/-stl\.zip$/)
    } finally {
      await context.close()
    }

    // io-047: the owner opens their own link. Nothing comes in, so the chip stays level.
    await closeShareSheet(page)
    const chip = page.getByTestId('save-status')
    const openOwnLinkToEdit = async () => {
      await page.evaluate((next) => {
        window.location.hash = next
      }, `#/snippet/${snippet.id}`)
      await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
      await tap(input, page.getByTestId('shared-snippet-edit'))
      await editorReady(page)
      await expect(chip).toContainText("has nothing this project doesn't already have")
    }
    await expect(chip).toHaveText(/Saved to snippet · \d\d:\d\d/, { timeout: 10_000 })
    await openOwnLinkToEdit()
    await expect(chip).toHaveText(/Saved to snippet · \d\d:\d\d/, { timeout: 10_000 })
    // A change the snippet lacks, made before the link is opened, is still counted once.
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      useDocumentStore().append({ id: 'unsaved', op: 'primitive.cuboid', name: 'Unsaved', params: { size: [4, 4, 4], center: [20, 0, 2] } })
    })
    await expect(chip).toHaveText(/Snippet: 1 change not saved/)
    await openOwnLinkToEdit()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '3')
    await expect(chip).toHaveText(/Snippet: 1 change not saved/, { timeout: 10_000 })
    expect(fake.escaped).toEqual([])
  })

  test('6. the owner opens their own public link after another device saved: the step comes in and the chip is level (io-051)', async ({ page }, info) => {
    test.setTimeout(150_000)
    const fake = newFake()
    await openApp(page, fake)
    await editorReady(page)
    const input = await pointer(page, info)
    await twoBodies(page)

    await openShareSheet(page, input)
    await tap(input, page.getByTestId('share-snippet-connect'))
    await connectInDialog(page, input)
    await tap(input, page.getByTestId('share-snippet-public'))
    await tap(input, page.getByTestId('share-snippet-publish'))
    await expect(page.getByTestId('share-snippet-group')).toHaveAttribute('data-state', 'published')
    const snippet = latest(fake)
    await closeShareSheet(page)

    // Another device adds a body and saves to the same snippet.
    const [fileName, text] = projectEntry(snippet)
    writeAsAnotherDevice(fake, snippet.id, { [fileName]: await withAnotherBody(page, text) })

    const chip = page.getByTestId('save-status')
    await expect(chip).toHaveText(/Saved to snippet · \d\d:\d\d/, { timeout: 10_000 })
    await page.evaluate((next) => {
      window.location.hash = next
    }, `#/snippet/${snippet.id}`)
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await tap(input, page.getByTestId('shared-snippet-edit'))
    await editorReady(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '3')
    await expect(chip).toContainText('Merged 1 step from')
    await expect(chip).toHaveText(/Saved to snippet · \d\d:\d\d/, { timeout: 10_000 })
    expect(fake.escaped).toEqual([])
  })

  test('3. each failure says so in plain words naming GitLab', async ({ page, browser, baseURL }, info) => {
    test.setTimeout(150_000)
    const fake = newFake()
    await openApp(page, fake)
    await editorReady(page)
    const input = await pointer(page, info)
    await twoBodies(page)

    await openFileMenu(page)
    await tap(input, page.getByTestId('snippet-connect-open'))
    await typeToken(page, input, LEGACY)
    await expect(page.getByTestId('snippet-connect-error')).toContainText('legacy GitLab token')
    await typeToken(page, input, 'glpat-E2E_SENTINEL_unknown_token')
    await expect(page.getByTestId('snippet-connect-error')).toContainText('GitLab rejected this token')
    await typeToken(page, input, TOKEN)
    await expect(page.getByTestId('snippet-connect-status')).toContainText(`Connected as ${USER}`)
    await tap(input, page.getByTestId('snippet-connect-done'))

    // Save, then the snippet is deleted on GitLab: Save to snippet says so and keeps the dialog open.
    await openFileMenu(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await tap(input, page.getByTestId('save-snippet-public'))
    await tap(input, page.getByTestId('save-snippet-submit'))
    await expect(page.getByTestId('save-snippet-toast')).toContainText('Saved to snippet')
    await expect(page.getByTestId('save-snippet-toast-copy')).toBeVisible()
    const id = latest(fake).id
    fake.snippets.clear()
    await openFileMenu(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await expect(page.getByTestId('save-snippet-error')).toContainText('deleted on GitLab')

    // A link to a snippet that is gone, and a rate-limited read, cold.
    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      await openApp(other, fake, `/#/snippet/${id}`)
      await expect(other.getByTestId('shared-snippet-message')).toContainText("can't be found")
      await expect(other.getByTestId('shared-start')).toBeVisible()
      fake.mode = 'rate-limited'
      await other.goto('about:blank')
      await other.goto(`/#/snippet/${id}`)
      await expect(other.getByTestId('shared-snippet-message')).toContainText('GitLab is busy')
      fake.mode = 'ok'
    } finally {
      await context.close()
    }
    expect(fake.escaped).toEqual([])
  })

  test('4. a GitLab answer that redirects to another origin is never followed, with or without a token (io-044 VERIFY #2)', async ({ page, browser, baseURL }, info) => {
    // Playwright's WebKit refuses to fulfill a route with a 3xx ("Cannot fulfill with redirect
    // status"), so no redirect can be faked there; the browser never sees one. Chromium and Firefox
    // carry this case. The client's own refusal (`redirect: 'manual'`, an opaque redirect or any 3xx
    // fails as `untrusted-host`) is engine-free and pinned in `gitlabSnippetBackend.spec.js`.
    test.skip(info.project.name.startsWith('webkit'), 'Playwright WebKit cannot fulfill a route with a redirect status')
    test.setTimeout(120_000)
    const fake = newFake()
    /** @type {string[]} */
    const reached = []
    fake.redirects.set('GET /personal_access_tokens/self', `${ELSEWHERE}/steal`)
    await openApp(page, fake, '/', reached)
    await editorReady(page)
    const input = await pointer(page, info)

    // The token-carrying request: the connect check.
    await openFileMenu(page)
    await tap(input, page.getByTestId('snippet-connect-open'))
    await typeToken(page, input, TOKEN)
    await expect(page.getByTestId('snippet-connect-error')).toContainText('somewhere WarpCad will not read from')
    await expect(page.getByTestId('snippet-connect-status')).toHaveCount(0)

    // An anonymous read of a link, cold.
    fake.redirects.clear()
    fake.redirects.set('GET *', `${ELSEWHERE}/steal`)
    const context = await freshContext(browser, info, baseURL)
    try {
      const other = await context.newPage()
      await openApp(other, fake, '/#/snippet/4100001', reached)
      await expect(other.getByTestId('shared-snippet-message')).toBeVisible()
      await expect(other.getByTestId('shared-snippet-message')).toContainText('somewhere WarpCad does not read from')
    } finally {
      await context.close()
    }
    expect(reached).toEqual([])
    expect(fake.escaped.filter((url) => url.startsWith(ELSEWHERE))).toEqual([])
  })

  test("5. a full snippet names GitLab's 10-file limit, and saves once a file is deleted (io-046)", async ({ page }, info) => {
    test.setTimeout(120_000)
    const fake = newFake()
    await openApp(page, fake)
    await editorReady(page)
    const input = await pointer(page, info)
    await twoBodies(page)

    await openFileMenu(page)
    await tap(input, page.getByTestId('snippet-connect-open'))
    await connectInDialog(page, input)
    await openFileMenu(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await tap(input, page.getByTestId('save-snippet-submit'))
    await expect(page.getByTestId('save-snippet-toast')).toContainText('Saved to snippet')

    // Files added on gitlab.com until the snippet holds 10, then one more note is staged here.
    const snippet = latest(fake)
    writeAsAnotherDevice(fake, snippet.id, Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`added-${i}.md`, 'x'])))
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      useDocumentStore().raw.setGistExtras([{ kind: 'note', name: 'print-notes', text: 'Print flat.' }], { origin: 'local' })
    })
    const writes = () => fake.requests.filter((request) => request.method === 'PUT').length
    const before = writes()
    await openFileMenu(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await expect(page.getByTestId('save-snippet-error')).toHaveText(
      "This snippet would hold more than GitLab's 10 files, so nothing was sent. Delete files you don't need on GitLab, then save again.",
    )
    await expectNoHorizontalScroll(page)
    expect(writes()).toBe(before)
    expect(Object.keys(latest(fake).files)).toHaveLength(10)

    // Doing what it says works.
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('save-snippet-dialog')).toHaveCount(0)
    writeAsAnotherDevice(fake, snippet.id, { 'added-0.md': null })
    await openFileMenu(page)
    await tap(input, page.getByTestId('file-save-as-snippet'))
    await expect(page.getByTestId('save-snippet-toast')).toContainText('Saved to snippet')
    expect(Object.keys(latest(fake).files)).toContain('print-notes.md')
    expect(fake.escaped).toEqual([])
  })
})
