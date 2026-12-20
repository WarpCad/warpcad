// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Rotating e2e pair. The 3 engines x 3 viewports matrix is nine projects; running all of them on
// every run is too slow to iterate on. Instead each run executes ALL specs on just TWO projects,
// and the pair changes from run to run, so the whole matrix is covered over a few runs.
//
//   npm run test:e2e:headless              next pair in the rotation (+ guards)
//   npm run test:e2e:headless -- e2e/x.e2e.js   same pair, only that spec
//   npm run test:e2e:headless -- --project=webkit-phone   explicit project: no rotation, run as typed
//   npm run test:e2e:full                  the whole 9-way matrix, no rotation (`--full`): scaled to the
//                                          machine like a pair run, with no re-run
//   node scripts/e2e-rotate.mjs --peek     print the next pair, change nothing
//
// A clean run of a pair counts as a green run (the reporter stores it as `full`, see
// `scripts/test-progress/playwright.mjs`). The rotation moves on only after a clean run, so a
// red pair is re-run on the same two projects until the fix is proven there; then the next run
// moves to a new pair. State lives in `.todo-progress/_e2e-rotation.json` (gitignored). The
// leading `_` is required: the todo-progress mod reads every other file in that directory as a
// step record, and `prune()` keeps `_` files so the rotation survives a day untouched.
//
// In an agents workspace (`scripts/agents/`) every checkout and lane shares one rotation, in
// `.agents/state/e2e-rotation.json`, so lanes do not all repeat one pair. Until that file exists it
// starts from the app main checkout's own index. A checkout that holds the landing turn does not move
// it: `lane.mjs land finish` does, after the landing, whether the pair was clean or had only known
// failures. The local file still names the pair that ran, which `npm run test:e2e:dev` follows.
//
// The run is also scaled to the machine (`scripts/e2e-load.mjs`, TODO/testing-068): the first line it
// prints names the load and the worker count, a busy machine gets fewer workers (never a longer test
// timeout), and a run that fails is followed by ONE re-run of just the failed tests with one worker.
// What passes alone is reported as "passed alone" and the run stays red: the stored result is the first
// run's, so the pre-push gate is as strict as before.
//
// The re-run is a second `playwright test`, which clears `test-results/`, and the agent reporter clears its
// report folder, so both are first copied to `test-results-first-run/` and `test-report-first-run/`
// (TODO/testing-071; a folder inside the report folder would be cleared with it). `_e2e-rerun.json` and the
// console name each passed-alone test's first-run folder, and its trace when the run recorded one.

import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isAlive } from './agents/process.mjs'
import { findWorkspace } from './agents/workspace.mjs'
import { planWorkers, splitRerun } from './e2e-load.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const LAST_RUN = join(ROOT, 'test-results', '.last-run.json')
const RERUN_FILE = join(ROOT, '.todo-progress', '_e2e-rerun.json')
/** Where the reporter writes the ids the re-run saw pass. */
const RERUN_PASSED_FILE = join(ROOT, '.todo-progress', '_e2e-rerun-passed.json')
/** Where the reporter notes which files each failed test of the first run left. */
const FAILED_FILE = join(ROOT, '.todo-progress', '_e2e-failed.json')
const RESULTS_DIR = join(ROOT, 'test-results')
/** The agent reporter's folder (`playwright.config.js`). */
const REPORT_DIR = join(ROOT, 'test-report-for-coding-agents')
const FIRST_RESULTS = 'test-results-first-run'
const FIRST_REPORT = 'test-report-first-run'
/** A re-run is for load flakes; more failures than this is a real break and is left alone. */
const MAX_RERUN = 100
export const STATE_FILE = join(ROOT, '.todo-progress', '_e2e-rotation.json')

const ENGINES = ['chromium', 'webkit', 'firefox']
const VIEWPORTS = ['phone', 'tablet', 'laptop']

/**
 * Every engine-viewport project, in rotation order. Firefox sorts last so that
 * leaving it out (below) trims the tail instead of reshuffling the pairs.
 * @param {{ skipFirefox?: boolean }} [opts]
 * @returns {string[]}
 */
export function allProjects({ skipFirefox = false } = {}) {
  return ENGINES.filter((e) => !(skipFirefox && e === 'firefox')).flatMap((e) => VIEWPORTS.map((v) => `${e}-${v}`))
}

/**
 * The pair for run number `index`. A project is paired with the one four places along the list,
 * which is a different viewport and (nine projects) a different engine, so each run crosses both
 * axes. Over `n` runs every project appears in exactly two pairs.
 * @param {number} index run counter, any non-negative integer
 * @param {string[]} [projects]
 * @returns {[string, string]}
 */
export function pairFor(index, projects = allProjects()) {
  const n = projects.length
  const k = ((index % n) + n) % n
  return [projects[k], projects[(k + 4) % n]]
}

/**
 * The Storybook project of each engine in a pair, so a story spec runs on the engines the pair covers.
 * @param {string[]} pair
 * @returns {string[]}
 */
export function storybookFor(pair) {
  return [...new Set(pair.map((p) => p.split('-')[0]))].map((engine) => `storybook-${engine}`)
}

/** @param {string} [path] @returns {number} */
export function readIndex(path = STATE_FILE) {
  try {
    const n = JSON.parse(readFileSync(path, 'utf8')).next
    return Number.isInteger(n) && n >= 0 ? n : 0
  } catch {
    return 0
  }
}

/** @param {number} next @param {string[]} pair @param {string} [path] */
export function writeIndex(next, pair, path = STATE_FILE) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.${process.pid}.tmp`, JSON.stringify({ next, lastPair: pair, at: new Date().toISOString() }, null, 2) + '\n')
  renameSync(`${path}.${process.pid}.tmp`, path)
}

/**
 * The rotation a workspace shares.
 * @param {string} agentsDir the `.agents` folder
 * @returns {string}
 */
export const sharedRotation = (agentsDir) => join(agentsDir, 'state', 'e2e-rotation.json')

/**
 * The next run's index: the shared one when it exists, else the one in `fallback`, so a workspace's
 * rotation carries on where the app main checkout's left off instead of starting again.
 * @param {{ shared?: string|null, fallback: string }} paths
 * @returns {number}
 */
export function readRotation({ shared = null, fallback }) {
  return shared && existsSync(shared) ? readIndex(shared) : readIndex(fallback)
}

/**
 * Whether the checkout `ws` describes holds the landing turn, so that the landing moves the rotation on.
 * @param {{ agentsDir: string, lane: string|null, repo: string }} ws
 * @returns {boolean}
 */
export function landingHere(ws) {
  let turn
  try {
    turn = JSON.parse(readFileSync(join(ws.agentsDir, 'locks', 'turn.json'), 'utf8'))
  } catch {
    return false
  }
  return turn?.lane === (ws.lane ?? 'main') && turn.repo === ws.repo && isAlive(turn.owner ?? null)
}

/**
 * Record a finished run. A clean run of the whole suite moves the rotation on, in the shared file too
 * when there is one, unless a landing will. `local` always names the pair that ran.
 * @param {{ index: number, pair: string[], clean: boolean, whole: boolean, local: string, shared?: string|null,
 *   landing?: boolean }} run `whole` is false for a run narrowed to some specs
 * @returns {string|null} a line to print, if any
 */
export function recordRotation({ index, pair, clean, whole, local, shared = null, landing = false }) {
  if (clean && whole && !landing) {
    if (shared) writeIndex(index + 1, pair, shared)
    writeIndex(index + 1, pair, local)
    return null
  }
  // The rotation stays put, but `lastPair` names the pair that just ran, so `npm run test:e2e:dev` follows it.
  writeIndex(index, pair, local)
  if (landing && whole) return `e2e rotation: the pair moves on when this task lands (lane.mjs land finish)`
  if (!clean) return `e2e rotation: red, the next run repeats ${pair.join(' + ')}`
  return null
}

/**
 * Should this command line be left alone? An explicit `--project` means the caller already chose.
 * @param {string[]} args
 * @returns {boolean}
 */
export function hasExplicitProject(args) {
  return args.some((a) => a === '--project' || a.startsWith('--project=') || a === '-p')
}

const VALUE_FLAGS = new Set(['-j', '--workers', '--retries', '--timeout', '--reporter', '-c', '--config', '--output', '--repeat-each', '--max-failures'])

/**
 * Does this command line run fewer tests than the whole suite (a spec path, a title filter, a
 * shard)? Such a run proves less than a pair run, so it does not move the rotation on.
 * @param {string[]} args
 * @returns {boolean}
 */
export function narrowsRun(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (!a.startsWith('-')) return true
    if (VALUE_FLAGS.has(a)) i += 1
    else if (!['--update-snapshots', '-u', '--quiet', '--headed', '--debug', '--trace'].includes(a.split('=')[0]) && !VALUE_FLAGS.has(a.split('=')[0])) return true
  }
  return false
}

/**
 * The test ids Playwright recorded as failed in its last run.
 * @param {string} [path]
 * @returns {string[]}
 */
export function readFailedIds(path = LAST_RUN) {
  try {
    const ids = JSON.parse(readFileSync(path, 'utf8')).failedTests
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

/** @param {string} path @returns {string[]} the ids written there, none when there is no list */
function readPassedIds(path) {
  try {
    const ids = JSON.parse(readFileSync(path, 'utf8'))
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

/**
 * Copy the first run's result and report folders aside, replacing an earlier copy.
 * @param {{ root: string, resultsDir: string, reportDir: string }} dirs
 * @returns {{ report: string|null, results: string|null }} folder names under `root`, null when not kept
 */
function keepFirstRun({ root, resultsDir, reportDir }) {
  const keep = (from, name) => {
    try {
      rmSync(join(root, name), { recursive: true, force: true })
      if (!existsSync(from)) return null
      cpSync(from, join(root, name), { recursive: true })
      return name
    } catch (error) {
      console.log(`e2e re-run: could not keep the first run's ${name} (${error.message})`)
      return null
    }
  }
  return { report: keep(reportDir, FIRST_REPORT), results: keep(resultsDir, FIRST_RESULTS) }
}

/** @param {string} path @returns {Record<string, { name: string, attachments: { name: string, path: string }[] }>} */
function readFailedFiles(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) ?? {}
  } catch {
    return {}
  }
}

/**
 * Where a test's first-run files are now: its folder in the copy, and its trace when one was recorded.
 * @param {string} id
 * @param {{ name?: string, attachments?: { name: string, path: string }[] }} noted what the reporter saw
 * @param {{ resultsDir: string, kept: string|null }} where
 * @returns {{ id: string, name: string, folder: string|null, trace: string|null }} paths are relative to the repository
 */
function firstRunEvidence(id, noted, { resultsDir, kept }) {
  // An attachment outside the result folder (a snapshot's committed baseline) was not copied.
  const inside = (noted.attachments ?? []).map((a) => ({ name: a.name, path: relative(resultsDir, a.path) })).filter((a) => kept && !a.path.startsWith('..'))
  const trace = inside.find((a) => a.name === 'trace')
  return { id, name: noted.name ?? id, folder: inside.length ? join(kept, inside[0].path.split(sep)[0]) : null, trace: trace ? join(kept, trace.path) : null }
}

/**
 * Re-run only the tests that failed, once, with one worker, and say which passed alone. Neither the
 * stored run nor the exit status changes: the first run stays the record (WARPCAD_E2E_RERUN stops the
 * progress reporter storing the re-run over it). A test passed alone only when that reporter saw it pass.
 * The first run's result and report folders are copied aside first, because the re-run clears both.
 * @param {{ cmd: string, pre: string[], flags: string[], env: NodeJS.ProcessEnv, lastRun?: string,
 *   rerunFile?: string, passedFile?: string, failedFile?: string, root?: string, resultsDir?: string,
 *   reportDir?: string, spawn?: typeof spawnSync }} run the paths and `spawn` are for specs
 */
export function rerunFailed({ cmd, pre, flags, env, lastRun = LAST_RUN, rerunFile = RERUN_FILE, passedFile = RERUN_PASSED_FILE, failedFile = FAILED_FILE, root = ROOT, resultsDir = RESULTS_DIR, reportDir = REPORT_DIR, spawn = spawnSync }) {
  const failed = readFailedIds(lastRun)
  if (failed.length === 0 || failed.length > MAX_RERUN) {
    if (failed.length > MAX_RERUN) console.log(`e2e re-run: ${failed.length} failures, too many to be load; not re-run`)
    return
  }
  console.log(`e2e re-run: ${failed.length} failed test(s), once more with one worker (this run stays red)`)
  rmSync(passedFile, { force: true }) // an earlier re-run's list must not speak for this one
  const firstRun = keepFirstRun({ root, resultsDir, reportDir })
  const noted = readFailedFiles(failedFile)
  console.log(`e2e re-run: first run kept in ${[firstRun.report, firstRun.results].filter(Boolean).map((name) => `${name}/`).join(' and ') || 'no folder'}`)
  spawn(cmd, [...pre, 'test', ...flags, '--last-failed', '--workers=1'], { stdio: 'inherit', cwd: ROOT, env: { ...env, WARPCAD_E2E_RERUN: '1', WARPCAD_E2E_RERUN_OUT: passedFile } })
  const { passedAlone, stillFailing } = splitRerun(failed, readPassedIds(passedFile))
  console.log(`e2e re-run: ${passedAlone.length} passed alone (timing under load, not a pass), ${stillFailing.length} did not`)
  const evidence = passedAlone.map((id) => firstRunEvidence(id, noted[id] ?? {}, { resultsDir, kept: firstRun.results }))
  for (const e of evidence) console.log(`  passed alone: ${e.name}\n    first run: ${e.trace ?? e.folder ?? (firstRun.report ? `${firstRun.report}/ (no files of its own)` : 'not kept')}`)
  try {
    mkdirSync(dirname(rerunFile), { recursive: true })
    writeFileSync(rerunFile, JSON.stringify({ at: new Date().toISOString(), passedAlone, stillFailing, firstRun, evidence }, null, 2) + '\n')
  } catch {
    // a note only
  }
}

/**
 * The command that runs Playwright, and the arguments that go before `test`.
 * @returns {{ cmd: string, pre: string[] }}
 */
function playwrightCommand() {
  const bin = join(ROOT, 'node_modules', '.bin', 'playwright')
  return existsSync(bin) ? { cmd: bin, pre: [] } : { cmd: 'npx', pre: ['playwright'] }
}

/**
 * Run the rotating pair, or with `--full` every project: scaled to the machine, with no pair and no rotation.
 * @param {string[]} args
 * @param {{ env?: NodeJS.ProcessEnv, spawn?: typeof spawnSync, plan?: typeof planWorkers, stateFile?: string }} [deps] for specs
 * @returns {number} the exit status
 */
export function main(args, { env: baseEnv = process.env, spawn = spawnSync, plan = planWorkers, stateFile = STATE_FILE } = {}) {
  if (args.includes('--full')) {
    const rest = args.filter((a) => a !== '--full')
    const load = plan({ args: rest, env: baseEnv, log: console.log })
    console.log(load.line)
    const { cmd, pre } = playwrightCommand()
    return spawn(cmd, [...pre, 'test', ...rest], { stdio: 'inherit', cwd: ROOT, env: { ...baseEnv, ...load.env } }).status ?? 1
  }

  const skipFirefox = baseEnv.CLAUDE_CODE_REMOTE === 'true' || baseEnv.E2E_SKIP_FIREFOX === '1'
  const projects = allProjects({ skipFirefox })
  const ws = findWorkspace(ROOT)
  const shared = ws ? sharedRotation(ws.agentsDir) : null
  const index = readRotation({ shared, fallback: ws ? join(ws.root, 'warpcad', '.todo-progress', '_e2e-rotation.json') : stateFile })
  const pair = pairFor(index, projects)

  if (args.includes('--peek')) {
    console.log(pair.join(' '))
    return 0
  }

  const load = plan({ args, env: baseEnv, log: console.log })
  console.log(load.line)
  const explicit = hasExplicitProject(args)
  const flags = explicit ? [] : [...pair, ...storybookFor(pair), 'guards'].map((p) => `--project=${p}`)
  if (!explicit) console.log(`e2e rotation: run ${index + 1}, projects ${pair.join(' + ')} (+ ${storybookFor(pair).join(' + ')} + guards)${skipFirefox ? ', firefox skipped' : ''}`)

  const { cmd, pre } = playwrightCommand()
  rmSync(FAILED_FILE, { force: true }) // the reporter writes this run's
  const env = { ...baseEnv, WARPCAD_E2E_FAILED_OUT: FAILED_FILE, ...load.env, ...(explicit ? {} : { WARPCAD_E2E_PAIR: pair.join(',') }) }
  const result = spawn(cmd, [...pre, 'test', ...flags, ...args], { stdio: 'inherit', cwd: ROOT, env })
  const status = result.status ?? 1
  if (status !== 0 && !args.includes('--last-failed') && !args.includes('--list')) rerunFailed({ cmd, pre, flags: [...flags, ...args.filter((a) => a !== '-u' && a !== '--update-snapshots')], env, spawn })
  if (!explicit) {
    const line = recordRotation({ index, pair, clean: status === 0, whole: !narrowsRun(args), local: stateFile, shared, landing: !!ws && landingHere(ws) })
    if (line) console.log(line)
  }
  return status
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)))
