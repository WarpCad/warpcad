// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the app knows about each hinge beyond building it (TODO/core-095): the four Library rows
 * and the Inspector's fields, grouped and labelled, with which fields apply to which pin. The
 * Library section and the Inspector are the follow-up task, which reads all of this from here,
 * as threads read `../thread/catalogue.js`, so no component names a hinge param.
 *
 * A field that does not apply to the record's `pin` (a bolt size on a print-in-place hinge) is
 * absent from {@link hingeFieldsFor}, not shown disabled.
 *
 * Framework-free and kernel-free.
 *
 * @module core/hinge/catalogue
 */

import {
  BOLT_FITS,
  BOLT_TYPES,
  BORE_SHAPES,
  CLEVIS_BASES,
  HEAD_STYLES,
  HINGE_BOLT_SIZES,
  HINGE_OPS,
  LEAF_ALIGNS,
  NUT_STYLES,
  NUT_TYPES,
  PIN_KINDS,
  PIN_STYLES,
  PLAIN_WASHERS,
  SPRING_WASHERS,
  WASHER_SIDES,
  hingeDimensions,
} from './dimensions.js'
import { fastenerSpecs } from '../kernel/tables/fastener-specs.js'

export { HINGE_OPS }

/** The Inspector's groups, in order. */
export const HINGE_GROUPS = Object.freeze(['Type', 'Size', 'Leaves', 'Lugs', 'Clearances', 'Hardware', 'Pose'])

/**
 * @typedef {object} HingeField
 * @property {string} param
 * @property {string} label
 * @property {string} group One of {@link HINGE_GROUPS}.
 * @property {'enum' | 'number' | 'integer'} kind `integer` is a count, never millimetres.
 * @property {'mm' | 'deg'} [unit]
 * @property {readonly { value: string, label: string }[]} [options]
 * @property {readonly ('hinge.butt' | 'hinge.clevis')[]} ops
 * @property {(dims: import('./dimensions.js').HingeDimensions) => boolean} [when] Applies only when this is true.
 * @property {string} description For the Assistant's tool description and a tooltip.
 */

/**
 * @param {readonly string[]} values
 * @param {Record<string, string>} labels
 */
const options = (values, labels) => Object.freeze(values.map((value) => Object.freeze({ value, label: labels[value] ?? value })))

const BOTH = Object.freeze(/** @type {const} */ (['hinge.butt', 'hinge.clevis']))
const BUTT = Object.freeze(/** @type {const} */ (['hinge.butt']))
const CLEVIS = Object.freeze(/** @type {const} */ (['hinge.clevis']))

/** @param {import('./dimensions.js').HingeDimensions} d */
const printed = (d) => d.pin === 'printInPlace'
/** @param {import('./dimensions.js').HingeDimensions} d */
const bolted = (d) => d.pin === 'bolt'

/**
 * Every hinge field, in Inspector order.
 *
 * @type {readonly HingeField[]}
 */
export const HINGE_FIELDS = Object.freeze([
  { param: 'pin', label: 'Pin', group: 'Type', kind: 'enum', ops: BOTH, options: options(PIN_KINDS, { printInPlace: 'Print-in-place', bolt: 'Bolt', rod: 'Bought rod' }), description: 'What the halves turn on: a pin printed in place, a bolt, or a bought rod.' },
  { param: 'pinStyle', label: 'Pin style', group: 'Type', kind: 'enum', ops: BOTH, when: printed, options: options(PIN_STYLES, { captive: 'Captive pin', cone: 'Cones' }), description: 'Captive: a pin fused to side A through a bore in side B. Cones: each knuckle face carries a cone in a socket on its neighbour.' },
  { param: 'lengthMm', label: 'Length', group: 'Size', kind: 'number', unit: 'mm', ops: BUTT, description: 'Overall length along the hinge axis.' },
  { param: 'knuckles', label: 'Knuckles', group: 'Size', kind: 'integer', ops: BUTT, description: 'How many knuckles both leaves have together, a whole number of 2 or more (not millimetres). 3 or 5 is usual.' },
  { param: 'knuckleDiameterMm', label: 'Knuckle Ø', group: 'Size', kind: 'number', unit: 'mm', ops: BOTH, description: 'Outside diameter of each knuckle or lug.' },
  { param: 'leafWidthMm', label: 'Leaf width', group: 'Leaves', kind: 'number', unit: 'mm', ops: BUTT, description: 'From the hinge axis to the leaf’s outer edge.' },
  { param: 'leafThicknessMm', label: 'Leaf thickness', group: 'Leaves', kind: 'number', unit: 'mm', ops: BUTT, description: 'Thickness of each leaf.' },
  { param: 'leafAlign', label: 'Leaf position', group: 'Leaves', kind: 'enum', ops: BUTT, options: options(LEAF_ALIGNS, { tangent: 'Flush with knuckles', centred: 'Centred on axis' }), description: 'Tangent: the mounting face is flush with the knuckles. Centred: the axis is in the leaf’s mid-plane.' },
  { param: 'leafHoles', label: 'Screw holes', group: 'Leaves', kind: 'enum', ops: BUTT, options: options(['none', ...Object.keys(fastenerSpecs.flat)], { none: 'None' }), description: 'Countersunk screw holes for a flat-head screw size, or none for unioning.' },
  { param: 'leafHoleCount', label: 'Holes per leaf', group: 'Leaves', kind: 'integer', ops: BUTT, when: (d) => d.leaf?.holes != null, description: 'Screw holes in each leaf, a whole number.' },
  { param: 'lugLengthMm', label: 'Lug length', group: 'Lugs', kind: 'number', unit: 'mm', ops: CLEVIS, description: 'From the hinge axis to the lug’s base.' },
  { param: 'clevisLugThicknessMm', label: 'Clevis lug thickness', group: 'Lugs', kind: 'number', unit: 'mm', ops: CLEVIS, description: 'Thickness of each of the clevis’s two lugs along the axis.' },
  { param: 'tangThicknessMm', label: 'Tang thickness', group: 'Lugs', kind: 'number', unit: 'mm', ops: CLEVIS, description: 'Thickness of the single tang between the lugs.' },
  { param: 'clevisBase', label: 'Clevis base', group: 'Lugs', kind: 'enum', ops: CLEVIS, options: options(CLEVIS_BASES, { plate: 'Plate', none: 'None' }), description: 'Plate: a bridge joining the two lugs at their base. None: each lug is unioned to a body on its own.' },
  { param: 'baseThicknessMm', label: 'Base thickness', group: 'Lugs', kind: 'number', unit: 'mm', ops: CLEVIS, when: (d) => d.lug?.base === 'plate', description: 'Thickness of the base plate.' },
  { param: 'pinDiameterMm', label: 'Pin Ø', group: 'Clearances', kind: 'number', unit: 'mm', ops: BOTH, when: printed, description: 'The printed pin’s diameter, or a cone’s base diameter.' },
  { param: 'radialClearanceMm', label: 'Radial clearance', group: 'Clearances', kind: 'number', unit: 'mm', ops: BOTH, when: printed, description: 'Gap per side between the printed pin and its bore.' },
  { param: 'axialClearanceMm', label: 'Knuckle gap', group: 'Clearances', kind: 'number', unit: 'mm', ops: BOTH, description: 'Gap along the axis between neighbouring knuckles of opposite sides.' },
  { param: 'bore', label: 'Bore shape', group: 'Clearances', kind: 'enum', ops: BOTH, when: (d) => d.printInPlace?.style === 'captive', options: options(BORE_SHAPES, { teardrop: 'Teardrop', round: 'Round' }), description: 'Teardrop: a 45° point on top so a horizontal bore prints without sagging.' },
  { param: 'coneAngleDeg', label: 'Cone angle', group: 'Clearances', kind: 'number', unit: 'deg', ops: BOTH, when: (d) => d.printInPlace?.style === 'cone', description: 'Angle between a cone’s flank and the axis. 45° prints without support.' },
  { param: 'rodDiameterMm', label: 'Rod Ø', group: 'Hardware', kind: 'number', unit: 'mm', ops: BOTH, when: (d) => d.pin === 'rod', description: 'Diameter of the bought rod.' },
  { param: 'boltSize', label: 'Bolt', group: 'Hardware', kind: 'enum', ops: BOTH, when: bolted, options: options(HINGE_BOLT_SIZES, Object.fromEntries(HINGE_BOLT_SIZES.map((s) => [s, s.toUpperCase()]))), description: 'Metric bolt size.' },
  { param: 'boltType', label: 'Bolt head', group: 'Hardware', kind: 'enum', ops: BOTH, when: bolted, options: options(BOLT_TYPES, { socket: 'Socket cap', hex: 'Hex' }), description: 'Socket cap or hex head (hex from M10).' },
  { param: 'fit', label: 'Fit', group: 'Hardware', kind: 'enum', ops: BOTH, when: (d) => d.pin !== 'printInPlace', options: options(BOLT_FITS, { close: 'Close', loose: 'Loose' }), description: 'Bore size for the bolt or rod, from the fastener table.' },
  { param: 'head', label: 'Head', group: 'Hardware', kind: 'enum', ops: BOTH, when: bolted, options: options(HEAD_STYLES, { counterbore: 'Counterbored', proud: 'Proud' }), description: 'Counterbored: the head and its washers sink flush. Proud: the head stands outside.' },
  { param: 'nutStyle', label: 'Nut', group: 'Hardware', kind: 'enum', ops: BOTH, when: bolted, options: options(NUT_STYLES, { trap: 'Trap', proud: 'Proud', insert: 'Heat-set insert', selfTap: 'Self-tapping' }), description: 'Trap: a hex pocket holds the nut so the bolt tightens from the head. Proud: the nut stands outside.' },
  { param: 'nutType', label: 'Nut type', group: 'Hardware', kind: 'enum', ops: BOTH, when: (d) => d.bolt?.nut != null, options: options(NUT_TYPES, { hex: 'Hex', nyloc: 'Nyloc' }), description: 'Hex, or nyloc (ISO 10511), which does not back off as the pivot turns.' },
  { param: 'insertDiameterMm', label: 'Insert hole Ø', group: 'Hardware', kind: 'number', unit: 'mm', ops: BOTH, when: (d) => d.bolt?.insert != null, description: 'Hole for the heat-set insert.' },
  { param: 'insertDepthMm', label: 'Insert depth', group: 'Hardware', kind: 'number', unit: 'mm', ops: BOTH, when: (d) => d.bolt?.insert != null, description: 'Depth of the insert hole.' },
  { param: 'springWasher', label: 'Spring washer', group: 'Hardware', kind: 'enum', ops: BOTH, when: bolted, options: options(SPRING_WASHERS, { none: 'None', split: 'Split (DIN 127 B)', disc: 'Disc spring (DIN 2093)' }), description: 'Keeps preload on the stack as the plastic creeps.' },
  { param: 'springWasherAt', label: 'Spring washer at', group: 'Hardware', kind: 'enum', ops: BOTH, when: (d) => d.bolt != null && d.bolt.springWasher !== 'none', options: options(WASHER_SIDES, { head: 'Head', nut: 'Nut' }), description: 'Which end of the bolt the spring washer sits at.' },
  { param: 'plainWashers', label: 'Plain washers', group: 'Hardware', kind: 'enum', ops: BOTH, when: bolted, options: options(PLAIN_WASHERS, { none: 'None', head: 'At head', nut: 'At nut', both: 'Both' }), description: 'ISO 7089 plain washers against the print.' },
  { param: 'angleDeg', label: 'Pose', group: 'Pose', kind: 'number', unit: 'deg', ops: BOTH, description: 'The angle side B is shown at, to check clearance. 0° is flat open. Never changes either half.' },
])

/**
 * The choices that decide whether a hinge field applies (`TODO/core-115`): none for a field
 * every hinge has, otherwise the hinge's other choices (its pin, nut and washers).
 *
 * @param {string} param
 * @returns {string[]}
 */
export function hingeChoiceDependencies(param) {
  if (HINGE_FIELDS.every((field) => field.param !== param || field.when === undefined)) return []
  return HINGE_FIELDS.filter((field) => field.kind === 'enum' && field.param !== param).map((field) => field.param)
}

/**
 * The fields that apply to a record, each with the value it builds with.
 *
 * @param {'hinge.butt' | 'hinge.clevis'} op
 * @param {Record<string, unknown>} params
 * @returns {{ field: HingeField, value: unknown }[]} Empty when the record cannot be built.
 */
export function hingeFieldsFor(op, params) {
  /** @type {import('./dimensions.js').HingeDimensions} */
  let dims
  try {
    dims = hingeDimensions(op, params)
  } catch {
    return []
  }
  return HINGE_FIELDS.filter((field) => field.ops.includes(op) && (field.when === undefined || field.when(dims))).map((field) => ({ field, value: dims.params[field.param] }))
}

/**
 * The four Library rows, in order: each op and the params its drag places.
 *
 * @type {readonly { label: string, op: 'hinge.butt' | 'hinge.clevis', params: Readonly<Record<string, unknown>> }[]}
 */
export const HINGE_LIBRARY_ROWS = Object.freeze([
  Object.freeze({ label: 'Print-in-place hinge', op: 'hinge.butt', params: Object.freeze({ pin: 'printInPlace' }) }),
  Object.freeze({ label: 'Bolted hinge', op: 'hinge.butt', params: Object.freeze({ pin: 'bolt' }) }),
  Object.freeze({ label: 'Bolted clevis pivot', op: 'hinge.clevis', params: Object.freeze({ pin: 'bolt' }) }),
  Object.freeze({ label: 'Print-in-place clevis pivot', op: 'hinge.clevis', params: Object.freeze({ pin: 'printInPlace' }) }),
])

/** @typedef {import('../kernel/registry.js').OpUi} OpUi */

/**
 * The Inspector's schema for one field. A count is a whole-number stepper with no unit, which
 * is also how the Assistant's tool description words it (TODO/ai-053).
 *
 * @param {HingeField} field
 * @param {unknown} value What the record builds with, or undefined when it cannot be built.
 * @returns {Record<string, any>}
 */
function schemaOf(field, value) {
  const base = { label: field.label, testId: `hinge-${field.param}`, heading: field.group }
  const fallback = value === undefined ? {} : { default: value }
  if (field.kind === 'enum') return { ...base, kind: 'enum', options: field.options ?? [], ...fallback }
  if (field.kind === 'integer') {
    const min = field.param === 'knuckles' ? 2 : 1
    return { ...base, kind: 'number', unit: '', integer: true, stepper: true, min, ...fallback }
  }
  const range = RANGE_OF[field.param] ?? (field.unit === 'deg' ? {} : { exclusiveMin: 0 })
  return { ...base, kind: 'number', unit: field.unit ?? 'mm', ...range, ...fallback }
}

/** Fields whose number may be zero (a clearance) rather than strictly positive. */
const RANGE_OF = Object.freeze(
  /** @type {Record<string, Record<string, number>>} */ ({
    radialClearanceMm: { min: 0 },
    axialClearanceMm: { min: 0 },
  })
)

/**
 * The Inspector's fields for a hinge record, in catalogue order (TODO/ui-165): only those that
 * apply to the record's pin, nut and base, each at the value it builds with, so a derived
 * default (a bolted clevis's knuckle Ø and lug thickness) shows its number until one is typed.
 * A record that cannot be built (a bad edit) falls back to every field the op has, with no
 * defaults, so the panel never goes blank under the person's hands.
 *
 * @param {'hinge.butt' | 'hinge.clevis'} op
 * @param {Record<string, any>} params
 * @returns {Record<string, any>}
 */
export function hingeParamSchema(op, params) {
  const applicable = hingeFieldsFor(op, params ?? {})
  const entries =
    applicable.length > 0
      ? applicable.map(({ field, value }) => /** @type {const} */ ([field, value]))
      : HINGE_FIELDS.filter((field) => field.ops.includes(op)).map((field) => /** @type {const} */ ([field, undefined]))
  return Object.fromEntries(entries.map(([field, value]) => [field.param, schemaOf(field, value)]))
}

/**
 * @param {'hinge.butt' | 'hinge.clevis'} op
 * @param {string} label
 * @returns {Readonly<OpUi>}
 */
function uiFor(op, label) {
  const rows = HINGE_LIBRARY_ROWS.filter((row) => row.op === op)
  const options = rows.map((row) => Object.freeze({ value: /** @type {string} */ (row.params.pin), label: row.label }))
  return Object.freeze({
    label,
    defaults: Object.freeze({ pin: options[0].value }),
    orderedBySchema: true,
    choice: Object.freeze({ param: 'pin', label: 'Pin', options: Object.freeze(options) }),
  })
}

/**
 * The Library rows of the two hinge ops (TODO/ui-165): each is one row with a **Pin** choice
 * made before the drag, built from {@link HINGE_LIBRARY_ROWS} so the labels have one source.
 *
 * @type {Readonly<Record<'hinge.butt' | 'hinge.clevis', Readonly<OpUi>>>}
 */
export const HINGE_UI = Object.freeze({
  'hinge.butt': uiFor('hinge.butt', 'Hinge'),
  'hinge.clevis': uiFor('hinge.clevis', 'Clevis pivot'),
})
