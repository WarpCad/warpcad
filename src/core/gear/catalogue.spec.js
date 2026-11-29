// SPDX-License-Identifier: AGPL-3.0-or-later
// TODO/ui-057: the Library rows and Inspector schema of the gear recipes.
import { describe, expect, it } from 'vitest'

import { librarySectionsFor } from '../library.js'
import { evaluateOp } from '../kernel/index.js'
import { paramOptions, registry, structuredParamsOf } from '../kernel/registry.js'
import { GEAR_UI } from './catalogue.js'
import { shaftFeaturesOf } from './features.js'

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
  'gear.planetary',
]

describe('the Gears Library section', () => {
  const sections = librarySectionsFor(registry)
  const gears = sections.find((section) => section.id === 'gear')

  it('lists every gear recipe, single gears before pairs', () => {
    expect(gears?.title).toBe('Gears')
    expect(gears?.rows.map((row) => row.op)).toEqual(ORDER)
  })

  it('sits after Raspberry Pi and is collapsible, as Threads after it is', () => {
    expect(sections.map((section) => section.id)).toEqual(['primitive', 'hardware', 'kit', 'raspberrypi', 'gear', 'thread', 'hinge', 'text'])
    expect(sections.filter((section) => section.collapsible).map((section) => section.id)).toEqual(['gear', 'thread', 'hinge'])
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
    expect(structuredParamsOf('gear.bevel')).toContain('hub')
    expect(structuredParamsOf('gear.bevel')).not.toContain('lighteningHoles')
    expect(structuredParamsOf('gear.rack')).toEqual([])
    expect(structuredParamsOf('hardware.bolt')).toEqual([])
  })
})

describe('the planetary row (TODO/core-049)', () => {
  const defaults = GEAR_UI['gear.planetary'].defaults

  it('is named for its sun and planet teeth', () => {
    expect(GEAR_UI['gear.planetary'].nameFor?.({ ...defaults })).toBe('Planetary set 12:18')
  })

  it.each([
    [2, 1],
    [3, 3],
    [4, 2],
    [5, 5],
    [6, 3],
  ])('with %i planets steps a tooth count by %i, so a step keeps the spacing equal', (planets, step) => {
    const schema = paramOptions('gear.planetary', { ...defaults, planets })
    for (const key of ['sunTeeth', 'planetTeeth']) {
      expect(schema[key]).toMatchObject({ stepper: true, step })
    }
  })

  it('offers only the planet counts these teeth take, as one-tap picks and no stepper', () => {
    const planets = paramOptions('gear.planetary', defaults).planets
    expect(planets).toMatchObject({ quickPicks: [2, 3, 4] })
    expect(planets).not.toHaveProperty('stepper', true)
    expect(paramOptions('gear.planetary', { ...defaults, planetTeeth: 17 }).planets).toMatchObject({ quickPicks: [2] })
  })

  it('offers no picks, rather than throwing, for teeth no set can have', () => {
    expect(paramOptions('gear.planetary', { ...defaults, sunTeeth: 2 }).planets).not.toHaveProperty('quickPicks')
  })

  it('keeps the sun’s shaft features editable params, though the Inspector does not list them', () => {
    expect(structuredParamsOf('gear.planetary')).toContain('sunHub')
    expect(shaftFeaturesOf('gear.planetary', defaults)).toBeNull()
  })
})
