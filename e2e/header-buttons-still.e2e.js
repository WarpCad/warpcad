// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * `TODO/ui-181` — the header buttons stay where they are while the *agent working* chip comes and
 * goes and while the save status changes its words. An agent driving the app saw **File** at
 * x = 898, 846 and 1004 px in one session, and clicks aimed at it landed on **Help**.
 *
 * Reads the box of every header button that is on screen at the project's viewport (phone, tablet
 * or laptop) before, during and after an agent call that shows the chip, and with a long save
 * status message in and out; each x stays within 1 px. Against the real app at `/`.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`)
 *
 * Layout only: no WebGL, WASM or persistence beyond mounting, so the rotating pair covers the
 * engines (run once on WebKit too, whose flex gaps differ). All three viewports, a picture at each.
 * The closed finding `ui-169` (the header at 641 to 1100 px with the chip) is re-run by
 * `header-width-budget.e2e.js`.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'header-buttons-still')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

// Silent HMR socket: the dev host would otherwise broadcast live-access status over the state set here.
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
})

/** The header's buttons that can sit left of the AI entry. */
const BUTTONS = ['undo-button', 'redo-button', 'timeline-toggle', 'file-menu-button', 'help-open']

/** @param {import('@playwright/test').Page} page @returns {Promise<Record<string, number>>} x by test id */
async function positions(page) {
  return page.getByTestId('app-header').evaluate((bar, ids) => {
    const out = {}
    for (const id of ids) {
      const el = bar.querySelector(`[data-testid="${id}"]`)
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width > 0) out[id] = r.x
    }
    return out
  }, BUTTONS)
}

/**
 * @param {Record<string, number>} base the resting x by test id
 * @param {Record<string, number>} now x by test id now
 * @param {string} state
 */
function expectStill(base, now, state) {
  expect(Object.keys(now), `buttons on screen, ${state}`).toEqual(Object.keys(base))
  for (const id of Object.keys(base)) expect(Math.abs(now[id] - base[id]), `${id} moved ${state}`).toBeLessThanOrEqual(1)
}

test('the header buttons do not move when the working chip or a long status comes and goes', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await page.evaluate(async () => {
    const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
    useDocumentStore().append({ id: 'base', op: 'primitive.cuboid', name: 'Base', params: { size: [10, 10, 2], center: [0, 0, 1] } })
  })
  await expect(page.getByTestId('save-status-text')).toHaveText(/^Saved · \d\d:\d\d$/, { timeout: 10_000 })
  const shot = (state) => page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-${state}.png`), clip: { x: 0, y: 0, width: page.viewportSize().width, height: 120 } })

  const base = await positions(page)
  expect(Object.keys(base)).toContain('file-menu-button')
  await shot('rest')

  // An agent call over the live bridge starts: the chip mounts.
  await page.evaluate(async () => {
    const { useAiChatStore } = await window.__e2eImport('/src/stores/aiChat.js')
    Object.assign(useAiChatStore(), { bridgeWorking: true, workingOrigin: 'mcp' })
  })
  await expect(page.getByTestId('ai-working-chip')).toBeVisible()
  expectStill(base, await positions(page), 'while the chip shows')
  await shot('working')

  // A long status message while the chip shows (the chip may grow to its cap).
  await page.evaluate(async () => {
    const { usePersistenceStore } = await window.__e2eImport('/src/stores/persistence.js')
    usePersistenceStore().notice = 'Exported union-1.stl — 278 triangles in a long message'
  })
  await expect(page.getByTestId('save-status-text')).toContainText('Exported union-1.stl')
  expectStill(base, await positions(page), 'with a long status and the chip')
  await shot('working-long-status')

  // The call ends: the chip unmounts.
  await page.evaluate(async () => {
    const { useAiChatStore } = await window.__e2eImport('/src/stores/aiChat.js')
    useAiChatStore().bridgeWorking = false
  })
  await expect(page.getByTestId('ai-working-chip')).toHaveCount(0)
  expectStill(base, await positions(page), 'with a long status, chip gone')

  // The status returns to rest.
  await page.evaluate(async () => {
    const { usePersistenceStore } = await window.__e2eImport('/src/stores/persistence.js')
    usePersistenceStore().notice = ''
  })
  await expect(page.getByTestId('save-status-text')).not.toContainText('Exported union-1.stl')
  expectStill(base, await positions(page), 'after everything ended')
  await shot('after')
})
