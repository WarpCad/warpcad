// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { checkLoadCase } from './loadCases.js'
import { endPointsOf } from './sidePoint.js'

/**
 * `TODO/FIND-core-215` — a member whose load is a little off its axis. A cut square to the tilted line at the held face
 * ran out through that face, so half the end was read as an inside corner: a bar with one rounded corner at 12 times
 * the plain bar's stress. The plain bar is the reference: held and loaded on its axis, it has no tilt.
 */

const { booleans, extrusions, hulls, primitives, transforms } = modeling
const LOAD_N = 200 * 4.4482216152605

/** @typedef {[number, number, number]} Vec3 */

/** @param {Vec3} size @param {Vec3} [center] */
const box = (size, center = [0, 0, 0]) => primitives.cuboid({ size, center })

/**
 * A bar along X, centred, drawn as one outline, with its +Y corner rounded at the far end or the held one.
 *
 * @param {Vec3} size @param {{ far?: number, held?: number }} [radius]
 */
function bar([length, width, height], { far = 0, held = 0 } = {}) {
  /** @param {number} r @param {1 | -1} way */
  const corner = (r, way) =>
    r === 0
      ? [[(way * length) / 2, width / 2]]
      : Array.from({ length: 9 }, (_, i) => [way * (length / 2 - r + r * Math.cos((i * Math.PI) / 16)), width / 2 - r + r * Math.sin((i * Math.PI) / 16)])
  const points = [[-length / 2, -width / 2], [length / 2, -width / 2], ...corner(far, 1), ...corner(held, -1).reverse()]
  return transforms.translate([0, 0, -height / 2], extrusions.extrudeLinear({ height }, primitives.polygon({ points: /** @type {any} */ (points) })))
}

/** @param {any} geometry @param {Vec3} held @param {Vec3} load @param {Vec3} loadDirection @param {any} [more] */
const check = (geometry, held, load, loadDirection, more = {}) =>
  /** @type {any} */ (checkLoadCase(geometry, { loadCase: 'cantilever', heldAtMm: [held], loadAtMm: load, loadN: LOAD_N, loadDirection, ...more }))
/** Held at −X and loaded at +X, as the Analyse panel finds the two ends. @param {any} geometry @param {Vec3} direction */
function panel(geometry, direction) {
  const ends = /** @type {any} */ (endPointsOf(geometry, '-x'))
  return check(geometry, ends.heldMm, ends.farMm, direction)
}
/** @param {number} value @param {number} expected @param {number} share */
const within = (value, expected, share) => expect(Math.abs(value / expected - 1), `${value} against ${expected}`).toBeLessThan(share)

/** @type {Vec3[]} */
const ACROSS = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]

describe('a bar whose load is a little off its axis (TODO/core-215)', () => {
  it('reads as the plain bar when one far corner is rounded, whichever way it is loaded', () => {
    for (const [size, radii] of /** @type {[Vec3, number[]][]} */ ([[[80, 30, 10], [0, 0.5, 2, 8, 12]], [[100, 20, 20], [3]], [[300, 10, 6], [2]]])) {
      for (const direction of ACROSS) {
        const plain = check(box(size), [-size[0] / 2, 0, 0], [size[0] / 2, 0, 0], direction).peak.stressMPa
        for (const far of radii) {
          const result = panel(bar(size, { far }), direction)
          within(result.peak.stressMPa, plain, 0.01)
          expect(result.stressConcentration).toBeNull()
        }
      }
    }
  })

  it('reads a straight pull as P / A and the little bending it has, and refuses none of a plain bar', () => {
    expect(panel(bar([80, 30, 10]), [1, 0, 0])).toMatchObject({ ok: false, reason: expect.stringContaining('nothing bends it') })
    // The flat of the end is 28 mm of the 30, so its middle is 1 mm off: F / A + 6·F·1 / (10 × 30²).
    const result = panel(bar([80, 30, 10], { far: 2 }), [1, 0, 0])
    within(result.peak.stressMPa, LOAD_N / 300 + (6 * LOAD_N) / 9000, 0.005)
  })

  it('does not depend on how far off the load is, to the hundredth, or on how the bar lies in space', () => {
    const turn = (/** @type {any} */ thing) => transforms.rotate([0.3, Math.PI / 6, 0.7], thing)
    /** @param {Vec3} at @returns {Vec3} */
    const turned = (at) => /** @type {Vec3} */ (modeling.maths.vec3.transform(modeling.maths.vec3.create(), at, modeling.maths.mat4.fromTaitBryanRotation(modeling.maths.mat4.create(), 0.7, Math.PI / 6, 0.3)))
    for (const off of [0.01, 0.1, 1, 4]) {
      within(check(box([80, 30, 10]), [-40, 0, 0], [40, off, 0], [0, 1, 0]).peak.stressMPa, 47.45, 0.01)
      within(check(turn(box([80, 30, 10])), turned([-40, 0, 0]), turned([40, off, 0]), turned([0, 1, 0])).peak.stressMPa, 47.45, 0.01)
    }
  })
})

describe('what is really there near the ends still counts (TODO/core-215)', () => {
  /** A 100 mm bar of three lengths: `[to, width, height]` from the one before, x from −50. @param {Vec3[]} parts */
  function stepped(parts) {
    let from = -50
    const made = parts.map(([to, width, height]) => {
      const part = box([to - from, width, height], [(from + to) / 2, 0, 0])
      from = to
      return part
    })
    return booleans.union(.../** @type {any} */ (made))
  }
  const cases = {
    'a shaft on a 3 mm flange': stepped([[-47, 30, 30], [50, 12, 12]]),
    'a tongue on a block, 0.5 mm in': stepped([[-49.5, 30, 20], [50, 16, 8]]),
    'a neck at the held end': stepped([[-48, 12, 10], [50, 24, 20]]),
    'a step in the middle': stepped([[0, 30, 20], [50, 20, 10]]),
    'a taper, thinnest where it is held': hulls.hull(box([0.001, 10, 8], [-50, 0, 0]), box([0.001, 30, 24], [50, 0, 0])),
    'a hollow tube': booleans.subtract(box([100, 24, 20]), box([200, 18, 14])),
  }

  it('a step, a neck, a taper and a bore are read no lower than with the load on the axis, and not far above', () => {
    for (const [name, body] of Object.entries(cases)) {
      for (const direction of ACROSS) {
        const straight = check(body, [-50, 0, 0], [50, 0, 0], direction).peak.stressMPa
        for (const [held, load] of /** @type {[Vec3, Vec3][]} */ ([[[-50, 0, 0], [50, 0.5, 0.3]], [[-50, 0, 0], [50, -5, 3]], [[-50, 3, -2], [50, -4, 2]]])) {
          const result = check(body, held, load, direction).peak.stressMPa
          expect(result / straight, `${name} ${direction}`).toBeGreaterThan(0.995)
          expect(result / straight, `${name} ${direction}`).toBeLessThan(1.25)
        }
      }
    }
  })

  it('a brace whose ends are cut along the wall is read on its own square section, with the whole moment', () => {
    // 60 mm out and 40 mm up, 10 mm deep and 8 mm wide: 33.7°, its ends upright.
    const slope = Math.atan2(40, 60)
    const upright = 10 / Math.cos(slope)
    const outline = [[0, -upright / 2], [60, 40 - upright / 2], [60, 40 + upright / 2], [0, upright / 2]]
    const brace = transforms.rotateX(Math.PI / 2, extrusions.extrudeLinear({ height: 8 }, primitives.polygon({ points: /** @type {any} */ (outline) })))
    const result = check(brace, [0, -4, 0], [60, -4, 40], [0, 0, -1])
    const bending = (LOAD_N * 60 * 6) / (8 * 10 ** 2)
    const axial = (LOAD_N * Math.sin(slope)) / 80
    within(result.peak.stressMPa, bending + axial, 0.01)
  })

  it('a column’s section is never the sliver a tilted cut leaves of an end', () => {
    const straight = check(box([30, 40, 20]), [-15, 0, 0], [15, 0, 0], [-1, 0, 0], { loadCase: 'column', endCondition: 'fixed-free' })
    const off = check(box([30, 40, 20]), [-15, 0, 0], [15, 8, 0], [-1, 0, 0], { loadCase: 'column', endCondition: 'fixed-free' })
    within(off.section.areaMm2, straight.section.areaMm2, 0.05)
    within(off.section.secondMomentMm4, straight.section.secondMomentMm4, 0.05)
  })

  it('a snap-fit arm’s thickness is the whole arm’s, not the part a tilted cut leaves', () => {
    const arm = box([12, 10, 6])
    const straight = check(arm, [-6, 0, 0], [6, 0, 0], [0, 0, -1], { loadCase: 'snap_fit', deflectionMm: 1 })
    const off = check(arm, [-6, 0, 0], [6, 0, 2], [0, 0, -1], { loadCase: 'snap_fit', deflectionMm: 1 })
    expect(off.peak.strain).toBeGreaterThan(0.95 * straight.peak.strain)
  })

  it('a round tip is no end to cut along: a square held end is read as it was, and a round one is not cut in half', () => {
    const arm = booleans.union(box([50, 14, 8]), primitives.cylinder({ radius: 7, height: 8, center: [25, 0, 0], segments: 32 }))
    for (const direction of ACROSS) {
      within(panel(arm, direction).peak.stressMPa, check(box([57, 14, 8]), [-28.5, 0, 0], [28.5, 0, 0], direction).peak.stressMPa, 0.001)
      expect(panel(arm, direction).assumptions.join(' ')).not.toContain('not square to the end')
    }
  })

  it('a member on its axis is answered bit for bit as before', () => {
    const result = check(box([80, 30, 10], [0, 0, 5]), [-40, 0, 5], [40, 0, 5], [0, 0, -1])
    expect(result.peak.stressMPa).toBe(142.343091688336)
    expect(result.assumptions[0]).toBe('The member is the straight line from the held point to the load point (80 mm); sections are cut square to it, each the whole cut of the body by that plane.')
  })
})

describe('a weak place narrower than the gap between two stations (TODO/core-215)', () => {
  const SIZE = /** @type {Vec3} */ ([80, 30, 10])
  /** @param {any} body @param {any} cutter */
  const less = (body, cutter) => /** @type {any} */ (booleans.subtract(body, cutter))
  /** A slot across the top, its middle at x. @param {number} x @param {number} wide @param {number} deep */
  const slot = (x, wide, deep) => box([wide, 40, 2 * deep], [x, 0, 5])
  /** A round bar across the member at (x, z). @param {number} x @param {number} z @param {number} radius */
  const rod = (x, z, radius) => transforms.translate([x, 0, z], transforms.rotateX(Math.PI / 2, primitives.cylinder({ radius, height: 40, segments: 32 })))
  /** The hand figure at x with `depth` left. @param {number} x @param {number} depth */
  const hand = (x, depth) => (LOAD_N * (40 - x) * 6) / (30 * depth ** 2)
  /** @type {Vec3} */
  const DOWN = [0, 0, -1]
  /** @param {any} body */
  const straight = (body) => check(body, [-40, 0, 0], [40, 0, 0], DOWN)

  it('finds a narrow slot wherever it is, and reads its corner as it does a wide one’s', () => {
    // A 5 mm slot is wider than the 3.3 mm gap, so a station has always seen it.
    const wide = straight(less(box(SIZE), slot(-20, 5, 5))).peak.stressMPa / hand(-22.5, 5)
    for (const x of [-38.8, -35, -31.7, -20.5, 0.4, 21]) {
      for (const width of [0.4, 1, 2]) {
        const result = straight(less(box(SIZE), slot(x, width, 5)))
        const factor = result.peak.stressMPa / hand(x - width / 2, 5)
        expect(factor, `${width} mm at ${x}`).toBeGreaterThan(0.98 * wide)
        expect(factor, `${width} mm at ${x}`).toBeLessThan(1.02 * wide)
        expect(result.stressConcentration.smallDepthMm).toBeCloseTo(5, 3)
      }
    }
  })

  it('finds it when the line is tilted by a rounded corner', () => {
    for (const [x, width, deep] of [[-35, 2, 5], [-31.7, 1, 6]]) {
      const plain = straight(less(box(SIZE), slot(x, width, deep))).peak.stressMPa
      expect(plain).toBeGreaterThan(hand(x - width / 2, 10 - deep))
      within(panel(less(bar(SIZE, { far: 2 }), slot(x, width, deep)), DOWN).peak.stressMPa, plain, 0.01)
    }
  })

  it('finds a notch, a round-bottomed groove, a cross hole and a neck by the held face', () => {
    /** @type {[string, any, number, number][]} */
    const cases = [
      ['V notch, 2 wide and 5 deep', less(box(SIZE), hulls.hull(box([2, 40, 0.001], [-35, 0, 5]), box([0.001, 40, 0.001], [-35, 0, 0]))), hand(-35, 5), 3],
      ['round bottom, r 1, 5 deep', less(box(SIZE), booleans.union(rod(-35, 1, 1), box([2, 40, 6], [-35, 0, 4]))), hand(-35, 5), 3],
      // The hole leaves two flanges: I = b(h³ − d³) / 12.
      ['cross hole, 3 mm', less(box(SIZE), rod(-35, 0, 1.5)), (LOAD_N * 75 * 5 * 12) / (30 * (1000 - 27)), 1.05],
      ['neck from 0.3 to 1.3 mm', less(box(SIZE), less(box([1, 40, 20], [-39.2, 0, 0]), box([1, 40, 6], [-39.2, 0, 0]))), hand(-39.7, 6), 3.5],
    ]
    for (const [name, body, least, most] of cases) {
      expect(straight(body).peak.stressMPa / least, name).toBeGreaterThan(0.98)
      expect(straight(body).peak.stressMPa / least, name).toBeLessThan(most)
    }
  })

  it('finds a slot on either side of a beam’s load, and in a column', () => {
    for (const x of [-35, -12, 13.4, 35.2]) {
      const body = less(box(SIZE), slot(x, 1, 5))
      const beam = /** @type {any} */ (checkLoadCase(body, { loadCase: 'beam', heldAtMm: [[-40, 0, 0], [40, 0, 0]], loadAtMm: [5, 0, 0], loadN: LOAD_N, loadDirection: DOWN }))
      const inner = x < 5 ? x + 0.5 : x - 0.5
      const moment = inner < 5 ? (LOAD_N * 35 * (inner + 40)) / 80 : (LOAD_N * 45 * (40 - inner)) / 80
      expect(beam.peak.stressMPa / ((moment * 6) / (30 * 25)), `beam ${x}`).toBeGreaterThan(0.98)
      const column = check(body, [-40, 0, 0], [40, 0, 0], [-1, 0, 0], { loadCase: 'column', endCondition: 'fixed-free' })
      expect(column.section.areaMm2).toBeCloseTo(150, 6)
      expect(column.section.secondMomentMm4).toBeCloseTo((30 * 125) / 12, 6)
    }
  })

  it('finds a slot deeper than half the bar, whose metal the line passes over', () => {
    for (const width of [1, 5, 12]) {
      const body = less(box(SIZE), slot(-20, width, 7.5))
      expect(straight(body).peak.stressMPa / hand(-20 - width / 2, 2.5), `${width} mm`).toBeGreaterThan(0.98)
      const column = check(body, [-40, 0, 0], [40, 0, 0], [-1, 0, 0], { loadCase: 'column', endCondition: 'fixed-free' })
      expect(column.section.areaMm2, `${width} mm`).toBeCloseTo(75, 6)
    }
  })

  it('does not take the smear a slanted cut leaves of a plain step for a weak place', () => {
    const shaft = booleans.union(box([44, 35.2, 12.5], [-18, 0, 0]), box([36, 14.4, 5.1], [22, 0, 0]))
    const straightOn = check(shaft, [-40, 0, 0], [40, 0, 0], DOWN)
    // The step is where it was read before there was a search, to the last bit.
    expect(straightOn.section.distanceMm / (80 / 24)).toBeCloseTo(13.2, 1)
    for (const [y, z] of [[1, 0.5], [3, -1], [0.2, 1.5]]) {
      const off = check(shaft, [-40, 0, 0], [40, y, z], DOWN).peak.stressMPa
      expect(off / straightOn.peak.stressMPa, `${y}, ${z}`).toBeGreaterThan(0.995)
      expect(off / straightOn.peak.stressMPa, `${y}, ${z}`).toBeLessThan(1.1)
    }
  })

  it('finds a slot square to a brace whose ends are not', () => {
    const upright = 10 / Math.cos(Math.atan2(40, 60))
    const outline = [[0, -upright / 2], [60, 40 - upright / 2], [60, 40 + upright / 2], [0, upright / 2]]
    const brace = transforms.rotateX(Math.PI / 2, extrusions.extrudeLinear({ height: 8 }, primitives.polygon({ points: /** @type {any} */ (outline) })))
    const along = Math.hypot(60, 40)
    // 1 mm wide and 5 deep, 20 mm up the brace, square to it.
    const cutter = transforms.translate([0, -4, 0], transforms.rotateY(-Math.atan2(40, 60), box([1, 20, 10], [20, 0, 5])))
    const result = check(less(brace, cutter), [0, -4, 0], [60, -4, 40], [0, 0, -1])
    const least = (LOAD_N * 60 * ((along - 19.5) / along) * 6) / (8 * 25)
    expect(result.peak.stressMPa / least).toBeGreaterThan(1)
  })

  it('adds no cut to a body with nothing hidden', () => {
    const cone = hulls.hull(box([0.001, 30, 20], [-40, 0, 0]), box([0.001, 24, 14], [40, 0, 0]))
    const result = check(cone, [-40, 0, 0], [40, 0, 0], DOWN)
    // Its worst place is between two stations and under 1 % worse, so the station is kept.
    const station = result.section.distanceMm / (80 / 24)
    expect(station).toBeCloseTo(Math.round(station), 9)
  })
})
