// SPDX-License-Identifier: AGPL-3.0-or-later
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readStepQueue } from './queue-step.mjs'
import { pickNext, readQueue } from './queue.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, writeFiles } from './testRepos.js'

let base
let restore
let tmp // the workspace root of one test

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'step-base-')))
  restore = isolateGit(base)
  makeRepos(join(base, 'root'), { lfs: false, repos: ['step23mf'] })
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'step-')))
  cpSync(join(base, 'root'), tmp, { recursive: true })
})
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

/** @param {Record<string, string>} files commit them on step23mf's main */
function commit(files) {
  const dir = join(tmp, 'step23mf')
  writeFiles(dir, files)
  git(dir, 'add', '-A')
  git(dir, '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-m', 'more')
}

/** @returns {string} a roadmap whose first table has these rows */
const roadmap = (...rows) => `# Roadmap

| Order | Id | Milestone | Depends on | Task |
|---|---|---|---|---|
${rows.join('\n')}

⏸ marks a milestone's last task.

| Order | Id | Milestone | Depends on | Task |
|---|---|---|---|---|
| 99 | zz-001 | M9 | — | another table |
`

describe('readStepQueue', () => {
  beforeEach(() => {
    commit({
      'TODO/ROADMAP.md': roadmap(
        '| 6 | 3mf-002 | M2 | cli-001 | Check consumers |',
        '| 11 | build-002 | M3 ⏸ | docs-001 | Publish to npm |',
      ),
      'TODO/3mf-002-consumer-check.md': '# 3mf-002\n\n**Milestone:** M2 · **Depends on:** cli-001 · **Status:** closed as partial.\n',
      'TODO/build-002-publish.md': '# build-002\n\n**Milestone:** M3 · **Depends on:** docs-001 ·\n**Status:** needs user decisions (name)\n',
    })
  })

  it('returns the first table in order, and leaves both owner tasks', () => {
    const tasks = readStepQueue({ root: tmp })
    expect(tasks.map((t) => t.id)).toEqual(['3mf-002', 'build-002'])
    expect(tasks[0]).toEqual({ key: 'step-3mf-002', id: '3mf-002', repo: 'step23mf', title: 'Check consumers', file: 'step23mf/TODO/3mf-002-consumer-check.md', model: 'sonnet', depends: ['cli-001'], files: [], problem: 'needs the owner: closed as partial.' })
    expect(tasks[1].problem).toBe('needs the owner: needs user decisions (name)')
    expect(pickNext({ tasks, doneIds: new Set(), claims: [], skip: [] }).task).toBeNull()
  })

  it('takes an open task, and reports a row with no file', () => {
    commit({
      'TODO/ROADMAP.md': roadmap('| 1 | cli-003 | M1 | — | Gone |', '| 2 | cli-004 | M1 | — | Open |'),
      'TODO/cli-004-x.md': '**Status:** open\n\n## Affected files\n\n- `src/a.js`\n',
    })
    const tasks = readQueue({ root: tmp, repo: 'step23mf' })
    expect(tasks[0].problem).toContain('cli-003')
    expect(tasks[1]).toMatchObject({ files: ['step23mf/src/a.js'], depends: [] })
    expect(tasks[1].problem).toBeUndefined()
  })

  it('leaves a row whose Task cell says needs user or blocked, but not one whose title says done', () => {
    commit({
      'TODO/ROADMAP.md': roadmap(
        '| 1 | cli-004 | M1 | — | Publish (**needs user:** the account) |',
        '| 2 | cli-005 | M1 | — | Convert (**blocked:** ⚠ Failed 2026-12-19) |',
        '| 3 | cli-006 | M1 | — | Mark parts done and closed |',
      ),
      'TODO/cli-004-x.md': '**Status:** open\n',
      'TODO/cli-005-x.md': '**Status:** open\n',
      'TODO/cli-006-x.md': '**Status:** open\n',
    })
    const tasks = readStepQueue({ root: tmp })
    expect(tasks[0].problem).toBe('needs the owner: the roadmap row says Publish (**needs user:** the account)')
    expect(tasks[1].problem).toContain('needs the owner: the roadmap row says Convert (**blocked:**')
    expect(tasks[2].problem).toBeUndefined()
    expect(pickNext({ tasks, doneIds: new Set(), claims: [], skip: [] }).task?.id).toBe('cli-006')
  })

  it('ignores uncommitted edits', () => {
    writeFiles(join(tmp, 'step23mf'), { 'TODO/ROADMAP.md': roadmap() })
    expect(readStepQueue({ root: tmp })).toHaveLength(2)
  })
})
