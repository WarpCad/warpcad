// SPDX-License-Identifier: AGPL-3.0-or-later
//
// step23mf's backlog: the rows of the first table in its `TODO/ROADMAP.md`
// (`Order | Id | Milestone | Depends on | Task`), read from its `main` branch. A task's file is
// `TODO/<id>-*.md`, and its `**Status:**` line says when only the owner can move it.

import { join } from 'node:path'
import { affectedFiles, inRepo, list, show, showMany, trees } from './queue.mjs'

const REPO = 'step23mf'
const ID = /\b[a-z0-9]*[a-z][a-z0-9]*-\d+[a-z]?\b/g
const OWNERS = /needs user|blocked|closed|deferred|done/i
/** A mark in the roadmap row's Task cell that step23mf's `/run-todos` skips. Narrower than `OWNERS`: a title may say "done". */
const ROW_OWNERS = /needs user|blocked/i
/** How a task that only the owner can move starts its `problem`. */
export const NEEDS_OWNER = 'needs the owner: '

/**
 * @param {string} roadmap
 * @returns {string[][]} the cells of each row of the first table, without its two heading lines
 */
function firstTable(roadmap) {
  const table = /(?:^\|.*(?:\n|$))+/m.exec(roadmap)?.[0] ?? ''
  return table.trim().split('\n').slice(2).map((line) => line.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim()))
}

/**
 * step23mf's tasks, in queue order.
 * @param {{ root: string }} opts `root` is the folder holding the main checkouts
 * @returns {import('./queue.mjs').Task[]}
 */
export function readStepQueue({ root }) {
  const roadmap = show(root, `${REPO}/TODO/ROADMAP.md`)
  if (roadmap === null) throw new Error(`no TODO/ROADMAP.md on main in ${join(root, REPO)}`)
  const names = list(root, REPO, 'TODO').filter((n) => n.endsWith('.md'))
  const rows = firstTable(roadmap).map(([order, idCell = '', , depends = '', ...rest]) => {
    const id = idCell.match(ID)?.[0]
    const name = id && names.find((n) => n === `${id}.md` || n.startsWith(`${id}-`))
    return { order, id, depends: depends.match(ID) ?? [], title: rest.join(' | '), file: name ? `${REPO}/TODO/${name}` : '' }
  })
  const texts = showMany(root, rows.map((r) => r.file).filter(Boolean))
  const tree = trees(root)
  return rows.map(({ order, id, depends, title, file }) => {
    const task = { key: `step-${id ?? `row-${order}`}`, id: id ?? `row ${order}`, repo: REPO, title, file, model: 'sonnet', depends, files: [] }
    if (!id) return { ...task, problem: `roadmap row ${order} has no task id` }
    const text = texts.get(file) ?? null
    if (text === null) return { ...task, problem: `no task file TODO/${id}-*.md on main` }
    const status = /\*\*Status:\*\*[ \t]*(.*)$/m.exec(text)?.[1].trim() ?? ''
    const owners = OWNERS.test(status) ? status : ROW_OWNERS.test(title) ? `the roadmap row says ${title}` : ''
    return {
      ...task,
      files: [...new Set(affectedFiles(text).map((p) => inRepo(tree, REPO, p)))],
      ...(owners ? { problem: `${NEEDS_OWNER}${owners}` } : {}),
    }
  })
}
