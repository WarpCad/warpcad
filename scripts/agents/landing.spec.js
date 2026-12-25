// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { pairFor, readIndex, sharedRotation, writeIndex } from '../e2e-rotate.mjs'
import { fingerprint, readRuns, RUNS_FILE } from '../todo-progress-lib.mjs'
import { claimNext, enterClaim, failClaim, finishClaim, readClaims } from './claims.mjs'
import { staleCounts, staleWaits } from '../roadmap-waits.mjs'
import { freshRerun, landAbort, landBegin, landCheck, landFinish, ledger, markRows, readTurn } from './landing.mjs'
import { createLanes } from './lanes.mjs'
import { processStart } from './process.mjs'
import { readState, writeState } from './state.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, PICTURE, writeFiles } from './testRepos.js'

// Each case builds git checkouts and runs child processes: seconds with several lanes running (testing-078).
vi.setConfig({ testTimeout: 30_000 })
vi.setConfig({ hookTimeout: 30_000 })
// A synchronous child blocks the worker, where neither limit above can stop it, so it has its own.
const CLI_LIMIT = { timeout: 30_000, killSignal: /** @type {const} */ ('SIGKILL') }

const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))
const CHECKER = fileURLToPath(new URL('../roadmap-waits.mjs', import.meta.url))

/** A roadmap in the real file's format: the summary row, Next up, All open work and Findings (open rows). */
const ROADMAP = `# Roadmap

## Next up — recommended TODOs

| Table | Rows | Notes |
|---|---|---|
| [Findings](#findings-open-rows) | 2 queued (ready) + 1 waiting | The runner's queue: \`core-001\`, \`core-002\`. |

| # | State | Milestone | Task | Model |
|---|---|---|---|---|
| 1 | ▶ Ready | \`FIND\` | [\`core-001\`](core-001-first.md) The first task | sonnet |
| 2 | ▶ Ready | \`FIND\` | [\`core-002\`](core-002-second.md) The second task | sonnet |
| 3 | ⏳ Waits on 1 | \`FIND\` | [\`core-003\`](core-003-third.md) The third task | sonnet |

## All open work

| Task | Kind | Severity | Model | State |
|---|---|---|---|---|
| [\`core-001\`](core-001-first.md) The first task | finding | low | sonnet | ▶ Ready (Next up row 1) |
| [\`core-002\`](core-002-second.md) The second task | finding | low | sonnet | ▶ Ready (Next up row 2) |

## Open milestones

### Findings (open rows)

| Id | Title | Kind | Depends | Rows |
|---|---|---|---|---|
| \`core-001\` | The first task | Finding | — | none |
| \`core-002\` | The second task | Finding | — | none |
`

/**
 * Run \`npm run roadmap:check\`'s script on a checkout.
 * @param {string} dir
 * @returns {{ code: number, err: string }}
 */
function roadmapCheck(dir) {
  try {
    execFileSync(process.execPath, [CHECKER], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    return { code: 0, err: '' }
  } catch (e) {
    return { code: e.status, err: e.stderr }
  }
}

let base
let restore
let tmp // the workspace root of one test
let agentsDir

/**
 * Main checkouts made once and copied for each test: two tasks in the app, a ledger file the owner may edit.
 * @param {string} name
 * @param {Parameters<typeof makeRepos>[1]} opts
 * @returns {void}
 */
function fixture(name, opts) {
  const app = join(makeRepos(join(base, name), opts), 'warpcad')
  writeFiles(app, {
    'TODO/ROADMAP.md': ROADMAP,
    'TODO/core-002-second.md': '# core-002\n\n## Affected files\n\n- `src/b.js`\n',
    'ledger.md': 'ledger\n',
    'src/a.js': 'a\n',
    'src/b.js': 'b\n',
  })
  git(app, 'add', '-A')
  git(app, 'commit', '-q', '-m', 'two tasks')
}

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'landing-base-')))
  restore = isolateGit(base)
  // No LFS except where pictures are on trial: git-lfs runs on every checkout and commit.
  fixture('app', { lfs: false, repos: ['warpcad', 'warpcad-native'] })
  fixture('lfs', { repos: ['warpcad'] })
  fixture('all', { lfs: false })
  fixture('site', { lfs: false, repos: ['warpcad', 'warpcad.github.io'] })
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})

/** @type {{ proc: import('node:child_process').ChildProcess, gone: Promise<unknown> }[]} */
let started = []
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'landing-')))
  cpSync(join(base, 'app'), tmp, { recursive: true })
  agentsDir = join(tmp, '.agents')
})
afterEach(async () => {
  for (const { proc, gone } of started) {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL')
    await gone
  }
  started = []
  rmSync(tmp, { recursive: true, force: true })
})

/** @param {string} name @returns {void} make that fixture this test's main checkouts */
function useFixture(name) {
  rmSync(tmp, { recursive: true, force: true })
  cpSync(join(base, name), tmp, { recursive: true })
}

/**
 * A process standing in for a Claude session.
 * @returns {{ pid: number, start: string, kill: () => Promise<void> }}
 */
function session() {
  const proc = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1e6)'], { stdio: 'ignore' })
  const gone = new Promise((resolve) => proc.on('exit', resolve))
  started.push({ proc, gone })
  const start = processStart(proc.pid)
  if (!start) throw new Error('ps cannot see the stand-in session')
  return {
    pid: proc.pid,
    start,
    kill: async () => {
      proc.kill('SIGKILL')
      await gone
    },
  }
}

/** @param {{ pid: number, start: string }} s @returns {{ pid: number, start: string }} */
const ownerOf = (s) => ({ pid: s.pid, start: s.start })

/** @param {string|null} lane @param {string} [repo] @returns {import('./workspace.mjs').Workspace} */
const ws = (lane, repo = 'warpcad') => ({ agentsDir, root: tmp, lane, repo })

/** @param {string} lane `main` or a numbered lane @param {string} [repo] @returns {string} */
const folder = (lane, repo = 'warpcad') => (lane === 'main' ? join(tmp, repo) : join(agentsDir, lane, repo))

/** In-process tests run one at a time, so the state lock is not needed. */
const lock = async (fn) => fn()

/** @param {string[]} [calls] @returns {(dir: string, script: string) => boolean} checks that pass, noting each script */
const passes = (calls = []) => (dir, script) => {
  calls.push(script)
  return true
}

/** @param {string} key @returns {any} */
const stored = (key) => readState(agentsDir, `claims/${key}.json`, null)

/** @param {string} repo @returns {string} the main checkout's `main` */
const mainOf = (repo = 'warpcad') => git(folder('main', repo), 'rev-parse', 'refs/heads/main')

/** @returns {Record<string, string|undefined>} the environment without what would change what the CLI sees */
function cleanEnv() {
  const env = { ...process.env }
  for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID', 'WARPCAD_LAND_CRASH_AFTER', 'WARPCAD_LAND_POLL_MS']) delete env[key]
  return env
}

/**
 * Run the CLI as a session would.
 * @param {string} cwd
 * @param {{ pid: number }} owner
 * @param {string[]} args
 * @param {Record<string, string>} [extra] environment
 * @returns {{ code: number, out: string, err: string }}
 */
function cli(cwd, owner, args, extra = {}) {
  const env = { ...cleanEnv(), CLAUDE_PID: String(owner.pid), ...extra }
  try {
    return { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...CLI_LIMIT }), err: '' }
  } catch (e) {
    return { code: e.status, out: e.stdout, err: e.stderr }
  }
}

/**
 * Claim the next task in a lane, enter it, commit `changes` and mark it finished.
 * @param {string} lane
 * @param {{ pid: number, start: string }} owner
 * @param {Record<string, Record<string, string>>} [changes] files per repository
 * @returns {import('./claims.mjs').Claim}
 */
function ready(lane, owner, changes = { warpcad: { 'src/a.js': 'a changed\n' } }) {
  const result = claimNext({ workspace: ws(lane), owner: ownerOf(owner) })
  enterClaim({ workspace: ws(lane), result })
  for (const [repo, files] of Object.entries(changes)) {
    writeFiles(folder(lane, repo), files)
    git(folder(lane, repo), 'add', '-A')
    git(folder(lane, repo), 'commit', '-q', '-m', `wip: ${result.claim.id}`)
  }
  return finishClaim({ workspace: ws(lane) })
}

/**
 * Store full, clean app runs that start now, on the code in `dir`.
 * @param {string} dir an app checkout
 * @param {object} [over] suites to replace
 * @returns {string} the fingerprint
 */
function storeRuns(dir, over = {}) {
  const fp = fingerprint({ git: (args, input) => execFileSync('git', args, { cwd: dir, input }).toString('utf8'), exists: (p) => existsSync(join(dir, p)) })
  const at = new Date().toISOString()
  const rec = (extra = {}) => ({ fingerprint: fp, scope: 'full', passed: 10, failed: 0, skipped: 0, failures: [], startedAt: at, at, ...extra })
  const runs = { unit: rec(), e2e: rec({ failureIds: [], projects: pairFor(0) }), 'e2e-dev': rec(), ...over }
  for (const r of Object.values(over)) Object.assign(r, { fingerprint: fp, startedAt: r.startedAt ?? at, at: r.at ?? at })
  writeFiles(dir, { [RUNS_FILE]: `${JSON.stringify(runs)}\n` })
  return fp
}

/** @param {string} lane @returns {void} commit the squashed work in each clone that has some */
function commitSquash(lane) {
  for (const repo of ['warpcad', 'warpcad-native', 'warpcad.github.io', 'step23mf']) {
    const dir = folder(lane, repo)
    if (!existsSync(dir)) continue
    git(dir, 'add', '-A')
    if (git(dir, 'diff', '--cached', '--name-only')) git(dir, 'commit', '-q', '-s', '-m', 'core-001: land it')
  }
}

/**
 * Take a lane's finished task to the point where `land finish` runs: begin, store runs, check, commit.
 * @param {string} lane
 * @param {{ pid: number, start: string }} owner
 * @param {{ changes?: Record<string, Record<string, string>>, run?: (dir: string, script: string) => boolean, runs?: object }} [opts]
 * @returns {Promise<{ claim: import('./claims.mjs').Claim, check: { lines: string[], trailer: string[] } }>}
 */
async function landed(lane, owner, { changes, run = passes(), runs } = {}) {
  const claim = ready(lane, owner, changes)
  await landBegin({ workspace: ws(lane), owner: ownerOf(owner), lock })
  storeRuns(folder(lane), runs)
  const check = await landCheck({ workspace: ws(lane), owner: ownerOf(owner), lock, run })
  commitSquash(lane)
  return { claim, check }
}

/** @param {string} lane @returns {Promise<object>} */
const finish = (lane, owner) => landFinish({ workspace: ws(lane), owner: ownerOf(owner), lock })

/**
 * Commit a file in a lane clone after the check, expect `land finish` to refuse it, and take it back.
 * @param {string} repo
 * @param {string} file
 * @param {{ pid: number, start: string }} owner
 * @returns {Promise<void>}
 */
async function refusedAfterCheck(repo, file, owner) {
  const dir = folder('a1', repo)
  writeFiles(dir, { [file]: 'late\n' })
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'after the check')
  await expect(finish('a1', owner), `${repo}/${file}`).rejects.toThrow(`changed since land check: ${repo}/${file}`)
  git(dir, 'reset', '-q', '--keep', 'HEAD~1')
}

describe('land', () => {
  it('lands a task as one commit', () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const before = mainOf()
    ready('a1', owner, { warpcad: { 'src/a.js': 'a changed\n' } })
    writeFiles(folder('a1'), { 'src/a.js': 'a changed again\n' })
    git(folder('a1'), 'commit', '-q', '-am', 'wip: core-001 again')

    const begun = cli(folder('a1'), owner, ['land', 'begin'])
    expect(begun.code, begun.err).toBe(0)
    expect(begun.out).toContain('squashed to staged changes: warpcad')
    storeRuns(folder('a1'))
    const checked = cli(folder('a1'), owner, ['land', 'check'])
    expect(checked.code, checked.err).toBe(0)
    expect(checked.out).toContain('warpcad: npm run typecheck passed')
    commitSquash('a1')
    const done = cli(folder('a1'), owner, ['land', 'finish'])
    expect(done.code, done.err).toBe(0)

    expect(git(folder('main'), 'rev-list', '--count', `${before}..main`)).toBe('1')
    expect(git(folder('main'), 'rev-parse', 'main~1')).toBe(before)
    expect(git(folder('main'), 'log', '-1', '--format=%ae', 'main')).toBe(APP_EMAIL)
    expect(readFileSync(join(folder('main'), 'src/a.js'), 'utf8')).toBe('a changed again\n')
    expect(readClaims(agentsDir)).toEqual([])
    expect(readTurn(agentsDir)).toBeNull()
    for (const repo of ['warpcad', 'warpcad-native']) expect(git(folder('a1', repo), 'branch', '--show-current')).toBe('main')
  })

  it("keeps the owner's uncommitted edit", async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const before = mainOf()
    await landed('a1', owner, { changes: { warpcad: { 'ledger.md': 'the task\n', 'src/a.js': 'a changed\n' } } })
    writeFiles(folder('main'), { 'ledger.md': 'the owner, unsaved\n' })

    const got = cli(folder('a1'), owner, ['land', 'finish'])
    expect(got.code, got.err).toBe(3)
    expect(got.err).toContain('warpcad/ledger.md')
    expect(readFileSync(join(folder('main'), 'ledger.md'), 'utf8')).toBe('the owner, unsaved\n')
    expect(mainOf()).toBe(before)
    expect(stored('app-core-001')).toMatchObject({ state: 'waiting', blockedBy: ['warpcad/ledger.md'], landed: [] })
    expect(readTurn(agentsDir)).toBeNull()
    expect(git(folder('a1'), 'branch', '--show-current')).toBe('main')
  })

  it('lands beside an unrelated uncommitted edit', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    await landed('a1', owner)
    writeFiles(folder('main'), { 'src/b.js': 'the owner\n', 'staged.txt': 'staged\n', 'loose.txt': 'loose\n' })
    git(folder('main'), 'add', 'staged.txt')
    const status = git(folder('main'), 'status', '--porcelain')

    await finish('a1', owner)
    expect(readFileSync(join(folder('main'), 'src/a.js'), 'utf8')).toBe('a changed\n')
    expect(readFileSync(join(folder('main'), 'src/b.js'), 'utf8')).toBe('the owner\n')
    expect(git(folder('main'), 'status', '--porcelain')).toBe(status)
    expect(readClaims(agentsDir)).toEqual([])
  })

  it('reports a conflict and keeps the turn', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const claim = ready('a1', owner)
    writeFiles(folder('main'), { 'src/a.js': 'the owner, committed\n' })
    git(folder('main'), 'commit', '-q', '-am', 'owner change')

    const err = await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock }).catch((e) => e)
    expect(err.code).toBe(2)
    expect(err.message).toContain('warpcad/src/a.js')
    expect(readTurn(agentsDir)).toMatchObject({ lane: 'a1', key: 'app-core-001' })

    await landAbort({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(claim.shas.warpcad)
    expect(git(folder('a1'), 'branch', '--show-current')).toBe(claim.branch)
    expect(git(folder('a1'), 'status', '--porcelain')).toBe('')
    expect(readTurn(agentsDir)).toBeNull()
    expect(stored('app-core-001').state).toBe('finished')
  })

  it("frees a dead session's turn at once", async () => {
    createLanes({ root: tmp, count: 1 })
    const dead = session()
    writeState(agentsDir, 'locks/turn.json', { lane: 'a2', repo: 'warpcad', owner: ownerOf(dead), key: 'app-core-002', since: new Date().toISOString() })
    await dead.kill()
    const owner = session()
    const before = mainOf()
    ready('a1', owner)
    const { turn } = await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    expect(turn).toMatchObject({ lane: 'a1', key: 'app-core-001' })
    expect(mainOf()).toBe(before)
  })

  it('refuses without the claim', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    await landed('a1', owner)
    writeState(agentsDir, 'claims/app-core-001.json', { ...stored('app-core-001'), lane: 'a2' }) // adopted by a2
    const before = mainOf()
    await expect(finish('a1', owner)).rejects.toThrow('now belongs to lane a2')
    await expect(landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })).rejects.toThrow('holds no task to land')
    expect(mainOf()).toBe(before)
  })

  it('refuses to finish unchecked work in the app outside TODO/ and chat/', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    await landed('a1', owner)
    const before = mainOf()
    await refusedAfterCheck('warpcad', 'src/late.js', owner)
    await refusedAfterCheck('warpcad', 'docs/late.md', owner)
    expect(mainOf()).toBe(before)

    writeFiles(folder('a1'), { 'TODO/core-001-first.md': 'done\n', 'chat/post.md': 'a post\n' })
    git(folder('a1'), 'add', '-A')
    git(folder('a1'), 'commit', '-q', '-m', 'bookkeeping after the check')
    await finish('a1', owner)
    expect(readFileSync(join(folder('main'), 'chat/post.md'), 'utf8')).toBe('a post\n')
  })

  it('refuses when the main checkout is on another branch', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    await landed('a1', owner)
    const before = mainOf()
    git(folder('main'), 'switch', '-q', '-c', 'owner-branch')
    await expect(finish('a1', owner)).rejects.toThrow('on owner-branch, not main')
    expect(mainOf()).toBe(before)
    expect(git(folder('main'), 'rev-parse', 'HEAD')).toBe(before)
    expect(stored('app-core-001').landed).toEqual([])
    expect(readTurn(agentsDir)).toMatchObject({ lane: 'a1' })
  })

  it('moves the rotation and the known list on', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    // No shared rotation yet: it carries on from the app main checkout's own.
    writeIndex(5, pairFor(4), join(folder('main'), '.todo-progress', '_e2e-rotation.json'))
    writeState(agentsDir, 'state/known-failures.json', { unit: ['shared name', 'still red'], e2e: ['shared name'], 'e2e-dev': [] })
    const { check } = await landed('a1', owner, {
      runs: {
        unit: { scope: 'full', passed: 9, failed: 1, skipped: 0, failures: ['still red'] },
        e2e: { scope: 'full', passed: 9, failed: 1, skipped: 0, failures: ['shared name'], failureIds: ['id-1'], projects: pairFor(5) },
      },
    })
    expect(check.trailer).toEqual(['Known-failures: still red', 'Known-failures: shared name'])
    await finish('a1', owner)
    expect(readIndex(sharedRotation(agentsDir))).toBe(6)
    // Pruned per suite: the unit run passed `shared name`, the e2e run did not.
    expect(readState(agentsDir, 'state/known-failures.json', null)).toEqual({ unit: ['still red'], e2e: ['shared name'], 'e2e-dev': [] })
  })

  it('copies the test record', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    await landed('a1', owner)
    await finish('a1', owner)
    const dir = folder('main')
    const fp = fingerprint({ git: (args, input) => execFileSync('git', args, { cwd: dir, input }).toString('utf8'), exists: (p) => existsSync(join(dir, p)) })
    const runs = readRuns(join(dir, RUNS_FILE))
    for (const suite of ['unit', 'e2e', 'e2e-dev']) expect(runs[suite]?.fingerprint, suite).toBe(fp)
    expect(readState(agentsDir, 'state/failures.json', null)).toEqual({ streak: [] }) // a tested landing resets it
  })

  it('needs no test run for bookkeeping', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    // A landing of bookkeeping alone says nothing about main, so the failure streak stays.
    const streak = { streak: [{ key: 'app-core-009', lane: 'a2', repo: 'warpcad', why: 'red', at: new Date().toISOString() }] }
    writeState(agentsDir, 'state/failures.json', streak)
    ready('a1', owner, { warpcad: { 'TODO/core-001-first.md': 'done\n', 'chat/post.md': 'a post\n' } })
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    const calls = []
    const { lines } = await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes(calls) })
    expect(calls).toEqual(['roadmap:check'])
    expect(lines.join('\n')).toContain('no test run is needed')
    commitSquash('a1')
    const before = mainOf()
    await finish('a1', owner)
    expect(git(folder('main'), 'rev-parse', 'main~1')).toBe(before)
    expect(existsSync(sharedRotation(agentsDir))).toBe(false) // no pair ran, so the rotation stays
    expect(readState(agentsDir, 'state/failures.json', null)).toEqual(streak)
  })

  it('never rewrites a main checkout', async () => {
    const owner = session()
    const main = ws(null)
    expect(claimNext({ workspace: main, owner: ownerOf(owner) }).kind).toBe('new')
    writeFiles(folder('main'), { 'ledger.md': 'the owner\n', 'staged.txt': 'staged\n', 'loose.txt': 'loose\n' })
    git(folder('main'), 'add', 'staged.txt')
    const look = () => [git(folder('main'), 'status', '--porcelain'), git(folder('main'), 'branch', '--show-current'), git(folder('main'), 'rev-parse', 'HEAD'), git(folder('main'), 'diff', '--cached')]
    const before = look()

    await landBegin({ workspace: main, owner: ownerOf(owner), lock })
    expect(look()).toEqual(before)
    storeRuns(folder('main'))
    await landCheck({ workspace: main, owner: ownerOf(owner), lock, run: passes() })
    await landFinish({ workspace: main, owner: ownerOf(owner), lock })
    expect(look()).toEqual(before)
    expect(readClaims(agentsDir)).toEqual([])
    expect(readTurn(agentsDir)).toBeNull()
  })

  it('commits only the named paths', async () => {
    const owner = session()
    writeFiles(folder('main'), { 'ledger.md': 'answered\n', 'TODO/ROADMAP.md': 'staged by the owner\n', 'src/b.js': 'edited by the owner\n' })
    git(folder('main'), 'add', 'TODO/ROADMAP.md')
    writeFileSync(join(tmp, 'message.txt'), 'owner: record an answer\n')
    const got = cli(folder('main'), owner, ['ledger', '--message-file=../message.txt', '--', 'ledger.md'])
    expect(got.code, got.err).toBe(0)
    expect(git(folder('main'), 'show', '--name-only', '--format=', 'HEAD')).toBe('ledger.md')
    expect(git(folder('main'), 'log', '-1', '--format=%B')).toContain('Signed-off-by: Test Owner')
    expect(git(folder('main'), 'status', '--porcelain')).toBe('M  TODO/ROADMAP.md\n M src/b.js')
    expect(readTurn(agentsDir)).toBeNull()

    // A session that holds the turn keeps it.
    claimNext({ workspace: ws(null), owner: ownerOf(owner) })
    await landBegin({ workspace: ws(null), owner: ownerOf(owner), lock })
    writeFiles(folder('main'), { 'ledger.md': 'answered twice\n' })
    await ledger({ workspace: ws(null), owner: ownerOf(owner), lock, cwd: folder('main'), messageFile: '../message.txt', paths: ['ledger.md'] })
    expect(readTurn(agentsDir)).toMatchObject({ key: 'app-core-001' })
  })

  it('fail frees the turn its task holds and marks the row on main', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const before = mainOf()
    const claim = ready('a1', owner)
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    commitSquash('a1')
    const got = cli(folder('a1'), owner, ['fail', '--why=red | at landing'])
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('the landing turn is free')
    expect(got.out).toContain('core-001 is marked ⚠')
    expect(readTurn(agentsDir)).toBeNull()
    expect(git(folder('a1'), 'branch', '--show-current')).toBe('main')
    expect(git(folder('main'), 'rev-parse', 'main~1')).toBe(before)
    expect(git(folder('main'), 'show', '--name-only', '--format=', 'main')).toBe('TODO/ROADMAP.md')
    const row = readFileSync(join(folder('main'), 'TODO/ROADMAP.md'), 'utf8').split('\n').find((l) => l.startsWith('| 1 |'))
    expect(row.startsWith('| 1 | ⚠ Failed 20')).toBe(true)
    expect(row).toContain(`, branch ${claim.branch} in lane a1: red / at landing | \`FIND\` | [\`core-001\`]`)
    expect(readState(agentsDir, 'state/failures.json', null).streak).toHaveLength(1) // the mark resets nothing
    expect(readState(agentsDir, 'state/unmarked.json', {})).toEqual({}) // marked: nothing for next to pass over
    expect(roadmapCheck(folder('main'))).toEqual({ code: 0, err: '' })
    expect(roadmapCheck(folder('a1'))).toEqual({ code: 0, err: '' })
  })

  it('fail marks the row in a main checkout by path, leaving other edits alone', async () => {
    const owner = session()
    claimNext({ workspace: ws(null), owner: ownerOf(owner) })
    writeFiles(folder('main'), { 'ledger.md': 'the owner\n', 'staged.txt': 'staged\n' })
    git(folder('main'), 'add', 'staged.txt')
    const status = git(folder('main'), 'status', '--porcelain')
    const before = mainOf()
    const got = cli(folder('main'), owner, ['fail', '--why=red'])
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('core-001 is marked ⚠')
    expect(git(folder('main'), 'rev-parse', 'main~1')).toBe(before)
    expect(git(folder('main'), 'show', '--name-only', '--format=', 'main')).toBe('TODO/ROADMAP.md')
    expect(git(folder('main'), 'status', '--porcelain')).toBe(status)
    expect(roadmapCheck(folder('main'))).toEqual({ code: 0, err: '' })
    expect(readTurn(agentsDir)).toBeNull()
  })

  it('fail waits a bounded time for the turn, and leaves no commit when the mark cannot land', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const other = session()
    const before = mainOf()
    ready('a1', owner)
    writeState(agentsDir, 'locks/turn.json', { lane: 'a2', repo: 'warpcad', owner: ownerOf(other), key: 'app-core-002', since: new Date().toISOString() })
    const waited = cli(folder('a1'), owner, ['fail', '--why=red'], { WARPCAD_FAIL_WAIT_MS: '300', WARPCAD_LAND_POLL_MS: '50' })
    expect(waited.code, waited.err).toBe(0)
    expect(waited.out).toContain('was not made (the landing turn stayed with a2/warpcad (app-core-002')
    expect(readTurn(agentsDir)).toMatchObject({ lane: 'a2' }) // not taken from its live holder
    expect(readState(agentsDir, 'state/unmarked.json', {})).toMatchObject({ 'app-core-001': { id: 'core-001', lane: 'a1', why: 'red' } })

    // Now the fast-forward itself fails, after the lane committed the mark: the commit goes again.
    rmSync(join(agentsDir, 'locks/turn.json'))
    // core-001's row is still ▶ Ready, unmarked, so next passes over it.
    expect(ready('a1', owner, { warpcad: { 'src/b.js': 'b changed\n' } }).key).toBe('app-core-002')
    writeFileSync(join(folder('main'), '.git', 'index.lock'), '')
    const refused = cli(folder('a1'), owner, ['fail', '--why=red again'])
    rmSync(join(folder('main'), '.git', 'index.lock'))
    expect(refused.code, refused.err).toBe(0)
    expect(refused.out).toContain('was not made (the fast-forward was refused')
    expect(refused.out).toContain('two failures in a row')
    expect(mainOf()).toBe(before)
    expect(git(folder('a1'), 'rev-parse', 'main')).toBe(before)
    expect(git(folder('a1'), 'status', '--porcelain')).toBe('')
    expect(readTurn(agentsDir)).toBeNull()
  })

  it("fail leaves the roadmap alone while the owner is editing it", async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const before = mainOf()
    ready('a1', owner)
    writeFiles(folder('main'), { 'TODO/ROADMAP.md': 'the owner, unsaved\n' })
    const got = cli(folder('a1'), owner, ['fail', '--why=red'])
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('was not made (the owner has uncommitted edits to warpcad/TODO/ROADMAP.md)')
    expect(mainOf()).toBe(before)
    expect(readFileSync(join(folder('main'), 'TODO/ROADMAP.md'), 'utf8')).toBe('the owner, unsaved\n')
    expect(git(folder('a1'), 'rev-parse', 'main')).toBe(before)
    expect(readTurn(agentsDir)).toBeNull()
  })

  it('marks a failed task so that roadmap:check still passes', () => {
    const problems = (md) => [...staleWaits(md), ...staleCounts(md)]
    expect(problems(ROADMAP)).toEqual([])
    const { text } = markRows(ROADMAP, 'core-001', '⚠ Failed 2026-12-19, branch lane/app-core-001-1 in lane a2: red')
    expect(problems(text)).toEqual([])
    const lines = text.split('\n')
    expect(lines).toContain('| 1 | ⚠ Failed 2026-12-19, branch lane/app-core-001-1 in lane a2: red | `FIND` | [`core-001`](core-001-first.md) The first task | sonnet |')
    expect(lines).toContain('| ⚠ [`core-001`](core-001-first.md) The first task | finding | low | sonnet | ▶ Ready (Next up row 1) |')
    expect(lines).toContain('| ⚠ `core-001` | The first task | Finding | — | none |')
    expect(lines.find((l) => l.startsWith('| [Findings]'))).toContain('| 1 queued (ready) + 1 waiting |')
    expect(lines.filter((l) => l.includes('core-002')).every((l) => !l.includes('⚠'))).toBe(true)
    expect(markRows(ROADMAP, 'core-003', '⚠')).toEqual({ why: 'no ▶ Ready Next up row for core-003' })
    // A roadmap that already fails the check is marked without adding to its problems.
    const broken = ROADMAP.replace('| `core-001` | The first task', '| `core-009` | The first task')
    expect(problems(markRows(broken, 'core-002', '⚠').text)).toEqual(problems(broken))
  })

  it("marks the real roadmap's first ready task without breaking roadmap:check", () => {
    const real = git(join(fileURLToPath(new URL('../..', import.meta.url))), 'show', 'HEAD:TODO/ROADMAP.md')
    const problems = (md) => [...staleWaits(md), ...staleCounts(md)]
    const id = real.match(/^\|\s*\d+\s*\|\s*▶ Ready[^|]*\|[^|]*\|\s*\[`([a-z]+-\d+[a-z]?)`\]/m)?.[1]
    if (!id || problems(real).length) return // nothing to try on this roadmap
    const marked = markRows(real, id, '⚠ Failed 2026-12-19, branch lane/app-x-1 in lane a1: red')
    expect(marked.why).toBeUndefined()
    expect(problems(marked.text)).toEqual([])
  })

  it('checks only what the task changed, after other work lands', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    ready('a1', owner, { 'warpcad-native': { 'src/n.rs': 'native only\n' } })
    // Meanwhile another lane lands an app task.
    writeFiles(folder('main'), { 'src/b.js': 'landed meanwhile\n' })
    git(folder('main'), 'commit', '-q', '-am', 'meanwhile')
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    const calls = []
    await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes(calls) })
    expect(calls).toEqual(['check'])
    commitSquash('a1')
    const before = mainOf()
    expect((await finish('a1', owner)).landed).toEqual(['warpcad-native'])
    expect(mainOf()).toBe(before)
  })

  it("is not stopped by the website's main moving under an app task", async () => {
    useFixture('site')
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    ready('a1', owner, { warpcad: { 'TODO/core-001-first.md': 'done\n' } })
    writeFiles(folder('main', 'warpcad.github.io'), { 'index.md': 'the owner\n' })
    git(folder('main', 'warpcad.github.io'), 'add', '-A')
    git(folder('main', 'warpcad.github.io'), 'commit', '-q', '-m', 'owner')
    const site = mainOf('warpcad.github.io')
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    const calls = []
    await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes(calls) })
    expect(calls).toEqual(['roadmap:check'])
    commitSquash('a1')
    expect((await finish('a1', owner)).landed).toEqual(['warpcad'])
    expect(mainOf('warpcad.github.io')).toBe(site)
  })

  it('needs the app as land begin left it, outside TODO/ and chat/', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    ready('a1', owner)
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    storeRuns(folder('a1'))
    writeFiles(folder('a1'), { 'e2e/late.e2e.js': 'edited while the run went\n', 'TODO/core-001-first.md': 'done\n' })
    const check = () => landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes() })
    await expect(check()).rejects.toThrow('changed since land begin: warpcad/e2e/late.e2e.js')
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock }) // keeps the turn, records the tree again
    await expect(check()).rejects.toThrow('did not start during this landing turn')
    storeRuns(folder('a1'))
    await check()
  })

  it("leaves an owner's untracked folder alone", async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    writeFiles(folder('main'), { 'src/new/theirs.js': 'the owner\n' })
    await landed('a1', owner, { changes: { warpcad: { 'src/new/mine.js': 'the task\n' } } })
    await finish('a1', owner)
    expect(readFileSync(join(folder('main'), 'src/new/mine.js'), 'utf8')).toBe('the task\n')
    expect(readFileSync(join(folder('main'), 'src/new/theirs.js'), 'utf8')).toBe('the owner\n')
  })

  it("waits on an owner's ignored file that the task adds", async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    writeFiles(folder('main'), { '.env.sample': 'the owner, ignored\n' })
    const claim = ready('a1', owner)
    writeFiles(folder('a1'), { '.env.sample': 'the task\n' })
    git(folder('a1'), 'add', '-f', '.env.sample')
    git(folder('a1'), 'commit', '-q', '-m', 'wip')
    finishClaim({ workspace: ws('a1') })
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    storeRuns(folder('a1'))
    await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes() })
    commitSquash('a1')
    await expect(finish('a1', owner)).rejects.toMatchObject({ code: 3 })
    expect(stored(claim.key)).toMatchObject({ state: 'waiting', blockedBy: ['warpcad/.env.sample'] })
    expect(readFileSync(join(folder('main'), '.env.sample'), 'utf8')).toBe('the owner, ignored\n')
    expect(claimNext({ workspace: ws('a1'), owner: ownerOf(owner) }).claim?.key).not.toBe(claim.key) // still blocked
  })

  it('resumes a landing whose session died after the squash', async () => {
    createLanes({ root: tmp, count: 1 })
    const dead = session()
    const claim = ready('a1', dead)
    await landBegin({ workspace: ws('a1'), owner: ownerOf(dead), lock })
    await dead.kill()
    const owner = session()
    const got = claimNext({ workspace: ws('a1'), owner: ownerOf(owner) })
    expect(got).toMatchObject({ kind: 'resume', claim: { key: claim.key, state: 'finished' } })
    enterClaim({ workspace: ws('a1'), result: got })
    expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(stored(claim.key).shas.warpcad)
    expect(git(folder('a1'), 'status', '--porcelain')).toBe('')
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    storeRuns(folder('a1'))
    await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes() })
    commitSquash('a1')
    await finish('a1', owner)
    expect(readFileSync(join(folder('main'), 'src/a.js'), 'utf8')).toBe('a changed\n')
  })

  it('resumes its own landing after the squash was committed, from wherever the clone is', async () => {
    createLanes({ root: tmp, count: 1 })
    const dead = session()
    const claim = ready('a1', dead)
    await landBegin({ workspace: ws('a1'), owner: ownerOf(dead), lock })
    storeRuns(folder('a1'))
    await landCheck({ workspace: ws('a1'), owner: ownerOf(dead), lock, run: passes() })
    commitSquash('a1') // the session dies here, before land finish records the new head
    const squash = git(folder('a1'), 'rev-parse', 'HEAD')
    expect(stored(claim.key).shas.warpcad).not.toBe(squash)
    await dead.kill()
    git(folder('a1'), 'switch', '-q', 'main') // say a half-landed stop moved it

    const owner = session()
    for (let i = 0; i < 2; i++) {
      const got = claimNext({ workspace: ws('a1'), owner: ownerOf(owner) })
      expect(got).toMatchObject({ kind: 'resume', claim: { key: claim.key, state: 'finished' } })
      expect(() => enterClaim({ workspace: ws('a1'), result: got })).not.toThrow()
      expect(git(folder('a1'), 'branch', '--show-current')).toBe(claim.branch)
      expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(squash)
      expect(git(folder('a1'), 'status', '--porcelain')).toBe('')
    }
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    storeRuns(folder('a1'))
    await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes() })
    commitSquash('a1')
    await finish('a1', owner)
    expect(readFileSync(join(folder('main'), 'src/a.js'), 'utf8')).toBe('a changed\n')
    expect(readClaims(agentsDir)).toEqual([])
  }, 30_000) // several real git clones: it takes about 5 s on a busy machine, which is vitest's default limit

  it('still refuses to adopt over a different branch of the same name', () => {
    createLanes({ root: tmp, count: 2 })
    const dead = session()
    const claim = ready('a1', dead)
    git(folder('a2'), 'branch', claim.branch) // at main, not at the recorded sha
    const result = { kind: 'adopt', claim: { ...claim, lane: 'a2', from: 'a1' }, from: 'a1', previous: claim }
    expect(() => enterClaim({ workspace: ws('a2'), result })).toThrow(`already has a different ${claim.branch}`)
  })

  it('takes passed-alone tests only from the re-run of the stored run', async () => {
    expect(freshRerun({ at: '2026-01-02T00:00:00Z', passedAlone: ['x'] }, { startedAt: '2026-01-01T00:00:00Z' })).toEqual(['x'])
    expect(freshRerun({ at: '2025-12-31T00:00:00Z', passedAlone: ['x'] }, { startedAt: '2026-01-01T00:00:00Z' })).toEqual([])
    expect(freshRerun(null, { startedAt: '2026-01-01T00:00:00Z' })).toEqual([])

    createLanes({ root: tmp, count: 1 })
    const owner = session()
    ready('a1', owner)
    await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    const startedAt = new Date().toISOString()
    storeRuns(folder('a1'), { e2e: { scope: 'full', passed: 9, failed: 1, skipped: 0, failures: ['flaky'], failureIds: ['id-f'], projects: pairFor(0), startedAt } })
    const rerun = (at) => writeFiles(folder('a1'), { '.todo-progress/_e2e-rerun.json': JSON.stringify({ at, passedAlone: ['id-f'], stillFailing: [] }) })
    const check = () => landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes() })

    rerun(new Date(Date.parse(startedAt) - 60_000).toISOString()) // left by an earlier run
    await expect(check()).rejects.toMatchObject({ code: 6 })
    expect(readTurn(agentsDir).check).toBeUndefined()
    rerun(new Date(Date.parse(startedAt) + 60_000).toISOString())
    const { lines } = await check()
    expect(lines.join('\n')).toContain('passed alone (a flake, log it): flaky')
  })
})

/*
 * The landing specs with the most setup: it goes in `beforeEach`, which has its own time limit, so that
 * each test's limit covers only what the test asserts while the whole suite loads the machine.
 */
describe('land brings pictures', () => {
  const picture = `${PICTURE}a second picture\n`
  let owner
  beforeEach(async () => {
    useFixture('lfs')
    createLanes({ root: tmp, count: 1 })
    owner = session()
    await landed('a1', owner, { changes: { warpcad: { 'docs/media/b.gif': picture } } })
  })

  it('brings pictures across', async () => {
    await finish('a1', owner)
    expect(git(folder('main'), 'show', 'main:docs/media/b.gif')).toContain('git-lfs.github.com/spec')
    expect(readFileSync(join(folder('main'), 'docs/media/b.gif'), 'utf8')).toBe(picture)
  })
})

describe('land with two lanes', () => {
  let first
  let second
  beforeEach(() => {
    createLanes({ root: tmp, count: 2 })
    first = session()
    second = session()
    ready('a1', first)
    ready('a2', second, { warpcad: { 'src/b.js': 'b changed\n' } })
  })

  it('one landing at a time', async () => {
    await landBegin({ workspace: ws('a1'), owner: ownerOf(first), lock })

    await expect(landBegin({ workspace: ws('a2'), owner: ownerOf(second), lock })).rejects.toThrow('held by a1/warpcad (app-core-001')
    const lines = []
    const waiting = landBegin({ workspace: ws('a2'), owner: ownerOf(second), lock, wait: true, pollMs: 10, log: (l) => lines.push(l) })
    storeRuns(folder('a1'))
    await landCheck({ workspace: ws('a1'), owner: ownerOf(first), lock, run: passes() })
    commitSquash('a1')
    await finish('a1', first)
    const { turn } = await waiting
    expect(lines[0]).toContain('waiting for the landing turn, held by a1/warpcad')
    expect(turn).toMatchObject({ lane: 'a2', key: 'app-core-002' })
    expect(readTurn(agentsDir)).toMatchObject({ lane: 'a2' })
  })
})

describe('land with every repository', () => {
  let owner
  beforeEach(async () => {
    useFixture('all')
    createLanes({ root: tmp, count: 1 })
    owner = session()
    await landed('a1', owner)
  })

  it('refuses to finish unchecked work in any other repository', async () => {
    const before = mainOf()
    // TODO/ is exempt in the app only.
    for (const [repo, file] of [['warpcad-native', 'TODO/x.md'], ['warpcad.github.io', 'index.md'], ['step23mf', 'TODO/x.md']]) await refusedAfterCheck(repo, file, owner)
    writeFiles(folder('a1', 'warpcad.github.io'), { 'notes.txt': 'not committed\n' })
    await expect(finish('a1', owner)).rejects.toThrow('uncommitted: warpcad.github.io/notes.txt')
    expect(mainOf()).toBe(before)
  })
})

describe('land with a file in the way of the second repository', () => {
  let owner
  let before
  let calls
  beforeEach(async () => {
    createLanes({ root: tmp, count: 1 })
    owner = session()
    before = { app: mainOf(), native: mainOf('warpcad-native') }
    calls = []
    await landed('a1', owner, { changes: { warpcad: { 'src/a.js': 'a changed\n' }, 'warpcad-native': { 'src/n.rs': 'the task\n' } }, run: passes(calls) })
    writeFiles(folder('main', 'warpcad-native'), { 'src/n.rs': 'the owner, untracked\n' })
  })

  it('finishes a half-landed task', async () => {
    expect(calls).toEqual(['typecheck', 'check'])
    await expect(finish('a1', owner)).rejects.toMatchObject({ code: 3 })
    expect(stored('app-core-001')).toMatchObject({ state: 'waiting', landed: ['warpcad'], blockedBy: ['warpcad-native/src/n.rs'] })
    const app = mainOf()
    expect(git(folder('main'), 'rev-parse', 'main~1')).toBe(before.app)
    expect(mainOf('warpcad-native')).toBe(before.native)
    // What the app's landing settles is done with it, not left for the retry, whose check does not judge the app.
    expect(readIndex(sharedRotation(agentsDir))).toBe(1)
    expect(readRuns(join(folder('main'), RUNS_FILE)).unit).toBeDefined()

    // Still blocked: the lane takes another task. Once the owner drops the file, `next` offers it again.
    rmSync(join(folder('main', 'warpcad-native'), 'src/n.rs'))
    const again = claimNext({ workspace: ws('a1'), owner: ownerOf(owner) })
    expect(again).toMatchObject({ kind: 'resume', retry: true, claim: { key: 'app-core-001', state: 'finished' } })
    enterClaim({ workspace: ws('a1'), result: again })
    expect(() => failClaim({ workspace: ws('a1'), why: 'gave up' })).toThrow('already on main in warpcad')
    const { repos } = await landBegin({ workspace: ws('a1'), owner: ownerOf(owner), lock })
    expect(repos).toEqual(['warpcad-native'])
    const retry = []
    await landCheck({ workspace: ws('a1'), owner: ownerOf(owner), lock, run: passes(retry) })
    expect(retry).toEqual(['check'])
    commitSquash('a1')
    const { landed: now } = await finish('a1', owner)
    expect(now).toEqual(['warpcad-native'])
    expect(readIndex(sharedRotation(agentsDir))).toBe(1) // moved on once
    expect(mainOf()).toBe(app)
    expect(git(folder('main', 'warpcad-native'), 'rev-parse', 'main~1')).toBe(before.native)
    expect(readFileSync(join(folder('main', 'warpcad-native'), 'src/n.rs'), 'utf8')).toBe('the task\n')
    expect(readClaims(agentsDir)).toEqual([])
  })
})

describe('a crash at every step of land finish', () => {
  // Steps: the turn and claim, the check, the app, native, the run record, the rotation, the known list,
  // the failure streak, the claim, the lane back on main. The turn is freed last.
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('leaves main unchanged or landed after step %i, and finishes when run again', async (n) => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const before = { warpcad: mainOf(), 'warpcad-native': mainOf('warpcad-native') }
    await landed('a1', owner, { changes: { warpcad: { 'src/a.js': 'a changed\n' }, 'warpcad-native': { 'src/n.rs': 'n\n' } } })
    const after = { warpcad: git(folder('a1'), 'rev-parse', 'HEAD'), 'warpcad-native': git(folder('a1', 'warpcad-native'), 'rev-parse', 'HEAD') }

    const crashed = cli(folder('a1'), owner, ['land', 'finish'], { WARPCAD_LAND_CRASH_AFTER: String(n) })
    expect(crashed.code, crashed.err).toBe(75)
    for (const repo of ['warpcad', 'warpcad-native']) expect([before[repo], after[repo]]).toContain(mainOf(repo))

    const again = cli(folder('a1'), owner, ['land', 'finish'])
    expect(again.code, again.err).toBe(0)
    for (const repo of ['warpcad', 'warpcad-native']) expect(mainOf(repo)).toBe(after[repo])
    expect(readClaims(agentsDir)).toEqual([])
    expect(readTurn(agentsDir)).toBeNull()
    expect(readIndex(sharedRotation(agentsDir))).toBe(1) // moved on once
    expect(git(folder('a1'), 'branch', '--show-current')).toBe('main')
  })
})

describe('a crash at every step of a website landing', () => {
  // Steps: the turn and claim, the check, the website, its test record, the failure streak, the claim, the lane
  // back on main. The turn is freed last.
  const SITE = 'warpcad.github.io'
  let owner
  let before
  let after
  beforeEach(async () => {
    useFixture('site')
    createLanes({ root: tmp, count: 1 })
    owner = session()
    before = mainOf(SITE)
    const site = ws('a1', SITE)
    const result = claimNext({ workspace: site, owner: ownerOf(owner) })
    enterClaim({ workspace: site, result })
    writeFiles(folder('a1', SITE), { 'index.md': 'the task\n' })
    git(folder('a1', SITE), 'add', '-A')
    git(folder('a1', SITE), 'commit', '-q', '-m', 'wip: build-901')
    finishClaim({ workspace: site })
    await landBegin({ workspace: site, owner: ownerOf(owner), lock })
    // The website's checks pass, and its stub test:record stores a passing record for the tree.
    const run = (dir, script) => {
      if (script === 'test:record') execFileSync(process.execPath, ['scripts/test-record.mjs'], { cwd: dir, stdio: 'ignore' })
      return true
    }
    await landCheck({ workspace: site, owner: ownerOf(owner), lock, run })
    commitSquash('a1')
    after = git(folder('a1', SITE), 'rev-parse', 'HEAD')
  })

  it.each([1, 2, 3, 4, 5, 6, 7])('leaves main unchanged or landed after step %i, and finishes when run again', (n) => {
    const crashed = cli(folder('a1', SITE), owner, ['land', 'finish'], { WARPCAD_LAND_CRASH_AFTER: String(n) })
    expect(crashed.code, crashed.err).toBe(75)
    expect([before, after]).toContain(mainOf(SITE))

    const again = cli(folder('a1', SITE), owner, ['land', 'finish'])
    expect(again.code, again.err).toBe(0)
    expect(mainOf(SITE)).toBe(after)
    // A crash between the fast-forward and the copy of the test record is completed by running it again.
    const record = JSON.parse(readFileSync(join(folder('main', SITE), '.test-record.json'), 'utf8'))
    expect(record).toMatchObject({ passed: true, tree: git(folder('main', SITE), 'rev-parse', 'main^{tree}') })
    expect(readClaims(agentsDir)).toEqual([])
    expect(readTurn(agentsDir)).toBeNull()
    expect(git(folder('a1', SITE), 'branch', '--show-current')).toBe('main')
  })
})

describe('keeping the main checkouts and the lanes up to date', () => {
  /** @returns {string} a commit of the owner's on the app's main checkout, made after the lanes were */
  function ownerCommit() {
    writeFiles(folder('main'), { 'owner.txt': 'the owner\n' })
    git(folder('main'), 'add', 'owner.txt')
    git(folder('main'), 'commit', '-q', '-m', 'owner: a commit of their own')
    return mainOf()
  }

  it('ledger in a lane puts the bookkeeping on the main checkout, on top of what moved since', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const moved = ownerCommit()
    writeFiles(folder('a1'), { 'ledger.md': 'the owed Runner Log row\n' })
    writeFileSync(join(tmp, 'message.txt'), 'todo(budget): log lane a1 batch\n')
    const got = cli(folder('a1'), owner, ['ledger', '--message-file=../../../message.txt', '--', 'ledger.md'])
    expect(got.code, got.err).toBe(0)
    expect(git(folder('main'), 'rev-parse', 'main~1')).toBe(moved)
    expect(git(folder('main'), 'show', '--name-only', '--format=', 'main')).toBe('ledger.md')
    expect(readFileSync(join(folder('main'), 'ledger.md'), 'utf8')).toBe('the owed Runner Log row\n')
    expect(git(folder('main'), 'status', '--porcelain')).toBe('')
    expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(mainOf())
    expect(git(folder('a1'), 'status', '--porcelain')).toBe('')
    expect(readTurn(agentsDir)).toBeNull()
  })

  it("ledger in a lane keeps its edits uncommitted when the owner is editing the file", async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const before = mainOf()
    const clone = git(folder('a1'), 'rev-parse', 'HEAD')
    writeFiles(folder('main'), { 'ledger.md': 'the owner, unsaved\n' })
    writeFiles(folder('a1'), { 'ledger.md': 'the owed Runner Log row\n' })
    writeFileSync(join(tmp, 'message.txt'), 'todo(budget): log lane a1 batch\n')
    const got = cli(folder('a1'), owner, ['ledger', '--message-file=../../../message.txt', '--', 'ledger.md'])
    expect(got.code).toBe(1)
    expect(got.err).toContain('uncommitted edits to warpcad/ledger.md')
    expect(mainOf()).toBe(before)
    expect(readFileSync(join(folder('main'), 'ledger.md'), 'utf8')).toBe('the owner, unsaved\n')
    expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(clone)
    expect(git(folder('a1'), 'status', '--porcelain')).toBe('M ledger.md')
    expect(readTurn(agentsDir)).toBeNull()
  })

  it('ledger in a lane refuses a clone on a task branch', async () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    ready('a1', owner)
    writeFiles(folder('a1'), { 'ledger.md': 'edited\n' })
    writeFileSync(join(tmp, 'message.txt'), 'todo: x\n')
    const got = cli(folder('a1'), owner, ['ledger', '--message-file=../../../message.txt', '--', 'ledger.md'])
    expect(got.code).toBe(1)
    expect(got.err).toContain('commits bookkeeping on main')
    expect(readTurn(agentsDir)).toBeNull()
  })

  it('a landing leaves its own lane and every idle lane on the latest main, and a lane at work alone', async () => {
    createLanes({ root: tmp, count: 3 })
    const first = session()
    const third = session()
    ownerCommit()
    const nativeBefore = mainOf('warpcad-native')
    const held = ready('a3', third, { warpcad: { 'src/b.js': 'b changed\n' } })
    const heldHead = git(folder('a3'), 'rev-parse', 'HEAD')
    await landed('a1', first)
    await finish('a1', first)

    for (const lane of ['a1', 'a2']) {
      expect(git(folder(lane), 'branch', '--show-current')).toBe('main')
      expect(git(folder(lane), 'rev-parse', 'HEAD'), lane).toBe(mainOf())
      expect(git(folder(lane, 'warpcad-native'), 'rev-parse', 'HEAD'), lane).toBe(nativeBefore)
    }
    expect(git(folder('a3'), 'branch', '--show-current')).toBe(held.branch)
    expect(git(folder('a3'), 'rev-parse', 'HEAD')).toBe(heldHead)
  })

  it('batch end brings the lane up to main and names the owed edits', () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    const moved = ownerCommit()
    expect(cli(folder('a1'), owner, ['batch', 'start', '--size=3', '--cap-hours=3']).code).toBe(0)
    expect(cli(folder('a1'), owner, ['batch', 'owe', '--what=Runner Log row']).code).toBe(0)
    const got = cli(folder('a1'), owner, ['batch', 'end', '--because=nothing eligible'])
    expect(got.code, got.err).toBe(0)
    expect(got.out).toContain('not on main yet: 1 owed edit(s)')
    expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(moved)
  })
})
