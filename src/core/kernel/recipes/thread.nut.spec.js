// SPDX-License-Identifier: AGPL-3.0-or-later
// `thread.nut` (TODO/core-074): a hex or round collar with an internal thread, built as one
// walled stack of slices that carry a fixed outer loop and the twisting thread loop as a
// hole — no 3D boolean, so nothing for the kernel to leave open.
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { THREAD_PROFILES, ThreadParameterError } from '../../thread/profile.js'
import { exportSolidsOf, isGroup } from '../group.js'
import { evaluateOp, expand } from '../index.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'
import { NUT_PARAMS } from './thread.nut.js'
import { THREAD_PARAMS } from './thread.common.js'

vi.setConfig({ testTimeout: 60_000 })

const { booleans, measurements, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * @param {Record<string, unknown>} params
 * @returns {Geom3}
 */
function nutOf(params) {
  const value = evaluateOp('thread.nut', params)
  if (!isGroup(value)) throw new Error('expected a Group')
  expect(Object.keys(value.parts)).toEqual(['nut'])
  return /** @type {Geom3} */ (value.parts.nut)
}

/** @param {unknown} value */
function exportedOpenEdges(value) {
  let open = 0
  for (const { solid } of exportSolidsOf(/** @type {any} */ (value))) open += openEdgesOf(makeWatertight(solid)).openEdges
  return open
}

/**
 * @param {() => unknown} fn
 * @returns {Error & { param?: string }}
 */
function errorOf(fn) {
  try {
    fn()
  } catch (error) {
    return /** @type {Error} */ (error)
  }
  throw new Error('expected an error, nothing was thrown')
}

describe('thread.nut — params and records', () => {
  it('takes the thread params plus shape and widthMm', () => {
    expect(NUT_PARAMS).toEqual([...THREAD_PARAMS, 'shape', 'widthMm'])
  })

  it('a standard metric size takes its across-flats and height from the nut table (M6: 10 mm, 5.2 mm)', () => {
    const [record] = expand('thread.nut', { size: 'm6' })
    expect(record).toMatchObject({ id: 'nut', op: 'profile.thread', name: 'nut' })
    expect(record.params).toMatchObject({ side: 'internal', majorDiameterMm: 6, pitchMm: 1, lengthMm: 5.2, outer: { shape: 'hex', widthMm: 10 } })
  })

  it('an imperial size reads the same table under its hex key', () => {
    expect(expand('thread.nut', { size: '1/4' })[0].params).toMatchObject({ lengthMm: 5.56, outer: { widthMm: 11.113 } })
  })

  it('given values win over the table', () => {
    expect(expand('thread.nut', { size: 'm6', lengthMm: 8, widthMm: 12, shape: 'round' })[0].params).toMatchObject({
      lengthMm: 8,
      outer: { shape: 'round', widthMm: 12 },
    })
  })

  it('a custom thread with no table row needs widthMm and lengthMm, by name', () => {
    expect(errorOf(() => expand('thread.nut', { majorDiameterMm: 7, pitchMm: 1, lengthMm: 6 })).param).toBe('widthMm')
    expect(errorOf(() => expand('thread.nut', { majorDiameterMm: 7, pitchMm: 1, widthMm: 12 })).param).toBe('lengthMm')
  })

  it('refuses a wall too thin to print, and an unknown shape', () => {
    const thin = errorOf(() => expand('thread.nut', { size: 'm6', widthMm: 6.6 }))
    expect(thin).toBeInstanceOf(ThreadParameterError)
    expect(thin.param).toBe('widthMm')
    expect(thin.message).toMatch(/wall/)
    expect(errorOf(() => expand('thread.nut', { size: 'm6', shape: 'square' })).param).toBe('shape')
  })
})

describe('thread.nut — the solid', () => {
  it('a hex M6 nut: corners on ±X (across corners), flats on ±Y (across flats), lengthMm tall, centred', () => {
    const nut = nutOf({ size: 'm6' })
    const [min, max] = measurements.measureBoundingBox(nut)
    expect(max[0] - min[0]).toBeCloseTo(20 / Math.sqrt(3), 9)
    expect(max[1] - min[1]).toBeCloseTo(10, 9)
    expect(min[2]).toBeCloseTo(-2.6, 9)
    expect(max[2]).toBeCloseTo(2.6, 9)
  })

  it('is exactly the hex prism less the thread.hole cutter of the same params', () => {
    const params = { size: 'm6', lengthMm: 6, chamferMm: 0.4 }
    const nut = nutOf(params)
    const cutter = /** @type {Geom3} */ (/** @type {any} */ (evaluateOp('thread.hole', params)).parts.hole)
    const hexArea = (3 * Math.sqrt(3) * (10 / Math.sqrt(3)) ** 2) / 2
    expect(measurements.measureVolume(nut)).toBeCloseTo(hexArea * 6 - measurements.measureVolume(cutter), 6)
  })

  it('a round collar is a cylinder of widthMm less the cutter', () => {
    const nut = nutOf({ size: 'm8', shape: 'round', widthMm: 14, lengthMm: 6 })
    const [min, max] = measurements.measureBoundingBox(nut)
    expect(max[0] - min[0]).toBeCloseTo(14, 9)
    expect(exportedOpenEdges(evaluateOp('thread.nut', { size: 'm8', shape: 'round', widthMm: 14, lengthMm: 6 }))).toBe(0)
  })

  for (const profile of THREAD_PROFILES) {
    for (const hand of ['right', 'left']) {
      it(`${profile} ${hand}-hand, 1 and 3 starts, plain and chamfered: 0 open edges as exported`, () => {
        for (const starts of [1, 3]) {
          for (const chamferMm of [0, 0.4]) {
            const value = evaluateOp('thread.nut', { majorDiameterMm: 10, pitchMm: 1.5, lengthMm: 6, widthMm: 17, profile, hand, starts, chamferMm, segmentsPerTurn: 32 })
            expect(exportedOpenEdges(value), `${starts} starts, chamfer ${chamferMm}`).toBe(0)
          }
        }
      })
    }
  }

  it('fits the rod of the same params: ≈ 0 interference, and the half-pitch control interferes', () => {
    const params = { size: 'm6', lengthMm: 5, segmentsPerTurn: 24 }
    const nut = nutOf(params)
    const rod = /** @type {Geom3} */ (/** @type {any} */ (evaluateOp('thread.rod', { ...params, lengthMm: 7 })).parts.rod)
    const rodVolume = measurements.measureVolume(rod)
    expect(measurements.measureVolume(booleans.intersect(nut, rod))).toBeLessThan(1e-3 * rodVolume)
    const shifted = transforms.translate([0, 0, 0.5], rod)
    expect(measurements.measureVolume(booleans.intersect(nut, shifted))).toBeGreaterThan(0.02 * rodVolume)
  })
})
