// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { buildHelp } from './help-build.mjs'

/** The 3D printing guide, and the five reference pages it sequences (warpcad.github.io TODO/docs-059). */
describe('the 3D printing guide', () => {
  const build = buildHelp({ docsDir: resolve('docs') })

  it('is a Help page, listed in the contents before the print pages it sequences', () => {
    expect(build.pages['3d-printing']).toBeDefined()
    expect(build.order.indexOf('3d-printing')).toBeGreaterThan(-1)
    expect(build.order.indexOf('3d-printing')).toBeLessThan(build.order.indexOf('print-prep'))
    expect(build.errors).toEqual([])
  })

  it.each(['export', 'print-prep', 'resolution', 'import', 'checking-fit'])('%s.md links to it at the top', (slug) => {
    const top = readFileSync(resolve('docs', `${slug}.md`), 'utf8').split('\n').slice(0, 8).join('\n')
    expect(top).toContain('](3d-printing.md)')
  })
})
