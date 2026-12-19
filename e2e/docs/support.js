// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Shared helpers for `*.docs.js` specs — Playwright stills that double as the
 * documentation images (`TODO/docs-005`). The baseline directory *is* `docs/screenshots/`
 * (see `playwright.config.js`), so a passing run proves the docs pictures match the UI
 * and `--update-snapshots` rewrites them.
 *
 * Determinism is the whole job: every helper here exists to remove one source of
 * per-run pixel noise.
 */

/**
 * The one place the pixel-diff tolerance lives (`TODO/docs-043`). Both halves matter:
 *
 * - `maxDiffPixels` is a count, not a share of the picture, because an added control is the same size on any still.
 *   The old 1% ratio let 12,960 pixels of a laptop still change, and stills stayed green for weeks after the UI had
 *   moved on.
 * - `threshold` is how far one pixel's colour must move to count at all. Playwright's default 0.2 does not see a
 *   disabled button appear on a dark toolbar: a reordered toolbar with a new button counted 8 pixels.
 *
 * Nearly every still re-records identically. A still with measured noise passes its own
 * `shot(..., { maxDiffPixels })` with the measurement beside it.
 */
export const STILL_TOLERANCE = { threshold: 0.05, maxDiffPixels: 50 }

const FIXTURE_DIR = join(process.cwd(), 'e2e', 'docs', 'fixtures')

/**
 * Open `/` and wait until the viewport has rendered a frame and the fonts are in.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function openApp(page) {
  // Desktop Chromium offers the native File System Access picker, which nothing headless
  // can drive; force the `<input type=file>` fallback so File ▸ Open is scriptable.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true })
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true })
  })
  await page.goto('/')
  const viewport = page.getByTestId('viewport')
  await expect(viewport).toHaveAttribute('data-webgl', 'ready')
  await expect.poll(async () => Number(await viewport.getAttribute('data-frames-rendered'))).toBeGreaterThan(1)
  await settle(page)
}

/**
 * Put the document in a known state through the real File ▸ Open path (so the shot also
 * exercises persistence) rather than replaying drags, whose timing would leak into stills.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} fixtureName file name under `e2e/docs/fixtures/`
 * @param {number} bodies expected body count once loaded
 */
export async function loadScene(page, fixtureName, bodies) {
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  const chooser = await chooserEvent
  await chooser.setFiles({
    name: fixtureName,
    mimeType: 'text/plain',
    buffer: readFileSync(join(FIXTURE_DIR, fixtureName)),
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', String(bodies))
  await settle(page)
}

/**
 * Click the canvas at a fraction of its box (a real mouse press, so picking runs for real).
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} fx
 * @param {number} fy
 */
export async function clickViewportAt(page, fx, fy) {
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
  await settle(page)
}

/**
 * Wait for everything animated or asynchronous to go quiet, and park the pointer so no
 * hover highlight is baked into the picture.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function settle(page) {
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  // The kernel worker reports no idle attribute; a body-count-stable pause covers its
  // sub-100ms evaluation of the small docs scenes.
  await page.waitForTimeout(400)
}

/**
 * Replace the text that differs between two runs of the same build, so a still depends only on the UI: the header's
 * release label (it changes width with every version), the version and commit in Help's version line inside the
 * native shell, any wall-clock time, and with `saveStatus` the width of the header's save chip, whose mask hides its
 * words but not how far its state pushes the buttons beside it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ saveStatus?: boolean }} [options] false for a still that pictures the chip itself
 */
export async function pinVolatile(page, { saveStatus = true } = {}) {
  await page.evaluate((pinChip) => {
    for (const el of document.querySelectorAll('[data-testid="app-version"]')) el.textContent = 'v0.0.0 · 0000000'
    // The shell's own version, after the platform name, comes from the spec's fake shell and stays.
    for (const el of document.querySelectorAll('[data-testid="help-version"]')) {
      el.textContent = el.textContent.replace(/^WarpCad [\w.-]+ \([^)]*\)/, 'WarpCad 0.0.0 (0000000)')
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const pinned = node.nodeValue.replace(/\b\d{1,2}:\d{2}\b/g, '12:00')
      if (pinned !== node.nodeValue) node.nodeValue = pinned
    }
    // Below 641 px the chip is a fixed-size dot.
    if (!pinChip || window.innerWidth <= 640) return
    for (const el of document.querySelectorAll('[data-testid="save-status"]')) {
      Object.assign(el.style, { boxSizing: 'border-box', flex: '0 0 128px', width: '128px', overflow: 'hidden' })
    }
  }, saveStatus)
}

/**
 * Capture a still against `docs/screenshots/<name>.png`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} name file name including `.png`
 * @param {{ locator?: import('@playwright/test').Locator, mask?: import('@playwright/test').Locator[], maxDiffPixels?: number, clip?: { x: number, y: number, width: number, height: number } }} [options]
 */
export async function shot(page, name, options = {}) {
  await settle(page)
  await pinVolatile(page, { saveStatus: !options.mask })
  const target = options.locator ?? page
  await expect(target).toHaveScreenshot(name, {
    animations: 'disabled',
    caret: 'hide',
    mask: options.mask ?? [page.getByTestId('save-status')],
    ...STILL_TOLERANCE,
    ...(options.maxDiffPixels === undefined ? {} : { maxDiffPixels: options.maxDiffPixels }),
    ...(options.clip === undefined ? {} : { clip: options.clip }),
  })
}

/**
 * The variant suffix of the running docs project: `.dark` under the `docs-<size>-dark` projects
 * (`colorScheme: 'dark'`, `TODO/docs-030`), empty under light. Movie names carry it so one spec
 * records both themes from the same steps.
 *
 * @returns {string}
 */
function themeSuffix() {
  return test.info().project.use.colorScheme === 'dark' ? '.dark' : ''
}

/** Where recordings land; `scripts/docs-gifs.mjs` reads from here. Not `test-results/`, which Playwright wipes. */
export const MOVIES_DIR = join(process.cwd(), '.docs-movies')

/**
 * Inject a dot that follows the pointer. Headless video never draws the OS cursor, so
 * without this a drag looks like a part sliding by itself. Docs runs only.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function installCursor(page) {
  await page.evaluate(() => {
    if (document.getElementById('docs-cursor')) return
    const dot = document.createElement('div')
    dot.id = 'docs-cursor'
    dot.style.cssText =
      'position:fixed;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;' +
      'background:rgba(255,200,0,.85);border:2px solid #fff;box-shadow:0 0 0 1px #000;' +
      'pointer-events:none;z-index:2147483647;transition:transform .12s;'
    document.body.appendChild(dot)
    window.addEventListener('pointermove', (e) => {
      dot.style.left = `${e.clientX}px`
      dot.style.top = `${e.clientY}px`
    })
    window.addEventListener('pointerdown', () => (dot.style.transform = 'scale(1.5)'))
    window.addEventListener('pointerup', () => (dot.style.transform = 'scale(1)'))
  })
}

/**
 * Begin recording. Call after `openApp` so the movie starts on a meaningful frame (the
 * screencast API records from this call, not from page load).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} name movie name; the GIF becomes `docs/media/<name>.gif` (`<name>.dark.gif` under a dark project)
 * @param {{ width: number, height: number }} [size] recording size; a portrait phone passes its own aspect
 */
export async function startMovie(page, name, size = { width: 960, height: 600 }) {
  name += themeSuffix()
  mkdirSync(MOVIES_DIR, { recursive: true })
  await installCursor(page)
  // Same pin as `shot()`: the dev server's header reads `v1.4.0 · dev`, which a shipped GIF must not show.
  await page
    .getByTestId('app-version')
    .evaluateAll((els) => els.forEach((el) => (el.textContent = 'v0.0.0 · 0000000')))
  await page.mouse.move(40, 40)
  await page.screencast.start({ path: join(MOVIES_DIR, `${name}.webm`), size })
  await page.waitForTimeout(500)
}

/**
 * Stop recording, remove the cursor and caption overlays, and write the sidecar
 * `scripts/docs-gifs.mjs` converts from. A `@movie` test takes no still (`TODO/docs-045`).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} name must match the `startMovie` name
 * @param {{ fps?: number, width?: number, maxSeconds?: number }} [gif] per-movie GIF overrides for motion-heavy scenes that blow the size budget; `maxSeconds` (clamped to 20, recorded in the manifest) is the one recorded duration exception, for the README tour
 */
export async function endMovie(page, name, gif = {}) {
  name += themeSuffix()
  await page.waitForTimeout(300)
  await page.screencast.stop()
  await page.evaluate(() => document.getElementById('docs-cursor')?.remove())
  await setCaption(page)
  const spec = test.info().file.replace(`${process.cwd()}/`, '')
  writeFileSync(join(MOVIES_DIR, `${name}.json`), JSON.stringify({ name, spec, theme: themeSuffix() ? 'dark' : 'light', trim: 0, ...gif }))
}

/**
 * Show (or, with no text, remove) a large caption pinned to the bottom of the 3D view (clear of the toolbars above it). A movie uses it to
 * name what the small on-screen text cannot at GIF size (`TODO/docs-038`): which solid is the base, what
 * a part's size now reads. Docs runs only; the overlay ignores the pointer and is removed by `endMovie`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string | null} [text]
 * @param {{ at?: 'bottom' | 'top' }} [options] `top` sits just under the toolbars, for a movie whose bottom edge shows a panel
 */
export async function setCaption(page, text = null, { at = 'bottom' } = {}) {
  await page.evaluate(([t, where]) => {
    let el = document.getElementById('docs-caption')
    if (!t) {
      el?.remove()
      return
    }
    if (!el) {
      el = document.createElement('div')
      el.id = 'docs-caption'
      el.style.cssText =
        'position:fixed;left:42%;transform:translateX(-50%);max-width:46vw;padding:10px 20px;border-radius:10px;' +
        'background:rgba(20,20,24,.92);color:#fff;font:600 26px/1.3 system-ui,sans-serif;text-align:center;' +
        'box-shadow:0 0 0 2px #ffc800;pointer-events:none;z-index:2147483646;'
      document.body.appendChild(el)
    }
    el.style.bottom = where === 'top' ? 'auto' : '64px'
    el.style.top = where === 'top' ? '270px' : 'auto'
    el.textContent = t
  }, [text, at])
}

/**
 * A PNG data URL of part of the 3D view, for `showSideBySide`. Take it in an unrecorded pass: a screenshot
 * during a screencast shrinks the recorded frames (`TODO/docs-038`).
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ fx: number, fy: number, fw: number, fh: number }} [area] the clip as fractions of the canvas; the default is the middle, where the solids sit at the default camera
 * @returns {Promise<string>}
 */
export async function scenePicture(page, area = { fx: 0.26, fy: 0.12, fw: 0.46, fh: 0.7 }) {
  const b = await page.getByTestId('viewport-canvas').boundingBox()
  const png = await page.screenshot({
    clip: { x: b.x + b.width * area.fx, y: b.y + b.height * area.fy, width: b.width * area.fw, height: b.height * area.fh },
  })
  return `data:image/png;base64,${png.toString('base64')}`
}

/**
 * Pictures taken at one camera angle, side by side on a card, each named (`TODO/docs-038`, `TODO/docs-039`). Two
 * fill the card at 520 px each, three at 340 px. The card ignores the pointer and stays up to the end of the movie.
 *
 * @param {import('@playwright/test').Page} page
 * @param {...{ src: string, text: string }} figures
 */
export async function showSideBySide(page, ...figures) {
  await page.evaluate((list) => {
    const card = document.createElement('div')
    card.id = 'docs-compare'
    card.style.cssText =
      'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;gap:18px;padding:16px;border-radius:12px;' +
      'background:rgba(20,20,24,.96);box-shadow:0 0 0 2px #ffc800;pointer-events:none;z-index:2147483646;'
    const width = list.length > 2 ? 340 : 520
    for (const side of list) {
      const fig = document.createElement('div')
      fig.style.cssText = `width:${width}px;color:#fff;font:600 ${list.length > 2 ? 22 : 24}px/1.25 system-ui,sans-serif;text-align:center;`
      const img = document.createElement('img')
      img.src = side.src
      img.style.cssText = `width:${width}px;border-radius:8px;display:block;margin-bottom:10px;background:#fff;`
      fig.append(img, document.createTextNode(side.text))
      card.appendChild(fig)
    }
    document.body.appendChild(card)
  }, figures)
}

/**
 * A human-paced drag with the real mouse: interpolated, ease-in-out, so a ghost preview
 * visibly follows the pointer.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ x: number, y: number }} from viewport coordinates
 * @param {{ x: number, y: number }} to viewport coordinates
 * @param {{ steps?: number, ms?: number }} [options]
 */
export async function humanDrag(page, from, to, { steps = 30, ms = 1200 } = {}) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
    await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e)
    await page.waitForTimeout(ms / steps)
  }
  await page.waitForTimeout(250)
  await page.mouse.up()
}
