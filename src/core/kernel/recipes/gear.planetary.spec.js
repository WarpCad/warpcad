// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { GearAliasError } from '../../gear/aliases.js'
import { GearShaftError } from '../../gear/hub.js'
import { GearBoreError, GearLimitError } from '../../gear/limits.js'
import { centerDistanceMm, meshPlacement } from '../../gear/mesh.js'
import { CARRIER_GAP_MM, GearPlanetaryError, PLANETARY_DEFAULTS, planetaryLayout } from '../../gear/planetary.js'
import { boundsOf, isGroup } from '../group.js'
import { evaluate, evaluateOp, expand } from '../index.js'
import { registry } from '../registry.js'
import { policyFor } from '../tessellation.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'
import { planetary } from './gear.planetary.js'
import planetarySource from './gear.planetary.js?raw'

// The heaviest gear recipe, and the interference proof below folds it at Fine and runs well
// over a hundred booleans: a file-level budget, as gear.pair.spec.js has (TODO/testing-004).
vi.setConfig({ testTimeout: 120_000 })

const { booleans, measurements, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../group.js').Group} Group */

/**
 * @param {unknown} value
 * @returns {Group}
 */
function asGroup(value) {
  if (!isGroup(value)) throw new Error('expected a Group, got bare geometry')
  return value
}

/**
 * @param {Group} group
 * @param {string} name
 * @returns {Geom3}
 */
function partOf(group, name) {
  const part = group.parts[name]
  if (!part) throw new Error(`missing part ${name}`)
  return part
}

/**
 * @param {() => unknown} fn
 * @returns {Error & { code?: string, param?: string, suggestion?: unknown }}
 */
function errorOf(fn) {
  try {
    fn()
  } catch (error) {
    return /** @type {Error} */ (error)
  }
  throw new Error('expected an error, nothing was thrown')
}

/** @param {Geom3} a @param {Geom3} b @returns {number} mm³ */
const overlapMm3 = (a, b) => measurements.measureVolume(booleans.intersect(a, b))

const BASE = Object.freeze({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2, thicknessMm: 8 })

describe('the gear.planetary recipe expands into records, it builds nothing', () => {
  it('names a sun, N planets, a ring, a carrier and the pins — in that order', () => {
    const named = planetary({ ...BASE, pinDiameterMm: 3 }).filter((r) => r.name !== undefined)
    expect(named.map((r) => r.name)).toEqual(['sun', 'planet-1', 'planet-2', 'planet-3', 'ring', 'carrier', 'pins'])
    expect(named.every((r) => r.hidden !== true)).toBe(true)
  })

  it('builds one planet gear and places it N times, each at the layout’s centre and phase', () => {
    const records = planetary({ ...BASE, planets: 4 })
    expect(records.filter((r) => r.op === 'gear.spur')).toHaveLength(2) // the sun and the one planet
    const layout = planetaryLayout({ ...BASE, planets: 4 })
    for (const [k, planet] of layout.planets.entries()) {
      const place = records.find((r) => r.name === `planet-${k + 1}`)
      expect(place?.op).toBe('transform.translate')
      expect(place?.params?.vector).toEqual(planet.centerMm)
      const turn = records.find((r) => r.id === place?.target)
      expect(turn?.op).toBe('transform.rotate')
      expect(turn?.target).toBe('planetGear')
      expect(turn?.params?.angles).toEqual([0, 0, planet.phaseDeg])
    }
    const ring = records.find((r) => r.name === 'ring')
    expect(ring?.op).toBe('transform.rotate')
    expect(ring?.params?.angles).toEqual([0, 0, layout.ringPhaseDeg])
    expect(records.find((r) => r.id === ring?.target)?.op).toBe('gear.ring')
  })

  it('gives the ring S + 2P teeth and shares every tooth-shaping param', () => {
    const records = planetary({ ...BASE, pressureAngleDeg: 25, clearanceMm: 0.4, backlashMm: 0.1, rimThicknessMm: 5 })
    const shared = { moduleMm: 2, pressureAngleDeg: 25, clearanceMm: 0.4, backlashMm: 0.1, thicknessMm: 8 }
    const [sun, planet, ring] = ['sun', 'planetGear', 'ringGear'].map((id) => records.find((r) => r.id === id))
    expect(sun?.params).toMatchObject({ ...shared, teeth: 12 })
    expect(planet?.params).toMatchObject({ ...shared, teeth: 18 })
    expect(ring?.params).toEqual({ ...shared, teeth: 48, rimThicknessMm: 5 })
  })

  it('helical: sun H, planets and ring the other hand — external meshes take opposite hands, internal the same', () => {
    const records = planetary({ ...BASE, helixAngleDeg: 20, handedness: 'left' })
    const hand = (/** @type {string} */ id) => records.find((r) => r.id === id)?.params?.handedness
    expect([hand('sun'), hand('planetGear'), hand('ringGear')]).toEqual(['left', 'right', 'right'])
    const rightByDefault = planetary({ ...BASE, helixAngleDeg: 20 })
    expect(rightByDefault.find((r) => r.id === 'sun')?.params?.handedness).toBe('right')
  })

  it('bores each planet for its pin with a running fit, and passes the sun its shaft options', () => {
    const records = planetary({ ...BASE, pinDiameterMm: 3, sunBoreMm: 5, sunDFlatMm: 0.5 })
    const planet = records.find((r) => r.id === 'planetGear')
    expect(planet?.params?.boreMm).toBeGreaterThan(3)
    expect(planet?.params?.boreMm).toBeLessThan(3.6)
    expect(records.find((r) => r.id === 'sun')?.params).toMatchObject({ boreMm: 5, dFlatMm: 0.5 })
  })

  it('without a carrier there is no carrier and no pins, and the planets keep their bores', () => {
    const records = planetary({ ...BASE, carrier: false })
    expect(records.filter((r) => r.name).map((r) => r.name)).toEqual(['sun', 'planet-1', 'planet-2', 'planet-3', 'ring'])
    expect(records.find((r) => r.id === 'planetGear')?.params?.boreMm).toBeGreaterThan(0)
  })

  it('is what expand() returns for a gear.planetary line, and accepts the TODO’s `module`', () => {
    expect(expand('gear.planetary', BASE)).toEqual(planetary(BASE))
    const { moduleMm: _m, ...rest } = BASE
    expect(planetary({ ...rest, module: 2 })).toEqual(planetary(BASE))
  })

  it('imports no @jscad/modeling — a recipe only emits records', () => {
    expect(planetarySource).not.toMatch(/from\s+['"]@jscad\/modeling/)
  })
})

describe('registered as a 0-operand composite', () => {
  it('is in the registry, and its defaults build', () => {
    expect(registry['gear.planetary']?.kind).toBe('composite')
    expect(registry['gear.planetary']?.operandCount).toBe(0)
    const group = asGroup(evaluateOp('gear.planetary', PLANETARY_DEFAULTS, { policy: policyFor('draft') }))
    expect(group.names).toEqual(['sun', 'planet-1', 'planet-2', 'planet-3', 'ring', 'carrier', 'pins'])
  })
})

describe('built: where every part sits', () => {
  const policy = policyFor('draft')
  const group = asGroup(evaluateOp('gear.planetary', { ...BASE, pinDiameterMm: 3 }, { policy }))

  it('the gears are mid-thickness at Z = 0, the planets on the 30 mm carrier radius', () => {
    for (const name of ['sun', 'planet-1', 'planet-2', 'planet-3', 'ring']) {
      const [min, max] = boundsOf(partOf(group, name))
      expect(min[2], name).toBeCloseTo(-4, 6)
      expect(max[2], name).toBeCloseTo(4, 6)
    }
    for (const k of [1, 2, 3]) {
      const [min, max] = boundsOf(partOf(group, `planet-${k}`))
      expect(Math.hypot((min[0] + max[0]) / 2, (min[1] + max[1]) / 2)).toBeCloseTo(30, 0)
    }
  })

  it('the carrier plate sits below the gears, clear of them by the gap, and inside the ring’s tooth tips', () => {
    const [min, max] = boundsOf(partOf(group, 'carrier'))
    expect(max[2]).toBeCloseTo(-4 - CARRIER_GAP_MM, 6)
    expect(max[2] - min[2]).toBeCloseTo(4, 6) // half the gear thickness by default
    // The 48-tooth module-2 ring's tips are at 46 mm; the plate stops half a module inside them.
    expect(max[0]).toBeCloseTo(45, 1)
  })

  it('the pins run from the carrier’s underside up through the planets', () => {
    const [cMin] = boundsOf(partOf(group, 'carrier'))
    const [min, max] = boundsOf(partOf(group, 'pins'))
    expect(min[2]).toBeCloseTo(cMin[2], 6)
    expect(max[2]).toBeCloseTo(4, 6)
  })
})

describe('interference proof: the set turns, ring held, without any two parts interpenetrating', () => {
  // Fine, so chord sag (≤ 0.02 mm) stays inside the 0.1 mm backlash, as gear.pair's proof.
  // The ring is held. The sun turns through 12 steps of one tooth of its motion relative to the
  // carrier (so each mesh passes through a whole tooth); the carrier — and with it the planets'
  // centres, the carrier plate and the pins — turns S / (S + R) of the sun's turn, and each
  // planet spins about its own centre by −(ω_s − ω_c)·S / P relative to the carrier.
  const policy = policyFor('fine')

  /**
   * @param {Record<string, unknown>} params
   * @param {{ spin?: boolean }} [fault] `spin: false` holds the planets' own turn at 0 — wrong.
   */
  function sweep(params, { spin = true } = {}) {
    const group = asGroup(evaluateOp('gear.planetary', params, { policy }))
    const layout = planetaryLayout(/** @type {any} */ (params))
    const S = /** @type {number} */ (params.sunTeeth)
    const P = /** @type {number} */ (params.planetTeeth)
    const R = layout.ringTeeth
    const N = layout.planets.length
    const sun = partOf(group, 'sun')
    const ring = partOf(group, 'ring')
    const planetsAtOrigin = layout.planets.map((p, k) =>
      transforms.translate(
        /** @type {[number, number, number]} */ (p.centerMm.map((x) => -x)),
        partOf(group, `planet-${k + 1}`)
      )
    )
    const hasCarrier = group.names.includes('carrier')
    /** @type {Record<string, number[]>} */
    const volumes = { sunPlanet: [], planetRing: [], planetPlanet: [], pinsGears: [], carrierGears: [] }
    for (let step = 0; step < 12; step++) {
      const relativeSunDeg = (360 / S) * (step / 12)
      const carrierDeg = (relativeSunDeg * S) / R
      const sunDeg = relativeSunDeg + carrierDeg
      const planetSpinDeg = spin ? (-relativeSunDeg * S) / P : 0
      const rad = (/** @type {number} */ d) => (d * Math.PI) / 180
      const turnedSun = transforms.rotateZ(rad(sunDeg), sun)
      const planets = layout.planets.map((p, k) => {
        const spun = transforms.rotateZ(rad(carrierDeg + planetSpinDeg), planetsAtOrigin[k])
        const c = Math.cos(rad(carrierDeg))
        const s = Math.sin(rad(carrierDeg))
        const [x, y] = p.centerMm
        return transforms.translate([c * x - s * y, s * x + c * y, 0], spun)
      })
      for (let k = 0; k < N; k++) {
        volumes.sunPlanet.push(overlapMm3(turnedSun, planets[k]))
        volumes.planetRing.push(overlapMm3(planets[k], ring))
        if (N > 1) volumes.planetPlanet.push(overlapMm3(planets[k], planets[(k + 1) % N]))
      }
      if (hasCarrier && step % 4 === 0) {
        const pins = transforms.rotateZ(rad(carrierDeg), partOf(group, 'pins'))
        const carrier = transforms.rotateZ(rad(carrierDeg), partOf(group, 'carrier'))
        for (const gear of [turnedSun, ring, ...planets]) {
          volumes.pinsGears.push(overlapMm3(pins, gear))
          volumes.carrierGears.push(overlapMm3(carrier, gear))
        }
      }
    }
    return volumes
  }

  /** @param {Record<string, number[]>} volumes @param {number} [tolMm3] */
  function expectClear(volumes, tolMm3 = 1e-4) {
    for (const [pair, list] of Object.entries(volumes)) {
      for (const [i, v] of list.entries()) expect(v, `${pair} #${i}`).toBeLessThan(tolMm3)
    }
  }

  it('12/18/48 with 3 planets — zero overlap at 12 sun angles: sun-planet, planet-ring, planet-planet, pins and carrier', () => {
    expectClear(sweep({ ...BASE, backlashMm: 0.1, pinDiameterMm: 3 }))
  })

  it('12/18/48 with 4 planets — zero overlap at 12 sun angles', () => {
    expectClear(sweep({ ...BASE, planets: 4, backlashMm: 0.1, pinDiameterMm: 3, carrier: false }))
  })

  it('a helical 12/18/48 at 20°, 3 planets — zero overlap at 12 sun angles through the face width', () => {
    expectClear(sweep({ ...BASE, thicknessMm: 6, helixAngleDeg: 20, backlashMm: 0.1, carrier: false }), 1e-3)
  })

  it('negative control: the same sweep with planets that do not spin on their pins interpenetrates — the proof can fail', () => {
    const { sunPlanet, planetRing } = sweep({ ...BASE, backlashMm: 0.1, carrier: false }, { spin: false })
    expect(Math.max(...sunPlanet)).toBeGreaterThan(0.1)
    expect(Math.max(...planetRing)).toBeGreaterThan(0.1)
  })

  it('negative control: 12/17/46 with 3 planets is refused by name, and placed by hand it interpenetrates the ring', () => {
    const error = errorOf(() => planetary({ ...BASE, planetTeeth: 17 }))
    expect(error).toBeInstanceOf(GearPlanetaryError)
    expect(error.code).toBe('unequal-spacing')
    expect(error.suggestion).toEqual({ sunTeeth: 12, planetTeeth: 18, ringTeeth: 48, planets: 3 })

    // What a set built anyway would look like: each planet phased against the sun at k·120°,
    // the ring phased against planet 1.
    const m = 2
    const sunGear = { teeth: 12, moduleMm: m, backlashMm: 0.1, thicknessMm: 8 }
    const planetGear = { teeth: 17, moduleMm: m, backlashMm: 0.1, thicknessMm: 8 }
    const ringGear = { teeth: 46, moduleMm: m, backlashMm: 0.1, thicknessMm: 8 }
    const a = centerDistanceMm(sunGear, planetGear)
    const sunFrame = { ...sunGear, frame: { centerMm: [0, 0, 0], phaseDeg: 0 } }
    const placed = [0, 1, 2].map((k) => {
      const t = (2 * Math.PI * k) / 3
      const centerMm = /** @type {[number, number, number]} */ ([a * Math.cos(t), a * Math.sin(t), 0])
      return { centerMm, phaseDeg: meshPlacement(/** @type {any} */ (sunFrame), { ...planetGear, frame: { centerMm, phaseDeg: 0 } }).phaseDeg }
    })
    const ringPhaseDeg = meshPlacement(/** @type {any} */ ({ ...planetGear, frame: placed[0] }), {
      ...ringGear,
      kind: 'internal',
      frame: { centerMm: [0, 0, 0], phaseDeg: 0 },
    }).phaseDeg
    const planetSolid = partOf(asGroup(evaluateOp('gear.spur', planetGear, { policy })), 'gear')
    const ringSolid = transforms.rotateZ((ringPhaseDeg * Math.PI) / 180, partOf(asGroup(evaluateOp('gear.ring', ringGear, { policy })), 'gear'))
    const overlaps = placed.map(({ centerMm, phaseDeg }) =>
      overlapMm3(transforms.translate(centerMm, transforms.rotateZ((phaseDeg * Math.PI) / 180, planetSolid)), ringSolid)
    )
    expect(overlaps[0]).toBeLessThan(1e-4)
    expect(Math.max(overlaps[1], overlaps[2])).toBeGreaterThan(0.1)
  })
})

describe('degenerate and hostile params: a named error before any record is emitted, fast', () => {
  /** @type {[string, Record<string, unknown>, Function, string | undefined][]} */
  const cases = [
    ['one planet', { ...BASE, planets: 1 }, GearLimitError, 'planets'],
    ['13 planets (over the cap)', { ...BASE, sunTeeth: 60, planetTeeth: 6, planets: 13 }, GearLimitError, 'planets'],
    ['10⁹ planets', { ...BASE, planets: 1e9 }, GearLimitError, 'planets'],
    ['a fractional planet count', { ...BASE, planets: 2.5 }, GearLimitError, 'planets'],
    ['a 5-tooth sun', { ...BASE, sunTeeth: 5 }, GearLimitError, 'sunTeeth'],
    ['5-tooth planets', { ...BASE, planetTeeth: 5 }, GearLimitError, 'planetTeeth'],
    ['10⁶ sun teeth', { ...BASE, sunTeeth: 1e6 }, GearLimitError, 'sunTeeth'],
    ['NaN planet teeth', { ...BASE, planetTeeth: Number.NaN }, GearLimitError, 'planetTeeth'],
    ['a ring past 500 teeth', { ...BASE, sunTeeth: 200, planetTeeth: 160, planets: 2 }, GearLimitError, 'planetTeeth'],
    ['missing planets', { sunTeeth: 12, planetTeeth: 18, moduleMm: 2, thicknessMm: 8 }, GearLimitError, 'planets'],
    ['missing thickness', { sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2 }, GearLimitError, 'thicknessMm'],
    ['Infinity module', { ...BASE, moduleMm: Number.POSITIVE_INFINITY }, GearLimitError, 'moduleMm'],
    ['a sideways hand', { ...BASE, helixAngleDeg: 10, handedness: 'up' }, GearLimitError, 'handedness'],
    ['a string carrier flag', { ...BASE, carrier: 'yes' }, GearLimitError, 'carrier'],
    ['a negative pin', { ...BASE, pinDiameterMm: -3 }, GearLimitError, 'pinDiameterMm'],
    ['a zero-thickness carrier', { ...BASE, carrierThicknessMm: 0 }, GearLimitError, 'carrierThicknessMm'],
    ['5 planets that collide', { ...BASE, planets: 5 }, GearPlanetaryError, 'planets'],
    ['unequal spacing', { ...BASE, planetTeeth: 17 }, GearPlanetaryError, 'planets'],
  ]

  it.each(cases)('%s', (_label, params, ErrorClass, param) => {
    const started = performance.now()
    const error = errorOf(() => planetary(params))
    expect(error).toBeInstanceOf(ErrorClass)
    expect(error.message).toMatch(/^gear\.planetary: /)
    if (param !== undefined) expect(error.param).toBe(param)
    expect(performance.now() - started).toBeLessThan(200)
  })

  it.each([
    ['teeth', 'unknown-param'],
    ['boreMm', 'unknown-param'],
    ['profileShift', 'unknown-param'],
    ['pitchPlane', 'unknown-param'],
    ['center', 'center'],
  ])('refuses %s by name (%s)', (key, code) => {
    const error = errorOf(() => planetary({ ...BASE, [key]: key === 'center' ? [0, 0, 0] : 1 }))
    expect(error).toBeInstanceOf(GearAliasError)
    expect(error.code).toBe(code)
    expect(error.message).toMatch(/^gear\.planetary: /)
  })

  it('refuses a sun bore that cuts its teeth, naming the sun and the param', () => {
    const error = errorOf(() => planetary({ ...BASE, sunBoreMm: 30 }))
    expect(error).toBeInstanceOf(GearBoreError)
    expect(error.message).toMatch(/^gear\.planetary: sun gear — /)
  })

  it('refuses a pin too large for the planets, and one too large for the carrier plate', () => {
    const planetPin = errorOf(() => planetary({ ...BASE, planetTeeth: 6, sunTeeth: 18, pinDiameterMm: 8 }))
    expect(planetPin.message).toMatch(/^gear\.planetary: /)
    expect(planetPin.param).toBe('pinDiameterMm')
    // 12/18/48 at module 1: a 14.05 mm pin's running bore (7.228 mm radius) stays half a module
    // inside the planets' 7.75 mm root, but its plate bore and a wall (22.514 mm from the axis)
    // pass the plate's rim — the 23 mm ring tips less half a module.
    const plate = errorOf(() => planetary({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 1, thicknessMm: 4, pinDiameterMm: 14.05 }))
    expect(plate.param).toBe('pinDiameterMm')
    expect(plate.message).toMatch(/carrier/)
  })

  it('refuses a carrier bore that reaches the pins', () => {
    const error = errorOf(() => planetary({ ...BASE, carrierBoreMm: 58 }))
    expect(error.param).toBe('carrierBoreMm')
  })

  it('refuses a sun hub on the carrier’s side, which would run into the plate', () => {
    const error = errorOf(() => planetary({ ...BASE, sunBoreMm: 5, sunHub: { diameterMm: 12, lengthMm: 6, side: 'bottom' } }))
    expect(error).toBeInstanceOf(GearShaftError)
    expect(error.param).toBe('sunHub.side')
    // On top, or with no carrier, it is fine.
    expect(() => planetary({ ...BASE, sunBoreMm: 5, sunHub: { diameterMm: 12, lengthMm: 6, side: 'top' } })).not.toThrow()
    expect(() => planetary({ ...BASE, carrier: false, sunBoreMm: 5, sunHub: { diameterMm: 12, lengthMm: 6, side: 'bottom' } })).not.toThrow()
  })
})

describe('watertight for export: the carrier and the pins close at every size (core-049 follow-up)', () => {
  // The carrier was a 3D `boolean.subtract` of cylinders from a cylinder: 25 of 917 swept sets
  // came out open after the export repair (default fold policy; 20 at Normal), always the
  // carrier, from 4 to 57 open edges. It is now cut in 2D and extruded once, as gear.spur's bore
  // is; the pins likewise are one 2D union extruded. These are the failing sets, then a sweep.

  /** @param {Geom3} solid */
  const openAfterRepair = (solid) => openEdgesOf(makeWatertight(solid)).openEdges

  /**
   * The coordinator's sweep shape: Library defaults with the teeth, module and planets
   * swapped, pins 1.5 m, sun bore 2 m, face 4 m.
   *
   * @param {number} S @param {number} P @param {number} N @param {number} m
   * @param {Record<string, unknown>} [extra]
   */
  const sweepParams = (S, P, N, m, extra = {}) => ({
    ...PLANETARY_DEFAULTS,
    sunTeeth: S,
    planetTeeth: P,
    planets: N,
    moduleMm: m,
    pinDiameterMm: 1.5 * m,
    sunBoreMm: 2 * m,
    thicknessMm: 4 * m,
    ...extra,
  })

  /**
   * Just the named parts' records and what they are built from — the carrier and pins depend
   * on no gear record, so the gears need not be folded to check them.
   *
   * @param {import('../registry.js').OpRecord[]} records
   * @param {string[]} names
   */
  function recordsFor(records, names) {
    const byId = new Map(records.map((r) => [r.id, r]))
    const wanted = new Set()
    const visit = (/** @type {string | undefined} */ id) => {
      if (id === undefined || wanted.has(id)) return
      wanted.add(id)
      const record = byId.get(id)
      visit(/** @type {string | undefined} */ (record?.target))
      for (const operand of /** @type {string[]} */ (record?.operands ?? [])) visit(operand)
    }
    for (const r of records) if (r.name !== undefined && names.includes(r.name)) visit(r.id)
    return records.filter((r) => wanted.has(r.id))
  }

  /**
   * @param {Record<string, unknown>} params
   * @param {import('../tessellation.js').TessellationPolicy | undefined} policy
   * @returns {{ carrier: number, pins: number }}
   */
  function openCarrierAndPins(params, policy) {
    const { group } = evaluate(recordsFor(planetary(params), ['carrier', 'pins']), policy ? { policy } : {})
    return { carrier: openAfterRepair(partOf(group, 'carrier')), pins: openAfterRepair(partOf(group, 'pins')) }
  }

  /** @type {[string, number, number, number, number, Record<string, unknown>][]} */
  const FAILED = [
    // Default (legacy) fold policy, open edges before the fix in the comment.
    ['legacy', 9, 25, 2, 2, {}], // 8
    ['legacy', 12, 18, 2, 1, { carrierBoreMm: 3 }], // 4
    ['legacy', 12, 18, 3, 1, { carrierBoreMm: 3 }], // 4
    ['legacy', 12, 18, 4, 1, { carrierBoreMm: 3 }], // 11
    ['legacy', 15, 25, 2, 2, {}], // 8
    ['legacy', 15, 25, 4, 2, { carrierBoreMm: 6 }], // 8
    ['legacy', 24, 9, 3, 0.5, {}], // 10
    ['legacy', 24, 9, 6, 0.5, { carrierBoreMm: 1.5 }], // 57
    ['legacy', 24, 9, 3, 1, {}], // 17
    ['legacy', 24, 9, 6, 1, {}], // 32
    ['legacy', 24, 9, 3, 2, { carrierBoreMm: 6 }], // 7
    ['legacy', 24, 9, 6, 2, {}], // 37
    ['legacy', 24, 9, 3, 4, {}], // 13
    ['legacy', 24, 9, 6, 4, { carrierBoreMm: 12 }], // 34
    // Normal.
    ['normal', 9, 36, 3, 2, {}], // 24
    ['normal', 12, 25, 2, 0.5, { carrierBoreMm: 1.5 }], // 30
    ['normal', 24, 9, 6, 0.5, {}], // 40
    ['normal', 24, 9, 3, 4, { carrierBoreMm: 12 }], // 24
    ['normal', 24, 9, 6, 4, {}], // 33
  ]

  it.each(FAILED)('%s: %i/%i with %i planets at module %d %o — carrier and pins closed', (resolution, S, P, N, m, extra) => {
    const policy = resolution === 'legacy' ? undefined : policyFor(resolution)
    expect(openCarrierAndPins(sweepParams(S, P, N, m, extra), policy)).toEqual({ carrier: 0, pins: 0 })
  })

  it('a sweep — sun 6…31, planets 9…25, module 0.5…2, 2…6 planets, with and without a centre bore, at Draft, Normal and Print', () => {
    let built = 0
    /** @type {string[]} */
    const open = []
    for (const resolution of /** @type {const} */ (['draft', 'normal', 'print'])) {
      const policy = policyFor(resolution)
      for (const S of [6, 12, 24, 31]) {
        for (const P of [9, 18, 25]) {
          for (const m of [0.5, 1, 2]) {
            for (let N = 2; N <= 6; N++) {
              for (const extra of [{}, { carrierBoreMm: 3 * m }]) {
                const params = sweepParams(S, P, N, m, extra)
                try {
                  planetary(params)
                } catch {
                  continue // not a set that builds
                }
                built++
                const got = openCarrierAndPins(params, policy)
                if (got.carrier !== 0 || got.pins !== 0) open.push(`${resolution} ${S}/${P}x${N} m${m} ${JSON.stringify(extra)}: ${JSON.stringify(got)}`)
              }
            }
          }
        }
      }
    }
    expect(built).toBeGreaterThan(150)
    expect(open).toEqual([])
  })

  it('a pin the recipe accepts always folds: the plate check allows for its coarsest polygon', () => {
    // 100/40/180 at module 1, two planets: an 88.5 mm plate. At the legacy policy's 32 segments
    // its flats sit 0.43 mm inside that circle, more than the 0.4 mm wall, so a 36 mm pin passed
    // the recipe and was then refused by profile.extrudeShaft. Now the recipe refuses it by name.
    const big = { sunTeeth: 100, planetTeeth: 40, planets: 2, moduleMm: 1, thicknessMm: 4 }
    const error = errorOf(() => planetary({ ...big, pinDiameterMm: 36 }))
    expect(error.param).toBe('pinDiameterMm')
    expect(error.message).toMatch(/carrier plate/)
    for (const policy of [undefined, policyFor('draft'), policyFor('print')]) {
      const group = asGroup(evaluateOp('gear.planetary', { ...big, pinDiameterMm: 35 }, policy ? { policy } : {}))
      expect(openAfterRepair(partOf(group, 'carrier'))).toBe(0)
    }
  })

  it('folded whole, the worst set before the fix (24/9 with 6 planets) closes every part', () => {
    const group = asGroup(evaluateOp('gear.planetary', sweepParams(24, 9, 6, 1, { carrierBoreMm: 3 })))
    for (const name of group.names) expect(openAfterRepair(partOf(group, name)), name).toBe(0)
  })
})

describe('fold time: the heaviest gear recipe, measured', () => {
  // Measured 2026-11-27 (Node, one test file, no other load), the Library defaults (12/18/48,
  // 3 planets, module 2, 8 mm, sun bore 5, pins 3 mm), every part realised:
  //   Normal (the default preview resolution): 26 ms cold, 13 ms warm, 8 418 polygons;
  //   Print (export):                          30 ms cold, 22 ms warm, 15 110 polygons;
  //   a 20° helical set: 11 ms at Normal, 20 ms at Print.
  // The gears are extrusions of analytic outlines and the carrier only cylinder booleans, so the
  // set is cheap to fold; what is expensive is intersecting it (the proof above). The ceilings
  // are ~60× the cold numbers so parallel test load cannot flake them; past them is a regression.
  const PREVIEW_CEILING_MS = 1_500
  const EXPORT_CEILING_MS = 3_000

  /** @param {'normal' | 'print'} id */
  function foldMs(id) {
    const started = performance.now()
    const group = asGroup(evaluateOp('gear.planetary', { ...PLANETARY_DEFAULTS }, { policy: policyFor(id) }))
    for (const name of group.names) partOf(group, name)
    return performance.now() - started
  }

  it('folds at preview (Normal) and export (Print) resolution under the stated ceilings', () => {
    const previewMs = foldMs('normal')
    const exportMs = foldMs('print')
    console.info(`gear.planetary fold: normal ${previewMs.toFixed(0)} ms, print ${exportMs.toFixed(0)} ms`)
    expect(previewMs).toBeLessThan(PREVIEW_CEILING_MS)
    expect(exportMs).toBeLessThan(EXPORT_CEILING_MS)
  })
})
