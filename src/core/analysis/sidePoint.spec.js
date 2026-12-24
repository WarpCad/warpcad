// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { beamPointsOf, oppositeSide, sideDirection, sidePointOf, SIDES, stressSideName } from './sidePoint.js'

const { primitives, transforms } = modeling

/**
 * `TODO/ui-208` — the point a side names. The middle of a box's face is exact, so each is checked to
 * 1e-6 mm; a cylinder's ends and a rotated body use world axes; a beam's load lands on the surface.
 */

/** @param {[number, number, number]} size @param {[number, number, number]} center */
const box = (size, center = [0, 0, 0]) => primitives.cuboid({ size, center })

/** @param {import('./sidePoint.js').Side} side @param {any} geometry @returns {number[]} */
function point(geometry, side) {
  const result = sidePointOf(geometry, side)
  if (!result.ok) throw new Error(result.reason)
  return result.pointMm
}

/** @param {number[]} actual @param {number[]} expected */
function expectPoint(actual, expected) {
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 6))
}

describe('sidePointOf (TODO/ui-208)', () => {
  it('gives the centre of each face of a box, away from the origin', () => {
    const bar = box([60, 12, 6], [10, 20, 30])
    expectPoint(point(bar, '-x'), [-20, 20, 30])
    expectPoint(point(bar, '+x'), [40, 20, 30])
    expectPoint(point(bar, '-y'), [10, 14, 30])
    expectPoint(point(bar, '+y'), [10, 26, 30])
    expectPoint(point(bar, '-z'), [10, 20, 27])
    expectPoint(point(bar, '+z'), [10, 20, 33])
  })

  it('answers all six sides, and the opposite of each is the other end', () => {
    for (const side of SIDES) {
      const [a, b] = [sideDirection(side), sideDirection(oppositeSide(side))]
      expect(a.map((/** @type {number} */ value, /** @type {number} */ i) => value + b[i])).toEqual([0, 0, 0])
      expect(sidePointOf(box([2, 2, 2]), side).ok).toBe(true)
    }
  })

  it("gives a cylinder's end its middle on the axis", () => {
    const rod = primitives.cylinder({ radius: 5, height: 40, segments: 24 })
    expectPoint(point(rod, '+z'), [0, 0, 20])
    expectPoint(point(rod, '-z'), [0, 0, -20])
  })

  it('uses world axes for a rotated body', () => {
    // The 60 mm bar turned a quarter about Z now lies along Y.
    const turned = transforms.rotateZ(Math.PI / 2, box([60, 12, 6]))
    expectPoint(point(turned, '+y'), [0, 30, 0])
    expectPoint(point(turned, '-y'), [0, -30, 0])
    expectPoint(point(turned, '+x'), [6, 0, 0])
  })

  it('returns a lone extreme vertex as it is', () => {
    const cone = primitives.cylinderElliptic({ height: 20, startRadius: [10, 10], endRadius: [0, 0], segments: 16 })
    expectPoint(point(cone, '+z'), [0, 0, 10])
  })

  it('refuses an unknown side and an empty mesh, with a sentence', () => {
    expect(sidePointOf(box([1, 1, 1]), 'up')).toMatchObject({ ok: false })
    const empty = sidePointOf(modeling.geometries.geom3.create(), '+x')
    expect(empty.ok).toBe(false)
  })
})

describe('beamPointsOf (TODO/ui-208)', () => {
  it('puts the supports at the two ends and the load on the top, midway', () => {
    const result = beamPointsOf(box([60, 12, 6], [0, 0, 0]), 'x', [0, 0, -1])
    if (!result.ok) throw new Error(result.reason)
    expectPoint(result.heldAtMm[0], [-30, 0, 0])
    expectPoint(result.heldAtMm[1], [30, 0, 0])
    expectPoint(result.loadAtMm, [0, 0, 3])
  })

  it('puts a sideways load on the face it arrives at', () => {
    const result = beamPointsOf(box([60, 12, 6], [0, 0, 0]), 'x', [0, 1, 0])
    if (!result.ok) throw new Error(result.reason)
    expectPoint(result.loadAtMm, [0, -6, 0])
  })

  it('refuses a load along the supports, a zero direction and a line that misses the body', () => {
    expect(beamPointsOf(box([60, 12, 6]), 'x', [1, 0, 0])).toMatchObject({ ok: false })
    expect(beamPointsOf(box([60, 12, 6]), 'x', [0, 0, 0])).toMatchObject({ ok: false })
    // Two blocks with a gap: the middle of the two ends is over the gap, so a downward ray from there misses both.
    const left = box([10, 10, 10], [-25, 0, 0])
    const right = box([10, 10, 10], [25, 0, 0])
    expect(beamPointsOf(modeling.booleans.union(left, right), 'x', [0, 0, -1])).toMatchObject({ ok: false })
  })
})

describe('stressSideName (TODO/ui-209)', () => {
  it('names each side the way analyse_stress does, and nothing else', () => {
    expect(['-x', '+x', '-y', '+y', '-z', '+z'].map(stressSideName)).toEqual(['minusX', 'plusX', 'minusY', 'plusY', 'minusZ', 'plusZ'])
    expect(stressSideName('')).toBe('')
    expect(stressSideName('up')).toBe('')
    expect(stressSideName('x')).toBe('')
  })
})
