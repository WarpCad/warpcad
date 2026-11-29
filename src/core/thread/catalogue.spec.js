// SPDX-License-Identifier: AGPL-3.0-or-later
// The thread rows and Inspector fields (TODO/ui-080): what the Library offers, which fields
// each thread shows, how Size, Series, Major Ø and Pitch stay consistent through an edit,
// the derived readouts and the History line.
import { describe, expect, it, vi } from 'vitest'

import { detailOf } from '../bom.js'
import { createDocument } from '../document.js'
import { describeBody } from '../inspector.js'
import { evaluateOp } from '../kernel/index.js'
import { paramOptions, registry } from '../kernel/registry.js'
import { LIBRARY_SECTIONS, recordsForDrop } from '../library.js'
import { effectiveDefaultsFor, rememberedFrom } from '../libraryDefaults.js'
import { compositeParamEditRecord } from '../paramEdit.js'
import { buildNameIndex, describeRow } from '../timelineLabel.js'
import { THREAD_OPS } from './catalogue.js'
import { FACET_WARNING_COUNT, threadReadouts, threadSummary, triangleCountOf } from './readouts.js'

vi.setConfig({ testTimeout: 60_000 })

const LOCAL = Object.freeze({ origin: 'local' })

/**
 * @param {string} op
 * @param {Record<string, unknown>} [overrides]
 */
function placed(op, overrides = {}) {
  const document = createDocument()
  for (const record of recordsForDrop(op, { x: 0, y: 0 }, document, overrides)) document.append(record, LOCAL)
  return document
}

/** @param {ReturnType<typeof createDocument>} document */
const first = (document) => document.bodies()[0]

/**
 * @param {ReturnType<typeof createDocument>} document
 * @param {Record<string, unknown>} changes
 */
function edit(document, changes) {
  const record = compositeParamEditRecord(document, first(document).id, changes)
  if (record !== null) document.reviseRecords([{ id: String(record.id), record }], LOCAL)
  return document.recordOf(first(document).id)?.params ?? {}
}

/** @param {ReturnType<typeof createDocument>} document @param {string} key */
const fieldOf = (document, key) => describeBody(first(document)).params.find((field) => field.key === key)

describe('the Threads section', () => {
  it('lists the four thread parts, collapsible, remembering their params', () => {
    const section = LIBRARY_SECTIONS.find((candidate) => candidate.id === 'thread')
    expect(section?.title).toBe('Threads')
    expect(section?.collapsible).toBe(true)
    expect(section?.rows.map((row) => row.op)).toEqual(['thread.rod', 'thread.hole', 'thread.nut', 'thread.pair'])
    expect(section?.rows.map((row) => row.label)).toEqual(['Threaded rod', 'Thread hole (cutter)', 'Threaded nut', 'Rod + hole pair'])
    expect(section?.rows.every((row) => row.operandCount === 0 && row.remembersParams)).toBe(true)
    expect(THREAD_OPS).toEqual(['thread.rod', 'thread.hole', 'thread.nut', 'thread.pair'])
  })

  it.each([...THREAD_OPS])('%s builds from its Library defaults and rests on the grid, axis up', (op) => {
    const ui = /** @type {NonNullable<(typeof registry)[string]['ui']>} */ (registry[op].ui)
    expect(() => evaluateOp(op, { ...ui.defaults })).not.toThrow()
    const description = describeBody(first(placed(op)))
    expect(description.boundsMm[0][2]).toBeCloseTo(0, 6)
  })

  it('names a placed rod after its row and reads its size and length in History', () => {
    const document = placed('thread.rod')
    expect(first(document).name).toBe('Threaded rod 1')
    const record = document.records[0]
    expect(describeRow(record, buildNameIndex(document.records))).toBe('Threaded rod 1 · M6×1 · 20 mm — placed')
    edit(document, { size: 'm8' })
    edit(document, { lengthMm: 25 })
    expect(describeRow(document.records[0], buildNameIndex(document.records))).toBe('Threaded rod 1 · M8×1.25 · 25 mm — placed')
  })
})

describe('thread fields', () => {
  it('a rod shows its own fields in order, with no clearance, and data-testids of the form thread-<param>', () => {
    const fields = describeBody(first(placed('thread.rod'))).params
    expect(fields.map((field) => field.key)).toEqual(['size', 'series', 'majorDiameterMm', 'pitchMm', 'lengthMm', 'starts', 'hand', 'profile', 'chamferMm'])
    expect(fields.map((field) => field.label)).toEqual(['Size', 'Series', 'Major Ø', 'Pitch', 'Length', 'Starts', 'Hand', 'Profile', 'Lead-in chamfer'])
    for (const field of fields) expect(field.testId).toBe(`thread-${field.key}`)
    expect(fields.find((field) => field.key === 'starts')?.stepper).toBe(true)
  })

  it.each(['thread.hole', 'thread.nut', 'thread.pair'])('%s, which has an internal side, shows Clearance', (op) => {
    expect(fieldOf(placed(op), 'clearanceMm')?.value).toBe(0.15)
  })

  it('a nut also shows its collar shape and width, at the nut table’s sizes', () => {
    const document = placed('thread.nut')
    expect(fieldOf(document, 'shape')?.value).toBe('hex')
    expect(fieldOf(document, 'widthMm')).toMatchObject({ label: 'Across flats', value: 10 })
    expect(fieldOf(document, 'lengthMm')?.value).toBe(5.2)
  })

  it('shows a standard size’s major diameter and pitch', () => {
    const document = placed('thread.rod')
    expect(fieldOf(document, 'majorDiameterMm')?.value).toBe(6)
    expect(fieldOf(document, 'pitchMm')?.value).toBe(1)
  })

  it('offers every table size, in size order, then Custom', () => {
    const size = /** @type {any} */ (paramOptions('thread.rod', { size: 'm6' }).size)
    const values = size.options.map((/** @type {any} */ option) => option.value)
    expect(values.slice(0, 3)).toEqual(['m1', 'm1.2', 'm1.4'])
    expect(values.slice(-3)).toEqual(['7/8', '1', 'custom'])
    expect(size.options.find((/** @type {any} */ option) => option.value === '1/4').label).toBe('1/4 in')
    expect(size.options.find((/** @type {any} */ option) => option.value === 'm8').label).toBe('M8')
  })

  it('names the series UNC and UNF on a unified size, and offers #0 only its fine series', () => {
    const unified = /** @type {any} */ (paramOptions('thread.rod', { size: '1/4' }).series)
    expect(unified.options.map((/** @type {any} */ option) => option.label)).toEqual(['Coarse (UNC)', 'Fine (UNF)'])
    const smallest = /** @type {any} */ (paramOptions('thread.rod', { size: '#0', series: 'fine' }).series)
    expect(smallest.options.map((/** @type {any} */ option) => option.value)).toEqual(['fine'])
  })
})

describe('editing keeps size, series, diameter and pitch consistent', () => {
  it('a new size takes that size’s diameter and pitch', () => {
    expect(edit(placed('thread.rod'), { size: 'm8' })).toMatchObject({ size: 'm8', series: 'coarse', majorDiameterMm: 8, pitchMm: 1.25 })
  })

  it('a new series takes its pitch', () => {
    const document = placed('thread.rod')
    edit(document, { size: 'm8' })
    expect(edit(document, { series: 'fine' })).toMatchObject({ size: 'm8', series: 'fine', majorDiameterMm: 8, pitchMm: 1 })
  })

  it('a size without the current series moves to the one it has', () => {
    expect(edit(placed('thread.rod'), { size: '#0' })).toMatchObject({ size: '#0', series: 'fine', majorDiameterMm: expect.closeTo(1.524, 6) })
  })

  it('typing a pitch makes the size Custom and keeps the diameter', () => {
    const document = placed('thread.rod')
    const params = edit(document, { pitchMm: 0.9 })
    expect(params).toMatchObject({ size: 'custom', majorDiameterMm: 6, pitchMm: 0.9 })
    expect(params).not.toHaveProperty('series')
    expect(fieldOf(document, 'series')).toBeUndefined()
    expect(fieldOf(document, 'size')?.value).toBe('custom')
  })

  it('choosing Custom keeps the numbers the size had', () => {
    expect(edit(placed('thread.rod'), { size: 'custom' })).toMatchObject({ size: 'custom', majorDiameterMm: 6, pitchMm: 1 })
  })

  it('typing the size’s own diameter changes nothing', () => {
    const document = placed('thread.rod')
    expect(compositeParamEditRecord(document, first(document).id, { majorDiameterMm: 6 })).toBeNull()
  })

  it('typing a unified pitch as the field shows it, to two decimals, keeps the standard size', () => {
    const document = placed('thread.rod')
    edit(document, { size: '#10' })
    edit(document, { series: 'fine' })
    expect(edit(document, { pitchMm: 0.79 })).toMatchObject({ size: '#10', series: 'fine', pitchMm: expect.closeTo(25.4 / 32, 9) })
  })

  it('a custom thread goes back to a standard size', () => {
    const document = placed('thread.rod')
    edit(document, { majorDiameterMm: 11 })
    expect(edit(document, { size: 'm10' })).toMatchObject({ size: 'm10', series: 'coarse', majorDiameterMm: 10, pitchMm: 1.5 })
  })

  it('a nut’s new size takes that nut’s width and height; a size with no nut row keeps them', () => {
    const document = placed('thread.nut')
    expect(edit(document, { size: 'm8' })).toMatchObject({ widthMm: 13, lengthMm: 6.8 })
    expect(() => edit(document, { size: 'custom' })).not.toThrow()
    expect(document.recordOf(first(document).id)?.params).toMatchObject({ widthMm: 13, lengthMm: 6.8 })
  })

  it('changing Pitch and Length moves the derived Lead and the bounding box', () => {
    const document = placed('thread.rod')
    edit(document, { pitchMm: 1.5, starts: 2 })
    edit(document, { lengthMm: 30 })
    const description = describeBody(first(document))
    expect(description.readouts?.rows.find((row) => row.key === 'lead')?.value).toBe('3 mm')
    expect(description.sizeMm[2]).toBeCloseTo(30, 2)
    expect(description.sizeMm[0]).toBeCloseTo(6, 2)
  })

  it('an edit the recipe refuses names the field', () => {
    const document = placed('thread.rod')
    expect(() => edit(document, { pitchMm: 20 })).toThrow(/no core is left/)
    expect(document.recordOf(first(document).id)?.params).toMatchObject({ size: 'm6' })
  })
})

describe('readouts', () => {
  it('reads out minor diameter, lead and depth from the profile maths', () => {
    const readouts = /** @type {NonNullable<ReturnType<typeof threadReadouts>>} */ (threadReadouts('thread.rod', { size: 'm6', lengthMm: 20 }, 1000))
    expect(readouts.prefix).toBe('thread')
    expect(readouts.rows.map((row) => [row.key, row.label])).toEqual([
      ['minorDiameter', 'Minor Ø'],
      ['lead', 'Lead'],
      ['depth', 'Thread depth'],
      ['triangles', 'Triangles'],
    ])
    expect(readouts.rows[0].mm).toBeCloseTo(6 - 2 * (5 / 8) * (Math.sqrt(3) / 2), 9)
    expect(readouts.rows[3].value).toBe('1,000')
    expect(readouts.warnings).toEqual([])
  })

  it('warns past the facet threshold, and for a thread shorter than one turn', () => {
    const heavy = threadReadouts('thread.rod', { size: 'm6', lengthMm: 20 }, FACET_WARNING_COUNT + 1)
    expect(heavy?.warnings.join(' ')).toMatch(/200,000 triangles/)
    const short = threadReadouts('thread.rod', { size: 'm6', lengthMm: 0.5 }, 10)
    expect(short?.warnings.join(' ')).toMatch(/less than one turn/)
  })

  it('is null for another op and for params that do not build', () => {
    expect(threadReadouts('primitive.cuboid', {}, 1)).toBeNull()
    expect(threadReadouts('thread.rod', { size: 'm6' }, 1)).toBeNull()
  })

  it('counts a placed rod’s triangles off its own geometry', () => {
    const document = placed('thread.rod')
    const geometry = first(document).geometry
    const count = triangleCountOf(geometry)
    expect(count).toBeGreaterThan(10_000)
    const description = describeBody(first(document))
    expect(description.readouts?.rows.find((row) => row.key === 'triangles')?.value).toBe(count.toLocaleString('en-US'))
  })

  it('summarises metric, unified, custom and multi-start threads', () => {
    expect(threadSummary('thread.rod', { size: 'm6', lengthMm: 20 })).toBe('M6×1 · 20 mm')
    expect(threadSummary('thread.rod', { size: '1/4', lengthMm: 12 })).toBe('1/4-20 · 12 mm')
    expect(threadSummary('thread.rod', { size: 'custom', majorDiameterMm: 11, pitchMm: 1.5, lengthMm: 8 })).toBe('Ø11×1.5 · 8 mm')
    expect(threadSummary('thread.rod', { size: 'm6', lengthMm: 20, starts: 2, hand: 'left' })).toBe('M6×1 · 2 starts · left hand · 20 mm')
    expect(threadSummary('thread.nut', { size: 'm6' })).toBe('M6×1 · 5.2 mm')
    expect(threadSummary('thread.rod', { size: 'm6', lengthMm: { $var: 'length' } })).toBeNull()
    expect(threadSummary('primitive.cuboid', {})).toBeNull()
  })

  it('names a thread’s size in the bill of materials', () => {
    expect(detailOf('thread.rod', { size: 'm6', lengthMm: 20 })).toBe('M6×1 · 20 mm')
  })
})

describe('the Library remembers a thread', () => {
  it('starts the next drag from a custom thread’s own numbers', () => {
    const document = placed('thread.rod')
    const params = edit(document, { pitchMm: 0.9 })
    const remembered = rememberedFrom('thread.rod', params)
    const row = /** @type {any} */ (LIBRARY_SECTIONS.find((section) => section.id === 'thread')?.rows[0])
    expect(effectiveDefaultsFor(row, remembered)).toMatchObject({ size: 'custom', majorDiameterMm: 6, pitchMm: 0.9 })
  })
})
