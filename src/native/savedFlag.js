// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The native shell's copy of the "this app has saved a project before" flag (`TODO/io-064`).
 *
 * `localStorage` is web storage like the IndexedDB the flag guards, so clearing all web storage
 * takes both and the app would open empty and say nothing. A native shell also keeps the flag as one
 * file in the app's data folder, through two commands of its own
 * (`warpcad-native/src-tauri/src/saved_flag.rs`). They take no path, so the page gains no filesystem
 * reach, and macOS and Windows keep granting it none of the app folders (`TODO/build-047`).
 *
 * Neither call throws: a shell without the commands leaves the `localStorage` flag as the only one.
 *
 * Framework-free: no Vue, no DOM.
 *
 * @module native/savedFlag
 */

import { invoke } from './shell.js'

export const SAVED_BEFORE_GET_COMMAND = 'saved_before_get'
export const SAVED_BEFORE_SET_COMMAND = 'saved_before_set'

/** @typedef {import('./shell.js').BridgeGlobal} BridgeGlobal */

/**
 * @param {BridgeGlobal} [global] where the bridge is read from
 * @returns {Promise<boolean>} whether the shell holds the flag; `false` when it cannot say
 */
export async function readSavedBeforeFlag(global) {
  try {
    return (await invoke(SAVED_BEFORE_GET_COMMAND, {}, global)) === true
  } catch {
    return false
  }
}

/**
 * Best effort.
 *
 * @param {BridgeGlobal} [global] where the bridge is read from
 * @returns {Promise<void>}
 */
export async function writeSavedBeforeFlag(global) {
  try {
    await invoke(SAVED_BEFORE_SET_COMMAND, {}, global)
  } catch {
    /* an older shell, or a full disk: the localStorage flag still stands */
  }
}
