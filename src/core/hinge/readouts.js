// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A placed hinge's derived numbers, its warnings, the short summary History and the bill of
 * materials print, and the hardware a bolted or rod hinge needs bought (TODO/core-095). Every
 * number comes from `./dimensions.js`; nothing is worked out in a component.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/hinge/readouts
 */

import { formatMmValue } from '../units.js'
import { HINGE_OPS, hingeDimensions } from './dimensions.js'

/** @typedef {import('../gear/readouts.js').GearReadout} Readout */
/** @typedef {import('./dimensions.js').HingeDimensions} HingeDimensions */

/**
 * @typedef {object} HingeReadouts
 * @property {Readout[]} rows
 * @property {string[]} warnings
 * @property {'hinge'} prefix Names the rows' test ids.
 */

/**
 * A part to buy for a hinge, as a `hardware.*` record would describe it, so the bill of
 * materials counts it on the same line as a placed one.
 *
 * @typedef {object} HingeHardwareItem
 * @property {'hardware.bolt' | 'hardware.nut' | 'hardware.washer' | 'rod'} op
 * @property {Record<string, unknown>} params
 * @property {number} count
 */

/** @param {string} op */
const isHinge = (op) => /** @type {readonly string[]} */ (HINGE_OPS).includes(op)

/**
 * @param {string} key
 * @param {string} label
 * @param {number} mm
 * @returns {Readout}
 */
const length = (key, label, mm) => ({ key, label, value: `${formatMmValue(mm)} mm`, mm })

/** @param {number} deg */
const degrees = (deg) => `${Number(deg.toFixed(2))}°`

/** @param {string} size */
const sizeLabel = (size) => size.toUpperCase()

/**
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {HingeDimensions | undefined}
 */
function tryDimensions(op, params) {
  try {
    return hingeDimensions(/** @type {any} */ (op), params)
  } catch {
    return undefined
  }
}

/**
 * The hinge's read-only numbers.
 *
 * @param {string} op
 * @param {Record<string, any>} params Bindings resolved.
 * @returns {HingeReadouts}
 */
export function hingeReadouts(op, params) {
  if (!isHinge(op)) return { rows: [], warnings: [], prefix: 'hinge' }
  /** @type {HingeDimensions} */
  let dims
  try {
    dims = hingeDimensions(/** @type {any} */ (op), params)
  } catch (error) {
    return { rows: [], warnings: [error instanceof Error ? error.message : String(error)], prefix: 'hinge' }
  }
  /** @type {Readout[]} */
  const rows = []
  if (op === 'hinge.clevis') rows.push(length('length', 'Length', dims.lengthMm))
  else rows.push(length('knuckleLength', 'Knuckle length', dims.knuckles[0].toMm - dims.knuckles[0].fromMm))
  if (dims.boreMm > 0) rows.push(length('bore', 'Bore Ø', dims.boreMm))
  rows.push(length('wall', 'Least wall', dims.wallMm))
  if (dims.radialClearanceMm > 0) rows.push(length('radialClearance', 'Pin clearance (per side)', dims.radialClearanceMm))
  rows.push({
    key: 'range',
    label: 'Range of motion',
    value: dims.range.full ? 'Full turn' : `${degrees(dims.range.minDeg)} to ${degrees(dims.range.maxDeg)}`,
  })
  const bolt = dims.bolt
  if (bolt) {
    rows.push(length('grip', 'Grip length', bolt.gripMm))
    rows.push({
      key: 'boltLength',
      label: 'Bolt length needed',
      value: `${sizeLabel(bolt.size)} × ${bolt.stockMm} (needs ≥ ${formatMmValue(bolt.neededMm)} mm)`,
      mm: bolt.neededMm,
    })
    const spring = bolt.washers.find((w) => w.type !== 'plain')
    if (spring?.freeHeightMaxMm !== undefined) {
      const free = spring.freeHeightMinMm === spring.freeHeightMaxMm ? formatMmValue(spring.freeHeightMaxMm) : `${formatMmValue(/** @type {number} */ (spring.freeHeightMinMm))}–${formatMmValue(spring.freeHeightMaxMm)}`
      rows.push({ key: 'springWasherFree', label: 'Spring washer free height', value: `${free} mm (drawn flat at ${formatMmValue(spring.thicknessMm)} mm)` })
    }
  }
  return { rows, warnings: [...dims.warnings], prefix: 'hinge' }
}

/**
 * The hinge's short description, after its name: `M5 · split washer`, `print-in-place · 5
 * knuckles`, `Ø4 rod`. Built from the record so an edit never leaves it stale.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {string | undefined} Undefined for a record that cannot be built, or not a hinge.
 */
export function hingeSummary(op, params) {
  if (!isHinge(op)) return undefined
  const dims = tryDimensions(op, params)
  if (!dims) return undefined
  if (dims.bolt) {
    const spring = dims.bolt.springWasher === 'none' ? 'no spring washer' : dims.bolt.springWasher === 'split' ? 'split washer' : 'disc spring'
    return `${sizeLabel(dims.bolt.size)} · ${spring}`
  }
  if (dims.rod) return `Ø${formatMmValue(dims.rod.diameterMm)} rod`
  const style = dims.printInPlace?.style === 'cone' ? 'print-in-place cones' : 'print-in-place'
  return op === 'hinge.butt' ? `${style} · ${dims.knuckles.length} knuckles` : style
}

/**
 * What a hinge needs bought: the bolt, nut and washers of a bolted hinge, or the rod.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {HingeHardwareItem[]} Empty for a print-in-place hinge or one that cannot be built.
 */
export function hingeHardware(op, params) {
  if (!isHinge(op)) return []
  const dims = tryDimensions(op, params)
  if (!dims) return []
  if (dims.rod) return [{ op: 'rod', params: { diameterMm: dims.rod.diameterMm, lengthMm: dims.lengthMm }, count: 1 }]
  const bolt = dims.bolt
  if (!bolt) return []
  /** @type {HingeHardwareItem[]} */
  const items = [{ op: 'hardware.bolt', params: { type: bolt.type, spec: bolt.size, length: bolt.stockMm }, count: 1 }]
  if (bolt.nut) items.push({ op: 'hardware.nut', params: { spec: bolt.size, ...(bolt.nutType === 'hex' ? {} : { type: bolt.nutType }) }, count: 1 })
  /** @type {Map<string, HingeHardwareItem>} */
  const washers = new Map()
  for (const washer of bolt.washers) {
    const existing = washers.get(washer.type)
    if (existing) existing.count += 1
    else washers.set(washer.type, { op: 'hardware.washer', params: { spec: washer.spec, ...(washer.type === 'plain' ? {} : { type: washer.type }) }, count: 1 })
  }
  return [...items, ...washers.values()]
}
