// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

import { buildHelp } from './help-build.mjs'
import { addReleases, missingReleases, pageVersions, parseReleases } from './whats-new.mjs'

/** The What's new page and the script that keeps it current (warpcad.github.io TODO/docs-063). */
const CHANGELOG = `# Changelog

## [2.1.0](https://github.com/x/y/compare/v2.0.1...v2.1.0) (2027-01-09)

### Features

* **ui:** add a Thing (TODO/ui-999) ([abc1234](https://github.com/x/y/commit/abc1234)), references [#3](https://github.com/x/y/issues/3)
* **core:** let a part do more ([def5678](https://github.com/x/y/commit/def5678))

### Bug Fixes

* **io:** fix a save ([0a0a0a0](https://github.com/x/y/commit/0a0a0a0))

## [2.0.1](https://github.com/x/y/compare/v2.0.0...v2.0.1) (2027-01-02)

### Bug Fixes

* **io:** fix another save ([1b1b1b1](https://github.com/x/y/commit/1b1b1b1))

## [2.0.0](https://github.com/x/y/compare/v1.9.0...v2.0.0) (2027-01-01)

## [1.9.0](https://github.com/x/y/compare/v1.8.0...v1.9.0) (2026-12-01)
`

const PAGE = `# What's new

Intro.

## 2.0.0 (1 January 2027)

Written by hand.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
`

describe('parseReleases', () => {
  it('reads each release, its date, its features in plain text and its fix count', () => {
    const releases = parseReleases(CHANGELOG)
    expect(releases.map((r) => r.version)).toEqual(['2.1.0', '2.0.1', '2.0.0', '1.9.0'])
    expect(releases[0]).toEqual({ version: '2.1.0', date: '2027-01-09', features: ['Add a Thing', 'Let a part do more'], fixes: 1 })
  })
})

describe('addReleases', () => {
  it('adds the releases newer than the oldest section, newest first, and no older ones', () => {
    const { page, added } = addReleases(PAGE, CHANGELOG)
    expect(added).toEqual(['2.1.0', '2.0.1'])
    expect(pageVersions(page)).toEqual(['2.1.0', '2.0.1', '2.0.0'])
    expect(page).toContain('## 2.1.0 (9 January 2027)\n\n- Add a Thing\n- Let a part do more\n\nAlso 1 fix.\n')
    expect(page).toContain('## 2.0.1 (2 January 2027)\n\nFixes only: 1 fix.\n')
    expect(page).toContain('Written by hand.')
    expect(page.trimEnd().endsWith('<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->')).toBe(true)
  })

  it('writes the release summary under the newest release only, on one line', () => {
    const { page } = addReleases(PAGE, CHANGELOG, '  You can now do a Thing.\nSee [Gears](gears.md).  ')
    expect(page).toContain('## 2.1.0 (9 January 2027)\n\nYou can now do a Thing. See [Gears](gears.md).\n\n## 2.0.1')
    expect(page).toContain('Fixes only: 1 fix.')
  })

  it('changes nothing when every release is there, keeping hand-written wording', () => {
    const once = addReleases(PAGE, CHANGELOG).page
    const edited = once.replace('Fixes only: 1 fix.', 'A better sentence.')
    expect(addReleases(edited, CHANGELOG, 'ignored')).toEqual({ page: edited, added: [] })
  })

  it('fills a gap between two sections in order', () => {
    const gap = addReleases(PAGE, CHANGELOG).page.replace(/## 2\.0\.1[\s\S]*?(?=## 2\.0\.0)/, '')
    expect(missingReleases(gap, CHANGELOG)).toEqual(['2.0.1'])
    expect(pageVersions(addReleases(gap, CHANGELOG).page)).toEqual(['2.1.0', '2.0.1', '2.0.0'])
  })
})

describe('docs/whats-new.md', () => {
  const page = readFileSync(resolve('docs', 'whats-new.md'), 'utf8')

  it('has a section for every release in CHANGELOG.md since its oldest one', () => {
    const missing = missingReleases(page, readFileSync(resolve('CHANGELOG.md'), 'utf8'))
    expect(missing, `docs/whats-new.md lacks ${missing.join(', ')}: run \`node scripts/whats-new.mjs\`, then reword the new section`).toEqual([])
  })

  it('lists releases newest first, from at least the last five', () => {
    const versions = pageVersions(page)
    expect(versions.length).toBeGreaterThanOrEqual(5)
    expect(versions).toContain('1.29.0')
    expect(versions).toEqual([...versions].sort((a, b) => b.localeCompare(a, 'en', { numeric: true })))
  })

  it('is a Help page with no dead link, listed in the contents before the reference pages', () => {
    const build = buildHelp({ docsDir: resolve('docs') })
    expect(build.errors).toEqual([])
    expect(build.pages['whats-new']?.title).toBe("What's new")
    expect(build.order.indexOf('whats-new')).toBeLessThan(build.order.indexOf('primitive-placement'))
  })
})

describe('the release keeps the page current', () => {
  const read = (path) => readFileSync(resolve(path), 'utf8')

  it('runs the script after the changelog is written and before git stages the commit', () => {
    const { hooks } = JSON.parse(read('.release-it.json'))
    expect(hooks['after:@release-it/conventional-changelog:beforeRelease']).toBe('node scripts/whats-new.mjs')
  })

  it('takes an optional summary from the Release run, as an environment variable', () => {
    const release = parse(read('.github/workflows/release.yml'))
    expect(release.on.workflow_dispatch.inputs.summary).toMatchObject({ type: 'string', required: false })
    const step = release.jobs.release.steps.find((s) => s.run?.includes('release-it'))
    expect(step.env.RELEASE_SUMMARY).toBe('${{ inputs.summary }}')
    expect(step.run).not.toContain('inputs.summary')
  })
})
