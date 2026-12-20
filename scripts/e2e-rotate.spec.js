// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allProjects, hasExplicitProject, landingHere, main, narrowsRun, pairFor, readFailedIds, readIndex, readRotation, recordRotation, rerunFailed, sharedRotation, storybookFor, writeIndex } from './e2e-rotate.mjs'

describe('e2e rotation', () => {
  it('adds one Storybook project per engine in the pair', () => {
    expect(storybookFor(['chromium-phone', 'webkit-tablet'])).toEqual(['storybook-chromium', 'storybook-webkit'])
    expect(storybookFor(['firefox-phone', 'firefox-laptop'])).toEqual(['storybook-firefox'])
  })

  it('lists the nine projects, or six without Firefox', () => {
    expect(allProjects()).toHaveLength(9)
    expect(allProjects({ skipFirefox: true })).toHaveLength(6)
    expect(allProjects({ skipFirefox: true }).some((p) => p.startsWith('firefox'))).toBe(false)
  })

  it('pairs two different projects that differ in both engine and viewport', () => {
    for (let i = 0; i < 9; i++) {
      const [a, b] = pairFor(i)
      const [ea, va] = a.split('-')
      const [eb, vb] = b.split('-')
      expect(ea).not.toBe(eb)
      expect(va).not.toBe(vb)
    }
  })

  it('covers every project within one cycle and wraps around', () => {
    const seen = new Set(Array.from({ length: 9 }, (_, i) => pairFor(i)).flat())
    expect(seen).toEqual(new Set(allProjects()))
    expect(pairFor(9)).toEqual(pairFor(0))
    expect(pairFor(-1)).toEqual(pairFor(8))
  })

  it('covers every project when Firefox is skipped too', () => {
    const projects = allProjects({ skipFirefox: true })
    const seen = new Set(Array.from({ length: 6 }, (_, i) => pairFor(i, projects)).flat())
    expect(seen).toEqual(new Set(projects))
  })

  it('treats --project as the caller choosing for themselves', () => {
    expect(hasExplicitProject(['--project=webkit-phone'])).toBe(true)
    expect(hasExplicitProject(['--project', 'webkit-phone'])).toBe(true)
    expect(hasExplicitProject(['e2e/a.e2e.js', '--workers=2'])).toBe(false)
  })

  it('knows which runs are narrower than the whole suite', () => {
    expect(narrowsRun([])).toBe(false)
    expect(narrowsRun(['--workers', '4', '-u', '--reporter=list'])).toBe(false)
    expect(narrowsRun(['e2e/a.e2e.js'])).toBe(true)
    expect(narrowsRun(['--grep', 'x'])).toBe(true)
    expect(narrowsRun(['--last-failed'])).toBe(true)
    expect(narrowsRun(['--shard=1/2'])).toBe(true)
  })

  describe('failed ids of the last run', () => {
    let dir
    afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

    it('reads them, and reads none from a missing or odd file', () => {
      dir = mkdtempSync(join(tmpdir(), 'rotate-'))
      const file = join(dir, '.last-run.json')
      expect(readFailedIds(file)).toEqual([])
      writeFileSync(file, JSON.stringify({ status: 'failed', failedTests: ['a1', 'b2'] }))
      expect(readFailedIds(file)).toEqual(['a1', 'b2'])
      writeFileSync(file, '{"failedTests": 3}')
      expect(readFailedIds(file)).toEqual([])
      writeFileSync(file, 'not json')
      expect(readFailedIds(file)).toEqual([])
    })
  })

  describe('state file', () => {
    let dir
    afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

    it('starts at 0, then remembers the next run', () => {
      dir = mkdtempSync(join(tmpdir(), 'rotate-'))
      const file = join(dir, 'sub', 'state.json')
      expect(readIndex(file)).toBe(0)
      writeIndex(3, pairFor(2), file)
      expect(readIndex(file)).toBe(3)
    })
  })
})

describe('the rotation a workspace shares', () => {
  let dir
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  /** @returns {{ shared: string, local: string, fallback: string, agentsDir: string }} paths in a temporary folder */
  function paths() {
    dir = mkdtempSync(join(tmpdir(), 'rotate-shared-'))
    const agentsDir = join(dir, '.agents')
    return { agentsDir, shared: sharedRotation(agentsDir), local: join(dir, 'lane', '_e2e-rotation.json'), fallback: join(dir, 'main', '_e2e-rotation.json') }
  }

  it("starts from the main checkout's own index until the shared one exists", () => {
    const p = paths()
    expect(p.shared).toBe(join(p.agentsDir, 'state', 'e2e-rotation.json'))
    expect(readRotation({ shared: p.shared, fallback: p.fallback })).toBe(0)
    writeIndex(5, pairFor(4), p.fallback)
    expect(readRotation({ shared: p.shared, fallback: p.fallback })).toBe(5)
    writeIndex(2, pairFor(1), p.shared)
    expect(readRotation({ shared: p.shared, fallback: p.fallback })).toBe(2)
    expect(readRotation({ shared: null, fallback: p.fallback })).toBe(5) // no workspace: the checkout's own
  })

  it('moves on after a clean whole run, in both files, unless a landing will', () => {
    const p = paths()
    expect(recordRotation({ index: 3, pair: pairFor(3), clean: true, whole: true, local: p.local, shared: p.shared })).toBeNull()
    expect([readIndex(p.shared), readIndex(p.local)]).toEqual([4, 4])

    const line = recordRotation({ index: 4, pair: pairFor(4), clean: true, whole: true, local: p.local, shared: p.shared, landing: true })
    expect(line).toContain('land finish')
    expect([readIndex(p.shared), readIndex(p.local)]).toEqual([4, 4])
    expect(JSON.parse(readFileSync(p.local, 'utf8')).lastPair).toEqual(pairFor(4)) // e2e-dev follows the pair that ran

    expect(recordRotation({ index: 4, pair: pairFor(4), clean: false, whole: true, local: p.local, shared: p.shared })).toContain('red')
    recordRotation({ index: 4, pair: pairFor(4), clean: true, whole: false, local: p.local, shared: p.shared })
    expect([readIndex(p.shared), readIndex(p.local)]).toEqual([4, 4])
  })

  it('knows when this checkout holds the landing turn', () => {
    const p = paths()
    const here = { agentsDir: p.agentsDir, lane: 'a1', repo: 'warpcad' }
    expect(landingHere(here)).toBe(false)
    mkdirSync(join(p.agentsDir, 'locks'), { recursive: true })
    const turn = (over) => writeFileSync(join(p.agentsDir, 'locks', 'turn.json'), JSON.stringify({ lane: 'a1', repo: 'warpcad', owner: { pid: process.pid, start: null }, key: 'app-x', since: new Date().toISOString(), ...over }))
    turn({})
    expect(landingHere(here)).toBe(true)
    expect(landingHere({ ...here, lane: null })).toBe(false)
    turn({ owner: { pid: 2147483646, start: null } }) // its session is gone
    expect(landingHere(here)).toBe(false)
  })
})

describe('the one-worker re-run', () => {
  let dir
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  /** Re-run two failed tests with `spawn` standing in for Playwright, and give back the note it leaves. */
  function rerun(spawn) {
    dir = mkdtempSync(join(tmpdir(), 'rerun-'))
    const paths = { root: dir, lastRun: join(dir, 'last.json'), rerunFile: join(dir, 'rerun.json'), passedFile: join(dir, 'passed.json'), failedFile: join(dir, 'failed.json') }
    writeFileSync(paths.lastRun, JSON.stringify({ failedTests: ['a', 'b'] }))
    writeFileSync(paths.passedFile, JSON.stringify(['a', 'b'])) // left by an earlier re-run
    rerunFailed({ cmd: 'playwright', pre: [], flags: [], env: {}, ...paths, spawn: (cmd, args, { env }) => spawn(paths, env) })
    return JSON.parse(readFileSync(paths.rerunFile, 'utf8'))
  }

  it('excuses nothing when the re-run fails to start', () => {
    // A build error or a taken port: Playwright rewrites its last run with no failures, and runs no test.
    const note = rerun((paths) => writeFileSync(paths.lastRun, JSON.stringify({ status: 'failed', failedTests: [] })))
    expect(note).toMatchObject({ passedAlone: [], stillFailing: ['a', 'b'] })
  })

  it('excuses only the tests the re-run reported passed', () => {
    const note = rerun((paths, env) => {
      expect(env).toMatchObject({ WARPCAD_E2E_RERUN: '1', WARPCAD_E2E_RERUN_OUT: paths.passedFile })
      writeFileSync(env.WARPCAD_E2E_RERUN_OUT, JSON.stringify(['b']))
    })
    expect(note).toMatchObject({ passedAlone: ['b'], stillFailing: ['a'] })
  })
})

describe("the first run's evidence", () => {
  let dir
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  /** A red first run on disk, then a re-run that clears both folders as Playwright and the reporter do. */
  function rerunOverEvidence() {
    dir = mkdtempSync(join(tmpdir(), 'evidence-'))
    const results = join(dir, 'test-results')
    const report = join(dir, 'test-report-for-coding-agents')
    for (const folder of ['a-webkit-phone', 'b-webkit-phone']) mkdirSync(join(results, folder), { recursive: true })
    mkdirSync(report)
    writeFileSync(join(report, 'report.md'), 'first run')
    writeFileSync(join(results, 'a-webkit-phone', 'trace.zip'), 'trace a')
    writeFileSync(join(results, 'b-webkit-phone', 'error-context.md'), 'context b')
    writeFileSync(join(results, '.last-run.json'), JSON.stringify({ failedTests: ['a', 'b'] }))
    writeFileSync(join(dir, 'failed.json'), JSON.stringify({
      a: { name: 'x.e2e.js > a > webkit-phone', attachments: [{ name: 'trace', path: join(results, 'a-webkit-phone', 'trace.zip') }] },
      b: { name: 'x.e2e.js > b > webkit-phone', attachments: [{ name: 'error-context', path: join(results, 'b-webkit-phone', 'error-context.md') }, { name: 'expected', path: join(dir, 'docs', 'b.png') }] },
    }))
    const lines = []
    const log = vi.spyOn(console, 'log').mockImplementation((line) => lines.push(line))
    rerunFailed({
      cmd: 'playwright', pre: [], flags: [], env: {}, root: dir, lastRun: join(results, '.last-run.json'), rerunFile: join(dir, 'rerun.json'),
      passedFile: join(dir, 'passed.json'), failedFile: join(dir, 'failed.json'), resultsDir: results, reportDir: report,
      spawn: () => {
        rmSync(results, { recursive: true })
        rmSync(report, { recursive: true })
        writeFileSync(join(dir, 'passed.json'), JSON.stringify(['a', 'b']))
      },
    })
    log.mockRestore()
    return { note: JSON.parse(readFileSync(join(dir, 'rerun.json'), 'utf8')), out: lines.join('\n') }
  }

  it('is copied aside before the re-run clears it', () => {
    const { note, out } = rerunOverEvidence()
    expect(readFileSync(join(dir, 'test-report-first-run', 'report.md'), 'utf8')).toBe('first run')
    expect(readFileSync(join(dir, 'test-results-first-run', 'a-webkit-phone', 'trace.zip'), 'utf8')).toBe('trace a')
    expect(readFileSync(join(dir, 'test-results-first-run', 'b-webkit-phone', 'error-context.md'), 'utf8')).toBe('context b')
    expect(note.firstRun).toEqual({ report: 'test-report-first-run', results: 'test-results-first-run' })
    expect(out).toContain('test-report-first-run')
    expect(out).toContain('test-results-first-run')
  })

  it('is named for each test that passed alone', () => {
    const { note, out } = rerunOverEvidence()
    expect(note.evidence).toEqual([
      { id: 'a', name: 'x.e2e.js > a > webkit-phone', folder: join('test-results-first-run', 'a-webkit-phone'), trace: join('test-results-first-run', 'a-webkit-phone', 'trace.zip') },
      { id: 'b', name: 'x.e2e.js > b > webkit-phone', folder: join('test-results-first-run', 'b-webkit-phone'), trace: null },
    ])
    expect(out).toContain(join('test-results-first-run', 'a-webkit-phone', 'trace.zip'))
    expect(out).toContain('x.e2e.js > b > webkit-phone')
  })
})

describe('--full', () => {
  let dir
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('plans workers, runs every project, and never writes the rotation index', () => {
    dir = mkdtempSync(join(tmpdir(), 'full-'))
    const state = join(dir, 'rotation.json')
    const calls = []
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const status = main(['--full', '-u'], {
      env: { KEEP: '1' }, stateFile: state,
      plan: ({ args }) => ({ env: { WARPCAD_E2E_WORKERS: '2' }, line: `planned ${args.join(' ')}` }),
      spawn: (cmd, args, options) => { calls.push({ args, env: options.env }); return { status: 1 } },
    })
    log.mockRestore()
    expect(status).toBe(1)
    expect(calls).toHaveLength(1) // no re-run
    expect(calls[0].args.slice(calls[0].args.indexOf('test'))).toEqual(['test', '-u'])
    expect(calls[0].env).toEqual({ KEEP: '1', WARPCAD_E2E_WORKERS: '2' })
    expect(existsSync(state)).toBe(false)
  })
})
