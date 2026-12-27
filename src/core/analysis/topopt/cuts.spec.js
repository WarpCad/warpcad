// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest'

import { assembleOperator, distributeForce } from '../fem/assemble.js'
import { createScaledFactor } from '../fem/factorStiffness.js'
import { hex8Stiffness } from '../fem/hex8.js'
import { solveStatic } from '../fem/solveStatic.js'
import { createVoxelGrid } from '../mesh/grid.js'
import { enclosedHoles, top88 } from './__fixtures__/top88.js'
import { CUT_SETTINGS, createStressNorm, cutSchedule, fewestCutSteps, slabOfCut } from './cuts.js'
import { createDensityFilter, createOverhangFilter } from './filters.js'
import { createObjective } from './objective.js'
import { optimiseTopology, topologyTransferables } from './simp.js'

// Hundreds of small factorisations each.
vi.setConfig({ testTimeout: 300_000 })

/** @typedef {import('./simp.js').TopologyProblem} TopologyProblem */
/** @typedef {[number, number, number]} Vec3 */

const UNIT = { modulusMpa: 1, poissonRatio: 0.3 }

/**
 * A box of cells and its lattice nodes by position.
 *
 * @param {Vec3} dims
 * @param {number} [cellSizeMm]
 * @param {(i: number, j: number, k: number) => boolean} [solid]
 */
function box(dims, cellSizeMm = 1, solid = () => true) {
  const [nx, ny, nz] = dims
  const occupancy = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (solid(i, j, k)) occupancy[i + nx * (j + ny * k)] = 1
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm, dims, occupancy })
  /** @param {(i: number, j: number, k: number) => boolean} keep */
  const nodes = (keep) => {
    /** @type {number[]} */
    const found = []
    for (let k = 0; k <= nz; k++) {
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const node = grid.nodeOfLattice[i + (nx + 1) * (j + (ny + 1) * k)]
          if (node >= 0 && keep(i, j, k)) found.push(node)
        }
      }
    }
    return Int32Array.from(found)
  }
  /** @param {(i: number, j: number, k: number) => boolean} keep */
  const cells = (keep) =>
    Uint8Array.from({ length: grid.elementCount }, (_, e) => {
      const cell = grid.elementCell[e]
      return keep(cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / (nx * ny))) ? 1 : 0
    })
  return { grid, nodes, cells }
}

/**
 * A block held on its whole x = 0 face, pushed on its whole far face, cut along y.
 *
 * @param {Vec3} [dims]
 * @param {Partial<TopologyProblem>} [more]
 * @returns {TopologyProblem}
 */
function arm(dims = [24, 4, 12], more = {}) {
  const { grid, nodes, cells } = box(dims)
  return {
    grid,
    material: UNIT,
    volumeFraction: 0.5,
    cutAxis: 'y',
    kept: cells((i) => i === 0),
    supports: [{ nodes: nodes((i) => i === 0), label: 'wall' }],
    loads: [{ nodes: nodes((i) => i === dims[0]), forceN: [0, 0, -1], label: 'end' }],
    ...more,
  }
}

/**
 * top88's two textbook problems as a cut along z, one cell thick.
 *
 * @param {'mbb' | 'cantilever'} which
 * @param {number} nx
 * @param {number} ny
 * @param {number} volumeFraction
 * @returns {TopologyProblem}
 */
function textbook(which, nx, ny, volumeFraction) {
  const { grid, nodes } = box([nx, ny, 1])
  const flat = { nodes: nodes((_i, _j, k) => k === 0), fix: /** @type {('x' | 'y' | 'z')[]} */ (['z']), label: 'plane stress' }
  return {
    grid,
    material: UNIT,
    volumeFraction,
    cutAxis: 'z',
    maxOverhangDeg: null,
    loads: [{ nodes: which === 'mbb' ? nodes((i, j) => i === 0 && j === ny) : nodes((i, j) => i === nx && j === 0), forceN: [0, -1, 0] }],
    supports:
      which === 'mbb'
        ? [{ nodes: nodes((i) => i === 0), fix: ['x'] }, { nodes: nodes((i, j) => i === nx && j === 0), fix: ['y'] }, flat]
        : [{ nodes: nodes((i) => i === 0), fix: ['x', 'y'] }, flat],
  }
}

/** @param {TopologyProblem} problem @param {import('./simp.js').TopologyOptions} [options] */
async function solved(problem, options) {
  const outcome = await optimiseTopology(problem, options)
  if (!outcome.ok) throw new Error(outcome.reason)
  if (outcome.outline === undefined) throw new Error('no outline')
  return { ...outcome, outline: outcome.outline }
}

/** @param {TopologyProblem} problem */
async function refusal(problem) {
  const outcome = await optimiseTopology(problem, { maxIterations: 3 })
  if (outcome.ok) throw new Error('it was not refused')
  return outcome.reason
}

describe('a cut axis: textbook cases against top88 with the same projection', () => {
  for (const [which, nx, ny, fraction, radius] of /** @type {const} */ ([['mbb', 60, 20, 0.5, 2.4], ['cantilever', 40, 20, 0.4, 1.6]])) {
    it(`${which} (${nx} × ${ny}): same hole count, compliance within 10 %`, async () => {
      const reference = top88({ nelx: nx, nely: ny, volfrac: fraction, rmin: radius, problem: which, projected: true, maxLoop: 200 })
      const holes = enclosedHoles((ex, ey) => reference.xPhys[ex * ny + ey], nx, ny)
      const result = await solved(textbook(which, nx, ny, fraction), { filterRadiusCells: radius, penalty: 3, stressWeight: 0, maxIterations: 200 })
      expect(enclosedHoles((ex, ey) => result.outline.density[ex + nx * (ny - 1 - ey)], nx, ny)).toBe(holes)
      expect(Math.abs(result.compliance - reference.c) / reference.c).toBeLessThan(0.1)
      expect(result.volumeFraction).toBeCloseTo(fraction, 2)
    })
  }
})

describe('a cut axis: the gradient', () => {
  it('matches finite differences through filter, projection, overhang filter, stiffness and stress (under 1e-4)', async () => {
    const { grid, nodes } = box([16, 1, 8])
    const n = grid.elementCount
    const wall = nodes((i) => i === 0)
    const end = nodes((i) => i === 16)
    const held = new Uint8Array(grid.nodeCount * 3)
    for (const node of wall) held.fill(1, 3 * node, 3 * node + 3)
    const force = new Float64Array(grid.nodeCount * 3)
    distributeForce(grid, end, [0.4, 0, -1], force)
    const ke = hex8Stiffness(1, 1, 0.3)
    const scale = new Float64Array(n)
    const operator = assembleOperator(grid, ke, held, scale)
    const b = new Float64Array(operator.size)
    force.forEach((f, dof) => { if (operator.equationOf[dof] >= 0) b[operator.equationOf[dof]] = f })
    const passive = Uint8Array.from({ length: n }, (_, e) => (e % 16 === 0 || e % 16 === 15 ? 1 : 0))
    const strength = createStressNorm({ grid, ke, operator, material: UNIT, ends: [wall, end], clearMm: 2 })
    const objective = createObjective({
      grid, ke, operator, scale, passive, minStiffness: 1e-9,
      filter: createDensityFilter(grid, 2.3),
      overhang: createOverhangFilter(grid, { buildDirection: [0, 0, 1], maxOverhangDeg: 45, passive }),
      strength: { norm: strength, weight: 0.5 },
    })
    const refactor = createScaledFactor(grid, ke, operator, scale)
    const penalty = 3.4
    objective.sharpen(4)
    const x = Float64Array.from({ length: n }, (_, e) => (passive[e] === 1 ? 1 : 0.5 + 0.35 * Math.sin(7.3 * e)))
    /** ln C + w · ln of the stress norm. */
    const value = async () => {
      objective.physical(x)
      objective.setScale(penalty)
      const factor = await refactor()
      if (!factor.ok) throw new Error(factor.reason)
      const solve = async (/** @type {Float64Array} */ rhs) => {
        const out = new Float64Array(rhs.length)
        factor.precondition(rhs, out)
        return out
      }
      const compliance = await objective.evaluate(await solve(b), penalty, solve)
      if (compliance === null) throw new Error('no answer')
      return { value: Math.log(compliance) + 0.5 * Math.log(objective.stressNorm()), compliance }
    }
    const { compliance } = await value()
    const gradient = Float64Array.from(objective.dc, (g) => g / compliance)
    const largest = gradient.reduce((m, g) => Math.max(m, Math.abs(g)), 0)
    let checked = 0
    for (const e of [18, 23, 37, 52, 66, 75, 90, 108, 121]) {
      if (passive[e] === 1) continue
      const at = x[e]
      const step = 1e-5
      x[e] = at + step
      const up = (await value()).value
      x[e] = at - step
      const down = (await value()).value
      x[e] = at
      const measured = (up - down) / (2 * step)
      expect(Math.abs(gradient[e] - measured) / Math.max(Math.abs(measured), 1e-3 * largest)).toBeLessThan(1e-4)
      checked += 1
    }
    expect(checked).toBeGreaterThan(6)
  })
})

describe('a cut axis: what comes back', () => {
  it('one density a column, the outline in (x, z) for a cut along y, and a closed surface as wide as the block', async () => {
    const problem = arm()
    const result = await solved(problem, { maxIterations: 120 })
    const [nx, ny, nz] = problem.grid.dims
    const { outline } = result
    expect(outline).toMatchObject({ axis: 'y', plane: ['x', 'z'], dims: [nx, nz], originMm: [0, 0], cellSizeMm: 1, fromMm: 0, toMm: ny })
    for (let e = 0; e < problem.grid.elementCount; e++) {
      const cell = problem.grid.elementCell[e]
      const i = cell % nx
      const k = Math.floor(cell / (nx * ny))
      expect(result.density[e]).toBe(outline.density[i + nx * k])
      expect(result.solid[cell]).toBe(result.solid[i + nx * ny * k])
      if (i === 0) expect(outline.kept[i + nx * k]).toBe(1)
    }
    expect(result.density.length).toBe(problem.grid.elementCount)
    expect(result.surface?.openEdges).toBe(0)
    expect(result.method).toMatch(/cut straight through along y/i)
    expect(result.volumeFraction).toBeCloseTo(0.5, 2)
    // The kept face and the cells under the load are 1.2 mm deep: two cells of 1 mm.
    for (let k = 0; k < nz; k++) for (const i of [0, 1, nx - 2, nx - 1]) expect(outline.kept[i + nx * k]).toBe(1)
  })

  it('lists the outline’s arrays for a transfer, each buffer once', async () => {
    const result = await solved(arm(), { maxIterations: 120 })
    const buffers = topologyTransferables(result)
    expect(new Set(buffers).size).toBe(buffers.length)
    expect(buffers).toEqual(expect.arrayContaining([result.outline.density.buffer, result.outline.kept.buffer, result.outline.inside.buffer]))
  })

  it('without the option there is no outline, and nothing says anything was cut', async () => {
    const outcome = await optimiseTopology(arm(undefined, { cutAxis: undefined }), { maxIterations: 6 })
    if (!outcome.ok) throw new Error(outcome.reason)
    expect('outline' in outcome).toBe(false)
    expect(outcome.method).not.toMatch(/cut/i)
  })

  it('a slab and a full-width 3D solve of the same layout agree on compliance within 5 %', async () => {
    const problem = arm([40, 12, 20])
    const result = await solved(problem, { maxIterations: 60 })
    const { grid } = problem
    const printed = createVoxelGrid({ originMm: grid.originMm, cellSizeMm: 1, dims: grid.dims, occupancy: Uint8Array.from(result.solid) })
    /** @param {ArrayLike<number>} nodes */
    const moved = (nodes) => Int32Array.from(Array.from(nodes, (n) => printed.nodeOfLattice[grid.latticeOfNode[n]]).filter((n) => n >= 0))
    const loads = problem.loads.map((l) => ({ ...l, nodes: moved(l.nodes) }))
    const full = await solveStatic({ grid: printed, material: UNIT, supports: problem.supports.map((s) => ({ ...s, nodes: moved(s.nodes) })), loads }, { tolerance: 1e-8 })
    if (!full.ok) throw new Error(full.reason)
    const force = new Float64Array(printed.nodeCount * 3)
    for (const load of loads) distributeForce(printed, load.nodes, load.forceN, force)
    let compliance = 0
    for (let d = 0; d < force.length; d++) compliance += force[d] * full.result.displacementMm[d]
    expect(Math.abs(result.printedCompliance - compliance) / compliance).toBeLessThan(0.05)
  })

  it('the schedule: the penalty climbs from 1, then the sharpness doubles to its end', () => {
    const at = (/** @type {number} */ i) => cutSchedule(i, 200, CUT_SETTINGS.penalty)
    expect(at(0)).toEqual({ penalty: 1, beta: 1 })
    expect(at(80)).toEqual({ penalty: 4, beta: 1 })
    expect([100, 120, 140, 160, 180, 199].map((i) => at(i).beta)).toEqual([2, 4, 8, 16, 32, 32])
  })

  it('a layout cannot settle before the sharpest step', () => {
    expect(fewestCutSteps(200)).toBe(181)
    expect(fewestCutSteps(40)).toBe(37)
    expect(fewestCutSteps(1)).toBe(1)
  })
})

describe('a cut axis: what is refused', () => {
  it('kept faces across both ends: a closed cavity', async () => {
    const { cells } = box([24, 4, 12])
    expect(await refusal(arm(undefined, { kept: cells((_i, j) => j === 0 || j === 3) }))).toMatch(/both ends.*closed cavity/i)
  })

  it('a kept face across one end: a pocket cannot go through it', async () => {
    const { cells } = box([24, 4, 12])
    expect(await refusal(arm(undefined, { kept: cells((_i, j) => j === 3) }))).toMatch(/one end.*straight through/i)
  })

  it('a body that is not an extrusion along the axis', async () => {
    const { grid, nodes } = box([24, 4, 12], 1, (i, j, k) => !(j === 0 && i > 10 && i < 14 && k > 4))
    const reason = await refusal(arm(undefined, { grid, kept: undefined, supports: [{ nodes: nodes((i) => i === 0) }], loads: [{ nodes: nodes((i) => i === 24), forceN: [0, 0, -1] }] }))
    expect(reason).toMatch(/not an extrusion along y/i)
  })

  it('a load or a support that does not span the body along the axis', async () => {
    const { nodes } = box([24, 4, 12])
    expect(await refusal(arm(undefined, { loads: [{ nodes: nodes((i, j, k) => i === 24 && j === 0 && k === 12), forceN: [0, 0, -1], label: 'corner' }] }))).toMatch(/corner.*all the way/i)
    expect(await refusal(arm(undefined, { supports: [{ nodes: nodes((i, j) => i === 0 && j < 2), label: 'half the wall' }] }))).toMatch(/half the wall.*all the way/i)
  })

  it('a push along the cut, which an outline cannot see', async () => {
    const { nodes } = box([24, 4, 12])
    expect(await refusal(arm(undefined, { loads: [{ nodes: nodes((i) => i === 24), forceN: [0, 1, -1] }] }))).toMatch(/pushes along y/i)
  })

  it('a target the kept layers already pass', async () => {
    expect(await refusal(arm(undefined, { volumeFraction: 0.1 }))).toMatch(/already fill/i)
  })

  it('an axis that is not x, y or z', async () => {
    expect(await refusal(arm(undefined, { cutAxis: /** @type {any} */ ('w') }))).toMatch(/cut axis/i)
  })
})

describe('a cut axis: progress and cancel', () => {
  it('reports each iteration, never backwards, and stops when aborted mid-run', async () => {
    const controller = new AbortController()
    /** @type {number[]} */
    const seen = []
    let iterations = 0
    const outcome = await optimiseTopology(arm(), {
      maxIterations: 200,
      signal: controller.signal,
      onProgress: (fraction, detail) => {
        seen.push(fraction)
        if (detail.phase === 'iterate') iterations = detail.iteration ?? 0
        if (iterations >= 3) controller.abort()
      },
    })
    expect(outcome).toMatchObject({ ok: false, cancelled: true })
    expect(iterations).toBeLessThan(6)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
  })
})

describe('slabOfCut', () => {
  it('makes a slab one cell thick that carries its share of the load', () => {
    const made = slabOfCut(arm([10, 5, 6]), 'y')
    if (!made.ok) throw new Error(made.reason)
    expect(made.slab.grid.dims).toEqual([10, 1, 6])
    expect(made.layers).toBe(5)
    expect(made.slab.loads[0].forceN[2]).toBeCloseTo(-0.2, 12)
    expect(made.slab.loads[0].nodes.length).toBe(2 * 7)
  })
})

describe('a cut axis: the size of the load (TODO/FIND-core-167)', () => {
  it('the same outline to the last bit at 1, 100 and 222.411 N, with the stress weighed in', async () => {
    /** @param {number} k */
    const at = (k) => solved(arm([24, 6, 12], { loads: arm([24, 6, 12]).loads.map((load) => ({ ...load, forceN: /** @type {Vec3} */ ([0.3 * k, 0, -k]) })) }), { maxIterations: 40 })
    const one = await at(1)
    for (const k of [100, 222.411]) {
      const scaled = await at(k)
      expect(scaled.outline.density, `${k} N`).toEqual(one.outline.density)
      expect(scaled.compliance / k ** 2 / one.compliance).toBeCloseTo(1, 9)
    }
  })
})

/** FNV-1a over an array's bytes. @param {Float64Array} values */
const bytesHash = (values) => {
  let h = 2166136261
  for (const byte of new Uint8Array(values.buffer, values.byteOffset, values.byteLength)) h = Math.imul(h ^ byte, 16777619) >>> 0
  return h.toString(16)
}

describe('a cut axis: the same outline to the bit (TODO/perf-018)', () => {
  it('40 steps of the arm, each factored in the last one’s buffers, end where fresh buffers ended', async () => {
    const loads = arm([24, 6, 12]).loads.map((load) => ({ ...load, forceN: /** @type {Vec3} */ ([0.3, 0, -1]) }))
    const result = await solved(arm([24, 6, 12], { loads }), { maxIterations: 40 })
    expect(bytesHash(result.outline.density)).toBe('34a1c56d')
  })
})

describe('a cut axis: the browser engine (TODO/FIND-core-169)', () => {
  afterEach(() => vi.restoreAllMocks())

  it('the same outline to the last bit when the engine rounds its own functions another way', async () => {
    const problem = arm([24, 6, 12], { loads: arm([24, 6, 12]).loads.map((load) => ({ ...load, forceN: /** @type {Vec3} */ ([0.3, 0, -1]) })) })
    const here = await solved(problem, { maxIterations: 40 })
    // Another engine: one step in the last digit away.
    let asked = 0
    for (const name of /** @type {const} */ (['tanh', 'log', 'exp', 'pow', 'cbrt', 'hypot'])) {
      const own = /** @type {(...values: number[]) => number} */ (Math[name])
      vi.spyOn(Math, name).mockImplementation((/** @type {number[]} */ ...values) => {
        asked += 1
        return own(...values) * (1 + Number.EPSILON)
      })
    }
    const there = await solved(problem, { maxIterations: 40 })
    // The stand-ins were in place: what is only shown or compared still asks the engine.
    expect(asked).toBeGreaterThan(0)
    expect(there.outline.density).toEqual(here.outline.density)
  })
})

describe('a cut axis: a load turned by 1e-9 (TODO/FIND-core-169)', () => {
  it('may be another layout, but one about as stiff: the recorded bound', async () => {
    // Not the same outline: the densities swing at the move limit to the last step, and multiply the difference. Measured on
    // this slab, turned by ±1e-9, 1e-8 and -3e-8: up to 1.5 % in compliance, 17 of 450 cells the other side of a half and
    // 0.037 a cell. What was tried to settle it, and why none of it is here: docs/decisions/3d-print-analysis.md.
    /** @param {number} tilt */
    const at = (tilt) => solved(arm([30, 1, 15], { loads: arm([30, 1, 15]).loads.map((load) => ({ ...load, forceN: /** @type {Vec3} */ ([tilt, 0, -1]) })) }))
    const straight = await at(0)
    for (const tilt of [1e-9, -1e-9]) {
      const turned = await at(tilt)
      expect(Math.abs(turned.compliance / straight.compliance - 1), `${tilt}`).toBeLessThan(0.05)
      const apart = turned.outline.density.reduce((sum, density, c) => sum + Math.abs(density - straight.outline.density[c]), 0) / turned.outline.density.length
      expect(apart, `${tilt}`).toBeLessThan(0.08)
    }
  })
})
