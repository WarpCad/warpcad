// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * `TODO/ui-078` — the header's width budget, measured (not summed). At every viewport each header
 * control's right edge is inside the viewport; at phone width no two tap targets overlap and
 * neighbours keep at least an 8 px gap; and (dev host) the grouped **AI** menu opens both entries.
 * Against the real app at `/`.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`)
 *
 * All three viewports with a snapshot at each, on all three engines: WebKit and Firefox lay out
 * flex gaps and `scrollWidth` differently (`ui-075`). No WebGL/WASM/persistence beyond mounting.
 *
 * `TODO/ui-169` — between the phone layout and a tablet (641 to 819 px, an iPad in Split View) every
 * control's content stays in its own box and no control is painted over another. Those tests set
 * their own widths, so any one project per engine covers them.
 *
 * `TODO/ui-235` — on a phone narrower than 390 px (and, while the working chip is in the row, up to
 * 429 px) no header control is painted over another. Those tests set their own widths too.
 *
 * `TODO/ui-173` — with a release build's longer version label, History keeps its padding at 820 to
 * 1120 px: the version stacks under the title, and History never gives width to the save status.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'header-width-budget')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

// Silent HMR socket: the dev host would otherwise broadcast live-access status over the state set here.
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {})
})

/** @param {import('@playwright/test').Page} page */
async function headerBoxes(page) {
  return page.getByTestId('app-header').evaluate((bar) => {
    const out = []
    for (const el of bar.querySelectorAll('button, [role="button"], a')) {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden') continue
      // Skip anything inside the open menu: it is a popover, not part of the row.
      if (el.closest('[data-testid="ai-menu"]')) continue
      out.push({ id: el.getAttribute('data-testid') || el.className, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right })
    }
    return out
  })
}

for (const bridge of ['unavailable', 'idle']) {
  test(`every header control stays inside the viewport (bridge ${bridge})`, async ({ page }, testInfo) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.evaluate(async (value) => {
      const { useAiChatStore } = await window.__e2eImport('/src/stores/aiChat.js')
      useAiChatStore().bridge = value
    }, bridge)
    const width = page.viewportSize().width
    const boxes = await headerBoxes(page)
    expect(boxes.length).toBeGreaterThan(3)
    for (const b of boxes) expect(b.right, `${b.id} right edge`).toBeLessThanOrEqual(width)
    const bar = await page.getByTestId('app-header').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
    expect(bar.scroll).toBeLessThanOrEqual(bar.client)
    if (testInfo.project.name.endsWith('phone')) {
      const taps = boxes.filter((b) => b.w >= 43.5 && b.h >= 43.5).sort((a, b) => a.x - b.x)
      for (let i = 1; i < taps.length; i += 1) {
        const gap = taps[i].x - taps[i - 1].right
        expect(gap, `gap ${taps[i - 1].id} → ${taps[i].id}`).toBeGreaterThanOrEqual(7.5)
      }
      console.log(`[budget ${testInfo.project.name} ${bridge}]`, JSON.stringify(boxes.map((b) => [b.id, Math.round(b.x * 10) / 10, Math.round(b.right * 10) / 10])))
    }
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-${bridge}.png`) })
  })
}

/**
 * What is wrong with the header row at the current width, as readable strings (empty when nothing
 * is): a control whose content is wider than its box, two controls painted over each other, a cut
 * off save status, or a button under tap size.
 *
 * @param {import('@playwright/test').Page} page
 */
function headerFaults(page) {
  return page.getByTestId('app-header').evaluate((bar) => {
    const faults = []
    const name = (el) => el.getAttribute('data-testid') || el.className
    const shown = (el) => el.getBoundingClientRect().width > 1
    const controls = [
      ...bar.querySelectorAll('.app__title-group, button, a, [data-testid="save-status"], [data-testid="ai-working-chip"]'),
    ].filter(shown)
    for (const el of [...controls, ...bar.querySelectorAll('[data-testid="save-status-text"]')]) {
      if (el.clientWidth > 1 && el.scrollWidth > el.clientWidth) faults.push(`${name(el)} content ${el.scrollWidth} in ${el.clientWidth}`)
    }
    for (const el of controls) {
      const r = el.getBoundingClientRect()
      if (r.left < -0.5 || r.right > innerWidth + 0.5) faults.push(`${name(el)} outside the window`)
      if (el.tagName === 'BUTTON' && (r.width < 43.5 || r.height < 43.5)) faults.push(`${name(el)} is ${r.width}x${r.height}`)
    }
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        if (controls[i].contains(controls[j]) || controls[j].contains(controls[i])) continue
        const a = controls[i].getBoundingClientRect()
        const b = controls[j].getBoundingClientRect()
        const over = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        if (over > 0.5) faults.push(`${name(controls[i])} overlaps ${name(controls[j])} by ${Math.round(over)}`)
      }
    }
    return faults
  })
}

/** The widths `ui-169` measured (641 to 800) and the last one before the words return. */
const SQUEEZED_WIDTHS = [641, 720, 780, 800, 819]

/**
 * A deployed build's version label (version and commit) is wider than a local build's, so the row is
 * measured with one that long.
 *
 * @param {import('@playwright/test').Page} page
 */
function releaseVersionLabel(page) {
  return page.getByTestId('app-version').evaluate((el) => {
    el.textContent = 'v1.30.0 · d9f8e8a'
  })
}

test('641 to 819 px: every header control keeps its content in its own box', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  // A real edit, so the chip carries its longest routine message.
  await page.evaluate(async () => {
    const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
    useDocumentStore().append({ id: 'base', op: 'primitive.cuboid', name: 'Base', params: { size: [10, 10, 2], center: [0, 0, 1] } })
  })
  await expect(page.getByTestId('save-status-text')).toHaveText(/^Saved · \d\d:\d\d$/, { timeout: 10_000 })

  await releaseVersionLabel(page)

  const history = page.getByTestId('timeline-toggle')
  const label = history.locator('.timeline-toggle__label')
  for (const width of SQUEEZED_WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => headerFaults(page), { message: `header at ${width}px` }).toEqual([])
    await expect(history).toHaveAccessibleName('Open History')
    await expect(label).toBeHidden()
    await expect(page.getByTestId('assistant-button')).toHaveAccessibleName(/^Assistant/)
    await expect(page.getByTestId('app-version')).toBeVisible()
    const status = page.getByTestId('save-status-text')
    expect(await status.evaluate((el) => el.scrollWidth <= el.clientWidth), `save status cut off at ${width}px`).toBe(true)
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-${width}.png`), clip: { x: 0, y: 0, width, height: 120 } })
  }
  // The words come back at the tablet width.
  await page.setViewportSize({ width: 820, height: 900 })
  await expect(label).toBeVisible()
  await expect(page.getByTestId('assistant-button').locator('.assistant-button__label')).toHaveCSS('position', 'static')

  // History still opens the panel from the icon-only button.
  await page.setViewportSize({ width: 720, height: 900 })
  await history.click()
  await expect(page.getByTestId('timeline-panel')).toBeVisible()
  await expect(history).toHaveAccessibleName('Close History')
  await expect.poll(() => headerFaults(page), { message: 'header at 720px, History open' }).toEqual([])
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-720-history.png`) })
})

// The working chip adds a header item, and spilled over the save status up to about 950 px. Its
// longest wording is a browser agent's.
for (const who of ['assistant', 'browser agent']) {
  test(`641 px and up: the header still fits while the ${who} is working`, async ({ page }, testInfo) => {
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toBeVisible()
    await page.evaluate(async (value) => {
      const { useAiChatStore } = await window.__e2eImport('/src/stores/aiChat.js')
      const chat = useAiChatStore()
      if (value === 'assistant') chat.running = true
      else Object.assign(chat, { bridgeWorking: true, workingOrigin: 'webmcp' })
    }, who)
    await releaseVersionLabel(page)
    const chip = page.getByTestId('ai-working-chip')
    await expect(chip).toHaveAccessibleName(who === 'assistant' ? 'Assistant working' : 'Browser agent working')
    for (const width of [641, 720, 780, 819, 820, 900, 1099]) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(() => headerFaults(page), { message: `header at ${width}px, ${who} working` }).toEqual([])
      await expect(chip.locator('.ai-working__text')).toBeHidden()
      const status = page.getByTestId('save-status-text')
      expect(await status.evaluate((el) => el.scrollWidth <= el.clientWidth), `save status cut off at ${width}px`).toBe(true)
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-${width}-${who.replace(' ', '-')}.png`), clip: { x: 0, y: 0, width, height: 120 } })
    }
    // The words come back at the wide header.
    await page.setViewportSize({ width: 1100, height: 900 })
    await expect(chip.locator('.ai-working__text')).toBeVisible()
  })
}

/** A routine status message longer than "Saved · 08:55": the chip may cut it off, History must not pay for it. */
const LONG_STATUS = 'Exported union-1.stl — 278 triangles'

/**
 * `TODO/ui-173`: with a release build's version label History keeps the box it has at 900 px, at
 * 820 and 840 px idle and at 1100 and 1120 px during an AI turn, with a short or a long save status.
 */
test('820 to 1120 px: a release version label leaves History its padding', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await page.evaluate(async () => {
    const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
    useDocumentStore().append({ id: 'base', op: 'primitive.cuboid', name: 'Base', params: { size: [10, 10, 2], center: [0, 0, 1] } })
  })
  const status = page.getByTestId('save-status-text')
  await expect(status).toHaveText(/^Saved · \d\d:\d\d$/, { timeout: 10_000 })
  await releaseVersionLabel(page)

  const history = page.getByTestId('timeline-toggle')
  const historyWidth = async () => (await history.boundingBox()).width
  await page.setViewportSize({ width: 900, height: 900 })
  const full = await historyWidth()

  /** @param {number} width @param {string} state */
  async function check(width, state) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => headerFaults(page), { message: `header at ${width}px, ${state}` }).toEqual([])
    await expect.poll(historyWidth, { message: `History at ${width}px, ${state}` }).toBeGreaterThan(full - 1)
    await expect(history.locator('.timeline-toggle__label')).toBeVisible()
    await expect(page.getByTestId('app-version')).toBeVisible()
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-${width}-${state}.png`), clip: { x: 0, y: 0, width, height: 120 } })
  }

  for (const width of [820, 840]) await check(width, 'idle')

  await page.evaluate(async () => {
    const { useAiChatStore } = await window.__e2eImport('/src/stores/aiChat.js')
    useAiChatStore().running = true
  })
  await expect(page.getByTestId('ai-working-chip')).toBeAttached()
  for (const width of [1100, 1120]) await check(width, 'working')

  // A longer message is cut off inside the status chip instead of squeezing History.
  await status.evaluate((el, text) => {
    el.textContent = text
  }, LONG_STATUS)
  for (const width of [820, 860, 1100, 1120]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(historyWidth, { message: `History at ${width}px, long status, working` }).toBeGreaterThan(full - 1)
    const assistant = await page.getByTestId('assistant-button').boundingBox()
    expect(assistant.x + assistant.width).toBeLessThanOrEqual(width)
  }
})

/** Every narrow-phone width where the header's budget changes, and both sides of each change (`TODO/ui-235`). */
const PHONE_WIDTHS = [320, 344, 359, 360, 374, 375, 384, 389, 390]

/** @param {import('@playwright/test').Page} page */
async function appWithAnEdit(page) {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await page.evaluate(async () => {
    const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
    useDocumentStore().append({ id: 'base', op: 'primitive.cuboid', name: 'Base', params: { size: [10, 10, 2], center: [0, 0, 1] } })
  })
  await expect(page.getByTestId('save-status-text')).toHaveText(/^Saved · \d\d:\d\d$/, { timeout: 10_000 })
  await releaseVersionLabel(page)
}

test('320 to 390 px: no header button is painted over another', async ({ page }, testInfo) => {
  await appWithAnEdit(page)
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: 568 })
    await expect.poll(() => headerFaults(page), { message: `header at ${width}px` }).toEqual([])
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-phone-${width}.png`), clip: { x: 0, y: 0, width, height: 80 } })
  }
})

test('320 to 429 px: the header still fits while the Assistant is working', async ({ page }, testInfo) => {
  await appWithAnEdit(page)
  await page.evaluate(async () => {
    const { useAiChatStore } = await window.__e2eImport('/src/stores/aiChat.js')
    useAiChatStore().running = true
  })
  await expect(page.getByTestId('ai-working-chip')).toBeAttached()
  for (const width of [...PHONE_WIDTHS, 402, 414, 429, 430]) {
    await page.setViewportSize({ width, height: 700 })
    await expect.poll(() => headerFaults(page), { message: `header at ${width}px, working` }).toEqual([])
    await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-phone-${width}-working.png`), clip: { x: 0, y: 0, width, height: 80 } })
  }
})

test('320 px: a tap on the right edge of File opens File, and the version is in Help', async ({ page }) => {
  await appWithAnEdit(page)
  const file = page.getByTestId('file-menu-button')
  const box = await file.boundingBox()
  await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2)
  await expect(page.getByTestId('file-menu')).toBeVisible()
  await expect(page.getByTestId('ai-key-sheet')).toHaveCount(0)
  // The header has no room for the version here, so Help carries it.
  expect((await page.locator('.app__title-group').boundingBox()).width).toBeLessThanOrEqual(1)
  await page.getByTestId('file-help').click()
  await expect(page.getByTestId('help-version-label')).toBeVisible()
  await expect(page.getByTestId('help-version-label')).toHaveText(/dev|v\d/)
  // And the Assistant still opens from the header. A dev host with live access groups it under one
  // **AI** button (`TODO/ui-078`), so that is what stands at the right edge there.
  await page.goto('/')
  const group = page.getByTestId('ai-menu-button')
  const assistant = page.getByTestId('assistant-button')
  await expect(group.or(assistant)).toBeVisible()
  if (await group.isVisible()) await group.click()
  await assistant.click()
  await expect(page.getByTestId('ai-key-sheet').or(page.getByTestId('assistant-panel')).first()).toBeVisible()
})

test('390 px keeps the title with a one-line version; 375 px wraps the version', async ({ page }) => {
  await appWithAnEdit(page)
  const version = page.getByTestId('app-version')
  const lines = () => version.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(version).toBeInViewport()
  expect(await lines()).toBe(1)
  await page.setViewportSize({ width: 375, height: 667 })
  await expect(version).toBeInViewport()
  expect(await lines()).toBe(2)
  await expect(page.getByRole('heading', { name: 'WarpCad', level: 1 })).toBeInViewport()
})

test('phone (dev host): the AI menu opens both entries', async ({ page }, testInfo) => {
  test.skip(process.env.E2E_PREVIEW === '1', 'the grouped menu exists only on the dev host: E2E_DEV=1 npx playwright test e2e/header-width-budget.e2e.js')
  test.skip(!testInfo.project.name.endsWith('phone'), 'The group is the phone-width layout.')
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  const trigger = page.getByTestId('ai-menu-button')
  await expect(trigger).toBeVisible()
  await expect(page.getByTestId('assistant-button')).toHaveCount(0)
  await trigger.click()
  const menu = page.getByTestId('ai-menu')
  await expect(menu).toBeVisible()
  for (const id of ['assistant-button', 'live-mcp-button']) {
    const box = await page.getByTestId(id).boundingBox()
    expect(box.height).toBeGreaterThanOrEqual(43.5)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width)
  }
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-menu.png`) })
  // Escape dismisses; the Live MCP row opens the access sheet; the Assistant row opens the chat/key sheet.
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await trigger.click()
  await page.getByTestId('live-mcp-button').click()
  await expect(page.getByTestId('ai-connect-sheet')).toBeVisible()
  await expect(menu).toBeHidden()
})
