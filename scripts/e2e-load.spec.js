// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { chooseWorkers, planWorkers, splitRerun, waitForQuiet } from './e2e-load.mjs'

describe('chooseWorkers', () => {
  // 14 CPUs: Playwright's own default is half of them, 7.
  it('keeps the default on an idle machine', () => {
    expect(chooseWorkers({ load: 3, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 7, level: 'idle' })
    expect(chooseWorkers({ load: 0, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 7, level: 'idle' })
  })

  it('lowers to the free CPUs on a busy machine', () => {
    expect(chooseWorkers({ load: 10, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 4, level: 'busy' })
    expect(chooseWorkers({ load: 7.9, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 6, level: 'busy' })
  })

  it('drops to one worker when the load reaches the CPU count', () => {
    expect(chooseWorkers({ load: 14, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 1, level: 'very busy' })
    expect(chooseWorkers({ load: 35, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 1, level: 'very busy' })
  })

  it('never goes above the default when there are few cores', () => {
    expect(chooseWorkers({ load: 0.5, cpus: 2, defaultWorkers: 1 })).toEqual({ workers: 1, level: 'idle' })
    expect(chooseWorkers({ load: 1.2, cpus: 4, defaultWorkers: 2 })).toEqual({ workers: 2, level: 'idle' })
    expect(chooseWorkers({ load: 3.5, cpus: 4, defaultWorkers: 2 })).toEqual({ workers: 1, level: 'busy' })
  })

  it('keeps today\'s behaviour when the load figure is missing', () => {
    for (const load of [NaN, undefined, null, Infinity, -1]) {
      expect(chooseWorkers({ load, cpus: 14, defaultWorkers: 7 })).toEqual({ workers: 7, level: 'unknown' })
    }
  })
})

describe('waitForQuiet', () => {
  /** A fake clock: sleeping moves time on, and the load follows a script. */
  function fake(loads) {
    let t = 0
    let i = 0
    return {
      readLoad: () => loads[Math.min(i++, loads.length - 1)],
      sleep: (ms) => void (t += ms),
      now: () => t,
    }
  }

  it('does not wait when there is headroom', () => {
    expect(waitForQuiet({ ...fake([3]), cpus: 14 })).toEqual({ waitedMs: 0, load: 3 })
  })

  it('waits until the load falls below the CPU count', () => {
    expect(waitForQuiet({ ...fake([30, 20, 9]), cpus: 14, pollMs: 10_000, maxWaitMs: 60_000 })).toEqual({ waitedMs: 20_000, load: 9 })
  })

  it('gives up at the bound and reports the load it ended on', () => {
    const r = waitForQuiet({ ...fake([30]), cpus: 14, pollMs: 15_000, maxWaitMs: 40_000 })
    expect(r).toEqual({ waitedMs: 40_000, load: 30 })
  })

  it('does not wait at all with a bound of zero, or when the load is unavailable', () => {
    expect(waitForQuiet({ ...fake([30]), cpus: 14, maxWaitMs: 0 }).waitedMs).toBe(0)
    expect(waitForQuiet({ ...fake([NaN]), cpus: 14 }).waitedMs).toBe(0)
  })
})

describe('planWorkers', () => {
  const base = { cpus: 14, sleep() {}, now: () => 0 }

  it('says what it chose, and passes the count down through the environment', () => {
    const plan = planWorkers({ ...base, args: [], env: { E2E_LOAD_WAIT_S: '0' }, readLoad: () => 28.4 })
    expect(plan.env).toEqual({ WARPCAD_E2E_WORKERS: '1' })
    expect(plan.line).toBe('e2e load: 28.4 on 14 CPUs (very busy), workers 1 of 7')
  })

  it('leaves the count alone on an idle machine, and says so', () => {
    const plan = planWorkers({ ...base, args: [], env: {}, readLoad: () => 3.4 })
    expect(plan.env).toEqual({})
    expect(plan.line).toBe('e2e load: 3.4 on 14 CPUs (idle), workers 7 of 7')
  })

  it('respects a count the caller chose', () => {
    expect(planWorkers({ ...base, args: ['--workers=3'], env: {}, readLoad: () => 30 }).env).toEqual({})
    expect(planWorkers({ ...base, args: ['-j', '3'], env: {}, readLoad: () => 30 }).line).toMatch(/set by the caller/)
    expect(planWorkers({ ...base, args: [], env: { WARPCAD_E2E_WORKERS: '2' }, readLoad: () => 30 }).env).toEqual({})
  })

  it('waits (bounded) before choosing, and reports the wait', () => {
    let t = 0
    const loads = [30, 10]
    let i = 0
    const plan = planWorkers({ cpus: 14, args: [], env: {}, readLoad: () => loads[Math.min(i++, 1)], sleep: (ms) => void (t += ms), now: () => t })
    expect(plan.line).toBe('e2e load: 10.0 on 14 CPUs (busy) after waiting 15 s, workers 4 of 7')
    expect(plan.env).toEqual({ WARPCAD_E2E_WORKERS: '4' })
  })

  it('says it is waiting before it waits, so the first output is not silence', () => {
    const lines = []
    let t = 0
    planWorkers({ cpus: 14, sleep: (ms) => void (t += ms), now: () => t, args: [], env: {}, readLoad: () => 30, log: (l) => lines.push(l) })
    expect(lines).toEqual(['e2e load: 30.0 on 14 CPUs, waiting up to 120 s for it to fall'])
    const quiet = []
    planWorkers({ ...base, args: [], env: { E2E_LOAD_WAIT_S: '0' }, readLoad: () => 30, log: (l) => quiet.push(l) })
    expect(quiet).toEqual([])
  })

  it('keeps today\'s behaviour, and says the load was unavailable, when it cannot be read', () => {
    const plan = planWorkers({ ...base, args: [], env: {}, readLoad: () => NaN })
    expect(plan.env).toEqual({})
    expect(plan.line).toBe('e2e load: unavailable, workers left at the default (7)')
  })
})

describe('splitRerun', () => {
  it('splits the failures into passed alone and still failing', () => {
    expect(splitRerun(['a', 'b', 'c'], ['b'])).toEqual({ passedAlone: ['a', 'c'], stillFailing: ['b'] })
    expect(splitRerun(['a'], [])).toEqual({ passedAlone: ['a'], stillFailing: [] })
    expect(splitRerun([], [])).toEqual({ passedAlone: [], stillFailing: [] })
  })

  it('counts a failure that is new in the re-run as still failing, never as passed', () => {
    expect(splitRerun(['a'], ['a', 'z'])).toEqual({ passedAlone: [], stillFailing: ['a', 'z'] })
  })
})
