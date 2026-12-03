// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `hinge.butt` composite recipe (TODO/core-095): two rectangular leaves joined by
 * alternating knuckles (A, B, A, …) on one pin.
 *
 * Every number comes from `../../hinge/dimensions.js`. Each leaf is a slab from the axis line out
 * to `leafWidthMm` (side A along −Y, side B along +Y), unioned with its knuckles. A `tangent` leaf's
 * mounting face is tangent to the knuckles (`z = −R`), so the hinge sits flat on the grid and on a
 * body; a `centred` one has the axis in its mid-plane. The rest (the slab cuts round the other
 * side's knuckles, the pin, bores, keep-outs and hardware) is `./hinge.common.js`.
 *
 * Parts: `leafA`, `leafB`, the hidden `keepOutA` and `keepOutB`, and for a bolted hinge `boltBore`,
 * `bolt`, `nut`, `springWasher` and `washer`, or for a rod `rod`.
 *
 * @module core/kernel/recipes/hinge.butt
 */

import { hingeDimensions } from '../../hinge/dimensions.js'
import { HingeRecords, finishHinge, spansOf } from './hinge.common.js'

/** @typedef {import('../registry.js').OpRecord} OpRecord */

/**
 * Expand a `hinge.butt` document line into the records that define it.
 *
 * @param {Record<string, unknown>} params See `../../hinge/dimensions.js`.
 * @param {unknown} [_tables] Unused: the hardware tables are read through the resolver.
 * @returns {OpRecord[]}
 * @throws {import('../../hinge/dimensions.js').HingeParameterError}
 */
export function butt(params, _tables) {
  const dims = hingeDimensions('hinge.butt', params)
  const leaf = /** @type {NonNullable<typeof dims.leaf>} */ (dims.leaf)
  const r = new HingeRecords()
  const half = dims.lengthMm / 2
  const z = /** @type {[number, number]} */ ([leaf.zMinMm, leaf.zMaxMm])
  const facetDeg = 360 / dims.segments
  /**
   * How far a side's knuckles turn about the axis before the pose, in degrees.
   *
   * A knuckle's underside (z = -R, after the pose) is bare unless the leaf's slab is there. With a
   * row of corners there, a body let in under the hinge with its top at -R touched the knuckle
   * along its top front edge: an edge four faces share, which the export repair cannot close once
   * the keep-out stops it at the knuckle's ends. So a bare knuckle turns until a flat facet is
   * lowest, R (1 - cos(π/segments)) clear of that plane (8.6 µm by default), as the captive pin
   * does (TODO/core-097). Its corners stay on R.
   *
   * A centred leaf's knuckles are always bare (TODO/core-101). Side B turns with the pose, so its
   * turn takes the pose off, whatever the leaf: a tangent leaf B posed off the grid leaves its
   * knuckles bare too, and at any pose a whole number of facets it put a corner lowest
   * (TODO/core-104), as a fixed half facet did for a centred leaf half a facet off. At 0° that is
   * half a facet, so the leaf posed is the leaf at 0° turned, and its mounting face is still the
   * slab's bottom at -R. Side A never turns, and a tangent one keeps its row of corners at -R, the
   * slab's bottom edge, so its mounting face stays flush with the knuckles.
   *
   * @param {'A' | 'B'} side
   * @returns {number}
   */
  const turnOf = (side) => {
    if (side === 'A') return leaf.align === 'centred' ? facetDeg / 2 : 0
    return (((facetDeg / 2 - dims.poseDeg) % facetDeg) + facetDeg) % facetDeg
  }
  /**
   * @param {'A' | 'B'} side
   * @returns {string}
   */
  const sideSolid = (side) => {
    const slab = r.box([-half, half], side === 'A' ? [-leaf.widthMm, 0] : [0, leaf.widthMm], z)
    const turnDeg = turnOf(side)
    const knuckles = spansOf(dims, side, 0).map((span) => {
      const knuckle = r.axisCylinder(2 * dims.knuckleRadiusMm, span, dims.segments)
      if (turnDeg === 0) return knuckle
      return r.push('knuckleTurn', { op: 'transform.rotate', target: knuckle, params: { angles: [turnDeg, 0, 0] } })
    })
    return r.union([slab, ...knuckles])
  }
  const a = sideSolid('A')
  const b = sideSolid('B')
  /** @type {string[]} */
  const holes = []
  if (leaf.holes) {
    const { boreMm, headDiameterMm, headHeightMm, yMm, xMm } = leaf.holes
    for (const y of [-yMm, yMm]) {
      for (const x of xMm) {
        holes.push(r.push('hole', { op: 'primitive.cylinder', params: { diameter: boreMm, height: leaf.thicknessMm + 2, center: [x, y, (z[0] + z[1]) / 2], segments: dims.segments } }))
        holes.push(r.push('sink', { op: 'primitive.cone', params: { diameter: boreMm, topDiameter: headDiameterMm, height: headHeightMm, center: [x, y, z[1] - headHeightMm / 2], segments: dims.segments } }))
        holes.push(r.push('sinkTop', { op: 'primitive.cylinder', params: { diameter: headDiameterMm, height: 1, center: [x, y, z[1] + 0.5 - 1e-3], segments: dims.segments } }))
      }
    }
  }
  return finishHinge(r, dims, { a, b, nameA: 'leafA', nameB: 'leafB', cutSlabs: true, cutBoth: holes })
}
