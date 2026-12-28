// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { triangleSoup } from '../kernel/meshQuery.js'
import { closedShellsOf } from './massProperties.js'
import { sectionFrameOf, sectionOf } from './sectionProperties.js'
import { sectionProfileOf } from './sectionProfile.js'

/** `TODO/FIND-core-215` — the search must read each cut as `sectionOf` does, or a weak place is passed over. */

const { booleans, primitives, transforms } = modeling

/** @param {any} body @param {[number, number, number]} normal @param {number} from @param {number} to */
function profile(body, normal, from, to) {
  const closed = closedShellsOf(body)
  if (!closed.ok) throw new Error(closed.reason)
  const frame = sectionFrameOf({ pointMm: [1, 2, 3], normal })
  return { frame, cuts: sectionProfileOf(closed.shells.map(triangleSoup), frame, from, to) }
}

describe('sectionProfileOf', () => {
  it('reads every cut as sectionOf reads it, bores, curves and tilts included', () => {
    const bored = booleans.subtract(
      primitives.cuboid({ size: [60, 24, 16] }),
      transforms.rotateX(Math.PI / 2, primitives.cylinder({ radius: 5, height: 40, segments: 24 })),
      primitives.cuboid({ size: [30, 6, 8], center: [-20, 5, 1] }),
    )
    const both = booleans.union(bored, primitives.sphere({ radius: 9, center: [30, 0, 4], segments: 24 }))
    for (const normal of /** @type {[number, number, number][]} */ ([[1, 0, 0], [1, 0.2, -0.1]])) {
      const { frame, cuts } = profile(both, normal, -25, 30)
      expect(cuts.length).toBeGreaterThan(60)
      for (const cut of cuts) {
        const [x, y, z] = frame.originMm.map((value, k) => value + cut.hMm * frame.normal[k])
        const section = /** @type {any} */ (sectionOf(both, { pointMm: [x, y, z], normal }))
        expect(cut.areaMm2 / section.areaMm2).toBeCloseTo(1, 3)
        expect(cut.weakestMm4 / section.principal.I2Mm4).toBeCloseTo(1, 3)
        const fibre = section.extremeFibreMm.aboutU
        expect(cut.extremeFibreMm / Math.max(fibre.positiveMm, fibre.negativeMm)).toBeCloseTo(1, 2)
      }
    }
  })

  it('leaves out the cuts that miss the body, and reads a plain box in its one gap', () => {
    const { cuts } = profile(primitives.cuboid({ size: [10, 4, 6] }), [1, 0, 0], -20, 20)
    expect(cuts).toHaveLength(3)
    for (const cut of cuts) expect(cut.areaMm2).toBeCloseTo(24, 9)
  })
})
