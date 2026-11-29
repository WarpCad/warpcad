// SPDX-License-Identifier: AGPL-3.0-or-later
// `hingeDimensions` (TODO/core-095): the knuckle layout, the bore from the fit table, the bolt's
// grip, length needed and stock length, the derived defaults, and every refusal by name. The
// expected numbers are worked out here from the tables, not read back from the resolver.
import { describe, expect, it } from 'vitest'

import { fastenerSpecs } from '../kernel/tables/fastener-specs.js'
import { nutSpecs, nylocNutSpecs } from '../kernel/tables/nut-specs.js'
import { splitWasherSpecs } from '../kernel/tables/spring-washer-specs.js'
import { standardThread } from '../kernel/tables/thread-pitches.js'
import { washerSpecs } from '../kernel/tables/washer-specs.js'
import { HINGE_BOLT_SIZES, HingeParameterError, STOCK_LENGTHS_MM, hingeDimensions } from './dimensions.js'

/** @param {number} mm */
const ceilHalf = (mm) => Math.ceil(mm * 2 - 1e-9) / 2

/**
 * @param {() => unknown} build
 * @param {string} param
 */
function refusedFor(build, param) {
  let caught
  try {
    build()
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(HingeParameterError)
  expect(/** @type {HingeParameterError} */ (caught).param).toBe(param)
}

describe('butt hinge knuckles', () => {
  it('alternate A, B, A… with the axial gap between, and sum with the gaps to the length', () => {
    const d = hingeDimensions('hinge.butt', { lengthMm: 40, knuckles: 5, axialClearanceMm: 0.4 })
    expect(d.knuckles.map((k) => k.side)).toEqual(['A', 'B', 'A', 'B', 'A'])
    const k = (40 - 4 * 0.4) / 5
    d.knuckles.forEach((knuckle, index) => {
      expect(knuckle.fromMm).toBeCloseTo(-20 + index * (k + 0.4), 2)
      expect(knuckle.toMm - knuckle.fromMm).toBeCloseTo(k, 2)
      if (index > 0) expect(knuckle.fromMm - d.knuckles[index - 1].toMm).toBeCloseTo(0.4, 2)
    })
    const sum = d.knuckles.reduce((s, x) => s + (x.toMm - x.fromMm), 0) + 4 * 0.4
    expect(sum).toBeCloseTo(40, 2)
    expect(d.knuckles[4].toMm).toBeCloseTo(20, 2)
  })

  it.each([2, 3, 4])('builds %i knuckles, an even count warning that leaf B can slide off', (count) => {
    const d = hingeDimensions('hinge.butt', { knuckles: count })
    expect(d.knuckles).toHaveLength(count)
    expect(d.knuckles.at(-1)?.side).toBe(count % 2 === 0 ? 'B' : 'A')
    expect(d.warnings.some((w) => w.includes('even number'))).toBe(count % 2 === 0)
  })

  it('takes the print-in-place defaults: 40 mm, 5 knuckles of 8 mm, a 4 mm captive pin, 0.4 mm clearances', () => {
    const d = hingeDimensions('hinge.butt', {})
    expect(d.params).toMatchObject({ pin: 'printInPlace', lengthMm: 40, knuckles: 5, knuckleDiameterMm: 8, pinStyle: 'captive', pinDiameterMm: 4, radialClearanceMm: 0.4, axialClearanceMm: 0.4, bore: 'teardrop' })
    expect(d.boreMm).toBeCloseTo(4.8, 2)
    expect(d.wallMm).toBeCloseTo(1.6, 2)
    expect(d.radialClearanceMm).toBeCloseTo(0.4, 2)
  })
})

describe('the clevis', () => {
  it('is lug, tang, lug: its length is two lugs, the tang and two gaps', () => {
    const d = hingeDimensions('hinge.clevis', { pin: 'printInPlace', clevisLugThicknessMm: 4, tangThicknessMm: 6, axialClearanceMm: 0.3 })
    expect(d.knuckles.map((k) => k.side)).toEqual(['A', 'B', 'A'])
    expect(d.lengthMm).toBeCloseTo(2 * 4 + 6 + 2 * 0.3, 2)
    expect(d.knuckles[1].fromMm).toBeCloseTo(-3, 2)
    expect(d.knuckles[1].fromMm - d.knuckles[0].toMm).toBeCloseTo(0.3, 2)
  })

  it('refuses a knuckle count or a length, which a clevis does not have', () => {
    refusedFor(() => hingeDimensions('hinge.clevis', { knuckles: 5 }), 'knuckles')
    refusedFor(() => hingeDimensions('hinge.clevis', { lengthMm: 30 }), 'lengthMm')
  })
})

describe('the bolt bore is the fastener table’s fit diameter', () => {
  it.each(HINGE_BOLT_SIZES.filter((size) => Object.hasOwn(splitWasherSpecs, size)))('%s, close and loose', (size) => {
    for (const fit of /** @type {const} */ (['close', 'loose'])) {
      const d = hingeDimensions('hinge.clevis', { boltSize: size, fit })
      expect(d.boreMm).toBeCloseTo(/** @type {any} */ (fastenerSpecs.socket)[size].fitDiameterMm[fit], 2)
      expect(d.wallMm).toBeGreaterThanOrEqual(2 - 1e-9)
    }
  })

  it('refuses a tap fit, which would thread the bolt into the print', () => {
    refusedFor(() => hingeDimensions('hinge.clevis', { fit: 'tap' }), 'fit')
  })
})

describe('grip length, bolt length needed and the stock length', () => {
  /**
   * The clevis's layout restated: the head counterbored with a split and a plain washer, so its
   * bearing face is one head height in from the −X end.
   *
   * @param {string} size
   * @param {'trap' | 'proud' | 'insert' | 'selfTap'} nutStyle
   */
  function expected(size, nutStyle) {
    const row = /** @type {any} */ (fastenerSpecs.socket)[size]
    const bolt = row.bodyDiameterMm
    const cb = row.headHeightMm + splitWasherSpecs[size].thicknessMm + washerSpecs[size].thicknessMm
    const nutH = nutSpecs[size].heightMm
    const pitch = /** @type {number} */ (standardThread(size, 'coarse')?.pitchMm)
    const recess = { trap: nutH, proud: 0, insert: 2 * bolt, selfTap: 2.5 * bolt }[nutStyle]
    const lug = Math.max(5, ceilHalf(Math.max(cb, recess) + 2))
    const L = 2 * lug + 5 + 2 * 0.3
    const head = -L / 2 + row.headHeightMm
    const { grip, needed } = {
      trap: { grip: L / 2 - nutH - head, needed: L / 2 - head },
      proud: { grip: L / 2 - head, needed: L / 2 + nutH + 1.5 * pitch - head },
      insert: { grip: L / 2 - 2 * bolt - head, needed: L / 2 - head },
      selfTap: { grip: L / 2 - lug - head, needed: L / 2 - lug + 2.5 * bolt - head },
    }[nutStyle]
    return { grip, needed, stock: STOCK_LENGTHS_MM.find((s) => s >= needed - 1e-9) }
  }

  for (const size of ['m3', 'm5', 'm8']) {
    for (const nutStyle of /** @type {const} */ (['trap', 'proud', 'insert', 'selfTap'])) {
      it(`${size} with the nut ${nutStyle}`, () => {
        const d = hingeDimensions('hinge.clevis', { boltSize: size, nutStyle })
        const want = expected(size, nutStyle)
        const bolt = /** @type {NonNullable<typeof d.bolt>} */ (d.bolt)
        expect(bolt.gripMm).toBeCloseTo(want.grip, 2)
        expect(bolt.neededMm).toBeCloseTo(want.needed, 2)
        expect(bolt.stockMm).toBe(want.stock)
        // The shortest that fits: the stock length before it is too short.
        const index = STOCK_LENGTHS_MM.indexOf(bolt.stockMm)
        if (index > 0) expect(STOCK_LENGTHS_MM[index - 1]).toBeLessThan(bolt.neededMm)
      })
    }
  }

  it('M5 by default: a 24.6 mm clevis wants an M5 × 20 (needs ≥ 19.6 mm)', () => {
    const d = hingeDimensions('hinge.clevis', {})
    expect(d.lengthMm).toBeCloseTo(24.6, 2)
    expect(d.bolt?.neededMm).toBeCloseTo(19.6, 2)
    expect(d.bolt?.stockMm).toBe(20)
  })

  it('a nyloc nut is ISO 10511’s height and wants one and a half threads past it', () => {
    const d = hingeDimensions('hinge.clevis', { nutStyle: 'proud', nutType: 'nyloc' })
    const hex = hingeDimensions('hinge.clevis', { nutStyle: 'proud' })
    expect(d.bolt?.nut?.heightMm).toBe(nylocNutSpecs.m5.heightMm)
    expect(/** @type {number} */ (d.bolt?.neededMm) - /** @type {number} */ (hex.bolt?.neededMm)).toBeCloseTo(nylocNutSpecs.m5.heightMm - nutSpecs.m5.heightMm, 2)
  })

  it('a stack no stock bolt reaches is refused by name', () => {
    refusedFor(() => hingeDimensions('hinge.butt', { pin: 'bolt', lengthMm: 60, knuckles: 3 }), 'boltSize')
  })
})

describe('derived defaults for a bolted hinge', () => {
  it('grow the knuckle to hold the counterbore with a wall, and the lugs to hold the deepest recess', () => {
    const d = hingeDimensions('hinge.clevis', {})
    // Counterbore: max(8.72 head, 10 plain, 9.2 split) + 1 = 11 mm, 7.2 mm deep.
    expect(d.bolt?.counterbore).toEqual({ diameterMm: 11, depthMm: 7.2 })
    expect(d.params.knuckleDiameterMm).toBe(ceilHalf(Math.max(12, 5.25 + 4, 11 + 4)))
    expect(d.params.clevisLugThicknessMm).toBe(ceilHalf(7.2 + 2))
  })

  it('keep the head and nut proud on a butt hinge, whose knuckles are too short for recesses', () => {
    const d = hingeDimensions('hinge.butt', { pin: 'bolt' })
    expect(d.bolt).toMatchObject({ head: 'proud', nutStyle: 'proud', counterbore: null, trap: null })
  })

  it('an explicit knuckle Ø or lug thickness wins', () => {
    const d = hingeDimensions('hinge.clevis', { knuckleDiameterMm: 16, clevisLugThicknessMm: 10 })
    expect(d.knuckleRadiusMm).toBe(8)
    expect(d.lug?.clevisThicknessMm).toBe(10)
  })
})

describe('refusals name the param to change', () => {
  it.each(/** @type {[string, Record<string, unknown>, string, 'hinge.butt' | 'hinge.clevis'][]} */ ([
    ['fewer than 2 knuckles', { knuckles: 1 }, 'knuckles', 'hinge.butt'],
    ['a knuckle count that is not whole', { knuckles: 3.5 }, 'knuckles', 'hinge.butt'],
    ['a knuckle shorter than twice the gap', { lengthMm: 10, knuckles: 9, axialClearanceMm: 0.5 }, 'knuckles', 'hinge.butt'],
    ['a radial clearance leaving under 1.2 mm of wall', { radialClearanceMm: 1 }, 'radialClearanceMm', 'hinge.butt'],
    ['a pin leaving under 1.2 mm of wall', { pinDiameterMm: 6 }, 'pinDiameterMm', 'hinge.butt'],
    ['a bolt bore leaving under 2 mm of wall', { knuckleDiameterMm: 8 }, 'knuckleDiameterMm', 'hinge.clevis'],
    ['a nut trap deeper than its lug less 1.2 mm', { clevisLugThicknessMm: 5.5 }, 'head', 'hinge.clevis'],
    ['a counterbore deeper than its lug', { clevisLugThicknessMm: 7 }, 'head', 'hinge.clevis'],
    ['a nut trap with no room', { head: 'proud', clevisLugThicknessMm: 5 }, 'nutStyle', 'hinge.clevis'],
    ['cone sockets that meet', { pin: 'printInPlace', pinStyle: 'cone', pinDiameterMm: 6 }, 'pinDiameterMm', 'hinge.clevis'],
    ['a hex head under M10', { boltType: 'hex' }, 'boltType', 'hinge.clevis'],
    ['a disc spring for M2', { boltSize: 'm2', springWasher: 'disc' }, 'springWasher', 'hinge.clevis'],
    ['a nyloc nut for M2.5', { boltSize: 'm2.5', nutStyle: 'proud', nutType: 'nyloc' }, 'nutType', 'hinge.clevis'],
    ['a spring washer under a trapped nut', { springWasherAt: 'nut' }, 'springWasherAt', 'hinge.clevis'],
    ['a counterbore in a butt hinge’s short knuckle', { pin: 'bolt', head: 'counterbore' }, 'head', 'hinge.butt'],
    ['a leaf that does not reach past the knuckles', { leafWidthMm: 5 }, 'leafWidthMm', 'hinge.butt'],
    ['a lug that does not reach past its knuckle', { lugLengthMm: 6 }, 'lugLengthMm', 'hinge.clevis'],
    ['an unknown param', { colour: 'red' }, 'colour', 'hinge.butt'],
    ['an unknown pin', { pin: 'magnet' }, 'pin', 'hinge.butt'],
    ['no knuckle gap', { axialClearanceMm: 0 }, 'axialClearanceMm', 'hinge.clevis'],
  ]))('%s', (_label, params, param, op) => {
    refusedFor(() => hingeDimensions(op, params), param)
  })
})

describe('degenerate but buildable', () => {
  it('accepts a 0.05 mm clearance, and warns', () => {
    const d = hingeDimensions('hinge.butt', { radialClearanceMm: 0.05 })
    expect(d.radialClearanceMm).toBeCloseTo(0.05, 2)
    expect(d.warnings.some((w) => w.includes('may fuse'))).toBe(true)
    // Fine enough facets that the faceted gap stays open.
    expect(d.keepOutRadiusMm * Math.cos(Math.PI / d.segments)).toBeGreaterThan(d.knuckleRadiusMm)
  })

  it('takes the smallest and largest table bolts', () => {
    const smallest = HINGE_BOLT_SIZES[0]
    const largest = HINGE_BOLT_SIZES.at(-1)
    expect(smallest).toBe('m1.6')
    expect(largest).toBe('m20')
    for (const size of [smallest, largest]) {
      const d = hingeDimensions('hinge.clevis', { boltSize: size, springWasher: 'none', plainWashers: 'none' })
      expect(d.bolt?.stockMm).toBeGreaterThanOrEqual(/** @type {number} */ (d.bolt?.neededMm))
    }
  })

  it('takes a disc spring with a counterbore, sized for its outside Ø', () => {
    const d = hingeDimensions('hinge.clevis', { springWasher: 'disc' })
    expect(d.bolt?.counterbore?.diameterMm).toBeCloseTo(Math.max(8.72, 10, 10) + 1, 2)
    expect(d.bolt?.counterbore?.depthMm).toBeCloseTo(5 + 0.5 + 1, 2)
  })

  it('clamps a pose past the range, saying so, and builds a pose at exactly the limit unchanged', () => {
    const limit = hingeDimensions('hinge.butt', {}).range.maxDeg
    const at = hingeDimensions('hinge.butt', { angleDeg: limit })
    expect(at.poseDeg).toBe(limit)
    expect(at.warnings).toEqual([])
    const past = hingeDimensions('hinge.butt', { angleDeg: 400 })
    expect(past.poseDeg).toBe(limit)
    expect(past.warnings.some((w) => w.includes('past the range of motion'))).toBe(true)
  })
})
