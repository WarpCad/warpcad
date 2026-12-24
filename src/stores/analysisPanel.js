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
 * - **A long run** (`TODO/ui-209`, Stress analysis). `analyse_stress` answers `{ pending }`: the solve runs in the
 *   analysis worker and never blocks the view, `progress` follows the tool's own fraction, and **Stop**, a new run,
 *   closing the panel and opening another analysis all abort it through one `AbortController`. An edit to the body
 *   never restarts it (a solve takes seconds): a run in flight is discarded by the tool's own stale check, and a
 *   finished answer is dropped with a sentence. The field it makes colours the part through `stores/resultField.js`.
 *
 * The result is a plain object in a `shallowRef`: never deep-reactive.
 *
 * @module stores/analysisPanel
 */

import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, toRaw, watch } from 'vue'

import { createHullTool } from '../ai/tools/hull.js'
import { createStrengthTool } from '../ai/tools/strength.js'
import { createStressTool } from '../ai/tools/stress.js'
import { createTippingTool } from '../ai/tools/tipping.js'
import { beamPointsOf, oppositeSide, sidePointOf, sideDirection, stressSideName } from '../core/analysis/sidePoint.js'
import { userReason } from '../core/userReason.js'
import { useAnalysisMarkerStore } from './analysisMarker.js'
import { useDocumentStore } from './document.js'
import { useResultFieldStore } from './resultField.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTiltTestStore } from './tiltTest.js'
import { useTimelineStore } from './timeline.js'

/** @typedef {'tipping' | 'hull' | 'strength' | 'stress'} AnalysisKind */

/** @typedef {{ weightKg: number | null, water: 'fresh' | 'salt', speedMPerS: number | null }} HullInputs */

/**
 * @typedef {object} StrengthInputs What the Strength check form holds (`TODO/ui-208`).
 * @property {'cantilever' | 'beam' | 'column'} held How it is held.
 * @property {string} side The held side (`-x` ... `+z`): the clamped end, or the column's base.
 * @property {string} axis A beam's length: its two supports are this axis's two ends (`x`, `y`, `z`).
 * @property {number | null} load The load, in `unit`; required.
 * @property {'N' | 'kg' | 'lb'} unit
 * @property {string} direction The side the load pushes towards (`-z` is down).
 * @property {string} endCondition A column's ends, a key of the tool's list; `''` until chosen.
 * @property {boolean} holdsPerson
 * @property {boolean} overhead
 */

/**
 * @typedef {object} StressInputs What the Stress analysis form holds (`TODO/ui-209`).
 * @property {'static' | 'modal'} mode Stress, or Vibration.
 * @property {string} heldSide The held face (`-x` ... `+z`); `''` until chosen, since a body held nowhere flies away.
 * @property {string} loadSide The loaded face; `''` until chosen. Stress only.
 * @property {number | null} load The force, in `unit`; required for Stress.
 * @property {'N' | 'kg' | 'lb'} unit
 * @property {string} direction The side the force pushes towards (`-z` is down).
 * @property {'pla' | 'petg'} material
 * @property {boolean} holdsPerson
 * @property {boolean} overhead
 */

/** The marker's owner id in `stores/analysisMarker.js`, so the panel's marker is told from a chat card's. */
export const PANEL_MARKER_ID = 'analysis-panel'

/** What each kind is called on screen. */
export const ANALYSIS_TITLES = Object.freeze(/** @type {Record<AnalysisKind, string>} */ ({ tipping: 'Will it tip?', hull: 'Where does it float?', strength: 'Strength check', stress: 'Stress analysis' }))

/** The Help topic each kind's **?** opens (`src/help/topics.js`). */
export const ANALYSIS_HELP = Object.freeze(/** @type {Record<AnalysisKind, string>} */ ({ tipping: 'tipping', hull: 'hull', strength: 'strength', stress: 'stress' }))

const tipping = createTippingTool()
const hull = createHullTool()
const strength = createStrengthTool()
const stress = createStressTool()

/** The kinds that wait for **Check** with inputs, rather than running when opened. */
const ASKS_FIRST = new Set(['hull', 'strength', 'stress'])

/** @returns {StrengthInputs} */
const blankStrengthInputs = () => ({ held: 'cantilever', side: '-x', axis: 'x', load: null, unit: 'kg', direction: '-z', endCondition: '', holdsPerson: false, overhead: false })

/** @returns {StressInputs} */
const blankStressInputs = () => ({ mode: 'static', heldSide: '', loadSide: '', load: null, unit: 'N', direction: '-z', material: 'pla', holdsPerson: false, overhead: false })

/**
 * `TODO/ui-209`: the `analyse_stress` input a form's choices stand for. The tool takes a side by name,
 * so no point is worked out here: the held face is a support, and for Stress the loaded face carries the
 * force in the chosen direction. Vibration has no load. `cellCount` and `modeCount` are left to the
 * tool's defaults.
 *
 * @param {string} bodyId
 * @param {StressInputs} inputs
 * @returns {Record<string, any>}
 */
export function stressInputOf(bodyId, inputs) {
  const modal = inputs.mode === 'modal'
  /** @type {Record<string, any>} */
  const input = { ids: [bodyId], mode: modal ? 'modal' : 'static', fixed: [{ side: stressSideName(inputs.heldSide) }], material: inputs.material }
  if (modal) return input
  input.loads = [{ side: stressSideName(inputs.loadSide), force: { value: inputs.load, unit: inputs.unit }, direction: sideDirection(inputs.direction) }]
  input.holdsPerson = inputs.holdsPerson
  input.overhead = inputs.overhead
  return input
}

/**
 * `TODO/ui-208`: the `check_strength` input a form's choices stand for. The sides become points on the
 * body in world millimetres (`core/analysis/sidePoint.js`): a cantilever is held at the chosen end and
 * loaded at the other; a beam rests on the two ends of its axis, loaded midway on the surface the load
 * arrives at; a column stands on the chosen end, pushed along its length towards it. `buildDirection` is
 * left out, so the tool's own "as it sits" default applies.
 *
 * @param {import('../core/kernel/group.js').Group | import('@jscad/modeling').geometries.geom3.Geom3} geometry
 * @param {string} bodyId
 * @param {StrengthInputs} inputs
 * @returns {{ input: Record<string, any> } | { error: string }}
 */
export function strengthInputOf(geometry, bodyId, inputs) {
  const column = inputs.held === 'column'
  const direction = column ? sideDirection(/** @type {any} */ (inputs.side)) : sideDirection(/** @type {any} */ (inputs.direction))
  /** @type {Record<string, any>} */
  const input = {
    ids: [bodyId],
    loadCase: inputs.held,
    load: { value: inputs.load, unit: inputs.unit },
    loadDirection: direction,
    holdsPerson: inputs.holdsPerson,
    overhead: inputs.overhead,
  }
  if (column) input.endCondition = inputs.endCondition
  if (inputs.held === 'beam') {
    const points = beamPointsOf(geometry, /** @type {any} */ (inputs.axis), direction)
    if (!points.ok) return { error: points.reason }
    input.heldAtMm = points.heldAtMm
    input.loadAtMm = points.loadAtMm
    return { input }
  }
  const held = sidePointOf(geometry, /** @type {any} */ (inputs.side))
  if (!held.ok) return { error: held.reason }
  const load = sidePointOf(geometry, oppositeSide(/** @type {any} */ (inputs.side)))
  if (!load.ok) return { error: load.reason }
  input.heldAtMm = [held.pointMm]
  input.loadAtMm = load.pointMm
  return { input }
}

/** @typedef {{ signal: AbortSignal, onProgress: (fraction: number) => void }} RunIo What a long run reads: Stop, and a place to say how far it is. */

/**
 * How each kind runs: the tool's own `run`, read-only, with only the document in its context.
 *
 * @type {Readonly<Record<AnalysisKind, (document: import('../core/document.js').WarpDocument, bodyId: string, inputs: any, io: RunIo) => any>>}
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
  // `TODO/ui-208`: the form's sides become points, then the tool's own `run()` answers.
  strength: (document, bodyId, inputs) => {
    const body = document.bodies().find((candidate) => candidate.id === bodyId)
    if (body === undefined) return { error: 'That body is no longer in the model.' }
    const request = strengthInputOf(body.geometry, bodyId, inputs)
    if ('error' in request) return request
    return strength.run(/** @type {any} */ ({ document }), request.input)
  },
  // `TODO/ui-209`: a long read. The tool answers `{ pending }` (a promise) once its refusals are past: the
  // solve runs in the analysis worker, with Stop (`signal`), a progress fraction and, since this document
  // is the live one, a stale answer discarded by the tool itself. `origin: 'ai'` so the tool keeps a field.
  stress: (document, bodyId, inputs, io) =>
    stress.run(
      /** @type {any} */ ({
        document,
        origin: 'ai',
        signal: io.signal,
        onProgress: io.onProgress,
        liveGeometryOf: (/** @type {string} */ id) => document.bodies().find((candidate) => candidate.id === id)?.geometry,
      }),
      stressInputOf(bodyId, inputs),
    ),
})

/** @returns {HullInputs} */
const blankHullInputs = () => ({ weightKg: null, water: 'fresh', speedMPerS: null })

export const useAnalysisPanelStore = defineStore('analysisPanel', () => {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const timeline = useTimelineStore()
  const sketchEditor = useSketchEditorStore()
  const marker = useAnalysisMarkerStore()
  const resultField = useResultFieldStore()

  /** @type {import('vue').Ref<AnalysisKind | null>} */
  const kind = ref(null)
  const bodyId = ref('')
  /** @type {import('vue').Ref<'idle' | 'running' | 'done' | 'failed' | 'stopped'>} */
  const status = ref('idle')
  /** @type {import('vue').ShallowRef<Record<string, any> | null>} The tool's result, as it gave it. */
  const result = shallowRef(null)
  /** @type {import('vue').Ref<string | null>} The tool's own sentence when it could not check the body. */
  const error = ref(null)
  const open = computed(() => kind.value !== null)
  /** The answer on screen is for a body that has since changed. */
  const hullInputs = reactive(blankHullInputs())
  const strengthInputs = reactive(blankStrengthInputs())
  const stressInputs = reactive(blankStressInputs())
  /** How far a long run is, 0 to 1 (`TODO/ui-209`). */
  const progress = ref(0)
  /** The inputs the answer on screen was asked with (a plain copy): an answer is stale once they differ. */
  const ranWith = ref(/** @type {any} */ (null))
  /** The form of the open kind, or `null` for a kind with none. */
  const currentInputs = () => (kind.value === 'hull' ? hullInputs : kind.value === 'strength' ? strengthInputs : kind.value === 'stress' ? stressInputs : null)
  const inputsChanged = computed(() => {
    const now = currentInputs()
    return now !== null && ranWith.value !== null && JSON.stringify(ranWith.value) !== JSON.stringify(now)
  })
  const stale = computed(() => (status.value === 'running' && result.value !== null) || (result.value !== null && inputsChanged.value))
  /**
   * Hull: a weight above zero (the tool needs one), and a speed, if given, above zero. Strength: a load
   * above zero, and for a column how its ends are held, which the tool never assumes.
   */
  const canCheck = computed(() => {
    if (kind.value === 'hull') return typeof hullInputs.weightKg === 'number' && hullInputs.weightKg > 0 && (hullInputs.speedMPerS === null || hullInputs.speedMPerS > 0)
    if (kind.value === 'strength') return typeof strengthInputs.load === 'number' && strengthInputs.load > 0 && (strengthInputs.held !== 'column' || strengthInputs.endCondition !== '')
    if (kind.value === 'stress') {
      const held = stressInputs.heldSide !== ''
      if (stressInputs.mode === 'modal') return held
      const load = stressInputs.load
      return held && stressInputs.loadSide !== '' && stressInputs.loadSide !== stressInputs.heldSide && typeof load === 'number' && load > 0
    }
    return false
  })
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
  /** @type {AbortController | null} The run in flight, so Stop, a new run and closing can end it. */
  let running = null

  /** End the run in flight, if any: the tool stops the solve and keeps nothing. */
  function abortRun() {
    running?.abort()
    running = null
  }

  /** Take the colours off the part, if this panel put them there. */
  function hideField() {
    if (resultField.isShown(PANEL_MARKER_ID)) resultField.hide()
  }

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
    if (out?.cancelled === true) {
      result.value = null
      error.value = null
      status.value = 'stopped'
      return
    }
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
    // A hull or a strength check asks only once Check is pressed: an edit re-runs with the inputs it was last asked with.
    if (ASKS_FIRST.has(which) && ranWith.value === null) return
    asked = body.geometry
    const mine = (request += 1)
    abortRun()
    const controller = new AbortController()
    running = controller
    progress.value = 0
    // A long run replaces what was on screen; the old answer would sit beside a bar that is working on the next.
    if (which === 'stress') {
      result.value = null
      error.value = null
    }
    status.value = 'running'
    const io = {
      signal: controller.signal,
      onProgress: (/** @type {number} */ fraction) => {
        if (mine === request) progress.value = fraction
      },
    }
    try {
      let out = RUNNERS[which](toRaw(documentStore.raw), bodyId.value, ranWith.value ?? currentInputs(), io)
      // A long read answers `{ pending }`, a promise of its result.
      if (out && typeof out === 'object' && out.pending) out = out.pending
      if (out && typeof out.then === 'function') out.then((/** @type {any} */ value) => settle(mine, value), (/** @type {unknown} */ caught) => fail(mine, caught))
      else settle(mine, out)
    } catch (caught) {
      fail(mine, caught)
    }
  }

  /** **Check** (`TODO/ui-207`, `ui-208`): ask the kind's tool with the inputs as they are now. */
  function check() {
    const now = currentInputs()
    if (now === null || !canCheck.value) return
    hideField()
    if (marker.isShown(PANEL_MARKER_ID)) marker.hide()
    ranWith.value = { ...now }
    run()
  }

  /**
   * **Stop** (`TODO/ui-209`): end the long run at once. The answer is never kept and nothing was written;
   * the inputs stay, so Run asks again. A late reply from the worker is ignored.
   */
  function stop() {
    if (status.value !== 'running' || running === null) return
    request += 1
    abortRun()
    result.value = null
    error.value = null
    status.value = 'stopped'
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
    Object.assign(strengthInputs, blankStrengthInputs())
    Object.assign(stressInputs, blankStressInputs())
    ranWith.value = null
    run()
  }

  /** Put it away. Nothing was written, so there is nothing to take back. */
  function close() {
    request += 1
    abortRun()
    hideField()
    if (marker.isShown(PANEL_MARKER_ID)) marker.hide()
    kind.value = null
    bodyId.value = ''
    status.value = 'idle'
    result.value = null
    error.value = null
    asked = null
    Object.assign(hullInputs, blankHullInputs())
    Object.assign(strengthInputs, blankStrengthInputs())
    Object.assign(stressInputs, blankStressInputs())
    progress.value = 0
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

  /**
   * An edit to the body under a Stress analysis (`TODO/ui-209`). A solve takes seconds and is never
   * restarted by an edit: one still running is left to say, in the tool's own sentence, that its answer
   * was discarded; one that finished no longer describes the body, so it is dropped with a sentence.
   *
   * @param {unknown} geometry
   */
  function editedUnderStress(geometry) {
    if (status.value !== 'done') return
    asked = geometry
    hideField()
    result.value = null
    error.value = 'The body changed, so this result no longer describes it. Run it again.'
    status.value = 'failed'
  }

  watch(
    () => documentStore.version,
    () => {
      if (!open.value) return
      const body = bodyNow()
      if (body === undefined) close()
      else if (body.geometry !== asked) {
        if (kind.value === 'stress') editedUnderStress(body.geometry)
        else run()
      }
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

  return { kind, bodyId, status, result, error, open, stale, covered, title, helpTopic, hullInputs, strengthInputs, stressInputs, progress, canCheck, start, check, stop, close, tiltIt, setCovered }
})
