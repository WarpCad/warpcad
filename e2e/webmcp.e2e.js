// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { agentCall, installFakeWebMcp, registeredNames, webMcpMeta } from './support/fakeWebMcp.js'
import { clickAssistant, revealAssistantButton } from './support/assistantEntry.js'

/**
 * WebMCP, driven end to end against `/` (`TODO/ai-021`, `docs/decisions/ai-partner.md`
 * Decision 13). The real API is Chromium-behind-a-flag only and cannot be switched on in a
 * Playwright-launched browser, so a fake `document.modelContext` is injected with
 * `addInitScript`, shaped as the draft describes it: `registerTool(tool, { signal })`, aborting
 * the signal unregisters, a live name cannot be registered twice, and an agent's call gets back
 * the JSON of what `execute` returned. Everything after the fake is the real app: the tab
 * endpoint, the document, the viewport, History and **Undo AI turn**.
 *
 * - **Default on.** With the API present the tools are registered on load, with no opt-in.
 * - **Early click** (`TODO/testing-074`). **Assistant** opens the panel even before the lazily loaded
 *   tool registry has arrived.
 * - **The switch.** **Browser agents · on/off** in the Assistant header unregisters everything
 *   and is remembered across a reload (per browser profile, IndexedDB).
 * - **Visibility.** A hidden tab unregisters; visible again re-registers (Decision 13 point 5).
 * - **Absent API.** No chip, no throw, and the panel's routes are as before.
 * - **Why nothing is registered** (`TODO/ai-024`). The chip counts the tools (**on — N tools**) or
 *   says why there are none (**on, but the tab is hidden**), and the same diagnostic line is on the
 *   chip (`data-webmcp`) and in `<meta name="warpcad-webmcp">`, `api=none` included. The no-key
 *   line is true and the disabled composer repeats it word for word. The **Live MCP access**
 *   dialog names its endpoint on the dev host; on a built copy (`E2E_PREVIEW=1`) it points at
 *   Browser agents and the file route instead of "run npm run dev".
 *
 * Engines: all three — `execute` drives persistence and the WebGL viewport, and the fake works
 * in each. The hidden-at-load fake is Chromium-only (the real API is Chromium-only; Firefox and
 * WebKit are covered by "chip absent, nothing throws"). Viewports: all three, a snapshot at each, since the chip sits in the Assistant header
 * that becomes a bottom sheet at phone and tablet width.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'webmcp-snapshots')

/** @param {import('@playwright/test').TestInfo} testInfo */
const isLaptop = (testInfo) => testInfo.project.name.endsWith('-laptop')

/**
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {string} name
 */
async function snapshot(page, testInfo, name) {
  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${name}-${testInfo.project.name}.png`) })
}

/**
 * Pretend the tab went to the background (or came back) the way a browser reports it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {'hidden' | 'visible'} state
 */
async function setVisibility(page, state) {
  await page.evaluate((state) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
}

/** @param {import('@playwright/test').Page} page */
async function openHistory(page) {
  if (await page.getByTestId('timeline-panel').isVisible()) return
  await page.getByTestId('timeline-toggle').click()
  await expect(page.getByTestId('timeline-panel')).toBeVisible()
}

test('a browser agent lists the tools, places a cube and a sphere and unions them; Undo AI turn takes the group back', async ({ page }, testInfo) => {
  test.skip(process.env.E2E_PREVIEW === '1', 'asserts the dev host\'s live-access copy: E2E_DEV=1 npx playwright test e2e/webmcp.e2e.js')
  test.setTimeout(90_000)
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()

  // Default on: registered on load, no opt-in. The registry's tool set, minus capture_view. lighten_part (ai-081), analyse_wing (ai-082), analyse_hull (ai-083) and analyse_tipping (ai-085) are listed too.
  await expect.poll(() => registeredNames(page)).toContain('create')
  const names = await registeredNames(page)
  for (const name of ['create', 'operate', 'apply_records', 'describe_scene', 'get_selection', 'select', 'list_ops', 'lighten_part', 'analyse_wing', 'analyse_hull', 'analyse_tipping']) expect(names).toContain(name)
  expect(names).not.toContain('capture_view')
  // ai-050: a bare list_ops names every op on page one, so an agent cannot conclude primitive.sphere is missing.
  const bare = await agentCall(page, 'list_ops', {})
  expect(bare.ok, JSON.stringify(bare)).toBe(true)
  expect(bare.create).toContain('primitive.sphere')
  expect(bare.page).toBeUndefined()
  // ai-030: the cheap path — a summary is every op with param names only, and one op can be asked for in full.
  const summary = await agentCall(page, 'list_ops', { detail: 'summary' })
  expect(summary.ok, JSON.stringify(summary)).toBe(true)
  // WebMCP pages a long list to its advised size, so the summary is a first page that says how many there are.
  expect(summary.page.total).toBeGreaterThan(30)
  expect(summary.create[0].defaults).toBeUndefined()
  expect(Array.isArray(summary.create[0].params)).toBe(true)
  const one = await agentCall(page, 'list_ops', { ops: ['primitive.cylinder'] })
  expect(one.create.map((/** @type {any} */ row) => row.op)).toEqual(['primitive.cylinder'])
  expect(one.create[0].defaults).toBeDefined()
  expect(await page.evaluate(() => /** @type {any} */ (window).__webmcp.annotations('describe_scene'))).toMatchObject({ readOnlyHint: true, untrustedContentHint: true })

  // No key: with WebMCP present the Assistant opens on its panel, which says a browser agent can drive it.
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  const chip = page.getByTestId('ai-webmcp-switch')
  const count = names.length
  // ai-024: never a bare "on" — the count, and the diagnostic an agent can read.
  await expect(chip).toHaveText(`Browser agents · on — ${count} tools`)
  await expect(chip).toHaveAttribute('aria-checked', 'true')
  const diagnostic = `api=document; enabled=on; visible=yes; registered=${count}; failed=[]`
  await expect(chip).toHaveAttribute('data-webmcp', diagnostic)
  expect(await webMcpMeta(page)).toBe(diagnostic)
  // The dev host (what this suite runs on) names the local MCP agent too: Decision 13's third row (agent-neutral since ai-023).
  // ai-024: true copy — the box needs a key, the agent is used in its own panel; the composer says the same words.
  const header = page.getByTestId('assistant-connection-text')
  await expect(header).toHaveText('A browser or local MCP agent can drive this project. The box below needs an API key; ask your agent in its own panel.')
  await expect(header).not.toContainText('optional')
  await expect(header).not.toContainText('paste')
  await expect(page.getByTestId('ai-composer-reason')).toBeVisible()
  await expect(page.getByTestId('ai-composer-reason')).toHaveText(await header.innerText())
  await expect(page.getByTestId('ai-input')).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await snapshot(page, testInfo, 'on')

  // The agent places a 40 mm cube and a 20 mm sphere on top: both render, as one webmcp group.
  const cube = await agentCall(page, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], rationale: 'a 40 mm cube' })
  expect(cube.ok, JSON.stringify(cube)).toBe(true)
  const sphere = await agentCall(page, 'create', { op: 'primitive.sphere', positionMm: [0, 0, 40], params: { diameter: 20 }, rationale: 'a 20 mm sphere on top' })
  expect(sphere.ok, JSON.stringify(sphere)).toBe(true)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await expect(page.getByTestId('ai-undo-turn')).toBeEnabled()

  // Then unions them: one body.
  const union = await agentCall(page, 'operate', { op: 'boolean.union', operands: [{ id: cube.applied[0].bodyId }, { id: sphere.applied[0].bodyId }] })
  expect(union.ok, JSON.stringify(union)).toBe(true)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

  if (isLaptop(testInfo)) {
    await openHistory(page)
    for (const step of [1, 2, 3]) {
      const row = page.locator('li.row-wrap', { has: page.getByTestId(`timeline-row-${step}`) })
      await expect(row.getByTestId('chip-origin')).toHaveText('via webmcp')
    }
    await page.getByTestId('timeline-toggle').click()
  }

  // A refusal is a value the agent reads, not an exception that kills its loop.
  const refused = await agentCall(page, 'operate', { op: 'boolean.union', operands: [{ id: union.applied[0].bodyId }] })
  expect(refused.ok).toBe(false)
  expect(typeof refused.error).toBe('string')

  // Undo AI turn takes the whole group back, and the user's own Undo stack never saw it.
  await expect(page.getByTestId('undo-button')).toBeDisabled()
  await page.getByTestId('ai-undo-turn').click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  await expect(page.getByTestId('ai-notice').last()).toContainText('browser agent')
  await expect(page.getByTestId('ai-undo-turn')).toBeDisabled()

  // A hidden tab unregisters everything, and the chip says why; visible again re-registers.
  await setVisibility(page, 'hidden')
  await expect.poll(() => registeredNames(page)).toEqual([])
  await expect(chip).toHaveText('Browser agents · on, but the tab is hidden')
  await expect(chip).toHaveAttribute('data-webmcp', 'api=document; enabled=on; visible=no; registered=0; failed=[]')
  await setVisibility(page, 'visible')
  await expect.poll(() => registeredNames(page)).toContain('create')
  await expect(chip).toHaveText(`Browser agents · on — ${count} tools`)

  // Off: everything unregistered, and remembered across a reload.
  await chip.click()
  await expect(chip).toHaveText('Browser agents · off')
  await expect(chip).toHaveAttribute('aria-checked', 'false')
  await expect(chip).toHaveAttribute('data-webmcp', 'api=document; enabled=off; visible=yes; registered=0; failed=[]')
  await expect.poll(() => registeredNames(page)).toEqual([])
  await snapshot(page, testInfo, 'off')

  await page.reload()
  await expect(page.getByTestId('viewport')).toBeVisible()
  await clickAssistant(page)
  await expect(page.getByTestId('ai-webmcp-switch')).toHaveText('Browser agents · off')
  expect(await registeredNames(page)).toEqual([])

  // On again.
  await page.getByTestId('ai-webmcp-switch').click()
  await expect(page.getByTestId('ai-webmcp-switch')).toHaveText(`Browser agents · on — ${count} tools`)
  await expect.poll(() => registeredNames(page)).toContain('create')

  expect(errors).toEqual([])
})

test('a browser agent deletes a discarded body with delete_bodies; the Delete row says via webmcp and Undo AI turn brings it back (ai-051)', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect.poll(() => registeredNames(page)).toContain('delete_bodies')

  const first = await agentCall(page, 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0] })
  const second = await agentCall(page, 'create', { op: 'primitive.cuboid', positionMm: [80, 0, 0] })
  expect(first.ok && second.ok, JSON.stringify([first, second])).toBe(true)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')

  const refused = await agentCall(page, 'delete_bodies', { ids: ['no-such-body'] })
  expect(refused.ok).toBe(false)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')

  const deleted = await agentCall(page, 'delete_bodies', { ids: [first.applied[0].bodyId], rationale: 'discarded attempt' })
  expect(deleted.ok, JSON.stringify(deleted)).toBe(true)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

  if (isLaptop(testInfo)) {
    await openHistory(page)
    await expect(page.getByTestId('chip-origin').filter({ hasText: 'via webmcp' }).last()).toBeVisible()
    await expect(page.getByTestId('timeline-panel')).toContainText('Delete')
    await page.getByTestId('timeline-toggle').click()
  }

  await clickAssistant(page)
  await page.getByTestId('ai-undo-turn').click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  expect(errors).toEqual([])
})

test('a browser agent makes a body see-through with set_color; the viewport draws it translucent and Undo AI turn makes it solid again (ai-056)', async ({ page }) => {
  test.setTimeout(90_000)
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect.poll(() => registeredNames(page)).toContain('set_color')

  // The person's own cube, so Undo AI turn takes back only what the agent did to it.
  const id = 'cube-ai056'
  await page.evaluate(async (bodyId) => {
    const documentModule = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    documentModule.useDocumentStore().append({ id: bodyId, op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [0, 0, 20] } })
  }, id)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  const drawn = () => page.evaluate((bodyId) => /** @type {any} */ (window).__e2eBodyMaterials(bodyId), id)
  await expect.poll(async () => (await drawn())[0]?.opacity).toBe(1)

  expect((await agentCall(page, 'set_color', { id, opacity: 0.05 })).ok).toBe(false)
  const result = await agentCall(page, 'set_color', { id, opacity: 0.3, rationale: 'see through to check the fit' })
  expect(result.ok, JSON.stringify(result)).toBe(true)
  await expect.poll(async () => (await drawn())[0]).toMatchObject({ opacity: 0.3, transparent: true })

  await clickAssistant(page)
  await page.getByTestId('ai-undo-turn').click()
  await expect.poll(async () => (await drawn())[0]).toMatchObject({ opacity: 1, transparent: false })
  expect(errors).toEqual([])
})

test('a click on Assistant while the tool registry is still loading opens the panel, not the key sheet (testing-074)', async ({ page }) => {
  await installFakeWebMcp(page)
  // Hold the lazily loaded registry (the dev server's module, or the build's chunk) until the panel is checked.
  /** @type {() => void} */
  let release = () => {}
  const held = new Promise((resolve) => (release = () => resolve(undefined)))
  let requested = false
  await page.route(/\/register(\.js|-[\w-]{8}\.js)(\?|$)/, async (route) => {
    requested = true
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  // `commit` returns before the app has loaded, so this wait covers the dev server's whole cold start.
  await expect(page.getByTestId('viewport')).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => requested).toBe(true)

  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  await expect(page.getByTestId('ai-webmcp-switch')).toHaveText('Browser agents · on — registering…')

  release()
  await expect(page.getByTestId('ai-webmcp-switch')).toHaveText(/^Browser agents · on — \d+ tools$/)
})

// `TODO/FIND-ai-073`: `set_color` with opacity alone took the colour from the dark theme whatever
// theme was showing, and saved it. Now it writes no colour: only the opacity changes, in Light, and
// the see-through body follows a switch to Dark.
test('an agent’s opacity alone keeps the theme’s colour in Light and follows a switch to Dark (ai-073)', async ({ page }) => {
  test.setTimeout(90_000)
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await expect.poll(() => registeredNames(page)).toContain('set_color')

  const id = 'cube-ai073'
  await page.evaluate(async (bodyId) => {
    const documentModule = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const store = documentModule.useDocumentStore()
    store.append({ id: bodyId, op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [0, 0, 20] } })
    store.append({ id: 'ref-ai073', op: 'primitive.cuboid', name: 'Ref', params: { size: [20, 20, 20], center: [80, 0, 10] } })
  }, id)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  /** @param {string} bodyId */
  const drawn = async (bodyId) => (await page.evaluate((bodyId) => /** @type {any} */ (window).__e2eBodyMaterials(bodyId), bodyId))[0]

  /** @param {'light' | 'dark'} mode */
  const chooseTheme = async (mode) => {
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-appearance').click()
    await expect(page.getByTestId('appearance-sheet')).toBeVisible()
    const button = page.getByTestId(`appearance-theme-${mode}`)
    await button.scrollIntoViewIfNeeded()
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('appearance-close').click()
    await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
  }

  await chooseTheme('light')
  const lightBody = (await drawn('ref-ai073')).color
  await expect.poll(async () => (await drawn(id)).color).toBe(lightBody)

  const result = await agentCall(page, 'set_color', { id, opacity: 0.3, rationale: 'see through to check the fit' })
  expect(result.ok, JSON.stringify(result)).toBe(true)
  await expect.poll(async () => (await drawn(id)).opacity).toBeCloseTo(0.3, 6)
  expect((await drawn(id)).color, 'only the opacity changed').toBe(lightBody)

  await chooseTheme('dark')
  const darkBody = (await drawn('ref-ai073')).color
  expect(darkBody, 'the two themes draw a body differently').not.toBe(lightBody)
  await expect.poll(async () => (await drawn(id)).color, { message: 'follows the theme' }).toBe(darkBody)
  expect((await drawn(id)).opacity).toBeCloseTo(0.3, 6)
  expect(errors).toEqual([])
})

test('a browser agent finds the case’s edge, sweeps a tilt and names the ethernet jack it hits (ai-057)', async ({ page }) => {
  test.setTimeout(120_000)
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect.poll(() => registeredNames(page)).toContain('check_clearance')

  // The owner's case: a Pi 5 and a case over it that has to be tilted in about its far bottom edge.
  await page.evaluate(async () => {
    const documentModule = await /** @type {any} */ (window).__e2eImport('/src/stores/document.js')
    const store = documentModule.useDocumentStore()
    const cuboid = (/** @type {string} */ id, /** @type {string} */ name, /** @type {number[]} */ min, /** @type {number[]} */ max) => ({
      id,
      op: 'primitive.cuboid',
      name,
      params: { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] },
    })
    store.append({ id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } })
    store.append(cuboid('lid', 'Lid', [-14, -10, 20], [96, 66, 22]))
    store.append(cuboid('far', 'Far wall', [-14, -10, -8], [-12, 66, 22]))
    store.append(cuboid('near', 'Near wall', [94, -10, -8], [96, 66, 22]))
    store.append(cuboid('post', 'Post', [86, 4, -8], [94, 16, -5]))
    store.append({ id: 'shell', op: 'boolean.union', name: 'Shell', target: 'lid', operands: ['far', 'near'], consumes: ['lid', 'far', 'near'] })
    store.append({ id: 'case', op: 'boolean.union', name: 'Pi case', target: 'shell', operands: ['post'], consumes: ['shell', 'post'] })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')

  const body = await agentCall(page, 'describe_body', { id: 'case' })
  expect(body.ok, JSON.stringify(body)).toBe(true)
  // The far bottom edge, (-14, -10, -8) to (-14, 66, -8), whichever way it runs.
  const edge = body.edges.find((/** @type {any} */ e) => [e.fromMm, e.toMm].every((/** @type {number[]} */ p) => p[0] === -14 && p[2] === -8 && (p[1] === -10 || p[1] === 66)))
  expect(edge, JSON.stringify(body.edges)).toBeDefined()

  const sweep = await agentCall(page, 'check_clearance', { tilt: { id: 'case', edge: edge.id } })
  expect(sweep.ok, JSON.stringify(sweep)).toBe(true)
  expect(sweep.message).toContain('Pi 5 › ethernet from')
  expect(typeof sweep.captureAtDeg).toBe('number')

  const stale = await agentCall(page, 'check_clearance', { tilt: { id: 'case', edge: 'e0-ffff' } })
  expect(stale.ok).toBe(false)
  expect(JSON.stringify(stale)).toContain('describe_body again')
  expect(errors).toEqual([])
})

test('without WebMCP nothing is registered, nothing throws, and there is no Browser agents chip', async ({ page }, testInfo) => {
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  expect(await page.evaluate(() => 'modelContext' in document)).toBe(false)

  // ai-024: the diagnostic is published even with no API, so an agent can tell "not offered" from "not registered".
  expect(await webMcpMeta(page)).toBe('api=none; enabled=off; visible=yes; registered=0; failed=[]')

  // The dev host, no key, no WebMCP: the key sheet, as before (Decision 13's third row without the API).
  await clickAssistant(page)
  await expect(page.getByTestId('ai-key-sheet')).toBeVisible()
  await expect(page.getByTestId('ai-webmcp-switch')).toHaveCount(0)
  await snapshot(page, testInfo, 'absent')

  await page.getByTestId('ai-key-connect').click()
  await expect(page.getByTestId('ai-connect-sheet')).toBeVisible()
  if (process.env.E2E_PREVIEW === '1') {
    // ai-024, a built copy with no WebMCP: no switch to show, so the dialog says how to get one.
    await expect(page.getByTestId('ai-connect-hosted')).toContainText('doesn’t offer WebMCP')
    await expect(page.getByTestId('ai-connect-browser-agents')).toHaveCount(0)
    await expect(page.getByTestId('ai-connect-endpoint')).toHaveCount(0)
  } else {
    // ai-024: on the dev host the Live MCP access dialog names the endpoint an MCP client connects to.
    const port = new URL(page.url()).port
    await expect(page.getByTestId('ai-connect-endpoint')).toHaveAttribute('data-endpoint', `http://127.0.0.1:${port}/mcp`)
    await expect(page.getByTestId('ai-connect-endpoint')).toContainText(`http://127.0.0.1:${port}/mcp`)
    await expect(page.getByTestId('ai-connect-hosted')).toHaveCount(0)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await snapshot(page, testInfo, process.env.E2E_PREVIEW === '1' ? 'connect-hosted-no-webmcp' : 'connect-dev')
  expect(errors).toEqual([])
})

test('a tab hidden when the page loads: on, nothing registered, and the chip and the diagnostic say why', async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'the real WebMCP API is Chromium-only; other engines are covered by the absent-API test')
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page, { hidden: true })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()

  const diagnostic = 'api=document; enabled=on; visible=no; registered=0; failed=[]'
  await expect.poll(() => webMcpMeta(page)).toBe(diagnostic)
  expect(await registeredNames(page)).toEqual([])

  await clickAssistant(page)
  const chip = page.getByTestId('ai-webmcp-switch')
  await expect(chip).toHaveText('Browser agents · on, but the tab is hidden')
  await expect(chip).toHaveAttribute('aria-checked', 'true')
  await expect(chip).toHaveAttribute('data-webmcp', diagnostic)
  await expect(chip).toHaveAttribute('title', /only while this tab is the one in front/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await snapshot(page, testInfo, 'hidden')

  // Brought to the front: the tools register and the chip counts them.
  await setVisibility(page, 'visible')
  await expect.poll(() => registeredNames(page)).toContain('create')
  const count = (await registeredNames(page)).length
  await expect(chip).toHaveText(`Browser agents · on — ${count} tools`)
  await expect.poll(() => webMcpMeta(page)).toBe(`api=document; enabled=on; visible=yes; registered=${count}; failed=[]`)
  expect(errors).toEqual([])
})

test('a built copy: Live MCP access points at Browser agents and the file route, not at npm run dev', async ({ page, browserName }, testInfo) => {
  test.skip(process.env.E2E_PREVIEW !== '1', 'needs the production build (E2E_PREVIEW=1): the dev server always offers live access')
  test.skip(browserName !== 'chromium', 'the copy is engine-independent; the fake API is Chromium-only here')
  /** @type {string[]} */
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect.poll(() => registeredNames(page)).toContain('create')

  // Hosted, WebMCP on, no key: the hosted no-key line, and the composer repeats it.
  await clickAssistant(page)
  const header = page.getByTestId('assistant-connection-text')
  await expect(header).toHaveText('A browser agent can drive this project. The box below needs an API key; to use your agent, ask it in its own panel.')
  await expect(page.getByTestId('ai-composer-reason')).toHaveText(await header.innerText())

  // The way in at every width: Key and model… → Live MCP access….
  await page.getByTestId('assistant-keys').click()
  await page.getByTestId('ai-key-connect').click()
  const hosted = page.getByTestId('ai-connect-hosted')
  await expect(hosted).toBeVisible()
  await expect(hosted).toContainText('Browser agents')
  await expect(hosted).toContainText('saved project file')
  await expect(page.getByTestId('ai-connect-sheet')).not.toContainText('Start WarpCad with npm run dev')
  await expect(page.getByTestId('ai-connect-enable')).toHaveCount(0)
  await expect(page.getByTestId('ai-connect-endpoint')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await snapshot(page, testInfo, 'connect-hosted')

  // To the switch.
  await page.getByTestId('ai-connect-browser-agents').click()
  await expect(page.getByTestId('ai-connect-sheet')).toHaveCount(0)
  await expect(page.getByTestId('ai-webmcp-switch')).toBeVisible()
  expect(errors).toEqual([])
})

test('ui-156: Copy setup for a browser agent copies the setup with the request slot last, and goes away when the switch is off', async ({ page, context, browserName }, testInfo) => {
  await installFakeWebMcp(page)
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
  await expect.poll(() => registeredNames(page)).toContain('create')
  await clickAssistant(page)
  const button = page.getByTestId('ai-webmcp-copy-setup')
  await expect(button).toBeVisible()
  await expect(page.getByTestId('ai-webmcp-setup-hint')).toHaveText('Paste this into your agent first, then type what you want built after it.')
  // Tap size, and no sideways scroll at any viewport.
  expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await snapshot(page, testInfo, 'copy-setup')

  // The text is selectable on the page, whatever the clipboard does.
  await page.getByText('Show the text').click()
  const shown = (await page.getByTestId('ai-webmcp-setup-text').innerText()).trim()
  expect(shown).toMatch(/executeTool\(tools\.find/)
  expect(shown).toMatch(/What I want built \(my request follows this line\):$/)

  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await button.click()
    await expect(button).toHaveText('Copied')
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.replace(/\s+/g, ' ')).toBe(shown.replace(/\s+/g, ' '))
  }

  // Switch off: the button goes with the tools.
  await page.getByTestId('ai-webmcp-switch').click()
  await expect(page.getByTestId('ai-webmcp-switch')).toHaveText('Browser agents · off')
  await expect(page.getByTestId('ai-webmcp-copy-setup')).toHaveCount(0)
})
