// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { NOT_A_LINK_MESSAGE, findWarpCadLink, shareRefusal } from './openLink.js'

const ID = 'a'.repeat(32)

describe('findWarpCadLink (TODO/ui-191)', () => {
  it.each([
    [`https://app.warpcad.com/#/share/v1/abc_-9`, 'share', 'https://app.warpcad.com/#/share/v1/abc_-9'],
    [`  https://app.warpcad.com/#/gist/${ID}  `, 'gist', `https://app.warpcad.com/#/gist/${ID}`],
    [`https://app.warpcad.com/#/snippet/123`, 'snippet', 'https://app.warpcad.com/#/snippet/123'],
    [`#/gist/${ID}`, 'gist', `#/gist/${ID}`],
    [`app.warpcad.com/#/gist/${ID}`, 'gist', `/#/gist/${ID}`],
  ])('finds the link in %s', (text, kind, link) => {
    expect(findWarpCadLink(text)).toEqual({ kind, link })
  })

  it('finds the link in the whole message Copy link puts on the clipboard, newline kept or stripped', () => {
    const link = 'https://app.warpcad.com/#/share/v1/abc'
    for (const gap of ['\n', ' ', '']) {
      expect(findWarpCadLink(`Here's a model I made in WarpCad: Phone stand${gap}${link}`)).toEqual({ kind: 'share', link })
    }
  })

  it('drops the punctuation a sentence or an email puts after a link', () => {
    expect(findWarpCadLink(`Open <https://app.warpcad.com/#/gist/${ID}>.`)?.link).toBe(`https://app.warpcad.com/#/gist/${ID}`)
  })

  it.each([
    [''],
    ['hello'],
    ['https://example.com/'],
    ['https://app.warpcad.com/#/help/sharing'],
    [`https://example.com/#/gist/${ID}`],
    [`http://app.warpcad.com/#/snippet/1`],
    ['javascript:alert(1)'],
  ])('is null for %j', (text) => {
    expect(findWarpCadLink(text)).toBeNull()
  })

  it('words each refusal, without quoting the link', () => {
    expect(NOT_A_LINK_MESSAGE).toMatch(/isn't a WarpCad link/)
    expect(shareRefusal('malformed')).toMatch(/looks incomplete/)
    expect(shareRefusal('corrupt')).toMatch(/looks incomplete/)
    expect(shareRefusal('unsupported-version')).toMatch(/newer version/)
    expect(shareRefusal('too-large')).toMatch(/too big/)
  })
})
