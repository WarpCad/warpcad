// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { SHARE_HOST } from './shareLink.js'
import {
  GITLAB_ORIGIN,
  SNIPPET_ROUTE,
  isGitLabUsername,
  isSnippetId,
  isSnippetLink,
  parseSnippetHash,
  snippetIdOf,
  snippetLink,
  snippetPageUrl,
} from './gitlabLink.js'
import { isGistLink, parseGistHash } from './gistLink.js'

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

describe('snippetLink and parseSnippetHash — the #/snippet/<id> short link (TODO/io-045)', () => {
  it("builds the link on io-016's canonical host and parses it back from a hash, a relative path and the full link", () => {
    expect(SNIPPET_ROUTE).toBe('#/snippet/')
    const link = snippetLink('4100001')
    expect(link).toBe(`${SHARE_HOST}/#/snippet/4100001`)
    expect(parseSnippetHash(link)).toBe('4100001')
    expect(parseSnippetHash('#/snippet/4100001')).toBe('4100001')
    expect(parseSnippetHash('/#/snippet/4100001')).toBe('4100001')
    expect(parseSnippetHash('#/snippet/4100001/')).toBe('4100001')
    expect(snippetLink('7', { host: 'http://localhost:4173' })).toBe('http://localhost:4173/#/snippet/7')
  })

  it('refuses to build from anything that is not an id, without echoing it', () => {
    expect(() => snippetLink('../x')).toThrow()
    try {
      snippetLink('SECRET-ish')
    } catch (error) {
      expect(String(error)).not.toContain('SECRET')
    }
  })

  it.each([
    '#/snippet/',
    '#/snippet/0',
    '#/snippet/12a',
    '#/snippet/12/extra',
    '#/snippet/12?x=1',
    '#/snippet/%31',
    ' #/snippet/12',
    'https://evil.example/#/snippet/12',
    '#/gist/aa11bb22cc33dd44ee55ff6677889900',
  ])('parses %s as no id', (text) => {
    expect(parseSnippetHash(text)).toBeNull()
  })

  it('isSnippetLink sees the route even with a bad id, and the gist and snippet routes are never confused', () => {
    expect(isSnippetLink('#/snippet/bad')).toBe(true)
    expect(isSnippetLink('#/gist/aa11bb22cc33dd44ee55ff6677889900')).toBe(false)
    expect(isSnippetLink('#/share/v1/abc')).toBe(false)
    expect(isGistLink('#/snippet/12')).toBe(false)
    expect(parseGistHash('#/snippet/12')).toBeNull()
    expect(isSnippetLink(/** @type {any} */ (null))).toBe(false)
  })
})

describe('isGitLabUsername', () => {
  it.each(['warpcad-tester', 'a', 'john.doe', 'x_y'])('accepts %s', (name) => {
    expect(isGitLabUsername(name)).toBe(true)
  })
  it.each(['', 'has space', '<b>', '-lead', 'a'.repeat(256), null, 3])('refuses %s', (name) => {
    expect(isGitLabUsername(name)).toBe(false)
  })
})
