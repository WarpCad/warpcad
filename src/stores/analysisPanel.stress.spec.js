// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useAnalysisPanelStore, stressInputOf } from './analysisPanel.js'
import { useDocumentStore } from './document.js'
import { useSelectionStore } from './selection.js'

/**
 * `TODO/ui-209`: the Stress analysis session. `analyse_stress` is mocked at its boundary (the real tool
 * solves in the analysis worker, and is tested in `ai/tools/stress.spec.js`), so what is checked here is
 * what the panel does around a long run: the tool input a form stands for, the context it hands over,
 * progress, Stop, closing, and an edit under it.
 */

const tool = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../ai/tools/stress.js', async (importOriginal) => ({
  ...(await importOriginal()),
  createStressTool: () => tool,
}))

const LOCAL = { origin: 'local' }

/** A stress result as the tool gives one, with a field handle. */
const RESULT = { mode: 'static', body: { id: 'bracket' }, peak: { stressMPa: 12.5, atMm: [-16, 0, 4], where: 'at the inside corner' }, field: 'field-1', assumptions: [], notChecked: [] }

/** A promise the test settles by hand. */
function later() {
  /** @type {(value: any) => void} */
  let resolve = () => {}
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function setUp() {
  const documentStore = useDocumentStore()
  documentStore.append({ id: 'bracket', op: 'primitive.cuboid', name: 'Bracket', params: { size: [40, 20, 4], center: [0, 0, 2] } }, LOCAL)
  useSelectionStore().select('bracket')
  const panel = useAnalysisPanelStore()
  return { documentStore, panel }
}

/** @param {any} documentStore */
function resize(documentStore) {
  const record = documentStore.raw.recordOf('bracket')
  documentStore.revise([{ id: 'bracket', record: { ...record, params: { ...record.params, size: [44, 20, 4], center: [2, 0, 2] } } }])
}

/** Fill the form as the docs' bracket example does. @param {any} panel */
function fill(panel) {
  panel.stressInputs.heldSide = '-x'
  panel.stressInputs.loadSide = '+x'
  panel.stressInputs.load = 222
  panel.stressInputs.material = 'petg'
}

beforeEach(() => {
  setActivePinia(createPinia())
  tool.run.mockReset()
})

describe('stressInputOf', () => {
  /** @param {any} patch */
  const inputs = (patch) => ({ mode: 'static', heldSide: '-x', loadSide: '+x', load: 222, unit: 'N', direction: '-z', material: 'petg', holdsPerson: false, overhead: false, ...patch })

  it('holds one face and loads another, in the chosen direction, for Stress', () => {
    expect(stressInputOf('b', /** @type {any} */ (inputs({})))).toEqual({
      ids: ['b'],
      mode: 'static',
      fixed: [{ side: 'minusX' }],
      loads: [{ side: 'plusX', force: { value: 222, unit: 'N' }, direction: [0, 0, -1] }],
      material: 'petg',
      holdsPerson: false,
      overhead: false,
    })
    const sideways = /** @type {any} */ (stressInputOf('b', /** @type {any} */ (inputs({ unit: 'kg', direction: '+y', holdsPerson: true }))))
    expect(sideways.loads[0]).toEqual({ side: 'plusX', force: { value: 222, unit: 'kg' }, direction: [0, 1, 0] })
    expect(sideways.holdsPerson).toBe(true)
  })

  it('Vibration holds one face and has no load', () => {
    expect(stressInputOf('b', /** @type {any} */ (inputs({ mode: 'modal' })))).toEqual({ ids: ['b'], mode: 'modal', fixed: [{ side: 'minusX' }], material: 'petg' })
  })
})

describe('the Stress analysis session (TODO/ui-209)', () => {
  it('opens on its inputs, runs nothing, and needs a held face, a different load face and a force above zero', () => {
    const { panel } = setUp()
    panel.start('stress', 'bracket')
    expect(panel.kind).toBe('stress')
    expect(panel.title).toBe('Stress analysis')
    expect(panel.status).toBe('idle')
    expect(tool.run).not.toHaveBeenCalled()
    expect(panel.stressInputs).toMatchObject({ mode: 'static', heldSide: '', loadSide: '', load: null, unit: 'N', direction: '-z', material: 'pla' })
    expect(panel.canCheck).toBe(false)
    panel.check()
    expect(tool.run).not.toHaveBeenCalled()
    panel.stressInputs.heldSide = '-x'
    expect(panel.canCheck).toBe(false)
    panel.stressInputs.loadSide = '-x'
    panel.stressInputs.load = 222
    expect(panel.canCheck).toBe(false)
    panel.stressInputs.loadSide = '+x'
    expect(panel.canCheck).toBe(true)
    panel.stressInputs.load = 0
    expect(panel.canCheck).toBe(false)
    // Vibration needs only the held face.
    panel.stressInputs.mode = 'modal'
    expect(panel.canCheck).toBe(true)
    panel.stressInputs.heldSide = ''
    expect(panel.canCheck).toBe(false)
  })

  it('hands the tool the form’s input and a context with Stop, progress and the live document, and shows its answer', async () => {
    const { documentStore, panel } = setUp()
    const version = documentStore.version
    const solve = later()
    tool.run.mockReturnValue({ pending: solve.promise })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    expect(panel.status).toBe('running')
    expect(panel.result).toBeNull()
    const [ctx, input] = tool.run.mock.calls[0]
    expect(input).toMatchObject({ ids: ['bracket'], mode: 'static', fixed: [{ side: 'minusX' }], material: 'petg' })
    expect(ctx.origin).toBe('ai')
    expect(ctx.signal.aborted).toBe(false)
    expect(ctx.liveGeometryOf('bracket')).toBeTruthy()
    // The tool's own progress fraction moves the bar.
    ctx.onProgress(0.4)
    expect(panel.progress).toBe(0.4)
    solve.resolve(RESULT)
    await solve.promise
    await nextTick()
    expect(panel.status).toBe('done')
    expect(panel.result).toBe(RESULT)
    expect(documentStore.version).toBe(version)
  })

  it('a refusal the tool gives at once is shown as it is, with no run', () => {
    const { panel } = setUp()
    tool.run.mockReturnValue({ error: 'analyse_stress meshes at most 100,000 cells; 200000 were asked for.' })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    expect(panel.status).toBe('failed')
    expect(panel.error).toContain('meshes at most')
  })

  it('Stop aborts the solve, keeps no answer, and ignores a late reply', async () => {
    const { panel } = setUp()
    const solve = later()
    tool.run.mockReturnValue({ pending: solve.promise })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    // `TODO/ui-212`: a person is running it, so no sentence names an input the panel has no control for.
    expect(tool.run.mock.calls[0][0].byHand).toBe(true)
    const signal = tool.run.mock.calls[0][0].signal
    panel.stop()
    expect(signal.aborted).toBe(true)
    expect(panel.status).toBe('stopped')
    expect(panel.result).toBeNull()
    expect(panel.error).toBeNull()
    solve.resolve(RESULT)
    await solve.promise
    await nextTick()
    expect(panel.status).toBe('stopped')
    expect(panel.result).toBeNull()
    // The inputs stay, so Run asks again.
    expect(panel.canCheck).toBe(true)
    // Stop with nothing running does nothing.
    panel.stop()
    expect(panel.status).toBe('stopped')
  })

  it('a run that comes back cancelled is Stopped, not an error', async () => {
    const { panel } = setUp()
    tool.run.mockReturnValue({ pending: Promise.resolve({ error: 'The analysis was cancelled (Stop) before it finished. Nothing was changed.', cancelled: true }) })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    await nextTick()
    await nextTick()
    expect(panel.status).toBe('stopped')
    expect(panel.error).toBeNull()
  })

  it('closing the panel, and opening another analysis, abort the solve', () => {
    const { panel } = setUp()
    tool.run.mockReturnValue({ pending: later().promise })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    const first = tool.run.mock.calls[0][0].signal
    panel.close()
    expect(first.aborted).toBe(true)
    expect(panel.open).toBe(false)
    expect(panel.progress).toBe(0)

    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    const second = tool.run.mock.calls[1][0].signal
    panel.start('tipping', 'bracket')
    expect(second.aborted).toBe(true)
    expect(panel.kind).toBe('tipping')
  })

  it('an edit to the body during a run does not start another; the tool’s stale sentence is what is shown', async () => {
    const { documentStore, panel } = setUp()
    const solve = later()
    tool.run.mockReturnValue({ pending: solve.promise })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    resize(documentStore)
    await nextTick()
    expect(tool.run).toHaveBeenCalledTimes(1)
    expect(panel.status).toBe('running')
    const sentence = 'The body changed while the analysis ran, so its result was discarded: it described the shape before the edit. Run analyse_stress again on the body as it is now.'
    solve.resolve({ error: sentence, stale: true })
    await solve.promise
    await nextTick()
    expect(panel.status).toBe('failed')
    expect(panel.error).toBe(sentence)
    expect(panel.result).toBeNull()
  })

  it('an edit after the answer is in drops it with a sentence, and runs nothing', async () => {
    const { documentStore, panel } = setUp()
    tool.run.mockReturnValue({ pending: Promise.resolve(RESULT) })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    await nextTick()
    await nextTick()
    expect(panel.status).toBe('done')
    resize(documentStore)
    await nextTick()
    expect(tool.run).toHaveBeenCalledTimes(1)
    expect(panel.status).toBe('failed')
    expect(panel.result).toBeNull()
    expect(panel.error).toContain('no longer describes it')
  })

  it('a changed input greys the answer until Run, and closing resets the form', async () => {
    const { panel } = setUp()
    tool.run.mockReturnValue({ pending: Promise.resolve(RESULT) })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    await nextTick()
    await nextTick()
    expect(panel.stale).toBe(false)
    panel.stressInputs.material = 'pla'
    expect(panel.stale).toBe(true)
    panel.close()
    expect(panel.stressInputs).toMatchObject({ heldSide: '', loadSide: '', load: null, material: 'pla' })
    expect(panel.result).toBeNull()
  })

  it('counts a Run’s answer as it arrives, and Stop, but not an answer to a force since changed (TODO/ui-232)', async () => {
    const { panel } = setUp()
    const first = later()
    tool.run.mockReturnValueOnce({ pending: first.promise }).mockReturnValueOnce({ pending: later().promise })
    panel.start('stress', 'bracket')
    fill(panel)
    panel.check()
    panel.stressInputs.load = 333
    first.resolve(RESULT)
    await first.promise
    await nextTick()
    expect(panel.status).toBe('done')
    expect(panel.arrivals).toBe(0)
    panel.check()
    expect(panel.arrivals).toBe(0)
    panel.stop()
    expect(panel.arrivals).toBe(1)
  })
})
