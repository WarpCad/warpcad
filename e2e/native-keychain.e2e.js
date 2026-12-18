// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { installNativeShell, nativeKeychain } from './fixtures/nativeShell.js'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-025`: inside the iOS app the Anthropic key lives in the Keychain, not in IndexedDB.
 * Driven at `/` with the fake Tauri bridge (`e2e/fixtures/nativeShell.js`) and its in-memory
 * Keychain. The Anthropic API is stubbed; no real key and no real network.
 *
 *  1. paste a key in **Assistant**, **Save and test**: the fake Keychain holds it under the
 *     `anthropic` account, the `warpcad-credentials` database is empty, and the sheet's line says
 *     *Keychain*;
 *  2. a key an earlier version left in IndexedDB is moved on the next launch: the Keychain holds it,
 *     IndexedDB is emptied, and the panel finds the key (the `ai-020` repro: it must not say "no key").
 *
 *  3. (`TODO/io-053`) in the Android and Windows apps, where the shell has no Keychain, a saved key goes to
 *     IndexedDB and is still there after a reload (it used to last for the session only).
 *
 *  4. (`TODO/ui-188`) the sheet and the repository dialog say where the secret really is: *in this device's Keychain*
 *     (iOS), *in this Mac's Keychain* (macOS), *in this app* (Android, Windows), *in this browser* (a plain browser);
 *     the gist token's dialog says *in this app* in every native shell. Checked before and after saving, and that
 *     the line fits the 390 px sheet without sideways scrolling.
 *
 * Persistence, so Chromium, Firefox and WebKit; the sheet line wraps at phone width, so phone,
 * tablet and laptop.
 *
 *     npm run test:e2e:headless -- e2e/native-keychain.e2e.js
 */

const KEY = 'sk-ant-api03-KEYCHAINSENTINEL_sentinel-0123456789-abcdef'
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
}

/** @param {import('@playwright/test').Page} page */
async function stubApi(page) {
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    await route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ input_tokens: 8 }) })
  })
}

/**
 * Every record in the `warpcad-credentials` database, as `{ key: value }`.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Record<string, unknown>>}
 */
const credentialRecords = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('warpcad-credentials', 1)
        open.onupgradeneeded = () => open.result.createObjectStore('credentials')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const tx = db.transaction('credentials', 'readonly')
          const keys = tx.objectStore('credentials').getAllKeys()
          const values = tx.objectStore('credentials').getAll()
          tx.oncomplete = () => {
            db.close()
            resolve(Object.fromEntries(keys.result.map((k, i) => [k, values.result[i]])))
          }
        }
      }),
  )

/**
 * Leave a key in IndexedDB the way a version before this change did.
 *
 * @param {import('@playwright/test').Page} page
 */
const seedLegacyKey = (page) =>
  page.evaluate(
    (key) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('warpcad-credentials', 1)
        open.onupgradeneeded = () => open.result.createObjectStore('credentials')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const tx = db.transaction('credentials', 'readwrite')
          tx.objectStore('credentials').put({ key }, 'ai-anthropic')
          tx.oncomplete = () => {
            db.close()
            resolve(null)
          }
        }
      }),
    KEY,
  )

test.beforeEach(async ({ page }) => {
  // The Android and Windows tests below install their own shell; `installNativeShell` twice would stack two bridges.
  if (test.info().title.includes('[no-keychain]')) return
  await installNativeShell(page, { platform: 'ios' })
  await stubApi(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
})

test('in the iOS app a saved key is in the Keychain, IndexedDB holds nothing, and the sheet says Keychain', async ({ page }) => {
  await clickAssistant(page)
  await expect(page.getByTestId('ai-key-sheet')).toBeVisible()
  await page.getByTestId('ai-key-input').fill(KEY)
  await page.getByTestId('ai-key-save').click()
  await expect(page.getByTestId('ai-key-status-text')).toContainText('Connected')

  expect(JSON.parse((await nativeKeychain(page)).anthropic)).toEqual({ key: KEY })
  expect(await credentialRecords(page)).toEqual({})
  await expect(page.getByTestId('ai-key-note')).toContainText("Stored in this device's Keychain.")
  await expect(page.getByTestId('ai-key-note')).not.toContainText('browser')
})

test('a key an earlier version left in IndexedDB moves into the Keychain on the next launch', async ({ page }) => {
  await seedLegacyKey(page)
  expect(Object.keys(await credentialRecords(page))).toEqual(['ai-anthropic'])
  await page.reload()
  await expect(page.getByTestId('viewport')).toBeVisible()

  // The panel finds the key: it is not told there is none (`ai-020`).
  await expect(page.getByTestId('assistant-dot')).toHaveAttribute('data-dot-state', 'saved')
  await expect.poll(async () => JSON.parse((await nativeKeychain(page)).anthropic ?? 'null')).toEqual({ key: KEY })
  await expect.poll(() => credentialRecords(page)).toEqual({})

  // Opened with a stored key that has not been tested this launch, the panel names where it lives.
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-connection-text')).toContainText('Keychain')
})

for (const platform of ['android', 'windows']) {
  test(`[no-keychain] in the ${platform} app a saved key stays in IndexedDB and survives a reload`, async ({ page }) => {
    await installNativeShell(page, { platform })
    await stubApi(page)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()

    await clickAssistant(page)
    await expect(page.getByTestId('ai-key-sheet')).toBeVisible()
    await page.getByTestId('ai-key-input').fill(KEY)
    await page.getByTestId('ai-key-save').click()
    await expect(page.getByTestId('ai-key-status-text')).toContainText('Connected')

    // No Keychain here: the browser store holds the key, and nothing went to the shell's Keychain.
    expect(await nativeKeychain(page)).toEqual({})
    expect(await credentialRecords(page)).toEqual({ 'ai-anthropic': { key: KEY } })
    await expect(page.getByTestId('ai-key-note')).toContainText('Stored in this app.')

    await page.reload()
    await expect(page.getByTestId('viewport')).toBeVisible()
    await expect(page.getByTestId('assistant-dot')).toHaveAttribute('data-dot-state', 'saved')
    await clickAssistant(page)
    await expect(page.getByTestId('assistant-connection-text')).not.toContainText('Keychain')
    expect(await credentialRecords(page)).toEqual({ 'ai-anthropic': { key: KEY } })
  })
}

/**
 * The page has no sideways scroll: the longer phrase wraps inside the dialog (390 px phone, `TODO/ui-188`).
 *
 * @param {import('@playwright/test').Page} page
 */
const fitsAcross = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

/** What each place reads, by platform: the sheet, the repository dialog and the gist dialog (`TODO/ui-188`). */
const PLACES = [
  { platform: 'ios', place: "in this device's Keychain", web: 'in this app' },
  { platform: 'macos', place: "in this Mac's Keychain", web: 'in this app' },
  { platform: 'android', place: 'in this app', web: 'in this app' },
  { platform: 'windows', place: 'in this app', web: 'in this app' },
]

for (const { platform, place, web } of PLACES) {
  test(`[no-keychain] the ${platform} app's key sheet and connect dialogs say ${place}`, async ({ page }) => {
    await installNativeShell(page, { platform })
    await stubApi(page)
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()

    await clickAssistant(page)
    await expect(page.getByTestId('ai-key-note')).toContainText(`Stored ${place}.`)
    await expect(page.getByTestId('ai-key-note')).not.toContainText('browser')
    expect(await fitsAcross(page)).toBe(true)
    await page.getByTestId('ai-key-input').fill(KEY)
    await page.getByTestId('ai-key-save').click()
    await expect(page.getByTestId('ai-key-status-text')).toContainText('Connected')
    await expect(page.getByTestId('ai-key-note')).toContainText(`Stored ${place}.`)
    await page.getByTestId('ai-key-done').click()

    await page.evaluate(async () => {
      const menu = await /** @type {any} */ (window).__e2eImport('/src/stores/fileMenu.js')
      menu.useFileMenuStore().openConnect()
    })
    await expect(page.getByTestId('hosted-connect-dialog')).toContainText(`It is stored ${place}`)
    await expect(page.getByTestId('hosted-connect-dialog')).not.toContainText('IndexedDB')
    expect(await fitsAcross(page)).toBe(true)
    await page.getByTestId('hosted-connect-cancel').click()

    await page.evaluate(async () => {
      const menu = await /** @type {any} */ (window).__e2eImport('/src/stores/fileMenu.js')
      menu.useFileMenuStore().openGistConnect()
    })
    await expect(page.getByTestId('gist-connect-help')).toContainText(`It is kept ${web} only`)
    expect(await fitsAcross(page)).toBe(true)
  })
}
