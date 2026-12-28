// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Analyse** panel's session (`TODO/ui-206`): what the Inspector's Analyse section opens and
 * `viewport/AnalysisPanel.vue` shows. UI state only, and **nothing is written to the document** but by
 * Lighten's **Apply**.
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
 *   A Lighten whose mesh is ready can also be ended short (`TODO/FIND-ui-216`): {@link useMeshNow} aborts its search
 *   for pockets alone, through a second controller, and the mesh previews.
 *
 * - **Lighten** (`TODO/ui-210`) is the one analysis that can change the project. The long read
 *   (`optimiseLighten`, the tool's own) writes nothing: its shape is a **preview** the 3D view draws, held
 *   in a plain variable and dropped on Apply, Discard, a new run, an edit and closing. **Apply** checks
 *   the original again and lands it through the document store as one `local` step, which Undo takes back.
 *
 * The result is a plain object in a `shallowRef`: never deep-reactive.
 *
 * @module stores/analysisPanel
 */

import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, toRaw, watch } from 'vue'

import { lightenedToast } from '../ai/analysisCard.js'
import { createHullTool } from '../ai/tools/hull.js'
import { landingFailure, optimiseLighten, writeLightened } from '../ai/tools/lighten.js'
import { createStrengthTool } from '../ai/tools/strength.js'
import { createStressTool } from '../ai/tools/stress.js'
import { createTippingTool } from '../ai/tools/tipping.js'
import { createWingTool, wingDefaultSpanMm } from '../ai/tools/wing.js'
import { loadLinesOf } from '../core/analysis/loadLine.js'
import { beamPointsOf, endPointsOf, oppositeSide, sideDirection, stressSideName } from '../core/analysis/sidePoint.js'
import { userReason } from '../core/userReason.js'
import { useAnalysisMarkerStore } from './analysisMarker.js'
import { useDocumentStore } from './document.js'
import { useAssistantStore } from './assistant.js'
import { useResultFieldStore } from './resultField.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTiltTestStore } from './tiltTest.js'
import { usePanelLayoutStore } from './panelLayout.js'
import { useTimelineStore } from './timeline.js'
import { useToastsStore } from './toasts.js'

/** @typedef {'tipping' | 'hull' | 'strength' | 'stress' | 'wing' | 'lighten'} AnalysisKind */

/**
 * @typedef {object} WingInputs What the Wing loads form holds (`TODO/ui-211`).
 * @property {number | null} massKg The plane's all-up mass; required.
 * @property {number} loadFactor In g, within {@link LOAD_FACTOR}.
 * @property {number | null} spanMm The real tip-to-tip span; blank is the tool's own default.
 * @property {string} sparId The spar's body id, or `''` for none.
 * @property {'pla' | 'petg'} material The spar's; read only with a spar.
 */

/** The load factors Wing loads offers, in g. */
export const LOAD_FACTOR = Object.freeze({ min: 1, max: 10, start: 4 })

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

/**
 * @typedef {object} LightenInputs What the Lighten form holds (`TODO/ui-210`).
 * @property {string} heldSide The held face (`-x` ... `+z`); `''` until chosen.
 * @property {string} loadSide The loaded face; `''` until chosen.
 * @property {number | null} load The force, in `unit`; required.
 * @property {'N' | 'kg' | 'lb'} unit
 * @property {string} direction The side the force pushes towards (`-z` is down).
 * @property {string[]} keepSides The faces that stay solid; the tool needs at least one and never assumes it.
 * @property {string} bedSide The side on the print bed (`-x` ... `+z`); `-z` is as it sits.
 * @property {number} keepPercent How much of the volume to keep, within {@link KEEP_PERCENT}.
 * @property {'pla' | 'petg'} material
 */

/** How much of its volume Lighten can be asked to keep, percent. */
export const KEEP_PERCENT = Object.freeze({ min: 20, max: 80, start: 50 })

/** The marker's owner id in `stores/analysisMarker.js`, so the panel's marker is told from a chat card's. */
export const PANEL_MARKER_ID = 'analysis-panel'

/** What each kind is called on screen. */
export const ANALYSIS_TITLES = Object.freeze(/** @type {Record<AnalysisKind, string>} */ ({ tipping: 'Will it tip?', hull: 'Where does it float?', strength: 'Strength check', stress: 'Stress analysis', wing: 'Wing loads', lighten: 'Lighten' }))

/** The Help topic each kind's **?** opens (`src/help/topics.js`). */
export const ANALYSIS_HELP = Object.freeze(/** @type {Record<AnalysisKind, string>} */ ({ tipping: 'tipping', hull: 'hull', strength: 'strength', stress: 'stress', wing: 'wing', lighten: 'lighten' }))

const tipping = createTippingTool()
const hull = createHullTool()
const strength = createStrengthTool()
const stress = createStressTool()
const wing = createWingTool()

/** The kinds that wait for **Check** with inputs, rather than running when opened. */
const ASKS_FIRST = new Set(['hull', 'strength', 'stress', 'wing', 'lighten'])

/** The kinds whose run takes seconds, in the worker: an edit never restarts one. */
const LONG = new Set(['stress', 'lighten'])

/** @returns {StrengthInputs} */
const blankStrengthInputs = () => ({ held: 'cantilever', side: '-x', axis: 'x', load: null, unit: 'kg', direction: '-z', endCondition: '', holdsPerson: false, overhead: false })

/** @returns {StressInputs} */
const blankStressInputs = () => ({ mode: 'static', heldSide: '', loadSide: '', load: null, unit: 'N', direction: '-z', material: 'pla', holdsPerson: false, overhead: false })

/** @returns {LightenInputs} */
const blankLightenInputs = () => ({ heldSide: '', loadSide: '', load: null, unit: 'N', direction: '-z', keepSides: [], bedSide: '-z', keepPercent: KEEP_PERCENT.start, material: 'pla' })

/** @returns {WingInputs} */
const blankWingInputs = () => ({ massKg: null, loadFactor: LOAD_FACTOR.start, spanMm: null, sparId: '', material: 'pla' })

/**
 * `TODO/ui-211`: the `analyse_wing` input a form's choices stand for. The airspeed, the maximum lift
 * coefficient and the print direction are left to the tool's stated defaults.
 *
 * @param {string} bodyId
 * @param {WingInputs} inputs
 * @returns {Record<string, any>}
 */
export function wingInputOf(bodyId, inputs) {
  return {
    ids: [bodyId],
    massKg: inputs.massKg,
    loadFactor: inputs.loadFactor,
    ...(inputs.spanMm === null ? {} : { spanMm: inputs.spanMm }),
    ...(inputs.sparId === '' ? {} : { sparId: inputs.sparId, material: inputs.material }),
  }
}

/**
 * `TODO/ui-210`: the `lighten_part` input a form's choices stand for. The tool takes every side by name;
 * the cells and the iterations are left to its defaults. The printer's up (`buildDirection`) points away
 * from the side on the bed (`TODO/ui-214`): −Z on the bed is `[0, 0, 1]`.
 *
 * @param {string} bodyId
 * @param {LightenInputs} inputs
 * @returns {Record<string, any>}
 */
export function lightenInputOf(bodyId, inputs) {
  return {
    ids: [bodyId],
    fixed: [{ side: stressSideName(inputs.heldSide) }],
    loads: [{ side: stressSideName(inputs.loadSide), force: { value: inputs.load, unit: inputs.unit }, direction: sideDirection(inputs.direction) }],
    keep: inputs.keepSides.map((side) => ({ side: stressSideName(side) })),
    target: { volumeFraction: inputs.keepPercent / 100 },
    material: inputs.material,
    buildDirection: sideDirection(oppositeSide(/** @type {any} */ (inputs.bedSide))),
  }
}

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
 * @param {import('../core/analysis/loadLine.js').FaceMiddles} [middles] The middles a lightened mesh's faces had (`TODO/core-214`).
 * @returns {{ input: Record<string, any> } | { error: string }}
 */
export function strengthInputOf(geometry, bodyId, inputs, middles = {}) {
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
    const points = beamPointsOf(geometry, /** @type {any} */ (inputs.axis), direction, middles)
    if (!points.ok) return { error: points.reason }
    input.heldAtMm = points.heldAtMm
    input.loadAtMm = points.loadAtMm
    return { input }
  }
  const ends = endPointsOf(geometry, /** @type {any} */ (inputs.side), middles)
  if (!ends.ok) return { error: ends.reason }
  input.heldAtMm = [ends.heldMm]
  input.loadAtMm = ends.farMm
  return { input }
}

/**
 * @typedef {{ signal: AbortSignal, onProgress: (fraction: number, stage?: string) => void, meshNow: AbortSignal, onMeshReady: () => void }} RunIo
 *   What a long run reads: Stop, and a place to say how far it is. Lighten alone reads `meshNow` and `onMeshReady`.
 */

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
    const request = strengthInputOf(body.geometry, bodyId, inputs, loadLinesOf(document, body))
    if ('error' in request) return request
    return strength.run(/** @type {any} */ ({ document }), request.input)
  },
  // `TODO/ui-209`: a long read. The tool answers `{ pending }` (a promise) once its refusals are past: the
  // solve runs in the analysis worker, with Stop (`signal`), a progress fraction and, since this document
  // is the live one, a stale answer discarded by the tool itself. `origin: 'ai'` so the tool keeps a field,
  // and `byHand` (`TODO/ui-212`) so no refusal names an input or a tool a person here does not have.
  stress: (document, bodyId, inputs, io) =>
    stress.run(
      /** @type {any} */ ({
        document,
        origin: 'ai',
        byHand: true,
        signal: io.signal,
        onProgress: io.onProgress,
        liveGeometryOf: (/** @type {string} */ id) => document.bodies().find((candidate) => candidate.id === id)?.geometry,
      }),
      stressInputOf(bodyId, inputs),
    ),
  // `TODO/ui-211`: `byHand`, so no sentence names an input the panel has no control for.
  wing: (document, bodyId, inputs) => wing.run(/** @type {any} */ ({ document, byHand: true }), wingInputOf(bodyId, inputs)),
  // `TODO/ui-210`: the tool's long read alone, on the live document. It writes nothing; Apply does.
  lighten: (document, bodyId, inputs, io) => optimiseLighten(document, { ...lightenInputOf(bodyId, inputs), ...e2eLightenMesh() }, { ...io, byHand: true }),
})

/**
 * The e2e build alone: a spec may ask for a coarser mesh where the run only has to finish (its Discard run).
 * The shipped app always takes the tool's default.
 *
 * @returns {{ cellCount?: number }}
 */
function e2eLightenMesh() {
  if (import.meta.env.VITE_E2E_HOOKS !== '1') return {}
  const cellCount = /** @type {any} */ (globalThis).__e2eLightenCells
  return typeof cellCount === 'number' ? { cellCount } : {}
}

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
  /** Counts the analyses opened, so the panel can start each at its head (`TODO/ui-232`). */
  const session = ref(0)
  /**
   * Counts the answers somebody asked for, as each arrives (`TODO/ui-232`): Check, Run, Lighten, Stop and a
   * refused Apply. An edit working a result out again is not one, nor is an answer to inputs since changed.
   */
  const arrivals = ref(0)
  /** The answer on screen is for a body that has since changed. */
  const hullInputs = reactive(blankHullInputs())
  const strengthInputs = reactive(blankStrengthInputs())
  const stressInputs = reactive(blankStressInputs())
  const lightenInputs = reactive(blankLightenInputs())
  const wingInputs = reactive(blankWingInputs())
  /** The span the tool assumes for the open wing, mm (`TODO/ui-211`): the Real span field's placeholder. */
  const wingDefaultSpan = ref(/** @type {number | null} */ (null))
  /** The spar choices: every other body that is not hidden, in the object list's order. */
  const wingSpars = computed(() =>
    documentStore.bodies.filter((body) => body.id !== bodyId.value && body.viewHidden !== true).map((body) => ({ id: body.id, name: body.name })),
  )
  /** How far a long run is, 0 to 1 (`TODO/ui-209`). */
  const progress = ref(0)
  /** What a long run is doing, in the tool's words; empty for one that does not say (`TODO/FIND-ai-086`). */
  const stage = ref('')
  /** Lighten has its mesh and is looking for pockets: **Use the mesh now** is on offer (`TODO/FIND-ui-216`). */
  const meshReady = ref(false)
  /** The inputs the answer on screen was asked with (a plain copy): an answer is stale once they differ. */
  const ranWith = ref(/** @type {any} */ (null))
  /** The form of the open kind, or `null` for a kind with none. */
  const currentInputs = () => (kind.value === 'hull' ? hullInputs : kind.value === 'strength' ? strengthInputs : kind.value === 'stress' ? stressInputs : kind.value === 'wing' ? wingInputs : kind.value === 'lighten' ? lightenInputs : null)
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
    if (kind.value === 'wing') {
      const { massKg, loadFactor, spanMm } = wingInputs
      return typeof massKg === 'number' && massKg > 0 && loadFactor >= LOAD_FACTOR.min && loadFactor <= LOAD_FACTOR.max && (spanMm === null || spanMm > 0)
    }
    if (kind.value === 'lighten') {
      const { heldSide, loadSide, load, keepSides, keepPercent } = lightenInputs
      const faces = heldSide !== '' && loadSide !== '' && loadSide !== heldSide && keepSides.length > 0
      return faces && typeof load === 'number' && load > 0 && keepPercent >= KEEP_PERCENT.min && keepPercent <= KEEP_PERCENT.max
    }
    return false
  })
  /**
   * At phone width a sheet asked for over the panel would share the bottom of the view with it. So while
   * the Inspector's sheet, History's, the Assistant's (at any height, folded too) or the Library's is
   * open the panel steps aside (its session kept, a run still going) and comes back when that sheet
   * closes. History's (`TODO/ui-222`) and the Assistant's (`TODO/ui-226`) are read here; the Inspector's
   * open state is its own and the Library's (`TODO/ui-227`) is the root view's, so each is told. From
   * tablet width up History is a dock, the Library a column, and the panel is not along the foot.
   */
  const inspectorCovering = ref(false)
  const librarySheetOpen = ref(false)
  const panelLayout = usePanelLayoutStore()
  const assistant = useAssistantStore()
  const phoneSheetOpen = computed(() => timeline.open || assistant.view === 'chat' || librarySheetOpen.value)
  const covered = computed(() => inspectorCovering.value || (panelLayout.layout.phone && phoneSheetOpen.value))
  /** @param {boolean} on The Inspector's open sheet is over the panel (`Inspector.vue` sets this). */
  const setCovered = (on) => {
    inspectorCovering.value = on
  }
  /** @param {boolean} on The Library's phone sheet is open (`AppView.vue` sets this). */
  const setLibraryOpen = (on) => {
    librarySheetOpen.value = on
  }
  /** The panel's measured height in CSS px, 0 while it is not drawn: a phone lifts the view's chrome over it (`TODO/ui-215`). */
  const sheetHeightPx = ref(0)
  /** @param {number} px */
  const setSheetHeightPx = (px) => {
    sheetHeightPx.value = px
  }
  const title = computed(() => (kind.value === null ? '' : ANALYSIS_TITLES[kind.value]))
  const helpTopic = computed(() => (kind.value === null ? '' : ANALYSIS_HELP[kind.value]))

  // Plain, never reactive: the body's geometry as last asked about.
  /** @type {unknown} */
  let asked = null
  /** @type {unknown} Wing loads alone: the chosen spar's geometry as last asked about. */
  let askedSpar = null
  let request = 0
  /** The request Check, Run or Lighten made, whose answer counts in `arrivals`. */
  let wanted = 0
  /** @type {AbortController | null} The run in flight, so Stop, a new run and closing can end it. */
  let running = null
  /** @type {AbortController | null} Ends that run's search for pockets alone. */
  let meshOnly = null

  /**
   * **Lighten**'s finished shape, waiting for Apply or Discard. Plain, never reactive: it holds the
   * surface's typed arrays. `previewRevision` counts its comings and goings for the 3D view.
   *
   * @type {import('../ai/tools/lighten.js').LightenOutcome | null}
   */
  let prepared = null
  const previewRevision = ref(0)
  const previewing = ref(false)
  /** @type {import('vue').ShallowRef<{ value: number, min: number, max: number } | null>} */
  const margin = shallowRef(null)

  /** @param {import('../ai/tools/lighten.js').LightenOutcome | null} next */
  function setPrepared(next) {
    if (prepared === next) return
    prepared = next
    margin.value = next?.margin ?? null
    previewing.value = next !== null
    previewRevision.value += 1
  }

  /**
   * The surface to draw see-through, world millimetres, or `null`. Not reactive: read it when
   * `previewRevision` moves.
   *
   * @returns {{ positions: Float32Array, indices: Uint32Array } | null}
   */
  const previewMesh = () => prepared?.mesh ?? null

  /** Apply lands what is on screen: not an answer the inputs have since moved away from. */
  const canApply = computed(() => previewing.value && status.value === 'done' && !inputsChanged.value)

  /** End the run in flight, if any: the tool stops the solve and keeps nothing. */
  function abortRun() {
    running?.abort()
    running = null
    meshOnly = null
    meshReady.value = false
    stage.value = ''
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
    meshReady.value = false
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
      arrive(mine)
      return
    }
    if (kind.value === 'lighten') {
      setPrepared(out)
      result.value = out.result
    } else result.value = out
    error.value = null
    status.value = 'done'
    arrive(mine)
  }

  /** @param {number} mine Count this answer if it was asked for and still answers what the form says. */
  function arrive(mine) {
    // A preview takes the form's place, so it comes into view whatever the inputs now say.
    if (mine === wanted && (previewing.value || !inputsChanged.value)) arrivals.value += 1
  }

  /** @param {number} mine @param {unknown} caught */
  function fail(mine, caught) {
    if (mine !== request) return
    meshReady.value = false
    result.value = null
    error.value = userReason(caught instanceof Error ? caught.message : String(caught))
    status.value = 'failed'
    arrive(mine)
  }

  /** @param {string} id @returns {unknown} That body's geometry as it is now. */
  const geometryOf = (id) =>
    toRaw(documentStore.raw)
      .bodies()
      .find((candidate) => candidate.id === id)?.geometry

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
    askedSpar = which === 'wing' && ranWith.value?.sparId ? geometryOf(ranWith.value.sparId) : null
    const mine = (request += 1)
    abortRun()
    const controller = new AbortController()
    running = controller
    const search = new AbortController()
    meshOnly = search
    progress.value = 0
    // A long run replaces what was on screen; the old answer would sit beside a bar that is working on the next.
    if (LONG.has(which)) {
      setPrepared(null)
      result.value = null
      error.value = null
    }
    status.value = 'running'
    const io = {
      signal: controller.signal,
      onProgress: (/** @type {number} */ fraction, /** @type {string | undefined} */ now) => {
        if (mine !== request) return
        progress.value = fraction
        stage.value = now ?? ''
      },
      meshNow: search.signal,
      // A mesh of a body edited since the run began is one the tool will discard: nothing to offer.
      onMeshReady: () => {
        if (mine === request && bodyNow()?.geometry === asked) meshReady.value = true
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
    wanted = request + 1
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
    arrivals.value += 1
  }

  /**
   * **Use the mesh now** (`TODO/FIND-ui-216`): end the search for pockets and keep the mesh the run already has. The run
   * goes on to its answer, the mesh preview; nothing is written until Apply.
   */
  function useMeshNow() {
    if (status.value !== 'running' || !meshReady.value) return
    meshReady.value = false
    meshOnly?.abort()
  }

  /** Show a sentence in place of the answer, and drop the preview. @param {string} sentence */
  function refuse(sentence) {
    setPrepared(null)
    result.value = null
    error.value = sentence
    status.value = 'failed'
  }

  /**
   * **Apply** (`TODO/ui-210`): land the previewed shape as one `local` step (pockets cut from the original, or a
   * mesh in and the original hidden), select it and close. The original is checked again first: one edited since the run is
   * refused in the tool's own sentence, and nothing lands.
   */
  function apply() {
    if (prepared === null || !canApply.value) return
    const { landing, result: figures, stale: staleNow } = prepared
    const changed = staleNow()
    if (changed !== null) {
      refuse(changed.error)
      arrivals.value += 1
      return
    }
    const name = figures.original.name
    /** @type {{ id: string }} */
    let made
    try {
      made = documentStore.replaceBody(
        landing.bodyId,
        (document, transaction) => writeLightened(document, { ...landing, name: `${name} (lightened)`, exactName: true }, transaction),
        { label: `Lighten ${name}`, hides: landing.features === undefined },
      )
    } catch (caught) {
      refuse(landingFailure(caught))
      arrivals.value += 1
      return
    }
    close()
    selection.select(made.id)
    useToastsStore().show({ key: 'lighten', text: lightenedToast(figures), testid: 'lighten-toast' })
  }

  /** **Discard** (`TODO/ui-210`): drop the preview. Nothing was written; the inputs stay for another go. */
  function discard() {
    if (prepared === null) return
    setPrepared(null)
    result.value = null
    error.value = null
    ranWith.value = null
    status.value = 'idle'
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
    session.value += 1
    Object.assign(hullInputs, blankHullInputs())
    Object.assign(strengthInputs, blankStrengthInputs())
    Object.assign(stressInputs, blankStressInputs())
    Object.assign(lightenInputs, blankLightenInputs())
    Object.assign(wingInputs, blankWingInputs())
    wingDefaultSpan.value = next === 'wing' ? wingDefaultSpanMm(toRaw(documentStore.raw), id) : null
    ranWith.value = null
    run()
  }

  /** Put it away, a preview with it. Nothing was written, so there is nothing to take back. */
  function close() {
    request += 1
    abortRun()
    setPrepared(null)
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
    Object.assign(lightenInputs, blankLightenInputs())
    Object.assign(wingInputs, blankWingInputs())
    wingDefaultSpan.value = null
    askedSpar = null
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
   * An edit to the body under a long run (`TODO/ui-209`, `ui-210`). A solve takes seconds and is never
   * restarted by an edit: one still running is left to say, in the tool's own sentence, that its answer
   * was discarded; one that finished no longer describes the body, so it is dropped with a sentence.
   *
   * @param {unknown} geometry
   */
  function editedUnderLongRun(geometry) {
    if (status.value === 'running') meshReady.value = false
    if (status.value !== 'done') return
    asked = geometry
    hideField()
    refuse(prepared?.stale()?.error ?? 'The body changed, so this result no longer describes it. Run it again.')
  }

  /**
   * **Wing loads** (`TODO/ui-211`) reads two bodies, so an edit to the spar asks again too. A spar that has left
   * the model or been hidden is no longer a choice: the select goes back to None and the loads are worked again.
   *
   * @param {unknown} geometry The wing's, as it is now.
   */
  function editedUnderWing(geometry) {
    const listed = (/** @type {string} */ id) => wingSpars.value.some((spar) => spar.id === id)
    if (wingInputs.sparId !== '' && !listed(wingInputs.sparId)) wingInputs.sparId = ''
    const ran = ranWith.value?.sparId ?? ''
    const gone = ran !== '' && !listed(ran)
    if (gone) ranWith.value = { ...ranWith.value, sparId: '' }
    const moved = geometry !== asked
    if (moved) wingDefaultSpan.value = wingDefaultSpanMm(toRaw(documentStore.raw), bodyId.value)
    if (gone || moved || (ran !== '' && geometryOf(ran) !== askedSpar)) run()
  }

  watch(
    () => documentStore.version,
    () => {
      if (!open.value) return
      const body = bodyNow()
      if (body === undefined) close()
      else if (kind.value === 'wing') editedUnderWing(body.geometry)
      else if (body.geometry !== asked) {
        if (LONG.has(kind.value ?? '')) editedUnderLongRun(body.geometry)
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

  return { kind, bodyId, session, arrivals, status, result, error, open, stale, covered, title, helpTopic, hullInputs, strengthInputs, stressInputs, lightenInputs, wingInputs, wingSpars, wingDefaultSpanMm: wingDefaultSpan, stage, meshReady, progress, canCheck, canApply, margin, previewing, previewRevision, previewMesh, start, check, stop, useMeshNow, apply, discard, close, tiltIt, setCovered, setLibraryOpen, sheetHeightPx, setSheetHeightPx }
})
