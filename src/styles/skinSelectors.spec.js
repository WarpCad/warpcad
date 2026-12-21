// SPDX-License-Identifier: AGPL-3.0-or-later
// A style restyles the base components by class name. Rename a class in a component and the style's treatment
// silently drops, so every class a style file names must still exist in some `.vue` (`TODO/docs-048`).
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { REPO_ROOT, sourceFiles } from './cssTokens.js'

/** Storybook's own stand-ins, which no `.vue` under `src/` carries. */
const STORYBOOK = [/^sb-surface$/, /^showcase/]

/**
 * A class an element gets from a template expression, so no literal of it exists. Prefix to the expression
 * that must still be in a component for the prefix to count.
 */
const COMPUTED = new Map([['theme-swatch--', 'theme-swatch--${']])

/**
 * The class names a stylesheet's selectors name, comments, declaration blocks and strings removed.
 * @param {string} css @returns {Set<string>}
 */
export function classesIn(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/g, '').replace(/url\([^)]*\)/g, '')
  /** @type {Set<string>} */
  const out = new Set()
  // A selector is the text before a `{`, after the previous `{`, `}` or `;`.
  for (const m of bare.matchAll(/(?:^|[{};])([^{};]*)\{/g)) {
    const sel = m[1].trim()
    if (sel.startsWith('@')) continue
    for (const c of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) out.add(c[1])
  }
  return out
}

/**
 * Every class a `.vue` under components or views could give an element: a token in a `class` attribute,
 * a selector in its styles, or a string in its script.
 * @returns {string} the text of all of them
 */
function componentText() {
  return ['src/components', 'src/views']
    .flatMap((d) => sourceFiles(`${REPO_ROOT}${d}`, ['.vue']))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n')
}

describe('class selectors in the style files exist in a component (TODO/docs-048)', () => {
  const text = componentText()
  const styles = readdirSync(`${REPO_ROOT}src/styles/skins`).filter((f) => f.endsWith('.css') && f !== 'index.css')

  /**
   * @param {string} name @returns {boolean} whether the name appears as a whole class word in `text`
   */
  const exists = (name) => new RegExp(`(?<![\\w-])${name.replace(/[-]/g, '\\-')}(?![\\w-])`).test(text)

  /** @param {string} name @returns {boolean} a class built by a template expression a component still holds */
  const computed = (name) => [...COMPUTED].some(([prefix, expr]) => name.startsWith(prefix) && text.includes(expr))

  it('finds the style files and their classes', () => {
    expect(styles.length).toBeGreaterThan(0)
    expect(classesIn(readFileSync(`${REPO_ROOT}src/styles/skins/${styles[0]}`, 'utf8')).size).toBeGreaterThan(10)
  })

  it.each(styles)('%s names only classes a component carries', (file) => {
    const missing = [...classesIn(readFileSync(`${REPO_ROOT}src/styles/skins/${file}`, 'utf8'))]
      .filter((c) => !STORYBOOK.some((re) => re.test(c)) && !computed(c) && !exists(c))
    expect(missing).toEqual([])
  })

  it('the checker sees a renamed class (a fixture)', () => {
    const fixture = ".base-button { color: red } :root[data-theme='x'] .no-such-class__part:hover { color: red }"
    const missing = [...classesIn(fixture)].filter((c) => !exists(c))
    expect(missing).toEqual(['no-such-class__part'])
  })
})
