// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether a test result may land, and the list of failures `main` already has.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fingerprintOfCommit } from '../todo-progress-lib.mjs'
import { git, isolateGit, makeRepos, writeFiles } from './testRepos.js'
import { judge } from './verdict.mjs'

const FP = 'f'.repeat(64)
const SINCE = '2026-12-19T10:00:00.000Z'
const A = 'a.e2e.js > opens > chromium-laptop'
const B = 'b.e2e.js > saves > webkit-phone'

const run = (over = {}) => ({
  fingerprint: FP,
  scope: 'full',
  passed: 3,
  failed: over.failures?.length ?? 0,
  skipped: 0,
  failures: [],
  startedAt: '2026-12-19T10:01:00.000Z',
  at: '2026-12-19T10:09:00.000Z',
  ...over,
})
const e2e = (over = {}) => run({ projects: ['chromium-laptop', 'firefox-tablet'], ...over })
const clean = (over = {}) => ({ unit: run(), e2e: e2e(), 'e2e-dev': e2e(), ...over })
const none = () => ({ unit: [], e2e: [], 'e2e-dev': [] })
const check = (over = {}) => judge({ runs: clean(), fingerprint: FP, since: SINCE, known: none(), passedAlone: [], ...over })

describe('judge', () => {
  it('passes when every suite is clean', () => {
    expect(check()).toEqual({ ok: true, why: [], newFailures: [], flakes: [], known: [], fixed: [] })
  })

  it('passes a failure on the known list', () => {
    const result = check({ runs: clean({ e2e: e2e({ failures: [A], failureIds: ['id-a'] }) }), known: { ...none(), e2e: [A] } })
    expect(result).toMatchObject({ ok: true, known: [A], newFailures: [] })
  })

  it('passes a failure that passed alone, as a flake', () => {
    const result = check({ runs: clean({ e2e: e2e({ failures: [A], failureIds: ['id-a'] }) }), passedAlone: ['id-a'] })
    expect(result).toMatchObject({ ok: true, flakes: [A], newFailures: [] })
  })

  it('excuses by the re-run only the pair, the one suite that is re-run', () => {
    const result = check({ runs: clean({ 'e2e-dev': e2e({ failures: [A], failureIds: ['id-a'] }) }), passedAlone: ['id-a'] })
    expect(result).toMatchObject({ ok: false, flakes: [], newFailures: [A] })
  })

  it('refuses any other failure', () => {
    for (const suite of ['unit', 'e2e', 'e2e-dev']) {
      const result = check({ runs: clean({ [suite]: e2e({ failures: [A], failureIds: ['id-a'] }) }), passedAlone: ['other'] })
      expect(result).toMatchObject({ ok: false, newFailures: [A] })
    }
  })

  it('does not let one suite’s known list excuse another', () => {
    const result = check({ runs: clean({ unit: run({ failures: ['x > y'] }) }), known: { ...none(), e2e: ['x > y'] } })
    expect(result).toMatchObject({ ok: false, newFailures: ['x > y'] })
  })

  it.each([
    ['missing', undefined],
    ['partial', { scope: 'partial' }],
    ['moved', { moved: true }],
    ['on other code', { fingerprint: 'o'.repeat(64) }],
    ['started before the turn, though it finished after', { startedAt: '2026-12-19T09:59:59.000Z' }],
    ['without a start time', { startedAt: undefined }],
    ['counting failures it does not name', { failed: 1 }],
  ])('refuses a run that is %s, naming the command', (_name, over) => {
    for (const [suite, command] of [['unit', 'npm run test:unit'], ['e2e', 'npm run test:e2e:headless'], ['e2e-dev', 'npm run test:e2e:dev']]) {
      const result = check({ runs: clean({ [suite]: over && e2e(over) }) })
      expect(result.ok).toBe(false)
      expect(result.why).toHaveLength(1)
      expect(result.why[0]).toMatch(new RegExp(`^${suite}: .*Run: ${command}$`))
    }
  })

  it('refuses everything when it is not told when the turn was taken', () => {
    expect(check({ since: undefined }).ok).toBe(false)
  })

  it('judges only the suites it is asked about', () => {
    expect(check({ runs: { unit: run() }, only: ['unit'] }).ok).toBe(true)
  })

  it('lists a known failure as fixed when it ran and did not fail', () => {
    const known = { unit: ['u > gone'], e2e: [A, B], 'e2e-dev': [] }
    expect(check({ known }).fixed).toEqual(['u > gone', A]) // webkit-phone did not run
  })

  it('lists nothing as fixed from a run it refuses', () => {
    const known = { unit: ['u > gone'], e2e: [A], 'e2e-dev': [] }
    const result = check({ runs: clean({ unit: run({ scope: 'partial' }), e2e: e2e({ moved: true }) }), known })
    expect(result.fixed).toEqual([])
  })
})

describe('lane.mjs baseline', () => {
  const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))
  let base
  let restore
  let root
  let app
  let fp

  beforeAll(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'verdict-')))
    restore = isolateGit(base)
    root = makeRepos(join(base, 'root'), { lfs: false })
    app = join(root, 'warpcad')
    writeFiles(app, { 'src/a.js': 'a\n', '.gitignore': 'node_modules/\n.env.*\n.todo-progress/\n' })
    git(app, 'add', '-A')
    git(app, 'commit', '-q', '-m', 'code')
    fp = fingerprintOfCommit('main', { git: (args, input) => execFileSync('git', args, { cwd: app, input, encoding: 'utf8' }) })
  })

  afterAll(() => {
    restore()
    rmSync(base, { recursive: true, force: true })
  })

  const known = join('.agents', 'state', 'known-failures.json')
  const store = (runs) => {
    mkdirSync(join(app, '.todo-progress'), { recursive: true })
    writeFileSync(join(app, '.todo-progress', '_runs.json'), JSON.stringify(runs))
  }
  const stored = (over = {}) => run({ fingerprint: fp, ...over })

  function baseline(cwd = app) {
    const env = { ...process.env }
    for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID']) delete env[key]
    try {
      return { code: 0, out: execFileSync(process.execPath, [CLI, 'baseline'], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }
    } catch (e) {
      return { code: e.status, out: e.stderr }
    }
  }

  beforeEach(() => rmSync(join(root, known), { force: true }))

  it('records the failures of the stored runs on main', () => {
    store({ unit: stored({ failures: ['u > x', 'u > x'] }), e2e: stored({ failures: [A] }), 'e2e-dev': stored({ failures: [B] }) })
    const result = baseline()
    expect(result.code).toBe(0)
    expect(result.out).toContain(A)
    expect(JSON.parse(readFileSync(join(root, known), 'utf8'))).toEqual({ unit: ['u > x'], e2e: [A], 'e2e-dev': [B] })
  })

  it('records no dev failures, and says so, without a usable dev run', () => {
    store({ unit: stored(), e2e: stored(), 'e2e-dev': stored({ fingerprint: 'other', failures: [B] }) })
    const result = baseline()
    expect(result.code).toBe(0)
    expect(result.out).toContain('npm run test:e2e:dev')
    expect(JSON.parse(readFileSync(join(root, known), 'utf8'))['e2e-dev']).toEqual([])
  })

  it.each([
    ['unit', { scope: 'partial' }],
    ['e2e', { fingerprint: 'other' }],
    ['e2e', { moved: true }],
    ['unit', undefined],
  ])('refuses when the stored %s run cannot speak for main (%o)', (suite, over) => {
    store({ unit: stored(), e2e: stored(), [suite]: over && stored(over) })
    const result = baseline()
    expect(result.code).toBe(1)
    expect(result.out).toContain(`${suite}: `)
    expect(() => readFileSync(join(root, known))).toThrow()
  })
})
