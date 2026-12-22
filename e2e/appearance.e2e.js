// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { opsMember } from './support/opsMember.js'

/**
 * `TODO/ui-151`: **File ▾ → Appearance…** opens a sheet with the Theme modes and the six Style tiles.
 * Tapping one repaints the panels and the 3D view and is remembered across a reload; the same picker
 * still sits in Help and no longer waits for the Help page to load. Against the real app at `/`.
 *
 * A panel pixel (read from a real screenshot, so it is what the user sees) and a canvas background
 * pixel (read from the WebGL canvas) are both sampled, because CSS tokens paint the first and
 * `useTheme`'s resolved value paints the second.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`)
 *
 * All three engines and all three viewports, with a snapshot of the open sheet at each: it reads WebGL
 * canvas pixels and `localStorage`, Glass uses `backdrop-filter`, the styles' fonts differ by engine,
 * and the tiles must fit and stay tappable at phone width.
 */

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'appearance')
test.beforeAll(() => mkdirSync(SNAPSHOT_DIR, { recursive: true }))

test.use({ colorScheme: 'dark' })

/** @param {import('@playwright/test').Page} page */
async function openApp(page) {
  await page.goto('/')
  const viewport = page.getByTestId('viewport')
  await expect(viewport).toHaveAttribute('data-webgl', 'ready')
  await expect.poll(async () => Number(await viewport.getAttribute('data-frames-rendered'))).toBeGreaterThan(1)
}

/** @param {import('@playwright/test').Page} page */
async function openAppearance(page) {
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-appearance').click()
  await expect(page.getByTestId('appearance-sheet')).toBeVisible()
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} choice a mode or a style
 * @param {string} [prefix] `appearance` (the sheet) or `help`
 */
async function choose(page, choice, prefix = 'appearance') {
  const button = page.getByTestId(`${prefix}-theme-${choice}`)
  await button.scrollIntoViewIfNeeded()
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
}

/**
 * Luminance 0-255 of a 2x2 screenshot clip inside the sheet, decoded in the page.
 * @param {import('@playwright/test').Page} page
 * @param {string} sheetId
 * @returns {Promise<number>}
 */
async function panelLuma(page, sheetId) {
  const box = await page.getByTestId(sheetId).boundingBox()
  if (!box) throw new Error(`${sheetId} has no box`)
  const png = await page.screenshot({ clip: { x: box.x + 3, y: box.y + box.height - 6, width: 2, height: 2 } })
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const off = document.createElement('canvas')
    off.width = bitmap.width
    off.height = bitmap.height
    const ctx = /** @type {CanvasRenderingContext2D} */ (off.getContext('2d'))
    ctx.drawImage(bitmap, 0, 0)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return (r + g + b) / 3
  }, png.toString('base64'))
}

/**
 * Luminance of the canvas' top-left corner, the scene background.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<number>}
 */
function canvasLuma(page) {
  return page.evaluate(() => {
    const source = /** @type {HTMLCanvasElement} */ (document.querySelector('[data-testid="viewport-canvas"]'))
    const off = document.createElement('canvas')
    off.width = 1
    off.height = 1
    const ctx = /** @type {CanvasRenderingContext2D} */ (off.getContext('2d'))
    ctx.drawImage(source, 0, 0, 8, 8, 0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return (r + g + b) / 3
  })
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} sheetId
 * @param {'dark' | 'light'} side
 */
async function expectPainted(page, sheetId, side) {
  const test = side === 'light' ? (/** @type {number} */ v) => v > 150 : (/** @type {number} */ v) => v < 90
  await expect.poll(async () => test(await panelLuma(page, sheetId)), { message: `panel is ${side}` }).toBe(true)
  await expect.poll(async () => test(await canvasLuma(page)), { message: `canvas is ${side}` }).toBe(true)
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {string} name
 */
async function snapshot(page, testInfo, name) {
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-${name}.png`) })
}

/**
 * Place one Cube with real pointer events and leave it selected, so the Inspector shows its fields.
 * @param {import('@playwright/test').Page} page
 */
async function placeCube(page) {
  const rows = page.getByTestId('library-rows')
  if (!(await rows.isVisible())) {
    await page.getByTestId('library-tab').click()
    await expect(rows).toBeVisible()
  }
  await page.evaluate(() => {
    const row = document.querySelector('[data-testid="library-row-primitive.cuboid"]')
    const view = document.querySelector('[data-testid="viewport"]')
    if (!row || !view) throw new Error('missing row or viewport')
    const from = row.getBoundingClientRect()
    const to = view.getBoundingClientRect()
    const startX = from.left + from.width / 2
    const startY = from.top + from.height / 2
    const endX = to.left + to.width * 0.5
    const endY = to.top + to.height * 0.38
    const fire = (/** @type {EventTarget} */ target, /** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y) =>
      target.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true }))
    fire(row, 'pointerdown', startX, startY)
    for (const t of [0.25, 0.5, 0.75, 1]) fire(window, 'pointermove', startX + (endX - startX) * t, startY + (endY - startY) * t)
    fire(window, 'pointerup', endX, endY)
  })
  await page.waitForTimeout(120)
  const tab = page.getByTestId('library-tab')
  if ((await tab.isVisible()) && (await rows.isVisible())) await tab.click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '1')
}

test.describe('Appearance sheet', () => {
  test('opens from File, repaints panels and the 3D view for a mode and a style, and remembers the choice', async ({ page }, testInfo) => {
    await openApp(page)
    await openAppearance(page)
    await expect(page.getByTestId('appearance-theme-system')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await snapshot(page, testInfo, 'open')

    await choose(page, 'light')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expectPainted(page, 'appearance-sheet', 'light')
    const lightCanvas = await canvasLuma(page)

    await choose(page, 'blueprint')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'blueprint')
    for (const mode of ['system', 'dark', 'light']) {
      await expect(page.getByTestId(`appearance-theme-${mode}`)).toHaveAttribute('aria-pressed', 'false')
    }
    await expect.poll(async () => Math.abs((await canvasLuma(page)) - lightCanvas)).toBeGreaterThan(20)
    await snapshot(page, testInfo, 'blueprint')

    for (const style of ['kids', 'glass', 'deco', 'minimal', 'pixel']) {
      await choose(page, style)
      await expect(page.locator('html')).toHaveAttribute('data-theme', style)
      await expect(page.getByTestId('appearance-sheet')).toBeVisible()
    }

    await choose(page, 'blueprint')
    await page.reload()
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'blueprint')
    await openAppearance(page)
    await expect(page.getByTestId('appearance-theme-blueprint')).toHaveAttribute('aria-pressed', 'true')

    await choose(page, 'system')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expectPainted(page, 'appearance-sheet', 'dark')
  })

  test('the sheet fits every viewport: tiles and segments are at least 44 px tall, nothing scrolls sideways', async ({ page }, testInfo) => {
    await openApp(page)
    await openAppearance(page)
    const sheet = page.getByTestId('appearance-sheet')
    const buttons = sheet.locator('button[aria-pressed]')
    expect(await buttons.count()).toBe(9)
    for (const button of await buttons.all()) {
      const box = await button.boundingBox()
      expect(box?.height ?? 0, await button.getAttribute('data-testid') ?? '').toBeGreaterThanOrEqual(44)
    }
    const overflow = await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    const page_ = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(page_).toBeLessThanOrEqual(0)
    const size = page.viewportSize()
    const columns = await page.getByTestId('appearance-style').locator('.theme-picker__grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    expect(columns).toBe((size?.width ?? 0) <= 640 ? 2 : 3)
    await snapshot(page, testInfo, 'fit')
  })

  // `TODO/testing-073`: Kids' ring was yellow on white (1.3:1) and Glass's was a half-transparent blue (2.2:1).
  // The row is focused after a Tab (a modifier key alone does not count), which gives it `:focus-visible` on every engine (WebKit does not Tab onto buttons).
  for (const style of /** @type {const} */ (['kids', 'glass'])) {
    test(`a focused list row in ${style} draws a ring that shows on the panel (TODO/testing-073)`, async ({ page }, testInfo) => {
      await openApp(page)
      await openAppearance(page)
      await choose(page, style)
      await page.getByTestId('appearance-close').click()
      await placeCube(page)
      const inspector = page.getByTestId('inspector')
      if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
        await page.getByTestId('inspector-tab').click()
        await expect(inspector).toHaveAttribute('data-open', 'true')
      }
      // The Objects list is collapsed while a body is selected; its header opens it.
      const header = page.getByTestId('inspector-objects-header')
      await header.scrollIntoViewIfNeeded()
      if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click()
      const row = page.locator('[data-testid^="objects-row-"]:not([data-testid="objects-row-name"])').first()
      await row.scrollIntoViewIfNeeded()
      await page.keyboard.press('Tab')
      await row.focus()
      await expect(row).toBeFocused()
      const ring = await row.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { style: cs.outlineStyle, color: cs.outlineColor, shadow: cs.boxShadow }
      })
      expect(ring.style).toBe('solid')
      if (style === 'kids') {
        // Ink outline, with the yellow kept as a halo around it.
        expect(ring.color).toBe('rgb(43, 26, 94)')
        expect(ring.shadow).toContain('rgb(255, 210, 63)')
      } else expect(ring.color).toBe('rgba(0, 100, 210, 0.8)')
      await snapshot(page, testInfo, `${style}-row-focus`)
    })
  }

  // `TODO/ui-198`: the invalid mark is one token (`--field-invalid-border`) read by one rule that outranks every style's own
  // `border`, so an invalid field is marked under Dark and under Kids alike (Kids restyles `.number-field` with a 3px ink border).
  for (const choice of /** @type {const} */ (['dark', 'kids'])) {
    test(`a refused Min in a variable row draws the danger border under ${choice} (TODO/ui-198)`, async ({ page }, testInfo) => {
      await openApp(page)
      await openAppearance(page)
      await choose(page, choice)
      await page.getByTestId('appearance-close').click()
      await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
      // A selected body is what puts the Inspector's Variables tab on the phone sheet.
      await placeCube(page)
      const inspector = page.getByTestId('inspector')
      if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
        await page.getByTestId('inspector-tab').click()
        await expect(inspector).toHaveAttribute('data-open', 'true')
      }
      const tab = page.getByTestId('inspector-view-variables')
      if (await tab.isVisible()) await tab.click()
      await expect(page.getByTestId('inspector-variables')).toBeVisible()
      await page.getByTestId('variable-add').click()
      await page.getByTestId('variable-add-name').fill('width')
      await page.getByTestId('variable-add-create').click()
      const min = page.getByTestId('variable-min-width')
      await min.scrollIntoViewIfNeeded()
      // The variable starts at its default value; a Min far above it is refused under the field.
      await min.fill('5000')
      await min.press('Enter')
      await expect(page.getByTestId('variable-min-error-width')).toBeVisible()
      await expect(min).toHaveAttribute('aria-invalid', 'true')
      const colours = await min.evaluate((el) => {
        const probe = document.createElement('div')
        probe.style.borderColor = 'var(--danger)'
        document.body.append(probe)
        const danger = getComputedStyle(probe).borderTopColor
        probe.remove()
        return { border: getComputedStyle(el).borderTopColor, danger }
      })
      expect(colours.border).toBe(colours.danger)
      await snapshot(page, testInfo, `${choice}-min-refused`)
    })
  }

  test('a focused Inspector control (the Objects header) wears the chosen style\'s focus ring and tap size (TODO/testing-066)', async ({ page }) => {
    await openApp(page)
    await openAppearance(page)
    await choose(page, 'kids')
    await page.getByTestId('appearance-close').click()
    await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
    await placeCube(page)
    const inspector = page.getByTestId('inspector')
    if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
      await page.getByTestId('inspector-tab').click()
      await expect(inspector).toHaveAttribute('data-open', 'true')
    }
    // The Objects header, not a number field: Kids restyles `.number-field:focus` itself, so only a control with its own rule shows the token.
    const field = page.getByTestId('inspector-objects-header')
    await field.scrollIntoViewIfNeeded()
    // Focus-visible cannot be forced the same way on every engine (WebKit does not Tab onto buttons), so the ring is read
    // from the rule that draws it: it must be the token, which Kids sets to a 4 px ring, not a literal 2 px accent one.
    const seen = await field.evaluate((el) => {
      const probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;outline:var(--focus-ring);min-height:var(--tap)'
      document.body.append(probe)
      const want = getComputedStyle(probe)
      const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
      const ring = rules.find((r) => r instanceof CSSStyleRule && /inspector__objects-bar--button.*:focus-visible/.test(r.selectorText))
      const out = {
        ringRule: ring instanceof CSSStyleRule ? ring.style.getPropertyValue('outline') : '',
        ringWidth: want.outlineWidth,
        tap: parseFloat(want.minHeight),
        height: el.getBoundingClientRect().height,
      }
      probe.remove()
      return out
    })
    // Kids draws a 4 px ring; the old hand-written `2px solid var(--accent)` would not follow it.
    expect(seen.ringWidth).toBe('4px')
    expect(seen.ringRule).toContain('var(--focus-ring)')
    // The tap size follows the style too: Kids raises --tap above the default 44 px.
    expect(seen.tap).toBeGreaterThanOrEqual(44)
    expect(seen.height).toBeGreaterThanOrEqual(seen.tap - 0.5)
  })

  test('the Split sheet\'s selects and the Inspector\'s fields take the chosen style\'s shape, like the number fields (TODO/ui-185)', async ({ page, browserName }, testInfo) => {
    await openApp(page)
    await openAppearance(page)
    await choose(page, 'kids')
    await page.getByTestId('appearance-close').click()
    await placeCube(page)
    const inspector = page.getByTestId('inspector')
    if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
      await page.getByTestId('inspector-tab').click()
      await expect(inspector).toHaveAttribute('data-open', 'true')
    }
    // Kids draws every field with a 3 px border and 16 px corners, through `.text-input`, `.number-field` and `.select-input`.
    // A hand-written field keeps the default 1 px border, which is what this guards.
    /** @param {import('@playwright/test').Locator} field */
    const shape = (field) => field.evaluate((el) => ({ border: getComputedStyle(el).borderTopWidth, radius: getComputedStyle(el).borderTopLeftRadius, size: getComputedStyle(el).fontSize, height: el.getBoundingClientRect().height }))
    const number = inspector.locator('.number-field').first()
    await number.scrollIntoViewIfNeeded()
    const want = await shape(number)
    expect(want.border).toBe('3px')
    // The read-only Size boxes are text inputs: they take the same shape (they are compact, so no tap-size check).
    const sizeBox = await shape(page.getByTestId('inspector-size-x'))
    expect(sizeBox.border, 'Size box border').toBe(want.border)
    expect(sizeBox.radius, 'Size box radius').toBe(want.radius)
    await snapshot(page, testInfo, 'kids-inspector')

    await (await opsMember(page, 'op-split')).click()
    await expect(page.getByTestId('split-sheet')).toBeVisible()
    for (const id of ['split-axis', 'split-joint']) {
      const select = page.getByTestId(id)
      await select.scrollIntoViewIfNeeded()
      const got = await shape(select)
      expect(got.border, `${id} border`).toBe(want.border)
      // WebKit draws a native select with its own 5 px corner and ignores `border-radius` (the old Key sheet turned the native chrome off
      // for that reason), so the corner is only compared on the other engines. The border and the sizes follow the style on all three.
      if (browserName !== 'webkit') expect(got.radius, `${id} radius`).toBe(want.radius)
      expect(parseFloat(got.size), `${id} stays 16 px or more, so iOS does not zoom`).toBeGreaterThanOrEqual(16)
      expect(got.height, `${id} stays tap size`).toBeGreaterThanOrEqual(44)
    }
    await snapshot(page, testInfo, 'kids-split')
  })

  test('Escape closes the sheet and focus returns to the File button; the backdrop and × close it too', async ({ page }) => {
    await openApp(page)
    await openAppearance(page)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
    await expect(page.getByTestId('file-menu-button')).toBeFocused()

    await openAppearance(page)
    await page.getByTestId('appearance-close').click()
    await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)

    await openAppearance(page)
    await page.getByTestId('appearance-sheet-backdrop').click({ position: { x: 2, y: 2 } })
    await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
  })

  test('opening it leaves the selection alone', async ({ page }) => {
    await openApp(page)
    await openAppearance(page)
    await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')
  })
})

/** The header's own buttons beside Undo and Redo (`TODO/testing-072`). Share leaves below 481 px and Help below 641 px. */
const HEADER_BUTTONS = ['timeline-toggle', 'share-open', 'file-menu-button', 'help-open', 'assistant-button']

test.describe('the header buttons take the style (TODO/testing-072)', () => {
  test('every header button is a base button with Undo\'s border in each style, stays tap size, and the header does not overflow', async ({ page }, testInfo) => {
    await openApp(page)
    for (const style of ['dark', 'kids', 'pixel', 'glass', 'deco', 'minimal', 'blueprint']) {
      await openAppearance(page)
      await choose(page, style)
      await page.getByTestId('appearance-close').click()
      await expect(page.getByTestId('appearance-sheet')).toHaveCount(0)
      await page.evaluate(() => document.fonts.ready)

      const undoBorder = await page.getByTestId('undo-button').evaluate((el) => getComputedStyle(el).borderTopWidth)
      let seen = 0
      for (const id of HEADER_BUTTONS) {
        const button = page.getByTestId(id)
        if (!(await button.isVisible())) continue
        seen += 1
        await expect(button, `${id} in ${style}`).toHaveClass(/(^| )base-button( |$)/)
        // Blueprint draws a base button's edges on pseudo-elements and leaves Undo its own border.
        if (style === 'kids' || style === 'pixel') await expect(button, `${id} border in ${style}`).toHaveCSS('border-top-width', undoBorder)
        const box = await button.boundingBox()
        expect(Math.min(box?.width ?? 0, box?.height ?? 0), `${id} tap size in ${style}`).toBeGreaterThanOrEqual(43.5)
      }
      expect(seen).toBeGreaterThanOrEqual(3)
      const faults = await page.getByTestId('app-header').evaluate((bar) => {
        const shown = [...bar.querySelectorAll('button')].filter((el) => el.getBoundingClientRect().width > 1)
        // The button's own children, not `scrollWidth`: Blueprint's corner strokes run past every button by design.
        const spills = (el) => {
          const box = el.getBoundingClientRect()
          return [...el.children].some((c) => {
            const r = c.getBoundingClientRect()
            return r.width > 1 && (r.left < box.left - 1 || r.right > box.right + 1)
          })
        }
        const out = shown.filter((el) => spills(el) || el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => el.dataset.testid ?? el.className)
        if (bar.scrollWidth > bar.clientWidth) out.push(`header ${bar.scrollWidth} in ${bar.clientWidth}`)
        return out
      })
      expect(faults, `header faults in ${style}`).toEqual([])
      const header = await page.getByTestId('app-header').boundingBox()
      await page.screenshot({ path: join(SNAPSHOT_DIR, `${testInfo.project.name}-header-${style}.png`), clip: { x: 0, y: 0, width: header?.width ?? 390, height: (header?.height ?? 60) + 12 } })
    }
  })
})

test.describe('the picker in Help', () => {
  test('still works when the Help page cannot be fetched', async ({ page }) => {
    // By path prefix, not a glob: under `E2E_DEV=1` a `**/help/**` glob also aborts the app's own
    // `/src/help/*.js` modules, and the app never boots.
    await page.route((url) => url.pathname.startsWith('/help/'), (route) => route.abort())
    await openApp(page)
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-help').click()
    await expect(page.getByTestId('help-sheet')).toBeVisible()
    await expect(page.getByTestId('help-error')).toBeVisible()
    await expect(page.getByTestId('help-theme-light')).toBeVisible()
    await choose(page, 'light', 'help')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await choose(page, 'pixel', 'help')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'pixel')
  })
})
