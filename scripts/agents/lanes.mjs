// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Lanes: `<root>/.agents/a<n>` holds a clone of every repository, side by side as the main checkouts are.
// Each clone's `origin` is its main checkout, a local folder, so a stray push cannot reach GitHub.
// Refreshing a lane never discards work: a clone with uncommitted or unlanded changes is left alone.

import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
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
  const uncommitted = git(dir, 'status', '--porcelain').split('\n').filter(Boolean).length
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

  return Array.from({ length: count }, (_, i) => {
    const lane = `a${i + 1}`
    const laneDir = join(agentsDir, lane)
    mkdirSync(laneDir, { recursive: true })
    const ready = []
    const skipped = []

    for (const { dir: repo } of REPOS) {
      const main = join(root, repo)
      const dir = join(laneDir, repo)
      if (!existsSync(join(main, '.git'))) {
        skipped.push({ repo, why: `not found in ${root}` })
        continue
      }
      const storage = join(main, '.git/lfs')
      if (!existsSync(dir)) {
        // lfs.storage is set as part of the clone, so the first checkout finds the pictures.
        git(root, 'clone', '--quiet', '--branch', 'main', '--config', `lfs.storage=${storage}`, main, dir)
      } else if (!existsSync(join(dir, '.git'))) {
        skipped.push({ repo, why: `${dir} is not a clone` })
        continue
      } else {
        const { uncommitted, unlanded } = pending(dir)
        if (uncommitted || unlanded) {
          skipped.push({ repo, why: uncommitted ? `${uncommitted} uncommitted file(s)` : `${unlanded} unlanded commit(s)` })
          continue
        }
        git(dir, 'switch', '--quiet', 'main')
        git(dir, 'merge', '--quiet', '--ff-only', 'origin/main')
      }
      git(dir, 'config', 'user.email', email)
      if (name) git(dir, 'config', 'user.name', name)
      git(dir, 'config', 'core.hooksPath', '.githooks')
      git(dir, 'config', 'lfs.storage', storage)
      exclude(dir, SETTINGS)
      copyModules(main, dir)
      ready.push(repo)
    }

    // Written after the cloning, so that each one can name the others that exist.
    for (const repo of ready) {
      const settings = {
        permissions: {
          allow: laneGrants(repo),
          additionalDirectories: REPOS.map((r) => join(laneDir, r.dir)).filter((d) => d !== join(laneDir, repo) && existsSync(d)),
        },
        env: { WARPCAD_LANE_PORT: String(4173 + 10 * (i + 1)), CARGO_TARGET_DIR: join(agentsDir, 'cargo-target') },
      }
      mkdirSync(join(laneDir, repo, '.claude'), { recursive: true })
      writeFileSync(join(laneDir, repo, SETTINGS), `${JSON.stringify(settings, null, 2)}\n`)
    }
    return { lane, created: ready, skipped }
  })
}

/**
 * What each lane holds, and who has the heavy-work slot.
 * @param {{ root: string }} opts
 * @returns {object[]} one `{ lane, repos: [{ repo, branch, uncommitted, unlanded }] }` per lane in number
 * order, then `{ slot }`: the holder's record, or null when the slot is free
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
        return { repo, branch: git(dir, 'branch', '--show-current'), ...pending(dir) }
      }),
    }))
  const holder = readHolder(agentsDir)
  return [...lanes, { slot: holder && isGroupAlive(holder) ? holder : null }]
}
