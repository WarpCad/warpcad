// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the **Overlap** list says (`TODO/ui-176`), from a `./overlap.js` report: one row per overlap,
 * naming body × body › part with its volume and size, or the closest gap when nothing overlaps.
 * Framework-free: words and numbers only.
 *
 * @module core/overlapReadout
 */

/** @typedef {import('./kernel/overlap.js').Overlap} Overlap */
/** @typedef {import('./kernel/overlap.js').OverlapPair} OverlapPair */
/** @typedef {import('./kernel/group.js').BoundsMm} BoundsMm */

/**
 * @typedef {object} OverlapRow
 * @property {string} key Unique among the rows.
 * @property {string} label `Pi case × Pi › ethernet`.
 * @property {boolean} clearance A plug's space rather than material.
 * @property {string} volume `101 mm³`.
 * @property {string} size `21.4 × 3.0 × 13.8 mm`, along X, Y and Z.
 * @property {BoundsMm} boundsMm
 * @property {Overlap['geometry']} geometry The shared solid, to draw.
 */

/** @param {string} name @param {string | undefined} part */
const named = (name, part) => (part === undefined ? name : `${name} › ${part}`)

/** @param {number} mm3 Three significant figures, whole from 100 up, two figures under 1. */
function formatVolume(mm3) {
  if (mm3 >= 9.95) return `${Math.round(mm3)} mm³`
  return `${Number(mm3.toPrecision(2))} mm³`
}

/** @param {number} mm One decimal; two under a tenth, so a sliver never reads as nothing. */
const formatLength = (mm) => mm.toFixed(mm < 0.1 ? 2 : 1)

/**
 * @param {readonly Overlap[]} overlaps
 * @returns {OverlapRow[]} Largest first.
 */
export function overlapRows(overlaps) {
  return [...overlaps]
    .sort((one, other) => other.volumeMm3 - one.volumeMm3)
    .map((overlap, index) => {
      const [min, max] = overlap.boundsMm
      return {
        key: `${index}\u0000${overlap.a.id}\u0000${overlap.a.part ?? ''}\u0000${overlap.b.id}\u0000${overlap.b.part ?? ''}`,
        label: `${named(overlap.a.name, overlap.a.part)} × ${named(overlap.b.name, overlap.b.part)}`,
        clearance: overlap.a.clearance === true || overlap.b.clearance === true,
        volume: formatVolume(overlap.volumeMm3),
        size: `${[0, 1, 2].map((axis) => formatLength(max[axis] - min[axis])).join(' × ')} mm`,
        boundsMm: overlap.boundsMm,
        geometry: overlap.geometry,
      }
    })
}

/**
 * The closest of the measured gaps, in words; `''` when none was measured.
 *
 * @param {readonly Pick<OverlapPair, 'a' | 'b' | 'gapMm' | 'closestParts'>[]} pairs
 * @returns {string}
 */
export function closestGapLine(pairs) {
  let closest = null
  for (const pair of pairs) {
    if (pair.gapMm !== null && (closest === null || pair.gapMm < /** @type {number} */ (closest.gapMm))) closest = pair
  }
  if (closest === null) return ''
  const a = named(closest.a.name, closest.closestParts?.a)
  const b = named(closest.b.name, closest.closestParts?.b)
  const gap = /** @type {number} */ (closest.gapMm)
  // Under `core-111`'s flush rule a sliver is a touch.
  if (gap < 0.01) return `touching: ${a} and ${b}`
  return `closest gap ${Number(gap.toFixed(gap < 0.1 ? 2 : 1))} mm, ${a} to ${b}`
}
