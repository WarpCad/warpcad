// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { buildHelp } from './help-build.mjs'

/** The feature overview: one short section per area, each with a picture and a link (warpcad.github.io TODO/docs-060). */
describe('the feature overview page', () => {
  const build = buildHelp({ docsDir: resolve('docs') })
  const sections = readFileSync(resolve('docs', 'features.md'), 'utf8').split(/^## /m).slice(1)
  const areas = [
    'primitive-placement',
    'hardware-library',
    'gears',
    'threads',
    'hinges',
    'booleans',
    'sketch-mode',
    'variables',
    'timeline',
    'checking-fit',
    '3d-printing',
    'sharing',
    'connect-an-agent',
  ]

  it('is a Help page, listed in the contents before the reference pages', () => {
    expect(build.pages.features).toBeDefined()
    expect(build.order.indexOf('features')).toBeGreaterThan(-1)
    expect(build.order.indexOf('features')).toBeLessThan(build.order.indexOf('primitive-placement'))
    expect(build.errors).toEqual([])
  })

  it('has one section for each area, in order', () => {
    expect(sections).toHaveLength(areas.length)
    areas.forEach((slug, i) => expect(sections[i]).toContain(`](${slug}.md)`))
  })

  it('gives each section one picture', () => {
    for (const section of sections) expect(section.match(/!\[[^\]]+\]\(\.\/screenshots\//g), section.split('\n')[0]).toHaveLength(1)
  })
})
