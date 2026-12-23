// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Tilt test** session (TODO/ui-177): what the Operations toolbar's button arms, the panel
 * edits and the 3D view draws. UI state only: every angle and overlap comes from `core/tilt.js`,
 * in the kernel worker, and **nothing is ever written to the document**.
 *
 * - **Steps.** `'off'`, then `'edge'` (waiting for a tap on one of the body's straight edges), then
 *   `'tilt'` (the slider).
 * - **A slider event** writes one reused matrix, hands it to the view's pose listener and asks for a
 *   quick check. One check is in flight at a time; when it lands, the latest angle is asked next.
 * - **Release** (or a typed angle) asks the exact check, for the overlap solids and volumes.
 * - **Late answers** are dropped: by session (a new edge, Include plug clearance, leaving) and, for
 *   the exact check, by angle.
 * - **It ends** on Done, Cancel, Escape, a preview of the History, or any change to the document,
 *   which it says in a toast rather than check geometry that is gone.
 *
 * Geometry (edges, overlap solids, the preparation) is kept in plain variables, never reactive.
 *
 * @module stores/tiltTest
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef, toRaw, watch } from 'vue'

import { bodyPolygonsOf, featureEdgesOf } from '../core/hinge/edges.js'
import { boundsOf, hiddenNamesOf, isGroup } from '../core/kernel/group.js'
import { CLEARANCE_PREFIX } from '../core/kernel/overlap.js'
import { TILT_DEFAULT_RANGE_DEG, TiltCancelledError, checkTiltAngle, prepareTilt, releaseTilt, sweepTilt, tiltPose } from '../core/tilt.js'
import { hitsLine, liftingEdge, partKeyOf, tickRanges } from '../core/tiltReadout.js'
import { userReason } from '../core/userReason.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useTimelineStore } from './timeline.js'
import { useToastsStore } from './toasts.js'

/** @typedef {import('../core/hinge/edges.js').FeatureEdge} FeatureEdge */
/** @typedef {import('../core/tilt.js').TiltPreparation} TiltPreparation */
/** @typedef {import('../core/tilt.js').TiltHit} TiltHit */
/** @typedef {import('../core/tiltReadout.js').TickRange} TickRange */
/** @typedef {[number, number, number]} Vec3 */

export const useTiltTestStore = defineStore('tiltTest', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const timeline = useTimelineStore()
  const toasts = useToastsStore()

  /** @type {import('vue').Ref<'off' | 'edge' | 'tilt'>} */
  const step = ref('off')
  const movingId = ref('')
  const angleDeg = ref(0)
  const includeClearance = ref(false)
  /** @type {import('vue').Ref<'idle' | 'running' | 'done' | 'failed'>} */
  const sweepState = ref('idle')
  /** The angle {@link hits} was checked at, or `null` before the first answer. */
  const checkedAt = ref(/** @type {number | null} */ (null))
  /** @type {import('vue').ShallowRef<readonly TiltHit[]>} */
  const hits = shallowRef([])
  /** Overlap volume per part key, mm³, from the exact check. */
  const volumes = shallowRef(/** @type {ReadonlyMap<string, number>} */ (new Map()))
  /** @type {import('vue').ShallowRef<readonly TickRange[]>} */
  const ticks = shallowRef([])
  /** Bodies within reach that were not checked, by name. */
  const notChecked = shallowRef(/** @type {readonly string[]} */ ([]))
  /** The edge being tilted about, run so a positive angle lifts. */
  const edge = shallowRef(/** @type {{ fromMm: Vec3, toMm: Vec3 } | null} */ (null))
  /** The edge under a mouse in the picking step, an index into {@link edges}. */
  const hovered = ref(/** @type {number | null} */ (null))
  const error = ref(/** @type {string | null} */ (null))
  /** Bumped when the edge set changes, and when what is tinted or overlapping changes. */
  const edgeVersion = ref(0)
  const overlayVersion = ref(0)

  // Plain, never reactive: geometry, the kernel preparation and the request bookkeeping.
  /** @type {readonly FeatureEdge[]} */
  let edgeList = []
  /** @type {Vec3} */
  let centreMm = [0, 0, 0]
  /** @type {TiltPreparation | null} */
  let preparation = null
  /** @type {AbortController | null} */
  let abort = null
  let session = 0
  let armedVersion = -1
  /** Hidden parts that are not plug clearances: cutters and the like, never reported. */
  let ignored = /** @type {Set<string>} */ (new Set())
  /** @type {readonly any[]} */
  let overlaps = []
  /** The angle the exact answer on screen is for. */
  let exactAt = /** @type {number | null} */ (null)
  /** The angle an exact check is on its way for, so one release asks once. */
  let exactAsked = /** @type {number | null} */ (null)
  let quickBusy = false
  let quickAgain = false
  /** The one pose matrix a slider event writes. */
  const poseMatrix = new Float64Array(16)
  /** @type {((matrix: Float64Array) => void) | null} */
  let poseListener = null
  /** @type {((pointMm: Vec3) => { x: number, y: number } | null) | null} */
  let projector = null

  const rangeDeg = TILT_DEFAULT_RANGE_DEG

  /** The list's line. */
  const line = computed(() => {
    if (error.value !== null) return error.value
    if (checkedAt.value === null) return 'Checking…'
    return hitsLine({
      angleDeg: checkedAt.value,
      hits: hits.value,
      volumes: volumes.value,
      rangeDeg,
      neverHit: sweepState.value === 'done' && ticks.value.length === 0,
    })
  })

  /** @returns {readonly FeatureEdge[]} The tilting body's straight edges. */
  const edges = () => edgeList

  /** @param {string} id Whether the view must not draw this body: its copy stands in. */
  const hides = (id) => step.value === 'tilt' && movingId.value === id

  /** @returns {Vec3} The tilting body's box centre. */
  const centre = () => centreMm

  /** Forget the answers on screen. */
  function clearAnswers() {
    checkedAt.value = null
    exactAt = null
    exactAsked = null
    hits.value = []
    volumes.value = new Map()
    overlaps = []
    overlayVersion.value += 1
  }

  /** Drop everything in flight and let the worker forget the preparation. */
  function stop() {
    session += 1
    abort?.abort()
    abort = null
    if (preparation !== null) releaseTilt(preparation)
    preparation = null
    quickBusy = false
    quickAgain = false
    sweepState.value = 'idle'
    ticks.value = []
    notChecked.value = []
    error.value = null
    clearAnswers()
  }

  /**
   * Start on one body: find its straight edges and wait for a tap.
   *
   * @param {string} id
   */
  function arm(id) {
    const body = toRaw(documentStore.raw)
      .bodies()
      .find((candidate) => candidate.id === id)
    if (body === undefined) return
    stop()
    const [min, max] = boundsOf(body.geometry)
    centreMm = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
    edgeList = featureEdgesOf(bodyPolygonsOf(body.geometry))
    movingId.value = id
    armedVersion = documentStore.version
    angleDeg.value = 0
    includeClearance.value = false
    edge.value = null
    hovered.value = null
    step.value = 'edge'
    edgeVersion.value += 1
  }

  /** Leave. Nothing was written, so there is nothing to take back. */
  function cancel() {
    if (step.value === 'off') return
    stop()
    step.value = 'off'
    movingId.value = ''
    edge.value = null
    hovered.value = null
    edgeList = []
    edgeVersion.value += 1
  }

  /** Back to picking the edge. */
  function changeEdge() {
    if (step.value !== 'tilt') return
    stop()
    edge.value = null
    angleDeg.value = 0
    step.value = 'edge'
  }

  /**
   * Tilt about one of {@link edges}.
   *
   * @param {number} index
   */
  function pick(index) {
    const picked = edgeList[index]
    if (step.value !== 'edge' || picked === undefined) return
    hovered.value = null
    edge.value = liftingEdge(picked, centreMm)
    angleDeg.value = 0
    step.value = 'tilt'
    void prepare()
  }

  /**
   * `TODO/ui-206`: start straight on one edge at an angle, for the tipping panel's **Tilt it**. The
   * index is into {@link edges}, which is the order `describe_body`'s edge ids number (`e<index>-…`).
   * The picked edge is run so a positive angle lifts the part ({@link liftingEdge}), which is the way a
   * part tips over that edge, so the angle is taken by its size and held to the range.
   *
   * @param {string} id
   * @param {number} index
   * @param {number} degrees
   */
  function armAt(id, index, degrees) {
    arm(id)
    if (step.value !== 'edge') return
    if (edgeList[index] === undefined) {
      cancel()
      return
    }
    pick(index)
    setAngle(Math.abs(degrees))
    release()
  }

  /** @param {number | null} index */
  function hover(index) {
    hovered.value = index
  }

  /** Hidden parts of the checked bodies that Include plug clearance must not bring in. */
  function hiddenNonClearance() {
    const keys = new Set()
    for (const body of toRaw(documentStore.raw).bodies()) {
      if (!isGroup(body.geometry)) continue
      for (const part of hiddenNamesOf(body.geometry)) {
        if (!part.startsWith(CLEARANCE_PREFIX)) keys.add(partKeyOf({ id: body.id, part }))
      }
    }
    return keys
  }

  /** Prepare the tilt, check the current angle, then sweep the range for the tick marks. */
  async function prepare() {
    stop()
    const mine = session
    const about = edge.value
    if (about === null) return
    const controller = new AbortController()
    abort = controller
    sweepState.value = 'running'
    try {
      const prepared = await prepareTilt(toRaw(documentStore.raw), movingId.value, about, { includeHidden: includeClearance.value, signal: controller.signal })
      if (mine !== session) {
        releaseTilt(prepared)
        return
      }
      preparation = prepared
      ignored = hiddenNonClearance()
      notChecked.value = prepared.notChecked.map((body) => body.name)
      requestQuick()
      release()
      const sweep = await sweepTilt(prepared, { signal: controller.signal })
      if (mine !== session) return
      ticks.value = tickRanges(sweep, ignored)
      sweepState.value = 'done'
    } catch (caught) {
      if (caught instanceof TiltCancelledError || mine !== session) return
      sweepState.value = 'failed'
      error.value = userReason(caught instanceof Error ? caught.message : String(caught))
    }
  }

  /**
   * Show these parts as hit at an angle.
   *
   * @param {number} at
   * @param {readonly TiltHit[]} found
   */
  function applyHits(at, found) {
    const next = found.filter((hit) => !ignored.has(partKeyOf(hit)))
    const same = next.length === hits.value.length && next.every((hit, i) => partKeyOf(hit) === partKeyOf(hits.value[i]))
    checkedAt.value = at
    hits.value = next
    if (!same) overlayVersion.value += 1
  }

  /** Ask which parts are hit at the current angle, one request at a time. */
  function requestQuick() {
    if (preparation === null) return
    if (quickBusy) {
      quickAgain = true
      return
    }
    quickBusy = true
    const mine = session
    const at = angleDeg.value
    checkTiltAngle(preparation, at)
      .then((check) => {
        // The exact answer for this angle, if it got here first, says more.
        if (mine === session && exactAt !== at) applyHits(at, check.hits)
      })
      .catch((caught) => {
        if (mine === session && !(caught instanceof TiltCancelledError)) error.value = userReason(caught.message)
      })
      .finally(() => {
        if (mine !== session) return
        quickBusy = false
        if (quickAgain) {
          quickAgain = false
          requestQuick()
        }
      })
  }

  /** The thumb is let go: the exact overlap, in solids and mm³. */
  function release() {
    if (preparation === null) return
    const mine = session
    const at = angleDeg.value
    if (at === exactAsked) return
    exactAsked = at
    checkTiltAngle(preparation, at, { mode: 'exact' })
      .then((check) => {
        if (mine !== session || at !== angleDeg.value) return
        exactAt = at
        const found = (check.overlaps ?? []).filter((overlap) => !ignored.has(partKeyOf(overlap.b)))
        overlaps = found
        /** @type {Map<string, number>} */
        const sizes = new Map()
        for (const overlap of found) {
          const key = partKeyOf(overlap.b)
          sizes.set(key, (sizes.get(key) ?? 0) + overlap.volumeMm3)
        }
        volumes.value = sizes
        applyHits(at, check.hits)
        overlayVersion.value += 1
      })
      .catch((caught) => {
        if (mine === session && !(caught instanceof TiltCancelledError)) error.value = userReason(caught.message)
      })
  }

  /**
   * Turn the copy. Called per slider event.
   *
   * @param {number} degrees Held to the range.
   */
  function setAngle(degrees) {
    const about = edge.value
    if (step.value !== 'tilt' || about === null || !Number.isFinite(degrees)) return
    const next = Math.min(rangeDeg[1], Math.max(rangeDeg[0], degrees))
    if (next === angleDeg.value) return
    angleDeg.value = next
    poseListener?.(tiltPose(about, next, poseMatrix))
    // The solids drawn are the last angle's: they go at once, the tint follows the quick check.
    exactAt = null
    exactAsked = null
    if (overlaps.length > 0) {
      overlaps = []
      volumes.value = new Map()
      overlayVersion.value += 1
    }
    requestQuick()
  }

  /** @param {boolean} on Also check hidden plug clearances. */
  function setIncludeClearance(on) {
    if (includeClearance.value === on) return
    includeClearance.value = on
    if (step.value === 'tilt') void prepare()
  }

  /** @param {{ fromDeg: number, toDeg: number }} range Go to the middle of a hit. */
  function jumpTo(range) {
    setAngle(Math.round(((range.fromDeg + range.toDeg) / 2) * 10) / 10)
    release()
  }

  /** The parts to tint whole: each hit fixed part's own solid. */
  function tintParts() {
    const bodies = toRaw(documentStore.raw).bodies()
    /** @type {{ key: string, solid: any, clearance: boolean }[]} */
    const parts = []
    for (const hit of hits.value) {
      const geometry = bodies.find((body) => body.id === hit.id)?.geometry
      if (geometry === undefined) continue
      const solid = hit.part === undefined ? geometry : /** @type {any} */ (geometry).parts?.[hit.part]
      if (solid !== undefined) parts.push({ key: partKeyOf(hit), solid, clearance: hit.clearance === true })
    }
    return parts
  }

  /** @returns {any[]} The exact overlaps' solids, world space. */
  const overlapSolids = () => overlaps.map((overlap) => overlap.geometry)

  /**
   * A point inside the first exact overlap (the mean of its corners), for the specs.
   *
   * @returns {Vec3 | null}
   */
  function overlapPointMm() {
    const solid = overlaps[0]?.geometry
    if (solid === undefined) return null
    /** @type {Vec3} */
    const sum = [0, 0, 0]
    let count = 0
    for (const polygon of bodyPolygonsOf(solid)) {
      for (const vertex of polygon) {
        sum[0] += vertex[0]
        sum[1] += vertex[1]
        sum[2] += vertex[2]
        count += 1
      }
    }
    return count === 0 ? null : [sum[0] / count, sum[1] / count, sum[2] / count]
  }

  /** @param {((matrix: Float64Array) => void) | null} listener The view's copy. */
  function setPoseListener(listener) {
    poseListener = listener
  }

  /** @param {((pointMm: Vec3) => { x: number, y: number } | null) | null} fn */
  function setProjector(fn) {
    projector = fn
  }

  /**
   * Where a world point is on screen, in client pixels, or `null` (no view, or behind it). The e2e
   * specs find an edge with it, the way a person finds one by eye.
   *
   * @param {Vec3} pointMm
   */
  const screenPointOf = (pointMm) => (projector === null ? null : projector(pointMm))

  // A change to the model ends the test: what was checked is gone. Watched before the selection,
  // so a delete ends it here rather than being "re-selected" below.
  watch(
    () => documentStore.version,
    (version) => {
      if (step.value === 'off' || version === armedVersion) return
      cancel()
      toasts.show({ key: 'tilt-changed', testid: 'tilt-changed', text: 'The model changed; start the Tilt test again' })
    },
  )
  // The tilting body stays selected while the test is open.
  watch(
    () => [...selection.ids],
    (ids) => {
      if (step.value === 'off' || (ids.length === 1 && ids[0] === movingId.value)) return
      if (documentStore.version === armedVersion) selection.select(movingId.value)
    },
  )
  watch(
    () => timeline.previewing,
    (previewing) => {
      if (previewing) cancel()
    },
  )

  return {
    step,
    movingId,
    angleDeg,
    includeClearance,
    sweepState,
    hits,
    ticks,
    notChecked,
    edge,
    hovered,
    error,
    edgeVersion,
    overlayVersion,
    line,
    rangeDeg,
    edges,
    hides,
    centre,
    arm,
    armAt,
    cancel,
    changeEdge,
    pick,
    hover,
    setAngle,
    release,
    setIncludeClearance,
    jumpTo,
    tintParts,
    overlapSolids,
    overlapPointMm,
    setPoseListener,
    setProjector,
    screenPointOf,
  }
})
