// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * **Show collisions** (`TODO/ui-178`): the setting, and what a move currently runs into. UI state
 * only: every answer comes from `core/collision.js`, and **nothing is ever written to the document**.
 *
 * - **While dragging** (a gizmo handle, or a primitive's placement preview) the pose is copied into
 *   a reused array, and at most every {@link COLLISION_INTERVAL_MS} the latest one is checked: boxes
 *   first, then the kernel worker. What it touches is tinted whole.
 * - **On release, or a typed position**, the exact overlap is asked for, drawn, and named by the
 *   chip. It goes away with the next selection change, any other change to the model, or the switch.
 * - **Other checks keep their own red.** While the Tilt test is open nothing is drawn here, and
 *   while the Overlap check is open the solids it already draws are left to it.
 *
 * Geometry and poses are kept in plain variables.
 *
 * @module stores/collisionWatch
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef, toRaw, watch } from 'vue'

import { collisionLabel, createCollisionChannel, nearbyBodies, posedBoxInto } from '../core/collision.js'
import { workerGeometryKey } from '../core/kernel/evaluationClient.js'
import { boundsOf, isGroup } from '../core/kernel/group.js'
import { MAX_OVERLAP_BODIES, OverlapCancelledError } from '../core/overlap.js'
import { isBodyDrawn, isPartDrawn } from '../core/visibility.js'
import { useDocumentStore } from './document.js'
import { useOverlapCheckStore } from './overlapCheck.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTiltTestStore } from './tiltTest.js'
import { useTimelineStore } from './timeline.js'

/** The least time between two checks while dragging, ms. */
export const COLLISION_INTERVAL_MS = 100

const STORAGE_KEY = 'warpcad.showCollisions'
/** The id a placement preview is checked under: it is not in the model yet. */
const PREVIEW_ID = '__preview'

/** @typedef {import('../core/collision.js').CollisionBody & { box: number[] }} SceneBody */
/** @typedef {import('../core/kernel/overlap.js').Hit} Hit */

/** @returns {boolean} On unless it was switched off on this device. */
function readStoredOn() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

/** @param {any} geometry @returns {number[]} `[minX, minY, minZ, maxX, maxY, maxZ]`. */
function boxOf(geometry) {
  const [min, max] = boundsOf(geometry)
  return [...min, ...max]
}

export const useCollisionWatchStore = defineStore('collisionWatch', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const timeline = useTimelineStore()
  const sketchEditor = useSketchEditorStore()
  const tiltTest = useTiltTestStore()
  const overlapCheck = useOverlapCheckStore()
  const channel = createCollisionChannel()

  const on = ref(readStoredOn())
  /** The chip's sentence, or `''`. */
  const chip = ref('')
  /** @type {import('vue').ShallowRef<readonly string[]>} What is tinted, by name. */
  const tinted = shallowRef([])
  /** Bumped when the parts to tint change. */
  const tintsVersion = ref(0)
  /** Bumped when the solids to draw change. */
  const solidsVersion = ref(0)

  // Plain, never reactive.
  /** @type {{ key: string, solid: any, clearance: boolean }[]} */
  let tintList = []
  /** @type {Hit[]} */
  let hitList = []
  /** @type {SceneBody[]} */
  let scene = []
  let sceneVersion = -1
  /** @type {SceneBody | null} The body under the pointer, while a drag runs. */
  let moving = null
  const pose = new Float64Array(16)
  const askedPose = new Float64Array(16)
  const movingBox = new Float64Array(6)
  /** @type {any} */
  let timer = 0
  let askedAtMs = -Infinity
  /** Bumped when a drag starts or ends: an answer for another drag is dropped. */
  let gesture = 0
  /** A drag check is with the worker: the next waits for it, so none piles up behind it. */
  let busy = false
  let release = 0
  let checkedVersion = -1
  let checkedSelection = ''

  /** Nothing is checked while the switch is off, or while the view is not the live model. */
  const away = () => !on.value || timeline.previewing || sketchEditor.active

  /** The bodies on screen, with their boxes: rebuilt only when the document has changed. */
  function sceneBodies() {
    if (sceneVersion === documentStore.version) return scene
    sceneVersion = documentStore.version
    scene = []
    for (const body of toRaw(documentStore.raw).bodies()) {
      if (!isBodyDrawn(body)) continue
      const geometry = /** @type {any} */ (body.geometry)
      /** @type {string | undefined} */
      let pieces
      if (isGroup(geometry) && (body.viewHiddenParts?.length ?? 0) > 0) {
        pieces = geometry.names.filter((name) => isPartDrawn(body, name)).join(',')
        if (pieces === '') continue
      }
      scene.push({ id: body.id, name: body.name, geometry, box: boxOf(geometry), ...(pieces === undefined ? {} : { pieces }) })
    }
    return scene
  }

  /** @param {readonly Hit[]} hits Tint what these name, whole. */
  function showTints(hits) {
    const next = new Map()
    const names = new Set()
    for (const { b } of hits) {
      const body = scene.find((candidate) => candidate.id === b.id)
      if (body === undefined) continue
      const solid = b.part === undefined ? body.geometry : body.geometry.parts[b.part]
      const key = workerGeometryKey(solid)
      next.set(key, { key, solid, clearance: false })
      names.add(b.part === undefined ? b.name : `${b.name} › ${b.part}`)
    }
    if (next.size === tintList.length && tintList.every((part) => next.has(part.key))) return
    tintList = [...next.values()]
    tinted.value = [...names]
    tintsVersion.value += 1
  }

  /** @param {readonly Hit[]} hits The exact answer. */
  function showHits(hits) {
    if (hits.length === 0 && hitList.length === 0) return
    hitList = [...hits]
    chip.value = collisionLabel(hits)
    solidsVersion.value += 1
  }

  /** Put the released move's red away. */
  function clearResult() {
    release += 1
    showHits([])
  }

  /** Stop following a drag. */
  function dragEnd() {
    clearTimeout(timer)
    timer = 0
    gesture += 1
    moving = null
    showTints([])
  }

  /** Check the latest pose of the drag in progress. */
  async function check() {
    timer = 0
    const body = moving
    // Nothing to do while one is out: it asks again for whatever the pose is by then.
    if (body === null || busy) return
    // A preview snapped to the same step has nothing new to say.
    if (pose.every((value, index) => value === askedPose[index])) return
    askedPose.set(pose)
    askedAtMs = performance.now()
    posedBoxInto(body.box, pose, movingBox)
    const others = nearbyBodies([movingBox], sceneBodies().filter((other) => other.id !== body.id), MAX_OVERLAP_BODIES - 1)
    if (others.length === 0) {
      showTints([])
      return
    }
    const at = gesture
    busy = true
    try {
      const hits = await channel.request({ moving: [body], others, poses: { [body.id]: Array.from(askedPose) } })
      if (at === gesture) showTints(hits)
    } catch (error) {
      if (!(error instanceof OverlapCancelledError)) console.warn('collision check failed', error)
    } finally {
      busy = false
      if (moving !== null) schedule()
    }
  }

  function schedule() {
    if (timer !== 0) return
    timer = setTimeout(check, Math.max(0, COLLISION_INTERVAL_MS - (performance.now() - askedAtMs)))
  }

  /** @param {SceneBody} body A new drag: the last move's red goes. */
  function follow(body) {
    clearResult()
    gesture += 1
    moving = body
    askedPose.fill(0)
  }

  /**
   * A gizmo drag has posed a body. Allocates nothing after the first move of a drag.
   *
   * @param {string} bodyId
   * @param {ArrayLike<number>} matrix The preview's rigid 4×4, column-major.
   */
  function dragPose(bodyId, matrix) {
    if (away()) return
    if (moving === null || moving.id !== bodyId) {
      const body = sceneBodies().find((candidate) => candidate.id === bodyId)
      if (body === undefined) return
      follow(body)
    }
    pose.set(matrix)
    schedule()
  }

  /**
   * A primitive's placement preview has moved.
   *
   * @param {any} geometry The previewed solid or group, built at the origin; the same object while
   *   the shape is the same.
   * @param {number} xMm
   * @param {number} yMm
   * @param {number} zMm
   */
  function previewPose(geometry, xMm, yMm, zMm) {
    if (away()) return
    if (moving === null || moving.geometry !== geometry) follow({ id: PREVIEW_ID, name: 'Preview', geometry, box: boxOf(geometry) })
    pose.fill(0)
    pose[0] = pose[5] = pose[10] = pose[15] = 1
    pose[12] = xMm
    pose[13] = yMm
    pose[14] = zMm
    schedule()
  }

  /**
   * A move has been committed (a released drag, a typed number, a drop): find and draw the exact
   * overlap.
   *
   * @param {readonly string[]} ids The bodies that moved.
   */
  async function moved(ids) {
    dragEnd()
    clearResult()
    if (away()) return
    checkedVersion = documentStore.version
    checkedSelection = selection.ids.join('\n')
    const bodies = sceneBodies()
    const movers = bodies.filter((body) => ids.includes(body.id))
    if (movers.length === 0) return
    const others = nearbyBodies(
      movers.map((body) => body.box),
      bodies.filter((body) => !ids.includes(body.id)),
      Math.max(1, MAX_OVERLAP_BODIES - movers.length),
    )
    if (others.length === 0) return
    const mine = release
    try {
      const hits = await channel.request({ moving: movers, others, geometry: true })
      // The Tilt test draws its own red; a typed move closes it, so this is asked of it now.
      if (mine !== release || away() || tiltTest.step !== 'off') return
      showHits(hits)
    } catch (error) {
      if (!(error instanceof OverlapCancelledError)) console.warn('collision check failed', error)
    }
  }

  /** @returns {{ key: string, solid: any, clearance: boolean }[]} The parts to tint. */
  const tintParts = () => tintList

  /** @returns {any[]} The overlap solids to draw, world space. */
  function solids() {
    const covered = overlapCheck.open ? overlapCheck.operands() : []
    return hitList.filter((hit) => !(covered.includes(hit.a.id) && covered.includes(hit.b.id))).map((hit) => hit.geometry)
  }

  /** @param {boolean} next The ⚙ menu's switch, remembered on this device. */
  function setOn(next) {
    on.value = next
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // Remembered for this session in memory; just not across reloads.
    }
    if (!next) {
      dragEnd()
      clearResult()
    }
  }

  watch(
    () => documentStore.version,
    (version) => {
      if (version !== checkedVersion) clearResult()
    },
  )
  watch(
    () => selection.ids.join('\n'),
    (ids) => {
      if (ids !== checkedSelection) clearResult()
    },
  )
  watch(
    () => timeline.previewing || sketchEditor.active || tiltTest.step !== 'off',
    (other) => {
      if (!other) return
      dragEnd()
      clearResult()
    },
  )
  watch(
    () => overlapCheck.open,
    () => {
      if (hitList.length > 0) solidsVersion.value += 1
    },
  )

  return {
    on: computed(() => on.value),
    chip,
    tinted,
    tintsVersion,
    solidsVersion,
    setOn,
    dragPose,
    dragEnd,
    previewPose,
    moved,
    tintParts,
    solids,
  }
})
