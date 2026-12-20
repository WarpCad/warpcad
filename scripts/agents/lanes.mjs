// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Lanes: `<root>/.agents/a<n>` holds a clone of every repository, side by side as the main checkouts are.
// Each clone's `origin` is its main checkout, a local folder, so a stray push cannot reach GitHub.
// Refreshing a lane never discards work: a lane whose session is alive is left alone, and so is a clone with
// uncommitted or unlanded changes, or one that is not on `main`, because a session may be working there. A
// `lane/` branch that no claim of the lane holds is released work (a failed task, or one another lane took
// over): it is kept, does not stop the refresh, which moves only `main`, and a clean clone on it is switched
// back to `main` first.

import { execFileSync } from 'node:child_process'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { laneClaims, ownerAlive } from './claims.mjs'
import { isGroupAlive } from './process.mjs'
import { readHolder } from './slot.mjs'

/** @type {{ dir: string, prefix: 'app' | 'site' | 'step' }[]} the repositories, in landing order */
export const REPOS = [
  { dir: 'warpcad', prefix: 'app' },
  { dir: 'warpcad-native', prefix: 'app' }, // it shares the app's numbering
  { dir: 'warpcad.github.io', prefix: 'site' },
  { dir: 'step23mf', prefix: 'step' },
]

/** The permissions the owner approved for a lane session in the app, plus the lane command. */
export const LANE_GRANTS = [
  'Bash(git diff *)', 'Bash(git log *)', 'Bash(git show *)', 'Bash(git status)',
  'Bash(node scripts/todo-progress.mjs *)', 'Bash(npm run *)', 'Bash(npx playwright *)', 'Bash(npx storybook *)',
  'Bash(npx vitest *)', 'Bash(printf * >> TODO/BUDGET.md)', 'Bash(wc -l *)', 'Edit(TODO/BUDGET.md)',
  'Bash(node scripts/agents/lane.mjs *)',
]

const START = 'lane.sh'
const STARTED_BY = '# Written by `npm run lanes -- create`.'
// The app's queue covers native tasks too, so native has no session of its own.
const START_SCRIPT = `#!/usr/bin/env bash
${STARTED_BY} It is rewritten each time.
# Start a backlog agent in a lane: ./lane.sh <lane> [app|website|step23mf] [claude options]
# It starts in auto mode with Remote Control. --permission-mode <mode> changes the mode;
# --no-remote-control turns Remote Control off.
set -euo pipefail

usage() {
  echo "usage: $0 <lane, such as a1 or 1> [app|website|step23mf] [claude options]" >&2
  exit 2
}

[ $# -ge 1 ] || usage
lane="a\${1#a}"
shift

repo=warpcad
label=app
case "\${1-}" in
  app) shift ;;
  website) label=website; repo=warpcad.github.io; shift ;;
  step23mf) label=step23mf; repo=step23mf; shift ;;
  '' | -*) ;;
  *) usage ;;
esac

dir="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)/.agents/$lane/$repo"
if [ ! -d "$dir" ]; then
  echo "$0: no $dir; create lanes with: npm run lanes -- create <1-4> (in warpcad)" >&2
  exit 1
fi
cd "$dir"

mode=default
remote=default
for arg in "$@"; do
  shift
  case "$arg" in
    --no-remote-control) remote=given; continue ;;
    --remote-control | --remote-control=*) remote=given ;;
    --permission-mode | --permission-mode=*) mode=given ;;
  esac
  set -- "$@" "$arg"
done
# The name goes with the flag, or claude would read the prompt as the name.
if [ $remote = default ]; then set -- --remote-control "$lane $label" "$@"; fi
if [ $mode = default ]; then set -- --permission-mode auto "$@"; fi

exec claude "$@" '/loop /run-todos'
`

const SETTINGS = '.claude/settings.local.json'
const PACKAGES = ['.', 'mcp'] // folders that may hold their own node_modules

/**
 * The grants for a lane session in one repository. Outside the app, the lane command is the app's copy.
 * @param {string} repo folder name
 * @returns {string[]}
 */
export function laneGrants(repo) {
  if (repo === 'warpcad') return [...LANE_GRANTS]
  return [...LANE_GRANTS.slice(0, -1), 'Bash(node ../warpcad/scripts/agents/lane.mjs *)']
}

/**
 * @param {string} cwd
 * @param {...string} args
 * @returns {string} trimmed standard output of git
 */
function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/**
 * @param {string} cwd
 * @param {...string} args `git config` arguments
 * @returns {string|null} the value, or null when unset
 */
function config(cwd, ...args) {
  try {
    return git(cwd, 'config', ...args) || null
  } catch {
    return null
  }
}

/**
 * How much work a clone holds that its main checkout lacks. Fetches first, which moves only
 * remote-tracking refs.
 * @param {string} dir a clone in a lane
 * @returns {{ uncommitted: number, unlanded: number }} changed files, and commits on any branch
 */
function pending(dir) {
  // --no-optional-locks: never write the index under a session that is working in the clone.
  const uncommitted = git(dir, '--no-optional-locks', 'status', '--porcelain').split('\n').filter(Boolean).length
  git(dir, 'fetch', '--quiet', 'origin')
  const unlanded = Number(git(dir, 'rev-list', '--count', 'HEAD', '--branches', '--not', 'refs/remotes/origin/main'))
  return { uncommitted, unlanded }
}

/**
 * Keep a file out of git in this clone only.
 * @param {string} dir
 * @param {string} path
 * @returns {void}
 */
function exclude(dir, path) {
  const file = join(dir, '.git/info/exclude')
  mkdirSync(join(dir, '.git/info'), { recursive: true })
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  if (!text.split('\n').includes(path)) appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}${path}\n`)
}

/**
 * Replace the clone's `node_modules` with a copy-on-write copy of the main checkout's, then `npm ci` where
 * the clone's lockfile differs from the one beside what was copied.
 * @param {string} from the main checkout
 * @param {string} to the clone
 * @returns {void}
 */
function copyModules(from, to) {
  for (const pkg of PACKAGES) {
    const source = join(from, pkg, 'node_modules')
    if (!existsSync(source) || !existsSync(join(to, pkg))) continue
    const target = join(to, pkg, 'node_modules')
    rmSync(target, { recursive: true, force: true })
    execFileSync('cp', [process.platform === 'darwin' ? '-Rc' : '-R', source, target], { stdio: 'pipe' })
    const lock = (dir) => {
      const file = join(dir, pkg, 'package-lock.json')
      return existsSync(file) ? readFileSync(file, 'utf8') : null
    }
    if (lock(to) !== null && lock(to) !== lock(from)) execFileSync('npm', ['ci'], { cwd: join(to, pkg), stdio: 'pipe' })
  }
}

/**
 * The first line of what went wrong, from a failed command's own output when it has any.
 * @param {Error & { stderr?: Buffer|string }} e
 * @returns {string}
 */
function reason(e) {
  return String(e.stderr || e.message).trim().split('\n')[0]
}

/**
 * Commits a refresh must not pass over: on HEAD, or on any branch except a released `lane/` branch.
 * @param {string} dir a clone, after a fetch
 * @param {string[]} held branches the lane's claims hold
 * @returns {number}
 */
function unreleased(dir, held) {
  const branches = git(dir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/').split('\n').filter(Boolean)
  const kept = branches.filter((b) => !b.startsWith('lane/') || held.includes(b)).map((b) => `refs/heads/${b}`)
  return Number(git(dir, 'rev-list', '--count', 'HEAD', ...kept, '--not', 'refs/remotes/origin/main'))
}

/**
 * Clone one repository into a lane, or bring its clone up to date.
 * @param {{ main: string, dir: string, email: string, name: string|null, held: string[] }} opts `main` is
 * the main checkout, `dir` the clone, `held` the branches the lane's claims hold
 * @returns {string|null} why the clone was left as it was, or null when it is ready
 */
function setUp({ main, dir, email, name, held }) {
  const storage = join(main, '.git/lfs')
  if (!existsSync(dir)) {
    // lfs.storage is set as part of the clone, so the first checkout finds the pictures.
    git(dirname(dir), 'clone', '--quiet', '--branch', 'main', '--config', `lfs.storage=${storage}`, main, dir)
  } else if (!existsSync(join(dir, '.git'))) {
    return `${dir} is not a clone`
  } else {
    // A clean clone on a task branch may be a session that has claimed work and not yet edited. A released
    // `lane/` branch (failed, or adopted by another lane) is left for `main` when nothing is uncommitted.
    const branch = git(dir, 'branch', '--show-current')
    if (branch !== 'main') {
      if (!branch.startsWith('lane/') || held.includes(branch)) return branch ? `on branch ${branch}` : 'on a detached HEAD'
      const changed = git(dir, '--no-optional-locks', 'status', '--porcelain').split('\n').filter(Boolean).length
      if (changed) return `on branch ${branch} with ${changed} uncommitted file(s)`
      git(dir, 'switch', '--quiet', 'main')
    }
    const { uncommitted } = pending(dir)
    if (uncommitted) return `${uncommitted} uncommitted file(s)`
    const unlanded = unreleased(dir, held)
    if (unlanded) return `${unlanded} unlanded commit(s)`
    git(dir, 'merge', '--quiet', '--ff-only', 'origin/main')
  }
  git(dir, 'config', 'user.email', email)
  if (name) git(dir, 'config', 'user.name', name)
  git(dir, 'config', 'core.hooksPath', '.githooks')
  git(dir, 'config', 'lfs.storage', storage)
  exclude(dir, SETTINGS)
  copyModules(main, dir)
  return null
}

/**
 * @param {string} agentsDir
 * @param {string} lane such as `a1`
 * @param {string} repo folder name
 * @returns {void}
 */
function writeSettings(agentsDir, lane, repo) {
  const laneDir = join(agentsDir, lane)
  const dir = join(laneDir, repo)
  const settings = {
    permissions: {
      allow: laneGrants(repo),
      additionalDirectories: REPOS.map((r) => join(laneDir, r.dir)).filter((d) => d !== dir && existsSync(d)),
    },
    env: { WARPCAD_LANE_PORT: String(4173 + 10 * Number(lane.slice(1))), CARGO_TARGET_DIR: join(agentsDir, 'cargo-target') },
  }
  exclude(dir, SETTINGS)
  mkdirSync(join(dir, '.claude'), { recursive: true })
  writeFileSync(join(dir, SETTINGS), `${JSON.stringify(settings, null, 2)}\n`)
}

/**
 * Writes `<root>/lane.sh`, which starts an agent in a lane. A file of that name from elsewhere is left alone.
 * @param {string} root
 * @returns {void}
 */
function writeStartScript(root) {
  const file = join(root, START)
  if (existsSync(file) && !readFileSync(file, 'utf8').includes(STARTED_BY)) return
  writeFileSync(file, START_SCRIPT)
  chmodSync(file, 0o755)
}

/**
 * Make or refresh lanes `a1` to `a<count>`.
 * @param {{ root: string, count: number }} opts `root` is the folder holding the main checkouts
 * @returns {{ lane: string, created: string[], skipped: { repo: string, why: string }[] }[]} `created`
 * names the clones that were made or brought up to date
 */
export function createLanes({ root: given, count }) {
  const root = realpathSync(given)
  const app = join(root, 'warpcad')
  // Every lane commits under the app checkout's own address, never the global one.
  const email = existsSync(app) ? config(app, '--local', 'user.email') : null
  if (!email) throw new Error(`set user.email in ${app} (git config --local user.email): lanes commit with it`)
  const name = config(app, 'user.name')
  const agentsDir = join(root, '.agents')

  writeStartScript(root)

  return Array.from({ length: count }, (_, i) => {
    const lane = `a${i + 1}`
    const laneDir = join(agentsDir, lane)
    mkdirSync(laneDir, { recursive: true })
    const ready = []
    const failed = [] // clones that exist and broke part way: they still need their settings
    const skipped = []
    // One repository's failure is reported, and the others and the later lanes are still made.
    const fail = (repo, e) => skipped.push({ repo, why: `failed: ${reason(e)}` })
    const claims = laneClaims(agentsDir, lane)
    const live = claims.find(ownerAlive)
    const held = claims.map((c) => c.branch).filter(Boolean)

    for (const { dir: repo } of REPOS) {
      const main = join(root, repo)
      const dir = join(laneDir, repo)
      if (!existsSync(join(main, '.git'))) {
        skipped.push({ repo, why: `not found in ${root}` })
        continue
      }
      // A live session may be switching branches or installing here: leave its lane alone.
      if (live && existsSync(dir)) {
        skipped.push({ repo, why: `in use by a live session (${live.key} in ${live.repo})` })
        continue
      }
      try {
        const why = setUp({ main, dir, email, name, held })
        if (why) skipped.push({ repo, why })
        else ready.push(repo)
      } catch (e) {
        fail(repo, e)
        if (existsSync(join(dir, '.git'))) failed.push(repo)
      }
    }

    // Written after the cloning, so that each one can name the others that exist.
    for (const repo of [...ready, ...failed]) {
      try {
        writeSettings(agentsDir, lane, repo)
      } catch (e) {
        fail(repo, e)
      }
    }
    return { lane, created: ready, skipped }
  })
}

/**
 * What each lane holds, and who has the heavy-work slot.
 * @param {{ root: string }} opts
 * @returns {object[]} one `{ lane, repos: [{ repo, branch, uncommitted, unlanded }] }` per lane in number
 * order, where a clone that cannot be read is `{ repo, error }`, then `{ slot }`: the holder's record, or null when the slot is free
 */
export function laneStatus({ root }) {
  const agentsDir = join(root, '.agents')
  const lanes = (existsSync(agentsDir) ? readdirSync(agentsDir) : [])
    .filter((n) => /^a\d+$/.test(n))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .map((lane) => ({
      lane,
      repos: REPOS.filter((r) => existsSync(join(agentsDir, lane, r.dir, '.git'))).map(({ dir: repo }) => {
        const dir = join(agentsDir, lane, repo)
        try {
          return { repo, branch: git(dir, 'branch', '--show-current'), ...pending(dir) }
        } catch (e) {
          return { repo, error: reason(e) }
        }
      }),
    }))
  const holder = readHolder(agentsDir)
  return [...lanes, { slot: holder && isGroupAlive(holder) ? holder : null }]
}
