// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Scale the e2e run to the machine (TODO/testing-068). Playwright's default worker count is half the
// CPUs, whatever else the machine is doing. With a load average of 28 to 35 on 14 CPUs that turned the
// 30 s test timeout into the failure: unrelated specs timed out, none twice, and every one passed alone.
// The timeout stays where it is (a hung test would take longer to report). The run lowers its workers
// instead, says so on its first line, and re-runs what failed once with one worker.
//
// The rule, with `free = cpus - load`, where `load` is the number of CPUs busy during a 3 s sample. It
// is not the 1-minute load average, which still counts work that has ended (this run's own unit tests):
//   workers = min(default, max(1, floor(free)))      default = max(1, floor(cpus / 2)), Playwright's own
//   idle      the rule leaves the default            (load <= cpus - default)
//   busy      the rule lowers it                     (load above that)
//   very busy every CPU busy for the whole sample (load >= cpus): one worker, and the run first waits for
//             the load to fall, at most `E2E_LOAD_WAIT_S` seconds (default 120, 0 turns the wait off),
//             polled every 15 s. Short of that there is no wait
//   unknown   no usable load figure: the default, as before this existed
// `playwright.config.js` reads the result from `WARPCAD_E2E_WORKERS`, so the config stays the one place
// that sets `workers`. A `--workers`/`-j` flag or a value already in that variable always wins.

import { availableParallelism, cpus as osCpus } from 'node:os'

const POLL_MS = 15_000
const DEFAULT_MAX_WAIT_S = 120
const SAMPLE_MS = 3000

/**
 * Pick the worker count for a number of busy CPUs.
 * @param {{ load: number|null|undefined, cpus: number, defaultWorkers: number }} input
 * @returns {{ workers: number, level: 'idle'|'busy'|'very busy'|'unknown' }}
 */
export function chooseWorkers({ load, cpus, defaultWorkers }) {
  if (typeof load !== 'number' || !Number.isFinite(load) || load < 0) return { workers: defaultWorkers, level: 'unknown' }
  const workers = Math.min(defaultWorkers, Math.max(1, Math.floor(cpus - load)))
  const level = load >= cpus ? 'very busy' : workers < defaultWorkers ? 'busy' : 'idle'
  return { workers, level }
}

/**
 * Wait, within a bound, for the load to fall below the CPU count. Never waits when the load is
 * unavailable or the bound is zero.
 * @param {{ readLoad: () => number, cpus: number, sleep: (ms: number) => void, now: () => number, maxWaitMs?: number, pollMs?: number, onWait?: (load: number) => void }} input
 * @returns {{ waitedMs: number, load: number }}
 */
export function waitForQuiet({ readLoad, cpus, sleep, now, maxWaitMs = DEFAULT_MAX_WAIT_S * 1000, pollMs = POLL_MS, onWait }) {
  const start = now()
  let load = readLoad()
  if (Number.isFinite(load) && load >= cpus && maxWaitMs > 0) onWait?.(load)
  while (Number.isFinite(load) && load >= cpus && now() - start < maxWaitMs) {
    sleep(Math.min(pollMs, maxWaitMs - (now() - start)))
    load = readLoad()
  }
  return { waitedMs: now() - start, load }
}

/**
 * Count the CPUs busy on average over a short sample.
 * @param {{ ms?: number, read?: () => { times: { user: number, nice: number, sys: number, irq: number, idle: number } }[], sleep?: (ms: number) => void }} [input]
 * @returns {number} NaN when no CPU time passed between the reads
 */
export function sampleBusyCpus({ ms = SAMPLE_MS, read = osCpus, sleep = sleepSync } = {}) {
  const before = read()
  sleep(ms)
  const after = read()
  let busy = 0
  let total = 0
  after.forEach(({ times }, i) => {
    const was = before[i].times
    const active = times.user - was.user + times.nice - was.nice + times.sys - was.sys + times.irq - was.irq
    busy += active
    total += active + times.idle - was.idle
  })
  return total > 0 ? (busy / total) * after.length : NaN
}

/** @param {string[]} args @param {Record<string, string|undefined>} env @returns {boolean} */
function callerChoseWorkers(args, env) {
  return Boolean(env.WARPCAD_E2E_WORKERS) || args.some((a) => a === '-j' || a === '--workers' || a.startsWith('--workers=') || /^-j\d/.test(a))
}

/**
 * Decide the worker count for this run and the first output line that says so.
 * @param {{ args: string[], env: Record<string, string|undefined>, readLoad?: () => number, cpus?: number, sleep?: (ms: number) => void, now?: () => number, log?: (line: string) => void }} input
 * @returns {{ env: Record<string, string>, line: string }}
 */
export function planWorkers({ args, env, readLoad = () => sampleBusyCpus(), cpus = availableParallelism(), sleep = sleepSync, now = Date.now, log = () => {} }) {
  const defaultWorkers = Math.max(1, Math.floor(cpus / 2))
  if (callerChoseWorkers(args, env)) return { env: {}, line: `e2e load: workers set by the caller (${env.WARPCAD_E2E_WORKERS || 'see --workers'}), not scaled` }
  const waitS = env.E2E_LOAD_WAIT_S === undefined ? DEFAULT_MAX_WAIT_S : Number(env.E2E_LOAD_WAIT_S)
  // Reading the load takes a few seconds, so elapsed time alone does not mean the run waited.
  let waiting = false
  const { waitedMs, load } = waitForQuiet({ readLoad, cpus, sleep, now, maxWaitMs: Number.isFinite(waitS) && waitS >= 0 ? waitS * 1000 : DEFAULT_MAX_WAIT_S * 1000, onWait: (l) => {
    waiting = true
    log(`e2e load: ${l.toFixed(1)} of ${cpus} CPUs busy, waiting up to ${Number.isFinite(waitS) && waitS >= 0 ? waitS : DEFAULT_MAX_WAIT_S} s for it to fall`)
  } })
  const { workers, level } = chooseWorkers({ load, cpus, defaultWorkers })
  if (level === 'unknown') return { env: {}, line: `e2e load: unavailable, workers left at the default (${defaultWorkers})` }
  const waited = waiting ? ` after waiting ${Math.round(waitedMs / 1000)} s` : ''
  return {
    env: workers < defaultWorkers ? { WARPCAD_E2E_WORKERS: String(workers) } : {},
    line: `e2e load: ${load.toFixed(1)} of ${cpus} CPUs busy (${level})${waited}, workers ${workers} of ${defaultWorkers}`,
  }
}

/**
 * Split the first run's failed test ids by what a one-worker re-run of them did. Only a test the re-run
 * ran and saw pass is excused: a re-run that never started reports no failure either.
 * @param {string[]} failedFirst ids that failed in the first run
 * @param {string[]} passedAgain ids the re-run reported passed
 * @returns {{ passedAlone: string[], stillFailing: string[] }}
 */
export function splitRerun(failedFirst, passedAgain) {
  const passed = new Set(passedAgain)
  return { passedAlone: failedFirst.filter((id) => passed.has(id)), stillFailing: failedFirst.filter((id) => !passed.has(id)) }
}

/** @param {number} ms */
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}
