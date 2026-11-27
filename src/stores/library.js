// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Library's user-part state and flows (`TODO/ui-055`) — **UI state only**. The rules are
 * `core/userPartTools.js`'s and the part format is `core/userPart.js`'s; the persistence is
 * `storage/userLibrary.js`'s. This store decides what the Save sheet opens with, what the
 * sheet and the row menu say, and what each action does and in what order, and it is the one
 * place that loads the local library at app start.
 *
 * ## Interaction model (from the TODO)
 *
 * - **Precondition**: exactly one body selected ({@link saveGate}). A multi-selection is first
 *   combined with *Combine into group*, which the disabled reason says.
 * - **Trigger**: *Save to library…* opens the sheet ({@link openSave}); a row's ⋯ menu opens
 *   Rename, Duplicate, Export part file and Delete; **File → Import part file…** reads a part file
 *   into My parts ({@link importText}, `TODO/ui-107`). A model file (STL, 3MF) is **not** imported
 *   here any more: File → Import model… brings it into the open project (`stores/modelImport.js`),
 *   and Save to library… is how it then gets a row.
 * - **Feedback**: the new row at the top of My parts with its thumbnail, a "Saved <name>" toast,
 *   an "in this project" dot on a used part, and — on Delete with placed instances — the choice
 *   to keep a copy in the project.
 * - **Delete never deletes placed geometry.** A placed part's definition lives in the *project*
 *   (core-037's project layer, adopted when it was placed), so removing it from the local
 *   library cannot change what a project builds; the row then shows from the project's copy
 *   until the project is closed.
 *
 * Geometry never lives here: the captured definition is plain JSON handed straight to the
 * backend; the only kernel value touched is read once for the thumbnail.
 *
 * @module stores/library
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { userLibrarySection } from '../core/library.js'
import { definePartFromSelection } from '../core/library.js'
import {
  USER_PART_PREFIX as USER_PREFIX,
  effectiveUserPart,
  isMeshPart,
  libraryUserParts,
  lineageUserPartOps,
  nestedOpsOf,
  partsToCarry,
  requiredUserParts,
  slugify,
} from '../core/userPart.js'
import {
  copyNameFor,
  duplicatePart,
  lineageNameProblem,
  partNameProblem,
  renamePart,
  holdsRepeat,
  placedProjectMesh,
  saveToLibraryGate,
  projectOnlyBecause,
  projectOnlyRemedy,
  projectUsage,
  usageOf,
} from '../core/userPartTools.js'
import { evaluateOp } from '../core/kernel/index.js'
import { MAX_PART_FILE_CHARS, parsePartFile, partFileName, serializePartFile } from '../core/userPartFile.js'
import { formatCount } from '../io/meshAsset.js'
import { UNIT_SCALES, meshPartInfo, meshPartSizeMm, withUnits } from '../io/meshPart.js'
import { renderPartThumbnail } from '../render/partThumbnail.js'
import { saveBytes } from '../storage/download.js'
import { isNativeShell, probeShell } from '../native/shell.js'
import { createNativeLibraryMirror } from '../storage/nativeMirror.js'
import { createUserLibrary, loadUserLibrary } from '../storage/userLibrary.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useTimelineStore } from './timeline.js'
import { useToastsStore } from './toasts.js'

/** The face budget of an imported model's thumbnail (the default is 40,000). */
const MESH_THUMBNAIL_FACES = 12_000

/**
 * What the line says after a model import (`stores/modelImport.js`, `TODO/ui-107`). An STL, or a 3MF of one part: the file, its triangles and
 * size. A 3MF of several parts (`TODO/io-024`) also says how many, and how many exact duplicates
 * and non-model objects were skipped, only when there were any.
 *
 * @param {string} fileName
 * @param {import('../io/meshJob.js').MeshImportSuccess | import('../io/meshJob.js').MeshAssemblySuccess} result
 * @param {string} sizeText
 * @returns {string}
 */
export function importedToast(fileName, result, sizeText) {
  const triangles = `${formatCount(result.triangleCount)} triangles`
  if (result.kind !== 'assembly' || result.parts.length === 1) {
    const skipped = result.kind === 'assembly' ? skippedSentences(result) : ''
    return `Imported ${fileName} — ${triangles}${sizeText ? `, ${sizeText}` : ''}${skipped ? `.${skipped}` : ''}`
  }
  return `Imported ${fileName}, ${formatCount(result.parts.length)} parts, ${triangles}${sizeText ? `, ${sizeText}` : ''}.${skippedSentences(result)}`
}

/** @param {import('../io/meshJob.js').MeshAssemblySuccess} result */
function skippedSentences(result) {
  let text = ''
  if (result.duplicates > 0) text += ` ${formatCount(result.duplicates)} exact duplicate${result.duplicates === 1 ? '' : 's'} skipped.`
  if (result.skippedObjects > 0) {
    text += ` ${formatCount(result.skippedObjects)} support or other non-model object${result.skippedObjects === 1 ? '' : 's'} skipped.`
  }
  return text
}


/** @typedef {import('../core/userPart.js').UserPartDefinition} UserPartDefinition */
/** @typedef {import('../core/library.js').LibraryRow} LibraryRow */
/**
 * @typedef {object} MeshRowInfo What an imported model's row shows (`TODO/io-009`).
 * @property {number} triangleCount
 * @property {keyof typeof UNIT_SCALES | null} units
 * @property {boolean} unitsConfirmed
 * @property {boolean} unitsStated The file stated its units (3MF), so the row offers no Units
 *   control and no "Units assumed" badge (`TODO/io-024`).
 * @property {number} partCount Placed meshes: the row's **N parts** tag when more than one.
 * @property {[number, number, number] | null} sizeMm Bounding box in mm at the current units;
 *   `null` if the stored mesh no longer decodes.
 * @property {string} sizeText `"42 × 18 × 6 mm"`, or `''`.
 */
/**
 * @typedef {object} BrokenRow A stored My parts entry that cannot be loaded (`TODO/ui-095`).
 * @property {string} op The storage key, what Delete removes.
 * @property {string} label The part's name (short, plain text).
 * @property {string} reason Why, e.g. "it uses esp8266-feather, which is no longer in My parts".
 * @property {true} broken
 * @property {boolean} inLibrary Always true here: it is stored, so Delete is enabled.
 */
/**
 * @typedef {LibraryRow & {
 *   inLibrary: boolean, storedBroken: boolean, usage: number, nestedIn: string[], projectOnlyNote: string, thumbnail: string | null, mesh: MeshRowInfo | null
 * }} UserPartRow
 */

/**
 * "42 × 18 × 6 mm" — enough digits to tell 0.04 from 0.4, not more.
 *
 * @param {readonly number[]} size Millimetres.
 * @returns {string}
 */
export function formatSizeMm(size) {
  const one = (/** @type {number} */ value) => {
    const abs = Math.abs(value)
    const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3
    return String(Number(value.toFixed(digits)))
  }
  return `${size.map(one).join(' × ')} mm`
}

/**
 * @typedef {object} LibraryBoundaries
 * @property {(text: string, name: string) => void} [download] Hands a file to the browser.
 * @property {(geometry: unknown, options?: { maxFaces?: number }) => string | null} [thumbnailer]
 *   Draws a part's thumbnail.
 */

export const useLibraryStore = defineStore('library', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const timeline = useTimelineStore()

  /** @type {import('../storage/userLibrary.js').UserLibrary | null} */
  let backend = null
  /** @type {Required<LibraryBoundaries>} */
  let boundaries = {
    download: (text, name) => {
      // A browser download, or in the native app a file in Documents/Exports (`TODO/io-014`).
      void saveBytes(text, name, 'application/json')
    },
    thumbnailer: (geometry, options) => renderPartThumbnail(geometry, options),
  }

  /** `assetId|unitScale` → size in mm, so a row decodes its mesh once, not on every re-render. */
  const sizeCache = new Map()

  /**
   * Bumped whenever the local library changes, so every computed over the registry's
   * (non-reactive) user-part layers re-reads them. The project layer moves with the document,
   * whose `version` the rows depend on too.
   */
  const revision = ref(0)
  /** op → PNG data URL, for the parts that have one. */
  const thumbnails = shallowRef(/** @type {Record<string, string>} */ ({}))
  /** op → when it was last saved to the local library; the newest is listed first. */
  const savedAt = shallowRef(/** @type {Record<string, number>} */ ({}))
  /** The op most recently saved, imported or duplicated, so the panel can bring its row into view. */
  const revealOp = ref(/** @type {string | null} */ (null))
  /** The stored entries that did not load (`TODO/ui-095`): op (the storage key), name, reason. */
  const brokenParts = shallowRef(/** @type {import('../storage/userLibrary.js').BrokenPart[]} */ ([]))
  /** The parts that did load, for "which saved part nests this one". Plain data, never reactive deep. */
  const savedParts = shallowRef(/** @type {UserPartDefinition[]} */ ([]))
  /** Storage problems that name no part (unreadable storage): shown in the banner, nothing to delete. */
  const unnamedProblems = shallowRef(/** @type {string[]} */ ([]))
  /**
   * Why the local library could not be read, or `''`: one `<part>: <reason>` per entry that did
   * not load, the part's name rather than only the missing child's op.
   */
  const loadProblem = computed(() => {
    const lines = [...brokenParts.value.map((part) => `${part.name}: ${part.reason}`), ...unnamedProblems.value]
    if (lines.length === 0) return ''
    if (unnamedProblems.value.length > 0) return lines.join('; ')
    return `${lines.join('; ')}. Delete ${lines.length === 1 ? 'it' : 'each'} from its ⋯ menu below.`
  })
  const loaded = ref(false)
  /** Whether the My parts section is open in the panel. */
  const expanded = ref(false)
  /** The collapsible catalogue sections that are open (`TODO/ui-057`: Gears), by id. */
  const openSections = ref(/** @type {string[]} */ ([]))
  /** @param {string} id */
  function toggleSection(id) {
    openSections.value = openSections.value.includes(id)
      ? openSections.value.filter((open) => open !== id)
      : [...openSections.value, id]
  }
  /** The last toast this store raised (its words and a count); the pill itself lives in `stores/toasts.js`. */
  const toast = ref({ text: '', id: 0 })
  const toasts = useToastsStore()

  function backendOf() {
    // `TODO/io-015`: inside a native shell My parts is also kept in the app's own folder.
    if (backend === null) backend = createUserLibrary(isNativeShell(probeShell()) ? { mirror: createNativeLibraryMirror() } : {})
    return backend
  }

  /**
   * Replace the storage and the browser-facing boundaries. Tests, and nothing else.
   *
   * @param {import('../storage/userLibrary.js').UserLibrary} next
   * @param {LibraryBoundaries} [overrides]
   */
  function useBackend(next, overrides = {}) {
    backend = next
    boundaries = { ...boundaries, ...overrides }
  }

  /**
   * @param {string} text
   * @param {'neutral' | 'danger'} [tone] `danger` for a failure, which is announced as an alert
   */
  function showToast(text, tone = 'neutral') {
    toast.value = { text, id: toast.value.id + 1 }
    toasts.show({ key: 'library', testid: 'library-toast', text, tone })
  }

  /**
   * Read the local library into the registry's library layer. Never rejects: storage that
   * cannot be read is an empty library, with the reason in {@link loadProblem}.
   *
   * @returns {Promise<void>}
   */
  async function start() {
    const result = await loadUserLibrary(backendOf())
    adopt(result)
    loaded.value = true
    revision.value += 1
  }

  /** @param {Awaited<ReturnType<typeof loadUserLibrary>>} result */
  function adopt(result) {
    thumbnails.value = result.thumbnails
    savedAt.value = result.savedAt
    savedParts.value = result.parts
    brokenParts.value = result.broken ?? []
    unnamedProblems.value = result.problems.filter((problem) => problem.op === null).map((problem) => problem.reason)
  }

  /** Re-read after a change of our own. */
  async function reload() {
    const result = await loadUserLibrary(backendOf())
    adopt(result)
    revision.value += 1
    return result
  }

  // --- rows ---------------------------------------------------------------------------

  /** @type {import('vue').ComputedRef<UserPartRow[]>} */
  const userRows = computed(() => {
    void revision.value
    void documentStore.version
    const records = documentStore.raw.records
    const stamps = savedAt.value
    const stored = new Set(brokenParts.value.map((part) => part.op))
    return userLibrarySection()
      .rows.map((row) => {
        // Based on what is stored, not on what validated: an entry that failed to load is still stored.
        const inLibrary = (row.userPart?.libraryVersion !== null && row.userPart?.libraryVersion !== undefined) || stored.has(row.op)
        const { direct, nestedIn } = projectUsage(records, row.op, effectiveUserPart)
        return Object.freeze({
          ...row,
          inLibrary,
          storedBroken: stored.has(row.op),
          usage: direct,
          nestedIn,
          // `ui-096`: why a part that is only in the project is listed; '' for a saved one.
          projectOnlyNote: inLibrary
            ? ''
            : `Not in My parts. It's listed because ${projectOnlyBecause(direct, nestedIn)}.`,
          thumbnail: thumbnails.value[row.op] ?? null,
          mesh: meshRowInfo(row.op),
        })
      })
      // `ui-096`: a part that is only in the open project is listed only while the project uses
      // it. The definition stays in the document (undo needs it); this filters the list.
      // `ui-107` (open question 1): …and never when it is an **imported model** — one that came
      // in through File → Import model… was never in My parts, and listing it here is exactly
      // the "it jumped into my library" the owner objected to. Its home is Objects and the
      // Inspector; Save to library… gives it a row. The rule is "a mesh part My parts does not
      // hold", read off the definition: no provenance has to be stored, it survives save and
      // reload, and it needs nothing from a file saved before this task. The cost: a mesh placed
      // from My parts and later deleted from it has no project-only row either. Save to library…
      // puts it back, so nothing is lost; every other kind of part keeps its `ui-096` row.
      .filter((row) => row.inLibrary || ((row.usage > 0 || row.nestedIn.length > 0) && !isMeshPart(effectiveUserPart(row.op))))
      // Newest first ("the new row appears at the top of My parts"); a part that is only in
      // the open project has no save time and follows, by name — `userLibrarySection`'s order.
      .sort((a, b) => (stamps[b.op] ?? 0) - (stamps[a.op] ?? 0))
  })

  /**
   * The My parts rows for stored entries that failed to load, after the ordinary rows. An entry
   * the open project also carries already has an ordinary row (with Delete enabled), so it is not
   * listed twice.
   *
   * Typed loosely because `LibraryRow`'s prop accepts it beside the ordinary rows; every one is a {@link BrokenRow}.
   *
   * @type {import('vue').ComputedRef<any[]>}
   */
  const brokenRows = computed(() => {
    void revision.value
    void documentStore.version
    const shown = new Set(userLibrarySection().rows.map((row) => row.op))
    return brokenParts.value
      .filter((part) => !shown.has(part.op))
      .map((part) => Object.freeze({ op: part.op, label: part.name, reason: part.reason, broken: /** @type {const} */ (true), inLibrary: true }))
  })

  /**
   * An imported model's facts for its row, or `null` for an ordinary part. The size decodes
   * the stored mesh, so it is cached by asset and units.
   *
   * @param {string} op
   * @returns {MeshRowInfo | null}
   */
  function meshRowInfo(op) {
    const definition = effectiveUserPart(op)
    const info = definition === undefined ? null : meshPartInfo(definition)
    if (definition === undefined || info === null) return null
    const key = info.sizeKey
    if (!sizeCache.has(key)) {
      try {
        sizeCache.set(key, meshPartSizeMm(definition))
      } catch {
        sizeCache.set(key, null)
      }
    }
    const sizeMm = sizeCache.get(key) ?? null
    return {
      triangleCount: info.triangleCount,
      units: info.units,
      unitsConfirmed: info.unitsConfirmed,
      unitsStated: info.unitsStated,
      partCount: info.partCount,
      sizeMm,
      sizeText: sizeMm === null ? '' : formatSizeMm(sizeMm),
    }
  }

  /**
   * The names **My parts** holds right now, for name checks (`TODO/ui-105`). The open project's
   * own copies are not in it: the library and the project do not share a name space, and
   * everything that checks a name (save, rename, duplicate, import) writes to the library.
   */
  function takenParts() {
    return libraryUserParts().map((part) => ({ op: part.op, name: part.name }))
  }

  // --- Save to library… ---------------------------------------------------------------

  const inactiveSelected = computed(() =>
    selection.ids.some((id) => documentStore.inactiveBodies.some((body) => body.id === id))
  )

  /** Enabled-state and reason for every *Save to library…* control (selection **count**). */
  const repeatSelected = computed(() => {
    void documentStore.version
    return selection.count === 1 && selection.onlyId !== null && holdsRepeat(documentStore.raw, selection.onlyId)
  })

  const saveGate = computed(() =>
    saveToLibraryGate({ count: selection.count, previewing: timeline.previewing, inactive: inactiveSelected.value, repeat: repeatSelected.value })
  )

  const saveOpen = ref(false)
  const saveBodyId = ref(/** @type {string | null} */ (null))
  const saveName = ref('')
  const saveCategory = ref('user')
  const saveError = ref('')
  const saving = ref(false)

  /**
   * Whether the open sheet's body is a group of named parts, so the sheet says "this group" for
   * one and plain "this" for a single body such as an imported mesh (`TODO/ui-127`).
   */
  const saveIsGroup = computed(() => {
    if (!saveOpen.value || saveBodyId.value === null) return false
    void documentStore.version
    const body = documentStore.bodies.find((candidate) => candidate.id === saveBodyId.value)
    return (body?.partNames.length ?? 0) > 0
  })

  /** The `user.*` ops the open sheet's body is built from, by records alone (`TODO/ui-105`). */
  const saveLineageOps = computed(() => {
    if (!saveOpen.value || saveBodyId.value === null) return new Set()
    void revision.value
    void documentStore.version
    return lineageOpsFor(saveBodyId.value)
  })

  /**
   * The `user.*` ops a body is built from, for the "built from a part with that name" check — none
   * for an imported model placed as-is (`TODO/ui-107`): it is saved as that part itself, not as a
   * new part that nests it, so its own name is the natural one to keep.
   *
   * @param {string} id
   * @returns {Set<string>}
   */
  function lineageOpsFor(id) {
    if (placedProjectMesh(documentStore.raw, id) !== null) return new Set()
    return lineageUserPartOps(documentStore.raw, id)
  }

  const nameProblem = computed(() => {
    if (!saveOpen.value) return ''
    void revision.value
    void documentStore.version
    return partNameProblem(saveName.value, takenParts()) || lineageNameProblem(saveName.value, saveLineageOps.value)
  })

  const canSave = computed(() => saveOpen.value && !saving.value && nameProblem.value === '')

  /**
   * Open the sheet on the one selected body.
   *
   * @returns {boolean} `false` unless {@link saveGate} is enabled.
   */
  function openSave() {
    if (!saveGate.value.enabled || selection.onlyId === null) return false
    const body = documentStore.bodies.find((candidate) => candidate.id === selection.onlyId)
    if (body === undefined) return false
    saveBodyId.value = body.id
    // `TODO/ui-107`: an imported model saves as its own part, so the sheet suggests the part's
    // name (`bracket`), not the placed instance's (`bracket 1`).
    saveName.value = placedProjectMesh(documentStore.raw, body.id)?.name ?? body.name
    saveCategory.value = 'user'
    saveError.value = ''
    saving.value = false
    saveOpen.value = true
    return true
  }

  function closeSave() {
    saveOpen.value = false
    saveBodyId.value = null
    saveError.value = ''
    saving.value = false
  }

  /**
   * Capture, store, and show — the one commit path, shared by the Save sheet and the assistant's
   * confirmed proposal (`TODO/ai-008`). Throws with the reason.
   *
   * @param {string} id
   * @param {string} name Trimmed.
   * @returns {Promise<string>} The saved part's op.
   */
  async function commitSave(id, name) {
    const imported = placedProjectMesh(documentStore.raw, id)
    if (imported !== null) return commitImportedSave(imported, name)
    // Always a fixed part: a new save exposes no sizes (`TODO/ui-105`).
    const definition = definePartFromSelection(documentStore.raw, id, { name })
    const geometry = documentStore.raw.bodies().find((body) => body.id === id)?.geometry
    const thumbnail = geometry === undefined ? null : boundaries.thumbnailer(geometry)
    // Parts it nests that My parts lacks go in first, leaves first, so each save finds its
    // children already stored. They keep the project's version and get no thumbnail.
    for (const nested of partsToCarry(definition)) await backendOf().save(nested)
    await backendOf().save(definition, { thumbnail })
    await reload()
    expanded.value = true
    revealOp.value = definition.op
    showToast(`Saved ${name}`)
    return definition.op
  }

  /**
   * Save to library… on an imported model placed as-is (`TODO/ui-107`): the project's copy of the
   * definition itself goes into My parts under the chosen name — the same geometry, one row, with
   * its mesh size. Under the project's own op it keeps the project's version (`ui-105`'s
   * same-geometry rule), so the row shows no "newer version"; under another name it is a part of
   * its own, version 1.
   *
   * @param {UserPartDefinition} projectCopy
   * @param {string} name Trimmed.
   * @returns {Promise<string>}
   */
  async function commitImportedSave(projectCopy, name) {
    const op = `${USER_PREFIX}${slugify(name)}`
    const definition = op === projectCopy.op ? { ...projectCopy, name } : { ...duplicatePart(projectCopy, name) }
    let thumbnail = null
    try {
      thumbnail = boundaries.thumbnailer(evaluateOp(projectCopy.op, {}), { maxFaces: MESH_THUMBNAIL_FACES })
    } catch {
      thumbnail = null
    }
    await backendOf().save(definition, { thumbnail })
    await reload()
    expanded.value = true
    revealOp.value = definition.op
    showToast(`Saved ${name}`)
    return definition.op
  }

  /** @returns {Promise<boolean>} Whether the part was saved. */
  async function save() {
    if (!canSave.value || saveBodyId.value === null) return false
    saving.value = true
    saveError.value = ''
    const id = saveBodyId.value
    const name = saveName.value.trim()
    try {
      await commitSave(id, name)
      closeSave()
      return true
    } catch (error) {
      saveError.value = error instanceof Error ? error.message : String(error)
      saving.value = false
      return false
    }
  }

  /**
   * Save what the assistant proposed (`TODO/ai-008`) — called only from the chat's **Confirm**
   * tap. Everything is checked again against the live document now: the name may have been taken
   * and the body changed since the proposal.
   *
   * @param {{ bodyId: string, name: string }} proposal
   * @returns {Promise<{ ok: true, op: string } | { ok: false, reason: string }>}
   */
  async function saveProposed(proposal) {
    const name = proposal.name.trim()
    const problem = partNameProblem(name, takenParts())
    if (problem) return { ok: false, reason: problem }
    if (!documentStore.bodies.some((body) => body.id === proposal.bodyId)) {
      return { ok: false, reason: 'That body is no longer in the project' }
    }
    const builtFrom = lineageNameProblem(name, lineageOpsFor(proposal.bodyId))
    if (builtFrom) return { ok: false, reason: builtFrom }
    try {
      return { ok: true, op: await commitSave(proposal.bodyId, name) }
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : String(error) }
    }
  }

  // --- the row menu -------------------------------------------------------------------

  const menuOp = ref(/** @type {string | null} */ (null))

  /** @param {string} op */
  function openMenu(op) {
    menuOp.value = op
  }

  function closeMenu() {
    menuOp.value = null
  }

  // Rename
  const renameOp = ref(/** @type {string | null} */ (null))
  const renameName = ref('')
  const renameError = ref('')

  const renameProblem = computed(() => {
    if (renameOp.value === null) return ''
    void revision.value
    return partNameProblem(renameName.value, takenParts(), { except: renameOp.value })
  })

  /** @param {string} op */
  function beginRename(op) {
    const part = effectiveUserPart(op)
    if (part === undefined) return
    closeMenu()
    renameOp.value = op
    renameName.value = part.name
    renameError.value = ''
  }

  function cancelRename() {
    renameOp.value = null
    renameError.value = ''
  }

  /** @returns {Promise<boolean>} */
  async function commitRename() {
    const op = renameOp.value
    if (op === null || renameProblem.value !== '') return false
    const stored = (await backendOf().list()).parts.find((part) => part.op === op)
    const part = stored ?? effectiveUserPart(op)
    if (part === undefined) return false
    try {
      await backendOf().save(renamePart(part, renameName.value))
      await reload()
      showToast(`Renamed to ${renameName.value.trim()}`)
      cancelRename()
      return true
    } catch (error) {
      renameError.value = error instanceof Error ? error.message : String(error)
      return false
    }
  }

  /**
   * @param {string} op
   * @returns {Promise<boolean>}
   */
  async function duplicate(op) {
    closeMenu()
    const part = effectiveUserPart(op)
    if (part === undefined) return false
    try {
      const name = copyNameFor(part.name, takenParts())
      await backendOf().save(duplicatePart(part, name), { thumbnail: thumbnails.value[op] ?? null })
      await reload()
      expanded.value = true
      revealOp.value = `${USER_PREFIX}${slugify(name)}`
      showToast(`Saved ${name}`)
      return true
    } catch (error) {
      showToast(`Could not duplicate: ${error instanceof Error ? error.message : String(error)}`, 'danger')
      return false
    }
  }

  /**
   * Hand the part, and the parts it nests, to the browser as a file.
   *
   * @param {string} op
   * @returns {boolean}
   */
  function exportPart(op) {
    closeMenu()
    const part = effectiveUserPart(op)
    if (part === undefined) return false
    const { definitions } = requiredUserParts([{ id: 'x', op, params: {} }], effectiveUserPart)
    const text = serializePartFile(definitions, thumbnails.value)
    // An imported mesh can make the file bigger than the importer will read back: refuse
    // here, in words, rather than hand over a file Import part file… would call too large.
    if (text.length > MAX_PART_FILE_CHARS) {
      showToast(
        `Could not export ${part.name}: the part file would be ${(text.length / 1_000_000).toFixed(1)} million characters, ` +
          `over the ${(MAX_PART_FILE_CHARS / 1_000_000).toFixed(0)} million Import part file… reads`,
        'danger',
      )
      return false
    }
    boundaries.download(text, partFileName(op))
    showToast(`Exported ${part.name}`)
    return true
  }

  // Delete
  const deleteOp = ref(/** @type {string | null} */ (null))

  /** @param {string} op */
  function beginDelete(op) {
    closeMenu()
    deleteOp.value = op
  }

  function cancelDelete() {
    deleteOp.value = null
  }

  /**
   * What the Delete dialog says — the copy depends on whether any placed instance uses the
   * part. With instances the default (and only) action keeps a copy in the project.
   */
  const deletePrompt = computed(() => {
    if (deleteOp.value === null) return null
    void revision.value
    void documentStore.version
    const part = effectiveUserPart(deleteOp.value)
    const name = part?.name ?? nameForDelete(deleteOp.value)
    const usage = usageOf(documentStore.raw.records, deleteOp.value)
    const dependents = dependentNames(deleteOp.value)
    // `ui-096`: a part that is only in the open project has no library copy to delete. Say what
    // keeps it listed instead of leaving a dead button; Cancel is the only action.
    const projectRow = userRows.value.find((row) => row.op === deleteOp.value)
    if (projectRow && !projectRow.inLibrary) {
      const nestedIn = projectRow.nestedIn
      return {
        name,
        usage,
        dependents,
        nestedIn,
        projectOnly: true,
        confirmLabel: null,
        message:
          `${name} isn't in My parts any more. It's listed here because ${projectOnlyBecause(projectRow.usage, nestedIn)}. ` +
          `Delete ${projectOnlyRemedy(projectRow.usage, nestedIn)} from the view and it leaves this list. To keep ${name}, choose Duplicate.`,
      }
    }
    if (dependents.length > 0) {
      const list = dependents.join(', ')
      return {
        name,
        usage,
        dependents,
        confirmLabel: null,
        message: `${name} is used inside ${list} in My parts. Delete ${list} first.`,
      }
    }
    if (usage === 0) {
      return {
        name,
        usage,
        dependents,
        confirmLabel: 'Delete',
        message: `Delete ${name} from My parts? Projects you have already placed it in keep their own copy.`,
      }
    }
    const plural = usage === 1 ? '1 placed instance' : `${usage} placed instances`
    return {
      name,
      usage,
      dependents,
      confirmLabel: 'Keep a copy in the project',
      message:
        `${name} has ${plural} in this project. It is removed from My parts, but ${usage === 1 ? 'that instance stays' : 'those instances stay'} ` +
        'in the project, with a copy of the part — nothing you placed is deleted.',
    }
  })

  /**
   * @param {string} op
   * @returns {string}
   */
  function nameForDelete(op) {
    return brokenParts.value.find((part) => part.op === op)?.name ?? op.replace(/^user\./, '')
  }

  /**
   * The names of the saved parts that nest `op`, directly or through another saved part
   * (`TODO/ui-095`). Deleting `op` would leave each of them unable to load.
   *
   * @param {string} op
   * @returns {string[]}
   */
  function dependentNames(op) {
    const parts = savedParts.value
    const using = new Set([op])
    let grew = true
    while (grew) {
      grew = false
      for (const part of parts) {
        if (using.has(part.op)) continue
        if (nestedOpsOf(part).some((child) => using.has(child))) {
          using.add(part.op)
          grew = true
        }
      }
    }
    using.delete(op)
    return parts.filter((part) => using.has(part.op)).map((part) => part.name)
  }

  /** @returns {Promise<boolean>} */
  async function confirmDelete() {
    const op = deleteOp.value
    if (op === null) return false
    // Refused while another saved part nests this one: nothing is removed.
    if (dependentNames(op).length > 0) return false
    // `ui-096`: a project-only part has no stored entry to remove; the dialog offers only Cancel.
    if (deletePrompt.value?.projectOnly === true) return false
    try {
      const name = effectiveUserPart(op)?.name ?? nameForDelete(op)
      await backendOf().remove(op)
      await reload()
      deleteOp.value = null
      showToast(`Deleted ${name} from My parts`)
      return true
    } catch (error) {
      showToast(`Could not delete: ${error instanceof Error ? error.message : String(error)}`, 'danger')
      return false
    }
  }

  // --- Import part file… ----------------------------------------------------------------

  const importError = ref('')

  /**
   * Add every part in a part file to the local library. A part whose name is already taken
   * is skipped (never overwritten); a bad part is reported by name and the rest still load.
   *
   * @param {string} text
   * @returns {Promise<{ added: string[], skipped: string[], problems: import('../core/userPart.js').UserPartProblem[] }>}
   */
  async function importText(text) {
    importError.value = ''
    const parsed = parsePartFile(text)
    /** @type {string[]} */
    const added = []
    /** @type {string[]} */
    const addedOps = []
    /** @type {string[]} */
    const skipped = []
    const problems = [...parsed.problems]
    const existing = new Set(takenParts().map((part) => part.op))
    for (const part of parsed.parts) {
      if (existing.has(part.op)) {
        skipped.push(part.name)
        continue
      }
      try {
        await backendOf().save(part, { thumbnail: parsed.thumbnails[part.op] ?? null })
        added.push(part.name)
        addedOps.push(part.op)
        existing.add(part.op)
      } catch (error) {
        problems.push({ op: part.op, reason: error instanceof Error ? error.message : String(error) })
      }
    }
    if (added.length > 0) {
      await reload()
      expanded.value = true
      revealOp.value = addedOps[0] ?? null
      // `TODO/ui-107`: says where the parts went, now that this is a File menu item.
      showToast(`Added ${added.join(', ')} to My parts. Open Library to place ${added.length === 1 ? 'it' : 'them'}`)
    }
    const failure = problems.map((problem) => (problem.op ? `${problem.op}: ${problem.reason}` : problem.reason)).join('; ')
    importError.value =
      failure !== '' ? failure : added.length === 0 && skipped.length > 0 ? `${skipped.join(', ')} already in My parts` : ''
    // Started from the File menu now (`TODO/ui-107`), so the Library may be closed: a file that
    // added nothing says why where it can be seen.
    if (added.length === 0 && importError.value !== '') showToast(`Nothing imported: ${importError.value}`, 'danger')
    return { added, skipped, problems }
  }

  /**
   * Read an imported model in other units (or confirm the assumed ones). A new version of the
   * part, so a project that already placed it keeps its copy.
   *
   * @param {string} op
   * @param {keyof typeof UNIT_SCALES} units
   * @returns {Promise<boolean>}
   */
  async function setMeshUnits(op, units) {
    const stored = (await backendOf().list()).parts.find((part) => part.op === op)
    const part = stored ?? effectiveUserPart(op)
    if (part === undefined) return false
    try {
      await backendOf().save(withUnits(part, units))
      await reload()
      return true
    } catch (error) {
      showToast(`Could not change units: ${error instanceof Error ? error.message : String(error)}`, 'danger')
      return false
    }
  }

  return {
    revision,
    thumbnails,
    setMeshUnits,
    revealOp,
    loadProblem,
    loaded,
    expanded,
    openSections,
    toggleSection,
    toast,
    useBackend,
    start,
    userRows,
    brokenRows,
    saveGate,
    saveOpen,
    saveIsGroup,
    saveName,
    saveCategory,
    saveError,
    saving,
    nameProblem,
    canSave,
    openSave,
    closeSave,
    save,
    saveProposed,
    menuOp,
    openMenu,
    closeMenu,
    renameOp,
    renameName,
    renameError,
    renameProblem,
    beginRename,
    cancelRename,
    commitRename,
    duplicate,
    exportPart,
    deleteOp,
    deletePrompt,
    beginDelete,
    cancelDelete,
    confirmDelete,
    importError,
    importText,
  }
})
