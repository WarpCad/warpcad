// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { formatMm, trimMm } from './units.js'

describe('trimMm', () => {
  it.each([
    [2, '1.23'],
    [3, '1.235'],
    [4, '1.2346'],
  ])('rounds to %i decimals', (decimals, text) => {
    expect(trimMm(1.23456, decimals)).toBe(text)
  })

  it('drops trailing zeros', () => {
    expect(trimMm(40, 3)).toBe('40')
    expect(trimMm(12.5, 4)).toBe('12.5')
    expect(trimMm(1.0001, 2)).toBe('1')
  })

  it('hides floating-point noise', () => {
    expect(trimMm(0.1 + 0.2, 2)).toBe('0.3')
    expect(trimMm(0.1 + 0.2, 3)).toBe('0.3')
    expect(trimMm(0.1 + 0.2, 4)).toBe('0.3')
  })

  it('writes negatives, never "-0", and large values as JavaScript does', () => {
    expect(trimMm(-2.5, 3)).toBe('-2.5')
    expect(trimMm(-0, 3)).toBe('0')
    expect(trimMm(-0.0004, 3)).toBe('0')
    expect(trimMm(1e21, 3)).toBe('1e+21')
    expect(trimMm(123456789.123456, 4)).toBe('123456789.1235')
  })

  // The recipes and the gear check never wrote a dash; `formatMm` does, and keeps it.
  it('writes a non-finite value as it is, where formatMm writes a dash', () => {
    expect(trimMm(Number.NaN, 3)).toBe('NaN')
    expect(trimMm(-Infinity, 3)).toBe('-Infinity')
    expect(formatMm(Number.NaN)).toBe('— mm')
  })
})
