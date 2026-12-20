// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Save the open project as a GitLab snippet, save to it again, delete it (`TODO/io-045`).
 * Orchestration only, for **File ▾ → Save as snippet… / Save to snippet** (`stores/snippetMenu.js`)
 * and the Share sheet's GitLab group to bind to. The client is `src/storage/gitlabSnippetBackend.js`
 * (through `stores/snippet.js`, which holds the token), the wording `src/core/snippetMessages.js`,
 * the link `src/core/gitlabLink.js`, and the snippet the project is saved as is the **document's**
 * `snippet` field (`src/core/snippetField.js`). The parts a gist publish has too — merging the
 * remote copy first, the staged extra files — are `stores/remoteShare.js`'s, not copies.
 *
 * ## Nothing is uploaded on its own
 *
 * Every call to GitLab is inside {@link publish}, {@link update} or {@link stop}, each the answer to
 * a tap. Ctrl/Cmd+S stays local (`TODO/io-021`'s rule for gists): the chip says how far behind the
 * snippet is instead.
 *
 * ## Private by default, and no link for a private snippet
 *
 * GitLab has no unlisted snippet (`docs/decisions/snippet-storage.md`): private is readable only by
 * its owner, public is listed for anyone to browse. A save is private unless `public` is exactly
 * `true`, and only a public one has a `#/snippet/<id>` link. The link's id is the field's, which is
 * the validated id from GitLab's answer (`snippetIdOf`), never a URL from it.
 *
 * ## Save to snippet merges first, and never writes over another device's save
 *
 * GitLab has no revision list and `PUT` no precondition. So: read the snippet with the token; when
 * its `updated_at` is not the one this project last wrote (another device, an edit on gitlab.com),
 * merge its project in first, exactly as **Update gist** does (`TODO/io-019`). Then write with that
 * read as the base: `updateSnippet` re-reads and writes **nothing** when it moved again, answering
 * `{ stale: true, current }`, which is merged and written again, at most three writes in one tap
 * (`changed-again` after that). The window left — a save landing between the client's re-read and
 * its `PUT` — is the decision record's.
 *
 * ## The field is a claim until this browser has proof (`TODO/io-056`)
 *
 * As for gists (`gistPublish.js`): before every save and delete the snippet's project must be the
 * open one, and a snippet this browser has never written is asked about once.
 *
 * ## Left out, because GitLab cannot do them
 *
 * No README (the gist's README carries an **Open in WarpCad** link through a raw URL GitLab serves
 * without CORS), no unlisted visibility, no `parent` revision check (`TODO/io-038`), and no change of
 * visibility after the first save. Removing an extra file that is no longer staged is left out too:
 * nothing in a snippet tells WarpCad's files from a person's, so a file is never deleted.
 *
 * @module stores/snippetPublish
 */

import { computed, toRaw } from 'vue'

import { SHARE_FILE_LIMITS, checkGistStlLevel } from '../core/gistExtras.js'
import { gistFileName } from '../core/gistLink.js'
import { plainGistDescription } from '../core/gistMessages.js'
import { snippetLink, snippetPageUrl } from '../core/gitlabLink.js'
import { serializeProject } from '../core/project.js'
import { stripProjectExtension } from '../core/projectFile.js'
import { DEFAULT_SHARE_NAME } from '../core/shareLink.js'
import { snippetFailureOf, snippetMessage } from '../core/snippetMessages.js'
import { hasWrittenTarget, rememberWrittenTarget } from '../storage/writtenTargets.js'
import { hostWord } from '../storage/secretPlace.js'
import { useDocumentStore } from './document.js'
import { usePersistenceStore } from './persistence.js'
import { SNIPPET_PROVIDER, buildStagedExtras, mergeRemoteProject, planExtras, remoteProjectRefusal } from './remoteShare.js'
import { useSnippetStore } from './snippet.js'
import { useTargetConfirmStore } from './targetConfirm.js'

/** The transaction origin the snippet field is written under. */
export const SNIPPET_ORIGIN = 'snippet'

/** Writes one **Save to snippet** makes before it stops and asks for another tap. */
const MAX_WRITES = 3

/** @typedef {import('../core/snippetMessages.js').SnippetMessageKind} SnippetMessageKind */
/** @typedef {import('../core/snippetMessages.js').SnippetFailure} SnippetFailure */
/** @typedef {import('../core/snippetField.js').SnippetField} SnippetField */
/** @typedef {import('../storage/gitlabSnippetBackend.js').SnippetRead} SnippetRead */

/**
 * A successful save. `link` is the `#/snippet/<id>` short link for a public snippet and `null` for a
 * private one. `warning: 'project-changed'` — written, but another project was opened meanwhile, so
 * the field was not set on it. `extras` names the staged files written, `dropped` those left out.
 *
 * @typedef {{ ok: true, id: string, public: boolean, link: string | null, name: string,
 *   warning?: 'project-changed', extras?: string[], dropped?: string[], stlHidden?: string[] }} SnippetPublishOk
 */

/**
 * @param {SnippetMessageKind} kind
 * @param {import('../core/snippetMessages.js').SnippetMessageContext} context
 * @returns {SnippetFailure}
 */
function fail(kind, context) {
  return { ok: false, kind, message: snippetMessage(kind, context, hostWord()) }
}

/** The snippet's title: the project's name as one plain line. @param {string} name */
const titleOf = (name) => plainGistDescription(name) || DEFAULT_SHARE_NAME

/**
 * The File menu's and the Share sheet's GitLab snippet actions, as state and three actions.
 *
 * @param {{ now?: () => number }} [options] `now` — the clock the save chip reads.
 */
export function createSnippetPublisher(options = {}) {
  const now = options.now ?? (() => Date.now())
  const documentStore = useDocumentStore()
  const persistence = usePersistenceStore()
  const snippet = useSnippetStore()
  const targetConfirm = useTargetConfirmStore()

  /** The document's snippet field; follows every change. */
  const snippetField = computed(() => {
    void documentStore.version
    return toRaw(documentStore.raw).snippet()
  })
  /** Saved **from this account**: the field's owner is the connected account (both may be unknown). */
  const published = computed(() => snippetField.value !== null && snippet.connected && snippetField.value.owner === snippet.username)
  const busy = computed(() => snippet.publishState !== 'idle')
  const hasBodies = computed(() => documentStore.bodies.length > 0)
  /** **Save as snippet** can run. */
  const canPublish = computed(() => snippet.connected && hasBodies.value && !published.value && !busy.value)
  /** **Save to snippet** can run. */
  const canUpdate = computed(() => published.value && hasBodies.value && !busy.value)
  /** The short link — public snippets only — or `null`. */
  const shortLink = computed(() => (snippetField.value?.public === true ? snippetLink(snippetField.value.id) : null))
  /** **Open on GitLab**: the snippet's page, or `null`. */
  const pageUrl = computed(() => (snippetField.value === null ? null : snippetPageUrl(snippetField.value.id)))

  /** @param {SnippetField | null} value */
  function setField(value) {
    toRaw(documentStore.raw).setSnippet(value, { origin: SNIPPET_ORIGIN })
    documentStore.refresh()
  }

  /**
   * Back to idle, with the outcome on the store.
   *
   * @template {SnippetPublishOk | SnippetFailure | { ok: true, alreadyGone: boolean }} T
   * @param {T} outcome
   * @param {{ publishedAt?: number | null }} [extra]
   * @returns {T}
   */
  function done(outcome, extra = {}) {
    snippet.setPublishState('idle')
    // The person's Cancel is not a failure: nothing to show.
    if (!outcome.ok && outcome.kind === 'cancelled') snippet.noteOutcome({ ok: true })
    else if (outcome.ok) {
      snippet.noteOutcome({
        ok: true,
        ...('warning' in outcome && outcome.warning !== undefined ? { warning: outcome.warning } : {}),
        ...(extra.publishedAt === undefined ? {} : { publishedAt: extra.publishedAt }),
      })
    } else {
      snippet.noteOutcome(/** @type {SnippetFailure} */ (outcome))
    }
    return outcome
  }

  /**
   * **Include STL files** (`TODO/FIND-io-048`) against GitLab's limits (`TODO/io-046`): at most ten
   * files, checked before building, and 50 MB in all, checked on what was built. Asked for explicitly
   * only — a snippet has no remembered choice. `null` when it fits.
   *
   * @param {{ extras?: readonly string[], includeStl?: boolean, stlQuality?: string }} choice
   * @param {string} fileName
   * @param {{ stl: { quality: string | null, built: { name: string, bytes: number }[] } } | null} built `null` before building.
   * @param {number} [otherBytes] The project file's size.
   * @returns {SnippetFailure | null}
   */
  function overLimits(choice, fileName, built, otherBytes = 0) {
    if (choice.includeStl !== true) return null
    const { staged, own } = planExtras(toRaw(documentStore.raw), choice, [fileName])
    const notes = staged.filter((extra) => extra.kind === 'note').length
    const quality = built?.stl.quality ?? 'draft'
    const check = checkGistStlLevel({
      sizes: built === null ? {} : { [quality]: { files: built.stl.built, failed: [] } },
      quality,
      limits: SHARE_FILE_LIMITS.snippet,
      otherFiles: 1 + notes,
      stlFiles: staged.length - notes + own.length,
      otherBytes,
    })
    return check.ok ? null : /** @type {SnippetFailure} */ ({ ok: false, kind: 'too-large', message: check.message })
  }

  /** @param {{ included: { name: string }[], dropped: string[], hidden: string[] }} built */
  const extrasOutcome = (built) => ({
    ...(built.included.length === 0 ? {} : { extras: built.included.map((file) => file.name) }),
    ...(built.dropped.length === 0 ? {} : { dropped: built.dropped }),
    ...(built.hidden.length === 0 ? {} : { stlHidden: built.hidden }),
  })

  /**
   * The check before a write or a delete (`TODO/io-056`): the snippet holds the open project, and
   * this browser has written it before, or the person says yes now.
   *
   * @param {SnippetField} current
   * @param {SnippetRead} remote
   * @param {'update' | 'stop'} action
   * @returns {Promise<SnippetFailure | null>} `null` to go on.
   */
  async function refusalBeforeWrite(current, remote, action) {
    const refused = remoteProjectRefusal(SNIPPET_PROVIDER, remote.text, toRaw(documentStore.raw), action)
    if (refused !== null) return /** @type {SnippetFailure} */ (refused)
    if (hasWrittenTarget('snippet', current.id)) return null
    const loadAt = documentStore.loadRevision
    const yes = await targetConfirm.ask({
      kind: 'snippet',
      action,
      title: plainGistDescription(remote.title) || plainGistDescription(remote.fileName),
      updatedAt: remote.updatedAt,
    })
    if (!yes) return { ok: false, kind: 'cancelled', message: '' }
    // Another project, or another account, while the question was up: not the one asked about.
    if (documentStore.loadRevision !== loadAt || snippetField.value?.id !== current.id || !published.value) return fail('not-published', action)
    return null
  }

  /**
   * **Save as snippet**: a new snippet with the project file and any staged extra files, private
   * unless `public` is exactly `true`.
   *
   * @param {{ public?: boolean, name?: string, extras?: readonly string[], includeStl?: boolean, stlQuality?: string }} [choice] `name` — the
   *   title and file name; without it the document's name, then the file name it was saved under.
   *   `extras` — the staged files to include, by name; without it all of them. `includeStl` /
   *   `stlQuality` — one STL per visible body at that level (`TODO/FIND-io-048`, `TODO/io-050`), within GitLab's limits.
   * @returns {Promise<SnippetPublishOk | SnippetFailure>}
   */
  async function publish(choice = {}) {
    if (busy.value) return fail('busy', 'publish')
    snippet.setPublishState('publishing')
    if (!hasBodies.value) return done(fail('no-bodies', 'publish'))
    const raw = toRaw(documentStore.raw)
    const loadAt = documentStore.loadRevision
    // Read at the tap: what is saved is the project as it was when the button was pressed.
    const text = serializeProject(raw)
    const name = choice.name ?? (raw.name() || persistence.projectName)
    const fileName = gistFileName(name)
    const isPublic = choice.public === true
    const publishedAt = now()
    const crowded = overLimits(choice, fileName, null)
    if (crowded !== null) return done(crowded)
    const built = await buildStagedExtras(raw, choice, [fileName])
    const oversized = overLimits(choice, fileName, built, text.length)
    if (oversized !== null) return done(oversized)

    await snippet.start()
    const client = snippet.authorized()
    if (client === null) return done(fail('not-connected', 'publish'))
    if (published.value) return done(fail('already-published', 'publish'))
    const owner = snippet.username

    /** @type {import('../storage/gitlabSnippetBackend.js').SnippetPublished} */
    let created
    try {
      created = await client.createSnippet({ files: { [fileName]: text, ...built.files }, title: titleOf(name), public: isPublic })
    } catch (error) {
      return done(snippetFailureOf(error, 'publish', hostWord()))
    }
    rememberWrittenTarget('snippet', created.id)
    const result = { ok: /** @type {const} */ (true), id: created.id, public: isPublic, link: isPublic ? snippetLink(created.id) : null, name, ...extrasOutcome(built) }
    if (documentStore.loadRevision !== loadAt) return done({ ...result, warning: /** @type {const} */ ('project-changed') }, { publishedAt })
    setField({ id: created.id, public: isPublic, updatedAt: created.updatedAt, owner })
    persistence.noteSnippetSaved(publishedAt)
    return done(result, { publishedAt })
  }

  /**
   * Merge a remote read into the open project and record its `updated_at` as merged, so it is not
   * merged twice (a conflicted row a person leaves would otherwise refuse every save after it).
   *
   * @param {SnippetField} current
   * @param {SnippetRead} read
   * @returns {Promise<SnippetFailure | null>} `null` when merged cleanly.
   */
  async function mergeRead(current, read) {
    const merged = await mergeRemoteProject(SNIPPET_PROVIDER, read.text, toRaw(documentStore.raw))
    if (!merged.ok) return /** @type {SnippetFailure} */ (merged)
    setField({ ...current, updatedAt: read.updatedAt })
    return merged.conflicted ? fail('merge-conflict', 'update') : null
  }

  /**
   * **Save to snippet**: the same snippet, the open project written over it — after merging in
   * anything another device saved to it (see the module note). A merge that is refused or leaves
   * conflicted rows writes nothing.
   *
   * @param {{ name?: string, extras?: readonly string[], includeStl?: boolean, stlQuality?: string }} [choice] `name` — the Share sheet's Name, a
   *   new title (and file name); without it (**File ▾ → Save to snippet**) the snippet keeps its title.
   *   `includeStl` / `stlQuality` as for {@link publish}.
   * @returns {Promise<SnippetPublishOk | SnippetFailure>}
   */
  async function update(choice = {}) {
    if (busy.value) return fail('busy', 'update')
    snippet.setPublishState('updating')
    await snippet.start()
    const start = snippetField.value
    if (start === null || !published.value) return done(fail('not-published', 'update'))
    const client = snippet.authorized()
    if (client === null) return done(fail('not-connected', 'update'))
    if (!hasBodies.value) return done(fail('no-bodies', 'update'))
    const id = start.id

    /** @type {SnippetRead} */
    let base
    try {
      base = await client.readSnippet({ id })
    } catch (error) {
      return done(snippetFailureOf(error, 'update', hostWord()))
    }
    /** The open project must still be the one saved as this snippet (an Open or New while reading). */
    const stillOurs = () => snippetField.value?.id === id && published.value
    if (!stillOurs()) return done(fail('not-published', 'update'))
    // Before the merge: Cancel leaves the open project as it was.
    const unproven = await refusalBeforeWrite(start, base, 'update')
    if (unproven !== null) return done(unproven)
    if (start.updatedAt === null || base.updatedAt !== start.updatedAt) {
      const refused = await mergeRead(start, base)
      if (refused !== null) return done(refused)
    }

    const raw = toRaw(documentStore.raw)
    const name = choice.name ?? (plainGistDescription(base.title) || raw.name() || persistence.projectName)
    // A snippet saved under another name keeps its file name unless the Share sheet renames it.
    const slugFile = gistFileName(name)
    const fileName = stripProjectExtension(base.fileName) === stripProjectExtension(slugFile) || choice.name === undefined ? base.fileName : slugFile

    for (let write = 1; ; write += 1) {
      const current = /** @type {SnippetField} */ (snippetField.value)
      const loadAt = documentStore.loadRevision
      // Read after any merge: what is written is the merged project.
      const text = serializeProject(raw)
      const publishedAt = now()
      const crowded = overLimits(choice, fileName, null)
      if (crowded !== null) return done(crowded)
      const built = await buildStagedExtras(raw, choice, [fileName])
      const oversized = overLimits(choice, fileName, built, text.length)
      if (oversized !== null) return done(oversized)
      /** @type {Record<string, string | null>} */
      const files = { [fileName]: text, ...built.files }
      // Renamed in the Share sheet: remove the old project file rather than leave two projects.
      if (base.fileName !== fileName && base.fileNames.includes(base.fileName)) files[base.fileName] = null

      /** @type {import('../storage/gitlabSnippetBackend.js').SnippetUpdate} */
      let written
      try {
        written = await client.updateSnippet({
          id,
          files,
          base: { updatedAt: base.updatedAt, text: base.text },
          ...(choice.name === undefined ? {} : { title: titleOf(name) }),
        })
      } catch (error) {
        return done(snippetFailureOf(error, 'update', hostWord()))
      }
      if (written.stale) {
        // Another device saved between the read and the write: nothing was written. Merge, retry.
        base = written.current
        if (!stillOurs()) return done(fail('not-published', 'update'))
        const refused = await mergeRead(current, base)
        if (refused !== null) return done(refused)
        if (write >= MAX_WRITES) return done(fail('changed-again', 'update'))
        continue
      }
      rememberWrittenTarget('snippet', id)
      const result = { ok: /** @type {const} */ (true), id, public: current.public, link: current.public ? snippetLink(id) : null, name, ...extrasOutcome(built) }
      if (documentStore.loadRevision !== loadAt) return done({ ...result, warning: /** @type {const} */ ('project-changed') }, { publishedAt })
      setField({ ...current, updatedAt: written.updatedAt })
      persistence.noteSnippetSaved(publishedAt)
      return done(result, { publishedAt })
    }
  }

  /**
   * **Delete snippet**: delete it on GitLab and clear the field. A snippet already gone (404) counts
   * as deleted; any other failure keeps the field, since the snippet may still exist. The snippet
   * is read first: one that holds another project, or none that reads, is not deleted (`TODO/io-056`).
   *
   * @returns {Promise<{ ok: true, alreadyGone: boolean } | SnippetFailure>}
   */
  async function stop() {
    if (busy.value) return fail('busy', 'stop')
    snippet.setPublishState('stopping')
    const loadAt = documentStore.loadRevision
    await snippet.start()
    const current = snippetField.value
    if (current === null || !published.value) return done(fail('not-published', 'stop'))
    const client = snippet.authorized()
    if (client === null) return done(fail('not-connected', 'stop'))
    let alreadyGone = false
    /** @type {SnippetRead | null} */
    let remote = null
    try {
      remote = await client.readSnippet({ id: current.id })
    } catch (error) {
      const failure = snippetFailureOf(error, 'stop', hostWord())
      if (failure.kind === 'not-found') alreadyGone = true
      // A snippet with no project file to compare is not known to be this project's.
      else return done(['empty', 'no-project-file', 'ambiguous'].includes(failure.kind) ? fail('unreadable', 'stop') : failure)
    }
    if (remote !== null) {
      if (snippetField.value?.id !== current.id || !published.value) return done(fail('not-published', 'stop'))
      const refused = await refusalBeforeWrite(current, remote, 'stop')
      if (refused !== null) return done(refused)
      try {
        await client.deleteSnippet({ id: current.id })
      } catch (error) {
        const failure = snippetFailureOf(error, 'stop', hostWord())
        if (failure.kind !== 'not-found') return done(failure)
        alreadyGone = true
      }
    }
    if (documentStore.loadRevision === loadAt) setField(null)
    return done({ ok: true, alreadyGone }, { publishedAt: null })
  }

  return { snippetField, published, busy, canPublish, canUpdate, shortLink, pageUrl, publish, update, stop }
}
