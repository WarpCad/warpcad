// SPDX-License-Identifier: AGPL-3.0-or-later
import { createHash } from 'node:crypto'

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
 * @param {(i: number, j: number, k: number) => number} [stiffness] Each cell's factor on the stiffness. Default 1.
 */
function systemOf(dims, solid, holds = (x) => x === 0, stiffness) {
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
  const elementScale = stiffness && Float64Array.from(grid.elementCell, (cell) => stiffness(cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / (nx * ny))))
  return { grid, ke, elementScale, operator: assembleOperator(grid, ke, held, elementScale) }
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
async function made({ grid, ke, elementScale, operator }) {
  const outcome = await createMultigrid(grid, ke, operator, { elementScale })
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

/** What an optimiser calls empty: 10⁹ times softer than full. */
const VOID = 1e-9
const FULL_ENDS = (/** @type {number} */ i, /** @type {number} */ last) => i === 0 || i === last
/** A cell's own number, 0 … 1. */
const speckle = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => (((i * 73 + j * 179 + k * 283) * 7919) % 1009) / 1009

const UNEVEN = /** @type {[string, Parameters<typeof systemOf>][]} */ ([
  ['every grey from empty to full', [[24, 8, 12], () => true, undefined, (i, j, k) => (FULL_ENDS(i, 23) ? 1 : VOID + speckle(i, j, k) ** 3)]],
  ['bars one and two cells thick in a void', [[29, 5, 25], () => true, undefined, (i, j, k) => (FULL_ENDS(i, 28) || lattice(i, j, k) ? 1 : VOID)]],
  ['full pieces adrift in a void', [[24, 8, 12], () => true, undefined, (i, j, k) => (FULL_ENDS(i, 23) || k < 3 || (i % 6 > 2 && j % 4 > 1 && k > 5 && k < 9) ? 1 : VOID)]],
  ['nodes held inside a void', [[24, 8, 12], () => true, (x, y, z) => x === 0 || (x === 12 && y === 4 && z === 8), (i, _j, k) => (FULL_ENDS(i, 23) || k < 3 ? 1 : VOID)]],
  ['more cells than one level holds', [[47, 19, 31], () => true, undefined, (i, j, k) => (FULL_ENDS(i, 46) || lattice(i, j, k) ? 1 : VOID)]],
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

  it.each(UNEVEN)('cells of uneven stiffness, %s: is symmetric, and gives the work of the plain solve in under 80 iterations', async (_name, args) => {
    const system = systemOf(...args)
    const { grid, operator } = system
    const { precondition } = await made(system)
    const n = operator.size
    const a = noise(n, 7)
    const b = noise(n, 11)
    const za = new Float64Array(n)
    const zb = new Float64Array(n)
    precondition(a, za)
    precondition(b, zb)
    expect(Math.abs(dot(za, b) - dot(a, zb)) / Math.sqrt(dot(a, za) * dot(b, zb))).toBeLessThan(1e-6)

    // A push on the far end, as a layout is loaded: never on a cell that is nearly empty.
    const force = new Float64Array(n)
    const px = grid.dims[0] + 1
    for (let node = 0; node < grid.nodeCount; node++) if (grid.latticeOfNode[node] % px === px - 1) force[operator.equationOf[3 * node + 2]] = -1
    const plain = await solvePcg(operator, force, { tolerance: 1e-8 })
    const fast = await solvePcg(operator, force, { tolerance: 1e-8, preconditioner: precondition })
    expect(plain.converged && fast.converged).toBe(true)
    expect(dot(force, fast.x) / dot(force, plain.x)).toBeCloseTo(1, 9)
    expect(fast.iterations).toBeLessThan(80)
  }, 60_000)

  it('all cells at one factor: the same as the plain stiffness that many times over', async () => {
    const plain = systemOf([13, 7, 5], () => true)
    const tenth = systemOf([13, 7, 5], () => true, undefined, () => 0.1)
    const r = noise(plain.operator.size, 7)
    const a = new Float64Array(r.length)
    const b = new Float64Array(r.length)
    ;(await made(plain)).precondition(r, a)
    ;(await made(tenth)).precondition(r, b)
    const size = Math.sqrt(dot(a, a) / a.length)
    for (let i = 0; i < a.length; i++) expect(Math.abs(b[i] / 10 - a[i]) / size).toBeLessThan(1e-9)
  })

  // Lighten's layouts turn on the last bit (`TODO/FIND-perf-017`): other numbers here are other pockets on parts cut along
  // two axes. The digests are of the plain sweeps, one after another, that came before the ones that share their products.
  it.each(/** @type {[string, Parameters<typeof systemOf>, string][]} */ ([
    ['uneven cells, three levels', UNEVEN[4][1], '8816f708ddbefe45'],
    ['nodes held inside a void', UNEVEN[3][1], 'dc69736c22ca2e0b'],
    ['held nodes strewn through it', SHAPES[8][1], '37c5c65cd715aeb3'],
  ]))('gives the very numbers it always has: %s', async (_name, args, digest) => {
    const { grid, ke, elementScale, operator } = systemOf(...args)
    const made = await createMultigrid(grid, ke, operator, { elementScale, coarsestNodes: 60 })
    if (!made.ok) throw new Error(made.reason)
    const z = new Float64Array(operator.size)
    made.precondition(noise(operator.size, 7), z)
    expect(createHash('sha256').update(new Uint8Array(z.buffer)).digest('hex').slice(0, 16)).toBe(digest)
  })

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
