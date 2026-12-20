// SPDX-License-Identifier: AGPL-3.0-or-later
// TODO/build-014: the code fingerprint, the stored test-run results, and the pre-push check.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  attestLines,
  devRunLine,
  fingerprint,
  fingerprintOfCommit,
  greenStatus,
  prune,
  readRuns,
  recordRun,
  verifyPush,
  ZERO_SHA,
} from './todo-progress-lib.mjs'
import { createRunRecorder } from './test-progress/record.mjs'
import TestProgressReporter, { isFullRun } from './test-progress/playwright.mjs'
import { summarize } from './test-progress/vitest.mjs'

const dirs = []
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true })
})

/** A throwaway repo with a commit, to compare the working-tree and commit-tree fingerprints. */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'tpl-'))
  dirs.push(dir)
  const git = (...args) => execFileSync('git', args, { cwd: dir }).toString()
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 't@example.com')
  git('config', 'user.name', 't')
  mkdirSync(join(dir, 'src'))
  mkdirSync(join(dir, 'TODO'))
  writeFileSync(join(dir, 'src/a.js'), 'a\n')
  writeFileSync(join(dir, 'package-lock.json'), '{}\n')
  writeFileSync(join(dir, 'TODO/x.md'), 'x\n')
  writeFileSync(join(dir, '.gitignore'), 'ignored.txt\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'init')
  const inDir = { git: (args, input) => execFileSync('git', args, { cwd: dir, input }).toString(), exists: (p) => existsSync(join(dir, p)) }
  return { dir, git, deps: inDir }
}

describe('fingerprint', () => {
  it('agrees between the working tree and the commit tree on a clean checkout', () => {
    const { deps } = repo()
    expect(fingerprint(deps)).toBe(fingerprintOfCommit('HEAD', deps))
  })

  it('changes for a new src/ file and a src/ edit', () => {
    const { dir, deps } = repo()
    const base = fingerprint(deps)
    writeFileSync(join(dir, 'src/new.js'), 'n\n')
    const withNew = fingerprint(deps)
    expect(withNew).not.toBe(base)
    writeFileSync(join(dir, 'src/a.js'), 'changed\n')
    expect(fingerprint(deps)).not.toBe(withNew)
  })

  it('ignores everything outside src/: tests, docs, lockfiles, TODO/, chat/ and ignored files', () => {
    const { dir, deps } = repo()
    const base = fingerprint(deps)
    writeFileSync(join(dir, 'TODO/x.md'), 'changed\n')
    mkdirSync(join(dir, 'chat'))
    writeFileSync(join(dir, 'chat/post.md'), 'p\n')
    writeFileSync(join(dir, 'ignored.txt'), 'i\n')
    writeFileSync(join(dir, 'package-lock.json'), '{"a":1}\n')
    writeFileSync(join(dir, 'Initial design.md'), 'doc\n')
    expect(fingerprint(deps)).toBe(base)
  })

  it('drops a tracked-but-deleted file the way the commit tree no longer has it', () => {
    const { dir, git, deps } = repo()
    rmSync(join(dir, 'src/a.js'))
    git('commit', '-q', '-am', 'rm')
    expect(fingerprint(deps)).toBe(fingerprintOfCommit('HEAD', deps))
  })
})

describe('prune', () => {
  it('keeps _-prefixed records and removes an old step file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpp-'))
    dirs.push(dir)
    for (const f of ['_runs.json', '_batch.json', 'old-001.json']) writeFileSync(join(dir, f), '{}')
    const old = new Date(Date.now() - 2 * 86_400_000)
    for (const f of ['_runs.json', '_batch.json', 'old-001.json']) utimesSync(join(dir, f), old, old)
    prune(dir)
    expect(existsSync(join(dir, '_runs.json'))).toBe(true)
    expect(existsSync(join(dir, '_batch.json'))).toBe(true)
    expect(existsSync(join(dir, 'old-001.json'))).toBe(false)
  })
})

describe('recordRun / readRuns', () => {
  it('overwrites one suite and leaves the other', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpr-'))
    dirs.push(dir)
    const path = join(dir, '_runs.json')
    const r = (fingerprint) => ({ fingerprint, scope: 'full', passed: 1, failed: 0, skipped: 0, failures: [], at: 'now' })
    recordRun('unit', r('a'), path)
    recordRun('e2e', r('b'), path)
    recordRun('unit', r('c'), path)
    const runs = readRuns(path)
    expect(runs.unit.fingerprint).toBe('c')
    expect(runs.e2e.fingerprint).toBe('b')
  })
})

describe('green check (stamp check)', () => {
  const FP = 'f'.repeat(64)
  const run = (over = {}) => ({ fingerprint: FP, scope: 'full', passed: 3, failed: 0, skipped: 0, failures: [], at: '2026-11-04T10:00:00Z', ...over })

  it('is green only when both suites stored a full, unmoved, failure-free run on this code', () => {
    expect(greenStatus({ unit: run(), e2e: run() }, FP).green).toBe(true)
  })

  it('reports the dev-only run (TODO/testing-065) and never lets it decide green', () => {
    const both = { unit: run(), e2e: run() }
    expect(devRunLine(both, FP)).toMatch(/no result stored.*npm run test:e2e:dev/)
    expect(devRunLine({ ...both, 'e2e-dev': run({ fingerprint: 'a'.repeat(64) }) }, FP)).toMatch(/different code/)
    expect(devRunLine({ ...both, 'e2e-dev': run({ failed: 1, failures: ['ai-scripted.e2e.js > x > chromium-laptop'] }) }, FP)).toMatch(/1 failing dev-only/)
    expect(devRunLine({ ...both, 'e2e-dev': run() }, FP)).toMatch(/3 dev-only tests passed/)
    const bad = { ...both, 'e2e-dev': run({ failed: 1, failures: ['x'] }) }
    expect(greenStatus(bad, FP).green).toBe(true)
    expect(greenStatus(bad, FP).lines.at(-1)).toMatch(/^e2e-dev: 1 failing/)
  })

  it('names the suite and command for each reason it is not green', () => {
    const cases = [
      [{ unit: run() }, 'e2e: no result stored', 'npm run test:e2e:headless'],
      [{ unit: run(), e2e: run({ scope: 'partial' }) }, 'e2e: the stored run was partial', 'npm run test:e2e:headless'],
      [{ unit: run({ moved: true }), e2e: run() }, 'unit: the tree changed while it was running', 'npm run test:unit'],
      [{ unit: run({ fingerprint: 'zzz' }), e2e: run() }, 'unit: it ran on different code', 'npm run test:unit'],
      [{ unit: run({ failed: 2, failures: ['a > b', 'c > d'] }), e2e: run() }, 'unit: 2 failing test(s)', 'npm run test:unit'],
    ]
    for (const [runs, line, command] of cases) {
      const s = greenStatus(runs, FP)
      expect(s.green).toBe(false)
      const text = s.lines.join('\n')
      expect(text).toContain(line)
      expect(text).toContain(command)
    }
  })

  it('reads the same stored record a hand run writes: the reporter output is the only input', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpg-'))
    dirs.push(dir)
    const path = join(dir, '_runs.json')
    // Two recorders, as a hand run of each suite would have left them.
    const unit = createRunRecorder('unit', { fingerprint: () => FP, record: (s, r) => recordRun(s, r, path) })
    unit.start()
    unit.finish({ scope: 'full', passed: 9, failed: 0, skipped: 0, failures: [] })
    const e2e = createRunRecorder('e2e', { fingerprint: () => FP, record: (s, r) => recordRun(s, r, path) })
    e2e.start()
    e2e.finish({ scope: 'full', passed: 9, failed: 0, skipped: 0, failures: [] })
    expect(greenStatus(readRuns(path), FP).green).toBe(true)
  })

  it('stays green after a targeted partial run on the same code, which does not replace the full pass', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpp2-'))
    dirs.push(dir)
    const path = join(dir, '_runs.json')
    recordRun('unit', run(), path)
    recordRun('e2e', run(), path)
    recordRun('e2e', run({ scope: 'partial', passed: 1 }), path)
    expect(greenStatus(readRuns(path), FP).green).toBe(true)
  })

  it('a partial run that failed is stored, so the tree is no longer green', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpp3-'))
    dirs.push(dir)
    const path = join(dir, '_runs.json')
    recordRun('unit', run(), path)
    recordRun('e2e', run(), path)
    recordRun('e2e', run({ scope: 'partial', failed: 1, failures: ['x > y > p'] }), path)
    const s = greenStatus(readRuns(path), FP)
    expect(s.green).toBe(false)
    // The failing partial replaced the full pass, so the stored e2e run is partial, not green.
    expect(s.lines.join('\n')).toContain('e2e: the stored run was partial')
  })

  it('a partial run on different code does not keep a stale full pass', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpp4-'))
    dirs.push(dir)
    const path = join(dir, '_runs.json')
    recordRun('e2e', run(), path)
    recordRun('e2e', run({ fingerprint: 'other', scope: 'partial' }), path)
    expect(readRuns(path).e2e.fingerprint).toBe('other')
  })
})

describe('verifyPush', () => {
  const TIP = 'a'.repeat(40)
  const REMOTE = 'b'.repeat(40)
  const FP_TREE = [`100644 blob ${'1'.repeat(40)}\tsrc/a.js`, ''].join('\0')
  const fp = fingerprintOfCommit('x', { git: () => FP_TREE })
  const run = (over = {}) => ({ fingerprint: fp, scope: 'full', passed: 10, failed: 0, skipped: 0, failures: [], at: '2026-10-20T00:00:00Z', ...over })
  const stdin = (remoteRef = 'refs/heads/main', remoteSha = REMOTE, localSha = TIP) => `refs/heads/main ${localSha} ${remoteRef} ${remoteSha}\n`
  /** git stub: ls-tree returns the fixed tree, log returns `trailers` */
  const gitWith = (trailers = '') => vi.fn((args) => (args[0] === 'ls-tree' ? FP_TREE : trailers))

  it.each([
    ['a missing entry', { unit: run() }, 'e2e: no result stored', 'npm run test:e2e:headless'],
    ['a partial scope', { unit: run(), e2e: run({ scope: 'partial' }) }, 'e2e: the stored run was partial', 'npm run test:e2e:headless'],
    ['a moved tree', { unit: run({ moved: true }), e2e: run() }, 'unit: the tree changed while it was running', 'npm run test:unit'],
    ['different code', { unit: run({ fingerprint: 'zzz' }), e2e: run() }, 'unit: it ran on different code', 'npm run test:unit'],
  ])('refuses on %s, naming the suite and the command', (_n, runs, suiteLine, command) => {
    const r = verifyPush(stdin(), { git: gitWith(), runs })
    expect(r.ok).toBe(false)
    const text = r.lines.join('\n')
    expect(text).toContain(suiteLine)
    expect(text).toContain(command)
  })

  it('allows matching entries with no failures', () => {
    const r = verifyPush(stdin(), { git: gitWith(), runs: { unit: run(), e2e: run() } })
    expect(r.ok).toBe(true)
  })

  it('refuses failures with no trailer, and with a trailer naming only some', () => {
    const runs = { unit: run({ failures: ['a.spec.js > x'] }), e2e: run({ failures: ['e.js > y > chromium-laptop'] }) }
    expect(verifyPush(stdin(), { git: gitWith(''), runs }).ok).toBe(false)
    const some = verifyPush(stdin(), { git: gitWith('a.spec.js > x\n'), runs })
    expect(some.ok).toBe(false)
    expect(some.lines.join('\n')).toContain('e.js > y > chromium-laptop')
    expect(some.lines.join('\n')).not.toContain('  a.spec.js > x')
  })

  it('allows failures when the range names all of them, wherever the trailer sits', () => {
    const runs = { unit: run({ failures: ['a.spec.js > x'] }), e2e: run({ failures: ['e.js > y > chromium-laptop'] }) }
    const git = gitWith('a.spec.js > x\n\ne.js > y > chromium-laptop\n')
    const r = verifyPush(stdin(), { git, runs })
    expect(r.ok).toBe(true)
    expect(git).toHaveBeenCalledWith(['log', expect.stringContaining('Known-failures'), `${REMOTE}..${TIP}`])
  })

  it('reads the whole history for a new branch, and falls back when the remote tip is unknown', () => {
    const runs = { unit: run({ failures: ['f'] }), e2e: run() }
    const fresh = gitWith('f\n')
    expect(verifyPush(stdin('refs/heads/main', ZERO_SHA), { git: fresh, runs }).ok).toBe(true)
    expect(fresh).toHaveBeenCalledWith(['log', expect.any(String), TIP])
    const git = vi.fn((args) => {
      if (args[0] === 'ls-tree') return FP_TREE
      if (args[2].includes('..')) throw new Error('bad object')
      return 'f\n'
    })
    expect(verifyPush(stdin(), { git, runs }).ok).toBe(true)
  })

  it('passes tag pushes, other branches and deletions without checking anything', () => {
    const git = vi.fn()
    expect(verifyPush(`refs/tags/v1 ${TIP} refs/tags/v1 ${ZERO_SHA}\n`, { git, runs: {} }).ok).toBe(true)
    expect(verifyPush(`refs/heads/x ${TIP} refs/heads/x ${ZERO_SHA}\n`, { git, runs: {} }).ok).toBe(true)
    expect(verifyPush(`(delete) ${ZERO_SHA} refs/heads/main ${REMOTE}\n`, { git, runs: {} }).ok).toBe(true)
    expect(verifyPush('', { git, runs: {} }).ok).toBe(true)
    expect(git).not.toHaveBeenCalled()
  })

  it('attestLines prints one trailer per stored failure of this tree, and nothing otherwise', () => {
    const runs = { unit: run({ failures: ['a > b'] }), e2e: run({ failures: ['a > b', 'c > d > p'] }) }
    expect(attestLines(runs, fp)).toEqual(['Known-failures: a > b', 'Known-failures: c > d > p'])
    expect(attestLines(runs, 'other')).toEqual([])
    expect(attestLines({ unit: run(), e2e: run() }, fp)).toEqual([])
  })
})

describe('run recorder', () => {
  it('stores the start fingerprint, and marks the entry moved when the tree changed mid-run', () => {
    const record = vi.fn()
    const fps = ['one', 'two']
    const rec = createRunRecorder('e2e', { fingerprint: () => fps.shift(), record })
    rec.start()
    rec.finish({ scope: 'full', passed: 1, failed: 0, skipped: 0, failures: [] })
    expect(record).toHaveBeenCalledWith('e2e', expect.objectContaining({ fingerprint: 'one', moved: true }))
  })

  it('stores an unmoved entry without the flag, and never throws', () => {
    const record = vi.fn()
    const rec = createRunRecorder('unit', { fingerprint: () => 'same', record })
    rec.start()
    rec.finish({ scope: 'full', passed: 1, failed: 0, skipped: 0, failures: [] })
    expect(record.mock.calls[0][1]).not.toHaveProperty('moved')
    const boom = createRunRecorder('unit', { fingerprint: () => 'x', record: () => { throw new Error('disk') } })
    boom.start()
    expect(() => boom.finish({ scope: 'full', passed: 0, failed: 0, skipped: 0, failures: [] })).not.toThrow()
  })
})

describe('run record details for landing', () => {
  afterEach(() => vi.useRealTimers())

  it('records when the run started, apart from when it finished', () => {
    vi.useFakeTimers()
    const record = vi.fn()
    const rec = createRunRecorder('unit', { fingerprint: () => 'x', record })
    vi.setSystemTime(new Date('2026-12-19T10:00:00.000Z'))
    rec.start()
    vi.setSystemTime(new Date('2026-12-19T10:07:00.000Z'))
    rec.finish({ scope: 'full', passed: 1, failed: 0, skipped: 0, failures: [] })
    expect(record.mock.calls[0][1]).toMatchObject({ startedAt: '2026-12-19T10:00:00.000Z', at: '2026-12-19T10:07:00.000Z' })
  })

  it('stores the failed test ids in the order of the failures, and the projects that ran', () => {
    const finish = vi.fn()
    const reporter = new TestProgressReporter({ progress: { start: vi.fn(), tick: vi.fn(), end: vi.fn() }, runs: { start: vi.fn(), finish } })
    const suite = (title, n) => ({ title, allTests: () => Array(n).fill(1) })
    reporter.onBegin({}, { allTests: () => [1, 2], suites: [suite('chromium-laptop', 2), suite('webkit-phone', 0)] })
    const failing = (id, title) => ({ id, retries: 0, titlePath: () => ['', 'chromium-laptop', 'a.e2e.js', title] })
    reporter.onTestEnd(failing('id-b', 'second'), { status: 'failed', retry: 0 })
    reporter.onTestEnd(failing('id-a', 'first'), { status: 'timedOut', retry: 0 })
    reporter.onEnd({ status: 'failed' })
    expect(finish.mock.calls[0][0]).toMatchObject({
      failures: ['a.e2e.js > second > chromium-laptop', 'a.e2e.js > first > chromium-laptop'],
      failureIds: ['id-b', 'id-a'],
      projects: ['chromium-laptop'],
    })
  })
})

describe('only a complete, clean run is stored full', () => {
  afterEach(() => vi.unstubAllEnvs())

  const names = ['chromium', 'firefox', 'webkit'].flatMap((e) => ['laptop', 'tablet', 'phone'].map((v) => `${e}-${v}`))
  const argv = (...rest) => ['node', 'playwright', 'test', ...rest]
  const test1 = (id, title = id) => ({ id, retries: 0, titlePath: () => ['', 'chromium-laptop', 'a.e2e.js', title] })
  const passed = { status: 'passed', retry: 0, errors: [], steps: [] }

  /** Run the reporter over a full matrix holding `total` tests and return what it stores. */
  function report({ total = 2, ends = [['a', passed], ['b', passed]], status = 'passed', config = {}, errors = [], args = [] } = {}) {
    const finish = vi.fn()
    const reporter = new TestProgressReporter({ progress: { start: vi.fn(), tick: vi.fn(), end: vi.fn() }, runs: { start: vi.fn(), finish } })
    reporter.onBegin({ argv: argv(...args), maxFailures: 0, ...config }, { allTests: () => Array(total), suites: names.map((title) => ({ title, allTests: () => [1] })) })
    for (const [id, result] of ends) reporter.onTestEnd(test1(id), result)
    for (const error of errors) reporter.onError(error)
    reporter.onEnd({ status })
    return finish.mock.calls[0]?.[0]
  }

  it('stores a clean run and a red one with named failures as full', () => {
    expect(report()).toMatchObject({ scope: 'full', passed: 2 })
    expect(report({ status: 'failed', ends: [['a', passed], ['b', { ...passed, status: 'failed' }]] })).toMatchObject({ scope: 'full', failed: 1 })
  })

  it.each([
    ['stopped by --max-failures', { config: { maxFailures: 1 }, args: ['--max-failures=1'] }],
    ['missing a test', { total: 3 }],
    ['counting one test twice and another never', { ends: [['a', passed], ['a', passed]] }],
    ['red with no named failure', { status: 'failed' }],
    ['timed out as a whole', { status: 'timedout' }],
    ['with an error outside any test', { status: 'failed', errors: [{ message: 'x' }], ends: [['a', passed], ['b', { ...passed, status: 'failed' }]] }],
  ])('is partial when the run is %s', (_name, over) => {
    expect(report(over).scope).toBe('partial')
  })

  it.each([['--max-failures=3'], ['--max-failures', '3'], ['-x']])('isFullRun refuses %s', (...args) => {
    const suite = { suites: names.map((title) => ({ title, allTests: () => [1] })) }
    expect(isFullRun({ argv: argv(...args) }, suite)).toBe(false)
  })

  it('names a hook that failed beside a failing test, apart from the test', () => {
    const step = (title, error, steps = []) => ({ category: 'hook', title, error, steps })
    const error = { message: 'boom' }
    const after = step('After Hooks', error, [step('afterAll hook', error)])
    const cleanup = step('Worker Cleanup', error)
    const record = report({
      status: 'failed',
      ends: [
        ['a', { status: 'failed', retry: 0, errors: [error, error, error], steps: [after, cleanup] }],
        ['b', { status: 'failed', retry: 0, errors: [error], steps: [after] }], // the hook is all that failed it
      ],
    })
    expect(record.failures).toEqual([
      'a.e2e.js > a > chromium-laptop',
      'a.e2e.js > (afterAll hook failed) > chromium-laptop',
      'a.e2e.js > (worker cleanup failed) > chromium-laptop',
      'a.e2e.js > b > chromium-laptop',
    ])
    expect(record.failureIds).toEqual(['a', '', '', 'b'])
    expect(record).toMatchObject({ scope: 'full', failed: 4 })
  })

  describe('a dev-only run', () => {
    const pair = 'chromium-phone,webkit-tablet'
    const env = { WARPCAD_E2E_SUITE: 'e2e-dev', WARPCAD_E2E_PAIR: pair, WARPCAD_E2E_SPECS: 'e2e/a.e2e.js,e2e/b.e2e.js' }
    const ran = { suites: pair.split(',').map((title) => ({ title, allTests: () => [1] })) }
    const own = ['--project=chromium-phone', '--project=webkit-tablet', 'e2e/a.e2e.js', 'e2e/b.e2e.js']

    it('is full with exactly the dev specs on the pair', () => {
      expect(isFullRun({ argv: argv(...own) }, ran, env)).toBe(true)
    })

    it.each([['-g', 'x'], ['--list'], ['--shard=1/2'], ['--last-failed'], ['--project=firefox-phone'], ['e2e/c.e2e.js'], ['--max-failures=1']])('is partial with %s', (...extra) => {
      expect(isFullRun({ argv: argv(...own, ...extra) }, ran, env)).toBe(false)
    })

    it('is partial without every dev spec', () => {
      expect(isFullRun({ argv: argv(...own.slice(0, -1)) }, ran, env)).toBe(false)
    })

    it('is judged that way by the reporter', () => {
      for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
      expect(report({ args: ['-g', 'x'] }).scope).toBe('partial')
    })
  })

  it('notes where each failed test left its files, for the re-run to keep', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpo-'))
    dirs.push(dir)
    vi.stubEnv('WARPCAD_E2E_FAILED_OUT', join(dir, 'failed.json'))
    const attachments = [{ name: 'trace', path: '/r/b/trace.zip' }, { name: 'note', body: 'x' }]
    report({ status: 'failed', ends: [['a', passed], ['b', { ...passed, status: 'failed', attachments }]] })
    const noted = JSON.parse(readFileSync(join(dir, 'failed.json'), 'utf8'))
    expect(Object.keys(noted)).toEqual(['b'])
    expect(noted.b).toEqual({ name: expect.stringContaining(' > '), attachments: [{ name: 'trace', path: '/r/b/trace.zip' }] })
  })

  it('writes the ids a re-run saw pass, and stores no run', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tpo-'))
    dirs.push(dir)
    vi.stubEnv('WARPCAD_E2E_RERUN', '1')
    vi.stubEnv('WARPCAD_E2E_RERUN_OUT', join(dir, 'passed.json'))
    expect(report({ status: 'failed', ends: [['a', passed], ['b', { ...passed, status: 'failed' }], ['c', { ...passed, status: 'skipped' }]] })).toBeUndefined()
    expect(JSON.parse(readFileSync(join(dir, 'passed.json'), 'utf8'))).toEqual(['a'])
  })
})

describe('only a complete, clean unit run is stored full', () => {
  const testCase = (fullName, state) => ({ fullName, result: () => ({ state }) })
  const suite = (fullName, errors) => ({ fullName, errors: () => errors })
  const mod = (state, cases, { errors = [], suites = [] } = {}) => ({
    moduleId: `${process.cwd()}/a.spec.js`,
    state: () => state,
    errors: () => errors,
    children: { allTests: () => cases, allSuites: () => suites },
  })
  const vitest = (cfg = {}) => ({ config: cfg, globTestSpecifications: async () => [0] })
  const ok = [mod('passed', [testCase('t', 'passed'), testCase('todo', 'skipped')])]
  const red = [mod('failed', [testCase('t', 'failed')])]
  const boom = { message: 'boom' }

  it('is full for a clean run, and for a red one with named failures', async () => {
    expect((await summarize(vitest({ bail: 0 }), 1, ok, [], 'passed')).scope).toBe('full')
    expect((await summarize(vitest(), 1, red, [], 'failed')).scope).toBe('full')
  })

  it.each([
    ['with an unhandled error', vitest(), red, [boom], 'failed'],
    ['with --bail', vitest({ bail: 1 }), red, [], 'failed'],
    ['interrupted', vitest(), ok, [], 'interrupted'],
    ['with --exclude', vitest({ cliExclude: ['b.spec.js'] }), ok, [], 'passed'],
    ['with --dir', vitest({ dir: 'src' }), ok, [], 'passed'],
    ['with a test never run', vitest(), [mod('passed', [testCase('t', 'pending')])], [], 'passed'],
    ['red with no named failure', vitest(), ok, [], 'failed'],
  ])('is partial %s', async (_name, v, modules, unhandled, reason) => {
    expect((await summarize(v, 1, modules, unhandled, reason)).scope).toBe('partial')
  })

  it('names a hook that failed beside a failing test in the same file', async () => {
    const s = await summarize(vitest(), 1, [mod('failed', [testCase('d > t', 'failed')], { errors: [boom], suites: [suite('d', [boom]), suite('e', [])] })], [], 'failed')
    expect(s.failures).toEqual(['a.spec.js > d > t', 'a.spec.js > d > (hook failed)', 'a.spec.js > (file failed to run)'])
    expect(s.failed).toBe(3)
  })
})

describe('isFullRun (playwright)', () => {
  const names = ['chromium', 'firefox', 'webkit'].flatMap((e) => ['laptop', 'tablet', 'phone'].map((v) => `${e}-${v}`))
  const suite = (list = names) => ({ suites: list.map((title) => ({ title, allTests: () => [1] })) })
  const argv = (...rest) => ['node', 'playwright', 'test', ...rest]

  it('is full for a bare run, with or without neutral flags', () => {
    expect(isFullRun({ argv: argv() }, suite())).toBe(true)
    expect(isFullRun({ argv: argv('--workers', '4', '--reporter=list', '-u') }, suite())).toBe(true)
  })

  it.each([
    ['--project=guards'],
    ['--grep', 'x'],
    ['-g', 'x'],
    ['--last-failed'],
    ['--shard=1/2'],
    ['e2e/naming.spec.js'],
  ])('is partial with %s', (...flags) => {
    expect(isFullRun({ argv: argv(...flags) }, suite())).toBe(false)
  })

  describe('a rotation pair run', () => {
    const env = { WARPCAD_E2E_PAIR: 'chromium-phone,webkit-tablet' }
    const ran = suite(['guards', 'chromium-phone', 'webkit-tablet'])
    const flags = ['--project=chromium-phone', '--project=webkit-tablet', '--project=guards']

    it('is full when both chosen projects ran and only the rotation flags were passed', () => {
      expect(isFullRun({ argv: argv(...flags) }, ran, env)).toBe(true)
      expect(isFullRun({ argv: argv(...flags, '--workers', '4') }, ran, env)).toBe(true)
    })

    it('is full with the Storybook project of each engine in the pair, but not of another engine', () => {
      const sb = [...flags, '--project=storybook-chromium', '--project=storybook-webkit']
      expect(isFullRun({ argv: argv(...sb) }, ran, env)).toBe(true)
      expect(isFullRun({ argv: argv(...flags, '--project=storybook-firefox') }, ran, env)).toBe(false)
    })

    it('is partial when narrowed further, run on other projects, or missing one of the pair', () => {
      expect(isFullRun({ argv: argv(...flags, 'e2e/a.e2e.js') }, ran, env)).toBe(false)
      expect(isFullRun({ argv: argv(...flags, '--grep', 'x') }, ran, env)).toBe(false)
      expect(isFullRun({ argv: argv('--project=webkit-phone') }, ran, env)).toBe(false)
      expect(isFullRun({ argv: argv(...flags) }, suite(['guards', 'chromium-phone']), env)).toBe(false)
    })

    it('does nothing for a bare run without the pair variable', () => {
      expect(isFullRun({ argv: argv(...flags) }, ran)).toBe(false)
    })
  })

  it('is partial when a matrix project ran no tests, or a shard is set', () => {
    expect(isFullRun({ argv: argv() }, suite(names.slice(1)))).toBe(false)
    expect(isFullRun({ argv: argv(), shard: { current: 1, total: 2 } }, suite())).toBe(false)
  })
})

describe('summarize (vitest)', () => {
  const testCase = (fullName, state) => ({ fullName, result: () => ({ state }) })
  const mod = (moduleId, state, cases) => ({ moduleId, state: () => state, children: { allTests: () => cases } })
  const vitest = (all, cfg = {}) => ({ config: cfg, globTestSpecifications: async () => new Array(all).fill(0) })

  it('is full when every globbed spec ran with no name filter', async () => {
    const s = await summarize(vitest(1), 1, [mod('/x/a.spec.js', 'passed', [testCase('t', 'passed'), testCase('u', 'skipped')])])
    expect(s).toMatchObject({ scope: 'full', passed: 1, skipped: 1, failed: 0, failures: [] })
  })

  it('is partial for a file filter, a name pattern or watch mode', async () => {
    expect((await summarize(vitest(5), 1, [])).scope).toBe('partial')
    expect((await summarize(vitest(1, { testNamePattern: /x/ }), 1, [])).scope).toBe('partial')
    expect((await summarize(vitest(1, { watch: true }), 1, [])).scope).toBe('partial')
  })

  it('names failing tests and a file that failed to run', async () => {
    const s = await summarize(vitest(2), 2, [
      mod(`${process.cwd()}/a.spec.js`, 'failed', [testCase('s > t', 'failed')]),
      mod(`${process.cwd()}/b.spec.js`, 'failed', []),
    ])
    expect(s.failures).toEqual(['a.spec.js > s > t', 'b.spec.js > (file failed to run)'])
    expect(s.failed).toBe(2)
  })
})

describe('step in a lane', () => {
  const SCRIPT = fileURLToPath(new URL('./todo-progress.mjs', import.meta.url))
  const OLD = new Date(0).toISOString()

  /** A workspace of its own: `<root>/.agents` with lane a1's app clone and two claims. */
  function lane() {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'tp-lane-')))
    dirs.push(root)
    const dir = join(root, '.agents/a1/warpcad')
    mkdirSync(dir, { recursive: true })
    mkdirSync(join(root, '.agents/claims'))
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir, env: gitEnv() })
    const claim = (key, lane, repo, state = 'working') => writeFileSync(join(root, '.agents/claims', `${key}.json`), JSON.stringify({ key, lane, repo, state, seenAt: OLD }))
    claim('app-core-001', 'a1', 'warpcad')
    claim('app-core-003', 'a1', 'warpcad', 'waiting')
    claim('app-core-002', 'a2', 'warpcad')
    claim('site-docs-001', 'main', 'warpcad.github.io')
    const seen = (key) => JSON.parse(readFileSync(join(root, '.agents/claims', `${key}.json`), 'utf8')).seenAt
    return { dir, seen }
  }

  /** @returns {Record<string, string|undefined>} git without this Mac's own configuration */
  function gitEnv() {
    const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
    for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID']) delete env[key]
    return env
  }

  it("refreshes the caller's claims and no other", () => {
    const { dir, seen } = lane()
    const before = Date.now()
    execFileSync(process.execPath, [SCRIPT, 'step', 'core-001', '3'], { cwd: dir, env: gitEnv(), stdio: 'pipe' })
    expect(Date.parse(seen('app-core-001'))).toBeGreaterThanOrEqual(before - 1000)
    expect(Date.parse(seen('app-core-003'))).toBeGreaterThanOrEqual(before - 1000)
    expect(seen('app-core-002')).toBe(OLD)
    expect(seen('site-docs-001')).toBe(OLD)
    expect(existsSync(join(dir, '.todo-progress/core-001.json'))).toBe(true)
  })

  it('touches no claim with CI set', () => {
    const { dir, seen } = lane()
    execFileSync(process.execPath, [SCRIPT, 'step', 'core-001', '3'], { cwd: dir, env: { ...gitEnv(), CI: 'true' }, stdio: 'pipe' })
    expect(seen('app-core-001')).toBe(OLD)
  })
})
