// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'

import { DECIMATION_METHOD, decimateSurface } from './decimate.js'
import { extractSurface } from './extract.js'

/** @typedef {[number, number, number]} Dims */

/**
 * @param {Dims} dims
 * @param {(i: number, j: number, k: number) => number} value
 * @returns {Float64Array}
 */
function fieldOf(dims, value) {
  const [nx, ny, nz] = dims
  const field = new Float64Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[i + nx * (j + ny * k)] = value(i, j, k)
  return field
}

/**
 * The surface of a cell field, as `extractSurface` gives it.
 *
 * @param {Dims} dims
 * @param {(i: number, j: number, k: number) => number} value
 * @param {number} [cellSizeMm]
 */
function surfaceOf(dims, value, cellSizeMm = 1) {
  const surface = extractSurface({ field: fieldOf(dims, value), dims, originMm: [0, 0, 0], cellSizeMm })
  if (!surface.ok) throw new Error(surface.reason)
  return { positions: surface.positions, indices: surface.indices }
}

/**
 * Every directed edge used once and its reverse once: closed, manifold, consistently oriented.
 *
 * @param {Uint32Array} indices
 * @returns {number} Edges that break it.
 */
function badEdges(indices) {
  /** @type {Map<string, number>} */
  const directed = new Map()
  for (let t = 0; t < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const key = `${indices[t + c]},${indices[t + ((c + 1) % 3)]}`
      directed.set(key, (directed.get(key) ?? 0) + 1)
    }
  }
  let bad = 0
  for (const [key, count] of directed) {
    const [a, b] = key.split(',')
    if (count !== 1 || directed.get(`${b},${a}`) !== 1) bad += 1
  }
  return bad
}

/**
 * @param {ArrayLike<number>} positions
 * @param {ArrayLike<number>} indices
 * @returns {number} Signed volume, mm³.
 */
function volumeOf(positions, indices) {
  let six = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3
    const b = indices[t + 1] * 3
    const c = indices[t + 2] * 3
    six +=
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) -
      positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c]) +
      positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
  }
  return six / 6
}

/**
 * The distance from a point to a triangle, mm (Ericson, Real-Time Collision Detection §5.1.5).
 *
 * @param {number[]} p
 * @param {number[]} a
 * @param {number[]} b
 * @param {number[]} c
 */
function pointTriangleDistance(p, a, b, c) {
  const sub = (/** @type {number[]} */ u, /** @type {number[]} */ v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
  const dot = (/** @type {number[]} */ u, /** @type {number[]} */ v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const along = (/** @type {number[]} */ o, /** @type {number[]} */ d, /** @type {number} */ t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]
  const ab = sub(b, a)
  const ac = sub(c, a)
  const ap = sub(p, a)
  const d1 = dot(ab, ap)
  const d2 = dot(ac, ap)
  /** @type {number[]} */
  let q
  if (d1 <= 0 && d2 <= 0) q = a
  else {
    const bp = sub(p, b)
    const d3 = dot(ab, bp)
    const d4 = dot(ac, bp)
    if (d3 >= 0 && d4 <= d3) q = b
    else {
      const vc = d1 * d4 - d3 * d2
      if (vc <= 0 && d1 >= 0 && d3 <= 0) q = along(a, ab, d1 / (d1 - d3))
      else {
        const cp = sub(p, c)
        const d5 = dot(ab, cp)
        const d6 = dot(ac, cp)
        if (d6 >= 0 && d5 <= d6) q = c
        else {
          const vb = d5 * d2 - d1 * d6
          if (vb <= 0 && d2 >= 0 && d6 <= 0) q = along(a, ac, d2 / (d2 - d6))
          else {
            const va = d3 * d6 - d5 * d4
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) q = along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)))
            else {
              const denom = 1 / (va + vb + vc)
              const v = vb * denom
              const w = vc * denom
              q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]
            }
          }
        }
      }
    }
  }
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

/**
 * The farthest any vertex of `mesh` lies from the surface of `reference`, mm.
 *
 * @param {{ positions: ArrayLike<number> }} mesh
 * @param {{ positions: ArrayLike<number>, indices: ArrayLike<number> }} reference
 */
function farthestFrom(mesh, reference) {
  let worst = 0
  const { positions, indices } = reference
  /** @param {number} v */
  const at = (v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]]
  for (let v = 0; v < mesh.positions.length / 3; v++) {
    const p = [mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]]
    let nearest = Infinity
    for (let t = 0; t < indices.length; t += 3) nearest = Math.min(nearest, pointTriangleDistance(p, at(indices[t]), at(indices[t + 1]), at(indices[t + 2])))
    worst = Math.max(worst, nearest)
  }
  return worst
}

/**
 * The centroid and the edge midpoints of every face, as a point list.
 *
 * @param {{ positions: ArrayLike<number>, indices: ArrayLike<number> }} mesh
 * @returns {{ positions: number[] }}
 */
function facePoints(mesh) {
  /** @type {number[]} */
  const points = []
  const { positions, indices } = mesh
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
    for (let axis = 0; axis < 3; axis++) points.push((positions[a + axis] + positions[b + axis] + positions[c + axis]) / 3)
    for (const [p, q] of [[a, b], [b, c], [c, a]]) for (let axis = 0; axis < 3; axis++) points.push((positions[p + axis] + positions[q + axis]) / 2)
  }
  return { positions: points }
}

describe('decimateSurface: quadric edge collapse held to a distance', () => {
  it('names its method', () => {
    expect(DECIMATION_METHOD).toMatch(/quadric edge collapse/i)
    expect(DECIMATION_METHOD).toMatch(/Garland/)
  })

  it('a block’s flat faces collapse to a handful of triangles; it stays closed, oriented and the same volume', () => {
    // A 6 × 4 × 3 block of cells: flat faces, chamfered edges and corners.
    const surface = surfaceOf([6, 4, 3], () => 1)
    const before = surface.indices.length / 3
    const volume = volumeOf(surface.positions, surface.indices)
    const result = decimateSurface(surface, { toleranceMm: 0.25 })
    expect(result.trianglesBefore).toBe(before)
    expect(result.trianglesAfter).toBe(result.indices.length / 3)
    expect(result.trianglesAfter).toBeLessThan(before / 3)
    expect(badEdges(result.indices)).toBe(0)
    expect(volumeOf(result.positions, result.indices)).toBeCloseTo(volume, 6)
    expect(result.volumeMm3).toBeCloseTo(volume, 6)
    expect(result.positions).toBeInstanceOf(Float64Array)
    expect(result.indices).toBeInstanceOf(Uint32Array)
    expect(result.vertexCount).toBe(result.positions.length / 3)
  })

  it('a curved part (a ball of cells): fewer triangles, closed, and no vertex farther than the tolerance from the surface it came from', () => {
    const r = 5.5
    const dims = /** @type {Dims} */ ([12, 12, 12])
    const surface = surfaceOf(dims, (i, j, k) => ((i - 5.5) ** 2 + (j - 5.5) ** 2 + (k - 5.5) ** 2 <= r * r ? 1 : 0))
    const tolerance = 0.25
    const result = decimateSurface(surface, { toleranceMm: tolerance })
    expect(result.trianglesAfter).toBeLessThan(surface.indices.length / 3)
    expect(badEdges(result.indices)).toBe(0)
    expect(farthestFrom(result, surface)).toBeLessThanOrEqual(tolerance + 1e-9)
    // Every vertex is an original one (a half-edge collapse), so measure the faces too: their
    // centroids and edge midpoints.
    expect(farthestFrom(facePoints(result), surface)).toBeLessThanOrEqual(tolerance + 1e-9)
    const volume = volumeOf(surface.positions, surface.indices)
    expect(Math.abs(result.volumeMm3 - volume) / volume).toBeLessThan(0.02)
  })

  it('a tolerance of zero removes only what changes nothing: coplanar triangles', () => {
    const surface = surfaceOf([4, 4, 1], () => 1)
    const result = decimateSurface(surface, { toleranceMm: 0 })
    expect(badEdges(result.indices)).toBe(0)
    expect(farthestFrom(result, surface)).toBeCloseTo(0, 9)
    expect(result.volumeMm3).toBeCloseTo(volumeOf(surface.positions, surface.indices), 9)
  })

  it('a part with a hole through it keeps the hole (the genus is not collapsed away)', () => {
    // A 5 × 5 × 2 plate with a 1 × 1 hole through the middle.
    const surface = surfaceOf([5, 5, 2], (i, j) => (i === 2 && j === 2 ? 0 : 1))
    const result = decimateSurface(surface, { toleranceMm: 10 })
    expect(badEdges(result.indices)).toBe(0)
    // Euler characteristic V − E + F = 2 − 2g: a torus is 0.
    const faces = result.indices.length / 3
    const edges = (faces * 3) / 2
    expect(result.vertexCount - edges + faces).toBe(0)
  })

  it('a large tolerance never collapses a closed part below four faces, and it stays closed and oriented', () => {
    const surface = surfaceOf([3, 3, 3], () => 1)
    const result = decimateSurface(surface, { toleranceMm: 1e6 })
    expect(result.trianglesAfter).toBeGreaterThanOrEqual(4)
    expect(badEdges(result.indices)).toBe(0)
  })

  it('leaves an empty mesh empty and refuses a bad tolerance', () => {
    const empty = decimateSurface({ positions: new Float64Array(0), indices: new Uint32Array(0) }, { toleranceMm: 1 })
    expect(empty.trianglesAfter).toBe(0)
    expect(empty.volumeMm3).toBe(0)
    expect(() => decimateSurface({ positions: new Float64Array(0), indices: new Uint32Array(0) }, { toleranceMm: -1 })).toThrow(RangeError)
    expect(() => decimateSurface({ positions: new Float64Array(0), indices: new Uint32Array(0) }, { toleranceMm: Number.NaN })).toThrow(RangeError)
  })

  it('leaves a tetrahedron, the least closed mesh there is, as it is', () => {
    const positions = new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])
    const indices = new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3])
    const result = decimateSurface({ positions, indices }, { toleranceMm: 0.1 })
    expect(result.trianglesAfter).toBe(4)
    expect(result.volumeMm3).toBeCloseTo(1 / 6, 12)
  })
})

describe('decimateSurface: a kept plane is kept (TODO/FIND-core-153)', () => {
  /** A slab whose top at z = 2 has one corner cell a hair lower, well inside the tolerance. */
  function slab() {
    const { positions, indices } = surfaceOf([6, 6, 2], () => 1)
    const moved = Float64Array.from(positions)
    // Every vertex round the top's rim (the chamfer's foot, z = 1.5) brought up to 0.05 under the top.
    for (let v = 2; v < moved.length; v += 3) if (moved[v] === 1.5) moved[v] = 1.95
    return { positions: moved, indices }
  }
  /** Area of the faces lying in z = 2. @param {{ positions: ArrayLike<number>, indices: ArrayLike<number> }} mesh */
  function topArea({ positions, indices }) {
    let area = 0
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => 3 * indices[t + k])
      if ([a, b, c].some((o) => positions[o + 2] !== 2)) continue
      area += Math.abs((positions[b] - positions[a]) * (positions[c + 1] - positions[a + 1]) - (positions[b + 1] - positions[a + 1]) * (positions[c] - positions[a])) / 2
    }
    return area
  }

  it('without it a shallow chamfer pulls the flat face off its plane; with it the face keeps its plane and its area', () => {
    const start = slab()
    const before = topArea(start)
    expect(before).toBeGreaterThan(20)
    const loose = decimateSurface(start, { toleranceMm: 0.25 })
    expect(topArea(loose)).toBeLessThan(before - 1)
    const kept = decimateSurface(start, { toleranceMm: 0.25, planes: [[], [], [2]] })
    expect(topArea(kept)).toBeGreaterThanOrEqual(before - 1e-9)
    expect(badEdges(kept.indices)).toBe(0)
    expect(kept.trianglesAfter).toBeLessThan(kept.trianglesBefore)
  })
})

/** What the code with a `Set` a neighbour list cut from the lumpy plate. */
const GOLDEN = { trianglesBefore: 5032, trianglesAfter: 698, hash: 3912382368 }

describe('decimateSurface: its working memory is reused, not thrown away (TODO/perf-016)', () => {
  // A plate with a regular pattern of holes and steps: many collapses, many refused ones, and ties in cost.
  const lumpy = () => surfaceOf([14, 12, 6], (i, j, k) => ((i % 5 === 2 && j % 4 === 1) || k > 2 + (((i >> 2) + (j >> 2)) % 3) ? 0 : 1))

  it('empties no Set per candidate collapse: each new table is garbage WebKit can leave for gigabytes', () => {
    const surface = lumpy()
    const cleared = vi.spyOn(Set.prototype, 'clear')
    try {
      const result = decimateSurface(surface, { toleranceMm: 0.25 })
      expect(result.trianglesBefore - result.trianglesAfter).toBeGreaterThan(500)
      expect(cleared.mock.calls.length).toBeLessThanOrEqual(1)
    } finally {
      cleared.mockRestore()
    }
  })

  it('cuts the same surface to the bit, ties in cost taken in the same order', () => {
    const { positions, indices, trianglesBefore, trianglesAfter } = decimateSurface(lumpy(), { toleranceMm: 0.25 })
    let hash = 2166136261
    for (const byte of new Uint8Array(positions.buffer)) hash = Math.imul(hash ^ byte, 16777619) >>> 0
    for (const byte of new Uint8Array(indices.buffer)) hash = Math.imul(hash ^ byte, 16777619) >>> 0
    expect({ trianglesBefore, trianglesAfter, hash }).toEqual(GOLDEN)
  })
})
