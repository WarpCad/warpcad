// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The backlog: which task a lane takes next, and which question and task numbers are free. Everything is
// read from each main checkout's `main` branch, never its working tree, so half-made edits there are not
// seen. The queue is the `▶ Ready` rows of **Next up** in the app's `TODO/ROADMAP.md`, which also lists
// the native repository's tasks.
//
// A file a task or a claim holds is written `<repository folder>/<path>`, so files are comparable across
// repositories.

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, posix } from 'node:path'
import { REPOS } from './lanes.mjs'
// These two import helpers from here in turn: safe, since neither side calls the other while loading.
import { readSiteQueue } from './queue-site.mjs'
import { readStepQueue } from './queue-step.mjs'

/**
 * @typedef {{ key: string, id: string, repo: string, title: string, file: string, model: string,
 *   depends: string[], files: string[], problem?: string }} Task
 */

const APP_REPOS = ['warpcad', 'warpcad-native'] // one numbering and one roadmap
export const ID = /^(?:[A-Z][A-Z0-9]*-)*([0-9]*[a-z][a-z0-9]*)-(\d+)[a-z]?(?=-|\.md$)/
const EXTENSIONS = /\.(?:[mc]?js|ts|vue|css|json|md|html|rs|swift|toml|ya?ml|plist|xml|svg|png|gif|jpg|kts?|gradle|sh|ps1|py|txt|lock|entitlements|webmanifest)$/

/**
 * Run git in a main checkout.
 * @param {string} dir
 * @param {...string} args
 * @returns {string}
 */
function git(dir, ...args) {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
}

/**
 * @param {string} root
 * @param {string} path `<repository folder>/<path in it>`
 * @returns {string|null} the file as committed on `main`, or null when it is not there
 */
export function show(root, path) {
  const [repo, ...rest] = path.split('/')
  try {
    return git(join(root, repo), 'show', `main:${rest.join('/')}`)
  } catch {
    return null
  }
}

/**
 * Several files as committed on `main`, with one git process per repository.
 * @param {string} root
 * @param {string[]} paths `<repository folder>/<path in it>`
 * @returns {Map<string, string|null>} each path's text, or null when it is not there
 */
export function showMany(root, paths) {
  const texts = new Map()
  const byRepo = new Map()
  for (const path of new Set(paths)) {
    const [repo, ...rest] = path.split('/')
    if (!byRepo.has(repo)) byRepo.set(repo, [])
    byRepo.get(repo).push([path, rest.join('/')])
  }
  for (const [repo, files] of byRepo) {
    let out = Buffer.alloc(0)
    try {
      out = execFileSync('git', ['cat-file', '--batch'], { cwd: join(root, repo), input: files.map(([, p]) => `main:${p}\n`).join(''), stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
    } catch {
      /* not a repository: every file is missing */
    }
    let at = 0
    for (const [path] of files) {
      const end = out.indexOf(10, at)
      if (end < 0) {
        texts.set(path, null)
        continue
      }
      const header = out.subarray(at, end).toString('utf8')
      const m = /^[0-9a-f]+ (\w+) (\d+)$/.exec(header)
      if (!m) {
        texts.set(path, null) // "<name> missing", or a name git could not parse
        at = end + 1
        continue
      }
      const size = Number(m[2])
      texts.set(path, m[1] === 'blob' ? out.subarray(end + 1, end + 1 + size).toString('utf8') : null)
      at = end + 1 + size + 1
    }
  }
  return texts
}

/**
 * @param {string} root
 * @param {string} repo
 * @param {string} folder
 * @returns {string[]} names of the files directly in `folder` on `main`
 */
export function list(root, repo, folder) {
  if (!existsSync(join(root, repo, '.git'))) return []
  return git(join(root, repo), 'ls-tree', '--name-only', 'main', `${folder}/`)
    .split('\n')
    .filter(Boolean)
    .map((p) => posix.basename(p))
}

/**
 * The paths named in a task file's "Affected files" section: its backticked words that look like a file or
 * a folder, without line numbers.
 * @param {string} markdown
 * @returns {string[]} as the task file writes them, each once
 */
export function affectedFiles(markdown) {
  const section = markdown.split(/^## Affected files[^\n]*$/m)[1]?.split(/^## /m)[0] ?? ''
  const paths = [...section.replace(/^\s*```[\s\S]*?^\s*```/gm, '').matchAll(/`([^`]+)`/g)]
    .map((m) => m[1])
    .map((word) => word.replace(/:\d[\d\s,:-]*$/, ''))
    .filter((word) => /^[\w.*@-][\w./*@[\]-]*$/.test(word) && (word.includes('/') || EXTENSIONS.test(word)) && !/^[A-Z]\/[A-Z]$|^\.[a-z]+$/.test(word) && !/^\.[\w.-]+$/.test(word))
  return [...new Set(paths)]
}

/**
 * @param {string} pattern a path where `*` stands for part of a name and `**` for any folders, none included
 * @returns {string} regular expression source
 */
function globSource(pattern) {
  const tokens = { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*' }
  return pattern.split(/(\*\*\/|\*\*|\*)/).map((part) => tokens[part] ?? part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('')
}

/**
 * Whether two claimed paths can name the same file. A path ending in `/` or holding `*` covers what it
 * matches.
 * @param {string} a `<repository folder>/<path>`
 * @param {string} b
 * @returns {boolean}
 */
export function filesOverlap(a, b) {
  const covers = (x, y) => (x.endsWith('/') && y.startsWith(x)) || (x.includes('*') && new RegExp(`^${globSource(x)}$`).test(y))
  return a === b || covers(a, b) || covers(b, a)
}

/**
 * @param {string} text a task file
 * @returns {Record<string, string>} its front matter, one string per key
 */
export function frontMatter(text) {
  const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? ''
  return Object.fromEntries([...block.matchAll(/^(\w+):[ \t]*(.*)$/gm)].map((m) => [m[1], m[2].trim()]))
}

/**
 * @param {string} root
 * @returns {(repo: string) => string[]} every file on `main` and every folder, which ends in `/`; read once
 */
export function trees(root) {
  const read = new Map()
  return (repo) => {
    if (!read.has(repo)) {
      const files = existsSync(join(root, repo, '.git')) ? git(join(root, repo), 'ls-tree', '-r', '-z', '--name-only', 'main').split('\0').filter(Boolean) : []
      const folders = files.flatMap((f) => f.split('/').slice(0, -1).map((_, i, parts) => `${parts.slice(0, i + 1).join('/')}/`))
      read.set(repo, [...files, ...new Set(folders)])
    }
    return read.get(repo)
  }
}

/**
 * Find what a path as written names: the path itself, or else the only one that ends with it.
 * @param {string[]} tree
 * @param {string} path may hold `*`, and may name a folder with or without its `/`
 * @returns {string|null} null when nothing matches, or more than one does
 */
function find(tree, path) {
  const bare = path.replace(/\/$/, '')
  const pattern = new RegExp(`^(.*/)??${globSource(bare)}(/?)$`)
  const found = new Set()
  for (const entry of tree) {
    const m = pattern.exec(entry)
    if (!m || (path.endsWith('/') && !m[2])) continue
    const full = `${m[1] ?? ''}${bare}${m[2]}`
    if (!m[1]) return full
    found.add(full)
  }
  return found.size === 1 ? [...found][0] : null
}

/**
 * A path that names its repository is taken at its word. Any other is looked for on `main` in the task's
 * repository, then in the app's; one found in neither stays as written, since it may be a new file.
 * @param {ReturnType<typeof trees>} tree
 * @param {string} repo the repository the task file is in
 * @param {string} path as the task file writes it
 * @returns {string} `<repository folder>/<path>`
 */
export function inRepo(tree, repo, path) {
  if (path.startsWith('../')) return posix.join(repo, path)
  if (path.includes('/') && REPOS.some((r) => r.dir === path.split('/')[0])) return path
  for (const r of new Set([repo, 'warpcad'])) {
    const found = find(tree(r), path)
    if (found) return `${r}/${found}`
  }
  return posix.join(repo, path)
}

/**
 * The files a task will touch. A section that points at "the files above" or "in the table" is filled
 * from the rest of the task: files only, since its prose names folders it does not change.
 * @param {string} text a task file
 * @returns {string[]} as the task file writes them
 */
function taskPaths(text) {
  const listed = affectedFiles(text)
  const section = text.split(/^## Affected files[^\n]*$/m)[1]?.split(/^## /m)[0] ?? ''
  if (!/\babove\b|\bin the table\b/i.test(section)) return listed
  const body = text.replace(/^---\n[\s\S]*?\n---/, '').replace(/^## Affected files[^\n]*$/gm, '')
  const named = affectedFiles(`## Affected files\n${body.replace(/^## /gm, '')}`)
    .filter((p) => EXTENSIONS.test(p) && !/^(?:\.claude|TODO)\//.test(p))
  return [...new Set([...listed, ...named])]
}

export const ROW = /^\|\s*\d+\s*\|\s*▶ Ready[^|]*\|[^|]*\|\s*\[`([a-z]+-\d+[a-z]?)`\]\(([^)#]+)[^)]*\)(.*)\|([^|]*)$/

/**
 * @param {Map<string, string|null>} texts the task files, read beforehand
 * @param {ReturnType<typeof trees>} tree
 * @param {string} line a row of Next up
 * @returns {Task|null} null when the row is not to be run. A ready row that cannot be read is a task with
 * a `problem`, so that it is reported
 */
function readRow(texts, tree, line) {
  if (!/^\|(?:[^|]*\|){0,2}?\s*▶ Ready/.test(line)) return null
  const cells = line.replace(/\|\s*$/, '')
  const row = ROW.exec(cells)
  if (!row) {
    const number = /^\|\s*(\d+)/.exec(line)?.[1] ?? '?'
    const id = /\b[a-z]+-\d+[a-z]?\b/.exec(line)?.[0] ?? `row ${number}`
    return { key: `app-${id}`, id, repo: 'warpcad', title: line, file: '', model: 'sonnet', depends: [], files: [], problem: `Next up row ${number} is ready but cannot be read` }
  }
  const [, id, link, description, model] = row
  const file = posix.join('warpcad/TODO', link)
  const repo = file.split('/')[0]
  const task = { key: `app-${id}`, id, repo, title: description.trim(), file, model: model.trim() || 'sonnet', depends: [], files: [] }
  if (!APP_REPOS.includes(repo)) return { ...task, problem: `its task file is outside the app and native repositories: ${link}` }
  const text = texts.get(file) ?? null
  if (text === null) return { ...task, problem: `no task file at ${file} on main` }
  const meta = frontMatter(text)
  if (meta.status === 'deferred') return null
  return {
    ...task,
    title: meta.title?.replace(/^(["'])(.*)\1$/, '$2') || task.title,
    depends: (meta.depends ?? '').replace(/[[\]"']/g, '').split(',').map((d) => d.trim()).filter(Boolean),
    files: [...new Set(taskPaths(text).map((p) => inRepo(tree, repo, p)))],
  }
}

/**
 * The tasks ready to run in the queue that `repo` reads, in queue order.
 * @param {{ root: string, repo?: string }} opts `root` is the folder holding the main checkouts
 * @returns {Task[]}
 */
export function readQueue({ root, repo = 'warpcad' }) {
  if (repo === 'warpcad.github.io') return readSiteQueue({ root })
  if (repo === 'step23mf') return readStepQueue({ root })
  const roadmap = show(root, 'warpcad/TODO/ROADMAP.md')
  if (roadmap === null) throw new Error(`no TODO/ROADMAP.md on main in ${join(root, 'warpcad')}`)
  const tree = trees(root)
  const lines = (roadmap.split(/^## Next up[^\n]*$/m)[1]?.split(/^## /m)[0] ?? '').split('\n')
  // Every task file at once: this runs under the state lock, which every session queues on.
  const files = lines.map((l) => ROW.exec(l.replace(/\|\s*$/, ''))?.[2]).filter(Boolean).map((link) => posix.join('warpcad/TODO', link))
  const texts = showMany(root, files.filter((f) => APP_REPOS.includes(f.split('/')[0])))
  return lines.map((line) => readRow(texts, tree, line)).filter(Boolean)
}

/**
 * @param {string} repo
 * @returns {string[]} the repositories that share its numbering
 */
function numbering(repo) {
  return APP_REPOS.includes(repo) ? APP_REPOS : [repo]
}

/**
 * The ids already closed, from the `TODO/done/` file names.
 * @param {{ root: string, repo: string }} opts
 * @returns {Set<string>}
 */
export function doneIds({ root, repo }) {
  const names = numbering(repo).flatMap((r) => list(root, r, 'TODO/done'))
  return new Set(names.map((n) => ID.exec(n)).filter(Boolean).map((m) => m[0].replace(/^(?:[A-Z][A-Z0-9]*-)+/, '')))
}

/**
 * Whether two repositories read the same queue: the app and native share the app's roadmap.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export const sameQueue = (a, b) => a === b || (APP_REPOS.includes(a) && APP_REPOS.includes(b))

/**
 * The first task in the queue that a lane may take now.
 * @param {{ tasks: Task[], doneIds: Set<string>, claims: { key: string, files: string[] }[], skip: string[],
 *   failed?: Record<string, string> }} opts `skip` holds ids this session will not take; `failed` maps the key
 *   of each failed task whose row is not marked yet to the lane it failed in
 * @returns {{ task: Task|null, passed: { id: string, why: string }[] }} `passed` says why each earlier
 * task was left
 */
export function pickNext({ tasks, doneIds: done, claims, skip, failed = {} }) {
  const why = (task) => {
    if (claims.some((c) => c.key === task.key)) return 'already claimed'
    if (Object.hasOwn(failed, task.key)) return `failed in ${failed[task.key]}, and its ⚠ mark is not made yet`
    if (skip.includes(task.id)) return 'in the skip list'
    if (task.problem) return task.problem
    const unmet = task.depends.filter((d) => !done.has(d))
    if (unmet.length) return `waits on ${unmet.join(', ')}`
    for (const claim of claims) {
      const file = task.files.find((f) => claim.files.some((c) => filesOverlap(f, c)))
      if (file) return `${file} is claimed by ${claim.key}`
    }
    return null
  }
  const passed = []
  for (const task of tasks) {
    const reason = why(task)
    if (!reason) return { task, passed }
    passed.push({ id: task.id, why: reason })
  }
  return { task: null, passed }
}

/**
 * @param {number} n
 * @returns {string} at least three digits
 */
const pad = (n) => String(n).padStart(3, '0')

/**
 * @param {string} dir a main checkout
 * @returns {number[]} every question number named under `TODO/` on `main`
 */
function questions(dir) {
  if (!existsSync(join(dir, '.git'))) return []
  try {
    return (git(dir, 'grep', '-I', '-h', '-o', '-w', '-E', 'Q[0-9]{3,}', 'main', '--', 'TODO').match(/\d+/g) ?? []).map(Number)
  } catch (e) {
    if (e.status === 1) return [] // no match
    throw e
  }
}

/**
 * The next free question number, one sequence over all repositories, and the next free task id of each
 * category in the caller's numbering.
 * @param {{ root: string, repo: string }} opts
 * @returns {{ question: string, ids: Record<string, string> }}
 */
export function nextNumbers({ root, repo }) {
  const highest = REPOS.flatMap((r) => questions(join(root, r.dir))).reduce((a, b) => Math.max(a, b), 0)
  const ids = {}
  for (const r of numbering(repo)) {
    for (const name of [...list(root, r, 'TODO'), ...list(root, r, 'TODO/done')]) {
      const m = ID.exec(name)
      if (m) ids[m[1]] = Math.max(ids[m[1]] ?? 0, Number(m[2]))
    }
  }
  return {
    question: `Q${pad(highest + 1)}`,
    ids: Object.fromEntries(Object.keys(ids).sort().map((c) => [c, `${c}-${pad(ids[c] + 1)}`])),
  }
}
