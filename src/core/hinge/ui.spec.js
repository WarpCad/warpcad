// SPDX-License-Identifier: AGPL-3.0-or-later
// The hinge's reach into the app (TODO/ui-165): Library section, Inspector schema and
// headings, readouts, History label. The kernel's own behaviour is in the recipe specs.
import { describe, expect, it } from 'vitest'

import { createDocument } from '../document.js'
import { describeBody } from '../inspector.js'
import { LIBRARY_SECTIONS, libraryRow, recordsForDrop } from '../library.js'
import { paramOptions, registry } from '../kernel/registry.js'
import { buildNameIndex, describeRow } from '../timelineLabel.js'
import { HINGE_FIELDS, HINGE_LIBRARY_ROWS, HINGE_UI, hingeParamSchema } from './catalogue.js'

/**
 * @param {string} op
 * @param {Record<string, any>} [overrides]
 */
function placed(op, overrides = {}) {
  const document = createDocument()
  const records = recordsForDrop(op, { x: 0, y: 0 }, document, overrides)
  document.appendAll(records, { origin: 'local' })
  return { document, record: records[0], body: document.bodies()[0] }
}

describe('HINGE_UI', () => {
  it('names the two rows and gives each a Pin choice from HINGE_LIBRARY_ROWS, in order', () => {
    expect(HINGE_UI['hinge.butt'].label).toBe('Hinge')
    expect(HINGE_UI['hinge.clevis'].label).toBe('Clevis pivot')
    expect(HINGE_UI['hinge.butt'].choice?.options.map((o) => o.value)).toEqual(['printInPlace', 'bolt'])
    expect(HINGE_UI['hinge.clevis'].choice?.options.map((o) => o.value)).toEqual(['bolt', 'printInPlace'])
    for (const op of /** @type {const} */ (['hinge.butt', 'hinge.clevis'])) {
      const ui = HINGE_UI[op]
      expect(ui.choice?.param).toBe('pin')
      expect(ui.choice?.label).toBe('Pin')
      expect(ui.orderedBySchema).toBe(true)
      expect(ui.defaults.pin).toBe(ui.choice?.options[0].value)
      const rows = HINGE_LIBRARY_ROWS.filter((row) => row.op === op)
      expect(ui.choice?.options.map((o) => o.label)).toEqual(rows.map((row) => row.label))
    }
  })

  it('is wired into the registry', () => {
    expect(registry['hinge.butt'].ui).toBe(HINGE_UI['hinge.butt'])
    expect(registry['hinge.clevis'].ui).toBe(HINGE_UI['hinge.clevis'])
  })
})

describe('the Hinges Library section', () => {
  it('sits after Threads, collapsible, remembers params, with the two rows in order', () => {
    const ids = LIBRARY_SECTIONS.map((section) => section.id)
    expect(ids.indexOf('hinge')).toBe(ids.indexOf('thread') + 1)
    expect(ids.indexOf('text')).toBe(ids.indexOf('hinge') + 1)
    const section = LIBRARY_SECTIONS.find((candidate) => candidate.id === 'hinge')
    expect(section?.title).toBe('Hinges')
    expect(section?.collapsible).toBe(true)
    expect(section?.remembersParams).toBe(true)
    expect(section?.rows.map((row) => row.op)).toEqual(['hinge.butt', 'hinge.clevis'])
    expect(libraryRow('hinge.clevis')?.choice?.param).toBe('pin')
  })

  it('builds every row at every Pin choice', () => {
    for (const row of LIBRARY_SECTIONS.find((s) => s.id === 'hinge')?.rows ?? []) {
      for (const option of row.choice?.options ?? []) {
        const { body } = placed(row.op, { pin: option.value })
        expect(body.geometry, `${row.op} ${String(option.value)}`).toBeTruthy()
      }
    }
  })
})

describe('hingeParamSchema', () => {
  it('a bolted clevis has bolt fields and no printed-pin fields; derived defaults show', () => {
    const schema = hingeParamSchema('hinge.clevis', { pin: 'bolt' })
    expect(schema).not.toHaveProperty('pinDiameterMm')
    expect(schema).not.toHaveProperty('radialClearanceMm')
    expect(schema).toHaveProperty('boltSize')
    expect(schema.knuckleDiameterMm.default).toBeCloseTo(15, 6)
    expect(schema.clevisLugThicknessMm.default).toBeCloseTo(9.5, 6)
    expect(schema.boltSize.testId).toBe('hinge-boltSize')
    expect(schema.boltSize.kind).toBe('enum')
    expect(schema.angleDeg.unit).toBe('deg')
  })

  it('a print-in-place hinge has no bolt fields', () => {
    const schema = hingeParamSchema('hinge.butt', { pin: 'printInPlace' })
    expect(schema).not.toHaveProperty('boltSize')
    expect(schema).not.toHaveProperty('springWasher')
    expect(schema).toHaveProperty('radialClearanceMm')
  })

  it('knuckles and holes per leaf are integer steppers, not millimetres', () => {
    const schema = hingeParamSchema('hinge.butt', { pin: 'printInPlace', leafHoles: 'm3' })
    expect(schema.knuckles).toMatchObject({ kind: 'number', unit: '', integer: true, stepper: true, min: 2 })
    expect(schema.leafHoleCount).toMatchObject({ kind: 'number', unit: '', integer: true, stepper: true, min: 1 })
  })

  it('carries each field’s group as an Inspector heading, in catalogue order', () => {
    const schema = hingeParamSchema('hinge.clevis', { pin: 'bolt' })
    const headings = [...new Set(Object.values(schema).map((field) => field.heading))]
    expect(headings).toEqual(['Type', 'Size', 'Lugs', 'Clearances', 'Hardware', 'Pose'])
  })

  it('falls back to every applicable field, without defaults, for an unbuildable record', () => {
    const schema = hingeParamSchema('hinge.butt', { pin: 'printInPlace', knuckles: 1 })
    expect(Object.keys(schema).length).toBeGreaterThan(5)
    expect(schema.lengthMm).not.toHaveProperty('default')
  })

  it('is what the registry hands the Inspector and the Assistant', () => {
    expect(Object.keys(paramOptions('hinge.clevis', { pin: 'bolt' }))).toEqual(Object.keys(hingeParamSchema('hinge.clevis', { pin: 'bolt' })))
    expect(paramOptions('hinge.clevis', { pin: 'bolt' })).not.toHaveProperty('pinDiameterMm')
  })

  it('covers every catalogue field of the op across the pins', () => {
    const seen = new Set()
    for (const pin of ['printInPlace', 'bolt', 'rod']) {
      for (const key of Object.keys(hingeParamSchema('hinge.butt', { pin, leafHoles: 'm3' }))) seen.add(key)
    }
    for (const field of HINGE_FIELDS.filter((f) => f.ops.includes('hinge.butt') && f.param !== 'bore' && f.param !== 'coneAngleDeg')) {
      expect(seen.has(field.param), field.param).toBe(true)
    }
  })
})

describe('the Inspector for a placed hinge', () => {
  it('lists the applicable fields in schema order with their headings, and the readouts', () => {
    const { body } = placed('hinge.clevis', { pin: 'bolt', boltSize: 'm5', springWasher: 'split' })
    const description = describeBody(body)
    const keys = description.params.map((field) => field.key)
    expect(keys[0]).toBe('pin')
    expect(keys).toContain('boltSize')
    expect(keys).not.toContain('pinDiameterMm')
    const clevisLug = description.params.find((field) => field.key === 'clevisLugThicknessMm')
    expect(clevisLug?.value).toBeCloseTo(9.5, 6)
    expect(clevisLug?.heading).toBe('Lugs')
    expect(description.params.find((field) => field.key === 'pin')?.heading).toBe('Type')
    expect(description.readouts?.prefix).toBe('hinge')
    const bolt = description.readouts?.rows.find((row) => row.key === 'boltLength')
    expect(bolt?.value).toBe('M5 × 20 (needs ≥ 19.6 mm)')
  })
})

describe('History and the bill of materials', () => {
  it('reads the hinge’s name and summary', () => {
    const { record } = placed('hinge.clevis', { pin: 'bolt', boltSize: 'm5', springWasher: 'split' })
    expect(record.name).toBe('Clevis pivot 1')
    expect(describeRow(record, buildNameIndex([record]))).toBe('Clevis pivot 1 · M5 · split washer — placed')
  })

  it('numbers the butt hinge as Hinge', () => {
    const { record } = placed('hinge.butt', { pin: 'printInPlace' })
    expect(record.name).toBe('Hinge 1')
    expect(describeRow(record, buildNameIndex([record]))).toMatch(/^Hinge 1 · .+ — placed$/)
  })
})
