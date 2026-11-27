// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Planetary gear sets — the tooth-count constraints, the nearest set that works, the drive
 * ratios and where every planet sits and how it is turned (TODO/core-049).
 *
 * A planetary set is a sun (`S` teeth), `N` planets (`P` teeth each) on a carrier, and a ring
 * (`R` teeth) round them, all one module and pressure angle, none profile-shifted. Everything
 * here is computed **from params** and through `./mesh.js`, so the `gear.planetary` recipe and
 * the Inspector's readouts cannot disagree with how any other pair meshes.
 *
 * ## The two constraints
 *
 * - **Geometry: `R = S + 2P`.** The sun–planet centre distance is `(S + P)·m / 2` and the
 *   ring–planet one `(R − P)·m / 2`; they are the same carrier radius only when `R = S + 2P`.
 *   So the ring is never a param: {@link ringTeethFor} derives it, and a ring past the 500-tooth
 *   gear cap is refused by name.
 * - **Equal spacing: `(S + R) / N` is a whole number.** Derived under *Placement*. A set that
 *   breaks it is refused with the nearest set that keeps it ({@link nearestValidPlanetary}),
 *   never built mis-meshed.
 *
 * Planets must also **not touch each other**: neighbours' centres are `(S + P)·m·sin(π/N)` apart
 * and their tips `(P + 2)·m` across, so `(S + P)·sin(π/N) − (P + 2) ≥` {@link PLANET_TIP_GAP_MODULES}.
 * That is read on spur (straight-tooth) circles; a helical set's pitch circles are `1 / cos β`
 * larger while its addendum is still one normal module, so the spur rule is conservative for it.
 * {@link validPlanetCounts} applies both rules; 2 planets always pass them.
 *
 * ## Placement, and why one phase meshes both the sun and the ring
 *
 * The sun sits at the origin at phase 0, the ring at the origin at {@link PlanetaryLayout}'s
 * `ringPhaseDeg`, and planet `k` (from 0) at bearing `θ_k = k·360°/N` on the carrier radius.
 * `./mesh.js`'s half-tooth rules, with `u = (ψ − φ)·z / 360` a gear's position in its own tooth
 * pitch seen from the pitch point at bearing ψ:
 *
 * - sun–planet (external, pitch point at bearing θ from the sun, θ + 180° from the planet):
 *   `u_sun + u_planet,outer ≡ ½`;
 * - planet–ring (internal, pitch point at bearing θ from both): `u_ring − u_planet,inner ≡ ½`;
 * - and on the planet itself `u_planet,outer = u_planet,inner + P/2` (half a turn apart).
 *
 * Eliminating the planet: `u_sun + u_ring ≡ 1 − P/2 ≡ P/2 (mod 1)`. With the sun at 0 and the ring
 * at φ_r, that is `θ_k·(S + R)/360 − φ_r·R/360 ≡ P/2`, and `θ_k·(S + R)/360 = k·(S + R)/N`. So one
 * ring phase meshes **every** planet exactly when `k·(S + R)/N` is a whole number for every k —
 * the equal-spacing constraint. Each planet's own phase is `mesh.js`'s `meshPlacement` against the
 * sun; the ring's is `meshPlacement` against planet 1; and {@link planetaryLayout} then asks
 * `meshPlacement` whether the ring meshes every other planet as it stands, and throws if not
 * (it cannot, once {@link checkPlanetary} passed). On straight teeth the ring's phase is 0 for an
 * even `P` and half a ring tooth for an odd one; a helical set's twists are inside `mesh.js`.
 *
 * ## Helical hands
 *
 * An external mesh on parallel shafts needs **opposite** hands, an internal one the **same** hand
 * (`./internal.js`, `./mesh.js`). So the sun is `handedness` (H, right by default), the planets
 * are the other hand, and the ring is the planets' hand — also not H. A herringbone set is a
 * herringbone throughout; it cannot be assembled by sliding the planets in along their axes, so
 * it is for printing in place.
 *
 * ## Ratios
 *
 * Which member is held is the whole design question, so all three are read out
 * ({@link planetaryRatios}), each from Willis' equation `(ω_s − ω_c)·S = −(ω_r − ω_c)·R`:
 * ring held (sun in, carrier out) `1 + R/S`; carrier held (sun in, ring out) `−R/S`, reversing;
 * sun held (ring in, carrier out) `1 + S/R`.
 *
 * ## The carrier and pins
 *
 * A plate of {@link PlanetaryCarrier}'s radius — the ring's tooth tips less half a module, so it
 * also fits inside the ring — {@link CARRIER_GAP_MM} below the gears, with a pin bore at each
 * planet (a close fit, `src/core/kernel/tables/fit-clearances.js`) and an optional centre bore.
 * The pin bores keep a wall inside the plate's flats at its coarsest sampling, not only inside
 * its circle: the recipe builds the plate with `profile.extrudeShaft`, which checks the polygon.
 * The pins run from the plate's underside to the gears' top face; each planet is bored for its pin
 * with a loose (running) fit, and must keep half a module of web inside its root circle.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no three.js, no `@jscad/modeling`.
 *
 * @module core/gear/planetary
 */

import { FIT_CLEARANCE_MM } from '../kernel/tables/fit-clearances.js'
import { LEGACY_SEGMENTS } from '../kernel/tessellation.js'
import { GearParameterError, gearDimensions } from './dimensions.js'
import { GearShaftError, MIN_WALL_MM } from './hub.js'
import { GearMeshError, ringGearDimensions } from './internal.js'
import { GEAR_LIMITS, GearLimitError, RING_LIMITS, checkGearLimits } from './limits.js'
import { centerDistanceMm, compatibility, meshPlacement } from './mesh.js'

/** @typedef {import('./limits.js').GearLimit} GearLimit */
/** @typedef {import('./mesh.js').MeshGear} MeshGear */
/** @typedef {'right' | 'left'} Handedness */
/** @typedef {[number, number, number]} Vec3Mm */

const OP = 'gear.planetary'
const DEG_TO_RAD = Math.PI / 180
/** Below this, two phases (degrees) are the same. */
const PHASE_EPS_DEG = 1e-6

/**
 * The fewest teeth a sun or planet may have. Below 6, a 20° gear is so undercut that its teeth
 * barely reach the pitch circle, and a planetary set of them is not worth building.
 */
const MIN_PLANETARY_TEETH = 6

/**
 * The planetary set's caps, checked before any arithmetic: teeth 6…500 (the ring's own 500 cap
 * is {@link ringTeethFor}'s), 2…12 planets (one planet is a ring and pinion with an idler, not a
 * balanced set; past 12 the work grows with no set anyone prints), the gear's module, angles and
 * thickness, the ring's rim, and carrier sizes of more than 0 mm (a centre bore may be 0).
 *
 * @type {Readonly<Record<'sunTeeth' | 'planetTeeth' | 'planets' | 'moduleMm' | 'pressureAngleDeg' | 'helixAngleDeg' | 'thicknessMm' | 'rimThicknessMm' | 'pinDiameterMm' | 'carrierThicknessMm' | 'carrierBoreMm', Readonly<GearLimit>>>}
 */
export const PLANETARY_LIMITS = Object.freeze({
  sunTeeth: Object.freeze({ min: MIN_PLANETARY_TEETH, max: GEAR_LIMITS.teeth.max, integer: true }),
  planetTeeth: Object.freeze({ min: MIN_PLANETARY_TEETH, max: GEAR_LIMITS.teeth.max, integer: true }),
  planets: Object.freeze({ min: 2, max: 12, integer: true }),
  moduleMm: GEAR_LIMITS.moduleMm,
  pressureAngleDeg: GEAR_LIMITS.pressureAngleDeg,
  helixAngleDeg: GEAR_LIMITS.helixAngleDeg,
  thicknessMm: GEAR_LIMITS.thicknessMm,
  rimThicknessMm: RING_LIMITS.rimThicknessMm,
  pinDiameterMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
  carrierThicknessMm: Object.freeze({ min: 0, max: 1000, minExclusive: true }),
  carrierBoreMm: Object.freeze({ min: 0, max: 1000 }),
})

/** The least gap between two neighbouring planets' tip circles, in modules. */
export const PLANET_TIP_GAP_MODULES = 0.5

/** The axial gap between the gears' bottom face and the carrier plate, mm. */
export const CARRIER_GAP_MM = 0.5

/** A pin's default diameter, in modules, when the record gives none. */
export const DEFAULT_PIN_MODULES = 1.5

/**
 * What the Library row places (TODO/core-049): a 12-tooth sun, 18-tooth planets, three of them,
 * module 2 — a 48-tooth ring and 5 : 1 with the ring held — an 8 mm face, a 5 mm sun bore and
 * 3 mm pins.
 */
export const PLANETARY_DEFAULTS = Object.freeze({
  sunTeeth: 12,
  planetTeeth: 18,
  planets: 3,
  moduleMm: 2,
  pressureAngleDeg: 20,
  thicknessMm: 8,
  sunBoreMm: 5,
  pinDiameterMm: 3,
})

/**
 * @typedef {'unequal-spacing' | 'planets-collide'} PlanetaryErrorCode
 */

/**
 * @typedef {object} PlanetarySuggestion
 * @property {number} sunTeeth
 * @property {number} planetTeeth
 * @property {number} ringTeeth
 * @property {number} planets
 */

/**
 * A set whose planets cannot be spaced equally or would touch, with the nearest set that works
 * and the planet counts these teeth do take. `param` is `'planets'`; the message is safe to show.
 */
export class GearPlanetaryError extends GearParameterError {
  /**
   * @param {string} message
   * @param {PlanetaryErrorCode} code
   * @param {{ suggestion: PlanetarySuggestion | null, validPlanetCounts: number[] }} detail
   */
  constructor(message, code, { suggestion, validPlanetCounts }) {
    super(message)
    this.name = 'GearPlanetaryError'
    /** @type {PlanetaryErrorCode} */
    this.code = code
    /** @type {string} */
    this.param = 'planets'
    /** @type {PlanetarySuggestion | null} */
    this.suggestion = suggestion
    /** @type {number[]} */
    this.validPlanetCounts = validPlanetCounts
  }
}

/**
 * @param {unknown} sunTeeth
 * @param {unknown} planetTeeth
 * @returns {{ S: number, P: number }}
 */
function checkedTeeth(sunTeeth, planetTeeth) {
  checkGearLimits(
    { sunTeeth, planetTeeth },
    { op: OP, required: ['sunTeeth', 'planetTeeth'], limits: { sunTeeth: PLANETARY_LIMITS.sunTeeth, planetTeeth: PLANETARY_LIMITS.planetTeeth } }
  )
  return { S: /** @type {number} */ (sunTeeth), P: /** @type {number} */ (planetTeeth) }
}

/**
 * The ring's tooth count, `S + 2P`.
 *
 * @param {number} sunTeeth Whole, 6…500.
 * @param {number} planetTeeth Whole, 6…500.
 * @returns {number}
 * @throws {GearLimitError} for a tooth count out of range, or a ring past the 500-tooth cap
 *   (`param` `'planetTeeth'`).
 */
export function ringTeethFor(sunTeeth, planetTeeth) {
  const { S, P } = checkedTeeth(sunTeeth, planetTeeth)
  const R = S + 2 * P
  if (R > GEAR_LIMITS.teeth.max) {
    throw new GearLimitError(
      `${OP}: a ${S}-tooth sun and ${P}-tooth planets need a ${R}-tooth ring, more than the ${GEAR_LIMITS.teeth.max} a gear may have — use fewer teeth`,
      'planetTeeth'
    )
  }
  return R
}

/**
 * Whether `N` planets space equally and clear each other — no checks on the inputs.
 *
 * @param {number} S
 * @param {number} P
 * @param {number} N
 */
function spacesEqually(S, P, N) {
  return (2 * S + 2 * P) % N === 0
}

/**
 * @param {number} S
 * @param {number} P
 * @param {number} N
 */
function planetsClear(S, P, N) {
  return (S + P) * Math.sin(Math.PI / N) - (P + 2) >= PLANET_TIP_GAP_MODULES - 1e-9
}

/**
 * @param {number} S
 * @param {number} P
 * @param {number} N
 */
function isValidSet(S, P, N) {
  return S + 2 * P <= GEAR_LIMITS.teeth.max && spacesEqually(S, P, N) && planetsClear(S, P, N)
}

/**
 * The planet counts, from {@link PLANETARY_LIMITS}' 2 to 12, that space equally round this sun
 * in its ring and keep {@link PLANET_TIP_GAP_MODULES} between neighbours' tips.
 *
 * @param {number} sunTeeth
 * @param {number} planetTeeth
 * @returns {number[]} Ascending; always includes 2.
 * @throws {GearLimitError} as {@link ringTeethFor}.
 */
export function validPlanetCounts(sunTeeth, planetTeeth) {
  ringTeethFor(sunTeeth, planetTeeth)
  const S = /** @type {number} */ (sunTeeth)
  const P = /** @type {number} */ (planetTeeth)
  /** @type {number[]} */
  const out = []
  for (let N = PLANETARY_LIMITS.planets.min; N <= PLANETARY_LIMITS.planets.max; N++) {
    if (spacesEqually(S, P, N) && planetsClear(S, P, N)) out.push(N)
  }
  return out
}

/**
 * @param {unknown} planets
 * @returns {number}
 */
function checkedPlanets(planets) {
  checkGearLimits({ planets }, { op: OP, required: ['planets'], limits: { planets: PLANETARY_LIMITS.planets } })
  return /** @type {number} */ (planets)
}

/**
 * The set nearest to the one asked for that keeps its planet count and works: fewest teeth
 * changed in all (`|ΔS| + |ΔP|`), then the ring-held ratio closest to the one asked for, then
 * the smaller sun, then the smaller planets. The request itself when it already works.
 *
 * @param {number} sunTeeth
 * @param {number} planetTeeth
 * @param {number} planets
 * @returns {PlanetarySuggestion | null} `null` only if no set within the caps takes `planets`.
 * @throws {GearLimitError} for a tooth or planet count out of range.
 */
export function nearestValidPlanetary(sunTeeth, planetTeeth, planets) {
  const { S, P } = checkedTeeth(sunTeeth, planetTeeth)
  const N = checkedPlanets(planets)
  const make = (/** @type {number} */ s, /** @type {number} */ p) => ({ sunTeeth: s, planetTeeth: p, ringTeeth: s + 2 * p, planets: N })
  if (isValidSet(S, P, N)) return make(S, P)
  const wantedRatio = 1 + (S + 2 * P) / S
  const lo = PLANETARY_LIMITS.sunTeeth.min
  const hi = GEAR_LIMITS.teeth.max
  for (let d = 1; d <= 2 * hi; d++) {
    /** @type {{ s: number, p: number, off: number }[]} */
    const found = []
    for (let dS = -d; dS <= d; dS++) {
      const rest = d - Math.abs(dS)
      for (const dP of rest === 0 ? [0] : [-rest, rest]) {
        const s = S + dS
        const p = P + dP
        if (s < lo || p < lo || s + 2 * p > hi) continue
        if (isValidSet(s, p, N)) found.push({ s, p, off: Math.abs(1 + (s + 2 * p) / s - wantedRatio) })
      }
    }
    if (found.length > 0) {
      found.sort((a, b) => a.off - b.off || a.s - b.s || a.p - b.p)
      return make(found[0].s, found[0].p)
    }
  }
  return null
}

/**
 * `[2, 3, 4]` as `'2, 3 or 4'`.
 *
 * @param {number[]} counts
 */
function listOf(counts) {
  return counts.length <= 1 ? counts.join('') : `${counts.slice(0, -1).join(', ')} or ${counts[counts.length - 1]}`
}

/**
 * Check a set's tooth and planet counts against both constraints and the planets' clearance.
 *
 * @param {number} sunTeeth
 * @param {number} planetTeeth
 * @param {number} planets
 * @returns {{ ringTeeth: number }}
 * @throws {GearLimitError} for a count out of range, or a ring past the 500-tooth cap.
 * @throws {GearPlanetaryError} `'unequal-spacing'` or `'planets-collide'`, with the nearest set
 *   that works in the message and on `suggestion`.
 */
export function checkPlanetary(sunTeeth, planetTeeth, planets) {
  const ringTeeth = ringTeethFor(sunTeeth, planetTeeth)
  const N = checkedPlanets(planets)
  const S = /** @type {number} */ (sunTeeth)
  const P = /** @type {number} */ (planetTeeth)
  if (isValidSet(S, P, N)) return { ringTeeth }
  const valid = validPlanetCounts(S, P)
  const suggestion = nearestValidPlanetary(S, P, N)
  const nearest = suggestion
    ? ` The nearest set with ${N} planets: a ${suggestion.sunTeeth}-tooth sun, ${suggestion.planetTeeth}-tooth planets, ${suggestion.ringTeeth}-tooth ring.`
    : ''
  const keep = ` These teeth take ${listOf(valid)} planets.`
  if (!spacesEqually(S, P, N)) {
    throw new GearPlanetaryError(
      `${OP}: ${N} planets cannot be spaced equally round a ${S}-tooth sun in a ${ringTeeth}-tooth ring — ` +
        `sun plus ring is ${S + ringTeeth} teeth, which does not divide by ${N}.${nearest}${keep}`,
      'unequal-spacing',
      { suggestion, validPlanetCounts: valid }
    )
  }
  throw new GearPlanetaryError(
    `${OP}: ${N} ${P}-tooth planets round a ${S}-tooth sun would touch — neighbours need ${PLANET_TIP_GAP_MODULES} module between their tips.${nearest}${keep}`,
    'planets-collide',
    { suggestion, validPlanetCounts: valid }
  )
}

/**
 * @typedef {object} PlanetaryRatios Turns of the input per turn of the output, signed: negative
 *   when the output turns the other way.
 * @property {number} ringFixed Ring held, sun in, carrier out: `1 + R/S`.
 * @property {number} carrierFixed Carrier held, sun in, ring out: `−R/S`.
 * @property {number} sunFixed Sun held, ring in, carrier out: `1 + S/R`.
 */

/**
 * The three standard drive ratios (module doc).
 *
 * @param {number} sunTeeth
 * @param {number} ringTeeth
 * @returns {Readonly<PlanetaryRatios>}
 */
export function planetaryRatios(sunTeeth, ringTeeth) {
  return Object.freeze({
    ringFixed: 1 + ringTeeth / sunTeeth,
    carrierFixed: -ringTeeth / sunTeeth,
    sunFixed: 1 + sunTeeth / ringTeeth,
  })
}

/**
 * @typedef {object} PlanetaryParams The canonical params `./mesh.js` and the layout read.
 * @property {number} sunTeeth
 * @property {number} planetTeeth
 * @property {number} planets
 * @property {number} moduleMm The (normal) module, mm.
 * @property {number} [pressureAngleDeg=20]
 * @property {number} [clearanceMm]
 * @property {number} [backlashMm=0] Each mesh's play; every gear is thinned by half of it.
 * @property {number} [helixAngleDeg=0]
 * @property {Handedness} [handedness='right'] The sun's.
 * @property {boolean} [herringbone=false]
 * @property {number} [thicknessMm] The face width, shared.
 * @property {number} [rimThicknessMm] The ring's rim.
 */

/** Params the three gears share, as their recipes spell them. */
const SHARED = Object.freeze(['moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm', 'thicknessMm', 'helixAngleDeg', 'herringbone'])

/**
 * @typedef {object} PlanetaryGears
 * @property {MeshGear} sun `./mesh.js` / `gear.spur` params.
 * @property {MeshGear} planet
 * @property {MeshGear} ring `kind: 'internal'`, `gear.ring` params plus `kind`.
 * @property {{ sun: Handedness, planet: Handedness, ring: Handedness }} hands
 */

/**
 * The three gears' own params, with the hands the module doc's rule gives them. The hand is
 * carried only on a helical set; straight teeth have none.
 *
 * @param {PlanetaryParams} params
 * @param {number} ringTeeth
 * @returns {PlanetaryGears}
 */
export function planetaryGears(params, ringTeeth) {
  /** @type {Record<string, unknown>} */
  const shared = {}
  for (const key of SHARED) {
    const value = /** @type {Record<string, unknown>} */ (params)[key]
    if (value !== undefined) shared[key] = value
  }
  const sunHand = /** @type {Handedness} */ (params.handedness ?? 'right')
  const other = /** @type {Handedness} */ (sunHand === 'right' ? 'left' : 'right')
  const hands = { sun: sunHand, planet: other, ring: other }
  const helical = typeof params.helixAngleDeg === 'number' && params.helixAngleDeg > 0
  const hand = (/** @type {Handedness} */ h) => (helical ? { handedness: h } : {})
  /** @type {Record<string, unknown>} */
  const ring = { kind: 'internal', ...shared, teeth: ringTeeth, ...hand(hands.ring) }
  if (params.rimThicknessMm !== undefined) ring.rimThicknessMm = params.rimThicknessMm
  return {
    sun: /** @type {MeshGear} */ ({ ...shared, teeth: params.sunTeeth, ...hand(hands.sun) }),
    planet: /** @type {MeshGear} */ ({ ...shared, teeth: params.planetTeeth, ...hand(hands.planet) }),
    ring: /** @type {MeshGear} */ (ring),
    hands,
  }
}

/**
 * @typedef {object} PlanetPlacement
 * @property {number} index 1-based, as the part is named (`planet-1`).
 * @property {number} angleDeg Its bearing about the sun, `(index − 1)·360 / N`.
 * @property {Vec3Mm} centerMm
 * @property {number} phaseDeg Its turn about its own axis from the as-built layout (tooth 0 on +X).
 */

/**
 * @typedef {object} PlanetaryLayout
 * @property {number} ringTeeth
 * @property {number} carrierRadiusMm The planets' centres from the sun's, mm (transverse).
 * @property {number} sunPhaseDeg Always 0: the sun is the reference.
 * @property {number} ringPhaseDeg
 * @property {PlanetPlacement[]} planets
 * @property {{ sun: Handedness, planet: Handedness, ring: Handedness }} hands
 * @property {Readonly<PlanetaryRatios>} ratios
 */

/**
 * A gear's mesh refusal, re-raised for this op.
 *
 * @param {import('./mesh.js').MeshReason} problem
 * @param {string} which `'sun and planets'`, `'planets and ring'`.
 * @returns {GearMeshError}
 */
function meshError(problem, which) {
  return new GearMeshError(`${OP}: ${which} — ${problem.message}`, problem.code)
}

/**
 * Where every planet goes and how the ring is turned, so the sun, every planet and the ring
 * all mesh at once (module doc). Checks the counts ({@link checkPlanetary}) and both meshes
 * (`./mesh.js`'s `compatibility`; a ring that would strike its planets' tips, a warning on a
 * lone ring and pinion, is refused here), then verifies the ring against every planet.
 *
 * @param {PlanetaryParams} params
 * @returns {PlanetaryLayout}
 * @throws {GearLimitError | GearPlanetaryError} as {@link checkPlanetary}.
 * @throws {GearMeshError} for gears that will not mesh (`./mesh.js`'s codes).
 * @throws {GearParameterError} for malformed gear params.
 */
export function planetaryLayout(params) {
  const { ringTeeth } = checkPlanetary(params.sunTeeth, params.planetTeeth, params.planets)
  const N = params.planets
  const gears = planetaryGears(params, ringTeeth)
  const sunProblem = compatibility(gears.sun, gears.planet).find((r) => r.severity === 'error')
  if (sunProblem) throw meshError(sunProblem, 'sun and planets')
  const ringProblem = compatibility(gears.planet, gears.ring).find((r) => r.severity === 'error' || r.code === 'tip-interference')
  if (ringProblem) throw meshError(ringProblem, 'planets and ring')

  const carrierRadiusMm = centerDistanceMm(gears.sun, gears.planet)
  const origin = /** @type {Vec3Mm} */ ([0, 0, 0])
  const sunAt = { ...gears.sun, frame: { centerMm: origin, phaseDeg: 0 } }
  /** @type {PlanetPlacement[]} */
  const planets = []
  for (let k = 0; k < N; k++) {
    const angleDeg = (k * 360) / N
    const t = angleDeg * DEG_TO_RAD
    const clean = (/** @type {number} */ x) => (Math.abs(x) < 1e-12 ? 0 : x)
    const centerMm = /** @type {Vec3Mm} */ ([clean(carrierRadiusMm * Math.cos(t)), clean(carrierRadiusMm * Math.sin(t)), 0])
    const { phaseDeg } = meshPlacement(sunAt, { ...gears.planet, frame: { centerMm, phaseDeg: 0 } })
    planets.push({ index: k + 1, angleDeg, centerMm, phaseDeg })
  }
  const planetAt = (/** @type {PlanetPlacement} */ p) => ({ ...gears.planet, frame: { centerMm: p.centerMm, phaseDeg: p.phaseDeg } })
  const ringPhaseDeg = meshPlacement(planetAt(planets[0]), { ...gears.ring, frame: { centerMm: origin, phaseDeg: 0 } }).phaseDeg
  const ringAt = { ...gears.ring, frame: { centerMm: origin, phaseDeg: ringPhaseDeg } }
  for (const p of planets) {
    const misfitDeg = meshPlacement(planetAt(p), ringAt).rotateDeg
    if (Math.abs(misfitDeg) > PHASE_EPS_DEG) {
      // Unreachable once checkPlanetary passed (module doc) — a guard, never a silent mis-mesh.
      throw new Error(`${OP}: planet ${p.index} is ${misfitDeg}° out of mesh with the ring — equal spacing should have prevented this`)
    }
  }
  return Object.freeze({
    ringTeeth,
    carrierRadiusMm,
    sunPhaseDeg: 0,
    ringPhaseDeg,
    planets,
    hands: gears.hands,
    ratios: planetaryRatios(params.sunTeeth, ringTeeth),
  })
}

/**
 * @typedef {object} PlanetaryDimensions What the Inspector reads out for a set.
 * @property {number} sunTeeth
 * @property {number} planetTeeth
 * @property {number} ringTeeth
 * @property {number} planets
 * @property {number} carrierRadiusMm
 * @property {Readonly<PlanetaryRatios>} ratios
 * @property {number[]} validPlanetCounts For these teeth.
 */

/**
 * A set's derived numbers, without placing it — the readout of a set that may not yet build.
 *
 * @param {PlanetaryParams} params
 * @returns {PlanetaryDimensions}
 * @throws {GearLimitError} for a tooth count out of range.
 * @throws {GearParameterError | GearMeshError} for gear params no pair can be made from.
 */
export function planetaryDimensions(params) {
  const ringTeeth = ringTeethFor(params.sunTeeth, params.planetTeeth)
  const gears = planetaryGears(params, ringTeeth)
  return {
    sunTeeth: params.sunTeeth,
    planetTeeth: params.planetTeeth,
    ringTeeth,
    planets: params.planets,
    carrierRadiusMm: centerDistanceMm(gears.sun, gears.planet),
    ratios: planetaryRatios(params.sunTeeth, ringTeeth),
    validPlanetCounts: validPlanetCounts(params.sunTeeth, params.planetTeeth),
  }
}

/**
 * @typedef {object} PlanetaryCarrier The carrier plate and pins, mm; Z up, gears mid-thickness at 0.
 * @property {number} pinDiameterMm
 * @property {number} planetBoreMm The hole in each planet: the pin plus a loose (running) fit.
 * @property {number} pinBoreMm The hole in the plate: the pin plus a close fit.
 * @property {number} plateRadiusMm The ring's tooth tips less half a module.
 * @property {number} plateThicknessMm
 * @property {number} plateTopMm `−thickness/2 − CARRIER_GAP_MM`.
 * @property {number} plateBottomMm
 * @property {number} centerBoreMm 0 for none.
 * @property {number} pinLengthMm From the plate's underside to the gears' top face.
 * @property {number} pinCenterZMm
 */

/**
 * Size the carrier plate and pins, and refuse a pin, plate or bore that does not fit — by name
 * (`param` `'pinDiameterMm'` or `'carrierBoreMm'`). With `carrier: false` only the planets' pin
 * bores are checked: the planets keep them, for whatever axles the user brings.
 *
 * @param {{ moduleMm: number, thicknessMm: number, pinDiameterMm?: number, carrier?: boolean, carrierThicknessMm?: number, carrierBoreMm?: number }} params
 *   Checked against {@link PLANETARY_LIMITS} already.
 * @param {{ planetRootRadiusMm: number, ringTipRadiusMm: number, carrierRadiusMm: number }} sizes
 * @returns {PlanetaryCarrier}
 * @throws {GearShaftError}
 */
export function planetaryCarrier(params, { planetRootRadiusMm, ringTipRadiusMm, carrierRadiusMm }) {
  const m = params.moduleMm
  const t = params.thicknessMm
  const mm = (/** @type {number} */ x) => `${x.toFixed(3)} mm`
  const pinDiameterMm = params.pinDiameterMm ?? DEFAULT_PIN_MODULES * m
  const planetBoreMm = pinDiameterMm + FIT_CLEARANCE_MM.loose
  const pinBoreMm = pinDiameterMm + FIT_CLEARANCE_MM.close
  const webMm = Math.max(MIN_WALL_MM, m / 2)
  if (planetBoreMm / 2 > planetRootRadiusMm - webMm) {
    throw new GearShaftError(
      `${OP}: pinDiameterMm ${pinDiameterMm} is too large for the planets — its ${mm(planetBoreMm)} bore must stay ${mm(webMm)} inside their ${mm(2 * planetRootRadiusMm)} root circle`,
      'pinDiameterMm'
    )
  }
  const plateRadiusMm = ringTipRadiusMm - m / 2
  const plate = params.carrier !== false
  // The wall is kept inside the plate's flats at its coarsest sampling (the legacy policy's 32
  // segments; every preset's flats are within 0.1 mm of the circle), since the kernel's
  // `profile.extrudeShaft` checks the holes against the polygon, not the circle.
  const plateFlatMm = Math.min(plateRadiusMm * Math.cos(Math.PI / LEGACY_SEGMENTS), plateRadiusMm - 0.1)
  if (plate && carrierRadiusMm + pinBoreMm / 2 + MIN_WALL_MM > plateFlatMm) {
    throw new GearShaftError(
      `${OP}: pinDiameterMm ${pinDiameterMm} is too large for the carrier plate — its pin bores reach past the plate's ${mm(2 * plateRadiusMm)} rim less a ${mm(MIN_WALL_MM)} wall`,
      'pinDiameterMm'
    )
  }
  const centerBoreMm = params.carrierBoreMm ?? 0
  if (plate && centerBoreMm > 0 && centerBoreMm / 2 + MIN_WALL_MM > carrierRadiusMm - pinBoreMm / 2) {
    throw new GearShaftError(
      `${OP}: carrierBoreMm ${centerBoreMm} runs into the pin bores — at most ${mm(2 * (carrierRadiusMm - pinBoreMm / 2 - MIN_WALL_MM))}`,
      'carrierBoreMm'
    )
  }
  const plateThicknessMm = params.carrierThicknessMm ?? t / 2
  const plateTopMm = -t / 2 - CARRIER_GAP_MM
  const plateBottomMm = plateTopMm - plateThicknessMm
  const pinLengthMm = t / 2 - plateBottomMm
  return {
    pinDiameterMm,
    planetBoreMm,
    pinBoreMm,
    plateRadiusMm,
    plateThicknessMm,
    plateTopMm,
    plateBottomMm,
    centerBoreMm,
    pinLengthMm,
    pinCenterZMm: (t / 2 + plateBottomMm) / 2,
  }
}

/**
 * The radii {@link planetaryCarrier} sizes against, from the gears' own dimension functions.
 *
 * @param {PlanetaryGears} gears
 * @param {number} carrierRadiusMm
 * @returns {{ planetRootRadiusMm: number, ringTipRadiusMm: number, carrierRadiusMm: number }}
 */
export function planetaryCarrierSizes(gears, carrierRadiusMm) {
  const { kind: _kind, ...ring } = gears.ring
  return {
    planetRootRadiusMm: gearDimensions(/** @type {any} */ (gears.planet)).rootRadiusMm,
    ringTipRadiusMm: ringGearDimensions(/** @type {any} */ (ring)).tipRadiusMm,
    carrierRadiusMm,
  }
}
