// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { add, createGroup, markSeparateParts } from '../kernel/group.js'
import { evaluateOp } from '../kernel/index.js'
import { analyseGeometry } from '../kernel/measure.js'
import { policyFor } from '../kernel/tessellation.js'
import { closedShellsOf, massPropertiesOf } from './massProperties.js'

const { booleans, geometries, primitives, transforms } = modeling

/**
 * Mass properties of a body (`TODO/FIND-core-135`): volume, centroid and the inertia tensor,
 * by the divergence theorem over the triangles the export writes. Density is not applied
 * (unit density), so the tensor is in mm⁵; `core-136` multiplies by a material's density.
 *
 * Tolerances, as the task states them: relative 1e-6 for polyhedra (exact up to float
 * rounding), 1 % for curves tessellated at the app's default resolution (`normal`).
 */

const POLYHEDRON = 1e-6
const TESSELLATED = 0.01
/** The resolution a new document starts at (`DEFAULT_RESOLUTION`). */
const policy = policyFor('normal')

/**
 * `expected` within a relative tolerance (an absolute floor of `tolerance` for a zero target).
 *
 * @param {number} actual
 * @param {number} expected
 * @param {number} tolerance
 */
function expectRelative(actual, expected, tolerance) {
  const scale = Math.max(Math.abs(expected), 1)
  expect(Math.abs(actual - expected) / scale).toBeLessThanOrEqual(tolerance)
}

/**
 * @param {import('./massProperties.js').MassPropertiesResult} result
 * @returns {import('./massProperties.js').MassProperties}
 */
function ok(result) {
  if (!result.ok) throw new Error(`expected mass properties, got a refusal: ${result.reason}`)
  return result
}

/** @param {number[]} values @returns {number[]} */
const descending = (values) => [...values].sort((a, b) => b - a)

/**
 * A regular octahedron with its six corners on the axes at ±r: an exact polyhedron with no box faces.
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

describe('massPropertiesOf — closed forms (TODO/FIND-core-135)', () => {
  it('a 10 × 20 × 30 box off the origin: V = abc, centroid at its centre, I = V(b² + c²)/12', () => {
    const box = primitives.cuboid({ size: [10, 20, 30], center: [1, 2, 3] })
    const result = ok(massPropertiesOf(box))
    const volume = 6000
    expectRelative(result.volumeMm3, volume, POLYHEDRON)
    expect(result.centroidMm[0]).toBeCloseTo(1, 9)
    expect(result.centroidMm[1]).toBeCloseTo(2, 9)
    expect(result.centroidMm[2]).toBeCloseTo(3, 9)
    const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = result.inertiaTensorMm5
    expectRelative(xx, (volume * (20 ** 2 + 30 ** 2)) / 12, POLYHEDRON)
    expectRelative(yy, (volume * (10 ** 2 + 30 ** 2)) / 12, POLYHEDRON)
    expectRelative(zz, (volume * (10 ** 2 + 20 ** 2)) / 12, POLYHEDRON)
    // About the centroid, a box's products of inertia vanish; the tensor is symmetric.
    for (const off of [xy, xz, yz]) expect(Math.abs(off)).toBeLessThan(1e-6 * xx)
    expect(xy).toBe(yx)
    expect(xz).toBe(zx)
    expect(yz).toBe(zy)
    const [first, second, third] = result.principalMomentsMm5
    expectRelative(first, 650_000, POLYHEDRON)
    expectRelative(second, 500_000, POLYHEDRON)
    expectRelative(third, 250_000, POLYHEDRON)
    // The largest moment is about x, the box's shortest side.
    expect(Math.abs(result.principalAxes[0][0])).toBeCloseTo(1, 9)
  })

  it('agrees with analyseGeometry on volume and centre of mass, so the two never drift apart', () => {
    const box = primitives.cuboid({ size: [10, 20, 30], center: [1, 2, 3] })
    const ours = ok(massPropertiesOf(box))
    const theirs = analyseGeometry(box)
    expectRelative(ours.volumeMm3, theirs.volumeMm3, POLYHEDRON)
    for (let axis = 0; axis < 3; axis += 1) expect(ours.centroidMm[axis]).toBeCloseTo(theirs.centerOfMassMm[axis], 6)
  })

  it('a regular octahedron: V = 4r³/3, I = V·r²/5 about every axis', () => {
    const r = 12
    const result = ok(massPropertiesOf(octahedron(r)))
    const volume = (4 * r ** 3) / 3
    expectRelative(result.volumeMm3, volume, POLYHEDRON)
    for (const moment of result.principalMomentsMm5) expectRelative(moment, (volume * r ** 2) / 5, POLYHEDRON)
  })

  it('a Ø40 × 50 cylinder at the default resolution: V = πr²h, I_zz = Vr²/2, I_xx = V(3r² + h²)/12, within 1 %', () => {
    const cylinder = evaluateOp('primitive.cylinder', { diameter: 40, height: 50 }, { policy })
    const result = ok(massPropertiesOf(/** @type {any} */ (cylinder)))
    const r = 20
    const h = 50
    const volume = Math.PI * r ** 2 * h
    expectRelative(result.volumeMm3, volume, TESSELLATED)
    const [[xx], [, yy], [, , zz]] = result.inertiaTensorMm5
    expectRelative(zz, (volume * r ** 2) / 2, TESSELLATED)
    expectRelative(xx, (volume * (3 * r ** 2 + h ** 2)) / 12, TESSELLATED)
    expectRelative(yy, (volume * (3 * r ** 2 + h ** 2)) / 12, TESSELLATED)
  })

  it('a Ø40 sphere at the default resolution: V = 4πr³/3 within 1 %, centred', () => {
    const sphere = evaluateOp('primitive.sphere', { diameter: 40 }, { policy })
    const result = ok(massPropertiesOf(/** @type {any} */ (sphere)))
    const r = 20
    expectRelative(result.volumeMm3, (4 / 3) * Math.PI * r ** 3, TESSELLATED)
    for (const coordinate of result.centroidMm) expect(Math.abs(coordinate)).toBeLessThan(1e-6)
  })

  it('a Ø80 sphere at the default resolution: I = 2Vr²/5 within 1 %', () => {
    // Measured: at Ø40 (48 segments) the faceted sphere's inertia itself reads 1.14 % under the
    // round one, its volume 0.71 % under; the mesh, not the integral (polyhedra above are exact).
    // The 0.05 mm chord tolerance is absolute, so the Ø80 sphere's 64 segments come in under 1 %.
    const sphere = evaluateOp('primitive.sphere', { diameter: 80 }, { policy })
    const result = ok(massPropertiesOf(/** @type {any} */ (sphere)))
    const r = 40
    const volume = (4 / 3) * Math.PI * r ** 3
    for (const moment of result.principalMomentsMm5) expectRelative(moment, (2 * volume * r ** 2) / 5, TESSELLATED)
  })

  it('a hollow tube Ø40/Ø20 × 50: V = π(R² − r²)h, I_zz = V(R² + r²)/2, within 1 %', () => {
    const outer = evaluateOp('primitive.cylinder', { diameter: 40, height: 50 }, { policy })
    const inner = evaluateOp('primitive.cylinder', { diameter: 20, height: 60 }, { policy })
    const tube = /** @type {any} */ (booleans.subtract(/** @type {any} */ (outer), /** @type {any} */ (inner)))
    const result = ok(massPropertiesOf(tube))
    const volume = Math.PI * (20 ** 2 - 10 ** 2) * 50
    expectRelative(result.volumeMm3, volume, TESSELLATED)
    expectRelative(result.inertiaTensorMm5[2][2], (volume * (20 ** 2 + 10 ** 2)) / 2, TESSELLATED)
  })

  it('a body translated and rotated keeps its volume and principal moments; its centroid moves with it', () => {
    const box = primitives.cuboid({ size: [10, 20, 30] })
    const moved = transforms.translate([40, -25, 70], transforms.rotate([0.3, 0.5, 0.7], box))
    const before = ok(massPropertiesOf(box))
    const after = ok(massPropertiesOf(moved))
    expectRelative(after.volumeMm3, before.volumeMm3, POLYHEDRON)
    after.principalMomentsMm5.forEach((moment, index) => expectRelative(moment, before.principalMomentsMm5[index], POLYHEDRON))
    expect(after.centroidMm[0]).toBeCloseTo(40, 6)
    expect(after.centroidMm[1]).toBeCloseTo(-25, 6)
    expect(after.centroidMm[2]).toBeCloseTo(70, 6)
    // Each principal axis is unit length and the three are mutually perpendicular.
    const [a, b, c] = after.principalAxes
    const dot = (/** @type {number[]} */ p, /** @type {number[]} */ q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
    for (const axis of [a, b, c]) expect(dot(axis, axis)).toBeCloseTo(1, 9)
    expect(Math.abs(dot(a, b))).toBeLessThan(1e-9)
    expect(Math.abs(dot(b, c))).toBeLessThan(1e-9)
    expect(Math.abs(dot(a, c))).toBeLessThan(1e-9)
    // The tensor rotated by its own axes is the diagonal of principal moments: I·a = λ·a.
    const tensor = after.inertiaTensorMm5
    const times = tensor.map((row) => dot(row, a))
    for (let axis = 0; axis < 3; axis += 1) expect(times[axis]).toBeCloseTo(after.principalMomentsMm5[0] * a[axis], 3)
    expect(descending(after.principalMomentsMm5)).toEqual(after.principalMomentsMm5)
  })
})

describe('massPropertiesOf — what the export writes (TODO/FIND-core-135)', () => {
  it('a group of separate parts is the sum of its parts, as its exported shells are', () => {
    const a = primitives.cuboid({ size: [10, 10, 10], center: [-20, 0, 0] })
    const b = primitives.cuboid({ size: [10, 10, 10], center: [20, 0, 0] })
    const group = markSeparateParts(add(add(createGroup('pair'), a, 'a'), b, 'b'))
    const result = ok(massPropertiesOf(group))
    expectRelative(result.volumeMm3, 2000, POLYHEDRON)
    expect(result.centroidMm[0]).toBeCloseTo(0, 9)
    // Parallel axes: each cube's own V·s²/6 plus V·d² about the shared centroid's y and z axes.
    expectRelative(result.inertiaTensorMm5[1][1], 2 * ((1000 * 200) / 12 + 1000 * 400), POLYHEDRON)
  })

  it('a hidden part counts for nothing, as in check_printability', () => {
    const shown = primitives.cuboid({ size: [10, 10, 10] })
    const hidden = primitives.cuboid({ size: [50, 50, 50], center: [100, 0, 0] })
    const group = add(add(createGroup('with a hidden part'), shown, 'shown'), hidden, 'tap', { hidden: true })
    const result = ok(massPropertiesOf(group))
    expectRelative(result.volumeMm3, 1000, POLYHEDRON)
    expect(result.centroidMm[0]).toBeCloseTo(0, 9)
  })

  it('a 24-tooth helical gear (its hidden pitch part left out) matches analyseGeometry', () => {
    const gear = evaluateOp('gear.spur', { teeth: 24, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 25 })
    const result = ok(massPropertiesOf(gear))
    expectRelative(result.volumeMm3, analyseGeometry(gear).volumeMm3, POLYHEDRON)
  })

  it('remembers its answer for the same geometry object', () => {
    const box = primitives.cuboid({ size: [10, 20, 30] })
    expect(massPropertiesOf(box)).toBe(massPropertiesOf(box))
    expect(closedShellsOf(box)).toBe(closedShellsOf(box))
  })
})

describe('massPropertiesOf — degenerate bodies are refused with a sentence (TODO/FIND-core-135)', () => {
  it('an open body (one face missing) is refused, naming the open edges and where', () => {
    const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] }))
    const open = geometries.geom3.create(polygons.slice(1))
    const result = massPropertiesOf(open)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toMatch(/^Not watertight: 4 edges are open or shared by more than two faces, first at \(/)
    expect(result.reason).toMatch(/repair it first\.$/)
  })

  it('a non-manifold body (two cubes sharing only an edge) is refused', () => {
    const a = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10], center: [5, 5, 5] }))
    const b = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10], center: [15, 15, 5] }))
    const result = massPropertiesOf(geometries.geom3.create([...a, ...b]))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/^Not watertight: /)
  })

  it('a zero-thickness sliver (a square and its back face) encloses no volume and is refused, not NaN', () => {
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
    const result = massPropertiesOf(sliver)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/encloses no volume/)
  })

  it('an empty solid is refused', () => {
    const result = massPropertiesOf(geometries.geom3.create())
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/no solid geometry/)
  })

  it('an inside-out body is refused rather than reported with a negative volume', () => {
    const inverted = geometries.geom3.invert(primitives.cuboid({ size: [10, 10, 10] }))
    const result = massPropertiesOf(inverted)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/inside out/)
  })
})
