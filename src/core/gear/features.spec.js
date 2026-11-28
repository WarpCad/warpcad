// SPDX-License-Identifier: AGPL-3.0-or-later
// TODO/ui-057: the Shaft & hub group over core-048's nested params.
import { describe, expect, it } from 'vitest'

import { createDocument } from '../document.js'
import { evaluateOp } from '../kernel/index.js'
import { paramOptions } from '../kernel/registry.js'
import { compositeParamEditRecord } from '../paramEdit.js'
import { impactOf } from '../dependents.js'
import { recordsForDrop } from '../library.js'
import { GEAR_UI } from './catalogue.js'
import { featureDefault, shaftFeaturesOf } from './features.js'

/** @param {string} op */
function placed(op) {
  const document = createDocument()
  const records = recordsForDrop(op, { x: 0, y: 0 }, document)
  for (const record of records) document.append(record, { origin: 'local' })
  return { document, id: /** @type {string} */ (records[0].id) }
}

describe('shaftFeaturesOf', () => {
  it('offers a spur gear and a worm wheel every core-048 feature, off until asked for', () => {
    for (const op of ['gear.spur', 'gear.wormWheel']) {
      const shaft = shaftFeaturesOf(op, GEAR_UI[op].defaults)
      expect(shaft?.features.map((feature) => feature.key)).toEqual(['dFlatMm', 'keywayMm', 'nutTrap', 'hub', 'setScrew', 'lighteningHoles'])
      expect(shaft?.features.every((feature) => !feature.on)).toBe(true)
      expect(shaft?.boreFit).toBe('')
    }
  })

  it('offers a bevel every feature but lightening holes (core-087)', () => {
    const shaft = shaftFeaturesOf('gear.bevel', GEAR_UI['gear.bevel'].defaults)
    expect(shaft?.features.map((feature) => feature.key)).toEqual(['dFlatMm', 'keywayMm', 'nutTrap', 'hub', 'setScrew'])
  })

  it('asks a bevel for no face: its hub and nut trap are behind the large end (core-087)', () => {
    const shaft = shaftFeaturesOf('gear.bevel', {
      ...GEAR_UI['gear.bevel'].defaults,
      hub: { diameterMm: 16, lengthMm: 8 },
      nutTrap: { spec: 'm5' },
    })
    const keys = (/** @type {string} */ key) => shaft?.features.find((feature) => feature.key === key)?.fields.map((field) => field.key)
    expect(keys('hub')).toEqual(['diameterMm', 'lengthMm'])
    expect(keys('nutTrap')).toEqual(['spec', 'shape', 'fit'])
  })

  it('is null for a gear with no shaft group, and for anything else', () => {
    expect(shaftFeaturesOf('gear.rack', {})).toBeNull()
    expect(shaftFeaturesOf('hardware.bolt', {})).toBeNull()
  })

  it('reads a carried feature back as fields', () => {
    const shaft = shaftFeaturesOf('gear.spur', { ...GEAR_UI['gear.spur'].defaults, hub: { diameterMm: 20, lengthMm: 8 } })
    const hub = shaft?.features.find((feature) => feature.key === 'hub')
    expect(hub?.on).toBe(true)
    expect(hub?.fields.map((field) => [field.key, field.value])).toEqual([
      ['diameterMm', 20],
      ['lengthMm', 8],
      ['side', 'top'],
    ])
  })
})

describe('featureDefault on a bevel (core-087)', () => {
  const defaults = GEAR_UI['gear.bevel'].defaults

  it.each(['dFlatMm', 'keywayMm', 'nutTrap', 'hub'])('turns %s on with values that build', (key) => {
    const value = featureDefault('gear.bevel', defaults, key)
    expect(() => evaluateOp('gear.bevel', { ...defaults, [key]: value })).not.toThrow()
  })

  it('turns a set screw on once there is a hub, of either kind', () => {
    for (const hub of [{ hub: { diameterMm: 16, lengthMm: 8 } }, { hubLengthMm: 8 }]) {
      const params = { ...defaults, ...hub }
      const setScrew = featureDefault('gear.bevel', params, 'setScrew')
      expect(() => evaluateOp('gear.bevel', { ...params, setScrew })).not.toThrow()
    }
  })

  it.each([
    ['gear.bevel', /only face a bevel gear has/],
    ['gear.spur', /put the nut trap on the other face/],
  ])('%s: a nut trap blocked by a set screw is refused for that, not for the smallest nut', (op, reason) => {
    const params = { ...GEAR_UI[op].defaults, hub: { diameterMm: 20, lengthMm: 10 }, setScrew: { spec: 'm3' } }
    const nutTrap = featureDefault(op, params, 'nutTrap')
    expect(() => evaluateOp(op, { ...params, nutTrap })).toThrow(reason)
  })

  it('starts a Hub at the length the Hub length field already had, and replaces that field', () => {
    const { document, id } = placed('gear.bevel')
    const edit = (/** @type {Record<string, unknown>} */ values) => {
      const record = /** @type {any} */ (compositeParamEditRecord(document, id, values))
      document.reviseRecords([{ id, record }], { origin: 'local', label: 'Edit gear' })
      return record
    }
    edit({ hubLengthMm: 12 })
    const params = { ...defaults, hubLengthMm: 12 }
    const hub = /** @type {{ lengthMm: number }} */ (featureDefault('gear.bevel', params, 'hub'))
    expect(hub.lengthMm).toBe(12)
    const record = edit({ hub })
    expect(record.params?.hub).toEqual(hub)
    expect(record.params).not.toHaveProperty('hubLengthMm')
    expect(paramOptions('gear.bevel', record.params)).not.toHaveProperty('hubLengthMm')
    // Switching it off brings the plain field back.
    const off = edit({ hub: undefined })
    expect(off.params).not.toHaveProperty('hub')
    expect(paramOptions('gear.bevel', off.params)).toHaveProperty('hubLengthMm')
  })
})

describe('featureDefault', () => {
  it.each(['dFlatMm', 'keywayMm', 'nutTrap', 'hub', 'lighteningHoles'])('turns %s on with values that build', (key) => {
    for (const op of ['gear.spur', 'gear.wormWheel']) {
      const params = GEAR_UI[op].defaults
      const value = featureDefault(op, params, key)
      expect(() => evaluateOp(op, { ...params, [key]: value }), `${op} ${key}`).not.toThrow()
    }
  })

  it('turns a set screw on once there is a hub', () => {
    const params = { ...GEAR_UI['gear.spur'].defaults, hub: featureDefault('gear.spur', GEAR_UI['gear.spur'].defaults, 'hub') }
    const setScrew = featureDefault('gear.spur', params, 'setScrew')
    expect(() => evaluateOp('gear.spur', { ...params, setScrew })).not.toThrow()
  })

  it.each(['dFlatMm', 'keywayMm'])('turns a bevel’s %s on with values that build', (key) => {
    const params = GEAR_UI['gear.bevel'].defaults
    expect(() => evaluateOp('gear.bevel', { ...params, [key]: featureDefault('gear.bevel', params, key) })).not.toThrow()
  })
})

describe('editing a placed gear’s shaft features', () => {
  it('writes a nested feature into the creation record, and removes it again', () => {
    const { document, id } = placed('gear.spur')
    const added = compositeParamEditRecord(document, id, { keywayMm: { width: 2, depth: 1 } })
    expect(added?.params?.keywayMm).toEqual({ width: 2, depth: 1 })
    document.reviseRecords([{ id, record: /** @type {any} */ (added) }], { origin: 'local', label: 'Edit gear' })

    const removed = compositeParamEditRecord(document, id, { keywayMm: undefined })
    expect(removed?.params).not.toHaveProperty('keywayMm')
  })

  it('is a no-op to remove a feature the record does not carry', () => {
    const { document, id } = placed('gear.spur')
    expect(compositeParamEditRecord(document, id, { hub: undefined })).toBeNull()
  })

  it('refuses a set screw with no hub in the recipe’s own words, before anything is written', () => {
    const { document, id } = placed('gear.spur')
    const record = /** @type {any} */ (compositeParamEditRecord(document, id, { setScrew: { spec: 'm3' } }))
    expect(() => impactOf(document, [{ id, record }], { editedRootId: id })).toThrow(/setScrew needs a hub/)
  })

  it('still refuses a param the gear does not have', () => {
    const { document, id } = placed('gear.rack')
    expect(() => compositeParamEditRecord(document, id, { hub: { diameterMm: 10, lengthMm: 5 } })).toThrow(/no editable param "hub"/)
  })
})
