// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Section control's state (`TODO/FIND-ui-175`): **view state only**. Nothing here reaches the
 * document, Undo or an export, and it lasts the session. The renderer's clip and cap work is
 * `src/render/sectionPlane.js` (`TODO/render-010`); this store holds what the panel and the
 * plane's handle edit, and {@link state} is the one value `Viewport.vue` hands the renderer.
 *
 * ## Interaction model (from the TODO)
 *
 * - **Precondition**: at least one body drawn ({@link hasBodies}); the viewport tells the store the
 *   scene's bounds with {@link setBounds}, which is also what the offset range comes from.
 * - **Trigger**: the **Section** button in the navigation controls' mode row ({@link toggle}, `NavigationChrome.vue`); **Shift+S** mirrors it.
 * - **Feedback**: {@link chip} reads the cut so a cut view is never mistaken for missing geometry.
 * - Section and the Split sheet are never both on (`Viewport.vue` calls {@link turnOffForSplit}).
 *
 * @module stores/sectionView
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

/** The axes a cut can be perpendicular to. */
export const SECTION_AXES = /** @type {const} */ (['x', 'y', 'z'])

/** The offset may run this far (mm) past the scene's box on each side, so a cut can clear a body. */
export const SECTION_MARGIN_MM = 1

/** @typedef {import('../render/sectionPlane.js').SectionAxis} SectionAxis */
/** @typedef {[number[], number[]]} Bounds */

/** @param {SectionAxis} axis */
const axisIndex = (axis) => SECTION_AXES.indexOf(axis)

/** Millimetres to a short readable figure: tenths, no trailing zero noise. */
const mmText = (/** @type {number} */ mm) => `${Math.round(mm * 10) / 10}`

export const useSectionViewStore = defineStore('sectionView', () => {
  const on = ref(false)
  const axis = ref(/** @type {SectionAxis} */ ('z'))
  const offsetMm = ref(0)
  const flipped = ref(false)
  const selectedOnly = ref(false)
  /** The scene's drawn box, set by the viewport. Plain: replaced, never mutated. */
  const bounds = shallowRef(/** @type {Bounds | null} */ (null))
  /** How many bodies are selected, set by the viewport, for the "nothing selected" chip. */
  const selectedCount = ref(0)
  /** Set when the document moved the scene out from under the offset and it was pulled back in. */
  const clamped = ref(false)
  /** Why the cut went away on its own (the Split sheet opening), until the next time it is turned on. */
  const notice = ref('')
  /** The panel's own fold (phone): just the slider stays. */
  const folded = ref(false)

  const hasBodies = computed(() => bounds.value !== null)

  /** The offset's allowed range along the current axis, or `null` with nothing drawn. */
  const range = computed(() => {
    const box = bounds.value
    if (!box) return null
    const index = axisIndex(axis.value)
    return /** @type {[number, number]} */ ([box[0][index] - SECTION_MARGIN_MM, box[1][index] + SECTION_MARGIN_MM])
  })

  /** What the renderer is told: the state, or `null` while the section is off. */
  const state = computed(() =>
    on.value
      ? /** @type {import('../render/sectionPlane.js').SectionState} */ ({
          axis: axis.value,
          offsetMm: offsetMm.value,
          flipped: flipped.value,
          scope: selectedOnly.value ? 'selected' : 'all',
        })
      : null,
  )

  /** The chip over the viewport, or `''` with nothing to say. */
  const chip = computed(() => {
    if (!on.value) return notice.value
    const base = `Section ${axis.value.toUpperCase()} = ${mmText(offsetMm.value)} mm`
    if (selectedOnly.value && selectedCount.value === 0) return 'Section: nothing selected'
    return clamped.value ? `${base} (kept inside the model)` : base
  })

  /** @param {number} mm */
  function clampToRange(mm) {
    const r = range.value
    if (!r) return mm
    return Math.min(r[1], Math.max(r[0], mm))
  }

  function centreOffset() {
    const box = bounds.value
    if (!box) return
    const index = axisIndex(axis.value)
    offsetMm.value = Math.round(((box[0][index] + box[1][index]) / 2) * 10) / 10
  }

  function turnOn() {
    if (!hasBodies.value) return
    notice.value = ''
    clamped.value = false
    centreOffset()
    on.value = true
  }

  function turnOff() {
    on.value = false
    clamped.value = false
  }

  function toggle() {
    if (on.value) turnOff()
    else turnOn()
  }

  /** The Split sheet opened: the two share one plane's worth of attention, so Section yields. */
  function turnOffForSplit() {
    if (!on.value) return
    turnOff()
    notice.value = 'Section off while Split is open'
  }

  /** @param {SectionAxis} next */
  function setAxis(next) {
    if (!SECTION_AXES.includes(next) || next === axis.value) return
    axis.value = next
    clamped.value = false
    centreOffset()
  }

  /** @param {number} mm */
  function setOffset(mm) {
    if (!Number.isFinite(mm)) return
    clamped.value = false
    offsetMm.value = clampToRange(mm)
  }

  function flip() {
    flipped.value = !flipped.value
  }

  /** @param {boolean} next */
  function setSelectedOnly(next) {
    selectedOnly.value = next
  }

  /**
   * The scene's drawn box changed. With no bodies the cut turns itself off; otherwise an offset the
   * scene has moved out of range is pulled back to the edge and the chip says so.
   *
   * @param {Bounds | null} next
   */
  function setBounds(next) {
    const same =
      bounds.value !== null && next !== null && bounds.value.every((row, i) => row.every((v, j) => v === next[i][j]))
    if (same) return
    bounds.value = next
    if (!on.value) return
    if (!next) {
      turnOff()
      return
    }
    const pulled = clampToRange(offsetMm.value)
    if (pulled !== offsetMm.value) {
      offsetMm.value = pulled
      clamped.value = true
    }
  }

  /** @param {number} count */
  function setSelectedCount(count) {
    selectedCount.value = count
  }

  function toggleFolded() {
    folded.value = !folded.value
  }

  return {
    on,
    axis,
    offsetMm,
    flipped,
    selectedOnly,
    bounds,
    selectedCount,
    clamped,
    notice,
    folded,
    hasBodies,
    range,
    state,
    chip,
    turnOn,
    turnOff,
    toggle,
    turnOffForSplit,
    setAxis,
    setOffset,
    flip,
    setSelectedOnly,
    setBounds,
    setSelectedCount,
    toggleFolded,
  }
})
