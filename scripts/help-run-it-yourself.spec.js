// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { buildHelp } from './help-build.mjs'
import { START_URL } from './start.mjs'

/** Running your own copy: the steps match the scripts, and the routes that need it link it (warpcad.github.io TODO/docs-064). */
describe('the run it yourself page', () => {
  const build = buildHelp({ docsDir: resolve('docs') })
  const read = (...path) => readFileSync(resolve(...path), 'utf8')
  const source = read('docs', 'run-it-yourself.md')
  const { scripts } = JSON.parse(read('package.json'))

  it('is a Help page, listed in the contents before the reference pages', () => {
    expect(build.pages['run-it-yourself']).toBeDefined()
    expect(build.order.indexOf('run-it-yourself')).toBeGreaterThan(-1)
    expect(build.order.indexOf('run-it-yourself')).toBeLessThan(build.order.indexOf('primitive-placement'))
    expect(build.errors).toEqual([])
  })

  it('gives the steps in order, with Git LFS before the clone', () => {
    const at = ['git lfs install', 'git clone https://github.com/WarpCad/warpcad.git', 'npm install', 'npm start'].map((step) => source.indexOf(step))
    expect(at.every((i) => i > -1)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(source).toContain('git lfs pull')
  })

  it('names only npm scripts that exist, and the address npm start serves', () => {
    for (const [, name] of source.matchAll(/npm run ([a-z0-9:-]+)/g)) expect(scripts, name).toHaveProperty([name])
    expect(source).toContain(START_URL)
  })

  it('is linked from the README and from the pages that need a checkout', () => {
    expect(read('README.md')).toContain('](docs/run-it-yourself.md)')
    for (const page of ['connect-an-agent', 'claude-code', 'mcp', 'other-mcp-clients', 'getting-started']) {
      expect(read('docs', `${page}.md`), page).toContain('](run-it-yourself.md')
    }
  })
})
