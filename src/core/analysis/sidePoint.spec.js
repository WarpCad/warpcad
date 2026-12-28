// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { beamPointsOf, endPointsOf, oppositeSide, sideDirection, sidePointOf, SIDES, stressSideName } from './sidePoint.js'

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

  it('weighs an end by area, not by how many corners it has (TODO/core-215)', () => {
    // One corner of the end rounded r 2, as a Subtract and a Union make it.
    const rounded = modeling.booleans.union(modeling.booleans.subtract(box([80, 30, 10]), box([2, 2, 10], [39, 14, 0])), primitives.cylinder({ radius: 2, height: 10, center: [38, 13, 0], segments: 32 }))
    const [x, y, z] = point(rounded, '+x')
    expect(x).toBeCloseTo(40, 6)
    // The flat that is left of the end runs from y −15 to 13.
    expect(y).toBeCloseTo(-1, 3)
    expect(z).toBeCloseTo(0, 6)
    // A plain bar drawn as an outline, whose sides are cut into triangles.
    const drawn = modeling.extrusions.extrudeLinear({ height: 10 }, primitives.rectangle({ size: [80, 30] }))
    expectPoint(point(drawn, '+x'), [40, 0, 5])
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

describe('the ends of a lightened mesh, whose faces’ own middles are known (TODO/core-214)', () => {
  /** The 60 × 12 × 6 mm bar with an uneven +x end: 4 mm off one edge of it. */
  const uneven = modeling.booleans.subtract(box([60, 12, 6]), box([4, 4, 8], [30, -5, 0]))
  const plain = { ok: true, heldMm: point(uneven, '-x'), farMm: point(uneven, '+x') }
  /** @type {import('./loadLine.js').FaceMiddles} */
  const saved = { minusX: [-30, 0, 0], plusX: [30, 0, 0] }

  it('are those middles when both ends have one, whichever end is held', () => {
    expect(plain.farMm[1]).toBeGreaterThan(0.5)
    expect(endPointsOf(uneven, '-x', saved)).toEqual({ ok: true, heldMm: [-30, 0, 0], farMm: [30, 0, 0] })
    expect(endPointsOf(uneven, '+x', saved)).toEqual({ ok: true, heldMm: [30, 0, 0], farMm: [-30, 0, 0] })
  })

  it('are read off the body when neither end, or only one, has a middle: one right and one wrong tilts the line more', () => {
    for (const middles of [undefined, {}, { plusX: saved.plusX }, { minusX: saved.minusX }, { plusZ: saved.plusX, minusZ: saved.minusX }]) {
      expect(endPointsOf(uneven, '-x', /** @type {any} */ (middles))).toEqual(plain)
      expect(beamPointsOf(uneven, 'x', [0, 0, -1], /** @type {any} */ (middles))).toEqual(beamPointsOf(uneven, 'x', [0, 0, -1]))
    }
  })

  it('hold up a beam, with the load midway between them on the surface', () => {
    const result = beamPointsOf(uneven, 'x', [0, 0, -1], saved)
    if (!result.ok) throw new Error(result.reason)
    expect(result.heldAtMm).toEqual([saved.minusX, saved.plusX])
    expectPoint(result.loadAtMm, [0, 0, 3])
  })

  it('leave a beam as it was where the line between them misses the body', () => {
    // Half of the +x end is cut away, so the line off the body's own ends is beside this 1 mm slot; the one down from (0, 0) falls through it.
    const slotted = modeling.booleans.subtract(box([60, 12, 6]), box([4, 8, 8], [30, -4, 0]), box([10, 1, 8]))
    const before = beamPointsOf(slotted, 'x', [0, 0, -1])
    expect(before.ok).toBe(true)
    expect(beamPointsOf(slotted, 'x', [0, 0, -1], saved)).toEqual(before)
  })

  it('refuse what a side refuses', () => {
    expect(endPointsOf(uneven, 'up', saved)).toEqual(sidePointOf(uneven, 'up'))
    const empty = modeling.geometries.geom3.create()
    expect(endPointsOf(empty, '-x', saved)).toEqual(sidePointOf(empty, '-x'))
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
