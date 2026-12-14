// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Overlap** check's session (`TODO/ui-176`): what the Operations toolbar's button opens,
 * `OverlapResults.vue` lists and the 3D view draws. UI state only: every overlap comes from
 * `core/overlap.js`, in the kernel worker, and **nothing is ever written to the document**.
 *
 * - **Live.** While open, a committed change that moves or reshapes a checked body asks again; the
 *   channel supersedes the older request. The old answer stays on screen, dimmed, until the new one
 *   lands. Nothing runs during a drag, since a drag commits only on release.
 * - **Selection.** It stays open while every selected body is one of the checked ones, so one can be
 *   picked alone and nudged. Anything else selected, or nothing, closes it.
 * - **It also ends** on Done, Escape, a History preview, the sketch editor, or a checked body
 *   leaving the model.
 *
 * Geometry (the overlap solids, the last bodies asked about) is kept in plain variables.
 *
 * @module stores/overlapCheck
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef, toRaw, watch } from 'vue'

import { CLEARANCE_PREFIX } from '../core/kernel/overlap.js'
import { hiddenNamesOf, isGroup } from '../core/kernel/group.js'
import { OverlapCancelledError, createOverlapChannel } from '../core/overlap.js'
import { closestGapLine, overlapRows } from '../core/overlapReadout.js'
import { userReason } from '../core/userReason.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTimelineStore } from './timeline.js'

/** @typedef {import('../core/overlapReadout.js').OverlapRow} OverlapRow */

export const useOverlapCheckStore = defineStore('overlapCheck', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const timeline = useTimelineStore()
  const sketchEditor = useSketchEditorStore()
  const channel = createOverlapChannel('overlap-view')

  const open = ref(false)
  const includeHidden = ref(false)
  /** @type {import('vue').Ref<'idle' | 'running' | 'done' | 'failed'>} */
  const status = ref('idle')
  /** @type {import('vue').ShallowRef<readonly Omit<OverlapRow, 'geometry'>[]>} */
  const rows = shallowRef([])
  const gapLine = ref('')
  const error = ref(/** @type {string | null} */ (null))
  /** Bumped when the solids to draw change. */
  const solidsVersion = ref(0)
  /** The answer on screen is for bodies that have since changed. */
  const stale = computed(() => status.value === 'running' && (rows.value.length > 0 || gapLine.value !== ''))

  // Plain, never reactive.
  /** @type {string[]} */
  let operandIds = []
  /** @type {any[]} */
  let solidList = []
  /** @type {unknown[]} The checked bodies' geometry as last asked about. */
  let asked = []
  let request = 0
  /** @type {((row: number) => void) | null} */
  let rowListener = null

  /** The checked bodies on screen, in checked order, or `null` when one is gone. */
  function operandBodies() {
    const bodies = toRaw(documentStore.raw).bodies()
    const found = operandIds.map((id) => bodies.find((body) => body.id === id))
    return found.every((body) => body !== undefined) ? /** @type {typeof bodies} */ (found) : null
  }

  /**
   * @param {readonly Omit<OverlapRow, 'geometry'>[]} nextRows
   * @param {any[]} nextSolids
   * @param {string} nextGap
   */
  function show(nextRows, nextSolids, nextGap) {
    rows.value = nextRows
    solidList = nextSolids
    gapLine.value = nextGap
    solidsVersion.value += 1
  }

  /** Hidden parts that are not plug clearances (cutters and the like): never listed. */
  function hiddenNonClearance() {
    const keys = new Set()
    for (const body of operandBodies() ?? []) {
      if (!isGroup(body.geometry)) continue
      for (const part of hiddenNamesOf(body.geometry)) {
        if (!part.startsWith(CLEARANCE_PREFIX)) keys.add(`${body.id}\u0000${part}`)
      }
    }
    return keys
  }

  /** Ask the worker about the bodies as they are now. */
  async function run() {
    const bodies = operandBodies()
    if (bodies === null) {
      close()
      return
    }
    asked = bodies.map((body) => body.geometry)
    const mine = (request += 1)
    status.value = 'running'
    error.value = null
    try {
      const report = await channel.request(toRaw(documentStore.raw), operandIds, { includeHidden: includeHidden.value })
      if (mine !== request) return
      const ignored = hiddenNonClearance()
      const wanted = report.overlaps.filter((overlap) => [overlap.a, overlap.b].every((side) => !ignored.has(`${side.id}\u0000${side.part ?? ''}`)))
      const next = overlapRows(wanted)
      show(
        next.map(({ geometry, ...row }) => row),
        next.map((row) => row.geometry),
        next.length === 0 ? closestGapLine(report.pairs) : '',
      )
      status.value = 'done'
    } catch (caught) {
      if (mine !== request || caught instanceof OverlapCancelledError) return
      show([], [], '')
      status.value = 'failed'
      error.value = userReason(caught instanceof Error ? caught.message : String(caught))
    }
  }

  /**
   * Check these bodies against each other.
   *
   * @param {readonly string[]} ids Two to eight bodies.
   */
  function start(ids) {
    if (ids.length < 2) return
    close()
    operandIds = [...ids]
    open.value = true
    void run()
  }

  /** Put the list and the red away. Nothing was written, so there is nothing to take back. */
  function close() {
    if (!open.value) return
    request += 1
    open.value = false
    status.value = 'idle'
    error.value = null
    includeHidden.value = false
    operandIds = []
    asked = []
    show([], [], '')
  }

  /** @param {boolean} on Also check hidden plug clearances. */
  function setIncludeHidden(on) {
    if (includeHidden.value === on) return
    includeHidden.value = on
    if (open.value) void run()
  }

  /** @returns {any[]} The overlap solids, world space, index-aligned with {@link rows}. */
  const solids = () => solidList

  /** @returns {readonly string[]} The bodies being checked; empty while closed. */
  const operands = () => operandIds

  /** @param {((row: number) => void) | null} listener The view's frame-and-flash. */
  function setRowListener(listener) {
    rowListener = listener
  }

  /** @param {number} index A tapped row: show where it is. */
  function focusRow(index) {
    if (rows.value[index] !== undefined) rowListener?.(index)
  }

  watch(
    () => documentStore.version,
    () => {
      if (!open.value) return
      const bodies = operandBodies()
      if (bodies === null) {
        close()
        return
      }
      if (bodies.some((body, index) => body.geometry !== asked[index])) void run()
    },
  )
  watch(
    () => [...selection.ids],
    (ids) => {
      if (open.value && (ids.length === 0 || ids.some((id) => !operandIds.includes(id)))) close()
    },
  )
  watch(
    () => timeline.previewing || sketchEditor.active,
    (away) => {
      if (away) close()
    },
  )

  return {
    open,
    includeHidden,
    status,
    rows,
    gapLine,
    error,
    stale,
    solidsVersion,
    start,
    close,
    setIncludeHidden,
    solids,
    operands,
    setRowListener,
    focusRow,
  }
})
