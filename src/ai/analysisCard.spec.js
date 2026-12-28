// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { analysisCardOf, belowOne, clearLine, layerBreakLine, roundedMargin, strengthBreakLine, hullPanelCardOf, lightenPanelCardOf, marginLine, tippingCardOf, wingCardOf } from './analysisCard.js'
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

/**
 * `TODO/ui-206`: an `analyse_tipping` result as the Analyse panel shows it. The numbers are the tool's,
 * with units; the marker sits at the middle of the edge it tips over, and the edge itself is drawn.
 */
describe('tippingCardOf', () => {
  const tower = {
    body: { id: 'tower', op: 'primitive.cuboid' },
    verdict: 'stands',
    tipAngleDeg: 16.699,
    pushFraction: 0.3,
    tipsTowards: { vectorXY: [0, -1], words: 'towards −Y' },
    critical: { kind: 'edge', fromMm: [-30, -30, 0], toMm: [30, -30, 0], tipAngleDeg: 16.699, edgeId: 'e8-1260' },
    tilt: { id: 'tower', edge: 'e8-1260', angleDeg: 16.699 },
    centreOfMassHeightMm: 100,
    summary:
      'It stands, and tips at 16.7° over its edge from (-30, -30, 0) mm to (30, -30, 0) mm first, towards −Y (3 other edges tie with it). A sideways push of 0.3 times its weight at its centre of mass, 100 mm up, starts it. That edge is e8-1260 in describe_body; capture_view with this result’s tilt shows it on the point of tipping. Friction was not checked: on a slope it can slide before it tips.',
    assumptions: ['The part stands alone.'],
    notChecked: ['Friction.'],
  }

  it('gives the verdict, the numbers with their units, and the marker at the middle of the edge', () => {
    const card = tippingCardOf(tower)
    expect(card?.verdict).toBe('Stands')
    expect(card?.numbers).toEqual([
      { label: 'Tip angle', value: '16.7°' },
      { label: 'Tips', value: 'towards −Y' },
      { label: 'Push to tip', value: '0.3 × its weight' },
      { label: 'Centre of mass height', value: '100 mm' },
    ])
    expect(card?.pointMm?.[0]).toBeCloseTo(0, 6)
    expect(card?.pointMm?.[1]).toBeCloseTo(-30, 6)
    expect(card?.pointMm?.[2]).toBeCloseTo(0, 6)
    expect(card?.pathsMm).toEqual([[[-30, -30, 0], [30, -30, 0]]])
    expect(card?.label).toBe('Tips at 16.7°')
    expect(card?.caption).toBe('Tipping edge')
    expect(card?.bodyId).toBe('tower')
    expect(card?.tilt).toEqual({ id: 'tower', edge: 'e8-1260', angleDeg: 16.699 })
    expect(card?.assumptions).toEqual(['The part stands alone.'])
    expect(card?.notChecked).toEqual(['Friction.'])
  })

  it('keeps the summary a person reads and drops the sentence meant for an agent', () => {
    const summary = tippingCardOf(tower)?.summary ?? ''
    expect(summary).toContain('It stands, and tips at 16.7°')
    expect(summary).toContain('Friction was not checked')
    expect(summary).not.toContain('describe_body')
    expect(summary).not.toContain('capture_view')
  })

  it('marks the point of an end base, and offers no tilt without one', () => {
    const card = tippingCardOf({ ...tower, verdict: 'balances', tipAngleDeg: 0, tilt: undefined, critical: { kind: 'end', pointMm: [5, 0, 0], tipAngleDeg: 0 } })
    expect(card?.verdict).toBe('Balances')
    expect(card?.pointMm).toEqual([5, 0, 0])
    expect(card?.pathsMm).toEqual([])
    expect(card?.tilt).toBeNull()
  })

  it('says it falls, with a negative angle, and has no marker when there is no critical edge', () => {
    const card = tippingCardOf({ ...tower, verdict: 'falls', tipAngleDeg: -4, critical: undefined, tilt: undefined })
    expect(card?.verdict).toBe('Falls')
    expect(card?.numbers[0]).toEqual({ label: 'Tip angle', value: '−4°' })
    expect(card?.pointMm).toBeNull()
  })

  it('is null for anything that is not a tipping result', () => {
    expect(tippingCardOf({ peak: { stressMPa: 3 } })).toBeNull()
    expect(tippingCardOf(null)).toBeNull()
    expect(tippingCardOf({ error: 'no body' })).toBeNull()
  })
})

describe('the hull cards carry the resistance and power line, for both readers (TODO/ui-207)', () => {
  const loop = [
    [-150, 50, 33.3],
    [150, 50, 33.3],
    [150, -50, 33.3],
    [-150, -50, 33.3],
    [-150, 50, 33.3],
  ]
  const floats = {
    body: { id: 'h1', op: 'primitive.cuboid' },
    verdict: 'stable',
    massKg: 1,
    draughtMm: 33.3,
    freeboardMm: 26.7,
    trimDeg: 0,
    trim: { lowerEnd: 'level' },
    stability: { gmTransverseMm: 30 },
    hullSpeed: { knots: 1.2 },
    resistance: { atSpeed: { speedMPerS: 0.5, totalN: 1.234, effectivePowerW: 0.617 } },
    summary: 'Floats level fore and aft: draught 33.3 mm. Stable (GM 30 mm). SEALED',
    sealing: 'SEALED',
    assumptions: ['Fresh water.'],
    notChecked: ['Waves.'],
    waterline: { bodyId: 'h1', loopsMm: [loop], labelPointMm: [0, 50, 33.3], label: '33.3 mm draught' },
  }

  it('the Assistant’s card gains the resistance and effective power, and only when the result has them', () => {
    const card = analysisCardOf(floats)
    expect(card?.numbers.slice(-2)).toEqual([
      { label: 'Resistance', value: '1.23 N at 0.5 m/s' },
      { label: 'Effective power', value: '0.617 W' },
    ])
    expect(analysisCardOf({ ...floats, resistance: undefined })?.numbers.map((entry) => entry.label)).not.toContain('Resistance')
  })

  it('the panel card gives the plain verdict, the same numbers, the summary less the sealing line, and the sealing note apart', () => {
    const card = hullPanelCardOf(floats)
    expect(card?.verdict).toBe('Stable')
    expect(card?.numbers).toEqual(analysisCardOf(floats)?.numbers)
    expect(card?.summary).toBe('Floats level fore and aft: draught 33.3 mm. Stable (GM 30 mm).')
    expect(card?.note).toBe('SEALED')
    expect(card?.assumptions).toEqual(['Fresh water.'])
    expect(card?.notChecked).toEqual(['Waves.'])
    expect(card?.pathsMm).toEqual([loop])
    expect(card?.pointMm).toEqual([0, 50, 33.3])
    expect(card?.caption).toBe('Waterline')
    expect(card?.tilt).toBeNull()
    expect(hullPanelCardOf({ ...floats, verdict: 'capsizes' })?.verdict).toBe('Capsizes')
  })

  it('a hull that sinks has a card with the most it can carry, and nothing to draw', () => {
    const card = hullPanelCardOf({
      body: { id: 'h1' },
      floats: false,
      verdict: 'sinks',
      massKg: 20,
      maxDisplacementKg: 1.8,
      summary: 'It sinks: 20 kg is more than the hull can displace, 1.8 kg in fresh water. SEALED',
      sealing: 'SEALED',
      assumptions: ['a'],
      notChecked: ['b'],
    })
    expect(card?.verdict).toBe('Sinks')
    expect(card?.numbers).toEqual([
      { label: 'Weight', value: '20 kg' },
      { label: 'Most it can carry', value: '1.8 kg' },
    ])
    expect(card?.summary).toBe('It sinks: 20 kg is more than the hull can displace, 1.8 kg in fresh water.')
    expect(card?.note).toBe('SEALED')
    expect(card?.pointMm).toBeNull()
    expect(card?.pathsMm).toEqual([])
  })

  it('is null for anything that is not a hull result', () => {
    expect(hullPanelCardOf(null)).toBeNull()
    expect(hullPanelCardOf({ error: 'x' })).toBeNull()
    expect(hullPanelCardOf({ verdict: 'stands', tipAngleDeg: 3 })).toBeNull()
  })
})

/** An `analyse_wing` result, trimmed to what the card reads (`TODO/ui-211`). */
const wingResult = {
  body: { id: 'w1', op: 'primitive.sketch' },
  lift: { totalN: 39.227, halfWingN: 19.613 },
  root: { shearN: 19.613, bendingMomentNm: 4.4312 },
  stall: { levelSpeedMPerS: 12.345 },
  wing: { spanMm: 400, rootMidChordMm: [60, 1.2, 0] },
  assumptions: ['Read as a right half.'],
  notChecked: ['No spar.'],
}
const withSpar = {
  ...wingResult,
  temperatureNote: 'PLA softens (its heat-deflection temperature, list_print_materials).',
  spar: {
    body: { id: 's1', op: 'primitive.cuboid' },
    peak: { stressMPa: 26.1, atMm: [30, -4, 0], where: 'at the held end, on the bottom face' },
    orientation: { recommended: 'as placed' },
    materials: [
      { id: 'pla', name: 'PLA', orientations: [{ orientation: 'as placed', margin: { value: 1.9, min: 1.5, max: 2.3 } }] },
      { id: 'petg', name: 'PETG', orientations: [{ orientation: 'as placed', margin: { value: 1.6, min: 1.3, max: 2 } }] },
    ],
    material: { id: 'petg' },
  },
  failsAtLoadFactor: [
    { material: 'pla', orientation: 'as placed', value: 7.6, min: 6, max: 9.2 },
    { material: 'petg', orientation: 'as placed', value: 6.4, min: 5.2, max: 8 },
  ],
}

describe('wingCardOf (TODO/ui-211)', () => {
  it('gives the loads with their units and no spar section without a spar, marking the root’s mid-chord', () => {
    const card = wingCardOf(wingResult)
    expect(card?.title).toBe('Wing loads')
    expect(card?.numbers).toEqual([
      { label: 'Lift', value: '39.2 N' },
      { label: 'Lift per half', value: '19.6 N' },
      { label: 'Root shear', value: '19.6 N' },
      { label: 'Root moment', value: '4.43 N·m' },
      { label: 'Stall speed (estimate)', value: '12.3 m/s' },
    ])
    expect(card?.margins).toEqual([])
    expect(card?.where).toBe('')
    expect(card?.bodyId).toBe('w1')
    expect(card?.pointMm).toEqual([60, 1.2, 0])
    expect(card?.label).toBe('Wing root')
    expect(card?.caption).toBe('Wing root')
    expect(card?.note).toBe('')
    expect(card?.assumptions).toEqual(['Read as a right half.'])
    expect(card?.notChecked).toEqual(['No spar.'])
  })

  it('adds the spar’s peak, margins and the g each material fails at, the chosen one first, and marks the spar', () => {
    const card = wingCardOf(withSpar)
    expect(card?.numbers.slice(5)).toEqual([
      { label: 'Peak stress', value: '26.1 MPa' },
      { label: 'Fails at, PETG', value: '6.4 g (5.2 to 8)' },
      { label: 'Fails at, PLA', value: '7.6 g (6 to 9.2)' },
    ])
    expect(card?.margins.map((margin) => margin.material)).toEqual(['PLA', 'PETG'])
    expect(card?.bodyId).toBe('s1')
    expect(card?.pointMm).toEqual([30, -4, 0])
    expect(card?.label).toBe('26.1 MPa')
    expect(card?.where).toContain('held end')
    expect(card?.orientation).toBe('as placed')
    expect(card?.note).toBe('PLA softens (its heat-deflection temperature).')
  })

  it('carries a stall warning, and is what analysisCardOf gives for a wing result', () => {
    expect(wingCardOf({ ...wingResult, stallWarning: 'Stalled.' })?.warning).toBe('Stalled.')
    expect(analysisCardOf(wingResult)).toEqual(wingCardOf(wingResult))
  })

  it('is not a card for anything else', () => {
    expect(wingCardOf(undefined)).toBeNull()
    expect(wingCardOf({ error: 'no' })).toBeNull()
  })
})

describe('the Lighten margin below 1 (TODO/core-184)', () => {
  const result = { mass: { beforeG: 10, afterG: 5 }, stress: { peakMPa: 30, where: 'at the clamp' }, material: { name: 'PLA' } }
  const shown = (/** @type {number} */ value) => lightenPanelCardOf(result, { value, min: value, max: value })?.margins[0]?.value.split(' ')[0]

  it('judges the unrounded number: exactly 1 and above are not below it', () => {
    expect([0.46, 0.996, 0.9996, 1 - 1e-12].map(belowOne)).toEqual([true, true, true, true])
    expect([1, 1.0004, 2].map(belowOne)).toEqual([false, false, false])
    expect([Number.NaN, -Infinity, Infinity, undefined, null].map(belowOne)).toEqual([false, false, false, false, false])
  })

  it('never shows a margin below 1 as 1, or one of 1 or more as below it', () => {
    expect([0.996, 0.9994, 0.9996, 1 - 1e-12].map(shown)).toEqual(['0.996', '0.999', '0.999', '0.999'])
    expect([1, 1.0004, 1.006].map(shown)).toEqual(['1', '1', '1.01'])
  })

  it('says nothing for a missing or non-finite margin', () => {
    for (const margin of [undefined, Number.NaN, Infinity, 1, 2]) expect(marginLine('PLA', margin, 0.5)).toBeNull()
  })

  it('uses the same figure in the line as in the card', () => {
    expect(marginLine('PLA', 0.9996, null)).toContain('PLA margin 0.999, below 1')
  })
})

describe('the note of a lightened part', () => {
  /** @param {any} more */
  const noteOf = (more) => lightenPanelCardOf({ mass: { beforeG: 10, afterG: 4 }, stress: { peakMPa: 3, ...more.stress }, lands: more.lands, support: more.support }, null)?.note

  it('says the support its faces need and a peak from coarse cells, both, the support first (TODO/FIND-core-197)', () => {
    expect(noteOf({})).toBe('')
    expect(noteOf({ support: { line: 'Needs support.' } })).toBe('Needs support.')
    expect(noteOf({ support: { line: 'Needs support.' }, stress: { caution: 'Reads low.' } })).toBe('Needs support. Reads low.')
    expect(noteOf({ lands: { moves: 'It moves more.' } })).toBe('It moves more.')
  })
})

describe('the peak away from where it is held and loaded (TODO/core-186)', () => {
  const LINE = 'The 21.8 MPa peak is within 5 mm of where the part is held or loaded; farther away the highest is 13.8 MPa.'

  it('says which figure is which, and with a margin which one it is judged on', () => {
    expect(clearLine(21.82, 13.77, false)).toBe(LINE)
    expect(clearLine(21.82, 13.77, true)).toBe(`${LINE} The margin uses 21.8, as a part can break there.`)
  })

  it('says one figure once: the same to three figures, or nothing to compare', () => {
    for (const clear of [14.96, 14.959, 15.2, undefined, null, 0, -1, Number.NaN, Infinity]) expect(clearLine(14.96, clear, true)).toBeNull()
    for (const peak of [undefined, Number.NaN, Infinity]) expect(clearLine(peak, 13.8, true)).toBeNull()
  })
})

describe('the Strength check and Stress analysis margin below 1 (TODO/core-200)', () => {
  /** @param {number} value */
  const margin = (value) => ({ value, min: value * 0.8, max: value * 1.2 })
  /** @param {string} name @param {number} placed @param {number} turned @param {string} [governedBy] */
  const material = (name, placed, turned, governedBy) => ({
    id: name.toLowerCase(),
    name,
    orientations: [
      { orientation: 'as placed', margin: margin(placed), ...(governedBy ? { governedBy } : {}) },
      { orientation: 'turned', margin: margin(turned), ...(governedBy ? { governedBy } : {}) },
    ],
  })
  const line = (/** @type {any[]} */ materials, loadCase = 'cantilever', recommended = 'as placed') => strengthBreakLine({ loadCase, materials, recommended })

  it('names every material below 1 in the recommended orientation', () => {
    expect(line([material('PLA', 0.93, 0.5), material('PETG', 0.5, 0.3)])).toBe(
      'At this load the part would break, printed as placed (PLA margin 0.93 and PETG margin 0.5, below 1). Lower the load or make the part bigger.',
    )
    expect(line([material('PLA', 0.3, 0.93)], 'cantilever', 'turned')).toBe(
      'At this load the part would break, printed turned (PLA margin 0.93, below 1). Lower the load or make the part bigger.',
    )
  })

  it('says which other material or orientation reaches 1, with its range and no approval', () => {
    expect(line([material('PLA', 0.93, 0.5), material('PETG', 1.1, 0.6)])).toBe(
      'At this load the part would break, printed as placed (PLA margin 0.93, below 1). Lower the load; PETG printed as placed has a margin of 1.1 (0.88 to 1.32), which goes below 1 at its low end and is not a pass.',
    )
    expect(line([material('PLA', 0.9, 1.2)])).toBe(
      'At this load the part would break, printed as placed (PLA margin 0.9, below 1). Lower the load; PLA printed turned has a margin of 1.2 (0.96 to 1.44), which goes below 1 at its low end and is not a pass.',
    )
  })

  it('a range wholly at 1 or above is still not a pass', () => {
    expect(line([material('PLA', 0.9, 0.5), material('PETG', 2, 0.6)])).toContain('PETG printed as placed has a margin of 2 (1.6 to 2.4), which is not a pass.')
  })

  it('says nothing at 1 and above, or with no judged margin', () => {
    expect(line([material('PLA', 1, 0.5), material('PETG', 2, 0.5)])).toBeNull()
    expect(line([material('PLA', Number.NaN, 0.5)])).toBeNull()
    expect(line([])).toBeNull()
    expect(strengthBreakLine({ loadCase: 'pressure', materials: undefined, recommended: undefined })).toBeNull()
  })

  it('a margin just below 1 is never written as 1, and an alternative just at 1 stays one', () => {
    expect(line([material('PLA', 0.9996, 0.5)])).toContain('PLA margin 0.999, below 1')
    expect(line([material('PLA', 0.999999, 0.5), material('PETG', 1.0004, 0.5)])).toContain('PETG printed as placed has a margin of 1 (')
  })

  it('a snap fit is bent less, never made bigger; a column that buckles says so', () => {
    expect(line([material('PLA', 0.5, 0.2)], 'snap_fit')).toBe(
      'At this deflection the part would break, printed as placed (PLA margin 0.5, below 1). Bend it less, or make the arm longer or thinner.',
    )
    expect(line([material('PLA', 0.5, 0.2, 'buckling')], 'column')).toContain('the part would buckle, printed as placed')
  })

  it('the stress analysis line is about the layers it was analysed with', () => {
    expect(layerBreakLine({ material: 'PLA', margin: 0.62, loads: 1, placed: true })).toBe(
      'At this load the part would break across its layers, printed as placed (PLA margin 0.62, below 1). Lower the load or make the part bigger.',
    )
    expect(layerBreakLine({ material: 'PETG', margin: 0.9999, loads: 2, placed: false })).toBe(
      'At these loads the part would break across its layers, printed in the direction given (PETG margin 0.999, below 1). Lower the loads or make the part bigger.',
    )
    for (const margin of [1, 3, null, undefined, Number.NaN, Infinity]) expect(layerBreakLine({ material: 'PLA', margin, loads: 1, placed: true })).toBeNull()
  })

  it('rounding for a result never carries a margin below 1 up to 1, and the card does not show it as 1', () => {
    expect(roundedMargin(0.9999999)).toBe(0.99999)
    expect(roundedMargin(1)).toBe(1)
    expect(roundedMargin(0.5123456)).toBe(0.51235)
    const card = analysisCardOf({
      peak: { stressMPa: 10 },
      orientation: { recommended: 'as placed' },
      materials: [{ name: 'PLA', orientations: [{ orientation: 'as placed', margin: { value: 0.99999, min: 0.9996, max: 1.2 } }] }],
      warning: 'the line',
    })
    expect(card?.margins).toEqual([{ material: 'PLA', value: '0.999 (0.999 to 1.2)' }])
    expect(card?.warning).toBe('the line')
  })
})
