// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `gear.planetary` composite recipe — a sun, `N` planets, a ring and an optional carrier
 * plate with pins, all meshed and clear of each other (TODO/core-049, `docs/decisions/gears.md`).
 *
 * The tooth-count rules, the nearest-valid suggestion, the ratios and where every planet goes
 * are `src/core/gear/planetary.js`'s; this only turns one param record into op records the same
 * fold replays. Like every composite it builds nothing and imports no `@jscad/modeling`.
 *
 * ## The expansion
 *
 * - **`sun`** — one `gear.spur`, at the origin, tooth 0 on +X, with any sun shaft features.
 * - **`planet-1` … `planet-N`** — **one** `gear.spur` record (`planetGear`, bored for its pin),
 *   then per planet a `transform.rotate` to its phase and a `transform.translate` onto the
 *   carrier radius at `(k − 1)·360/N`. One planet build, placed N times.
 * - **`ring`** — one `gear.ring` of `S + 2P` teeth, turned to the layout's ring phase.
 * - **`carrier`** — a plate below the gears: a `profile.circle` built up by `profile.extrudeShaft`
 *   (TODO/core-048) with a pin bore at every planet (its ring of lightening holes, on the carrier
 *   radius from +X) and an optional centre bore (its bore), then a move down to the plate's place.
 * - **`pins`** — one cylinder per planet, unioned into one part (they never touch), from the
 *   plate's underside to the gears' top face.
 *
 * The carrier was first a 3D `boolean.subtract` of cylinders from a cylinder. Swept over 917
 * sets, 25 came out with open edges after the export repair (4 to 57; 20 at Normal, 32 at
 * Print), the failure `src/core/kernel/shaft.js` documents for 3D booleans. `extrudeShaft`
 * assembles the plate from faces that share their loop vertices, so it closes with no boolean
 * (`gear.planetary.spec.js`, "watertight for export"). A 2D subtract then extrude also closed,
 * but only after `@jscad/modeling`'s slice repair bridged sub-micron gaps the 2D boolean left.
 *
 * Every gear is mid-thickness at Z = 0, as a lone gear is; the Library's trailing
 * `transform.translate` places the set (no `center`, no `pitchPlane`). Part names use a hyphen
 * (`planet-1`), as `gear.spur`'s `d-flat` and `nut-trap` already do; `src/core/kernel/group.js`'s
 * `partNameProblem` refuses only empty, over-long and prototype names, and `pieces` addresses
 * split on commas only.
 *
 * ## Params
 *
 * `sunTeeth`, `planetTeeth`, `planets`, `moduleMm` (or `module`) and `thicknessMm` (required).
 * Shared by every gear: `pressureAngleDeg`, `clearanceMm`, `backlashMm` (each mesh's play, every
 * gear thinned by half), `helixAngleDeg`, `handedness` (the **sun's**: planets and ring take the
 * other hand, `planetary.js`'s module doc) and `herringbone`. The ring: `rimThicknessMm`. The
 * sun's shaft: `sunBoreMm` and `sunBoreFit`, `sunBoreAngleDeg`, `sunDFlatMm`, `sunKeywayMm`,
 * `sunNutTrap`, `sunHub`, `sunSetScrew`, `sunLighteningHoles` — `gear.spur`'s shaft params
 * (`src/core/gear/hub.js`), prefixed. The carrier: `carrier` (default `true`),
 * `carrierThicknessMm` (default half the face), `carrierBoreMm`, and `pinDiameterMm` (default
 * 1.5 modules), which also bores the planets. A plain `teeth`, `boreMm` or `profileShift` is
 * refused by name; a planetary set is not profile-shifted.
 *
 * Every value is capped (`PLANETARY_LIMITS`), the counts checked (`checkPlanetary`: equal
 * spacing and planets that clear each other, with the nearest set that works in the error), each
 * gear checked as its own recipe checks it, both meshes checked by `mesh.js`, and the pins and
 * plate sized, all **before** a record is emitted.
 *
 * @module core/kernel/recipes/gear.planetary
 */

import { resolveGearAliases } from '../../gear/aliases.js'
import { GearParameterError } from '../../gear/dimensions.js'
import { GearShaftError, MIN_WALL_MM, SHAFT_PARAMS } from '../../gear/hub.js'
import { GearLimitError, checkGearLimits } from '../../gear/limits.js'
import {
  PLANETARY_LIMITS,
  checkPlanetary,
  planetaryCarrier,
  planetaryCarrierSizes,
  planetaryGears,
  planetaryLayout,
} from '../../gear/planetary.js'
import { ring } from './gear.ring.js'
import { spur } from './gear.spur.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

const OP = 'gear.planetary'

/** @param {string} key */
const sunKey = (key) => `sun${key.charAt(0).toUpperCase()}${key.slice(1)}`

/** The sun's shaft params under the set's spelling, and the `gear.spur` param each becomes. */
const SUN_SHAFT = Object.freeze(Object.fromEntries(['boreMm', ...SHAFT_PARAMS].map((key) => [sunKey(key), key])))

/** The params `gear.planetary` takes, canonical spelling. */
export const PLANETARY_PARAMS = Object.freeze([
  'sunTeeth',
  'planetTeeth',
  'planets',
  'moduleMm',
  'pressureAngleDeg',
  'clearanceMm',
  'backlashMm',
  'thicknessMm',
  'rimThicknessMm',
  'helixAngleDeg',
  'handedness',
  'herringbone',
  ...Object.keys(SUN_SHAFT),
  'pinDiameterMm',
  'carrier',
  'carrierThicknessMm',
  'carrierBoreMm',
])

/**
 * A gear recipe's error re-raised as this op's, naming the gear — class, code and param kept,
 * the param under the set's spelling.
 *
 * @param {unknown} error
 * @param {'sun' | 'planet' | 'ring'} role
 * @returns {unknown}
 */
function asPlanetaryError(error, role) {
  if (!(error instanceof GearParameterError)) return error
  const message = error.message.replace(/^gear\.(spur|ring): /, '')
  error.message = `${OP}: ${role} gear — ${message}`
  const named = /** @type {{ param?: unknown }} */ (error)
  if (typeof named.param === 'string') {
    const [head, ...rest] = named.param.split('.')
    const renamed =
      head === 'teeth'
        ? role === 'sun'
          ? 'sunTeeth'
          : 'planetTeeth'
        : role === 'sun' && (head === 'boreMm' || SHAFT_PARAMS.includes(/** @type {any} */ (head)))
          ? [sunKey(head), ...rest].join('.')
          : role === 'planet' && head === 'boreMm'
            ? 'pinDiameterMm'
            : named.param
    named.param = renamed
  }
  return error
}

/**
 * @param {() => unknown} check
 * @param {'sun' | 'planet' | 'ring'} role
 */
function checkAs(check, role) {
  try {
    check()
  } catch (error) {
    throw asPlanetaryError(error, role)
  }
}

/**
 * Expand a `gear.planetary` document line into the records that define it.
 *
 * @param {Record<string, unknown>} params See the module doc.
 * @param {unknown} [_tables] Unused — a gear has no size table.
 * @returns {OpRecord[]}
 * @throws {GearParameterError} Named: an alias, limit, count (`GearPlanetaryError`, with the
 *   nearest set that works), bore, shaft, twist, dimension or mesh error.
 */
export function planetary(params, _tables) {
  const canonical = resolveGearAliases(params, { op: OP, canonical: PLANETARY_PARAMS }).params
  checkGearLimits(canonical, { op: OP, required: ['sunTeeth', 'planetTeeth', 'planets', 'moduleMm', 'thicknessMm'], limits: PLANETARY_LIMITS })
  if (canonical.carrier !== undefined && typeof canonical.carrier !== 'boolean') {
    throw new GearLimitError(`${OP}: carrier must be true or false, got ${String(canonical.carrier)}`, 'carrier')
  }
  const withCarrier = canonical.carrier !== false
  const set = /** @type {import('../../gear/planetary.js').PlanetaryParams} */ (/** @type {unknown} */ (canonical))
  const { ringTeeth } = checkPlanetary(set.sunTeeth, set.planetTeeth, set.planets)
  const gears = planetaryGears(set, ringTeeth)

  // The sun, with its shaft features under gear.spur's names.
  /** @type {Record<string, unknown>} */
  const sunParams = { ...gears.sun }
  for (const [key, to] of Object.entries(SUN_SHAFT)) {
    if (canonical[key] !== undefined) sunParams[to] = canonical[key]
  }
  checkAs(() => spur(sunParams), 'sun')
  const hub = /** @type {{ diameterMm: number, side?: string } | undefined} */ (canonical.sunHub)
  if (withCarrier && hub !== undefined && (hub.side === 'bottom' || hub.side === 'both')) {
    const boreMm = /** @type {number} */ (canonical.carrierBoreMm ?? 0)
    if (boreMm / 2 < hub.diameterMm / 2 + MIN_WALL_MM) {
      throw new GearShaftError(
        `${OP}: sunHub.side '${hub.side}' runs the sun's hub into the carrier plate below it — put the hub on 'top', ` +
          `give the carrier a bore it passes through, or set carrier: false`,
        'sunHub.side'
      )
    }
  }

  // The planet and ring as their own recipes check them, then the pins and plate against them.
  const { kind: _kind, ...ringParams } = gears.ring
  checkAs(() => spur(gears.planet), 'planet')
  checkAs(() => ring(ringParams), 'ring')
  const layout = planetaryLayout(set)
  const carrier = planetaryCarrier(
    {
      moduleMm: set.moduleMm,
      thicknessMm: /** @type {number} */ (set.thicknessMm),
      pinDiameterMm: /** @type {number | undefined} */ (canonical.pinDiameterMm),
      carrier: withCarrier,
      carrierThicknessMm: /** @type {number | undefined} */ (canonical.carrierThicknessMm),
      carrierBoreMm: /** @type {number | undefined} */ (canonical.carrierBoreMm),
    },
    planetaryCarrierSizes(gears, layout.carrierRadiusMm)
  )
  const planetParams = { ...gears.planet, boreMm: carrier.planetBoreMm }

  /** @type {OpRecord[]} */
  const records = [
    { id: 'sun', op: 'gear.spur', params: sunParams, name: 'sun' },
    { id: 'planetGear', op: 'gear.spur', params: planetParams },
  ]
  for (const planet of layout.planets) {
    const id = `planet-${planet.index}`
    records.push(
      { id: `${id}-turned`, op: 'transform.rotate', target: 'planetGear', params: { angles: [0, 0, planet.phaseDeg] } },
      { id, op: 'transform.translate', target: `${id}-turned`, params: { vector: [...planet.centerMm] }, name: id }
    )
  }
  records.push(
    { id: 'ringGear', op: 'gear.ring', params: ringParams },
    { id: 'ring', op: 'transform.rotate', target: 'ringGear', params: { angles: [0, 0, layout.ringPhaseDeg] }, name: 'ring' }
  )
  if (!withCarrier) return records

  // The plate is assembled from its own faces by core-048's `profile.extrudeShaft`, with no
  // boolean at all: the pin bores are its ring of holes on the carrier radius (starting on +X,
  // so at the planets' k·360/N), the centre bore its bore (module doc).
  /** @type {Record<string, unknown>} */
  const plateParams = {
    height: carrier.plateThicknessMm,
    lighteningHoles: { count: layout.planets.length, diameterMm: carrier.pinBoreMm, onRadiusMm: layout.carrierRadiusMm },
  }
  if (carrier.centerBoreMm > 0) plateParams.boreMm = carrier.centerBoreMm
  records.push(
    { id: 'carrier-face', op: 'profile.circle', params: { diameter: 2 * carrier.plateRadiusMm } },
    { id: 'carrier-blank', op: 'profile.extrudeShaft', target: 'carrier-face', params: plateParams },
    { id: 'carrier', op: 'transform.translate', target: 'carrier-blank', params: { vector: [0, 0, carrier.plateBottomMm] }, name: 'carrier' }
  )

  // The pins never touch, so their union only gathers them into one part: kept as cylinders,
  // closed at every swept size. (A 2D union then one extrude needed the slice repair too.)
  for (const planet of layout.planets) {
    const [x, y] = planet.centerMm
    records.push({
      id: `pin-${planet.index}`,
      op: 'primitive.cylinder',
      params: { diameter: carrier.pinDiameterMm, height: carrier.pinLengthMm, center: [x, y, carrier.pinCenterZMm] },
    })
  }
  const [first, ...rest] = layout.planets.map((planet) => `pin-${planet.index}`)
  records.push({ id: 'pins', op: 'boolean.union', target: first, operands: rest, name: 'pins' })
  return records
}
