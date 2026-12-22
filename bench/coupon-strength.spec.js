// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import {
  GRAVITY,
  bendingStrengthMpa,
  median,
  orientationRatios,
  parseBreaks,
  report,
  sampleSd,
  summarise,
} from './coupon-strength.mjs'

/**
 * The script that turns the owner's break loads into bending strengths (`TODO/FIND-testing-076`).
 * Numerical code: explicit tolerances, and the degenerate rows (empty load, bad dimensions, no data).
 */

describe('bendingStrengthMpa', () => {
  it('is 3FL / (2 b h^2): 100 N on 60 x 10 x 4 is 56.25 MPa', () => {
    expect(bendingStrengthMpa(100, 60, 10, 4)).toBeCloseTo(56.25, 9)
  })

  it('doubles with the load and quarters with the height squared', () => {
    expect(bendingStrengthMpa(200, 60, 10, 4)).toBeCloseTo(112.5, 9)
    expect(bendingStrengthMpa(100, 60, 10, 8)).toBeCloseTo(56.25 / 4, 9)
  })

  it('returns NaN for a zero, negative or missing input', () => {
    expect(bendingStrengthMpa(0, 60, 10, 4)).toBeNaN()
    expect(bendingStrengthMpa(100, 60, 10, 0)).toBeNaN()
    expect(bendingStrengthMpa(-1, 60, 10, 4)).toBeNaN()
    expect(bendingStrengthMpa(Number.NaN, 60, 10, 4)).toBeNaN()
  })
})

describe('statistics helpers', () => {
  it('median handles odd, even and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBeCloseTo(2.5, 12)
    expect(median([])).toBeNaN()
  })

  it('sample SD needs two values', () => {
    expect(sampleSd([5])).toBeNaN()
    expect(sampleSd([2, 4])).toBeCloseTo(Math.SQRT2, 12)
  })
})

/** Load in kg that gives `mpa` on the default 60 x 10 x 4 bar. */
const kgFor = (/** @type {number} */ mpa) => (mpa * 2 * 10 * 16) / (3 * 60) / GRAVITY

describe('summarise', () => {
  it('three PLA flat bars, one outlier: the outlier is named and left out of the mean', () => {
    const csv = [
      'material,orientation,bar,load_kg',
      `PLA,flat,1,${kgFor(60)}`,
      `PLA,flat,2,${kgFor(62)}`,
      `PLA,flat,3,${kgFor(30)}`,
    ].join('\n')
    const [g] = summarise(parseBreaks(csv))
    expect(g.strengthsMpa).toHaveLength(3)
    expect(g.strengthsMpa[0]).toBeCloseTo(60, 9)
    expect(g.outliers).toHaveLength(1)
    expect(g.outliers[0]).toBeCloseTo(30, 9)
    expect(g.meanMpa).toBeCloseTo(61, 9)
    expect(g.sdMpa).toBeCloseTo(Math.SQRT2, 9)
    expect(g.medianMpa).toBeCloseTo(60, 9)
  })

  it('three agreeing bars flag nothing', () => {
    const csv = ['material,orientation,bar,load_kg', `PETG,edge,1,${kgFor(50)}`, `PETG,edge,2,${kgFor(52)}`, `PETG,edge,3,${kgFor(54)}`].join('\n')
    const [g] = summarise(parseBreaks(csv))
    expect(g.outliers).toEqual([])
    expect(g.meanMpa).toBeCloseTo(52, 9)
  })

  it('an empty load is counted as blank and skipped, not read as zero', () => {
    const csv = ['material,orientation,bar,load_kg', `PLA,flat,1,${kgFor(60)}`, 'PLA,flat,2,', 'PLA,flat,3,abc'].join('\n')
    const [g] = summarise(parseBreaks(csv))
    expect(g.strengthsMpa).toHaveLength(1)
    expect(g.blank).toBe(2)
    expect(g.meanMpa).toBeCloseTo(60, 9)
    expect(g.sdMpa).toBeNaN()
  })

  it('two bars never produce an outlier', () => {
    const csv = ['material,orientation,bar,load_kg', `PLA,flat,1,${kgFor(60)}`, `PLA,flat,2,${kgFor(20)}`].join('\n')
    expect(summarise(parseBreaks(csv))[0].outliers).toEqual([])
  })

  it('uses the measured section when given one', () => {
    const [g] = summarise(parseBreaks('material,orientation,bar,load_kg\nPLA,flat,1,10'), { spanMm: 60, widthMm: 10, heightMm: 4 })
    expect(g.strengthsMpa[0]).toBeCloseTo(bendingStrengthMpa(10 * GRAVITY, 60, 10, 4), 9)
  })
})

describe('parseBreaks', () => {
  it('returns no rows for empty text and rejects a wrong header', () => {
    expect(parseBreaks('')).toEqual([])
    expect(() => parseBreaks('a,b\n1,2')).toThrow(/header/)
  })
})

describe('orientationRatios and report', () => {
  const csv = [
    'material,orientation,bar,load_kg',
    ...[1, 2, 3].map((i) => `PLA,flat,${i},${kgFor(60)}`),
    ...[1, 2, 3].map((i) => `PLA,edge,${i},${kgFor(54)}`),
    ...[1, 2, 3].map((i) => `PLA,standing,${i},${kgFor(30)}`),
  ].join('\n')

  it('standing over flat is the across-layer factor', () => {
    const [r] = orientationRatios(summarise(parseBreaks(csv)))
    expect(r.standingOverFlat).toBeCloseTo(0.5, 9)
    expect(r.edgeOverFlat).toBeCloseTo(0.9, 9)
  })

  it('a material with no flat bars gives NaN ratios, not a crash', () => {
    const [r] = orientationRatios(summarise(parseBreaks(`material,orientation,bar,load_kg\nPETG,standing,1,${kgFor(20)}`)))
    expect(r.standingOverFlat).toBeNaN()
  })

  it('the report is null when nothing was measured', () => {
    expect(report(summarise(parseBreaks('material,orientation,bar,load_kg\nPLA,flat,1,\nPLA,edge,1,')), '2026-12-22')).toBeNull()
    expect(report(summarise([]), '2026-12-22')).toBeNull()
  })

  it('the report carries the table when there is data', () => {
    const text = report(summarise(parseBreaks(csv)), '2026-12-22')
    expect(text).toContain('| PLA | standing | 3 | 0 | 30.0 |')
    expect(text).toContain('| PLA | 0.50 | 0.90 |')
  })
})
