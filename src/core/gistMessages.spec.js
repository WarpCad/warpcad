// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { GistError } from '../storage/gistBackend.js'
import {
  BROADER_THAN_NEEDED_MESSAGE,
  GIST_BUSY_MESSAGE,
  GIST_MESSAGE_CONTEXTS,
  GIST_MESSAGE_KINDS,
  MAX_GIST_DESCRIPTION_CHARS,
  gistFailureOf,
  gistMessage,
  plainGistDescription,
} from './gistMessages.js'

/**
 * `TODO/io-017` Stage 2 — what the person reads when a gist call fails. The wording is fixed
 * here, one sentence per failure kind and situation, and **never** carries server text, a token
 * or an id: `gistBackend.js`'s own messages are developer-facing and not shown.
 */

const FAKE_TOKEN = 'ghp_FAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKE'

describe('gistMessage', () => {
  it('a rate-limited read says GitHub is busy, in exactly the agreed words', () => {
    expect(gistMessage('rate-limited', 'open')).toBe('GitHub is busy. Try again in a few minutes.')
    expect(GIST_BUSY_MESSAGE).toBe('GitHub is busy. Try again in a few minutes.')
  })

  it.each(['not-found', 'empty', 'no-project-file', 'ambiguous'])(
    'a %s gist opened from a link is a plain "can\'t be found" message',
    (kind) => {
      expect(gistMessage(/** @type {any} */ (kind), 'open')).toMatch(/^This shared project can't be found\./)
    },
  )

  it('a project in the gist that does not load is "can\'t be opened", never a half-parsed project', () => {
    expect(gistMessage('unreadable', 'open')).toMatch(/^This shared project can't be opened\./)
    expect(gistMessage('malformed', 'open')).toMatch(/can't be opened/)
  })

  it('a link that is not a gist id says the link looks incomplete', () => {
    expect(gistMessage('invalid-link', 'open')).toMatch(/link looks incomplete/)
  })

  it('a rejected or expired token says so, and how to fix it', () => {
    for (const context of /** @type {const} */ (['connect', 'publish', 'update', 'stop'])) {
      const text = gistMessage('unauthorized', context)
      expect(text).toMatch(/rejected/)
      expect(text).toMatch(/expired/)
    }
  })

  it('a token without the Gists permission names the permission', () => {
    expect(gistMessage('forbidden', 'connect')).toMatch(/Gists/)
    expect(gistMessage('forbidden', 'publish')).toMatch(/Gists/)
  })

  it('no network and server trouble say the project is still safe in this browser when sending', () => {
    expect(gistMessage('offline', 'open')).toMatch(/^No network\./)
    expect(gistMessage('offline', 'publish')).toMatch(/still saved in this browser/)
    expect(gistMessage('server', 'update')).toMatch(/still saved in this browser/)
  })

  it('too large, and an untrusted host, each have their own sentence', () => {
    expect(gistMessage('too-large', 'open')).toMatch(/too large/)
    expect(gistMessage('too-large', 'publish')).toMatch(/too large/)
    expect(gistMessage('untrusted-host', 'open')).toMatch(/somewhere WarpCad does not read from/)
  })

  it('io-019: a gist changed elsewhere is merged, not refused, so the old "open it first" kind is gone', () => {
    expect(GIST_MESSAGE_KINDS).not.toContain('changed-remotely')
    for (const kind of GIST_MESSAGE_KINDS) {
      expect(gistMessage(kind, 'update')).not.toMatch(/Open its link first/)
    }
  })

  it('io-019: an update that could not merge the gist says nothing was sent, one sentence per reason', () => {
    expect(gistMessage('different-project', 'update')).toBe('This gist now holds a different project, so nothing was sent to it.')
    expect(gistMessage('merge-conflict', 'update')).toBe(
      "The gist's changes were merged in, but some steps conflicted. Check them, then update again.",
    )
    expect(gistMessage('merge-unavailable', 'update')).toBe(
      'The gist has changes to merge first. Return to the latest step and let the Assistant finish, then update again.',
    )
    expect(gistMessage('merge-failed', 'update')).toBe("The gist's changes couldn't be merged in, so nothing was sent to it.")
    expect(gistMessage('unreadable', 'update')).toBe(
      "The project in the gist couldn't be read, so nothing was sent to it. It may be damaged, or made by a newer WarpCad.",
    )
  })

  it('io-019: GitHub refusing a write because the gist moved at that moment says to update again, which merges', () => {
    expect(gistMessage('conflict', 'update')).toBe('This gist changed while it was being updated. Update again to merge those changes.')
  })

  it('io-038: a write that replaced a revision another device wrote a moment ago says to update again, which merges it', () => {
    expect(gistMessage('missed-revision', 'update')).toBe('Another device updated this gist a moment ago. Update gist again to merge its changes.')
  })

  it('the classic-token warning is exactly the agreed sentence', () => {
    expect(BROADER_THAN_NEEDED_MESSAGE).toBe('This token can do more than WarpCad needs. Make a new one with only the gist box ticked.')
  })

  it('has a fixed, non-empty sentence for every kind in every situation, with nothing to fill in', () => {
    for (const kind of GIST_MESSAGE_KINDS) {
      for (const context of GIST_MESSAGE_CONTEXTS) {
        const text = gistMessage(kind, context)
        expect(text.length).toBeGreaterThan(0)
        expect(text).toMatch(/[.!?]$/)
        expect(text).not.toMatch(/\$\{|undefined|null|\[object/)
      }
    }
  })

  it('never interpolates: a hostile kind or context gets the generic sentence, not its own text', () => {
    for (const hostile of [FAKE_TOKEN, '<img src=x onerror=alert(1)>', 'constructor', '__proto__', 'toString']) {
      const text = gistMessage(/** @type {any} */ (hostile), /** @type {any} */ (hostile))
      expect(text).not.toContain(hostile)
      expect(text).toMatch(/[.!?]$/)
    }
  })
})

describe('gistFailureOf', () => {
  it('turns a GistError into its kind and the fixed wording', () => {
    const failure = gistFailureOf(new GistError('rate-limited', 'GitHub is limiting requests right now'), 'open')
    expect(failure).toEqual({ ok: false, kind: 'rate-limited', message: 'GitHub is busy. Try again in a few minutes.' })
  })

  it('anything else is "unknown", and neither its message nor a token reaches the result', () => {
    const failure = gistFailureOf(new Error(`401 for ${FAKE_TOKEN}: Bad credentials`), 'publish')
    expect(failure.ok).toBe(false)
    expect(failure.kind).toBe('unknown')
    expect(JSON.stringify(failure)).not.toContain(FAKE_TOKEN)
    expect(JSON.stringify(failure)).not.toContain('Bad credentials')
  })

  it('a GistError whose message quotes server text still shows only the fixed wording', () => {
    const failure = gistFailureOf(new GistError('server', `upstream said: ${FAKE_TOKEN}`), 'update')
    expect(failure.message).not.toContain(FAKE_TOKEN)
    expect(failure.message).toBe(gistMessage('server', 'update'))
  })
})

describe('plainGistDescription — the gist description, untrusted', () => {
  it('is a plain string: HTML and Markdown stay as literal text, never markup', () => {
    expect(plainGistDescription('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>')
    expect(plainGistDescription('**bold** [x](javascript:alert(1))')).toBe('**bold** [x](javascript:alert(1))')
    expect(typeof plainGistDescription('<b>x</b>')).toBe('string')
  })

  it('is one line: no controls, no bidi overrides, whitespace collapsed', () => {
    expect(plainGistDescription('Phone\nstand\r\n\tfor  Dad')).toBe('Phone stand for Dad')
    expect(plainGistDescription('abc\u202Edef\u2066')).toBe('abcdef')
    expect(plainGistDescription('\u0000\u0007 x \u009f')).toBe('x')
  })

  it('is length-capped in code points, never splitting an emoji', () => {
    const long = '📱'.repeat(MAX_GIST_DESCRIPTION_CHARS + 50)
    const capped = plainGistDescription(long)
    expect(Array.from(capped)).toHaveLength(MAX_GIST_DESCRIPTION_CHARS)
    expect(capped.endsWith('…')).toBe(true)
    expect(capped).not.toMatch(/[\uD800-\uDBFF]…$/)
  })

  it('is empty for anything that is not text', () => {
    expect(plainGistDescription(/** @type {any} */ (null))).toBe('')
    expect(plainGistDescription(/** @type {any} */ ({ toString: () => 'x' }))).toBe('')
    expect(plainGistDescription('   ')).toBe('')
  })
})

describe('where the project is kept (ui-190)', () => {
  it.each(['offline', 'server', 'malformed', 'invalid', 'too-large'])('a %s failure to publish names the app when told it runs there', (kind) => {
    expect(gistMessage(/** @type {any} */ (kind), 'publish', 'app')).toMatch(/Your project is still saved in this app\.$/)
    expect(gistMessage(/** @type {any} */ (kind), 'publish')).toMatch(/Your project is still saved in this browser\.$/)
  })

  it('a token the store would not take names the app, with no word of site storage', () => {
    expect(gistMessage('storage', 'connect', 'app')).toBe("This app wouldn't store the token, so it is not connected.")
    expect(gistMessage('storage', 'connect')).toMatch(/^This browser wouldn't store the token/)
  })

  it('a thrown failure carries the same place', () => {
    const failure = gistFailureOf(Object.assign(new Error('x'), { kind: 'offline' }), 'update', 'app')
    expect(failure.message).toBe('No network. Your project is still saved in this app.')
  })
})
