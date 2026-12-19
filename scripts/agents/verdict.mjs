// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Whether a test result may land: it may when it adds no new failure. A failure is not new if `main`
// already has it (`state/known-failures.json` under `.agents`), or if it passed when run again alone.
// Only a full run that started during this landing turn counts, on the code being landed.

import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { fingerprintOfCommit, readRuns, REPORT_SUITES, RUNS_FILE, SUITE_COMMANDS } from '../todo-progress-lib.mjs'
import { LaneError } from './claims.mjs'
import { writeState } from './state.mjs'

/**
 * @typedef {import('../todo-progress-lib.mjs').Runs} Runs
 * @typedef {import('../todo-progress-lib.mjs').RunRecord} RunRecord
 * @typedef {'unit'|'e2e'|'e2e-dev'} Suite
 * @typedef {Record<Suite, string[]>} Known failure names per suite
 */

/** The failures `main` already has, per suite, under `.agents`. */
export const KNOWN = 'state/known-failures.json'
const COMMANDS = { ...SUITE_COMMANDS, ...REPORT_SUITES }
export const SUITES = /** @type {Suite[]} */ (Object.keys(COMMANDS))

/**
 * @param {RunRecord|undefined} r
 * @param {string} fp fingerprint the run must have been on
 * @returns {string|null} why the stored run says nothing about that code, or null
 */
function unusable(r, fp) {
  if (!r) return 'no result stored'
  if (r.moved) return 'the tree changed while it was running'
  if (r.scope !== 'full') return 'the stored run was partial (a filter was passed)'
  if (r.fingerprint !== fp) return 'it ran on different code'
  if (r.failed > r.failures.length) return 'it counts failures it does not name'
  return null
}

/**
 * @param {RunRecord|undefined} r
 * @param {string} fp
 * @param {string} since when the landing turn was taken
 * @returns {string|null}
 */
function unusableInTurn(r, fp, since) {
  const why = unusable(r, fp)
  if (why) return why
  // The fingerprint covers only src/: only a run begun after the rebase tested the rebased e2e/ and docs/.
  if (!(Date.parse(r.startedAt) >= Date.parse(since))) return 'it did not start during this landing turn'
  return null
}

/**
 * May these stored runs land? Every suite in `only` (by default all three) needs a usable run.
 * @param {{ runs: Runs, fingerprint: string, since: string, known: Known, passedAlone: string[], only?: Suite[] }} opts
 *   `passedAlone` holds the test ids of the pair's own re-run; the caller passes none from an older one
 * @returns {{ ok: boolean, why: string[], newFailures: string[], flakes: string[], known: string[], fixed: string[] }}
 *   `why` says which runs do not count; `fixed` names known failures that ran and passed
 */
export function judge({ runs, fingerprint, since, known, passedAlone, only = SUITES }) {
  const why = []
  const found = { newFailures: [], flakes: [], known: [], fixed: [] }
  const alone = new Set(passedAlone)
  for (const suite of only) {
    const r = runs[suite]
    const reason = unusableInTurn(r, fingerprint, since)
    if (reason) {
      why.push(`${suite}: ${reason}. Run: ${COMMANDS[suite]}`)
      continue
    }
    const listed = new Set(known[suite] ?? [])
    r.failures.forEach((name, i) => {
      if (listed.has(name)) found.known.push(name)
      else if (suite === 'e2e' && alone.has(r.failureIds?.[i])) found.flakes.push(name)
      else found.newFailures.push(name)
    })
    const failed = new Set(r.failures)
    // A full unit run runs everything; an e2e run only its own projects, the last part of a name.
    const ran = (name) => suite === 'unit' || !!r.projects?.includes(name.split(' > ').at(-1))
    found.fixed.push(...[...listed].filter((name) => !failed.has(name) && ran(name)))
  }
  return { ok: why.length === 0 && found.newFailures.length === 0, why, ...found }
}

/**
 * Record the failures of the app's stored runs as those `main` already has. They must have run on the
 * code committed on `main`. Without a usable dev-only run its list is left empty. Needs the state lock.
 * @param {{ workspace: import('./workspace.mjs').Workspace }} opts
 * @returns {{ known: Known, notes: string[] }}
 */
export function baseline({ workspace: { agentsDir, root } }) {
  const app = join(root, 'warpcad')
  const git = (args, input) => execFileSync('git', args, { cwd: app, input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] }).toString('utf8')
  const fp = fingerprintOfCommit('refs/heads/main', { git })
  const runs = readRuns(join(app, RUNS_FILE))
  const notes = []
  const known = /** @type {Known} */ ({})
  for (const suite of SUITES) {
    const why = unusable(runs[suite], fp)
    if (why && suite in SUITE_COMMANDS) throw new LaneError(`${suite}: ${why}. Run on main: ${COMMANDS[suite]}`)
    if (why) notes.push(`${suite}: ${why}, so no failures are recorded for it. Run on main: ${COMMANDS[suite]}`)
    known[suite] = why ? [] : [...new Set(runs[suite].failures)]
  }
  writeState(agentsDir, KNOWN, known)
  return { known, notes }
}
