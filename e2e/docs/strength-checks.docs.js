// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { endMovie, openApp, settle, shot, startMovie } from './support.js'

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
