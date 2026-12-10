// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { test, expect } from '@playwright/test'

import { installNativeShell, nativeCalls } from './fixtures/nativeShell.js'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ui-180`: the Mac app's Live MCP access sheet has **Install for Claude desktop**, which opens
 * the `warpcad.mcpb` the shell ships so the Claude desktop app shows its install sheet. Driven at `/`
 * with the fake Tauri bridge (`e2e/fixtures/nativeShell.js`); the Rust command's own rules (an empty
 * placeholder is refused) are tested in `warpcad-native/src-tauri/src/claude_extension.rs`.
 *
 *  1. Mac: the sheet shows the button; clicking it calls `open_claude_extension` and the status says
 *     to choose Install in Claude.
 *  2. Mac, the shell refuses: the reason shows as an alert, and **Show in Finder** reveals the file.
 *  3. iPad: no button, since iPadOS has no Claude desktop app.
 *
 * Touches the native bridge and the sheet's layout: Chromium, Firefox and WebKit at phone, tablet and
 * laptop, with a picture of the sheet at each.
 *
 *     npm run test:e2e:headless -- e2e/native-mcp-install-claude-desktop.e2e.js
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'native-mcp-install-claude-desktop')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/** @param {import('@playwright/test').Page} page @param {string} platform */
async function openSheet(page, platform) {
  await installNativeShell(page, { platform })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await clickAssistant(page)
  await expect(page.getByTestId('ai-key-sheet')).toBeVisible()
  await page.getByTestId('ai-key-connect').click()
  await expect(page.getByTestId('ai-connect-sheet')).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
const extensionCalls = async (page) => (await page.evaluate(() => /** @type {any} */ (window).__nativeShell.calls)).filter((/** @type {{ cmd: string }} */ c) => c.cmd === 'open_claude_extension')

test('on a Mac the button opens the bundled extension and says to choose Install in Claude', async ({ page }, testInfo) => {
  await openSheet(page, 'macos')
  const button = page.getByTestId('mcp-install-claude-desktop')
  await expect(button).toBeVisible()
  expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
  await button.click()
  await expect(page.getByTestId('mcp-install-claude-desktop-status')).toContainText('choose Install')
  expect(await extensionCalls(page)).toEqual([{ cmd: 'open_claude_extension', args: { reveal: false } }])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByTestId('ai-connect-sheet').screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}.png`) })
})

test('when the shell cannot open it, the reason shows and Show in Finder reveals the file', async ({ page }) => {
  await openSheet(page, 'macos')
  await page.evaluate(() => /** @type {any} */ (window).__nativeShell.failExtension('warpcad.mcpb was not bundled in this build'))
  await page.getByTestId('mcp-install-claude-desktop').click()
  const status = page.getByTestId('mcp-install-claude-desktop-status')
  await expect(status).toHaveAttribute('role', 'alert')
  await expect(status).toContainText('not bundled')
  await page.evaluate(() => /** @type {any} */ (window).__nativeShell.failExtension(null))
  await page.getByTestId('mcp-install-claude-desktop-reveal').click()
  await expect.poll(async () => (await extensionCalls(page)).map((c) => c.args.reveal)).toEqual([false, true])
})

test('on an iPad there is no button, and the command is never called', async ({ page }) => {
  await openSheet(page, 'ios')
  await expect(page.getByTestId('ai-connect-lan-row')).toBeVisible()
  await expect(page.getByTestId('mcp-install-claude-desktop')).toHaveCount(0)
  expect(await nativeCalls(page)).not.toContain('open_claude_extension')
})
