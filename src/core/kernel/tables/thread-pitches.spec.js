// SPDX-License-Identifier: AGPL-3.0-or-later
// Standard thread pitches (TODO/core-074): ISO metric coarse/fine and UNC/UNF, keyed like the
// fastener tables so `m5` here is `m5` there.
import { describe, expect, it } from 'vitest'

import { fastenerSpecs } from './fastener-specs.js'
import { nutSpecs } from './nut-specs.js'
import { THREAD_SERIES, standardThread, threadPitches } from './thread-pitches.js'

describe('threadPitches', () => {
  it('ISO metric coarse and first fine pitches, as the cited table gives them', () => {
    /** @type {[string, number, number, number][]} key, major, coarse, first fine */
    const rows = [
      ['m1.6', 1.6, 0.35, 0.2],
      ['m2', 2, 0.4, 0.25],
      ['m2.5', 2.5, 0.45, 0.35],
      ['m3', 3, 0.5, 0.35],
      ['m4', 4, 0.7, 0.5],
      ['m5', 5, 0.8, 0.5],
      ['m6', 6, 1, 0.75],
      ['m8', 8, 1.25, 1],
      ['m10', 10, 1.5, 1.25],
      ['m12', 12, 1.75, 1.5],
      ['m16', 16, 2, 1.5],
      ['m20', 20, 2.5, 2],
      ['m24', 24, 3, 2],
      ['m30', 30, 3.5, 2],
    ]
    for (const [key, major, coarse, fine] of rows) {
      expect(standardThread(key, 'coarse'), key).toEqual({ size: key, series: 'coarse', majorDiameterMm: major, pitchMm: coarse })
      expect(standardThread(key, 'fine')?.pitchMm, key).toBe(fine)
    }
  })

  it('UNC and UNF in threads per inch, converted to millimetres of pitch', () => {
    /** @type {[string, number, number | null, number][]} key, major in, UNC tpi, UNF tpi */
    const rows = [
      ['#0', 0.06, null, 80],
      ['#4', 0.112, 40, 48],
      ['#6', 0.138, 32, 40],
      ['#8', 0.164, 32, 36],
      ['#10', 0.19, 24, 32],
      ['1/4', 0.25, 20, 28],
      ['5/16', 0.3125, 18, 24],
      ['3/8', 0.375, 16, 24],
      ['1/2', 0.5, 13, 20],
      ['3/4', 0.75, 10, 16],
      ['1', 1, 8, 12],
    ]
    for (const [key, majorIn, unc, unf] of rows) {
      const fine = standardThread(key, 'fine')
      expect(fine?.majorDiameterMm, key).toBeCloseTo(majorIn * 25.4, 9)
      expect(fine?.pitchMm, key).toBeCloseTo(25.4 / unf, 12)
      if (unc === null) expect(standardThread(key, 'coarse'), key).toBeUndefined()
      else expect(standardThread(key, 'coarse')?.pitchMm, key).toBeCloseTo(25.4 / unc, 12)
    }
  })

  it('numbered sizes follow 0.060 in + 0.013 in per number', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 6, 8, 10, 12]) {
      expect(standardThread(`#${n}`, 'fine')?.majorDiameterMm, `#${n}`).toBeCloseTo((0.06 + 0.013 * n) * 25.4, 9)
    }
  })

  it('spells sizes the way the fastener tables do: every metric nut and every fastener size has a row', () => {
    const fastenerSizes = new Set(Object.values(fastenerSpecs).flatMap((rows) => Object.keys(rows)))
    for (const key of Object.keys(nutSpecs)) {
      const bare = key.replace(/ hex$/, '')
      fastenerSizes.add(bare)
    }
    for (const key of fastenerSizes) {
      // Wood-screw gauges are not machine threads.
      if (fastenerSpecs.woodPan[key] && !fastenerSpecs.socket[key]) continue
      expect(threadPitches[key], key).toBeDefined()
    }
  })

  it('is case-insensitive about the M and refuses what it does not know', () => {
    expect(standardThread('M5', 'coarse')?.pitchMm).toBe(0.8)
    expect(standardThread('m9', 'coarse')).toBeUndefined()
    expect(THREAD_SERIES).toEqual(['coarse', 'fine'])
  })

  it('is frozen', () => {
    expect(Object.isFrozen(threadPitches)).toBe(true)
    expect(Object.isFrozen(threadPitches.m5)).toBe(true)
  })
})
