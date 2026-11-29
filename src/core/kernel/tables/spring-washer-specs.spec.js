// SPDX-License-Identifier: AGPL-3.0-or-later
// The spring washer and nyloc tables (TODO/core-095), against the cited rows.
import { describe, expect, it } from 'vitest'

import { nutSpecs, nylocNutSpecs } from './nut-specs.js'
import { discSpringSpecs, splitWasherSpecs } from './spring-washer-specs.js'

describe('DIN 127 B split washers', () => {
  it('M5 reads 5.1 id, 9.2 od, 1.2 thick, 2.4–2.8 free', () => {
    expect(splitWasherSpecs.m5).toMatchObject({ idMm: 5.1, odMm: 9.2, thicknessMm: 1.2, freeHeightMinMm: 2.4, freeHeightMaxMm: 2.8, standard: 'DIN 127 B' })
  })
  it('covers M2 to M12, each bore passing its bolt and each free height about twice its section', () => {
    expect(Object.keys(splitWasherSpecs)).toEqual(['m2', 'm2.5', 'm3', 'm4', 'm5', 'm6', 'm8', 'm10', 'm12'])
    for (const [size, row] of Object.entries(splitWasherSpecs)) {
      expect(row.idMm).toBeGreaterThan(Number(size.slice(1)))
      expect(row.odMm).toBeGreaterThan(row.idMm)
      expect(row.freeHeightMinMm / row.thicknessMm).toBeGreaterThan(1.8)
    }
  })
})

describe('DIN 2093 disc springs', () => {
  it('M5 takes the 10 × 5.2 × 0.5 series A disc, free height 0.75', () => {
    expect(discSpringSpecs.m5).toMatchObject({ odMm: 10, idMm: 5.2, thicknessMm: 0.5, freeHeightMaxMm: 0.75 })
  })
  it('has no row for M2 or M2.5, which no DIN 2093 bore fits', () => {
    expect(Object.hasOwn(discSpringSpecs, 'm2')).toBe(false)
    expect(Object.hasOwn(discSpringSpecs, 'm2.5')).toBe(false)
  })
})

describe('ISO 10511 nyloc nuts', () => {
  it('are the hex row at the nyloc height, M3 to M12', () => {
    expect(Object.keys(nylocNutSpecs)).toEqual(['m3', 'm4', 'm5', 'm6', 'm8', 'm10', 'm12'])
    expect(nylocNutSpecs.m5).toEqual({ ...nutSpecs.m5, heightMm: 5 })
    expect(nylocNutSpecs.m12.heightMm).toBe(12)
  })
})
