// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'

import { assembleOperator, distributeForce } from '../fem/assemble.js'
import { createScaledFactor } from '../fem/factorStiffness.js'
import { hex8Stiffness } from '../fem/hex8.js'
import { createVoxelGrid } from '../mesh/grid.js'
import { axesToCut, columnsOf, createProductField, twoCutCellMm, wallMmOf } from './columns.js'
import { createStressNorm } from './cuts.js'
import { createObjective } from './objective.js'
import { optimiseTopology, topologyTransferables } from './simp.js'

vi.setConfig({ testTimeout: 120_000 })

/** @typedef {[number, number, number]} Vec3 */
const UNIT = { modulusMpa: 1, poissonRatio: 0.3 }

/**
 * Cells of 1 mm and their lattice nodes by position.
 *
 * @param {Vec3} dims
 * @param {(i: number, j: number, k: number) => boolean} solid
 */
function bodyOf(dims, solid) {
  const [nx, ny, nz] = dims
  const occupancy = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (solid(i, j, k)) occupancy[i + nx * (j + ny * k)] = 1
  const grid = createVoxelGrid({ originMm: [2, -3, 5], cellSizeMm: 1, dims, occupancy })
  /** @param {(i: number, j: number, k: number) => boolean} keep */
  const nodes = (keep) => {
    const found = []
    for (let n = 0; n < grid.nodeCount; n++) {
      const point = grid.latticeOfNode[n]
      if (keep(point % (nx + 1), Math.floor(point / (nx + 1)) % (ny + 1), Math.floor(point / ((nx + 1) * (ny + 1))))) found.push(n)
    }
    return Int32Array.from(found)
  }
  const at = (/** @type {number} */ e) => {
    const cell = grid.elementCell[e]
    return /** @type {Vec3} */ ([cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / (nx * ny))])
  }
  return { grid, nodes, at }
}

/**
 * An L: a plate standing at x = 0 and an arm `thick` cells thick at its foot. The arm is narrower than the plate and
 * to one side, so it is an extrusion along no axis.
 */
const bracket = (thick = 3) => bodyOf([16, 10, 12], (i, j, k) => i < 3 || (k < thick && j >= 2 && j < 9))

/** Held on the whole of x = 0, loaded on the arm's end. @param {ReturnType<typeof bodyOf>} body @param {Vec3} [forceN] */
function problemOf(body, forceN = [0, 0, -1]) {
  const { grid, nodes, at } = body
  return {
    grid,
    kept: Uint8Array.from({ length: grid.elementCount }, (_, e) => (at(e)[0] === 0 ? 1 : 0)),
    supports: [{ nodes: nodes((i) => i === 0) }],
    loads: [{ nodes: nodes((i) => i === 16), forceN }],
    material: { id: 'pla' },
    volumeFraction: 0.5,
    buildDirection: /** @type {Vec3} */ ([0, 0, 1]),
  }
}

describe('columnsOf', () => {
  const body = bracket()
  const passive = Uint8Array.from({ length: body.grid.elementCount }, (_, e) => (body.at(e)[0] === 0 ? 1 : 0))

  it('gives every cell its column, seen along the axis', () => {
    const { plane, column } = columnsOf(body.grid, 'y', passive)
    expect(plane.dims).toEqual([16, 1, 12])
    for (let e = 0; e < column.length; e++) {
      const [i, , k] = body.at(e)
      expect(plane.elementCell[column[e]]).toBe(i + 16 * k)
    }
  })
  it('keeps whole any column that runs through a kept cell, so no cut can reach a kept face', () => {
    expect(columnsOf(body.grid, 'x', passive).passive.every((flag) => flag === 1)).toBe(true)
    const alongZ = columnsOf(body.grid, 'z', passive)
    for (let c = 0; c < alongZ.passive.length; c++) expect(alongZ.passive[c]).toBe(alongZ.plane.elementCell[c] % 16 === 0 ? 1 : 0)
  })
})

describe('axesToCut', () => {
  const body = bracket()
  const { grid, at } = body
  const flags = (/** @type {(i: number, j: number, k: number) => boolean} */ keep) => Uint8Array.from({ length: grid.elementCount }, (_, e) => (keep(...at(e)) ? 1 : 0))

  it('leaves out the axis a kept face covers', () => {
    expect(axesToCut(grid, flags((i) => i === 0))).toEqual(['y', 'z'])
  })
  it('with all three open, takes the two that can empty the most', () => {
    // Kept under the plate only: along z that rules out the plate, along x a strip, along y next to nothing.
    expect(axesToCut(grid, flags((i, j, k) => k === 11 && i === 1))).toEqual(['x', 'y'])
  })
  it('gives none when fewer than two are open', () => {
    expect(axesToCut(grid, flags((i, j) => i === 0 || j === 0 || j === 2))).toBeNull()
    expect(axesToCut(grid, flags(() => true))).toBeNull()
  })
})

describe('the wall and the cells', () => {
  it('measures the thinnest wall that is more than a detail', () => {
    expect(wallMmOf(bracket(3).grid)).toBe(3)
    expect(wallMmOf(bracket(2).grid)).toBe(2)
    expect(wallMmOf(bodyOf([10, 10, 10], () => true).grid)).toBe(10)
    // One rib a cell thick on a block: 1.6 % of it.
    expect(wallMmOf(bodyOf([10, 10, 10], (i, j, k) => k < 9 || (j === 5 && i < 9)).grid)).toBe(9)
    expect(wallMmOf(createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims: [2, 2, 2], occupancy: new Uint8Array(8) }))).toBe(0)
  })
  it('takes four cells to the wall, within what a layout can solve and what a printer can draw', () => {
    expect(twoCutCellMm(4, 5600)).toBeCloseTo(1, 9)
    expect(twoCutCellMm(5, 20_000)).toBeCloseTo(1.25, 9)
    // A thick body is not one wall: enough cells for ribs inside it.
    expect(twoCutCellMm(12, 29_000)).toBeCloseTo(Math.cbrt(29_000 / 5000), 9)
    // A large thin one is held to the most cells, and a tiny one to the smallest.
    expect(twoCutCellMm(3, 200_000)).toBeCloseTo(Math.cbrt(200_000 / 12_000), 9)
    expect(twoCutCellMm(1, 500)).toBeCloseTo(5 / 6, 9)
  })
})

describe('two cut axes: the gradient', () => {
  it('of the product matches finite differences through filter, projection, overhang filter, stiffness and stress (under 1e-4)', async () => {
    const { grid, nodes, at } = bracket()
    const n = grid.elementCount
    const wall = nodes((i) => i === 0)
    const end = nodes((i) => i === 16)
    const held = new Uint8Array(grid.nodeCount * 3)
    for (const node of wall) held.fill(1, 3 * node, 3 * node + 3)
    const force = new Float64Array(grid.nodeCount * 3)
    distributeForce(grid, end, [0.2, 0.5, -1], force)
    const ke = hex8Stiffness(1, 1, 0.3)
    const scale = new Float64Array(n)
    const operator = assembleOperator(grid, ke, held, scale)
    const b = new Float64Array(operator.size)
    force.forEach((f, dof) => { if (operator.equationOf[dof] >= 0) b[operator.equationOf[dof]] = f })
    const kept = Uint8Array.from({ length: n }, (_, e) => (at(e)[0] === 0 || at(e)[0] === 15 ? 1 : 0))
    const cuts = [columnsOf(grid, 'y', kept), columnsOf(grid, 'z', kept)]
    const field = createProductField(n, cuts, { filterRadiusCells: 2.3, buildDirection: [0, 0, 1], maxOverhangDeg: 45 })
    expect(field.size).toBe(cuts[0].plane.elementCount + cuts[1].plane.elementCount)
    const objective = createObjective({
      grid, ke, operator, scale, passive: kept, field, minStiffness: 1e-6,
      strength: { norm: createStressNorm({ grid, ke, operator, material: UNIT, ends: [wall, end], clearMm: 2 }), weight: 0.5 },
    })
    const refactor = createScaledFactor(grid, ke, operator, scale)
    const solve = async (/** @type {Float64Array} */ rhs) => {
      const factor = await refactor()
      if (!factor.ok) throw new Error(factor.reason)
      const out = new Float64Array(rhs.length)
      factor.precondition(rhs, out)
      return out
    }
    const penalty = 3.4
    objective.sharpen(4)
    const x = Float64Array.from({ length: field.size }, (_, c) => (field.passive[c] === 1 ? 1 : 0.6 + 0.3 * Math.sin(7.3 * c)))
    /** ln C + w · ln of the stress norm, and the volume. */
    const value = async () => {
      const volume = objective.physical(x)
      objective.setScale(penalty)
      const compliance = await objective.evaluate(await solve(b), penalty, solve)
      if (compliance === null) throw new Error('no answer')
      return { value: Math.log(compliance) + 0.5 * Math.log(objective.stressNorm()), compliance, volume }
    }
    const { compliance } = await value()
    const gradient = Float64Array.from(objective.dc, (g) => g / compliance)
    const volumeGradient = Float64Array.from(objective.dv)
    const largest = gradient.reduce((m, g) => Math.max(m, Math.abs(g)), 0)
    const from = cuts[0].plane.elementCount
    let checked = 0
    // Some of the columns along y, then some along z.
    for (const c of [3, 9, 17, 20, 50, 98, from + 5, from + 37, from + 52, from + 70, from + 101]) {
      if (field.passive[c] === 1) continue
      const at0 = x[c]
      const step = 1e-5
      x[c] = at0 + step
      const up = await value()
      x[c] = at0 - step
      const down = await value()
      x[c] = at0
      const measured = (up.value - down.value) / (2 * step)
      expect(Math.abs(gradient[c] - measured) / Math.max(Math.abs(measured), 1e-3 * largest), `column ${c}`).toBeLessThan(1e-4)
      expect(volumeGradient[c]).toBeCloseTo((up.volume - down.volume) / (2 * step), 5)
      checked += 1
    }
    expect(checked).toBeGreaterThan(7)
  })
})

describe('two cut axes: what comes back', () => {
  /** @param {any} problem @param {any} [options] */
  const solved = async (problem, options = {}) => {
    const result = /** @type {any} */ (await optimiseTopology({ ...problem, cutAxes: ['y', 'z'] }, { maxIterations: 40, extract: false, filterRadiusCells: 2, ...options }))
    if (!result.ok) throw new Error(result.reason)
    return result
  }

  it('an outline along each axis whose product is every cell’s density, at the volume asked for, kept faces whole', async () => {
    const body = bracket()
    const problem = problemOf(body)
    const result = await solved(problem)
    const [alongY, alongZ] = result.outlines
    expect(alongY).toMatchObject({ axis: 'y', plane: ['x', 'z'], dims: [16, 12], originMm: [2, 5], fromMm: -3, toMm: 7 })
    expect(alongZ).toMatchObject({ axis: 'z', plane: ['x', 'y'], dims: [16, 10], originMm: [2, -3], fromMm: 5, toMm: 17 })
    let sum = 0
    for (let e = 0; e < body.grid.elementCount; e++) {
      const [i, j, k] = body.at(e)
      expect(result.density[e]).toBeCloseTo(alongY.density[i + 16 * k] * alongZ.density[i + 16 * j], 12)
      if (i === 0 || i === 15) expect(result.density[e]).toBe(1)
      sum += result.density[e]
    }
    expect(sum / body.grid.elementCount).toBeCloseTo(0.5, 2)
    expect(result.method).toMatch(/cut straight through along y and z/)
    const buffers = topologyTransferables(result)
    for (const outline of result.outlines) for (const view of [outline.density, outline.kept, outline.inside]) expect(buffers).toContain(view.buffer)
  })

  it('an arm two cells thick still reaches its load', async () => {
    const body = bracket(2)
    const result = await solved(problemOf(body))
    // Something solid in every slice across the arm.
    for (let i = 0; i < 16; i++) {
      let solid = 0
      for (let j = 0; j < 10; j++) for (let k = 0; k < 2; k++) solid += result.solid[i + 16 * (j + 10 * k)]
      expect(solid, `slice ${i}`).toBeGreaterThan(0)
    }
    expect(result.printedCompliance).toBeLessThan(20 * result.solidCompliance)
  })

  it('a sideways load gives a layout with no symmetry, in one piece', async () => {
    const body = bodyOf([16, 10, 12], (i, j, k) => i < 3 || k < 3)
    const straight = await solved(problemOf(body))
    const pushed = await solved(problemOf(body, [0, 0.8, -1]))
    const lopsided = (/** @type {any} */ result) => {
      const { density } = result.outlines[1]
      let off = 0
      for (let j = 0; j < 5; j++) for (let i = 0; i < 16; i++) off = Math.max(off, Math.abs(density[i + 16 * j] - density[i + 16 * (9 - j)]))
      return off
    }
    expect(lopsided(straight)).toBeLessThan(1e-3)
    expect(lopsided(pushed)).toBeGreaterThan(0.2)
  })

  it('says why it cannot: axes that are not two different ones, and columns that are nearly all kept', async () => {
    const problem = problemOf(bracket())
    for (const cutAxes of [['y'], ['y', 'y'], ['y', 'w']]) {
      expect(await optimiseTopology(/** @type {any} */ ({ ...problem, cutAxes }), {})).toMatchObject({ ok: false, reason: expect.stringMatching(/two different axes/) })
    }
    expect(await optimiseTopology({ ...problem, volumeFraction: 0.1, cutAxes: ['y', 'z'] }, {})).toMatchObject({ ok: false, reason: expect.stringMatching(/already fill/) })
  })

  it('stops when told to', async () => {
    const stop = new AbortController()
    const result = await optimiseTopology({ ...problemOf(bracket()), cutAxes: ['y', 'z'] }, { maxIterations: 40, sliceMs: 0, signal: stop.signal, onProgress: (_, detail) => detail.iteration === 3 && stop.abort() })
    expect(result).toMatchObject({ ok: false, cancelled: true })
  })
})
