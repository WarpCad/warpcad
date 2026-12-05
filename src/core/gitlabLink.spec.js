// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { GITLAB_ORIGIN, isSnippetId, snippetIdOf, snippetPageUrl } from './gitlabLink.js'

/**
 * `TODO/io-044` — the GitLab snippet id and page address. A snippet id becomes a URL path segment
 * on `gitlab.com`, so anything that is not exactly a positive decimal integer is refused, never
 * trimmed or guessed at.
 */

describe('GITLAB_ORIGIN', () => {
  it('is the one constant GitLab.com origin, https, no trailing slash', () => {
    expect(GITLAB_ORIGIN).toBe('https://gitlab.com')
  })
})

describe('isSnippetId', () => {
  it.each(['1', '42', '4123456', '9007199254740991'])('accepts %s', (id) => {
    expect(isSnippetId(id)).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['zero', '0'],
    ['a leading zero', '0123'],
    ['negative', '-1'],
    ['a number, not a string', 42],
    ['a space', ' 42'],
    ['a trailing newline', '42\n'],
    ['a path', '42/../1'],
    ['an encoded slash', '42%2F1'],
    ['hex', 'abc'],
    ['a decimal point', '4.2'],
    ['an exponent', '1e5'],
    ['past the safe integer range', '9007199254740993'],
    ['null', null],
    ['undefined', undefined],
  ])('refuses %s', (_label, id) => {
    expect(isSnippetId(id)).toBe(false)
  })
})

describe('snippetIdOf — the id from a response, trusted only when it is one', () => {
  it('turns a positive safe integer into its id string', () => {
    expect(snippetIdOf(4123456)).toBe('4123456')
  })

  it('accepts the id already as a string', () => {
    expect(snippetIdOf('4123456')).toBe('4123456')
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60, '01', 'x', null, undefined, {}])('answers null for %s', (value) => {
    expect(snippetIdOf(value)).toBeNull()
  })
})

describe('snippetPageUrl', () => {
  it('is the snippet page on gitlab.com, built from the id alone', () => {
    expect(snippetPageUrl('4123456')).toBe('https://gitlab.com/-/snippets/4123456')
  })

  it.each(['', '0', 'abc', '42/../1'])('throws for %j without quoting it', (id) => {
    expect(() => snippetPageUrl(id)).toThrow('Not a GitLab snippet id')
    try {
      snippetPageUrl(id)
    } catch (error) {
      if (id !== '') expect(String(error)).not.toContain(id)
    }
  })
})
