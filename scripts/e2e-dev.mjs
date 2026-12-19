// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The standing dev-only run (TODO/testing-065). Some specs can only run on the dev host
// (`E2E_DEV=1`: the scripted AI provider, the live bridge) and skip themselves on the production
// preview that the default run, the rotation and the pre-push gate use. This runs just those
// specs, on the pair the last clean rotation run covered, against the dev server.
//
//   npm run test:e2e:dev          run the dev-only specs on the current pair
//   node scripts/e2e-dev.mjs --list   print the specs it would run
//
// The list is derived from the specs: any `*.e2e.js` with a `test.skip(` on the preview build is
// on it, so a new skip joins it without anyone editing a list. The result is stored as the
// `e2e-dev` entry in `.todo-progress/_runs.json`; `stamp check` and the pre-push hook REPORT it
// and never block on it (the smaller option; Q212 in TODO/OWNER.md asks whether it should).

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { planWorkers } from './e2e-load.mjs'
import { allProjects, pairFor, readIndex, STATE_FILE } from './e2e-rotate.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const E2E_DIR = join(ROOT, 'e2e')

/**
 * Does this source have a `test.skip(` that fires on the production preview build? Preview-only
 * skips (`E2E_PREVIEW !== '1'`, `!PREVIEW`) are the other half and do not count.
 * @param {string} source
 * @returns {boolean}
 */
export function skipsOnPreview(source) {
  return source.split('\n').some((line) => {
    const at = line.indexOf('.skip(')
    if (at < 0) return false
    const cond = line.slice(at + 6).split(/,\s*['"`]/)[0]
    if (/E2E_PREVIEW['"\]]*\s*!==?/.test(cond) || /!\s*PREVIEW\b/.test(cond)) return false
    return /E2E_PREVIEW['"\]]*\s*===?\s*'1'/.test(cond) || /^\s*PREVIEW\b/.test(cond)
  })
}

/**
 * The app-level specs that skip themselves on the preview build, as file names under `dir`.
 * @param {string} [dir]
 * @returns {string[]} sorted
 */
export function devOnlySpecs(dir = E2E_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.e2e.js') && !f.endsWith('.story.e2e.js'))
    .filter((f) => skipsOnPreview(readFileSync(join(dir, f), 'utf8')))
    .sort()
}

/**
 * Guard: specs that look dev-only by a second, independent sign (a skip whose message names
 * `E2E_DEV=1`, in a file that reads `E2E_PREVIEW`) but that `devOnlySpecs` did not list. Empty when
 * the list is complete; the unit spec fails when it is not.
 * @param {string} [dir]
 * @returns {string[]}
 */
export function unlistedDevHints(dir = E2E_DIR) {
  const listed = new Set(devOnlySpecs(dir))
  return readdirSync(dir)
    .filter((f) => f.endsWith('.e2e.js') && !f.endsWith('.story.e2e.js') && !listed.has(f))
    .filter((f) => {
      const src = readFileSync(join(dir, f), 'utf8')
      return src.includes('E2E_PREVIEW') && src.split('\n').some((l) => l.includes('.skip(') && l.includes('E2E_DEV=1'))
    })
}

/**
 * The pair the last clean rotation run covered, or the next one when none ran yet.
 * @returns {string[]}
 */
export function currentPair() {
  try {
    const last = JSON.parse(readFileSync(STATE_FILE, 'utf8')).lastPair
    if (Array.isArray(last) && last.length === 2) return last
  } catch {
    // no rotation state yet
  }
  return pairFor(readIndex(), allProjects())
}

function main(args) {
  const specs = devOnlySpecs().map((f) => `e2e/${f}`)
  if (args.includes('--list')) {
    console.log(specs.join('\n'))
    return 0
  }
  const pair = currentPair()
  const load = planWorkers({ args, env: process.env, log: console.log })
  console.log(load.line)
  console.log(`e2e dev-only run: ${specs.length} specs on ${pair.join(' + ')}`)
  const bin = join(ROOT, 'node_modules', '.bin', 'playwright')
  const result = spawnSync(existsSync(bin) ? bin : 'npx', [...(existsSync(bin) ? [] : ['playwright']), 'test', ...pair.map((p) => `--project=${p}`), ...specs, ...args], {
    stdio: 'inherit',
    cwd: ROOT,
    env: { ...process.env, ...load.env, E2E_DEV: '1', WARPCAD_E2E_SUITE: 'e2e-dev', WARPCAD_E2E_PAIR: pair.join(','), WARPCAD_E2E_SPECS: specs.join(',') },
  })
  return result.status ?? 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)))
