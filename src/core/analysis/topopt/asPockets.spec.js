// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { createDocument } from '../../document.js'
import { triangleSoup } from '../../kernel/meshQuery.js'
import { packGeometry, unpackGeometry } from '../../kernel/transport.js'
import * as gridModule from '../mesh/grid.js'
import { regionNodes } from '../mesh/regions.js'
import { voxelize } from '../mesh/voxelize.js'
import { closedShellsOf, massPropertiesOf } from '../massProperties.js'
import { lightenAsPockets } from './asPockets.js'
import { extractSurface } from './extract.js'
import { pocketRecords } from './pockets.js'
import { MAX_OVER_MESH, POCKET_REFUSAL_CODES, stressCorrection, withinGate } from './pocketsGate.js'

/**
 * `TODO/FIND-ai-086`: a lightening as features, or the reason it is not. The optimiser, the fit and both stress
 * solves are real, on coarser cells and fewer steps than the tool asks for; the figures the tool gives are measured
 * in `docs/decisions/3d-print-analysis.md`.
 */
vi.setConfig({ testTimeout: 120_000 })

/** Coarse and short: what is tested is what is done with the answer. */
const QUICK = { designCellMm: 1.25, iterations: 40, checkCells: 6000 }

/** @param {[number, number, number]} size @param {any[]} [more] */
function bodyOf(size, more = []) {
  const document = createDocument()
  document.appendAll([{ id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size, center: [0, 0, size[2] / 2] } }, ...more], { origin: 'local' })
  const [body] = document.bodies()
  return { document, geometry: body.geometry, operand: { id: body.id, terminal: body.recordId, name: body.name, ref: body.recordId } }
}

/** A box as the stored mesh is: indexed, wound outwards. @param {[number, number, number]} low @param {[number, number, number]} high */
function boxMesh(low, high) {
  const positions = new Float32Array(24)
  for (let v = 0; v < 8; v++) for (let a = 0; a < 3; a++) positions[3 * v + a] = (v >> a) & 1 ? high[a] : low[a]
  const quads = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]
  return { positions, indices: Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) }
}

const SIZE = /** @type {[number, number, number]} */ ([50, 10, 20])
/** What the mesh side is in most of these: a plain bar at the same mass, half as deep, so four times the bending stress. */
const THIN_BAR = boxMesh([-25, -5, 0], [25, 5, 10])

/** @param {any} geometry @param {any} [change] */
const problemOf = (geometry, change = {}) => ({
  original: packGeometry(geometry, { planes: true }),
  mesh: THIN_BAR,
  targetVolumeMm3: 5000,
  volumeFraction: 0.5,
  fixed: [{ side: 'minusX' }],
  loads: [{ side: 'plusX', forceN: [0, 0, -50] }],
  keep: [{ side: 'minusX' }],
  keptFaces: [{ axis: 0, sign: -1, atMm: -25 }],
  material: { id: 'pla' },
  buildDirection: [0, 1, 0],
  maxOverhangDeg: 45,
  ...change,
})

describe('withinGate', () => {
  it('takes a peak up to 10 % over the mesh’s, and nothing over it', () => {
    expect(MAX_OVER_MESH).toBe(0.1)
    expect(withinGate(10.99, 10)).toBe(true)
    expect(withinGate(11, 10)).toBe(true)
    expect(withinGate(11.01, 10)).toBe(false)
    expect(withinGate(3, 10)).toBe(true)
  })
  it('takes nothing it cannot compare: a missing, zero or unreal figure is not a pass', () => {
    for (const [ours, mesh] of [[0, 10], [10, 0], [NaN, 10], [10, NaN], [Infinity, 10], [10, Infinity]]) expect(withinGate(ours, mesh)).toBe(false)
  })
})

describe('stressCorrection', () => {
  it('counts a wrong volume against the pockets, never for them', () => {
    // Cells that hold 4 % more than the part: its walls are thinner than they were solved.
    expect(stressCorrection(0.04, 'pockets')).toBeCloseTo(1.0816, 9)
    expect(stressCorrection(-0.04, 'pockets')).toBe(1)
    expect(stressCorrection(-0.04, 'mesh')).toBeCloseTo(0.9216, 9)
    expect(stressCorrection(0.04, 'mesh')).toBe(1)
  })
})

describe('lightenAsPockets', () => {
  const { document, geometry, operand } = bodyOf(SIZE)
  /** @type {any} */
  let made
  /** @type {any[]} */
  const heard = []
  beforeAll(async () => {
    made = await lightenAsPockets(problemOf(geometry), { ...QUICK, onProgress: (fraction, detail) => heard.push([fraction, detail.phase]) })
  }, 120_000)

  it('gives a cut whose records evaluate to the body it measured, at the mass asked for', () => {
    expect(made.ok, made.reason).toBe(true)
    expect(made.axis).toBe('y')
    expect(made.pockets).toBe(made.cut.pockets.filter((/** @type {any} */ pocket) => pocket.role === 'solid').length)
    expect(made.pockets).toBeGreaterThan(0)
    document.appendAll(pocketRecords(document, operand, made.cut), { origin: 'local' })
    const landed = /** @type {any} */ (massPropertiesOf(document.bodies()[0].geometry))
    expect(landed.volumeMm3).toBeCloseTo(made.volumeMm3, 6)
    expect(Math.abs(made.volumeMm3 / 5000 - 1)).toBeLessThanOrEqual(0.002)
  })

  it('takes its stress from that body cut afresh, not from the layout nor the mesh', async () => {
    // The same lattice by hand, and the shipped solver.
    const { solveStatic } = await import('../fem/solveStatic.js')
    const cut = /** @type {any} */ (voxelize(unpackGeometry(made.geometry), { cellSizeMm: made.lattice.cellSizeMm }))
    expect(cut.grid.elementCount).toBe(made.lattice.cells)
    const nodes = (/** @type {any} */ region) => regionNodes(gridModule, cut.grid, region)
    const solved = /** @type {any} */ (
      await solveStatic({ grid: cut.grid, material: { id: 'pla' }, supports: [{ nodes: nodes({ side: 'minusX' }) }], loads: [{ nodes: nodes({ side: 'plusX' }), forceN: [0, 0, -50] }], buildDirection: [0, 1, 0] })
    )
    const error = (cut.grid.elementCount * cut.grid.cellSizeMm ** 3) / made.volumeMm3 - 1
    expect(made.stress.volumeError).toBeCloseTo(error, 9)
    expect(made.stress.peakMpa).toBeCloseTo(solved.result.peak.vonMises.valueMpa * stressCorrection(error, 'pockets'), 4)
    expect(made.stress.movesMm).toBeCloseTo(solved.result.peak.displacement.valueMm * stressCorrection(error, 'pockets') ** 1.5, 6)
    expect(made.meshStress.clearMpa).not.toBeCloseTo(made.stress.clearMpa, 2)
  })

  it('passes only within the gate, 5 mm clear of the held and loaded faces', () => {
    expect(withinGate(made.stress.clearMpa, made.meshStress.clearMpa)).toBe(true)
    expect(made.stress.clearMpa).toBeLessThanOrEqual(made.stress.peakMpa)
    expect(Math.abs(made.stress.clearAtMm[0])).toBeLessThanOrEqual(20)
  })

  it('says what it is doing, never going back, the mesh first', () => {
    const phases = [...new Set(heard.map(([, phase]) => phase))]
    // The mesh again at the end: these pockets are judged on other cells than the ones that weigh the mesh truest.
    expect(phases).toEqual(['mesh', 'layout', 'fit', 'check', 'meshCheck'])
    for (let i = 1; i < heard.length; i++) expect(heard[i][0]).toBeGreaterThanOrEqual(heard[i - 1][0])
  })

  it('a different fit is a different figure', async () => {
    const heavier = /** @type {any} */ (await lightenAsPockets(problemOf(geometry, { mesh: boxMesh([-25, -5, 0], [25, 5, 14]), targetVolumeMm3: 7000, volumeFraction: 0.7 }), QUICK))
    expect(heavier.ok, heavier.reason).toBe(true)
    expect(heavier.stress.peakMpa).toBeLessThan(made.stress.peakMpa)
  })

  it('tries every axis that can be cut, judges the lowest peak, and refuses it over the gate', async () => {
    // Pulled along its length a plain bar is the best there is, so pockets of any kind hold worse.
    const pulled = /** @type {any} */ (
      await lightenAsPockets(
        problemOf(bodyOf([50, 14, 20]).geometry, { mesh: boxMesh([-25, -7, 0], [25, 7, 12]), targetVolumeMm3: 8400, volumeFraction: 0.6, loads: [{ side: 'plusX', forceN: [500, 0, 0] }] }),
        { ...QUICK, iterations: 60, checkCells: 30_000 },
      )
    )
    const byAxis = Object.fromEntries(pulled.tried.map((/** @type {any} */ entry) => [entry.axis, entry]))
    expect(byAxis.x.code).toBe('kept')
    const lowest = Math.min(byAxis.y.clearMpa, byAxis.z.clearMpa)
    expect(byAxis.y.clearMpa).not.toBe(byAxis.z.clearMpa)
    expect(pulled).toMatchObject({ ok: false, code: 'stress' })
    expect(pulled.reason).toContain(`${lowest.toPrecision(3)} MPa`)
    expect(pulled.overPercent).toBeGreaterThan(10)
    expect(pulled.cut).toBeUndefined()
  })
})

describe('lightenAsPockets — refusals, each with a code and nothing to land', () => {
  const { geometry } = bodyOf(SIZE)
  /** @param {any} result @param {string} code */
  const isRefused = (result, code) => {
    expect(result).toMatchObject({ ok: false, code })
    expect(POCKET_REFUSAL_CODES).toContain(code)
    expect(result.reason).toMatch(/\.$/)
    expect(result.cut).toBeUndefined()
  }

  it('shape: a plate standing on a wider foot is no straight extrusion, and with the foot kept too it can be cut along one axis only', async () => {
    const bracket = bodyOf([40, 20, 4], [
      { id: 'plate', op: 'primitive.cuboid', name: 'Plate', params: { size: [4, 12, 34], center: [-18, 0, 17] } },
      { id: 'bracket', op: 'boolean.union', name: 'Bracket', target: 'part', operands: ['plate'], consumes: ['part', 'plate'] },
    ])
    isRefused(await lightenAsPockets(problemOf(bracket.geometry, { keep: [{ side: 'minusX' }, { side: 'minusZ' }], keptFaces: [] }), QUICK), 'shape')
  })
  it('kept: a kept face across both sides', async () => {
    isRefused(await lightenAsPockets(problemOf(geometry, { keep: [{ side: 'minusX' }, { side: 'plusY' }] }), QUICK), 'kept')
  })
  it('span: a load on one corner twists it', async () => {
    isRefused(await lightenAsPockets(problemOf(geometry, { loads: [{ atMm: [25, -4, 18], radiusMm: 3, forceN: [0, 0, -50] }] }), QUICK), 'span')
  })
  it('layout: the kept faces already weigh as much as the target', async () => {
    isRefused(await lightenAsPockets(problemOf(geometry, { keep: [{ side: 'minusX' }, { side: 'plusX' }, { side: 'minusZ' }, { side: 'plusZ' }], volumeFraction: 0.15 }), QUICK), 'layout')
  })
  it('a fit that fails keeps the fit’s own code', async () => {
    isRefused(await lightenAsPockets(problemOf(geometry, { targetVolumeMm3: 60 }), QUICK), 'volume')
  })
  it('clear: a part too small to measure 5 mm from its ends', async () => {
    const small = bodyOf([10, 10, 10])
    isRefused(await lightenAsPockets(problemOf(small.geometry, { mesh: boxMesh([-5, -5, 0], [5, 5, 6]), targetVolumeMm3: 600, volumeFraction: 0.6, keptFaces: [] }), { ...QUICK, designCellMm: 0.5, checkCells: 4800 }), 'clear')
  })
  it('mesh: a mesh that cannot be checked is nothing to compare with, so the pockets do not pass', async () => {
    isRefused(await lightenAsPockets(problemOf(geometry, { mesh: boxMesh([0, -5, 0], [25, 5, 10]) }), QUICK), 'mesh')
  })
  it('time: out of time before a part was checked, it stops and says so', async () => {
    isRefused(await lightenAsPockets(problemOf(geometry), { ...QUICK, budgetMs: 1 }), 'time')
  })
  it('cancelled: at once, and between stages', async () => {
    const before = new AbortController()
    before.abort()
    expect(await lightenAsPockets(problemOf(geometry), { ...QUICK, signal: before.signal })).toMatchObject({ ok: false, code: 'cancelled', cancelled: true })
    for (const phase of ['mesh', 'layout', 'check']) {
      const during = new AbortController()
      const result = await lightenAsPockets(problemOf(geometry), { ...QUICK, signal: during.signal, onProgress: (_, detail) => detail.phase === phase && during.abort() })
      expect(result, phase).toMatchObject({ ok: false, code: 'cancelled', cancelled: true })
    }
  })
})

describe('lightenAsPockets — the mesh’s own figures, before the pockets (TODO/FIND-core-175)', () => {
  const { geometry } = bodyOf(SIZE)
  /** What was said of the mesh, and what was being done when. @param {any} change @param {any} [options] */
  const run = async (change, options = {}) => {
    /** @type {any[]} */
    const said = []
    /** @type {string[]} */
    const phases = []
    const answer = /** @type {any} */ (
      await lightenAsPockets(problemOf(geometry, change), {
        ...QUICK,
        ...options,
        onProgress: (_, detail) => {
          phases.push(detail.phase)
          if (detail.mesh !== undefined) said.push(detail.mesh)
        },
      })
    )
    return { answer, said, phases }
  }

  it('gives them once, before any layout, at the load asked for', async () => {
    const { answer, said, phases } = await run({})
    expect(answer.ok, answer.reason).toBe(true)
    expect(said).toHaveLength(1)
    expect(phases.slice(0, phases.indexOf('layout')).every((phase) => phase === 'mesh')).toBe(true)
    const { stress, lattice } = said[0]
    expect(lattice.cells).toBeGreaterThan(4000)
    // A 50 × 10 × 10 mm bar's root: 50 N × 50 mm on a 10 × 10 mm section is 15 MPa.
    expect(stress.peakMpa).toBeGreaterThan(12)
    expect(stress.peakMpa).toBeLessThan(18)
    expect(stress.where).toMatch(/held/)
    expect(Math.abs(stress.volumeError)).toBeLessThanOrEqual(Math.abs(answer.meshStress.volumeError))
    const twice = (await run({ loads: [{ side: 'plusX', forceN: [0, 0, -100] }], keep: [{ side: 'minusX' }, { side: 'plusY' }] })).said[0].stress
    expect(twice.peakMpa / stress.peakMpa).toBeCloseTo(2, 9)
    expect(twice.movesMm / stress.movesMm).toBeCloseTo(2, 9)
  })
  it('gives them for a part with no axis to try', async () => {
    const { answer, said } = await run({ keep: [{ side: 'minusX' }, { side: 'plusY' }] })
    expect(answer).toMatchObject({ ok: false, code: 'kept' })
    expect(said).toHaveLength(1)
    expect(said[0].stress.peakMpa).toBeGreaterThan(12)
  })
  it('gives a peak for a part too small to compare 5 mm from its ends', async () => {
    const { said } = await run({ original: packGeometry(bodyOf([10, 10, 10]).geometry, { planes: true }), mesh: boxMesh([-5, -5, 0], [5, 5, 6]), targetVolumeMm3: 600, volumeFraction: 0.6, keptFaces: [] }, { designCellMm: 0.5, checkCells: 4800 })
    expect(said).toHaveLength(1)
    expect(said[0].stress.peakMpa).toBeGreaterThan(0)
    expect(said[0].stress.clearMpa).toBeUndefined()
  })
  it('says there are none when the mesh cannot be checked, and says nothing when stopped or out of time', async () => {
    expect((await run({ mesh: boxMesh([0, -5, 0], [25, 5, 10]) })).said).toEqual([null])
    expect(await run({}, { budgetMs: 1 })).toMatchObject({ answer: { ok: false, code: 'time' }, said: [] })
  })
})

describe('lightenAsPockets — the load’s line on a mesh with some edges bevelled (TODO/FIND-core-185)', () => {
  // A plain bar on 2 mm cells, as the optimiser's surface is drawn: two of the four edges round its loaded face are
  // bevelled and two are square, so what is left of the face has its middle 0.5 mm off the bar's, both ways.
  const LENGTH = 50
  const FORCE = 500
  const dims = /** @type {[number, number, number]} */ ([25, 5, 5])
  const surface = /** @type {any} */ (extractSurface({ field: new Float64Array(25 * 5 * 5).fill(1), dims, originMm: [-25, -5, 0], cellSizeMm: 2 }))
  const bar = { positions: Float32Array.from(surface.positions), indices: surface.indices }

  /** @param {[number, number, number]} forceN @param {number} checkCells @returns {Promise<any>} The mesh's figures. */
  async function figuresOf(forceN, checkCells) {
    /** @type {any} */
    let mesh
    const stop = new AbortController()
    await lightenAsPockets(problemOf(bodyOf([LENGTH, 10, 10]).geometry, { mesh: bar, targetVolumeMm3: surface.volumeMm3, loads: [{ side: 'plusX', forceN }] }), {
      ...QUICK,
      checkCells,
      signal: stop.signal,
      onProgress: (_, detail) => {
        if (detail.mesh === undefined) return
        mesh = detail.mesh
        stop.abort()
      },
    })
    return mesh
  }

  it('the premise: the surface’s loaded face is off the bar’s middle', () => {
    const at = [1, 2].map((axis) => {
      const on = Array.from({ length: bar.positions.length / 3 }, (_, v) => v).filter((v) => Math.abs(bar.positions[3 * v] - 25) < 1e-6).map((v) => bar.positions[3 * v + axis])
      return (Math.min(...on) + Math.max(...on)) / 2
    })
    expect(at[0]).toBeCloseTo(0.5, 6)
    expect(at[1]).toBeCloseTo(5.5, 6)
  })

  it('a straight pull stretches it by F·L / (E·A), and does not bend it, whatever the cells', async () => {
    const byHand = (FORCE * LENGTH) / (3250 * 100)
    const coarse = await figuresOf([FORCE, 0, 0], 625)
    const fine = await figuresOf([FORCE, 0, 0], 40_000)
    expect(coarse.lattice.cellSizeMm).toBeCloseTo(2, 6)
    expect(fine.lattice.cellSizeMm).toBeCloseTo(0.5, 6)
    expect(coarse.stress.movesMm / byHand).toBeCloseTo(1, 1)
    // Bent by the 0.5 mm it was 2.4 times as much.
    expect(fine.stress.movesMm / byHand).toBeGreaterThan(0.95)
    expect(fine.stress.movesMm / byHand).toBeLessThan(1.25)
  })
})

describe('lightenAsPockets — a layout that cannot be done in time (TODO/perf-013)', () => {
  const { geometry } = bodyOf(SIZE)
  afterEach(() => vi.restoreAllMocks())

  /** The clock moves a second a step of the layout, and not otherwise. @param {number} budgetMs @param {(step: number) => number} [secondsOf] */
  const run = async (budgetMs, secondsOf = () => 1) => {
    let clock = 0
    let steps = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const result = /** @type {any} */ (
      await lightenAsPockets(problemOf(geometry), {
        ...QUICK,
        budgetMs,
        onProgress: (_, detail) => {
          if (detail.phase === 'layout') clock += 1000 * secondsOf(steps++)
        },
      })
    )
    return { result, steps }
  }

  it('stops early when even its fewest steps would not fit, with the time reason', async () => {
    // 40 steps, of which it cannot do with fewer than 37: 37 s at a second each.
    const { result, steps } = await run(20_000)
    expect(result).toMatchObject({ ok: false, code: 'time', reason: 'The time ran out before a pocketed part was checked.' })
    expect(result.tried.find((/** @type {any} */ entry) => entry.axis === 'y')).toMatchObject({ code: 'time', reason: expect.stringMatching(/would not have been worked out in the time left/) })
    expect(steps).toBeLessThanOrEqual(12)
  })
  it('goes on when it might, and lands', async () => {
    const { result } = await run(46_000)
    expect(result.ok, result.reason).toBe(true)
  })
  it('a slow start is not held against it', async () => {
    // The first steps are slow (code still being compiled); at the pace of the first eight it would not fit.
    const { result } = await run(75_000, (step) => (step < 4 ? 8 : 1))
    expect(result.ok, result.reason).toBe(true)
  })
})

describe('lightenAsPockets: the size of the load (TODO/FIND-core-167)', () => {
  const { geometry } = bodyOf([60, 20, 30])
  /** @param {number} newtons @param {any} [change] */
  const at = async (newtons, change = {}) =>
    /** @type {any} */ (
      await lightenAsPockets(
        problemOf(geometry, {
          mesh: boxMesh([-30, -10, 0], [30, 10, 12]),
          targetVolumeMm3: 14_400,
          volumeFraction: 0.4,
          loads: [{ side: 'plusX', forceN: [0, 0, -newtons] }],
          keptFaces: [{ axis: 0, sign: -1, atMm: -30 }],
          buildDirection: [0, 0, 1],
          ...change,
        }),
        { ...QUICK, designCellMm: 1.5 },
      )
    )

  it('cuts the same pockets at 1, 100 and 222 N, with the stress and the movement in ratio', async () => {
    const one = await at(1)
    expect(one.ok, one.reason).toBe(true)
    for (const newtons of [100, 222]) {
      const more = await at(newtons)
      expect(more.ok, more.reason).toBe(true)
      expect(more.cut, `${newtons} N`).toEqual(one.cut)
      for (const which of ['stress', 'meshStress']) {
        for (const figure of ['peakMpa', 'clearMpa', 'movesMm']) expect(more[which][figure] / newtons / one[which][figure], `${which}.${figure}`).toBeCloseTo(1, 9)
        expect(more[which].clearAtMm).toEqual(one[which].clearAtMm)
      }
      expect(more.tried.find((/** @type {any} */ entry) => entry.axis === 'y').clearMpa).toBe(more.stress.clearMpa)
    }
  })

  it('refuses the same way at any load, and says the stress at the load asked for', async () => {
    // Pulled along its length a plain bar is the best there is.
    /** @param {number} newtons */
    const refusedAt = (newtons) => at(newtons, { loads: [{ side: 'plusX', forceN: [newtons, 0, 0] }] })
    const one = await refusedAt(1)
    expect(one).toMatchObject({ ok: false, code: 'stress' })
    const more = await refusedAt(300)
    expect(more).toMatchObject({ ok: false, code: 'stress', overPercent: one.overPercent })
    expect(more.tried.map((/** @type {any} */ entry) => [entry.axis, entry.code])).toEqual(one.tried.map((/** @type {any} */ entry) => [entry.axis, entry.code]))
    const { clearMpa } = more.tried.find((/** @type {any} */ entry) => entry.clearMpa !== undefined)
    expect(more.reason).toContain(`${clearMpa.toPrecision(3)} MPa`)
    expect(clearMpa / 300).toBeCloseTo(one.tried.find((/** @type {any} */ entry) => entry.clearMpa !== undefined).clearMpa, 9)
  })
})

describe('lightenAsPockets: cuts along two axes (TODO/FIND-core-156)', () => {
  const cuboid = (/** @type {string} */ id, /** @type {number[]} */ size, /** @type {number[]} */ center) => ({ id, op: 'primitive.cuboid', name: id, params: { size, center } })
  /** @param {any[]} parts The first is the target. */
  const joined = (...parts) => {
    const document = createDocument()
    const [target, ...operands] = parts.map(({ id }) => id)
    document.appendAll([...parts, { id: 'joined', op: 'boolean.union', name: 'Elbow', target, operands, consumes: [target, ...operands] }], { origin: 'local' })
    const [body] = document.bodies()
    return { document, geometry: body.geometry, operand: { id: body.id, terminal: body.recordId, name: body.name, ref: body.recordId } }
  }
  /** A body as the stored mesh is. @param {any} geometry */
  const meshOf = (geometry) => {
    const { positions, count } = triangleSoup(/** @type {any} */ (closedShellsOf(geometry)).shells[0])
    return { positions: Float32Array.from(positions.subarray(0, 9 * count)), indices: Uint32Array.from({ length: 3 * count }, (_, i) => i) }
  }
  /** A 40 × 16 × 4 mm arm on a wider 4 × 20 × 24 mm plate: no extrusion along any axis. 4,160 mm³. */
  const elbow = () => joined(cuboid('arm', [40, 16, 4], [0, 0, 2]), cuboid('plate', [4, 20, 24], [-18, 0, 12]))
  /** The same at half the thickness, so half the mass and four times the bending stress. */
  const thinElbow = joined(cuboid('arm', [40, 16, 2], [0, 0, 3]), cuboid('plate', [2, 20, 20], [-19, 0, 14]))
  const change = { mesh: meshOf(thinElbow.geometry), targetVolumeMm3: 2080, volumeFraction: 0.5, loads: [{ side: 'plusX', forceN: [0, 0, -20] }], keptFaces: [{ axis: 0, sign: -1, atMm: -20 }], buildDirection: [0, 0, 1] }

  /** @type {any} */
  let made
  /** @type {any[]} */
  const heard = []
  const { document, geometry, operand } = elbow()
  beforeAll(async () => {
    made = await lightenAsPockets(problemOf(geometry, change), { ...QUICK, onProgress: (fraction, detail) => heard.push([fraction, detail]) })
  }, 120_000)

  it('a body that is an extrusion along no axis gets pockets along two, which land as the body that was checked', () => {
    expect(made.ok, made.reason).toBe(true)
    expect(made).toMatchObject({ axis: 'y', then: 'z' })
    expect(made.cut).toMatchObject({ axis: 'y', then: { axis: 'z' } })
    const both = [...made.cut.pockets, ...made.cut.then.pockets]
    expect(made.pockets).toBe(both.filter((pocket) => pocket.role === 'solid').length)
    expect(made.points).toBe(both.reduce((sum, pocket) => sum + pocket.pointsMm.length, 0))
    expect(withinGate(made.stress.clearMpa, made.meshStress.clearMpa)).toBe(true)

    document.appendAll(pocketRecords(document, operand, made.cut), { origin: 'local' })
    expect(document.bodies()).toHaveLength(1)
    const landed = /** @type {any} */ (massPropertiesOf(document.bodies()[0].geometry))
    expect(landed.ok, landed.reason).toBe(true)
    expect(landed.volumeMm3).toBeCloseTo(made.volumeMm3, 6)
    expect(Math.abs(made.volumeMm3 / 2080 - 1)).toBeLessThanOrEqual(0.002)
  })

  it('says why no one axis would do, then what the two gave', () => {
    expect(made.tried.map((/** @type {any} */ entry) => [entry.axis, entry.then, entry.code])).toEqual([['x', undefined, 'shape'], ['y', undefined, 'shape'], ['z', undefined, 'shape'], ['y', 'z', undefined]])
    expect(made.tried[3].clearMpa).toBe(made.stress.clearMpa)
  })

  it('solves the mesh once when the pockets are judged on the cells it was checked on', () => {
    const said = heard.map(([, detail]) => detail.mesh).filter((mesh) => mesh !== undefined)
    expect(said).toHaveLength(1)
    // The peak clear of the held and loaded faces comes with it, from that solve (`TODO/core-186`).
    expect(said[0].stress).toEqual(made.meshStress)
    expect(said[0].stress.clearMpa).toBeGreaterThan(0)
    expect(said[0].lattice.cellSizeMm).toBe(made.lattice.cellSizeMm)
  })

  it('names both axes while it works, never going back', () => {
    expect([...new Set(heard.map(([, { phase, axis, then }]) => `${phase} ${axis} ${then}`))]).toEqual(['mesh undefined undefined', 'layout y z', 'fit y z', 'check y z'])
    for (let i = 1; i < heard.length; i++) expect(heard[i][0]).toBeGreaterThanOrEqual(heard[i - 1][0])
  })

  it('never tries two where one will do, nor on a plain block that one cannot help', async () => {
    // The bar the first tests pass on, with a low rib across it: still an extrusion along y, no longer along z.
    const ribbed = joined(cuboid('bar', SIZE, [0, 0, 10]), cuboid('rib', [4, 10, 1], [0, 0, 20.5]))
    /** @type {any[]} */
    const said = []
    const one = /** @type {any} */ (await lightenAsPockets(problemOf(ribbed.geometry), { ...QUICK, onProgress: (_, detail) => said.push(detail.then) }))
    expect(one).toMatchObject({ ok: true, axis: 'y' })
    expect(one.tried.some((/** @type {any} */ entry) => entry.axis === 'z' && entry.code === 'shape')).toBe(true)
    expect(one.then).toBeUndefined()
    expect(one.tried.every((/** @type {any} */ entry) => entry.then === undefined)).toBe(true)
    expect(said.every((then) => then === undefined)).toBe(true)

    const block = await lightenAsPockets(problemOf(bodyOf(SIZE).geometry, { targetVolumeMm3: 60 }), QUICK)
    expect(block).toMatchObject({ ok: false, code: 'volume' })
    expect(block.tried?.every((entry) => entry.then === undefined)).toBe(true)
  })

  it('over the gate, it is refused with how far over', async () => {
    // The whole part stands in for the mesh: nothing lighter holds as well.
    const whole = elbow().geometry
    const outcome = /** @type {any} */ (await lightenAsPockets(problemOf(whole, { ...change, mesh: meshOf(whole), targetVolumeMm3: 4160 * 0.45, volumeFraction: 0.45 }), QUICK))
    // Its cells are far off the mass asked for, so it is not a comparison at all.
    expect(outcome).toMatchObject({ ok: false, code: 'mesh' })
    const ribs = joined(cuboid('arm', [40, 8, 4], [0, 0, 2]), cuboid('plate', [2, 20, 20], [-19, 0, 14]))
    const strong = /** @type {any} */ (await lightenAsPockets(problemOf(whole, { ...change, mesh: meshOf(ribs.geometry), loads: [{ side: 'plusX', forceN: [500, 0, 0] }] }), QUICK))
    expect(strong.ok || strong.code).toBe('stress')
    expect(strong.overPercent).toBeGreaterThan(10)
    expect(strong.cut).toBeUndefined()
  })

  it('Stop ends it in the layout, and its pace gives it up early', async () => {
    const stop = new AbortController()
    const stopped = await lightenAsPockets(problemOf(geometry, change), { ...QUICK, signal: stop.signal, onProgress: (_, detail) => detail.phase === 'layout' && detail.then === 'z' && stop.abort() })
    expect(stopped).toMatchObject({ ok: false, code: 'cancelled', cancelled: true })

    let clock = 0
    let steps = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    try {
      const late = await lightenAsPockets(problemOf(geometry, change), {
        ...QUICK,
        budgetMs: 20_000,
        onProgress: (_, detail) => {
          if (detail.phase !== 'layout') return
          clock += 1000
          steps += 1
        },
      })
      expect(late).toMatchObject({ ok: false, code: 'time' })
      expect(late.tried?.at(-1)).toMatchObject({ axis: 'y', then: 'z', code: 'time', reason: expect.stringMatching(/would not have been worked out in the time left/) })
      expect(steps).toBeLessThanOrEqual(12)
    } finally {
      vi.restoreAllMocks()
    }
  })
})
