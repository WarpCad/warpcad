// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { endMovie, loadScene, openApp, settle, shot, startMovie } from './support.js'

/**
 * Docs media for `docs/strength-checks.md`, played by the **scripted provider**, never a model, a
 * key or the network. The panel wears its Scripted badge, which is honest: each reply is a
 * recording of what the tool returns. Laptop only.
 *
 * - "Materials" (`TODO/ai-077`): "Compare PLA and PETG for a part loaded across its layers"
 *   (`e2e/fixtures/ai/strength-materials.json`, `strength-materials.png`).
 * - "Ask where a part breaks" (`TODO/ai-078`): the clamped 60 × 12 × 6 mm bar with a 2 kg weight
 *   (`strength-check.json`, `strength-check-reply.png`).
 * - "Reading the result" (`TODO/ui-205`): the card under the reply and its **Show on part** marker
 *   (`strength-card.png`, `strength-marker.png`, and the movie `strength-show-on-part`).
 * - "Reading the colours" (`TODO/render-012`): **Show on part** with a fixture field (the producer,
 *   `analyse_stress`, is `TODO/ai-080`), laptop and phone (`strength-field-laptop.png`, `strength-field-phone.png`).
 * - "Frames: stools, brackets and trusses" (`TODO/ai-079`): a four-legged stool under 100 kg, with and without
 *   stretchers (`strength-frame.json`, `strength-frame-reply.png`).
 * - "Strength check without the Assistant" (`TODO/ui-208`): the same bar by hand, Analyse → Strength check
 *   (`e2e/docs/fixtures/clamped-bar.ndjson`, `strength-panel.png`).
 * - "Stress and vibration analysis without the Assistant" (`TODO/ui-209`): the L-shaped bracket held at −X and
 *   pushed down at +X, Analyse → Stress analysis → Run → Show on part
 *   (`e2e/docs/fixtures/l-bracket.ndjson`, `stress-panel.png`).
 * - "Lightening without the Assistant" (`TODO/ui-210`): the same bracket, Analyse → Lighten, 20 N down, the
 *   back face kept, printed on its back (`TODO/ui-214`), 40 %, and the preview before Apply (`e2e/docs/fixtures/l-bracket.ndjson`, `lighten-panel.png`).
 * - The same bracket left as it sits (`TODO/core-156`): cuts along two axes, "Editable: 2 pockets in two sketches"
 *   (`lighten-two-sketches.png`).
 * - "Editable pockets, or a mesh" (`TODO/ai-086`): a 60 × 20 × 30 mm block held at its back, lightened to 40 % at full size, applied, and
 *   its **Pockets** sketch opened from History (`lighten-pockets-sketch.png`).
 * - "Pressure parts" (`TODO/ai-078`): a 20 mm bore, 3 mm wall tube at 5 bar, the fixed warning
 *   quoted (`strength-pressure.json`, `strength-pressure-warning.png`).
 */

/**
 * Open the app with a transcript, send one message, and wait for the reply.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} fixture
 * @param {string} message
 */
async function scriptedReply(page, fixture, message) {
  const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', `${fixture}.json`), 'utf8'))
  await page.addInitScript((value) => {
    /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
  }, script)
  await page.context().route('https://api.anthropic.com/**', (route) => {
    throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
  })
  await openApp(page)
  await page.getByTestId('assistant-button').click()
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  const notNow = page.getByTestId('ai-card-dismiss')
  if (await notNow.isVisible()) await notNow.click()
  await page.getByTestId('ai-input').fill(message)
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
}

/**
 * A fixture field over the bar's bounds, as the e2e spec's: stress rises along x from 0 to 16.3 MPa.
 *
 * @param {import('@playwright/test').Page} page
 */
async function showFixtureField(page) {
  const body = page.locator('[data-testid^="scene-body-"]').first()
  const bounds = /** @type {string} */ (await body.getAttribute('data-body-bounds')).split(',').map(Number)
  const cellMm = 3
  const dims = [0, 1, 2].map((axis) => Math.max(1, Math.ceil((bounds[axis + 3] - bounds[axis]) / cellMm)))
  const values = new Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k += 1) {
    for (let j = 0; j < dims[1]; j += 1) {
      for (let i = 0; i < dims[0]; i += 1) values[i + dims[0] * (j + dims[1] * k)] = dims[0] > 1 ? (16.3 * i) / (dims[0] - 1) : 0
    }
  }
  const input = { quantity: 'von Mises stress', unit: 'MPa', originMm: [bounds[0], bounds[1], bounds[2]], cellMm, dims, values }
  await page.evaluate((field) => /** @type {any} */ (window).__e2eResultField.attach(field), input)
  await page.getByTestId('analysis-show-on-part').click()
  await expect(page.getByTestId('result-legend')).toBeVisible()
}

test.describe('docs media: strength checks', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider is dev-only: E2E_DEV=1 npm run docs:screenshots:update -- e2e/docs/strength-checks.docs.js')

  test('strength-materials still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'strength-materials.json'), 'utf8'))
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, script)
    await page.context().route('https://api.anthropic.com/**', (route) => {
      throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
    })
    await openApp(page)
    await page.getByTestId('assistant-button').click()
    await expect(page.getByTestId('assistant-panel')).toBeVisible()
    const notNow = page.getByTestId('ai-card-dismiss')
    if (await notNow.isVisible()) await notNow.click()
    await page.getByTestId('ai-input').fill('Compare PLA and PETG for a part loaded across its layers.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
    await expect(page.getByTestId('ai-transcript')).toContainText('least certain')
    await shot(page, 'strength-materials.png')
  })

  test('strength-check-reply still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-check', 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    await expect(page.getByTestId('ai-transcript')).toContainText('2 kg is 19.6 N')
    await shot(page, 'strength-check-reply.png')
  })

  test('strength-frame-reply still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-frame', 'A 100 kg person sits on this. Do the legs buckle?')
    await expect(page.getByTestId('ai-transcript')).toContainText('245 N in compression')
    await shot(page, 'strength-frame-reply.png')
  })

  test('strength-pressure-warning still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-pressure', 'Is this tube OK at 5 bar of air?')
    await expect(page.getByTestId('ai-transcript')).toContainText('proof-test it behind a shield')
    await shot(page, 'strength-pressure-warning.png')
  })

  test('strength-card still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-check', 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    await page.getByTestId('analysis-card').scrollIntoViewIfNeeded()
    await shot(page, 'strength-card.png')
  })

  test('strength-marker still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-check', 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await shot(page, 'strength-marker.png')
  })

  test('strength-field-laptop still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-check', 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    await showFixtureField(page)
    await shot(page, 'strength-field-laptop.png')
  })

  test('strength-field-phone still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-phone', 'phone-only')
    await scriptedReply(page, 'strength-check', 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    await showFixtureField(page)
    await shot(page, 'strength-field-phone.png')
  })

  test('strength-show-on-part', { tag: '@movie' }, async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await scriptedReply(page, 'strength-check', 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    await settle(page)
    await startMovie(page, 'strength-show-on-part')
    await page.getByTestId('analysis-card').scrollIntoViewIfNeeded()
    await page.waitForTimeout(1200)
    await page.getByTestId('analysis-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    await page.waitForTimeout(2200)
    await page.getByTestId('analysis-show-on-part').click()
    await page.waitForTimeout(1200)
    await endMovie(page, 'strength-show-on-part', { fps: 8, width: 720 })
  })
})

// Not dev-only and no provider: the panel is the app's own, so it runs in the production build.
test.describe('docs media: strength check, without the Assistant', () => {
  // `TODO/ui-208`: the same clamped bar by hand: Analyse → Strength check, −X, 2 kg, Check, Show on part.
  test('strength-panel still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    await openApp(page)
    await loadScene(page, 'clamped-bar.ndjson', 1)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('bar-1')
    })
    const button = page.getByTestId('inspector-analyse-strength')
    await button.scrollIntoViewIfNeeded()
    await button.click()
    const load = page.getByTestId('analysis-panel-strength-load')
    await load.fill('2')
    await load.press('Enter')
    await expect(page.locator('[data-testid="analysis-panel-number"][data-label="Peak stress"]')).toHaveText('16.3 MPa')
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('viewport-analysis-marker')).toBeVisible()
    // `TODO/ui-213`: Show on part folds the panel; the picture is of its figures.
    await page.getByTestId('analysis-panel-fold').click()
    await settle(page)
    // The panel scrolls inside itself above the navigation controls (`TODO/ui-221`): the picture ends at its
    // buttons, so it shows the figures.
    await page.getByTestId('analysis-panel').evaluate((node) => node.scrollTo(0, node.scrollHeight))
    await shot(page, 'strength-panel.png')
  })

  // `TODO/ui-209`: the L-shaped bracket by hand: Analyse → Stress analysis, held −X, pushed down at +X, PETG, Run, Show on part.
  test('stress-panel still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    test.setTimeout(150_000)
    await openApp(page)
    await loadScene(page, 'l-bracket.ndjson', 1)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('bracket-1')
    })
    const button = page.getByTestId('inspector-analyse-stress')
    await button.scrollIntoViewIfNeeded()
    await button.click()
    await page.getByTestId('analysis-panel-stress-held-minus-x').click()
    await page.getByTestId('analysis-panel-stress-load-face-plus-x').click()
    const force = page.getByTestId('analysis-panel-stress-force')
    await force.fill('222')
    await force.blur()
    await page.getByTestId('analysis-panel-stress-material-petg').click()
    await page.getByTestId('analysis-panel-stress-run').click()
    await expect(page.locator('[data-testid="analysis-panel-number"][data-label="Peak stress"]')).toContainText('MPa', { timeout: 120_000 })
    await page.getByTestId('analysis-panel-show-on-part').click()
    await expect(page.getByTestId('result-legend')).toBeVisible()
    // `TODO/ui-213`: Show on part folds the panel; the picture is of its figures.
    await page.getByTestId('analysis-panel-fold').click()
    await settle(page)
    // The panel scrolls inside itself above the navigation controls (`TODO/ui-221`): the picture ends at its
    // buttons, so it shows the figures.
    await page.getByTestId('analysis-panel').evaluate((node) => node.scrollTo(0, node.scrollHeight))
    await shot(page, 'stress-panel.png')
  })

  // `TODO/ui-210`: the same bracket by hand: Analyse → Lighten, held −X, 20 N down at +X, −X kept, printed on −X (`TODO/ui-214`), 40 %, the preview.
  test('lighten-panel still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    test.setTimeout(600_000)
    await openApp(page)
    await loadScene(page, 'l-bracket.ndjson', 1)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('bracket-1')
    })
    const button = page.getByTestId('inspector-analyse-lighten')
    await button.scrollIntoViewIfNeeded()
    await button.click()
    await page.getByTestId('analysis-panel-lighten-held-minus-x').click()
    await page.getByTestId('analysis-panel-lighten-load-face-plus-x').click()
    const force = page.getByTestId('analysis-panel-lighten-force')
    await force.fill('20')
    await force.blur()
    await page.getByTestId('analysis-panel-lighten-keep-solid-minus-x').click()
    await page.getByTestId('analysis-panel-lighten-bed-minus-x').click()
    await page.getByTestId('analysis-panel-lighten-keep').fill('40')
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: 480_000 })
    // The figures the page quotes, and the kind of result it says this bracket gets.
    await expect(page.getByTestId('analysis-panel-lands')).toHaveText(/^A mesh, not editable: .+\.$/)
    await expect(page.locator('[data-testid="analysis-panel-number"][data-label="New mass"]')).toHaveText('2.76 g')
    await expect(page.locator('[data-testid="analysis-panel-number"][data-label="Peak stress"]')).toHaveText('17.1 MPa')
    await settle(page)
    await page.getByTestId('analysis-panel').evaluate((node) => node.scrollTo(0, 0))
    await shot(page, 'lighten-panel.png')
  })

  // `TODO/core-156`: the same bracket printed as it sits, the panel's default, gets pockets cut along two axes.
  test('lighten-two-sketches still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    test.setTimeout(600_000)
    await openApp(page)
    await loadScene(page, 'l-bracket.ndjson', 1)
    await page.evaluate(async () => {
      const { useSelectionStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/selection.js')
      useSelectionStore().select('bracket-1')
    })
    const button = page.getByTestId('inspector-analyse-lighten')
    await button.scrollIntoViewIfNeeded()
    await button.click()
    await page.getByTestId('analysis-panel-lighten-held-minus-x').click()
    await page.getByTestId('analysis-panel-lighten-load-face-plus-x').click()
    const force = page.getByTestId('analysis-panel-lighten-force')
    await force.fill('20')
    await force.blur()
    await page.getByTestId('analysis-panel-lighten-keep-solid-minus-x').click()
    await page.getByTestId('analysis-panel-lighten-keep').fill('40')
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: 480_000 })
    // The figures the page quotes.
    await expect(page.getByTestId('analysis-panel-lands')).toHaveText('Editable: 2 pockets in two sketches')
    await expect(page.locator('[data-testid="analysis-panel-number"][data-label="New mass"]')).toHaveText('2.74 g')
    await expect(page.locator('[data-testid="analysis-panel-number"][data-label="Peak stress"]')).toHaveText('25 MPa')
    await settle(page)
    await page.getByTestId('analysis-panel').evaluate((node) => node.scrollTo(0, 0))
    await shot(page, 'lighten-two-sketches.png')
  })

  // `TODO/ai-086`: a block that gets pockets: held at its back, Apply, then History → Pockets → Edit. A full-size run, as a
  // person's. It keeps its pockets far under the gate (`TODO/core-169`), which the same block held at −X does not.
  test('lighten-pockets-sketch still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    test.setTimeout(600_000)
    await openApp(page)
    await page.evaluate(async () => {
      const load = /** @type {any} */ (window).__e2eImport
      const { useDocumentStore } = await load('/src/stores/document.js')
      const { useSelectionStore } = await load('/src/stores/selection.js')
      useDocumentStore().append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block', params: { size: [60, 20, 30], center: [0, 0, 15] } }, { origin: 'local' })
      useSelectionStore().select('block-1')
    })
    const button = page.getByTestId('inspector-analyse-lighten')
    await button.scrollIntoViewIfNeeded()
    await button.click()
    await page.getByTestId('analysis-panel-lighten-held-plus-y').click()
    await page.getByTestId('analysis-panel-lighten-load-face-minus-y').click()
    const force = page.getByTestId('analysis-panel-lighten-force')
    await force.fill('222')
    await force.blur()
    await page.getByTestId('analysis-panel-lighten-keep-solid-plus-y').click()
    await page.getByTestId('analysis-panel-lighten-keep-solid-plus-z').click()
    await page.getByTestId('analysis-panel-lighten-keep').fill('40')
    await page.getByTestId('analysis-panel-lighten-run').click()
    await expect(page.getByTestId('analysis-panel-apply')).toBeVisible({ timeout: 480_000 })
    await expect(page.getByTestId('analysis-panel-lands')).toHaveText('Editable: 3 pockets in one sketch')
    await page.getByTestId('analysis-panel-apply').click()
    await page.getByTestId('timeline-toggle').click()
    await page.getByTestId('timeline-rows').getByText('Pockets', { exact: false }).first().click()
    await page.getByTestId('timeline-edit').click()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-sketch-mode', 'true')
    await expect(page.getByTestId('sketch-profile-p1')).toBeVisible()
    // Zoomed with the view's own buttons, so the outlines can be told apart.
    for (let step = 0; step < 4; step += 1) await page.getByTestId('nav-zoom-in').click()
    // The "Lightened" message goes by itself; the picture is of the sketch.
    await expect(page.getByText(/^Lightened: /)).toBeHidden({ timeout: 30_000 })
    await shot(page, 'lighten-pockets-sketch.png')
  })
})
