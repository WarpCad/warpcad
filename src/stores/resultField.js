// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which analysis result colours the view (`TODO/FIND-render-012`). **UI state only**: never document
 * state, not in undo, not saved and not merged. The field's arrays are not held here: the store keeps
 * the handle and a plain module variable holds the field itself, so Vue never walks a
 * multi-megabyte `Float32Array` (CLAUDE.md, Performance). What the legend shows (the quantity, the
 * unit, the range, the peak) is copied out as plain numbers.
 *
 * Showing a field also puts the strength card's marker on its peak (`stores/analysisMarker.js`),
 * which frames the body. The field goes, with its marker, on **Close**, on any edit, delete or undo
 * (the version moves, and the field no longer matches the body), and when the next Assistant turn
 * starts, the same rules the marker follows.
 *
 * @module stores/resultField
 */

import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { fieldStats, resultFieldOf } from '../core/analysis/resultField.js'
import { useAiChatStore } from './aiChat.js'
import { useAnalysisMarkerStore } from './analysisMarker.js'
import { useDocumentStore } from './document.js'

/** @param {number} value @returns {string} Three significant figures. */
const three = (value) => String(Number(value.toPrecision(3)))

export const useResultFieldStore = defineStore('resultField', () => {
  const documentStore = useDocumentStore()
  const chat = useAiChatStore()
  const marker = useAnalysisMarkerStore()

  /**
   * The field on show, outside Vue's reactivity on purpose.
   *
   * @type {import('../core/analysis/resultField.js').ResultField | null}
   */
  let field = null

  /** The transcript row whose field is shown, or `''`. */
  const shownFor = ref('')
  const handle = ref('')
  const bodyId = ref('')
  const quantity = ref('')
  const unit = ref('')
  const min = ref(Number.NaN)
  const max = ref(Number.NaN)
  const peak = ref(Number.NaN)
  const canDeflect = ref(false)
  const deflection = ref(false)
  /** Counts the fields shown, so the viewport repaints for a new one on the same body. */
  const revision = ref(0)

  const shown = computed(() => shownFor.value !== '')

  /** @param {string} itemId @returns {boolean} */
  const isShown = (itemId) => shownFor.value !== '' && shownFor.value === itemId

  /**
   * The field on show, for the viewport to draw. Not reactive: read it when `revision` moves.
   *
   * @returns {import('../core/analysis/resultField.js').ResultField | null}
   */
  const current = () => field

  /**
   * Colour a body by a registered field, and mark its peak.
   *
   * @param {{ itemId: string, handle: string }} request
   * @returns {boolean} `false` when the handle is gone or its body is not in the document.
   */
  function show(request) {
    const next = resultFieldOf(request.handle)
    if (next === null) return false
    if (!documentStore.bodies.some((body) => body.id === next.bodyId)) return false
    const stats = fieldStats(next)
    field = next
    shownFor.value = request.itemId
    handle.value = request.handle
    bodyId.value = next.bodyId
    quantity.value = next.quantity
    unit.value = next.unit
    min.value = stats.min
    max.value = stats.max
    peak.value = stats.peak?.value ?? Number.NaN
    canDeflect.value = next.displacementMm !== null && stats.displacementPeakMm > 0
    deflection.value = false
    revision.value += 1
    if (stats.peak !== null) {
      marker.show({ itemId: request.itemId, bodyId: next.bodyId, pointMm: stats.peak.pointMm, label: `${three(stats.peak.value)} ${next.unit}`.trim() })
    }
    return true
  }

  /** **Close**: the part's own colours come back, and this field's marker goes. */
  function hide() {
    if (marker.shownFor !== '' && marker.shownFor === shownFor.value) marker.hide()
    field = null
    shownFor.value = ''
    handle.value = ''
    bodyId.value = ''
    quantity.value = ''
    unit.value = ''
    min.value = Number.NaN
    max.value = Number.NaN
    peak.value = Number.NaN
    canDeflect.value = false
    deflection.value = false
  }

  /** **Deflection**: draw the exaggerated bend, or the true shape again. */
  function toggleDeflection() {
    if (!canDeflect.value) return
    deflection.value = !deflection.value
  }

  watch(
    () => documentStore.version,
    () => {
      if (shownFor.value !== '') hide()
    },
  )
  watch(
    () => chat.running,
    (running) => {
      if (running && shownFor.value !== '') hide()
    },
  )

  return { shownFor, handle, bodyId, quantity, unit, min, max, peak, canDeflect, deflection, revision, shown, isShown, current, show, hide, toggleDeflection }
})
