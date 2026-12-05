// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shaft and hub features on the gear recipes (TODO/core-048): named parts, volumes against
 * the plain gear, and a closed mesh after every combination.
 */
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { boreLoopMm, dFlatLoopMm, keywayLoopMm, pocketLoopMm, shaftPlan } from '../../gear/hub.js'
import { combine, isGroup } from '../group.js'
import { evaluate, evaluateOp } from '../index.js'
import { policyFor, segmentsFor } from '../tessellation.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'
import { bevel } from './gear.bevel.js'
import { spur } from './gear.spur.js'

const { booleans, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../group.js').Group} Group */

const BASE = Object.freeze({ teeth: 36, moduleMm: 2, thicknessMm: 8 })

const HUB = Object.freeze({ diameterMm: 24, lengthMm: 10 })
const KEY = Object.freeze({ width: 3, depth: 1.5 })
const HOLES = Object.freeze({ count: 6, diameterMm: 10, onRadiusMm: 22 })

/** Every option alone, then in combination. */
const CASES = Object.freeze({
  'bore fit': { boreMm: 8, boreFit: 'loose' },
  'D-flat': { boreMm: 8, dFlatMm: 1 },
  keyway: { boreMm: 8, keywayMm: KEY },
  'D-flat + keyway, turned': { boreMm: 8, dFlatMm: 1, keywayMm: KEY, boreAngleDeg: 25 },
  'nut trap, no bore': { nutTrap: { spec: 'M4' } },
  'nut trap, bottom face': { boreMm: 4, nutTrap: { spec: 'M4', side: 'bottom' } },
  'square nut trap': { boreMm: 4, nutTrap: { spec: 'M4', shape: 'square' } },
  hub: { boreMm: 8, hub: HUB },
  'hub, no bore': { hub: HUB },
  'hub both sides': { boreMm: 8, hub: { ...HUB, side: 'both' } },
  'nut trap deeper than its hub': { boreMm: 4, hub: { ...HUB, lengthMm: 3 }, nutTrap: { spec: 'M4', depthMm: 5 } },
  'set screw': { boreMm: 8, hub: HUB, setScrew: { spec: 'M3' } },
  'set screw with nut': { boreMm: 8, hub: HUB, setScrew: { spec: 'M3', nutTrap: true } },
  'set screw on a bottom hub': { boreMm: 8, hub: { ...HUB, side: 'bottom' }, setScrew: { spec: 'M3', nutTrap: true, angleDeg: 137 } },
  lightening: { boreMm: 8, lighteningHoles: HOLES },
  everything: {
    boreMm: 8,
    boreFit: 'close',
    dFlatMm: 1,
    keywayMm: KEY,
    hub: { ...HUB, side: 'both' },
    setScrew: { spec: 'M3', nutTrap: true },
    nutTrap: { spec: 'M8', side: 'bottom' },
    lighteningHoles: HOLES,
  },
})

/** @param {Record<string, unknown>} params @param {string} [presetId] */
function build(params, presetId) {
  const options = presetId ? { policy: policyFor(presetId) } : {}
  const value = evaluateOp('gear.spur', { ...BASE, ...params }, options)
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

/** @param {Geom3} solid */
const openAfterRepair = (solid) => openEdgesOf(makeWatertight(solid)).openEdges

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

/**
 * The volume the features should leave, from the plan's own polygons: the plain gear, plus
 * the hub rings, minus each cut.
 *
 * @param {Record<string, any>} params
 */
function expectedVolumeMm3(params) {
  const plain = volume(combine(build({})))
  const t = BASE.thicknessMm
  const plan = shaftPlan(params, { op: 'gear.spur', thicknessMm: t, rootRadiusMm: 33.5, rootMarginMm: 2 })
  const circleArea = (/** @type {number} */ r) => {
    const n = segmentsFor(r, undefined)
    return (n / 2) * r * r * Math.sin((2 * Math.PI) / n)
  }
  const boreArea = plan.bore ? areaMm2(boreLoopMm(plan.bore, segmentsFor(plan.bore.radiusMm, undefined))) : 0
  let total = plain
  let axialMm = t
  for (const hub of plan.hubs) {
    total += circleArea(hub.radiusMm) * hub.lengthMm
    axialMm += hub.lengthMm
  }
  total -= boreArea * axialMm
  if (plan.pocket) total -= (areaMm2(pocketLoopMm(plan.pocket)) - boreArea) * plan.pocket.depthMm
  if (plan.lightening) total -= plan.lightening.count * circleArea(plan.lightening.radiusMm) * t
  if (plan.setScrew) total -= volume(partOf(build(params), 'set-screw')) - overlapWithVoidMm3(params)
  return total
}

/** How much of the set-screw cutter falls outside the hub material (bore void and air). */
function overlapWithVoidMm3(/** @type {Record<string, any>} */ params) {
  const withScrew = build(params)
  const { setScrew: _screw, ...rest } = params
  const without = build(rest)
  const cutter = partOf(withScrew, 'set-screw')
  return volume(cutter) - volume(booleans.intersect(cutter, partOf(without, 'gear')))
}

describe('a plain gear is untouched', () => {
  it('keeps exactly its old records when only boreMm is given', () => {
    expect(spur({ ...BASE, boreMm: 8 }).map((r) => r.op)).toEqual([
      'profile.gear',
      'profile.circle',
      'boolean.subtract',
      'profile.extrudeLinear',
      'transform.translate',
      'primitive.cylinder',
      'primitive.cylinder',
    ])
  })
})

describe('named parts', () => {
  it('keeps every feature hidden and addressable, with one visible body', () => {
    const group = build(CASES.everything)
    expect(Object.keys(group.parts).sort()).toEqual(
      ['bore', 'd-flat', 'gear', 'hub', 'keyway', 'lightening', 'nut-trap', 'pitch', 'set-screw'].sort()
    )
    expect(group.names).toEqual(['gear'])
  })

  it.each([
    ['D-flat', ['bore', 'd-flat', 'gear', 'pitch']],
    ['keyway', ['bore', 'gear', 'keyway', 'pitch']],
    ['nut trap, no bore', ['gear', 'nut-trap', 'pitch']],
    ['hub, no bore', ['gear', 'hub', 'pitch']],
    ['set screw', ['bore', 'gear', 'hub', 'pitch', 'set-screw']],
    ['lightening', ['bore', 'gear', 'lightening', 'pitch']],
  ])('%s returns %j', (name, parts) => {
    expect(Object.keys(build(CASES[/** @type {keyof typeof CASES} */ (name)]).parts).sort()).toEqual(parts)
  })

  it('makes the bore part the shape actually cut, so a shaft can be taken from it', () => {
    const group = build({ boreMm: 8, dFlatMm: 1, hub: HUB })
    const plan = shaftPlan({ boreMm: 8, dFlatMm: 1 }, { op: 'gear.spur', thicknessMm: 8, rootRadiusMm: 33.5, rootMarginMm: 2 })
    const area = areaMm2(boreLoopMm(/** @type {any} */ (plan.bore), segmentsFor(4, undefined)))
    expect(volume(partOf(group, 'bore'))).toBeCloseTo(area * 18, 6)
    expect(area + areaMm2(dFlatLoopMm(/** @type {any} */ (plan.bore), segmentsFor(4, undefined)))).toBeCloseTo(
      areaMm2(boreLoopMm({ .../** @type {any} */ (plan.bore), flatMm: null }, segmentsFor(4, undefined))),
      9
    )
    expect(volume(partOf(group, 'd-flat'))).toBeGreaterThan(0)
  })

  it('gives the keyway part the slot alone', () => {
    const plan = shaftPlan({ boreMm: 8, keywayMm: KEY }, { op: 'gear.spur', thicknessMm: 8, rootRadiusMm: 33.5, rootMarginMm: 2 })
    expect(volume(partOf(build({ boreMm: 8, keywayMm: KEY }), 'keyway'))).toBeCloseTo(
      areaMm2(keywayLoopMm(/** @type {any} */ (plan.bore), segmentsFor(4, undefined))) * 8,
      6
    )
  })

  it('places the hub and nut trap on the faces asked for', () => {
    const group = build({ boreMm: 4, hub: { ...HUB, side: 'bottom' }, nutTrap: { spec: 'M4' } })
    expect(measurements.measureBoundingBox(partOf(group, 'hub'))).toEqual([
      [expect.closeTo(-12, 6), expect.closeTo(-12, 6), expect.closeTo(-14, 9)],
      [expect.closeTo(12, 6), expect.closeTo(12, 6), expect.closeTo(-4, 9)],
    ])
    const [min, max] = measurements.measureBoundingBox(partOf(group, 'nut-trap'))
    expect([min[2], max[2]]).toEqual([expect.closeTo(4 - 3.2, 9), expect.closeTo(4, 9)])
  })

  it('points the set screw out of the hub at the angle asked for', () => {
    const group = build({ boreMm: 8, hub: HUB, setScrew: { spec: 'M3', angleDeg: 90 } })
    const [min, max] = measurements.measureBoundingBox(partOf(group, 'set-screw'))
    expect(max[1]).toBeCloseTo(13, 6)
    expect(min[1]).toBeCloseTo(0, 6)
    expect((min[2] + max[2]) / 2).toBeCloseTo(4 + 5, 6)
  })

  it('core-024: a boolean on the set-screw part addresses only that part', () => {
    const cutterVolume = volume(partOf(build(CASES['set screw']), 'set-screw'))
    const { byId } = evaluate([
      { id: 'g', op: 'gear.spur', params: { ...BASE, ...CASES['set screw'] } },
      { id: 'block', op: 'primitive.cuboid', params: { size: [60, 60, 60] } },
      { id: 'cut', op: 'boolean.subtract', target: 'block', operands: [{ id: 'g', pieces: 'set-screw' }] },
    ])
    expect(volume(/** @type {Geom3} */ (byId.get('cut')))).toBeCloseTo(60 ** 3 - cutterVolume, 2)
  })
})

// The TODO asks for 0.5 %, but a whole nut trap is only 0.3 % of this gear: a feature could
// go missing inside it. The expected value is exact, so the bound is a twentieth of a mm³.
describe('volume: the plain gear plus the bosses, minus the cuts', () => {
  it.each(Object.entries(CASES))('%s', (_name, params) => {
    const actual = volume(partOf(build(params), 'gear'))
    expect(Math.abs(actual - expectedVolumeMm3(params))).toBeLessThan(0.05)
  })
})

// The largest gears here take over 1 s alone; the budget is wide so only a hang fails (TODO/testing-052).
describe('watertight after every combination', { timeout: 20_000 }, () => {
  it.each(Object.entries(CASES))('%s', (_name, params) => {
    expect(openAfterRepair(partOf(build(params), 'gear'))).toBe(0)
  })

  // The sizes where a 3D boolean on the toothed body left gaps (measured while building).
  it.each([
    [60, 0],
    [120, 0],
    [60, 20],
    [120, 20],
    [200, 30],
  ])('%i teeth at a %i° helix, with everything', (teeth, helixAngleDeg) => {
    const gear = partOf(build({ ...CASES.everything, teeth, helixAngleDeg }), 'gear')
    expect(openAfterRepair(gear)).toBe(0)
  })

  it('herringbone with everything', () => {
    expect(openAfterRepair(partOf(build({ ...CASES.everything, helixAngleDeg: 25, herringbone: true }), 'gear'))).toBe(0)
  })

  // Both leaked 6 edges while the screw hole was a boolean on the hub.
  it('a set screw at an odd angle, at Print resolution', () => {
    const params = { boreMm: 8, dFlatMm: 1, hub: { diameterMm: 26, lengthMm: 12 }, setScrew: { spec: 'M3', nutTrap: true, angleDeg: 224 } }
    expect(openAfterRepair(partOf(build(params, 'print'), 'gear'))).toBe(0)
  })

  // About 2.4 s alone; the default 5 s limit is not enough beside the full suite's other
  // workers (`TODO/testing-004`).
  it('a set screw on a 300-tooth herringbone', { timeout: 60_000 }, () => {
    const params = {
      teeth: 300, moduleMm: 0.5, thicknessMm: 2, helixAngleDeg: 20, herringbone: true, boreMm: 15, dFlatMm: 1.5,
      hub: { diameterMm: 52.5, lengthMm: 22.5, side: 'both' }, setScrew: { spec: 'M3', nutTrap: true },
    }
    expect(openAfterRepair(partOf(build(params, 'print'), 'gear'))).toBe(0)
  })

  it('is closed even before the export repair, with every straight feature', () => {
    expect(openEdgesOf(partOf(build(CASES['set screw with nut']), 'gear')).openEdges).toBe(0)
  })

  it.each(['draft', 'print'])('everything at %s resolution', (preset) => {
    expect(openAfterRepair(partOf(build(CASES.everything, preset), 'gear'))).toBe(0)
  })
})

describe('helical gears: the teeth twist, the shaft features stay straight', () => {
  it('cuts the same D-flat at both faces', () => {
    const gear = partOf(build({ boreMm: 8, dFlatMm: 1, helixAngleDeg: 30 }), 'gear')
    for (const z of [-4, 4]) {
      const onFace = modeling.geometries.geom3
        .toPolygons(gear)
        .flatMap((polygon) => polygon.vertices)
        .filter((v) => Math.abs(v[2] - z) < 1e-6 && Math.hypot(v[0], v[1]) < 4.01)
      expect(Math.max(...onFace.map((v) => v[0]))).toBeCloseTo(3, 6)
    }
  })
})

describe('the native op refuses a hostile record on its own', () => {
  const outline = () => evaluateOp('profile.gear', { teeth: 20, moduleMm: 2 })

  it('refuses a bore past the profile', () => {
    const records = [
      { id: 'p', op: 'profile.gear', params: { teeth: 20, moduleMm: 2 } },
      { id: 'x', op: 'profile.extrudeShaft', target: 'p', params: { height: 8, boreMm: 50, boreAngleDeg: 0 } },
    ]
    expect(() => evaluate(records)).toThrow(/profile\.extrudeShaft: boreMm/)
    expect(outline()).toBeDefined()
  })

  it('refuses a million lightening holes before building one', () => {
    const records = [
      { id: 'p', op: 'profile.gear', params: { teeth: 20, moduleMm: 2 } },
      { id: 'x', op: 'profile.extrudeShaft', target: 'p', params: { height: 8, lighteningHoles: { count: 1e6, diameterMm: 1, onRadiusMm: 10 } } },
    ]
    expect(() => evaluate(records)).toThrow(/lighteningHoles\.count/)
  })

  it('refuses a recipe request by name, with the op in front', () => {
    expect(() => spur({ ...BASE, boreMm: 8, hub: { diameterMm: 6, lengthMm: 4 } })).toThrow(/^gear\.spur: hub\.diameterMm/)
  })
})

describe('worm wheel and bevel share the helper', () => {
  const WHEEL = Object.freeze({ teeth: 40, starts: 1, moduleMm: 2, wormPitchDiameterMm: 16, faceWidthMm: 10 })

  it('gives a worm wheel the same options, closed', () => {
    const value = /** @type {Group} */ (evaluateOp('gear.wormWheel', { ...WHEEL, boreMm: 8, dFlatMm: 1, hub: HUB, setScrew: { spec: 'M3' } }))
    expect(Object.keys(value.parts).sort()).toEqual(['bore', 'd-flat', 'gear', 'hub', 'pitch', 'set-screw'])
    expect(openAfterRepair(partOf(value, 'gear'))).toBe(0)
  })

  it('names the worm wheel in its own refusals', () => {
    expect(() => evaluateOp('gear.wormWheel', { ...WHEEL, dFlatMm: 1 })).toThrow(/^gear\.wormWheel: dFlatMm/)
  })

  const BEVEL = Object.freeze({ teeth: 30, mateTeeth: 20, moduleMm: 2, boreMm: 8, hubLengthMm: 5 })

  it('gives a bevel gear a D-flat and keyway through the loft and hub, closed', () => {
    const value = /** @type {Group} */ (evaluateOp('gear.bevel', { ...BEVEL, dFlatMm: 1, keywayMm: { width: 2, depth: 1 } }))
    expect(Object.keys(value.parts).sort()).toEqual(['apex', 'bore', 'd-flat', 'gear', 'keyway', 'pitchCone'])
    const gear = partOf(value, 'gear')
    expect(openAfterRepair(gear)).toBe(0)
    const round = /** @type {Group} */ (evaluateOp('gear.bevel', BEVEL))
    const difference = volume(partOf(value, 'bore')) - volume(partOf(round, 'bore'))
    expect(volume(partOf(round, 'gear')) - volume(gear)).toBeCloseTo(difference, 1)
  })

  it('leaves a plain bevel’s records unchanged', () => {
    expect(bevel(BEVEL).find((r) => r.id === 'gear')?.params).not.toHaveProperty('shaft')
  })

  it('refuses a hub object beside a bevel’s hubLengthMm by name (TODO/core-087)', () => {
    expect(() => evaluateOp('gear.bevel', { ...BEVEL, hub: HUB })).toThrow(/gear\.bevel: .*hub/)
  })

  it('keeps a bevel keyway one scaled module inside the small-end root', () => {
    expect(() => evaluateOp('gear.bevel', { ...BEVEL, keywayMm: { width: 2, depth: 40 } })).toThrow(/^gear\.bevel: keywayMm\.depth/)
  })
})
