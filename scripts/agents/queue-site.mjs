// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The website's backlog: the `▶ Ready` rows of the **Findings queue** in `warpcad.github.io`'s
// `TODO/ROADMAP.md`, read from its `main` branch. Its ids are its own, so a `depends` id names a website task.

import { join, posix } from 'node:path'
import { REPOS } from './lanes.mjs'
import { doneIds, frontMatter, ID, list, ROW, show, showMany } from './queue.mjs'

const SITE = 'warpcad.github.io'
const APP = 'warpcad'
const HOME = /^~\/src\/@WarpCad\//

/**
 * @param {string} word a path as a website task file writes it
 * @returns {string} `<repository folder>/<path>`; a bare path is the app's
 */
function qualify(word) {
  const path = word.replace(HOME, '').replace(/^(?:\.\.\/)+/, '').replace(/:\d[\d\s,:-]*$/, '')
  const [first, ...rest] = path.split('/')
  if (!REPOS.some((r) => r.dir === first)) return `${APP}/${path}`
  return rest.length ? path : `${first}/`
}

/**
 * The files named in a website task's "Affected files" section: the first backticked word of each list item
 * that starts with one, after an optional `New:`.
 * @param {string} markdown
 * @returns {string[]} `<repository folder>/<path>`, each once
 */
export function siteFiles(markdown) {
  const section = markdown.split(/^## Affected files[^\n]*$/m)[1]?.split(/^## /m)[0] ?? ''
  const words = [...section.matchAll(/^[ \t]*(?:[-*+]|\d+\.)[ \t]+(?:New:[ \t]*)?`([^`\s]+)`/gm)].map((m) => m[1])
  return [...new Set(words.map(qualify))]
}

/**
 * @param {Map<string, string|null>} texts the task files, read beforehand
 * @param {Set<string>} known every open and done website id
 * @param {string} line a ready row of the Findings queue
 * @returns {import('./queue.mjs').Task|null} null when the task is not to be run. A row or task that cannot
 * be run is a task with a `problem`, so that it is reported
 */
function readRow(texts, known, line) {
  const row = ROW.exec(line.replace(/\|\s*$/, ''))
  const base = { repo: SITE, model: 'sonnet', depends: [], files: [] }
  if (!row) {
    const number = /^\|\s*(\d+)/.exec(line)?.[1] ?? '?'
    const id = /\b[a-z]+-\d+[a-z]?\b/.exec(line)?.[0] ?? `row ${number}`
    return { ...base, key: `site-${id}`, id, title: line, file: '', problem: `Findings queue row ${number} is ready but cannot be read` }
  }
  const [, id, link, description, model] = row
  const file = posix.join(SITE, 'TODO', link)
  const task = { ...base, key: `site-${id}`, id, title: description.trim(), file, model: model.trim() || 'sonnet' }
  if (!file.startsWith(`${SITE}/`)) return { ...task, problem: `its task file is outside the website repository: ${link}` }
  const text = texts.get(file) ?? null
  if (text === null) return { ...task, problem: `no task file at ${file} on main` }
  const meta = frontMatter(text)
  if (meta.status === 'done' || meta.status === 'deferred') return null
  const depends = (meta.depends ?? '').replace(/[[\]"']/g, '').split(',').map((d) => d.trim()).filter(Boolean)
  const unknown = depends.filter((d) => !known.has(d))
  return {
    ...task,
    title: meta.title?.replace(/^(["'])(.*)\1$/, '$2') || task.title,
    depends,
    files: siteFiles(text),
    ...(unknown.length ? { problem: `depends on ${unknown.join(', ')}, which no website task has` } : {}),
  }
}

/**
 * The website's tasks ready to run, in queue order.
 * @param {{ root: string }} opts `root` is the folder holding the main checkouts
 * @returns {import('./queue.mjs').Task[]}
 */
export function readSiteQueue({ root }) {
  const roadmap = show(root, `${SITE}/TODO/ROADMAP.md`)
  if (roadmap === null) throw new Error(`no TODO/ROADMAP.md on main in ${join(root, SITE)}`)
  const section = (name) => roadmap.split(new RegExp(`^## ${name}[^\\n]*$`, 'm'))[1]?.split(/^## /m)[0] ?? ''
  const held = new Set(section('Held').match(/\b[a-z]+-\d+[a-z]?\b/g))
  const lines = section('Findings queue')
    .split('\n')
    .filter((l) => /^\|[^|]*\|\s*▶ Ready/.test(l) && !held.has(ROW.exec(l.replace(/\|\s*$/, ''))?.[1]))
  const texts = showMany(root, lines.map((l) => ROW.exec(l.replace(/\|\s*$/, ''))?.[2]).filter(Boolean).map((link) => posix.join(SITE, 'TODO', link)))
  const open = list(root, SITE, 'TODO').map((name) => ID.exec(name)?.[0].replace(/^(?:[A-Z][A-Z0-9]*-)+/, '')).filter(Boolean)
  const known = new Set([...open, ...doneIds({ root, repo: SITE })])
  return lines.map((line) => readRow(texts, known, line)).filter(Boolean)
}
