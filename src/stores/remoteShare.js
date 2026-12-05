// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What publishing to a GitHub gist and saving to a GitLab snippet have in common (`TODO/io-045`):
 * a small **provider interface** and the provider-neutral parts of the workflow, so
 * `stores/gist.js` + `stores/gistPublish.js` and `stores/snippet.js` + `stores/snippetPublish.js`
 * share them instead of copying them.
 *
 * - {@link ShareProvider}: what the shared parts need to know about a service — its name, what a
 *   merge strip calls it, and its fixed failure wording.
 * - {@link mergeRemoteProject}: merge the remote copy into the open project before writing over it
 *   (`TODO/io-019`): checked first, changing nothing when refused, then the same `mergeIn` as
 *   **Merge file…**, with its toast or conflict banner and **Undo merge**.
 * - {@link buildStagedExtras}: the staged extra files (`TODO/io-040`), built at the tap.
 * - {@link createLinkState}: a shared link's state for the Shared view (`#/gist/<id>`,
 *   `#/snippet/<id>`): opening, shown, the owner's own link, failed with a reason; and the owner's
 *   **Open it to edit** and **Make a copy**.
 *
 * What stays with each service: the credential and its validation (a GitHub token has a classic
 * form and a scope warning; a GitLab token may not tell its username), and the write itself (a gist
 * has a README, revisions and a `parent` check; a snippet has neither, and refuses a stale base
 * with `{ stale: true, current }` instead).
 *
 * @module stores/remoteShare
 */

import { ref, watch } from 'vue'

import { resolveExportScope } from '../core/export.js'
import { runExport } from '../core/exportClient.js'
import { noteFileContent } from '../core/gistExtras.js'
import { gistMessage } from '../core/gistMessages.js'
import { relatedness } from '../core/merge/merge.js'
import { serializeNdjson } from '../core/ndjson.js'
import { parseProject } from '../core/project.js'
import { createProjectId } from '../core/replica.js'
import { withProjectId } from '../core/shareCopy.js'
import { snippetMessage } from '../core/snippetMessages.js'
import { mergeStateOfProject, useMergeStore } from './merge.js'
import { usePersistenceStore } from './persistence.js'
import { useSharedOpenStore } from './sharedOpen.js'

/** @typedef {'open' | 'connect' | 'publish' | 'update' | 'stop'} ShareContext */

/**
 * One share service, as the provider-neutral parts see it.
 *
 * @typedef {object} ShareProvider
 * @property {'gist' | 'snippet'} id The document field and transaction origin it writes.
 * @property {string} service `GitHub` or `GitLab`, for screens.
 * @property {string} mergeSource What the merge strip calls the remote copy: `Merged 2 steps from the gist`.
 * @property {(kind: any, context: ShareContext) => string} message The fixed sentence for a failure.
 */

/** @type {ShareProvider} */
export const GIST_PROVIDER = Object.freeze({ id: 'gist', service: 'GitHub', mergeSource: 'the gist', message: gistMessage })

/** @type {ShareProvider} */
export const SNIPPET_PROVIDER = Object.freeze({ id: 'snippet', service: 'GitLab', mergeSource: 'the snippet', message: snippetMessage })

/** @typedef {{ ok: false, kind: any, message: string }} ShareFailure */

/**
 * Merge a remote copy of the project (a gist's or a snippet's project file) into the open project
 * (`TODO/io-019`): the same `mergeIn` as **Merge file…** (`persistence.mergeText`, announced, with
 * its toast or conflict banner and **Undo merge**). Checked first, changing nothing when refused: a
 * moment a merge cannot land (History previewing, the Assistant running), a file that does not
 * read, a different project.
 *
 * @param {ShareProvider} provider
 * @param {string} text The remote project file.
 * @param {import('../core/document.js').WarpDocument} live The open document (raw, not reactive).
 * @returns {Promise<ShareFailure | { ok: true, conflicted: boolean }>}
 */
export async function mergeRemoteProject(provider, text, live) {
  /** @param {string} kind @returns {ShareFailure} */
  const fail = (kind) => ({ ok: false, kind, message: provider.message(kind, 'update') })
  if (useMergeStore().unavailableReason !== '') return fail('merge-unavailable')
  /** @type {import('../core/merge/state.js').MergeState} */
  let theirs
  try {
    theirs = mergeStateOfProject(parseProject(text), live.foldCache)
  } catch {
    return fail('unreadable')
  }
  if (relatedness(live.mergeState(), theirs) === 'unrelated') return fail('different-project')
  const outcome = await usePersistenceStore().mergeText(text, provider.mergeSource)
  if (!outcome.ok) return fail('merge-failed')
  return { ok: true, conflicted: outcome.conflicts.length > 0 }
}

/**
 * The staged extra files (`TODO/io-040`) as one publish writes them: each STL built from the live
 * timeline in the export worker (ASCII, since a gist's and a snippet's file content is text), each
 * note as Markdown. Built at the tap, never stored. `choice.extras` — the names to include; without
 * it all staged files (nothing is written back to the document).
 *
 * An STL whose staged bodies are all gone is left out and named in `dropped`; one that lost some
 * exports the rest. A file that will not build (an empty body, a failed worker) is `dropped` too.
 * A staged file named like one in `reserved` (the project file, the README) is dropped.
 *
 * @param {import('../core/document.js').WarpDocument} raw The live document.
 * @param {{ extras?: readonly string[] }} choice
 * @param {readonly (string | null)[]} reserved Names no extra may take.
 * @returns {Promise<{ files: Record<string, string>, included: { name: string, kind: 'stl' | 'note' }[], dropped: string[] }>}
 */
export async function buildStagedExtras(raw, choice, reserved) {
  /** @type {Record<string, string>} */
  const files = {}
  /** @type {{ name: string, kind: 'stl' | 'note' }[]} */
  const included = []
  /** @type {string[]} */
  const dropped = []
  const live = /** @type {import('../core/export.js').ExportBody[]} */ (/** @type {unknown} */ (raw.bodies()))
  const wanted = choice.extras === undefined ? null : new Set(choice.extras)
  for (const extra of raw.gistExtras()) {
    if (wanted !== null && !wanted.has(extra.name)) continue
    if (reserved.includes(extra.name)) {
      dropped.push(extra.name)
      continue
    }
    if (extra.kind === 'note') {
      files[extra.name] = noteFileContent(extra.text)
      included.push({ name: extra.name, kind: 'note' })
      continue
    }
    const here = extra.ids.length === 0 ? live : live.filter((body) => extra.ids.includes(/** @type {any} */ (body).id))
    if (here.length === 0) {
      dropped.push(extra.name)
      continue
    }
    try {
      const { bodies } = resolveExportScope(here, [])
      const result = await runExport(bodies, 'stl', {
        ascii: true,
        loadGltfExporter: () => Promise.reject(new Error('glTF is not a text file')),
      })
      files[extra.name] = new TextDecoder().decode(result.bytes)
      included.push({ name: extra.name, kind: 'stl' })
    } catch {
      dropped.push(extra.name)
    }
  }
  return { files, included, dropped }
}

/**
 * `off` — no link; `opening` — being read; `shown` — the read-only Shared view; `own-link` — the
 * owner's own (offer Open it to edit / Make a copy); `failed` — the full-screen message.
 *
 * @typedef {'off' | 'opening' | 'shown' | 'own-link' | 'failed'} LinkPhase
 */

/**
 * A shared link's state, for a store's setup function (it makes refs and a watcher). What the
 * Shared view (`stores/share.js`) cannot say about a gist or snippet link lives here: why it failed,
 * the service's description of it, its id, and whether it is the owner's own.
 *
 * @param {ShareProvider} provider
 * @param {ReturnType<typeof import('./share.js').useShareStore>} share
 */
export function createLinkState(provider, share) {
  /** @type {import('vue').Ref<LinkPhase>} */
  const linkPhase = ref('off')
  /** Why the link failed, `''` otherwise. @type {import('vue').Ref<string>} */
  const linkReason = ref('')
  /** The full-screen sentence for {@link linkReason}. */
  const linkMessage = ref('')
  /** The description as plain text and capped. */
  const linkDescription = ref('')
  /** The link's id, `''` when none or invalid. */
  const linkId = ref('')

  /**
   * The project as read, for the owner's two actions. Plain and non-reactive: records can be large
   * (`CLAUDE.md`, Performance).
   *
   * @type {{ text: string, records: object[], name: string } | null}
   */
  let linkProject = null
  let linkGeneration = 0

  function resetLink() {
    linkProject = null
    linkPhase.value = 'off'
    linkReason.value = ''
    linkMessage.value = ''
    linkDescription.value = ''
    linkId.value = ''
  }

  /**
   * Something else is taking the Shared view (another link pasted over this one, `TODO/ui-171`):
   * drop this link's state, and outdate a read still in flight so it cannot write it back.
   */
  function endLink() {
    linkGeneration += 1
    resetLink()
  }

  // Every way out of the Shared view (Start WarpCad, a copy, a leave) ends the link's state too.
  watch(
    () => share.phase,
    (phase) => {
      if (phase === 'off') resetLink()
    },
    { flush: 'sync' },
  )

  /**
   * A link is being opened.
   *
   * @param {string | null} id The parsed id, or `null` for a link with no valid id.
   * @returns {number} This read's generation, for {@link showLink} / {@link failLink}.
   */
  function beginLink(id) {
    linkGeneration += 1
    resetLink()
    linkPhase.value = 'opening'
    linkId.value = id ?? ''
    return linkGeneration
  }

  /**
   * The project is on screen through the Shared view.
   *
   * @param {number} generation
   * @param {{ description: string, own: boolean, text: string, records: object[], name: string }} shown
   * @returns {boolean} Whether this read is still current.
   */
  function showLink(generation, shown) {
    if (generation !== linkGeneration) return false
    linkProject = { text: shown.text, records: shown.records, name: shown.name }
    linkDescription.value = shown.description
    linkPhase.value = shown.own ? 'own-link' : 'shown'
    return true
  }

  /**
   * @param {number} generation
   * @param {string} reason A failure kind the provider's wording knows.
   */
  function failLink(generation, reason) {
    if (generation !== linkGeneration) return
    linkProject = null
    linkPhase.value = 'failed'
    linkReason.value = reason
    linkMessage.value = provider.message(reason, 'open')
  }

  /**
   * **Open it to edit** — the owner's own link: stay in the current project and merge the remote
   * copy in through `mergeIn` (`persistence.mergeText`, with its Undo-merge toast), after leaving the
   * Shared view so autosave resumes and the merge is the change that saves.
   *
   * @returns {Promise<import('./merge.js').MergeResult | { ok: false, message: string } | null>}
   *   The merge's result; `null` when there is no own link on screen.
   */
  async function openOwnToEdit() {
    if (linkPhase.value !== 'own-link' || linkProject === null) return null
    const { text, name } = linkProject
    share.leave()
    return usePersistenceStore().mergeText(text, name)
  }

  /**
   * **Make a copy** — the owner's own link, as a separate new project: the File menu's open flow
   * with the **Replace the project?** question (never Merge: the copy is a new project with a new
   * id, and no gist or snippet, `withProjectId`).
   */
  function makeOwnCopy() {
    if (linkPhase.value !== 'own-link' || linkProject === null) return
    const { records, text, name } = linkProject
    useSharedOpenStore().ask({
      name,
      copyText: serializeNdjson(withProjectId(records, createProjectId())),
      theirText: text,
      projectId: null,
      leave: () => share.leave(),
    })
  }

  return { linkPhase, linkReason, linkMessage, linkDescription, linkId, beginLink, showLink, failLink, endLink, openOwnToEdit, makeOwnCopy }
}
