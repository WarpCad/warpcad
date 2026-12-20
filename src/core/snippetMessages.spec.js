// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { SnippetError } from '../storage/gitlabSnippetBackend.js'
import {
  PRIVATE_NO_LINK_MESSAGE,
  PUBLIC_SNIPPET_NOTE,
  SNIPPET_MESSAGE_CONTEXTS,
  SNIPPET_MESSAGE_KINDS,
  snippetFailureOf,
  snippetMessage,
} from './snippetMessages.js'

/**
 * `TODO/io-045` — what a person reads when a GitLab snippet call fails: fixed sentences naming
 * GitLab, the gist flow's pattern (`gistMessages.js`), never server text, a token or an id.
 */

describe('snippetMessage', () => {
  it('has a sentence for every kind in every context, naming GitLab where a service is named', () => {
    for (const context of SNIPPET_MESSAGE_CONTEXTS) {
      for (const kind of SNIPPET_MESSAGE_KINDS) {
        const text = snippetMessage(kind, context)
        expect(text, `${kind}/${context}`).toMatch(/\S/)
        expect(text, `${kind}/${context}`).not.toMatch(/GitHub|gist/i)
      }
    }
    expect(snippetMessage('unauthorized', 'connect')).toMatch(/GitLab/)
    expect(snippetMessage('rate-limited', 'open')).toMatch(/GitLab/)
  })

  it('tells a legacy token from a missing permission, and names the Snippet permission', () => {
    expect(snippetMessage('legacy-token', 'connect')).toMatch(/fine-grained/)
    expect(snippetMessage('forbidden', 'connect')).toMatch(/Snippet/)
  })

  it('names the 10-file limit and what to do, for a first save and a later one (io-046)', () => {
    for (const context of /** @type {const} */ (['publish', 'update'])) {
      expect(snippetMessage('too-many-files', context)).toBe(
        "This snippet would hold more than GitLab's 10 files, so nothing was sent. Delete files you don't need on GitLab, then save again.",
      )
    }
    expect(snippetFailureOf(new SnippetError('too-many-files', 'x'), 'update').kind).toBe('too-many-files')
  })

  it('a missing snippet reads differently to a recipient and to its owner', () => {
    expect(snippetMessage('not-found', 'open')).toMatch(/can't be found/)
    expect(snippetMessage('not-found', 'update')).toMatch(/deleted on GitLab/)
  })

  it('an unknown kind gets the generic sentence, never its own text', () => {
    expect(snippetMessage(/** @type {any} */ ('<img onerror=1>'), 'open')).not.toContain('<img')
  })

  it('says why a private snippet has no link, and that GitLab lists public ones', () => {
    expect(PRIVATE_NO_LINK_MESSAGE).toMatch(/private/i)
    expect(PRIVATE_NO_LINK_MESSAGE).toMatch(/only you/i)
    expect(PUBLIC_SNIPPET_NOTE).toMatch(/GitLab lists public snippets/)
  })
})

describe('snippetFailureOf', () => {
  it("reads only a SnippetError's kind, never its message", () => {
    const failure = snippetFailureOf(new SnippetError('rate-limited', 'token glpat-SECRET in text'), 'publish')
    expect(failure).toMatchObject({ ok: false, kind: 'rate-limited' })
    expect(failure.message).not.toContain('SECRET')
  })

  it('anything else is unknown', () => {
    expect(snippetFailureOf(new TypeError('Failed to fetch glpat-SECRET'), 'update')).toMatchObject({ kind: 'unknown' })
    expect(snippetFailureOf('nope', 'update').message).not.toContain('nope')
  })
})

describe('where the project is kept (ui-190)', () => {
  it.each(['offline', 'server', 'malformed', 'invalid', 'too-large'])('a %s failure to publish names the app when told it runs there', (kind) => {
    expect(snippetMessage(/** @type {any} */ (kind), 'publish', 'app')).toMatch(/Your project is still saved in this app\.$/)
    expect(snippetMessage(/** @type {any} */ (kind), 'publish')).toMatch(/Your project is still saved in this browser\.$/)
  })

  it('a token the store would not take names the app, with no word of site storage', () => {
    expect(snippetMessage('storage', 'connect', 'app')).toBe("This app wouldn't store the token, so it is not connected.")
    expect(snippetMessage('storage', 'connect')).toMatch(/^This browser wouldn't store the token/)
  })

  it('a thrown failure carries the same place', () => {
    const failure = snippetFailureOf(Object.assign(new Error('x'), { kind: 'offline' }), 'update', 'app')
    expect(failure.message).toBe('No network. Your project is still saved in this app.')
  })
})
