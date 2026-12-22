// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { openApp, shot } from './support.js'

/**
 * Docs media for `docs/strength-checks.md`, section "Materials" (`TODO/ai-077`): the Assistant
 * answering "Compare PLA and PETG for a part loaded across its layers", played by the **scripted
 * provider** (`e2e/fixtures/ai/strength-materials.json`), never a model, a key or the network.
 * The panel wears its Scripted badge, which is honest: the reply is a recording of what the tool
 * returns. Laptop only (`strength-materials.png`).
 */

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
})
