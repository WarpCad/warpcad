// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clickAssistant } from './support/assistantEntry.js'

/**
 * `TODO/ui-142` — the Assistant's **Half** sheet at phone width keeps the latest activity row
 * readable. Before the fix, at 390x844 the transcript was a 26 px strip (0 px with a body
 * selected, because the *Ask about* chip took the room), so the person saw the Assistant's last
 * words and nothing of what it changed; only **Tall** showed the row.
 *
 * Driven against the real app at `/` with the scripted provider (a dev build; no key, no network):
 * a turn that places a cube, so the transcript holds an activity row and a reply. At every viewport
 * the row's box lies inside the visible transcript and is at least 40 px tall, with nothing
 * selected and with the cube selected. Phone width also checks Undo AI turn stays reachable, the
 * page does not scroll sideways, and Half / Tall / Fold still change the sheet.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`)
 *
 * All three viewports (the sheet is a bottom sheet at phone and tablet width, a column at laptop
 * width) on Chromium and one more engine at least; this is layout, not WebGL, but the app only
 * reaches its ready state with a canvas, so it runs on every engine the project lists.
 */

const script = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'fixtures', 'ai', 'half-sheet-activity.json'), 'utf8'))

/**
 * @param {import('@playwright/test').Page} page
 * @param {() => Promise<void>} [beforeSend] checked once the sheet is open with its draft typed
 */
async function turnWithActivityRow(page, beforeSend) {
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
  await page.getByTestId('ai-input').fill('add a cube')
  await beforeSend?.()
  await page.getByTestId('ai-send').click()
  await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-running', 'false', { timeout: 30_000 })
}

/**
 * The newest activity row lies inside the visible transcript (not clipped by its scrollport) and
 * is at least 40 px tall.
 *
 * @param {import('@playwright/test').Page} page
 */
async function expectRowVisibleInTranscript(page) {
  const row = page.getByTestId('ai-transcript').locator('button.row').last()
  await expect(row).toBeVisible()
  const box = await row.boundingBox()
  const log = await page.getByTestId('ai-transcript').boundingBox()
  expect(box).not.toBeNull()
  expect(log).not.toBeNull()
  expect(box.height).toBeGreaterThanOrEqual(40)
  expect(box.y).toBeGreaterThanOrEqual(log.y - 1)
  expect(box.y + box.height).toBeLessThanOrEqual(log.y + log.height + 1)
}

test.describe('TODO/ui-142 the Half sheet shows the latest activity row', () => {
  test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider exists only on the dev host: E2E_DEV=1 npx playwright test e2e/ai-half-sheet.e2e.js')

  test('after a turn, the row is inside the transcript in Half, with nothing selected and with the cube selected', async ({ page }) => {
    await turnWithActivityRow(page)
    const half = page.getByTestId('ai-sheet-half')
    if (await half.isVisible()) await half.click()

    await expectRowVisibleInTranscript(page)
    // The row is how the cube gets selected (`Select` from the activity row); then the chip appears.
    await page.getByTestId('ai-transcript').locator('button.row').last().click()
    await expectRowVisibleInTranscript(page)

    const undo = await page.getByTestId('ai-undo-turn').boundingBox()
    expect(undo?.height).toBeGreaterThanOrEqual(44 - 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('Half, Tall and Fold still change the sheet, and the row stays visible in Half and Tall', async ({ page }) => {
    await turnWithActivityRow(page)
    const half = page.getByTestId('ai-sheet-half')
    test.skip(!(await half.isVisible()), 'the height buttons are a small-screen device; the laptop column has one height')
    const panel = page.getByTestId('assistant-panel')

    await page.getByTestId('ai-sheet-full').click()
    await expect(panel).toHaveAttribute('data-sheet', 'full')
    await expectRowVisibleInTranscript(page)

    await page.getByTestId('ai-sheet-peek').click()
    await expect(panel).toHaveAttribute('data-sheet', 'peek')
    await expect(page.getByTestId('ai-transcript')).toHaveCount(0)

    await half.click()
    await expect(panel).toHaveAttribute('data-sheet', 'half')
    await expectRowVisibleInTranscript(page)
  })
})

/**
 * `TODO/ui-182` — on a short phone the **Connect an agent** card (`ai-058`) plus a turn in the
 * transcript pushed the composer off the screen in Half (Send ended at y 679 of 667 at 375x667, y 665
 * of 640 at 360x640). With a conversation on screen the card now folds to its title row and a
 * **Show steps** control that opens it again; the composer fits in Half and Tall, the newest
 * activity row stays inside the transcript, and the card stays reachable.
 *
 * The dev host (`E2E_DEV=1`) finds its own live bridge, which is what offers the card.
 */
for (const size of [
  { width: 375, height: 667 },
  { width: 360, height: 640 },
]) {
  test.describe(`TODO/ui-182 the card does not push the composer off a ${size.width}x${size.height} phone`, () => {
    test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider exists only on the dev host: E2E_DEV=1 npx playwright test e2e/ai-half-sheet.e2e.js')
    test.use({ viewport: size })

    /** @param {import('@playwright/test').Page} page */
    async function expectSendOnScreen(page) {
      const send = await page.getByTestId('ai-send').boundingBox()
      expect(send).not.toBeNull()
      expect(send.y).toBeGreaterThanOrEqual(0)
      expect(send.y + send.height).toBeLessThanOrEqual(size.height + 0.5)
    }

    test('Send and the activity row are on screen in Half and Tall with the card offered, and the card opens again', async ({ page }) => {
      await turnWithActivityRow(page)
      const card = page.getByTestId('ai-connect-card')
      await expect(card).toBeVisible()
      await page.getByTestId('ai-sheet-half').click()
      await expectSendOnScreen(page)
      await expectRowVisibleInTranscript(page)

      await page.getByTestId('ai-sheet-full').click()
      await expectSendOnScreen(page)
      await expectRowVisibleInTranscript(page)

      // Folded to its title row, the card is still there and one control opens it.
      await page.getByTestId('ai-sheet-half').click()
      await expect(card).toHaveAttribute('data-folded', 'true')
      expect((await card.boundingBox()).height).toBeGreaterThanOrEqual(44 - 1)
      await expect(page.getByTestId('ai-card-step-access')).toBeHidden()
      const toggle = page.getByTestId('ai-card-fold')
      expect((await toggle.boundingBox()).height).toBeGreaterThanOrEqual(44 - 1)
      await toggle.click()
      await expect(card).toHaveAttribute('data-folded', 'false')
      await expect(page.getByTestId('ai-card-step-access')).toBeVisible()
      await expect(page.getByTestId('ai-card-enable')).toBeVisible()
      // Opened, the sheet grows to make room and the composer is still on screen.
      await expectSendOnScreen(page)
      await toggle.click()
      await expect(card).toHaveAttribute('data-folded', 'true')
      await expectSendOnScreen(page)
    })
  })
}

/**
 * `TODO/ui-233` — on a 320 x 568 phone the Half sheet (the height it opens at) left the message box
 * and Send below the foot of the screen (Send started at y 602), with the sheet holding more than it
 * could show. With a turn in the transcript and a body selected, both are now wholly inside the
 * window, and nothing is drawn over them, with the **Connect an agent** card offered and without it.
 * The conversation keeps room to be read and scrolled. Half leaves the Model line and, beside
 * **Ask about**, the step limit to Tall, so **Undo AI turn** stays on screen too.
 */
test.describe('TODO/ui-233 Send stays on screen at 320x568', () => {
  const size = { width: 320, height: 568 }
  test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider exists only on the dev host: E2E_DEV=1 npx playwright test e2e/ai-half-sheet.e2e.js')
  test.use({ viewport: size })

  /**
   * The control is wholly inside the window, keeps its tap size, and a tap at its centre reaches it.
   *
   * @param {import('@playwright/test').Page} page
   * @param {string} testid
   */
  async function expectUsable(page, testid) {
    const control = page.getByTestId(testid)
    const box = await control.boundingBox()
    expect(box, testid).not.toBeNull()
    expect(box.x, `${testid} left`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, `${testid} right`).toBeLessThanOrEqual(size.width + 0.5)
    expect(box.y, `${testid} top`).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height, `${testid} foot`).toBeLessThanOrEqual(size.height + 0.5)
    expect(box.height, `${testid} height`).toBeGreaterThanOrEqual(44 - 1)
    const hit = await control.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      const top = document.elementFromPoint(x + width / 2, y + height / 2)
      return top !== null && (element === top || element.contains(top))
    })
    expect(hit, `${testid} is not covered`).toBe(true)
  }

  for (const card of ['offered', 'dismissed']) {
    test(`with a body selected, the box and Send are on screen in Half and Tall, the card ${card}`, async ({ page }) => {
      // Before the first turn the sheet opens at Half, and the message can be sent from there.
      await turnWithActivityRow(page, async () => {
        await expect(page.getByTestId('assistant-panel')).toHaveAttribute('data-sheet', 'half')
        await expectUsable(page, 'ai-send')
      })
      await expect(page.getByTestId('ai-connect-card')).toBeVisible()
      if (card === 'dismissed') {
        // With a conversation on screen the card is folded here; **Not now** is inside it.
        await page.getByTestId('ai-card-fold').click()
        await page.getByTestId('ai-card-dismiss').click()
      }
      await page.getByTestId('ai-sheet-half').click()
      await page.getByTestId('ai-transcript').locator('button.row').last().click()
      await expect(page.getByTestId('ai-ask-selection')).toBeAttached()

      for (const sheet of ['half', 'full']) {
        await page.getByTestId(`ai-sheet-${sheet}`).click()
        await expectUsable(page, 'ai-send')
        await expectUsable(page, 'ai-input')
        // The conversation keeps a row's height, and scrolls to the activity row.
        expect((await page.getByTestId('ai-transcript').boundingBox()).height).toBeGreaterThanOrEqual(44)
        await page.getByTestId('ai-transcript').locator('button.row').last().scrollIntoViewIfNeeded()
        await expectRowVisibleInTranscript(page)
      }

      // Tall shows everything; Half leaves out what is only read or set once in a while.
      await expect(page.getByTestId('assistant-model-name')).toBeVisible()
      await expect(page.getByTestId('ai-step-limit-open')).toBeVisible()
      await page.getByTestId('ai-sheet-half').click()
      await expect(page.getByTestId('assistant-model-name')).toBeHidden()
      await expect(page.getByTestId('ai-step-limit-open')).toBeHidden()
      await expectUsable(page, 'ai-undo-turn')
    })
  }
})

/**
 * `TODO/ui-236` — from 481 to 1099 px wide, in a window under 700 px tall, Half was 36 % of the height and
 * held more than it could show: at 820 x 600 **Send** ended below the sheet's foot, and at 844 x 390 (a
 * phone held sideways) it was off the screen. The composer is now held at the sheet's foot with the rest
 * scrolling above it, and Half and Tall have a floor. `AppView` insets the viewport by the same height.
 */
const SHORT = [
  { width: 820, height: 600 },
  { width: 844, height: 390 },
  { width: 560, height: 600 },
]

/** @param {import('@playwright/test').Page} page @param {string} testid */
async function expectInsideSheet(page, testid) {
  const control = page.getByTestId(testid)
  await expect
    .poll(
      () =>
        control.evaluate((element) => {
          const box = element.getBoundingClientRect()
          const sheet = /** @type {Element} */ (element.closest('[data-testid="assistant-panel"]')).getBoundingClientRect()
          return Math.max(0, Math.round(box.bottom - Math.min(sheet.bottom, window.innerHeight)), Math.round(sheet.top - box.top))
        }),
      { message: `${testid} outside the sheet, px` },
    )
    .toBe(0)
  const hit = await control.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    const top = document.elementFromPoint(x + width / 2, y + height / 2)
    return top !== null && (element === top || element.contains(top))
  })
  expect(hit, `${testid} is not covered`).toBe(true)
}

/** The viewport's navigation controls stand above the sheet, not under it. @param {import('@playwright/test').Page} page */
async function expectControlsAboveSheet(page) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const sheet = /** @type {Element} */ (document.querySelector('[data-testid="assistant-panel"]')).getBoundingClientRect()
          const scale = document.querySelector('[data-testid="grid-scale-readout"]')?.getBoundingClientRect()
          return scale ? Math.max(0, Math.round(scale.bottom - sheet.top)) : -1
        }),
      { message: 'the scale readout under the sheet, px' },
    )
    .toBe(0)
}

for (const size of SHORT) {
  test.describe(`TODO/ui-236 the sheet holds the message box in a ${size.width}x${size.height} window`, () => {
    test.use({ viewport: size })

    test('the box and Send are inside the sheet in Half and Tall, on the offline strip too', async ({ page }) => {
      await page.goto('/')
      await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
      await clickAssistant(page)
      await page.evaluate(async () => {
        const { useAssistantStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/assistant.js')
        useAssistantStore().view = 'chat'
      })
      // With the strip's height set and without it: the strip itself is the production build's (`offline-strip`).
      for (const strip of [0, 61]) {
        await page.evaluate((px) => document.documentElement.style.setProperty('--layout-app-strip-height', `${px}px`), strip)
        for (const sheet of ['half', 'full']) {
          await page.getByTestId(`ai-sheet-${sheet}`).click()
          await expectInsideSheet(page, 'ai-send')
          await expectInsideSheet(page, 'ai-input')
        }
      }
      await page.evaluate(() => document.documentElement.style.removeProperty('--layout-app-strip-height'))
      await page.getByTestId('ai-sheet-half').click()
      await expectControlsAboveSheet(page)
    })

    test('after a turn with a body selected, and with a Save waiting, in Half and Tall', async ({ page }) => {
      test.skip(process.env.E2E_PREVIEW === '1', 'the scripted provider exists only on the dev host')
      await turnWithActivityRow(page)
      await page.getByTestId('ai-sheet-half').click()
      await page.getByTestId('ai-transcript').locator('button.row').last().click()
      await expect(page.getByTestId('ai-ask-selection')).toBeAttached()
      for (const sheet of ['half', 'full']) {
        await page.getByTestId(`ai-sheet-${sheet}`).click()
        await expectInsideSheet(page, 'ai-send')
        await expectInsideSheet(page, 'ai-input')
        expect((await page.getByTestId('ai-transcript').boundingBox()).height).toBeGreaterThanOrEqual(44)
        await page.getByTestId('ai-transcript').locator('button.row').last().scrollIntoViewIfNeeded()
        await expectRowVisibleInTranscript(page)
        await page.getByTestId('ai-undo-turn').scrollIntoViewIfNeeded()
        await expectInsideSheet(page, 'ai-undo-turn')
      }
      await page.getByTestId('ai-sheet-half').click()
      await expectControlsAboveSheet(page)

      await page.evaluate(async () => {
        const { useAiChatStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/aiChat.js')
        const chat = useAiChatStore()
        chat.items = [...chat.items, { kind: 'save', status: 'proposed', name: 'Board' }]
      })
      for (const sheet of ['half', 'full']) {
        await page.getByTestId(`ai-sheet-${sheet}`).click()
        await page.getByTestId('ai-save-confirm').scrollIntoViewIfNeeded()
        await expectInsideSheet(page, 'ai-save-confirm')
        await expectInsideSheet(page, 'ai-send')
      }
      await page.getByTestId('ai-sheet-half').click()
      await expectControlsAboveSheet(page)
    })
  })
}

/**
 * `TODO/ui-240` — the same fault from 700 px tall up, only while the **Connect an agent** card is offered:
 * at 820 x 700 **Send** ended 65 px below the sheet's foot, and the card was squeezed to a 22 px sliver.
 * It stopped fitting at 879 px (after a turn) to 912 px (no key), and in rarer states later still. While
 * the card is offered the composer is now held at the sheet's foot; up to 919 px tall Half also has a
 * floor, leaves the Model line to Tall, and folds the card after a turn.
 */

/** Put the sheet in `sheet` and check the composer is inside it, with tap-sized controls.
 * @param {import('@playwright/test').Page} page @param {'half' | 'full'} sheet */
async function expectComposerIn(page, sheet) {
  await page.getByTestId(`ai-sheet-${sheet}`).click()
  await expectInsideSheet(page, 'ai-send')
  await expectInsideSheet(page, 'ai-input')
  expect((await page.getByTestId('ai-send').boundingBox()).height).toBeGreaterThanOrEqual(44 - 1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

/** The card keeps at least a tap row, so its title is never a sliver. @param {import('@playwright/test').Page} page */
async function expectCardReadable(page) {
  await expect.poll(async () => (await page.getByTestId('ai-connect-card').boundingBox()).height).toBeGreaterThanOrEqual(44 - 1)
}

for (const size of [
  { width: 1024, height: 768 },
  { width: 820, height: 700 },
]) {
  test.describe(`TODO/ui-240 the sheet holds the message box with the card offered at ${size.width}x${size.height}`, () => {
    test.skip(process.env.E2E_PREVIEW === '1', 'the card is offered only where a live host is found: E2E_DEV=1')
    test.use({ viewport: size })

    test('before the first turn, after one with a body selected, with access on and a Save waiting', async ({ page }) => {
      await turnWithActivityRow(page, async () => {
        await expect(page.getByTestId('ai-connect-card')).toBeVisible()
        // Nothing to fold before there is a conversation, so no control that does nothing.
        await expect(page.getByTestId('ai-card-fold')).toHaveCount(0)
        for (const sheet of /** @type {const} */ (['full', 'half'])) {
          await expectComposerIn(page, sheet)
          await expectCardReadable(page)
        }
        await expectControlsAboveSheet(page)
      })
      await page.getByTestId('ai-sheet-half').click()
      await page.getByTestId('ai-transcript').locator('button.row').last().click()
      await expect(page.getByTestId('ai-ask-selection')).toBeAttached()

      // Half: the folded card's row, the newest activity row and **Undo AI turn**, all without scrolling.
      const card = page.getByTestId('ai-connect-card')
      await expect(page.getByTestId('ai-card-fold')).toBeVisible()
      await expect(page.getByTestId('ai-card-step-access')).toBeHidden()
      await expectCardReadable(page)
      await expectRowVisibleInTranscript(page)
      await expectInsideSheet(page, 'ai-undo-turn')
      await expectControlsAboveSheet(page)
      for (const sheet of /** @type {const} */ (['full', 'half'])) await expectComposerIn(page, sheet)

      // Opened, access enabled: the sheet grows, and the composer stays.
      await page.getByTestId('ai-card-fold').click()
      await page.getByTestId('ai-card-enable').click()
      await expect(card).toHaveAttribute('data-access', 'on')
      for (const sheet of /** @type {const} */ (['full', 'half'])) await expectComposerIn(page, sheet)
      await expectControlsAboveSheet(page)
      await page.getByTestId('ai-card-fold').click()

      await page.evaluate(async () => {
        const { useAiChatStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/aiChat.js')
        const chat = useAiChatStore()
        chat.items = [...chat.items, { kind: 'save', status: 'proposed', name: 'Board' }]
      })
      for (const sheet of /** @type {const} */ (['full', 'half'])) {
        await expectComposerIn(page, sheet)
        await page.getByTestId('ai-save-confirm').scrollIntoViewIfNeeded()
        await expectInsideSheet(page, 'ai-save-confirm')
      }

      // **Not now** gives the sheet its share back, with the Model line: nothing changes without the card.
      // (A waiting Save hides the Model line by itself, so it goes first.)
      await page.evaluate(async () => {
        const { useAiChatStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/aiChat.js')
        const chat = useAiChatStore()
        chat.items = chat.items.filter((item) => item.kind !== 'save')
      })
      await page.getByTestId('ai-card-fold').click()
      await page.getByTestId('ai-card-dismiss').click()
      await expect(card).toHaveCount(0)
      await expect(page.getByTestId('assistant-model-name')).toBeVisible()
      await expect.poll(async () => (await page.getByTestId('assistant-panel').boundingBox()).height).toBeCloseTo(size.height * 0.36, 0)
      await expectComposerIn(page, 'half')
    })
  })
}

/**
 * The compact rules end at 919 px; above it only the composer is held, so the states that need more (the
 * step-limit notice with access on stopped fitting at 1018 px) still keep **Send** inside the sheet.
 */
for (const size of [
  { width: 820, height: 919 },
  { width: 820, height: 920 },
  { width: 560, height: 1000 },
]) {
  test.describe(`TODO/ui-240 either side of the cut-off, ${size.width}x${size.height}`, () => {
    test.skip(process.env.E2E_PREVIEW === '1', 'the card is offered only where a live host is found: E2E_DEV=1')
    test.use({ viewport: size })

    test('the composer stays in the sheet, with access on and the step-limit notice too', async ({ page }) => {
      await turnWithActivityRow(page)
      await page.getByTestId('ai-sheet-half').click()
      const compact = size.height <= 919
      await expect(page.getByTestId('ai-card-fold')).toBeVisible({ visible: compact })
      await expect(page.getByTestId('assistant-model-name')).toBeVisible({ visible: !compact })
      for (const sheet of /** @type {const} */ (['full', 'half'])) {
        await expectComposerIn(page, sheet)
        await expectCardReadable(page)
      }
      if (compact) await page.getByTestId('ai-card-fold').click()
      await page.getByTestId('ai-card-enable').click()
      await page.evaluate(async () => {
        const { useAiLimitStore } = await /** @type {any} */ (window).__e2eImport('/src/stores/aiLimit.js')
        useAiLimitStore().stoppedAt = 1000
      })
      await expect(page.getByTestId('ai-step-limit-notice')).toBeVisible()
      for (const sheet of /** @type {const} */ (['full', 'half'])) await expectComposerIn(page, sheet)
      await expectControlsAboveSheet(page)
    })
  })
}
