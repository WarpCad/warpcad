// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether Lighten cuts the same pockets in every browser engine (`TODO/FIND-core-169`): the pocket search
 * (`topopt/asPockets.js`), bundled and run in Chromium, Firefox and WebKit and in Node, on one and the same problem, mesh
 * included. A difference is therefore the search's own. In the app the mesh stage runs in the browser too.
 *
 * `same` is judged on the exact outline points, not on rounded figures.
 * Fixed before any engine was run (2026-12-25): a change made to bring the engines together is kept only when every part of
 * `choose` comes out the same in all four, and the pocket stage is not over 25 % slower. It is not expected to settle
 * the layout, only to give every engine the same one, so `bench/lighten-spread.mjs`'s figures are reported beside it and
 * do not decide it.
 *
 * Usage: node bench/lighten-engines.mjs [--parts long-z,…|choose|held|all] [--engines node,chromium,firefox,webkit]
 *   [--root <a checkout>] [--cache <dir>] [--jobs 4] [--json <file>]
 *   The parts and the cache are `bench/lighten-spread.mjs`'s.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { deserialize, serialize } from 'node:v8'

import * as playwright from '@playwright/test'
import { build } from 'vite'

import { SETS, pocketProblemOf, rowOf } from './lighten-spread.mjs'

const ENTRY = '\0lighten-engines'
const TYPED = '__typed'

/** Typed arrays as JSON, every double kept exactly. @param {any} value */
const packed = (value) => JSON.stringify(value, (_, v) => (ArrayBuffer.isView(v) ? { [TYPED]: v.constructor.name, values: Array.from(/** @type {any} */ (v)) } : v))

/** @param {string} root */
async function bundleOf(root) {
  const made = /** @type {any} */ (
    await build({
      root,
      configFile: false,
      logLevel: 'error',
      plugins: [
        {
          name: 'entry',
          resolveId: (id) => (id === ENTRY ? id : null),
          load: (id) =>
            id !== ENTRY
              ? null
              : `import { lightenAsPockets } from ${JSON.stringify(join(root, 'src/core/analysis/topopt/asPockets.js'))}
                 globalThis.search = async (text) => {
                   const problem = JSON.parse(text, (_, v) => (v !== null && typeof v === 'object' && v.${TYPED} !== undefined ? new globalThis[v.${TYPED}](v.values) : v))
                   const start = performance.now()
                   const { geometry, preview, ...answer } = await lightenAsPockets(problem)
                   return { answer, seconds: (performance.now() - start) / 1000 }
                 }`,
        },
      ],
      build: { write: false, minify: false, target: 'es2022', rollupOptions: { input: ENTRY, output: { format: 'iife' } } },
    })
  )
  return /** @type {string} */ ((Array.isArray(made) ? made[0] : made).output[0].code)
}

/** @param {string} flag @param {string} fallback */
function flagOf(flag, fallback) {
  const at = process.argv.indexOf(`--${flag}`)
  return at < 0 ? fallback : process.argv[at + 1]
}

const here = resolve(fileURLToPath(import.meta.url), '../..')
const root = resolve(flagOf('root', here))
const cache = flagOf('cache', join(tmpdir(), 'lighten-spread'))
mkdirSync(cache, { recursive: true })
const asked = flagOf('parts', 'long-z')
const names = asked === 'all' ? Object.values(SETS).flat() : (SETS[/** @type {keyof typeof SETS} */ (asked)] ?? asked.split(','))
const engines = flagOf('engines', 'node,chromium,firefox,webkit').split(',')
const code = await bundleOf(root)
/** @type {Record<string, any>} */
const browsers = {}
for (const engine of engines) if (engine !== 'node') browsers[engine] = await /** @type {any} */ (playwright)[engine].launch()

/** @type {Record<string, Record<string, any>>} */
const rows = {}
const tasks = []
for (const name of names) {
  const file = join(cache, `${name}.bin`)
  if (!existsSync(file)) writeFileSync(file, serialize(await pocketProblemOf(name, here)))
  const problem = deserialize(readFileSync(file))
  rows[name] = {}
  for (const engine of engines) {
    tasks.push(async () => {
      if (engine === 'node') {
        const { lightenAsPockets } = await import(pathToFileURL(join(root, 'src/core/analysis/topopt/asPockets.js')).href)
        const start = performance.now()
        rows[name][engine] = rowOf(await lightenAsPockets(problem), (performance.now() - start) / 1000)
      } else {
        const page = await browsers[engine].newPage()
        await page.addScriptTag({ content: code })
        const { answer, seconds } = await page.evaluate((/** @type {string} */ text) => /** @type {any} */ (globalThis).search(text), packed(problem))
        await page.close()
        rows[name][engine] = rowOf(answer, seconds)
      }
      const { lands, pockets, code: refusal, over, outline, seconds } = rows[name][engine]
      console.error(`${name} ${engine}: ${lands ? `${pockets} pockets` : refusal} ${over?.toFixed(3) ?? ''} ${outline ?? ''} (${seconds.toFixed(0)} s)`)
    })
  }
}
let next = 0
await Promise.all(Array.from({ length: Number(flagOf('jobs', '4')) }, async () => { while (next < tasks.length) await tasks[next++]() }))
for (const browser of Object.values(browsers)) await browser.close()

const json = flagOf('json', '')
if (json !== '') writeFileSync(json, JSON.stringify({ root, rows }, null, 1))
console.log(`| part | ${engines.join(' | ')} | same |\n|---|${engines.map(() => '---|').join('')}---|`)
for (const name of names) {
  const of = engines.map((engine) => rows[name][engine])
  const same = new Set(of.map(({ outline, tried, reason }) => outline ?? `${tried} ${reason}`)).size === 1
  console.log(`| ${name} | ${of.map(({ lands, over, pockets, code: refusal }) => (over === null ? refusal : `${over.toFixed(2)} % ${lands ? `(${pockets})` : 'mesh'}`)).join(' | ')} | ${same ? 'yes' : 'no'} |`)
}
