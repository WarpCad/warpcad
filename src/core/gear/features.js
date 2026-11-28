// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **Shaft & hub** features of a placed gear (TODO/ui-057 over TODO/core-048): which a
 * gear takes, what each one currently is, and what turning one on writes. The params are
 * nested objects the recipe validates (`./hub.js`); this module only describes them.
 *
 * Framework-free: no Vue, no DOM. It runs a recipe's expansion (records only, no geometry)
 * to choose a starting value that builds.
 *
 * @module core/gear/features
 */

import { bevel } from '../kernel/recipes/gear.bevel.js'
import { spur } from '../kernel/recipes/gear.spur.js'
import { wormWheel } from '../kernel/recipes/gear.wormWheel.js'
import { nutSpecs } from '../kernel/tables/nut-specs.js'
import { GEAR_STRUCTURED_PARAMS, reconcileGearEdit } from './catalogue.js'
import { gearDimensions } from './dimensions.js'
import { metricFitDiameterMm } from '../kernel/tables/screw-specs.js'

/**
 * @typedef {object} ShaftField
 * @property {string} key The property inside the feature's object; `''` when the feature is
 *   itself the value (`dFlatMm`).
 * @property {string} label
 * @property {'number' | 'choice'} kind
 * @property {'mm' | 'deg' | ''} unit
 * @property {any} value What the gear builds with now, a default filled in.
 * @property {{ value: any, label: string }[]} [options]
 */

/**
 * @typedef {object} ShaftFeature
 * @property {string} key The record param.
 * @property {string} label
 * @property {boolean} on
 * @property {ShaftField[]} fields Empty while off.
 */

/**
 * @typedef {object} ShaftGroup
 * @property {'' | 'close' | 'loose'} boreFit `''` is the plain bore.
 * @property {number} boreAngleDeg
 * @property {ShaftFeature[]} features
 */

/** @type {Readonly<Record<string, (params: Record<string, unknown>) => unknown>>} */
const RECIPES = Object.freeze({ 'gear.spur': spur, 'gear.wormWheel': wormWheel, 'gear.bevel': bevel })

const choice = (/** @type {readonly [any, string][]} */ pairs) => pairs.map(([value, label]) => ({ value, label }))

const SIDES = choice([['top', 'Top'], ['bottom', 'Bottom']])
const HUB_SIDES = choice([['top', 'Top'], ['bottom', 'Bottom'], ['both', 'Both']])
const FITS = choice([['close', 'Close'], ['loose', 'Loose']])
const YES_NO = choice([[false, 'No'], [true, 'Yes']])

const metricNuts = () => Object.keys(nutSpecs).filter((key) => key.startsWith('m'))
const screwSizes = () => metricNuts().filter((key) => metricFitDiameterMm(key) !== undefined)
const sizeOptions = (/** @type {string[]} */ sizes) => sizes.map((size) => ({ value: size, label: size.toUpperCase() }))

/**
 * @param {string} key
 * @param {string} label
 * @param {'mm' | 'deg' | ''} [unit]
 * @param {number} [fallback]
 */
const num = (key, label, unit = 'mm', fallback = undefined) => ({ key, label, kind: /** @type {const} */ ('number'), unit, fallback })
/** @param {string} key @param {string} label @param {() => { value: any, label: string }[]} options @param {any} [fallback] */
const pick = (key, label, options, fallback = undefined) => ({ key, label, kind: /** @type {const} */ ('choice'), unit: /** @type {const} */ (''), options, fallback })

/** Each feature's label and the fields of its object; defaults are `./hub.js`'s own. */
const FEATURES = Object.freeze({
  dFlatMm: { label: 'D-flat', fields: [num('', 'Flat depth')] },
  keywayMm: { label: 'Keyway', fields: [num('width', 'Keyway width'), num('depth', 'Keyway depth')] },
  nutTrap: {
    label: 'Nut trap',
    fields: [
      pick('spec', 'Nut', () => sizeOptions(metricNuts())),
      pick('shape', 'Nut shape', () => choice([['hex', 'Hex'], ['square', 'Square']]), 'hex'),
      pick('side', 'Nut face', () => SIDES, 'top'),
      pick('fit', 'Nut fit', () => FITS, 'close'),
    ],
  },
  hub: {
    label: 'Hub',
    fields: [num('diameterMm', 'Hub diameter'), num('lengthMm', 'Hub length'), pick('side', 'Hub face', () => HUB_SIDES, 'top')],
  },
  setScrew: {
    label: 'Set screw',
    fields: [
      pick('spec', 'Screw', () => sizeOptions(screwSizes())),
      num('angleDeg', 'Screw angle', 'deg', 0),
      pick('nutTrap', 'Trapped nut', () => YES_NO, false),
    ],
  },
  lighteningHoles: {
    label: 'Lightening holes',
    fields: [num('count', 'Holes', ''), num('diameterMm', 'Hole diameter'), num('onRadiusMm', 'On radius')],
  },
})

/**
 * @param {string} op
 * @param {Record<string, any>} params The record's params, any bindings already resolved.
 * @returns {ShaftGroup | null} `null` for a gear with no shaft features, or not a gear.
 */
export function shaftFeaturesOf(op, params) {
  const keys = GEAR_STRUCTURED_PARAMS[op]
  // A planetary set's sun features are prefixed params this group does not draw.
  if (keys === undefined || !Object.hasOwn(RECIPES, op)) return null
  return {
    boreFit: params.boreFit ?? '',
    boreAngleDeg: params.boreAngleDeg ?? 0,
    features: Object.entries(FEATURES)
      .filter(([key]) => keys.includes(key))
      .map(([key, feature]) => {
        // A bevel's hub and nut trap are always behind its large end (TODO/core-087).
        const fields = op === 'gear.bevel' ? feature.fields.filter((field) => field.key !== 'side') : feature.fields
        const value = params[key]
        const on = value !== undefined
        return {
          key,
          label: feature.label,
          on,
          fields: !on
            ? []
            : fields.map((field) => ({
                key: field.key,
                label: field.label,
                kind: field.kind,
                unit: field.unit,
                value: (field.key === '' ? value : value?.[field.key]) ?? field.fallback,
                ...('options' in field ? { options: field.options() } : {}),
              })),
        }
      }),
  }
}

const half = (/** @type {number} */ value) => Math.max(0.5, Math.round(value * 2) / 2)

/**
 * Starting values to try for a feature, the most ordinary first.
 *
 * @param {string} key
 * @param {Record<string, any>} params
 * @returns {unknown[]}
 */
function candidates(key, params) {
  const bore = typeof params.boreMm === 'number' ? params.boreMm : 0
  if (key === 'dFlatMm') return [half(bore / 8), 0.5, 0.25]
  if (key === 'keywayMm') {
    return [
      { width: half(bore / 4), depth: half(bore / 8) },
      { width: 1, depth: 0.5 },
      { width: 0.5, depth: 0.25 },
    ]
  }
  if (key === 'hub') {
    // A bevel's Hub length is the length the Hub takes over (TODO/core-087).
    const lengths = params.hubLengthMm > 0 ? [params.hubLengthMm, 8, 5] : [8, 5]
    return [2 * bore, bore + 8, bore + 6, bore + 4, bore + 2.5]
      .filter((diameterMm) => diameterMm > 0)
      .flatMap((diameterMm) => lengths.map((lengthMm) => ({ diameterMm, lengthMm })))
  }
  if (key === 'nutTrap') return metricNuts().map((spec) => ({ spec }))
  if (key === 'setScrew') return ['m3', 'm2.5', 'm2', 'm4'].filter((size) => screwSizes().includes(size)).map((spec) => ({ spec }))
  if (key === 'lighteningHoles') {
    // Between whatever is at the centre and the root circle.
    const teeth = /** @type {number} */ (params.teeth)
    const rootMm = gearDimensions({ teeth, moduleMm: params.moduleMm }).rootRadiusMm - params.moduleMm
    const innerMm = Math.max(bore / 2, (params.hub?.diameterMm ?? 0) / 2)
    return [0.5, 0.4, 0.3, 0.2].flatMap((share) =>
      [6, 5, 4, 3].map((count) => ({
        count,
        diameterMm: Math.round((rootMm - innerMm) * share * 2) / 2,
        onRadiusMm: Math.round((rootMm + innerMm)) / 2,
      }))
    )
  }
  return []
}

/**
 * What turning `key` on writes: the first ordinary value the gear can be built with. When
 * none builds (a set screw with no hub), the first one refused for something other than its
 * own size, else the first of all — so the edit is refused with the reason that matters (a
 * nut trap on the set screw's face, not "M1.6 is too small") rather than silently doing
 * nothing.
 *
 * @param {string} op
 * @param {Record<string, any>} params The record's params, any bindings already resolved.
 * @param {string} key
 * @returns {unknown}
 */
export function featureDefault(op, params, key) {
  const options = candidates(key, params)
  const recipe = RECIPES[op]
  let telling
  for (const value of options) {
    try {
      recipe(reconcileGearEdit({ ...params, [key]: value }, [key]))
      return value
    } catch (refusal) {
      if (/** @type {{ param?: string }} */ (refusal).param !== `${key}.spec`) telling ??= value
    }
  }
  return telling ?? options[0]
}
