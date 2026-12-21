// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Boot the storage layer, in the one order that is correct (`TODO/ui-033`).
 *
 * `io-002` deliberately did **not** call `hosted.start()` — with no UI, a restored connection
 * with auto-push on would have pushed with nothing on screen to say so. The File menu's dot is
 * that indicator, so booting the hosted store is this task's job.
 *
 * **Order matters.** `hosted.start()` asks "is the restored document ahead of what was last
 * pushed?" by hashing the document (`data-002` §11 rule 3), and until the local restore has
 * landed the document is the empty scene — the answer would be wrong in both directions. It
 * also installs the document-version watcher that schedules pushes, which must not see the
 * restore itself as an edit. So: local restore first, hosted second.
 *
 * Never rejects: a blocked IndexedDB or credential store must degrade to "not connected"
 * rather than break first paint. Both stores already report their own failures on the chip.
 *
 * **Persistent storage (`TODO/io-028`).** After the restore, this also asks the browser to keep
 * our data (`requestPersistence`) — once, and only after a save with content, because Firefox
 * prompts and a request made before anything exists gets denied. It remembers that this browser
 * has saved before, so a database that now opens empty is reported as cleared, not new. Neither
 * runs where the app-data mirror does (the iOS app, `TODO/io-015`), which has its own copy; a browser
 * and every other native app get both (`TODO/io-058`). A native app also keeps the flag in its app
 * data, so clearing all web storage does not take the flag with the database (`TODO/io-064`); a
 * browser has nowhere else to keep it.
 *
 * @module composables/useStorageBoot
 */

import { watch } from 'vue'

import { readSavedBeforeFlag, writeSavedBeforeFlag } from '../native/savedFlag.js'
import { isNativeShell, probeShell } from '../native/shell.js'
import { nativeMirrorRuns } from '../storage/nativeMirror.js'
import { clearedDataMessage, hasSavedBefore, markSavedBefore, requestPersistence } from '../storage/persistentStorage.js'

/**
 * @param {{
 *   persistence: { start: () => Promise<void> } & Partial<{ restoreKind: string, savedAt: number, hasContent: () => boolean, reportStorageCleared: (text: string) => void }>,
 *   hosted: { start: () => Promise<void> },
 *   manager?: import('../storage/persistentStorage.js').StorageManagerLike | null,
 *   flagStorage?: import('../storage/persistentStorage.js').FlagStorage | null,
 *   global?: import('../storage/nativeMirror.js').FilesGlobal,
 * }} stores `manager`, `flagStorage` and `global` (where the native bridge is read from) default to
 *   the page's own; tests inject them.
 * @returns {Promise<void>}
 */
export async function bootStorage({ persistence, hosted, manager, flagStorage, global = /** @type {import('../storage/nativeMirror.js').FilesGlobal} */ (globalThis) }) {
  try {
    await persistence.start()
  } catch {
    /* the local store reports its own failure on the chip; hosted must still start */
  }
  try {
    if (!(await nativeMirrorRuns({ global }))) {
      await watchPersistence({ persistence, manager, flagStorage, global, native: isNativeShell(probeShell(global)) })
    }
  } catch {
    /* persistence is a courtesy; it must never stop the hosted store starting */
  }
  try {
    await hosted.start()
  } catch {
    /* a credential store that will not open means "not connected", not a broken app */
  }
}

/**
 * @param {{ native: boolean, global: NonNullable<Parameters<typeof bootStorage>[0]['global']>, persistence: Parameters<typeof bootStorage>[0]['persistence'], manager?: Parameters<typeof bootStorage>[0]['manager'], flagStorage?: Parameters<typeof bootStorage>[0]['flagStorage'] }} deps
 * @returns {Promise<void>}
 */
async function watchPersistence({ persistence, manager, flagStorage, native, global }) {
  // Cleared data: this browser or app saved before, and the autosave database now opens empty.
  if (persistence.restoreKind === 'empty' && (hasSavedBefore(flagStorage) || (native && (await readSavedBeforeFlag(global))))) {
    persistence.reportStorageCleared?.(clearedDataMessage(native))
  }

  let done = false
  function afterContentSaved() {
    if (done) return
    done = true
    markSavedBefore(flagStorage)
    if (native) void writeSavedBeforeFlag(global)
    void requestPersistence(manager)
  }

  // A restored session is a save with content that already happened.
  if (persistence.restoreKind === 'found') {
    afterContentSaved()
    return
  }
  const stop = watch(
    () => persistence.savedAt,
    () => {
      if (done || persistence.hasContent?.() !== true) return
      afterContentSaved()
      stop()
    },
  )
}
