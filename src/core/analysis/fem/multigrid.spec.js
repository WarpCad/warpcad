// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { dot } from '../linalg/dense.js'
import { solvePcg } from '../linalg/pcg.js'
import { createVoxelGrid } from '../mesh/grid.js'
import { assembleOperator } from './assemble.js'
import { hex8Stiffness } from './hex8.js'
import { createMultigrid } from './multigrid.js'

/** @typedef {[number, number, number]} Vec3 */

/**
 * Cells of 1 mm, PLA-like, with the dofs a predicate names held.
 *
 * @param {Vec3} dims
 * @param {(i: number, j: number, k: number) => boolean} solid
 * @param {(x: number, y: number, z: number, axis: number) => boolean} [holds] Default: the x = 0 plane, clamped.
 */
function systemOf(dims, solid, holds = (x) => x === 0) {
  const [nx, ny, nz] = dims
  const occupancy = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) occupancy[i + nx * (j + ny * k)] = solid(i, j, k) ? 1 : 0
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims, occupancy })
  const held = new Uint8Array(grid.nodeCount * 3)
  for (let n = 0; n < grid.nodeCount; n++) {
    const point = grid.latticeOfNode[n]
    const at = /** @type {Vec3} */ ([point % (nx + 1), Math.floor(point / (nx + 1)) % (ny + 1), Math.floor(point / ((nx + 1) * (ny + 1)))])
    for (let d = 0; d < 3; d++) held[3 * n + d] = holds(...at, d) ? 1 : 0
  }
  const ke = hex8Stiffness(1, 3250, 0.35, {})
  return { grid, ke, operator: assembleOperator(grid, ke, held) }
}

/** The same numbers every run, −1 … 1. @param {number} size @param {number} seed */
function noise(size, seed) {
  let state = seed
  return Float64Array.from({ length: size }, () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return (state / 2147483648) * 2 - 1
  })
}

/** @param {ReturnType<typeof systemOf>} system */
async function made({ grid, ke, operator }) {
  const outcome = await createMultigrid(grid, ke, operator)
  if (!outcome.ok) throw new Error(outcome.reason)
  return outcome
}

/** Bars with walls one and two cells thick between square holes: what lightened parts are made of. */
const lattice = (/** @type {number} */ i, /** @type {number} */ _j, /** @type {number} */ k) => i % 7 < 2 || k % 6 === 0

const SHAPES = /** @type {[string, Parameters<typeof systemOf>][]} */ ([
  ['one cell', [[1, 1, 1], () => true]],
  ['a row of cells', [[9, 1, 1], () => true]],
  ['a sheet one cell thick', [[23, 17, 1], () => true]],
  ['a solid of odd sides', [[13, 7, 5], () => true]],
  ['thin walls round holes', [[29, 5, 25], lattice]],
  ['two bars apart, each held', [[14, 7, 3], (_i, j) => j < 3 || j > 4]],
  ['bars that touch only along an edge', [[10, 4, 4], (_i, j, k) => (j < 2) === (k < 2)]],
  ['rollers: one axis held on each of three planes', [[11, 6, 5], () => true, (x, y, z, axis) => [x, y, z][axis] === 0]],
  ['held nodes strewn through it', [[9, 6, 7], () => true, (x, y, z, axis) => x === 0 || (x + 2 * y + 3 * z + axis) % 5 === 0]],
  ['more cells than one level holds', [[47, 9, 31], lattice]],
])

describe('createMultigrid', () => {
  // The largest shape takes about 4 s alone, so a loaded full run passes vitest's 5 s (TODO/testing-004).
  it.each(SHAPES)('%s: is symmetric and positive, and the solve it conditions is the plain one’s', async (_name, args) => {
    const system = systemOf(...args)
    const { operator } = system
    const { precondition } = await made(system)
    const n = operator.size
    const a = noise(n, 7)
    const b = noise(n, 11)
    const za = new Float64Array(n)
    const zb = new Float64Array(n)
    precondition(a, za)
    precondition(b, zb)
    // zᵀ·r on either side, as conjugate gradient assumes.
    const scale = Math.sqrt(dot(a, za) * dot(b, zb))
    expect(dot(a, za)).toBeGreaterThan(0)
    expect(dot(b, zb)).toBeGreaterThan(0)
    expect(Math.abs(dot(za, b) - dot(a, zb)) / scale).toBeLessThan(1e-6)

    const plain = await solvePcg(operator, a, { tolerance: 1e-10 })
    const fast = await solvePcg(operator, a, { tolerance: 1e-10, preconditioner: precondition })
    expect(plain.converged && fast.converged).toBe(true)
    let largest = 0
    let apart = 0
    for (let i = 0; i < n; i++) {
      largest = Math.max(largest, Math.abs(plain.x[i]))
      apart = Math.max(apart, Math.abs(plain.x[i] - fast.x[i]))
    }
    expect(apart / largest).toBeLessThan(1e-6)
    expect(fast.iterations).toBeLessThanOrEqual(100)
  }, 30_000)

  it('leaves the residual it is given alone, and answers the same twice', async () => {
    const system = systemOf([12, 6, 6], lattice)
    const { precondition } = await made(system)
    const r = noise(system.operator.size, 3)
    const kept = Float64Array.from(r)
    const first = new Float64Array(r.length)
    const second = noise(r.length, 5)
    precondition(r, first)
    precondition(r, second)
    expect(r).toEqual(kept)
    expect(second).toEqual(first)
  })

  it('takes about as many iterations on cells half the size', async () => {
    /** @param {number} fine */
    const iterations = async (fine) => {
      const system = systemOf([20 * fine, 4 * fine, 4 * fine], () => true)
      const { precondition } = await made(system)
      return (await solvePcg(system.operator, noise(system.operator.size, 7), { preconditioner: precondition })).iterations
    }
    const coarse = await iterations(2)
    expect(await iterations(4)).toBeLessThanOrEqual(1.5 * coarse)
  })

  it('stops for a cancel, before it starts and while it is being set up', async () => {
    const { grid, ke, operator } = systemOf([47, 9, 31], lattice)
    const before = new AbortController()
    before.abort()
    expect(await createMultigrid(grid, ke, operator, { signal: before.signal })).toEqual({ ok: false, reason: 'cancelled' })
    const during = new AbortController()
    setTimeout(() => during.abort(), 0)
    expect(await createMultigrid(grid, ke, operator, { signal: during.signal, sliceMs: 0 })).toEqual({ ok: false, reason: 'cancelled' })
  })
})
