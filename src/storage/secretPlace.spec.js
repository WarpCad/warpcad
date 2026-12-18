// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck
import { describe, expect, it } from 'vitest'

import { fromPlace, placeOfStore, secretPlace } from './secretPlace.js'

/**
 * `TODO/ui-188`: the one phrase every secret-pasting screen uses for where the secret is kept. It follows
 * the store that really holds it (`TODO/io-053`: Keychain on iOS and macOS only), never the platform alone.
 */
describe('secretPlace', () => {
  it.each([
    ['the plain browser', { location: 'browser', platform: '', native: false }, 'in this browser'],
    ['the iOS app (iPhone or iPad: the shell only says ios)', { location: 'keychain', platform: 'ios', native: true }, "in this device's Keychain"],
    ['the macOS app', { location: 'keychain', platform: 'macos', native: true }, "in this Mac's Keychain"],
    ['a Keychain whose platform the build did not name', { location: 'keychain', platform: '', native: true }, "in this device's Keychain"],
    ['the Android app (web storage)', { location: 'browser', platform: 'android', native: true }, 'in this app'],
    ['the Windows app (web storage)', { location: 'browser', platform: 'windows', native: true }, 'in this app'],
    ['a native app that names no platform (web storage)', { location: 'browser', platform: '', native: true }, 'in this app'],
  ])('%s', (_name, options, phrase) => {
    expect(secretPlace(options)).toBe(phrase)
  })

  it('reads the phrase off a credential store, and treats a store with no location as the browser', () => {
    expect(placeOfStore({ location: 'keychain', platform: 'macos' }, true)).toBe("in this Mac's Keychain")
    expect(placeOfStore({}, false)).toBe('in this browser')
    expect(placeOfStore({}, true)).toBe('in this app')
  })

  it('turns "in this x" into "from this x" for a deletion note', () => {
    expect(fromPlace('in this browser')).toBe('from this browser')
    expect(fromPlace("in this Mac's Keychain")).toBe("from this Mac's Keychain")
  })
})
