// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the app knows about each gear recipe beyond building it (TODO/ui-057): the Library
 * row (`ui` on the registry entry) and the Inspector's field schema.
 *
 * The registry reads both from here, so the Library panel, the Inspector, History's Edit
 * form, variable binding and the AI create tool all describe a gear the same way, and no
 * component names one. Field ranges are `./limits.js`'s own, so a field can never offer a
 * value the recipe refuses. Cross-param rules (a bore inside the root circle, a face width
 * inside the cone distance) stay the recipe's: an edit that breaks one is refused with its
 * message.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/gear/catalogue
 */

import { resolveGearAliases } from './aliases.js'
import { bevelGearDimensions } from './bevel.js'
import { moduleMmToCircularPitchMm } from './dimensions.js'
import { SHAFT_PARAMS } from './hub.js'
import { DEFAULT_RIM_MODULES } from './internal.js'
import { BEVEL_LIMITS, GEAR_LIMITS, GROOVE_MIN_MM, RACK_LIMITS, RING_LIMITS, WORM_LIMITS, WORM_WHEEL_LIMITS } from './limits.js'
import { DEFAULT_PIN_MODULES, PLANETARY_DEFAULTS, PLANETARY_LIMITS, validPlanetCounts } from './planetary.js'
import { DEFAULT_RACK_HEIGHT_MODULES, DEFAULT_RACK_TEETH } from './rack.js'

/** @typedef {import('../kernel/registry.js').OpUi} OpUi */
/** @typedef {import('../kernel/registry.js').ParamSchema} ParamSchema */
/** @typedef {import('./limits.js').GearLimit} GearLimit */

/** The pressure angles a catalogue gear is usually sold at, degrees. */
export const PRESSURE_ANGLE_QUICK_PICKS_DEG = Object.freeze([14.5, 20, 25])

/** The bore-shape params every gear with a shaped bore takes (TODO/core-048). */
const BORE_SHAPE = Object.freeze(['boreFit', 'boreAngleDeg', 'dFlatMm', 'keywayMm'])
const BEVEL_FEATURES = Object.freeze([...BORE_SHAPE, 'nutTrap', 'hub', 'setScrew'])
/** A prismatic gear also takes a ring of holes; a bevel's conical web cannot (TODO/core-087). */
const HUB_FEATURES = Object.freeze([...BEVEL_FEATURES, 'lighteningHoles'])
/** A planetary set's sun takes the spur gear's shaft params, prefixed (`sunHub`, TODO/core-049). */
const SUN_SHAFT_PARAMS = Object.freeze(SHAFT_PARAMS.map((key) => `sun${key.charAt(0).toUpperCase()}${key.slice(1)}`))

/**
 * The params an op accepts that are **not** schema fields — the Shaft & hub features, nested
 * objects mostly. `./features.js` describes them for the Inspector; the recipe validates them.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const GEAR_STRUCTURED_PARAMS = Object.freeze({
  'gear.spur': HUB_FEATURES,
  'gear.wormWheel': HUB_FEATURES,
  'gear.bevel': BEVEL_FEATURES,
  // Not listed by the Inspector (`./features.js`): only a written record carries them.
  'gear.planetary': SUN_SHAFT_PARAMS,
})

/**
 * The params that may be **added** to a record though its schema lists them only once the
 * record has them: a herringbone spur gear's relief groove (TODO/core-062). Each says what it
 * is, which is how a model learns it exists (TODO/ai-054). The recipe refuses one on a gear
 * that is not a herringbone, saying what to set.
 *
 * @type {Readonly<Record<string, Readonly<Record<string, string>>>>}
 */
export const GEAR_ADDABLE_PARAMS = Object.freeze({
  'gear.spur': Object.freeze({
    grooveMm:
      'Width of a relief groove round the middle of a herringbone gear, in millimetres. Needs herringbone true, and less than half of thicknessMm. Leave it out for no groove.',
  }),
})

/**
 * @param {Record<string, any>} params
 * @param {string} key
 * @returns {number | undefined} A finite number, else nothing to derive from.
 */
const numberOf = (params, key) => (typeof params[key] === 'number' && Number.isFinite(params[key]) ? params[key] : undefined)

/**
 * @param {string} label
 * @param {'mm' | 'deg' | ''} unit
 * @param {Readonly<GearLimit> | null} limit
 * @param {Record<string, unknown>} [extra]
 * @returns {Record<string, any>}
 */
function field(label, unit, limit, extra = {}) {
  return {
    kind: 'number',
    label,
    unit,
    ...(limit === null ? {} : limit.minExclusive ? { exclusiveMin: limit.min, max: limit.max } : { min: limit.min, max: limit.max }),
    ...(limit?.integer ? { integer: true } : {}),
    ...extra,
  }
}

/**
 * `{ default }` for a length the recipe works out from the module when a record omits it, so
 * the panel shows what the gear is built with.
 *
 * @param {Record<string, any>} params
 * @param {number} modules
 */
function moduleDefault(params, modules) {
  const moduleMm = numberOf(params, 'moduleMm')
  return moduleMm === undefined ? {} : { default: modules * moduleMm }
}

/**
 * A bevel's own face width, when its record omits it.
 *
 * @param {Record<string, any>} params Canonical `gear.bevel` params.
 */
function faceDefault(params) {
  try {
    return { default: bevelGearDimensions(/** @type {any} */ (params)).faceWidthMm }
  } catch {
    return {}
  }
}

/** A tooth count, stepped a tooth at a time. */
const teethField = (/** @type {string} */ label, /** @type {Readonly<GearLimit>} */ limit) => field(label, '', limit, { stepper: true })

/**
 * The module, with the circular pitch V1 scripts spoke in printed beside it.
 *
 * @param {Record<string, any>} params
 */
function moduleField(params) {
  const moduleMm = numberOf(params, 'moduleMm')
  const note = moduleMm === undefined ? {} : { note: `circularPitch ≈ ${moduleMmToCircularPitchMm(moduleMm).toFixed(3)} mm` }
  return field('Module', 'mm', GEAR_LIMITS.moduleMm, note)
}

const pressureField = () =>
  field('Pressure angle', 'deg', GEAR_LIMITS.pressureAngleDeg, { default: 20, quickPicks: PRESSURE_ANGLE_QUICK_PICKS_DEG })

const handField = () => ({
  kind: 'enum',
  label: 'Hand',
  default: 'right',
  options: [
    { value: 'right', label: 'Right' },
    { value: 'left', label: 'Left' },
  ],
})

/** The helix of a spur, ring or spur pair: angle, hand and the chevron. */
const helixFields = () => ({
  helixAngleDeg: field('Helix angle', 'deg', GEAR_LIMITS.helixAngleDeg, { default: 0 }),
  handedness: handField(),
  herringbone: {
    kind: 'enum',
    label: 'Herringbone',
    default: false,
    options: [
      { value: false, label: 'No' },
      { value: true, label: 'Yes' },
    ],
  },
})

/** A bore, 0 for none; how large it may be is the recipe's to say. */
const boreField = (/** @type {string} */ label = 'Bore') => field(label, 'mm', null, { min: 0, default: 0, group: 'shaft' })
const bevelHubField = (/** @type {string} */ label) => field(label, 'mm', BEVEL_LIMITS.hubLengthMm, { default: 0, group: 'shaft' })
const shaftAngleField = () => field('Shaft angle', 'deg', null, { exclusiveMin: 0, max: 180, default: 90 })

/**
 * A planetary tooth count. Planets space equally only when `2·(sun + planet)` divides by the
 * planet count (`./planetary.js`), so a tooth step is the smallest that keeps it so.
 *
 * @param {string} label
 * @param {Readonly<GearLimit>} limit
 * @param {Record<string, any>} params
 */
function planetaryTeethField(label, limit, params) {
  const planets = numberOf(params, 'planets') ?? PLANETARY_DEFAULTS.planets
  const step = Number.isInteger(planets) && planets > 0 ? (planets % 2 === 0 ? planets / 2 : planets) : 1
  return field(label, '', limit, { stepper: true, step })
}

/**
 * The planet count, with the counts these teeth take as its one-tap picks.
 *
 * @param {Record<string, any>} params
 */
function planetsField(params) {
  try {
    return field('Planets', '', PLANETARY_LIMITS.planets, { quickPicks: validPlanetCounts(params.sunTeeth, params.planetTeeth) })
  } catch {
    return field('Planets', '', PLANETARY_LIMITS.planets)
  }
}

/** @type {Readonly<Record<string, (params: Record<string, any>) => Record<string, any>>>} */
const SCHEMAS = Object.freeze({
  'gear.spur': (params) => ({
    teeth: teethField('Teeth', GEAR_LIMITS.teeth),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    thicknessMm: field('Thickness', 'mm', GEAR_LIMITS.thicknessMm),
    ...helixFields(),
    boreMm: boreField(),
  }),
  'gear.ring': (params) => ({
    teeth: teethField('Teeth', RING_LIMITS.teeth),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    thicknessMm: field('Thickness', 'mm', RING_LIMITS.thicknessMm),
    rimThicknessMm: field('Rim thickness', 'mm', RING_LIMITS.rimThicknessMm, moduleDefault(params, DEFAULT_RIM_MODULES)),
    ...helixFields(),
  }),
  'gear.rack': (params) => ({
    teeth: field('Teeth', '', RACK_LIMITS.teeth, { stepper: true, default: DEFAULT_RACK_TEETH }),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    heightMm: field('Backing height', 'mm', RACK_LIMITS.heightMm, moduleDefault(params, DEFAULT_RACK_HEIGHT_MODULES)),
    thicknessMm: field('Thickness', 'mm', RACK_LIMITS.thicknessMm),
  }),
  'gear.bevel': (params) => ({
    teeth: teethField('Teeth', BEVEL_LIMITS.teeth),
    mateTeeth: teethField('Mate teeth', BEVEL_LIMITS.mateTeeth),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    shaftAngleDeg: shaftAngleField(),
    faceWidthMm: field('Face width', 'mm', BEVEL_LIMITS.faceWidthMm, faceDefault(params)),
    boreMm: boreField(),
    // A `hub` (Shaft & hub) carries its own length, and the recipe refuses both (TODO/core-087).
    ...(params.hub === undefined ? { hubLengthMm: bevelHubField('Hub length') } : {}),
  }),
  'gear.worm': (params) => ({
    starts: teethField('Starts', WORM_LIMITS.starts),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    pitchDiameterMm: field('Pitch diameter', 'mm', WORM_LIMITS.pitchDiameterMm),
    lengthMm: field('Length', 'mm', WORM_LIMITS.lengthMm),
    handedness: handField(),
    boreMm: boreField(),
  }),
  'gear.wormWheel': (params) => ({
    teeth: teethField('Teeth', WORM_WHEEL_LIMITS.teeth),
    starts: teethField('Worm starts', WORM_WHEEL_LIMITS.starts),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    wormPitchDiameterMm: field('Worm pitch diameter', 'mm', WORM_WHEEL_LIMITS.wormPitchDiameterMm),
    faceWidthMm: field('Face width', 'mm', WORM_WHEEL_LIMITS.faceWidthMm),
    handedness: handField(),
    boreMm: boreField(),
  }),
  'gear.pair': (params) => ({
    driveTeeth: teethField('Drive teeth', GEAR_LIMITS.teeth),
    pinionTeeth: teethField('Pinion teeth', GEAR_LIMITS.teeth),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    thicknessMm: field('Thickness', 'mm', GEAR_LIMITS.thicknessMm),
    ...helixFields(),
    driveBoreMm: boreField('Drive bore'),
    pinionBoreMm: boreField('Pinion bore'),
  }),
  'gear.bevelPair': (params) => ({
    driveTeeth: teethField('Drive teeth', BEVEL_LIMITS.teeth),
    pinionTeeth: teethField('Pinion teeth', BEVEL_LIMITS.teeth),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    shaftAngleDeg: shaftAngleField(),
    faceWidthMm: field(
      'Face width',
      'mm',
      BEVEL_LIMITS.faceWidthMm,
      faceDefault({ ...params, teeth: params.driveTeeth, mateTeeth: params.pinionTeeth })
    ),
    driveBoreMm: boreField('Drive bore'),
    pinionBoreMm: boreField('Pinion bore'),
    driveHubLengthMm: bevelHubField('Drive hub length'),
    pinionHubLengthMm: bevelHubField('Pinion hub length'),
  }),
  'gear.wormPair': (params) => ({
    starts: teethField('Worm starts', WORM_LIMITS.starts),
    wheelTeeth: teethField('Wheel teeth', WORM_WHEEL_LIMITS.teeth),
    moduleMm: moduleField(params),
    pressureAngleDeg: pressureField(),
    wormPitchDiameterMm: field('Worm pitch diameter', 'mm', WORM_LIMITS.pitchDiameterMm),
    wormLengthMm: field('Worm length', 'mm', WORM_LIMITS.lengthMm),
    faceWidthMm: field('Wheel face width', 'mm', WORM_WHEEL_LIMITS.faceWidthMm),
    handedness: handField(),
    wormBoreMm: boreField('Worm bore'),
    wheelBoreMm: boreField('Wheel bore'),
  }),
  'gear.planetary': (params) => {
    const thicknessMm = numberOf(params, 'thicknessMm')
    return {
      sunTeeth: planetaryTeethField('Sun teeth', PLANETARY_LIMITS.sunTeeth, params),
      planetTeeth: planetaryTeethField('Planet teeth', PLANETARY_LIMITS.planetTeeth, params),
      planets: planetsField(params),
      moduleMm: moduleField(params),
      pressureAngleDeg: pressureField(),
      thicknessMm: field('Thickness', 'mm', PLANETARY_LIMITS.thicknessMm),
      rimThicknessMm: field('Rim thickness', 'mm', PLANETARY_LIMITS.rimThicknessMm, moduleDefault(params, DEFAULT_RIM_MODULES)),
      ...helixFields(),
      handedness: { ...handField(), label: 'Sun hand' },
      carrier: {
        kind: 'enum',
        label: 'Carrier and pins',
        default: true,
        options: [
          { value: true, label: 'Yes' },
          { value: false, label: 'No' },
        ],
      },
      pinDiameterMm: field('Pin diameter', 'mm', PLANETARY_LIMITS.pinDiameterMm, moduleDefault(params, DEFAULT_PIN_MODULES)),
      carrierThicknessMm: field(
        'Carrier thickness',
        'mm',
        PLANETARY_LIMITS.carrierThicknessMm,
        thicknessMm === undefined ? {} : { default: thicknessMm / 2 }
      ),
      sunBoreMm: boreField('Sun bore'),
      carrierBoreMm: boreField('Carrier bore'),
    }
  },
})

/** The helix angle or pitch plane aside, what a record may carry that no drag writes. */
const CARRIED = Object.freeze({
  profileShift: () => field('Profile shift', '', GEAR_LIMITS.profileShift),
  driveProfileShift: () => field('Drive profile shift', '', GEAR_LIMITS.profileShift),
  pinionProfileShift: () => field('Pinion profile shift', '', GEAR_LIMITS.profileShift),
  clearanceMm: () => field('Root clearance', 'mm', null),
  backlashMm: () => field('Backlash', 'mm', null),
  frictionCoefficient: () => field('Friction coefficient', '', WORM_LIMITS.frictionCoefficient),
  // A herringbone spur gear's relief groove (TODO/core-062); how wide is the recipe's to say.
  grooveMm: () => field('Groove width', 'mm', null, { min: GROOVE_MIN_MM }),
  pitchPlane: () => ({
    kind: 'enum',
    label: 'Pitch plane',
    options: [
      { value: 'xy', label: 'Flat (XY)' },
      { value: 'xz', label: 'Upright (XZ)' },
      { value: 'yz', label: 'Upright (YZ)' },
    ],
  }),
})

/** The ops with a Library row and an Inspector schema. */
export const GEAR_OPS = Object.freeze(Object.keys(SCHEMAS))

/**
 * A gear op's editable fields, in the order the Inspector lists them. Each carries
 * `testId` (`gear-<param>`). A value only an agent or a hand-written record sets (a profile
 * shift, a backlash) is a field when the record carries it, so nothing shaping the solid is
 * hidden.
 *
 * @param {string} op One of {@link GEAR_OPS}.
 * @param {Record<string, any>} [params] Read for what is derived from them (the module's note).
 * @returns {Record<string, ParamSchema>}
 */
export function gearParamSchema(op, params = {}) {
  const fields = SCHEMAS[op](params)
  for (const [key, make] of Object.entries(CARRIED)) {
    if (params[key] !== undefined) fields[key] = make()
  }
  for (const [key, entry] of Object.entries(fields)) fields[key] = Object.freeze({ ...entry, testId: `gear-${key}` })
  return /** @type {Record<string, ParamSchema>} */ (fields)
}

/** The spellings only `./aliases.js` reads. */
const V1_NAMES = Object.freeze([
  'module',
  'normalModuleMm',
  'transverseModuleMm',
  'toothCount',
  'circularPitch',
  'diametralPitch',
  'centerHoleDiameter',
  'clearance',
  'backlash',
])

/**
 * A gear record's params under their canonical names. Anything the aliases refuse comes
 * back as it is, for the recipe to refuse by name; a canonical record comes back untouched.
 *
 * @param {string} op One of {@link GEAR_OPS}.
 * @param {Record<string, any>} params
 * @returns {Record<string, any>}
 */
export function canonicalGearParams(op, params) {
  if (!V1_NAMES.some((name) => Object.hasOwn(params, name))) return params
  const canonical = [
    ...new Set([...Object.keys(SCHEMAS[op]({})), ...Object.keys(CARRIED), ...(GEAR_STRUCTURED_PARAMS[op] ?? [])]),
  ]
  const kind = op === 'gear.ring' ? 'internal' : op === 'gear.rack' ? 'rack' : 'external'
  try {
    return resolveGearAliases(params, { op, canonical, kind }).params
  } catch {
    return params
  }
}

/**
 * After an edit, drop what the edit stranded: switching Herringbone off removes the relief
 * groove (TODO/core-062), which only a herringbone takes, and giving a bevel a `hub` removes
 * the `hubLengthMm` it replaces (TODO/core-087). A value the same edit names is kept, for the
 * recipe to refuse by name.
 *
 * @param {Record<string, any>} params The complete params after the change.
 * @param {readonly string[]} changedKeys
 * @returns {Record<string, any>} `params` itself when there is nothing to drop.
 */
export function reconcileGearEdit(params, changedKeys) {
  const added = (/** @type {string} */ key) => changedKeys.includes(key)
  /** @type {string[]} */
  const stranded = []
  if (params.grooveMm !== undefined && params.herringbone !== true && added('herringbone') && !added('grooveMm')) {
    stranded.push('grooveMm')
  }
  if (params.hubLengthMm !== undefined && params.hub !== undefined && added('hub') && !added('hubLengthMm')) {
    stranded.push('hubLengthMm')
  }
  if (stranded.length === 0) return params
  return Object.fromEntries(Object.entries(params).filter(([key]) => !stranded.includes(key)))
}

/**
 * @param {string} label
 * @param {Record<string, any>} defaults
 * @param {(params: Record<string, any>) => string} nameFor
 * @param {Partial<OpUi>} [extra]
 * @returns {Readonly<OpUi>}
 */
const row = (label, defaults, nameFor, extra = {}) =>
  Object.freeze({ label, defaults: Object.freeze(defaults), nameFor, orderedBySchema: true, ...extra })

/**
 * The spur gear's tooth styles. `open`: these are presets for the row, not the only values —
 * the Inspector and an agent may set any helix angle in range.
 */
const TOOTH_STYLE = Object.freeze({
  param: 'helixAngleDeg',
  label: 'Tooth style',
  open: true,
  options: Object.freeze([
    Object.freeze({ value: 0, label: 'Straight' }),
    Object.freeze({ value: 20, label: 'Helical 20°' }),
    Object.freeze({ value: 30, label: 'Helical 30°' }),
  ]),
})

/** @param {Record<string, any>} params */
function spurName(params) {
  const style = params.herringbone === true ? 'Herringbone' : params.helixAngleDeg > 0 ? 'Helical' : 'Spur'
  return `${style} gear ${params.teeth}T`
}

/**
 * The Library row of each gear recipe, in `ui-057`'s own terms: what it is called, what a
 * drag places, and what a placed one is numbered from.
 *
 * @type {Readonly<Record<string, Readonly<OpUi>>>}
 */
export const GEAR_UI = Object.freeze({
  'gear.spur': row(
    'Spur gear',
    { teeth: 24, moduleMm: 2, pressureAngleDeg: 20, thicknessMm: 8, helixAngleDeg: 0, boreMm: 8 },
    spurName,
    { choice: TOOTH_STYLE }
  ),
  'gear.ring': row(
    'Internal (ring) gear',
    { teeth: 48, moduleMm: 2, pressureAngleDeg: 20, thicknessMm: 8, rimThicknessMm: 8 },
    (p) => `Ring gear ${p.teeth}T`
  ),
  'gear.rack': row('Rack', { teeth: 12, moduleMm: 2, pressureAngleDeg: 20, heightMm: 6, thicknessMm: 8 }, (p) => `Rack ${p.teeth}T`),
  'gear.bevel': row(
    'Bevel gear',
    { teeth: 20, mateTeeth: 20, moduleMm: 2, pressureAngleDeg: 20, shaftAngleDeg: 90, faceWidthMm: 8, boreMm: 6 },
    (p) => `Bevel gear ${p.teeth}T`
  ),
  'gear.worm': row(
    'Worm',
    { starts: 1, moduleMm: 2, pressureAngleDeg: 20, pitchDiameterMm: 16, lengthMm: 24, boreMm: 5 },
    (p) => `Worm ${p.starts}-start`
  ),
  'gear.wormWheel': row(
    'Worm wheel',
    { teeth: 30, starts: 1, moduleMm: 2, pressureAngleDeg: 20, wormPitchDiameterMm: 16, faceWidthMm: 10, boreMm: 8 },
    (p) => `Worm wheel ${p.teeth}T`
  ),
  'gear.pair': row(
    'Gear pair',
    { driveTeeth: 24, pinionTeeth: 18, moduleMm: 2, pressureAngleDeg: 20, thicknessMm: 8, driveBoreMm: 8, pinionBoreMm: 5 },
    (p) => `Gear pair ${p.driveTeeth}:${p.pinionTeeth}`
  ),
  'gear.bevelPair': row(
    'Bevel pair',
    { driveTeeth: 24, pinionTeeth: 18, moduleMm: 2, pressureAngleDeg: 20, shaftAngleDeg: 90, faceWidthMm: 8, driveBoreMm: 6, pinionBoreMm: 5 },
    (p) => `Bevel pair ${p.driveTeeth}:${p.pinionTeeth}`
  ),
  'gear.wormPair': row(
    'Worm pair',
    {
      starts: 1,
      wheelTeeth: 30,
      moduleMm: 2,
      pressureAngleDeg: 20,
      wormPitchDiameterMm: 16,
      wormLengthMm: 24,
      faceWidthMm: 10,
      wormBoreMm: 5,
      wheelBoreMm: 8,
    },
    (p) => `Worm pair ${p.wheelTeeth}:${p.starts}`
  ),
  'gear.planetary': row('Planetary gear set', { ...PLANETARY_DEFAULTS }, (p) => `Planetary set ${p.sunTeeth}:${p.planetTeeth}`),
})
