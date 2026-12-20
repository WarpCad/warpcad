// SPDX-License-Identifier: AGPL-3.0-or-later
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readSiteQueue, siteFiles } from './queue-site.mjs'
import { readQueue } from './queue.mjs'
import { APP_EMAIL, git, isolateGit, makeRepos, writeFiles } from './testRepos.js'

let base
let restore
let tmp // the workspace root of one test

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'site-base-')))
  restore = isolateGit(base)
  makeRepos(join(base, 'root'), { lfs: false, repos: ['warpcad.github.io'] })
})
afterAll(() => {
  restore()
  rmSync(base, { recursive: true, force: true })
})
beforeEach(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'site-')))
  cpSync(join(base, 'root'), tmp, { recursive: true })
})
afterEach(() => rmSync(tmp, { recursive: true, force: true }))

/** @returns {string} one Findings queue row */
const row = (n, state, id, link = `FIND-${id}-x.md`, model = 'sonnet') => `| ${n} | ${state} | \`FIND\` | [\`${id}\`](${link}) Do ${id} | ${model} |`

/** @returns {string} the website's roadmap with these queue rows */
const roadmap = (rows, held = 'None.') => `# warpcad.com roadmap

## Findings queue

| # | State | Milestone | Task | Model |
|---|---|---|---|---|
${rows.join('\n')}

## Held

${held}

## Open tasks

${row(9, '▶ Ready', 'docs-999')}
`

/** @returns {string} a task file */
const taskFile = (extra = '') => `---\ntitle: A title\n${extra}---\n\n## Affected files\n\n- \`docs/mcp.md\`\n`

describe('siteFiles', () => {
  it('takes the first path of each list item, and every file named in the section', () => {
    expect(siteFiles([
      '## Affected files', '',
      '- `~/src/@WarpCad/warpcad.github.io/.vitepress/config.mjs` (sidebar from `docs-groups.json`, `search: { x }`)',
      '- `~/src/@WarpCad/warpcad.github.io/` (a `docs/` route)',
      '- `docs/decisions/home-page.md:12-30` (the decision)',
      "- the app's `help/` contract (`docs-028`)", '', '## Proposed fix', '- `index.md`',
    ].join('\n'))).toEqual(['warpcad.github.io/.vitepress/config.mjs', 'warpcad.github.io/', 'warpcad/docs/decisions/home-page.md', 'warpcad.github.io/docs-groups.json'])
  })

  it('reads New:, several paths in an item, and paths that name their repository', () => {
    expect(siteFiles('## Affected files\n\n- New: `docs/faq.md`\n- `../warpcad/README.md`\n- `warpcad.github.io/index.md`, `about.md`\n'))
      .toEqual(['warpcad/docs/faq.md', 'warpcad/README.md', 'warpcad.github.io/index.md', 'warpcad.github.io/about.md'])
  })

  it('looks a bare path up in the website first, then in the app', () => {
    const tree = (repo) => ({ 'warpcad.github.io': ['index.md', '.vitepress/', '.vitepress/config.mjs'], warpcad: ['index.md', 'src/ai/mcpPrompts.js', 'docs/mcp.md'] })[repo] ?? []
    expect(siteFiles('## Affected files\n\n- `index.md`\n- `config.mjs`\n', tree)).toEqual(['warpcad.github.io/index.md', 'warpcad.github.io/.vitepress/config.mjs'])
    // Files named only in prose, as website build-049 does, are claimed too.
    const prose = '## Affected files\n\nApp repository: `src/ai/mcpPrompts.js` and its specs, the `npm start` message, and the docs that quote the\ncommand (`docs/claude-code.md`, `docs/mcp.md`).\n\n## Proposed fix\n'
    expect(siteFiles(prose, tree)).toEqual(['warpcad/src/ai/mcpPrompts.js', 'warpcad/docs/claude-code.md', 'warpcad/docs/mcp.md'])
  })
})

describe('readSiteQueue', () => {
  beforeEach(() => {
    const dir = join(tmp, 'warpcad.github.io')
    writeFiles(dir, {
      'TODO/ROADMAP.md': roadmap(
        [
          row(1, '▶ Ready', 'build-048', undefined, 'opus'),
          row(2, '⏳ Waits on 1', 'docs-002'),
          row(3, '⚠ Parked', 'docs-003'),
          row(4, '▶ Ready', 'docs-004'),
          row(5, '▶ Ready', 'docs-005'),
          row(6, '▶ Ready', 'docs-006'),
          row(7, '▶ Ready', 'docs-007'),
          row(8, '▶ Ready', 'docs-008'),
          row(9, '▶ Ready', 'docs-009', undefined, ''),
        ],
        '- `docs-004`: waits on the owner',
      ),
      'TODO/FIND-build-048-x.md': taskFile('depends: [build-046, build-901]\nstatus: open\n'),
      'TODO/done/build-046-x.md': 'x',
      'TODO/FIND-docs-004-x.md': taskFile(),
      'TODO/FIND-docs-005-x.md': taskFile('status: done\n'),
      'TODO/FIND-docs-006-x.md': taskFile('status: deferred\n'),
      'TODO/FIND-docs-008-x.md': taskFile('depends: [docs-777]\n'),
      'TODO/FIND-docs-009-x.md': '# no front matter\n',
    })
    git(dir, 'add', '-A')
    git(dir, '-c', `user.email=${APP_EMAIL}`, 'commit', '-q', '-m', 'queue')
  })

  it('returns the ready rows that are not held, done or deferred, in order', () => {
    const tasks = readSiteQueue({ root: tmp })
    expect(tasks.map((t) => t.id)).toEqual(['build-048', 'docs-007', 'docs-008', 'docs-009'])
    expect(tasks[0]).toEqual({ key: 'site-build-048', id: 'build-048', repo: 'warpcad.github.io', title: 'A title', file: 'warpcad.github.io/TODO/FIND-build-048-x.md', model: 'opus', depends: ['build-046', 'build-901'], files: ['warpcad/docs/mcp.md'] })
    expect(tasks[3]).toMatchObject({ model: 'sonnet', title: 'Do docs-009' })
  })

  it('reports a missing task file and a dependency nobody has', () => {
    const [, gone, unknown] = readSiteQueue({ root: tmp })
    expect(gone.problem).toContain('warpcad.github.io/TODO/FIND-docs-007-x.md')
    expect(unknown.problem).toContain('docs-777')
  })

  it('ignores uncommitted edits, and is the queue a website session reads', () => {
    writeFiles(join(tmp, 'warpcad.github.io'), { 'TODO/ROADMAP.md': roadmap([]) })
    expect(readQueue({ root: tmp, repo: 'warpcad.github.io' })).toHaveLength(4)
  })
})
