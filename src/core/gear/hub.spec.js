// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { FIT_CLEARANCE_MM } from '../kernel/tables/fit-clearances.js'
import { nutSpecs } from '../kernel/tables/nut-specs.js'
import { metricFitDiameterMm } from '../kernel/tables/screw-specs.js'
import { GearParameterError } from './dimensions.js'
import { GearShaftError, MIN_WALL_MM, boreLoopMm, dFlatLoopMm, hasShaftFeatures, keywayLoopMm, pocketLoopMm, shaftPlan } from './hub.js'

/** A 36-tooth, module 2 gear's numbers: root radius 33.5 mm, 8 mm thick. */
const GEAR = Object.freeze({ op: 'gear.spur', thicknessMm: 8, rootRadiusMm: 33.5, rootMarginMm: 2 })

/** @param {Record<string, unknown>} params */
const plan = (params) => shaftPlan(params, GEAR)

/** @param {Record<string, unknown>} params */
function refusal(params) {
  try {
    plan(params)
  } catch (error) {
    expect(error).toBeInstanceOf(GearShaftError)
    expect(error).toBeInstanceOf(GearParameterError)
    expect(/** @type {Error} */ (error).message).toMatch(/^gear\.spur: /)
    return /** @type {InstanceType<typeof GearShaftError>} */ (error)
  }
  throw new Error(`expected a refusal for ${JSON.stringify(params)}`)
}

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

describe('hasShaftFeatures', () => {
  it('is false for a plain bored gear, so its records stay exactly as they were', () => {
    expect(hasShaftFeatures({ teeth: 20, boreMm: 5 })).toBe(false)
  })

  it.each(['boreFit', 'boreAngleDeg', 'dFlatMm', 'keywayMm', 'nutTrap', 'hub', 'setScrew', 'lighteningHoles'])('is true for %s', (key) => {
    expect(hasShaftFeatures({ [key]: 1 })).toBe(true)
  })
})

describe('the bore', () => {
  it('adds the fit clearance to the shaft diameter', () => {
    expect(plan({ boreMm: 5, boreFit: 'close' }).bore?.radiusMm).toBeCloseTo((5 + FIT_CLEARANCE_MM.close) / 2, 12)
    expect(plan({ boreMm: 5, boreFit: 'loose' }).bore?.radiusMm).toBeCloseTo((5 + FIT_CLEARANCE_MM.loose) / 2, 12)
    expect(plan({ boreMm: 5, boreAngleDeg: 0 }).bore?.radiusMm).toBe(2.5)
  })

  it('puts a D-flat at bore/2 − dFlat along the chosen axis', () => {
    const loop = boreLoopMm(/** @type {any} */ (plan({ boreMm: 5, dFlatMm: 0.5 }).bore), 64)
    expect(Math.max(...loop.map(([x]) => x))).toBeCloseTo(2, 12)
    expect(Math.min(...loop.map(([x]) => x))).toBeCloseTo(-2.5, 12)
    const turned = boreLoopMm(/** @type {any} */ (plan({ boreMm: 5, dFlatMm: 0.5, boreAngleDeg: 90 }).bore), 64)
    expect(Math.max(...turned.map(([, y]) => y))).toBeCloseTo(2, 12)
  })

  it('puts the keyway opposite the flat, `depth` past the circle and `width` across', () => {
    const bore = /** @type {any} */ (plan({ boreMm: 8, keywayMm: { width: 2, depth: 1.5 } }).bore)
    const loop = boreLoopMm(bore, 64)
    const slot = loop.filter(([x]) => x < -4.5)
    expect(slot).toHaveLength(2)
    expect(slot.map(([x]) => x)).toEqual([expect.closeTo(-5.5, 12), expect.closeTo(-5.5, 12)])
    expect(Math.abs(slot[0][1] - slot[1][1])).toBeCloseTo(2, 12)
    expect(areaMm2(loop)).toBeGreaterThan(0)
  })

  it('splits into loops whose areas add up: round − flat segment + keyway slot = the cut', () => {
    const bore = /** @type {any} */ (plan({ boreMm: 8, dFlatMm: 1, keywayMm: { width: 2, depth: 1.5 } }).bore)
    const round = boreLoopMm({ ...bore, flatMm: null, keyway: null }, 48)
    expect(areaMm2(boreLoopMm(bore, 48))).toBeCloseTo(
      areaMm2(round) - areaMm2(dFlatLoopMm(bore, 48)) + areaMm2(keywayLoopMm(bore, 48)),
      9
    )
    expect(areaMm2(dFlatLoopMm(bore, 48))).toBeGreaterThan(0)
    expect(areaMm2(keywayLoopMm(bore, 48))).toBeGreaterThan(0)
  })

  it('stays a simple loop when a narrow keyway falls inside one coarse side', () => {
    const bore = /** @type {any} */ (plan({ boreMm: 8, keywayMm: { width: 0.2, depth: 1 }, boreAngleDeg: 0 }).bore)
    const loop = boreLoopMm(bore, 7)
    expect(loop).toHaveLength(7 + 4)
    expect(areaMm2(loop)).toBeGreaterThan(areaMm2(boreLoopMm({ ...bore, keyway: null }, 7)))
  })

  it.each([
    [{ dFlatMm: 0.5 }, 'dFlatMm'],
    [{ keywayMm: { width: 1, depth: 1 } }, 'keywayMm'],
    [{ boreFit: 'close' }, 'boreFit'],
    [{ boreMm: 5, boreFit: 'tap' }, 'boreFit'],
    [{ boreMm: 5, dFlatMm: 0 }, 'dFlatMm'],
    [{ boreMm: 5, dFlatMm: 2.5 }, 'dFlatMm'],
    [{ boreMm: 5, boreAngleDeg: NaN }, 'boreAngleDeg'],
    [{ boreMm: 8, keywayMm: { width: 0, depth: 1 } }, 'keywayMm.width'],
    [{ boreMm: 8, keywayMm: { width: 8, depth: 1 } }, 'keywayMm.width'],
    [{ boreMm: 8, keywayMm: { width: 2, depth: 0 } }, 'keywayMm.depth'],
    [{ boreMm: 8, keywayMm: { width: 2 } }, 'keywayMm.depth'],
    [{ boreMm: 8, keywayMm: { width: 2, depth: 1, length: 3 } }, 'keywayMm.length'],
    [{ boreMm: 8, keywayMm: 2 }, 'keywayMm'],
    // Closer than one module (2 mm) to the 33.5 mm root radius.
    [{ boreMm: 63.2, boreAngleDeg: 0 }, 'boreMm'],
    [{ boreMm: 60, keywayMm: { width: 4, depth: 2 } }, 'keywayMm.depth'],
  ])('refuses %j by name', (params, param) => {
    expect(refusal(params).param).toBe(param)
  })
})

describe('the hub', () => {
  it('defaults to the top face and stands on both when asked', () => {
    expect(plan({ hub: { diameterMm: 20, lengthMm: 6 } }).hubs).toEqual([{ side: 'top', radiusMm: 10, lengthMm: 6 }])
    expect(plan({ hub: { diameterMm: 20, lengthMm: 6, side: 'both' } }).hubs.map((h) => h.side)).toEqual(['bottom', 'top'])
  })

  it.each([
    [{ boreMm: 8, hub: { diameterMm: 8, lengthMm: 6 } }, 'hub.diameterMm'],
    [{ boreMm: 8, hub: { diameterMm: 6, lengthMm: 6 } }, 'hub.diameterMm'],
    [{ hub: { diameterMm: 68, lengthMm: 6 } }, 'hub.diameterMm'],
    [{ hub: { diameterMm: 20, lengthMm: 0 } }, 'hub.lengthMm'],
    [{ hub: { diameterMm: 20, lengthMm: 1001 } }, 'hub.lengthMm'],
    [{ hub: { diameterMm: 20, lengthMm: 6, side: 'left' } }, 'hub.side'],
  ])('refuses %j by name', (params, param) => {
    expect(refusal(params).param).toBe(param)
  })
})

describe('the nut trap', () => {
  it('sizes the hex from the nut table plus the fit clearance, one nut deep', () => {
    const pocket = /** @type {any} */ (plan({ boreMm: 3, nutTrap: { spec: 'M3' } }).pocket)
    expect(pocket.acrossFlatsMm).toBeCloseTo(nutSpecs.m3.acrossFlatsMm + FIT_CLEARANCE_MM.close, 12)
    expect(pocket.depthMm).toBe(nutSpecs.m3.heightMm)
    expect(pocket.side).toBe('top')
    const loop = pocketLoopMm(pocket)
    expect(loop).toHaveLength(6)
    expect(areaMm2(loop)).toBeCloseTo((Math.sqrt(3) / 2) * pocket.acrossFlatsMm ** 2, 9)
  })

  it('takes a square nut, a loose fit, a side and a depth', () => {
    const pocket = /** @type {any} */ (plan({ nutTrap: { spec: 'm4', shape: 'square', fit: 'loose', side: 'bottom', depthMm: 4 } }).pocket)
    expect(pocket.acrossFlatsMm).toBeCloseTo(nutSpecs.m4.acrossFlatsMm + FIT_CLEARANCE_MM.loose, 12)
    expect(areaMm2(pocketLoopMm(pocket))).toBeCloseTo(pocket.acrossFlatsMm ** 2, 9)
    expect(pocket).toMatchObject({ side: 'bottom', depthMm: 4 })
  })

  it.each([
    [{ nutTrap: { spec: 'M99' } }, 'nutTrap.spec'],
    [{ nutTrap: { spec: 'constructor' } }, 'nutTrap.spec'],
    [{ nutTrap: {} }, 'nutTrap.spec'],
    [{ nutTrap: { spec: 'M3', shape: 'round' } }, 'nutTrap.shape'],
    [{ nutTrap: { spec: 'M3', depthMm: 8 } }, 'nutTrap.depthMm'],
    // A 12 mm bore swallows an M3 trap.
    [{ boreMm: 12, nutTrap: { spec: 'M3' } }, 'nutTrap.spec'],
    [{ boreMm: 3, hub: { diameterMm: 6, lengthMm: 6 }, nutTrap: { spec: 'M3' } }, 'nutTrap.spec'],
  ])('refuses %j by name', (params, param) => {
    expect(refusal(params).param).toBe(param)
  })
})

describe('the set screw', () => {
  const base = Object.freeze({ boreMm: 5, hub: { diameterMm: 20, lengthMm: 10 } })

  it('drills the tap size to thread into the hub, at mid hub, toward the flat', () => {
    const screw = /** @type {any} */ (plan({ ...base, boreAngleDeg: 30, setScrew: { spec: 'M3' } }).setScrew)
    expect(screw.holeRadiusMm).toBeCloseTo(/** @type {any} */ (metricFitDiameterMm('m3')).tap / 2, 12)
    expect(screw).toMatchObject({ side: 'top', angleDeg: 30, axisHeightMm: 5, slot: null })
  })

  it('with a nut trap, drills a clearance hole and cuts a slot for the nut from the hub end', () => {
    const screw = /** @type {any} */ (plan({ ...base, setScrew: { spec: 'M3', nutTrap: true, angleDeg: 90 } }).setScrew)
    expect(screw.holeRadiusMm).toBeCloseTo(/** @type {any} */ (metricFitDiameterMm('m3')).close / 2, 12)
    expect(screw.angleDeg).toBe(90)
    expect(screw.slot.widthMm).toBeCloseTo(nutSpecs.m3.acrossFlatsMm + FIT_CLEARANCE_MM.close, 12)
    expect(screw.slot.thicknessMm).toBeCloseTo(nutSpecs.m3.heightMm + FIT_CLEARANCE_MM.close, 12)
    expect(screw.slot.bottomMm).toBeCloseTo(5 - nutSpecs.m3.acrossCornersMm / 2, 12)
    expect(screw.slot.centerRadiusMm).toBeCloseTo((2.5 + 10) / 2, 12)
  })

  it('sits on the bottom hub when that is the only one', () => {
    expect(plan({ boreMm: 5, hub: { diameterMm: 20, lengthMm: 10, side: 'bottom' }, setScrew: { spec: 'M3' } }).setScrew?.side).toBe('bottom')
  })

  it('refuses a screw aimed into the keyway, and takes one turned away from it', () => {
    const keyed = { ...base, boreMm: 8, keywayMm: { width: 2, depth: 1 } }
    expect(refusal({ ...keyed, setScrew: { spec: 'M3', angleDeg: 180 } }).param).toBe('setScrew.angleDeg')
    expect(refusal({ ...keyed, boreAngleDeg: 90, setScrew: { spec: 'M3', angleDeg: 250 } }).param).toBe('setScrew.angleDeg')
    expect(plan({ ...keyed, setScrew: { spec: 'M3', angleDeg: 90 } }).setScrew).not.toBeNull()
  })

  it.each([
    [{ boreMm: 5, setScrew: { spec: 'M3' } }, 'setScrew'],
    [{ hub: { diameterMm: 20, lengthMm: 10 }, setScrew: { spec: 'M3' } }, 'setScrew'],
    [{ ...base, setScrew: { spec: '#4' } }, 'setScrew.spec'],
    [{ ...base, setScrew: { spec: 'M8' } }, 'setScrew.spec'],
    [{ boreMm: 5, hub: { diameterMm: 20, lengthMm: 3 }, setScrew: { spec: 'M3' } }, 'hub.lengthMm'],
    [{ boreMm: 5, hub: { diameterMm: 8, lengthMm: 10 }, setScrew: { spec: 'M3', nutTrap: true } }, 'hub.diameterMm'],
    [{ ...base, setScrew: { spec: 'M3', angleDeg: '90' } }, 'setScrew.angleDeg'],
    [{ ...base, setScrew: { spec: 'M3', nutTrap: 'yes' } }, 'setScrew.nutTrap'],
    [{ ...base, setScrew: { spec: 'M3' }, nutTrap: { spec: 'M5' } }, 'nutTrap.side'],
  ])('refuses %j by name', (params, param) => {
    expect(refusal(params).param).toBe(param)
  })
})

// TODO/core-087: a bevel gear narrows from its large end (top) to its small end (bottom).
describe('a cone: the root circle widens linearly from the bottom face to the top', () => {
  /** Root 5 mm at the bottom (margin 0.5), 7.5 mm at the top (margin 0.75), 6 mm apart. */
  const CONE = Object.freeze({
    op: 'gear.bevel',
    thicknessMm: 6,
    rootRadiusMm: 5,
    rootMarginMm: 0.5,
    cone: Object.freeze({ topRootRadiusMm: 7.5, topRootMarginMm: 0.75 }),
  })
  /** @param {Record<string, unknown>} params */
  const conePlan = (params) => shaftPlan(params, CONE)
  /** @param {Record<string, unknown>} params */
  function coneRefusal(params) {
    try {
      conePlan(params)
    } catch (error) {
      expect(error).toBeInstanceOf(GearShaftError)
      expect(/** @type {Error} */ (error).message).toMatch(/^gear\.bevel: /)
      return /** @type {InstanceType<typeof GearShaftError>} */ (error)
    }
    throw new Error(`expected a refusal for ${JSON.stringify(params)}`)
  }
  /** An M6 nut trap's circumradius at the close fit: 5.876 mm. */
  const m6CircumradiusMm = (nutSpecs.m6.acrossFlatsMm + FIT_CLEARANCE_MM.close) / 2 / Math.cos(Math.PI / 6)

  it('stands a hub on the top (large) face, as wide as the top root circle allows', () => {
    expect(conePlan({ hub: { diameterMm: 12, lengthMm: 4 } }).hubs).toEqual([{ side: 'top', radiusMm: 6, lengthMm: 4 }])
    expect(conePlan({ hub: { diameterMm: 14.2, lengthMm: 4, side: 'top' } }).hubs).toHaveLength(1)
    expect(coneRefusal({ hub: { diameterMm: 14.4, lengthMm: 4 } }).param).toBe('hub.diameterMm')
  })

  it.each(['bottom', 'both'])('refuses a hub on the %s face by name', (side) => {
    const error = coneRefusal({ hub: { diameterMm: 8, lengthMm: 4, side } })
    expect(error.param).toBe('hub.side')
    expect(error.message).toMatch(/large end/)
  })

  it('refuses a nut trap on the bottom face by name', () => {
    const error = coneRefusal({ nutTrap: { spec: 'M3', side: 'bottom' } })
    expect(error.param).toBe('nutTrap.side')
    expect(error.message).toMatch(/small end/)
  })

  it('keeps a face nut trap inside the narrowing gear all the way to its floor', () => {
    // At 2 mm deep the floor's cut limit is 4.5 + 2.25 · 4/6 = 6.0 mm: an M6 trap fits.
    expect(conePlan({ nutTrap: { spec: 'M6', depthMm: 2 } }).pocket?.circumradiusMm).toBeCloseTo(m6CircumradiusMm, 12)
    // One nut deep (5.2 mm) the floor is 0.8 mm up, where the limit is 4.8 mm.
    expect(coneRefusal({ nutTrap: { spec: 'M6' } }).param).toBe('nutTrap.depthMm')
    // An M8 does not fit even at the top face (limit 6.75 mm).
    expect(coneRefusal({ nutTrap: { spec: 'M8', depthMm: 1 } }).param).toBe('nutTrap.spec')
  })

  it('lets a nut trap run past its hub into the body only while it still fits there', () => {
    const hub = { diameterMm: 14, lengthMm: 2 }
    // 4 mm deep from the hub's end: the floor is 4 mm up the body, limit 6.0 mm.
    expect(conePlan({ hub, nutTrap: { spec: 'M6', depthMm: 4 } }).pocket?.depthMm).toBe(4)
    // 5 mm deep: 3 mm up, limit 5.625 mm.
    expect(coneRefusal({ hub, nutTrap: { spec: 'M6', depthMm: 5 } }).param).toBe('nutTrap.depthMm')
  })

  it('refuses a nut trap in the set screw’s hub without pointing at another face', () => {
    const error = coneRefusal({ boreMm: 3, hub: { diameterMm: 14, lengthMm: 8 }, setScrew: { spec: 'M2' }, nutTrap: { spec: 'M6' } })
    expect(error.param).toBe('nutTrap')
    expect(error.message).not.toMatch(/other face/)
  })

  it('refuses lightening holes by name: a straight hole through a conical web crosses the flanks', () => {
    const error = coneRefusal({ lighteningHoles: { count: 3, diameterMm: 1, onRadiusMm: 3 } })
    expect(error.param).toBe('lighteningHoles')
    expect(error.message).toMatch(/flank/)
  })

  it('still bounds the bore by the bottom root circle', () => {
    expect(coneRefusal({ boreMm: 9.2, boreAngleDeg: 0 }).param).toBe('boreMm')
  })
})

describe('lightening holes', () => {
  it('takes a ring of holes in the web', () => {
    expect(plan({ boreMm: 8, lighteningHoles: { count: 6, diameterMm: 10, onRadiusMm: 20 } }).lightening).toEqual({
      count: 6,
      radiusMm: 5,
      onRadiusMm: 20,
    })
  })

  it.each([
    [{ count: 0, diameterMm: 10, onRadiusMm: 20 }, 'lighteningHoles.count'],
    [{ count: 2.5, diameterMm: 10, onRadiusMm: 20 }, 'lighteningHoles.count'],
    [{ count: 1e6, diameterMm: 10, onRadiusMm: 20 }, 'lighteningHoles.count'],
    [{ count: 6, diameterMm: 0, onRadiusMm: 20 }, 'lighteningHoles.diameterMm'],
    // Into the root margin: 28 + 5 > 33.5 − 2.
    [{ count: 6, diameterMm: 10, onRadiusMm: 28 }, 'lighteningHoles.onRadiusMm'],
    // Into the 8 mm bore.
    [{ count: 6, diameterMm: 10, onRadiusMm: 9 }, 'lighteningHoles.onRadiusMm'],
    // Neighbours overlap.
    [{ count: 24, diameterMm: 10, onRadiusMm: 20 }, 'lighteningHoles.count'],
  ])('refuses %j by name', (lighteningHoles, param) => {
    expect(refusal({ boreMm: 8, lighteningHoles }).param).toBe(param)
  })

  it('refuses holes under the hub', () => {
    expect(
      refusal({ hub: { diameterMm: 36, lengthMm: 4 }, lighteningHoles: { count: 6, diameterMm: 10, onRadiusMm: 20 } }).param
    ).toBe('lighteningHoles.onRadiusMm')
  })

  it('keeps at least a printable wall', () => {
    expect(MIN_WALL_MM).toBe(0.4)
  })
})
