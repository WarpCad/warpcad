// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `hinge.clevis` composite recipe (TODO/core-095): a clevis (two lugs, optionally joined by a
 * base plate) on side A and a tang between its lugs on side B, on one pin or bolt. The PiPiece
 * camera-to-screen pivot.
 *
 * Every number comes from `../../hinge/dimensions.js`. Each lug and the tang is a rounded tab: a
 * disc of the knuckle Ø round the axis and a block out to `lugLengthMm`, the lugs along −Y and the
 * tang along +Y. The plate (`clevisBase: 'plate'`) bridges the lugs beyond their ends, from
 * `lugLengthMm` to `lugLengthMm + baseThicknessMm`, and each lug runs half the plate's thickness
 * into it so the union never meets on a single face. The rest is `./hinge.common.js`.
 *
 * Parts: `clevis`, `tang`, the hidden `keepOutA` and `keepOutB`, and for a bolted pivot `boltBore`,
 * `bolt`, `nut`, `springWasher` and `washer`, or for a rod `rod`.
 *
 * @module core/kernel/recipes/hinge.clevis
 */

import { hingeDimensions } from '../../hinge/dimensions.js'
import { HingeRecords, finishHinge } from './hinge.common.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

/**
 * Expand a `hinge.clevis` document line into the records that define it.
 *
 * @param {Record<string, unknown>} params See `../../hinge/dimensions.js`.
 * @param {unknown} [_tables] Unused.
 * @returns {OpRecord[]}
 * @throws {import('../../hinge/dimensions.js').HingeParameterError}
 */
export function clevis(params, _tables) {
  const dims = hingeDimensions('hinge.clevis', params)
  const lug = /** @type {NonNullable<typeof dims.lug>} */ (dims.lug)
  const r = new HingeRecords()
  const R = dims.knuckleRadiusMm
  const z = /** @type {[number, number]} */ ([-R, R])
  const plate = lug.base === 'plate'
  /** @param {import('../../hinge/dimensions.js').KnuckleSpan} span */
  const tab = (span) => {
    const disc = r.axisCylinder(2 * R, [span.fromMm, span.toMm], dims.segments)
    const reach = span.side === 'A' ? /** @type {[number, number]} */ ([-lug.lengthMm - (plate ? lug.baseThicknessMm / 2 : 0), 0]) : /** @type {[number, number]} */ ([0, lug.lengthMm])
    return r.union([disc, r.box([span.fromMm, span.toMm], reach, z)])
  }
  const [lugA1, tang, lugA2] = dims.knuckles
  const half = dims.lengthMm / 2
  const clevisParts = [tab(lugA1), tab(lugA2)]
  if (plate) clevisParts.push(r.box([-half, half], [-lug.lengthMm - lug.baseThicknessMm, -lug.lengthMm], z))
  return finishHinge(r, dims, { a: r.union(clevisParts), b: tab(tang), nameA: 'clevis', nameB: 'tang', cutSlabs: false })
}
