// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The derived numbers of a placed gear — pitch, outside and root diameters, centre distance,
 * ratio — and its warnings, as the Inspector reads them out (TODO/ui-057). Every number
 * comes from the same dimension functions the recipes build from; nothing is worked out in a
 * component.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/gear/readouts
 */

import { formatMmValue } from '../units.js'
import { bevelGearDimensions } from './bevel.js'
import { canonicalGearParams } from './catalogue.js'
import { gearDimensions } from './dimensions.js'
import { ringGearDimensions } from './internal.js'
import { centerDistanceMm } from './mesh.js'
import { planetaryCarrier, planetaryCarrierSizes, planetaryDimensions, planetaryGears } from './planetary.js'
import { rackDimensions } from './rack.js'
import { wormDimensions, wormWheelDimensions } from './worm.js'

/**
 * @typedef {object} GearReadout
 * @property {string} key
 * @property {string} label
 * @property {string} value Formatted, unit included.
 * @property {number} [mm] The unrounded millimetres, for a length.
 */

/**
 * @typedef {object} GearReadouts
 * @property {GearReadout[]} rows
 * @property {string[]} warnings Sentences safe to show as they are.
 * @property {'thread' | 'hinge'} [prefix] Names the rows' test ids; a gear's have none.
 */

/** @param {string} key @param {string} label @param {number} mm @returns {GearReadout} */
const length = (key, label, mm) => ({ key, label, value: `${formatMmValue(mm)} mm`, mm })

/** @param {string} key @param {string} label @param {number} deg @returns {GearReadout} */
const angle = (key, label, deg) => ({ key, label, value: `${Math.round(deg * 100) / 100}°` })

/** @param {number} a @param {number} b */
const ratioOf = (a, b) => ({ key: 'ratio', label: 'Ratio', value: `${a} : ${b} (${Math.round((a / b) * 1000) / 1000} : 1)` })

/**
 * @param {import('./dimensions.js').GearDimensions} dims
 * @returns {GearReadout[]}
 */
const circles = (dims) => [
  length('pitchDiameter', 'Pitch Ø', dims.pitchDiameterMm),
  length('outsideDiameter', 'Outside Ø', 2 * dims.outsideRadiusMm),
  length('rootDiameter', 'Root Ø', 2 * dims.rootRadiusMm),
]

/**
 * @param {{ undercut: boolean, minTeethWithoutUndercut: number }} dims
 * @param {string} [who] `'Pinion'` on a pair.
 * @returns {string[]}
 */
function undercutWarning(dims, who) {
  if (!dims.undercut) return []
  const fewest = Math.ceil(dims.minTeethWithoutUndercut)
  return [
    `Undercut${who ? ` on the ${who}` : ''}: below ${fewest} teeth at this pressure angle the cutter thins the tooth root. ` +
      'Add teeth or raise the pressure angle.',
  ]
}

/**
 * One gear's `gearDimensions` params out of a pair's.
 *
 * @param {Record<string, any>} params
 * @param {'drive' | 'pinion'} role
 */
const pairGear = (params, role) => ({
  teeth: params[`${role}Teeth`],
  moduleMm: params.moduleMm,
  pressureAngleDeg: params.pressureAngleDeg,
  helixAngleDeg: params.helixAngleDeg,
  thicknessMm: params.thicknessMm,
  profileShift: params[`${role}ProfileShift`],
  clearanceMm: params.clearanceMm,
  // The pair's play is shared between its gears, as the recipe shares it.
  backlashMm: params.backlashMm,
  herringbone: params.herringbone,
  handedness: role === 'drive' ? (params.handedness ?? 'right') : params.handedness === 'left' ? 'right' : 'left',
})

/** @param {number} value A drive ratio's size, to three decimals. */
const turns = (value) => `${Math.round(Math.abs(value) * 1000) / 1000} : 1`

/** @param {number[]} counts `[2, 3, 4]` as `2, 3 or 4`. */
const countList = (counts) =>
  counts.length <= 1 ? counts.join('') : `${counts.slice(0, -1).join(', ')} or ${counts[counts.length - 1]}`

/**
 * A planetary set whole, or one of its parts (TODO/core-049).
 *
 * @param {any} params
 * @param {string | undefined} part `sun`, `planet-N`, `ring`, `carrier` or `pins`.
 * @returns {GearReadouts}
 */
function planetaryReadouts(params, part) {
  const set = planetaryDimensions(params)
  const gears = planetaryGears(params, set.ringTeeth)
  const sun = gearDimensions(/** @type {any} */ (gears.sun))
  const planet = gearDimensions(/** @type {any} */ (gears.planet))
  const { kind: _kind, ...ringParams } = gears.ring
  const ring = ringGearDimensions(/** @type {any} */ (ringParams))
  if (part === 'sun') return { rows: circles(sun), warnings: undercutWarning(sun) }
  if (part?.startsWith('planet-')) return { rows: circles(planet), warnings: undercutWarning(planet) }
  if (part === 'ring') {
    return {
      rows: [
        length('pitchDiameter', 'Pitch Ø', ring.pitchDiameterMm),
        length('insideDiameter', 'Inside Ø (tooth tips)', 2 * ring.tipRadiusMm),
        length('outsideDiameter', 'Outside Ø (rim)', ring.rimOuterDiameterMm),
      ],
      warnings: [],
    }
  }
  if (part === 'carrier' || part === 'pins') {
    const carrier = planetaryCarrier(params, planetaryCarrierSizes(gears, set.carrierRadiusMm))
    return {
      rows:
        part === 'pins'
          ? [length('pinDiameter', 'Pin Ø', carrier.pinDiameterMm), length('pinLength', 'Pin length', carrier.pinLengthMm)]
          : [
              length('plateDiameter', 'Plate Ø', 2 * carrier.plateRadiusMm),
              length('plateThickness', 'Plate thickness', carrier.plateThicknessMm),
              length('pinBore', 'Pin hole Ø', carrier.pinBoreMm),
            ],
      warnings: [],
    }
  }
  return {
    rows: [
      { key: 'ringTeeth', label: 'Ring teeth', value: `${set.ringTeeth}` },
      length('carrierRadius', 'Planet circle radius', set.carrierRadiusMm),
      length('outsideDiameter', 'Outside Ø (rim)', ring.rimOuterDiameterMm),
      { key: 'ratioRingFixed', label: 'Ring held (sun drives carrier)', value: turns(set.ratios.ringFixed) },
      { key: 'ratioCarrierFixed', label: 'Carrier held (sun drives ring)', value: `${turns(set.ratios.carrierFixed)}, reversed` },
      { key: 'ratioSunFixed', label: 'Sun held (ring drives carrier)', value: turns(set.ratios.sunFixed) },
      { key: 'planetCounts', label: 'Planet counts that fit', value: countList(set.validPlanetCounts) },
    ],
    warnings: [...undercutWarning(sun, 'sun'), ...undercutWarning(planet, 'planets')],
  }
}

/** @type {Readonly<Record<string, (params: any, part: string | undefined) => GearReadouts>>} */
const READERS = Object.freeze({
  'gear.planetary': planetaryReadouts,
  'gear.spur': (params) => {
    const dims = gearDimensions(params)
    return { rows: circles(dims), warnings: undercutWarning(dims) }
  },
  'gear.ring': (params) => {
    const dims = ringGearDimensions(params)
    return {
      rows: [
        length('pitchDiameter', 'Pitch Ø', dims.pitchDiameterMm),
        length('insideDiameter', 'Inside Ø (tooth tips)', 2 * dims.tipRadiusMm),
        length('rootDiameter', 'Root Ø', 2 * dims.rootRadiusMm),
        length('outsideDiameter', 'Outside Ø (rim)', dims.rimOuterDiameterMm),
        { key: 'maxPinion', label: 'Largest pinion', value: `${dims.maxPinionTeeth} teeth` },
      ],
      warnings: [],
    }
  },
  'gear.rack': (params) => {
    const dims = rackDimensions(params)
    return {
      rows: [
        length('circularPitch', 'Tooth spacing', dims.circularPitchMm),
        length('length', 'Length', dims.lengthMm),
        length('overallHeight', 'Overall height', dims.tipYMm - dims.backYMm),
      ],
      warnings: [],
    }
  },
  'gear.bevel': (params) => {
    const dims = bevelGearDimensions(params)
    return {
      rows: [
        length('pitchDiameter', 'Pitch Ø', dims.pitchDiameterMm),
        length('outsideDiameter', 'Outside Ø', 2 * dims.outsideRadiusMm),
        length('rootDiameter', 'Root Ø', 2 * dims.rootRadiusMm),
        angle('pitchConeAngle', 'Pitch cone angle', dims.pitchConeAngleDeg),
        ratioOf(params.mateTeeth, params.teeth),
      ],
      warnings: [],
    }
  },
  'gear.worm': (params) => {
    const dims = wormDimensions(params)
    return {
      rows: [
        length('pitchDiameter', 'Pitch Ø', dims.pitchDiameterMm),
        length('outsideDiameter', 'Outside Ø', 2 * dims.tipRadiusMm),
        length('rootDiameter', 'Root Ø', 2 * dims.rootRadiusMm),
        length('lead', 'Lead', dims.leadMm),
        angle('leadAngle', 'Lead angle', dims.leadAngleDeg),
        { key: 'selfLocking', label: 'Self-locking', value: dims.selfLocking ? 'Likely' : 'No' },
      ],
      warnings: [],
    }
  },
  'gear.wormWheel': (params) => {
    const dims = wormWheelDimensions(params)
    return {
      rows: [
        length('pitchDiameter', 'Pitch Ø', dims.pitchDiameterMm),
        length('centreDistance', 'Centre distance to worm', dims.centerDistanceMm),
        { key: 'ratio', label: 'Ratio', value: `${params.teeth} : ${params.starts}` },
        angle('helixAngle', 'Tooth helix angle', dims.helixAngleDeg),
      ],
      warnings: dims.warnings.includes('wheel-undercut')
        ? [`Undercut: below ${dims.minTeethWithoutUndercut} teeth the wheel’s tooth roots are thinned. Add teeth.`]
        : [],
    }
  },
  'gear.pair': (params, part) => {
    if (part === 'drive' || part === 'pinion') {
      const dims = gearDimensions(pairGear(params, part))
      return { rows: circles(dims), warnings: undercutWarning(dims) }
    }
    const drive = pairGear(params, 'drive')
    const pinion = pairGear(params, 'pinion')
    const driveDims = gearDimensions(drive)
    const pinionDims = gearDimensions(pinion)
    return {
      rows: [
        length('centreDistance', 'Centre distance', centerDistanceMm(drive, pinion)),
        ratioOf(params.driveTeeth, params.pinionTeeth),
        length('drivePitchDiameter', 'Drive pitch Ø', driveDims.pitchDiameterMm),
        length('pinionPitchDiameter', 'Pinion pitch Ø', pinionDims.pitchDiameterMm),
      ],
      warnings: [...undercutWarning(driveDims, 'drive'), ...undercutWarning(pinionDims, 'pinion')],
    }
  },
  'gear.bevelPair': (params, part) => {
    const of = (/** @type {'drive' | 'pinion'} */ role) =>
      bevelGearDimensions({
        ...params,
        teeth: params[`${role}Teeth`],
        mateTeeth: params[role === 'drive' ? 'pinionTeeth' : 'driveTeeth'],
      })
    if (part === 'drive' || part === 'pinion') {
      const dims = of(part)
      return {
        rows: [
          length('pitchDiameter', 'Pitch Ø', dims.pitchDiameterMm),
          length('outsideDiameter', 'Outside Ø', 2 * dims.outsideRadiusMm),
          angle('pitchConeAngle', 'Pitch cone angle', dims.pitchConeAngleDeg),
        ],
        warnings: [],
      }
    }
    return {
      rows: [
        ratioOf(params.driveTeeth, params.pinionTeeth),
        length('drivePitchDiameter', 'Drive pitch Ø', of('drive').pitchDiameterMm),
        length('pinionPitchDiameter', 'Pinion pitch Ø', of('pinion').pitchDiameterMm),
        angle('driveConeAngle', 'Drive pitch cone angle', of('drive').pitchConeAngleDeg),
        angle('pinionConeAngle', 'Pinion pitch cone angle', of('pinion').pitchConeAngleDeg),
      ],
      warnings: [],
    }
  },
  'gear.wormPair': (params, part) => {
    const wheel = wormWheelDimensions({ ...params, teeth: params.wheelTeeth })
    const worm = wormDimensions({ ...params, pitchDiameterMm: params.wormPitchDiameterMm })
    const wormRow = length('wormPitchDiameter', 'Worm pitch Ø', worm.pitchDiameterMm)
    const wheelRow = length('wheelPitchDiameter', 'Wheel pitch Ø', wheel.pitchDiameterMm)
    if (part === 'worm') return { rows: [wormRow, angle('leadAngle', 'Lead angle', worm.leadAngleDeg)], warnings: [] }
    if (part === 'wheel') return { rows: [wheelRow], warnings: [] }
    return {
      rows: [
        length('centreDistance', 'Centre distance', wheel.centerDistanceMm),
        { key: 'ratio', label: 'Ratio', value: `${params.wheelTeeth} : ${params.starts}` },
        wormRow,
        wheelRow,
      ],
      warnings: wheel.warnings.includes('wheel-undercut')
        ? [`Undercut: below ${wheel.minTeethWithoutUndercut} teeth the wheel’s tooth roots are thinned. Add teeth.`]
        : [],
    }
  },
})

/**
 * @param {string} op
 * @param {Record<string, any>} params The record's params, any bindings already resolved.
 * @param {string} [part] A selected part of a pair (`drive`, `pinion`, `worm`, `wheel`) or of a
 *   planetary set (`sun`, `planet-N`, `ring`, `carrier`, `pins`).
 * @returns {GearReadouts | null} `null` for anything that is not a gear, and for params no
 *   gear can be made from (the History row says why; the panel just shows no numbers).
 */
export function gearReadouts(op, params, part = undefined) {
  const read = READERS[op]
  if (read === undefined) return null
  try {
    // A record may use V1's names (`circularPitch`); read it as the recipe does.
    return read(canonicalGearParams(op, params), part)
  } catch {
    return null
  }
}
