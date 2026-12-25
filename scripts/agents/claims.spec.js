// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { claimNext, failClaim, finishClaim, HOLD_MS, readClaims, resetFailures, takeNext, touchClaim } from './claims.mjs'
import { createLanes } from './lanes.mjs'
import { processStart } from './process.mjs'
import { writeState } from './state.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, writeFiles } from './testRepos.js'

// Each case builds git checkouts and runs child processes: seconds with several lanes running (testing-078).
vi.setConfig({ testTimeout: 30_000 })
vi.setConfig({ hookTimeout: 30_000 })
// A synchronous child blocks the worker, where neither limit above can stop it, so it has its own.
const CLI_LIMIT = { timeout: 30_000, killSignal: /** @type {const} */ ('SIGKILL') }

const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))
const MIN = 60 * 1000
const TASKS = 10

let base
let restore
let tmp // the workspace root of one test
let agentsDir

/** @returns {string} a roadmap of TASKS ready tasks, each on its own file */
function roadmap() {
  const rows = Array.from({ length: TASKS }, (_, i) => `| ${i + 1} | ▶ Ready | \`FIND\` | [\`core-${pad(i + 1)}\`](core-${pad(i + 1)}-t.md) Task ${i + 1} | sonnet |`)
  return `# Roadmap\n\n## Next up\n\n| # | State | Milestone | Task | Model |\n|---|---|---|---|---|\n${rows.join('\n')}\n`
}
/** @param {number} n @returns {string} */
const pad = (n) => String(n).padStart(3, '0')

/**
 * Main checkouts with the ten-task roadmap, made once and copied for each test. No LFS: claims never touch
 * pictures, and git-lfs would run on every checkout and commit (`lanes.spec.js` covers pictures).
 * @param {string} name folder under the base
 * @param {string[]} [repos]
 * @returns {void}
 */
function fixture(name, repos) {
  const app = join(makeRepos(join(base, name), { lfs: false, repos }), 'warpcad')
  const files = { 'TODO/ROADMAP.md': roadmap() }
  for (let i = 1; i <= TASKS; i++) files[`TODO/core-${pad(i)}-t.md`] = `---\ntitle: Task ${i}\n---\n\n## Affected files\n\n- \`src/f${i}.js\`\n`
  writeFiles(app, files)
  git(app, 'add', '-A')
  git(app, 'commit', '-q', '-m', 'ten tasks')
}

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'claims-base-')))
  restore = isolateGit(base)
  fixture('pair', ['warpcad', 'warpcad.github.io']) // the default: enough for work that spans repositories
  fixture('all') // the four repositories, for the tests that need native
  fixture('race', ['warpcad']) // eight lanes of the app alone: the race is about the claims, not the clones
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})

/** @type {{ proc: import('node:child_process').ChildProcess, gone: Promise<unknown> }[]} */
let started = []
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'claims-')))
  cpSync(join(base, 'pair'), tmp, { recursive: true })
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

/**
 * Start a process to stand in for a Claude session.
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

/**
 * @param {string} lane `main` or a numbered lane
 * @param {string} [repo]
 * @returns {string} the caller's folder
 */
const folder = (lane, repo = 'warpcad') => (lane === 'main' ? join(tmp, repo) : join(agentsDir, lane, repo))

/**
 * @param {string|null} lane
 * @param {string} [repo]
 * @returns {import('./workspace.mjs').Workspace}
 */
const ws = (lane, repo = 'warpcad') => ({ agentsDir, root: tmp, lane, repo })

/** @returns {Record<string, string|undefined>} this environment without what would change what the CLI sees */
function cleanEnv() {
  const env = { ...process.env }
  for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID']) delete env[key]
  return env
}

/**
 * Run the CLI as a session would.
 * @param {string} cwd
 * @param {{ pid: number }|null} owner the stand-in session, as CLAUDE_PID
 * @param {...string} args
 * @returns {{ code: number, out: string, err: string, json: any }}
 */
function cli(cwd, owner, ...args) {
  const env = cleanEnv()
  if (owner) env.CLAUDE_PID = String(owner.pid)
  let result
  try {
    result = { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...CLI_LIMIT }), err: '' }
  } catch (e) {
    result = { code: e.status, out: e.stdout, err: e.stderr }
  }
  let json = null
  try {
    json = JSON.parse(result.out)
  } catch {
    /* not JSON */
  }
  return { ...result, json }
}

/** @param {string} key @returns {any} the stored claim */
const stored = (key) => JSON.parse(readFileSync(join(agentsDir, 'claims', `${key}.json`), 'utf8'))

/**
 * Store a claim made by hand.
 * @param {object} over
 * @returns {object}
 */
function handClaim(over) {
  const at = new Date().toISOString()
  const claim = { key: 'app-core-001', id: 'core-001', repo: 'warpcad', title: 'Task 1', model: 'sonnet', file: 'warpcad/TODO/core-001-t.md', files: ['warpcad/src/f1.js'], lane: 'a1', branch: 'lane/app-core-001-1', claimedAt: at, seenAt: at, state: 'working', shas: {}, landed: [], ...over }
  writeState(agentsDir, `claims/${claim.key}.json`, claim)
  return claim
}

/** @param {string} key @param {number} ago ms @returns {void} move a claim's last sign of life back */
function age(key, ago) {
  writeState(agentsDir, `claims/${key}.json`, { ...stored(key), seenAt: new Date(Date.now() - ago).toISOString() })
}

/** @param {string} name a fixture under the base @returns {void} make it this test's main checkouts */
function useFixture(name) {
  rmSync(tmp, { recursive: true, force: true })
  cpSync(join(base, name), tmp, { recursive: true })
}

/**
 * What `lane.mjs next` does, in this process: cheaper than the command where the command is not on trial.
 * @param {string} lane
 * @param {{ pid: number, start: string }} owner
 * @returns {Promise<object>}
 */
const takeIn = (lane, owner) => takeNext({ workspace: ws(lane), owner: ownerOf(owner), lock: async (fn) => fn() })

/**
 * @param {{ skipped: { repo: string, why: string }[] }} made one lane from `createLanes`
 * @returns {{ repo: string, why: string }[]} what it skipped, less the repositories the fixture leaves out
 */
const skips = (made) => made.skipped.filter((s) => !s.why.startsWith('not found'))

/** @param {string} dir @param {string} file @returns {string} the new head */
function commitIn(dir, file) {
  writeFiles(dir, { [file]: `${file}\n` })
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', `add ${file}`)
  return git(dir, 'rev-parse', 'HEAD')
}

/** @param {string} dir @returns {string} */
const branchOf = (dir) => git(dir, 'branch', '--show-current')

/** @param {string} dir @param {string} branch @returns {boolean} */
const hasBranch = (dir, branch) => git(dir, 'branch', '--list', branch) !== ''

describe.skipIf(!existsSync('/usr/bin/lockf'))('the race', () => {
  // `create` stops at 4 lanes; the limit is the command's, so the race makes its 8 directly.
  beforeEach(() => {
    rmSync(tmp, { recursive: true, force: true })
    cpSync(join(base, 'race'), tmp, { recursive: true })
    createLanes({ root: tmp, count: 8 })
  })

  it('never gives one task to two sessions', async () => {
    const runs = Array.from({ length: 8 }, (_, i) => {
      const owner = session()
      const env = { ...cleanEnv(), CLAUDE_PID: String(owner.pid) }
      const child = spawn(process.execPath, [CLI, 'next'], { cwd: folder(`a${i + 1}`), env, stdio: ['ignore', 'pipe', 'pipe'] })
      let out = ''
      let err = ''
      child.stdout.on('data', (d) => (out += d))
      child.stderr.on('data', (d) => (err += d))
      return new Promise((resolve) => child.on('close', (code) => resolve({ code, out, err })))
    })
    const results = await Promise.all(runs)
    for (const r of results) expect(r, r.err).toMatchObject({ code: 0 })
    const keys = results.map((r) => JSON.parse(r.out).claim.key)
    expect(new Set(keys).size).toBe(8)
    expect(readClaims(agentsDir)).toHaveLength(8)
  })
})

describe('claimNext', () => {

  it("returns a lane's own claim first", () => {
    createLanes({ root: tmp, count: 1 })
    const first = cli(folder('a1'), session(), 'next')
    expect(first.json).toMatchObject({ kind: 'new', claim: { key: 'app-core-001', lane: 'a1', repo: 'warpcad', branch: 'lane/app-core-001-1', state: 'working' } })

    const later = session()
    const again = cli(folder('a1'), later, 'next')
    expect(again.code).toBe(0)
    expect(again.json).toMatchObject({ kind: 'resume', claim: { key: 'app-core-001', owner: ownerOf(later) } })
    expect(stored('app-core-001').owner).toEqual(ownerOf(later))
    expect(readClaims(agentsDir)).toHaveLength(1)
  })

  it("keeps a live session's claim for ever", () => {
    handClaim({ owner: ownerOf(session()), seenAt: new Date(Date.now() - 10 * 60 * MIN).toISOString() })
    const got = claimNext({ workspace: ws('a2'), owner: ownerOf(session()) })
    expect(got.kind).toBe('new')
    expect(got.claim.key).toBe('app-core-002')
    expect(got.passed[0]).toEqual({ id: 'core-001', why: 'already claimed' })
  })

  it("holds a dead session's claim for 90 minutes", async () => {
    const dead = session()
    const seen = Date.now()
    handClaim({ owner: ownerOf(dead), seenAt: new Date(seen).toISOString() })
    await dead.kill()

    expect(claimNext({ workspace: ws('a2'), owner: ownerOf(session()), now: seen + 89 * MIN }).claim.key).toBe('app-core-002')
    const later = claimNext({ workspace: ws('a3'), owner: ownerOf(session()), now: seen + 91 * MIN })
    expect(later).toMatchObject({ kind: 'new', claim: { key: 'app-core-001', lane: 'a3' } })
    expect(HOLD_MS).toBe(90 * MIN)
  })

  it('counts a reused pid as dead', () => {
    const live = session()
    handClaim({ owner: { pid: live.pid, start: 'Thu Jan  1 00:00:00 1970' }, seenAt: new Date(Date.now() - 2 * HOLD_MS).toISOString() })
    expect(claimNext({ workspace: ws('a2'), owner: ownerOf(session()) }).claim.key).toBe('app-core-001')
  })

  it('resume puts the lane on its branch when the session died before switching', () => {
    createLanes({ root: tmp, count: 1 })
    const { claim } = claimNext({ workspace: ws('a1'), owner: ownerOf(session()) }) // recorded, never entered
    expect(branchOf(folder('a1'))).toBe('main')
    const got = cli(folder('a1'), session(), 'next')
    expect(got.json?.kind, got.err).toBe('resume')
    for (const repo of ['warpcad', 'warpcad.github.io']) expect(branchOf(folder('a1', repo))).toBe(claim.branch)
  })

  it('takes a new claim back when the lane cannot switch, and the next call works', () => {
    createLanes({ root: tmp, count: 1 })
    writeFileSync(join(folder('a1', 'warpcad.github.io'), '.git/index.lock'), '')
    const failed = cli(folder('a1'), session(), 'next')
    expect(failed.code).toBe(1)
    expect(readClaims(agentsDir)).toEqual([])
    expect(branchOf(folder('a1'))).toBe('main')
    rmSync(join(folder('a1', 'warpcad.github.io'), '.git/index.lock'))
    const got = cli(folder('a1'), session(), 'next')
    expect(got.json).toMatchObject({ kind: 'new', claim: { key: 'app-core-001' } })
    for (const repo of ['warpcad', 'warpcad.github.io']) expect(branchOf(folder('a1', repo))).toBe(got.json.claim.branch)
  })

  it("re-owns every claim of the caller, so a reopened lane's waiting task stays its own", async () => {
    const dead = session()
    handClaim({ owner: ownerOf(dead), state: 'waiting', blockedBy: ['warpcad/ledger.md'], shas: { warpcad: 'abc' }, seenAt: new Date(Date.now() - 2 * HOLD_MS).toISOString() })
    writeFiles(folder('main'), { 'ledger.md': 'the owner, unsaved\n' }) // still blocked
    await dead.kill()
    const reopened = ownerOf(session())
    expect(claimNext({ workspace: ws('a1'), owner: reopened }).claim.key).toBe('app-core-002')
    expect(stored('app-core-001')).toMatchObject({ state: 'waiting', owner: reopened })
    expect(Date.now() - Date.parse(stored('app-core-001').seenAt)).toBeLessThan(HOLD_MS)
    expect(claimNext({ workspace: ws('a2'), owner: ownerOf(session()) }).kind).toBe('new')
  })

  it('allows one waiting task', () => {
    const owner = ownerOf(session())
    writeFiles(folder('main'), { 'ledger.md': 'the owner, unsaved\n', 'src/f2.js': 'the owner, unsaved\n' })
    handClaim({ owner, state: 'waiting', blockedBy: ['warpcad/ledger.md'] })
    const got = claimNext({ workspace: ws('a1'), owner })
    expect(got.kind).toBe('new')
    expect(got.claim.key).toBe('app-core-002')

    writeState(agentsDir, 'claims/app-core-002.json', { ...got.claim, state: 'waiting', blockedBy: ['warpcad/src/f2.js'] })
    const none = claimNext({ workspace: ws('a1'), owner })
    expect(none.kind).toBe('none')
    expect(none.blockedBy).toEqual(['warpcad/ledger.md', 'warpcad/src/f2.js'])
    expect(none.why).toContain('warpcad/ledger.md')
    expect(none.why).toContain('warpcad/src/f2.js')
    expect(readClaims(agentsDir)).toHaveLength(2)
  })

  it("retries a waiting task once the owner's edits are gone", () => {
    const owner = ownerOf(session())
    handClaim({ owner, state: 'waiting', blockedBy: ['warpcad/ledger.md'], shas: { warpcad: 'abc' }, landed: [] })
    writeFiles(folder('main'), { 'ledger.md': 'the owner, unsaved\n' })
    const other = claimNext({ workspace: ws('a1'), owner })
    expect(other.claim.key).toBe('app-core-002')
    writeState(agentsDir, 'claims/app-core-002.json', { ...other.claim, state: 'finished', shas: { warpcad: 'def' } })
    expect(claimNext({ workspace: ws('a1'), owner })).toMatchObject({ kind: 'resume', claim: { key: 'app-core-002' } })
    writeState(agentsDir, 'claims/app-core-002.json', { ...stored('app-core-002'), state: 'waiting', blockedBy: ['warpcad/src/f2.js'] })
    writeFiles(folder('main'), { 'src/f2.js': 'the owner, unsaved\n' })

    rmSync(join(folder('main'), 'ledger.md')) // dropped by the owner: the first task may land now
    const retry = claimNext({ workspace: ws('a1'), owner })
    expect(retry).toMatchObject({ kind: 'resume', retry: true, claim: { key: 'app-core-001', state: 'finished' } })
    expect(stored('app-core-001').blockedBy).toBeUndefined()
    expect(stored('app-core-002').state).toBe('waiting')
  })

  it("frees a dead main checkout's finished task after the hold", async () => {
    const dead = session()
    handClaim({ lane: 'main', branch: null, owner: ownerOf(dead), state: 'finished', seenAt: new Date(Date.now() - 2 * HOLD_MS).toISOString() })
    await dead.kill()
    const got = claimNext({ workspace: ws('a1'), owner: ownerOf(session()) })
    expect(got).toMatchObject({ kind: 'new', claim: { key: 'app-core-001', lane: 'a1' } })
    expect(got.previous).toMatchObject({ lane: 'main', state: 'finished' })
  })

  it('a landing between failures resets the count', () => {
    const owner = ownerOf(session())
    claimNext({ workspace: ws('a1'), owner })
    failClaim({ workspace: ws('a1'), why: 'red' })
    resetFailures(agentsDir) // what a landing does
    claimNext({ workspace: ws('a2'), owner })
    expect(failClaim({ workspace: ws('a2'), why: 'red' }).stopped).toBe(false)
    expect(claimNext({ workspace: ws('a3'), owner }).kind).toBe('new')
  })

  it('one session per lane', () => {
    createLanes({ root: tmp, count: 1 })
    expect(cli(folder('a1'), session(), 'next').code).toBe(0)
    const site = cli(folder('a1', 'warpcad.github.io'), session(), 'next')
    expect(site.code).toBe(1)
    expect(site.err).toContain('lane a1 is in use by a live session in warpcad')
    expect(readClaims(agentsDir).map((c) => c.key)).toEqual(['app-core-001'])
  })

  it("does not resume another repository's work", async () => {
    createLanes({ root: tmp, count: 1 })
    const dead = session()
    handClaim({ owner: ownerOf(dead) })
    await dead.kill()
    const site = cli(folder('a1', 'warpcad.github.io'), session(), 'next')
    expect(site.code).toBe(1)
    expect(site.err).toContain('lane a1 has unfinished warpcad work: open the session in .agents/a1/warpcad')
    expect(readClaims(agentsDir)).toHaveLength(1)
    expect(stored('app-core-001').owner).toEqual(ownerOf(dead))
  })

  it('main checkouts are separate', () => {
    handClaim({ lane: 'main', branch: null, owner: ownerOf(session()) })
    const site = cli(folder('main', 'warpcad.github.io'), session(), 'next')
    expect(['new', 'none']).toContain(site.json.kind)
    expect(stored('app-core-001').lane).toBe('main')
    expect(cli(folder('main'), session(), 'next').json.kind).toBe('resume')
  })

  it('makes no branch in a main checkout', () => {
    writeFileSync(join(tmp, 'warpcad', 'mine.txt'), 'the owner is editing\n')
    const before = git(join(tmp, 'warpcad'), 'status', '--porcelain')
    const got = cli(folder('main'), session(), 'next')
    expect(got.json).toMatchObject({ kind: 'new', claim: { key: 'app-core-001', lane: 'main', branch: null } })
    expect(branchOf(join(tmp, 'warpcad'))).toBe('main')
    expect(git(join(tmp, 'warpcad'), 'status', '--porcelain')).toBe(before)
    expect(git(join(tmp, 'warpcad'), 'branch', '--list')).toBe('* main')
  })

  it('refuses to switch branches over uncommitted changes, and lists them', () => {
    createLanes({ root: tmp, count: 1 })
    writeFiles(folder('a1', 'warpcad.github.io'), { 'notes.txt': 'x\n' })
    const got = cli(folder('a1'), session(), 'next')
    expect(got.code).toBe(1)
    expect(got.err).toContain('warpcad.github.io/notes.txt')
    expect(readClaims(agentsDir)).toEqual([])
    expect(branchOf(folder('a1'))).toBe('main')
  })

  it('exits 1 without CLAUDE_PID', () => {
    createLanes({ root: tmp, count: 1 })
    const got = cli(folder('a1'), null, 'next')
    expect(got.code).toBe(1)
    expect(got.err).toContain('CLAUDE_PID')
    expect(readClaims(agentsDir)).toEqual([])
  })

  it('passes over the skip list', () => {
    const got = cli(folder('main'), session(), 'next', '--skip=core-001,core-002')
    expect(got.json.claim.key).toBe('app-core-003')
    expect(got.json.passed.map((p) => p.id)).toEqual(['core-001', 'core-002'])
  })

  it('exits 5 with nothing eligible', () => {
    const skip = Array.from({ length: TASKS }, (_, i) => `core-${pad(i + 1)}`).join(',')
    const got = cli(folder('main'), session(), 'next', `--skip=${skip}`)
    expect(got.code).toBe(5)
    expect(got.json.kind).toBe('none')
  })
})

describe("a dead lane's unfinished work", () => {
  // Lane a1 took core-001, and its session died long ago.
  beforeEach(async () => {
    createLanes({ root: tmp, count: 2 })
    const first = session()
    expect((await takeIn('a1', first)).claim.branch).toBe('lane/app-core-001-1')
    await first.kill()
    age('app-core-001', 2 * HOLD_MS)
  })

  it('restarts unfinished work on a new branch', () => {
    commitIn(folder('a1'), 'src/f1.js')
    const got = cli(folder('a2'), session(), 'next')
    expect(got.json).toMatchObject({ kind: 'new', claim: { key: 'app-core-001', lane: 'a2', state: 'working', shas: {} } })
    expect(got.json.claim.branch).not.toBe('lane/app-core-001-1')
    expect(branchOf(folder('a2'))).toBe(got.json.claim.branch)
    expect(git(folder('a2'), 'rev-parse', 'HEAD')).toBe(git(join(tmp, 'warpcad'), 'rev-parse', 'main'))
    expect(hasBranch(folder('a1'), 'lane/app-core-001-1')).toBe(true)
    expect(branchOf(folder('a1'))).toBe('lane/app-core-001-1') // another lane's clones are not switched
  })

  it('puts back the claim it replaced when the lane cannot switch', () => {
    const before = stored('app-core-001')
    writeFileSync(join(folder('a2', 'warpcad.github.io'), '.git/index.lock'), '')
    expect(cli(folder('a2'), session(), 'next').code).toBe(1)
    expect(stored('app-core-001')).toEqual(before)
    expect(branchOf(folder('a2'))).toBe('main')
  })
})

describe("a dead lane's finished work", () => {
  /** @type {Record<string, string>} what lane a1 recorded */
  let shas
  // Lane a1 finishes core-001 with commits in warpcad and the website, and its session died long ago.
  beforeEach(async () => {
    createLanes({ root: tmp, count: 2 })
    const first = session()
    await takeIn('a1', first)
    shas = {
      warpcad: commitIn(folder('a1'), 'src/f1.js'),
      'warpcad.github.io': commitIn(folder('a1', 'warpcad.github.io'), 'docs/f1.md'),
    }
    expect(finishClaim({ workspace: ws('a1') })).toMatchObject({ state: 'finished', shas })
    await first.kill()
    age('app-core-001', 2 * HOLD_MS)
  })

  it('adopts finished work', () => {
    const second = session()
    const got = cli(folder('a2'), second, 'next')
    expect(got.code, got.err).toBe(0)
    expect(got.json).toMatchObject({ kind: 'adopt', from: 'a1', claim: { key: 'app-core-001', lane: 'a2', branch: 'lane/app-core-001-1', shas, owner: ownerOf(second) } })
    for (const [repo, sha] of Object.entries(shas)) {
      expect(branchOf(folder('a2', repo))).toBe('lane/app-core-001-1')
      expect(git(folder('a2', repo), 'rev-parse', 'HEAD')).toBe(sha)
    }
    // Another lane's clones are left as they are; the next create takes the dead lane back to main.
    expect(branchOf(folder('a1'))).toBe('lane/app-core-001-1')
    expect(skips(createLanes({ root: tmp, count: 1 })[0])).toEqual([])
    expect(branchOf(folder('a1'))).toBe('main')
    expect(hasBranch(folder('a1'), 'lane/app-core-001-1')).toBe(true)
  })

  it('adopts from a dead lane that rewrote its branch', () => {
    git(folder('a1'), 'commit', '-q', '--amend', '-m', 'rewritten') // the recorded sha is on no branch now
    const got = cli(folder('a2'), session(), 'next')
    expect(got.json?.kind, got.err).toBe('adopt')
    expect(git(folder('a2'), 'rev-parse', 'HEAD')).toBe(shas.warpcad)
  })

  it('an adoption that cannot work does not block the queue', () => {
    rmSync(folder('a1', 'warpcad.github.io'), { recursive: true }) // the dead lane's folder is gone
    const got = cli(folder('a2'), session(), 'next')
    expect(got.code, got.err).toBe(0)
    expect(got.json).toMatchObject({ kind: 'new', claim: { key: 'app-core-002' } })
    expect(stored('app-core-001')).toMatchObject({ lane: 'a1', adoptErrors: { a2: expect.stringContaining('warpcad.github.io') } })
    expect(cli(folder('a2'), null, 'status').out).toMatch(/app-core-001 .*cannot be adopted/)
  })

  it('does not adopt over a different branch of the same name', () => {
    git(folder('a2'), 'branch', 'lane/app-core-001-1') // at main, not at the recorded sha
    const got = cli(folder('a2'), session(), 'next')
    expect(got.json?.kind, got.err).toBe('new')
    expect(stored('app-core-001').adoptErrors).toEqual({ a2: expect.stringContaining('lane/app-core-001-1') })
  })

  it("a fault in one lane does not stop another lane's adoption", () => {
    git(folder('a2'), 'branch', 'lane/app-core-001-1') // a2's own problem
    expect(cli(folder('a2'), session(), 'next').json?.kind).toBe('new')
    createLanes({ root: tmp, count: 3 })
    const got = cli(folder('a3'), session(), 'next')
    expect(got.json, got.err).toMatchObject({ kind: 'adopt', claim: { key: 'app-core-001', lane: 'a3' } })
    expect(git(folder('a3'), 'rev-parse', 'HEAD')).toBe(shas.warpcad)
  })

  describe('after another lane took it over', () => {
    beforeEach(async () => {
      const between = session()
      expect(claimNext({ workspace: ws('a2'), owner: ownerOf(between) }).kind).toBe('adopt') // recorded, never entered
      await between.kill()
      age('app-core-001', 2 * HOLD_MS)
      createLanes({ root: tmp, count: 3 })
    })

    it('adopts work another lane took over and never fetched, keeping where it was made', () => {
      const got = cli(folder('a3'), session(), 'next')
      expect(got.json, got.err).toMatchObject({ kind: 'adopt', claim: { lane: 'a3', from: 'a1' } })
      expect(stored('app-core-001').adoptErrors).toBeUndefined()
      for (const [repo, sha] of Object.entries(shas)) expect(git(folder('a3', repo), 'rev-parse', 'HEAD')).toBe(sha)
    })
  })

  it('marks an adoption whose branch switch fails, and the next call moves on', () => {
    writeFileSync(join(folder('a2', 'warpcad.github.io'), '.git/index.lock'), '')
    const failed = cli(folder('a2'), session(), 'next')
    expect(failed.code).toBe(1)
    expect(stored('app-core-001')).toMatchObject({ lane: 'a1', adoptErrors: { a2: expect.any(String) } })
    expect(readClaims(agentsDir).map((c) => c.key)).toEqual(['app-core-001'])
    expect(branchOf(folder('a2'))).toBe('main')
    rmSync(join(folder('a2', 'warpcad.github.io'), '.git/index.lock'))
    expect(cli(folder('a2'), session(), 'next').json).toMatchObject({ kind: 'new', claim: { key: 'app-core-002' } })
  })

  it('resume brings an adopted branch the session never fetched', () => {
    const adopted = claimNext({ workspace: ws('a2'), owner: ownerOf(session()) })
    expect(adopted.kind).toBe('adopt')
    const got = cli(folder('a2'), session(), 'next')
    expect(got.json?.kind, got.err).toBe('resume')
    for (const [repo, sha] of Object.entries(shas)) expect(git(folder('a2', repo), 'rev-parse', 'HEAD')).toBe(sha)
  })
})

describe('the failure streak', () => {
  beforeEach(() => {
    createLanes({ root: tmp, count: 3 })
  })

  it('two failures in a row stop every lane', () => {
    for (const lane of ['a1', 'a2']) expect(cli(folder(lane), session(), 'next').code).toBe(0)
    commitIn(folder('a1'), 'src/f1.js')
    expect(cli(folder('a1'), null, 'fail', '--why=red unit tests').code).toBe(0)
    expect(existsSync(join(agentsDir, 'state/stop.json'))).toBe(false)
    const second = cli(folder('a2'), null, 'fail', '--why=red e2e')
    expect(second.out).toContain('every lane is stopped')

    const third = session()
    const stopped = cli(folder('a3'), third, 'next')
    expect(stopped.code).toBe(4)
    expect(stopped.json.kind).toBe('stopped')
    expect(stopped.json.why).toContain('red e2e')

    expect(cli(folder('a1'), null, 'resume').code).toBe(0)
    expect(cli(folder('a3'), third, 'next').json.kind).toBe('new')
  })
})

describe('touchClaim', () => {
  it('refreshes every claim of the caller and no other', () => {
    const old = new Date(0).toISOString()
    handClaim({ owner: { pid: 2147483646, start: null }, seenAt: old })
    handClaim({ key: 'app-core-002', id: 'core-002', owner: { pid: 2147483646, start: null }, state: 'waiting', seenAt: old })
    handClaim({ key: 'app-core-003', id: 'core-003', lane: 'a2', owner: { pid: 2147483646, start: null }, seenAt: old })
    const owner = ownerOf(session())
    touchClaim({ workspace: ws('a1'), owner })
    for (const key of ['app-core-001', 'app-core-002']) expect(stored(key)).toMatchObject({ owner, seenAt: expect.not.stringMatching(/^1970/) })
    expect(stored('app-core-003').seenAt).toBe(old)
  })
})

describe('finished', () => {
  it('records only the repositories the task changed', () => {
    useFixture('all')
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    cli(folder('a1'), owner, 'next')
    const sha = commitIn(folder('a1', 'warpcad-native'), 'src/f1.rs')
    expect(cli(folder('a1'), owner, 'finished').code).toBe(0)
    expect(stored('app-core-001').shas).toEqual({ 'warpcad-native': sha })
  })

  it('refuses when nothing is committed, or something is not', () => {
    createLanes({ root: tmp, count: 1 })
    const owner = session()
    cli(folder('a1'), owner, 'next')
    expect(cli(folder('a1'), owner, 'finished').err).toContain('nothing is committed')
    commitIn(folder('a1'), 'src/f1.js')
    writeFiles(folder('a1'), { 'src/f1.js': 'more\n' })
    const got = cli(folder('a1'), owner, 'finished')
    expect(got.code).toBe(1)
    expect(got.err).toContain('warpcad/src/f1.js')
    expect(stored('app-core-001').state).toBe('working')
  })
})

describe('fail', () => {
  it('keeps the branch and leaves the lane ready to refresh', () => {
    createLanes({ root: tmp, count: 1 })
    cli(folder('a1'), session(), 'next')
    const sha = commitIn(folder('a1'), 'src/f1.js')
    writeFiles(folder('a1'), { 'src/f1.js': 'unsaved\n' })
    const refused = cli(folder('a1'), null, 'fail', '--why=red')
    expect(refused.code).toBe(1)
    expect(refused.err).toContain('wip: core-001')
    expect(readClaims(agentsDir)).toHaveLength(1)
    git(folder('a1'), 'commit', '-q', '-am', 'wip: core-001')

    expect(cli(folder('a1'), null, 'fail', '--why=red').code).toBe(0)
    expect(readClaims(agentsDir)).toEqual([])
    expect(branchOf(folder('a1'))).toBe('main')
    expect(git(folder('a1'), 'rev-parse', 'lane/app-core-001-1~1')).toBe(sha)

    writeFiles(join(tmp, 'warpcad'), { 'later.txt': 'later\n' })
    git(join(tmp, 'warpcad'), 'add', '-A')
    git(join(tmp, 'warpcad'), '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-m', 'later')
    expect(skips(createLanes({ root: tmp, count: 1 })[0])).toEqual([])
    expect(git(folder('a1'), 'rev-parse', 'HEAD')).toBe(git(join(tmp, 'warpcad'), 'rev-parse', 'main'))
    expect(hasBranch(folder('a1'), 'lane/app-core-001-1')).toBe(true)
  })

  it('next passes over a failed task until its row is no longer ▶ Ready, and status shows it', () => {
    const owner = ownerOf(session())
    const unmarked = () => JSON.parse(readFileSync(join(agentsDir, 'state/unmarked.json'), 'utf8'))
    claimNext({ workspace: ws('a1'), owner })
    failClaim({ workspace: ws('a1'), why: 'red unit tests' }) // its ⚠ mark is owed, as when fail could not make it
    expect(unmarked()).toMatchObject({ 'app-core-001': { id: 'core-001', lane: 'a1', repo: 'warpcad', why: 'red unit tests' } })

    const next = claimNext({ workspace: ws('a1'), owner })
    expect(next).toMatchObject({ kind: 'new', claim: { key: 'app-core-002' } })
    expect(next.passed).toContainEqual({ id: 'core-001', why: 'failed in a1, and its ⚠ mark is not made yet' })
    expect(claimNext({ workspace: ws(null), owner }).claim.key).toBe('app-core-003') // the main checkout reads the same queue
    expect(claimNext({ workspace: ws('a3', 'warpcad.github.io'), owner }).claim.key).toBe('site-build-901') // another queue forgets nothing
    expect(Object.keys(unmarked())).toEqual(['app-core-001'])
    expect(cli(folder('main'), null, 'status').out).toContain('failed: app-core-001 in a1, its ⚠ mark not made yet (red unit tests)')

    // The owed mark is made: the entry goes once next sees the row.
    const main = join(tmp, 'warpcad')
    const text = readFileSync(join(main, 'TODO/ROADMAP.md'), 'utf8')
    writeFiles(main, { 'TODO/ROADMAP.md': text.replace('| 1 | ▶ Ready |', '| 1 | ⚠ Failed, red |') })
    git(main, '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-am', 'mark core-001')
    expect(claimNext({ workspace: ws('a2'), owner }).claim.key).toBe('app-core-004')
    expect(unmarked()).toEqual({})

    // The owner queues it again: it is offered as any task.
    writeFiles(main, { 'TODO/ROADMAP.md': text })
    git(main, '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-am', 'queue core-001 again')
    expect(claimNext({ workspace: ws('a4'), owner }).claim.key).toBe('app-core-001')
  })

  it('refuses without a claim', () => {
    createLanes({ root: tmp, count: 1 })
    const got = cli(folder('a1'), null, 'fail', '--why=red')
    expect(got.code).toBe(1)
    expect(got.err).toContain('holds no task')
  })
})

describe('stop and resume', () => {
  it('stop needs a reason and stops every lane', () => {
    useFixture('all')
    expect(cli(folder('main'), null, 'stop').code).toBe(1)
    expect(cli(folder('main'), null, 'stop', '--why=five-minute pass due for M30').code).toBe(0)
    const got = cli(folder('main', 'warpcad-native'), session(), 'next')
    expect(got.code).toBe(4)
    expect(got.json.why).toBe('five-minute pass due for M30')
    expect(cli(folder('main'), null, 'status').out).toContain('stopped: five-minute pass due for M30')
    expect(cli(folder('main'), null, 'resume').code).toBe(0)
    expect(cli(folder('main'), session(), 'next').code).toBe(0)
  })
})

describe('create', () => {
  it('leaves a lane with a live claim alone', async () => {
    createLanes({ root: tmp, count: 2 })
    const owner = session()
    cli(folder('a1'), owner, 'next')
    git(folder('a1'), 'switch', '-q', 'main') // even on main, a live session may be about to switch
    const [a1, a2] = createLanes({ root: tmp, count: 2 })
    expect(a1.created).toEqual([])
    expect(skips(a1).map((s) => s.why)).toEqual(Array(2).fill('in use by a live session (app-core-001 in warpcad)'))
    expect(skips(a2)).toEqual([])
    await owner.kill()
    const [again] = createLanes({ root: tmp, count: 1 })
    expect(again.created).toEqual(['warpcad'])
    expect(skips(again).map((s) => s.why)).toEqual(['on branch lane/app-core-001-1'])
  })
})

describe('claim files', () => {
  it('are one JSON file per key', () => {
    cli(folder('main'), session(), 'next')
    expect(readdirSync(join(agentsDir, 'claims'))).toEqual(['app-core-001.json'])
  })
})
