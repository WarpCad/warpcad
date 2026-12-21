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
 * - {@link buildStagedExtras}: the staged extra files (`TODO/io-040`) and a person's **Include STL
 *   files** (`TODO/FIND-io-048`), built at the tap; {@link measureStlLevels}, their sizes by level.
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

import { runGistStlExport } from '../core/exportClient.js'
import { refoldRequestOf } from '../core/exportJob.js'
import { GIST_STL_QUALITIES, bodyStlExtras, defaultGistStlQuality, isGistStlQuality, noteFileContent, stlPartsLeftOut } from '../core/gistExtras.js'
import { resolutionLabel } from '../core/kernel/tessellation.js'
import { gistMessage } from '../core/gistMessages.js'
import { relatedness } from '../core/merge/merge.js'
import { serializeNdjson } from '../core/ndjson.js'
import { parseProject } from '../core/project.js'
import { stripProjectExtension } from '../core/projectFile.js'
import { createProjectId } from '../core/replica.js'
import { withProjectId } from '../core/shareCopy.js'
import { snippetMessage } from '../core/snippetMessages.js'
import { hostWord } from '../storage/secretPlace.js'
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
 * @property {(kind: any, context: ShareContext, host?: 'app' | 'browser') => string} message The fixed sentence for a failure.
 */

/** @type {ShareProvider} */
export const GIST_PROVIDER = Object.freeze({ id: 'gist', service: 'GitHub', mergeSource: 'the gist', message: gistMessage })

/** @type {ShareProvider} */
export const SNIPPET_PROVIDER = Object.freeze({ id: 'snippet', service: 'GitLab', mergeSource: 'the snippet', message: snippetMessage })

/** @typedef {{ ok: false, kind: any, message: string }} ShareFailure */

/**
 * Whether the remote copy's project file is the open project (`TODO/io-056`): `null` when it is,
 * else the refusal. Checked before **every** write and delete, not only when there is something to
 * merge: a received file can name any gist or snippet of the person who opens it, with its current
 * revision. Changes nothing.
 *
 * @param {ShareProvider} provider
 * @param {string} text The remote project file.
 * @param {import('../core/document.js').WarpDocument} live
 * @param {'update' | 'stop'} context
 * @returns {ShareFailure | null}
 */
export function remoteProjectRefusal(provider, text, live, context) {
  /** @param {string} kind @returns {ShareFailure} */
  const fail = (kind) => ({ ok: false, kind, message: provider.message(kind, context, hostWord()) })
  /** @type {import('../core/merge/state.js').MergeState} */
  let theirs
  try {
    theirs = mergeStateOfProject(parseProject(text), live.foldCache)
  } catch {
    return fail('unreadable')
  }
  return relatedness(live.mergeState(), theirs) === 'unrelated' ? fail('different-project') : null
}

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
  const fail = (kind) => ({ ok: false, kind, message: provider.message(kind, 'update', hostWord()) })
  if (useMergeStore().unavailableReason !== '') return fail('merge-unavailable')
  const refused = remoteProjectRefusal(provider, text, live, 'update')
  if (refused !== null) return refused
  const outcome = await usePersistenceStore().mergeText(text, provider.mergeSource, { remoteCopy: true })
  if (!outcome.ok) return fail('merge-failed')
  return { ok: true, conflicted: outcome.conflicts.length > 0 }
}

/**
 * What a publish's extra files are chosen from (`TODO/io-040`, `TODO/FIND-io-048`). `extras` — the staged
 * files to include, by name; absent, all of them. `includeStl` — **Include STL files**: one STL per
 * visible body besides; `stlQuality` — the level every STL in this publish is built at (absent or
 * unknown, the design's; `includeStl` off, staged STLs are built at the design resolution as before).
 * `parts` — the bodies ticked or unticked by hand (`TODO/io-050`); the rest follow their eye.
 *
 * @typedef {{ extras?: readonly string[], includeStl?: boolean, stlQuality?: string, parts?: Readonly<Record<string, boolean>> }} ExtrasChoice
 */

/**
 * The level this publish builds its STLs at, or `null` for the design's own fold (the option off).
 *
 * @param {import('../core/document.js').WarpDocument} raw
 * @param {ExtrasChoice} choice
 * @returns {string | null}
 */
export function stlQualityOf(raw, choice) {
  if (choice.includeStl !== true) return null
  return isGistStlQuality(choice.stlQuality) ? /** @type {string} */ (choice.stlQuality) : defaultGistStlQuality(raw.resolution())
}

/**
 * The project file's stem among the reserved names, or `''` (`TODO/io-049`): what a generated STL's
 * name leads with so the README stays the first file GitHub lists.
 *
 * @param {readonly (string | null)[]} reserved
 * @returns {string}
 */
function projectStemOf(reserved) {
  const file = reserved.find((name) => typeof name === 'string' && /\.(warpcad|ndjson)$/i.test(name))
  return typeof file === 'string' ? stripProjectExtension(file) : ''
}

/**
 * The extra files one publish would write, as a plan with no geometry yet: the staged ones the choice
 * keeps, in staged order, then — with **Include STL files** — one STL per ticked body, named around
 * every staged name, the `reserved` names and the `avoid` names (`TODO/FIND-io-048`). `hidden` and
 * `omitted` name the bodies that get none ({@link stlPartsLeftOut}, `TODO/io-050`).
 *
 * @param {import('../core/document.js').WarpDocument} raw
 * @param {ExtrasChoice} choice
 * @param {readonly (string | null)[]} reserved Names no extra may take (the project file, the README).
 * @param {readonly string[]} [avoid] Names a person's STL steps around but a staged file may still
 *   overwrite (files in the gist WarpCad did not write).
 * @returns {{ staged: import('../core/gistExtras.js').GistExtra[], own: { kind: 'stl', name: string, ids: string[] }[], hidden: string[], omitted: string[] }}
 */
export function planExtras(raw, choice, reserved, avoid = []) {
  const wanted = choice.extras === undefined ? null : new Set(choice.extras)
  const staged = raw.gistExtras().filter((extra) => wanted === null || wanted.has(extra.name))
  if (choice.includeStl !== true) return { staged, own: [], hidden: [], omitted: [] }
  const bodies = /** @type {any} */ (raw.bodies())
  const own = bodyStlExtras(bodies, [...staged.map((extra) => extra.name), ...reserved, ...avoid], projectStemOf(reserved), choice.parts)
  return { staged, own, ...stlPartsLeftOut(bodies, choice.parts) }
}

/**
 * The STL groups built in one job — at `quality`, re-folded in the export worker when that is not the
 * design's, never on the main thread. A worker that fails outright fails every group.
 *
 * @param {import('../core/document.js').WarpDocument} raw
 * @param {readonly { name: string, ids: readonly string[] }[]} groups
 * @param {string | null} quality `null`: the design's own fold.
 * @param {boolean} [measure]
 * @returns {Promise<import('../core/exportJob.js').GistStlFile[]>}
 */
async function runStlGroups(raw, groups, quality, measure = false) {
  const live = /** @type {import('../core/export.js').ExportBody[]} */ (/** @type {unknown} */ (raw.bodies()))
  const refold = quality === null || quality === raw.resolution() ? undefined : refoldRequestOf(raw, quality, [])
  try {
    const result = await runGistStlExport(live, { groups, ...(refold === undefined ? {} : { refold }), measure })
    return result.files
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return groups.map((group) => ({ name: group.name, ok: /** @type {const} */ (false), reason }))
  }
}

/**
 * The staged extra files (`TODO/io-040`), and with **Include STL files** one STL per ticked body
 * (`TODO/FIND-io-048`), as one publish writes them: every STL built from the live timeline in one
 * export-worker job (ASCII, since a gist's and a snippet's file content is text) at the chosen level,
 * each note as Markdown. Built at the tap, never stored; nothing is written back to the document.
 *
 * An STL whose bodies are all gone is left out and named in `dropped`; one that lost some exports the
 * rest. A file that will not build (an empty body, a failed worker) is `dropped` too. A staged file
 * named like one in `reserved` (the project file, the README) is dropped.
 *
 * @param {import('../core/document.js').WarpDocument} raw The live document.
 * @param {ExtrasChoice} choice
 * @param {readonly (string | null)[]} reserved Names no extra may take.
 * @param {readonly string[]} [avoid] Names a person's STL steps around (see {@link planExtras}).
 * @returns {Promise<{ files: Record<string, string>, included: { name: string, kind: 'stl' | 'note', quality?: string }[], dropped: string[], hidden: string[], omitted: string[], stl: { quality: string | null, groups: number, built: { name: string, bytes: number }[] } }>}
 */
export async function buildStagedExtras(raw, choice, reserved, avoid = []) {
  /** @type {Record<string, string>} */
  const files = {}
  /** @type {{ name: string, kind: 'stl' | 'note', quality?: string }[]} */
  const included = []
  /** @type {string[]} */
  const dropped = []
  /** @type {{ name: string, bytes: number }[]} */
  const built = []
  const quality = stlQualityOf(raw, choice)
  const label = quality === null ? undefined : resolutionLabel(quality)
  const { staged, own, hidden, omitted } = planExtras(raw, choice, reserved, avoid)
  /** @type {{ name: string, ids: string[] }[]} */
  const groups = []
  for (const extra of staged) {
    if (extra.kind === 'stl' && !reserved.includes(extra.name)) groups.push({ name: extra.name, ids: extra.ids })
  }
  groups.push(...own.map((entry) => ({ name: entry.name, ids: entry.ids })))
  const results = new Map((groups.length === 0 ? [] : await runStlGroups(raw, groups, quality)).map((file) => [file.name, file]))

  /** @param {string} name */
  const takeStl = (name) => {
    const result = results.get(name)
    if (result === undefined || !result.ok || result.text === undefined) {
      dropped.push(name)
      return
    }
    files[name] = result.text
    built.push({ name, bytes: result.bytes })
    included.push(label === undefined ? { name, kind: 'stl' } : { name, kind: 'stl', quality: label })
  }
  for (const extra of staged) {
    if (reserved.includes(extra.name)) {
      dropped.push(extra.name)
      continue
    }
    if (extra.kind === 'note') {
      files[extra.name] = noteFileContent(extra.text)
      included.push({ name: extra.name, kind: 'note' })
      continue
    }
    takeStl(extra.name)
  }
  for (const entry of own) takeStl(entry.name)
  return { files, included, dropped, hidden, omitted, stl: { quality, groups: groups.length, built } }
}

/**
 * The size each STL of a publish would be at each level (`TODO/FIND-io-048`), for the Quality picker's
 * estimates and the refusal before the tap: one measuring job per level, in the export worker, re-folding
 * every level but the design's. Never on the main thread (bar the no-worker fallback).
 *
 * @param {import('../core/document.js').WarpDocument} raw
 * @param {readonly { name: string, ids: readonly string[] }[]} groups
 * @param {readonly string[]} [levels] Which levels; all four by default.
 * @returns {Promise<import('../core/gistExtras.js').GistStlSizes>}
 */
export async function measureStlLevels(raw, groups, levels = GIST_STL_QUALITIES) {
  /** @type {import('../core/gistExtras.js').GistStlSizes} */
  const sizes = {}
  for (const level of levels) {
    const results = groups.length === 0 ? [] : await runStlGroups(raw, groups, level, true)
    sizes[level] = {
      files: results.flatMap((file) => (file.ok ? [{ name: file.name, bytes: file.bytes }] : [])),
      failed: results.flatMap((file) => (file.ok ? [] : [file.name])),
    }
  }
  return sizes
}

/**
 * The STL groups a publish with this choice would build, for {@link measureStlLevels}.
 *
 * @param {import('../core/document.js').WarpDocument} raw
 * @param {ExtrasChoice} choice
 * @param {readonly (string | null)[]} reserved
 * @param {readonly string[]} [avoid]
 * @returns {{ name: string, ids: string[] }[]}
 */
export function stlGroupsOf(raw, choice, reserved, avoid = []) {
  const { staged, own } = planExtras(raw, choice, reserved, avoid)
  return [
    ...staged.flatMap((extra) => (extra.kind === 'stl' && !reserved.includes(extra.name) ? [{ name: extra.name, ids: [...extra.ids] }] : [])),
    ...own.map((entry) => ({ name: entry.name, ids: [...entry.ids] })),
  ]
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
    linkMessage.value = provider.message(reason, 'open', hostWord())
  }

  /**
   * **Open it to edit** — the owner's own link: stay in the current project and merge the remote
   * copy in through `mergeIn` (`persistence.mergeText`, with its Undo-merge toast), after leaving the
   * Shared view so autosave resumes and the merge is the change that saves.
   *
   * `TODO/FIND-core-133`: the merge folds the incoming side from the Shared view's builds, read
   * before leaving it.
   *
   * @returns {Promise<import('./merge.js').MergeResult | { ok: false, message: string } | null>}
   *   The merge's result; `null` when there is no own link on screen.
   */
  async function openOwnToEdit() {
    if (linkPhase.value !== 'own-link' || linkProject === null) return null
    const { text, name } = linkProject
    const foldSeeds = share.foldSeeds()
    share.leave()
    return usePersistenceStore().mergeText(text, name, { remoteCopy: true, foldSeeds })
  }

  /**
   * **Make a copy** — the owner's own link, as a separate new project: the File menu's open flow
   * with the **Replace the project?** question (never Merge: the copy is a new project with a new
   * id, and no gist or snippet, `withProjectId`). The request carries the Shared view's builds, so
   * the load does not build the project again here (`TODO/FIND-core-133`).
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
      foldSeeds: share.foldSeeds(),
    })
  }

  return { linkPhase, linkReason, linkMessage, linkDescription, linkId, beginLink, showLink, failLink, endLink, openOwnToEdit, makeOwnCopy }
}
