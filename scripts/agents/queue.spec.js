// SPDX-License-Identifier: AGPL-3.0-or-later
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { affectedFiles, doneIds, filesOverlap, nextNumbers, pickNext, readQueue, sameQueue } from './queue.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, writeFiles } from './testRepos.js'

const CLI = fileURLToPath(new URL('./lane.mjs', import.meta.url))

let base
let restore
let tmp // the workspace root of one test

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'queue-base-')))
  restore = isolateGit(base)
  makeRepos(join(base, 'root'), { lfs: false }) // no pictures here: git-lfs would only slow every commit
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'queue-')))
  cpSync(join(base, 'root'), tmp, { recursive: true })
})
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

/** @param {string} repo @param {Record<string, string>} files commit them on the repository's main */
function commit(repo, files) {
  const dir = join(tmp, repo)
  writeFiles(dir, files)
  git(dir, 'add', '-A')
  git(dir, '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-m', 'more')
}

/** @param {...string} rows @returns {string} a roadmap with these Next up rows */
const roadmap = (...rows) => `# Roadmap

## Contents

| 1 | ▶ Ready | \`FIND\` | [\`core-999\`](core-999.md) outside Next up | sonnet |

## Next up — recommended TODOs

| # | State | Milestone | Task | Model |
|---|---|---|---|---|
| [Findings](#findings) | 3 queued | a summary row |
${rows.join('\n')}

## Held

| 9 | ▶ Ready | \`FIND\` | [\`core-998\`](core-998.md) held | sonnet |
`

/** @returns {string} one Next up row */
const row = (n, state, id, link, model = 'sonnet') => `| ${n} | ${state} | \`FIND\` | [\`${id}\`](${link}) Do \`a | b\` | ${model} |`

/** @returns {string} a task file */
const taskFile = (files = [], extra = '') => `---
title: A title
${extra}---

## Affected files

${files.map((f) => `- \`${f}\``).join('\n')}

## Proposed fix
`

/** @returns {object} a task as readQueue returns it */
const task = (id, over = {}) => ({ key: `app-${id}`, id, repo: 'warpcad', title: id, file: `warpcad/TODO/${id}.md`, model: 'sonnet', depends: [], files: [], ...over })

describe('affectedFiles', () => {
  it('takes the paths in the section and nothing else', () => {
    expect(affectedFiles('## Affected files\n\n- `src/a/b.js:42-97` (x)\n- The client files above\n- New: `e2e/x.e2e.js`\n\n## Proposed fix\n`src/no.js`'))
      .toEqual(['src/a/b.js', 'e2e/x.e2e.js'])
    expect(affectedFiles('## Problem\nnone')).toEqual([])
  })

  it('leaves out names that are not files', () => {
    const text = `## Affected files
- \`src/core/document.js\` (\`captureState\`, \`AbortSignal.timeout\`, the \`userParts\` map), \`:171-214\`
- \`docs/a.md:468, 487\`, \`package.json\`, \`docs/screenshots/gear-*.png\`, \`e2e/\`, \`src/b.js:1,
  9\`
- New \`TODO/FIND-…\` files; run \`grep -rn x src/components\`; \`/troubleshoot\`; \`plugin:lidar|*\`; \`https://example.com/a.json\`
- \`../warpcad/docs/mcp.md\` and again \`package.json\`
`
    expect(affectedFiles(text)).toEqual(['src/core/document.js', 'docs/a.md', 'package.json', 'docs/screenshots/gear-*.png', 'e2e/', 'src/b.js', '../warpcad/docs/mcp.md'])
  })

  it('leaves out a bare extension named in prose, so it cannot match another file', () => {
    expect(affectedFiles('## Affected files\n- `src/a/x.js` (new), each with a `.spec.js` (new)\n- `.vue` files\n')).toEqual(['src/a/x.js'])
  })
})

describe('filesOverlap', () => {
  it('compares files, folders and globs, per repository', () => {
    expect(filesOverlap('warpcad.github.io/.vitepress/', 'warpcad.github.io/.vitepress/config.mjs')).toBe(true)
    expect(filesOverlap('warpcad.github.io/scripts/check*.mjs', 'warpcad.github.io/scripts/check.mjs')).toBe(true)
    expect(filesOverlap('warpcad/docs/a.md', 'warpcad.github.io/docs/a.md')).toBe(false)
    expect(filesOverlap('warpcad/docs/a.md', 'warpcad/docs/a.md')).toBe(true)
    expect(filesOverlap('warpcad/docs/a.md', 'warpcad/docs/')).toBe(true)
    expect(filesOverlap('warpcad/docs/s/gear-*.png', 'warpcad/docs/')).toBe(true)
    expect(filesOverlap('warpcad/docs/a.md', 'warpcad/docs/a.mdx')).toBe(false)
    expect(filesOverlap('warpcad/scripts/check*.mjs', 'warpcad/scripts/check/a.mjs')).toBe(false)
    expect(filesOverlap('warpcad/a/**/*.js', 'warpcad/a/x.js')).toBe(true)
    expect(filesOverlap('warpcad/a/**/*.js', 'warpcad/a/b/c/x.js')).toBe(true)
    expect(filesOverlap('warpcad/a/**/*.js', 'warpcad/ab/x.js')).toBe(false)
  })
})

describe('readQueue', () => {
  beforeEach(() => {
    commit('warpcad-native', { 'TODO/M19-io-060-drop.md': taskFile(['src-tauri/src/lib.rs', '../warpcad/docs/native-apps.md', 'warpcad-native/README.md'], 'model: sonnet\n') })
    commit('warpcad', {
      'TODO/ROADMAP.md': roadmap(
        row(1, '▶ Ready', 'core-127', 'FIND-core-127-x.md', 'opus'),
        row(2, '⏳ Waits on 1', 'ui-201', 'FIND-ui-201.md'),
        row(3, '⚠ Parked', 'ui-108', 'FIND-ui-108.md'),
        row(4, '▶ Ready', 'io-060', '../../warpcad-native/TODO/M19-io-060-drop.md', ''),
        row(5, '▶ Ready', 'core-404', 'FIND-core-404-gone.md'),
        row(6, '▶ Ready', 'io-025', 'DEFER-io-025.md'),
        row(7, '▶ Ready', 'ui-202', 'FIND-ui-202.md'),
      ),
      'TODO/FIND-core-127-x.md': taskFile(['src/core/document.js'], 'depends: [core-066, core-067]\n'),
      'TODO/DEFER-io-025.md': taskFile([], 'status: deferred\n'),
      'TODO/FIND-ui-202.md': '# no front matter and no list\n',
    })
  })

  it('returns the ready rows of Next up in order', () => {
    const tasks = readQueue({ root: tmp })
    expect(tasks.map((t) => t.id)).toEqual(['core-127', 'io-060', 'core-404', 'ui-202'])
    expect(tasks[0]).toEqual({ key: 'app-core-127', id: 'core-127', repo: 'warpcad', title: 'A title', file: 'warpcad/TODO/FIND-core-127-x.md', model: 'opus', depends: ['core-066', 'core-067'], files: ['warpcad/src/core/document.js'] })
    expect(tasks[3]).toMatchObject({ title: 'Do `a | b`', model: 'sonnet', depends: [], files: [] })
  })

  it('resolves a native row to the native repository', () => {
    const native = readQueue({ root: tmp, repo: 'warpcad-native' })[1]
    expect(native).toMatchObject({ key: 'app-io-060', repo: 'warpcad-native', model: 'sonnet', file: 'warpcad-native/TODO/M19-io-060-drop.md' })
    expect(native.files).toEqual(['warpcad-native/src-tauri/src/lib.rs', 'warpcad/docs/native-apps.md', 'warpcad-native/README.md'])
  })

  it('marks a row whose file is missing', () => {
    const gone = readQueue({ root: tmp })[2]
    expect(gone.problem).toContain('warpcad/TODO/FIND-core-404-gone.md')
    expect(gone.files).toEqual([])
  })

  it('ignores uncommitted edits', () => {
    writeFiles(join(tmp, 'warpcad'), { 'TODO/ROADMAP.md': roadmap(), 'TODO/FIND-core-404-gone.md': 'x' })
    const tasks = readQueue({ root: tmp })
    expect(tasks).toHaveLength(4)
    expect(tasks[2].problem).toBeDefined()
  })
})

describe('readQueue, paths as task files really write them', () => {
  const files = (id) => readQueue({ root: tmp }).find((t) => t.id === id).files

  beforeEach(() => {
    commit('warpcad-native', {
      'src-tauri/src/mcp/host_tests.rs': 'x',
      'TODO/M19-io-063-a.md': taskFile(['src/components/storage/FileMenu.vue', 'host_tests.rs', 'scripts/new.sh']),
    })
    commit('warpcad', {
      'src/components/storage/FileMenu.vue': 'x',
      'src/components/controls/SelectInput.vue': 'x',
      'src/core/kernel/registry.js': 'x',
      'src/a/twice.js': 'x',
      'src/b/twice.js': 'x',
      '.claude/prompts/audit.md': 'x',
      'docs/.vitepress/config.mjs': 'x',
      'TODO/ROADMAP.md': roadmap(
        row(1, '▶ Ready', 'ui-190', 'FIND-ui-190.md'),
        row(2, '▶ Ready', 'io-063', '../../warpcad-native/TODO/M19-io-063-a.md'),
        row(3, '▶ Ready', 'ui-197', 'FIND-ui-197.md'),
      ),
      'TODO/FIND-ui-190.md': taskFile(['SelectInput.vue:5', 'core/kernel/', 'twice.js', 'src/new.js', 'docs/.vitepress', 'core/kernel/reg*.js', 'N/A']),
      'TODO/FIND-ui-197.md': `# t

Audit: \`.claude/prompts/audit.md\`. \`SelectInput.vue:12\` says \`OK\`, \`N/A\`; nothing in \`src/\`, see \`error.message\` in a \`.vue\` file.

## Affected files

- The components in the table

## Proposed fix

A new \`src/components/ErrorLine.vue\`.
`,
    })
  })

  it('resolves a path missing on main by a unique suffix', () => {
    expect(files('ui-190')).toEqual([
      'warpcad/src/components/controls/SelectInput.vue',
      'warpcad/src/core/kernel/',
      'warpcad/twice.js',
      'warpcad/src/new.js',
      'warpcad/docs/.vitepress/',
      'warpcad/src/core/kernel/reg*.js',
    ])
  })

  it('looks in the task’s repository first, then the app', () => {
    expect(files('io-063')).toEqual(['warpcad/src/components/storage/FileMenu.vue', 'warpcad-native/src-tauri/src/mcp/host_tests.rs', 'warpcad-native/scripts/new.sh'])
  })

  it('reads the whole task when the section points elsewhere', () => {
    expect(files('ui-197')).toEqual(['warpcad/src/components/controls/SelectInput.vue', 'warpcad/src/components/ErrorLine.vue'])
  })

  it('reports a ready row it cannot read', () => {
    commit('warpcad', { 'TODO/ROADMAP.md': roadmap('| 7 | ▶ Ready | `FIND` | core-500 has no link | sonnet |', '| 8 | ▶ Ready | `FIND` | nothing here | sonnet |') })
    const tasks = readQueue({ root: tmp })
    expect(tasks.map((t) => t.id)).toEqual(['core-500', 'row 8'])
    const { task: got, passed } = pickNext({ tasks, doneIds: new Set(), claims: [], skip: [] })
    expect(got).toBeNull()
    expect(passed[0].why).toContain('row 7')
  })
})

describe('doneIds', () => {
  it('counts the app and native together and the others alone', () => {
    commit('warpcad', { 'TODO/done/core-001-a.md': 'x', 'TODO/done/FIND-ui-002-b.md': 'x' })
    commit('warpcad-native', { 'TODO/done/M19-ai-026-c.md': 'x' })
    commit('warpcad.github.io', { 'TODO/done/docs-048-d.md': 'x' })
    commit('step23mf', { 'TODO/done/3mf-001-write.md': 'x' })
    expect([...doneIds({ root: tmp, repo: 'warpcad' })].sort()).toEqual(['ai-026', 'core-001', 'ui-002'])
    expect([...doneIds({ root: tmp, repo: 'warpcad-native' })].sort()).toEqual(['ai-026', 'core-001', 'ui-002'])
    expect([...doneIds({ root: tmp, repo: 'warpcad.github.io' })]).toEqual(['docs-048'])
    expect([...doneIds({ root: tmp, repo: 'step23mf' })]).toEqual(['3mf-001'])
  })
})

describe('pickNext', () => {
  const pick = (tasks, over = {}) => pickNext({ tasks, doneIds: new Set(), claims: [], skip: [], ...over })

  it('takes the first eligible task and says why it passed the others', () => {
    const tasks = [
      task('a-001'),
      task('a-002', { files: ['warpcad/src/x.js'] }),
      task('a-003', { depends: ['a-000', 'a-009'] }),
      task('a-004'),
      task('a-005', { problem: 'no such file' }),
      task('a-006', { depends: ['a-000'] }),
    ]
    const { task: got, passed } = pick(tasks, {
      doneIds: new Set(['a-000']),
      claims: [{ key: 'app-a-001', files: [] }, { key: 'app-z-001', files: ['warpcad/src/'] }],
      skip: ['a-004'],
    })
    expect(got.id).toBe('a-006')
    expect(passed.map((p) => p.id)).toEqual(['a-001', 'a-002', 'a-003', 'a-004', 'a-005'])
    expect(passed[0].why).toContain('claimed')
    expect(passed[1].why).toContain('app-z-001')
    expect(passed[2].why).toContain('a-009')
    expect(passed[2].why).not.toContain('a-000')
    expect(passed[3].why).toContain('skip')
    expect(passed[4].why).toContain('no such file')
  })

  it('passes over a failed task whose ⚠ mark is not made yet', () => {
    const { task: got, passed } = pick([task('a-001'), task('a-002')], { failed: { 'app-a-001': 'a1' } })
    expect(got.id).toBe('a-002')
    expect(passed).toEqual([{ id: 'a-001', why: 'failed in a1, and its ⚠ mark is not made yet' }])
  })

  it('tells which repositories read one queue', () => {
    expect(sameQueue('warpcad', 'warpcad-native')).toBe(true)
    expect(sameQueue('warpcad', 'warpcad.github.io')).toBe(false)
    expect(sameQueue('step23mf', 'step23mf')).toBe(true)
  })

  it('can pick a task with no file list', () => {
    expect(pick([task('a-001')], { claims: [{ key: 'app-z-001', files: ['warpcad/'] }] }).task.id).toBe('a-001')
  })

  it('passes over a file another repository has claimed', () => {
    const { task: got, passed } = pick([task('docs-500', { files: ['warpcad/docs/mcp.md'] })], { claims: [{ key: 'site-build-901', files: ['warpcad/docs/mcp.md'] }] })
    expect(got).toBeNull()
    expect(passed[0].why).toContain('warpcad/docs/mcp.md')
    expect(passed[0].why).toContain('site-build-901')
  })
})

describe('nextNumbers', () => {
  beforeEach(() => {
    commit('warpcad', { 'TODO/OWNER.md': 'Q226, not FAQ900 or Q9000x\n', 'TODO/done/FIND-build-046-a.md': 'x', 'TODO/io-059-b.md': 'x' })
    commit('warpcad-native', { 'TODO/M19-io-063-c.md': 'x' })
    commit('warpcad.github.io', { 'TODO/OWNER.md': '(Q260)\n', 'TODO/FIND-build-049-d.md': 'x', 'TODO/done/build-047-e.md': 'x' })
    commit('step23mf', { 'TODO/done/3mf-001-write.md': 'x' })
  })

  it('numbers questions once across repositories', () => {
    for (const repo of ['warpcad', 'warpcad-native', 'warpcad.github.io', 'step23mf']) {
      expect(nextNumbers({ root: tmp, repo }).question).toBe('Q261')
    }
  })

  it('numbers ids per category', () => {
    expect(nextNumbers({ root: tmp, repo: 'warpcad.github.io' }).ids).toEqual({ build: 'build-902' })
    expect(nextNumbers({ root: tmp, repo: 'warpcad' }).ids).toEqual({ build: 'build-047', core: 'core-002', io: 'io-064' })
    expect(nextNumbers({ root: tmp, repo: 'step23mf' }).ids).toEqual({ '3mf': '3mf-902' })
  })

  it('prints them for the caller’s repository', () => {
    const env = { ...process.env }
    for (const key of ['CI', 'WARPCAD_SLOT', 'WARPCAD_LANE_PORT', 'CLAUDE_PID']) delete env[key]
    const out = execFileSync(process.execPath, [CLI, 'numbers'], { cwd: join(tmp, 'warpcad.github.io'), env, encoding: 'utf8' })
    expect(JSON.parse(out)).toEqual({ question: 'Q261', ids: { build: 'build-902' } })
  })
})
