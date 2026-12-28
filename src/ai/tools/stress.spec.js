// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDocument } from '../../core/document.js'
import { parseProject, serializeProject } from '../../core/project.js'
import { rotateRecord, translateRecord } from '../../core/transform.js'
import { LOAD_LINES_PARAM, loadLinesOf } from '../../core/analysis/loadLine.js'
import { endPointsOf } from '../../core/analysis/sidePoint.js'
import { createAnalysisRunner } from '../../core/analysis/analysisJob.js'
import { setAnalysisClientDependencies } from '../../core/analysis/analysisClient.js'
import { materialOf } from '../../core/analysis/materials.js'
import { MAX_CELL_COUNT } from '../../core/analysis/mesh/voxelize.js'
import { resultFieldOf } from '../../core/analysis/resultField.js'
import { makeContext } from './__fixtures__/context.js'
import { LIMITS, createToolRegistry } from './index.js'
import { LOAD_TEST_LINE, PRESSURE_WARNING } from './strength.js'

/**
 * `TODO/ai-080` — `analyse_stress`: a full static or vibration analysis of one body, run in the
 * analysis worker. The worker is replaced at its boundary (`CLAUDE.md`: mock the kernel worker) by
 * an in-process stand-in that runs the real protocol (`analysisJob.js`), so the solve, the
 * messages and the transfer are the real ones, and a test can hold an answer back to cancel it or
 * to edit the body under it. The numbers are checked against Euler–Bernoulli closed forms.
 *
 * There is no heat solver on main (`core-145` is open), so there is no `thermal` mode.
 */

// Real solves (a few thousand cells each): seconds on an idle machine, more under a loaded full run (TODO/testing-004).
vi.setConfig({ testTimeout: 60_000 })

const tools = createToolRegistry()

/** PLA from the table: the solver reads the same row. */
const PLA = /** @type {any} */ (materialOf('pla')).material
const E = PLA.modulusMpa.value
const RHO = PLA.densityGPerCm3.value * 1e-9 // g/cm³ → t/mm³

/**
 * A stand-in for the analysis worker that runs the real protocol in this process. With `hold`,
 * requests are kept until {@link FakeWorker.release}, so a test can act while a solve "runs".
 *
 * @typedef {object} FakeWorker
 * @property {any[]} sent Every message the client posted.
 * @property {() => void} release Hand the held requests to the runner.
 */

/** @param {{ hold?: boolean }} [options] */
function fakeWorker({ hold = false } = {}) {
  /** @type {Record<string, Set<(event: any) => void>>} */
  const listeners = { message: new Set(), error: new Set() }
  /** @param {any} data */
  const deliver = (data) => setTimeout(() => listeners.message.forEach((listener) => listener({ data })), 0)
  const runner = createAnalysisRunner((message) => deliver(message))
  /** @type {any[]} */
  const sent = []
  /** @type {any[]} */
  const held = []
  const worker = {
    sent,
    addEventListener: (/** @type {string} */ type, /** @type {any} */ listener) => listeners[type]?.add(listener),
    removeEventListener: (/** @type {string} */ type, /** @type {any} */ listener) => listeners[type]?.delete(listener),
    postMessage: (/** @type {any} */ message) => {
      sent.push(message)
      const copy = structuredClone(message)
      // Lighten's search for pockets (`TODO/core-202`): refused, so the mesh lands.
      if (copy.pockets !== undefined) return void deliver({ id: copy.id, done: true, solution: { ok: false, code: 'shape', reason: 'The body is not an extrusion.' } })
      if (hold && copy.solve !== undefined) held.push(copy)
      else runner.handle(copy)
    },
    terminate: () => {},
    release: () => {
      for (const message of held.splice(0)) runner.handle(message)
    },
  }
  deliver({ ready: true })
  return worker
}

/** @type {ReturnType<typeof fakeWorker>} */
let worker
beforeEach(() => {
  worker = fakeWorker()
  setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
})
afterEach(() => {
  setAnalysisClientDependencies(null)
  vi.useRealTimers()
})

/** @param {{ hold?: boolean }} options */
function useWorker(options) {
  worker = fakeWorker(options)
  setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (worker) })
  return worker
}

/**
 * Run a tool through the registry and wait for it, as a transport does.
 *
 * @param {import('./index.js').ToolContext} ctx
 * @param {string} name
 * @param {any} input
 * @returns {Promise<any>}
 */
async function call(ctx, name, input) {
  const first = /** @type {any} */ (tools.run(ctx, name, input))
  return first.pending instanceof Promise ? await first.pending : first
}

/** A 100 × 10 × 10 mm bar along x: x −50…50, y −5…5, z 0…10. */
function bar() {
  const document = createDocument()
  const made = /** @type {any} */ (tools.run(makeContext({ document }), 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [100, 10, 10] } }))
  expect(made.error).toBeUndefined()
  return { document, id: /** @type {string} */ (made.applied[0].bodyId) }
}

/** Clamped at its left end (−x), 20 N straight down on its right end (+x). */
const CANTILEVER = {
  mode: 'static',
  fixed: [{ side: 'minusX' }],
  loads: [{ side: 'plusX', force: { value: 20, unit: 'N' } }],
  material: 'pla',
  cellCount: 4000,
}

const I = (10 * 10 ** 3) / 12

describe('analyse_stress — static, against Euler–Bernoulli', () => {
  it('a cantilever bar: tip deflection within 5 % of F·L³ / (3·E·I), the peak at the clamp, a field handle and no arrays', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(result.error).toBeUndefined()
    expect(result.mode).toBe('static')
    expect(result.body).toEqual({ id, op: 'primitive.cuboid' })

    // The bar's tip moves F·L³ / (3·E·I): core-141's own validated figure, 5 % at a few cells through the depth.
    const exact = (20 * 100 ** 3) / (3 * E * I)
    expect(Math.abs(result.peakDisplacement.valueMm - exact) / exact, `${result.peakDisplacement.valueMm} mm against ${exact} mm`).toBeLessThan(0.05)
    expect(result.peakDisplacement.atMm[0]).toBeCloseTo(50, 6)

    // The peak von Mises stress is at the clamped end, in MPa, with its place in words.
    expect(result.peak.quantity).toBe('von Mises stress')
    expect(result.peak.stressMPa).toBeGreaterThan(0)
    expect(result.peak.unit).toBe('MPa')
    expect(result.peak.atMm[0]).toBeLessThan(-50 + 2 * result.mesh.cellSizeMm)
    expect(result.peak.where).toMatch(/held/i)
    expect(result.load.newtons).toBeCloseTo(20, 9)

    // The mesh used and the accuracy it is stated to.
    expect(result.mesh.cells).toBeGreaterThan(1000)
    expect(result.mesh.cells).toBeLessThanOrEqual(LIMITS.stressCells)
    expect(result.mesh.cellSizeMm).toBeGreaterThan(0)
    expect(result.accuracy.statement).toMatch(/5 %/)
    expect(result.accuracy.crossCheckTolerancePercent).toBe(20)
    expect(result.assumptions.length).toBeGreaterThan(0)
    expect(result.notChecked.join(' ')).toMatch(/stair|step/i)
    expect(result.safetyFactorApplied).toBe(false)

    // Only the handle goes to the model; the arrays stay in the field registry.
    expect(result.field).toMatch(/^field-\d+$/)
    const field = resultFieldOf(result.field)
    expect(field).not.toBeNull()
    if (field === null) return
    expect(field.bodyId).toBe(id)
    expect(field.unit).toBe('MPa')
    expect(field.values.length).toBe(field.dims[0] * field.dims[1] * field.dims[2])
    expect(field.displacementMm?.length).toBe(field.values.length * 3)
    expect(Number.isNaN(field.values[0]) || field.values[0] >= 0).toBe(true)
    const text = JSON.stringify(result)
    expect(text.length).toBeLessThan(8000)
    expect(text).not.toMatch(/Float(32|64)Array|"values"/)
  })

  it('the hand-formula cross-check: σ = F·L·c / I at the clamp, and the full analysis agrees within the stated tolerance', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(result.error).toBeUndefined()
    const check = result.crossCheck
    expect(check.loadCase).toBe('cantilever')
    // F·L·c / I = 20 N × 100 mm × 5 mm / 833.3 mm⁴ = 12 MPa.
    expect(check.formulaPeakMPa).toBeCloseTo((20 * 100 * 5) / I, 1)
    expect(check.analysisPeakMPa).toBeCloseTo(result.peak.stressMPa, 6)
    // The tolerance the result states is the one it is held to here.
    expect(check.tolerancePercent).toBe(result.accuracy.crossCheckTolerancePercent)
    const difference = Math.abs(check.analysisPeakMPa - check.formulaPeakMPa) / check.formulaPeakMPa
    expect(check.differencePercent).toBeCloseTo(difference * 100, 1)
    expect(difference, `analysis ${check.analysisPeakMPa} MPa against formula ${check.formulaPeakMPa} MPa`).toBeLessThan(check.tolerancePercent / 100)
    expect(check.agree).toBe(true)
    expect(check.sentence).toMatch(/agree/i)
  })

  it('says so when the two disagree by more than the tolerance (a load the formula does not see)', async () => {
    const { document, id } = bar()
    // The same bar pushed sideways as well: the cantilever formula reads only the stated load, so a
    // second, larger load on the same end makes the two disagree.
    const result = await call(makeContext({ document }), 'analyse_stress', {
      ids: [id],
      ...CANTILEVER,
      loads: [{ side: 'plusX', force: { value: 20, unit: 'N' } }, { side: 'plusX', force: { value: 60, unit: 'N' }, direction: [0, 1, 0] }],
    })
    expect(result.error).toBeUndefined()
    expect(result.crossCheck.fits).toBe(false)
    expect(result.crossCheck.reason).toMatch(/one load/i)
  })

  it('reads a weight in kg as its weight under standard gravity, and a point load where a point is given', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', {
      ids: [id],
      ...CANTILEVER,
      loads: [{ atMm: [50, 0, 10], normal: [0, 0, 1], force: { value: 2, unit: 'kg' } }],
    })
    expect(result.error).toBeUndefined()
    expect(result.load.newtons).toBeCloseTo(2 * 9.80665, 3)
    expect(result.load.stated).toMatch(/2 kg is 19\.6 N/)
  })
})

describe('analyse_stress — modal, against Euler–Bernoulli', () => {
  it('a clamped bar: the first frequency within 5 % of (β₁L)² / 2π · √(E·I / (ρ·A·L⁴)), with a mode-shape field', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', {
      ids: [id],
      mode: 'modal',
      fixed: [{ side: 'minusX' }],
      material: 'pla',
      modeCount: 3,
      // core-142's validated mesh: 2.5 mm cells, four through the depth (640 cells).
      cellCount: 640,
    })
    expect(result.error).toBeUndefined()
    expect(result.mode).toBe('modal')
    const betaL = 1.875104069
    const exact = ((betaL ** 2) / (2 * Math.PI)) * Math.sqrt((E * I) / (RHO * 100 * 100 ** 4))
    const f1 = result.peak.frequencyHz
    expect(Math.abs(f1 - exact) / exact, `f₁ = ${f1} Hz against ${exact} Hz`).toBeLessThan(0.05)
    expect(result.peak.unit).toBe('Hz')
    expect(result.modes).toHaveLength(3)
    expect(result.modes[0].frequencyHz).toBeCloseTo(f1, 9)
    // A square bar bends at one frequency both ways: modes 1 and 2 are a pair.
    expect(result.modes[1].frequencyHz / f1).toBeCloseTo(1, 3)
    expect(result.peak.atMm[0]).toBeCloseTo(50, 6)
    expect(result.freeMotions).toEqual([])
    expect(result.massG).toBeCloseTo(PLA.densityGPerCm3.value * 10, 1)
    expect(result.field).toMatch(/^field-\d+$/)
    const field = resultFieldOf(result.field)
    expect(field?.quantity).toMatch(/mode 1/i)
    expect(field?.displacementMm).not.toBeNull()
    expect(JSON.stringify(result)).not.toMatch(/"shape"/)
  })

  it('has no thermal mode: there is no heat solver yet, so the schema offers static and modal only', async () => {
    const tool = tools.tools.find((entry) => entry.name === 'analyse_stress')
    expect(tool?.inputSchema.properties?.mode.enum).toEqual(['static', 'modal'])
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER, mode: 'thermal' })
    expect(result.error).toBe('invalid input')
  })
})

describe('analyse_stress — refusals, each a sentence', () => {
  it('refuses no body and two bodies, without starting a solve', () => {
    const { document, id } = bar()
    const none = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: [] }))
    expect(none.pending).toBeUndefined()
    expect(none.error).toMatch(/exactly one body/i)
    const two = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: [id, 'other'] }))
    expect(two.error).toMatch(/one body at a time/i)
    const missing = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: ['nope'] }))
    expect(missing.error).toMatch(/no body "nope"/)
    expect(worker.sent).toHaveLength(0)
  })

  it('refuses a body with nothing fixed: it would fly away', () => {
    const { document, id } = bar()
    const { fixed: _fixed, ...unheld } = CANTILEVER
    for (const input of [unheld, { ...unheld, fixed: [] }]) {
      const result = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...input, ids: [id] }))
      expect(result.error).toMatch(/fly away/i)
    }
  })

  it('refuses a static analysis with no load', () => {
    const { document, id } = bar()
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: [id], loads: [] }))
    expect(result.error).toMatch(/no load/i)
  })

  it('refuses a mesh over the cell cap, which is the voxeliser’s own cap', () => {
    expect(LIMITS.stressCells).toBe(MAX_CELL_COUNT)
    const { document, id } = bar()
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: [id], cellCount: LIMITS.stressCells + 1 }))
    expect(result.error).toMatch(new RegExp(`at most ${LIMITS.stressCells.toLocaleString('en-US')} cells`))
  })

  it('refuses a support or load point that is not on the body', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: [id], fixed: [{ atMm: [0, 0, 500] }] })
    expect(result.error).toMatch(/not on the body/i)
  })

  it('refuses an unknown material, listing the known ones', () => {
    const { document, id } = bar()
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ...CANTILEVER, ids: [id], material: 'unobtainium' }))
    expect(result.error).toMatch(/Known materials: .*pla/)
  })
})

describe('analyse_stress — the safety rules of ai-078, unchanged', () => {
  it('a pressure part gets the fixed warning word for word and no margin: a full analysis does not make it approvable', async () => {
    const { document, id } = bar()
    const plain = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(plain.layerCheck.margin).toBeGreaterThan(0)
    expect(plain.warning).toBeUndefined()

    const pressure = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER, holdsPressure: true })
    expect(pressure.error).toBeUndefined()
    expect(pressure.warning).toBe(PRESSURE_WARNING)
    expect(JSON.stringify(pressure)).not.toMatch(/"margin"/)
    expect(pressure.summary).toMatch(/not a pass/i)
    expect(pressure.safetyFactorApplied).toBe(false)
  })

  it('a part that holds a person adds the load-test line', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER, holdsPerson: true })
    expect(result.loadTest).toBe(LOAD_TEST_LINE)
  })
})

describe('analyse_stress — in the worker, with progress, cancel and a time cap', () => {
  it('posts the solve to the analysis worker and reports progress that never goes backwards, ending at 1', async () => {
    const { document, id } = bar()
    /** @type {number[]} */
    const fractions = []
    const ctx = { ...makeContext({ document }), onProgress: (/** @type {number} */ fraction) => fractions.push(fraction) }
    const result = await call(ctx, 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(result.error).toBeUndefined()
    expect(worker.sent.filter((message) => message.solve !== undefined)).toHaveLength(1)
    expect(fractions.length).toBeGreaterThan(1)
    for (let i = 1; i < fractions.length; i++) expect(fractions[i]).toBeGreaterThanOrEqual(fractions[i - 1])
    expect(fractions.at(-1)).toBe(1)
  })

  it('Stop cancels the solve: the worker is told, and the result says it was cancelled with no field', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    const controller = new AbortController()
    const ctx = { ...makeContext({ document }), signal: controller.signal }
    const first = /** @type {any} */ (tools.run(ctx, 'analyse_stress', { ids: [id], ...CANTILEVER }))
    expect(first.pending).toBeInstanceOf(Promise)
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    controller.abort()
    const result = await first.pending
    expect(result.error).toMatch(/cancelled/i)
    expect(result.cancelled).toBe(true)
    expect(result.field).toBeUndefined()
    const solveId = held.sent.find((message) => message.solve !== undefined).id
    expect(held.sent).toContainEqual({ id: solveId, cancel: true })
  })

  it('stops a solve that runs past the time cap, and says so', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const first = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    vi.advanceTimersByTime(LIMITS.stressSolveMs + 1)
    const result = await first.pending
    expect(result.error).toMatch(new RegExp(`${LIMITS.stressSolveMs / 60_000} minutes`))
    expect(result.field).toBeUndefined()
  })
})

describe('analyse_stress — an edit while it runs discards the stale result (ACCEPTANCE 24)', () => {
  it('the body edited in the document the tool reads (the live tab, WebMCP): the result is discarded, not shown on the new shape', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    const first = /** @type {any} */ (tools.run(makeContext({ document, origin: 'webmcp' }), 'analyse_stress', { ids: [id], ...CANTILEVER }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    const edited = /** @type {any} */ (tools.run(makeContext({ document }), 'set_params', { id, params: [{ name: 'size', value: [120, 10, 10] }] }))
    expect(edited.error).toBeUndefined()
    held.release()
    const result = await first.pending
    expect(result.error).toMatch(/changed while the analysis ran/i)
    expect(result.stale).toBe(true)
    expect(result.field).toBeUndefined()
  })

  it('the body edited in the live project while the Assistant works on its fork: discarded too', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    let liveGeometry = {}
    const ctx = { ...makeContext({ document }), liveGeometryOf: (/** @type {string} */ bodyId) => (bodyId === id ? liveGeometry : undefined) }
    const first = /** @type {any} */ (tools.run(ctx, 'analyse_stress', { ids: [id], ...CANTILEVER }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    liveGeometry = {}
    held.release()
    const result = await first.pending
    expect(result.stale).toBe(true)
    // `TODO/ui-212`: the Assistant is still told which tool to run again.
    expect(result.error).toContain('Run analyse_stress again on the body as it is now.')
  })

  it('an edit to another body leaves the result standing', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    const first = /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    const other = /** @type {any} */ (tools.run(makeContext({ document }), 'create', { op: 'primitive.cuboid', positionMm: [200, 0, 0], params: { size: [5, 5, 5] } }))
    expect(other.error).toBeUndefined()
    held.release()
    const result = await first.pending
    expect(result.error).toBeUndefined()
    expect(result.field).toMatch(/^field-/)
  })
})

describe('analyse_stress — by hand, from the Analyse panel (TODO/ui-212)', () => {
  /** A worker whose every solve fails with one sentence, as the solvers do. @param {string} reason */
  function failingWorker(reason) {
    const listeners = new Set()
    const deliver = (/** @type {any} */ data) => setTimeout(() => listeners.forEach((listener) => listener({ data })), 0)
    const made = {
      addEventListener: (/** @type {string} */ type, /** @type {any} */ listener) => type === 'message' && listeners.add(listener),
      removeEventListener: (/** @type {string} */ type, /** @type {any} */ listener) => listeners.delete(listener),
      postMessage: (/** @type {any} */ message) => {
        if (message.solve !== undefined) deliver({ id: message.id, done: true, solution: { ok: false, reason } })
      },
      terminate: () => {},
    }
    deliver({ ready: true })
    setAnalysisClientDependencies({ makeWorker: () => /** @type {any} */ (made) })
  }

  /** @param {boolean} byHand @returns {Promise<string>} The time-cap refusal. */
  async function pastTheCap(byHand) {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const ctx = { ...makeContext({ document }), ...(byHand ? { byHand } : {}) }
    const first = /** @type {any} */ (tools.run(ctx, 'analyse_stress', { ids: [id], ...CANTILEVER }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    vi.advanceTimersByTime(LIMITS.stressSolveMs + 1)
    const result = await first.pending
    vi.useRealTimers()
    return result.error
  }

  it('a solve past the time cap advises no cellCount by hand, and the Assistant’s sentence is unchanged', async () => {
    const stopped = `The solve ran for more than ${LIMITS.stressSolveMs / 60_000} minutes, so it was stopped and nothing was kept. `
    expect(await pastTheCap(false)).toBe(`${stopped}Ask for a coarser mesh (a smaller cellCount), or analyse a simpler body.`)
    expect(await pastTheCap(true)).toBe(`${stopped}Try a simpler body, or try again with fewer other programs busy.`)
  })

  it('a stale answer names no tool by hand', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = bar()
    let liveGeometry = {}
    const ctx = { ...makeContext({ document }), byHand: true, liveGeometryOf: (/** @type {string} */ bodyId) => (bodyId === id ? liveGeometry : undefined) }
    const first = /** @type {any} */ (tools.run(ctx, 'analyse_stress', { ids: [id], ...CANTILEVER }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.solve !== undefined)).toBe(true))
    liveGeometry = {}
    held.release()
    const result = await first.pending
    expect(result.error).toBe('The body changed while the analysis ran, so its result was discarded: it described the shape before the edit. Press Run to analyse the body as it is now.')
    expect(result.stale).toBe(true)
  })

  it.each([
    ['A very slender or barely held part converges slowly; hold it more firmly, or use larger cells.', 'A very slender or barely held part converges slowly; hold it more firmly.'],
    ['A very slender part converges slowly; use larger cells.', 'A very slender part converges slowly.'],
  ])('a solver’s refusal asks for no larger cells by hand: %s', async (said, byHand) => {
    failingWorker(said)
    const { document, id } = bar()
    const assistant = await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(assistant.error).toBe(said)
    failingWorker(said)
    const person = await call(/** @type {any} */ ({ ...makeContext({ document }), byHand: true }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(person.error).toBe(byHand)
  })
})

describe('analyse_stress — the transports', () => {
  it('is offered on ai, mcp and webmcp from the one registry', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp', 'webmcp'])) {
      expect(tools.toolsFor(transport).map((entry) => entry.name)).toContain('analyse_stress')
    }
  })

  it('over MCP on a closed file (no viewport) returns the numbers and no field, and says how to see one', async () => {
    const { document, id } = bar()
    const result = await call(makeContext({ document, origin: 'mcp' }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(result.error).toBeUndefined()
    expect(result.peak.stressMPa).toBeGreaterThan(0)
    expect(result.field).toBeUndefined()
    expect(result.view).toMatch(/no viewport/i)
  })

  it('over the live bridge (MCP in the open tab) it returns a field capture_view can draw', async () => {
    const { document, id } = bar()
    const result = await call({ ...makeContext({ document, origin: 'mcp' }), live: true }, 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(result.field).toMatch(/^field-/)
    expect(result.view).toMatch(/capture_view/)
  })

  it('every schema description that names a quantity names its unit (ai-053)', () => {
    const tool = tools.tools.find((entry) => entry.name === 'analyse_stress')
    const text = JSON.stringify(tool?.inputSchema)
    expect(text).toMatch(/newtons|N, kg or lb/)
    expect(text).toMatch(/millimetres/)
    expect(tool?.description).toMatch(/MPa/)
    expect(tool?.description).toMatch(/Hz/)
  })

  it('is read-only: nothing in the document changes', async () => {
    const { document, id } = bar()
    const before = document.entries.length
    await call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER })
    expect(document.entries.length).toBe(before)
  })
})

describe('analyse_stress — a pull on a lightened mesh acts where the original’s face was (TODO/core-202)', () => {
  /** 200 lbf along the bar, as `core-185`'s `pull` case. */
  const pullOn = (/** @type {string} */ side, /** @type {number[]} */ direction = [1, 0, 0]) => ({ side, force: { value: 200 * 4.4482216152605, unit: 'N' }, direction })
  /** @type {Promise<{ text: string, id: string, movesMm: number }> | null} */
  let made = null
  /** The 80 × 30 × 10 mm bar lightened to 40 % and landed as a mesh, as a saved project. */
  const landed = () =>
    (made ??= (async () => {
      const document = createDocument()
      document.append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [80, 30, 10], center: [0, 0, 5] } }, { origin: 'local' })
      const answer = await call(makeContext({ document }), 'lighten_part', {
        ids: ['bar'],
        fixed: [{ side: 'minusX' }],
        loads: [pullOn('plusX')],
        keep: [{ side: 'minusX' }],
        target: { volumeFraction: 0.4 },
        material: 'pla',
      })
      expect(answer.error).toBeUndefined()
      expect(answer.lands.as).toBe('mesh')
      return { text: serializeProject(document), id: answer.body.id, movesMm: answer.stress.largestMovementMm }
    })())

  /** @param {(definition: any) => void} [edit] Changes the saved part before it is opened. */
  async function opened(edit) {
    const { text, id, movesMm } = await landed()
    const { entries, userParts = [] } = /** @type {any} */ (parseProject(text))
    const parts = structuredClone(userParts)
    if (edit !== undefined) parts.forEach(edit)
    const document = createDocument()
    document.loadEntries(entries, null, undefined, { userParts: parts })
    return { document, id, movesMm }
  }

  /** @param {any} document @param {string} id @param {any} [more] */
  const analysed = (document, id, more = {}) => call(makeContext({ document }), 'analyse_stress', { ids: [id], mode: 'static', fixed: [{ side: 'minusX' }], loads: [pullOn('plusX')], material: 'pla', cellCount: 10_000, ...more })
  const sentLoads = () => worker.sent.filter((message) => message.solve !== undefined).at(-1).solve.loads
  const op = { origin: 'local' }

  it('moves within 25 % of what Lighten said, at the default cells and at coarser ones', async () => {
    const { document, id, movesMm } = await opened()
    for (const cellCount of [30_000, 10_000]) {
      const result = await analysed(document, id, { cellCount })
      expect(result.error).toBeUndefined()
      expect(Math.abs(result.peakDisplacement.valueMm / movesMm - 1)).toBeLessThan(0.25)
    }
    // Along the bar's axis, which is y = 0, z = 5.
    expect(sentLoads()[0].throughMm[1]).toBeCloseTo(0, 6)
    expect(sentLoads()[0].throughMm[2]).toBeCloseTo(5, 6)
  })

  it('says where the load acts, once, and compares it with no bending formula', async () => {
    const { document, id } = await opened()
    const result = await analysed(document, id)
    expect(result.assumptions.filter((/** @type {string} */ line) => line.includes('before it was lightened'))).toEqual([
      'Load 1 acts through the middle its face had before it was lightened, (40, 0, 5) mm: lightening bevels the edges of a face unevenly, which leaves the middle of what is left to one side.',
    ])
    // The hand formula for bending reads the same line, so it sees no bending either.
    expect(result.crossCheck.fits).toBe(false)
    expect(result.crossCheck.reason).toContain('runs along the member')
  })

  it('follows the body when it is moved, turned and mirrored', async () => {
    const { document, id, movesMm } = await opened()
    document.append(translateRecord(document, id, [100, -20, 7]), op)
    document.append(rotateRecord(document, id, [0, 0, 90]), op)
    const turned = await analysed(document, id, { fixed: [{ side: 'minusY' }], loads: [pullOn('plusY', [0, 1, 0])] })
    expect(sentLoads()[0].throughMm.map((/** @type {number} */ v) => Math.round(v * 1e6) / 1e6)).toEqual([100, 20, 12])
    expect(Math.abs(turned.peakDisplacement.valueMm / movesMm - 1)).toBeLessThan(0.25)

    const terminal = /** @type {any} */ (document.bodies().find((body) => body.id === id)).recordId
    document.append({ id: 'copy', op: 'transform.mirror', name: 'Mirror', target: terminal, params: { axis: 'y', pointMm: [0, 0, 0] } }, op)
    const mirrored = await analysed(document, 'copy', { fixed: [{ side: 'plusY' }], loads: [pullOn('minusY', [0, -1, 0])] })
    expect(sentLoads()[0].throughMm.map((/** @type {number} */ v) => Math.round(v * 1e6) / 1e6)).toEqual([100, -20, 12])
    expect(Math.abs(mirrored.peakDisplacement.valueMm / movesMm - 1)).toBeLessThan(0.25)
  })

  it('leaves a load at a point, a side that was not kept, and every support where they were', async () => {
    const { document, id } = await opened()
    const result = await analysed(document, id, { loads: [{ force: pullOn('plusX').force, direction: [1, 0, 0], atMm: [40, 4, 6] }, pullOn('plusX'), pullOn('plusZ', [0, 0, -1])] })
    expect(result.error).toBeUndefined()
    expect(sentLoads().map((/** @type {any} */ load) => 'throughMm' in load)).toEqual([false, true, false])
    expect(worker.sent.at(-1).solve.supports.some((/** @type {any} */ support) => 'throughMm' in support)).toBe(false)
  })

  it('drops the line once the shape is cut or joined, or the side is no longer that face', async () => {
    for (const joined of [false, true]) {
      const { document, id } = await opened()
      const terminal = /** @type {any} */ (document.bodies().find((body) => body.id === id)).recordId
      document.append({ id: 'tool', op: 'primitive.cuboid', name: 'Tool', params: { size: [9.37, 11.13, 30.7], center: [38.21, 14.17, 5.03] } }, op)
      document.append({ id: 'whole', op: joined ? 'boolean.union' : 'boolean.subtract', name: 'Whole', target: terminal, operands: ['tool'], consumes: [terminal, 'tool'] }, op)
      const result = await analysed(document, 'whole', { cellCount: 3000 })
      expect(result.error).toBeUndefined()
      expect('throughMm' in sentLoads()[0]).toBe(false)
      expect(result.assumptions.join(' ')).not.toContain('before it was lightened')
    }
    const { document, id } = await opened()
    document.append(rotateRecord(document, id, [0, 0, 10]), op)
    await analysed(document, id, { cellCount: 3000 })
    expect('throughMm' in sentLoads()[0]).toBe(false)
  })

  it('a mesh with nothing saved, or nonsense, is solved as before: an import, an older file', async () => {
    const saved = [undefined, null, 'x', [], {}, { plusX: null }, { plusX: [1, 2] }, { plusX: [40, '0', 5] }, { plusX: [1e999, 0, 5] }, { plusX: [40, 900, 5] }]
    /** @type {any} */
    let first = null
    for (const value of saved) {
      const { document, id } = await opened((definition) => {
        const model = definition.records.find((/** @type {any} */ record) => record.op === 'import.mesh')
        delete model.params[LOAD_LINES_PARAM]
        if (value !== undefined) model.params[LOAD_LINES_PARAM] = value
      })
      const { field: _field, view: _view, ...result } = await analysed(document, id, { cellCount: 3000 })
      expect(result.error).toBeUndefined()
      expect('throughMm' in sentLoads()[0]).toBe(false)
      first ??= result
      expect(result).toEqual(first)
    }
  })

  it('check_strength reads it as the plain bar from the ends the Analyse panel gives it (TODO/core-214)', async () => {
    const { document, id } = await opened()
    const bar = createDocument()
    bar.append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [80, 30, 10], center: [0, 0, 5] } }, op)
    /** @param {any} doc @param {string} name @param {number[]} direction @param {boolean} [middles] */
    const checked = (doc, name, direction, middles = true) => {
      const body = doc.bodies().find((/** @type {any} */ entry) => entry.id === name)
      const ends = /** @type {any} */ (endPointsOf(body.geometry, '-x', middles ? loadLinesOf(doc, body) : {}))
      return call(makeContext({ document: doc }), 'check_strength', { ids: [name], loadCase: 'cantilever', heldAtMm: [ends.heldMm], loadAtMm: ends.farMm, load: pullOn('plusX').force, loadDirection: direction })
    }
    // The fault: a straight pull off the bar's axis, read as bending.
    expect((await checked(document, id, [1, 0, 0], false)).peak.stressMPa).toBeGreaterThan(20)
    const straight = await checked(document, id, [1, 0, 0])
    expect(straight.error).toContain('nothing bends it')
    expect(straight).toEqual(await checked(bar, 'bar', [1, 0, 0]))
    // Two fifths of the material: more than the plain bar's 142 MPa. A full analysis at 60,000 cells gives 475.
    const sideways = await checked(document, id, [0, 0, -1])
    expect(sideways.peak.stressMPa).toBeGreaterThan(300)
    expect(sideways.peak.stressMPa).toBeLessThan(500)
  })

  it('an ordinary body whose end is off to one side is pulled through the middle of that end, and a vibration takes no line', async () => {
    const document = createDocument()
    document.appendAll(
      [
        { id: 'a', op: 'primitive.cuboid', name: 'a', params: { size: [40, 30, 10], center: [0, 0, 5] } },
        { id: 'b', op: 'primitive.cuboid', name: 'b', params: { size: [20, 10, 10], center: [30, 10, 5] } },
        { id: 'whole', op: 'boolean.union', name: 'Whole', target: 'a', operands: ['b'], consumes: ['a', 'b'] },
      ],
      op,
    )
    const result = await analysed(document, 'whole', { cellCount: 3000 })
    expect(result.error).toBeUndefined()
    expect(Object.keys(sentLoads()[0]).sort()).toEqual(['forceN', 'label', 'nodes'])

    const mesh = await opened()
    await call(makeContext({ document: mesh.document }), 'analyse_stress', { ids: [mesh.id], mode: 'modal', fixed: [{ side: 'minusX' }], pointMasses: [{ side: 'plusX', mass: { value: 20, unit: 'g' } }], modeCount: 1, cellCount: 1500 })
    expect(JSON.stringify(worker.sent.at(-1).modal ?? worker.sent.at(-1))).not.toContain('throughMm')
  })
})

describe('analyse_stress — a margin below 1 (TODO/core-200)', () => {
  /** @param {number} newtons @param {any} [extra] */
  async function run(newtons, extra = {}) {
    const { document, id } = bar()
    return call(makeContext({ document }), 'analyse_stress', { ids: [id], ...CANTILEVER, loads: [{ side: 'plusX', force: { value: newtons, unit: 'N' } }], cellCount: 1000, ...extra })
  }
  /** Standing on end: the bar's bending pulls its layers apart. */
  const UPRIGHT = { buildDirection: [1, 0, 0] }

  it('carries the line in `warning` below 1, and none at 1 and above', async () => {
    const heavy = await run(2000, UPRIGHT)
    expect(heavy.layerCheck.margin).toBeLessThan(1)
    expect(heavy.warning).toMatch(/^At this load the part would break across its layers, printed in the direction given \(PLA margin 0\.\d+, below 1\)\. Lower the load or make the part bigger\.$/)
    expect(heavy.summary).not.toMatch(/would break/)
    const light = await run(20, UPRIGHT)
    expect(light.layerCheck.margin).toBeGreaterThan(1)
    expect(light).not.toHaveProperty('warning')
  })

  it('judges the unrounded margin', async () => {
    const at20 = (await run(20, UPRIGHT)).layerCheck.margin
    const result = await run((20 * at20) / 0.9999999, UPRIGHT)
    expect(result.layerCheck.margin).toBeLessThan(1)
    expect(result.warning).toContain('PLA margin 0.999,')
    expect(result.summary).toContain('Across-layer margin 0.999,')
  })

  it('a pressure part keeps the pressure warning and no margin line', async () => {
    const result = await run(2000, { ...UPRIGHT, holdsPressure: true })
    expect(result.warning).toBe(PRESSURE_WARNING)
  })
})
