// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { describe, expect, it } from 'vitest'

import { hullOf } from './hydrostatics.js'
import { simplifyLoops, waterlineLoopsOf } from './waterline.js'

const { primitives, booleans, transforms } = modeling

/** A box 400 x 120 x 60, keel on z = 0, centred on x and y. */
/** @param {[number, number, number]} [size] @param {[number, number, number]} [at] */
const box = (size = [400, 120, 60], at = [0, 0, 30]) => transforms.translate(at, primitives.cuboid({ size }))

/** @param {any} geometry */
const hullOfBody = (geometry) => /** @type {any} */ (hullOf(geometry)).hull

describe('waterlineLoopsOf (TODO/ai-083)', () => {
  it('cuts a box at a level plane into one closed rectangle at that height', () => {
    const loops = waterlineLoopsOf(hullOfBody(box()), [0, 0, 1], 25)
    expect(loops).toHaveLength(1)
    const loop = loops[0]
    expect(loop[0]).toEqual(loop[loop.length - 1])
    for (const point of loop) expect(point[2]).toBeCloseTo(25, 9)
    expect(Math.max(...loop.map((p) => p[0]))).toBeCloseTo(200, 9)
    expect(Math.min(...loop.map((p) => p[1]))).toBeCloseTo(-60, 9)
  })

  it('follows a tilted plane: the height changes along the length by the slope', () => {
    const slope = 0.05
    /** @type {[number, number, number]} */
    const normal = [-slope, 0, 1]
    // The offset is for the unit normal: (z - slope x) / |n| = 25.
    const loops = waterlineLoopsOf(hullOfBody(box()), normal, 25)
    const loop = loops[0]
    for (const [x, , z] of loop) expect(z).toBeCloseTo(25 * Math.hypot(...normal) + slope * x, 6)
  })

  it('gives nothing when the plane misses the hull', () => {
    expect(waterlineLoopsOf(hullOfBody(box()), [0, 0, 1], 80)).toEqual([])
    expect(waterlineLoopsOf(hullOfBody(box()), [0, 0, 1], -5)).toEqual([])
  })

  it('drops the inner wall of a tray open at the deck and keeps the outline', () => {
    const tray = booleans.subtract(box(), box([380, 100, 60], [0, 0, 35]))
    const loops = waterlineLoopsOf(hullOfBody(tray), [0, 0, 1], 25)
    expect(loops).toHaveLength(1)
    expect(Math.max(...loops[0].map((p) => p[0]))).toBeCloseTo(200, 9)
  })

  it('keeps both hulls of a catamaran', () => {
    const twin = booleans.union(box([400, 40, 60], [0, -100, 30]), box([400, 40, 60], [0, 100, 30]))
    expect(waterlineLoopsOf(hullOfBody(twin), [0, 0, 1], 25)).toHaveLength(2)
  })
})

describe('simplifyLoops (TODO/ai-087)', () => {
  /** A closed circle of `count` points, radius 100. */
  const circle = (/** @type {number} */ count) =>
    /** @type {[number, number, number][]} */ (Array.from({ length: count + 1 }, (_, i) => {
      const a = (2 * Math.PI * (i % count)) / count
      return [100 * Math.cos(a), 100 * Math.sin(a), 7]
    }))
  /** Distance from a point to the nearest segment of a polyline. */
  const distance = (/** @type {number[]} */ p, /** @type {number[][]} */ line) =>
    Math.min(...line.slice(1).map((b, i) => {
      const a = line[i]
      const ab = a.map((v, k) => b[k] - v)
      const ap = a.map((v, k) => p[k] - v)
      const t = Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)))
      return Math.hypot(...ap.map((v, k) => v - t * ab[k]))
    }))

  it('keeps every dropped point within the tolerance, and the loop closed', () => {
    const [out] = simplifyLoops([circle(2000)], { toleranceMm: 0.1, maxPoints: 240 })
    expect(out.length).toBeLessThanOrEqual(240)
    expect(out[0]).toEqual(out[out.length - 1])
    for (const point of circle(2000)) expect(distance(point, out)).toBeLessThanOrEqual(0.1 + 1e-9)
  })

  it('widens the tolerance until the points fit the budget', () => {
    const loops = simplifyLoops([circle(4000), circle(4000)], { toleranceMm: 0.001, maxPoints: 100 })
    expect(loops).toHaveLength(2)
    expect(loops[0].length + loops[1].length).toBeLessThanOrEqual(100)
    for (const loop of loops) expect(loop.length).toBeGreaterThanOrEqual(4)
  })

  it('drops the points along a straight side and keeps the corners', () => {
    const square = /** @type {[number, number, number][]} */ ([[0, 0, 0], [5, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 0]])
    expect(simplifyLoops([square], { toleranceMm: 0.1, maxPoints: 240 })[0]).toEqual([[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 0]])
  })

  it('leaves degenerate loops alone: empty, one point, coincident points', () => {
    expect(simplifyLoops([], { toleranceMm: 0.1, maxPoints: 10 })).toEqual([])
    expect(simplifyLoops([[[1, 2, 3]]], { toleranceMm: 0.1, maxPoints: 10 })).toEqual([[[1, 2, 3]]])
    const same = /** @type {[number, number, number][]} */ ([[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]])
    expect(simplifyLoops([same], { toleranceMm: 0.1, maxPoints: 10 })[0].length).toBeLessThanOrEqual(5)
  })
})
