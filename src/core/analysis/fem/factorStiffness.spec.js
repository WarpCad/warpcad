// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createVoxelGrid } from '../mesh/grid.js'
import { assembleOperator } from './assemble.js'
import { createScaledFactor, dissectionOrder, factorStiffness } from './factorStiffness.js'
import { hex8Stiffness } from './hex8.js'
import { MAX_FACTOR_BYTES } from './solveModal.js'

/** An L of cells (two arms two cells thick), its x = 0 nodes held, and its operator. */
function ell() {
  /** @type {[number, number, number]} */
  const dims = [8, 3, 7]
  const occupancy = new Uint8Array(8 * 3 * 7)
  for (let k = 0; k < 7; k++) for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) if (i < 2 || k < 2) occupancy[i + 8 * (j + 3 * k)] = 1
  const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 1, dims, occupancy })
  const held = new Uint8Array(grid.nodeCount * 3)
  for (let n = 0; n < grid.nodeCount; n++) if (grid.latticeOfNode[n] % 9 === 0) held.fill(1, 3 * n, 3 * n + 3)
  const ke = hex8Stiffness(1, 3250, 0.35)
  return { grid, held, ke, operator: assembleOperator(grid, ke, held) }
}

describe('factorStiffness', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('factored again, it makes no new buffer as long as the unknowns (TODO/perf-018)', async () => {
    const { grid, held, ke } = ell()
    const scale = new Float64Array(grid.elementCount).fill(1)
    const operator = assembleOperator(grid, ke, held, scale)
    const refactor = createScaledFactor(grid, ke, operator, scale)
    expect((await refactor()).ok).toBe(true)
    /** @type {string[]} */
    const made = []
    for (const Real of [Float64Array, Int32Array]) {
      vi.stubGlobal(Real.name, new Proxy(Real, {
        construct(target, args) {
          const view = Reflect.construct(target, args)
          if (view.length >= operator.size) made.push(`${Real.name} of ${view.length}`)
          return view
        },
      }))
    }
    for (const softest of [0.01, 0.5]) {
      for (let e = 0; e < scale.length; e++) scale[e] = e % 3 === 0 ? softest : 1
      expect((await refactor()).ok).toBe(true)
    }
    expect(made).toEqual([])
  })

  it('in buffers used before, the factor is that of fresh ones to the bit, after a refused matrix too (TODO/perf-018)', async () => {
    const { grid, held, ke } = ell()
    const scale = new Float64Array(grid.elementCount)
    const operator = assembleOperator(grid, ke, held, scale)
    const refactor = createScaledFactor(grid, ke, operator, scale)
    const b = Float64Array.from({ length: operator.size }, (_, i) => Math.cos(i))
    // −1 makes the matrix not positive-definite part of the way through, with the buffers half written.
    for (const softest of [1, 0.01, -1, 0.3, 1]) {
      for (let e = 0; e < scale.length; e++) scale[e] = e % 3 === 0 ? softest : 1
      const [again, fresh] = [await refactor(), await createScaledFactor(grid, ke, operator, scale)()]
      expect(again.ok).toBe(softest > 0)
      expect(fresh.ok).toBe(softest > 0)
      if (!again.ok || !fresh.ok) continue
      const [x, y] = [new Float64Array(operator.size), new Float64Array(operator.size)]
      again.precondition(b, x)
      fresh.precondition(b, y)
      expect(new Uint8Array(x.buffer)).toEqual(new Uint8Array(y.buffer))
    }
  })

  it('orders every free unknown exactly once', () => {
    const { grid, operator } = ell()
    const order = dissectionOrder(grid, operator.equationOf, operator.size)
    expect(Array.from(order).sort((a, b) => a - b)).toEqual(Array.from({ length: operator.size }, (_, i) => i))
  })

  it('its solve inverts the matrix-free operator plus the diagonal added', async () => {
    const { grid, ke, operator } = ell()
    const n = operator.size
    const extra = Float64Array.from({ length: n }, (_, i) => 100 + (i % 7))
    const factor = await factorStiffness(grid, ke, operator, extra)
    if (!factor.ok) throw new Error(factor.reason)
    const exact = Float64Array.from({ length: n }, (_, i) => Math.cos(i))
    const b = new Float64Array(n)
    operator.apply(exact, b)
    for (let i = 0; i < n; i++) b[i] += extra[i] * exact[i]
    const x = new Float64Array(n)
    factor.precondition(b, x)
    for (let i = 0; i < n; i++) expect(x[i]).toBeCloseTo(exact[i], 9)
  })

  it('factored again as the cells’ stiffness factors change, its solve inverts the operator each time (core-154)', async () => {
    const { grid, held, ke } = ell()
    const scale = new Float64Array(grid.elementCount)
    const operator = assembleOperator(grid, ke, held, scale)
    const refactor = createScaledFactor(grid, ke, operator, scale)
    const n = operator.size
    const exact = Float64Array.from({ length: n }, (_, i) => Math.cos(i))
    const b = new Float64Array(n)
    const x = new Float64Array(n)
    for (const softest of [1, 0.01]) {
      for (let e = 0; e < scale.length; e++) scale[e] = e % 3 === 0 ? softest : 1
      const factor = await refactor()
      if (!factor.ok) throw new Error(factor.reason)
      operator.apply(exact, b)
      factor.precondition(b, x)
      for (let i = 0; i < n; i++) expect(x[i]).toBeCloseTo(exact[i], 8)
    }
  })

  it('a matrix that is not positive-definite (a free body, its diagonal lowered) is refused', async () => {
    const { grid, ke } = ell()
    const operator = assembleOperator(grid, ke, new Uint8Array(grid.nodeCount * 3))
    const outcome = await factorStiffness(grid, ke, operator, new Float64Array(operator.size).fill(-1))
    expect(outcome).toEqual({ ok: false, reason: 'not-positive-definite' })
  })

  it('a 60 × 40 × 30 mm box open at both ends, 2 mm walls in 38,880 cells, fits the modal solver’s limit (TODO/perf-012)', async () => {
    /** @type {[number, number, number]} */
    const dims = [90, 60, 45]
    const [nx, ny, nz] = dims
    const occupancy = new Uint8Array(nx * ny * nz)
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (i < 3 || i >= nx - 3 || j < 3 || j >= ny - 3) occupancy[i + nx * (j + ny * k)] = 1
    }
    const grid = createVoxelGrid({ originMm: [0, 0, 0], cellSizeMm: 2 / 3, dims, occupancy })
    expect(grid.elementCount).toBe(38_880)
    const held = new Uint8Array(grid.nodeCount * 3)
    for (let n = 0; n < grid.nodeCount; n++) if (grid.latticeOfNode[n] % (nx + 1) === 0) held.fill(1, 3 * n, 3 * n + 3)
    const ke = hex8Stiffness(2 / 3, 3250, 0.35)
    const operator = assembleOperator(grid, ke, held)
    // Its size is judged before any arithmetic, so stopping at the first progress report shows it was let through.
    const controller = new AbortController()
    const outcome = await factorStiffness(grid, ke, operator, new Float64Array(operator.size), {
      maxFactorBytes: MAX_FACTOR_BYTES,
      signal: controller.signal,
      sliceMs: 0,
      onProgress: () => controller.abort(),
    })
    expect(outcome).toEqual({ ok: false, reason: 'cancelled' })
  })
})
