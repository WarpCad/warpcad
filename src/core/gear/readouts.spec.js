// SPDX-License-Identifier: AGPL-3.0-or-later
// TODO/ui-057: the derived numbers the Inspector reads out.
import { describe, expect, it } from 'vitest'

import { evaluateOp } from '../kernel/index.js'
import { boundsOf } from '../kernel/group.js'
import { GEAR_UI } from './catalogue.js'
import { gearReadouts } from './readouts.js'

/** @param {ReturnType<typeof gearReadouts>} readouts */
const values = (readouts) => Object.fromEntries((readouts?.rows ?? []).map((row) => [row.key, row.value]))

describe('gearReadouts', () => {
  it('reads the documented example: 36 teeth at module 1.4 is a 50.4 mm pitch circle', () => {
    const read = values(gearReadouts('gear.spur', { teeth: 36, moduleMm: 1.4, thicknessMm: 8, boreMm: 4 }))
    expect(read.pitchDiameter).toBe('50.4 mm')
    expect(read.outsideDiameter).toBe('53.2 mm')
    expect(read.rootDiameter).toBe('46.9 mm')
  })

  it('agrees with the built solid to 0.01 mm: the outside diameter is its X extent', () => {
    const params = { ...GEAR_UI['gear.spur'].defaults }
    const [min, max] = boundsOf(evaluateOp('gear.spur', params))
    const read = gearReadouts('gear.spur', params)
    const outside = read?.rows.find((row) => row.key === 'outsideDiameter')
    expect(max[0] - min[0]).toBeCloseTo(Number(outside?.mm), 2)
  })

  it('warns about undercut only when the generator reports it', () => {
    expect(gearReadouts('gear.spur', { teeth: 24, moduleMm: 2, thicknessMm: 8 })?.warnings).toEqual([])
    const few = gearReadouts('gear.spur', { teeth: 10, moduleMm: 2, thicknessMm: 8 })
    expect(few?.warnings).toHaveLength(1)
    expect(few?.warnings[0]).toMatch(/^Undercut/)
  })

  it('reads a pair’s centre distance and ratio', () => {
    const read = values(gearReadouts('gear.pair', { driveTeeth: 24, pinionTeeth: 18, moduleMm: 2, thicknessMm: 8 }))
    expect(read.centreDistance).toBe('42 mm')
    expect(read.ratio).toBe('24 : 18 (1.333 : 1)')
    expect(read.drivePitchDiameter).toBe('48 mm')
    expect(read.pinionPitchDiameter).toBe('36 mm')
  })

  it('reads one gear of a pair when that part is selected', () => {
    const params = { driveTeeth: 24, pinionTeeth: 18, moduleMm: 2, thicknessMm: 8 }
    expect(values(gearReadouts('gear.pair', params, 'pinion')).pitchDiameter).toBe('36 mm')
    expect(values(gearReadouts('gear.pair', params, 'drive')).pitchDiameter).toBe('48 mm')
  })

  it('reads a worm wheel’s centre distance and ratio to its worm', () => {
    const read = values(gearReadouts('gear.wormWheel', GEAR_UI['gear.wormWheel'].defaults))
    expect(read.centreDistance).toBe('38 mm')
    expect(read.ratio).toBe('30 : 1')
  })

  it('reads a planetary set’s ring, planet circle and three ratios (TODO/core-049)', () => {
    const read = values(gearReadouts('gear.planetary', GEAR_UI['gear.planetary'].defaults))
    expect(read.ringTeeth).toBe('48')
    expect(read.carrierRadius).toBe('30 mm')
    expect(read.ratioRingFixed).toBe('5 : 1')
    expect(read.ratioCarrierFixed).toBe('4 : 1, reversed')
    expect(read.ratioSunFixed).toBe('1.25 : 1')
    expect(read.planetCounts).toBe('2, 3 or 4')
  })

  it('reads each part of a planetary set', () => {
    const params = GEAR_UI['gear.planetary'].defaults
    expect(values(gearReadouts('gear.planetary', params, 'sun')).pitchDiameter).toBe('24 mm')
    expect(values(gearReadouts('gear.planetary', params, 'planet-3')).pitchDiameter).toBe('36 mm')
    expect(values(gearReadouts('gear.planetary', params, 'ring')).pitchDiameter).toBe('96 mm')
    expect(values(gearReadouts('gear.planetary', params, 'pins')).pinDiameter).toBe('3 mm')
    expect(values(gearReadouts('gear.planetary', params, 'carrier')).plateDiameter).toBe('90 mm')
  })

  it('warns about undercut on whichever of the sun and planets has too few teeth', () => {
    const params = GEAR_UI['gear.planetary'].defaults
    // With the default root clearance a 20° gear is undercut below 22 teeth.
    expect(gearReadouts('gear.planetary', params)?.warnings).toEqual([
      expect.stringMatching(/^Undercut on the sun/),
      expect.stringMatching(/^Undercut on the planets/),
    ])
    expect(gearReadouts('gear.planetary', { ...params, sunTeeth: 24, planetTeeth: 24 })?.warnings).toEqual([])
  })

  it.each(Object.keys(GEAR_UI))('%s has readouts at its row defaults', (op) => {
    const read = gearReadouts(op, GEAR_UI[op].defaults)
    expect(read?.rows.length).toBeGreaterThan(0)
    for (const row of read?.rows ?? []) expect(row.value).not.toMatch(/NaN|Infinity|undefined/)
  })

  it('is null for anything that is not a gear, and for params that cannot make one', () => {
    expect(gearReadouts('hardware.bolt', {})).toBeNull()
    expect(gearReadouts('gear.spur', { teeth: 2, moduleMm: 2 })).toBeNull()
    expect(gearReadouts('gear.spur', {})).toBeNull()
  })
})
