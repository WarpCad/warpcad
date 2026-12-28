// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Shared view**'s state and its three ways out (`TODO/io-016`), and the request that opens the
 * sender's Share sheet from **File ▾ → Share…** — UI state and orchestration
 * only. `src/core/shareLink.js` reads the link; `composables/useShareLink.js` decides *when*
 * (the hash at boot, or a link pasted into an open tab) and clears the address bar; this store
 * holds what is on screen and hands every real action to the stores that own it.
 *
 * ## One read-only mode, not two
 *
 * The shared project is folded into a **throwaway document** — never the live one — and shown
 * through **Watch** (`TODO/ai-017`, `timeline.watchFork`), the read-only view the Assistant's fork
 * already uses: the viewport renders the given document, picking is off (tapping a body does
 * nothing), the gizmo is gone and nothing can append to the log. The live document keeps whatever
 * the browser restored, untouched underneath, which is what lets the copy button ask the right
 * question. A whole-document load ends a Watch, so the restore at boot is awaited *before* the
 * Watch starts, and a Watch ended any other way while the view shows is started again.
 *
 * ## Opening never writes
 *
 * {@link begin} suspends autosave synchronously — before the boot restore runs — and it stays
 * suspended until the Shared view is left. Nothing here writes to IndexedDB; the link's project
 * reaches storage only when the user asks for their own copy, and then through the ordinary Open
 * path (`sharedOpen.ask`, taken by `fileMenu.requestOpenShared`), whose load is the change that autosaves.
 *
 * ## Hostile input
 *
 * The decoded records are serialised back and parsed by `parseProject` — the exact text **Open…**
 * would read — so every validator applies (intent caps, image checks, merge-section checks). A
 * project that does not parse or fold shows the "looks incomplete" screen, never a half-loaded
 * one. Nothing in it runs the Assistant: the Shared view has no assistant at all.
 *
 * ## Built off the main thread, with Cancel and a time limit (`TODO/FIND-core-123`)
 *
 * A short link can stand for seconds of kernel work, so the project is built in a worker of its own
 * (`core/sharedBuildClient.js`) while the opening screen stays live, and the main thread then folds
 * the same text taking every value the worker built (`core/sharedBuild.js`). {@link cancel} — the
 * opening screen's **Cancel** — stops the build, and so does the time limit; either way the stopped
 * screen says why (`reason` `cancelled` or `too-slow`) and offers the editor. A stopped or
 * superseded build leaves nothing behind: no document, no Watch, autosave still suspended until
 * the person leaves. With no worker at all the old main-thread fold runs, as before.
 *
 * @module stores/share
 */

import { defineStore } from 'pinia'
import { ref, shallowRef, toRaw, watch } from 'vue'

import { serializeNdjson } from '../core/ndjson.js'
import { PROJECT_MIME } from '../core/projectFile.js'
import { createProjectId } from '../core/replica.js'
import { foldProjectText, foldProjectTextWithSeeds, foldSeedsOf } from '../core/sharedBuild.js'
import { describeUnbuilt } from '../core/unbuiltText.js'
import { buildSharedProject } from '../core/sharedBuildClient.js'
import { projectIdOfRecords, shareFileName, withProjectId } from '../core/shareCopy.js'
import { saveBytes } from '../storage/download.js'
import { useDocumentStore } from './document.js'
import { usePersistenceStore } from './persistence.js'
import { useSharedOpenStore } from './sharedOpen.js'
import { useTimelineStore } from './timeline.js'

/** @typedef {import('../core/shareLink.js').ShareDecoded} ShareDecoded */
/** @typedef {import('../core/shareLink.js').ShareFailure} ShareFailure */

/**
 * `off` — the editor is showing; `opening` — a link is being read and built; `ready` — the Shared
 * view; `incomplete` — the link could not be shown (`reason` says why: it could not be read, or
 * opening was cancelled or ran past the time limit).
 *
 * @typedef {'off' | 'opening' | 'ready' | 'incomplete'} SharePhase
 */

/**
 * Why the link is not on screen: the decoder's failure, `unreadable` (it does not load), or
 * `cancelled` / `too-slow` (`TODO/FIND-core-123`: opening was stopped).
 *
 * @typedef {ShareFailure | 'unreadable' | 'cancelled' | 'too-slow'} ShareStopReason
 */

export const useShareStore = defineStore('share', () => {
  const documentStore = useDocumentStore()
  const timeline = useTimelineStore()
  const persistence = usePersistenceStore()

  /** @type {import('vue').Ref<SharePhase>} */
  const phase = ref('off')
  /** Why the link is not on screen (`incomplete` only), or `''`. @type {import('vue').Ref<ShareStopReason | ''>} */
  const reason = ref('')
  /** The project's title and the sender's note — untrusted text, rendered as text. */
  const name = ref('')
  const note = ref('')
  /**
   * `TODO/ui-091`: the shared project's description (`TODO/io-023`), cleaned by the loader —
   * untrusted text, rendered by `DescriptionText.vue` as elements with text content.
   */
  const description = ref('')
  /** `TODO/core-204`: the shared project's steps this build can't build, in one sentence, or `''`. */
  const unbuiltText = ref('')
  /** The About popup is showing. */
  const aboutOpen = ref(false)
  /** The popup has already been offered for this link; reopening is by the About button only. */
  let aboutOffered = false
  /** A one-line result for **Save a copy of the file** (the Shared view has no status chip). */
  const status = ref('')
  /**
   * `TODO/ui-191`: the link was opened from inside the app (**Open link…**), so there is a project to go back to and
   * the Shared view offers it. A link read from the address bar leaves this `false`.
   */
  const returnable = ref(false)
  /**
   * `TODO/ui-191`: the link **Open link…** found, until `composables/useShareLink.js` (which this and the File menu's
   * store cannot import) takes it.
   */
  const pastedLink = shallowRef(/** @type {import('../core/openLink.js').PastedLink | null} */ (null))
  /** Moves when the shared document is replaced; what Watch re-renders on. */
  const revision = ref(0)
  /** Moves when **File ▾ → Share…** asks for the sender's Share sheet (`ShareSheet.vue` watches it). */
  const sheetRequests = ref(0)

  /**
   * The shared project, plain and non-reactive: the document holds kernel geometry (CLAUDE.md,
   * Performance) and the records can be large.
   *
   * `seeds` (`TODO/FIND-core-129`): the worker's builds, kept so **Make my own copy to edit** loads
   * from them instead of building the project again on the main thread; empty when no worker built it.
   *
   * @type {{ doc: import('../core/document.js').WarpDocument, records: object[], text: string, seeds: readonly import('../core/kernel/index.js').FoldSeed[] } | null}
   */
  let shared = null
  /** Which link read is current; a newer one (another pasted link) supersedes an older one. */
  let generation = 0
  /** The build in flight, if any: aborting it terminates its worker (`TODO/FIND-core-123`). */
  /** @type {AbortController | null} */
  let building = null

  /** Stop the build in flight, if any. Its `show` then resolves `false` and changes nothing. */
  function stopBuilding() {
    building?.abort()
    building = null
  }

  /** @type {import('../stores/timeline.js').WatchSource} */
  const source = {
    document: () => shared?.doc ?? null,
    revision: () => revision.value,
  }

  /**
   * The shared project itself, for what reads it without changing it — Export STL
   * (`TODO/ui-166`, `stores/sharedExport.js`). Never put it in reactive state.
   *
   * @returns {import('../core/document.js').WarpDocument | null} `null` outside the Shared view.
   */
  function sharedDocument() {
    return shared?.doc ?? null
  }

  /**
   * The worker's builds of the shared project (`TODO/FIND-core-129`), for the other ways out of
   * this view: the owner's own link (`remoteShare.js`, `TODO/FIND-core-133`). Read them before
   * {@link leave}, which drops them. Never put them in reactive state.
   *
   * @returns {readonly import('../core/kernel/index.js').FoldSeed[]} Empty outside the Shared view
   *   and when no worker built the project.
   */
  function foldSeeds() {
    return shared?.seeds ?? []
  }

  // Watch is ended by any whole-document load and by "Back to latest"; while the Shared view is
  // up nothing else may take the viewport back to the live document.
  watch(
    () => timeline.watching,
    (watching) => {
      if (!watching && phase.value === 'ready' && shared !== null) timeline.watchFork(source)
    },
    { flush: 'sync' },
  )

  /**
   * A share link is being opened: show the Shared view's opening state and suspend autosave.
   * Synchronous on purpose — it must land before the boot restore starts.
   *
   * @returns {number} This read's generation, for {@link show} / {@link fail}.
   */
  function begin() {
    stopBuilding()
    generation += 1
    phase.value = 'opening'
    reason.value = ''
    status.value = ''
    description.value = ''
    unbuiltText.value = ''
    aboutOpen.value = false
    aboutOffered = false
    returnable.value = false
    persistence.setAutosaveSuspended(true)
    return generation
  }

  /**
   * Show a decoded link: build it in a worker, then fold it here from what the worker built. A
   * project that does not parse or fold becomes the incomplete screen; one stopped by
   * {@link cancel}, by the time limit, or by a newer link is never shown.
   *
   * @param {number} token {@link begin}'s return value; a stale read is ignored.
   * @param {Extract<ShareDecoded, { ok: true }>} decoded
   * @returns {Promise<boolean>} Whether the Shared view is now showing it.
   */
  async function show(token, decoded) {
    if (token !== generation) return false
    const text = serializeNdjson(decoded.records)
    const controller = new AbortController()
    building = controller
    const outcome = await buildSharedProject(text, { signal: controller.signal })
    if (building === controller) building = null
    if (token !== generation) return false
    if (outcome.status === 'cancelled') return false
    if (outcome.status === 'too-slow') {
      fail(token, 'too-slow')
      return false
    }
    if (outcome.status === 'refused') {
      fail(token, 'unreadable')
      return false
    }
    /** @type {import('../core/document.js').WarpDocument} */
    let doc
    /** @type {import('../core/kernel/index.js').FoldSeed[]} */
    let seeds = []
    try {
      const foldCache = toRaw(documentStore.raw).foldCache
      if (outcome.status === 'built') {
        seeds = foldSeedsOf(outcome.result)
        doc = foldProjectTextWithSeeds(text, foldCache, seeds)
      } else {
        doc = foldProjectText(text, foldCache)
      }
    } catch {
      fail(token, 'unreadable')
      return false
    }
    shared = { doc, records: decoded.records, text, seeds }
    name.value = decoded.name
    note.value = decoded.note
    description.value = doc.description?.() ?? ''
    unbuiltText.value = describeUnbuilt(doc, 'open')
    aboutOpen.value = false
    aboutOffered = false
    revision.value += 1
    phase.value = 'ready'
    timeline.watchFork(source)
    return true
  }

  /**
   * **Cancel** on the opening screen (`TODO/FIND-core-123`): stop the build, and say so with the
   * way to the editor. Does nothing once the link is on screen or has already stopped.
   */
  function cancel() {
    if (phase.value !== 'opening') return
    stopBuilding()
    generation += 1
    shared = null
    reason.value = 'cancelled'
    phase.value = 'incomplete'
  }

  /**
   * @param {number} token
   * @param {ShareStopReason} why
   */
  function fail(token, why) {
    if (token !== generation) return
    stopBuilding()
    shared = null
    reason.value = why
    phase.value = 'incomplete'
  }

  /** Back to the editor: end the Watch, drop the shared project, resume autosave. */
  function leave() {
    stopBuilding()
    generation += 1
    const wasShowing = shared !== null
    shared = null
    phase.value = 'off'
    returnable.value = false
    reason.value = ''
    status.value = ''
    description.value = ''
    unbuiltText.value = ''
    aboutOpen.value = false
    aboutOffered = false
    if (wasShowing) timeline.endWatch()
    persistence.setAutosaveSuspended(false)
  }

  /**
   * **Make my own copy to edit**: through the File menu's open flow, so the browser's own
   * project is never replaced without the existing **Replace the project?** question, and the
   * same project re-sent is offered as a merge.
   *
   * `TODO/FIND-core-129`: the request carries the worker's builds. `withProjectId` changes the state
   * line, not the records, so every record's id and JSON are what the worker built, and the copy's
   * load (or the merge's fold of the incoming side) takes those values rather than spending the
   * worker's seconds again on the main thread. A record that differs builds as it always did.
   */
  function makeCopy() {
    if (phase.value !== 'ready' || shared === null) return
    const { records, text, seeds } = shared
    useSharedOpenStore().ask({
      name: name.value,
      copyText: serializeNdjson(withProjectId(records, createProjectId())),
      theirText: text,
      projectId: projectIdOfRecords(records),
      leave,
      ...(seeds.length === 0 ? {} : { foldSeeds: seeds }),
    })
  }

  /**
   * **Save a copy of the file**: the project as sent, downloaded (`storage/download.js`), or in the
   * native app written to `Documents/Exports/` (`TODO/io-014`).
   */
  async function saveFile() {
    if (shared === null) return
    const result = await saveBytes(shared.text, shareFileName(name.value), PROJECT_MIME)
    if (!result.ok) status.value = `Couldn't save the file: ${result.error}`
    else status.value = result.native ? `Saved to ${result.place}` : `Download started: ${result.name}`
  }

  /**
   * `TODO/ui-091`: offer the About popup, once per link. Opens it only when the Shared view is
   * ready, the project has a description, the link is not the owner's own and it has not been
   * offered yet.
   *
   * @param {boolean} own The link is the person's own published project.
   * @returns {boolean} Whether the popup opened.
   */
  function offerAbout(own) {
    if (phase.value !== 'ready' || aboutOffered) return false
    aboutOffered = true
    if (own || description.value.trim() === '') return false
    aboutOpen.value = true
    return true
  }

  /** The header's **About** button: show the description again. */
  function openAbout() {
    if (phase.value === 'ready' && description.value.trim() !== '') aboutOpen.value = true
  }

  /** **View the model** / Esc: dismiss the popup. */
  function closeAbout() {
    aboutOpen.value = false
  }

  /**
   * Ask for a pasted link to be opened (`TODO/ui-191`). Taken at once: the Shared view is opening when this returns.
   *
   * @param {import('../core/openLink.js').PastedLink} pasted
   */
  function openPasted(pasted) {
    pastedLink.value = pasted
  }

  /** Offer the way back to the person's own project; call after {@link begin}. */
  function offerReturn() {
    if (phase.value !== 'off') returnable.value = true
  }

  /** **File ▾ → Share…**: open the sender's Share sheet, as the header's Share button does. */
  function requestSheet() {
    sheetRequests.value += 1
  }

  /** **Start WarpCad** on the incomplete screen: the editor, with whatever the browser holds. */
  function start() {
    leave()
  }

  return {
    returnable,
    offerReturn,
    pastedLink,
    openPasted,
    phase,
    reason,
    name,
    note,
    description,
    unbuiltText,
    aboutOpen,
    document: sharedDocument,
    foldSeeds,
    offerAbout,
    openAbout,
    closeAbout,
    status,
    revision,
    sheetRequests,
    requestSheet,
    begin,
    show,
    cancel,
    fail,
    leave,
    makeCopy,
    saveFile,
    start,
  }
})
