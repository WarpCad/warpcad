// SPDX-License-Identifier: AGPL-3.0-or-later
// TODO/ui-057: the Library rows and Inspector schema of the gear recipes.
import { describe, expect, it } from 'vitest'

import { librarySectionsFor } from '../library.js'
import { evaluateOp } from '../kernel/index.js'
import { paramOptions, registry, structuredParamsOf } from '../kernel/registry.js'
import { GEAR_UI } from './catalogue.js'

const ORDER = [
  'gear.spur',
  'gear.ring',
  'gear.rack',
  'gear.bevel',
  'gear.worm',
  'gear.wormWheel',
  'gear.pair',
  'gear.bevelPair',
  'gear.wormPair',
]

describe('the Gears Library section', () => {
  const sections = librarySectionsFor(registry)
  const gears = sections.find((section) => section.id === 'gear')

  it('lists every gear recipe, single gears before pairs', () => {
    expect(gears?.title).toBe('Gears')
    expect(gears?.rows.map((row) => row.op)).toEqual(ORDER)
  })

  it('sits between Raspberry Pi and Text, and is the one collapsible catalogue section', () => {
    expect(sections.map((section) => section.id)).toEqual(['primitive', 'hardware', 'kit', 'raspberrypi', 'gear', 'text'])
    expect(sections.filter((section) => section.collapsible).map((section) => section.id)).toEqual(['gear'])
  })

  it('offers the helical gear as the spur row’s tooth style', () => {
    const spur = gears?.rows[0]
    expect(spur?.choice?.param).toBe('helixAngleDeg')
    expect(spur?.choice?.options.map((option) => option.label)).toEqual(['Straight', 'Helical 20°', 'Helical 30°'])
    expect(spur?.nameFor?.({ ...spur.defaults, helixAngleDeg: 20 })).toBe('Helical gear 24T')
    expect(spur?.nameFor?.({ ...spur.defaults })).toBe('Spur gear 24T')
  })

  it.each(ORDER)('%s builds from its row defaults, and from every tooth style', (op) => {
    const ui = GEAR_UI[op]
    expect(() => evaluateOp(op, ui.defaults)).not.toThrow()
    for (const option of ui.choice?.options ?? []) {
      const param = /** @type {string} */ (ui.choice?.param)
      expect(() => evaluateOp(op, { ...ui.defaults, [param]: option.value })).not.toThrow()
    }
  })

  it.each(ORDER)('%s describes every one of its defaults, within the range the recipe accepts', (op) => {
    const ui = GEAR_UI[op]
    const schema = paramOptions(op, ui.defaults)
    for (const [key, value] of Object.entries(ui.defaults)) {
      const field = schema[key]
      expect(field, `${op}.${key}`).toBeDefined()
      expect(field.testId).toBe(`gear-${key}`)
      if (field.kind === 'enum') expect(field.options.map((option) => option.value)).toContain(value)
      else if (field.max !== undefined) expect(value).toBeLessThanOrEqual(field.max)
    }
  })
})

describe('the spur gear’s Inspector schema', () => {
  const schema = /** @type {Record<string, any>} */ (paramOptions('gear.spur', GEAR_UI['gear.spur'].defaults))

  it('is ordered the way the panel reads, shaft fields last', () => {
    expect(Object.keys(schema)).toEqual([
      'teeth',
      'moduleMm',
      'pressureAngleDeg',
      'thicknessMm',
      'helixAngleDeg',
      'handedness',
      'herringbone',
      'boreMm',
    ])
    expect(schema.boreMm.group).toBe('shaft')
  })

  it('steps teeth as a whole number, and offers the three usual pressure angles', () => {
    expect(schema.teeth).toMatchObject({ integer: true, stepper: true, min: 3, max: 500 })
    expect(schema.pressureAngleDeg.quickPicks).toEqual([14.5, 20, 25])
  })

  it('prints the V1 circular pitch beside the module', () => {
    const at = paramOptions('gear.spur', { ...GEAR_UI['gear.spur'].defaults, moduleMm: 1.4 })
    expect(/** @type {any} */ (at.moduleMm).note).toBe('circularPitch ≈ 4.398 mm')
  })

  it('names the nested shaft features as editable beside the schema', () => {
    expect(structuredParamsOf('gear.spur')).toContain('keywayMm')
    expect(structuredParamsOf('gear.bevel')).not.toContain('hub')
    expect(structuredParamsOf('gear.rack')).toEqual([])
    expect(structuredParamsOf('hardware.bolt')).toEqual([])
  })
})
