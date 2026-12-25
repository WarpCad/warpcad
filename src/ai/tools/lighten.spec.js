// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDocument } from '../../core/document.js'
import { createAnalysisRunner } from '../../core/analysis/analysisJob.js'
import { setAnalysisClientDependencies } from '../../core/analysis/analysisClient.js'
import { closedShellsOf, massPropertiesOf } from '../../core/analysis/massProperties.js'
import { materialOf, printedAllowables } from '../../core/analysis/materials.js'
import { MAX_CELLS } from '../../core/analysis/topopt/simp.js'
import { boundsOf } from '../../core/kernel/group.js'
import { triangleSoup } from '../../core/kernel/meshQuery.js'
import { mergeSnapshotOf } from '../../core/mergeUndo.js'
import { encodedByteLength } from '../../io/meshAsset.js'
import { undoAiTurn } from '../agent.js'
import { makeContext } from './__fixtures__/context.js'
import { LIMITS, createToolRegistry } from './index.js'
import { DECIMATION_TOLERANCE_CELLS, createLightenTool, optimiseLighten, writeLightened } from './lighten.js'
import { LOAD_TEST_LINE } from './strength.js'

/**
 * `TODO/ai-081` — `lighten_part`: core-143's topology optimisation run on one body from the
 * Assistant, landing as ONE new body (a mesh asset, the import path of `docs/decisions/mesh-import.md`)
 * at the original's place, with the original hidden, not deleted. The worker is replaced at its
 * boundary (`CLAUDE.md`: mock the kernel worker) by an in-process stand-in that runs the real
 * protocol (`analysisJob.js`), so the optimisation, the decimation and the stress solve are real.
 */

// Real optimisations (a few hundred cells, a few iterations each) and a static solve: a second or
// two on an idle machine, more under a loaded full run (TODO/testing-004).
vi.setConfig({ testTimeout: 60_000 })

const tools = createToolRegistry()

const PLA = /** @type {any} */ (materialOf('pla')).material
/** g per mm³. */
const RHO_G_PER_MM3 = PLA.densityGPerCm3.value / 1000

/**
 * A stand-in for the analysis worker that runs the real protocol in this process. With `hold`,
 * requests are kept until `release`, so a test can act while a job "runs"; after it, requests run.
 *
 * @param {{ hold?: boolean }} [options]
 */
function fakeWorker({ hold: holding = false } = {}) {
  let hold = holding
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
      if (hold && (copy.solve !== undefined || copy.optimise !== undefined)) held.push(copy)
      else runner.handle(copy)
    },
    terminate: () => {},
    release: () => {
      hold = false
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

/**
 * A 40 × 10 × 10 mm block along x: x −20…20, y −5…5, z 0…10.
 *
 * @param {import('../../core/document.js').WarpDocument} [into]
 */
function block(into) {
  const document = into ?? createDocument()
  const made = /** @type {any} */ (tools.run(makeContext({ document }), 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [40, 10, 10] } }))
  expect(made.error).toBeUndefined()
  return { document, id: /** @type {string} */ (made.applied[0].bodyId) }
}

/** Held at its back (−x), 20 N straight down on its front (+x), the back face kept, printed on its back. */
const BRACKET = {
  fixed: [{ side: 'minusX' }],
  loads: [{ side: 'plusX', force: { value: 20, unit: 'N' } }],
  keep: [{ side: 'minusX' }],
  target: { volumeFraction: 0.5 },
  material: 'pla',
  buildDirection: [1, 0, 0],
  cellCount: 400,
  maxIterations: 8,
}

describe('lighten_part — one new body, the original hidden', () => {
  it('lands one new body named after the original, at its place, with mass before and after in grams and the new peak stress in MPa', async () => {
    const { document, id } = block()
    const original = document.bodies().find((body) => body.id === id)
    const bodiesBefore = document.bodies().length
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()

    // One new body, and the original still there.
    const bodies = document.bodies()
    expect(bodies).toHaveLength(bodiesBefore + 1)
    const made = bodies.find((body) => body.id === result.body.id)
    expect(made).toBeDefined()
    if (made === undefined || original === undefined) return
    expect(made.op).toMatch(/^user\./)
    expect(made.name).toContain(original.name)
    expect(result.original).toEqual({ id, name: original.name, hidden: true })

    // At the original's place: inside its bounds, give or take a cell.
    const cell = result.mesh.cellSizeMm
    const [low, high] = boundsOf(made.geometry)
    const [originalLow, originalHigh] = boundsOf(original.geometry)
    for (let axis = 0; axis < 3; axis += 1) {
      expect(low[axis]).toBeGreaterThanOrEqual(originalLow[axis] - cell)
      expect(high[axis]).toBeLessThanOrEqual(originalHigh[axis] + cell)
    }
    // It reaches from the held end to the loaded end: a part, not a crumb.
    expect(high[0] - low[0]).toBeGreaterThan(40 - 2 * cell)

    // Mass before is the block's: 4,000 mm³ of PLA.
    expect(result.mass.unit).toBe('g')
    expect(result.mass.beforeG).toBeCloseTo(4000 * RHO_G_PER_MM3, 3)
    // Mass after is the stored body's, so the reply and the part agree.
    const properties = /** @type {any} */ (massPropertiesOf(made.geometry))
    expect(properties.ok).toBe(true)
    expect(result.mass.afterG).toBeCloseTo(properties.volumeMm3 * RHO_G_PER_MM3, 2)
    // About the target share, less the half-cell chamfer on every convex edge.
    const share = result.mass.afterG / result.mass.beforeG
    expect(share).toBeGreaterThan(0.3)
    expect(share).toBeLessThan(0.6)
    expect(result.mass.savedPercent).toBeCloseTo((1 - share) * 100, 1)

    // The new peak stress, with its accuracy stated.
    expect(result.stress.unit).toBe('MPa')
    expect(result.stress.peakMPa).toBeGreaterThan(0)
    expect(result.stress.where).toMatch(/held|side/)
    expect(result.accuracy.statement).toMatch(/cell/)
    expect(result.safetyFactorApplied).toBe(false)

    // The assumptions state the mesh-asset default and the decimation; notChecked is there.
    const assumptions = result.assumptions.join(' ')
    expect(assumptions).toMatch(/mesh asset/i)
    expect(assumptions).toMatch(/quadric edge collapse/i)
    expect(assumptions).toMatch(new RegExp(`${DECIMATION_TOLERANCE_CELLS} of a cell`))
    expect(result.notChecked.length).toBeGreaterThan(0)
    expect(result.summary).toMatch(/g/)
    // Nothing large goes to the model.
    expect(JSON.stringify(result).length).toBeLessThan(8000)
    expect(JSON.stringify(result)).not.toMatch(/dataBase64|Float(32|64)Array/)
  })

  it('the lightened part carries a load the full block carried with less: its peak stress is higher than the block’s', async () => {
    const { document, id } = block()
    const solid = await call(makeContext({ document }), 'analyse_stress', {
      ids: [id],
      mode: 'static',
      fixed: BRACKET.fixed,
      loads: BRACKET.loads,
      material: 'pla',
      cellCount: BRACKET.cellCount,
    })
    expect(solid.error).toBeUndefined()
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    expect(result.stress.peakMPa).toBeGreaterThan(solid.peak.stressMPa)
  })

  it('hides the original, never deletes it: it is still a body, shown again by Show', async () => {
    const { document, id } = block()
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const original = document.bodies().find((body) => body.id === id)
    expect(original).toBeDefined()
    expect(original?.viewHidden).toBe(true)
    expect(document.viewHidden()).toEqual({ [id]: { body: true } })
    expect(document.entries.some((entry) => entry.record.op === 'body.delete')).toBe(false)
    // The new body is shown.
    expect(document.bodies().find((body) => body.id === result.body.id)?.viewHidden ?? false).toBe(false)
  })

  it('keeps the original’s colour on the new body (core-054)', async () => {
    const { document, id } = block()
    const colored = /** @type {any} */ (tools.run(makeContext({ document }), 'set_color', { id, color: '#3366cc' }))
    expect(colored.error).toBeUndefined()
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const made = document.bodies().find((body) => body.id === result.body.id)
    expect(made?.colorOverrides?.find((override) => override.subPart === undefined)?.color).toBe(0x3366cc)
  })

  it('stores the result as a mesh asset under the cap, decimated before it is stored', async () => {
    const { document, id } = block()
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const made = document.bodies().find((body) => body.id === result.body.id)
    const part = document.userParts().find((definition) => definition.op === made?.op)
    expect(part).toBeDefined()
    const asset = part?.records.find((record) => record.op === 'asset.mesh')
    expect(asset).toBeDefined()
    const { vertexCount, triangleCount } = /** @type {any} */ (asset).params
    const bytes = encodedByteLength(vertexCount, triangleCount)
    expect(bytes).toBeLessThanOrEqual(LIMITS.lightenAssetBytes)
    expect(result.asset).toEqual({ kind: 'mesh asset', triangles: triangleCount, bytes, capBytes: LIMITS.lightenAssetBytes })
    expect(result.decimation.method).toMatch(/quadric edge collapse/i)
    expect(result.decimation.toleranceMm).toBeCloseTo(DECIMATION_TOLERANCE_CELLS * result.mesh.cellSizeMm, 9)
    expect(result.decimation.trianglesAfter).toBe(triangleCount)
    expect(result.decimation.trianglesAfter).toBeLessThan(result.decimation.trianglesBefore)
    // Closed after decimation: the body has a definite volume.
    expect(/** @type {any} */ (massPropertiesOf(/** @type {any} */ (made).geometry)).ok).toBe(true)
  })

  it('lands through the command layer with the call’s origin, never on the local undo stack', async () => {
    const { document, id } = block()
    const undoBefore = document.pendingUndo()
    const entriesBefore = document.entries.length
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const added = document.entries.slice(entriesBefore)
    expect(added.length).toBeGreaterThan(0)
    expect(added.every((entry) => entry.origin === 'ai')).toBe(true)
    expect(document.pendingUndo()).toBe(undoBefore)
  })

  it('links what it wrote to the turn’s prompt, as any write tool does (ai-031)', async () => {
    const { document, id } = block()
    // Over MCP the call's request is the prompt (the in-app chat binds its own).
    const ctx = { ...makeContext({ document, origin: 'mcp', request: 'Lighten this bracket to half its weight.' }) }
    const result = await call(ctx, 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const prompt = document.prompts().at(-1)
    expect(prompt?.text).toBe('Lighten this bracket to half its weight.')
    expect(prompt?.produced).toContain(result.body.id)
  })

  it('a part that holds a person adds the load-test line', async () => {
    const { document, id } = block()
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET, holdsPerson: true })
    expect(result.loadTest).toBe(LOAD_TEST_LINE)
  })
})

describe('lighten_part — Undo AI turn restores everything', () => {
  it('the turn lands on a fork and merges as one ai change; Undo AI turn removes the new body and shows the original again', async () => {
    const { document: live, id } = block()
    const undoBefore = live.pendingUndo()
    // The fork the agent builds a turn on (`src/ai/agent.js`): an empty replica seeded by merge.
    const fork = createDocument()
    fork.mergeFrom(live.mergeState(), { origin: 'merge' })
    const result = await call(makeContext({ document: fork }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()

    const base = mergeSnapshotOf(live)
    const landed = live.mergeFrom(fork.mergeState(), { origin: 'ai' })
    expect(live.bodies().some((body) => body.id === result.body.id)).toBe(true)
    expect(live.bodies().find((body) => body.id === id)?.viewHidden).toBe(true)
    const turn = { turnId: 't1', recordIds: landed.change.added, revisedIds: [], removedIds: [], base, merged: mergeSnapshotOf(live), change: landed.change, version: live.version }

    undoAiTurn(live, turn)
    expect(live.bodies().map((body) => body.id)).toEqual([id])
    expect(live.bodies()[0].viewHidden ?? false).toBe(false)
    expect(live.viewHidden()).toBeNull()
    expect(live.pendingUndo()).toBe(undoBefore)
  })

  it('a hide the person changed after the turn is theirs: Undo AI turn leaves it', async () => {
    const { document: live, id } = block()
    const fork = createDocument()
    fork.mergeFrom(live.mergeState(), { origin: 'merge' })
    const result = await call(makeContext({ document: fork }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const base = mergeSnapshotOf(live)
    const landed = live.mergeFrom(fork.mergeState(), { origin: 'ai' })
    const turn = { turnId: 't1', recordIds: landed.change.added, revisedIds: [], removedIds: [], base, merged: mergeSnapshotOf(live), change: landed.change, version: live.version }
    // The person hides the new body and shows the original themselves.
    live.setViewHidden(id, { hidden: false }, { origin: 'local' })
    undoAiTurn(live, turn)
    expect(live.bodies().find((body) => body.id === id)?.viewHidden ?? false).toBe(false)
  })
})

describe('lighten_part — refusals, each a sentence, before any solve', () => {
  /** @param {any} input */
  const refused = (input) => {
    const { document, id } = block()
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'lighten_part', { ...BRACKET, ids: [id], ...input }))
    expect(result.pending).toBeUndefined()
    return { result, document, id }
  }

  it('refuses no body and two bodies', () => {
    expect(refused({ ids: [] }).result.error).toMatch(/exactly one body/i)
    const { document, id } = block()
    const other = block(document).id
    const two = /** @type {any} */ (tools.run(makeContext({ document }), 'lighten_part', { ...BRACKET, ids: [id, other] }))
    expect(two.error).toMatch(/one body at a time/i)
    expect(refused({ ids: ['nope'] }).result.error).toMatch(/no body "nope"/)
    expect(worker.sent).toHaveLength(0)
  })

  it('refuses a body with nothing fixed', () => {
    expect(refused({ fixed: [] }).result.error).toMatch(/fixed/i)
    const { document, id } = block()
    const { fixed: _fixed, ...unheld } = BRACKET
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'lighten_part', { ...unheld, ids: [id] }))
    expect(result.error).toMatch(/held/i)
  })

  it('refuses no load', () => {
    expect(refused({ loads: [] }).result.error).toMatch(/no load/i)
  })

  it('refuses no faces to keep', () => {
    expect(refused({ keep: [] }).result.error).toMatch(/keep/i)
  })

  it('refuses a mesh over the cell cap, which is the optimiser’s own cap', () => {
    expect(LIMITS.lightenCells).toBe(MAX_CELLS)
    expect(refused({ cellCount: LIMITS.lightenCells + 1 }).result.error).toMatch(new RegExp(`at most ${LIMITS.lightenCells.toLocaleString('en-US')} cells`))
  })

  it('refuses a target that is not lighter, or two targets, or none', () => {
    expect(refused({ target: { volumeFraction: 1 } }).result.error).toMatch(/lighter|less than 1/i)
    expect(refused({ target: { volumeFraction: 0.4, mass: { value: 2, unit: 'g' } } }).result.error).toMatch(/one target/i)
    expect(refused({ target: {} }).result.error).toMatch(/one target/i)
  })

  it('reads a mass target as a share of the body’s own mass, and refuses one at or above it', () => {
    // 4,000 mm³ of PLA is about 5 g: 10 g is not lighter.
    expect(refused({ target: { mass: { value: 10, unit: 'g' } } }).result.error).toMatch(/lighter/i)
  })

  it('refuses a build direction off the axes, which the overhang filter needs', () => {
    expect(refused({ buildDirection: [1, 1, 0] }).result.error).toMatch(/axis/i)
  })

  it('refuses, writing nothing, a result whose asset is over its size cap', async () => {
    const tiny = createLightenTool({ maxAssetBytes: 200 })
    const { document, id } = block()
    const entriesBefore = document.entries.length
    const first = /** @type {any} */ (tiny.run(makeContext({ document }), { ids: [id], ...BRACKET }))
    const result = await first.pending
    expect(result.error).toMatch(/over the 200-byte cap|size cap/i)
    expect(document.entries.length).toBe(entriesBefore)
    expect(document.viewHidden()).toBeNull()
  })
})

describe('lighten_part — in the worker, with progress, Stop and a stale body', () => {
  it('posts the optimisation to the analysis worker, asks it to decimate, and reports progress that never goes backwards, ending at 1', async () => {
    const { document, id } = block()
    /** @type {number[]} */
    const fractions = []
    const ctx = { ...makeContext({ document }), onProgress: (/** @type {number} */ fraction) => fractions.push(fraction) }
    const result = await call(ctx, 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    const optimise = worker.sent.filter((message) => message.optimise !== undefined)
    expect(optimise).toHaveLength(1)
    expect(optimise[0].options.decimateToleranceMm).toBeGreaterThan(0)
    expect(fractions.length).toBeGreaterThan(1)
    for (let i = 1; i < fractions.length; i++) expect(fractions[i]).toBeGreaterThanOrEqual(fractions[i - 1])
    expect(fractions.at(-1)).toBe(1)
  })

  it('Stop cancels the optimisation: the worker is told, nothing is written', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = block()
    const entriesBefore = document.entries.length
    const controller = new AbortController()
    const ctx = { ...makeContext({ document }), signal: controller.signal }
    const first = /** @type {any} */ (tools.run(ctx, 'lighten_part', { ids: [id], ...BRACKET }))
    expect(first.pending).toBeInstanceOf(Promise)
    await vi.waitFor(() => expect(held.sent.some((message) => message.optimise !== undefined)).toBe(true))
    controller.abort()
    const result = await first.pending
    expect(result.error).toMatch(/cancelled/i)
    expect(result.cancelled).toBe(true)
    const jobId = held.sent.find((message) => message.optimise !== undefined).id
    expect(held.sent).toContainEqual({ id: jobId, cancel: true })
    expect(document.entries.length).toBe(entriesBefore)
    expect(document.viewHidden()).toBeNull()
  })

  it('stops an optimisation that runs past the time cap, and says so', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = block()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const first = /** @type {any} */ (tools.run(makeContext({ document }), 'lighten_part', { ids: [id], ...BRACKET }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.optimise !== undefined)).toBe(true))
    vi.advanceTimersByTime(LIMITS.lightenSolveMs + 1)
    const result = await first.pending
    expect(result.error).toMatch(new RegExp(`${LIMITS.lightenSolveMs / 60_000} minutes`))
  })

  it('the body edited while it optimises: the result is discarded and nothing is written (ACCEPTANCE 24)', async () => {
    const held = useWorker({ hold: true })
    const { document, id } = block()
    const first = /** @type {any} */ (tools.run(makeContext({ document, origin: 'webmcp' }), 'lighten_part', { ids: [id], ...BRACKET }))
    await vi.waitFor(() => expect(held.sent.some((message) => message.optimise !== undefined)).toBe(true))
    const edited = /** @type {any} */ (tools.run(makeContext({ document }), 'set_params', { id, params: [{ name: 'size', value: [50, 10, 10] }] }))
    expect(edited.error).toBeUndefined()
    const entriesAfterEdit = document.entries.length
    held.release()
    const result = await first.pending
    expect(result.error).toMatch(/changed while/i)
    expect(result.stale).toBe(true)
    expect(document.entries.length).toBe(entriesAfterEdit)
    expect(document.viewHidden()).toBeNull()
  })

  it('a transport that diffs around the write gets it through landWrite, in one synchronous call', async () => {
    const { document, id } = block()
    /** @type {number[]} */
    const landed = []
    const ctx = {
      ...makeContext({ document }),
      landWrite: (/** @type {() => any} */ write) => {
        const before = document.entries.length
        const out = write()
        landed.push(document.entries.length - before)
        return out
      },
    }
    const result = await call(ctx, 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    expect(landed).toHaveLength(1)
    expect(landed[0]).toBeGreaterThan(0)
  })
})

describe('lighten_part — the transports', () => {
  it('is offered on ai, mcp and webmcp from the one registry', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp', 'webmcp'])) {
      expect(tools.toolsFor(transport).map((entry) => entry.name)).toContain('lighten_part')
    }
  })

  it('is a write tool: it takes a rationale', () => {
    const tool = tools.tools.find((entry) => entry.name === 'lighten_part')
    expect(Object.keys(tool?.inputSchema.properties ?? {})).toContain('rationale')
  })

  it('every schema description that names a quantity names its unit (ai-053)', () => {
    const tool = tools.tools.find((entry) => entry.name === 'lighten_part')
    const text = JSON.stringify(tool?.inputSchema)
    expect(text).toMatch(/N, kg or lb/)
    expect(text).toMatch(/millimetres/)
    expect(text).toMatch(/g, kg or lb/)
    expect(text).toMatch(/degrees/)
    expect(tool?.description).toMatch(/MPa/)
    expect(tool?.description).toMatch(/grams/)
  })

  it('over MCP on a closed file it lands the same body', async () => {
    const { document, id } = block()
    const result = await call(makeContext({ document, origin: 'mcp' }), 'lighten_part', { ids: [id], ...BRACKET })
    expect(result.error).toBeUndefined()
    expect(document.bodies().some((body) => body.id === result.body.id)).toBe(true)
    expect(document.entries.slice(-1)[0].origin).toBe('mcp')
  })
})

describe('optimiseLighten — the long read, split from the write (TODO/ui-210)', () => {
  it('optimises and writes nothing; what it returns lands the same body the tool lands', async () => {
    const { document, id } = block()
    const version = document.version
    const records = JSON.stringify(document.records)
    const started = /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET }))
    const outcome = await started.pending
    expect(outcome.error).toBeUndefined()
    // Nothing written: no record, no part, no hide, no version.
    expect(document.version).toBe(version)
    expect(JSON.stringify(document.records)).toBe(records)
    expect(document.userParts()).toEqual([])
    expect(document.viewHidden()).toBeNull()

    // A drawable mesh in world millimetres, and the tool's own figures.
    expect(outcome.mesh.positions).toBeInstanceOf(Float32Array)
    expect(outcome.mesh.indices.length % 3).toBe(0)
    let low = Infinity
    for (let v = 0; v < outcome.mesh.positions.length; v += 3) low = Math.min(low, outcome.mesh.positions[v])
    expect(low).toBeCloseTo(-20, 0)
    const other = block()
    const answer = await call(makeContext({ document: other.document }), 'lighten_part', { ids: [other.id], ...BRACKET })
    expect(outcome.result.mass).toEqual(answer.mass)
    expect(outcome.result.stress).toEqual(answer.stress)

    const made = writeLightened(document, outcome.landing, { origin: 'local', label: 'Lighten' })
    const landed = document.bodies().find((body) => body.id === made.id)
    const theirs = other.document.bodies().find((body) => body.id === answer.body.id)
    expect(boundsOf(/** @type {any} */ (landed).geometry)).toEqual(boundsOf(/** @type {any} */ (theirs).geometry))
    expect(document.bodies().find((body) => body.id === id)?.viewHidden).toBe(true)
  })

  it('gives the margin of the new peak: the across-layer strength over it, with its range', async () => {
    const { document, id } = block()
    const outcome = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET })).pending
    const strength = /** @type {any} */ (printedAllowables({ material: 'pla', buildDirection: [1, 0, 0], stressDirection: [1, 0, 0] })).allowableStressMpa
    expect(outcome.margin.value).toBeCloseTo(strength.value / outcome.result.stress.peakMPa, 2)
    expect(outcome.margin.min).toBeLessThan(outcome.margin.value)
    expect(outcome.margin.max).toBeGreaterThan(outcome.margin.value)
    // The Assistant's answer is unchanged by the split: it carries no new field.
    expect(outcome.result.margin).toBeUndefined()
  })

  it('refuses with the tool’s own sentences, at once', () => {
    const { document, id } = block()
    const ours = /** @type {any} */ (optimiseLighten(document, { ...BRACKET, ids: [id], keep: [] }))
    const theirs = /** @type {any} */ (tools.run(makeContext({ document }), 'lighten_part', { ...BRACKET, ids: [id], keep: [] }))
    expect(ours).toEqual(theirs)
    expect(ours.pending).toBeUndefined()
  })

  it('stale() is null until the body changes, then the tool’s sentence', async () => {
    const { document, id } = block()
    const outcome = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET })).pending
    expect(outcome.stale()).toBeNull()
    tools.run(makeContext({ document }), 'set_params', { id, params: [{ name: 'size', value: [50, 10, 10] }] })
    expect(outcome.stale().error).toMatch(/changed while it was being lightened/)
    expect(outcome.stale().error).toContain('Run lighten_part again on the body as it is now.')
  })

  it('stale() by hand names the button to press, not the tool (TODO/ui-212)', async () => {
    const { document, id } = block()
    const outcome = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET }, { byHand: true })).pending
    tools.run(makeContext({ document }), 'set_params', { id, params: [{ name: 'size', value: [50, 10, 10] }] })
    expect(outcome.stale().error).toMatch(/changed while it was being lightened.*Press Lighten to work on the body as it is now\.$/)
    expect(outcome.stale().error).not.toContain('lighten_part')
  })

  it('names the face the part was taken to print on, whichever way was asked (TODO/ui-214)', async () => {
    const { document, id } = block()
    const onItsBack = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET })).pending
    expect(onItsBack.result.assumptions).toContain('Printed with its \u2212X face on the bed: overhangs are judged from there.')
    const asItSits = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET, buildDirection: undefined, target: { volumeFraction: 0.7 } })).pending
    expect(asItSits.result.assumptions).toContain('Printed as it sits, with its \u2212Z face on the bed: overhangs are judged from there.')
  })

  it('names the Undo that takes it back: Undo AI turn for the Assistant, Undo by hand', async () => {
    const { document, id } = block()
    const assistant = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET })).pending
    expect(assistant.result.assumptions.join(' ')).toContain('Undo AI turn removes it whole')
    const byHand = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...BRACKET }, { byHand: true })).pending
    expect(byHand.result.assumptions.join(' ')).toContain('; Undo removes it whole')
    expect(byHand.result.assumptions.join(' ')).not.toContain('AI turn')
  })
})

/**
 * `TODO/FIND-core-153`: the faces it is told to keep stay in the original's planes. Measured on the body
 * that lands, so after decimation, single-precision storage and the import's recentring.
 */
describe('lighten_part — a kept face stays in the original’s plane (TODO/FIND-core-153)', () => {
  const AXIS_OF = /** @type {Record<string, [number, 1 | -1]>} */ ({ minusX: [0, -1], plusX: [0, 1], minusY: [1, -1], plusY: [1, 1], minusZ: [2, -1], plusZ: [2, 1] })
  /** The finding's bar, mm. */
  const EXACT_MM = 1e-3

  /** @param {any[]} records The last is the body. */
  function part(records) {
    const document = createDocument()
    for (const record of records) document.append(record, { origin: 'local' })
    return { document, id: /** @type {string} */ (document.bodies()[0].id), original: /** @type {any} */ (document.bodies()[0].geometry) }
  }
  /** @param {[number, number, number]} size @param {[number, number, number]} [center] */
  const cuboid = (size, center = [0, 0, size[2] / 2]) => ({ id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size, center } })
  /** The docs' L-shaped bracket (`docs/strength-checks.md`): a 40 × 20 × 4 mm arm and a 34 mm back plate. */
  const lBracket = [
    { id: 'arm', op: 'primitive.cuboid', name: 'Arm', params: { size: [40, 20, 4], center: [0, 0, 2] } },
    { id: 'plate', op: 'primitive.cuboid', name: 'Back plate', params: { size: [4, 20, 34], center: [-18, 0, 17] } },
    { id: 'bracket', op: 'boolean.union', name: 'Bracket', target: 'arm', operands: ['plate'], consumes: ['arm', 'plate'] },
  ]
  /** `ai-081`'s recorded turn (`e2e/fixtures/ai/lighten-part.json`), a few iterations of it. */
  const AS_RECORDED = {
    fixed: [{ side: 'plusY' }],
    loads: [{ side: 'minusY', force: { value: 50, unit: 'lb' } }],
    keep: [{ side: 'plusY' }, { side: 'plusZ' }],
    target: { volumeFraction: 0.4 },
    material: 'pla',
    buildDirection: [0, -1, 0],
    cellCount: 3000,
    maxIterations: 4,
  }
  const ON_THE_BRACKET = {
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', force: { value: 20, unit: 'N' } }],
    keep: [{ side: 'minusX' }],
    target: { volumeFraction: 0.4 },
    material: 'pla',
    maxIterations: 15,
  }

  /**
   * The body's faces looking along `sign`·`axis` nearest to a plane: the farthest any corner of them
   * lies from it, and their area.
   *
   * @param {any} geometry @param {number} axis @param {1 | -1} sign @param {number} planeMm
   */
  function faceAt(geometry, axis, sign, planeMm) {
    const closed = /** @type {any} */ (closedShellsOf(geometry))
    expect(closed.ok, closed.reason).toBe(true)
    let offset = Infinity
    let area = 0
    for (const shell of closed.shells) {
      const soup = triangleSoup(shell)
      for (let t = 0; t < soup.count; t += 1) {
        if (sign * soup.normals[3 * t + axis] < 0.99) continue
        const far = Math.max(...[0, 3, 6].map((corner) => Math.abs(soup.positions[9 * t + corner + axis] - planeMm)))
        if (far > 0.7) continue // the next layer of cells, not this face
        offset = Number.isFinite(offset) ? Math.max(offset, far) : far
        area += soup.areas[t]
      }
    }
    return { offset, area }
  }

  /** @param {any} document @param {string} id @param {any} input */
  async function lightened(document, id, input) {
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...input })
    expect(result.error).toBeUndefined()
    return { result, geometry: /** @type {any} */ (document.bodies().find((/** @type {any} */ body) => body.id === result.body.id)).geometry }
  }

  for (const [what, records, input, sides] of /** @type {[string, any[], any, string[]][]} */ ([
    ['ai-081’s 60 × 20 × 30 mm block', [cuboid([60, 20, 30])], AS_RECORDED, ['plusY', 'minusY', 'plusZ']],
    ['a 61.3 × 19.7 × 29.1 mm box, which no cell size fits', [cuboid([61.3, 19.7, 29.1])], AS_RECORDED, ['plusY', 'minusY', 'plusZ']],
    ['the docs’ bracket at the default cells', lBracket, ON_THE_BRACKET, ['minusX', 'plusX']],
    ['the docs’ bracket at the 1,200 cells ui-210’s browser test asks for', lBracket, { ...ON_THE_BRACKET, cellCount: 1200 }, ['minusX', 'plusX']],
    ['a box away from the origin', [cuboid([61.3, 19.7, 29.1], [203.7, -88.1, 41.9])], AS_RECORDED, ['plusY', 'minusY', 'plusZ']],
  ])) {
    it(`${what}: every held, loaded and kept side is within ${EXACT_MM} mm, and the body is closed`, async () => {
      const { document, id, original } = part(records)
      const [low, high] = boundsOf(original)
      const { result, geometry } = await lightened(document, id, input)
      for (const side of sides) {
        const [axis, sign] = AXIS_OF[side]
        const { offset, area } = faceAt(geometry, axis, sign, (sign > 0 ? high : low)[axis])
        expect(offset, `${side}, mm from the original’s plane`).toBeLessThanOrEqual(EXACT_MM)
        expect(area, `${side}, mm² in the plane`).toBeGreaterThan(20)
      }
      expect(/** @type {any} */ (massPropertiesOf(geometry)).ok).toBe(true)
      // The result says so, from its own measurement of the stored mesh.
      expect(result.keptFaces.worstMm).toBeLessThanOrEqual(EXACT_MM)
      expect(result.assumptions.join(' ')).toMatch(/held, loaded and kept face lies in the original’s plane within 0\.001 mm, measured on the stored mesh/)
    }, 180_000) // the bracket at the default cells takes 21.5 s by itself on a busy Mac, and passed the file's 60 s beside the whole suite (TODO/testing-079)
  }

  it('a kept face given as a point, inside the body’s box: the top of the bracket’s arm', async () => {
    const { document, id } = part(lBracket)
    const { result, geometry } = await lightened(document, id, { ...ON_THE_BRACKET, cellCount: 1200, target: { volumeFraction: 0.6 }, keep: [{ side: 'minusX' }, { atMm: [10, 0, 4], normal: [0, 0, 1] }] })
    expect(faceAt(geometry, 2, 1, 4).offset).toBeLessThanOrEqual(EXACT_MM)
    expect(faceAt(geometry, 2, 1, 4).area).toBeGreaterThan(5)
    expect(result.keptFaces.worstMm).toBeLessThanOrEqual(EXACT_MM)
  })

  it('a turned block: the face still square to the axes is exact, and the slanted ones are given their measured distance, not called exact', async () => {
    const { document, id, original } = part([
      cuboid([60, 20, 30]),
      { id: 'turned', op: 'transform.rotate', name: 'Turned', target: 'part', supersedes: 'part', params: { angles: [0, 0, 30], center: [0, 0, 0], rotation: [0, 0, 30] } },
    ])
    const [low] = boundsOf(original)
    const { result, geometry } = await lightened(document, id, {
      ...AS_RECORDED,
      target: { volumeFraction: 0.6 },
      buildDirection: [0, 0, 1],
      fixed: [{ side: 'minusZ' }],
      loads: [{ atMm: [Math.cos(Math.PI / 6) * 30, 15, 25], radiusMm: 6, force: { value: 20, unit: 'N' } }],
      keep: [{ side: 'minusZ' }],
    })
    expect(faceAt(geometry, 2, -1, low[2]).offset).toBeLessThanOrEqual(EXACT_MM)
    const [held, loaded] = ['held face 1', 'loaded face 1'].map((name) => result.keptFaces.faces.find((/** @type {any} */ face) => face.face.startsWith(name)))
    expect(held).toMatchObject({ squareToAxes: true, offsetMm: 0 })
    expect(loaded.squareToAxes).toBe(false)
    expect(loaded.offsetMm).toBeGreaterThan(0.01)
    expect(loaded.offsetMm).toBeLessThan(2 * result.mesh.cellSizeMm)
    expect(result.keptFaces.worstMm).toBe(loaded.offsetMm)
    const assumptions = result.assumptions.join(' ')
    expect(assumptions).toMatch(/not flat and square to the world axes/)
    expect(assumptions).not.toMatch(/Every held, loaded and kept face lies/)
  })

  it('a kept side the cells miss by more than half a cell is refused before the optimisation, in words each reader can act on', async () => {
    // A 1 mm fin, 3 mm tall, between two columns of cell centres: the cells' top is the block's, 3 mm down.
    const { document, id } = part([
      cuboid([60, 20, 30]),
      { id: 'fin', op: 'primitive.cuboid', name: 'Fin', params: { size: [1, 20, 4], center: [0, 0, 31] } },
      { id: 'finned', op: 'boolean.union', name: 'Finned', target: 'part', operands: ['fin'], consumes: ['part', 'fin'] },
    ])
    const entries = document.entries.length
    const result = await call(makeContext({ document }), 'lighten_part', { ids: [id], ...AS_RECORDED })
    expect(result.error).toMatch(/kept face 2, the top \(\+z\) side, cannot be kept where it is: the cells put it [23]\.\d+ mm from there, more than half a cell/i)
    expect(result.error).toMatch(/cellCount/)
    expect(document.entries.length).toBe(entries)
    expect(worker.sent.some((message) => message.optimise !== undefined)).toBe(false)
    const byHand = await /** @type {any} */ (optimiseLighten(document, { ids: [id], ...AS_RECORDED }, { byHand: true })).pending
    expect(byHand.error).toMatch(/more than half a cell/)
    expect(byHand.error).not.toMatch(/cellCount|atMm/)
  })
})
