// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLanes, LANE_GRANTS, laneGrants, laneStatus, REPOS } from './lanes.mjs'
import { withLock, writeState } from './state.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, PICTURE, writeFiles } from './testRepos.js'

// Each case builds git checkouts and runs child processes: seconds with several lanes running (testing-078).
vi.setConfig({ testTimeout: 30_000 })
vi.setConfig({ hookTimeout: 30_000 })
// A synchronous child blocks the worker, where neither limit above can stop it, so it has its own.
const CLI_LIMIT = { timeout: 30_000, killSignal: /** @type {const} */ ('SIGKILL') }

const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))
const DIRS = ['warpcad', 'warpcad-native', 'warpcad.github.io', 'step23mf']

let base
let restore
let tmp // the workspace root of one test

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'lanes-base-')))
  restore = isolateGit(base)
  // git-lfs runs on every checkout and commit in a repository with pictures, a dozen git processes each,
  // so only the tests about pictures and the hooks git-lfs would write use them.
  makeRepos(join(base, 'root'), { lfs: false })
  makeRepos(join(base, 'lfs'))
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'lanes-')))
  cpSync(join(base, 'root'), tmp, { recursive: true })
})
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

/** @returns {void} make this test's main checkouts the ones with an LFS picture and hooks */
function withPictures() {
  rmSync(tmp, { recursive: true, force: true })
  cpSync(join(base, 'lfs'), tmp, { recursive: true })
}

/** @param {string} repo @returns {string} that repository in lane a1 */
const lane = (repo) => join(tmp, '.agents/a1', repo)
/** @param {string} repo @returns {string} its main checkout */
const main = (repo) => join(tmp, repo)
const make = (count = 1) => createLanes({ root: tmp, count })

/** @param {string} repo @returns {void} add a commit on the main checkout */
function commitOnMain(repo, file = 'later.txt') {
  writeFiles(main(repo), { [file]: 'later\n' })
  git(main(repo), 'add', '-A')
  git(main(repo), '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-m', 'later')
}

/**
 * Run the CLI as a session would, with nothing inherited that would change what it sees.
 * @param {string} cwd
 * @param {...string} args
 * @returns {{ code: number, out: string, err: string }}
 */
function cli(cwd, ...args) {
  const env = { ...process.env }
  for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID']) delete env[key]
  try {
    const out = execFileSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...CLI_LIMIT })
    return { code: 0, out, err: '' }
  } catch (e) {
    return { code: e.status, out: e.stdout, err: e.stderr }
  }
}

describe('grants', () => {
  it('are the twelve approved ones and the lane command', () => {
    expect(LANE_GRANTS).toEqual([
      'Bash(git diff *)', 'Bash(git log *)', 'Bash(git show *)', 'Bash(git status)',
      'Bash(node scripts/todo-progress.mjs *)', 'Bash(npm run *)', 'Bash(npx playwright *)', 'Bash(npx storybook *)',
      'Bash(npx vitest *)', 'Bash(printf * >> TODO/BUDGET.md)', 'Bash(wc -l *)', 'Edit(TODO/BUDGET.md)',
      'Bash(node scripts/agents/lane.mjs *)',
    ])
    expect(laneGrants('warpcad')).toEqual(LANE_GRANTS)
    expect(laneGrants('step23mf')).toEqual([...LANE_GRANTS.slice(0, -1), 'Bash(node ../warpcad/scripts/agents/lane.mjs *)'])
  })

  it('list the repositories in landing order', () => {
    expect(REPOS).toEqual([
      { dir: 'warpcad', prefix: 'app' },
      { dir: 'warpcad-native', prefix: 'app' },
      { dir: 'warpcad.github.io', prefix: 'site' },
      { dir: 'step23mf', prefix: 'step' },
    ])
  })
})

describe('the start script', () => {
  const script = () => join(tmp, 'lane.sh')
  // A stand-in `claude` that reports where it was started and with what.
  const run = (...args) => {
    writeFiles(tmp, { 'bin/claude': '#!/bin/sh\npwd -P\nprintf "%s\\n" "$@"\n' })
    chmodSync(join(tmp, 'bin/claude'), 0o755)
    return spawnSync(script(), args, { cwd: '/', encoding: 'utf8', env: { ...process.env, PATH: `${join(tmp, 'bin')}:${process.env.PATH}` } })
  }

  beforeEach(() => {
    make()
  })

  const args = (...given) => run(...given).stdout.trim().split('\n').slice(1)

  it('starts the loop in the lane and repository asked for, in auto mode with Remote Control', () => {
    const out = run('a1', 'website').stdout.trim().split('\n')
    expect(out).toEqual([realpathSync(join(tmp, '.agents/a1/warpcad.github.io')),
      '--permission-mode', 'auto', '--remote-control', 'a1 website', '/loop /run-todos'])
  })

  it('lets either default be changed, and Remote Control be turned off', () => {
    expect(args('a1', '--permission-mode', 'manual', '--no-remote-control')).toEqual(['--permission-mode', 'manual', '/loop /run-todos'])
    expect(args('a1', '--permission-mode=plan', '--remote-control', 'mine'))
      .toEqual(['--permission-mode=plan', '--remote-control', 'mine', '/loop /run-todos'])
  })

  it('takes a lane number and defaults to the app', () => {
    expect(run('1').stdout.split('\n')[0]).toBe(realpathSync(join(tmp, '.agents/a1/warpcad')))
  })

  it('takes options without a repository', () => {
    expect(args('a1', '--model', 'opus')).toEqual(['--permission-mode', 'auto', '--remote-control', 'a1 app', '--model', 'opus', '/loop /run-todos'])
  })

  it('refuses a lane that does not exist, and an unknown repository', () => {
    expect(run('a9').status).not.toBe(0)
    expect(run('a1', 'nope').status).not.toBe(0)
    expect(run().stderr).toContain('usage:')
  })

  it('leaves a lane.sh it did not write alone', () => {
    writeFileSync(script(), 'mine\n')
    make()
    expect(readFileSync(script(), 'utf8')).toBe('mine\n')
  })
})

describe('createLanes', () => {
  it('clones every repository beside the others', () => {
    expect(make()).toEqual([{ lane: 'a1', created: DIRS, skipped: [] }])
    for (const repo of DIRS) expect(git(lane(repo), 'rev-parse', 'HEAD')).toBe(git(main(repo), 'rev-parse', 'HEAD'))
  })

  it('origin is the main checkout', () => {
    make()
    for (const repo of DIRS) expect(git(lane(repo), 'remote', 'get-url', 'origin')).toBe(main(repo))
  })

  it("commits with the main checkout's address", () => {
    make()
    for (const repo of DIRS) {
      expect(git(lane(repo), 'config', '--local', 'user.email')).toBe(APP_EMAIL)
      expect(git(lane(repo), 'config', '--local', 'user.name')).toBe('Test Owner')
    }
  })

  it('refuses without a local address in the app checkout', () => {
    git(main('warpcad'), 'config', '--unset', 'user.email')
    expect(() => make()).toThrow(/user\.email/)
    expect(existsSync(join(tmp, '.agents/a1'))).toBe(false)
  })

  it('shares LFS contents', () => {
    withPictures()
    make()
    for (const repo of DIRS) expect(git(lane(repo), 'config', '--local', 'lfs.storage')).toBe(join(main(repo), '.git/lfs'))
    expect(readFileSync(join(lane('warpcad'), 'docs/media/a.gif'), 'utf8')).toBe(PICTURE)
  })

  it('keeps hooks on', () => {
    make()
    for (const repo of DIRS) expect(git(lane(repo), 'config', '--local', 'core.hooksPath')).toBe('.githooks')
  })

  it('writes only the approved grants', () => {
    withPictures()
    make()
    for (const repo of DIRS) {
      const settings = JSON.parse(readFileSync(join(lane(repo), '.claude/settings.local.json'), 'utf8'))
      expect(settings).toEqual({
        permissions: { allow: laneGrants(repo), additionalDirectories: DIRS.filter((d) => d !== repo).map(lane) },
        env: { WARPCAD_LANE_PORT: '4183', CARGO_TARGET_DIR: join(tmp, '.agents/cargo-target') },
      })
      expect(git(lane(repo), 'check-ignore', '.claude/settings.local.json')).toBe('.claude/settings.local.json')
      expect(git(lane(repo), 'status', '--porcelain')).toBe('')
    }
  })

  it('website lanes get the website spelling', () => {
    make()
    const { permissions } = JSON.parse(readFileSync(join(lane('warpcad.github.io'), '.claude/settings.local.json'), 'utf8'))
    expect(permissions.allow).toContain('Bash(node ../warpcad/scripts/agents/lane.mjs *)')
    expect(permissions.allow).not.toContain('Bash(node scripts/agents/lane.mjs *)')
  })

  it('copies mcp/node_modules only where it exists', () => {
    make()
    expect(readFileSync(join(lane('warpcad'), 'mcp/node_modules/marker'), 'utf8')).toBe('mcp')
    for (const repo of DIRS) expect(readFileSync(join(lane(repo), 'node_modules/marker'), 'utf8')).toBe(repo)
    for (const repo of DIRS.slice(1)) expect(existsSync(join(lane(repo), 'mcp'))).toBe(false)
  })

  it('runs npm ci when the lockfile differs from the one beside the copy', () => {
    const lock = join(main('step23mf'), 'package-lock.json')
    writeFileSync(lock, readFileSync(lock, 'utf8') + '\n') // uncommitted: the lane gets the committed one
    make()
    expect(existsSync(join(lane('step23mf'), 'node_modules/marker'))).toBe(false)
  })

  it('never copies secrets', () => {
    make()
    expect(existsSync(join(lane('warpcad'), '.env.sentry.local'))).toBe(false)
  })

  it('skips a repository that is not there', () => {
    rmSync(main('step23mf'), { recursive: true })
    const [a1] = make()
    expect(a1.created).toEqual(DIRS.slice(0, 3))
    expect(a1.skipped).toEqual([{ repo: 'step23mf', why: expect.stringContaining('not found') }])
  })

  it('leaves unlanded work alone', () => {
    make()
    // A claim of the lane holds the branch; its session has gone, so only the work keeps the clone as it is.
    writeState(join(tmp, '.agents'), 'claims/app-001.json', { key: 'app-001', lane: 'a1', repo: 'warpcad', branch: 'lane/app-001-1', owner: { pid: 2147483646, start: null }, seenAt: new Date(0).toISOString() })
    writeFileSync(join(lane('warpcad'), 'half-done.txt'), 'x\n')
    git(lane('warpcad-native'), 'switch', '-q', '-c', 'lane/app-001-1')
    writeFileSync(join(lane('warpcad-native'), 'done.txt'), 'x\n')
    git(lane('warpcad-native'), 'add', '-A')
    git(lane('warpcad-native'), 'commit', '-q', '-m', 'wip')
    git(lane('warpcad-native'), 'switch', '-q', 'main')
    for (const repo of ['warpcad', 'warpcad-native']) commitOnMain(repo)
    const heads = () => ['warpcad', 'warpcad-native'].map((r) => [git(lane(r), 'rev-parse', 'HEAD'), git(lane(r), 'status', '--porcelain')])
    const before = heads()
    writeFileSync(join(lane('warpcad'), 'node_modules/marker'), 'mine')

    const [a1] = make()

    expect(a1.skipped.map((s) => s.repo)).toEqual(['warpcad', 'warpcad-native'])
    expect(a1.skipped[0].why).toContain('uncommitted')
    expect(a1.skipped[1].why).toContain('unlanded')
    expect(a1.created).toEqual(['warpcad.github.io', 'step23mf'])
    expect(heads()).toEqual(before)
    expect(readFileSync(join(lane('warpcad'), 'node_modules/marker'), 'utf8')).toBe('mine')
  })

  it('refreshes past a released lane branch, and keeps it', () => {
    make()
    git(lane('warpcad'), 'switch', '-q', '-c', 'lane/app-001-1') // a failed task: no claim holds it
    writeFileSync(join(lane('warpcad'), 'done.txt'), 'x\n')
    git(lane('warpcad'), 'add', '-A')
    git(lane('warpcad'), 'commit', '-q', '-m', 'wip: 001')
    const kept = git(lane('warpcad'), 'rev-parse', 'HEAD')
    git(lane('warpcad'), 'switch', '-q', 'main')
    commitOnMain('warpcad')

    expect(make()[0]).toEqual({ lane: 'a1', created: DIRS, skipped: [] })
    expect(git(lane('warpcad'), 'rev-parse', 'HEAD')).toBe(git(main('warpcad'), 'rev-parse', 'HEAD'))
    expect(git(lane('warpcad'), 'rev-parse', 'lane/app-001-1')).toBe(kept)
  })

  it('counts commits on a branch of any other name as unlanded', () => {
    make()
    git(lane('step23mf'), 'switch', '-q', '-c', 'mine')
    writeFileSync(join(lane('step23mf'), 'mine.txt'), 'x\n')
    git(lane('step23mf'), 'add', '-A')
    git(lane('step23mf'), 'commit', '-q', '-m', 'mine')
    git(lane('step23mf'), 'switch', '-q', 'main')
    expect(make()[0].skipped).toEqual([{ repo: 'step23mf', why: '1 unlanded commit(s)' }])
  })

  it('refreshes a clean lane', () => {
    make()
    for (const repo of DIRS) commitOnMain(repo)
    expect(make()[0]).toEqual({ lane: 'a1', created: DIRS, skipped: [] })
    for (const repo of DIRS) expect(git(lane(repo), 'rev-parse', 'HEAD')).toBe(git(main(repo), 'rev-parse', 'HEAD'))
  })

  it('takes a clean clone off a released lane branch, and keeps the branch', () => {
    make()
    git(lane('warpcad'), 'switch', '-q', '-c', 'lane/app-001-1') // no claim holds it
    commitOnMain('warpcad')
    expect(make()[0]).toEqual({ lane: 'a1', created: DIRS, skipped: [] })
    expect(git(lane('warpcad'), 'branch', '--show-current')).toBe('main')
    expect(git(lane('warpcad'), 'rev-parse', 'HEAD')).toBe(git(main('warpcad'), 'rev-parse', 'HEAD'))
    expect(git(lane('warpcad'), 'branch', '--list', 'lane/app-001-1')).not.toBe('')
  })

  it('leaves a released lane branch with uncommitted work alone', () => {
    make()
    git(lane('warpcad'), 'switch', '-q', '-c', 'lane/app-001-1')
    writeFileSync(join(lane('warpcad'), 'half-done.txt'), 'x\n')
    expect(make()[0].skipped).toEqual([{ repo: 'warpcad', why: 'on branch lane/app-001-1 with 1 uncommitted file(s)' }])
    expect(git(lane('warpcad'), 'branch', '--show-current')).toBe('lane/app-001-1')
  })

  it('leaves a clone on another branch alone, even with nothing on it', () => {
    make()
    writeState(join(tmp, '.agents'), 'claims/app-001.json', { key: 'app-001', lane: 'a1', repo: 'warpcad', branch: 'lane/app-001-1', owner: { pid: 2147483646, start: null }, seenAt: new Date(0).toISOString() })
    git(lane('warpcad'), 'switch', '-q', '-c', 'lane/app-001-1')
    git(lane('step23mf'), 'switch', '-q', '--detach')
    writeFileSync(join(lane('warpcad'), 'node_modules/marker'), 'mine')
    for (const repo of DIRS) commitOnMain(repo)

    const [a1] = make()

    expect(a1.skipped).toEqual([
      { repo: 'warpcad', why: 'on branch lane/app-001-1' },
      { repo: 'step23mf', why: 'on a detached HEAD' },
    ])
    expect(git(lane('warpcad'), 'branch', '--show-current')).toBe('lane/app-001-1')
    expect(readFileSync(join(lane('warpcad'), 'node_modules/marker'), 'utf8')).toBe('mine')
  })

  it('carries on past a clone that fails, and still writes its settings', () => {
    make()
    git(lane('warpcad-native'), 'remote', 'remove', 'origin') // the fetch fails
    rmSync(join(lane('warpcad-native'), '.claude'), { recursive: true })

    const [a1, a2] = make(2)

    expect(a1.created).toEqual(['warpcad', 'warpcad.github.io', 'step23mf'])
    expect(a1.skipped).toEqual([{ repo: 'warpcad-native', why: expect.stringMatching(/^failed: /) }])
    expect(a2).toEqual({ lane: 'a2', created: DIRS, skipped: [] })
    expect(existsSync(join(lane('warpcad-native'), '.claude/settings.local.json'))).toBe(true)
  })

  it('carries on past a failing npm ci', () => {
    withPictures()
    const lock = join(main('warpcad-native'), 'package-lock.json')
    const good = readFileSync(lock, 'utf8')
    writeFiles(main('warpcad-native'), { 'package-lock.json': '{' })
    git(main('warpcad-native'), '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-am', 'broken lockfile')
    writeFileSync(lock, good) // beside the copied folder, so the lane's differs and `npm ci` runs

    const [a1] = make()

    expect(a1.created).toEqual(['warpcad', 'warpcad.github.io', 'step23mf'])
    expect(a1.skipped).toEqual([{ repo: 'warpcad-native', why: expect.stringMatching(/^failed: /) }])
    for (const repo of DIRS) {
      expect(existsSync(join(lane(repo), '.claude/settings.local.json'))).toBe(true)
      expect(git(lane(repo), 'status', '--porcelain')).toBe('')
    }
  })

  it('gives each lane its own port', () => {
    make(2)
    const env = (n) => JSON.parse(readFileSync(join(tmp, `.agents/a${n}/warpcad/.claude/settings.local.json`), 'utf8')).env
    expect(env(2).WARPCAD_LANE_PORT).toBe('4193')
  })
})

describe('laneStatus', () => {
  it('reports each lane and what is unlanded in it', () => {
    make()
    writeFileSync(join(lane('warpcad'), 'half-done.txt'), 'x\n')
    const [a1, slot] = laneStatus({ root: tmp })
    expect(a1.lane).toBe('a1')
    expect(a1.repos[0]).toEqual({ repo: 'warpcad', branch: 'main', uncommitted: 1, unlanded: 0 })
    expect(slot).toEqual({ slot: null })
  })

  it("does not write a clone's index", () => {
    make()
    const index = join(lane('warpcad'), '.git/index')
    utimesSync(join(lane('warpcad'), 'package.json'), new Date(0), new Date(0)) // stale stat data in the index
    const before = readFileSync(index)
    laneStatus({ root: tmp })
    expect(readFileSync(index).equals(before)).toBe(true)
  })

  it('reports a clone it cannot read beside the others', () => {
    make()
    git(lane('warpcad-native'), 'remote', 'remove', 'origin')
    const [a1] = laneStatus({ root: tmp })
    expect(a1.repos[1]).toEqual({ repo: 'warpcad-native', error: expect.any(String) })
    expect(a1.repos[2]).toEqual({ repo: 'warpcad.github.io', branch: 'main', uncommitted: 0, unlanded: 0 })
  })

  it('names the slot holder only while its job is alive', async () => {
    mkdirSync(join(tmp, '.agents/locks'))
    // Its own process group, as a job under the slot has.
    const job = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
    const gone = new Promise((resolve) => job.on('exit', resolve))
    const holder = { label: 'build', lane: 'a1', repo: 'warpcad', pid: job.pid, start: null, since: new Date().toISOString() }
    writeFileSync(join(tmp, '.agents/locks/slot.json'), JSON.stringify(holder))
    try {
      expect(laneStatus({ root: tmp })).toEqual([{ slot: holder }])
    } finally {
      job.kill('SIGKILL')
      await gone
    }
    expect(laneStatus({ root: tmp })).toEqual([{ slot: null }])
  })
})

describe('lane.mjs', () => {
  it('status from the website folder', () => {
    make()
    const run = cli(join(lane('warpcad.github.io'), 'scripts'), 'status')
    expect(run.code).toBe(0)
    expect(run.out).toContain('You are in lane a1, repository warpcad.github.io')
    expect(run.out).toContain('slot: free')
  })

  it('create makes lanes from a main checkout', () => {
    const run = cli(main('warpcad'), 'create', '1')
    expect(run.code).toBe(0)
    expect(run.out).toContain('a1: ready warpcad, warpcad-native, warpcad.github.io, step23mf')
  })

  it.skipIf(!existsSync('/usr/bin/lockf'))('create waits for another create', async () => {
    let child
    let done
    await withLock(join(tmp, '.agents'), async () => {
      const env = { ...process.env }
      for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID']) delete env[key]
      child = spawn(process.execPath, [CLI, 'create', '1'], { cwd: main('warpcad'), env, stdio: 'ignore' })
      done = new Promise((resolve) => child.on('exit', resolve))
      // Until it has queued on the lock, or has ended without doing so.
      const queued = () => {
        try {
          execFileSync('pgrep', ['-P', String(child.pid), '-f', 'create.lock'], { stdio: 'ignore' })
          return true
        } catch {
          return false
        }
      }
      while (child.exitCode === null && !queued()) await new Promise((r) => setTimeout(r, 20))
      expect(existsSync(join(tmp, '.agents/a1'))).toBe(false)
    }, 'create.lock')
    expect(await done).toBe(0)
    expect(existsSync(lane('warpcad'))).toBe(true)
  })

  it('create exits 1 when a clone fails', () => {
    expect(cli(main('warpcad'), 'create', '1').code).toBe(0)
    git(lane('step23mf'), 'remote', 'remove', 'origin')
    const run = cli(main('warpcad'), 'create', '1')
    expect(run.code).toBe(1)
    expect(run.out).toContain('a1: skipped step23mf (failed: ')
  })

  it('create refuses more than four lanes', () => {
    for (const count of ['0', '5', '2x']) expect(cli(main('warpcad'), 'create', count).code).toBe(1)
    expect(existsSync(join(tmp, '.agents/a1'))).toBe(false)
  })

  it('exits 1 without a workspace', () => {
    rmSync(join(tmp, '.agents'), { recursive: true })
    const run = cli(main('warpcad'), 'status')
    expect(run.code).toBe(1)
    expect(run.err).toContain('.agents')
  })
})
