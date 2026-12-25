// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Landing website and step23mf tasks: `land check` runs their checks itself, and the website's passing test
// record goes to its main checkout with the work. Each test's setup is in `beforeEach`, which has its own time
// limit, so that each test's limit covers what it asserts while the whole suite loads the machine.
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { pairFor } from '../e2e-rotate.mjs'
import { fingerprint, RUNS_FILE } from '../todo-progress-lib.mjs'
import { claimNext, enterClaim, finishClaim, readClaims } from './claims.mjs'
import { CHECKS, landBegin, landCheck, landFinish, markSiteRow, markStepRow, readTurn, SITE_UNRECORDED } from './landing.mjs'
import { createLanes } from './lanes.mjs'
import { processStart } from './process.mjs'
import { readSiteQueue } from './queue-site.mjs'
import { readStepQueue } from './queue-step.mjs'
import { readState } from './state.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, writeFiles } from './testRepos.js'

// Each case builds git checkouts and runs child processes: seconds with several lanes running (testing-078).
vi.setConfig({ testTimeout: 30_000 })
vi.setConfig({ hookTimeout: 30_000 })
// A synchronous child blocks the worker, where neither limit above can stop it, so it has its own.
const CLI_LIMIT = { timeout: 30_000, killSignal: /** @type {const} */ ('SIGKILL') }

const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))
const HERE = fileURLToPath(new URL('.', import.meta.url))
const SITE = 'warpcad.github.io'
const STEP = 'step23mf'
const RECORD = '.test-record.json'

/** The app's roadmap with ready rows whose ids are also a website task's and a step23mf task's. */
const APP_ROADMAP = `# Roadmap

## Next up

| # | State | Milestone | Task | Model |
|---|---|---|---|---|
| 1 | ▶ Ready | \`FIND\` | [\`core-001\`](core-001-first.md) The first task | sonnet |
| 2 | ▶ Ready | \`FIND\` | [\`build-901\`](build-901-same-id.md) An app task with a website id | sonnet |
| 3 | ▶ Ready | \`FIND\` | [\`3mf-901\`](3mf-901-same-id.md) An app task with a step23mf id | sonnet |
`

let base
let restore
let tmp // the workspace root of one test
let agentsDir

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'landing-site-base-')))
  restore = isolateGit(base)
  for (const other of [SITE, STEP]) {
    const app = join(makeRepos(join(base, other), { lfs: false, repos: ['warpcad', other] }), 'warpcad')
    writeFiles(app, { 'TODO/ROADMAP.md': APP_ROADMAP, 'docs/a.md': 'a page\n' })
    // step23mf's tests run in the app's slot, from the app clone beside them.
    if (other === STEP) for (const f of ['slot.mjs', 'process.mjs', 'workspace.mjs']) cpSync(join(HERE, f), join(app, 'scripts/agents', f))
    git(app, 'add', '-A')
    git(app, 'commit', '-q', '-m', 'app')
  }
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})

/** @type {{ proc: import('node:child_process').ChildProcess, gone: Promise<unknown> }[]} */
let started = []
afterEach(async () => {
  for (const { proc, gone } of started) {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL')
    await gone
  }
  started = []
  if (tmp) rmSync(tmp, { recursive: true, force: true })
})

/** @param {string} name @returns {void} make that fixture this test's main checkouts */
function useFixture(name) {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'landing-site-')))
  cpSync(join(base, name), tmp, { recursive: true })
  agentsDir = join(tmp, '.agents')
}

/** @returns {{ pid: number, start: string }} a process standing in for a Claude session */
function session() {
  const proc = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1e6)'], { stdio: 'ignore' })
  started.push({ proc, gone: new Promise((resolve) => proc.on('exit', resolve)) })
  const start = processStart(proc.pid)
  if (!start) throw new Error('ps cannot see the stand-in session')
  return { pid: proc.pid, start }
}

/** @param {string|null} lane @param {string} repo @returns {import('./workspace.mjs').Workspace} */
const ws = (lane, repo) => ({ agentsDir, root: tmp, lane, repo })

/** @param {string} lane `main` or a numbered lane @param {string} repo @returns {string} */
const folder = (lane, repo) => (lane === 'main' ? join(tmp, repo) : join(agentsDir, lane, repo))

/** @param {string} repo @returns {string} the main checkout's `main` */
const mainOf = (repo) => git(folder('main', repo), 'rev-parse', 'refs/heads/main')

/** In-process tests run one at a time, so the state lock is not needed. */
const lock = async (fn) => fn()

/**
 * Run the CLI as a session would, without what would change what it sees.
 * @param {string} cwd
 * @param {{ pid: number }} owner
 * @param {string[]} args
 * @param {Record<string, string>} [extra] environment
 * @returns {{ code: number, out: string, err: string }}
 */
function cli(cwd, owner, args, extra = {}) {
  const env = { ...process.env, CLAUDE_PID: String(owner.pid), ...extra }
  for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'WARPCAD_LAND_CRASH_AFTER', 'WARPCAD_LAND_POLL_MS']) if (!(key in extra)) delete env[key]
  try {
    return { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...CLI_LIMIT }), err: '' }
  } catch (e) {
    return { code: e.status, out: e.stdout, err: e.stderr }
  }
}

/**
 * Claim the next task of `repo` in a lane, enter it, commit `changes` and mark it finished.
 * @param {string} lane
 * @param {{ pid: number, start: string }} owner
 * @param {string} repo
 * @param {Record<string, Record<string, string>>} changes files per repository
 * @returns {import('./claims.mjs').Claim}
 */
function ready(lane, owner, repo, changes) {
  const result = claimNext({ workspace: ws(lane, repo), owner })
  enterClaim({ workspace: ws(lane, repo), result })
  for (const [r, files] of Object.entries(changes)) {
    writeFiles(folder(lane, r), files)
    git(folder(lane, r), 'add', '-A')
    git(folder(lane, r), 'commit', '-q', '-m', `wip: ${result.claim.id}`)
  }
  return finishClaim({ workspace: ws(lane, repo) })
}

/** @param {string} dir an app checkout @returns {void} store full, clean app runs that start now, on its code */
function storeRuns(dir) {
  const fp = fingerprint({ git: (args, input) => execFileSync('git', args, { cwd: dir, input }).toString('utf8'), exists: (p) => existsSync(join(dir, p)) })
  const at = new Date().toISOString()
  const rec = (extra = {}) => ({ fingerprint: fp, scope: 'full', passed: 10, failed: 0, skipped: 0, failures: [], startedAt: at, at, ...extra })
  writeFiles(dir, { [RUNS_FILE]: `${JSON.stringify({ unit: rec(), e2e: rec({ failureIds: [], projects: pairFor(0) }), 'e2e-dev': rec() })}\n` })
}

/**
 * A runner standing in for `npm run`: every check passes, except the link check's first `checkFails` runs; the
 * website's `test:record` runs its stub, failing when `recordFails`; the app's unit run stores clean runs.
 * @param {string[]} calls each script run, in order
 * @param {{ checkFails?: number, recordFails?: boolean }} [opts]
 * @returns {import('./landing.mjs').Runner}
 */
const runner = (calls, { checkFails = 0, recordFails = false } = {}) => (dir, script) => {
  calls.push(script)
  if (script === 'check' && checkFails-- > 0) return false
  if (script === 'test:unit') storeRuns(dir)
  if (script !== 'test:record') return true
  try {
    execFileSync(process.execPath, ['scripts/test-record.mjs'], { cwd: dir, env: { ...process.env, ...(recordFails ? { TEST_RECORD_FAIL: '1' } : {}) }, stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/** @param {string} lane @param {string} [message] @returns {void} commit the staged squash in each clone holding some */
function commitSquash(lane, message = 'land it') {
  for (const repo of ['warpcad', SITE, STEP]) {
    const dir = folder(lane, repo)
    if (existsSync(dir) && git(dir, 'diff', '--cached', '--name-only')) git(dir, 'commit', '-q', '-s', '-m', message)
  }
}

/** @param {string} lane @param {{ pid: number, start: string }} owner @param {string} repo @returns {Promise<object>} */
const finish = (lane, owner, repo = SITE) => landFinish({ workspace: ws(lane, repo), owner, lock })

/** @param {string} lane @param {{ pid: number, start: string }} owner @param {import('./landing.mjs').Runner} run @returns {Promise<object>} */
const check = (lane, owner, run, repo = SITE) => landCheck({ workspace: ws(lane, repo), owner, lock, run })

/** @param {string} dir @returns {any} the test record there */
const recordIn = (dir) => JSON.parse(readFileSync(join(dir, RECORD), 'utf8'))

describe('a website lane', () => {
  let owner
  let before
  let lane
  let steps // what the commands up to land begin gave, checked in the test
  beforeEach(() => {
    useFixture(SITE)
    owner = session()
    before = mainOf(SITE)
    lane = folder('a1', SITE)
    steps = { create: cli(folder('main', SITE), owner, ['create', '1']) }
    steps.next = cli(lane, owner, ['next'])
    writeFiles(lane, { 'index.md': 'the home page\n' })
    git(lane, 'add', '-A')
    git(lane, 'commit', '-q', '-m', 'wip')
    steps.finished = cli(lane, owner, ['finished'])
    steps.begin = cli(lane, owner, ['land', 'begin'])
  })

  it('claims and lands a task', () => {
    for (const [name, got] of Object.entries(steps)) expect(got.code, `${name}: ${got.err}`).toBe(0)
    expect(JSON.parse(steps.next.out)).toMatchObject({ kind: 'new', claim: { key: 'site-build-901', repo: SITE, files: [`${SITE}/index.md`] } })

    // The website's bookkeeping comes before the check, since its record covers every file.
    mkdirSync(join(lane, 'TODO/done'))
    renameSync(join(lane, 'TODO/FIND-build-901-first.md'), join(lane, 'TODO/done/FIND-build-901-first.md'))
    writeFiles(lane, { 'TODO/ROADMAP.md': '# Roadmap\n\n## Findings queue\n\n| # | State | Milestone | Task | Model |\n|---|---|---|---|---|\n' })
    const checked = cli(lane, owner, ['land', 'check'])
    expect(checked.code, checked.err).toBe(0)
    for (const script of CHECKS[SITE]) expect(checked.out).toContain(`${SITE}: npm run ${script} passed`)
    git(lane, 'add', '-A')
    git(lane, 'commit', '-q', '-s', '-m', 'build-901: land it')
    const done = cli(lane, owner, ['land', 'finish'])
    expect(done.code, done.err).toBe(0)

    const main = folder('main', SITE)
    expect(git(main, 'rev-list', '--count', `${before}..main`)).toBe('1')
    expect(git(main, 'rev-parse', 'main~1')).toBe(before)
    expect(git(main, 'log', '-1', '--format=%ae', 'main')).toBe(APP_EMAIL)
    expect(readFileSync(join(main, 'index.md'), 'utf8')).toBe('the home page\n')
    expect(recordIn(main)).toMatchObject({ tree: git(main, 'rev-parse', 'main^{tree}'), passed: true })
    expect(readClaims(agentsDir)).toEqual([])
    expect(readTurn(agentsDir)).toBeNull()
  })
})

describe('landing a website task', () => {
  let owner
  beforeEach(() => {
    useFixture(SITE)
    createLanes({ root: tmp, count: 1 })
    owner = session()
  })

  describe('with the app half', () => {
    let app
    let before
    let calls
    let waited // the first land finish, refused while the owner's edit is there
    let seen // the main checkouts just after it
    beforeEach(async () => {
      app = folder('main', 'warpcad')
      before = { app: mainOf('warpcad'), site: mainOf(SITE) }
      ready('a1', owner, SITE, { warpcad: { 'docs/a.md': 'the task\n' }, [SITE]: { 'index.md': 'the task\n' } })
      writeFiles(app, { 'docs/a.md': 'the owner, unsaved\n' })
      await landBegin({ workspace: ws('a1', SITE), owner, lock })
      calls = []
      await check('a1', owner, runner(calls))
      commitSquash('a1')
      waited = await finish('a1', owner).catch((e) => e)
      seen = { app: mainOf('warpcad'), site: mainOf(SITE), page: readFileSync(join(app, 'docs/a.md'), 'utf8') }
    })

    it('lands the app half first', async () => {
      expect(calls).toEqual([...CHECKS.warpcad, ...CHECKS[SITE]])
      expect(waited).toMatchObject({ code: 3 })
      expect(seen).toEqual({ app: before.app, site: before.site, page: 'the owner, unsaved\n' })

      git(app, 'checkout', '--', 'docs/a.md')
      const again = claimNext({ workspace: ws('a1', SITE), owner })
      expect(again).toMatchObject({ kind: 'resume', retry: true, claim: { key: 'site-build-901' } })
      enterClaim({ workspace: ws('a1', SITE), result: again })
      await landBegin({ workspace: ws('a1', SITE), owner, lock })
      await check('a1', owner, runner([]))
      commitSquash('a1')
      expect((await finish('a1', owner)).landed).toEqual(['warpcad', SITE])
      expect(readFileSync(join(app, 'docs/a.md'), 'utf8')).toBe('the task\n')
      expect(recordIn(folder('main', SITE)).tree).toBe(git(folder('main', SITE), 'rev-parse', 'main^{tree}'))
    })
  })

  describe('once checked', () => {
    let before
    beforeEach(async () => {
      before = mainOf(SITE)
      ready('a1', owner, SITE, { [SITE]: { 'index.md': 'the task\n' } })
      await landBegin({ workspace: ws('a1', SITE), owner, lock })
    })

    it('refuses a website change after the check', async () => {
      await check('a1', owner, runner([]))
      commitSquash('a1')
      writeFiles(folder('a1', SITE), { 'TODO/ROADMAP.md': 'edited after the check\n' })
      git(folder('a1', SITE), 'commit', '-q', '-am', 'late')
      await expect(finish('a1', owner)).rejects.toThrow(`changed since land check: ${SITE}/TODO/ROADMAP.md: run land check again`)
      expect(mainOf(SITE)).toBe(before)
    })

    it('refuses a tree the commit left out', async () => {
      writeFiles(folder('a1', SITE), { 'notes.txt': 'not for the commit\n' })
      await check('a1', owner, runner([]))
      git(folder('a1', SITE), 'commit', '-q', '-s', '-m', 'only what was staged')
      await expect(finish('a1', owner)).rejects.toThrow(`uncommitted: ${SITE}/notes.txt`)
      rmSync(join(folder('a1', SITE), 'notes.txt'))
      await expect(finish('a1', owner)).rejects.toThrow(`changed since land check: ${SITE}/notes.txt: run land check again`)
      expect(mainOf(SITE)).toBe(before)
    })

    it('a failing website run does not land', async () => {
      writeFiles(folder('main', SITE), { [RECORD]: 'the owner’s record\n' })
      const err = await check('a1', owner, runner([], { recordFails: true })).catch((e) => e)
      expect(err.code).toBe(6)
      expect(err.message).toContain(`${SITE}: npm run test:record failed`)
      expect(readTurn(agentsDir).check).toBeUndefined()
      commitSquash('a1')
      await expect(finish('a1', owner)).rejects.toThrow('run land check first')
      expect(readFileSync(join(folder('main', SITE), RECORD), 'utf8')).toBe('the owner’s record\n')
      expect(mainOf(SITE)).toBe(before)
    })

    it('retries the link check once', async () => {
      const calls = []
      const { lines } = await check('a1', owner, runner(calls, { checkFails: 1 }))
      expect(calls).toEqual(['build', 'check', 'check', 'spdx', 'test:record'])
      expect(lines).toContain(`${SITE}: npm run check failed; it reads the network, so it runs once more`)
      await expect(check('a1', owner, runner([], { checkFails: 2 }))).rejects.toMatchObject({ code: 6 })
    })
  })

  it('bookkeeping alone lands without checks', async () => {
    const before = mainOf(SITE)
    const streak = { streak: [{ key: 'app-core-009', lane: 'a2', repo: 'warpcad', why: 'red', at: new Date().toISOString() }] }
    writeFiles(agentsDir, { 'state/failures.json': JSON.stringify(streak) })
    ready('a1', owner, SITE, { [SITE]: { 'TODO/FIND-build-901-first.md': 'retired\n' } })
    await landBegin({ workspace: ws('a1', SITE), owner, lock })
    const calls = []
    const { lines } = await check('a1', owner, runner(calls))
    expect(calls).toEqual([])
    expect(lines).toContain(SITE_UNRECORDED)
    expect(SITE_UNRECORDED).toBe('site: main has no passing test record now; run npm run test:record there before pushing')
    commitSquash('a1')
    const done = await finish('a1', owner)
    expect(done.lines).toContain(SITE_UNRECORDED)
    expect(git(folder('main', SITE), 'rev-parse', 'main~1')).toBe(before)
    expect(existsSync(join(folder('main', SITE), RECORD))).toBe(false)
    expect(readState(agentsDir, 'state/failures.json', null)).toEqual(streak) // nothing was tested
  })

  it('fail marks the website row, never the app row with the same id', () => {
    ready('a1', owner, SITE, { [SITE]: { 'index.md': 'the task\n' } })
    const appRoadmap = readFileSync(join(folder('main', 'warpcad'), 'TODO/ROADMAP.md'), 'utf8')
    const got = cli(folder('a1', SITE), owner, ['fail', '--why=red'])
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('build-901 is marked ⚠ in TODO/ROADMAP.md on main\nsite: main has no passing test record now')
    expect(readFileSync(join(folder('main', 'warpcad'), 'TODO/ROADMAP.md'), 'utf8')).toBe(appRoadmap)
    const row = readFileSync(join(folder('main', SITE), 'TODO/ROADMAP.md'), 'utf8').split('\n').find((l) => l.includes('build-901'))
    expect(row).toMatch(/^\| 1 \| ⚠ Failed 20\d\d-\d\d-\d\d, branch lane\/site-build-901-1 in lane a1: red \| `FIND` \| \[`build-901`\]/)
    expect(readSiteQueue({ root: tmp })).toEqual([])
    expect(readState(agentsDir, 'state/unmarked.json', {})).toEqual({})
    expect(git(folder('a1', SITE), 'branch', '--show-current')).toBe('main')
  })
})

describe('landing a step23mf task', () => {
  let owner
  let before
  beforeEach(() => {
    useFixture(STEP)
    createLanes({ root: tmp, count: 1 })
    owner = session()
    before = mainOf(STEP)
    ready('a1', owner, STEP, { [STEP]: { 'src/a.js': 'the task\n' } })
  })

  it('step23mf lands after its checks', async () => {
    await landBegin({ workspace: ws('a1', STEP), owner, lock })
    const checked = cli(folder('a1', STEP), owner, ['land', 'check'])
    expect(checked.code, checked.err).toBe(0)
    expect(checked.out).toContain(`${STEP}: npm run typecheck passed\n${STEP}: npm run test passed`)
    const log = readFileSync(join(agentsDir, 'state/slot-log.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(log).toContainEqual(expect.objectContaining({ label: 'step', lane: 'a1', repo: STEP }))
    commitSquash('a1')
    expect((await finish('a1', owner, STEP)).landed).toEqual([STEP])
    expect(git(folder('main', STEP), 'rev-parse', 'main~1')).toBe(before)
    expect(readFileSync(join(folder('main', STEP), 'src/a.js'), 'utf8')).toBe('the task\n')
  })

  it('fail marks the step23mf row blocked, never the app row with the same id', () => {
    const appRoadmap = readFileSync(join(folder('main', 'warpcad'), 'TODO/ROADMAP.md'), 'utf8')
    const got = cli(folder('a1', STEP), owner, ['fail', '--why=red'])
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('3mf-901 is marked ⚠ in TODO/ROADMAP.md on main')
    expect(readFileSync(join(folder('main', 'warpcad'), 'TODO/ROADMAP.md'), 'utf8')).toBe(appRoadmap)
    const [task] = readStepQueue({ root: tmp })
    expect(task.problem).toMatch(/^needs the owner: the roadmap row says The first task \(\*\*blocked:\*\* ⚠ Failed 20.*, branch lane\/step-3mf-901-1 in lane a1: red\)$/)
  })

  it('an owed step23mf mark is forgotten once the row is marked by hand', () => {
    const main = folder('main', STEP)
    const roadmap = readFileSync(join(main, 'TODO/ROADMAP.md'), 'utf8')
    writeFiles(main, { 'TODO/ROADMAP.md': `${roadmap}\nthe owner's edit\n` })
    const got = cli(folder('a1', STEP), owner, ['fail', '--why=red'], { WARPCAD_LAND_POLL_MS: '10' })
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('the ⚠ mark for 3mf-901 was not made')
    expect(Object.keys(readState(agentsDir, 'state/unmarked.json', {}))).toEqual(['step-3mf-901'])
    writeFiles(main, { 'TODO/ROADMAP.md': roadmap.replace('| The first task |', '| The first task (**blocked:** ⚠ Failed by hand) |') })
    git(main, 'commit', '-q', '-am', 'mark it by hand')
    expect(cli(folder('a1', STEP), owner, ['next']).code).toBe(5)
    expect(readState(agentsDir, 'state/unmarked.json', {})).toEqual({})
  })
})

describe('marking a failed row', () => {
  it('marks only the ready website queue row, keeping its cells', () => {
    const text = '# R\n\n## Findings queue\n\n| # | State | M | Task | Model |\n|---|---|---|---|---|\n| 1 | ▶ Ready | `F` | [`docs-1`](a.md) A | sonnet |\n| 2 | ⏳ Waits on 1 | `F` | [`docs-2`](b.md) B | sonnet |\n\n## Open tasks\n\n| 9 | ▶ Ready | `F` | [`docs-2`](b.md) B | sonnet |\n'
    const { text: marked } = markSiteRow(text, 'docs-1', '⚠ Failed')
    expect(marked).toBe(text.replace('| 1 | ▶ Ready |', '| 1 | ⚠ Failed |'))
    expect(markSiteRow(text, 'docs-2', '⚠')).toEqual({ why: 'no ▶ Ready Findings queue row for docs-2' })
  })

  it('marks the Open tasks row State too, as /run-todos says', () => {
    const text = [
      '## Findings queue', '', '| # | State | Milestone | Task | Model |', '|---|---|---|---|---|',
      '| 186 | ▶ Ready | `FIND` | [`build-048`](FIND-build-048-x.md) X | sonnet |', '',
      '## Open tasks', '', '| Task | Kind | Priority | Model | State |', '|---|---|---|---|---|',
      '| [`build-048`](FIND-build-048-x.md) X | feature | high | sonnet | ▶ Ready (Next up row 186) |',
      '| [`build-049`](FIND-build-049-y.md) Y | finding | medium | sonnet | ▶ Ready (Next up row 187) |', '',
      '## Dependencies', '', '| ID | Task |', '|---|---|', '| `build-048` | X |', '',
    ].join('\n')
    const { text: marked } = markSiteRow(text, 'build-048', '⚠ Failed 2026-12-19, branch b in lane a1: red')
    expect(marked).toBe(
      text
        .replace('| 186 | ▶ Ready |', '| 186 | ⚠ Failed 2026-12-19, branch b in lane a1: red |')
        .replace('| sonnet | ▶ Ready (Next up row 186) |', '| sonnet | ⚠ Failed 2026-12-19, branch b in lane a1: red |'),
    )
  })

  it('marks a step23mf row once, in the first table only', () => {
    const text = '# R\n\n| Order | Id | M | Depends on | Task |\n|---|---|---|---|---|\n| 1 | cli-1 | M1 | — | Do it |\n| 2 | cli-2 | M1 | — | Ask (**needs user:** x) |\n\n| Order | Id | M | Depends on | Task |\n|---|---|---|---|---|\n| 3 | cli-3 | M1 | — | Later |\n'
    expect(markStepRow(text, 'cli-1', '⚠ Failed').text).toBe(text.replace('| Do it |', '| Do it (**blocked:** ⚠ Failed) |'))
    expect(markStepRow(text, 'cli-2', '⚠')).toEqual({ why: 'the row for cli-2 is already marked for the owner' })
    expect(markStepRow(text, 'cli-3', '⚠')).toEqual({ why: 'no row for cli-3 in the first table' })
  })
})
