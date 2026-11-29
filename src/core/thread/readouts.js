// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The derived numbers of a placed thread — minor diameter, lead, depth, triangle count — its
 * warnings, and the one-line size History and the bill of materials print (TODO/ui-080).
 * Every dimension comes from `./profile.js`, which the recipes build from; nothing is worked
 * out in a component.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/thread/readouts
 */

import { threadPitches } from '../kernel/tables/thread-pitches.js'
import { formatMmValue } from '../units.js'
import { CUSTOM_SIZE, THREAD_OPS, normalizeThreadParams, threadSizeKey } from './catalogue.js'
import { threadDimensions } from './profile.js'

/** @typedef {import('../gear/readouts.js').GearReadout} Readout */
/** @typedef {import('../gear/readouts.js').GearReadouts} Readouts */

/**
 * Past this many triangles a thread is heavy enough to say so: an M6 × 20 rod is about 92 000,
 * and a fine pitch on a long part passes this.
 */
export const FACET_WARNING_COUNT = 200_000

const MM_PER_INCH = 25.4

/** @param {string} op */
const isThread = (op) => /** @type {readonly string[]} */ (THREAD_OPS).includes(op)

/**
 * @param {string} key
 * @param {string} label
 * @param {number} mm
 * @returns {Readout}
 */
const length = (key, label, mm) => ({ key, label, value: `${formatMmValue(mm)} mm`, mm })

/**
 * The triangles in a part's visible solids.
 *
 * @param {any} geometry A `Geom3`, or a group of them.
 * @returns {number}
 */
export function triangleCountOf(geometry) {
  if (geometry === null || typeof geometry !== 'object') return 0
  if (Array.isArray(geometry.polygons)) {
    let count = 0
    for (const polygon of geometry.polygons) count += polygon.vertices.length - 2
    return count
  }
  if (!Array.isArray(geometry.names)) return 0
  return geometry.names.reduce((/** @type {number} */ sum, /** @type {string} */ name) => sum + triangleCountOf(geometry.parts[name]), 0)
}

/**
 * @param {string} op
 * @param {Record<string, any>} params Bindings resolved.
 * @param {number} [triangles] The built part's, 0 when unknown.
 * @returns {Readouts & { prefix: 'thread' } | null} `null` for another op, or params that
 *   describe no thread.
 */
export function threadReadouts(op, params, triangles = 0) {
  if (!isThread(op)) return null
  let dims
  try {
    dims = threadDimensions(/** @type {any} */ (normalizeThreadParams(op, params)))
  } catch {
    return null
  }
  /** @type {Readout[]} */
  const rows = [
    length('minorDiameter', 'Minor Ø', dims.minorDiameterMm),
    length('lead', 'Lead', dims.leadMm),
    length('depth', 'Thread depth', dims.depthMm),
  ]
  /** @type {string[]} */
  const warnings = []
  if (triangles > 0) rows.push({ key: 'triangles', label: 'Triangles', value: triangles.toLocaleString('en-US') })
  if (dims.warnings.includes('shorter-than-one-turn')) {
    warnings.push(`The part is less than one turn of the thread long (lead ${formatMmValue(dims.leadMm)} mm), so little of it can engage. Make it longer.`)
  }
  if (triangles > FACET_WARNING_COUNT) {
    warnings.push(
      `Over ${FACET_WARNING_COUNT.toLocaleString('en-US')} triangles: rebuilding and exporting will be slow. Shorten the thread or use a coarser pitch.`
    )
  }
  return { prefix: 'thread', rows, warnings }
}

/**
 * A thread's size in a line: `M6×1 · 20 mm`, `1/4-20 · 12 mm`, `Ø11×1.5 · 8 mm`, with its
 * starts and a left hand named.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {string | null} `null` for another op, or when a number it would print is missing or
 *   bound to a variable.
 */
export function threadSummary(op, params) {
  if (!isThread(op)) return null
  const read = normalizeThreadParams(op, params)
  const size = threadSizeKey(read.size)
  const { majorDiameterMm, pitchMm, lengthMm } = read
  if (size === undefined || ![majorDiameterMm, pitchMm, lengthMm].every((value) => typeof value === 'number' && value > 0)) return null
  const pitch = formatMmValue(pitchMm)
  const name =
    size === CUSTOM_SIZE
      ? `Ø${formatMmValue(majorDiameterMm)}×${pitch}`
      : threadPitches[size].system === 'metric'
        ? `${size.toUpperCase()}×${pitch}`
        : `${size}-${Math.round(MM_PER_INCH / pitchMm)}`
  return [
    name,
    ...(read.starts > 1 ? [`${read.starts} starts`] : []),
    ...(read.hand === 'left' ? ['left hand'] : []),
    `${formatMmValue(lengthMm)} mm`,
  ].join(' · ')
}
