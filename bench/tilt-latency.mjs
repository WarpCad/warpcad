// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Latency of the Tilt test's kernel calls (`TODO/FIND-perf-009`), in the browser with the real
 * kernel worker: what a person waits for between tapping an edge and the first answer, between the
 * slider thumb stopping and its quick answer, and for the sweep that draws the tick marks.
 *
 * Per edge and body set:
 * - **prepare**: `prepareTilt`'s round trip (the worker clips the moving body once).
 * - **quick, idle**: `checkTiltAngle` quick round trips at angles across the range, nothing else
 *   running (the slider after the sweep has finished).
 * - **exact, idle**: `checkTiltAngle` exact round trips (the thumb let go).
 * - **sweep**: `sweepTilt`'s wall time and sample count.
 * - **quick, during sweep**: quick round trips asked every 50 ms while the sweep runs (the slider
 *   while the tick marks are still being worked out).
 *
 * The moving body tilts about its longest straight edges along its bottom, each run the way the
 * Tilt test runs it (`liftingEdge`), so a positive angle lifts the body off the edge. "Few" checks
 * against the named fixed bodies only; "all" against every body the project shows.
 *
 * Usage (a server must already be running):
 *   VITE_E2E_HOOKS=1 npx vite build --outDir dist-e2e
 *   npx vite preview --outDir dist-e2e --port 4173 --strictPort &
 *   node bench/tilt-latency.mjs --url http://localhost:4173 [--file project.warpcad]
 *     [--moving <body name>] [--fixed <body name>[,<body name>…]] [--edges 2] [--runs 3] [--list]
 *     [--include-hidden]
 *
 * Without `--file` it opens `e2e/fixtures/tilt-pi-case.ndjson` (a Pi case and a Pi 5).
 *
 * @module bench/tilt-latency
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
/** @param {string} flag @param {string} [fallback] */
const option = (flag, fallback) => {
  const index = args.indexOf(flag)
  return index === -1 ? fallback : args[index + 1]
}
const URL_BASE = option('--url', 'http://localhost:4173')
const FILE = option('--file', join(process.cwd(), 'e2e', 'fixtures', 'tilt-pi-case.ndjson'))
const MOVING = option('--moving')
const FIXED = option('--fixed')
const EDGES = Number(option('--edges', '2'))
const RUNS = Number(option('--runs', '3'))
const LIST = args.includes('--list')
const INCLUDE_HIDDEN = args.includes('--include-hidden')

/** @param {number[]} samples */
function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  const at = (/** @type {number} */ q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]
  return { n: sorted.length, p50: at(0.5), p95: at(0.95), worst: sorted[sorted.length - 1] }
}
const f = (/** @type {number} */ v) => (v === undefined ? '-' : v.toFixed(1))
const line = (/** @type {number[]} */ samples) => {
  if (samples.length === 0) return 'n=0'
  const s = stats(samples)
  return `n=${s.n} p50=${f(s.p50)} p95=${f(s.p95)} worst=${f(s.worst)}`
}

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })

/** Open the project, with the core modules to hand. */
async function open() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.addInitScript(() => Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true }))
  await page.goto(URL_BASE)
  await page.waitForSelector('[data-testid="viewport"][data-webgl="ready"]')
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  await (await chooserEvent).setFiles({ name: FILE.endsWith('.ndjson') ? 'bench.ndjson' : 'bench.warpcad', mimeType: 'text/plain', buffer: readFileSync(FILE) })
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="viewport"]')?.getAttribute('data-body-count')) > 1, undefined, { timeout: 60_000 })
  await page.waitForTimeout(2000)
  await page.evaluate(async () => {
    const load = (/** @type {string} */ path) => /** @type {any} */ (window).__e2eImport(path)
    Object.assign(window, {
      __tilt: {
        documentStore: (await load('/src/stores/document.js')).useDocumentStore(),
        tilt: await load('/src/core/tilt.js'),
        edges: await load('/src/core/hinge/edges.js'),
        readout: await load('/src/core/tiltReadout.js'),
        group: await load('/src/core/kernel/group.js'),
      },
    })
  })
  return { context, page }
}

const { context, page } = await open()
console.log(`chromium ${browser.version()}; ${FILE.includes('/e2e/fixtures/') ? FILE.slice(FILE.indexOf('e2e/')) : 'a local project (path withheld)'}`)

const bodies = await page.evaluate(() => {
  const api = /** @type {any} */ (window).__tilt
  return api.documentStore.raw.bodies().map((/** @type {any} */ body) => {
    const [min, max] = api.group.boundsOf(body.geometry)
    const parts = api.group.isGroup(body.geometry) ? body.geometry.names.length : 1
    return { id: body.id, name: body.name, hidden: body.viewHidden === true, parts, size: [0, 1, 2].map((i) => Math.round(max[i] - min[i])) }
  })
})
if (LIST) {
  for (const body of bodies) console.log(`${body.hidden ? 'hidden ' : 'shown  '} ${body.name} (${body.parts} parts, ${body.size.join('×')} mm)`)
  await context.close()
  await browser.close()
  process.exit(0)
}

const moving = MOVING ? bodies.find((body) => body.name === MOVING) : bodies.find((body) => /case/i.test(body.name))
if (!moving) throw new Error(`no moving body ${MOVING ?? '(a "case")'}`)
const fixedNames = FIXED ? FIXED.split(',') : null
const shown = bodies.filter((body) => !body.hidden && body.id !== moving.id)
const sets = fixedNames
  ? [
      { label: 'few', ids: bodies.filter((body) => fixedNames.includes(body.name)).map((body) => body.id) },
      { label: 'all', ids: shown.map((body) => body.id) },
    ]
  : [{ label: 'all', ids: shown.map((body) => body.id) }]

/** The moving body's longest straight edges along its bottom, run so a positive angle lifts. */
const edges = await page.evaluate(
  ({ id, count }) => {
    const api = /** @type {any} */ (window).__tilt
    const body = api.documentStore.raw.bodies().find((/** @type {any} */ b) => b.id === id)
    const [min, max] = api.group.boundsOf(body.geometry)
    const centre = [0, 1, 2].map((i) => (min[i] + max[i]) / 2)
    const all = api.edges.featureEdgesOf(api.edges.bodyPolygonsOf(body.geometry))
    const bottom = all
      .filter((/** @type {any} */ e) => e.startMm[2] - min[2] < 0.5 && e.endMm[2] - min[2] < 0.5)
      .map((/** @type {any} */ e) => ({ e, length: Math.hypot(e.endMm[0] - e.startMm[0], e.endMm[1] - e.startMm[1]) }))
      .sort((/** @type {any} */ p, /** @type {any} */ q) => q.length - p.length)
    return { count: all.length, picked: bottom.slice(0, count).map(({ e, length }) => ({ edge: api.readout.liftingEdge(e, centre), length })) }
  },
  { id: moving.id, count: EDGES },
)
console.log(`moving: ${moving.name} (${moving.parts} parts, ${edges.count} feature edges); include hidden parts: ${INCLUDE_HIDDEN}`)

for (const set of sets) {
  const names = bodies.filter((body) => set.ids.includes(body.id)).map((body) => body.name)
  console.log(`\n## ${set.label}: ${names.length} fixed bodies shown (${names.join(', ')})`)
  for (const [e, { edge, length }] of edges.picked.entries()) {
    const pooled = { prepare: /** @type {number[]} */ ([]), quick: /** @type {number[]} */ ([]), first: /** @type {number[]} */ ([]), exact: /** @type {number[]} */ ([]), sweep: /** @type {number[]} */ ([]), during: /** @type {number[]} */ ([]) }
    let summary = ''
    for (let run = 0; run < RUNS; run += 1) {
      const result = await page.evaluate(
        async ({ movingId, ids, edge, includeHidden }) => {
          const api = /** @type {any} */ (window).__tilt
          const raw = api.documentStore.raw
          const keep = new Set([movingId, ...ids])
          // Only the chosen bodies on screen, as if the rest were hidden.
          const document = { bodies: () => raw.bodies().filter((/** @type {any} */ b) => keep.has(b.id)) }
          const t = () => performance.now()
          let start = t()
          const prep = await api.tilt.prepareTilt(document, movingId, edge, { includeHidden })
          const prepare = t() - start
          const [from, to] = prep.rangeDeg
          const angles = Array.from({ length: 19 }, (_, i) => from + ((to - from) * i) / 18)
          start = t()
          await api.tilt.checkTiltAngle(prep, 0)
          const first = t() - start
          const quick = []
          for (const angle of angles) {
            start = t()
            await api.tilt.checkTiltAngle(prep, angle)
            quick.push(t() - start)
          }
          const exact = []
          for (const angle of [0, to / 4, to / 2, to]) {
            start = t()
            await api.tilt.checkTiltAngle(prep, angle, { mode: 'exact' })
            exact.push(t() - start)
          }
          // The slider moves while the sweep runs: one quick check at a time, 50 ms apart.
          const during = []
          let running = true
          const slider = (async () => {
            let i = 0
            while (running) {
              const at = angles[i++ % angles.length]
              start = t()
              await api.tilt.checkTiltAngle(prep, at)
              if (running) during.push(t() - start)
              await new Promise((resolve) => setTimeout(resolve, 50))
            }
          })()
          const sweepStart = t()
          const sweep = await api.tilt.sweepTilt(prep)
          const sweepMs = t() - sweepStart
          running = false
          await slider
          api.tilt.releaseTilt(prep)
          const hitParts = sweep.parts.map((/** @type {any} */ p) => `${p.name}${p.part ? `/${p.part}` : ''} ${p.intervals.map((/** @type {any} */ i) => `${i.fromDeg.toFixed(2)}..${i.toDeg.toFixed(2)}`).join(' ')}`)
          return {
            prepare,
            first,
            quick,
            exact,
            sweepMs,
            during,
            summary: `checked ${prep.checked.length} bodies, ${prep.parts.length} parts, reach ${prep.reachMm.toFixed(1)} mm, step ${prep.stepDeg.toFixed(3)}°, ${sweep.samples} samples; seated ${prep.seated.length}; hits: ${hitParts.join('; ') || 'none'}`,
          }
        },
        { movingId: moving.id, ids: set.ids, edge, includeHidden: INCLUDE_HIDDEN },
      )
      pooled.prepare.push(result.prepare)
      pooled.first.push(result.first)
      pooled.quick.push(...result.quick)
      pooled.exact.push(...result.exact)
      pooled.sweep.push(result.sweepMs)
      pooled.during.push(...result.during)
      summary = result.summary
    }
    const ends = `(${edge.fromMm.map((v) => v.toFixed(1)).join(', ')}) → (${edge.toMm.map((v) => v.toFixed(1)).join(', ')})`
    console.log(`\n### edge ${e + 1}: ${length.toFixed(1)} mm, ${ends}`)
    console.log(`  ${summary}`)
    console.log(`  prepare (ms)             ${line(pooled.prepare)}`)
    console.log(`  first quick at 0° (ms)   ${line(pooled.first)}`)
    console.log(`  quick, idle (ms)         ${line(pooled.quick)}`)
    console.log(`  exact, idle (ms)         ${line(pooled.exact)}`)
    console.log(`  quick, during sweep (ms) ${line(pooled.during)}`)
    console.log(`  sweep (s)                ${line(pooled.sweep.map((ms) => ms / 1000))}`)
  }
}

await context.close()
await browser.close()
