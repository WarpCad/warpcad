// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The share route, `#/share/v1/<payload>` (`TODO/io-016`): read at boot, at the same point
 * `HelpSheet.vue` reads `#/help/<slug>` — when the root view is set up, not behind a click or a
 * lazily loaded chunk. A link in a text message is a public contract (like `testing-012`'s cold
 * help link), and `perf-003` must not defer this; `e2e/share-link.e2e.js` is the guard.
 *
 * - **No click needed.** Called from `AppView`'s `setup`, it marks the Shared view as opening and
 *   suspends autosave *synchronously*, before `onMounted` boots storage, so the restore that
 *   follows can never be followed by a write.
 * - **The address bar is cleared after a successful load** (`history.replaceState`, as
 *   `ui-061` item 7 does for Help), so a reload or a bookmark goes to the app rather than a stale
 *   copy, and a screenshot of the address bar does not carry the project. A link that could not
 *   be read keeps its hash until **Start WarpCad**, so a reload tries it again.
 * - **Coexists with `#/help/<slug>`**: each route only ever touches a hash it owns. A share link
 *   pasted into an open tab (`hashchange`) opens the Shared view too.
 * - The live document is restored first (`persistence.start()`, idempotent — the same promise
 *   `bootStorage` awaits): Watch ends on any whole-document load, and the copy button's
 *   Replace-or-Merge question needs to know what the browser holds.
 *
 * ## The gist route, `#/gist/<id>` (`TODO/io-017`)
 *
 * Read at the same point, the same way: parsed at boot beside the share route (never behind a
 * click or a lazy chunk), autosave suspended synchronously, the hash cleared after a successful
 * load, a pasted link arriving as `hashchange`. The gist is read **with no token**
 * (`stores/gist.js`'s `readGist`), its project text goes through `parseProject` — the strict
 * reader **Open…** uses, inside the Shared view's build — and is shown through the same Shared view
 * (`stores/share.js`), so every
 * validator applies and opening never writes. What the Shared view cannot say lives on the gist
 * store: the gist-specific reason a link failed (`gistMessages.js`'s sentence for the
 * full-screen message), the gist's description as plain text, and **own-link** — the link's gist
 * id equals the open (or just restored) project's own `gist` field, so the owner is offered
 * **Open it to edit** and **Make a copy** instead of a read-only copy of their own work. A pasted
 * value is trimmed before `parseGistHash`, which is strict about everything else.
 *
 * ## The snippet route, `#/snippet/<id>` (`TODO/io-045`)
 *
 * The same way again, through one opener (`openRemoteLink`): a public GitLab snippet read with **no
 * token** (`stores/snippet.js`'s `readSnippet`), its title as the description, and the owner's own
 * link when the open project's `snippet` field names it. Opening any one of the three link kinds
 * ends the others' state.
 *
 * @module composables/useShareLink
 */

import { getCurrentScope, onScopeDispose, toRaw, watch } from 'vue'

import { isGistLink, parseGistHash } from '../core/gistLink.js'
import { isSnippetLink, parseSnippetHash } from '../core/gitlabLink.js'
import { gistFailureOf, plainGistDescription } from '../core/gistMessages.js'
import { parseNdjson } from '../core/ndjson.js'
import { stripProjectExtension } from '../core/projectFile.js'
import { decodeShareLink, isShareLink } from '../core/shareLink.js'
import { snippetFailureOf } from '../core/snippetMessages.js'
import { useDocumentStore } from '../stores/document.js'
import { useGistStore } from '../stores/gist.js'
import { usePersistenceStore } from '../stores/persistence.js'
import { useShareStore } from '../stores/share.js'
import { useSnippetStore } from '../stores/snippet.js'

/**
 * The browser boundary this composable reads and writes; replaced in unit tests.
 *
 * @typedef {object} ShareLinkEnv
 * @property {() => string} hash The current `location.hash`.
 * @property {() => void} clearHash Drop the hash from the address bar without a navigation.
 * @property {(listener: () => void) => () => void} onHashChange Subscribe; returns the unsubscribe.
 */

/** @returns {ShareLinkEnv} */
function browserEnv() {
  return {
    hash: () => window.location.hash,
    clearHash: () => window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`),
    onHashChange(listener) {
      window.addEventListener('hashchange', listener)
      return () => window.removeEventListener('hashchange', listener)
    },
  }
}

/**
 * Open a share link: the Shared view's opening state at once, then the decoded project (or the
 * incomplete screen). Never rejects.
 *
 * @param {string} hash
 * @param {{ env: ShareLinkEnv, share: ReturnType<typeof useShareStore>, gist: ReturnType<typeof useGistStore>,
 *   restored: () => Promise<void>, snippet?: ReturnType<typeof useSnippetStore> }} deps
 * @returns {Promise<void>}
 */
export async function openShareLink(hash, { env, share, gist, restored, snippet }) {
  const token = share.begin()
  // A gist or snippet link that was on screen, or still being read, is over (`TODO/ui-171`).
  gist.endLink()
  snippet?.endLink()
  const decoded = await decodeShareLink(hash)
  try {
    await restored()
  } catch {
    /* the restore reports its own failure on the chip; the link can still be shown */
  }
  if (!decoded.ok) {
    share.fail(token, decoded.reason)
    return
  }
  // Only the hash this read was for: a newer link pasted meanwhile owns the address bar now.
  if (await share.show(token, decoded)) {
    // `TODO/ui-091`: the project's description opens over the model, once.
    share.offerAbout(false)
    if (env.hash() === hash) env.clearHash()
  }
}

/**
 * The open project's own `gist` field, or `null`.
 *
 * @returns {import('../core/gistField.js').GistField | null}
 */
function liveGistOf() {
  return toRaw(useDocumentStore().raw).gist()
}

/**
 * Whether a link to gist `id` is the owner opening their own: the open (or just restored)
 * project is published as that gist and, when a GitHub account is connected here, by that
 * account. A project file someone sent by hand carries its sender's field, and that person
 * opening the sender's link is a recipient, not the owner.
 *
 * @param {string} id
 * @param {import('../core/gistField.js').GistField | null} field
 * @param {ReturnType<typeof useGistStore>} gist
 * @returns {boolean}
 */
function isOwnLink(id, field, gist) {
  if (field === null || field.id !== id) return false
  return !gist.connected || field.owner === gist.login
}

/**
 * The store a gist or snippet link drives: its link state (`stores/remoteShare.js`'s
 * `createLinkState`) and a stored-credential read for the own-link check.
 *
 * @typedef {object} LinkStore
 * @property {(id: string | null) => number} beginLink
 * @property {(generation: number, shown: { description: string, own: boolean, text: string, records: object[], name: string }) => boolean} showLink
 * @property {(generation: number, reason: any) => void} failLink
 * @property {() => void} endLink
 * @property {() => Promise<void>} start
 */

/**
 * What differs between a `#/gist/<id>` and a `#/snippet/<id>` link when it is opened.
 *
 * @typedef {object} RemoteLinkKind
 * @property {(hash: string) => string | null} parse The strict id reader.
 * @property {(id: string) => Promise<{ text: string, description: string, fileName: string }>} read
 *   The anonymous read; never with a token.
 * @property {(error: unknown) => string} failureKind The failure kind of a thrown read.
 * @property {(id: string) => boolean} isOwn The open project is the owner's copy of this link.
 */

/**
 * Open a gist or snippet link: the Shared view's opening state at once, then the project (the
 * owner's own-link choice, or the full-screen message). Never rejects. The read is anonymous, its
 * text goes through `parseProject` — the strict reader **Open…** uses — and is shown through the
 * same Shared view, so every validator applies and opening never writes.
 *
 * @param {string} hash The hash as it is in the address bar (a pasted value may carry whitespace).
 * @param {RemoteLinkKind} kind
 * @param {{ env: ShareLinkEnv, share: ReturnType<typeof useShareStore>, store: LinkStore,
 *   others: LinkStore[], restored: () => Promise<void> }} deps `others` — the other link stores,
 *   whose link this one replaces.
 * @returns {Promise<void>}
 */
async function openRemoteLink(hash, kind, { env, share, store, others, restored }) {
  const id = kind.parse(hash.trim())
  const token = share.begin()
  for (const other of others) other.endLink()
  const generation = store.beginLink(id)

  /** @type {{ text: string, description: string, fileName: string } | null} */
  let read = null
  /** @type {string | null} */
  let failure = id === null ? 'invalid-link' : null
  if (id !== null) {
    try {
      read = await kind.read(id)
    } catch (error) {
      failure = kind.failureKind(error)
    }
  }
  try {
    await restored()
  } catch {
    /* the restore reports its own failure on the chip; the link can still be shown */
  }
  // Which account is connected here, for the own-link check: a stored-credential read, no network.
  await store.start()
  if (read === null) {
    share.fail(token, failure === 'invalid-link' ? 'malformed' : 'unreadable')
    store.failLink(generation, failure ?? 'unknown')
    return
  }

  // Split into records only: the strict reader Open… uses (`parseProject`) runs once, inside the
  // Shared view's build (`TODO/FIND-core-123`), and any bad line there refuses the whole file.
  /** @type {object[]} */
  let records
  try {
    records = parseNdjson(read.text).records
  } catch {
    share.fail(token, 'unreadable')
    store.failLink(generation, 'unreadable')
    return
  }
  const description = plainGistDescription(read.description)
  const name = description || plainGistDescription(stripProjectExtension(read.fileName))
  const own = id !== null && kind.isOwn(id)
  if (!(await share.show(token, { ok: true, records, name, note: '' }))) {
    store.failLink(generation, 'unreadable')
    return
  }
  // Only the hash this read was for: a newer link pasted meanwhile owns the address bar now.
  if (store.showLink(generation, { description, own, text: read.text, records, name })) {
    // `TODO/ui-091`: the project's description opens over the model, once — not for the owner's own link.
    share.offerAbout(own)
    if (env.hash() === hash) env.clearHash()
  }
}

/**
 * Open a gist link (`TODO/io-017`). Never rejects.
 *
 * @param {string} hash The hash as it is in the address bar (a pasted value may carry whitespace).
 * @param {{ env: ShareLinkEnv, share: ReturnType<typeof useShareStore>, gist: ReturnType<typeof useGistStore>,
 *   restored: () => Promise<void>, liveGist?: () => import('../core/gistField.js').GistField | null,
 *   snippet?: ReturnType<typeof useSnippetStore> }} deps
 * @returns {Promise<void>}
 */
export function openGistLink(hash, { env, share, gist, restored, liveGist = liveGistOf, snippet }) {
  return openRemoteLink(
    hash,
    {
      parse: parseGistHash,
      read: (id) => gist.readGist(id),
      failureKind: (error) => gistFailureOf(error, 'open').kind,
      isOwn: (id) => isOwnLink(id, liveGist(), gist),
    },
    { env, share, store: gist, others: snippet === undefined ? [] : [snippet], restored },
  )
}

/**
 * Open a snippet link (`TODO/io-045`): read with **no token**, even when a GitLab account is
 * connected here. A private snippet answers "can't be found" to that read — it has no link to share.
 * Never rejects.
 *
 * @param {string} hash
 * @param {{ env: ShareLinkEnv, share: ReturnType<typeof useShareStore>, snippet: ReturnType<typeof useSnippetStore>,
 *   gist: ReturnType<typeof useGistStore>, restored: () => Promise<void> }} deps
 * @returns {Promise<void>}
 */
export function openSnippetLink(hash, { env, share, snippet, gist, restored }) {
  return openRemoteLink(
    hash,
    {
      parse: parseSnippetHash,
      read: async (id) => {
        const read = await snippet.readSnippet(id)
        return { text: read.text, description: read.title, fileName: read.fileName }
      },
      failureKind: (error) => snippetFailureOf(error, 'open').kind,
      isOwn: (id) => {
        const field = toRaw(useDocumentStore().raw).snippet()
        return field !== null && field.id === id && (!snippet.connected || field.owner === snippet.username)
      },
    },
    { env, share, store: snippet, others: [gist], restored },
  )
}

/**
 * Open a link **File ▾ → Open link…** found in what was pasted (`TODO/ui-191`), by the path a hash takes. The address
 * bar is not read or written: `env.hash()` answers nothing, so nothing is cleared either. The Shared view's opening
 * state is set before this returns. `stores/fileMenu.js` has already decoded a share link and checked a gist or snippet id.
 *
 * @param {import('../core/openLink.js').PastedLink} pasted
 * @param {{ share: ReturnType<typeof useShareStore>, gist: ReturnType<typeof useGistStore>,
 *   snippet: ReturnType<typeof useSnippetStore>, restored: () => Promise<void> }} deps
 * @returns {Promise<void>}
 */
function openPastedLink({ kind, link }, deps) {
  /** @type {ShareLinkEnv} */
  const env = { hash: () => '', clearHash: () => {}, onHashChange: () => () => {} }
  const all = { env, ...deps }
  if (kind === 'gist') return openGistLink(link, all)
  if (kind === 'snippet') return openSnippetLink(link, all)
  return openShareLink(link, all)
}

/**
 * Wire the share route into the root view. Call once, from `AppView`'s `setup`.
 *
 * @param {{ env?: ShareLinkEnv }} [options]
 * @returns {{ leave: () => void }} `leave` clears an unread link's hash (share or gist) and returns
 *   to the editor.
 */
export function useShareLink(options = {}) {
  const env = options.env ?? browserEnv()
  const share = useShareStore()
  const gist = useGistStore()
  const snippet = useSnippetStore()
  const persistence = usePersistenceStore()
  const restored = () => persistence.start()

  function fromHash() {
    const hash = env.hash()
    if (isGistLink(hash)) {
      void openGistLink(hash, { env, share, gist, restored, snippet })
      return
    }
    if (isSnippetLink(hash)) {
      void openSnippetLink(hash, { env, share, snippet, gist, restored })
      return
    }
    if (!isShareLink(hash)) return
    void openShareLink(hash, { env, share, gist, restored, snippet })
  }

  // At setup, not on mount: autosave must be suspended before `bootStorage` starts the restore.
  fromHash()

  // A link pasted into a tab that is already open arrives as a hash change.
  const unsubscribe = env.onHashChange(fromHash)
  if (getCurrentScope()) onScopeDispose(unsubscribe)

  // `TODO/ui-191`: and one from File ▾ → Open link…. Sync, so autosave is suspended before the click's handler ends.
  watch(
    () => share.pastedLink,
    (pasted) => {
      if (pasted === null) return
      share.pastedLink = null
      void openPastedLink(pasted, { share, gist, snippet, restored })
      share.offerReturn()
    },
    { flush: 'sync' },
  )

  return {
    leave() {
      const hash = env.hash()
      if (isShareLink(hash) || isGistLink(hash) || isSnippetLink(hash)) env.clearHash()
      share.start()
    },
  }
}
