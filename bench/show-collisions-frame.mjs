// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Frame cost of **Show collisions** (`TODO/ui-178`): a gizmo drag, and a Library drag, in a
 * nine-body project (a Pi 5 and eight primitives round it), with the check on and off in turn.
 *
 * Per run: every requestAnimationFrame delta (p50 / p95 / p99 / worst), main-thread task and script
 * time per frame (CDP, Chromium only), long tasks, and how often the tinted parts changed (proof the
 * check was answering). The build needs the e2e hooks, which add nothing to the frame path.
 *
 * Usage (a server must already be running):
 *   VITE_E2E_HOOKS=1 npx vite build --outDir dist-e2e
 *   npx vite preview --outDir dist-e2e --port 4173 --strictPort &
 *   node bench/show-collisions-frame.mjs --url http://localhost:4173 [--engine chromium|webkit|firefox]
 *     [--runs 5] [--seconds 5] [--file project.warpcad --drag <body name>]
 *
 * @module bench/show-collisions-frame
 */

import { readFileSync } from 'node:fs'
import { chromium, firefox, webkit } from '@playwright/test'

const args = process.argv.slice(2)
/** @param {string} flag @param {string} [fallback] */
const option = (flag, fallback) => {
  const index = args.indexOf(flag)
  return index === -1 ? fallback : args[index + 1]
}
const URL_BASE = option('--url', 'http://localhost:4173')
const ENGINE = option('--engine', 'chromium')
const RUNS = Number(option('--runs', '5'))
const SECONDS = Number(option('--seconds', '5'))
const FILE = option('--file')
const DRAG = option('--drag', 'Probe')

/** A Pi 5, the dragged cube beside it, and seven solids standing round the board. */
const RECORDS = [
  { id: 'pi', op: 'raspberrypi.bplus', name: 'Pi 5', params: { model: 5 } },
  { id: 'probe', op: 'primitive.cuboid', name: 'Probe', params: { size: [8, 8, 8], center: [0, 0, 14] } },
  { id: 'w1', op: 'primitive.cuboid', name: 'Wall 1', params: { size: [90, 3, 20], center: [0, 34, 10] } },
  { id: 'w2', op: 'primitive.cuboid', name: 'Wall 2', params: { size: [90, 3, 20], center: [0, -34, 10] } },
  { id: 'w3', op: 'primitive.cuboid', name: 'Wall 3', params: { size: [3, 60, 20], center: [-50, 0, 10] } },
  { id: 'c1', op: 'primitive.cylinder', name: 'Post 1', params: { diameter: 6, height: 12, center: [-38, 22, 6], segments: 48 } },
  { id: 'c2', op: 'primitive.cylinder', name: 'Post 2', params: { diameter: 6, height: 12, center: [-38, -22, 6], segments: 48 } },
  { id: 's1', op: 'primitive.sphere', name: 'Ball 1', params: { diameter: 12, center: [20, 0, 14], segments: 48 } },
  { id: 's2', op: 'primitive.sphere', name: 'Ball 2', params: { diameter: 12, center: [-20, 0, 14], segments: 48 } },
]

/** @param {number[]} samples */
function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  const at = (/** @type {number} */ q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]
  return { n: sorted.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), worst: sorted[sorted.length - 1] }
}
const f = (/** @type {number} */ v) => v.toFixed(1)
const line = (/** @type {ReturnType<typeof stats>} */ s) => `n=${s.n} p50=${f(s.p50)} p95=${f(s.p95)} p99=${f(s.p99)} worst=${f(s.worst)}`

const engines = { chromium, firefox, webkit }
const browser = await engines[/** @type {'chromium'} */ (ENGINE)].launch(
  ENGINE === 'chromium' ? { channel: 'chromium', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] } : {},
)

/** Open the project with its stores to hand. */
async function open() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.addInitScript(() => Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true }))
  await page.goto(URL_BASE)
  await page.waitForSelector('[data-testid="viewport"][data-webgl="ready"]')
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  const text = FILE ? readFileSync(FILE) : Buffer.from(RECORDS.map((r) => JSON.stringify(r)).join('\n') + '\n')
  await (await chooserEvent).setFiles({ name: FILE ? 'bench.warpcad' : 'bench.ndjson', mimeType: 'text/plain', buffer: text })
  await page
    .waitForFunction(() => Number(document.querySelector('[data-testid="viewport"]')?.getAttribute('data-body-count')) > 1, undefined, { timeout: 30_000 })
    .catch(async (error) => {
      console.error((await page.locator('body').innerText()).slice(0, 1500))
      throw error
    })
  await page.waitForTimeout(1500)
  const stores = await page.evaluateHandle(async () => {
    const load = (/** @type {string} */ path) => /** @type {any} */ (window).__e2eImport(path)
    return {
      documentStore: (await load('/src/stores/document.js')).useDocumentStore(),
      selection: (await load('/src/stores/selection.js')).useSelectionStore(),
      watch: (await load('/src/stores/collisionWatch.js')).useCollisionWatchStore(),
    }
  })
  return { context, page, stores }
}

/** Start recording frames; returns what reads them back. @param {any} page */
async function record(page) {
  const session = ENGINE === 'chromium' ? await page.context().newCDPSession(page) : null
  if (session) await session.send('Performance.enable')
  const busy = async () => {
    if (!session) return null
    const { metrics } = await session.send('Performance.getMetrics')
    const get = (/** @type {string} */ name) => metrics.find((m) => m.name === name).value * 1000
    return { task: get('TaskDuration'), script: get('ScriptDuration') }
  }
  await page.evaluate(() => {
    const state = { deltas: /** @type {number[]} */ ([]), long: /** @type {number[]} */ ([]), tints: 0, seen: '', last: performance.now(), on: true }
    Object.assign(window, { __bench: state })
    const marker = document.querySelector('[data-testid="collision-state"]')
    new MutationObserver(() => (state.tints += 1)).observe(/** @type {Node} */ (marker), { attributeFilter: ['data-tints'] })
    try {
      new PerformanceObserver((list) => state.on && state.long.push(...list.getEntries().map((e) => e.duration))).observe({ type: 'longtask' })
    } catch {
      // Not every engine reports long tasks.
    }
    const tick = () => {
      const now = performance.now()
      if (state.on) state.deltas.push(now - state.last)
      state.last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const before = await busy()
  return async () => {
    const after = await busy()
    const state = await page.evaluate(() => {
      const s = /** @type {any} */ (window).__bench
      s.on = false
      return { deltas: s.deltas.slice(1), long: s.long, tints: s.tints }
    })
    const frames = state.deltas.length
    return {
      ...state,
      task: before && after ? (after.task - before.task) / frames : null,
      script: before && after ? (after.script - before.script) / frames : null,
    }
  }
}

/** @param {any} page @param {'gizmo' | 'placement'} mode */
async function drag(page, mode) {
  const sleep = (/** @type {number} */ ms) => page.waitForTimeout(ms)
  const box = await page.getByTestId('viewport-canvas').boundingBox()
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  let from = centre
  let to
  if (mode === 'gizmo') {
    const arm = await page.getByTestId('gizmo-grab-arm-x').evaluate((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, dx: Number(el.getAttribute('x2')) - Number(el.getAttribute('x1')), dy: Number(el.getAttribute('y2')) - Number(el.getAttribute('y1')) }
    })
    const length = Math.hypot(arm.dx, arm.dy)
    from = arm
    to = (/** @type {number} */ t) => ({ x: arm.x + (arm.dx / length) * 130 * Math.sin(t), y: arm.y + (arm.dy / length) * 130 * Math.sin(t) })
    await page.mouse.move(from.x, from.y)
  } else {
    const row = await page.getByTestId('library-row-primitive.cuboid').boundingBox()
    await page.mouse.move(row.x + 24, row.y + row.height / 2)
    to = (/** @type {number} */ t) => ({ x: centre.x + 160 * Math.sin(t), y: centre.y + 40 * Math.cos(t * 0.7) })
  }
  await page.mouse.down()
  const start = Date.now()
  let t = 0
  while (Date.now() - start < SECONDS * 1000) {
    t += 0.07
    const p = to(t)
    await page.mouse.move(p.x, p.y)
    await sleep(8)
  }
  return async () => {
    // Release a placement outside the view, so nothing is added; a gizmo drag just ends.
    if (mode === 'placement') await page.mouse.move(5, 500)
    await page.mouse.up()
  }
}

{
  const { page, context } = await open()
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
  })
  console.log(`${ENGINE} ${browser.version()}; WebGL: ${renderer}; ${FILE ? `file ${FILE}` : `${RECORDS.length} bodies`}`)
  await context.close()
}

for (const mode of /** @type {const} */ (['gizmo', 'placement'])) {
  /** @type {Record<string, { deltas: number[], task: number[], script: number[], long: number[], tints: number }>} */
  const pooled = {}
  for (const on of [false, true]) pooled[on ? 'on' : 'off'] = { deltas: [], task: [], script: [], long: [], tints: 0 }
  for (let run = 0; run < RUNS; run += 1) {
    for (const on of [false, true]) {
      const { page, context, stores } = await open()
      await stores.evaluate(
        (api, { on, mode, name }) => {
          api.watch.setOn(on)
          if (mode === 'gizmo') api.selection.select(api.documentStore.raw.bodies().find((b) => b.name === name).id)
        },
        { on, mode, name: DRAG },
      )
      await page.waitForTimeout(500)
      const stop = await record(page)
      const release = await drag(page, mode)
      const result = await stop()
      await release()
      const into = pooled[on ? 'on' : 'off']
      into.deltas.push(...result.deltas)
      into.long.push(...result.long)
      into.tints += result.tints
      if (result.task !== null) {
        into.task.push(result.task)
        into.script.push(/** @type {number} */ (result.script))
      }
      await context.close()
    }
  }
  for (const [label, data] of Object.entries(pooled)) {
    const mean = (/** @type {number[]} */ list) => (list.length ? f(list.reduce((a, b) => a + b, 0) / list.length) : 'n/a')
    console.log(
      `${mode} ${label.padEnd(3)} frames ${line(stats(data.deltas))} | main task ${mean(data.task)} ms/frame, script ${mean(data.script)} | long tasks ${data.long.length}${data.long.length ? ` (worst ${f(Math.max(...data.long))})` : ''} | tint changes ${data.tints}`,
    )
  }
}
await browser.close()
