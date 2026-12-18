// SPDX-License-Identifier: AGPL-3.0-or-later
// The release stops when a Help page has no group on warpcad.com (warpcad.github.io TODO/build-045):
// that page's build reads this release's `help/index.json`, and nothing else notices a missing link.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

import { missingFromHome } from './check-home-help.mjs'
import { buildHelp } from './help-build.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const slugs = buildHelp({ docsDir: join(root, 'docs') }).order
const dir = mkdtempSync(join(tmpdir(), 'home-help-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** Run the script as the release does, against a groups file instead of the home repository's. */
function run(groups) {
  const file = join(dir, 'docs-groups.json')
  writeFileSync(file, typeof groups === 'string' ? groups : JSON.stringify({ groups }))
  return spawnSync(process.execPath, ['scripts/check-home-help.mjs'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, WARPCAD_HOME_GROUPS: file },
  })
}

describe('missingFromHome', () => {
  it('lists, in order, the slugs no group holds', () => {
    const groups = [{ title: 'A', slugs: ['b'] }, { title: 'B', slugs: ['d', 'retired'] }]
    expect(missingFromHome(['a', 'b', 'c', 'd'], groups)).toEqual(['a', 'c'])
  })
})

describe('the release-time check', () => {
  it('passes when the home page groups every page in docs/', () => {
    const result = run([{ title: 'All', slugs }])
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  })

  it('fails, naming the page and what to do, when one is missing', () => {
    const result = run([{ title: 'All', slugs: slugs.filter((s) => s !== 'gears') }])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('gears')
    expect(result.stderr).toContain('docs-groups.json')
  })

  it('fails when the groups cannot be read, rather than passing unchecked', () => {
    const result = run('not json')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('could not read')
  })

  it('runs before release-it bumps or tags anything', () => {
    const releaseIt = JSON.parse(readFileSync(join(root, '.release-it.json'), 'utf8'))
    expect(releaseIt.hooks?.['before:init']).toBe('node scripts/check-home-help.mjs')
  })
})
