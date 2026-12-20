// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a pasted secret is kept, in the one phrase every screen that takes a secret uses
 * (`TODO/ui-188`): the Anthropic key sheet and the repository, gist and snippet token dialogs, and
 * the key store's own description. The phrase follows the store that really holds the secret, never
 * the platform alone (`TODO/io-053`: only iOS and macOS have a Keychain):
 *
 * | Where the page runs | Phrase |
 * |---|---|
 * | a browser | `in this browser` |
 * | the iOS app (an iPhone or an iPad: the shell reports only `ios`) | `in this device's Keychain` |
 * | the macOS app | `in this Mac's Keychain` |
 * | the Android or Windows app, or a native build that names no platform | `in this app` |
 *
 * Framework-free. The gist and snippet tokens stay in web storage by decision (`TODO/ai-025`), so
 * they pass a `browser` location: `in this browser` on the web, `in this app` in the native shell.
 *
 * @module storage/secretPlace
 */

import { isNativeShell, probeShell } from '../native/shell.js'

/**
 * What the page runs in, as the screens name it (`TODO/ui-190`): where a project is kept
 * (`in this app`), whose storage failed (`browser storage`). The one word every such sentence uses.
 *
 * @param {boolean} [native] Injected in tests; whether the page runs in the native shell.
 * @returns {'app' | 'browser'}
 */
export function hostWord(native = isNativeShell(probeShell())) {
  return native ? 'app' : 'browser'
}

/**
 * @typedef {object} SecretPlaceOptions
 * @property {'browser' | 'keychain'} location the credential store's `location`
 * @property {string} platform the shell's OS (`ios`, `macos`, ...), `''` when not known
 * @property {boolean} native whether the page runs inside the native shell
 */

/**
 * @param {SecretPlaceOptions} options
 * @returns {string} for example `in this Mac's Keychain`
 */
export function secretPlace({ location, platform, native }) {
  if (location === 'keychain') return platform === 'macos' ? "in this Mac's Keychain" : "in this device's Keychain"
  return `in this ${hostWord(native)}`
}

/**
 * The phrase for a credential store (its `location` and, for the Keychain, its `platform`).
 *
 * @param {{ location?: 'browser' | 'keychain', platform?: string }} credentials
 * @param {boolean} [native] Injected in tests; whether the page runs in the native shell.
 * @returns {string}
 */
export function placeOfStore(credentials, native = isNativeShell(probeShell())) {
  return secretPlace({ location: credentials.location ?? 'browser', platform: credentials.platform ?? '', native })
}

/**
 * The phrase for a secret that stays in web storage (the gist and snippet tokens).
 *
 * @param {boolean} [native] Injected in tests; whether the page runs in the native shell.
 * @returns {string}
 */
export function webStoragePlace(native = isNativeShell(probeShell())) {
  return secretPlace({ location: 'browser', platform: '', native })
}

/**
 * `in this x` as a deletion note says it: `from this x`.
 *
 * @param {string} place a phrase from {@link secretPlace}
 * @returns {string}
 */
export function fromPlace(place) {
  return place.replace(/^in /, 'from ')
}
