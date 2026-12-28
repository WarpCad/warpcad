// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * **Export STL…** in the Shared view (`TODO/ui-166`): which parts of a shared project to write,
 * how finely, and as which files. UI state and orchestration only — the files come from the same
 * export jobs **File ▾ → Export…** runs, in the same worker.
 *
 * ## Why not `stores/exportDialog.js`
 *
 * That store reads the **live** document, which in the Shared view is the visitor's own project,
 * untouched underneath: reusing it would export the wrong model. It also refuses while the
 * timeline is previewing, which the Shared view always is. This one reads `share.document()`,
 * the throwaway document, and its rows are `timeline.previewBodies`, which follows it.
 *
 * ## Rules
 *
 * - **Nothing is written** to the document, to settings or to storage: every choice lives here,
 *   in memory, and opening the sheet starts it afresh.
 * - **A body hidden with the eye starts unticked** (`docs/decisions/share-link.md`): a visitor
 *   should not print the author's reference model by default. **File ▾ → Export…** differs.
 * - **Resolution starts on Print.** A re-fold is asked for only when the choice differs from the
 *   shared document's own resolution.
 * - **The ticked parts light up** while some, not all, are ticked.
 * - Leaving the view, or another link replacing this one, closes the sheet and cancels the export.
 *
 * `sharedExport` reads `share`, never the other way round (`TODO/ui-109`).
 *
 * @module stores/sharedExport
 */

import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { ExportError, exportFilename, resolveExportScope } from '../core/export.js'
import { EXPORT_CANCELLED, cancelExport, runExport, runPartsExport, runPrintPiecesExport } from '../core/exportClient.js'
import { partsZipName, refoldRequestOf } from '../core/exportJob.js'
import { describeUnbuilt } from '../core/unbuiltText.js'
import { CHOOSABLE_RESOLUTIONS, resolutionLabel } from '../core/kernel/tessellation.js'
import { printPiecesZipName } from '../core/printPrep.js'
import { isBodyDrawn } from '../core/visibility.js'
import { saveBytes } from '../storage/download.js'
import { PENDING_AFTER_MS } from './exportDialog.js'
import { useHoverHighlightStore } from './hoverHighlight.js'
import { useShareStore } from './share.js'
import { useTimelineStore } from './timeline.js'

/** @typedef {import('../core/export.js').ExportBody} ExportBody */
/** @typedef {'single' | 'separate' | 'combined' | 'pieces'} SharedExportLayout */

/**
 * @typedef {object} SharedExportFile A finished file, ready to hand over.
 * @property {Uint8Array} bytes
 * @property {string} filename
 * @property {string} mimeType
 * @property {number} triangleCount
 */

/**
 * @typedef {object} SharedExportDependencies
 * @property {(file: SharedExportFile) => Promise<{ native: boolean, place?: string }>} download
 *   A browser download, or in the native app a file in `Documents/Exports/`. Rejects on failure.
 */

/** @type {SharedExportDependencies} */
const REAL = {
  async download(file) {
    const outcome = await saveBytes(file.bytes, file.filename, file.mimeType)
    if (!outcome.ok) throw new Error(outcome.error)
    return outcome
  },
}

let dependencies = REAL

/**
 * Replace the boundary, for tests. `null` restores the real one.
 *
 * @param {SharedExportDependencies | null} next
 */
export function setSharedExportDependencies(next) {
  dependencies = next ?? REAL
}

/** @type {Record<SharedExportLayout, string>} */
const LAYOUT_LABELS = {
  single: 'One file',
  separate: 'One file per part (.zip)',
  combined: 'All in one file',
  pieces: 'Print pieces, laid flat (.zip)',
}

export const useSharedExportStore = defineStore('sharedExport', () => {
  const share = useShareStore()
  const timeline = useTimelineStore()
  const hover = useHoverHighlightStore()

  const isOpen = ref(false)
  /** @type {import('vue').Ref<string[]>} The ticked body ids. */
  const ticked = ref([])
  /** `'design'` (the shared project's own setting) or a preset id. */
  const resolution = ref('print')
  /** @type {import('vue').Ref<SharedExportLayout | null>} What was picked, while it is offered. */
  const chosenLayout = ref(null)
  const error = ref('')
  const exporting = ref(false)
  /** True once an export has run longer than `PENDING_AFTER_MS`. */
  const pending = ref(false)
  const pendingFile = ref('')
  /** @type {ReturnType<typeof setTimeout> | null} */
  let pendingTimer = null
  /** Bumped by every commit and close; a stale continuation is discarded. */
  let attempt = 0

  /** The shared project's bodies as plain summaries. */
  const bodies = computed(() => (share.phase === 'ready' ? (timeline.previewBodies ?? []) : []))
  const available = computed(() => bodies.value.length > 0)

  const rows = computed(() =>
    bodies.value.map((body) => ({
      id: body.id,
      name: body.name,
      hidden: !isBodyDrawn(body),
      ticked: ticked.value.includes(body.id),
      split: body.partNames.length > 1,
    }))
  )
  const chosen = computed(() => rows.value.filter((row) => row.ticked))

  /** @type {import('vue').ComputedRef<SharedExportLayout[]>} Every layout that applies. */
  const layouts = computed(() => {
    /** @type {SharedExportLayout[]} */
    const list = chosen.value.length > 1 ? ['separate', 'combined'] : ['single']
    if (chosen.value.some((row) => row.split)) list.push('pieces')
    return list
  })
  /** What the **Files** group shows: nothing when there is no choice to make. */
  const layoutOptions = computed(() =>
    layouts.value.length < 2 || chosen.value.length === 0
      ? []
      : layouts.value.map((value) => ({ value, label: LAYOUT_LABELS[value] }))
  )
  /** @type {import('vue').ComputedRef<SharedExportLayout>} */
  const layout = computed(() =>
    chosenLayout.value !== null && layouts.value.includes(chosenLayout.value) ? chosenLayout.value : layouts.value[0]
  )

  const resolutionOptions = computed(() => {
    // `share.revision` moves when the shared document is replaced.
    void share.revision
    const own = share.document()?.resolution()
    return [
      { value: 'design', label: own === undefined ? 'Same as design' : `Same as design (${resolutionLabel(own)})` },
      ...CHOOSABLE_RESOLUTIONS.map((value) => ({ value, label: resolutionLabel(value) })),
    ]
  })

  /** The name of the file the press would write. */
  const filename = computed(() => {
    if (chosen.value.length === 0) return ''
    if (layout.value === 'separate') return partsZipName(share.name)
    if (layout.value === 'pieces') return printPiecesZipName(chosen.value)
    return exportFilename(/** @type {ExportBody[]} */ (/** @type {unknown} */ (chosen.value)), 'stl')
  })

  /** The line that says what will be written. */
  const summary = computed(() => {
    const count = chosen.value.length
    if (count === 0) return ''
    if (layout.value === 'pieces') return `Exports print pieces as ${filename.value}`
    if (count === 1) return `Exports ${chosen.value[0].name} as ${filename.value}`
    return `Exports ${count} parts ${layout.value === 'combined' ? 'together ' : ''}as ${filename.value}`
  })

  /** `TODO/core-204`: the steps this build can't build, which the file will be missing too. */
  const unbuiltNote = computed(() => {
    void share.revision
    const shared = share.document()
    return shared === null ? '' : describeUnbuilt(shared, 'export')
  })

  const blockedText = computed(() => (chosen.value.length === 0 ? 'Tick a part to export' : ''))
  const canExport = computed(() => isOpen.value && chosen.value.length > 0 && !exporting.value)

  /** Light the ticked parts while they are some of the model, not all of it. */
  function paint() {
    const some = isOpen.value && chosen.value.length > 0 && chosen.value.length < rows.value.length
    if (some) hover.setHoverMany(chosen.value.map((row) => row.id))
    else hover.clearHoverMany()
  }

  function clearPending() {
    if (pendingTimer !== null) clearTimeout(pendingTimer)
    pendingTimer = null
    pending.value = false
    pendingFile.value = ''
  }

  /** @returns {boolean} `false` when there is nothing to export. */
  function open() {
    if (!available.value) return false
    ticked.value = bodies.value.filter(isBodyDrawn).map((body) => body.id)
    resolution.value = 'print'
    chosenLayout.value = null
    error.value = ''
    isOpen.value = true
    paint()
    return true
  }

  /** Close, really stopping an export still in flight. */
  function close() {
    if (exporting.value) cancelExport()
    attempt += 1
    exporting.value = false
    clearPending()
    error.value = ''
    isOpen.value = false
    paint()
  }

  /** @param {string[]} next */
  function setTicked(next) {
    ticked.value = next
    error.value = ''
    paint()
  }

  /** @param {string} id */
  function toggle(id) {
    setTicked(ticked.value.includes(id) ? ticked.value.filter((other) => other !== id) : [...ticked.value, id])
  }

  function tickAll() {
    setTicked(bodies.value.map((body) => body.id))
  }

  function tickNone() {
    setTicked([])
  }

  /** @param {string} next `'design'` or a choosable preset id; anything else is ignored. */
  function chooseResolution(next) {
    if (next !== 'design' && !CHOOSABLE_RESOLUTIONS.includes(next)) return
    resolution.value = next
    error.value = ''
  }

  /** @param {SharedExportLayout} next */
  function chooseLayout(next) {
    if (!layouts.value.includes(next)) return
    chosenLayout.value = next
    error.value = ''
  }

  /**
   * @param {ExportBody[]} scoped
   * @param {SharedExportLayout} as
   * @param {import('../core/exportJob.js').RefoldRequest | undefined} refold
   * @returns {Promise<SharedExportFile>}
   */
  async function build(scoped, as, refold) {
    const extra = refold === undefined ? {} : { refold }
    if (as === 'separate') return runPartsExport(scoped, { zipStem: share.name, ...extra })
    if (as === 'pieces') {
      const zip = await runPrintPiecesExport(scoped, extra)
      return { ...zip, triangleCount: zip.files.reduce((sum, file) => sum + file.triangleCount, 0) }
    }
    return runExport(scoped, 'stl', {
      // STL never reaches the glTF exporter; the option is the client's, not ours.
      loadGltfExporter: () => Promise.reject(new Error('the Shared view exports STL only')),
      ...extra,
    })
  }

  /** Write the ticked parts. A refusal stays in the sheet; nothing is ever downloaded empty. */
  async function commit() {
    if (!canExport.value) return
    const shared = share.document()
    if (shared === null) return
    error.value = ''
    const mine = ++attempt
    const ids = chosen.value.map((row) => row.id)
    const as = layout.value
    exporting.value = true
    pendingFile.value = filename.value
    pendingTimer = setTimeout(() => {
      if (mine === attempt) pending.value = true
    }, PENDING_AFTER_MS)
    /** @type {import('../core/exportJob.js').RefoldRequest | undefined} */
    let refold
    try {
      const { bodies: scoped } = resolveExportScope(shared.bodies(), ids)
      if (resolution.value !== 'design' && resolution.value !== shared.resolution()) {
        refold = refoldRequestOf(shared, resolution.value, ids)
      }
      const file = await build(scoped, as, refold)
      if (mine !== attempt) return
      const handed = await dependencies.download(file)
      if (mine !== attempt) return
      const triangles = `${file.triangleCount.toLocaleString('en-US')} triangles`
      share.status = handed.native ? `Saved to ${handed.place} — ${triangles}` : `Exported ${file.filename} — ${triangles}`
      exporting.value = false
      close()
    } catch (failure) {
      if (mine !== attempt) return
      if (failure instanceof Error && failure.name === EXPORT_CANCELLED) return
      if (failure instanceof ExportError) {
        // No body named: it was the re-fold that failed, and the design's own setting will not.
        const rebuild = refold !== undefined && failure.code === 'evaluation-failed' && failure.bodyName === undefined
        error.value = rebuild ? `${failure.message}. Try “Same as design”.` : failure.message
      } else {
        error.value = `Export failed: ${failure instanceof Error ? failure.message : String(failure)}`
      }
    } finally {
      if (mine === attempt) {
        exporting.value = false
        clearPending()
      }
    }
  }

  // The view was left, or another link replaced the project: nothing here is about it any more.
  watch(
    () => [share.phase, share.revision],
    () => {
      if (isOpen.value) close()
    },
    { flush: 'sync' },
  )

  return {
    isOpen,
    resolution,
    resolutionOptions,
    error,
    exporting,
    unbuiltNote,
    pending,
    pendingFile,
    available,
    rows,
    layout,
    layoutOptions,
    summary,
    blockedText,
    canExport,
    open,
    close,
    toggle,
    tickAll,
    tickNone,
    chooseResolution,
    chooseLayout,
    commit,
  }
})
