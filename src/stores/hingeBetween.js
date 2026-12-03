// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Hinge between** session (TODO/core-098): what the Operations toolbar's button arms, the
 * panel edits and the 3D view draws. UI state only. Every number about edges and frames comes
 * from `src/core/hinge/`, and the commit appends through the document store's `batch`, so the
 * whole operation is one undoable step.
 *
 * - **Armed** with the two selected bodies, first-picked first. Side A goes to the first unless
 *   **Swap sides** is on.
 * - **Edges**: each body's straight feature edges, found once when the session arms and kept in a
 *   plain (non-reactive) map, since a body's edges are an array of hundreds of small objects.
 * - **Picked**: the edge a tap chose, by body and index. **Hovered**: the edge under a mouse.
 * - **Frame**: the hinge's frame on the picked edge, from `core/hinge/between.js`.
 *
 * The session ends on Cancel, Escape, a commit, or anything that changes what it was armed with:
 * a selection change, or a document change it did not make.
 *
 * @module stores/hingeBetween
 */

import { defineStore } from 'pinia'
import { computed, ref, toRaw, watch } from 'vue'

import {
  DEFAULT_HINGE_KIND,
  HINGE_BETWEEN_KINDS,
  appendHingeBetween,
  hingeFrameOnEdge,
} from '../core/hinge/between.js'
import { bodyPolygonsOf, featureEdgesOf } from '../core/hinge/edges.js'
import { boundsOf } from '../core/kernel/group.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'

/** @typedef {import('../core/hinge/edges.js').FeatureEdge} FeatureEdge */
/** @typedef {import('../core/hinge/between.js').HingeFrame} HingeFrame */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ bodyId: string, index: number }} EdgeRef */

export const useHingeBetweenStore = defineStore('hingeBetween', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()

  const armed = ref(false)
  /** The first-picked body's id, and the second's. */
  const firstId = ref('')
  const secondId = ref('')
  const kindId = ref(DEFAULT_HINGE_KIND)
  const swapped = ref(false)
  /** @type {import('vue').Ref<EdgeRef | null>} */
  const picked = ref(null)
  /** @type {import('vue').Ref<EdgeRef | null>} */
  const hovered = ref(null)
  /** The last refusal, as the kernel or the operation worded it. */
  const error = ref(/** @type {string | null} */ (null))
  /** Bumped whenever the edge sets change, for the view to redraw them. */
  const edgeVersion = ref(0)

  /** Each armed body's feature edges and box centre. Plain, never reactive. */
  /** @type {Map<string, { edges: FeatureEdge[], centreMm: Vec3, name: string }>} */
  let bodies = new Map()
  /** The document version the session was armed against, to tell its own commit from others. */
  let armedVersion = -1

  /**
   * Maps a world point to client pixels, set by the 3D view while it is mounted; `null` before.
   * Used by the e2e specs to find an edge on screen, the way a person finds it by eye.
   *
   * @type {((pointMm: Vec3) => { x: number, y: number } | null) | null}
   */
  let projector = null

  const sideAId = computed(() => (swapped.value ? secondId.value : firstId.value))
  const sideBId = computed(() => (swapped.value ? firstId.value : secondId.value))
  const kind = computed(() => HINGE_BETWEEN_KINDS.find((candidate) => candidate.id === kindId.value) ?? HINGE_BETWEEN_KINDS[0])

  /**
   * @param {string} bodyId
   * @returns {readonly FeatureEdge[]}
   */
  function edgesOf(bodyId) {
    return bodies.get(bodyId)?.edges ?? []
  }

  /** @param {string} bodyId */
  const nameOf = (bodyId) => bodies.get(bodyId)?.name ?? ''

  /** @param {EdgeRef | null} ref @returns {FeatureEdge | null} */
  function edgeAt(ref) {
    return ref === null ? null : (edgesOf(ref.bodyId)[ref.index] ?? null)
  }

  /** The hinge's frame on the picked edge, or `null` before a pick. */
  const frame = computed(() => {
    void edgeVersion.value
    const edge = edgeAt(picked.value)
    if (edge === null || picked.value === null) return null
    const owner = picked.value.bodyId === sideAId.value ? 'A' : 'B'
    const other = bodies.get(owner === 'A' ? sideBId.value : sideAId.value)
    if (other === undefined) return null
    return /** @type {HingeFrame} */ (hingeFrameOnEdge(edge, owner, other.centreMm))
  })

  /**
   * Arm the session on two bodies, first-picked first.
   *
   * @param {string} first
   * @param {string} second
   */
  function arm(first, second) {
    const raw = toRaw(documentStore.raw)
    /** @type {Map<string, { edges: FeatureEdge[], centreMm: Vec3, name: string }>} */
    const next = new Map()
    for (const body of raw.bodies()) {
      if (body.id !== first && body.id !== second) continue
      const [min, max] = boundsOf(body.geometry)
      next.set(body.id, {
        edges: featureEdgesOf(bodyPolygonsOf(body.geometry)),
        centreMm: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
        name: body.name,
      })
    }
    if (next.size !== 2) return
    bodies = next
    firstId.value = first
    secondId.value = second
    swapped.value = false
    picked.value = null
    hovered.value = null
    error.value = null
    armedVersion = documentStore.version
    edgeVersion.value += 1
    armed.value = true
  }

  /** End the session; nothing is appended. */
  function cancel() {
    armed.value = false
    picked.value = null
    hovered.value = null
    error.value = null
    bodies = new Map()
    edgeVersion.value += 1
  }

  /** @param {EdgeRef | null} ref */
  function pick(ref) {
    if (!armed.value) return
    picked.value = ref
    error.value = null
  }

  /** @param {EdgeRef | null} ref */
  function hover(ref) {
    const current = hovered.value
    if (current === ref || (current !== null && ref !== null && current.bodyId === ref.bodyId && current.index === ref.index)) return
    hovered.value = ref
  }

  /** @param {string} id */
  function setKind(id) {
    if (!HINGE_BETWEEN_KINDS.some((candidate) => candidate.id === id)) return
    kindId.value = id
    error.value = null
  }

  function swap() {
    swapped.value = !swapped.value
    error.value = null
  }

  /** Whether the Hinge button can run: an edge is picked. */
  const canCommit = computed(() => armed.value && frame.value !== null)

  /**
   * Append the whole operation as one undoable step, select the result's side A, and end the
   * session. A refusal leaves the document as it was and the session open, with the reason shown.
   *
   * @returns {boolean} Whether it was appended.
   */
  function commit() {
    const placed = frame.value
    if (!armed.value || placed === null) return false
    error.value = null
    const raw = toRaw(documentStore.raw)
    /** @type {import('../core/hinge/between.js').HingeBetweenResult} */
    let result
    try {
      result = documentStore.batch(
        (append) => appendHingeBetween(raw, { kindId: kindId.value, aId: sideAId.value, bId: sideBId.value, frame: placed }, append),
        { origin: 'local', label: 'Hinge between' },
      )
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : String(caught)
      return false
    }
    cancel()
    selection.selectPart(result.resultId, result.partA)
    return true
  }

  /** @param {((pointMm: Vec3) => { x: number, y: number } | null) | null} fn */
  function setProjector(fn) {
    projector = fn
  }

  /**
   * Where a world point is on screen, in client pixels, or `null` (no view, or behind it).
   *
   * @param {Vec3} pointMm
   * @returns {{ x: number, y: number } | null}
   */
  function screenPointOf(pointMm) {
    return projector === null ? null : projector(pointMm)
  }

  // Anything that changes what the session was armed with ends it.
  watch(
    () => [...selection.ids],
    (ids) => {
      if (!armed.value) return
      if (ids.length !== 2 || !ids.includes(firstId.value) || !ids.includes(secondId.value)) cancel()
    },
  )
  watch(
    () => documentStore.version,
    (version) => {
      if (armed.value && version !== armedVersion) cancel()
    },
  )

  return {
    armed,
    firstId,
    secondId,
    sideAId,
    sideBId,
    kindId,
    kind,
    swapped,
    picked,
    hovered,
    error,
    edgeVersion,
    frame,
    canCommit,
    edgesOf,
    nameOf,
    arm,
    cancel,
    pick,
    hover,
    setKind,
    swap,
    commit,
    setProjector,
    screenPointOf,
  }
})
