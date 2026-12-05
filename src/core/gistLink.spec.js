// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import {
  GIST_ROUTE,
  MAX_GIST_SLUG_CHARS,
  gistFileName,
  gistLink,
  gistPageUrl,
  gistRawFileUrl,
  gistReadmeCandidates,
  gistReadmeFileName,
  gistReadmeLookups,
  isGistId,
  isGistLink,
  isGistRawUrl,
  parseGistHash,
} from './gistLink.js'
import { SHARE_HOST, isShareLink } from './shareLink.js'

/**
 * `TODO/io-017` Stage 1 — the short link. `gistLink.js` is the only place that builds or parses
 * `#/gist/<id>`, as `shareLink.js` is for `#/share/v1/…`. The id is a bearer capability for a
 * secret gist, so anything that is not exactly a GitHub gist id is refused, never guessed at.
 */

const ID32 = '0123456789abcdef0123456789abcdef'
const ID20 = 'aa5a315d61ae9438b18d'

describe('gistPageUrl (TODO/ui-171)', () => {
  it.each([
    ['32 characters', ID32],
    ['20 characters', ID20],
  ])('is the gist page on GitHub for an id of %s', (_label, id) => {
    expect(gistPageUrl(id)).toBe(`https://gist.github.com/${id}`)
  })

  it.each([
    ['empty', ''],
    ['too short', 'a'.repeat(19)],
    ['too long', 'a'.repeat(33)],
    ['uppercase', ID32.toUpperCase()],
    ['a path', `${ID32}/../../login`],
    ['a query', `${ID32}?x=1`],
    ['not a string', /** @type {any} */ (null)],
  ])('throws for a bad id (%s) without quoting it', (_label, id) => {
    expect(() => gistPageUrl(id)).toThrow(/^Not a GitHub gist id$/)
  })
})

describe('isGistId', () => {
  it('accepts lowercase hex of 20 to 32 characters, the two shapes GitHub issues', () => {
    expect(isGistId(ID32)).toBe(true)
    expect(isGistId(ID20)).toBe(true)
    expect(isGistId('a'.repeat(25))).toBe(true)
  })

  it.each([
    ['too short', 'a'.repeat(19)],
    ['too long', 'a'.repeat(33)],
    ['not hex', 'g'.repeat(32)],
    ['uppercase', ID32.toUpperCase()],
    ['mixed case', 'ABCDEF' + ID32.slice(6)],
    ['path traversal', '../../../etc/passwd'],
    ['traversal inside hex', `${ID20}/../x`],
    ['leading whitespace', ` ${ID32}`],
    ['trailing newline', `${ID32}\n`],
    ['inner space', `${ID20} ${ID20}`],
    ['query', `${ID32}?x=1`],
    ['extra segment', `${ID32}/raw`],
    ['percent-encoded', `${ID20}%2F`],
    ['empty', ''],
  ])('refuses %s', (_label, id) => {
    expect(isGistId(id)).toBe(false)
  })

  it('refuses non-strings', () => {
    for (const value of [undefined, null, 123, {}, [], ['a'.repeat(32)]]) expect(isGistId(value)).toBe(false)
  })
})

describe('gistLink', () => {
  it("builds the short link on io-016's canonical host, never location.origin", () => {
    expect(gistLink(ID32)).toBe(`${SHARE_HOST}/#/gist/${ID32}`)
    expect(gistLink(ID32)).toBe(`https://app.warpcad.com/#/gist/${ID32}`)
    expect(GIST_ROUTE).toBe('#/gist/')
  })

  it('takes a host override for tests', () => {
    expect(gistLink(ID20, { host: 'http://localhost:5173' })).toBe(`http://localhost:5173/#/gist/${ID20}`)
  })

  it('refuses to build a link from anything that is not a gist id — and does not echo it', () => {
    for (const bad of ['../x', `${ID32}/raw`, '', 'A'.repeat(32), `${ID32}?a`]) {
      expect(() => gistLink(bad)).toThrow()
    }
    try {
      gistLink('../secret-path-sentinel')
    } catch (error) {
      expect(String(/** @type {Error} */ (error).message)).not.toContain('secret-path-sentinel')
    }
  })
})

describe('parseGistHash', () => {
  it('round-trips gistLink, for a hash, a relative /#/ path and the full link', () => {
    for (const id of [ID32, ID20]) {
      const link = gistLink(id)
      expect(parseGistHash(link)).toBe(id)
      expect(parseGistHash(`#/gist/${id}`)).toBe(id)
      expect(parseGistHash(`/#/gist/${id}`)).toBe(id)
    }
  })

  it('tolerates one trailing slash and nothing else', () => {
    expect(parseGistHash(`#/gist/${ID32}/`)).toBe(ID32)
    expect(parseGistHash(`#/gist/${ID32}//`)).toBeNull()
  })

  it.each([
    ['bad id', '#/gist/not-a-gist-id'],
    ['short id', `#/gist/${'a'.repeat(19)}`],
    ['uppercase id', `#/gist/${ID32.toUpperCase()}`],
    ['traversal', '#/gist/../../share/v1/abc'],
    ['encoded traversal', `#/gist/${ID20}%2F..%2F`],
    ['extra segment', `#/gist/${ID32}/raw`],
    ['query after', `#/gist/${ID32}?x=1`],
    ['leading whitespace', ` #/gist/${ID32}`],
    ['trailing whitespace', `#/gist/${ID32} `],
    ['no id', '#/gist/'],
    ['missing slash', `#gist/${ID32}`],
    ['wrong case route', `#/Gist/${ID32}`],
    ['not a route', ID32],
  ])('refuses %s', (_label, text) => {
    expect(parseGistHash(text)).toBeNull()
  })

  it('refuses a full link on the wrong host, with a path, or with a query', () => {
    expect(parseGistHash(`https://evil.example/#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`http://app.warpcad.com/#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`https://app.warpcad.com.evil.example/#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`https://app.warpcad.com/other/#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`https://app.warpcad.com/?x=1#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`https://user@app.warpcad.com/#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`http://localhost:5173/#/gist/${ID32}`, { host: 'http://localhost:5173' })).toBe(ID32)
  })

  it('refuses non-strings without throwing', () => {
    for (const value of [undefined, null, 1, {}]) expect(parseGistHash(/** @type {any} */ (value))).toBeNull()
  })
})

describe('#/gist/, #/share/v1/ and #/help/ are never confused', () => {
  const gist = `#/gist/${ID32}`
  const share = '#/share/v1/pVNNb9swDP0rBM8CBLRDDx0KFFgPG3YYsGMhULSskNEHDEmOA6P'
  const help = '#/help/getting-started'

  it('a share link and a help link are not gist links', () => {
    expect(parseGistHash(share)).toBeNull()
    expect(parseGistHash(`${SHARE_HOST}/${share}`)).toBeNull()
    expect(parseGistHash(help)).toBeNull()
    expect(isGistLink(share)).toBe(false)
    expect(isGistLink(help)).toBe(false)
  })

  it('a gist link is not a share link', () => {
    expect(isShareLink(gist)).toBe(false)
    expect(isShareLink(gistLink(ID32))).toBe(false)
  })

  it('a gist route nested inside another route is not a gist link', () => {
    expect(parseGistHash(`#/help/x#/gist/${ID32}`)).toBeNull()
    expect(parseGistHash(`#/share/v1/#/gist/${ID32}`)).toBeNull()
  })
})

describe('isGistLink', () => {
  it('recognises the route even when the id is bad, so boot can show "this link looks incomplete"', () => {
    expect(isGistLink(`#/gist/${ID32}`)).toBe(true)
    expect(isGistLink('#/gist/')).toBe(true)
    expect(isGistLink('#/gist/zzz')).toBe(true)
    expect(isGistLink(`${SHARE_HOST}/#/gist/${ID20}`)).toBe(true)
    expect(isGistLink('#/gists')).toBe(false)
    expect(isGistLink('')).toBe(false)
    expect(isGistLink(/** @type {any} */ (null))).toBe(false)
  })
})

describe('gistFileName — the project file\'s name in the gist (Stage 2)', () => {
  it('slugs a plain name: lowercase, ASCII, hyphens for runs of anything else', () => {
    expect(gistFileName('Phone stand')).toBe('phone-stand.warpcad')
    expect(gistFileName('  Phone   Stand  v2!! ')).toBe('phone-stand-v2.warpcad')
    expect(gistFileName('Café Crème')).toBe('cafe-creme.warpcad')
  })

  it.each([
    ['empty', ''],
    ['blank', '   \t\n'],
    ['only emoji', '📱📐'],
    ['only right-to-left text', 'מעמד לטלפון'],
    ['only punctuation', '../..//\\'],
    ['not text', /** @type {any} */ (null)],
  ])('falls back to project.warpcad for %s', (_label, name) => {
    expect(gistFileName(name)).toBe('project.warpcad')
  })

  it('keeps the ASCII part of a mixed name and drops emoji, RTL and bidi controls', () => {
    expect(gistFileName('Stand 📱 for Dad')).toBe('stand-for-dad.warpcad')
    expect(gistFileName('Desk \u202Egnp.exe')).toBe('desk-gnp-exe.warpcad')
    expect(gistFileName('Stand מעמד')).toBe('stand.warpcad')
  })

  it('never yields a path, a dot file or a name that needs encoding', () => {
    for (const hostile of ['../../etc/passwd', '..', '.hidden', 'a/b\\c', 'name?x=1#frag', '<script>alert(1)</script>', 'C:\\Windows', '%2e%2e%2f']) {
      const name = gistFileName(hostile)
      expect(name).toMatch(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.warpcad$/)
      expect(encodeURIComponent(name)).toBe(name)
    }
  })

  it('caps the slug length and never ends it on a hyphen', () => {
    const name = gistFileName('word '.repeat(100))
    const stem = name.slice(0, -'.warpcad'.length)
    expect(stem.length).toBeLessThanOrEqual(MAX_GIST_SLUG_CHARS)
    expect(stem.endsWith('-')).toBe(false)
  })
})

describe('gistReadmeFileName — the README is named after the project file (TODO/io-043)', () => {
  it.each([
    ['phone-stand.warpcad', 'phone-stand.md'],
    ['phone-stand.ndjson', 'phone-stand.md'],
    [gistFileName('Café Crème'), 'cafe-creme.md'],
    [gistFileName('📱📐'), 'project.md'],
    [gistFileName('README'), 'readme.md'],
  ])('%s gives %s', (file, readme) => {
    expect(gistReadmeFileName(file)).toBe(readme)
  })

  it('keeps a 60-character slug whole, plus .md', () => {
    const file = gistFileName('word '.repeat(100))
    const readme = gistReadmeFileName(file)
    expect(readme.endsWith('.md')).toBe(true)
    expect(readme.length - '.md'.length).toBeLessThanOrEqual(MAX_GIST_SLUG_CHARS)
  })

  it('lists the names to write in order, and the names to read in the other order', () => {
    expect(gistReadmeCandidates('phone-stand.warpcad')).toEqual(['phone-stand.md', 'phone-stand-readme.md', 'README.md'])
    expect(gistReadmeLookups('phone-stand.ndjson')).toEqual(['phone-stand-readme.md', 'phone-stand.md', 'README.md'])
  })
})

describe('gistRawFileUrl — the README\'s revision-free raw link (Stage 2)', () => {
  it('builds https://gist.githubusercontent.com/<login>/<id>/raw/<file>, which isGistRawUrl accepts', () => {
    const url = gistRawFileUrl('octocat', ID32, 'phone-stand.warpcad')
    expect(url).toBe(`https://gist.githubusercontent.com/octocat/${ID32}/raw/phone-stand.warpcad`)
    expect(isGistRawUrl(url)).toBe(true)
    // No pinned revision: a sha segment between raw/ and the file would freeze the link.
    expect(url).not.toMatch(/\/raw\/[0-9a-f]{40}\//)
  })

  it.each([
    ['a login with a slash', ['octo/cat', ID32, 'p.ndjson']],
    ['an empty login', ['', ID32, 'p.ndjson']],
    ['a bad id', ['octocat', 'nope', 'p.ndjson']],
    ['a file name with a path', ['octocat', ID32, '../p.ndjson']],
    ['a file name that needs encoding', ['octocat', ID32, 'my project.ndjson']],
  ])('refuses %s without quoting it', (_label, args) => {
    const [login, id, file] = /** @type {[string, string, string]} */ (args)
    expect(() => gistRawFileUrl(login, id, file)).toThrow()
    try {
      gistRawFileUrl(login, id, file)
    } catch (error) {
      expect(String(error)).not.toContain(login || '@@')
    }
  })
})
