// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The UI's handle on the document.
 *
 * Deliberately thin. CLAUDE.md is explicit that Pinia holds **UI state only** and
 * that document state "lives wherever the document/sync decision lands, never
 * mirrored into Pinia". So the real log lives in `src/core/document.js` as a plain,
 * non-reactive value, and this store holds only what a component needs to *react*
 * to: a version counter and a small plain-data summary of the placed bodies.
 *
 * What is emphatically **not** reactive here is geometry. `bodies()` returns
 * kernel solids with multi-thousand-element vertex arrays, and CLAUDE.md's
 * Performance section calls Vue deep-reactivity over those a performance bug — so
 * geometry is only ever read imperatively, through {@link useDocumentStore}'s
 * `raw` handle, by the renderer.
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { RENAME_PART_OP, createDocument } from '../core/document.js'
import { applyMergeUndo } from '../core/mergeUndo.js'
import { appendRepeat as appendRepeatRecord, detachRepeat as detachRepeatRecords } from '../core/repeat.js'
import { DEFAULT_RESOLUTION } from '../core/kernel/tessellation.js'
import {
  createEvaluationChannel,
  evaluationWorkerAvailable,
  forgetWorkerGeometry,
  noteWorkerHolds,
  noteWorkerLost,
  workerGeometryKey,
  workerHoldsGeometry,
} from '../core/kernel/evaluationClient.js'
import { boundsOf, hardwareOf, hasNamedParts, hiddenNamesOf, isGroup, keyNamesOf, rememberCombined } from '../core/kernel/group.js'
import { cachedMeasurementOf, measureGeometry, rememberMeasurement } from '../core/kernel/measure.js'
import { PREBUILT_BOOLEAN_OPS, rememberPrebuiltBoolean } from '../core/kernel/index.js'
import { packGeometry, packGeometryInSlices, unpackGeometry } from '../core/kernel/transport.js'
import { promptIndex as buildPromptIndex } from '../core/prompt.js'
import { useAlignReferenceStore } from './alignReference.js'
import { useColorPreviewStore } from './colorPreview.js'
import { useSelectionStore } from './selection.js'

/** @typedef {import('../core/document.js').Body} Body */
/** @typedef {import('../core/kernel/registry.js').OpRecord} OpRecord */

/**
 * @typedef {object} BodySummary
 * @property {string} id
 * @property {string} name
 * @property {string} op
 * @property {Record<string, any>} params What the body *is* (`Body.params`) — plain JSON,
 *   added by `TODO/ui-038` so the Bill of Materials can group bodies by spec without
 *   reaching into the raw document.
 * @property {[number, number, number]} center Millimetres, Z-up.
 * @property {[[number, number, number], [number, number, number]]} bounds
 *   World-axis-aligned `[min, max]`, millimetres — added by `TODO/ui-027`,
 *   keeping the two corners `center` was already averaging away rather than
 *   discarding them.
 * @property {number | null} volumeMm3 Also added by `TODO/ui-027`: a rim fillet/
 *   chamfer deliberately leaves `bounds` unchanged (`fillet.js`'s own module
 *   doc and `fillet.spec.js`'s "leaves the bounding box alone" case), so this
 *   is what an e2e spec actually checks to confirm rim material was removed.
 *   **`null` while a composite body's volume is still being measured** by the
 *   evaluation worker (`TODO/core-029`): it needs a kernel union, which no longer
 *   runs on the main thread. Never a guess — absent until it is known.
 * @property {import('../core/document.js').ColorOverride[]} [colorOverrides] The
 *   body's user colour overrides (`TODO/ui-037`), as `Body.colorOverrides` reports
 *   them — absent when it has none. Plain JSON, so it is safe in this summary.
 * @property {string[]} partNames The body's **visible** named parts in group order, or
 *   `[]` for a bare solid (`TODO/ui-042`). Non-empty exactly when the body is drawn
 *   part-by-part (`hasNamedParts` — the condition `createBodyObject` uses), which is what
 *   makes it a composite the Objects list can expand and a boolean can address.
 * @property {string[]} hiddenPartNames Parts that exist in the group but are absent from
 *   `names` — a tap-clearance solid, a Raspberry Pi's mounting holes. Still addressable
 *   (`pieces` resolves against every part), which is exactly why the Objects list shows
 *   them. `[]` whenever {@link BodySummary.partNames} is.
 * @property {import('../core/repeat.js').RepeatInfo} [repeat] `TODO/core-061`: a repeat
 *   body's source, seed, targets and member states, as `Body.repeat` reports them — what the
 *   BOM counts members by. Plain JSON. Absent on every other body.
 * @property {true} [viewHidden] `TODO/ui-089`: the user hid this body in the view, as
 *   `Body.viewHidden` reports it. Absent when shown. Read it through `src/core/visibility.js`
 *   (`isBodyDrawn`, `isPartDrawn`, `eyeStateOf`), never by hand.
 * @property {string[]} [viewHiddenParts] `TODO/ui-089`: the parts the user hid, as
 *   `Body.viewHiddenParts` reports them. Absent when none. Not {@link BodySummary.hiddenPartNames},
 *   which are a recipe's own helper parts.
 * @property {string[]} [keyPartNames] `TODO/core-075`: the split key parts among
 *   {@link BodySummary.partNames}. Absent when none.
 * @property {import('../core/kernel/group.js').HardwareItem[]} [hardware] `TODO/core-075`: what a
 *   split body needs bought (steel pins, filament) — what the Bill of materials lists. Absent when none.
 */
/**
 * A body's measurements as far as they are known **right now**, without running a
 * kernel union on the main thread (`TODO/core-029`).
 *
 * - Already measured (by the worker, or earlier here): the cached answer. The cache is
 *   keyed by geometry object, and every kernel value is immutable, so an unchanged
 *   body is never measured twice — the reason a drag-place of one Cube no longer
 *   re-measures every Raspberry Pi already on the plate.
 * - A bare solid, or no worker to defer to: measured on the spot, exactly as before
 *   `core-029`. A bare solid's volume involves no union, and without a worker there is
 *   nowhere else for the work to go.
 * - A composite, with a worker: the box now (`boundsOf` needs no union), the volume
 *   `null` until the worker's answer lands — see {@link requestMeasurements}.
 *
 * @param {Body['geometry']} geometry
 * @returns {{ bounds: import('../core/kernel/group.js').BoundsMm, volumeMm3: number | null }}
 */
function measurementNow(geometry) {
  const cached = cachedMeasurementOf(geometry)
  if (cached) return cached
  if (!isGroup(geometry) || !evaluationWorkerAvailable()) {
    const measured = measureGeometry(geometry)
    rememberMeasurement(geometry, measured)
    return measured
  }
  return { bounds: boundsOf(geometry), volumeMm3: null }
}

/**
 * Send every body whose measurement is still unknown to the evaluation worker, and
 * call `onLanded` once the answer is in the cache.
 *
 * Only the bodies still waiting are sent — typically the one just placed or moved — and
 * a request on the same channel supersedes this one if the document changes again
 * before the worker starts it (the channel's generation rule, `evaluationClient.js`).
 * A superseded answer is simply dropped: the newer request carries every body that is
 * still waiting, so nothing is lost by ignoring it.
 *
 * @param {readonly Body[]} list
 * @param {import('../core/kernel/evaluationClient.js').EvaluationChannel} channel
 * @param {() => void} onLanded
 * @param {boolean} [keep] Have the worker keep what it unpacked, so a cut of these bodies names them
 *   instead of sending them (`TODO/core-086`). The live scene only: a timeline preview's bodies are
 *   never cut, and would push the scene's out of the worker's bounded cache.
 */
function requestMeasurements(list, channel, onLanded, keep = false) {
  const waiting = list
    .map((body) => body.geometry)
    .filter((geometry) => isGroup(geometry) && !cachedMeasurementOf(geometry))
  if (waiting.length === 0 || !evaluationWorkerAvailable()) return
  // Packed for this one request, so its buffers are handed over rather than copied (TODO/core-085).
  const keys = keep ? waiting.map((geometry) => workerGeometryKey(geometry)) : undefined
  const job = () => /** @type {const} */ ({ kind: 'measure', bodies: waiting.map((geometry) => packGeometry(geometry, { planes: true })), ...(keys === undefined ? {} : { keys }) })
  channel.request(job(), { transfer: true, repack: job }).then(
    (outcome) => {
      if (outcome.superseded || outcome.result.kind !== 'measure') return
      if (keys !== undefined) noteWorkerHolds(keys.filter((_, index) => outcome.result.kind === 'measure' && outcome.result.measurements[index]?.error === undefined))
      outcome.result.measurements.forEach((measured, index) => {
        const geometry = waiting[index]
        // TODO/core-079: the union the worker measured on, kept for a later cut with this body,
        // so a whole multi-part model as a Subtract cutter is not unioned here again.
        if (measured.combined !== undefined) {
          rememberCombined(/** @type {import('../core/kernel/group.js').Group} */ (geometry), /** @type {any} */ (unpackGeometry(measured.combined)))
        }
        rememberMeasurement(
          geometry,
          measured.error === undefined && measured.bounds && measured.volumeMm3 !== undefined
            ? { bounds: measured.bounds, volumeMm3: measured.volumeMm3 }
            : // Unmeasurable (a group with nothing visible). Before `core-029` that threw
              // out of `refresh()` and took the whole UI with it; now it reads as NaN.
              { bounds: boundsOf(geometry), volumeMm3: Number.NaN }
        )
      })
      onLanded()
    },
    (error) => {
      console.error('evaluation worker refused a measure job', error)
    }
  )
}

/**
 * A yield between slices of main-thread work that lets a frame paint, and every task already
 * due run, before the next slice (`TODO/core-085`). A bare zero-delay timer is not enough: a
 * chain of them stays ahead of other timers in the queue, so three or four 4 ms slices ran back
 * to back and a dense pair's click still read as a 20 ms gap. With no frames at all (Node, in the
 * unit suite) it is a plain zero-delay timer; in a hidden tab, whose frames stop, it waits 50 ms
 * at most.
 *
 * @returns {Promise<void>}
 */
function afterNextPaint() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0)
      return
    }
    let settled = false
    const go = () => {
      if (settled) return
      settled = true
      setTimeout(resolve, 0)
    }
    requestAnimationFrame(go)
    setTimeout(go, 50)
  })
}

/**
 * A split body's key parts and bought hardware (`TODO/core-075`), only when it has any — so
 * every other body's summary keeps exactly the shape it had.
 *
 * @param {unknown} geometry
 * @returns {{ keyPartNames?: string[], hardware?: import('../core/kernel/group.js').HardwareItem[] }}
 */
function hardwareAndKeys(geometry) {
  const keys = keyNamesOf(geometry)
  const hardware = hardwareOf(geometry)
  return { ...(keys.length > 0 ? { keyPartNames: keys } : {}), ...(hardware.length > 0 ? { hardware } : {}) }
}

/**
 * One evaluated body as the plain, non-geometry summary the DOM and the specs
 * read.
 *
 * Exported since `TODO/ui-032`, which needs the *previewed* document summarised
 * the same way the live one is. Sharing the function rather than the shape is
 * the point: two mappings would let the scene list and the preview disagree
 * about what a body's centre is, and "the readout contradicts the picture" is
 * the failure class this project's Verification section exists for.
 *
 * @param {import('../core/document.js').Body} body
 * @returns {BodySummary}
 */
export function summarizeBody(body) {
  // Measured off the evaluated geometry, not read out of the creation record's
  // `center` param. Once a body can be *moved* (`ui-012`), that param stops
  // describing where the body is — it is where the body was first dropped — and
  // this summary is what the scene list announces and what specs assert a
  // placement against. Same measurement, and the same reasoning, as
  // `src/core/inspector.js`'s Transform section.
  const geometry = body.geometry
  const { bounds, volumeMm3 } = measurementNow(geometry)
  const [min, max] = bounds
  const composite = hasNamedParts(geometry)
  return {
    id: body.id,
    name: body.name,
    op: body.op,
    params: body.params,
    center: /** @type {[number, number, number]} */ ([
      (min[0] + max[0]) / 2,
      (min[1] + max[1]) / 2,
      (min[2] + max[2]) / 2,
    ]),
    bounds: /** @type {[[number, number, number], [number, number, number]]} */ ([min, max]),
    volumeMm3,
    ...(body.colorOverrides !== undefined ? { colorOverrides: body.colorOverrides } : {}),
    partNames: composite ? [...geometry.names] : [],
    hiddenPartNames: composite ? [...hiddenNamesOf(geometry)] : [],
    ...hardwareAndKeys(geometry),
    ...(body.repeat !== undefined ? { repeat: body.repeat } : {}),
    ...(body.viewHidden === true ? { viewHidden: body.viewHidden } : {}),
    ...(body.viewHiddenParts !== undefined ? { viewHiddenParts: [...body.viewHiddenParts] } : {}),
  }
}

export const useDocumentStore = defineStore('document', () => {
  // Plain and non-reactive on purpose — see the module comment. A brand-new document
  // starts at the default design resolution (Normal, `TODO/core-035`); a loaded one takes
  // whatever its file says, which is Legacy for a file saved before the setting existed.
  // `publishesUserParts` (`TODO/core-037`): this is *the* open project, so the user-part
  // definitions it carries are the registry's project layer.
  const raw = createDocument({ resolution: DEFAULT_RESOLUTION, publishesUserParts: true })

  const version = ref(0)
  /** @type {import('vue').ShallowRef<BodySummary[]>} */
  const bodies = shallowRef(/** @type {BodySummary[]} */ ([]))
  /**
   * `TODO/ui-052`: bodies a condition is keeping out of the fold. Plain data (ids, names
   * and the condition's words — no geometry), refreshed with everything else, so the
   * object list can show them greyed and selectable.
   *
   * @type {import('vue').ShallowRef<import('../core/document.js').InactiveBody[]>}
   */
  const inactiveBodies = shallowRef(/** @type {import('../core/document.js').InactiveBody[]} */ ([]))

  /**
   * Whether each control is enabled, and what it says it will do — the two
   * things `HistoryControls.vue` reads (`TODO/data-003`).
   *
   * Plain refs updated in {@link refresh} rather than `computed`s over `raw`,
   * because `raw` is deliberately non-reactive (see the module comment): a
   * computed reading `raw.canUndo()` would never re-evaluate.
   */
  const canUndo = ref(false)
  const canRedo = ref(false)
  const undoLabel = ref('')
  const redoLabel = ref('')
  /**
   * The design resolution (`TODO/core-035`), mirrored off `raw` in {@link refresh} for the
   * same reason as the refs above: `raw` is deliberately non-reactive.
   */
  const resolution = ref(raw.resolution())
  /**
   * The project's standing instructions (`TODO/ai-003`), mirrored off `raw` in
   * {@link refresh} like {@link resolution}. Untrusted text when it came with a file: render
   * it as text only, never markup.
   */
  const standingInstructions = ref(raw.standingInstructions())
  /**
   * The printer's build volume (`TODO/io-007`), mirrored off `raw` in {@link refresh} like
   * {@link standingInstructions}. A fresh plain object each refresh — three numbers.
   */
  const buildVolume = ref(raw.buildVolume())
  /**
   * The project's description for people (`TODO/io-023`), mirrored off `raw` in {@link refresh}.
   * Shown only through `DescriptionText.vue`, which renders the Markdown subset as elements with
   * text content — never markup.
   */
  const description = ref(raw.description())
  /**
   * The project's **stored** AI step limit (`TODO/ai-033`), mirrored off `raw` in {@link refresh}.
   * What the transports use is `stores/aiLimit.js`'s effective value, never this one directly.
   */
  const aiRecordsPerTurn = ref(raw.aiRecordsPerTurn())
  /**
   * Bumped each time a whole document is *loaded* (autosave restore, Open) as
   * opposed to edited. The viewport frames the camera on it: a loaded project
   * whose geometry sits outside the default view would otherwise read as an empty
   * scene — the same class of defect as the second attempt's "too dark to see
   * anything" (`interaction-model-qa.md` §10). Edits deliberately do not move it.
   */
  const loadRevision = ref(0)
  /**
   * Bumped when measurements land from the evaluation worker (`TODO/core-029`), so a
   * computed that summarises bodies — the timeline preview's — re-reads the cache.
   */
  const measureRevision = ref(0)
  /**
   * `TODO/ui-092`: which live bodies each prompt made, changed or went into, and each body's
   * prompts (`core/prompt.js` `promptIndex`). Built once per document {@link version} — it reads
   * nothing else reactive, so a measurement landing or a selection change never rebuilds it — and
   * the view reads it rather than walking lineages per row or per hover. Plain Maps, not reactive.
   */
  const promptIndex = computed(() => {
    void version.value // `raw` is deliberately non-reactive
    return buildPromptIndex(raw)
  })
  /** The live scene's measurement stream; a preview has its own, so neither cancels the other. */
  const sceneChannel = createEvaluationChannel('scene')
  const previewChannel = createEvaluationChannel('preview')

  function resummarize() {
    bodies.value = raw.bodies().map(summarizeBody)
    measureRevision.value += 1
  }

  /**
   * Ask the worker to measure a *previewed* document's bodies (`TODO/ui-032`'s
   * timeline preview). On its own channel, so scrubbing the preview never supersedes
   * the live scene's measurements.
   *
   * @param {readonly Body[]} list
   */
  function measurePreview(list) {
    requestMeasurements(list, previewChannel, () => {
      measureRevision.value += 1
    })
  }

  function refresh() {
    canUndo.value = raw.canUndo()
    canRedo.value = raw.canRedo()
    undoLabel.value = raw.pendingUndo()?.label ?? ''
    redoLabel.value = raw.pendingRedo()?.label ?? ''
    resolution.value = raw.resolution()
    standingInstructions.value = raw.standingInstructions()
    buildVolume.value = raw.buildVolume()
    description.value = raw.description()
    aiRecordsPerTurn.value = raw.aiRecordsPerTurn()
    const list = raw.bodies()
    bodies.value = list.map(summarizeBody)
    // `TODO/ui-052`: a change (a model swap, or its Undo) can take away the part the
    // selection is drilled into — a Pi 5's `camera0` on the way back to a Pi 4. Fall back
    // to the whole body, the same "is the part still there?" check `restoreSelection`
    // makes, before anything renders a description of a part that no longer exists.
    const selection = useSelectionStore()
    const drilled = selection.subPart
    if (drilled) {
      const summary = bodies.value.find((candidate) => candidate.id === drilled.bodyId)
      const known = [...(summary?.partNames ?? []), ...(summary?.hiddenPartNames ?? [])]
      if (summary && !known.includes(drilled.partName)) selection.stepUp()
    }
    inactiveBodies.value = raw.inactiveBodies()
    version.value = raw.version
    requestMeasurements(list, sceneChannel, resummarize, true)
  }

  /**
   * Append one record, origin-tagged. The only way a component is allowed to
   * change the document (CLAUDE.md: "never mutate document state directly from a
   * component — that breaks undo").
   *
   * @param {OpRecord} record
   * @param {{ origin?: string }} [transaction]
   * @returns {OpRecord}
   */
  function append(record, transaction = {}) {
    appendAll([record], transaction)
    return record
  }

  /**
   * The Union, Subtract or Intersect the evaluation worker is building, or `null`
   * (`TODO/core-079`). The Operations toolbar shows it and holds its buttons meanwhile.
   *
   * @type {import('vue').Ref<{ id: string, op: string } | null>}
   */
  const pendingOperation = ref(/** @type {{ id: string, op: string } | null} */ (null))
  /** Its own channel, so a measurement never supersedes a cut, nor a cut a measurement. */
  const operationChannel = createEvaluationChannel('operation')

  /**
   * A boolean record's operand references, as `{ id, pieces }`, target first.
   *
   * @param {OpRecord} record
   * @returns {{ id: string, pieces?: string }[]}
   */
  function operandRefsOf(record) {
    return [...(record.target === undefined || record.target === null ? [] : [record.target]), ...(record.operands ?? [])].map((ref) =>
      typeof ref === 'string' ? { id: ref } : /** @type {{ id: string, pieces?: string }} */ (ref)
    )
  }

  /**
   * Whether {@link appendOperation} sends this record to the evaluation worker
   * (`TODO/core-079`): a Union, Subtract or Intersect with a multi-part operand — the union
   * of its parts is most of the work — while a worker is running. Anything else, and every
   * operation with no worker to be had, is appended on this thread at once, as before.
   *
   * @param {OpRecord} record
   * @returns {boolean}
   */
  function operationOffThread(record) {
    if (!PREBUILT_BOOLEAN_OPS.includes(record.op)) return false
    if (record.params !== undefined && Object.keys(record.params).length > 0) return false
    const values = operandRefsOf(record).map((ref) => raw.scene.byId.get(ref?.id))
    if (values.length < 2 || values.some((value) => value === undefined)) return false
    if (!values.some((value) => isGroup(value) && (value.names.length > 1 || value.holes.length > 0))) return false
    return evaluationWorkerAvailable()
  }

  /**
   * Append a Union, Subtract or Intersect, built in the evaluation worker when
   * {@link operationOffThread} says so (`TODO/core-079`: a whole 29-part model as the cutter
   * blocked this thread for 624 ms). This thread packs the operands and posts them; the worker
   * runs the union and the boolean; the answer is handed to the fold and the record is appended
   * through {@link append} — one step, the caller's origin, the same as a synchronous append.
   * If the worker's answer cannot be used (superseded, refused, or the document changed under
   * it so the operands are other values now), the append builds here exactly as it always did,
   * and throws the document's own error for a record the kernel refuses.
   *
   * @param {OpRecord} record
   * @param {{ origin?: string }} [transaction]
   * @returns {Promise<OpRecord>} Resolves once appended; rejects with the append's error.
   */
  async function appendOperation(record, transaction = {}) {
    if (!operationOffThread(record)) return append(record, transaction)
    const refs = operandRefsOf(record)
    const values = refs.map((ref) => /** @type {any} */ (raw.scene.byId.get(ref.id)))
    const pieces = refs.map((ref) => ref.pieces)
    pendingOperation.value = { id: String(record.id), op: record.op }
    try {
      // TODO/core-086: an operand the worker already holds (a model it measured, or an operand of an
      // earlier cut) is named, not packed: no pack here, no transfer, no GC of 48 MB of buffers, and
      // the worker does not unpack it or build its union again. A key names one geometry object, so
      // an edit, an Undo or another document can only ever produce a key the worker has never seen.
      const keys = values.map((value) => workerGeometryKey(value))
      /**
       * @param {boolean} allowNamed Whether to name what the worker holds; off for the resend after a miss.
       * @returns {Promise<{ job: import('../core/kernel/evaluationJob.js').BooleanJob, sent: boolean[] }>}
       */
      const buildJob = async (allowNamed) => {
        // TODO/core-085: packed as flat typed arrays for this one request, a slice at a time so the
        // click's task stays inside a frame, and handed over rather than cloned — a dense 3MF pair's
        // nested arrays cost about 200 ms to post.
        /** @type {(import('../core/kernel/transport.js').PackedGeometry | { cached: string })[]} */
        const operands = []
        /** @type {boolean[]} */
        const sent = []
        for (const [index, value] of values.entries()) {
          const named = allowNamed && workerHoldsGeometry(keys[index])
          sent.push(!named)
          operands.push(named ? { cached: keys[index] } : await packGeometryInSlices(value, { planes: true, yieldToEventLoop: afterNextPaint }))
        }
        return { job: { kind: 'boolean', op: record.op, operands, pieces, keys }, sent }
      }
      // `repack` is the worker-died fallback, which builds on this thread anyway: always whole.
      const repack = () => /** @type {const} */ ({ kind: 'boolean', op: record.op, operands: values.map((value) => packGeometry(value, { planes: true })), pieces })
      let outcome = await operationChannel.request((await buildJob(true)).job, { transfer: true, repack })
      if (!outcome.superseded && outcome.result.kind === 'boolean' && outcome.result.missing !== undefined) {
        // The worker dropped what it was believed to hold: say so, and send everything whole, once.
        noteWorkerLost(outcome.result.missing)
        outcome = await operationChannel.request((await buildJob(false)).job, { transfer: true, repack })
      }
      if (!outcome.superseded && outcome.result.kind === 'boolean' && outcome.result.geometry !== undefined) {
        noteWorkerHolds(keys)
        rememberPrebuiltBoolean(record.op, values, pieces, /** @type {any} */ (unpackGeometry(outcome.result.geometry)))
      }
      return append(record, transaction)
    } finally {
      pendingOperation.value = null
    }
  }

  /**
   * The `meta` every local step parks on the undo stack — see `appendAll`.
   *
   * @param {string} origin
   */
  function localMeta(origin) {
    return origin === 'local' ? { selectionBefore: [...useSelectionStore().ids] } : undefined
  }

  /**
   * Recolour a body, or one named sub-part of it (`TODO/ui-037`) — core's
   * `setColorOverride`, routed through here for the same two reasons every other
   * mutation is: the selection-before `meta` Undo restores, and one `refresh()`.
   *
   * @param {string} id
   * @param {{ color?: number, colorAlpha?: number, keepPartColors?: boolean, subPart?: string }} override
   *   `color` left out: an opacity with no colour (`TODO/FIND-ai-073`).
   * @param {{ origin?: string }} [transaction]
   * @returns {OpRecord}
   */
  function setColorOverride(id, override, transaction = {}) {
    const origin = transaction.origin ?? 'local'
    const { record } = raw.setColorOverride(id, override, { origin, meta: localMeta(origin) })
    refresh()
    return record
  }

  /**
   * Rename a body or group (`TODO/ui-056`) — core's `renameBody`, one `style.rename` record
   * and one undoable step. Routed through here like {@link setColorOverride}, for the
   * selection-before `meta` Undo restores and one `refresh()`. A blank or `null` name
   * clears the override (the generated name returns).
   *
   * @param {string} id A body's lineage-root id (or any record in its lineage).
   * @param {string | null} name
   * @param {{ origin?: string }} [transaction]
   * @returns {OpRecord}
   */
  function renameBody(id, name, transaction = {}) {
    const origin = transaction.origin ?? 'local'
    const { record } = raw.renameBody(id, name, { origin, meta: localMeta(origin) })
    refresh()
    return record
  }

  /**
   * Change the design resolution (`TODO/core-035`) — core's `setResolution`, one local
   * undoable step that re-folds every body. Routed through here like every other
   * mutation, for the selection-before `meta` Undo restores and one `refresh()`.
   *
   * @param {string} next One of the resolution ids.
   */
  function setResolution(next) {
    raw.setResolution(next, { origin: 'local', meta: localMeta('local') })
    refresh()
  }

  /**
   * Replace the project's standing instructions (`TODO/ai-003`) — core's
   * `setStandingInstructions`, a `local` document change that bumps the version (so autosave,
   * auto-push and the save-status chip follow it) but is not an undo step.
   *
   * @param {string} text
   */
  function setStandingInstructions(text) {
    raw.setStandingInstructions(text, { origin: 'local' })
    refresh()
  }

  /**
   * Replace the printer's build volume (`TODO/io-007`) — core's `setBuildVolume`, a `local`
   * document change that bumps the version but is not an undo step, like the standing
   * instructions. Throws, naming the field, on a volume that is not three positive mm values.
   *
   * @param {import('../core/buildVolume.js').BuildVolume} volume
   */
  function setBuildVolume(volume) {
    raw.setBuildVolume(volume, { origin: 'local' })
    refresh()
  }

  /**
   * Replace the project's description for people (`TODO/io-023`) — core's `setDescription`, a
   * `local` document change that bumps the version but is not an undo step, like the standing
   * instructions beside it in Project settings. `''` clears it.
   *
   * @param {string} text
   */
  function setDescription(text) {
    raw.setDescription(text, { origin: 'local' })
    refresh()
  }

  /**
   * Set the project's AI step limit (`TODO/ai-033`) — core's `setAiRecordsPerTurn`, always with
   * origin `local`: only the person sets it, in the Assistant panel. A version bump, not an undo
   * step. Throws, naming the range, for a value outside it.
   *
   * @param {number} limit
   */
  function setAiRecordsPerTurn(limit) {
    raw.setAiRecordsPerTurn(limit, { origin: 'local' })
    refresh()
  }

  /**
   * **Add reply…** (`TODO/ai-032`, decision 4): append the text a person pasted to a prompt's
   * reply — core's `addPromptResponse` as the local user, so it is one undo step labelled
   * `Add reply` whose Undo takes it back (and the selection stays where it was). Throws core's
   * refusal (empty, not text, the reply full), changing nothing.
   *
   * @param {string} promptId
   * @param {string} text
   * @returns {{ id: string, text: string, truncated: boolean }}
   */
  function addPromptResponse(promptId, text) {
    const added = raw.addPromptResponse(promptId, text, { origin: 'local', label: 'Add reply', meta: selectionMeta() })
    refresh()
    return added
  }

  /**
   * `TODO/ui-092`, part 4: the Prompts view's edits — core's commands as the local user, each one
   * undo step with its label (`Edit request`, `Remove request`, `Edit reply`, `Remove reply`,
   * `Combine requests`) whose Undo leaves the selection where it was. Each throws core's refusal
   * in words, changing nothing; `false` where core says nothing changed.
   *
   * @param {string} promptId
   * @param {string} text
   * @returns {boolean}
   */
  function editPromptText(promptId, text) {
    const changed = raw.editPromptText(promptId, text, { origin: 'local', label: 'Edit request', meta: selectionMeta() })
    refresh()
    return changed
  }

  /**
   * @param {string} promptId
   * @returns {boolean}
   */
  function removePrompt(promptId) {
    const changed = raw.removePrompt(promptId, { origin: 'local', label: 'Remove request', meta: selectionMeta() })
    refresh()
    return changed
  }

  /**
   * @param {string} promptId
   * @param {string} text
   * @returns {boolean}
   */
  function editPromptReply(promptId, text) {
    const changed = raw.editPromptReply(promptId, text, { origin: 'local', label: 'Edit reply', meta: selectionMeta() })
    refresh()
    return changed
  }

  /**
   * @param {string} promptId
   * @returns {boolean}
   */
  function removePromptReply(promptId) {
    const changed = raw.removePromptReply(promptId, { origin: 'local', label: 'Remove reply', meta: selectionMeta() })
    refresh()
    return changed
  }

  /**
   * **Combine with next**: `promptId` and the request after it, as one.
   *
   * @param {string} promptId
   * @param {string} nextId
   * @returns {void}
   */
  function combinePrompts(promptId, nextId) {
    raw.combinePrompts(promptId, nextId, { origin: 'local', label: 'Combine requests', meta: selectionMeta() })
    refresh()
  }

  /**
   * Hide or show one body, or one of its parts, in the view (`TODO/ui-089`) — core's
   * `setViewHidden`, a `local` document change that bumps the version but is not an undo step,
   * like the build volume.
   *
   * Rule 5 lives here, because the selection is a store: hiding something that is selected
   * takes it out of the selection, so an operation never acts on an operand the user cannot see
   * without having chosen it. A hidden body leaves it; so does a body addressed at the part
   * just hidden — stepping it up to the whole body would make the hidden part an operand again.
   * Selecting a hidden row from the Objects list afterwards is still allowed: that is a choice.
   *
   * @param {string} id
   * @param {{ subPart?: string, hidden: boolean }} target
   */
  function setViewHidden(id, target) {
    raw.setViewHidden(id, target, { origin: 'local' })
    if (target.hidden) {
      const selection = useSelectionStore()
      const bodyId = raw.rootOf(id) ?? id
      if (target.subPart === undefined || selection.partOf(bodyId) === target.subPart) selection.deselect(bodyId)
    }
    refresh()
  }

  /**
   * **Show all** (`TODO/ui-089`) — core's `showAll`: every body and part back in one change, not
   * an undo step. Nothing becomes hidden, so the selection is left alone.
   */
  function showAll() {
    raw.showAll({ origin: 'local' })
    refresh()
  }

  /**
   * Reset a body's (or one sub-part's) colour to the default — core's
   * `clearColorOverride`, routed through here like {@link setColorOverride}.
   *
   * @param {string} id
   * @param {{ subPart?: string }} target
   * @param {{ origin?: string }} [transaction]
   * @returns {OpRecord}
   */
  function clearColorOverride(id, target, transaction = {}) {
    const origin = transaction.origin ?? 'local'
    const { record } = raw.clearColorOverride(id, target, { origin, meta: localMeta(origin) })
    refresh()
    return record
  }

  /**
   * Append several records as **one undoable step** — a composite placement is
   * its recipe record plus the translate that drops it (`ui-030`), and section
   * 19's granularity rule is one *user action*, not one record.
   *
   * @param {readonly OpRecord[]} records
   * @param {{ origin?: string, label?: string }} [transaction]
   * @returns {readonly OpRecord[]}
   */
  function appendAll(records, transaction = {}) {
    const origin = transaction.origin ?? 'local'
    raw.appendAll(records, {
      origin,
      label: transaction.label,
      // The selection as it stood *before* the mutation, parked on the step so
      // undo can put it back (section 19: "the selection that existed before the
      // undone action is restored"). Captured here, in the one place every
      // mutation already funnels through, rather than at each of the half-dozen
      // call sites — which is also why this store reaches for the selection
      // store at all. `src/core/document.js` stays framework-free and treats the
      // whole thing as opaque `meta`.
      meta: origin === 'local' ? { selectionBefore: [...useSelectionStore().ids] } : undefined,
    })
    refresh()
    return records
  }

  /**
   * `TODO/ui-107`: **File → Import model…** — the project carries `definition` (a part the
   * library has never seen) and `build`'s records place it, as **one** undoable step with a
   * local origin, named by `transaction.label` (*Import bracket.stl*). Core's
   * `document.importUserPart`, routed here for the selection-before `meta` Undo restores and
   * one `refresh()`. Atomic: it throws the core's refusal and changes nothing.
   *
   * @param {import('../core/userPart.js').UserPartDefinition} definition
   * @param {() => OpRecord[]} build
   * @param {{ label?: string }} [transaction]
   * @returns {OpRecord[]}
   */
  function importPart(definition, build, transaction = {}) {
    const records = raw.importUserPart(definition, build, {
      origin: 'local',
      label: transaction.label,
      meta: { selectionBefore: [...useSelectionStore().ids] },
    })
    refresh()
    return records
  }

  /**
   * `TODO/ui-210`: put a new body in an existing one's place, the original **hidden**, as one
   * `local` undoable step. `write` does both through the command layer, in one atomic core batch;
   * a throw leaves everything as it was and reaches the caller.
   *
   * A Hide is not an undo step (`TODO/ui-089`), so core's Undo would leave the original hidden. The
   * step parks which body it hid (`meta.hid`), and {@link undo} and {@link redo} switch it with it.
   *
   * @template T
   * @param {string} originalId
   * @param {(document: import('../core/document.js').WarpDocument, transaction: { origin: 'local', label: string, meta: Record<string, any> }) => T} write
   * @param {{ label: string, hides?: boolean }} options `hides: false` when `write` uses the original up rather than hiding it
   *   (`TODO/FIND-ai-086`'s pockets): core's Undo alone brings it back.
   * @returns {T}
   */
  function replaceBody(originalId, write, { label, hides = true }) {
    const hiddenBefore = !hides || raw.bodies().find((body) => body.id === originalId)?.viewHidden === true
    const meta = { selectionBefore: [...useSelectionStore().ids], ...(hiddenBefore ? {} : { hid: originalId }) }
    const result = raw.batch(() => write(raw, { origin: 'local', label, meta }), { label })
    refresh()
    return result
  }

  /**
   * Switch the eye of the body a {@link replaceBody} step hid, as the step is undone or redone. A body
   * no longer in the model (another copy deleted it since) is left alone.
   *
   * @param {{ meta?: Record<string, any> }} step
   * @param {boolean} hidden
   */
  function switchHidden(step, hidden) {
    const id = step.meta?.hid
    if (typeof id === 'string' && raw.rootOf(id) !== undefined) raw.setViewHidden(id, { hidden }, { origin: 'local' })
  }

  /**
   * Several appends that each need the document *as the previous one left it*,
   * committed as **one undoable step**, atomically (`TODO/ui-044`, core's
   * `document.batch`). `build` gets an `append` to call as often as it needs and
   * reads `raw` between calls; a throw anywhere inside leaves the document and
   * both stacks exactly as they were and reaches the caller unchanged.
   *
   * Refreshed once at the end rather than per record: the intermediate states
   * are never meant to be seen.
   *
   * @template T
   * @param {(append: (record: OpRecord) => OpRecord) => T} build
   * @param {{ origin?: string, label?: string }} [transaction]
   * @returns {T}
   */
  function batch(build, transaction = {}) {
    const origin = transaction.origin ?? 'local'
    // Captured once, before the first record: the selection to restore on Undo is
    // the one that existed before the whole action, as `appendAll` does per step.
    const meta = origin === 'local' ? { selectionBefore: [...useSelectionStore().ids] } : undefined
    const result = raw.batch(
      () =>
        build((record) => {
          raw.appendAll([record], { origin, meta })
          return record
        }),
      { label: transaction.label }
    )
    refresh()
    return result
  }

  /**
   * Revise several existing rows in place as **one undoable step** (`TODO/ui-052`,
   * core's `document.reviseRecords`): a composite param edit together with every fix
   * the repair dialog chose, or a condition edited or removed. Throws the core's
   * refusal unchanged — atomic, so a refused revision leaves everything as it was.
   *
   * `transaction.append` (`TODO/sketch-003`): records to put into the log in the **same**
   * undo step — the photo an Edit sketch session added alongside the sketch's revision.
   *
   * @param {readonly import('../core/document.js').RecordRevision[]} changes
   * @param {{ label?: string, append?: readonly OpRecord[] }} [transaction]
   */
  function revise(changes, transaction = {}) {
    raw.reviseRecords(
      changes,
      {
        origin: 'local',
        label: transaction.label,
        meta: { selectionBefore: [...useSelectionStore().ids] },
      },
      { append: transaction.append ?? [] },
    )
    refresh()
  }

  /**
   * The undo meta a delete parks: the selection *and* the drilled-in sub-part, so Undo
   * lands the user exactly where they were (`TODO/ui-051` — Delete then Undo is a
   * no-op from the user's side, including `Raspberry Pi 1 ▸ usb1`).
   */
  function selectionMeta() {
    const selection = useSelectionStore()
    const subPart = selection.subPart
    // `TODO/ui-063`: a multi-selection carries one address per body, which the single-body
    // `subPart` view cannot express, so those ride along separately.
    const addresses = selection.ids.length > 1 ? { ...selection.addresses } : {}
    return {
      selectionBefore: [...selection.ids],
      ...(subPart ? { subPartBefore: { bodyId: subPart.bodyId, partName: subPart.partName } } : {}),
      ...(Object.keys(addresses).length > 0 ? { addressesBefore: addresses } : {}),
    }
  }

  /**
   * Delete bodies as one undoable step (`TODO/ui-051`) — core's `deleteBodies`.
   *
   * The selection is cleared **before** the refresh that drops the meshes, so no frame
   * ever renders a gizmo or dimension lines on a body that is gone. A refusal puts the
   * selection back and rethrows; nothing else changed.
   *
   * `options.leaveBroken` (`TODO/ui-069`): repeat rows (`TODO/core-061`) that follow a body
   * being deleted, to flag **Leave broken** in the same step — the delete-confirm's second
   * answer. Without it core refuses a delete that would break a repeat.
   *
   * @param {readonly string[]} ids
   * @param {{ leaveBroken?: readonly string[] }} [options]
   * @returns {readonly OpRecord[]}
   */
  function deleteBodies(ids, options = {}) {
    const selection = useSelectionStore()
    const meta = selectionMeta()
    const leaveBroken = options.leaveBroken ?? []
    selection.clear()
    try {
      const transaction = { origin: 'local', meta }
      const { records } =
        leaveBroken.length === 0
          ? raw.deleteBodies(ids, transaction)
          : raw.batch(
              (doc) => {
                doc.reviseRecords(leaveBroken.map((id) => ({ id, leftBroken: true })), transaction)
                return doc.deleteBodies(ids, transaction)
              },
              {
                label:
                  ids.length === 1
                    ? `Delete ${bodies.value.find((body) => body.id === ids[0])?.name ?? 'object'}`
                    : `Delete ${ids.length} objects`,
              },
            )
      refresh()
      return records
    } catch (error) {
      restoreSelection(meta.selectionBefore, meta.subPartBefore, meta.addressesBefore)
      throw error
    }
  }

  /**
   * Append a linked Repeat (`TODO/ui-069`'s Apply) — core's `appendRepeat`, the same call the
   * AI `repeat` tool makes, as one local undo step labelled `Repeat → hole2, hole3, hole4`.
   * Throws core's refusal unchanged, having written nothing.
   *
   * @param {import('../core/repeat.js').RepeatParams} params
   * @returns {OpRecord} The appended record; its id is the new repeat body's.
   */
  function appendRepeat(params) {
    const { record } = appendRepeatRecord(raw, params, { origin: 'local', meta: localMeta('local') })
    refresh()
    return record
  }

  /**
   * **Detach** a repeat body (`TODO/ui-069`, core's `detachRepeat`): one independent body per
   * member, one undo step, and those bodies become the selection. Throws core's refusal (a
   * broken member, a source that is gone) unchanged, having written nothing.
   *
   * @param {string} bodyId
   * @returns {string[]} The new bodies' ids.
   */
  function detachRepeat(bodyId) {
    const created = detachRepeatRecords(raw, bodyId, { origin: 'local', meta: selectionMeta() })
    refresh()
    useSelectionStore().selectMany(created)
    return created
  }

  /**
   * Remove one named part from a group-valued body (`TODO/ui-051`) — core's
   * `removePart`. The selection steps back up to the parent body first, which is
   * still there, now without the part.
   *
   * @param {string} bodyId
   * @param {string} partName
   * @returns {OpRecord}
   */
  function removePart(bodyId, partName) {
    const selection = useSelectionStore()
    const meta = selectionMeta()
    selection.stepUp()
    try {
      const { record } = raw.removePart(bodyId, partName, { origin: 'local', meta })
      refresh()
      return record
    } catch (error) {
      restoreSelection(meta.selectionBefore, meta.subPartBefore, meta.addressesBefore)
      throw error
    }
  }

  /**
   * Mark one part of a group hidden by default, or shown (`TODO/ui-093`) — core's
   * `setPartHidden`, one undo step. The selection stays on the part (it still exists). If the
   * eye had hidden that part, the eye is cleared too (not an undo step), so unticking
   * **Hidden by default** draws the part straight away instead of changing nothing on screen.
   *
   * @param {string} bodyId
   * @param {string} partName
   * @param {boolean} hidden
   * @returns {OpRecord}
   */
  function setPartHidden(bodyId, partName, hidden) {
    const { record } = raw.setPartHidden(bodyId, partName, hidden, { origin: 'local', meta: selectionMeta() })
    const summary = raw.bodies().find((body) => body.id === bodyId)
    if ((summary?.viewHiddenParts ?? []).includes(partName)) {
      raw.setViewHidden(bodyId, { subPart: partName, hidden: false }, { origin: 'local' })
    }
    refresh()
    return record
  }

  /**
   * Give one part of a group a new name (`TODO/ui-094`) — core's `renamePart`, one undo step.
   * The body id is unchanged; everything outside the document that holds the part **by name**
   * follows it through {@link partRenamed}, so the selection stays drilled into the renamed
   * part. The step parks `subPartAfter`, so Redo lands on the new name too (Undo already lands
   * on the old one: `subPartBefore` names it, and it exists again).
   *
   * @param {string} bodyId
   * @param {string} partName
   * @param {string} to
   * @returns {OpRecord}
   */
  function renamePart(bodyId, partName, to) {
    const eyeHidden = eyeHiddenPartsOf(bodyId).includes(partName)
    const drilled = useSelectionStore().subPart
    const meta = {
      ...selectionMeta(),
      ...(drilled?.bodyId === bodyId && drilled.partName === partName ? { subPartAfter: { bodyId, partName: to } } : {}),
    }
    const { record } = raw.renamePart(bodyId, partName, to, { origin: 'local', meta })
    partRenamed({ bodyId, from: partName, to, eyeHidden })
    refresh()
    return record
  }

  /**
   * The parts of a body the eye hides (`TODO/ui-089`), as `bodies()` reports them now — only
   * parts the body has, which is why a rename reads this *before* the name changes.
   *
   * @param {string} bodyId
   * @returns {readonly string[]}
   */
  function eyeHiddenPartsOf(bodyId) {
    return raw.bodies().find((body) => body.id === bodyId)?.viewHiddenParts ?? []
  }

  /**
   * @typedef {object} PartRename
   * @property {string} bodyId
   * @property {string} from
   * @property {string} to
   * @property {boolean} eyeHidden Whether the eye hid `from` before the change.
   */

  /**
   * Move everything that holds a part by name, outside the document and its undo stack, from
   * `from` to `to` (`TODO/ui-094`): the selection's address (so a commit does not step the
   * selection up to the whole body), the Align reference, an open colour preview, and the eye —
   * which is keyed by part name on the state line, so without this a hidden part would silently
   * reappear. Called on the commit and, with the names swapped, on Undo and Redo.
   *
   * @param {PartRename} rename
   */
  function partRenamed({ bodyId, from, to, eyeHidden }) {
    useSelectionStore().renameAddress(bodyId, from, to)
    const align = useAlignReferenceStore()
    if (align.reference.has(bodyId) && align.get(bodyId) === from) align.set(bodyId, to)
    const preview = useColorPreviewStore()
    if (preview.bodyId === bodyId && preview.subPart === from) preview.clear()
    if (eyeHidden) {
      raw.setViewHidden(bodyId, { subPart: from, hidden: false }, { origin: 'local' })
      raw.setViewHidden(bodyId, { subPart: to, hidden: true }, { origin: 'local' })
    }
  }

  /**
   * The part renames an undo-stack step makes, as {@link partRenamed} takes them: forward for
   * Redo, swapped and last-first for Undo. Read **before** the step is undone or redone, while
   * the eye still knows the name it is about to lose.
   *
   * @param {{ records?: readonly OpRecord[] } | null | undefined} step
   * @param {'undo' | 'redo'} direction
   * @returns {PartRename[]}
   */
  function partRenamesOf(step, direction) {
    /** @type {PartRename[]} */
    const renames = []
    for (const record of step?.records ?? []) {
      if (record.op !== RENAME_PART_OP) continue
      const bodyId = raw.rootOf(String(record.target))
      const part = record.params?.part
      const to = record.params?.to
      if (bodyId === undefined || typeof part !== 'string' || typeof to !== 'string') continue
      const [from, next] = direction === 'undo' ? [to, part] : [part, to]
      renames.push({ bodyId, from, to: next, eyeHidden: eyeHiddenPartsOf(bodyId).includes(from) })
    }
    return direction === 'undo' ? renames.reverse() : renames
  }

  /**
   * Replace the whole document with a parsed project (`TODO/io-001`) — the one
   * entry point for autosave restore and Open.
   *
   * Throws the command layer's `ReplayRejection` (naming the step) if any entry
   * does not fold, and in that case **nothing has changed**: the load is atomic,
   * so selection, history and the document are exactly as they were.
   *
   * On success selection is cleared (it named bodies that may no longer exist —
   * and selection is UI state, never persisted), both undo stacks are empty
   * (section 19), and {@link loadRevision} moves so the viewport frames the new
   * content.
   *
   * @param {readonly import('../core/document.js').DocumentEntry[]} entries
   * @param {number | null} [rollbackAt]
   * @param {string} [nextResolution] The loaded design's resolution (`TODO/core-035`);
   *   `parseProject` supplies it. Omitted: the current one.
   * @param {{ standingInstructions?: string, buildVolume?: import('../core/buildVolume.js').BuildVolume, userParts?: readonly import('../core/userPart.js').UserPartDefinition[], unavailableParts?: Readonly<Record<string, string>>, merge?: import('../core/merge/validate.js').MergeOverlay, viewHidden?: import('../core/visibility.js').ViewHiddenState, foldSeeds?: import('../core/document.js').FoldSeeds }} [options]
   *   `TODO/ai-003`: the loaded project's standing instructions; omitted, the loaded project has
   *   none. `TODO/io-007`: its build volume; omitted, the default. `TODO/core-037`: the user-part
   *   definitions it carries and the parts it names that could not be loaded; omitted, none.
   *   `TODO/ui-089`: what its user hid in the view; omitted, everything is shown.
   *   `TODO/FIND-core-129`: builds already made for this project, offered to this load only.
   */
  function load(entries, rollbackAt = null, nextResolution = raw.resolution(), options = {}) {
    raw.loadEntries(entries, rollbackAt, nextResolution, {
      standingInstructions: options.standingInstructions ?? '',
      ...(options.buildVolume === undefined ? {} : { buildVolume: options.buildVolume }),
      userParts: options.userParts ?? [],
      unavailableParts: options.unavailableParts ?? {},
      ...(options.merge === undefined ? {} : { merge: options.merge }),
      ...(options.viewHidden === undefined ? {} : { viewHidden: options.viewHidden }),
      ...(options.foldSeeds === undefined ? {} : { foldSeeds: options.foldSeeds }),
    })
    useSelectionStore().clear()
    loadRevision.value += 1
    // TODO/core-086: the worker's cache holds the previous document's geometry; nothing in this one names it.
    forgetWorkerGeometry()
    refresh()
  }

  /**
   * Put a remembered selection back, dropping anything that is no longer there.
   *
   * "If those bodies still exist" is load-bearing: undoing the *placement* of a
   * body that was selected when a later step ran would otherwise leave the
   * selection pointing at a record the document no longer has, and the gizmo and
   * Inspector would both be attached to nothing.
   *
   * A remembered sub-part depth (`TODO/ui-051`'s Remove part) comes back too, but
   * only when its body is the one survivor and it really has that part again.
   *
   * A multi-selection's per-body addresses (`TODO/ui-063`) come back the same way: each
   * one only on a surviving body that really has that part again. A merge that removed
   * `hole1` from the Pi leaves the Pi selected whole rather than addressed at nothing.
   *
   * @param {readonly string[]} ids
   * @param {{ bodyId: string, partName: string }} [subPart]
   * @param {Record<string, string>} [addresses] Per-body addresses, for a multi-selection.
   */
  function restoreSelection(ids, subPart, addresses) {
    const live = new Set(bodies.value.map((body) => body.id))
    const survivors = ids.filter((id) => live.has(id))
    const selection = useSelectionStore()
    if (survivors.length === 0) selection.clear()
    else selection.selectMany(survivors)
    /** @param {string} bodyId @param {string} partName */
    const hasPart = (bodyId, partName) => {
      const body = bodies.value.find((candidate) => candidate.id === bodyId)
      return [...(body?.partNames ?? []), ...(body?.hiddenPartNames ?? [])].includes(partName)
    }
    if (subPart && survivors.length === 1 && survivors[0] === subPart.bodyId) {
      if (hasPart(subPart.bodyId, subPart.partName)) selection.selectPart(subPart.bodyId, subPart.partName)
      return
    }
    if (addresses && survivors.length > 1) {
      /** @type {Record<string, string>} */
      const kept = {}
      for (const id of survivors) {
        const partName = addresses[id]
        if (partName && hasPart(id, partName)) kept[id] = partName
      }
      if (Object.keys(kept).length > 0) selection.restoreAddresses(kept)
    }
  }

  /**
   * Everything a change that did not come from a local step needs afterwards: the reactive
   * mirrors, and a selection that no longer names anything that is gone.
   */
  function afterOutsideChange() {
    refresh()
    const selection = useSelectionStore()
    const subPart = selection.subPart
    restoreSelection(
      [...selection.ids],
      subPart ? { bodyId: subPart.bodyId, partName: subPart.partName } : undefined,
      { ...selection.addresses },
    )
  }

  /**
   * Merge another copy's state in (`TODO/ui-062`, core's `mergeFrom`), as the `merge` origin —
   * never on either undo stack. Throws the core's refusal unchanged (`UnrelatedProjectError`
   * for a different project); a throw changes nothing. Not a load: the camera stays where the
   * user had it, and the History preview and selection survive where they still make sense.
   *
   * @param {import('../core/merge/state.js').MergeState} state
   * @returns {ReturnType<import('../core/document.js').WarpDocument['mergeFrom']>}
   */
  function mergeFrom(state) {
    const outcome = raw.mergeFrom(state, { origin: 'merge' })
    afterOutsideChange()
    return outcome
  }

  /**
   * **Undo merge** (`TODO/ui-062`): put the log back to `target` and the settings a merge
   * changed back to `settings`, as one atomic `merge`-origin batch — stamped writes, so this
   * copy still converges with the other one later. Both undo stacks are left alone. Throws the
   * core's refusal (a later step builds on a merged row) and changes nothing.
   *
   * @param {readonly import('../core/document.js').DocumentEntry[]} target
   * @param {number | null} rollbackAt
   * @param {{ resolution?: string, standingInstructions?: string, buildVolume?: import('../core/buildVolume.js').BuildVolume }} [settings]
   */
  function restoreAfterMerge(target, rollbackAt, settings = {}) {
    // `TODO/ai-017`: the same writer Undo AI turn uses (`src/core/mergeUndo.js`).
    applyMergeUndo(raw, { target, rollbackAt, settings }, { origin: 'merge' })
    afterOutsideChange()
  }

  /**
   * @typedef {object} HistoryResult
   * @property {boolean} ok
   * @property {string} [message] Why it was refused — shown to the user, never
   *   swallowed (section 19, point 4's named refusal).
   * @property {string} [label]
   * @property {string} [note] `TODO/data-010`/`ui-062`: Undo **dropped** the step instead of
   *   undoing it, because a merge has since removed or revised its rows — what to tell the user.
   */

  /**
   * Undo the most recent local step, then restore the selection it started with.
   *
   * @returns {HistoryResult}
   */
  function undo() {
    const step = raw.pendingUndo()
    if (!step) return { ok: false }
    const renames = partRenamesOf(step, 'undo')
    /** @type {ReturnType<typeof raw.undo>} */
    let undone
    try {
      undone = raw.undo()
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
    if (undone?.note === undefined) {
      for (const rename of renames) partRenamed(rename)
      switchHidden(step, false)
    }
    refresh()
    // Dropped (a merge removed or revised its rows since): nothing changed on screen, so the
    // selection stays, and the note says why the step left the list.
    if (undone?.note !== undefined) return { ok: true, label: step.label, note: undone.note }
    restoreSelection(step.meta?.selectionBefore ?? [], step.meta?.subPartBefore, step.meta?.addressesBefore)
    return { ok: true, label: step.label }
  }

  /**
   * Redo the most recently undone step, selecting what it (re)built.
   *
   * The mirror of undo's rule rather than a copy of it: redoing a placement
   * should leave the placed body selected, exactly as placing it did, so the
   * selection to restore here is the step's own lineage roots — not the
   * selection that preceded it.
   *
   * @returns {HistoryResult}
   */
  function redo() {
    const step = raw.pendingRedo()
    if (!step) return { ok: false }
    const renames = partRenamesOf(step, 'redo')
    /** @type {ReturnType<typeof raw.redo>} */
    let redone
    try {
      redone = raw.redo()
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
    if (redone?.note === undefined) {
      for (const rename of renames) partRenamed(rename)
      switchHidden(step, true)
    }
    refresh()
    // `TODO/ui-092`, part 4: a prompt edit a merged change has since overtaken is dropped, as Undo does.
    if (redone?.note !== undefined) return { ok: true, label: step.label, note: redone.note }
    // A row action revises records rather than adding any (`TODO/ui-052`'s revise among
    // them), so it has no records of its own to select: put back the selection it was
    // made from instead of clearing it.
    // A composite batch of only row actions has no records of its own either.
    if (step.revision !== undefined || step.records.length === 0) {
      restoreSelection(step.meta?.selectionBefore ?? [])
      return { ok: true, label: step.label }
    }
    /** @type {Set<string>} */
    const roots = new Set()
    for (const record of step.records) {
      const root = record.id === undefined ? undefined : raw.rootOf(record.id)
      if (root !== undefined) roots.add(root)
    }
    // `TODO/ui-094`: a part rename was made drilled into the part, and lands there again.
    restoreSelection([...roots], step.meta?.subPartAfter)
    return { ok: true, label: step.label }
  }

  return {
    raw,
    version,
    bodies,
    inactiveBodies,
    count: computed(() => bodies.value.length),
    promptIndex,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    resolution,
    loadRevision,
    measureRevision,
    measurePreview,
    load,
    append,
    appendAll,
    importPart,
    replaceBody,
    appendOperation,
    operationOffThread,
    pendingOperation,
    batch,
    revise,
    setColorOverride,
    clearColorOverride,
    renameBody,
    setResolution,
    standingInstructions,
    setStandingInstructions,
    buildVolume,
    setBuildVolume,
    description,
    setDescription,
    aiRecordsPerTurn,
    setAiRecordsPerTurn,
    setViewHidden,
    addPromptResponse,
    editPromptText,
    removePrompt,
    editPromptReply,
    removePromptReply,
    combinePrompts,
    showAll,
    deleteBodies,
    removePart,
    setPartHidden,
    renamePart,
    appendRepeat,
    detachRepeat,
    mergeFrom,
    restoreAfterMerge,
    undo,
    redo,
    refresh,
  }
})
