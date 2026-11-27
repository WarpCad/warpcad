// SPDX-License-Identifier: AGPL-3.0-or-later
// TODO/ui-057: what the Inspector shows for a placed gear.
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { describeSelection } from './inspector.js'
import { recordsForDrop } from './library.js'
import { compositeParamEditRecord } from './paramEdit.js'

/**
 * @param {string} op
 * @param {Record<string, any>} [overrides]
 * @param {string} [partName]
 */
function described(op, overrides = {}, partName = undefined) {
  const document = createDocument()
  const records = recordsForDrop(op, { x: 0, y: 0 }, document, overrides)
  for (const record of records) document.append(record, { origin: 'local' })
  const id = /** @type {string} */ (records[0].id)
  const selection = describeSelection(document.bodies(), [id], {
    document,
    records: document.records,
    subPart: partName === undefined ? null : { bodyId: id, partName },
  })
  return /** @type {import('./inspector.js').BodyDescription} */ (selection.body)
}

describe('a selected spur gear', () => {
  const body = described('gear.spur')

  it('is named for its tooth count and lists its fields in the schema’s order', () => {
    expect(body.name).toMatch(/^Spur gear 24T/)
    expect(body.params.map((field) => field.key)).toEqual([
      'teeth',
      'moduleMm',
      'pressureAngleDeg',
      'thicknessMm',
      'helixAngleDeg',
      'handedness',
      'herringbone',
      'boreMm',
    ])
  })

  it('carries each field’s hints to the panel', () => {
    const field = (/** @type {string} */ key) => body.params.find((candidate) => candidate.key === key)
    expect(field('teeth')).toMatchObject({ stepper: true, integer: true, min: 3, max: 500, testId: 'gear-teeth' })
    expect(field('moduleMm')).toMatchObject({ note: 'circularPitch ≈ 6.283 mm', unit: 'mm' })
    expect(field('pressureAngleDeg')).toMatchObject({ quickPicks: [14.5, 20, 25], unit: 'deg' })
    expect(field('herringbone')).toMatchObject({ kind: 'enum', value: false })
    expect(field('boreMm')).toMatchObject({ group: 'shaft' })
  })

  it('stands flat on the grid, axis up', () => {
    expect(body.boundsMm[0][2]).toBeCloseTo(0, 6)
    expect(body.sizeMm[2]).toBeCloseTo(8, 6)
    expect(body.sizeMm[0]).toBeCloseTo(52, 2)
  })

  it('reads out its derived numbers and offers the shaft features', () => {
    expect(body.readouts?.rows.find((row) => row.key === 'pitchDiameter')?.value).toBe('48 mm')
    expect(body.shaft?.features.map((feature) => feature.key)).toContain('keywayMm')
  })
})

describe('a pair', () => {
  it('reads the pair’s numbers whole, and one gear’s when its part is selected', () => {
    expect(described('gear.pair').readouts?.rows.map((row) => row.key)).toContain('centreDistance')
    const pinion = described('gear.pair', {}, 'pinion')
    expect(pinion.readouts?.rows.find((row) => row.key === 'pitchDiameter')?.value).toBe('36 mm')
    expect(pinion.shaft).toBeUndefined()
  })
})

describe('a planetary set (TODO/core-049)', () => {
  it('reads the whole set, steps its teeth, and offers no shaft group', () => {
    const body = described('gear.planetary')
    expect(body.readouts?.rows.find((row) => row.key === 'ringTeeth')?.value).toBe('48')
    expect(body.params.find((field) => field.key === 'sunTeeth')).toMatchObject({ stepper: true, step: 3 })
    expect(body.params.find((field) => field.key === 'planets')).toMatchObject({ quickPicks: [2, 3, 4] })
    expect(body.shaft).toBeUndefined()
  })

  it.each([
    ['sun', 'pitchDiameter', '24 mm'],
    ['planet-2', 'pitchDiameter', '36 mm'],
    ['ring', 'pitchDiameter', '96 mm'],
    ['pins', 'pinDiameter', '3 mm'],
  ])('reads the %s part when it is selected', (part, key, value) => {
    const body = described('gear.planetary', {}, part)
    expect(body.readouts?.rows.find((row) => row.key === key)?.value).toBe(value)
  })
})

describe('a gear drilled into inside a group', () => {
  it('keeps the gear’s labels and units, read-only, and reads out its sizes', () => {
    const document = createDocument()
    const ids = ['gear.spur', 'primitive.cuboid'].map((op, index) => {
      const records = recordsForDrop(op, { x: index * 80, y: 0 }, document)
      for (const record of records) document.append(record, { origin: 'local' })
      return { root: /** @type {string} */ (records[0].id), terminal: /** @type {string} */ (records.at(-1)?.id) }
    })
    document.append(
      { id: 'group-1', op: 'group.assemble', name: 'Group 1', params: { names: ['wheel gear', 'box'] }, consumes: ids.map((entry) => entry.terminal), operands: ids.map((entry) => entry.terminal) },
      { origin: 'local' }
    )
    const selection = describeSelection(document.bodies(), ['group-1'], {
      document,
      records: document.records,
      subPart: { bodyId: 'group-1', partName: 'wheel gear' },
    })
    const body = /** @type {import('./inspector.js').BodyDescription} */ (selection.body)
    const field = (/** @type {string} */ key) => body.params.find((candidate) => candidate.key === key)
    expect(field('moduleMm')).toMatchObject({ label: 'Module', unit: 'mm' })
    expect(field('pressureAngleDeg')).toMatchObject({ label: 'Pressure angle', unit: 'deg' })
    expect(body.readouts?.rows.find((row) => row.key === 'pitchDiameter')?.value).toBe('48 mm')
    expect(body.shaft).toBeUndefined()
  })
})

describe('a gear the Library did not place', () => {
  /** @param {string} op @param {Record<string, any>} params */
  function appended(op, params) {
    const document = createDocument()
    document.append({ id: 'g', op, name: 'G', params }, { origin: 'local' })
    const selection = describeSelection(document.bodies(), ['g'], { document, records: document.records })
    const body = /** @type {import('./inspector.js').BodyDescription} */ (selection.body)
    const valueOf = (/** @type {string} */ key) => body.params.find((field) => field.key === key)?.value
    return { document, body, valueOf }
  }

  it('shows what it is built with, never the Library row’s drag defaults', () => {
    const { valueOf } = appended('gear.spur', { teeth: 20, moduleMm: 3, thicknessMm: 4 })
    expect(valueOf('boreMm')).toBe(0)
    expect(valueOf('pressureAngleDeg')).toBe(20)
    expect(appended('gear.ring', { teeth: 48, moduleMm: 3, thicknessMm: 4 }).valueOf('rimThicknessMm')).toBe(12)
    const rack = appended('gear.rack', { moduleMm: 3, thicknessMm: 4 })
    expect(rack.valueOf('teeth')).toBe(10)
    expect(rack.valueOf('heightMm')).toBeGreaterThan(0)
    expect(appended('gear.bevel', { teeth: 20, mateTeeth: 20, moduleMm: 3 }).valueOf('faceWidthMm')).toBeGreaterThan(0)
  })

  it('lists a param the record carries that no drag writes, so nothing shaping it is hidden', () => {
    const { document, valueOf } = appended('gear.spur', { teeth: 20, moduleMm: 2, thicknessMm: 4, profileShift: 0.2, backlashMm: 0.1 })
    expect(valueOf('profileShift')).toBe(0.2)
    expect(valueOf('backlashMm')).toBe(0.1)
    expect(compositeParamEditRecord(document, 'g', { profileShift: 0.3 })?.params?.profileShift).toBe(0.3)
  })

  it('reads V1’s names, and an edit writes the canonical ones only', () => {
    const params = { circularPitch: 4, toothCount: 20, thicknessMm: 4, backlash: 0.1, centerHoleDiameter: 3 }
    const { document, body, valueOf } = appended('gear.spur', params)
    expect(valueOf('teeth')).toBe(20)
    expect(valueOf('boreMm')).toBe(3)
    expect(body.readouts?.rows.find((row) => row.key === 'pitchDiameter')?.value).toBe('25.46 mm')
    const edited = compositeParamEditRecord(document, 'g', { teeth: 25 })?.params
    expect(edited).toMatchObject({ teeth: 25, boreMm: 3, clearanceMm: 0 })
    for (const name of Object.keys(params).filter((key) => key !== 'thicknessMm')) expect(edited).not.toHaveProperty(name)
  })
})

describe('anything that is not a gear', () => {
  it('has no readouts and no shaft group', () => {
    const cube = described('primitive.cuboid')
    expect(cube.readouts).toBeUndefined()
    expect(cube.shaft).toBeUndefined()
  })
})
