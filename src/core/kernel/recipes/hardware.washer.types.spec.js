// SPDX-License-Identifier: AGPL-3.0-or-later
// `hardware.washer`'s and `hardware.nut`'s `type` (TODO/core-095): a split washer, a disc spring
// and a nyloc nut, while a record saved without `type` expands exactly as before.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { isGroup } from '../group.js'
import { evaluateOp, expand } from '../index.js'
import { nylocNutSpecs } from '../tables/nut-specs.js'
import { discSpringSpecs, splitWasherSpecs } from '../tables/spring-washer-specs.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'

const { measurements } = modeling

/**
 * @param {string} op
 * @param {Record<string, unknown>} params
 * @param {string} part
 */
function partOf(op, params, part) {
  const value = evaluateOp(op, params)
  if (!isGroup(value)) throw new Error('expected a Group')
  return /** @type {import('@jscad/modeling').geometries.geom3.Geom3} */ (value.parts[part])
}

describe('a saved washer or nut with no type builds as before', () => {
  it('washer: the same records as type plain, and the pre-core-095 shape', () => {
    expect(expand('hardware.washer', { spec: 'm6', fit: 'loose' })).toEqual(expand('hardware.washer', { spec: 'm6', fit: 'loose', type: 'plain' }))
    const records = expand('hardware.washer', { spec: 'm6' })
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ id: 'washer', op: 'primitive.tube', params: { diameter: 12, innerDiameter: 6.4, height: 1.6 }, name: 'washer' })
  })
  it('nut: the same record as type hex', () => {
    expect(expand('hardware.nut', { spec: 'm4', fit: 'loose' })).toEqual(expand('hardware.nut', { spec: 'm4', fit: 'loose', type: 'hex' }))
  })
})

describe('split and disc washers', () => {
  it('a split washer is the DIN 127 B ring, flat, less a slot one section thick', () => {
    const row = splitWasherSpecs.m5
    const washer = partOf('hardware.washer', { spec: 'm5', type: 'split' }, 'washer')
    const ring = (Math.PI / 4) * (row.odMm ** 2 - row.idMm ** 2) * row.thicknessMm
    const v = measurements.measureVolume(washer)
    expect(v).toBeLessThan(ring)
    expect(v).toBeGreaterThan(0.9 * ring)
    const [min, max] = measurements.measureBoundingBox(washer)
    expect(max[2] - min[2]).toBeCloseTo(row.thicknessMm, 6)
    expect(openEdgesOf(makeWatertight(washer)).openEdges).toBe(0)
  })
  it('a disc spring is the DIN 2093 disc, flat', () => {
    const row = discSpringSpecs.m5
    const [min, max] = measurements.measureBoundingBox(partOf('hardware.washer', { spec: 'm5', type: 'disc' }, 'washer'))
    expect(max[0] - min[0]).toBeCloseTo(row.odMm, 1)
    expect(max[2] - min[2]).toBeCloseTo(row.thicknessMm, 6)
  })
  it('refuses an unknown type, and a size its table lacks, by name', () => {
    expect(() => expand('hardware.washer', { spec: 'm5', type: 'wave' })).toThrow(/unknown type "wave"/)
    expect(() => expand('hardware.washer', { spec: 'm2', type: 'disc' })).toThrow(/unknown disc spec "m2"/)
  })
})

describe('nyloc nuts', () => {
  it('are the hexagon at the ISO 10511 height', () => {
    const [record] = expand('hardware.nut', { spec: 'm5', fit: 'close', type: 'nyloc' })
    expect(record.params?.height).toBe(nylocNutSpecs.m5.heightMm)
    expect(() => expand('hardware.nut', { spec: 'm2', fit: 'close', type: 'nyloc' })).toThrow(/unknown nyloc spec "m2"/)
    expect(() => expand('hardware.nut', { spec: 'm5', fit: 'close', type: 'wing' })).toThrow(/unknown type "wing"/)
  })
})
