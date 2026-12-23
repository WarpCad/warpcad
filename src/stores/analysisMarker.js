// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The marker a strength-check card puts on the part (`TODO/ui-205`): which result's critical point
 * is shown, where, and how it is labelled. **UI state only.** It is render state, never document
 * state: it is not in undo, not saved and not merged, and the numbers it holds are a copy of what
 * the transcript row already carries.
 *
 * The marker goes when the card's button is pressed again, when the document is edited (the version
 * moves: an edit, a delete, an undo), and when the next Assistant turn starts. Showing it asks the
 * viewport to frame the body (`frameRevision`), which moves the camera and nothing else.
 *
 * @module stores/analysisMarker
 */

import { defineStore } from 'pinia'
import { ref, shallowRef, watch } from 'vue'

import { useAiChatStore } from './aiChat.js'
import { useDocumentStore } from './document.js'

/** @typedef {[number, number, number]} Vec3 */

export const useAnalysisMarkerStore = defineStore('analysisMarker', () => {
  const documentStore = useDocumentStore()
  const chat = useAiChatStore()

  /** The transcript tool row's id whose marker is shown, or `''`. */
  const shownFor = ref('')
  /** @type {import('vue').ShallowRef<Vec3 | null>} */
  const pointMm = shallowRef(null)
  const label = ref('')
  const bodyId = ref('')
  /** What the marker names for a screen reader (`Most stressed point`, or `Waterline`). */
  const caption = ref('Most stressed point')
  /**
   * `TODO/ai-083`: closed outlines to draw on the body, world millimetres (an `analyse_hull` waterline); empty for a point alone.
   * @type {import('vue').ShallowRef<Vec3[][]>}
   */
  const pathsMm = shallowRef([])
  /** Counts the times the viewport was asked to frame the body. */
  const frameRevision = ref(0)
  /** @type {import('vue').ShallowRef<[Vec3, Vec3] | null>} */
  const frameBounds = shallowRef(null)

  /** @param {string} itemId @returns {boolean} */
  const isShown = (itemId) => shownFor.value !== '' && shownFor.value === itemId

  /**
   * Show a result's marker and ask for the camera to frame the body.
   *
   * @param {{ itemId: string, bodyId: string, pointMm: Vec3, label: string, pathsMm?: Vec3[][], caption?: string }} request
   * @returns {boolean} `false` when the body is not in the document any more.
   */
  function show(request) {
    const body = documentStore.bodies.find((candidate) => candidate.id === request.bodyId)
    if (body === undefined) return false
    shownFor.value = request.itemId
    pointMm.value = request.pointMm
    label.value = request.label
    bodyId.value = request.bodyId
    pathsMm.value = request.pathsMm ?? []
    caption.value = request.caption ?? 'Most stressed point'
    frameBounds.value = /** @type {[Vec3, Vec3]} */ (body.bounds)
    frameRevision.value += 1
    return true
  }

  function hide() {
    shownFor.value = ''
    pointMm.value = null
    label.value = ''
    bodyId.value = ''
    pathsMm.value = []
    caption.value = 'Most stressed point'
    frameBounds.value = null
  }

  // Any edit, delete or undo moves the version; the critical point is no longer where it was.
  watch(
    () => documentStore.version,
    () => {
      if (shownFor.value !== '') hide()
    },
  )
  // The next turn starts: the card above is about to be old.
  watch(
    () => chat.running,
    (running) => {
      if (running) hide()
    },
  )

  return { shownFor, pointMm, label, bodyId, caption, pathsMm, frameRevision, frameBounds, isShown, show, hide }
})
