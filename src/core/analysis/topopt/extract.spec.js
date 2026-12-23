// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { describe, expect, it, vi } from 'vitest'

import { flushOperands } from '../../kernel/flush.js'
import { makeWatertight, openEdgesOf } from '../../kernel/watertight.js'
import { extractSurface } from './extract.js'

// The core-111 unions below run the kernel's BSP booleans on a few thousand triangles.
vi.setConfig({ testTimeout: 30_000 })

const { booleans, measurements, primitives } = modeling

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
 * Every undirected edge of an indexed triangle mesh used by exactly two triangles, once each way:
 * closed, manifold and consistently oriented.
 *
 * @param {Uint32Array} indices
 * @returns {{ edges: number, bad: number }}
 */
function edgeUse(indices) {
  /** @type {Map<string, number>} */
  const directed = new Map()
  for (let t = 0; t < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const a = indices[t + c]
      const b = indices[t + ((c + 1) % 3)]
      const key = `${a},${b}`
      directed.set(key, (directed.get(key) ?? 0) + 1)
    }
  }
  let bad = 0
  for (const [key, count] of directed) {
    const [a, b] = key.split(',')
    if (count !== 1 || directed.get(`${b},${a}`) !== 1) bad += 1
  }
  return { edges: directed.size, bad }
}

/**
 * The signed volume enclosed by an indexed mesh (divergence theorem), mm³: positive when the
 * triangles face outward.
 *
 * @param {Float64Array} positions
 * @param {Uint32Array} indices
 */
function signedVolume(positions, indices) {
  let v = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3
    const b = indices[t + 1] * 3
    const c = indices[t + 2] * 3
    v +=
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) -
      positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c]) +
      positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
  }
  return v / 6
}

/** @param {Float64Array} positions */
function boundsOf(positions) {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let p = 0; p < positions.length; p += 3) {
    for (let d = 0; d < 3; d++) {
      lo[d] = Math.min(lo[d], positions[p + d])
      hi[d] = Math.max(hi[d], positions[p + d])
    }
  }
  return { lo, hi }
}

describe('extractSurface', () => {
  it('closes the surface around one solid cell, facing outward', () => {
    const surface = extractSurface({ field: Float64Array.of(1), dims: [1, 1, 1], originMm: [0, 0, 0], cellSizeMm: 2 })
    if (!surface.ok) throw new Error(surface.reason)
    expect(surface.triangleCount).toBeGreaterThan(0)
    expect(edgeUse(surface.indices).bad).toBe(0)
    const volume = signedVolume(surface.positions, surface.indices)
    expect(volume).toBeGreaterThan(0)
    expect(volume).toBeLessThan(8)
    expect(surface.volumeMm3).toBeCloseTo(volume, 9)
    expect(surface.openEdges).toBe(0)
  })

  it('puts a block’s flat faces on its cells’ outer faces, in document millimetres', () => {
    const dims = /** @type {Dims} */ ([3, 2, 2])
    const surface = extractSurface({ field: fieldOf(dims, () => 1), dims, originMm: [10, -5, 2], cellSizeMm: 0.5 })
    if (!surface.ok) throw new Error(surface.reason)
    const { lo, hi } = boundsOf(surface.positions)
    expect(lo[0]).toBeCloseTo(10, 12)
    expect(hi[0]).toBeCloseTo(11.5, 12)
    expect(lo[1]).toBeCloseTo(-5, 12)
    expect(hi[1]).toBeCloseTo(-4, 12)
    expect(lo[2]).toBeCloseTo(2, 12)
    expect(hi[2]).toBeCloseTo(3, 12)
    // The block is 1.5 × 1 × 1 = 1.5 mm³. Its edges are chamfered by legs of about half a cell, so
    // it loses at most (h / 2)² of cross-section along its 14 mm of edges.
    const h = 0.5
    expect(surface.volumeMm3).toBeGreaterThan(1.5 - 14 * (h / 2) ** 2)
    expect(surface.volumeMm3).toBeLessThan(1.5)
    expect(edgeUse(surface.indices).bad).toBe(0)
    expect(surface.openEdges).toBe(0)
  })

  it('stays manifold where two cells meet only along an edge or at a corner', () => {
    const dims = /** @type {Dims} */ ([2, 2, 2])
    for (const value of [
      (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => (i === j && k === 0 ? 1 : 0),
      (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => (i === j && j === k ? 1 : 0),
    ]) {
      const surface = extractSurface({ field: fieldOf(dims, value), dims, originMm: [0, 0, 0], cellSizeMm: 1 })
      if (!surface.ok) throw new Error(surface.reason)
      expect(edgeUse(surface.indices).bad).toBe(0)
      expect(signedVolume(surface.positions, surface.indices)).toBeGreaterThan(0)
      expect(surface.openEdges).toBe(0)
    }
  })

  it('stays closed on a grey field with samples exactly at the iso value', () => {
    const dims = /** @type {Dims} */ ([4, 3, 3])
    const field = fieldOf(dims, (i, j, k) => [0, 0.5, 1, 0.25, 0.75][(i * 7 + j * 3 + k) % 5])
    const surface = extractSurface({ field, dims, originMm: [0, 0, 0], cellSizeMm: 1 })
    if (!surface.ok) throw new Error(surface.reason)
    expect(edgeUse(surface.indices).bad).toBe(0)
    expect(surface.openEdges).toBe(0)
  })

  it('refuses a field with nothing above the iso value, and a field of the wrong length', () => {
    const empty = extractSurface({ field: new Float64Array(8), dims: [2, 2, 2], originMm: [0, 0, 0], cellSizeMm: 1 })
    expect(empty.ok).toBe(false)
    const wrong = extractSurface({ field: new Float64Array(7), dims: [2, 2, 2], originMm: [0, 0, 0], cellSizeMm: 1 })
    expect(wrong.ok).toBe(false)
  })

  it('hands back the repaired kernel solid of the same surface', () => {
    const dims = /** @type {Dims} */ ([2, 2, 1])
    const surface = extractSurface({ field: fieldOf(dims, () => 1), dims, originMm: [0, 0, 0], cellSizeMm: 1 })
    if (!surface.ok) throw new Error(surface.reason)
    expect(measurements.measureVolume(surface.geometry)).toBeCloseTo(surface.volumeMm3, 9)
    expect(openEdgesOf(surface.geometry).openEdges).toBe(0)
  })
})

describe('core-111 re-run: the extracted surface survives a union with the kept mounting faces', () => {
  // A mounting plate (cells i = 0, 4 × 4 mm) kept solid, and a 2 × 2 arm out to x = 6 mm: what a
  // lightened bracket looks like at its mounting face. The plate as the user drew it is a cuboid
  // whose x = 0 face is the mounting face; the extracted surface's own x = 0 face lies on it.
  const dims = /** @type {Dims} */ ([6, 4, 4])
  const field = fieldOf(dims, (i, j, k) => (i === 0 || (j >= 1 && j <= 2 && k >= 1 && k <= 2) ? 1 : 0))
  const extracted = extractSurface({ field, dims, originMm: [0, 0, 0], cellSizeMm: 1 })
  if (!extracted.ok) throw new Error(extracted.reason)
  const surface = extracted.geometry

  for (const [label, offsetMm, surfaceFirst] of /** @type {[string, number, boolean][]} */ ([
    ['flush, surface as base', 0, true],
    ['0.004 mm proud, surface as base', 0.004, true],
    ['0.004 mm proud, plate as base', 0.004, false],
    ['0.009 mm short, surface as base', -0.009, true],
  ])) {
    it(`${label}: watertight, with the plate's volume added once`, () => {
      const plate = primitives.cuboid({ size: [1, 4, 4], center: [0.5 - offsetMm, 2, 2] })
      const inputs = surfaceFirst ? [surface, plate] : [plate, surface]
      const union = booleans.union(flushOperands('union', inputs))
      expect(openEdgesOf(makeWatertight(union)).openEdges).toBe(0)
      const overlap = measurements.measureVolume(booleans.intersect(flushOperands('intersect', inputs)))
      const expected = measurements.measureVolume(surface) + measurements.measureVolume(plate) - overlap
      const volume = measurements.measureVolume(union)
      // The flush rule moves a face by under 0.01 mm over a 16 mm² face: at most 0.16 mm³.
      expect(Math.abs(volume - expected)).toBeLessThan(0.2)
      expect(volume).toBeGreaterThan(16)
      const [lo, hi] = measurements.measureBoundingBox(union)
      expect(Math.abs(lo[0])).toBeLessThan(0.01)
      expect(hi[0]).toBeCloseTo(6, 6)
    })
  }
})
