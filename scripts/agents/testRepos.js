// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Test helper: temporary main checkouts of all four repositories, side by side with their own `.agents`
// folder, with an LFS picture and, in each but native, a roadmap and a task. Git reads only a temporary global config while these
// are in use, so nothing on this Mac (the owner's address, hooks, ignore rules) leaks into a test.

import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** The app checkout's local commit address: the one every lane must use. */
export const APP_EMAIL = '1+owner@users.noreply.example'

export const PICTURE = 'GIF89a lane picture, long enough to tell from an LFS pointer\n'

/**
 * Run git in a folder.
 * @param {string} cwd
 * @param {...string} args
 * @returns {string} trimmed standard output
 */
export function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/**
 * Point git at a global config inside `dir`, with a personal address and the LFS filters.
 * @param {string} dir a temporary folder
 * @returns {() => void} puts the environment back
 */
export function isolateGit(dir) {
  const file = join(dir, 'gitconfig')
  writeFileSync(file, `[user]
\tname = Test Owner
\temail = personal@example.com
[init]
\tdefaultBranch = main
[gc]
\tauto = 0
[maintenance]
\tauto = false
[filter "lfs"]
\tclean = git-lfs clean -- %f
\tsmudge = git-lfs smudge -- %f
\tprocess = git-lfs filter-process
\trequired = true
`)
  const before = { GIT_CONFIG_GLOBAL: process.env.GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM: process.env.GIT_CONFIG_NOSYSTEM }
  process.env.GIT_CONFIG_GLOBAL = file
  process.env.GIT_CONFIG_NOSYSTEM = '1'
  return () => {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

/**
 * Write files under a folder, making parent folders.
 * @param {string} dir
 * @param {Record<string, string>} files path to contents
 * @returns {void}
 */
export function writeFiles(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
}

/** Stand-ins for the npm scripts `land check` runs, which pass at once. */
const STUB_SCRIPTS = {
  warpcad: { typecheck: 'node -e 0', 'roadmap:check': 'node -e 0' },
  'warpcad-native': { check: 'node -e 0' },
}

/** The website's and step23mf's roadmaps and one ready task each, in their own formats. */
const BACKLOGS = {
  'warpcad.github.io': {
    'TODO/ROADMAP.md': '# Roadmap\n\n## Findings queue\n\n| # | State | Milestone | Task | Model |\n|---|---|---|---|---|\n| 1 | ▶ Ready | `FIND` | [`build-901`](FIND-build-901-first.md) The first task | sonnet |\n',
    'TODO/FIND-build-901-first.md': '---\ntitle: The first task\ndepends: []\nstatus: open\n---\n\n## Affected files\n\n- `~/src/@WarpCad/warpcad.github.io/index.md`\n',
  },
  step23mf: {
    'TODO/ROADMAP.md': '# Roadmap\n\n| Order | Id | Milestone | Depends on | Task |\n|---|---|---|---|---|\n| 1 | 3mf-901 | M1 | — | The first task |\n',
    'TODO/3mf-901-first.md': '# 3mf-901\n\n**Milestone:** M1 · **Status:** open\n',
  },
}

/**
 * A package.json and matching lockfile with no dependencies, so `npm ci` needs no network.
 * @param {string} name
 * @returns {Record<string, string>}
 */
function npmFiles(name) {
  const pkg = { name, version: '1.0.0' }
  const scripts = STUB_SCRIPTS[name]
  return {
    'package.json': `${JSON.stringify(scripts ? { ...pkg, scripts } : pkg)}\n`,
    'package-lock.json': `${JSON.stringify({ ...pkg, lockfileVersion: 3, requires: true, packages: { '': pkg } })}\n`,
  }
}

/**
 * The hook exactly as git-lfs writes it, so it finds nothing to add or upgrade.
 * @param {string} hook
 * @returns {string}
 */
function lfsHook(hook) {
  return `#!/bin/sh
command -v git-lfs >/dev/null 2>&1 || { printf >&2 "\\n%s\\n\\n" "This repository is configured for Git LFS but 'git-lfs' was not found on your path. If you no longer wish to use Git LFS, remove this hook by deleting the '${hook}' file in the hooks directory (set by 'core.hookspath'; usually '.git/hooks')."; exit 2; }
git lfs ${hook} "$@"
`
}

/**
 * Make the main checkouts and an empty `.agents` folder in `root`. Call `isolateGit` first.
 * @param {string} root
 * @param {{ lfs?: boolean, repos?: string[] }} [opts] `lfs: false` leaves out the LFS picture and hooks, so
 * git never starts git-lfs: for specs that do not test pictures, since it costs a dozen git processes per
 * checkout, commit and status. `repos` defaults to all four.
 * @returns {string} the root
 */
export function makeRepos(root, { lfs = true, repos = ['warpcad', 'warpcad-native', 'warpcad.github.io', 'step23mf'] } = {}) {
  mkdirSync(join(root, '.agents'), { recursive: true })
  for (const name of repos) {
    const dir = join(root, name)
    const app = name === 'warpcad'
    mkdirSync(dir)
    git(dir, 'init', '-q', '-b', 'main')
    if (app) git(dir, 'config', 'user.email', APP_EMAIL)
    writeFiles(dir, {
      ...npmFiles(name),
      '.gitignore': 'node_modules/\n.env.*\n.todo-progress/\n',
      'scripts/.keep': '',
      'node_modules/marker': name,
      ...BACKLOGS[name],
    })
    if (app) {
      writeFiles(dir, {
        ...Object.fromEntries(Object.entries(npmFiles('mcp')).map(([p, t]) => [`mcp/${p}`, t])),
        'mcp/node_modules/marker': 'mcp',
        ...(lfs ? { '.gitattributes': 'docs/media/**/*.gif filter=lfs diff=lfs merge=lfs -text\n', 'docs/media/a.gif': PICTURE } : {}),
        '.env.sentry.local': 'SENTRY_AUTH_TOKEN=not-a-real-token\n',
        'TODO/ROADMAP.md': '# Roadmap\n\n## Next up\n\n| # | State | Milestone | Task | Model |\n|---|---|---|---|---|\n| 1 | ▶ Ready | `FIND` | [`core-001`](core-001-first.md) The first task | sonnet |\n',
        'TODO/core-001-first.md': '# core-001\n\n## Affected files\n\n- `src/a.js`\n',
      })
    }
    // As in the real app, which commits its LFS hooks: otherwise git-lfs writes them into the lane clone.
    if (app && lfs) {
      for (const hook of ['post-checkout', 'post-commit', 'post-merge', 'pre-push']) {
        writeFiles(dir, { [`.githooks/${hook}`]: lfsHook(hook) })
        chmodSync(join(dir, '.githooks', hook), 0o755)
      }
    }
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '-m', 'first')
  }
  return root
}
