// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { openApp, shot } from './support.js'

/**
 * Docs media for `docs/model-aircraft.md` (`TODO/ai-082`), played by the **scripted provider**, never
 * a model, a key or the network. The panel wears its Scripted badge, which is honest: the figures in
 * the reply are a recording of what `analyse_wing` returned for a 1 kg plane at 4 g, the wing and
 * the spar the turn placed are real. Laptop only.
 *
 * - "Will the spar take a 4 g pull-up?": the reply (`wing-loads-reply.png`).
 */

test.describe('docs: model aircraft', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider is dev-only: E2E_DEV=1 npm run docs:screenshots:update -- e2e/docs/model-aircraft.docs.js')

  test('wing-loads-reply still', async ({ page }, info) => {
    test.skip(info.project.name.replace(/-dark$/, '') !== 'docs-laptop', 'laptop-only')
    const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'wing-loads.json'), 'utf8'))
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
    await page.getByTestId('ai-input').fill('The plane weighs 1 kg. Can the spar take a 4 g pull-up?')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
    await expect(page.getByTestId('ai-transcript')).toContainText('19.6 N on each half wing')
    await shot(page, 'wing-loads-reply.png')
  })
})
