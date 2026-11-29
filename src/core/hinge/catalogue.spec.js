// SPDX-License-Identifier: AGPL-3.0-or-later
// The hinge catalogue (TODO/core-095): the four Library rows and which Inspector fields apply.
import { describe, expect, it } from 'vitest'

import { HINGE_FIELDS, HINGE_GROUPS, HINGE_LIBRARY_ROWS, hingeFieldsFor } from './catalogue.js'
import { hingeParamsOf } from './dimensions.js'

/** @param {ReturnType<typeof hingeFieldsFor>} fields */
const paramsOf = (fields) => fields.map(({ field }) => field.param)

describe('the hinge catalogue', () => {
  it('lists the four Library rows in the task’s order', () => {
    expect(HINGE_LIBRARY_ROWS.map((row) => [row.label, row.op, row.params.pin])).toEqual([
      ['Print-in-place hinge', 'hinge.butt', 'printInPlace'],
      ['Bolted hinge', 'hinge.butt', 'bolt'],
      ['Bolted clevis pivot', 'hinge.clevis', 'bolt'],
      ['Print-in-place clevis pivot', 'hinge.clevis', 'printInPlace'],
    ])
  })

  it('describes exactly the params each op accepts, in a known group', () => {
    for (const op of /** @type {const} */ (['hinge.butt', 'hinge.clevis'])) {
      const described = HINGE_FIELDS.filter((field) => field.ops.includes(op)).map((field) => field.param)
      expect(new Set(described)).toEqual(new Set(hingeParamsOf(op)))
    }
    for (const field of HINGE_FIELDS) expect(HINGE_GROUPS).toContain(field.group)
  })

  it('a count is a whole number and says it is not millimetres (ai-053)', () => {
    const knuckles = HINGE_FIELDS.find((field) => field.param === 'knuckles')
    expect(knuckles?.kind).toBe('integer')
    expect(knuckles?.unit).toBeUndefined()
    expect(knuckles?.description).toMatch(/whole number/)
    expect(knuckles?.description).toMatch(/not millimetres/)
  })

  it('leaves out the fields that do not apply to the pin, not disables them', () => {
    const printed = paramsOf(hingeFieldsFor('hinge.butt', {}))
    expect(printed).toContain('radialClearanceMm')
    expect(printed).not.toContain('boltSize')
    const bolted = paramsOf(hingeFieldsFor('hinge.clevis', {}))
    expect(bolted).toEqual(expect.arrayContaining(['boltSize', 'fit', 'head', 'nutStyle', 'nutType', 'springWasher', 'springWasherAt', 'plainWashers', 'angleDeg']))
    expect(bolted).not.toContain('radialClearanceMm')
    expect(bolted).not.toContain('insertDiameterMm')
    expect(paramsOf(hingeFieldsFor('hinge.clevis', { nutStyle: 'insert' }))).toContain('insertDiameterMm')
    expect(paramsOf(hingeFieldsFor('hinge.clevis', { springWasher: 'none' }))).not.toContain('springWasherAt')
  })

  it('gives each field the value the hinge builds with, derived ones included', () => {
    const fields = hingeFieldsFor('hinge.clevis', {})
    expect(fields.find(({ field }) => field.param === 'knuckleDiameterMm')?.value).toBe(15)
    expect(hingeFieldsFor('hinge.butt', { knuckles: 0 })).toEqual([])
  })
})
