// SPDX-License-Identifier: AGPL-3.0-or-later
// The herringbone relief groove (TODO/core-062): `grooveMm` cuts the teeth away to the
// root circle over a band centred on mid-thickness, so a cutter can run out at the apex.
// The plain herringbone's own specs are `gear.spur.helical.spec.js`.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { GearAliasError } from '../../gear/aliases.js'
import { gearParamSchema, reconcileGearEdit } from '../../gear/catalogue.js'
import { GearParameterError } from '../../gear/dimensions.js'
import { involuteProfile } from '../../gear/involute.js'
import { GearBoreError, GearLimitError } from '../../gear/limits.js'
import { createDocument } from '../../document.js'
import { recordsForDrop } from '../../library.js'
import { compositeParamEditRecord } from '../../paramEdit.js'
import { isGroup } from '../group.js'
import { evaluate, evaluateOp } from '../index.js'
import { policyFor } from '../tessellation.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'
import { pair } from './gear.pair.js'
import { ring } from './gear.ring.js'
import { spur } from './gear.spur.js'

const { geometries, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * @param {Record<string, unknown>} params
 * @param {import('../index.js').EvaluateOptions} [options]
 * @param {string} [part]
 * @returns {Geom3}
 */
function partOf(params, options, part = 'gear') {
  const value = evaluateOp('gear.spur', params, options)
  if (!isGroup(value)) throw new Error('expected a Group')
  const solid = value.parts[part]
  if (!solid) throw new Error(`missing ${part} part`)
  return solid
}

/**
 * @param {() => unknown} fn
 * @returns {Error}
 */
function errorOf(fn) {
  try {
    fn()
  } catch (error) {
    return /** @type {Error} */ (error)
  }
  throw new Error('expected an error, nothing was thrown')
}

/** @param {Geom3} solid */
const openEdges = (solid) => openEdgesOf(makeWatertight(solid)).openEdges

/**
 * Where the section of `solid` at height `zMm` reaches: the nearest and farthest distance
 * from the axis of the points where a polygon edge crosses that plane.
 *
 * @param {Geom3} solid
 * @param {number} zMm
 */
function sectionRadiiMm(solid, zMm) {
  let min = Number.POSITIVE_INFINITY
  let max = 0
  for (const polygon of geometries.geom3.toPolygons(solid)) {
    const { vertices } = polygon
    vertices.forEach((a, i) => {
      const b = vertices[(i + 1) % vertices.length]
      if (a[2] < zMm === b[2] < zMm) return
      const t = (zMm - a[2]) / (b[2] - a[2])
      const radius = Math.hypot(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
      min = Math.min(min, radius)
      max = Math.max(max, radius)
    })
  }
  return { min, max }
}

/**
 * The height, between `insideZMm` (in the groove) and `outsideZMm` (in the teeth), where
 * the section first reaches past `radiusMm` — the groove's edge, found by bisection.
 *
 * @param {Geom3} solid
 * @param {number} insideZMm
 * @param {number} outsideZMm
 * @param {number} radiusMm
 */
function grooveEdgeMm(solid, insideZMm, outsideZMm, radiusMm) {
  let [inside, outside] = [insideZMm, outsideZMm]
  for (let i = 0; i < 40; i++) {
    const middle = (inside + outside) / 2
    if (sectionRadiiMm(solid, middle).max > radiusMm) outside = middle
    else inside = middle
  }
  return (inside + outside) / 2
}

/**
 * The heights of the horizontal faces strictly between the caps, rounded and listed once.
 *
 * @param {Geom3} solid
 * @param {number} halfThicknessMm
 */
function innerFaceHeightsMm(solid, halfThicknessMm) {
  /** @type {Set<number>} */
  const heights = new Set()
  for (const polygon of geometries.geom3.toPolygons(solid)) {
    const zs = polygon.vertices.map((vertex) => vertex[2])
    if (Math.max(...zs) - Math.min(...zs) < 1e-9 && Math.abs(Math.abs(zs[0]) - halfThicknessMm) > 1e-9) {
      heights.add(Math.round(zs[0] * 1e6) / 1e6)
    }
  }
  return [...heights].sort((a, b) => a - b)
}

/** A 20T module-2 herringbone, 10 mm thick, with a 2 mm groove. */
const PLAIN = Object.freeze({ teeth: 20, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 30, herringbone: true })
const GROOVED = Object.freeze({ ...PLAIN, grooveMm: 2 })
const ROOT_MM = involuteProfile({ teeth: 20, moduleMm: 2, helixAngleDeg: 30 }).rootRadiusMm
const TIP_MM = involuteProfile({ teeth: 20, moduleMm: 2, helixAngleDeg: 30 }).tipRadiusMm

describe('the expansion', () => {
  it('hands grooveMm to the one chevron extrude, adding no record and no part', () => {
    const plain = spur(PLAIN)
    const grooved = spur(GROOVED)
    expect(grooved.map((record) => record.id)).toEqual(plain.map((record) => record.id))
    expect(grooved.find((record) => record.op === 'profile.extrudeLinear')?.params).toMatchObject({ herringbone: true, grooveMm: 2 })
    expect(grooved.filter((record) => record.op.startsWith('boolean.'))).toEqual(plain.filter((record) => record.op.startsWith('boolean.')))
  })

  it('leaves a gear without a groove record for record what it was', () => {
    expect(JSON.stringify(spur(PLAIN))).not.toContain('grooveMm')
  })

  it('hands grooveMm to the shaft extrude when the gear has shaft features', () => {
    const records = spur({ ...GROOVED, teeth: 40, boreMm: 10, keywayMm: { width: 3, depth: 1.5 } })
    expect(records.find((record) => record.op === 'profile.extrudeShaft')?.params).toMatchObject({ herringbone: true, grooveMm: 2 })
  })
})

describe('the groove itself', () => {
  const gear = partOf(GROOVED, { policy: policyFor('print') })

  it('reaches the root circle at mid-thickness, and no deeper', () => {
    const { max } = sectionRadiiMm(gear, 0)
    expect(max).toBeLessThanOrEqual(ROOT_MM)
    // The core is a polygon inscribed just inside the root: within the Print tolerance.
    expect(max).toBeGreaterThan(ROOT_MM - 0.03)
    expect(sectionRadiiMm(gear, 0).min).toBeGreaterThan(ROOT_MM - 0.05)
  })

  it('is exactly grooveMm wide, centred on Z = 0', () => {
    const lower = grooveEdgeMm(gear, 0, -4, ROOT_MM + 0.01)
    const upper = grooveEdgeMm(gear, 0, 4, ROOT_MM + 0.01)
    expect(lower).toBeCloseTo(-1, 6)
    expect(upper).toBeCloseTo(1, 6)
    expect(innerFaceHeightsMm(gear, 5)).toEqual([-1, 1])
  })

  it('leaves full teeth either side of it, mirrored about mid-thickness', () => {
    expect(sectionRadiiMm(gear, -1.5).max).toBeCloseTo(TIP_MM, 1)
    expect(sectionRadiiMm(gear, 1.5).max).toBeCloseTo(TIP_MM, 1)
    expect(measurements.measureBoundingBox(gear)[0][2]).toBeCloseTo(-5, 9)
    expect(measurements.measureBoundingBox(gear)[1][2]).toBeCloseTo(5, 9)
  })

  it('removes the teeth outside the root over its width, and nothing else', () => {
    const plain = measurements.measureVolume(partOf(PLAIN, { policy: policyFor('print') }))
    // The transverse section's area less the root disk, times the groove's width. A twist
    // keeps the section's area, so the helix does not enter into it.
    const { outline } = involuteProfile({
      teeth: 20,
      moduleMm: 2,
      helixAngleDeg: 30,
      pointsPerFlank: 64,
      tipSegments: 32,
      rootSegments: 32,
    })
    const areaMm2 = outline.reduce((sum, [x0, y0], i) => {
      const [x1, y1] = outline[(i + 1) % outline.length]
      return sum + (x0 * y1 - x1 * y0) / 2
    }, 0)
    const removedMm3 = (areaMm2 - Math.PI * ROOT_MM ** 2) * 2
    const actualMm3 = plain - measurements.measureVolume(gear)
    expect(Math.abs(actualMm3 - removedMm3) / removedMm3).toBeLessThan(0.02)
  })

  it('never cuts into the bore wall', () => {
    const bored = partOf({ ...GROOVED, boreMm: 20 }, { policy: policyFor('print') })
    const { min, max } = sectionRadiiMm(bored, 0)
    expect(min).toBeCloseTo(10, 1)
    expect(max).toBeGreaterThan(ROOT_MM - 0.03)
  })

  it('keeps the named parts: the gear, the bore and the pitch cylinder', () => {
    const parts = (/** @type {Record<string, unknown>} */ params) => {
      const value = evaluateOp('gear.spur', params)
      if (!isGroup(value)) throw new Error('expected a Group')
      return Object.keys(value.parts)
    }
    expect(parts({ ...GROOVED, boreMm: 10 })).toEqual(parts({ ...PLAIN, boreMm: 10 }))
  })
})

// The 120-tooth rows take over 1 s alone; the budget is wide so only a hang fails (TODO/testing-052).
describe('watertight', { timeout: 20_000 }, () => {
  /** @type {[string, Record<string, unknown>][]} */
  const cases = []
  for (const teeth of [8, 20, 60, 120]) {
    for (const helixAngleDeg of [0, 20, 45]) {
      const base = { teeth, moduleMm: 2, thicknessMm: 10, helixAngleDeg, herringbone: true, grooveMm: 2 }
      const rootDiameterMm = 2 * involuteProfile({ teeth, moduleMm: 2, helixAngleDeg }).rootRadiusMm
      cases.push([`${teeth}T β ${helixAngleDeg}°`, base])
      cases.push([`${teeth}T β ${helixAngleDeg}°, bored`, { ...base, boreMm: 0.4 * rootDiameterMm }])
    }
  }

  it.each(cases)('%s, Draft and Print', (_label, params) => {
    for (const preset of ['draft', 'print']) {
      const gear = partOf(params, { policy: policyFor(preset) })
      expect(openEdges(gear), preset).toBe(0)
      expect(measurements.measureVolume(gear), preset).toBeGreaterThan(0)
    }
  })

  it.each([
    ['left hand', { ...GROOVED, handedness: 'left' }],
    ['the narrowest groove', { ...GROOVED, grooveMm: 0.01 }],
    ['almost half the thickness', { ...GROOVED, grooveMm: 4.999 }],
    ['three teeth', { ...GROOVED, teeth: 3 }],
    ['an undercut, profile-shifted gear', { ...GROOVED, teeth: 9, profileShift: 0.4 }],
    ['the widest bore a grooved gear takes', { ...GROOVED, boreMm: 2 * ROOT_MM - 2 * 2 }],
  ])('%s', (_label, params) => {
    expect(openEdges(partOf(params))).toBe(0)
  })

  const SHAFTED = Object.freeze({ ...GROOVED, teeth: 40, boreMm: 10 })

  it.each([
    ['a keyway', { keywayMm: { width: 3, depth: 1.5 } }],
    ['a D-flat', { dFlatMm: 1 }],
    ['a hub and a set screw', { hub: { diameterMm: 24, lengthMm: 8 }, setScrew: { spec: 'M3', nutTrap: true } }],
    ['a nut trap', { boreMm: 5, nutTrap: { spec: 'M5' } }],
    ['lightening holes', { lighteningHoles: { count: 6, diameterMm: 10, onRadiusMm: 22 } }],
  ])('with %s: closed, and still grooved', (_label, extra) => {
    const gear = partOf({ ...SHAFTED, ...extra })
    expect(openEdges(gear)).toBe(0)
    expect(innerFaceHeightsMm(gear, 5)).toEqual(expect.arrayContaining([-1, 1]))
    const rootMm = involuteProfile({ teeth: 40, moduleMm: 2, helixAngleDeg: 30 }).rootRadiusMm
    expect(sectionRadiiMm(gear, 0).max).toBeLessThanOrEqual(rootMm)
  })

  it('folds as a hand-written extrude too, with a bore in the profile', () => {
    const { byId } = evaluate([
      { id: 'p', op: 'profile.gear', params: { teeth: 20, moduleMm: 2 } },
      { id: 'h', op: 'profile.circle', params: { diameter: 8 } },
      { id: 'f', op: 'boolean.subtract', target: 'p', operands: ['h'] },
      { id: 'e', op: 'profile.extrudeLinear', target: 'f', params: { height: 10, twistDeg: 12, herringbone: true, grooveMm: 3 } },
    ])
    expect(openEdges(/** @type {Geom3} */ (byId.get('e')))).toBe(0)
  })
})

describe('refusals, by name', () => {
  it.each([
    ['without herringbone', { ...PLAIN, herringbone: false, grooveMm: 2 }, /herringbone/],
    ['on a straight gear', { teeth: 20, moduleMm: 2, thicknessMm: 10, grooveMm: 2 }, /herringbone/],
    ['zero', { ...PLAIN, grooveMm: 0 }, /grooveMm/],
    ['negative', { ...PLAIN, grooveMm: -1 }, /grooveMm/],
    ['thinner than 0.01 mm', { ...PLAIN, grooveMm: 0.005 }, /0\.01/],
    ['not a number', { ...PLAIN, grooveMm: Number.NaN }, /grooveMm/],
    ['a string', { ...PLAIN, grooveMm: '2' }, /grooveMm/],
    ['half the thickness', { ...PLAIN, grooveMm: 5 }, /less than half of thicknessMm/],
    ['wider than the gear', { ...PLAIN, grooveMm: 50 }, /less than half of thicknessMm/],
  ])('a groove %s', (_label, params, pattern) => {
    const error = errorOf(() => spur(params))
    expect(error).toBeInstanceOf(GearLimitError)
    expect(error).toBeInstanceOf(GearParameterError)
    expect(error.message).toMatch(/^gear\.spur: /)
    expect(error.message).toMatch(pattern)
  })

  it('a bore that would leave less than a module of wall under the groove', () => {
    const error = errorOf(() => spur({ ...GROOVED, boreMm: 2 * ROOT_MM - 2 }))
    expect(error).toBeInstanceOf(GearBoreError)
    expect(error.message).toMatch(/grooveMm/)
    expect(() => spur({ ...PLAIN, boreMm: 2 * ROOT_MM - 2 })).not.toThrow()
  })

  it('a groove on a ring gear or a pair, which take none', () => {
    expect(() => ring({ ...PLAIN, teeth: 48, grooveMm: 2 })).toThrow(GearAliasError)
    expect(() => pair({ driveTeeth: 24, pinionTeeth: 18, moduleMm: 2, thicknessMm: 10, herringbone: true, grooveMm: 2 })).toThrow(/grooveMm/)
  })

  const profile = { id: 'p', op: 'profile.gear', params: { teeth: 20, moduleMm: 2 } }

  it.each([
    ['without herringbone', 'profile.extrudeLinear', { height: 10, grooveMm: 2 }],
    ['on a twist that is no chevron', 'profile.extrudeLinear', { height: 10, twistDeg: 10, grooveMm: 2 }],
    ['on a worm’s lead', 'profile.extrudeLinear', { height: 10, leadMm: 6, grooveMm: 2 }],
    ['as tall as the extrude', 'profile.extrudeLinear', { height: 10, herringbone: true, grooveMm: 10 }],
    ['on a shaft with no herringbone', 'profile.extrudeShaft', { height: 10, boreMm: 5, grooveMm: 2 }],
  ])('the extrude refuses a groove %s', (_label, op, params) => {
    expect(() => evaluate([profile, { id: 'e', op, target: 'p', params }])).toThrow(/grooveMm/)
  })

  it('the extrude refuses a groove on a profile that is not one outline around the axis', () => {
    const records = [
      { id: 'p', op: 'profile.circle', params: { diameter: 10, center: [30, 0] } },
      { id: 'e', op: 'profile.extrudeLinear', target: 'p', params: { height: 10, herringbone: true, grooveMm: 2 } },
    ]
    expect(() => evaluate(records)).toThrow(/grooveMm.*axis/)
  })
})

describe('editing a placed gear', () => {
  /** @param {Record<string, unknown>} overrides */
  function placed(overrides) {
    const document = createDocument()
    const records = recordsForDrop('gear.spur', { x: 0, y: 0 }, document, overrides)
    for (const record of records) document.append(record, { origin: 'local' })
    return { document, id: /** @type {string} */ (records[0].id) }
  }

  it('shows a Groove width field only on a gear that carries one', () => {
    expect(gearParamSchema('gear.spur', PLAIN)).not.toHaveProperty('grooveMm')
    expect(gearParamSchema('gear.spur', GROOVED).grooveMm).toMatchObject({ label: 'Groove width', unit: 'mm', min: 0.01, testId: 'gear-grooveMm' })
  })

  it('takes a groove added to a herringbone gear by a replace edit', () => {
    const { document, id } = placed({ helixAngleDeg: 20, herringbone: true })
    const record = compositeParamEditRecord(document, id, { grooveMm: 1.5 })
    expect(record?.params).toMatchObject({ herringbone: true, grooveMm: 1.5 })
  })

  it('drops the groove when Herringbone is switched off, so the edit is not a dead end', () => {
    const { document, id } = placed({ helixAngleDeg: 20, herringbone: true, grooveMm: 1.5 })
    const record = compositeParamEditRecord(document, id, { herringbone: false })
    expect(record?.params).not.toHaveProperty('grooveMm')
    expect(record?.params).toMatchObject({ herringbone: false })
  })

  it('keeps a groove the same edit names, for the recipe to refuse', () => {
    const params = { herringbone: false, grooveMm: 2 }
    expect(reconcileGearEdit(params, ['herringbone', 'grooveMm'])).toBe(params)
    expect(reconcileGearEdit({ herringbone: true, grooveMm: 2 }, ['herringbone'])).toHaveProperty('grooveMm', 2)
    expect(reconcileGearEdit({ herringbone: false, grooveMm: 2 }, ['teeth'])).toHaveProperty('grooveMm', 2)
  })
})
