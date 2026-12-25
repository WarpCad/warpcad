// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { createDocument } from '../../document.js'
import { packGeometry, unpackGeometry } from '../../kernel/transport.js'
import * as gridModule from '../mesh/grid.js'
import { regionNodes } from '../mesh/regions.js'
import { voxelize } from '../mesh/voxelize.js'
import { massPropertiesOf } from '../massProperties.js'
import { lightenAsPockets } from './asPockets.js'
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

  it('says what it is doing, never going back', () => {
    const phases = [...new Set(heard.map(([, phase]) => phase))]
    expect(phases).toEqual(['layout', 'fit', 'check', 'meshCheck'])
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

  it('shape: a plate standing on a wider foot is no straight extrusion along any axis', async () => {
    const bracket = bodyOf([40, 20, 4], [
      { id: 'plate', op: 'primitive.cuboid', name: 'Plate', params: { size: [4, 12, 34], center: [-18, 0, 17] } },
      { id: 'bracket', op: 'boolean.union', name: 'Bracket', target: 'part', operands: ['plate'], consumes: ['part', 'plate'] },
    ])
    isRefused(await lightenAsPockets(problemOf(bracket.geometry, { keptFaces: [] }), QUICK), 'shape')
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
    for (const phase of ['layout', 'check', 'meshCheck']) {
      const during = new AbortController()
      const result = await lightenAsPockets(problemOf(geometry), { ...QUICK, signal: during.signal, onProgress: (_, detail) => detail.phase === phase && during.abort() })
      expect(result, phase).toMatchObject({ ok: false, code: 'cancelled', cancelled: true })
    }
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
