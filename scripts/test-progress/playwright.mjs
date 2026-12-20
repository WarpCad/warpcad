// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Playwright reporter: one tick per finished *test* (a retried test counts once, when its
// last attempt ends). The total comes from the suite Playwright hands `onBegin`, so it
// already reflects `--project`, `--grep` and sharding. See `write.mjs` for the format.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createProgress } from './write.mjs'
import { createRunRecorder } from './record.mjs'

export default class TestProgressReporter {
  #progress
  #runs
  #full = false
  #passed = 0
  #failed = 0
  #skipped = 0
  #failures = []
  #failureIds = []
  #projects = []
  #total = 0
  #finished = new Set()
  #passedIds = []
  #failedFiles = {}
  #stopsEarly = false
  #outsideError = false

  /** @param {{ progress?: ReturnType<typeof createProgress>, runs?: ReturnType<typeof createRunRecorder> }} [options] specs inject these */
  constructor({ progress, runs } = {}) {
    this.#progress = progress ?? createProgress('playwright', 'tests')
    // `npm run test:e2e:dev` (scripts/e2e-dev.mjs) stores its own entry, reported and never blocking.
    this.#runs = runs ?? createRunRecorder(process.env.WARPCAD_E2E_SUITE === 'e2e-dev' ? 'e2e-dev' : 'e2e')
  }

  onBegin(config, suite) {
    this.#progress.start(suite.allTests().length)
    this.#full = isFullRun(config, suite, process.env)
    this.#total = suite.allTests().length
    this.#stopsEarly = config.maxFailures > 0
    this.#projects = suite.suites.filter((s) => s.allTests().length > 0).map((s) => s.title)
    this.#runs.start()
  }

  onTestEnd(test, result) {
    const isFinal = result.status === 'passed' || result.status === 'skipped' || result.retry >= test.retries
    if (!isFinal) return
    this.#progress.tick(result.status !== 'passed' && result.status !== 'skipped')
    this.#finished.add(test.id)
    if (result.status === 'passed') {
      this.#passed += 1
      this.#passedIds.push(test.id)
    }
    else if (result.status === 'skipped') this.#skipped += 1
    else {
      this.#failed += 1
      // titlePath() is ['', project, file, ...describes, title]
      const [, project, file, ...titles] = test.titlePath()
      this.#failures.push(`${file} > ${titles.join(' > ')} > ${project}`)
      this.#failureIds.push(test.id) // the id `_e2e-rerun.json` names, so a flake can be matched
      this.#failedFiles[test.id] = {
        name: this.#failures.at(-1),
        attachments: (result.attachments ?? []).filter((a) => a.path).map(({ name, path }) => ({ name, path })),
      }
      // Playwright puts a failed afterAll or worker teardown on a test's result. Beside the test's own
      // failure it would hide behind the test's name, so it gets one of its own, with no id to excuse it.
      const hooks = failedHooks(result.steps)
      if ((result.errors?.length ?? 0) > hooks.length) {
        for (const hook of hooks) {
          this.#failed += 1
          this.#failures.push(`${file} > (${hook} failed) > ${project}`)
          this.#failureIds.push('')
        }
      }
    }
  }

  /** An error that belongs to no test, so no failure name stands for it. */
  onError() {
    this.#outsideError = true
  }

  onEnd(result) {
    this.#progress.end(result.status === 'passed' ? 'done' : 'failed')
    // The one-worker re-run of a red run's failures (`scripts/e2e-rotate.mjs`) must not replace the stored
    // red result: what passed alone under one worker is not a green run.
    if (process.env.WARPCAD_E2E_RERUN === '1') {
      writeNote(process.env.WARPCAD_E2E_RERUN_OUT, this.#passedIds)
      return
    }
    // Which files each failed test left, so the runner can name them once it has copied them aside.
    writeNote(process.env.WARPCAD_E2E_FAILED_OUT, this.#failedFiles)
    const complete = !this.#stopsEarly && this.#finished.size >= this.#total
    const unnamed = this.#outsideError || result.status === 'interrupted' || (result.status !== 'passed' && !this.#failed)
    this.#runs.finish({
      scope: this.#full && complete && !unnamed ? 'full' : 'partial',
      passed: this.#passed,
      failed: this.#failed,
      skipped: this.#skipped,
      failures: this.#failures,
      failureIds: this.#failureIds,
      projects: this.#projects,
    })
  }
}

/** @param {string|undefined} path where to write, if anywhere @param {unknown} value */
function writeNote(path, value) {
  if (!path) return
  try {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(value) + '\n')
  } catch {
    // no list: nothing is excused, and no test's files are named
  }
}

/**
 * The failed `afterAll` hooks and worker cleanups among a result's steps.
 * @param {{ category: string, title: string, error?: unknown, steps?: any[] }[]} [steps]
 * @returns {string[]} `afterAll hook` or `worker cleanup`, once per failure
 */
function failedHooks(steps = []) {
  return steps.flatMap((s) => {
    if (s.category === 'hook' && s.error && s.title === 'afterAll hook') return ['afterAll hook']
    if (s.category === 'hook' && s.error && s.title === 'Worker Cleanup') return ['worker cleanup']
    return failedHooks(s.steps)
  })
}

// Options that take a separate value and do not narrow what runs.
const NEUTRAL_VALUE_FLAGS = new Set(['-j', '--workers', '--retries', '--timeout', '--reporter', '-c', '--config', '--output', '--repeat-each'])

/**
 * An e2e run is `full` when the nine engine/viewport projects each ran at least one test and no
 * filter or `--max-failures` was passed. A **rotation run** is also full: `scripts/e2e-rotate.mjs` sets
 * `WARPCAD_E2E_PAIR` to the two projects it chose and passes them (plus `guards`) as `--project`
 * flags. The run is then full when both of those ran tests and nothing else narrowed it, so a clean
 * pair counts as a green run. Which pair ran is recorded in the test-progress files by name. Playwright 1.63 keeps the CLI filters (`--project`, `-g`, `--last-failed`,
 * `--shard`, file paths) off the public config, so the only record of them is `config.argv`
 * (the command line Playwright itself parsed). Any argument it cannot place counts as a filter:
 * a false `partial` costs a re-run, a false `full` would let an untested push through.
 * The dev-only run (`WARPCAD_E2E_SUITE=e2e-dev`) names its spec files in `WARPCAD_E2E_SPECS`: it must
 * have been passed every one of them, and no other file or filter.
 * @param {{ argv?: string[], shard?: unknown }} config
 * @param {{ suites: { title: string, allTests: () => unknown[] }[] }} suite
 * @param {{ WARPCAD_E2E_PAIR?: string, WARPCAD_E2E_SUITE?: string, WARPCAD_E2E_SPECS?: string }} [env]
 * @returns {boolean}
 */
export function isFullRun(config, suite, env = {}) {
  const ran = new Set(suite.suites.filter((s) => s.allTests().length > 0).map((s) => s.title))
  const pair = env.WARPCAD_E2E_PAIR ? env.WARPCAD_E2E_PAIR.split(',') : null
  const matrixRan = pair
    ? pair.length === 2 && pair.every((p) => ran.has(p))
    : ['chromium', 'firefox', 'webkit'].every((e) => ['laptop', 'tablet', 'phone'].every((v) => ran.has(`${e}-${v}`)))
  if (!matrixRan || config.shard || !Array.isArray(config.argv)) return false
  const rest = config.argv.slice(config.argv.indexOf('test') + 1)
  const specs = env.WARPCAD_E2E_SUITE === 'e2e-dev' ? (env.WARPCAD_E2E_SPECS ?? '').split(',').filter(Boolean) : []
  if (!specs.every((s) => rest.includes(s))) return false
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (specs.includes(arg)) continue
    if (!arg.startsWith('-')) return false // a file or title filter
    const flag = arg.split('=')[0]
    if (['--update-snapshots', '-u', '--quiet', '--ui', '--headed', '--debug', '--trace'].includes(flag)) continue
    if (pair && flag === '--project') {
      // The rotation's own flags are allowed; any other project is a hand-picked subset.
      const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : rest[++i]
      // The rotation also adds the Storybook project of each engine in the pair (`storybookFor`).
      const storybookOfPair = pair.some((p) => value === `storybook-${p.split('-')[0]}`)
      if (!pair.includes(value) && value !== 'guards' && !storybookOfPair) return false
    } else if (NEUTRAL_VALUE_FLAGS.has(arg)) i += 1
    else if (!NEUTRAL_VALUE_FLAGS.has(flag)) return false // --project, -g, --grep, --last-failed, --shard, --only-changed, --list ...
  }
  return true
}
