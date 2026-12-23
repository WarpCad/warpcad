// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Prints the validation corpus (`TODO/FIND-testing-075`) as a table of each analysis result
 * against its reference: expected, actual, absolute and relative error, the case's tolerance,
 * and pass or fail. Modules not built yet are listed with the reason they are skipped. It is the
 * record behind `src/core/analysis/validation.spec.js`, which judges the same cases.
 *
 * Usage: node bench/analysis-validation.mjs
 *   Exits 1 when any case fails, so it can stand in for the spec from a shell.
 *
 * Plain Node, no browser, no dependency.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { VALIDATION_MODULES, corpusProblems, runCase } from '../src/core/analysis/validation.js'

const ANALYSIS = fileURLToPath(new URL('../src/core/analysis/', import.meta.url))
const FIXTURES = join(ANALYSIS, '__fixtures__', 'validation')

/** @param {string} entry */
const load = (entry) => import(pathToFileURL(join(ANALYSIS, entry)).href)

/** @param {number | null} value */
const num = (value) => (value === null ? '—' : Number(value.toPrecision(7)).toString())

/** @param {number | null} value */
const pct = (value) => (value === null ? '—' : `${(value * 100).toFixed(4)} %`)

/** @param {import('../src/core/analysis/validation.js').ValidationCase} c */
function toleranceText(c) {
  if (c.expected === 'refusal') return `refusal /${c.reasonMatches}/`
  if (c.tolerance?.relative !== undefined) return `${c.tolerance.relative * 100} %`
  return `± ${c.tolerance?.absolute}`
}

const cases = readdirSync(FIXTURES)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .flatMap((file) => JSON.parse(readFileSync(join(FIXTURES, file), 'utf8')).cases ?? [])

const built = new Set(VALIDATION_MODULES.filter((m) => existsSync(join(ANALYSIS, m.entry))).map((m) => m.id))
const beam = await load('formulas/beam.js')
const sections = { rectangle: beam.rectangularSection, circle: beam.circularSection }

const rows = []
let failed = 0
for (const m of VALIDATION_MODULES) {
  if (!built.has(m.id)) continue
  const exports = await load(m.entry)
  for (const c of cases.filter((x) => x.module === m.id)) {
    const o = await runCase(c, exports, { sections })
    if (!o.pass) failed += 1
    const expected = c.expected === 'refusal' ? 'refusal' : num(c.expected)
    const actual = o.refused ? 'refused' : num(o.actual)
    rows.push([c.id, `${m.id}.${c.function}`, c.output, expected, actual, num(o.error), pct(o.relativeError), toleranceText(c), o.pass ? 'pass' : `FAIL${o.reason ? `: ${o.reason}` : ''}`])
  }
}

const header = ['case', 'function', 'output', 'expected', 'actual', 'error', 'rel. error', 'tolerance', 'result']
console.log(`# Analysis validation corpus, ${new Date().toISOString().slice(0, 10)}, Node ${process.version}\n`)
console.log(`| ${header.join(' | ')} |`)
console.log(`|${header.map(() => '---').join('|')}|`)
for (const row of rows) console.log(`| ${row.join(' | ')} |`)

const skipped = VALIDATION_MODULES.filter((m) => !built.has(m.id))
if (skipped.length) {
  console.log('\nSkipped, not built yet:\n')
  for (const m of skipped) console.log(`- ${m.id} (${m.task}, phase ${m.phase}): ${m.notBuilt}`)
}

const problems = corpusProblems(cases, built)
if (problems.length) {
  console.log('\nCorpus problems:\n')
  for (const p of problems) console.log(`- ${p}`)
}

console.log(`\n${rows.length - failed} of ${rows.length} cases pass; ${skipped.length} modules skipped.`)
if (failed || problems.length) process.exit(1)
