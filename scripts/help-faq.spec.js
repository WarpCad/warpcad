// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { MODELS } from '../src/ai/models.js'
import { buildHelp } from './help-build.mjs'

/** The FAQ: a short answer to each common first question, with a link to the full page (warpcad.github.io TODO/docs-062). */
describe('the FAQ page', () => {
  const build = buildHelp({ docsDir: resolve('docs') })
  const source = readFileSync(resolve('docs', 'faq.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
  const sections = source.split(/^## /m).slice(1)
  const linked = ['features', 'sharing', 'save-load', 'mobile', 'viewport-navigation', 'ai-partner', 'import', 'native-apps']

  it('is a Help page, listed in the contents before the reference pages', () => {
    expect(build.pages.faq).toBeDefined()
    expect(build.order.indexOf('faq')).toBeGreaterThan(-1)
    expect(build.order.indexOf('faq')).toBeLessThan(build.order.indexOf('primitive-placement'))
    expect(build.errors).toEqual([])
  })

  it('answers each question with a link to its full page', () => {
    expect(sections).toHaveLength(linked.length)
    linked.forEach((slug, i) => expect(sections[i]).toMatch(new RegExp(`\\]\\(${slug}\\.md[)#]`)))
  })

  it('keeps each answer to two or three sentences', () => {
    for (const section of sections) {
      const [question, ...rest] = section.split('\n')
      const answer = rest.join(' ').replace(/\]\([^)]*\)/g, ']').replace(/\s+/g, ' ').trim()
      const sentences = answer.split(/(?<=[.!?])\s+(?=[A-Z[*])/)
      expect(sentences.length, question).toBeGreaterThanOrEqual(2)
      expect(sentences.length, question).toBeLessThanOrEqual(3)
    }
  })

  it('names every model the Assistant offers', () => {
    for (const { label } of MODELS) expect(source).toContain(label)
  })

  it('gives the STEP converter command the Import page gives', () => {
    expect(source).toContain('npx @warpcad/step23mf')
    expect(readFileSync(resolve('docs', 'import.md'), 'utf8')).toContain('npx @warpcad/step23mf')
  })
})
