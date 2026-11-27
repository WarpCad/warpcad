// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { GearMeshError } from './internal.js'
import { GearLimitError } from './limits.js'
import { centerDistanceMm, meshPlacement } from './mesh.js'
import {
  GearPlanetaryError,
  PLANETARY_LIMITS,
  PLANET_TIP_GAP_MODULES,
  checkPlanetary,
  nearestValidPlanetary,
  planetaryDimensions,
  planetaryLayout,
  planetaryRatios,
  ringTeethFor,
  validPlanetCounts,
} from './planetary.js'
import planetarySource from './planetary.js?raw'

/**
 * @param {() => unknown} fn
 * @returns {Error & { code?: string, param?: string, suggestion?: any, validPlanetCounts?: number[] }}
 */
function errorOf(fn) {
  try {
    fn()
  } catch (error) {
    return /** @type {Error} */ (error)
  }
  throw new Error('expected an error, nothing was thrown')
}

/** `x` reduced to within half a period of 0. */
const nearest = (/** @type {number} */ x, /** @type {number} */ period) => x - period * Math.round(x / period)

const MIN_TEETH = PLANETARY_LIMITS.sunTeeth.min
const MIN_PLANETS = PLANETARY_LIMITS.planets.min
const MAX_PLANETS = PLANETARY_LIMITS.planets.max

/**
 * The brute-force answer, built from geometry rather than from `(S + R) / N`: N planets at
 * `k·360/N` mesh a sun at phase 0 and one ring when every planet sees the same sum of the
 * sun's and the ring's tooth positions (the module doc's derivation, applied planet by
 * planet), and they fit when no two planets' tip circles — any pair, not only neighbours —
 * come within the gap.
 *
 * @param {number} S
 * @param {number} P
 * @returns {number[]}
 */
function bruteForcePlanetCounts(S, P) {
  const R = S + 2 * P
  /** @type {number[]} */
  const out = []
  for (let N = MIN_PLANETS; N <= MAX_PLANETS; N++) {
    // Fractions of a tooth: the sun's at bearing θ, the ring's at bearing θ (ring phase 0).
    const toothSum = (/** @type {number} */ k) => {
      const turns = k / N
      return turns * S + turns * R
    }
    let meshes = true
    for (let k = 1; k < N; k++) {
      if (Math.abs(nearest(toothSum(k) - toothSum(0), 1)) > 1e-9) meshes = false
    }
    const a = (S + P) / 2 // carrier radius, modules
    const tipDiameter = P + 2
    let fits = true
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const d = Math.hypot(
          a * Math.cos((2 * Math.PI * i) / N) - a * Math.cos((2 * Math.PI * j) / N),
          a * Math.sin((2 * Math.PI * i) / N) - a * Math.sin((2 * Math.PI * j) / N)
        )
        if (d - tipDiameter < PLANET_TIP_GAP_MODULES - 1e-9) fits = false
      }
    }
    if (meshes && fits) out.push(N)
  }
  return out
}

describe('the two constraints: R = S + 2P, and (S + R) / N a whole number', () => {
  it('the ring has S + 2P teeth', () => {
    expect(ringTeethFor(12, 18)).toBe(48)
    for (const [S, P] of [
      [6, 6],
      [13, 17],
      [30, 9],
      [60, 60],
    ]) {
      expect(ringTeethFor(S, P)).toBe(S + 2 * P)
    }
  })

  it('12/18/48 takes 2, 3 or 4 planets — (12 + 48) / N is 20 for 3 and 15 for 4; a fifth planet does not fit', () => {
    expect(validPlanetCounts(12, 18)).toEqual([2, 3, 4])
    expect((12 + ringTeethFor(12, 18)) / 3).toBe(20)
    expect((12 + ringTeethFor(12, 18)) / 4).toBe(15)
  })

  it('validPlanetCounts agrees with the geometric brute force for every S, P from 6 to 60', () => {
    for (let S = MIN_TEETH; S <= 60; S++) {
      for (let P = MIN_TEETH; P <= 60; P++) {
        expect(validPlanetCounts(S, P), `S=${S} P=${P}`).toEqual(bruteForcePlanetCounts(S, P))
      }
    }
  })

  it('refuses tooth counts below 6 and a ring past the 500-tooth cap, by name', () => {
    expect(errorOf(() => validPlanetCounts(5, 18))).toBeInstanceOf(GearLimitError)
    expect(errorOf(() => validPlanetCounts(5, 18)).param).toBe('sunTeeth')
    expect(errorOf(() => validPlanetCounts(12, 5)).param).toBe('planetTeeth')
    expect(errorOf(() => validPlanetCounts(12.5, 18)).param).toBe('sunTeeth')
    const big = errorOf(() => ringTeethFor(200, 160))
    expect(big).toBeInstanceOf(GearLimitError)
    expect(big.message).toMatch(/520/)
  })
})

describe('ratios: which member is held is the design question', () => {
  it('12/48: ring fixed 5 : 1, carrier fixed −4 : 1, sun fixed 1.25 : 1', () => {
    const r = planetaryRatios(12, 48)
    expect(r.ringFixed).toBeCloseTo(5, 12)
    expect(r.carrierFixed).toBeCloseTo(-4, 12)
    expect(r.sunFixed).toBeCloseTo(1.25, 12)
  })

  it('each ratio satisfies Willis’ equation (ω_s − ω_c) / (ω_r − ω_c) = −R / S', () => {
    for (const [S, R] of [
      [12, 48],
      [13, 47],
      [24, 60],
    ]) {
      const r = planetaryRatios(S, R)
      const willis = (/** @type {number} */ ws, /** @type {number} */ wr, /** @type {number} */ wc) => (ws - wc) * S + (wr - wc) * R
      // Ring held: sun turns ringFixed per carrier turn.
      expect(willis(r.ringFixed, 0, 1)).toBeCloseTo(0, 9)
      // Carrier held: sun turns carrierFixed per ring turn.
      expect(willis(r.carrierFixed, 1, 0)).toBeCloseTo(0, 9)
      // Sun held: ring turns sunFixed per carrier turn.
      expect(willis(0, r.sunFixed, 1)).toBeCloseTo(0, 9)
    }
  })
})

describe('the nearest valid set, when the request is not one', () => {
  it('12/17/3 cannot be equally spaced ((12 + 46) / 3 is not whole); the nearest set is 12/18/48 with 3 planets', () => {
    const error = errorOf(() => checkPlanetary(12, 17, 3))
    expect(error).toBeInstanceOf(GearPlanetaryError)
    expect(error.code).toBe('unequal-spacing')
    expect(error.param).toBe('planets')
    expect(error.suggestion).toEqual({ sunTeeth: 12, planetTeeth: 18, ringTeeth: 48, planets: 3 })
    expect(error.message).toMatch(/^gear\.planetary: /)
    expect(error.message).toMatch(/12-tooth sun, 18-tooth planets, 48-tooth ring/)
    expect(error.validPlanetCounts).toEqual(validPlanetCounts(12, 17))
  })

  it('12/18 with 5 planets: they are equally spaced but collide, named and with a suggestion', () => {
    const error = errorOf(() => checkPlanetary(12, 18, 5))
    expect(error).toBeInstanceOf(GearPlanetaryError)
    expect(error.code).toBe('planets-collide')
    expect(error.message).toMatch(/2, 3 or 4 planets/)
    const s = error.suggestion
    expect(validPlanetCounts(s.sunTeeth, s.planetTeeth)).toContain(5)
  })

  it('every suggestion is actually valid, keeps the planet count, and nothing valid is closer', () => {
    // A sample (every other S and P to 30, two to six planets): the search below is O(d²) each.
    for (let S = MIN_TEETH; S <= 30; S += 2) {
      for (let P = MIN_TEETH + 1; P <= 30; P += 2) {
        const valid = validPlanetCounts(S, P)
        for (let N = MIN_PLANETS; N <= 6; N++) {
          if (valid.includes(N)) {
            expect(nearestValidPlanetary(S, P, N)).toEqual({ sunTeeth: S, planetTeeth: P, ringTeeth: S + 2 * P, planets: N })
            continue
          }
          const s = nearestValidPlanetary(S, P, N)
          expect(s, `S=${S} P=${P} N=${N}`).not.toBeNull()
          if (s === null) continue
          expect(s.planets).toBe(N)
          expect(s.ringTeeth).toBe(s.sunTeeth + 2 * s.planetTeeth)
          expect(validPlanetCounts(s.sunTeeth, s.planetTeeth)).toContain(N)
          const distance = Math.abs(s.sunTeeth - S) + Math.abs(s.planetTeeth - P)
          // Nothing strictly closer is valid.
          for (let dS = -distance + 1; dS < distance; dS++) {
            for (let dP = -(distance - 1 - Math.abs(dS)); dP <= distance - 1 - Math.abs(dS); dP++) {
              const S2 = S + dS
              const P2 = P + dP
              if (S2 < MIN_TEETH || P2 < MIN_TEETH) continue
              expect(validPlanetCounts(S2, P2), `closer ${S2}/${P2} for ${S}/${P}/${N}`).not.toContain(N)
            }
          }
        }
      }
    }
  })

  it('checkPlanetary passes a valid set and returns its ring', () => {
    expect(checkPlanetary(12, 18, 3)).toEqual({ ringTeeth: 48 })
    expect(checkPlanetary(12, 18, 4)).toEqual({ ringTeeth: 48 })
  })

  it.each([
    ['one planet', 'planets', 12, 18, 1],
    ['a fractional planet count', 'planets', 12, 18, 2.5],
    ['13 planets', 'planets', 60, 6, 13],
    ['a 5-tooth sun', 'sunTeeth', 5, 18, 3],
    ['5-tooth planets', 'planetTeeth', 12, 5, 3],
    ['NaN sun teeth', 'sunTeeth', Number.NaN, 18, 3],
  ])('degenerate: %s is a GearLimitError naming %s', (_label, param, S, P, N) => {
    const error = errorOf(() => checkPlanetary(S, P, N))
    expect(error).toBeInstanceOf(GearLimitError)
    expect(error.param).toBe(param)
  })
})

describe('placement: one phase per planet meshes the sun and the ring at once', () => {
  /**
   * @param {Record<string, unknown>} params
   */
  function meshGears(params) {
    const layout = planetaryLayout(/** @type {any} */ (params))
    const shared = {
      moduleMm: params.moduleMm,
      pressureAngleDeg: params.pressureAngleDeg,
      helixAngleDeg: params.helixAngleDeg,
      herringbone: params.herringbone,
      backlashMm: params.backlashMm,
      thicknessMm: params.thicknessMm,
    }
    const sun = { ...shared, teeth: params.sunTeeth, handedness: layout.hands.sun, frame: { centerMm: [0, 0, 0], phaseDeg: layout.sunPhaseDeg } }
    const ring = {
      ...shared,
      kind: 'internal',
      teeth: layout.ringTeeth,
      handedness: layout.hands.ring,
      frame: { centerMm: [0, 0, 0], phaseDeg: layout.ringPhaseDeg },
    }
    const planets = layout.planets.map((p) => ({
      ...shared,
      teeth: params.planetTeeth,
      handedness: layout.hands.planet,
      frame: { centerMm: p.centerMm, phaseDeg: p.phaseDeg },
    }))
    return { layout, sun, ring, planets }
  }

  it.each([
    ['12/18/48, 3 planets', { sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2 }],
    ['12/18/48, 4 planets', { sunTeeth: 12, planetTeeth: 18, planets: 4, moduleMm: 2 }],
    ['13/17/47 (odd planets), 4 planets', { sunTeeth: 13, planetTeeth: 17, planets: 4, moduleMm: 1.5 }],
    ['24/12/48, 6 planets', { sunTeeth: 24, planetTeeth: 12, planets: 6, moduleMm: 1 }],
    ['helical 12/18/48 at 20°, 3 planets', { sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2, helixAngleDeg: 20, thicknessMm: 8 }],
    ['herringbone 12/18/48 at 25°, 3 planets', { sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2, helixAngleDeg: 25, herringbone: true, thicknessMm: 8 }],
  ])('%s: mesh.js finds nothing to move or turn for any planet, against the sun or the ring', (_label, params) => {
    const { layout, sun, ring, planets } = meshGears(params)
    const N = /** @type {number} */ (params.planets)
    expect(layout.planets).toHaveLength(N)
    for (const [k, planet] of planets.entries()) {
      const angle = (k * 360) / N
      expect(layout.planets[k].angleDeg).toBeCloseTo(angle, 12)
      expect(Math.hypot(...layout.planets[k].centerMm)).toBeCloseTo(layout.carrierRadiusMm, 9)
      const fromSun = meshPlacement(/** @type {any} */ (sun), /** @type {any} */ (planet))
      expect(fromSun.rotateDeg, `planet ${k + 1} against the sun`).toBeCloseTo(0, 9)
      for (const i of [0, 1, 2]) expect(fromSun.translateMm[i]).toBeCloseTo(0, 9)
      // The planet as gear 1, the ring as gear 2: the ring is already where and how it must be.
      const toRing = meshPlacement(/** @type {any} */ (planet), /** @type {any} */ (ring))
      expect(toRing.rotateDeg, `planet ${k + 1} against the ring`).toBeCloseTo(0, 9)
      for (const i of [0, 1, 2]) expect(toRing.translateMm[i]).toBeCloseTo(0, 9)
    }
  })

  it('the carrier radius is (S + P)·m / 2, mesh.js’s centre distance both ways', () => {
    const { carrierRadiusMm } = planetaryLayout({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2 })
    expect(carrierRadiusMm).toBeCloseTo(30, 12)
    expect(centerDistanceMm({ teeth: 12, moduleMm: 2 }, { teeth: 18, moduleMm: 2 })).toBeCloseTo(carrierRadiusMm, 12)
    expect(centerDistanceMm({ kind: 'internal', teeth: 48, moduleMm: 2 }, { teeth: 18, moduleMm: 2 })).toBeCloseTo(carrierRadiusMm, 12)
  })

  it('closed form, spur: with the sun at 0 the ring sits at 0 (P even) or half a ring tooth (P odd)', () => {
    for (const [S, P, N] of [
      [12, 18, 3],
      [13, 17, 4],
      [9, 21, 3],
      [20, 10, 4],
    ]) {
      const { ringTeeth: R, ringPhaseDeg } = planetaryLayout({ sunTeeth: S, planetTeeth: P, planets: N, moduleMm: 1 })
      const expected = P % 2 === 0 ? 0 : 180 / R
      expect(Math.abs(nearest(ringPhaseDeg - expected, 360 / R)), `${S}/${P}/${N}`).toBeCloseTo(0, 9)
    }
  })

  it('negative control: planets at k·360/N against a set that breaks equal spacing — one ring phase cannot mesh them all', () => {
    // 12/17/46 with 3 planets: (12 + 46) / 3 is not whole. Phase each planet against the sun
    // and the ring against planet 1, as the layout would, and read the misfit from mesh.js.
    const S = 12
    const P = 17
    const R = 46
    const N = 3
    const m = 2
    const a = centerDistanceMm({ teeth: S, moduleMm: m }, { teeth: P, moduleMm: m })
    const sun = { teeth: S, moduleMm: m, frame: { centerMm: [0, 0, 0], phaseDeg: 0 } }
    const planets = [...Array(N).keys()].map((k) => {
      const t = (2 * Math.PI * k) / N
      const at = /** @type {[number, number, number]} */ ([a * Math.cos(t), a * Math.sin(t), 0])
      const phaseDeg = meshPlacement(/** @type {any} */ (sun), { teeth: P, moduleMm: m, frame: { centerMm: at, phaseDeg: 0 } }).phaseDeg
      return { teeth: P, moduleMm: m, frame: { centerMm: at, phaseDeg } }
    })
    const ringPhaseDeg = meshPlacement(/** @type {any} */ (planets[0]), { kind: 'internal', teeth: R, moduleMm: m, frame: { centerMm: [0, 0, 0], phaseDeg: 0 } }).phaseDeg
    const ring = { kind: 'internal', teeth: R, moduleMm: m, frame: { centerMm: [0, 0, 0], phaseDeg: ringPhaseDeg } }
    const misfitsTeeth = planets.map((planet) => Math.abs(meshPlacement(/** @type {any} */ (planet), /** @type {any} */ (ring)).rotateDeg) / (360 / R))
    expect(misfitsTeeth[0]).toBeCloseTo(0, 9)
    // (S + R)·k / N off a whole tooth: a third of a ring tooth for planets 2 and 3.
    expect(misfitsTeeth[1]).toBeCloseTo(1 / 3, 9)
    expect(misfitsTeeth[2]).toBeCloseTo(1 / 3, 9)
    // And the layout refuses the set rather than building it.
    expect(errorOf(() => planetaryLayout({ sunTeeth: S, planetTeeth: P, planets: N, moduleMm: m }))).toBeInstanceOf(GearPlanetaryError)
  })

  it('helical hands: an external mesh takes opposite hands, an internal one the same — sun H, planets and ring the other', () => {
    expect(planetaryLayout({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2, helixAngleDeg: 20, thicknessMm: 8 }).hands).toEqual({
      sun: 'right',
      planet: 'left',
      ring: 'left',
    })
    expect(
      planetaryLayout({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2, helixAngleDeg: 20, handedness: 'left', thicknessMm: 8 }).hands
    ).toEqual({ sun: 'left', planet: 'right', ring: 'right' })
  })

  it('refuses a set whose ring would strike its planets’ tips, with mesh.js’s code', () => {
    // 6/6/18 at 5°: on a lone ring and pinion this is only a warning; in a set it is refused.
    const error = errorOf(() => planetaryLayout({ sunTeeth: 6, planetTeeth: 6, planets: 3, moduleMm: 1, pressureAngleDeg: 5 }))
    expect(error).toBeInstanceOf(GearMeshError)
    expect(error.code).toBe('tip-interference')
    expect(error.message).toMatch(/^gear\.planetary: planets and ring — /)
  })
})

describe('planetaryDimensions: what the Inspector reads out', () => {
  it('12/18 with 3 planets, module 2: ring 48, carrier radius 30 mm, the three ratios and the planet counts that work', () => {
    const d = planetaryDimensions({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2 })
    expect(d.ringTeeth).toBe(48)
    expect(d.carrierRadiusMm).toBeCloseTo(30, 12)
    expect(d.ratios.ringFixed).toBeCloseTo(5, 12)
    expect(d.ratios.carrierFixed).toBeCloseTo(-4, 12)
    expect(d.ratios.sunFixed).toBeCloseTo(1.25, 12)
    expect(d.validPlanetCounts).toEqual([2, 3, 4])
  })

  it('a helical set’s carrier radius is on the transverse pitch circles', () => {
    const d = planetaryDimensions({ sunTeeth: 12, planetTeeth: 18, planets: 3, moduleMm: 2, helixAngleDeg: 20 })
    expect(d.carrierRadiusMm).toBeCloseTo(30 / Math.cos((20 * Math.PI) / 180), 9)
  })
})

describe('framework-free', () => {
  it('imports no Vue, no DOM and no @jscad/modeling', () => {
    expect(planetarySource).not.toMatch(/from\s+['"](vue|pinia|three|@jscad\/modeling)/)
  })
})
