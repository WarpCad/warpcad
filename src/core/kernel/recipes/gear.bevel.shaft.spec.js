// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A bevel gear's hub, set screw and nut trap (TODO/core-087): the same named parts as the
 * spur gear's (TODO/core-048), behind the large end, volumes against the plain bevel, and a
 * closed mesh from 12 to 120 teeth at Draft and Print.
 */
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { bevelGearDimensions } from '../../gear/bevel.js'
import { GearShaftError, boreLoopMm, pocketLoopMm, shaftPlan } from '../../gear/hub.js'
import { isGroup } from '../group.js'
import { evaluate, evaluateOp } from '../index.js'
import { policyFor, segmentsFor } from '../tessellation.js'
import { openEdgesOf } from '../watertight.js'
import { bevel } from './gear.bevel.js'
import { bevelPair } from './gear.bevelPair.js'

// Heavy kernel work: the closedness sweep builds 32 gears, some at Print resolution.
vi.setConfig({ testTimeout: 60_000 })

const { booleans, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../group.js').Group} Group */

/** 30 teeth against 20 at module 2: Z = 20 mm, 6.67 mm long, root 25.9 mm large, 17.3 mm small. */
const BASE = Object.freeze({ teeth: 30, mateTeeth: 20, moduleMm: 2 })
const DIMS = bevelGearDimensions(BASE)

/** Wider than the small end's root circle (34.6 mm), inside the large end's (51.8 mm). */
const HUB = Object.freeze({ diameterMm: 40, lengthMm: 10 })
const KEY = Object.freeze({ width: 3, depth: 1.5 })

/** Every option alone, then in combination. */
const CASES = Object.freeze({
  hub: { boreMm: 8, hub: HUB },
  'hub, no bore': { hub: HUB },
  'nut trap in the large-end face': { boreMm: 4, nutTrap: { spec: 'M4' } },
  'nut trap, no bore': { nutTrap: { spec: 'M4' } },
  'square nut trap': { boreMm: 4, nutTrap: { spec: 'M4', shape: 'square' } },
  'nut trap in the hub end': { boreMm: 4, hub: HUB, nutTrap: { spec: 'M4' } },
  'nut trap deeper than its hub': { boreMm: 4, hub: { ...HUB, lengthMm: 3 }, nutTrap: { spec: 'M4', depthMm: 5 } },
  'set screw': { boreMm: 8, hub: HUB, setScrew: { spec: 'M3' } },
  'set screw with nut, turned': { boreMm: 8, hub: HUB, setScrew: { spec: 'M3', nutTrap: true, angleDeg: 137 } },
  'hubLengthMm hub with a set screw': { boreMm: 8, hubLengthMm: 10, setScrew: { spec: 'M3' } },
  'hubLengthMm hub with a nut trap': { boreMm: 4, hubLengthMm: 6, nutTrap: { spec: 'M4' } },
  'shaped bore with a face nut trap': { boreMm: 8, dFlatMm: 1, keywayMm: KEY, nutTrap: { spec: 'M8', depthMm: 3 } },
  everything: {
    boreMm: 8,
    boreFit: 'close',
    dFlatMm: 1,
    keywayMm: KEY,
    hub: HUB,
    setScrew: { spec: 'M3', nutTrap: true, angleDeg: 90 },
  },
})

/** @param {Record<string, unknown>} params @param {string} [presetId] @param {Record<string, unknown>} [base] */
function build(params, presetId, base = BASE) {
  const options = presetId ? { policy: policyFor(presetId) } : {}
  const value = evaluateOp('gear.bevel', { ...base, ...params }, options)
  if (!isGroup(value)) throw new Error('expected a Group')
  return /** @type {Group} */ (value)
}

/** @param {Group} group @param {string} name */
const partOf = (group, name) => {
  const part = group.parts[name]
  if (!part) throw new Error(`missing part ${name}; have ${Object.keys(group.parts)}`)
  return part
}

/** @param {Geom3} solid */
const volume = (solid) => measurements.measureVolume(solid)

/** @param {readonly (readonly number[])[]} points */
function areaMm2(points) {
  let twice = 0
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[(i + 1) % points.length]
    twice += x0 * y1 - x1 * y0
  }
  return twice / 2
}

/** @param {number} radiusMm A circle's area as the kernel samples it at Draft. */
function circleAreaMm2(radiusMm) {
  const n = segmentsFor(radiusMm, undefined)
  return (n / 2) * radiusMm * radiusMm * Math.sin((2 * Math.PI) / n)
}

/** @param {() => unknown} fn */
function shaftError(fn) {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(GearShaftError)
    expect(/** @type {Error} */ (error).message).toMatch(/^gear\.bevel: /)
    return /** @type {InstanceType<typeof GearShaftError>} */ (error)
  }
  throw new Error('expected a refusal, nothing was thrown')
}

/**
 * The volume the features should leave: the plain bevel, plus the hub, minus the bore through
 * gear and hub, the nut trap beyond the bore, and the part of the set screw's cutter that falls
 * in material.
 *
 * @param {Record<string, any>} params
 */
function expectedVolumeMm3(params) {
  const plain = volume(partOf(build({}), 'gear'))
  const axialMm = DIMS.axialLengthMm
  const hub = params.hub ?? (params.hubLengthMm ? { diameterMm: 2 * DIMS.smallEndRootRadiusMm, lengthMm: params.hubLengthMm } : undefined)
  const { hubLengthMm: _legacy, ...rest } = params
  const plan = shaftPlan(
    { ...rest, ...(hub ? { hub } : {}) },
    { op: 'gear.bevel', thicknessMm: axialMm, rootRadiusMm: Number.POSITIVE_INFINITY, rootMarginMm: 0 }
  )
  const boreArea = plan.bore ? areaMm2(boreLoopMm(plan.bore, segmentsFor(plan.bore.radiusMm, undefined))) : 0
  let total = plain
  let throughMm = axialMm
  for (const h of plan.hubs) {
    total += circleAreaMm2(h.radiusMm) * h.lengthMm
    throughMm += h.lengthMm
  }
  total -= boreArea * throughMm
  if (plan.pocket) total -= (areaMm2(pocketLoopMm(plan.pocket)) - boreArea) * plan.pocket.depthMm
  if (plan.setScrew) {
    const { setScrew: _screw, ...without } = params
    const cutter = partOf(build(params), 'set-screw')
    total -= volume(booleans.intersect(cutter, partOf(build(without), 'gear')))
  }
  return total
}

describe('named parts, as on the spur gear', () => {
  it.each([
    ['hub', ['apex', 'bore', 'gear', 'hub', 'pitchCone']],
    ['hub, no bore', ['apex', 'gear', 'hub', 'pitchCone']],
    ['nut trap in the large-end face', ['apex', 'bore', 'gear', 'nut-trap', 'pitchCone']],
    ['nut trap, no bore', ['apex', 'gear', 'nut-trap', 'pitchCone']],
    ['nut trap in the hub end', ['apex', 'bore', 'gear', 'hub', 'nut-trap', 'pitchCone']],
    ['set screw', ['apex', 'bore', 'gear', 'hub', 'pitchCone', 'set-screw']],
    ['hubLengthMm hub with a set screw', ['apex', 'bore', 'gear', 'hub', 'pitchCone', 'set-screw']],
    ['shaped bore with a face nut trap', ['apex', 'bore', 'd-flat', 'gear', 'keyway', 'nut-trap', 'pitchCone']],
    ['everything', ['apex', 'bore', 'd-flat', 'gear', 'hub', 'keyway', 'pitchCone', 'set-screw']],
  ])('%s returns %j, only the gear visible', (name, parts) => {
    const group = build(CASES[/** @type {keyof typeof CASES} */ (name)])
    expect(Object.keys(group.parts).sort()).toEqual(parts)
    expect(group.names).toEqual(['gear'])
  })

  it('emits no 3D boolean: every feature is built into the gear', () => {
    const ops = bevel({ ...BASE, ...CASES.everything }).map((r) => r.op)
    expect(ops).not.toContain('boolean.subtract')
    expect(ops).not.toContain('boolean.union')
  })

  it('emits only JSON values', () => {
    for (const record of bevel({ ...BASE, ...CASES.everything })) expect(JSON.parse(JSON.stringify(record))).toEqual(record)
  })
})

describe('the parts sit where the material is', () => {
  const Z = DIMS.apexDistanceMm
  const smallZ = DIMS.smallEndApexDistanceMm

  it('stands the hub behind the large end, at the diameter asked for', () => {
    const group = build(CASES.hub)
    const [min, max] = measurements.measureBoundingBox(partOf(group, 'hub'))
    expect([min[2], max[2]]).toEqual([expect.closeTo(Z, 9), expect.closeTo(Z + 10, 9)])
    expect(max[0]).toBeCloseTo(20, 6)
    const [, gearMax] = measurements.measureBoundingBox(partOf(group, 'gear'))
    expect(gearMax[2]).toBeCloseTo(Z + 10, 9)
  })

  it('runs the bore part through gear and hub, once', () => {
    const [min, max] = measurements.measureBoundingBox(partOf(build(CASES.hub), 'bore'))
    expect([min[2], max[2]]).toEqual([expect.closeTo(smallZ, 9), expect.closeTo(Z + 10, 9)])
  })

  it('cuts a face nut trap down from the large end', () => {
    const [min, max] = measurements.measureBoundingBox(partOf(build(CASES['nut trap in the large-end face']), 'nut-trap'))
    expect([min[2], max[2]]).toEqual([expect.closeTo(Z - 3.2, 9), expect.closeTo(Z, 9)])
  })

  it('cuts a hub nut trap down from the hub’s end', () => {
    const [min, max] = measurements.measureBoundingBox(partOf(build(CASES['nut trap in the hub end']), 'nut-trap'))
    expect([min[2], max[2]]).toEqual([expect.closeTo(Z + 10 - 3.2, 9), expect.closeTo(Z + 10, 9)])
  })

  it('points the set screw out of the hub’s middle at the angle asked for', () => {
    const [min, max] = measurements.measureBoundingBox(partOf(build({ boreMm: 8, hub: HUB, setScrew: { spec: 'M3', angleDeg: 90 } }), 'set-screw'))
    expect(max[1]).toBeCloseTo(21, 6)
    expect(min[1]).toBeCloseTo(0, 6)
    expect((min[2] + max[2]) / 2).toBeCloseTo(Z + 5, 6)
  })

  it('treats a hubLengthMm hub as a hub at the small end’s root circle', () => {
    const group = build(CASES['hubLengthMm hub with a set screw'])
    const [min, max] = measurements.measureBoundingBox(partOf(group, 'hub'))
    expect([min[2], max[2]]).toEqual([expect.closeTo(Z, 9), expect.closeTo(Z + 10, 9)])
    expect(max[0]).toBeCloseTo(DIMS.smallEndRootRadiusMm, 6)
  })
})

describe('volume: the plain bevel plus the hub, minus the cuts', () => {
  it.each(Object.entries(CASES))('%s', (_name, params) => {
    const actual = volume(partOf(build(params), 'gear'))
    expect(Math.abs(actual - expectedVolumeMm3(params))).toBeLessThan(0.05)
  })
})

describe('saved documents fold unchanged', () => {
  const smallRootDiameterMm = 2 * DIMS.smallEndRootRadiusMm

  it('keeps a hubLengthMm bevel’s records with only the bore-shape params', () => {
    const records = bevel({ ...BASE, boreMm: 8, hubLengthMm: 6, dFlatMm: 1, keywayMm: KEY })
    expect(records.map((r) => r.id)).toEqual(['profile', 'gear', 'bore', 'd-flat', 'keyway', 'pitchCone', 'apex'])
    expect(records.find((r) => r.id === 'gear')?.params).toEqual({
      apexDistanceMm: DIMS.apexDistanceMm,
      lengthMm: DIMS.axialLengthMm,
      boreMm: 8,
      dFlatMm: 1,
      keywayMm: KEY,
      hubLengthMm: 6,
      hubDiameterMm: smallRootDiameterMm,
    })
    for (const id of ['bore', 'd-flat', 'keyway']) {
      expect(records.find((r) => r.id === id)?.params).toMatchObject({ baseMm: DIMS.smallEndApexDistanceMm, thicknessMm: DIMS.axialLengthMm + 6 })
      expect(records.find((r) => r.id === id)?.params).not.toHaveProperty('hub')
    }
  })

  it('builds a hub object at the small end’s root circle exactly as hubLengthMm builds one', () => {
    const legacy = bevel({ ...BASE, boreMm: 8, hubLengthMm: 6 })
    const object = bevel({ ...BASE, boreMm: 8, hub: { diameterMm: smallRootDiameterMm, lengthMm: 6 } })
    expect(object.find((r) => r.id === 'gear')?.params).toEqual(legacy.find((r) => r.id === 'gear')?.params)
    expect(volume(partOf(build({ boreMm: 8, hub: { diameterMm: smallRootDiameterMm, lengthMm: 6 } }), 'gear'))).toBeCloseTo(
      volume(partOf(build({ boreMm: 8, hubLengthMm: 6 }), 'gear')),
      9
    )
  })

  it('takes hubLengthMm: 0 beside a hub as not given (the Library’s default)', () => {
    expect(bevel({ ...BASE, boreMm: 8, hub: HUB, hubLengthMm: 0 })).toEqual(bevel({ ...BASE, boreMm: 8, hub: HUB }))
  })
})

describe('refused by name, before anything is built', () => {
  it('refuses hub together with hubLengthMm', () => {
    const error = shaftError(() => bevel({ ...BASE, boreMm: 8, hub: HUB, hubLengthMm: 6 }))
    expect(error.param).toBe('hubLengthMm')
    expect(error.message).toMatch(/hub\b/)
  })

  it.each(['bottom', 'both'])('refuses a hub on the %s side', (side) => {
    expect(shaftError(() => bevel({ ...BASE, boreMm: 8, hub: { ...HUB, side } })).param).toBe('hub.side')
  })

  it('takes hub.side top', () => {
    expect(() => bevel({ ...BASE, boreMm: 8, hub: { ...HUB, side: 'top' } })).not.toThrow()
  })

  it('refuses a nut trap on the bottom (small-end) side', () => {
    expect(shaftError(() => bevel({ ...BASE, boreMm: 4, nutTrap: { spec: 'M4', side: 'bottom' } })).param).toBe('nutTrap.side')
  })

  it('bounds the hub by the large end’s root circle, not the small end’s', () => {
    expect(() => bevel({ ...BASE, hub: { diameterMm: 50, lengthMm: 5 } })).not.toThrow()
    expect(shaftError(() => bevel({ ...BASE, hub: { diameterMm: 52, lengthMm: 5 } })).param).toBe('hub.diameterMm')
  })

  it('leaves the hub a wall round the bore, keyway included', () => {
    expect(shaftError(() => bevel({ ...BASE, boreMm: 8, hub: { diameterMm: 8.5, lengthMm: 5 } })).param).toBe('hub.diameterMm')
    expect(shaftError(() => bevel({ ...BASE, boreMm: 8, keywayMm: KEY, hub: { diameterMm: 11, lengthMm: 5 } })).param).toBe('hub.diameterMm')
  })

  it.each([
    ['no hub', { boreMm: 8, setScrew: { spec: 'M3' } }],
    ['no hub, with its nut', { boreMm: 8, setScrew: { spec: 'M3', nutTrap: true } }],
  ])('refuses a set screw with %s', (_label, params) => {
    expect(shaftError(() => bevel({ ...BASE, ...params })).param).toBe('setScrew')
  })

  it('refuses a nut trap in the set screw’s hub without suggesting another face', () => {
    const error = shaftError(() => bevel({ ...BASE, boreMm: 4, hub: HUB, setScrew: { spec: 'M3' }, nutTrap: { spec: 'M4' } }))
    expect(error.param).toBe('nutTrap')
    expect(error.message).not.toMatch(/other face/)
  })

  it('keeps a face nut trap inside the narrowing teeth to its floor', () => {
    // 12 teeth at module 2: the cut limit runs 4.84 mm (small end) to 7.26 mm (large end), 6.67 mm apart.
    const small = { teeth: 12, mateTeeth: 20, moduleMm: 2 }
    expect(() => bevel({ ...small, nutTrap: { spec: 'M6', depthMm: 3 } })).not.toThrow()
    expect(shaftError(() => bevel({ ...small, nutTrap: { spec: 'M6' } })).param).toBe('nutTrap.depthMm')
    expect(shaftError(() => bevel({ ...small, nutTrap: { spec: 'M8', depthMm: 1 } })).param).toBe('nutTrap.spec')
  })

  it('still refuses lightening holes by name', () => {
    expect(() => bevel({ ...BASE, boreMm: 8, lighteningHoles: { count: 3, diameterMm: 2, onRadiusMm: 10 } })).toThrow(
      /^gear\.bevel: .*lighteningHoles/
    )
  })

  it('gives a bevel pair no hub of its own', () => {
    expect(() => bevelPair({ driveTeeth: 30, pinionTeeth: 20, moduleMm: 2, hub: HUB })).toThrow(/hub/)
    expect(() => bevelPair({ driveTeeth: 30, pinionTeeth: 20, moduleMm: 2, driveBoreMm: 8, driveHubLengthMm: 5 })).not.toThrow()
  })
})

describe('profile.extrudeToApex takes a nut trap and a set screw on its own', () => {
  const square = { id: 'sq', op: 'profile.roundedRectangle', params: { size: [20, 20] } }
  /** @param {Record<string, unknown>} params */
  const loft = (params) => /** @type {Geom3} */ (evaluate([square, { id: 'it', op: 'profile.extrudeToApex', target: 'sq', params }]).byId.get('it'))

  it('builds a face nut trap as one closed solid, frustum less the pocket', () => {
    const solid = loft({ apexDistanceMm: 10, lengthMm: 5, nutTrap: { spec: 'M6', depthMm: 2 } })
    const plan = shaftPlan({ nutTrap: { spec: 'M6', depthMm: 2 } }, { op: 't', thicknessMm: 5, rootRadiusMm: 100, rootMarginMm: 0 })
    const pocketMm3 = areaMm2(pocketLoopMm(/** @type {any} */ (plan.pocket))) * 2
    expect(volume(solid)).toBeCloseTo((400 * 10 * (1 - 0.125)) / 3 - pocketMm3, 6)
    expect(openEdgesOf(solid).openEdges).toBe(0)
  })

  it('builds a set screw through its hub as one closed solid', () => {
    const solid = loft({ apexDistanceMm: 10, lengthMm: 5, boreMm: 4, hubLengthMm: 8, hubDiameterMm: 16, setScrew: { spec: 'M3' } })
    expect(openEdgesOf(solid).openEdges).toBe(0)
    expect(measurements.measureBoundingBox(solid)[1][2]).toBeCloseTo(18, 9)
  })

  it.each([
    ['a hub object (gear.bevel’s param)', { hub: { diameterMm: 10, lengthMm: 2 } }, /profile\.extrudeToApex: hub/],
    ['a nut trap on the small end', { nutTrap: { spec: 'M3', side: 'bottom' } }, /nutTrap\.side/],
    // 4.5 mm deep the floor is 5.5 mm from the apex, where the square's clear radius is 5.5 mm.
    ['a nut trap that leaves the taper', { nutTrap: { spec: 'M6', depthMm: 4.5 } }, /nutTrap\.depthMm/],
    ['a set screw with no hub', { boreMm: 4, setScrew: { spec: 'M3' } }, /setScrew/],
    ['lightening holes', { lighteningHoles: { count: 3, diameterMm: 1, onRadiusMm: 4 } }, /lighteningHoles/],
  ])('refuses %s', (_label, extra, message) => {
    expect(() => loft({ apexDistanceMm: 10, lengthMm: 5, ...extra })).toThrow(message)
  })
})

describe('closed from 12 to 120 teeth, at Draft and Print', () => {
  /** @param {number} teeth */
  function configs(teeth) {
    const base = { teeth, mateTeeth: 20, moduleMm: teeth <= 30 ? 2 : 1 }
    const dims = bevelGearDimensions(base)
    const hubDiameterMm = Math.min(30, 2 * (dims.rootRadiusMm - 0.5))
    const axialMm = dims.axialLengthMm
    return /** @type {[string, Record<string, unknown>, Record<string, unknown>][]} */ ([
      [
        'hub, set screw with nut, D-flat and keyway',
        base,
        { boreMm: 5, dFlatMm: 0.5, keywayMm: { width: 1.5, depth: 0.5 }, hub: { diameterMm: hubDiameterMm, lengthMm: 10 }, setScrew: { spec: 'M3', nutTrap: true, angleDeg: 90 } },
      ],
      ['face nut trap round a D-flat bore', base, { boreMm: 3, dFlatMm: 0.5, nutTrap: { spec: 'M3', depthMm: Math.min(2.4, axialMm - 1) } }],
      ['nut trap past a short hub', base, { boreMm: 3, hub: { diameterMm: hubDiameterMm, lengthMm: 2 }, nutTrap: { spec: 'M3', depthMm: 2 + axialMm / 2 } }],
      ['hubLengthMm hub with a set screw', base, { boreMm: 5, hubLengthMm: 8, setScrew: { spec: 'M3' } }],
    ])
  }

  /** @type {[string, number, string, Record<string, unknown>, Record<string, unknown>][]} */
  const cases = []
  for (const teeth of [12, 30, 60, 120]) {
    for (const preset of ['draft', 'print']) {
      for (const [label, base, params] of configs(teeth)) cases.push([label, teeth, preset, base, params])
    }
  }

  it.each(cases)('%s, %i teeth, %s', (_label, _teeth, preset, base, params) => {
    const group = build(params, preset, base)
    expect(Object.keys(group.parts)).toContain(params.setScrew ? 'set-screw' : 'nut-trap')
    const gear = partOf(group, 'gear')
    expect(openEdgesOf(gear).openEdges).toBe(0)
    expect(volume(gear)).toBeGreaterThan(0)
  })
})
