// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'

import { parseNdjson } from '../src/core/ndjson.js'
import { encodeShareLink } from '../src/core/shareLink.js'
import { installNativeShell, nativeCalls } from './fixtures/nativeShell.js'
import { clickAssistant } from './support/assistantEntry.js'
import { closeLibrary, isPhone, openLibrary, pointer, sceneBodies, sleep, viewportPoint } from './support/humanInput.js'

/**
 * The app inside the native shell (`TODO/build-017`), driven against `/` with a fake Tauri bridge
 * (`e2e/fixtures/nativeShell.js`) standing in for the webview's `__TAURI_INTERNALS__`. Inside the
 * shell no service worker registers, Help's version line names the platform and the shell
 * version, and a box dragged out of the Library stays. The same page without the bridge is the
 * web app, whose version line and service worker are unchanged.
 *
 * The shell's own checks: Chromium, Firefox and WebKit, because the service-worker path differs by
 * engine; laptop only, since nothing about the layout changes. Help read from the network
 * (`TODO/ui-119`) has its own describe at the end, at every width. The service-worker checks need the production build (the
 * default `E2E_PREVIEW=1`); under `E2E_DEV=1` there is no worker either way, so they are skipped.
 *
 *     npx playwright test e2e/native-shell.e2e.js --project=chromium-laptop --project=firefox-laptop --project=webkit-laptop
 */

const PREVIEW = process.env.E2E_PREVIEW === '1'
const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'))
const RELEASE = pkg.version === '0.0.0' ? 'dev' : pkg.version
const COMMIT = '(?:[0-9a-f]{7}|dev)'
const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The default config blocks workers for every other spec; this one checks whether one registers.
test.use({ serviceWorkers: 'allow' })


/** @param {import('@playwright/test').Page} page */
const registrations = (page) => page.evaluate(async () => ('serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0))

/** @param {import('@playwright/test').Page} page */
async function openHelp(page) {
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-help').click()
  await expect(page.getByTestId('help-sheet')).toBeVisible()
  await expect(page.getByTestId('help-version')).toBeVisible()
}

test.describe('the shell itself', () => {
  test.skip(({ viewport }) => viewport?.width !== 1440, 'laptop viewport only: the shell changes no layout')

  test('inside the native shell: no service worker, Help names the iOS app, and a placed box stays', async ({ page }, info) => {
    await installNativeShell(page, { platform: 'ios', version: '1.13.0' })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')

    // Drag a Cube out of the Library, as a person would, and let go over the view.
    const input = await pointer(page, info)
    await openLibrary(page, input.press)
    const drop = await viewportPoint(page, 0.4, 0.5)
    await input.dragRow(page.getByTestId('library-row-primitive.cuboid'), drop.x, drop.y)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await closeLibrary(page, input.press)
    // It stays: still there after the scene has had time to settle.
    await sleep(1500)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    expect((await sceneBodies(page)).map((b) => b.op)).toEqual(['primitive.cuboid'])

    await openHelp(page)
    await expect(page.getByTestId('help-version')).toHaveText(new RegExp(`^WarpCad ${escape(RELEASE)} \\(${COMMIT}\\) · iOS app 1\\.13\\.0$`))
    expect(await nativeCalls(page)).toContain('shell_info')

    // Several seconds after load, with the app in use: the shell never registered a worker.
    if (PREVIEW) {
      expect(await registrations(page)).toBe(0)
      expect(await page.evaluate(() => navigator.serviceWorker?.controller ?? null)).toBeNull()
    }
  })

  test('the shell reports its own platform: a macOS shell reads `macOS app`', async ({ page }) => {
    await installNativeShell(page, { platform: 'macos', version: '0.2.0' })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelp(page)
    await expect(page.getByTestId('help-version')).toHaveText(new RegExp(` · macOS app 0\\.2\\.0$`))
  })

  // `TODO/io-063`: a file the shell queues while the app is already in front fires no focus and no
  // visibility change. The shell dispatches `warpcad-native-opened` on the window instead.
  test('a file queued while the app is in front opens when the shell says so, and a second event finds nothing', async ({ page }) => {
    await installNativeShell(page, { platform: 'ios', version: '1.13.0' })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    const text = await page.evaluate(async () => {
      const w = /** @type {any} */ (window)
      const documentStore = (await w.__e2eImport('/src/stores/document.js')).useDocumentStore()
      const persistence = (await w.__e2eImport('/src/stores/persistence.js')).usePersistenceStore()
      const project = await w.__e2eImport('/src/core/project.js')
      documentStore.append({ id: 'c1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } })
      const serialized = project.serializeProject(documentStore.raw)
      persistence.newProject()
      return serialized
    })
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')

    await page.evaluate(
      (text) => /** @type {any} */ (window).__nativeShell.fs.queueOpened({ name: 'bracket.warpcad', path: '/iCloud/bracket.warpcad' }, text),
      text,
    )
    await page.evaluate(() => window.dispatchEvent(new Event('warpcad-native-opened')))
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('save-status')).toContainText('Opened bracket.warpcad')

    // Sent again, or sent with nothing queued, the event changes nothing: the queue is taken once.
    await page.evaluate(() => window.dispatchEvent(new Event('warpcad-native-opened')))
    await page.evaluate(() => window.dispatchEvent(new Event('warpcad-native-opened')))
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('save-status')).toContainText('Opened bracket.warpcad')
  })

  // `TODO/ui-191`: the shell has no address bar, so a link comes in through File ▾ → Open link….
  test('inside the native shell, a pasted link opens the Shared view and Back to my project returns', async ({ page }) => {
    const project = readFileSync(join(process.cwd(), 'e2e', 'docs', 'fixtures', 'cube-and-sphere.ndjson'), 'utf8')
    const link = await encodeShareLink(parseNdjson(project).records, { name: 'Phone stand' })
    await installNativeShell(page, { platform: 'ios', version: '1.13.0' })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-open-link').click()
    await page.getByTestId('open-link-input').fill(link)
    await page.getByTestId('open-link-submit').click()
    await expect(page.getByTestId('shared-title')).toHaveText('Phone stand')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
    await page.getByTestId('shared-back').click()
    await expect(page.getByTestId('app-header')).toBeVisible()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })

  test('without the shell, the web app is unchanged: `WarpCad build <commit>`, and its worker registers', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelp(page)
    await expect(page.getByTestId('help-version')).toHaveText(new RegExp(`^WarpCad build ${COMMIT}$`))
    await expect(page.getByTestId('help-version')).not.toContainText(' app')

    // The control for the first test: on the same build, the web app does register its worker.
    if (PREVIEW) await expect.poll(() => registrations(page), { timeout: 30_000 }).toBeGreaterThan(0)
  })
})

/**
 * `TODO/ui-119`: the native app reads Help from app.warpcad.com and sanitises it. In this spec the
 * page is the web build, so Help comes from the same origin; the network is stubbed at `help/` to
 * stand in for app.warpcad.com (served, offline, another version, hostile markup). Every width, with
 * a snapshot at each. No WebGL: Chromium for the layout, plus WebKit, the engine that stands in for
 * WKWebView.
 *
 *     npx playwright test e2e/native-shell.e2e.js --project=chromium-phone --project=chromium-tablet --project=chromium-laptop --project=webkit-phone --project=webkit-tablet --project=webkit-laptop
 */
test.describe('Help in the native app (ui-119)', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Chromium for the layout, WebKit for WKWebView')

  const PAGE = '<h1 id="stubbed-help">Stubbed help</h1><p>Served by the test.</p><p>A bad picture<img src=x onerror="window.__helpPwned=1"></p>'

  /** Help's own files (the index, a page, a picture), not the dev server's `/src/help/*.js` modules. @param {URL} url */
  const isHelpFile = (url) => /\/help\/(?:index\.json|[\w-]+\.html|img\/.+)$/.test(url.pathname) && !url.pathname.includes('/src/')

  /** @param {import('@playwright/test').Page} page */
  const serveHelp = (page) =>
    page.route('**/help/*.html', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }))

  /**
   * The Help index the server serves: the built file under the preview build (`dist-e2e`, what
   * `vite preview` serves byte for byte), one request before the page loads under `E2E_DEV=1`,
   * where the dev plugin renders it on request.
   *
   * @param {import('@playwright/test').APIRequestContext} request
   * @returns {Promise<Record<string, unknown>>}
   */
  async function realHelpIndex(request) {
    if (PREVIEW) return JSON.parse(readFileSync(join(process.cwd(), 'dist-e2e', 'help', 'index.json'), 'utf8'))
    const response = await request.get('/help/index.json')
    expect(response.ok()).toBe(true)
    return response.json()
  }

  /** Open the sheet through File ▾ → Help, the route that exists at every width. @param {import('@playwright/test').Page} page */
  async function openHelpSheet(page) {
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-sheet')).toBeVisible()
  }

  test.beforeEach(async ({ page }) => {
    await installNativeShell(page, { platform: 'ios', version: '1.13.0' })
  })

  test('Help opens with a served page, and hostile markup in it is stripped', async ({ page }) => {
    await serveHelp(page)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelpSheet(page)
    const content = page.getByTestId('help-content')
    await expect(content).toContainText('Served by the test.')
    await expect(content.locator('[onerror]')).toHaveCount(0)
    await expect(content.locator('img')).toHaveCount(0)
    expect(await page.evaluate(() => /** @type {any} */ (window).__helpPwned)).toBeUndefined()
    await expect(page.getByTestId('help-version-skew')).toHaveCount(0)
    await expect(page.getByTestId('help-sheet')).toHaveScreenshot('native-help-served.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.03,
      mask: [page.getByTestId('help-version')],
    })
  })

  test('offline, the sheet says Help needs a connection, and Retry loads it once back online', async ({ page }) => {
    await page.route(isHelpFile, (route) => route.abort('internetdisconnected'))
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelpSheet(page)
    const error = page.getByTestId('help-error')
    await expect(error).toContainText('Help needs a connection. Everything else in WarpCad works offline.')
    await expect(page.getByTestId('help-retry')).toHaveText('Retry')
    await expect(page.getByTestId('help-sheet')).toHaveScreenshot('native-help-offline.png', { animations: 'disabled', maxDiffPixelRatio: 0.03 })

    // Back online: the same Retry button loads the page, and the Contents with it.
    await page.unroute(isHelpFile)
    await serveHelp(page)
    await page.getByTestId('help-retry').click()
    await expect(page.getByTestId('help-content')).toContainText('Served by the test.')
    await expect(error).toHaveCount(0)
  })

  test('offline, Help still shows the version line: `WarpCad <version> (<commit>) · iOS app <version>` (build-040)', async ({ page }) => {
    await page.route(isHelpFile, (route) => route.abort('internetdisconnected'))
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelpSheet(page)
    await expect(page.getByTestId('help-error')).toBeVisible()
    const version = page.getByTestId('help-version')
    await expect(version).toBeVisible()
    await expect(version).toHaveText(new RegExp(`^WarpCad ${escape(RELEASE)} \\(${COMMIT}\\) · iOS app 1\\.13\\.0$`))
    // It is on screen without scrolling the page content: the row sits inside the sheet's own scroll area.
    await expect(version).toBeInViewport()
  })

  test('the skew line names both versions when the fetched Help is for another WarpCad', async ({ page, request }) => {
    // The real index, read before the page loads and served from memory: no live `route.fetch()`
    // inside the app's index → page chain. Under the full matrix that one upstream GET has stalled
    // past the 5 s the content assertion below measures, leaving the sheet on Loading… (ui-119).
    // Fulfilling with `json` alone also lets Playwright size the body; a copied `response` keeps
    // the original `content-length`, which is right only while both versions have the same length.
    const json = { ...(await realHelpIndex(request)), version: '99.0.0' }
    await serveHelp(page)
    await page.route('**/help/index.json', (route) => route.fulfill({ json }))
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelpSheet(page)
    await expect(page.getByTestId('help-content')).toContainText('Served by the test.')
    await expect(page.getByTestId('help-version-skew')).toHaveText(`This help is for WarpCad 99.0.0; this app is ${pkg.version}.`)
    await expect(page.getByTestId('help-sheet')).toHaveScreenshot('native-help-skew.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.03,
      mask: [page.getByTestId('help-version')],
    })
  })
})

test.describe('links that leave the app (build-029)', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Chromium and WebKit; Firefox adds nothing here')

  const OPENER = 'plugin:opener|open_url'
  const CONSOLE = 'https://console.anthropic.com/settings/keys'
  const DOC_LINK = 'https://example.com/guide'
  const PAGE = `<h1>Stubbed help</h1><p>See <a href="${DOC_LINK}" target="_blank" rel="noopener noreferrer">the guide</a>.</p>`

  /** The opener calls the fake bridge received. @param {import('@playwright/test').Page} page */
  const openerCalls = (page) =>
    page.evaluate((cmd) => /** @type {any} */ (window).__nativeShell.calls.filter((/** @type {{ cmd: string }} */ c) => c.cmd === cmd).map((/** @type {{ args: unknown }} */ c) => c.args), OPENER)

  /** @param {import('@playwright/test').Page} page */
  async function openKeySheet(page) {
    await clickAssistant(page)
    await expect(page.getByTestId('ai-key-sheet')).toBeVisible()
  }

  test('in the shell, Anthropic console opens through the opener and the page stays put', async ({ page }) => {
    await installNativeShell(page, { platform: 'ios', commands: { [OPENER]: null } })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    const start = page.url()
    await openKeySheet(page)
    let popup = false
    page.on('popup', () => (popup = true))
    await page.getByTestId('ai-key-console-link').click()
    await expect.poll(() => openerCalls(page)).toEqual([{ url: CONSOLE }])
    expect(popup).toBe(false)
    expect(page.url()).toBe(start)
    await expect(page.getByTestId('ai-key-sheet')).toBeVisible()
  })

  test('in the shell, a link inside a Help page opens through the opener', async ({ page }) => {
    await installNativeShell(page, { platform: 'ios', commands: { [OPENER]: null } })
    await page.route('**/help/*.html', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }))
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    const start = page.url()
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-content')).toContainText('the guide')
    let popup = false
    page.on('popup', () => (popup = true))
    await page.getByTestId('help-content').getByRole('link', { name: 'the guide' }).click()
    await expect.poll(() => openerCalls(page)).toEqual([{ url: DOC_LINK }])
    expect(popup).toBe(false)
    // Help mirrors its page into the hash (#/help/...); the page itself must not have changed.
    expect(page.url().split('#')[0]).toBe(start.split('#')[0])
    await expect(page.getByTestId('help-sheet')).toBeVisible()
  })

  test('on the web the same link is a plain new-tab anchor and the opener is never called', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openKeySheet(page)
    const link = page.getByTestId('ai-key-console-link')
    await expect(link).toHaveAttribute('href', CONSOLE)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

/**
 * `TODO/ui-190`: in the app nothing says "browser" or "Download", and Help offers no update check, since the
 * store installs updates. Text only, no canvas or storage: Chromium, at every width.
 *
 *     npx playwright test e2e/native-shell.e2e.js --project=chromium-phone --project=chromium-tablet --project=chromium-laptop
 */
test.describe('wording in the native app (ui-190)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'text only: one engine at every width')

  test.beforeEach(async ({ page }) => {
    await installNativeShell(page, { platform: 'ios', version: '1.13.0' })
  })

  test('Help has no Check for updates button: one line says updates come from the store', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await openHelp(page)
    await expect(page.getByTestId('help-store-updates')).toHaveText('Updates come from the store you installed it from.')
    await expect(page.getByTestId('pwa-check-update')).toHaveCount(0)
    await expect(page.getByTestId('help-version')).toContainText('iOS app 1.13.0')
  })

  test('on the web the button is still there, and no store line', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, serviceWorkers: 'block' })
    try {
      const web = await context.newPage()
      await web.goto('/')
      await expect(web.getByTestId('viewport')).toBeVisible()
      await openHelp(web)
      await expect(web.getByTestId('pwa-check-update')).toBeVisible()
      await expect(web.getByTestId('help-store-updates')).toHaveCount(0)
    } finally {
      await context.close()
    }
  })

  test('a shared link over your own project: the Replace dialog says "Save yours first" and names this app', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    const input = await pointer(page, info)
    await openLibrary(page, input.press)
    const drop = await viewportPoint(page, 0.4, isPhone(info) ? 0.22 : 0.5)
    await input.dragRow(page.getByTestId('library-row-primitive.cuboid'), drop.x, drop.y)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await closeLibrary(page, input.press)

    // A link to someone else's project, made by the app's own encoder and opened in the running app.
    await page.evaluate(async () => {
      const { createDocument } = await window.__e2eImport('/src/core/document.js')
      const { serializeProject } = await window.__e2eImport('/src/core/project.js')
      const { parseNdjson } = await window.__e2eImport('/src/core/ndjson.js')
      const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
      const doc = createDocument()
      doc.append({ id: 'sphere-1', op: 'primitive.sphere', name: 'Sphere 1', params: { diameter: 20, center: [0, 0, 10] } }, { origin: 'local' })
      const url = await encodeShareLink(parseNdjson(serializeProject(doc)).records, { name: 'Their project' })
      window.location.hash = url.slice(url.indexOf('#'))
    })
    await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await input.press(page.getByTestId('shared-copy'))
    await expect(page.getByTestId('file-open-confirm-save')).toHaveText('Save yours first')
    await expect(page.getByTestId('file-open-confirm')).toContainText('the project this app has open')
    await expect(page.getByTestId('file-open-confirm')).not.toContainText(/browser|Download/)
  })
})
