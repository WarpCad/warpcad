// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { evaluateOp } from '../kernel/index.js'
import { policyFor } from '../kernel/tessellation.js'
import { massPropertiesOf } from './massProperties.js'
import { sectionFrameOf, sectionOf, sectionToWorld, worldToSection } from './sectionProperties.js'

const { booleans, extrusions, geometries, maths, primitives, transforms } = modeling

/**
 * Section properties of a cut through a body (`TODO/FIND-core-135`): the plane slices the
 * export's triangles into closed loops (holes wound the other way), and Green's theorem over
 * each loop gives area, centroid and the second moments of area, in the plane's own 2D frame
 * (`sectionFrameOf`, `sectionToWorld`). Millimetres in; mm², mm⁴ out.
 *
 * Tolerances: relative 1e-6 for polyhedra, 1 % for curves at the default resolution.
 */

const POLYHEDRON = 1e-6
const TESSELLATED = 0.01
const policy = policyFor('normal')

/**
 * @param {number} actual
 * @param {number} expected
 * @param {number} tolerance
 */
function expectRelative(actual, expected, tolerance) {
  const scale = Math.max(Math.abs(expected), 1)
  expect(Math.abs(actual - expected) / scale).toBeLessThanOrEqual(tolerance)
}

/**
 * @param {import('./sectionProperties.js').SectionResult} result
 * @returns {import('./sectionProperties.js').SectionProperties}
 */
function ok(result) {
  if (!result.ok) throw new Error(`expected a section, got a refusal: ${result.reason}`)
  return result
}

/** Plane z = `z`, the default frame: u along +x, v along +y. */
const atZ = (/** @type {number} */ z) => ({ pointMm: /** @type {[number, number, number]} */ ([0, 0, z]), normal: /** @type {[number, number, number]} */ ([0, 0, 1]) })

/**
 * A regular octahedron with corners on the axes at ±r.
 *
 * @param {number} r
 * @returns {import("@jscad/modeling").geometries.geom3.Geom3}
 */
function octahedron(r) {
  /** @type {[number, number, number][]} */
  const points = [
    [r, 0, 0],
    [-r, 0, 0],
    [0, r, 0],
    [0, -r, 0],
    [0, 0, r],
    [0, 0, -r],
  ]
  const faces = [
    [0, 2, 4],
    [2, 1, 4],
    [1, 3, 4],
    [3, 0, 4],
    [2, 0, 5],
    [1, 2, 5],
    [3, 1, 5],
    [0, 3, 5],
  ]
  return primitives.polyhedron({ points, faces, orientation: 'outward' })
}

describe('sectionFrameOf / sectionToWorld — the plane names its 2D frame (TODO/FIND-core-135)', () => {
  it('a z-normal plane reads u along +x and v along +y, right-handed with the normal', () => {
    const frame = sectionFrameOf({ pointMm: [1, 2, 3], normal: [0, 0, 5] })
    expect(frame.originMm).toEqual([1, 2, 3])
    expect(frame.normal).toEqual([0, 0, 1])
    expect(frame.uAxis[0]).toBeCloseTo(1, 12)
    expect(frame.vAxis[1]).toBeCloseTo(1, 12)
    expect(sectionToWorld(frame, [4, 5])).toEqual([5, 7, 3])
  })

  it('sectionToWorld and worldToSection invert each other on any plane, and a given uAxis is honoured', () => {
    const frame = sectionFrameOf({ pointMm: [3, -4, 7], normal: [1, 2, 3], uAxis: [1, 0, 0] })
    // The u axis is the given one with its normal component taken out.
    const n = maths.vec3.normalize(maths.vec3.create(), [1, 2, 3])
    expect(maths.vec3.dot(frame.uAxis, n)).toBeCloseTo(0, 12)
    expect(maths.vec3.dot(frame.uAxis, frame.vAxis)).toBeCloseTo(0, 12)
    const cross = maths.vec3.cross(maths.vec3.create(), frame.uAxis, frame.vAxis)
    for (let axis = 0; axis < 3; axis += 1) expect(cross[axis]).toBeCloseTo(frame.normal[axis], 12)
    const [u, v] = worldToSection(frame, sectionToWorld(frame, [12.5, -3.25]))
    expect(u).toBeCloseTo(12.5, 12)
    expect(v).toBeCloseTo(-3.25, 12)
  })

  it('a zero normal, or a uAxis along the normal, is a caller error, thrown with a sentence', () => {
    expect(() => sectionFrameOf({ pointMm: [0, 0, 0], normal: [0, 0, 0] })).toThrow(/normal/)
    expect(() => sectionFrameOf({ pointMm: [0, 0, 0], normal: [0, 0, 1], uAxis: [0, 0, 2] })).toThrow(/uAxis/)
  })
})

describe('sectionOf — closed forms (TODO/FIND-core-135)', () => {
  it('a 20 × 40 mm bar cut square reports I = 106,667 mm⁴ about its strong axis', () => {
    const bar = primitives.cuboid({ size: [20, 40, 100] })
    const result = ok(sectionOf(bar, atZ(0)))
    expect(result.empty).toBe(false)
    expect(result.islands).toBe(1)
    expect(result.holes).toBe(0)
    expectRelative(result.areaMm2, 800, POLYHEDRON)
    expect(result.centroidMm?.[0]).toBeCloseTo(0, 9)
    expect(result.centroidMm?.[1]).toBeCloseTo(0, 9)
    // I_xx is about the centroidal axis along u (∫v² dA): b·h³/12 with h = 40 along v.
    expectRelative(result.IxxMm4, (20 * 40 ** 3) / 12, POLYHEDRON)
    expectRelative(result.IyyMm4, (40 * 20 ** 3) / 12, POLYHEDRON)
    expect(Math.abs(result.IxyMm4)).toBeLessThan(1e-6)
    const principal = /** @type {NonNullable<typeof result.principal>} */ (result.principal)
    expectRelative(principal.I1Mm4, 106_666.666_666_7, POLYHEDRON)
    expectRelative(principal.I2Mm4, 26_666.666_666_7, POLYHEDRON)
    // The strong axis is u.
    expect(Math.abs(principal.axis1[0])).toBeCloseTo(1, 9)
    // Extreme fibres: 20 mm each side of the strong axis, 10 mm each side of the weak one.
    const fibre = /** @type {NonNullable<typeof result.extremeFibreMm>} */ (result.extremeFibreMm)
    expect(fibre.aboutU.positiveMm).toBeCloseTo(20, 9)
    expect(fibre.aboutU.negativeMm).toBeCloseTo(20, 9)
    expect(fibre.aboutV.positiveMm).toBeCloseTo(10, 9)
    expect(fibre.aboutV.negativeMm).toBeCloseTo(10, 9)
    expect(fibre.aboutAxis1.positiveMm).toBeCloseTo(20, 9)
    expect(fibre.aboutAxis2.positiveMm).toBeCloseTo(10, 9)
    // The outer loop is counter-clockwise seen from +normal, in the frame's 2D coordinates.
    expect(result.loops).toHaveLength(1)
    expect(result.loops[0].hole).toBe(false)
    expect(result.loops[0].areaMm2).toBeGreaterThan(0)
    for (const [u, v] of result.loops[0].pointsMm) {
      expect(Math.abs(u)).toBeLessThanOrEqual(10 + 1e-9)
      expect(Math.abs(v)).toBeLessThanOrEqual(20 + 1e-9)
    }
  })

  it('an L-section, 40 × 40 legs 10 thick, against the hand calculation by rectangles', () => {
    const outline = geometries.geom2.fromPoints([
      [0, 0],
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 40],
      [0, 40],
    ])
    const angle = extrusions.extrudeLinear({ height: 50 }, outline)
    const result = ok(sectionOf(angle, atZ(25)))
    // Hand calculation: the 10 × 40 upright (A 400, centre (5, 20)) and the 30 × 10 foot (A 300, centre (25, 5)).
    const area = 700
    const cu = (400 * 5 + 300 * 25) / area // 13.5714…
    const cv = (400 * 20 + 300 * 5) / area // 13.5714…
    const ixx = (10 * 40 ** 3) / 12 + 400 * (20 - cv) ** 2 + (30 * 10 ** 3) / 12 + 300 * (5 - cv) ** 2 // 94,404.8
    const iyy = (40 * 10 ** 3) / 12 + 400 * (5 - cu) ** 2 + (10 * 30 ** 3) / 12 + 300 * (25 - cu) ** 2 // 94,404.8
    const ixy = 400 * (5 - cu) * (20 - cv) + 300 * (25 - cu) * (5 - cv) // −51,428.6
    expectRelative(result.areaMm2, area, POLYHEDRON)
    expect(result.centroidMm?.[0]).toBeCloseTo(cu, 9)
    expect(result.centroidMm?.[1]).toBeCloseTo(cv, 9)
    expectRelative(result.IxxMm4, ixx, POLYHEDRON)
    expectRelative(result.IyyMm4, iyy, POLYHEDRON)
    expectRelative(result.IxyMm4, ixy, POLYHEDRON)
    const principal = /** @type {NonNullable<typeof result.principal>} */ (result.principal)
    expectRelative(principal.I1Mm4, (ixx + iyy) / 2 + Math.abs(ixy), POLYHEDRON) // 145,833.3
    expectRelative(principal.I2Mm4, (ixx + iyy) / 2 - Math.abs(ixy), POLYHEDRON) // 42,976.2
    // An equal-leg angle's principal axes are its diagonals. The strong one runs (1, 1)/√2, the
    // diagonal through the corner, which both leg tips lie farthest from:
    // I(45°) = Ixx·½ + Iyy·½ − Ixy = 94,404.8 + 51,428.6 = I1.
    expect(Math.abs(principal.axis1[0])).toBeCloseTo(Math.SQRT1_2, 9)
    expect(principal.axis1[0] * principal.axis1[1]).toBeGreaterThan(0)
    // The farthest fibre from the u axis is the upright's top, 40 − 13.57 above the centroid.
    const fibre = /** @type {NonNullable<typeof result.extremeFibreMm>} */ (result.extremeFibreMm)
    expect(fibre.aboutU.positiveMm).toBeCloseTo(40 - cv, 9)
    expect(fibre.aboutU.negativeMm).toBeCloseTo(cv, 9)
  })

  it('a Ø40 cylinder at the default resolution: A = πr², I = πr⁴/4, within 1 %', () => {
    const rod = evaluateOp('primitive.cylinder', { diameter: 40, height: 50 }, { policy })
    const result = ok(sectionOf(/** @type {any} */ (rod), atZ(3)))
    expectRelative(result.areaMm2, Math.PI * 20 ** 2, TESSELLATED)
    expectRelative(result.IxxMm4, (Math.PI * 20 ** 4) / 4, TESSELLATED)
    expectRelative(result.IyyMm4, (Math.PI * 20 ** 4) / 4, TESSELLATED)
  })

  it('a Ø40 sphere cut through its centre: A = πr², within 1 %', () => {
    const ball = evaluateOp('primitive.sphere', { diameter: 40 }, { policy })
    const result = ok(sectionOf(/** @type {any} */ (ball), { pointMm: [0, 0, 0], normal: [1, 0, 0] }))
    expectRelative(result.areaMm2, Math.PI * 20 ** 2, TESSELLATED)
  })

  it('a hollow tube Ø40/Ø20: one island and one hole wound the other way; I = π(R⁴ − r⁴)/4 within 1 %', () => {
    const outer = evaluateOp('primitive.cylinder', { diameter: 40, height: 50 }, { policy })
    const inner = evaluateOp('primitive.cylinder', { diameter: 20, height: 60 }, { policy })
    const tube = /** @type {any} */ (booleans.subtract(/** @type {any} */ (outer), /** @type {any} */ (inner)))
    const result = ok(sectionOf(tube, atZ(0)))
    expect(result.islands).toBe(1)
    expect(result.holes).toBe(1)
    const hole = result.loops.find((loop) => loop.hole)
    expect(hole?.areaMm2).toBeLessThan(0)
    expectRelative(result.areaMm2, Math.PI * (20 ** 2 - 10 ** 2), TESSELLATED)
    expectRelative(result.IxxMm4, (Math.PI * (20 ** 4 - 10 ** 4)) / 4, TESSELLATED)
  })

  it('a square tube 40 × 40 with a 20 × 20 hole is exact: A = 1200, I = (40⁴ − 20⁴)/12', () => {
    const block = booleans.subtract(primitives.cuboid({ size: [40, 40, 10] }), primitives.cuboid({ size: [20, 20, 20] }))
    const result = ok(sectionOf(block, atZ(0)))
    expect(result.islands).toBe(1)
    expect(result.holes).toBe(1)
    expectRelative(result.areaMm2, 1200, POLYHEDRON)
    expectRelative(result.IxxMm4, (40 ** 4 - 20 ** 4) / 12, POLYHEDRON)
    expectRelative(result.IyyMm4, (40 ** 4 - 20 ** 4) / 12, POLYHEDRON)
  })

  it('two separate islands: areas add, and each counts its distance from the shared centroid', () => {
    const left = primitives.cuboid({ size: [10, 20, 30], center: [-20, 0, 0] })
    const right = primitives.cuboid({ size: [10, 20, 30], center: [20, 0, 0] })
    const result = ok(sectionOf(booleans.union(left, right), atZ(0)))
    expect(result.islands).toBe(2)
    expect(result.holes).toBe(0)
    expectRelative(result.areaMm2, 400, POLYHEDRON)
    expect(result.centroidMm?.[0]).toBeCloseTo(0, 9)
    expectRelative(result.IxxMm4, 2 * ((10 * 20 ** 3) / 12), POLYHEDRON)
    expectRelative(result.IyyMm4, 2 * ((20 * 10 ** 3) / 12 + 200 * 20 ** 2), POLYHEDRON)
    expect(/** @type {any} */ (result.extremeFibreMm).aboutV.positiveMm).toBeCloseTo(25, 9)
  })

  it('a bar translated and rotated, cut by the plane moved with it, gives the same principal values', () => {
    const bar = primitives.cuboid({ size: [20, 40, 100] })
    const matrix = maths.mat4.multiply(
      maths.mat4.create(),
      maths.mat4.fromTranslation(maths.mat4.create(), [15, -8, 33]),
      maths.mat4.multiply(
        maths.mat4.create(),
        maths.mat4.fromZRotation(maths.mat4.create(), 0.7),
        maths.mat4.multiply(maths.mat4.create(), maths.mat4.fromYRotation(maths.mat4.create(), 0.5), maths.mat4.fromXRotation(maths.mat4.create(), 0.3))
      )
    )
    const moved = transforms.transform(matrix, bar)
    const pointMm = /** @type {[number, number, number]} */ ([...maths.vec3.transform(maths.vec3.create(), [0, 0, 7], matrix)])
    const tip = maths.vec3.transform(maths.vec3.create(), [0, 0, 8], matrix)
    const normal = /** @type {[number, number, number]} */ ([tip[0] - pointMm[0], tip[1] - pointMm[1], tip[2] - pointMm[2]])
    const result = ok(sectionOf(moved, { pointMm, normal }))
    const principal = /** @type {NonNullable<typeof result.principal>} */ (result.principal)
    expectRelative(result.areaMm2, 800, POLYHEDRON)
    expectRelative(principal.I1Mm4, (20 * 40 ** 3) / 12, POLYHEDRON)
    expectRelative(principal.I2Mm4, (40 * 20 ** 3) / 12, POLYHEDRON)
    // The centroid, taken back to world space, is where the bar's axis meets the plane.
    const centroidWorld = /** @type {number[]} */ (result.centroidWorldMm)
    for (let axis = 0; axis < 3; axis += 1) expect(centroidWorld[axis]).toBeCloseTo(pointMm[axis], 6)
  })
})

describe('sectionOf — degenerate planes and bodies (TODO/FIND-core-135)', () => {
  it('a plane that misses the body is an empty section, not an error', () => {
    const result = ok(sectionOf(primitives.cuboid({ size: [10, 10, 10] }), atZ(50)))
    expect(result.empty).toBe(true)
    expect(result.loops).toEqual([])
    expect(result.areaMm2).toBe(0)
    expect(result.IxxMm4).toBe(0)
    expect(result.centroidMm).toBeNull()
    expect(result.principal).toBeNull()
    expect(result.extremeFibreMm).toBeNull()
  })

  it('a plane lying on a face reads that face: the top and the bottom of a bar each give its full cut', () => {
    const bar = primitives.cuboid({ size: [20, 40, 100] })
    for (const z of [50, -50]) {
      const result = ok(sectionOf(bar, atZ(z)))
      expectRelative(result.areaMm2, 800, POLYHEDRON)
      expectRelative(result.IxxMm4, (20 * 40 ** 3) / 12, POLYHEDRON)
    }
  })

  it('a plane on a step face reads the larger side: an L standing on its foot, cut at the foot’s top', () => {
    const outline = geometries.geom2.fromPoints([
      [0, 0],
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 40],
      [0, 40],
    ])
    // Extruded along z, then turned so the outline's y runs up world z: the cut z = 10 is the foot's top.
    const standing = transforms.rotateX(Math.PI / 2, extrusions.extrudeLinear({ height: 20 }, outline))
    const result = ok(sectionOf(standing, atZ(10)))
    expectRelative(result.areaMm2, 40 * 20, 1e-6)
  })

  it('a plane touching only an edge is an empty section', () => {
    // A 10 mm cube turned 45° about x: its top edge runs along x at z = 5√2.
    const diamond = transforms.rotateX(Math.PI / 4, primitives.cuboid({ size: [10, 10, 10] }))
    const result = ok(sectionOf(diamond, atZ(5 * Math.SQRT2)))
    expect(result.empty).toBe(true)
    expect(result.areaMm2).toBe(0)
  })

  it('a plane through a vertex: an octahedron cut at its apex is empty, at its equator a diamond of 2r²', () => {
    const r = 12
    const body = octahedron(r)
    expect(ok(sectionOf(body, atZ(r))).empty).toBe(true)
    const equator = ok(sectionOf(body, atZ(0)))
    expect(equator.islands).toBe(1)
    expectRelative(equator.areaMm2, 2 * r ** 2, POLYHEDRON)
    // A square of side r√2 turned 45°: I = s⁴/12 = r⁴/3 about either axis.
    expectRelative(equator.IxxMm4, r ** 4 / 3, POLYHEDRON)
    expectRelative(equator.IyyMm4, r ** 4 / 3, POLYHEDRON)
    // Its loop holds no doubled corners where the plane met a vertex.
    const points = equator.loops[0].pointsMm
    expect(points).toHaveLength(4)
  })

  it('a zero-thickness sliver gives an empty section, not a zero-area loop or NaN', () => {
    /** @type {[number, number, number][]} */
    const square = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
    ]
    const sliver = geometries.geom3.create([
      geometries.poly3.create(square),
      geometries.poly3.create([...square].reverse()),
    ])
    const result = ok(sectionOf(sliver, { pointMm: [5, 0, 0], normal: [1, 0, 0] }))
    expect(result.empty).toBe(true)
    expect(result.loops).toEqual([])
    expect(Number.isNaN(result.areaMm2)).toBe(false)
  })

  it('an open body is refused with a sentence, as check_printability reports open edges', () => {
    const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] }))
    const result = sectionOf(geometries.geom3.create(polygons.slice(1)), atZ(0))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/^Not watertight: 4 edges are open/)
  })

  it('a non-manifold body is refused', () => {
    const a = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 5] }))
    const b = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10], center: [15, 15, 5] }))
    const result = sectionOf(geometries.geom3.create([...a, ...b]), atZ(5))
    expect(result.ok).toBe(false)
  })
})

describe('sectionOf — a cut a hair from a corner (TODO/core-215)', () => {
  it('keeps the corner when the crossings bunched at it are where the loop starts and ends', () => {
    const [length, width, height] = [110.5, 6.3, 3.2]
    const tube = booleans.subtract(primitives.cuboid({ size: [length, width, height] }), primitives.cuboid({ size: [2 * length, 3.4, 1.7] }))
    const area = width * height - 3.4 * 1.7
    // Square to a line 0.13° off the tube's length, from just clear of its end face to well inside.
    const [y, z] = [-0.22, 0.095]
    for (const xMm of [0.0078, 0.009, 0.012, 0.015, 0.1, 5]) {
      const share = xMm / length
      const result = ok(sectionOf(tube, { pointMm: [-length / 2 + xMm, y * share, z * share], normal: [length, y, z] }))
      expectRelative(result.areaMm2, area, 1e-3)
      expect(result.holes).toBe(1)
    }
  })
})

describe('sectionOf — closed findings re-run (TODO/FIND-core-135)', () => {
  it('core-093: a 24-tooth helical gear cuts into one clean loop per edge of the profile, no spurious zero-area loops', () => {
    const gear = evaluateOp('gear.spur', { teeth: 24, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 25 })
    const mass = massPropertiesOf(gear)
    if (!mass.ok) throw new Error(mass.reason)
    // Every cut across a helical gear is its profile turned, so every area is V / thickness.
    for (const fraction of [0.25, 0.5, 0.8]) {
      const z = mass.centroidMm[2] + (fraction - 0.5) * 10
      const result = ok(sectionOf(gear, atZ(z)))
      expect(result.islands).toBe(1)
      for (const loop of result.loops) expect(Math.abs(loop.areaMm2)).toBeGreaterThan(1)
      expectRelative(result.areaMm2, mass.volumeMm3 / 10, TESSELLATED)
    }
  })
})
