// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { openApp, shot } from './support.js'

/**
 * Docs media for the "Will it tip over?" section of `docs/strength-checks.md` (`TODO/ai-085`), played by
 * the **scripted provider**, never a model, a key or the network. The panel wears its Scripted badge,
 * which is honest: the reply is a recording; the box the turn placed and the tipping figures in the
 * activity row are real, computed by `analyse_tipping` in the page. Laptop only.
 *
 * - "How far can I tilt this?": the reply (`tipping-reply.png`).
 */

test.describe('docs: will it tip over', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider is dev-only: E2E_DEV=1 npm run docs:screenshots:update -- e2e/docs/tipping.docs.js')

  test('tipping-reply still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'tipping-box.json'), 'utf8'))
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
    await page.getByTestId('ai-input').fill('Make a box 60 by 60 by 200 mm standing on its end. How far can I tilt it before it falls over?')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
    await expect(page.getByTestId('ai-transcript')).toContainText('16.7 degrees')
    await shot(page, 'tipping-reply.png')
  })
})
