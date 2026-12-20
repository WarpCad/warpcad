// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { connectMcpClient } from '../mcp/claudeCodeStandIn.js'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-058` — **Connect an agent**: a local copy (here the flagged preview build, which finds
 * its host the way `npm start` does) offers the card in the Assistant with no click needed to find
 * it. Against the real app at `/`.
 *
 * - Every project: the card is there in the Assistant's chat, shows the three steps and the
 *   exact setup line, fits the viewport (phone, tablet, laptop) with a snapshot at each, and
 *   **Not now** hides it until a reload.
 * - Chromium laptop only: enabling access, both copy buttons, a real MCP client's first call, and
 *   the card folding into **MCP agent · connected**. One lease at a time, so one project holds it.
 * - The hosted (unflagged) build shows no card: `live-bridge-opt-out.e2e.js` and the default
 *   preview project cover that (`ai-connect-hosted` in `ai-hosted-live-mcp.e2e.js`).
 *
 * Engines: all three (`CLAUDE.md`: the owner asked for "any browser"; loopback rules differ).
 */

const ORIGIN = 'http://127.0.0.1:5185'
const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'ai-connect-agent-card')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

/**
 * The card lives at the top of the Assistant's chat. With a key saved the Assistant opens there; with
 * none it opens the key sheet, whose **Live MCP access…** button reaches the sheet with the same steps.
 * The chat is opened directly so this spec is about the card, not the key sheet.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openChat(page) {
  await clickAssistant(page)
  await page.evaluate(async () => {
    const { useAssistantStore } = await window.__e2eImport('/src/stores/assistant.js')
    useAssistantStore().view = 'chat'
  })
}

test.beforeEach(async ({ page, context }) => {
  test.skip(process.env.E2E_PREVIEW !== '1', 'needs the flagged preview build (E2E_PREVIEW=1)')
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await page.goto(`${ORIGIN}/`)
  await expect(page.getByTestId('viewport')).toBeVisible()
  await openChat(page)
  // On a phone the chat opens at half height; the card needs the tall sheet.
  const tall = page.getByTestId('ai-sheet-full')
  if (await tall.isVisible()) await tall.click()
})

test('the card is offered without a click, lists the three steps, fits, and Not now hides it until reload', async ({ page }, testInfo) => {
  const card = page.getByTestId('ai-connect-card')
  await expect(card).toBeVisible()
  await expect(page.getByTestId('ai-card-step-access')).toBeVisible()
  await expect(page.getByTestId('ai-card-step-setup')).toBeVisible()
  await expect(page.getByTestId('ai-card-step-prompt')).toBeVisible()
  // Access is off until the user enables it: discovery never enables anything.
  await expect(card).toHaveAttribute('data-access', 'off')
  await expect(page.getByTestId('ai-card-setup-command')).toHaveText('claude mcp add --scope user --transport http warpcad http://127.0.0.1:5185/mcp')

  const box = await card.boundingBox()
  const viewport = page.viewportSize()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1)
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}.png`) })

  await page.getByTestId('ai-card-dismiss').click()
  await expect(card).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('viewport')).toBeVisible()
  await openChat(page)
  await expect(page.getByTestId('ai-connect-card')).toBeVisible()
})

test('enable, copy both commands, a first MCP call folds the card into the connected chip', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-laptop', 'one project holds the lease at a time')
  test.setTimeout(90_000)
  await page.getByTestId('ai-card-lease').selectOption('15m')
  await page.getByTestId('ai-card-enable').click()
  await expect(page.getByTestId('ai-card-waiting')).toHaveText('Waiting for an agent…')
  await expect(page.getByTestId('ai-connect-card')).toHaveAttribute('data-access', 'on')

  await page.getByTestId('ai-card-copy-setup').click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('claude mcp add --scope user --transport http warpcad http://127.0.0.1:5185/mcp')
  await page.getByTestId('ai-card-copy-starter').click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('/mcp__warpcad__start')

  const client = await connectMcpClient(`${ORIGIN}/mcp`)
  try {
    const result = await client.call('create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [40, 40, 40] }, request: 'add a 40 mm cube' })
    expect(result.isError, result.text).toBe(false)
    await expect(page.getByTestId('ai-bridge-chip')).toHaveText('MCP agent · connected')
    await expect(page.getByTestId('ai-connect-card')).toHaveCount(0)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  } finally {
    await client.close()
  }
})
