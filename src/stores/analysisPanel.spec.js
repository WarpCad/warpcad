// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { LOAD_LINES_PARAM } from '../core/analysis/loadLine.js'
import { rotateRecord, translateRecord } from '../core/transform.js'
import { resetUserParts } from '../core/userPart.js'
import { buildMeshAsset } from '../io/meshAsset.js'
import { meshPartDefinition } from '../io/meshPart.js'
import { useAnalysisPanelStore } from './analysisPanel.js'
import { useDocumentStore } from './document.js'
import { usePanelLayoutStore } from './panelLayout.js'
import { useSelectionStore } from './selection.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useTiltTestStore } from './tiltTest.js'
import { useTimelineStore } from './timeline.js'

/**
 * `TODO/ui-206`: the Analyse panel's session. It runs the tool's own `run()` from the one registry, so
 * the panel reads what the Assistant is told, and it never writes the document.
 */

const LOCAL = { origin: 'local' }

/** @param {string} id @param {number[]} size @param {number[]} center */
const cube = (id, size, center) => ({ id, op: 'primitive.cuboid', name: id, params: { size, center } })

function setUp() {
  const documentStore = useDocumentStore()
  documentStore.append(cube('tower', [60, 60, 200], [0, 0, 100]), LOCAL)
  documentStore.append(cube('other', [10, 10, 10], [200, 0, 5]), LOCAL)
  const selection = useSelectionStore()
  selection.select('tower')
  return { documentStore, selection, panel: useAnalysisPanelStore() }
}

/** @param {any} documentStore @param {string} id @param {number[]} size @param {number[]} center */
function resize(documentStore, id, size, center) {
  const record = /** @type {any} */ (documentStore.raw.recordOf(id))
  documentStore.revise([{ id, record: { ...record, params: { ...record.params, size, center } } }])
}

beforeEach(() => setActivePinia(createPinia()))

describe('the Analyse panel session', () => {
  it('opens on one body and gives the tipping tool’s own result, writing nothing', () => {
    const { documentStore, panel } = setUp()
    const version = documentStore.version
    panel.start('tipping', 'tower')
    expect(panel.open).toBe(true)
    expect(panel.kind).toBe('tipping')
    expect(panel.bodyId).toBe('tower')
    expect(panel.status).toBe('done')
    expect(panel.result?.verdict).toBe('stands')
    expect(panel.result?.tipAngleDeg).toBeCloseTo(16.7, 1)
    expect(documentStore.version).toBe(version)
  })

  it('does not open on a body that is not in the model', () => {
    const { panel } = setUp()
    panel.start('tipping', 'nothing-here')
    expect(panel.open).toBe(false)
  })

  it('re-runs when the body changes, and not when another one does', async () => {
    const { documentStore, panel } = setUp()
    panel.start('tipping', 'tower')
    const first = panel.result
    resize(documentStore, 'other', [12, 12, 12], [200, 0, 6])
    await nextTick()
    expect(panel.result).toBe(first)
    resize(documentStore, 'tower', [60, 60, 100], [0, 0, 50])
    await nextTick()
    expect(panel.result).not.toBe(first)
    expect(panel.result?.tipAngleDeg).toBeCloseTo((Math.atan(30 / 50) * 180) / Math.PI, 2)
  })

  it('steps aside for History’s sheet on a phone only, keeping its session (TODO/ui-222)', () => {
    const { panel } = setUp()
    const layout = usePanelLayoutStore()
    const timeline = useTimelineStore()
    layout.setBodyWidth(390)
    panel.start('tipping', 'tower')
    const first = panel.result
    expect(panel.covered).toBe(false)
    timeline.setOpen(true)
    expect(panel.covered).toBe(true)
    expect(panel.open).toBe(true)
    // From tablet width History is a dock beside the panel.
    layout.setBodyWidth(820)
    expect(panel.covered).toBe(false)
    layout.setBodyWidth(390)
    timeline.setOpen(false)
    expect(panel.covered).toBe(false)
    expect(panel.result).toBe(first)
  })

  it('stays aside while either the Inspector’s sheet or History’s is over it (TODO/ui-222)', () => {
    const { panel } = setUp()
    usePanelLayoutStore().setBodyWidth(390)
    const timeline = useTimelineStore()
    panel.setCovered(true)
    timeline.setOpen(true)
    timeline.setOpen(false)
    expect(panel.covered).toBe(true)
    timeline.setOpen(true)
    panel.setCovered(false)
    expect(panel.covered).toBe(true)
    timeline.setOpen(false)
    expect(panel.covered).toBe(false)
  })

  it('steps aside for the Library’s sheet on a phone only, keeping its session (TODO/ui-227)', () => {
    const { panel } = setUp()
    const layout = usePanelLayoutStore()
    layout.setBodyWidth(390)
    panel.start('tipping', 'tower')
    const first = panel.result
    panel.setLibraryOpen(true)
    expect(panel.covered).toBe(true)
    expect(panel.open).toBe(true)
    // From tablet width the Library is a column beside the panel.
    layout.setBodyWidth(820)
    expect(panel.covered).toBe(false)
    layout.setBodyWidth(390)
    expect(panel.covered).toBe(true)
    panel.setLibraryOpen(false)
    expect(panel.covered).toBe(false)
    expect(panel.result).toBe(first)
  })

  it('stays aside while either the Library’s sheet or History’s is over it (TODO/ui-227)', () => {
    const { panel } = setUp()
    usePanelLayoutStore().setBodyWidth(390)
    const timeline = useTimelineStore()
    panel.setLibraryOpen(true)
    timeline.setOpen(true)
    panel.setLibraryOpen(false)
    expect(panel.covered).toBe(true)
    panel.setLibraryOpen(true)
    timeline.setOpen(false)
    expect(panel.covered).toBe(true)
    panel.setLibraryOpen(false)
    expect(panel.covered).toBe(false)
  })

  it('closes when the selection is anything but that one body', async () => {
    const { selection, panel } = setUp()
    panel.start('tipping', 'tower')
    selection.toggle('other')
    await nextTick()
    expect(panel.open).toBe(false)
    selection.select('tower')
    panel.start('tipping', 'tower')
    selection.clear()
    await nextTick()
    expect(panel.open).toBe(false)
  })

  it('closes on a History preview, the sketch editor, and the body leaving the model', async () => {
    const { documentStore, panel } = setUp()
    panel.start('tipping', 'tower')
    useTimelineStore().selectRow('tower')
    await nextTick()
    expect(panel.open).toBe(false)
    useTimelineStore().endPreview()
    useSelectionStore().select('tower')
    await nextTick()

    panel.start('tipping', 'tower')
    useSketchEditorStore().active = true
    await nextTick()
    expect(panel.open).toBe(false)
    useSketchEditorStore().active = false
    await nextTick()

    panel.start('tipping', 'tower')
    documentStore.deleteBodies(['tower'])
    await nextTick()
    expect(panel.open).toBe(false)
  })

  it('close puts everything away', () => {
    const { panel } = setUp()
    panel.start('tipping', 'tower')
    panel.close()
    expect(panel.open).toBe(false)
    expect(panel.kind).toBeNull()
    expect(panel.result).toBeNull()
    expect(panel.status).toBe('idle')
  })

  it('Tilt it closes the panel and opens the Tilt test on the edge it tips over, at the tip angle', () => {
    const { panel } = setUp()
    panel.start('tipping', 'tower')
    const angle = /** @type {any} */ (panel.result).tilt.angleDeg
    panel.tiltIt()
    expect(panel.open).toBe(false)
    const tilt = useTiltTestStore()
    expect(tilt.step).toBe('tilt')
    expect(tilt.movingId).toBe('tower')
    expect(tilt.angleDeg).toBeCloseTo(angle, 6)
    const edge = /** @type {NonNullable<typeof tilt.edge>} */ (tilt.edge)
    // The tower tips towards −Y first: over its bottom edge at y = −30.
    expect([edge.fromMm[1], edge.toMm[1], edge.fromMm[2], edge.toMm[2]]).toEqual([-30, -30, 0, 0])
  })

  it('Tilt it does nothing without a tilt in the result', () => {
    const { panel } = setUp()
    panel.tiltIt()
    expect(useTiltTestStore().step).toBe('off')
  })

  it('the panel and the Tilt test never share the view', async () => {
    const { panel } = setUp()
    const tilt = useTiltTestStore()
    tilt.arm('tower')
    panel.start('tipping', 'tower')
    expect(tilt.step).toBe('off')
    tilt.arm('tower')
    await nextTick()
    expect(panel.open).toBe(false)
  })
})

describe('the Where does it float? session (TODO/ui-207)', () => {
  /** A 300 × 100 × 60 mm box hull, keel down on the ground plane. */
  function hullSetUp() {
    const documentStore = useDocumentStore()
    documentStore.append(cube('barge', [300, 100, 60], [0, 0, 30]), LOCAL)
    useSelectionStore().select('barge')
    return { documentStore, panel: useAnalysisPanelStore() }
  }

  it('opens on its inputs and runs nothing until Check', () => {
    const { documentStore, panel } = hullSetUp()
    const version = documentStore.version
    panel.start('hull', 'barge')
    expect(panel.open).toBe(true)
    expect(panel.kind).toBe('hull')
    expect(panel.title).toBe('Where does it float?')
    expect(panel.result).toBeNull()
    expect(panel.status).toBe('idle')
    expect(panel.hullInputs).toEqual({ weightKg: null, water: 'fresh', speedMPerS: null })
    expect(panel.canCheck).toBe(false)
    panel.check()
    expect(panel.result).toBeNull()
    expect(documentStore.version).toBe(version)
  })

  it('Check hands the inputs to the tool unchanged: 1 kg in fresh water draws 33.3 mm and is stable', () => {
    const { panel } = hullSetUp()
    panel.start('hull', 'barge')
    panel.hullInputs.weightKg = 1
    expect(panel.canCheck).toBe(true)
    panel.check()
    expect(panel.status).toBe('done')
    expect(panel.result?.verdict).toBe('stable')
    expect(panel.result?.draughtMm).toBeCloseTo(33.3, 1)
    expect(panel.result?.water.type).toBe('fresh')
    expect(panel.result?.massKg).toBe(1)
    panel.hullInputs.water = 'salt'
    panel.check()
    expect(panel.result?.draughtMm).toBeCloseTo(32.5, 1)
    panel.hullInputs.speedMPerS = 0.3
    panel.check()
    expect(panel.result?.resistance.atSpeed.speedMPerS).toBeCloseTo(0.3, 6)
  })

  it('needs a weight above zero, and a speed above zero if one is given', () => {
    const { panel } = hullSetUp()
    panel.start('hull', 'barge')
    for (const bad of [0, -1]) {
      panel.hullInputs.weightKg = bad
      expect(panel.canCheck).toBe(false)
    }
    panel.hullInputs.weightKg = 1
    panel.hullInputs.speedMPerS = 0
    expect(panel.canCheck).toBe(false)
    panel.hullInputs.speedMPerS = null
    expect(panel.canCheck).toBe(true)
  })

  it('an input change after a result marks it stale until Check is pressed again', () => {
    const { panel } = hullSetUp()
    panel.start('hull', 'barge')
    panel.hullInputs.weightKg = 1
    panel.check()
    expect(panel.stale).toBe(false)
    panel.hullInputs.weightKg = 2
    expect(panel.stale).toBe(true)
    panel.check()
    expect(panel.stale).toBe(false)
    expect(panel.result?.massKg).toBe(2)
  })

  it('an edit to the hull re-runs with the same inputs, and another body’s edit does not', async () => {
    const { documentStore, panel } = hullSetUp()
    documentStore.append(cube('other', [10, 10, 10], [400, 0, 5]), LOCAL)
    panel.start('hull', 'barge')
    panel.hullInputs.weightKg = 1
    panel.check()
    const first = panel.result
    resize(documentStore, 'other', [12, 12, 12], [400, 0, 6])
    await nextTick()
    expect(panel.result).toBe(first)
    panel.hullInputs.weightKg = 5
    resize(documentStore, 'barge', [300, 200, 60], [0, 0, 30])
    await nextTick()
    expect(panel.result).not.toBe(first)
    expect(panel.result?.massKg).toBe(1)
    expect(panel.result?.draughtMm).toBeCloseTo(16.7, 1)
  })

  it('a hull that sinks is an answer with the most it can carry', () => {
    const { panel } = hullSetUp()
    panel.start('hull', 'barge')
    panel.hullInputs.weightKg = 20
    panel.check()
    expect(panel.status).toBe('done')
    expect(panel.result?.verdict).toBe('sinks')
    expect(panel.result?.maxDisplacementKg).toBeCloseTo(1.8, 1)
  })

  it('closing resets the inputs and the answer', () => {
    const { panel } = hullSetUp()
    panel.start('hull', 'barge')
    panel.hullInputs.weightKg = 1
    panel.hullInputs.water = 'salt'
    panel.check()
    panel.close()
    expect(panel.result).toBeNull()
    expect(panel.hullInputs).toEqual({ weightKg: null, water: 'fresh', speedMPerS: null })
  })
})


describe('the Strength check (TODO/ui-208)', () => {
  /** The docs' 60 × 12 × 6 mm bar, lying along X, centred on the origin. */
  function barSetUp() {
    const documentStore = useDocumentStore()
    documentStore.append(cube('bar', [60, 12, 6], [0, 0, 0]), LOCAL)
    useSelectionStore().select('bar')
    return { documentStore, panel: useAnalysisPanelStore() }
  }

  it('opens on its inputs, runs nothing and keeps Check off until there is a load', () => {
    const { panel } = barSetUp()
    panel.start('strength', 'bar')
    expect(panel.kind).toBe('strength')
    expect(panel.title).toBe('Strength check')
    expect(panel.status).toBe('idle')
    expect(panel.result).toBeNull()
    expect(panel.strengthInputs).toMatchObject({ held: 'cantilever', side: '-x', load: null, unit: 'kg', direction: '-z', endCondition: '' })
    expect(panel.canCheck).toBe(false)
    panel.check()
    expect(panel.result).toBeNull()
  })

  it('a clamped bar at −X with 2 kg at the other end reads 19.6 N and about 16.3 MPa, at the clamped end', () => {
    const { documentStore, panel } = barSetUp()
    const version = documentStore.version
    panel.start('strength', 'bar')
    panel.strengthInputs.load = 2
    expect(panel.canCheck).toBe(true)
    panel.check()
    expect(panel.status).toBe('done')
    expect(panel.result?.load.newtons).toBeCloseTo(19.613, 2)
    expect(panel.result?.peak.stressMPa).toBeCloseTo(16.3, 1)
    expect(panel.result?.peak.atMm[0]).toBeCloseTo(-30, 1)
    expect(documentStore.version).toBe(version)
  })

  it('a changed input greys the answer until Check, and an edit to the bar re-runs with the same inputs', async () => {
    const { documentStore, panel } = barSetUp()
    panel.start('strength', 'bar')
    panel.strengthInputs.load = 2
    panel.check()
    expect(panel.stale).toBe(false)
    panel.strengthInputs.load = 4
    expect(panel.stale).toBe(true)
    panel.check()
    expect(panel.stale).toBe(false)
    expect(panel.result?.peak.stressMPa).toBeCloseTo(32.7, 1)
    panel.strengthInputs.load = 1
    resize(documentStore, 'bar', [60, 12, 12], [0, 0, 0])
    await nextTick()
    // Re-asked with the 4 kg it was last checked with, now over a deeper section (72 → 288 mm³).
    expect(panel.result?.peak.stressMPa).toBeCloseTo(8.2, 1)
  })

  it('a column needs its ends chosen before Check enables, and is pushed towards its base', () => {
    const { panel } = barSetUp()
    panel.start('strength', 'bar')
    panel.strengthInputs.held = 'column'
    panel.strengthInputs.side = '-x'
    panel.strengthInputs.load = 10
    expect(panel.canCheck).toBe(false)
    panel.strengthInputs.endCondition = 'fixed-free'
    expect(panel.canCheck).toBe(true)
    panel.check()
    expect(panel.status).toBe('done')
    expect(panel.result?.loadCase).toBe('column')
  })

  it('a load of zero or less never runs', () => {
    const { panel } = barSetUp()
    panel.start('strength', 'bar')
    panel.strengthInputs.load = 0
    expect(panel.canCheck).toBe(false)
    panel.strengthInputs.load = -3
    expect(panel.canCheck).toBe(false)
  })

  it('closing resets the inputs and the answer', () => {
    const { panel } = barSetUp()
    panel.start('strength', 'bar')
    panel.strengthInputs.load = 2
    panel.strengthInputs.held = 'beam'
    panel.check()
    panel.close()
    expect(panel.result).toBeNull()
    expect(panel.strengthInputs).toMatchObject({ held: 'cantilever', load: null })
  })
})

describe('strengthInputOf (TODO/ui-208)', () => {
  /** @type {any} */
  const bar = { geometry: null }
  /** @param {Partial<import('./analysisPanel.js').StrengthInputs>} patch */
  const inputs = (patch) => ({ held: 'cantilever', side: '-x', axis: 'x', load: 2, unit: 'kg', direction: '-z', endCondition: '', holdsPerson: false, overhead: false, ...patch })

  it('builds each Held mode’s tool input', async () => {
    const { strengthInputOf } = await import('./analysisPanel.js')
    const modeling = (await import('@jscad/modeling')).default
    bar.geometry = modeling.primitives.cuboid({ size: [60, 12, 6], center: [0, 0, 0] })
    const cantilever = /** @type {any} */ (strengthInputOf(bar.geometry, 'bar', /** @type {any} */ (inputs({}))))
    expect(cantilever.input.loadCase).toBe('cantilever')
    expect(cantilever.input.heldAtMm[0][0]).toBeCloseTo(-30, 6)
    expect(cantilever.input.loadAtMm[0]).toBeCloseTo(30, 6)
    expect(cantilever.input.loadDirection).toEqual([0, 0, -1])
    expect(cantilever.input.load).toEqual({ value: 2, unit: 'kg' })
    const beam = /** @type {any} */ (strengthInputOf(bar.geometry, 'bar', /** @type {any} */ (inputs({ held: 'beam' }))))
    expect(beam.input.heldAtMm.map((/** @type {number[]} */ p) => p[0])).toEqual([-30, 30])
    expect(beam.input.loadAtMm[0]).toBeCloseTo(0, 6)
    expect(beam.input.loadAtMm[2]).toBeCloseTo(3, 6)
    const column = /** @type {any} */ (strengthInputOf(bar.geometry, 'bar', /** @type {any} */ (inputs({ held: 'column', side: '-x', endCondition: 'fixed-free', direction: '+z' }))))
    expect(column.input.endCondition).toBe('fixed-free')
    expect(column.input.loadDirection).toEqual([-1, 0, 0])
    expect(column.input.heldAtMm[0][0]).toBeCloseTo(-30, 6)
    expect(column.input.loadAtMm[0]).toBeCloseTo(30, 6)
    const person = /** @type {any} */ (strengthInputOf(bar.geometry, 'bar', /** @type {any} */ (inputs({ holdsPerson: true }))))
    expect(person.input.holdsPerson).toBe(true)
  })
})

describe('the Strength check on a lightened mesh (TODO/core-214)', () => {
  // The parts here share one op, and the registry of parts is shared by every document.
  afterEach(resetUserParts)

  /** The 80 × 30 × 10 mm bar's middles, as Lighten saves them. */
  const MIDDLES = { minusX: [-40, 0, 5], plusX: [40, 0, 5] }

  /**
   * That bar as Lighten's mesh leaves it: 2 mm bevels on two edges of each end, a different two at +X.
   *
   * @param {any} [middles]
   */
  async function landed(middles) {
    const ring = (/** @type {number} */ x, /** @type {number[]} */ y, /** @type {number[]} */ z) => [x, y[0], z[0], x, y[1], z[0], x, y[1], z[1], x, y[0], z[1]]
    const positions = Float32Array.from([...ring(-40, [-15, 9], [0, 8]), ...ring(-38, [-15, 15], [0, 10]), ...ring(38, [-15, 15], [0, 10]), ...ring(40, [-9, 15], [2, 10])])
    const quads = [[0, 3, 2, 1], [12, 13, 14, 15]]
    for (const a of [0, 4, 8]) for (let i = 0; i < 4; i += 1) quads.push([a + i, a + ((i + 1) % 4), a + 4 + ((i + 1) % 4), a + 4 + i])
    const record = await buildMeshAsset({ positions, indices: Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) })
    const definition = /** @type {any} */ (meshPartDefinition({ record, name: 'Light', triangleCount: 28 }))
    if (middles !== undefined) definition.records[1].params[LOAD_LINES_PARAM] = middles
    const documentStore = useDocumentStore()
    documentStore.raw.importUserPart(definition, () => [{ id: 'light', op: definition.op, name: 'Light 1', params: {} }], LOCAL)
    return documentStore
  }

  /** @param {string} id @param {any} inputs */
  function asked(id, inputs) {
    const panel = useAnalysisPanelStore()
    useSelectionStore().select(id)
    panel.start('strength', id)
    Object.assign(panel.strengthInputs, { load: 200, unit: 'lb', ...inputs })
    panel.check()
    return { status: panel.status, error: panel.error, stressMPa: panel.result?.peak.stressMPa }
  }
  const PULL = { held: 'cantilever', side: '-x', direction: '+x' }

  it('refuses a straight pull with the plain bar’s own sentence, and reads a sideways load near the bar’s', async () => {
    const documentStore = await landed(MIDDLES)
    documentStore.append(cube('bar', [80, 30, 10], [0, 100, 5]), LOCAL)
    expect(asked('bar', PULL)).toMatchObject({ status: 'failed', error: expect.stringContaining('nothing bends it') })
    expect(asked('light', PULL)).toEqual(asked('bar', PULL))
    for (const direction of ['+y', '-z']) {
      const [light, bar] = ['light', 'bar'].map((id) => asked(id, { ...PULL, direction }))
      expect(light.status).toBe('done')
      // The held face is 24 × 8 mm of the bar's 30 × 10, 1.95 times the stress, and its bevel reads as an inside corner.
      const times = /** @type {number} */ (light.stressMPa) / /** @type {number} */ (bar.stressMPa)
      expect(times).toBeGreaterThan(1.9)
      expect(times).toBeLessThan(4)
    }
    expect(asked('light', { held: 'beam', axis: 'x', direction: '-z' }).stressMPa).toBeCloseTo(/** @type {number} */ (asked('bar', { held: 'beam', axis: 'x', direction: '-z' }).stressMPa), 1)
    expect(asked('light', { held: 'column', side: '-x', endCondition: 'fixed-free' }).status).toBe('done')
  })

  it('follows the mesh when it is moved, turned and mirrored', async () => {
    const documentStore = await landed(MIDDLES)
    const still = asked('light', { ...PULL, direction: '+y' })
    documentStore.append(translateRecord(documentStore.raw, 'light', [100, -20, 7]), LOCAL)
    documentStore.append(rotateRecord(documentStore.raw, 'light', [0, 0, 90]), LOCAL)
    // The end at −X is at −Y now, and +Y at −X.
    expect(asked('light', { ...PULL, side: '-y', direction: '+y' }).error).toContain('nothing bends it')
    expect(asked('light', { ...PULL, side: '-y', direction: '-x' }).stressMPa).toBeCloseTo(/** @type {number} */ (still.stressMPa), 1)
    const terminal = /** @type {any} */ (documentStore.raw.bodies().find((body) => body.id === 'light')).recordId
    documentStore.append({ id: 'copy', op: 'transform.mirror', name: 'Mirror', target: terminal, params: { axis: 'y', pointMm: [0, 100, 0] } }, LOCAL)
    expect(asked('copy', { ...PULL, side: '+y', direction: '-y' }).error).toContain('nothing bends it')
    expect(asked('copy', { ...PULL, side: '+y', direction: '-x' }).stressMPa).toBeCloseTo(/** @type {number} */ (still.stressMPa), 1)
  })

  it('a mesh with no middles saved, or only one end’s, gets the points it got before', async () => {
    const answers = []
    for (const middles of [undefined, {}, { plusX: MIDDLES.plusX }, { minusX: MIDDLES.minusX }]) {
      setActivePinia(createPinia())
      resetUserParts()
      await landed(middles)
      answers.push(asked('light', PULL))
    }
    expect(answers[0].stressMPa).toBeGreaterThan(5)
    for (const answer of answers) expect(answer).toEqual(answers[0])
  })
})

describe('the answers that were asked for (TODO/ui-232)', () => {
  /** A bar with the Strength check open and a load typed in. */
  function setUpStrength() {
    const made = setUp()
    made.panel.start('strength', 'tower')
    made.panel.strengthInputs.load = 2
    return made
  }

  it('counts each Check, a refusal included, and not opening, a changed input or an edit', async () => {
    const { documentStore, panel } = setUpStrength()
    expect(panel.arrivals).toBe(0)
    panel.check()
    panel.check()
    expect(panel.arrivals).toBe(2)
    panel.strengthInputs.load = 3
    resize(documentStore, 'tower', [60, 60, 100], [0, 0, 50])
    await nextTick()
    expect(panel.status).toBe('done')
    expect(panel.arrivals).toBe(2)
    Object.assign(panel.strengthInputs, { held: 'beam', axis: 'x', direction: '+x' })
    panel.check()
    expect(panel.status).toBe('failed')
    expect(panel.arrivals).toBe(3)
  })

  it('counts each analysis opened, the same one again too', () => {
    const { panel } = setUp()
    panel.start('tipping', 'tower')
    panel.start('tipping', 'tower')
    expect(panel.session).toBe(2)
    expect(panel.arrivals).toBe(0)
  })
})
