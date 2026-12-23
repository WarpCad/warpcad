// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { csrFromTriplets, csrMultiply, csrOperator } from './csr.js'
import { denseOperator, norm2 } from './dense.js'
import { solvePcg } from './pcg.js'

/**
 * Preconditioned conjugate gradient (`TODO/FIND-core-139`), the solver a voxel stress analysis
 * runs on. It sees the matrix only as `apply(x, out)` (so an assembled CSR matrix and a matrix-free
 * element loop both fit) and, for the Jacobi preconditioner, its diagonal. Each case checks the
 * residual itself, `‖b − A·x‖ / ‖b‖`, not the solver's own report of it.
 */

const TOLERANCE = 1e-8

/** @param {number} n @returns {import('./csr.js').CsrMatrix} tridiag(−1, 2, −1), Dirichlet ends. */
function laplacian1d(n) {
  const r = [], c = [], v = []
  for (let i = 0; i < n; i++) {
    r.push(i); c.push(i); v.push(2)
    if (i > 0) { r.push(i); c.push(i - 1); v.push(-1) }
    if (i < n - 1) { r.push(i); c.push(i + 1); v.push(-1) }
  }
  return csrFromTriplets(n, n, r, c, v)
}

/** @param {number} m @returns {import('./csr.js').CsrMatrix} The 7-point Laplacian on an m³ grid. */
function laplacian3d(m) {
  const n = m * m * m
  const r = [], c = [], v = []
  const at = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => i + m * (j + m * k)
  for (let k = 0; k < m; k++) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const row = at(i, j, k)
    r.push(row); c.push(row); v.push(6)
    for (const [di, dj, dk] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) {
      const a = i + di, b = j + dj, d = k + dk
      if (a < 0 || b < 0 || d < 0 || a >= m || b >= m || d >= m) continue
      r.push(row); c.push(at(a, b, d)); v.push(-1)
    }
  }
  return csrFromTriplets(n, n, r, c, v)
}

/** @param {number} seed @returns {() => number} mulberry32, uniform in [0, 1). */
function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** @param {number} n @param {() => number} rand @returns {Float64Array} */
function randomVector(n, rand) {
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) out[i] = rand() * 2 - 1
  return out
}

/**
 * @param {{ size: number, apply: (x: Float64Array, out: Float64Array) => void }} op
 * @param {Float64Array} x @param {Float64Array} b
 * @returns {number} ‖b − A·x‖ / ‖b‖, computed here.
 */
function relativeResidual(op, x, b) {
  const ax = new Float64Array(op.size)
  op.apply(x, ax)
  for (let i = 0; i < ax.length; i++) ax[i] = b[i] - ax[i]
  return norm2(ax) / norm2(b)
}

describe('solvePcg: residual below 1e-8 relative', () => {
  it('solves a 1D Laplacian', async () => {
    const op = csrOperator(laplacian1d(200))
    const b = randomVector(200, random(1))
    const result = await solvePcg(op, b)
    expect(result.reason).toBe('converged')
    expect(result.converged).toBe(true)
    expect(relativeResidual(op, result.x, b)).toBeLessThan(TOLERANCE)
    expect(result.relativeResidual).toBeLessThan(TOLERANCE)
  })

  it('solves a 3D Laplacian (12³ grid, 1,728 unknowns)', async () => {
    const op = csrOperator(laplacian3d(12))
    const b = randomVector(op.size, random(2))
    const result = await solvePcg(op, b)
    expect(result.converged).toBe(true)
    expect(relativeResidual(op, result.x, b)).toBeLessThan(TOLERANCE)
  })

  it('solves a random symmetric positive-definite matrix', async () => {
    const n = 60
    const rand = random(3)
    const m = randomVector(n * n, rand)
    // A = Mᵀ·M + 0.1·I is symmetric positive-definite.
    const a = new Float64Array(n * n)
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      let s = i === j ? 0.1 : 0
      for (let k = 0; k < n; k++) s += m[k * n + i] * m[k * n + j]
      a[i * n + j] = s
    }
    const op = denseOperator(n, a)
    const b = randomVector(n, rand)
    const result = await solvePcg(op, b, { maxIterations: 2000 })
    expect(result.converged).toBe(true)
    expect(relativeResidual(op, result.x, b)).toBeLessThan(TOLERANCE)
  })

  it('solves the identity in one iteration, x = b', async () => {
    const n = 10
    const op = csrOperator(csrFromTriplets(n, n, [...Array(n).keys()], [...Array(n).keys()], new Array(n).fill(1)))
    const b = randomVector(n, random(4))
    const result = await solvePcg(op, b)
    expect(result.iterations).toBe(1)
    for (let i = 0; i < n; i++) expect(result.x[i]).toBeCloseTo(b[i], 14)
  })
})

describe('solvePcg: degenerate cases', () => {
  /** @param {number} n @returns {import('./csr.js').CsrMatrix} The free–free 1D Laplacian (singular). */
  function freeLaplacian1d(n) {
    const r = [], c = [], v = []
    for (let i = 0; i < n; i++) {
      r.push(i); c.push(i); v.push(i === 0 || i === n - 1 ? 1 : 2)
      if (i > 0) { r.push(i); c.push(i - 1); v.push(-1) }
      if (i < n - 1) { r.push(i); c.push(i + 1); v.push(-1) }
    }
    return csrFromTriplets(n, n, r, c, v)
  }

  it('stops with a reason, never converging, on a singular matrix', async () => {
    // A free–free 1D Laplacian is singular (the constants are its null space: a body with no support),
    // and a right-hand side that does not sum to zero (a load nothing reacts) has no solution. Once
    // the Krylov space is full the next direction is the null space, where pᵀA·p is 0: the solver
    // says so rather than running on to the cap.
    const n = 20
    const b = new Float64Array(n)
    b[0] = 1
    const result = await solvePcg(csrOperator(freeLaplacian1d(n)), b, { maxIterations: 300 })
    expect(result.converged).toBe(false)
    expect(['iteration-cap', 'not-positive-definite']).toContain(result.reason)
    expect(result.iterations).toBeLessThanOrEqual(300)
    expect(Number.isFinite(result.relativeResidual)).toBe(true)
  })

  it('stops with a reason on a singular 3D matrix too, where rounding hides the zero curvature', async () => {
    const m = 6, n = m ** 3
    const at = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => i + m * (j + m * k)
    const r = [], c = [], v = []
    for (let k = 0; k < m; k++) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      let degree = 0
      for (const [a, bb, d] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
        if (a < 0 || bb < 0 || d < 0 || a >= m || bb >= m || d >= m) continue
        r.push(at(i, j, k)); c.push(at(a, bb, d)); v.push(-1); degree++
      }
      r.push(at(i, j, k)); c.push(at(i, j, k)); v.push(degree)
    }
    const b = randomVector(n, random(13)).map((value) => value + 1) // a mean that nothing balances
    const result = await solvePcg(csrOperator(csrFromTriplets(n, n, r, c, v)), b, { maxIterations: 500 })
    expect(result.converged).toBe(false)
    expect(['iteration-cap', 'not-positive-definite', 'not-finite']).toContain(result.reason)
    expect(result.iterations).toBeLessThanOrEqual(500)
  })

  it('stops at the iteration cap, with that reason, when the cap is too small to converge', async () => {
    const result = await solvePcg(csrOperator(laplacian1d(500)), randomVector(500, random(14)), { maxIterations: 10 })
    expect(result.converged).toBe(false)
    expect(result.reason).toBe('iteration-cap')
    expect(result.iterations).toBe(10)
    expect(result.relativeResidual).toBeGreaterThan(TOLERANCE)
    expect(Number.isFinite(result.relativeResidual)).toBe(true)
  })

  it('stops with a reason when a search direction has no curvature (pᵀA·p = 0)', async () => {
    // [[1 1] [1 1]] · [1 −1] = 0: the first direction is in the null space.
    const result = await solvePcg(denseOperator(2, Float64Array.of(1, 1, 1, 1)), Float64Array.of(1, -1))
    expect(result.converged).toBe(false)
    expect(result.reason).toBe('not-positive-definite')
    expect(result.iterations).toBe(0)
  })

  it('answers x = 0 for a zero right-hand side, without iterating', async () => {
    const op = csrOperator(laplacian1d(5))
    const result = await solvePcg(op, new Float64Array(5), { x0: Float64Array.of(1, 2, 3, 4, 5) })
    expect(result.converged).toBe(true)
    expect(result.reason).toBe('zero-rhs')
    expect(result.iterations).toBe(0)
    expect([...result.x]).toEqual([0, 0, 0, 0, 0])
  })

  it('solves a 1 × 1 system', async () => {
    const result = await solvePcg(csrOperator(csrFromTriplets(1, 1, [0], [0], [4])), Float64Array.of(2))
    expect(result.converged).toBe(true)
    expect(result.iterations).toBe(1)
    expect(result.x[0]).toBeCloseTo(0.5, 14)
  })

  it('solves a 0 × 0 system', async () => {
    const result = await solvePcg(csrOperator(csrFromTriplets(0, 0, [], [], [])), new Float64Array(0))
    expect(result.converged).toBe(true)
    expect(result.x.length).toBe(0)
  })

  it('leaves the unknown of an empty row at 0 when its right-hand side is 0', async () => {
    // Row and column 1 are empty; the other two unknowns are [[2 −1] [−1 2]].
    const op = csrOperator(csrFromTriplets(3, 3, [0, 0, 2, 2], [0, 2, 0, 2], [2, -1, -1, 2]))
    const b = Float64Array.of(1, 0, 1)
    const result = await solvePcg(op, b)
    expect(result.converged).toBe(true)
    expect(result.x[1]).toBe(0)
    expect(result.x[0]).toBeCloseTo(1, 10)
    expect(result.x[2]).toBeCloseTo(1, 10)
  })

  it('stops at the cap when an empty row has a non-zero right-hand side', async () => {
    const op = csrOperator(csrFromTriplets(2, 2, [0], [0], [1]))
    const result = await solvePcg(op, Float64Array.of(1, 1), { maxIterations: 10 })
    expect(result.converged).toBe(false)
    expect(['iteration-cap', 'not-positive-definite']).toContain(result.reason)
  })

  it('sums duplicate triplets before solving', async () => {
    // 1 + 1 + 2 = 4 on the diagonal.
    const op = csrOperator(csrFromTriplets(1, 1, [0, 0, 0], [0, 0, 0], [1, 1, 2]))
    const result = await solvePcg(op, Float64Array.of(8))
    expect(result.x[0]).toBeCloseTo(2, 14)
  })

  it('starts from x0 without changing it, and does no work if x0 already solves it', async () => {
    const op = csrOperator(csrFromTriplets(2, 2, [0, 1], [0, 1], [2, 4]))
    const x0 = Float64Array.of(1, 2)
    const result = await solvePcg(op, Float64Array.of(2, 8), { x0 })
    expect(result.iterations).toBe(0)
    expect(result.reason).toBe('converged')
    expect([...x0]).toEqual([1, 2])
    expect(result.x).not.toBe(x0)
  })

  it('refuses a right-hand side or x0 of the wrong length', async () => {
    const op = csrOperator(laplacian1d(3))
    await expect(solvePcg(op, new Float64Array(2))).rejects.toThrow(RangeError)
    await expect(solvePcg(op, new Float64Array(3), { x0: new Float64Array(2) })).rejects.toThrow(RangeError)
  })
})

describe('solvePcg: preconditioners', () => {
  it('runs unpreconditioned, and with a preconditioner given as (r, z) => void', async () => {
    const op = csrOperator(laplacian1d(50))
    const b = randomVector(50, random(5))
    const plain = await solvePcg(op, b, { preconditioner: 'none' })
    expect(relativeResidual(op, plain.x, b)).toBeLessThan(TOLERANCE)
    const custom = await solvePcg(op, b, { preconditioner: (r, z) => { z.set(r) } })
    expect(relativeResidual(op, custom.x, b)).toBeLessThan(TOLERANCE)
  })

  it('runs an operator with no diagonal unpreconditioned', async () => {
    const m = laplacian1d(30)
    const op = { size: 30, apply: (/** @type {Float64Array} */ x, /** @type {Float64Array} */ out) => csrMultiply(m, x, out) }
    const b = randomVector(30, random(6))
    const result = await solvePcg(op, b)
    expect(relativeResidual(op, result.x, b)).toBeLessThan(TOLERANCE)
  })
})

describe('solvePcg: progress, cancellation and the result buffer', () => {
  it('reports progress as a fraction from 0 to 1, ending at 1', async () => {
    const op = csrOperator(laplacian1d(100))
    /** @type {number[]} */
    const fractions = []
    const result = await solvePcg(op, randomVector(100, random(7)), { sliceMs: 0, onProgress: (f) => fractions.push(f) })
    expect(result.converged).toBe(true)
    expect(fractions.length).toBeGreaterThan(1)
    for (const f of fractions) {
      expect(f).toBeGreaterThanOrEqual(0)
      expect(f).toBeLessThanOrEqual(1)
    }
    expect(fractions.at(-1)).toBe(1)
  })

  it('stops mid-solve when the signal is aborted, keeping the iterate reached', async () => {
    const op = csrOperator(laplacian1d(2000))
    const controller = new AbortController()
    const result = await solvePcg(op, randomVector(2000, random(8)), {
      sliceMs: 0,
      signal: controller.signal,
      onProgress: (_f, state) => { if (state.iterations >= 5) controller.abort() },
    })
    expect(result.reason).toBe('cancelled')
    expect(result.converged).toBe(false)
    expect(result.iterations).toBe(5)
    expect(result.x.length).toBe(2000)
  })

  it('hears a cancel that arrives as a separate task, as a worker message would', async () => {
    const op = csrOperator(laplacian1d(4000))
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 0)
    const result = await solvePcg(op, randomVector(4000, random(9)), { sliceMs: 0, signal: controller.signal })
    expect(result.reason).toBe('cancelled')
    expect(result.iterations).toBeLessThan(4000)
  })

  it('does nothing for a signal already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const result = await solvePcg(csrOperator(laplacian1d(10)), randomVector(10, random(10)), { signal: controller.signal })
    expect(result.reason).toBe('cancelled')
    expect(result.iterations).toBe(0)
  })

  it('allocates nothing per iteration: apply sees the same few buffers throughout', async () => {
    const m = laplacian1d(80)
    const seen = new Set()
    let calls = 0
    const op = { size: 80, apply: (/** @type {Float64Array} */ x, /** @type {Float64Array} */ out) => { seen.add(x); seen.add(out); calls++; csrMultiply(m, x, out) }, diagonal: () => new Float64Array(80).fill(2) }
    await solvePcg(op, randomVector(80, random(11)))
    expect(calls).toBeGreaterThan(10)
    expect(seen.size).toBeLessThanOrEqual(3)
  })

  it('returns x in a buffer of its own, which transfers without a copy', async () => {
    const n = 64
    const result = await solvePcg(csrOperator(laplacian1d(n)), randomVector(n, random(12)))
    expect(result.x.byteOffset).toBe(0)
    expect(result.x.buffer.byteLength).toBe(n * 8)
    const expected = [...result.x]
    const moved = structuredClone(result.x, { transfer: [result.x.buffer] })
    expect(result.x.length).toBe(0) // detached: the bytes moved, not copied
    expect([...moved]).toEqual(expected)
  })
})

describe('linalg modules are worker-safe', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const name of ['csr.js', 'dense.js', 'pcg.js']) {
    it(`${name} imports only its siblings and touches no Node, DOM or framework global`, () => {
      const source = readFileSync(join(here, name), 'utf8')
      const imports = [...source.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1])
      for (const spec of imports) expect(spec).toMatch(/^\.\/[a-z]+\.js$/)
      expect(source).not.toMatch(/\b(require\(|process\.|window\.|document\.)/)
    })
  }
})
