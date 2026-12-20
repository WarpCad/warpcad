// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Publish the open project as a GitHub gist, update it, stop sharing it (`TODO/io-017`, Stage 2).
 * Orchestration only, for the Share sheet's gist group to bind to: the client is
 * `src/storage/gistBackend.js` (through `stores/gist.js`, which holds the token), the README is
 * `src/core/gistReadme.js`, the links are `src/core/gistLink.js`, the wording
 * `src/core/gistMessages.js`, and the gist the project is published as is the **document's**
 * `gist` field (`src/core/gistField.js`).
 *
 * ## Nothing is uploaded on its own
 *
 * Every call to GitHub here is inside {@link publish}, {@link update} or {@link stop}, each the
 * answer to a button. Nothing watches the document, autosave or a load; creating the composable
 * reads nothing and sends nothing.
 *
 * ## Publish is two calls
 *
 * The README's **Open in WarpCad** link needs the gist id, which exists only once the gist does:
 * `createGist` with the project file and a placeholder README (no id, so no link), the field set,
 * then `updateGist` with the real README. If that second call fails the gist still exists and the
 * short link works; the result says `warning: 'readme'`, and the next update writes the README.
 * The README's file link is the **revision-free** raw URL (`gistRawFileUrl`), so it always
 * serves the latest publish.
 *
 * ## Update merges the gist first if it changed (`TODO/io-019`, Stage 3)
 *
 * Before patching, the gist is read (with the token since `TODO/io-038`, `authorized().readGist`)
 * and its revision compared with
 * the field's `lastRevision`. A different revision means someone else's write came in between
 * (another device, an edit on github.com): the gist's project is merged into the open one
 * through `persistence.mergeText` — the same `mergeIn` as **Merge file…**, so the same toast
 * (`Merged 2 steps from the gist`, **Undo merge**) or conflict banner — and only then is the
 * project serialised and patched, so the merged result is what the gist gets. The field's
 * `lastRevision` moves to the revision merged as soon as the merge lands, so it is never merged
 * twice. Nothing is written to the gist when the merge cannot run (History previewing, the
 * Assistant running), when the gist's file does not read or is a different project (both
 * checked before anything is touched), or when rows conflicted: the banner is up, the person
 * looks, and the next **Update gist** publishes what they kept. This replaces Stage 2's interim
 * refusal (`changed-remotely`, "open it first"; `docs/decisions/gist-storage.md`). A revision
 * this session wrote itself is not someone else's change (GitHub serves a read up to 60 s old),
 * so a stale read of our own write is never merged.
 *
 * The merge runs even with the Share sheet or the Save-to-gist dialog open — they are what the
 * person tapped, like Save merging a changed file with a menu open; it does not wait for the
 * quiet moment an unasked-for disk merge waits for.
 *
 * ## The field is a claim until this browser has proof (`TODO/io-056`)
 *
 * The `gist` field is file data, so a received file can name any gist of the person who opens it.
 * Before **every** Update and Stop the gist is read and its project must be the open one (the
 * project id, {@link remoteProjectRefusal}), and a gist this browser has never written is asked
 * about once, naming its own title and date (`stores/targetConfirm.js`).
 *
 * ## The project file is Download copy's bytes
 *
 * `serializeProject` of the live document, the one serializer **Download copy** and autosave use.
 * Its README is the project's brief (`TODO/io-023`): the name, the description, the body names,
 * the request and reply of each prompt (only with **Include prompts in the README**), and the
 * variables — never intent text or standing instructions (`gistReadme.js` has no field for them).
 *
 * ## The field is set through the command layer
 *
 * `setGist(value, { origin: 'gist' })` on the document — origin-tagged, not an undo step (it
 * records an external fact) — then the store's `refresh()` so autosave and the chip follow it. A
 * project replaced while a call was in flight (Open, New, a share copy) never gets the field.
 *
 * ## Two entry points, one implementation (`TODO/io-021`)
 *
 * The Share sheet's gist group and **File ▾ → Save as gist… / Save to gist**
 * (`stores/fileMenu.js`) both call these same three functions. A publish or update that sets the
 * field on the open project tells the persistence store (`noteGistSaved`), so the save chip reads
 * *Saved to gist · 14:05* and then how many changes the gist is behind; nothing saves to the gist
 * by itself.
 *
 * @module stores/gistPublish
 */

import { computed, toRaw } from 'vue'

import { GIST_STL_QUALITIES, SHARE_FILE_LIMITS, checkGistStlLevel } from '../core/gistExtras.js'
import { gistFileName, gistLink, gistPageUrl, gistRawFileUrl, gistReadmeCandidates } from '../core/gistLink.js'
import { gistFailureOf, gistMessage, plainGistDescription } from '../core/gistMessages.js'
import { gistBriefOf, missingPromptOf, publishReadiness } from '../core/gistReadiness.js'
import { gistReadme, promptBudget, promptBudgetNote } from '../core/gistReadme.js'
import { serializeProject } from '../core/project.js'
import { stripProjectExtension } from '../core/projectFile.js'
import { DEFAULT_SHARE_NAME } from '../core/shareLink.js'
import { hasWrittenTarget } from '../storage/writtenTargets.js'
import { hostWord } from '../storage/secretPlace.js'
import { useDocumentStore } from './document.js'
import { useGistStore } from './gist.js'
import { useGistStlChoiceStore } from './gistStlChoice.js'
import { usePersistenceStore } from './persistence.js'
import { GIST_PROVIDER, buildStagedExtras, measureStlLevels, mergeRemoteProject, planExtras, remoteProjectRefusal, stlGroupsOf } from './remoteShare.js'
import { useTargetConfirmStore } from './targetConfirm.js'

/** The transaction origin the gist field is written under. */
export const GIST_ORIGIN = 'gist'

/** What the merge strip calls the gist: `Merged 2 steps from the gist` (`TODO/io-019`). */
export const GIST_MERGE_SOURCE = GIST_PROVIDER.mergeSource

/**
 * The README's name for one publish (`TODO/io-043`): the first of `<stem>.md`, `<stem>-readme.md`,
 * `README.md` that no other file in the gist holds, compared without letter case (a clone on macOS
 * or Windows would not keep them apart). `taken` is the staged extras this publish writes and the
 * files in the gist that WarpCad did not generate. `null` when a person holds all three: no README
 * is written then, because the other choice is overwriting theirs.
 *
 * @param {string} projectFile The project file's name in the gist.
 * @param {Iterable<string>} taken
 * @returns {string | null}
 */
function chooseReadmeName(projectFile, taken) {
  const lower = new Set(Array.from(taken, (name) => name.toLowerCase()))
  return gistReadmeCandidates(projectFile).find((name) => !lower.has(name.toLowerCase())) ?? null
}

/** @typedef {import('../core/gistMessages.js').GistMessageKind} GistMessageKind */
/** @typedef {import('../core/gistMessages.js').GistFailure} GistFailure */
/** @typedef {import('../core/gistField.js').GistField} GistField */
/** @typedef {import('./gist.js').AuthorizedGistClient} AuthorizedClient */

/**
 * A successful publish or update. `warning`: `readme` — published, but the README patch failed;
 * `project-changed` — the gist was written, but the project was replaced meanwhile, so the field
 *
 * was not set on the new one. `name` is the gist's title as written (`TODO/io-021`'s toast names it).
 *
 * `extras` names the extra files written and `dropped` the staged ones left out (`TODO/io-040`).
 * With **Include STL files** (`TODO/FIND-io-048`), `stlFiles` names every STL written and
 * `stlQuality` the level they were built at, for the Share sheet's result row. `stlHidden`
 * (`TODO/io-050`) names the hidden bodies that got none.
 *
 * @typedef {{ ok: true, id: string, link: string, revision: string, name: string, warning?: 'readme' | 'project-changed', extras?: string[], dropped?: string[], stlFiles?: string[], stlQuality?: string, stlHidden?: string[] }} GistPublishOk
 */

/**
 * A publish's choices: the Share sheet's or the Save-as-gist dialog's. `includeStl` / `stlQuality`
 * (`TODO/FIND-io-048`): absent, the project's remembered choice (`stores/gistStlChoice.js`).
 *
 * @typedef {{ public?: boolean, name?: string, prompts?: boolean, promptChars?: number, extras?: readonly string[], includeStl?: boolean, stlQuality?: string, parts?: Readonly<Record<string, boolean>> }} GistPublishChoice
 */

/**
 * @param {GistMessageKind} kind
 * @param {import('../core/gistMessages.js').GistMessageContext} context
 * @returns {GistFailure}
 */
function fail(kind, context) {
  return { ok: false, kind, message: gistMessage(kind, context, hostWord()) }
}

/**
 * The Share sheet's gist group, as state and three actions.
 *
 * @param {{ now?: () => number, limits?: { gist: import('../core/gistExtras.js').ShareFileLimits } }} [options] `now` — the clock the
 *   README's "Last published" reads. `limits` — what a gist can carry (`TODO/FIND-io-048`); GitHub's by default.
 */
export function createGistPublisher(options = {}) {
  const now = options.now ?? (() => Date.now())
  const limits = options.limits?.gist ?? SHARE_FILE_LIMITS.gist
  const documentStore = useDocumentStore()
  const persistence = usePersistenceStore()
  const gist = useGistStore()
  const targetConfirm = useTargetConfirmStore()
  const stlChoice = useGistStlChoiceStore()

  /** The document's gist field; follows every change (the store's `version` moves on each). */
  const gistField = computed(() => {
    void documentStore.version
    return toRaw(documentStore.raw).gist()
  })
  /** Published **from this account**: the field's owner is the connected login. */
  const published = computed(() => gistField.value !== null && gist.connected && gistField.value.owner === gist.login)
  const busy = computed(() => gist.publishState !== 'idle')
  const hasBodies = computed(() => documentStore.bodies.length > 0)
  /** The stored prompts, for the Share sheet's **Include prompts in the README** note (`TODO/io-022`). */
  const promptCount = computed(() => {
    void documentStore.version
    return toRaw(documentStore.raw).prompts().length
  })
  /**
   * `TODO/FIND-ai-065`: what the README cannot say about how the project was made, for the Share
   * sheet's note: `'no-prompt'`, `'no-reply'` or `null`.
   */
  const promptsMissing = computed(() => {
    void documentStore.version
    return missingPromptOf(toRaw(documentStore.raw))
  })
  /**
   * The staged extra files (`TODO/io-040`) as the Share sheet's **Also include** list shows them:
   * name, kind and approximate size, from core's `publishReadiness` so the sheet and the agent's
   * `get_publish_readiness` agree. Empty with nothing staged.
   */
  const extraFiles = computed(() => {
    void documentStore.version
    const raw = toRaw(documentStore.raw)
    return raw.gistExtras().length === 0 ? [] : publishReadiness(raw).files
  })
  /** The name a publish starts from when nothing is typed: the document's, then the file's (`TODO/io-040`). */
  const suggestedName = computed(() => {
    void documentStore.version
    return toRaw(documentStore.raw).name() || persistence.projectName
  })
  /** **Publish to a gist** can run: connected, something to publish, not already published here. */
  const canPublish = computed(() => gist.connected && hasBodies.value && !published.value && !busy.value)
  /** **Update gist** can run. */
  const canUpdate = computed(() => published.value && hasBodies.value && !busy.value)
  /** The short link, `https://app.warpcad.com/#/gist/<id>`, or `null`. */
  const shortLink = computed(() => (gistField.value === null ? null : gistLink(gistField.value.id)))
  /** **Open on GitHub**: the gist's own page, or `null`. */
  const pageUrl = computed(() => (gistField.value === null ? null : gistPageUrl(gistField.value.id)))

  /** @param {GistField | null} value */
  function setField(value) {
    toRaw(documentStore.raw).setGist(value, { origin: GIST_ORIGIN })
    documentStore.refresh()
  }

  /**
   * What every README of this project carries besides its name and time (`TODO/io-023`): built by
   * core's {@link gistBriefOf}, the one the `get_publish_readiness` preview also uses, so the two
   * cannot drift (`TODO/io-040`).
   *
   * @param {{ prompts?: boolean, promptChars?: number }} choice `promptChars` (`TODO/io-041`): the README's
   *   request-and-reply limit, the Share sheet's field; clamped in core, the default when absent.
   * @param {readonly import('../core/gistReadme.js').GistReadmeFile[]} [files] The extra files this publish adds.
   */
  function briefOf(choice, files = []) {
    return gistBriefOf(toRaw(documentStore.raw), { prompts: choice.prompts, promptChars: choice.promptChars, files })
  }

  /**
   * What the README's limit would cut for the stored prompts (`TODO/io-041`), for the Share sheet's
   * note under **README text limit**. The same pass that writes the README, so the two agree.
   *
   * @param {number} [promptChars] The limit typed in the sheet.
   * @returns {import('../core/gistReadme.js').PromptBudgetReport & { note: string }}
   */
  function promptBudgetFor(promptChars) {
    void documentStore.version
    const report = promptBudget(gistBriefOf(toRaw(documentStore.raw), { prompts: true }).prompts ?? [], promptChars)
    return { ...report, note: promptBudgetNote(report) }
  }

  /**
   * The names of the staged extra files this publish will write: every staged one, or only those
   * the Share sheet left ticked (`choice.extras`). The README's name steps around these.
   *
   * @param {{ extras?: readonly string[] }} choice
   * @returns {string[]}
   */
  function wantedExtraNames(choice) {
    const wanted = choice.extras === undefined ? null : new Set(choice.extras)
    return toRaw(documentStore.raw)
      .gistExtras()
      .map((extra) => extra.name)
      .filter((name) => wanted === null || wanted.has(name))
  }

  /**
   * The staged extra files (`TODO/io-040`) as this publish writes them: each STL built from the
   * live timeline in the export worker (ASCII, since a gist's file content is text), each note as
   * Markdown. Built at the tap, never stored. `only` — the Share sheet's unticked ones are left
   * out for this publish alone (nothing is written back to the document).
   *
   * An STL whose staged bodies are all gone is left out and named in `dropped`; one that lost some
   * exports the rest. A file that will not build (an empty body, a failed worker) is `dropped` too:
   * the project and README still publish.
   *
   * @param {GistPublishChoice} choice `extras`: the names to include; absent = all staged. `includeStl` /
   *   `stlQuality`: **Include STL files** (`TODO/FIND-io-048`), the remembered choice when absent.
   * @param {string} projectFile The project file's name in the gist; no extra may take it.
   * @param {string | null} readmeName The README's name this publish; no extra may take it either.
   * @param {readonly string[]} [avoid] Files in the gist WarpCad did not write: a person's STL steps around them.
   * @returns {ReturnType<typeof buildStagedExtras>}
   */
  async function buildExtras(choice, projectFile, readmeName, avoid = []) {
    return buildStagedExtras(toRaw(documentStore.raw), withStl(choice), [readmeName, projectFile], avoid)
  }

  /**
   * The choice with **Include STL files** filled in (`TODO/FIND-io-048`): the call's own when it names
   * one, else the project's remembered choice — so **File ▾ → Save to gist**, which asks nothing,
   * honours it too.
   *
   * @param {GistPublishChoice} choice
   * @returns {GistPublishChoice}
   */
  function withStl(choice) {
    if (choice.includeStl !== undefined) return choice
    return { ...choice, includeStl: stlChoice.includeStl, stlQuality: stlChoice.stlQuality, parts: stlChoice.parts }
  }

  /**
   * Refused before anything is sent (`TODO/FIND-io-048`): more files than a gist holds, checked before
   * building. `null` when it fits.
   *
   * @param {GistPublishChoice} choice
   * @param {readonly (string | null)[]} reserved
   * @param {readonly string[]} avoid
   * @returns {GistFailure | null}
   */
  function tooManyFiles(choice, reserved, avoid) {
    const full = withStl(choice)
    if (full.includeStl !== true) return null
    const { staged, own } = planExtras(toRaw(documentStore.raw), full, reserved, avoid)
    const notes = staged.filter((extra) => extra.kind === 'note').length
    const check = checkGistStlLevel({ sizes: {}, quality: 'draft', limits, otherFiles: 2 + notes, stlFiles: staged.length - notes + own.length })
    return check.ok ? null : { ok: false, kind: 'too-large', message: check.message }
  }

  /**
   * The built STLs checked against the gist's limits (`TODO/FIND-io-048`) — the backstop for a publish
   * that asked nothing (**File ▾ → Save to gist**) or a size the estimate missed. Over the limit, the
   * coarser levels are measured so the refusal names one that fits. `null` when it fits.
   *
   * @param {GistPublishChoice} choice
   * @param {Awaited<ReturnType<typeof buildExtras>>} built
   * @param {readonly (string | null)[]} reserved
   * @param {readonly string[]} avoid
   * @returns {Promise<GistFailure | null>}
   */
  async function tooLarge(choice, built, reserved, avoid) {
    const quality = built.stl.quality
    if (quality === null) return null
    const input = { quality, limits, otherFiles: 0, stlFiles: 0 }
    const first = checkGistStlLevel({ ...input, sizes: { [quality]: { files: built.stl.built, failed: [] } } })
    if (first.ok) return null
    const raw = toRaw(documentStore.raw)
    const coarser = GIST_STL_QUALITIES.slice(0, Math.max(0, GIST_STL_QUALITIES.indexOf(quality)))
    const measured = await measureStlLevels(raw, stlGroupsOf(raw, withStl(choice), reserved, avoid), coarser)
    const check = checkGistStlLevel({ ...input, sizes: { ...measured, [quality]: { files: built.stl.built, failed: [] } } })
    return { ok: false, kind: 'too-large', message: check.ok ? first.message : check.message }
  }

  /**
   * What a result says about **Include STL files**: every STL written and the level
   * (`TODO/FIND-io-048`), and the hidden bodies that got none (`TODO/io-050`).
   *
   * @param {Awaited<ReturnType<typeof buildExtras>>} built
   * @returns {{ stlFiles?: string[], stlQuality?: string, stlHidden?: string[] }}
   */
  function stlOutcome(built) {
    if (built.stl.quality === null) return {}
    return {
      stlFiles: built.included.filter((file) => file.kind === 'stl').map((file) => file.name),
      stlQuality: built.stl.quality,
      ...(built.hidden.length === 0 ? {} : { stlHidden: built.hidden }),
    }
  }

  /** The gist's description: the project's name as one plain line. @param {string} name */
  const descriptionOf = (name) => plainGistDescription(name) || DEFAULT_SHARE_NAME

  /**
   * Back to idle, with the outcome on the store for the sheet.
   *
   * @template {GistPublishOk | GistFailure | { ok: true, alreadyGone: boolean }} T
   * @param {T} outcome
   * @param {{ publishedAt?: number | null }} [extra]
   * @returns {T}
   */
  function done(outcome, extra = {}) {
    gist.setPublishState('idle')
    // The person's Cancel is not a failure: nothing to show.
    if (!outcome.ok && outcome.kind === 'cancelled') gist.noteOutcome({ ok: true })
    else if (outcome.ok) {
      gist.noteOutcome({
        ok: true,
        ...('warning' in outcome && outcome.warning !== undefined ? { warning: outcome.warning } : {}),
        ...(extra.publishedAt === undefined ? {} : { publishedAt: extra.publishedAt }),
      })
    } else {
      gist.noteOutcome(/** @type {GistFailure} */ (outcome))
    }
    return outcome
  }

  /**
   * The check before a write or a delete (`TODO/io-056`): the gist holds the open project, and
   * this browser has written it before, or the person says yes now.
   *
   * @param {GistField} current
   * @param {import('../storage/gistBackend.js').GistRead} remote
   * @param {'update' | 'stop'} action
   * @returns {Promise<GistFailure | null>} `null` to go on.
   */
  async function refusalBeforeWrite(current, remote, action) {
    const refused = remoteProjectRefusal(GIST_PROVIDER, remote.text, toRaw(documentStore.raw), action)
    if (refused !== null) return /** @type {GistFailure} */ (refused)
    if (hasWrittenTarget('gist', current.id)) return null
    const loadAt = documentStore.loadRevision
    const yes = await targetConfirm.ask({
      kind: 'gist',
      action,
      title: plainGistDescription(remote.description) || plainGistDescription(remote.fileName),
      updatedAt: remote.updatedAt,
    })
    if (!yes) return { ok: false, kind: 'cancelled', message: '' }
    // Another project, or another account, while the question was up: not the one asked about.
    if (documentStore.loadRevision !== loadAt || gistField.value?.id !== current.id || !published.value) return fail('not-published', action)
    return null
  }

  /**
   * **Publish to a gist**: a new gist with the project file and its README, secret unless
   * `public` is exactly `true`.
   *
   * @param {GistPublishChoice} [choice] `promptChars` — the README's request-and-reply limit (`TODO/io-041`). `name` — the Share sheet's
   *   Name, the gist's title; without it the document's name (an agent's `set_project_name`), then the
   *   file name the project was saved under (`TODO/io-040`). `extras` — the staged extra files to
   *   include, by name; without it all of them. `prompts: false` leaves the
   *   prompts and their replies out of the README (the file keeps them); anything else lists them.
   *   The description and the variables are always in it (`TODO/io-023`).
   * @returns {Promise<GistPublishOk | GistFailure>}
   */
  async function publish(choice = {}) {
    if (busy.value) return fail('busy', 'publish')
    // Busy and the project read at the tap, synchronously: a double tap is refused, and what is
    // published is the project as it was when the button was pressed.
    gist.setPublishState('publishing')
    if (!hasBodies.value) return done(fail('no-bodies', 'publish'))
    const loadAt = documentStore.loadRevision
    const text = serializeProject(toRaw(documentStore.raw))
    const name = choice.name ?? (toRaw(documentStore.raw).name() || persistence.projectName)
    const fileName = gistFileName(name)
    const publishedAt = now()
    // A new gist holds only what this publish writes, so only the staged extras can take a name.
    const readmeName = chooseReadmeName(fileName, wantedExtraNames(choice))
    const crowded = tooManyFiles(choice, [readmeName, fileName], [])
    if (crowded !== null) return done(crowded)
    const built = await buildExtras(choice, fileName, readmeName)
    const oversized = await tooLarge(choice, built, [readmeName, fileName], [])
    if (oversized !== null) return done(oversized)
    const readme = { name, ...briefOf(choice, built.included), noStl: built.omitted, publishedAt }
    const isPublic = choice.public === true
    // Only what there is to say: a publish with nothing staged answers exactly as it always did.
    const outcome = {
      ...(built.included.length === 0 ? {} : { extras: built.included.map((file) => file.name) }),
      ...(built.dropped.length === 0 ? {} : { dropped: built.dropped }),
      ...stlOutcome(built),
    }

    await gist.start()
    const client = gist.authorized()
    if (client === null) return done(fail('not-connected', 'publish'))
    if (published.value) return done(fail('already-published', 'publish'))
    const owner = gist.login

    /** @type {import('../storage/gistBackend.js').GistPublished} */
    let created
    try {
      created = await client.createGist({
        files: { [fileName]: text, ...built.files, ...(readmeName === null ? {} : { [readmeName]: gistReadme({ ...readme, id: null }) }) },
        description: descriptionOf(name),
        public: isPublic,
      })
    } catch (error) {
      return done(gistFailureOf(error, 'publish', hostWord()))
    }
    gist.rememberRevision(created.id, created.revision)
    const link = gistLink(created.id)
    if (documentStore.loadRevision !== loadAt) {
      return done({ ok: true, id: created.id, link, revision: created.revision, name, warning: 'project-changed', ...outcome }, { publishedAt })
    }
    /** @type {GistField} */
    const field = { id: created.id, public: isPublic, lastRevision: created.revision, owner }
    setField(field)

    // The second call: the README with the link, now that there is an id.
    try {
      const rawUrl = gistRawFileUrl(owner, created.id, fileName)
      const patched =
        readmeName === null
          ? created
          : await client.updateGist({
              id: created.id,
              files: { [readmeName]: gistReadme({ ...readme, id: created.id, rawUrl, fileName }) },
            })
      gist.rememberRevision(created.id, patched.revision)
      if (documentStore.loadRevision !== loadAt) {
        return done({ ok: true, id: created.id, link, revision: patched.revision, name, warning: 'project-changed', ...outcome }, { publishedAt })
      }
      setField({ ...field, lastRevision: patched.revision })
      persistence.noteGistSaved(publishedAt)
      return done({ ok: true, id: created.id, link, revision: patched.revision, name, ...outcome }, { publishedAt })
    } catch {
      if (documentStore.loadRevision === loadAt) persistence.noteGistSaved(publishedAt)
      return done({ ok: true, id: created.id, link, revision: created.revision, name, warning: 'readme', ...outcome }, { publishedAt })
    }
  }

  /**
   * Merge the gist's project file into the open project (`TODO/io-019`): the same `mergeIn` as
   * **Merge file…** (`persistence.mergeText`, announced, with its toast or conflict banner and
   * **Undo merge**). Checked first, changing nothing when refused: a moment a merge cannot land
   * (History previewing, the Assistant running), a file that does not read, a different project.
   *
   * @param {string} text The gist's project file.
   * @returns {Promise<GistFailure | { ok: true, conflicted: boolean }>}
   */
  async function mergeRemote(text) {
    return /** @type {Promise<GistFailure | { ok: true, conflicted: boolean }>} */ (mergeRemoteProject(GIST_PROVIDER, text, toRaw(documentStore.raw)))
  }

  /**
   * Merge the revisions a write of this session replaced before they were merged
   * (`gist.noteMissed`, `TODO/io-038`): each read **by its sha** — a fixed state no cache serves
   * stale — and merged as {@link mergeRemote} merges the head. Each merged one is forgotten and
   * added to `held`. Stops at the first that cannot be read or merged (it stays remembered, so the
   * next **Update gist** tries again), or that conflicts.
   *
   * @param {AuthorizedClient} client
   * @param {string} id
   * @param {Set<string>} held The revisions whose content the project now holds; added to.
   * @returns {Promise<GistFailure | null>} `null` when nothing is left to merge.
   */
  async function mergeMissed(client, id, held) {
    for (const revision of gist.missedRevisions(id)) {
      /** @type {import('../storage/gistBackend.js').GistRead} */
      let read
      try {
        read = await client.readGist({ id, revision })
      } catch (error) {
        return gistFailureOf(error, 'update', hostWord())
      }
      if (gistField.value?.id !== id || !published.value) return fail('not-published', 'update')
      const merged = await mergeRemote(read.text)
      if (!merged.ok) return merged
      gist.settleMissed(id, revision)
      held.add(revision)
      if (merged.conflicted) return fail('merge-conflict', 'update')
    }
    return null
  }

  /**
   * **Update gist**: the same gist, a new revision. When the gist is not at the revision this
   * project last published (another device, an edit on github.com), its project is merged in
   * first and the merged project is what is written; a merge that is refused, or that leaves
   * conflicted rows for the person to look at, writes nothing (`TODO/io-019`).
   *
   * **A stale read never silently drops a revision** (`TODO/io-038`). The read is the owner's,
   * with the token, which GitHub does not serve from its 60 s public cache. In case it is stale
   * anyway, the write's answer says which revision it landed on (`parent`): when that is a
   * revision this project never held, another device wrote it after the read, and this write
   * replaced it. It is remembered, read by its sha, merged, and the merged project written once
   * more. If that cannot finish in this tap, the next **Update gist** merges it first.
   *
   * @param {GistPublishChoice} [choice] `promptChars` (`TODO/io-041`). `name` — the Share sheet's Name (see
   *   {@link publish}); without it (**File ▾ → Save to gist**, `TODO/io-021`) the gist keeps its own
   *   title, and only a gist with none takes the document's name, then the project's file name. `prompts` and
   *   `extras` as for {@link publish}. A staged extra no longer staged is removed from the gist.
   * @returns {Promise<GistPublishOk | GistFailure>}
   */
  async function update(choice = {}) {
    if (busy.value) return fail('busy', 'update')
    gist.setPublishState('updating')
    await gist.start()
    const current = gistField.value
    if (current === null || !published.value) return done(fail('not-published', 'update'))
    const client = gist.authorized()
    if (client === null) return done(fail('not-connected', 'update'))
    if (!hasBodies.value) return done(fail('no-bodies', 'update'))

    /** @type {import('../storage/gistBackend.js').GistRead} */
    let remote
    try {
      remote = await client.readGist({ id: current.id })
    } catch (error) {
      return done(gistFailureOf(error, 'update', hostWord()))
    }
    // The project open now must still be the one published as this gist (an Open or New while
    // the read was out): never merge a gist into, or publish over it, another project.
    if (gistField.value?.id !== current.id || !published.value) return done(fail('not-published', 'update'))
    // Before the merge: Cancel leaves the open project as it was.
    const refused = await refusalBeforeWrite(current, remote, 'update')
    if (refused !== null) return done(refused)
    /** The revisions whose content the project holds: a write landing on any other dropped one. */
    const held = new Set([current.lastRevision])
    if (remote.revision !== null) held.add(remote.revision)
    if (remote.revision !== current.lastRevision && !gist.wroteRevision(current.id, remote.revision)) {
      const merged = await mergeRemote(remote.text)
      if (!merged.ok) return done(merged)
      // The gist's revision is now in this project, whatever happens to the write below: the
      // next Update does not merge it again (a conflicted row a person leaves broken would
      // otherwise refuse every Update after it). A read without a revision leaves it as it was.
      if (remote.revision !== null) setField({ ...current, lastRevision: remote.revision })
      if (merged.conflicted) return done(fail('merge-conflict', 'update'))
    }

    const name =
      choice.name ?? (plainGistDescription(remote.description) || toRaw(documentStore.raw).name() || persistence.projectName)
    // A gist published before `TODO/io-035` holds `<slug>.ndjson`: an Update under the same name
    // keeps that file (and its raw URL) rather than renaming it to `.warpcad`.
    const slugFile = gistFileName(name)
    const fileName = stripProjectExtension(remote.fileName) === stripProjectExtension(slugFile) ? remote.fileName : slugFile
    /** The extra files the last publish wrote, from its README's Files line (`gistBackend.readGist`). */
    const previousExtras = new Set(remote.extraFiles ?? [])
    // The README is named after the project file (`TODO/io-043`), stepping around the staged notes
    // and around any file in the gist WarpCad did not generate: never overwrite a person's file.
    // Exact names: GitHub keeps them case-sensitively, so `README.md` (ours) and `readme.md` differ.
    const foreign = (remote.fileNames ?? []).filter((name) => name !== remote.readmeFile && !previousExtras.has(name))
    const readmeName = chooseReadmeName(fileName, [...wantedExtraNames(choice), ...foreign])
    const crowded = tooManyFiles(choice, [readmeName, fileName], foreign)
    if (crowded !== null) return done(crowded)
    /** The README the last publish wrote under another name, to remove on the first write only. */
    let oldReadme = remote.readmeFile ?? null
    /** The project file the gist holds now; after a first write, `fileName`. */
    let existingFile = remote.fileName
    const link = gistLink(current.id)

    // At most two writes: the second only after merging a revision the first one replaced.
    for (let attempt = 0; ; attempt += 1) {
      const caughtUp = await mergeMissed(client, current.id, held)
      if (caughtUp !== null) return done(caughtUp)

      const loadAt = documentStore.loadRevision
      // Read after the merge: what is published is the merged project.
      const text = serializeProject(toRaw(documentStore.raw))
      const publishedAt = now()
      // A person's STL never takes the name of a file in the gist WarpCad did not write.
      const built = await buildExtras(choice, fileName, readmeName, foreign)
      const oversized = await tooLarge(choice, built, [readmeName, fileName], foreign)
      if (oversized !== null) return done(oversized)
      /** With **Include STL files**, the files written and any body left out, for the result row. */
      const stlNote = { ...stlOutcome(built), ...(built.stl.quality !== null && built.dropped.length > 0 ? { dropped: built.dropped } : {}) }
      /** @type {Record<string, string | null>} */
      const files = {
        [fileName]: text,
        ...built.files,
        ...(readmeName === null
          ? {}
          : {
              [readmeName]: gistReadme({
                name,
                ...briefOf(choice, built.included),
                noStl: built.omitted,
                publishedAt,
                id: current.id,
                rawUrl: gistRawFileUrl(current.owner, current.id, fileName),
                fileName,
              }),
            }),
      }
      // A renamed project: remove the old file rather than leave two projects in the gist.
      if (existingFile !== fileName && existingFile !== readmeName) files[existingFile] = null
      // The generated README the last publish wrote under another name (an older `README.md`, or the
      // project's former name). Only on the first write: a second would delete a file already gone.
      // A README that is not ours (`readmeFile` is null) is never listed here.
      if (oldReadme !== null && oldReadme !== readmeName && !(oldReadme in files)) files[oldReadme] = null
      // An extra the last publish wrote that is no longer staged (or was unticked): remove it, the
      // way a renamed project file is removed, so the gist is exactly what was published.
      for (const old of previousExtras) {
        if (old === fileName || old === readmeName || old === existingFile || old in files) continue
        files[old] = null
      }

      /** @type {import('../storage/gistBackend.js').GistPublished} */
      let updated
      try {
        updated = await client.updateGist({ id: current.id, files, description: descriptionOf(name) })
      } catch (error) {
        return done(gistFailureOf(error, 'update', hostWord()))
      }
      gist.rememberRevision(current.id, updated.revision)
      existingFile = fileName
      oldReadme = null
      if (documentStore.loadRevision !== loadAt) {
        return done({ ok: true, id: current.id, link, revision: updated.revision, name, warning: 'project-changed', ...stlNote }, { publishedAt })
      }
      setField({ ...current, lastRevision: updated.revision })
      const parent = updated.parent ?? null
      if (parent === null || held.has(parent) || gist.wroteRevision(current.id, parent)) {
        persistence.noteGistSaved(publishedAt)
        return done({ ok: true, id: current.id, link, revision: updated.revision, name, ...stlNote }, { publishedAt })
      }
      // Another device's revision, written after the read, that this write replaced.
      gist.noteMissed(current.id, parent)
      if (attempt >= 1) return done(fail('missed-revision', 'update'))
    }
  }

  /**
   * **Stop sharing**: delete the gist and clear the field. A gist already gone (404) counts as
   * stopped; any other failure keeps the field, since the gist may still exist. The gist is read
   * first: one that holds another project, or none that reads, is not deleted (`TODO/io-056`).
   *
   * @returns {Promise<{ ok: true, alreadyGone: boolean } | GistFailure>}
   */
  async function stop() {
    if (busy.value) return fail('busy', 'stop')
    gist.setPublishState('stopping')
    const loadAt = documentStore.loadRevision
    await gist.start()
    const current = gistField.value
    if (current === null || !published.value) return done(fail('not-published', 'stop'))
    const client = gist.authorized()
    if (client === null) return done(fail('not-connected', 'stop'))

    let alreadyGone = false
    /** @type {import('../storage/gistBackend.js').GistRead | null} */
    let remote = null
    try {
      remote = await client.readGist({ id: current.id })
    } catch (error) {
      const failure = gistFailureOf(error, 'stop', hostWord())
      if (failure.kind === 'not-found') alreadyGone = true
      // A gist with no project file to compare is not known to be this project's.
      else return done(['empty', 'no-project-file', 'ambiguous'].includes(failure.kind) ? fail('unreadable', 'stop') : failure)
    }
    if (remote !== null) {
      if (gistField.value?.id !== current.id || !published.value) return done(fail('not-published', 'stop'))
      const refused = await refusalBeforeWrite(current, remote, 'stop')
      if (refused !== null) return done(refused)
      try {
        await client.deleteGist({ id: current.id })
      } catch (error) {
        const failure = gistFailureOf(error, 'stop', hostWord())
        if (failure.kind !== 'not-found') return done(failure)
        alreadyGone = true
      }
    }
    if (documentStore.loadRevision === loadAt) setField(null)
    return done({ ok: true, alreadyGone }, { publishedAt: null })
  }

  /**
   * The short link for **Copy gist link**, or `null` when the project is not published.
   *
   * @returns {string | null}
   */
  function link() {
    return shortLink.value
  }

  return { gistField, published, busy, canPublish, canUpdate, promptCount, promptsMissing, promptBudgetFor, extraFiles, suggestedName, shortLink, pageUrl, publish, update, stop, link }
}
