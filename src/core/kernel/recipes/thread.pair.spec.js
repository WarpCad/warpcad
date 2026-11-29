// SPDX-License-Identifier: AGPL-3.0-or-later
// `thread.pair` (TODO/ui-080): a threaded rod and the cutter that taps its mate, from one
// record, placed clear of each other.
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { ThreadParameterError } from '../../thread/profile.js'
import { exportSolidsOf, isGroup } from '../group.js'
import { evaluateOp, expand } from '../index.js'
import { drillPartsOf, registry } from '../registry.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'

vi.setConfig({ testTimeout: 60_000 })

const { measurements } = modeling

const PARAMS = Object.freeze({ size: 'm6', lengthMm: 10 })

/** @param {Record<string, unknown>} params */
function pairOf(params) {
  const value = evaluateOp('thread.pair', params)
  if (!isGroup(value)) throw new Error('expected a Group')
  return value
}

describe('thread.pair', () => {
  it('builds a `rod` and a `hole` of the same thread', () => {
    expect(Object.keys(pairOf(PARAMS).parts)).toEqual(['rod', 'hole'])
    const records = expand('thread.pair', PARAMS)
    const rod = records.find((record) => record.id === 'rod')
    const cutter = records.find((record) => record.id === 'cutter')
    expect(cutter?.params).toEqual({ ...rod?.params, side: 'internal' })
  })

  it('is exactly the lone rod and the lone cutter, the cutter moved along +X clear of the rod', () => {
    const group = pairOf(PARAMS)
    const rod = /** @type {any} */ (evaluateOp('thread.rod', PARAMS))
    const hole = /** @type {any} */ (evaluateOp('thread.hole', PARAMS))
    expect(measurements.measureVolume(/** @type {any} */ (group.parts.rod))).toBeCloseTo(measurements.measureVolume(rod.parts.rod), 6)
    expect(measurements.measureVolume(/** @type {any} */ (group.parts.hole))).toBeCloseTo(measurements.measureVolume(hole.parts.hole), 6)
    const [, rodMax] = measurements.measureBoundingBox(/** @type {any} */ (group.parts.rod))
    const [holeMin] = measurements.measureBoundingBox(/** @type {any} */ (group.parts.hole))
    expect(holeMin[0] - rodMax[0]).toBeGreaterThan(3)
  })

  it('colours the cutter translucent in the pair and alone, and not the rod', () => {
    const group = pairOf(PARAMS)
    expect(group.colors.hole.alpha).toBeLessThan(1)
    expect(group.colors.rod).toBeUndefined()
    const hole = /** @type {any} */ (evaluateOp('thread.hole', PARAMS))
    expect(hole.colors.hole.alpha).toBeLessThan(1)
  })

  it('exports as two closed shells', () => {
    const solids = exportSolidsOf(pairOf(PARAMS))
    expect(solids).toHaveLength(2)
    for (const { solid } of solids) expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
    expect(registry['thread.pair'].separateParts).toBe(true)
  })

  it('keeps the pair when only its `hole` part cuts', () => {
    expect(drillPartsOf('thread.pair')).toEqual(['hole'])
  })

  it('refuses a bad param by its own name', () => {
    expect(() => expand('thread.pair', { ...PARAMS, pitch: 1 })).toThrow(ThreadParameterError)
    expect(() => expand('thread.pair', { ...PARAMS, pitch: 1 })).toThrow(/^thread\.pair: unknown param "pitch"/)
  })

  it('takes size `custom` with its own diameter and pitch', () => {
    const [rod] = expand('thread.pair', { size: 'custom', series: 'coarse', majorDiameterMm: 11, pitchMm: 1.5, lengthMm: 8 })
    expect(rod.params).toMatchObject({ majorDiameterMm: 11, pitchMm: 1.5 })
  })
})
