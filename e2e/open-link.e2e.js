// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { parseNdjson } from '../src/core/ndjson.js'
import { encodeShareLink } from '../src/core/shareLink.js'
import { fakeGitHub, routeFakeGitHub, watchEscapes } from './support/fakeGistApi.js'
import { closeLibrary, isPhone, openLibrary, pointer, viewportPoint } from './support/humanInput.js'

/**
 * **File ▾ → Open link…** (`TODO/ui-191`), driven against `/`: a WarpCad link pasted into the app, for the places with no
 * address bar (the native apps, an installed PWA). The link is data: it is decoded and shown through the same Shared view
 * a `#/…` hash opens, and the address bar never changes.
 *
 * All three engines and viewports: it ends in the viewport, and it touches the clipboard, IndexedDB and
 * `DecompressionStream`. The dialog's picture at each project is written to `test-results/open-link-snapshots/`.
 * GitHub is a fake (`support/fakeGistApi.js`). The native shell's own case is in `native-shell.e2e.js`.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'open-link-snapshots')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

const PROJECT = readFileSync(join(process.cwd(), 'e2e', 'docs', 'fixtures', 'cube-and-sphere.ndjson'), 'utf8')

/** @param {import('@playwright/test').Page} page @param {number} count */
const expectBodyCount = (page, count) => expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(count))

/** A link as **Share → Copy link** puts it on the clipboard: the message, a new line, the link. */
async function shareMessage() {
  const link = await encodeShareLink(parseNdjson(PROJECT).records, { name: 'Phone stand' })
  return `Here's a model I made in WarpCad: Phone stand\n${link}`
}

/** A chain of sphere unions, seconds of kernel work (`share-link-heavy.e2e.js`). @param {number} unions @returns {object[]} */
function heavyRecords(unions) {
  const sphere = (/** @type {number} */ i) => ({ id: `s${i}`, op: 'primitive.sphere', name: `Sphere ${i}`, params: { diameter: 20, center: [i * 7, (i % 3) * 5, 10] } })
  /** @type {object[]} */
  const records = [sphere(0)]
  let previous = 's0'
  for (let i = 1; i <= unions; i += 1) {
    records.push(sphere(i), { id: `u${i}`, op: 'boolean.union', name: `Union ${i}`, target: previous, operands: [`s${i}`], consumes: [previous, `s${i}`] })
    previous = `u${i}`
  }
  return records
}

/**
 * Open `/` with the clipboard mocked at the boundary: `readText` answers `clipboard`, or is absent for `null`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string | null} [clipboard]
 */
async function openApp(page, clipboard = null) {
  await page.addInitScript((text) => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: text === null ? {} : { readText: async () => text },
    })
  }, clipboard)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
}

/** One Cube of the person's own, so there is a project a link must not touch. */
async function placeCube(/** @type {any} */ page, /** @type {any} */ input, /** @type {any} */ info) {
  await openLibrary(page, input.press)
  const at = await viewportPoint(page, isPhone(info) ? 0.3 : 0.4, isPhone(info) ? 0.22 : 0.5)
  await input.dragRow(page.getByTestId('library-row-primitive.cuboid'), at.x, at.y)
  await expectBodyCount(page, 1)
  await closeLibrary(page, input.press)
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-tone', 'saved', { timeout: 8000 })
}

/** @param {import('@playwright/test').Page} page @param {Awaited<ReturnType<typeof pointer>>} input */
async function openDialog(page, input) {
  await input.press(page.getByTestId('file-menu-button'))
  const row = page.getByTestId('file-open-link')
  await row.scrollIntoViewIfNeeded()
  await input.press(row)
  await expect(page.getByTestId('open-link-dialog')).toBeVisible()
  await expect(page.getByTestId('file-menu')).toHaveCount(0)
}

/** The dialog fits the screen and everything to press in it is at tap size. */
async function expectDialogFits(/** @type {import('@playwright/test').Page} */ page) {
  const size = /** @type {{ width: number, height: number }} */ (page.viewportSize())
  const dialog = page.getByTestId('open-link-dialog')
  const box = /** @type {{ x: number, width: number }} */ (await dialog.boundingBox())
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(size.width)
  if (size.width < 640) expect(box.width).toBeGreaterThanOrEqual(size.width - 17)
  for (const control of await dialog.locator('button, input').all()) {
    const bounds = /** @type {{ height: number }} */ (await control.boundingBox())
    expect(bounds.height).toBeGreaterThanOrEqual(43.5)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

test('a pasted share message opens the Shared view, and Back to my project returns to an untouched project', async ({ page }, info) => {
  const message = await shareMessage()
  await openApp(page, message)
  const input = await pointer(page, info)
  await placeCube(page, input, info)

  await openDialog(page, input)
  await expect(page.getByTestId('open-link-submit')).toBeDisabled()
  await input.press(page.getByTestId('open-link-paste'))
  await expect(page.getByTestId('open-link-input')).toHaveValue(/#\/share\/v1\//)
  await expectDialogFits(page)
  await page.screenshot({ path: join(SNAPSHOT_DIR, `dialog-${info.project.name}.png`) })
  await input.press(page.getByTestId('open-link-submit'))

  await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
  await expect(page.getByTestId('shared-title')).toHaveText('Phone stand')
  await expectBodyCount(page, 2)
  await expect(page.getByTestId('app-header')).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe('')

  await input.press(page.getByTestId('shared-back'))
  await expect(page.getByTestId('shared-view')).toHaveCount(0)
  await expectBodyCount(page, 1)
  // Nothing of the link was stored: a reload restores the person's own cube.
  await page.reload()
  await expectBodyCount(page, 1)
})

test('the own-copy button asks before replacing, and takes the shared project', async ({ page }, info) => {
  const message = await shareMessage()
  await openApp(page)
  const input = await pointer(page, info)
  await placeCube(page, input, info)

  await openDialog(page, input)
  await expect(page.getByTestId('open-link-paste')).toHaveCount(0)
  await page.getByTestId('open-link-input').fill(message.split('\n')[1])
  await page.getByTestId('open-link-input').press('Enter')
  await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
  await input.press(page.getByTestId('shared-copy'))
  await expect(page.getByTestId('file-open-confirm')).toBeVisible()
  await input.press(page.getByTestId('file-open-confirm-replace'))
  await expect(page.getByTestId('app-header')).toBeVisible()
  await expectBodyCount(page, 2)
})

test('a pasted gist link is read with no token and shown in the Shared view', async ({ page }, info) => {
  const fake = fakeGitHub()
  const id = 'c'.repeat(32)
  fake.gists.set(id, {
    id,
    public: false,
    description: 'Phone stand',
    owner: 'someone',
    files: { 'phone-stand.warpcad': PROJECT },
    revisions: ['d'.repeat(40)],
    updatedAt: '2026-12-01T00:00:00Z',
  })
  await routeFakeGitHub(page, fake)
  watchEscapes(page, fake)
  await openApp(page)
  const input = await pointer(page, info)

  await openDialog(page, input)
  await page.getByTestId('open-link-input').fill(`https://app.warpcad.com/#/gist/${id}`)
  await input.press(page.getByTestId('open-link-submit'))
  await expect(page.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
  await expect(page.getByTestId('shared-title')).toHaveText('Phone stand')
  await expectBodyCount(page, 2)
  await expect(page.getByTestId('shared-back')).toBeVisible()
  expect(fake.requests.every((r) => r.auth === undefined)).toBe(true)
  expect(fake.escaped).toEqual([])
})

test('anything that is not a WarpCad link is refused in the dialog, and nothing changes', async ({ page }, info) => {
  await openApp(page)
  const input = await pointer(page, info)
  await openDialog(page, input)

  const refusals = [
    ['https://example.com/thing', "isn't a WarpCad link"],
    ['https://app.warpcad.com/#/share/v1/AAAA', 'looks incomplete'],
    ['https://app.warpcad.com/#/gist/nope', 'looks incomplete'],
  ]
  for (const [text, words] of refusals) {
    await page.getByTestId('open-link-input').fill(text)
    await expect(page.getByTestId('open-link-error')).toHaveCount(0)
    await input.press(page.getByTestId('open-link-submit'))
    await expect(page.getByTestId('open-link-error')).toContainText(words)
    await expect(page.getByTestId('shared-view')).toHaveCount(0)
    await expectDialogFits(page)
  }
  await input.press(page.getByTestId('open-link-cancel'))
  await expect(page.getByTestId('open-link-dialog')).toHaveCount(0)

  // It opens empty the next time, and Escape closes it.
  await openDialog(page, input)
  await expect(page.getByTestId('open-link-input')).toHaveValue('')
  await expect(page.getByTestId('open-link-error')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('open-link-dialog')).toHaveCount(0)
})

test('Open link… is dimmed with its reason while a sketch is open, so the sketch is not lost', async ({ page }, info) => {
  await openApp(page)
  const input = await pointer(page, info)
  await openLibrary(page, input.press)
  const at = await viewportPoint(page, isPhone(info) ? 0.4 : 0.5, isPhone(info) ? 0.22 : 0.5)
  await input.dragRow(page.getByTestId('library-row-primitive.sketch'), at.x, at.y)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-sketch-mode', 'true')

  await input.press(page.getByTestId('file-menu-button'))
  const row = page.getByTestId('file-open-link')
  await row.scrollIntoViewIfNeeded()
  await expect(row).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByTestId('file-open-link-reason')).toHaveText('Finish or cancel the sketch first')
  // Playwright's click waits on aria-disabled; a person's press does not.
  await row.click({ force: true })
  await expect(page.getByTestId('open-link-dialog')).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-sketch-mode', 'true')
})

// `TODO/core-123`'s re-run: the opening screen is live and Cancel works for a link opened this way.
test('opening a heavy link can be cancelled, and Start WarpCad returns to the editor', async ({ page }, info) => {
  const link = await encodeShareLink(heavyRecords(60), { name: 'Chain of spheres' })
  await openApp(page)
  const input = await pointer(page, info)
  await openDialog(page, input)
  await page.getByTestId('open-link-input').fill(link)
  await input.press(page.getByTestId('open-link-submit'))
  await input.press(page.getByTestId('shared-cancel'))
  await expect(page.getByTestId('shared-incomplete')).toHaveAttribute('data-reason', 'cancelled')
  await input.press(page.getByTestId('shared-start'))
  await expect(page.getByTestId('app-header')).toBeVisible()
  await expectBodyCount(page, 0)
})
