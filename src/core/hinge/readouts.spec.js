// SPDX-License-Identifier: AGPL-3.0-or-later
// A hinge's readouts, History summary and bought hardware (TODO/core-095).
import { describe, expect, it } from 'vitest'

import { hingeHardware, hingeReadouts, hingeSummary } from './readouts.js'

/**
 * @param {ReturnType<typeof hingeReadouts>} readouts
 * @param {string} key
 */
const rowOf = (readouts, key) => readouts.rows.find((row) => row.key === key)

describe('hingeReadouts', () => {
  it('a bolted clevis reads its bore, grip, bolt length needed and the spring washer’s free height', () => {
    const r = hingeReadouts('hinge.clevis', { boltSize: 'm5', springWasher: 'split' })
    expect(rowOf(r, 'bore')?.mm).toBeCloseTo(5.25, 2)
    expect(rowOf(r, 'boltLength')?.value).toBe('M5 × 20 (needs ≥ 19.6 mm)')
    expect(rowOf(r, 'grip')?.mm).toBeCloseTo(14.9, 2)
    expect(rowOf(r, 'springWasherFree')?.value).toBe('2.4–2.8 mm (drawn flat at 1.2 mm)')
    expect(rowOf(r, 'range')?.value).toMatch(/^-126\.\d+° to 126\.\d+°$/)
    expect(r.prefix).toBe('hinge')
  })

  it('a print-in-place hinge reads its pin clearance and wall, and no hardware', () => {
    const r = hingeReadouts('hinge.butt', {})
    expect(rowOf(r, 'radialClearance')?.mm).toBeCloseTo(0.4, 2)
    expect(rowOf(r, 'wall')?.mm).toBeCloseTo(1.6, 2)
    expect(rowOf(r, 'boltLength')).toBeUndefined()
  })

  it('a refused record reads its refusal as a warning, with no rows', () => {
    const r = hingeReadouts('hinge.butt', { knuckles: 1 })
    expect(r.rows).toEqual([])
    expect(r.warnings[0]).toMatch(/knuckles/)
  })

  it('a clamped pose is a warning', () => {
    expect(hingeReadouts('hinge.butt', { angleDeg: -170 }).warnings.join(' ')).toMatch(/past the range of motion/)
  })
})

describe('hingeSummary', () => {
  it.each([
    ['hinge.clevis', {}, 'M5 · split washer'],
    ['hinge.clevis', { springWasher: 'disc' }, 'M5 · disc spring'],
    ['hinge.butt', {}, 'print-in-place · 5 knuckles'],
    ['hinge.butt', { knuckles: 3, pinStyle: 'cone' }, 'print-in-place cones · 3 knuckles'],
    ['hinge.butt', { pin: 'rod' }, 'Ø4 rod'],
  ])('%s %j → %s', (op, params, text) => {
    expect(hingeSummary(op, params)).toBe(text)
  })
  it('is undefined for a record that cannot be built', () => {
    expect(hingeSummary('hinge.butt', { knuckles: 0 })).toBeUndefined()
  })
})

describe('hingeHardware', () => {
  it('a bolted clevis needs its stock-length bolt, its nut and each washer', () => {
    expect(hingeHardware('hinge.clevis', { nutType: 'nyloc' })).toEqual([
      // A nyloc nut wants one and a half threads past it: needs 20.8 mm, so M5 × 25.
      { op: 'hardware.bolt', params: { type: 'socket', spec: 'm5', length: 25 }, count: 1 },
      { op: 'hardware.nut', params: { spec: 'm5', type: 'nyloc' }, count: 1 },
      { op: 'hardware.washer', params: { spec: 'm5' }, count: 1 },
      { op: 'hardware.washer', params: { spec: 'm5', type: 'split' }, count: 1 },
    ])
  })
  it('two plain washers are one line of two', () => {
    const items = hingeHardware('hinge.clevis', { head: 'proud', nutStyle: 'proud', plainWashers: 'both', springWasher: 'none' })
    expect(items.find((i) => i.op === 'hardware.washer')).toEqual({ op: 'hardware.washer', params: { spec: 'm5' }, count: 2 })
  })
  it('a print-in-place hinge needs nothing; a rod hinge needs its rod', () => {
    expect(hingeHardware('hinge.butt', {})).toEqual([])
    expect(hingeHardware('hinge.butt', { pin: 'rod' })).toEqual([{ op: 'rod', params: { diameterMm: 4, lengthMm: 40 }, count: 1 }])
  })
})
