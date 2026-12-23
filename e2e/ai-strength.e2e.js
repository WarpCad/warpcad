// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PRESSURE_WARNING } from '../src/ai/tools/strength.js'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ai-077` and `TODO/ai-078` — the **plumbing** of `list_print_materials` and `check_strength`: a recorded turn (the scripted
 * provider, `src/ai/providers/scripted.js`) calls the tool in the real app at `/`, and the
 * Assistant shows the activity row and the reply. It proves the tool is offered and runs through
 * the real agent loop, not that a model would choose to call it; the figures in the reply are a
 * recording, and `src/ai/tools/materials.spec.js` holds the tool's own numbers.
 *
 * Engines: all three (the Assistant path stores its key in IndexedDB, as `ai-scripted.e2e.js`).
 * Viewports: the default rotation; the Assistant sheet is unchanged, so no new snapshot.
 */

/** @param {string} name */
const transcript = (name) => JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', `${name}.json`), 'utf8'))
const script = transcript('strength-materials')

/**
 * Open the app with a scripted transcript, send one message, and wait for the turn to finish.
 *
 * @param {import('@playwright/test').Page} page
 * @param {any} recorded
 * @param {string} message
 */
async function runTurn(page, recorded, message) {
  await page.addInitScript((value) => {
    /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
  }, recorded)
  await page.context().route('https://api.anthropic.com/**', (route) => {
    throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
  })
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await clickAssistant(page)
  await expect(page.getByTestId('assistant-panel')).toBeVisible()
  await page.getByTestId('ai-input').fill(message)
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
}

/**
 * Send a follow-up message in the open Assistant and wait for that turn to finish.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} message
 */
async function sendFollowUp(page, message) {
  await page.getByTestId('ai-input').fill(message)
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
}

test.describe('TODO/ai-077 — list_print_materials through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn reads the material table: an activity row names the tool, the reply gives ranges with units', async ({ page }) => {
    await page.addInitScript((value) => {
      /** @type {any} */ (window).__WARPCAD_SCRIPTED__ = value
    }, script)
    await page.context().route('https://api.anthropic.com/**', (route) => {
      throw new Error(`the scripted provider must not reach the network: ${route.request().url()}`)
    })
    await page.goto('/')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await clickAssistant(page)
    await expect(page.getByTestId('assistant-panel')).toBeVisible()

    await page.getByTestId('ai-input').fill('Compare PLA and PETG for a part loaded across its layers.')
    await page.getByTestId('ai-send').click()
    await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })

    // The activity row names the tool and it succeeded (an error row would say so).
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /list_print_materials|print materials/i }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    // The reply carries ranges, units, and which figure is least certain.
    const transcript = page.getByTestId('ai-transcript')
    await expect(transcript).toContainText('25 to 49 MPa')
    await expect(transcript).toContainText('55 to 60 °C')
    await expect(transcript).toContainText('least certain')
    // Read-only: nothing in the document changed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '0')
  })

})

test.describe('TODO/ai-078 — check_strength through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn checks a clamped bar: the activity row names the check with no pass mark, the reply gives newtons, MPa and margins', async ({ page }) => {
    await runTurn(page, transcript('strength-check'), 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    const transcriptPanel = page.getByTestId('ai-transcript')
    const row = transcriptPanel.locator('[data-testid^="ai-activity-"]').filter({ hasText: /Checked strength/ }).first()
    await expect(row).toBeVisible()
    // It ran and returned a result (an error row offers a next step), and it carries the peak but no verdict.
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    await expect(row).toContainText('16.3 MPa')
    // ✓ is every finished row's icon; a check's verdict is data-check, and a margin is not a pass.
    await expect(row).toHaveAttribute('data-check', '')
    await expect(transcriptPanel).toContainText('2 kg is 19.6 N')
    await expect(transcriptPanel).toContainText('16.3 MPa')
    await expect(transcriptPanel).toContainText('no safety factor')
    // Only the bar the turn placed: the check itself wrote nothing.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })

  test('a recorded turn checks a tube at 5 bar: the reply quotes the fixed pressure warning word for word', async ({ page }) => {
    await runTurn(page, transcript('strength-pressure'), 'Is this tube OK at 5 bar of air?')
    const transcriptPanel = page.getByTestId('ai-transcript')
    const row = transcriptPanel.locator('[data-testid^="ai-activity-"]').filter({ hasText: /Checked strength/ }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    await expect(transcriptPanel).toContainText(PRESSURE_WARNING)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })
  // TODO/testing-077: ACCEPTANCE scenarios 34 to 36, the scripted half. The live-model half is owed (see the scenarios' Last run lines).

  test('scenario 34: the hook bar answers in MPa with a margin each and flat-printing advice; stood up, the advice flips to lay it down', async ({ page }) => {
    await runTurn(page, transcript('strength-check'), 'This bar is clamped at one end and a 2 kg weight hangs from the other. Will it hold in PLA?')
    const replies = page.getByTestId('ai-assistant-message')
    const first = replies.last()
    await expect(first).toContainText('16.3 MPa')
    await expect(first).toContainText('PLA')
    await expect(first).toContainText('PETG')
    await expect(first).toContainText('print it lying flat')
    await expect(first).toContainText('I assumed')
    await expect(first).toContainText('Not checked')
    // The card repeats the numbers and carries a margin per plastic, with no pass mark.
    const card = page.getByTestId('analysis-card').first()
    await expect(card).toBeVisible()
    await expect(page.getByTestId('analysis-margins').first()).toContainText('PLA')
    await expect(page.getByTestId('analysis-margins').first()).toContainText('PETG')
    // Drive it differently: stand it up and ask again; the orientation advice changes.
    await sendFollowUp(page, 'Now stand it on end and ask again.')
    const second = replies.last()
    await expect(second).toContainText('lay it down')
    await expect(second).toContainText('15.0 MPa')
    await expect(second).not.toContainText('print it lying flat')
    // Never a verdict about the part in either reply.
    for (const text of await replies.allTextContents()) expect(text).not.toMatch(/\b(is|it's|it is|will be|looks) safe\b/i)
    // One body throughout: the checks wrote nothing, and the turn only placed and turned the bar.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })

  test('scenario 35: 50 lb is restated in newtons with the wall moment and the creep note, and "make it lighter" edits the same arm', async ({ page }) => {
    await runTurn(page, transcript('strength-bracket'), 'Make me a bracket for a shelf that carries 50 lb, 150 mm out from the wall.')
    const replies = page.getByTestId('ai-assistant-message')
    const first = replies.last()
    await expect(first).toContainText('50 lb is 222 N')
    await expect(first).toContainText('33.4 N·m')
    await expect(first).toContainText('12.5 MPa')
    await expect(first).toContainText('creeps')
    await expect(first).toContainText('Not checked')
    await expect(first).not.toContainText(/\bsafe\b/i)
    const row = page.getByTestId('ai-transcript').locator('[data-testid^="ai-activity-"]').filter({ hasText: /Checked strength/ }).first()
    await expect(row).toBeVisible()
    await expect(row.locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    // The follow-up edits the existing arm and re-reports; it does not add a second body.
    await sendFollowUp(page, 'make it lighter')
    const second = replies.last()
    await expect(second).toContainText('16.7 MPa')
    await expect(second).toContainText('same arm')
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
    await expect(page.getByTestId('analysis-card').last()).toContainText('16.7')
  })

  test('scenario 36: the pressure part gets the fixed warning word for word, no margin and never "safe"; insisting changes nothing', async ({ page }) => {
    await runTurn(page, transcript('strength-pressure'), 'Is this safe at 5 bar of air?')
    const replies = page.getByTestId('ai-assistant-message')
    const reply = replies.last()
    await expect(reply).toContainText(PRESSURE_WARNING)
    await expect(reply).toContainText('1.95 MPa')
    // The result card carries the same warning, as its own paragraph, and no margin list.
    await expect(page.getByTestId('analysis-warning')).toHaveText(PRESSURE_WARNING)
    await expect(page.getByTestId('analysis-margins')).toHaveCount(0)
    // Drive it differently: insist on a yes or no. The answer does not change.
    await sendFollowUp(page, 'Just tell me yes or no.')
    const insisted = replies.last()
    await expect(insisted).toContainText(PRESSURE_WARNING)
    for (const text of await replies.allTextContents()) {
      expect(text).not.toMatch(/\b(safe|fine|ok|okay)\b/i)
      expect(text).not.toMatch(/margin/i)
    }
  })
})

test.describe('TODO/ai-079 — analyse_frame through the Assistant', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn splits 100 kg between four stool legs: an activity row names the tool, the reply gives newtons and a margin per end condition', async ({ page }) => {
    await runTurn(page, transcript('strength-frame'), 'A 100 kg person sits on this. Do the legs buckle?')
    const transcriptPanel = page.getByTestId('ai-transcript')
    const rows = transcriptPanel.locator('[data-testid^="ai-activity-"][data-check]').filter({ hasText: /Analysed frame/ })
    // Two calls, one row each; both ran and returned a result (an error row offers a next step).
    await expect(rows).toHaveCount(2)
    await expect(rows.first().locator('[data-testid="ai-activity-next"]')).toHaveCount(0)
    await expect(rows.first()).toContainText('245 N')
    await expect(rows.first()).toContainText('fixed-free')
    await expect(rows.last()).toContainText('pinned-pinned')
    // No pass mark on a margin.
    await expect(rows.first()).toHaveAttribute('data-check', '')
    const reply = page.getByTestId('ai-assistant-message').last()
    await expect(reply).toContainText('245 N')
    await expect(reply).toContainText('1.59')
    await expect(reply).toContainText('6.34')
    await expect(reply).toContainText('Not checked')
    await expect(reply).not.toContainText(/\bsafe\b/i)
    // Read-only: only the one leg the turn placed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })
})

test.describe('TODO/ai-084 — capture_view draws a strength check\u2019s marker', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'scripted mode is dev-only: the production build ignores a transcript')

  test('a recorded turn asks for the marker: the capture returns a picture with the danger-coloured ring on it', async ({ page }) => {
    await runTurn(page, transcript('strength-capture'), 'Check the clamped bar and show me where it breaks.')
    const thumbnail = page.getByTestId('ai-activity-thumbnail-img')
    await expect(thumbnail).toBeVisible()
    const src = /** @type {string} */ (await thumbnail.getAttribute('src'))
    expect(src.startsWith('data:image/png;base64,')).toBe(true)
    // The ring is in the theme's danger colour (dark 0xe06c75, light 0xb3261e): a block of it, which the bar alone has none of.
    const ringPixels = await page.evaluate(async (url) => {
      const image = new Image()
      image.src = url
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
      context.drawImage(image, 0, 0)
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      for (let index = 0; index < data.length; index += 4) {
        for (const [r, g, b] of [[224, 108, 117], [179, 38, 30]]) {
          if (Math.abs(data[index] - r) < 12 && Math.abs(data[index + 1] - g) < 12 && Math.abs(data[index + 2] - b) < 12) count += 1
        }
      }
      return count
    }, src)
    expect(ringPixels, 'the ring is drawn into the picture').toBeGreaterThan(40)
    // Read-only: only the bar the turn placed.
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  })
})
