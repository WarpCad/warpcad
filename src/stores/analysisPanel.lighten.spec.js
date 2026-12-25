// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isReactive, nextTick } from 'vue'

import { buildMeshAsset } from '../io/meshAsset.js'
import { lightenInputOf, useAnalysisPanelStore } from './analysisPanel.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'
import { useToastsStore } from './toasts.js'

/**
 * `TODO/ui-210`: the Analyse panel's Lighten. The optimisation is mocked at its boundary (it runs in the
 * analysis worker); the preview, Apply, Discard and the landing are real.
 */

const long = vi.hoisted(() => ({ optimise: vi.fn() }))
vi.mock('../ai/tools/lighten.js', async (importOriginal) => ({ .../** @type {any} */ (await importOriginal()), optimiseLighten: long.optimise }))

const STALE = 'The body changed while it was being lightened, so the result was discarded.'

/** What `optimiseLighten` answers, over a small closed mesh. @param {any} document */
async function outcomeFor(document) {
  const positions = Float32Array.from([-20, -5, 0, 20, -5, 0, -20, 5, 0, -20, -5, 10])
  const indices = Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3])
  const geometryOf = () => document.bodies().find((/** @type {any} */ body) => body.id === 'bracket')?.geometry
  const before = geometryOf()
  return {
    result: {
      original: { id: 'bracket', name: 'Bracket' },
      load: { newtons: 222 },
      mass: { unit: 'g', beforeG: 182.4, afterG: 73.1 },
      stress: { peakMPa: 12.3, atMm: [0, 0, 0], where: 'near the held face' },
      assumptions: ['A.'],
      notChecked: ['B.'],
    },
    margin: { value: 2, min: 1.5, max: 3 },
    landing: { bodyId: 'bracket', record: await buildMeshAsset({ positions, indices }), triangleCount: 4, placeAt: [0, 0, 0] },
    mesh: { positions, indices },
    stale: () => (geometryOf() === before ? null : { error: STALE, stale: true }),
  }
}

function setUp() {
  const documentStore = useDocumentStore()
  documentStore.append({ id: 'bracket', op: 'primitive.cuboid', name: 'Bracket', params: { size: [40, 10, 10], center: [0, 0, 5] } })
  const selection = useSelectionStore()
  selection.select('bracket')
  const panel = useAnalysisPanelStore()
  return { documentStore, selection, panel }
}

/** @param {any} panel */
function fill(panel) {
  Object.assign(panel.lightenInputs, { heldSide: '-x', loadSide: '+x', load: 222, keepSides: ['-x'], keepPercent: 40 })
}

/** Open, fill in and run to a finished preview. */
async function previewed() {
  const all = setUp()
  const outcome = await outcomeFor(all.documentStore.raw)
  long.optimise.mockReturnValue({ pending: Promise.resolve(outcome) })
  all.panel.start('lighten', 'bracket')
  fill(all.panel)
  all.panel.check()
  await vi.waitFor(() => expect(all.panel.status).toBe('done'))
  return { ...all, outcome }
}

/** @param {any} documentStore */
const snapshot = (documentStore) => JSON.stringify([documentStore.raw.records, documentStore.raw.viewHidden(), documentStore.version])

/** @param {any} documentStore */
function widen(documentStore) {
  const record = documentStore.raw.recordOf('bracket')
  documentStore.revise([{ id: 'bracket', record: { ...record, params: { ...record.params, size: [50, 10, 10] } } }])
}

beforeEach(() => {
  setActivePinia(createPinia())
  long.optimise.mockReset()
})

describe('the Lighten session (TODO/ui-210)', () => {
  it('opens on its inputs, half kept, and needs a held face, a different loaded face, a force and a face to keep', () => {
    const { panel } = setUp()
    panel.start('lighten', 'bracket')
    expect(panel.title).toBe('Lighten')
    expect(panel.lightenInputs).toMatchObject({ heldSide: '', loadSide: '', load: null, unit: 'N', direction: '-z', keepSides: [], bedSide: '-z', keepPercent: 50, material: 'pla' })
    expect(panel.canCheck).toBe(false)
    fill(panel)
    expect(panel.canCheck).toBe(true)
    for (const wrong of [{ heldSide: '' }, { loadSide: '-x' }, { load: 0 }, { load: null }, { keepSides: [] }, { keepPercent: 10 }, { keepPercent: 90 }]) {
      fill(panel)
      Object.assign(panel.lightenInputs, wrong)
      expect(panel.canCheck, JSON.stringify(wrong)).toBe(false)
    }
    expect(long.optimise).not.toHaveBeenCalled()
  })

  it('builds the tool’s own input from the form', () => {
    const { panel } = setUp()
    panel.start('lighten', 'bracket')
    fill(panel)
    panel.lightenInputs.keepSides = ['-x', '+z']
    expect(lightenInputOf('bracket', panel.lightenInputs)).toEqual({
      ids: ['bracket'],
      fixed: [{ side: 'minusX' }],
      loads: [{ side: 'plusX', force: { value: 222, unit: 'N' }, direction: [0, 0, -1] }],
      keep: [{ side: 'minusX' }, { side: 'plusZ' }],
      target: { volumeFraction: 0.4 },
      material: 'pla',
      buildDirection: [0, 0, 1],
    })
  })

  it.each([
    ['-z', [0, 0, 1]],
    ['+z', [0, 0, -1]],
    ['-x', [1, 0, 0]],
    ['+x', [-1, 0, 0]],
    ['-y', [0, 1, 0]],
    ['+y', [0, -1, 0]],
  ])('the side %s on the bed prints towards %j (TODO/ui-214)', (bedSide, direction) => {
    const { panel } = setUp()
    panel.start('lighten', 'bracket')
    fill(panel)
    panel.lightenInputs.bedSide = bedSide
    expect(lightenInputOf('bracket', panel.lightenInputs).buildDirection).toEqual(direction)
  })

  it('previews without writing: the figures, and a plain mesh outside Vue’s reactivity', async () => {
    const all = setUp()
    const before = snapshot(all.documentStore)
    const outcome = await outcomeFor(all.documentStore.raw)
    long.optimise.mockReturnValue({ pending: Promise.resolve(outcome) })
    all.panel.start('lighten', 'bracket')
    fill(all.panel)
    const revision = all.panel.previewRevision
    all.panel.check()
    expect(all.panel.previewMesh()).toBeNull()
    long.optimise.mock.calls[0][2].onProgress(0.4)
    expect(all.panel.progress).toBe(0.4)
    await vi.waitFor(() => expect(all.panel.status).toBe('done'))
    expect(all.panel.result?.mass.afterG).toBe(73.1)
    expect(all.panel.previewMesh()).toBe(outcome.mesh)
    expect(isReactive(all.panel.previewMesh())).toBe(false)
    expect(all.panel.previewRevision).toBeGreaterThan(revision)
    expect(snapshot(all.documentStore)).toBe(before)
  })

  it('Apply lands once: one new body, selected and named after the original, the original hidden, a toast; one Undo takes it back', async () => {
    const { documentStore, selection, panel } = await previewed()
    const records = JSON.stringify(documentStore.raw.records)
    panel.apply()
    panel.apply()
    await nextTick()
    expect(panel.open).toBe(false)
    expect(panel.previewMesh()).toBeNull()
    const bodies = documentStore.raw.bodies()
    expect(bodies).toHaveLength(2)
    const made = bodies.find((body) => body.id !== 'bracket')
    expect(made?.name).toBe('Bracket (lightened)')
    expect(selection.ids).toEqual([made?.id])
    expect(bodies.find((body) => body.id === 'bracket')?.viewHidden).toBe(true)
    expect(useToastsStore().items.map((toast) => toast.text)).toEqual(['Lightened: 182 g to 73.1 g. Undo to put it back.'])
    documentStore.undo()
    expect(JSON.stringify(documentStore.raw.records)).toBe(records)
    expect(documentStore.raw.viewHidden()).toBeNull()
    expect(selection.ids).toEqual(['bracket'])
  })

  it('Apply with pockets cuts them from the body in its place: a sketch, its turn and a Subtract, nothing hidden; one Undo and one Redo (TODO/FIND-ai-086)', async () => {
    const all = setUp()
    const outcome = await outcomeFor(all.documentStore.raw)
    // One 10 × 4 mm pocket through 10 mm of the 40 × 10 × 10 block.
    const cut = { axis: 'y', fromMm: -6, toMm: 6, pockets: [{ role: 'solid', pointsMm: [[-5, 3], [5, 3], [5, 7], [-5, 7]] }] }
    Object.assign(outcome.result, { lands: { as: 'features', line: 'Editable: 1 pocket in one sketch' } })
    outcome.landing = /** @type {any} */ ({ bodyId: 'bracket', name: 'Bracket lightened', features: { cut, volumeMm3: 3600 } })
    long.optimise.mockReturnValue({ pending: Promise.resolve(outcome) })
    all.panel.start('lighten', 'bracket')
    fill(all.panel)
    all.panel.check()
    await vi.waitFor(() => expect(all.panel.status).toBe('done'))
    const { raw } = all.documentStore
    const records = JSON.stringify(raw.records)
    all.panel.apply()
    await nextTick()
    expect(raw.records.slice(1).map((/** @type {any} */ record) => record.op)).toEqual(['primitive.sketch', 'transform.rotate', 'boolean.subtract'])
    expect(raw.bodies()).toHaveLength(1)
    expect(raw.bodies()[0].name).toBe('Bracket (lightened)')
    expect(raw.viewHidden()).toBeNull()
    expect(all.selection.ids).toEqual([raw.bodies()[0].id])
    expect(all.panel.open).toBe(false)
    all.documentStore.undo()
    expect(JSON.stringify(raw.records)).toBe(records)
    expect(raw.viewHidden()).toBeNull()
    expect(all.selection.ids).toEqual(['bracket'])
    all.documentStore.redo()
    expect(raw.bodies()[0].name).toBe('Bracket (lightened)')
    expect(raw.viewHidden()).toBeNull()
  })

  it('says which stage a run is at, and forgets it when the run ends', async () => {
    const { panel } = setUp()
    /** @type {any} */
    let io
    long.optimise.mockImplementation((_document, _input, ctx) => {
      io = ctx
      return { pending: new Promise(() => {}) }
    })
    panel.start('lighten', 'bracket')
    fill(panel)
    panel.check()
    expect(panel.stage).toBe('')
    io.onProgress(0.5, 'Laying out pockets along y')
    expect(panel.stage).toBe('Laying out pockets along y')
    panel.stop()
    expect(panel.stage).toBe('')
  })

  it('Discard drops the preview and lands nothing; the inputs stay for another go', async () => {
    const { documentStore, panel } = await previewed()
    const before = snapshot(documentStore)
    const revision = panel.previewRevision
    panel.discard()
    expect(panel.previewMesh()).toBeNull()
    expect(panel.previewRevision).toBeGreaterThan(revision)
    expect(panel.result).toBeNull()
    expect(panel.open).toBe(true)
    expect(panel.lightenInputs.load).toBe(222)
    panel.apply()
    expect(snapshot(documentStore)).toBe(before)
  })

  it('closing lands nothing and drops the preview', async () => {
    const { documentStore, panel } = await previewed()
    const before = snapshot(documentStore)
    panel.close()
    expect(panel.previewMesh()).toBeNull()
    panel.apply()
    expect(snapshot(documentStore)).toBe(before)
  })

  it('Apply after an edit refuses with the tool’s sentence and lands nothing', async () => {
    const { documentStore, panel } = await previewed()
    widen(documentStore)
    const before = snapshot(documentStore)
    // In the same tick, before any watcher has run.
    panel.apply()
    expect(panel.status).toBe('failed')
    expect(panel.error).toBe(STALE)
    expect(panel.previewMesh()).toBeNull()
    expect(snapshot(documentStore)).toBe(before)
  })

  it('an edit drops a finished preview at once, with the same sentence, and does not run again', async () => {
    const { documentStore, panel } = await previewed()
    widen(documentStore)
    await nextTick()
    expect(panel.status).toBe('failed')
    expect(panel.error).toBe(STALE)
    expect(panel.previewMesh()).toBeNull()
    expect(long.optimise).toHaveBeenCalledTimes(1)
  })

  it('a changed input greys the answer and holds Apply back until it is run again', async () => {
    const { documentStore, panel } = await previewed()
    expect(panel.canApply).toBe(true)
    panel.lightenInputs.keepPercent = 60
    expect(panel.stale).toBe(true)
    expect(panel.canApply).toBe(false)
    const before = snapshot(documentStore)
    panel.apply()
    expect(snapshot(documentStore)).toBe(before)
  })

  it('a landing that fails says so and leaves the original shown', async () => {
    const { documentStore, panel, outcome } = await previewed()
    outcome.landing.record = /** @type {any} */ ({ op: 'asset.mesh', params: {} })
    const records = JSON.stringify(documentStore.raw.records)
    panel.apply()
    expect(panel.status).toBe('failed')
    expect(panel.error).toMatch(/could not be added/)
    expect(JSON.stringify(documentStore.raw.records)).toBe(records)
    expect(documentStore.raw.viewHidden()).toBeNull()
  })

  it('Stop ends the run and a late answer previews nothing', async () => {
    const { documentStore, panel } = setUp()
    const outcome = await outcomeFor(documentStore.raw)
    /** @type {(value: any) => void} */
    let answer = () => {}
    long.optimise.mockReturnValue({ pending: new Promise((resolve) => (answer = resolve)) })
    panel.start('lighten', 'bracket')
    fill(panel)
    panel.check()
    panel.stop()
    expect(long.optimise.mock.calls[0][2].signal.aborted).toBe(true)
    answer(outcome)
    await nextTick()
    await nextTick()
    expect(panel.status).toBe('stopped')
    expect(panel.previewMesh()).toBeNull()
  })
})

describe('Use the mesh now (TODO/FIND-ui-216)', () => {
  /** A run in flight whose tool context the spec holds. */
  async function running() {
    const all = setUp()
    const outcome = await outcomeFor(all.documentStore.raw)
    /** @type {any[]} */
    const runs = []
    long.optimise.mockImplementation((_document, _input, ctx) => {
      /** @type {any} */
      const one = { ctx }
      runs.push(one)
      return { pending: new Promise((resolve) => (one.answer = resolve)) }
    })
    all.panel.start('lighten', 'bracket')
    fill(all.panel)
    all.panel.check()
    return { ...all, outcome, runs }
  }

  it('is offered only once the tool says the mesh is ready, whatever the stage’s words', async () => {
    const { panel, runs } = await running()
    expect(panel.meshReady).toBe(false)
    runs[0].ctx.onProgress(0.5, 'Laying out pockets along y')
    expect(panel.meshReady).toBe(false)
    runs[0].ctx.onMeshReady()
    expect(panel.meshReady).toBe(true)
  })

  it('pressing it ends the search alone, and the mesh previews with nothing written', async () => {
    const { documentStore, panel, runs, outcome } = await running()
    const before = snapshot(documentStore)
    runs[0].ctx.onMeshReady()
    panel.useMeshNow()
    expect(runs[0].ctx.meshNow.aborted).toBe(true)
    expect(runs[0].ctx.signal.aborted).toBe(false)
    expect(panel.meshReady).toBe(false)
    expect(panel.status).toBe('running')
    runs[0].answer(outcome)
    await vi.waitFor(() => expect(panel.status).toBe('done'))
    expect(panel.previewMesh()).not.toBeNull()
    expect(panel.canApply).toBe(true)
    expect(snapshot(documentStore)).toBe(before)
  })

  it('does nothing before the mesh is ready', async () => {
    const { panel, runs } = await running()
    panel.useMeshNow()
    expect(runs[0].ctx.meshNow.aborted).toBe(false)
  })

  it('Stop still writes nothing and takes the button away', async () => {
    const { documentStore, panel, runs } = await running()
    const before = snapshot(documentStore)
    runs[0].ctx.onMeshReady()
    panel.stop()
    expect(panel.meshReady).toBe(false)
    expect(panel.status).toBe('stopped')
    expect(runs[0].ctx.signal.aborted).toBe(true)
    runs[0].ctx.onMeshReady()
    expect(panel.meshReady).toBe(false)
    expect(snapshot(documentStore)).toBe(before)
  })

  it('a run that finishes on its own takes it away', async () => {
    const { panel, runs, outcome } = await running()
    runs[0].ctx.onMeshReady()
    runs[0].answer(outcome)
    await vi.waitFor(() => expect(panel.status).toBe('done'))
    expect(panel.meshReady).toBe(false)
  })

  it('a new run starts without it, and hears nothing from the run before', async () => {
    const { panel, runs } = await running()
    runs[0].ctx.onMeshReady()
    panel.check()
    expect(panel.meshReady).toBe(false)
    runs[0].ctx.onMeshReady()
    expect(panel.meshReady).toBe(false)
    runs[1].ctx.onMeshReady()
    expect(panel.meshReady).toBe(true)
  })

  it('closing takes it away', async () => {
    const { panel, runs } = await running()
    runs[0].ctx.onMeshReady()
    panel.close()
    expect(panel.meshReady).toBe(false)
  })

  it('an edit to the body takes it away, before or after the mesh is ready: that mesh is of the old shape', async () => {
    const { documentStore, panel, runs } = await running()
    runs[0].ctx.onMeshReady()
    widen(documentStore)
    await nextTick()
    expect(panel.meshReady).toBe(false)
    runs[0].ctx.onMeshReady()
    expect(panel.meshReady).toBe(false)
  })
})
