// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createVoxelGrid } from '../mesh/grid.js'
import { assembleOperator } from './assemble.js'
import { dissectionOrder, factorStiffness } from './factorStiffness.js'
import { hex8Stiffness } from './hex8.js'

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

  it('a matrix that is not positive-definite (a free body, its diagonal lowered) is refused', async () => {
    const { grid, ke } = ell()
    const operator = assembleOperator(grid, ke, new Uint8Array(grid.nodeCount * 3))
    const outcome = await factorStiffness(grid, ke, operator, new Float64Array(operator.size).fill(-1))
    expect(outcome).toEqual({ ok: false, reason: 'not-positive-definite' })
  })
})
