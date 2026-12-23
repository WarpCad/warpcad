// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Analyse** panel's session (`TODO/ui-206`): what the Inspector's Analyse section opens and
 * `viewport/AnalysisPanel.vue` shows. UI state only, and **nothing is ever written to the document**.
 *
 * - **One result, two readers.** Each analysis runs the tool's own `run()` from the one registry
 *   (`src/ai/tools/`), so the panel shows exactly what the Assistant is told: the same numbers,
 *   summary, assumptions and not-checked list. The panel adds no tool and no second wording. It is a
 *   third reader of the registry, not a transport (`docs/decisions/ai-partner.md`).
 * - **Live.** While open, a committed change to the body asks again; another body's edit does not.
 * - **It ends** on Done, Escape, a selection that is anything but that one body, a History preview,
 *   the sketch editor, the Tilt test starting, or the body leaving the model. Its marker goes with it.
 *   Opening it ends a Tilt test, so the two never share the view.
 *
 * The result is a plain object in a `shallowRef`: never deep-reactive.
 *
 * @module stores/analysisPanel
 */

import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, toRaw, watch } from 'vue'

import { createHullTool } from '../ai/tools/hull.js'
import { createTippingTool } from '../ai/tools/tipping.js'
import { userReason } from '../core/userReason.js'
import { useAnalysisMarkerStore } from './analysisMarker.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTiltTestStore } from './tiltTest.js'
import { useTimelineStore } from './timeline.js'

/** @typedef {'tipping' | 'hull'} AnalysisKind */

/** @typedef {{ weightKg: number | null, water: 'fresh' | 'salt', speedMPerS: number | null }} HullInputs */

/** The marker's owner id in `stores/analysisMarker.js`, so the panel's marker is told from a chat card's. */
export const PANEL_MARKER_ID = 'analysis-panel'

/** What each kind is called on screen. */
export const ANALYSIS_TITLES = Object.freeze(/** @type {Record<AnalysisKind, string>} */ ({ tipping: 'Will it tip?', hull: 'Where does it float?' }))

/** The Help topic each kind's **?** opens (`src/help/topics.js`). */
export const ANALYSIS_HELP = Object.freeze(/** @type {Record<AnalysisKind, string>} */ ({ tipping: 'tipping', hull: 'hull' }))

const tipping = createTippingTool()
const hull = createHullTool()

/**
 * How each kind runs: the tool's own `run`, read-only, with only the document in its context.
 *
 * @type {Readonly<Record<AnalysisKind, (document: import('../core/document.js').WarpDocument, bodyId: string, inputs: HullInputs) => any>>}
 */
const RUNNERS = Object.freeze({
  tipping: (document, bodyId) => tipping.run(/** @type {any} */ ({ document }), { ids: [bodyId] }),
  // `TODO/ui-207`: one weight at the hull's own centre is the only mass the panel offers.
  hull: (document, bodyId, inputs) =>
    hull.run(/** @type {any} */ ({ document }), {
      ids: [bodyId],
      masses: [{ massKg: inputs.weightKg }],
      water: inputs.water,
      ...(inputs.speedMPerS === null ? {} : { speedMPerS: inputs.speedMPerS }),
    }),
})

/** @returns {HullInputs} */
const blankHullInputs = () => ({ weightKg: null, water: 'fresh', speedMPerS: null })

export const useAnalysisPanelStore = defineStore('analysisPanel', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const timeline = useTimelineStore()
  const sketchEditor = useSketchEditorStore()
  const marker = useAnalysisMarkerStore()

  /** @type {import('vue').Ref<AnalysisKind | null>} */
  const kind = ref(null)
  const bodyId = ref('')
  /** @type {import('vue').Ref<'idle' | 'running' | 'done' | 'failed'>} */
  const status = ref('idle')
  /** @type {import('vue').ShallowRef<Record<string, any> | null>} The tool's result, as it gave it. */
  const result = shallowRef(null)
  /** @type {import('vue').Ref<string | null>} The tool's own sentence when it could not check the body. */
  const error = ref(null)
  const open = computed(() => kind.value !== null)
  /** The answer on screen is for a body that has since changed. */
  const hullInputs = reactive(blankHullInputs())
  /** The inputs the answer on screen was asked with: a hull answer is stale once they differ. */
  const ranWith = ref(/** @type {HullInputs | null} */ (null))
  const hullChanged = computed(
    () => kind.value === 'hull' && ranWith.value !== null && (ranWith.value.weightKg !== hullInputs.weightKg || ranWith.value.water !== hullInputs.water || ranWith.value.speedMPerS !== hullInputs.speedMPerS),
  )
  const stale = computed(() => (status.value === 'running' && result.value !== null) || (result.value !== null && hullChanged.value))
  /** Weight above zero (the tool needs one), and a speed, if given, above zero. */
  const canCheck = computed(() => kind.value === 'hull' && typeof hullInputs.weightKg === 'number' && hullInputs.weightKg > 0 && (hullInputs.speedMPerS === null || hullInputs.speedMPerS > 0))
  /**
   * At phone width the Inspector's open sheet and this panel would share the bottom of the view, and
   * the panel's layer is above the sheet's: while the sheet is open, the panel steps aside (its session
   * kept) so the part can be edited, and comes back when the sheet folds (`Inspector.vue` sets this).
   */
  const covered = ref(false)
  /** @param {boolean} on */
  const setCovered = (on) => {
    covered.value = on
  }
  const title = computed(() => (kind.value === null ? '' : ANALYSIS_TITLES[kind.value]))
  const helpTopic = computed(() => (kind.value === null ? '' : ANALYSIS_HELP[kind.value]))

  // Plain, never reactive: the body's geometry as last asked about.
  /** @type {unknown} */
  let asked = null
  let request = 0

  /** The analysed body as it is now, or `undefined` once it is gone. */
  function bodyNow() {
    return toRaw(documentStore.raw)
      .bodies()
      .find((candidate) => candidate.id === bodyId.value)
  }

  /**
   * @param {number} mine
   * @param {any} out The tool's result.
   */
  function settle(mine, out) {
    if (mine !== request) return
    if (typeof out?.error === 'string') {
      result.value = null
      error.value = out.error
      status.value = 'failed'
      return
    }
    result.value = out
    error.value = null
    status.value = 'done'
  }

  /** @param {number} mine @param {unknown} caught */
  function fail(mine, caught) {
    if (mine !== request) return
    result.value = null
    error.value = userReason(caught instanceof Error ? caught.message : String(caught))
    status.value = 'failed'
  }

  /** Ask the tool about the body as it is now: at once for a quick tool, awaited for a long one. */
  function run() {
    const body = bodyNow()
    const which = kind.value
    if (body === undefined || which === null) {
      close()
      return
    }
    // A hull asks only once it has been given a weight: an edit re-runs with the inputs it was last asked with.
    if (which === 'hull' && ranWith.value === null) return
    asked = body.geometry
    const mine = (request += 1)
    status.value = 'running'
    try {
      const out = RUNNERS[which](toRaw(documentStore.raw), bodyId.value, which === 'hull' && ranWith.value ? ranWith.value : hullInputs)
      if (out && typeof out.then === 'function') out.then((/** @type {any} */ value) => settle(mine, value), (/** @type {unknown} */ caught) => fail(mine, caught))
      else settle(mine, out)
    } catch (caught) {
      fail(mine, caught)
    }
  }

  /** **Check** (`TODO/ui-207`): ask the hull tool with the inputs as they are now. */
  function check() {
    if (kind.value !== 'hull' || !canCheck.value) return
    if (marker.isShown(PANEL_MARKER_ID)) marker.hide()
    ranWith.value = { ...hullInputs }
    run()
  }

  /**
   * Open one analysis on one body.
   *
   * @param {AnalysisKind} next
   * @param {string} id
   */
  function start(next, id) {
    close()
    // One session over the view at a time: the Tilt test would sit in the same place.
    useTiltTestStore().cancel()
    bodyId.value = id
    if (bodyNow() === undefined) {
      bodyId.value = ''
      return
    }
    kind.value = next
    Object.assign(hullInputs, blankHullInputs())
    ranWith.value = null
    run()
  }

  /** Put it away. Nothing was written, so there is nothing to take back. */
  function close() {
    request += 1
    if (marker.isShown(PANEL_MARKER_ID)) marker.hide()
    kind.value = null
    bodyId.value = ''
    status.value = 'idle'
    result.value = null
    error.value = null
    asked = null
    Object.assign(hullInputs, blankHullInputs())
    ranWith.value = null
  }

  /**
   * **Tilt it**: the tipping result's `tilt` names a `describe_body` edge id, `e<index>-<check>`, over
   * the same edge list in the same order as the Tilt test's, so its index is the Tilt test's. Close the
   * panel and open the Tilt test on that edge, at the tip angle.
   */
  function tiltIt() {
    const tilt = result.value?.tilt
    const index = typeof tilt?.edge === 'string' ? /^e(\d+)-/.exec(tilt.edge)?.[1] : undefined
    if (kind.value !== 'tipping' || index === undefined || typeof tilt.angleDeg !== 'number') return
    const id = bodyId.value
    close()
    useTiltTestStore().armAt(id, Number(index), tilt.angleDeg)
  }

  watch(
    () => documentStore.version,
    () => {
      if (!open.value) return
      const body = bodyNow()
      if (body === undefined) close()
      else if (body.geometry !== asked) run()
    },
  )
  watch(
    () => [...selection.ids],
    (ids) => {
      if (open.value && (ids.length !== 1 || ids[0] !== bodyId.value)) close()
    },
  )
  watch(
    () => useTiltTestStore().step !== 'off',
    (tilting) => {
      if (tilting) close()
    },
  )
  watch(
    () => timeline.previewing || sketchEditor.active,
    (away) => {
      if (away) close()
    },
  )

  return { kind, bodyId, status, result, error, open, stale, covered, title, helpTopic, hullInputs, canCheck, start, check, close, tiltIt, setCovered }
})
