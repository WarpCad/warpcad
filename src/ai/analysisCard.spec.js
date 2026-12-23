// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { analysisCardOf } from './analysisCard.js'
import { PRESSURE_WARNING } from './tools/strength.js'

const stress = {
  body: { id: 'b1', op: 'primitive.cuboid' },
  load: { value: 2, unit: 'kg', newtons: 19.613 },
  peak: { stressMPa: 16.3, atMm: [-30, 0, 3], where: 'on the top face at the held end', side: 'tension' },
  materials: [
    { id: 'pla', name: 'PLA', orientations: [{ orientation: 'as placed', margin: { value: 1.23, min: 1.01, max: 1.6 } }, { orientation: 'turned', margin: { value: 0.8, min: 0.6, max: 1 } }] },
    { id: 'petg', name: 'PETG', orientations: [{ orientation: 'as placed', margin: { value: 1.5, min: 1.2, max: 1.9 } }] },
  ],
  orientation: { recommended: 'as placed' },
}

describe('analysisCardOf', () => {
  it('reads the headline numbers with units, the place and the margins of the recommended orientation', () => {
    const card = analysisCardOf(stress)
    expect(card?.numbers).toEqual([
      { label: 'Load', value: '19.6 N' },
      { label: 'Peak stress', value: '16.3 MPa' },
    ])
    expect(card?.label).toBe('16.3 MPa')
    expect(card?.where).toBe('on the top face at the held end')
    expect(card?.margins).toEqual([
      { material: 'PLA', value: '1.23 (1.01 to 1.6)' },
      { material: 'PETG', value: '1.5 (1.2 to 1.9)' },
    ])
    expect(card?.pointMm).toEqual([-30, 0, 3])
    expect(card?.bodyId).toBe('b1')
    expect(card?.warning).toBe('')
  })

  it('carries the pressure warning word for word and has no margins', () => {
    const card = analysisCardOf({ body: { id: 'b2' }, pressure: { megapascals: 0.5 }, peak: { stressMPa: 2.1, atMm: [0, 0, 0], where: 'in the wall' }, warning: PRESSURE_WARNING })
    expect(card?.warning).toBe(PRESSURE_WARNING)
    expect(card?.margins).toEqual([])
    expect(card?.numbers[0]).toEqual({ label: 'Pressure', value: '0.5 MPa' })
  })

  it('reads a strain peak as a percentage', () => {
    expect(analysisCardOf({ peak: { strain: 0.021, atMm: [0, 0, 0], where: 'at the root' } })?.label).toBe('2.1 %')
  })

  it('has no point when the result gave none, so there is nothing to mark', () => {
    expect(analysisCardOf({ ...stress, peak: { stressMPa: 4, where: 'somewhere' } })?.pointMm).toBeNull()
    expect(analysisCardOf({ ...stress, peak: { stressMPa: 4, atMm: [1, 'x', 3], where: '' } })?.pointMm).toBeNull()
  })

  it('carries a field handle when the result has one (TODO/FIND-render-012), and none otherwise', () => {
    expect(analysisCardOf({ ...stress, field: 'field-3' })?.fieldHandle).toBe('field-3')
    expect(analysisCardOf(stress)?.fieldHandle).toBe('')
    expect(analysisCardOf({ ...stress, field: { values: [1] } })?.fieldHandle).toBe('')
  })

  it('is not a card for anything without a peak', () => {
    expect(analysisCardOf(undefined)).toBeNull()
    expect(analysisCardOf({ error: 'no' })).toBeNull()
    expect(analysisCardOf({ peak: {} })).toBeNull()
  })
})

describe('analysisCardOf — analyse_stress results (TODO/ai-080)', () => {
  it('a static analysis: titled Stress analysis, the peak in MPa, its field handle', () => {
    const card = analysisCardOf({ mode: 'static', body: { id: 'b1' }, peak: { stressMPa: 9.886, atMm: [1, 2, 3], where: 'right next to where it is held' }, field: 'field-3' })
    expect(card?.title).toBe('Stress analysis')
    expect(card?.whereLead).toBe('Most stressed')
    expect(card?.label).toBe('9.89 MPa')
    expect(card?.fieldHandle).toBe('field-3')
  })

  it('a vibration analysis: titled Vibration analysis, the lowest frequency in Hz, and where it moves most', () => {
    const card = analysisCardOf({ mode: 'modal', body: { id: 'b1' }, peak: { frequencyHz: 261.61, atMm: [50, 0, 5], where: 'at the free end' }, field: 'field-4' })
    expect(card?.title).toBe('Vibration analysis')
    expect(card?.whereLead).toBe('Moves most')
    expect(card?.numbers).toEqual([{ label: 'Lowest frequency', value: '262 Hz' }])
    expect(card?.pointMm).toEqual([50, 0, 5])
  })

  it('a check_strength result keeps its title', () => {
    expect(analysisCardOf({ body: { id: 'b1' }, peak: { stressMPa: 16.3, atMm: [0, 0, 0] } })?.title).toBe('Strength check')
  })
})

describe('analysisCardOf — analyse_hull results (TODO/ai-083)', () => {
  const loop = [
    [-200, 60, 31.25],
    [200, 60, 31.25],
    [200, -60, 31.25],
    [-200, -60, 31.25],
    [-200, 60, 31.25],
  ]
  const hull = {
    body: { id: 'h1', op: 'primitive.cuboid' },
    verdict: 'stable',
    draughtMm: 31.25,
    freeboardMm: 28.75,
    trimDeg: -2.78,
    trim: { lowerEnd: '-x' },
    stability: { gmTransverseMm: 24.025 },
    hullSpeed: { knots: 1.537 },
    sealing: 'An FDM-printed hull must be sealed.',
    waterline: { bodyId: 'h1', loopsMm: [loop], labelPointMm: [0, 60, 31.25], label: '31.3 mm draught' },
  }

  it('titles it a waterline, with its numbers and units, its outlines and the fixed sealing line', () => {
    const card = analysisCardOf(hull)
    expect(card?.title).toBe('Hull waterline')
    expect(card?.numbers).toEqual([
      { label: 'Draught', value: '31.3 mm' },
      { label: 'Freeboard', value: '28.8 mm' },
      { label: 'Trim', value: '2.78°, -x end down' },
      { label: 'GM', value: '24 mm' },
      { label: 'Hull speed', value: '1.54 knots' },
    ])
    expect(card?.pathsMm).toEqual([loop])
    expect(card?.pointMm).toEqual([0, 60, 31.25])
    expect(card?.label).toBe('31.3 mm draught')
    expect(card?.bodyId).toBe('h1')
    expect(card?.caption).toBe('Waterline')
    expect(card?.note).toBe('An FDM-printed hull must be sealed.')
    expect(card?.where).toBe('stable')
    expect(card?.margins).toEqual([])
  })

  it('says it capsizes, and has no card without an outline to draw', () => {
    expect(analysisCardOf({ ...hull, verdict: 'capsizes' })?.where).toBe('it capsizes')
    expect(analysisCardOf({ ...hull, waterline: { bodyId: 'h1', loopsMm: [] } })).toBeNull()
  })

  it('leaves a strength card with no outlines and its own caption', () => {
    const card = analysisCardOf(stress)
    expect(card?.pathsMm).toEqual([])
    expect(card?.caption).toBe('Most stressed point')
    expect(card?.note).toBe('')
  })
})
