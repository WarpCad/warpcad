// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

// The user's saved project from the TODO/core-051 report, as text.
import chamferErrorProject from '../../../examples/chamfer error.ndjson?raw'

import { alignInsetContours, chamferRim, filletRim, RIM_ORIENTATIONS } from './fillet.js'
import { buildLoft } from './loft.js'
import { makeWatertight, openEdgesOf } from './watertight.js'
import { loftRings } from '../../sketch/resample.js'

// Heavy kernel/library work: slow-but-correct under full-suite load, so a file-level budget (TODO/testing-004).
vi.setConfig({ testTimeout: 30_000 })

const { booleans, expansions, extrusions, geometries, measurements, minkowski, modifiers, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * `@jscad/modeling` 2.13.0 mis-types this one: `operations/modifiers/index.d.ts`
 * re-exports the `default` of `generalize.js`, which only has named exports, so the
 * property types as a module namespace and `tsc` calls it uncallable. The runtime
 * export is a normal function. Cast once here rather than at the call site.
 *
 * @type {(options: { snap?: boolean, triangulate?: boolean }, geometry: Geom3) => Geom3}
 */
const generalize = /** @type {any} */ (modifiers).generalize

/**
 * Volume removed from a rim by a quarter-circle profile, derived rather than measured.
 *
 * Sweeping the cross-section inward by `δ(z) = r(1 − √(1 − (z/r)²))` removes
 * `∫₀ʳ [P·δ(z) − C·δ(z)²] dz`, where `P` is the footprint perimeter and `C` is the
 * footprint's Steiner corner constant — `Σ cot(θᵢ/2)` over the interior angles, which
 * is `+1` for each 90° convex corner and `−1` for each 270° reflex one. Substituting
 * `z = r·sin t` and integrating gives the two constants below:
 * `∫₀¹(1 − √(1 − p²))dp = 1 − π/4` and `∫₀¹(1 − √(1 − p²))²dp = 1 + 2/3 − π/2`.
 *
 * `C = 4` for both fixtures here is not assumed — it was measured against
 * `offset({delta: -δ})` at four deltas on both footprints and came back 3.9977–4.0182.
 *
 * @param {number} perimeterMm Footprint perimeter.
 * @param {number} corners Steiner corner constant.
 * @param {number} radiusMm
 * @returns {number} Cubic millimetres.
 */
function filletRemoved(perimeterMm, corners, radiusMm) {
  const linear = 1 - Math.PI / 4
  const corner = 1 + 2 / 3 - Math.PI / 2
  return perimeterMm * radiusMm ** 2 * linear - corners * radiusMm ** 3 * corner
}

/**
 * The same integral for a straight 45° profile, `δ(z) = z`. Exact in two slices, so a
 * chamfer has no discretisation error to allow for.
 *
 * @param {number} perimeterMm
 * @param {number} corners
 * @param {number} radiusMm
 * @returns {number} Cubic millimetres.
 */
function chamferRemoved(perimeterMm, corners, radiusMm) {
  return (perimeterMm * radiusMm ** 2) / 2 - (corners * radiusMm ** 3) / 3
}

/** A 20mm cube: perimeter 80mm, four convex corners. */
const cube20 = () => primitives.cuboid({ size: [20, 20, 20] })

/**
 * A 35×20×20 bar built as a *boolean union* of two overlapping cubes — the
 * "representative non-primitive mesh" `TODO/core-003` asks the sweep to be tried on,
 * rather than a raw primitive edge. Perimeter 110mm, four convex corners.
 *
 * @returns {Geom3}
 */
const unionBar = () =>
  booleans.union(cube20(), primitives.cuboid({ size: [20, 20, 20], center: [15, 0, 0] }))

/**
 * An L-shaped extrusion whose footprint has a **reflex** corner, so the rim sweep has
 * to round a concave turn as well as convex ones. Perimeter 120mm; five convex corners
 * and one reflex, so `C = 5 − 1 = 4`.
 *
 * @returns {Geom3}
 */
const reflexL = () =>
  booleans.union(
    primitives.cuboid({ size: [30, 10, 20] }),
    primitives.cuboid({ size: [10, 30, 20], center: [-10, 10, 0] })
  )

/** @param {Geom3} geometry */
const volumeOf = (geometry) => measurements.measureVolume(geometry)

describe('filletRim', () => {
  it('removes the hand-computed volume from a cube rim', () => {
    // 512 slices, not 128 (TODO/io-006): 128 only ever matched to 2 places because the
    // projected section was ~6e-5 mm too wide on every side, which kept back ~0.013 mm³
    // and happened to cancel the chorded profile's own error. With the section snapped
    // onto the solid's real corners the sweep converges onto the hand value from below
    // (128: −0.013, 512: −0.0008, 1024: −0.0002 mm³), so it needs the finer profile.
    const filleted = filletRim({ radius: 3, segments: 512 }, cube20())
    // 8000 − 144.159 = 7855.841mm³
    expect(volumeOf(filleted)).toBeCloseTo(8000 - filletRemoved(80, 4, 3), 2)
  })

  it('leaves the bounding box alone — it removes rim material, it does not shrink the solid', () => {
    const before = measurements.measureBoundingBox(cube20())
    const after = measurements.measureBoundingBox(filletRim({ radius: 3, segments: 32 }, cube20()))
    for (const corner of [0, 1]) {
      for (const axis of [0, 1, 2]) {
        expect(after[corner][axis]).toBeCloseTo(before[corner][axis], 3)
      }
    }
  })

  it('works on a boolean-union result, not just a primitive edge', () => {
    // 512 slices for the same reason as the cube above (TODO/io-006).
    const filleted = filletRim({ radius: 3, segments: 512 }, unionBar())
    // 14000 − 202.102 = 13797.898mm³
    expect(volumeOf(filleted)).toBeCloseTo(14000 - filletRemoved(110, 4, 3), 2)
  })

  it('rounds a reflex footprint corner as well as convex ones', () => {
    const filleted = filletRim({ radius: 2, segments: 256 }, reflexL())
    const expected = 10000 - filletRemoved(120, 4, 2)
    // Looser than the cases above on purpose: this fixture uses a 2mm radius, so the
    // volume actually at stake is ~100mm³ and the chorded profile's residual error is
    // a larger share of it. 4e-5 relative is ~0.4mm³ — see the convergence test below.
    expect(Math.abs(volumeOf(filleted) - expected) / expected).toBeLessThan(5e-5)
  })

  it('converges on the analytic profile as segments rise, from below', () => {
    const expected = 8000 - filletRemoved(80, 4, 3)
    const coarse = volumeOf(filletRim({ radius: 3, segments: 8 }, cube20()))
    const fine = volumeOf(filletRim({ radius: 3, segments: 64 }, cube20()))
    // Chords cut inside the arc, so a coarse sweep always removes too much.
    expect(coarse).toBeLessThan(fine)
    expect(fine).toBeLessThan(expected + 1e-3)
    expect(Math.abs(fine - expected)).toBeLessThan(Math.abs(coarse - expected))
  })

  it('gives the same result on every face of a symmetric solid', () => {
    const volumes = RIM_ORIENTATIONS.map((orientation) =>
      volumeOf(filletRim({ radius: 3, orientation, segments: 64 }, cube20()))
    )
    for (const volume of volumes) expect(volume).toBeCloseTo(volumes[0], 6)
  })
})

describe('chamferRim', () => {
  it('removes the hand-computed volume from a cube rim, exactly', () => {
    // A straight profile needs no discretisation, so this matches to 0.02mm³.
    expect(volumeOf(chamferRim({ radius: 3 }, cube20()))).toBeCloseTo(8000 - chamferRemoved(80, 4, 3), 1)
  })

  it('works on a boolean-union result', () => {
    expect(volumeOf(chamferRim({ radius: 3 }, unionBar()))).toBeCloseTo(
      14000 - chamferRemoved(110, 4, 3),
      1
    )
  })

  it('removes more material than a fillet of the same size', () => {
    // A straight profile cuts r²/2 of section per unit of rim where a quarter circle
    // cuts r²(1 − π/4), so the chamfer takes ~2.25× as much here — the corner terms
    // pull that below the 2.33 the linear terms alone would suggest.
    const chamfered = 8000 - volumeOf(chamferRim({ radius: 3 }, cube20()))
    const filleted = 8000 - volumeOf(filletRim({ radius: 3, segments: 128 }, cube20()))
    expect(chamfered / filleted).toBeCloseTo(chamferRemoved(80, 4, 3) / filletRemoved(80, 4, 3), 2)
  })
})

describe('rim ops reject what they cannot model, rather than returning wrong geometry', () => {
  it('refuses a rim band the solid is not prismatic through', () => {
    // A dome on top of the cube: the sweep would read one section and loft it straight
    // up, silently ADDING ~131mm³ where the dome narrows. Verified before the guard
    // existed — it returned 8576mm³ for an 8445mm³ solid without complaint.
    const domed = booleans.union(
      cube20(),
      transforms.translate([0, 0, 10], primitives.sphere({ radius: 6, segments: 32 }))
    )
    expect(() => filletRim({ radius: 3 }, domed)).toThrow(/walls square to the face/)
  })

  it('refuses a radius the cross-section cannot absorb, in both profiles', () => {
    const post = primitives.cuboid({ size: [4, 4, 20] })
    expect(() => filletRim({ radius: 3, segments: 32 }, post)).toThrow(/too narrow for a 3 mm Fillet/)
    // The chamfer case is why the guard samples its own fixed inset range: this lofts
    // from two slices, and two samples step straight over the collapse.
    expect(() => chamferRim({ radius: 3 }, post)).toThrow(/too narrow for a 3 mm Chamfer/)
    expect(volumeOf(filletRim({ radius: 1.5, segments: 32 }, post))).toBeLessThan(320)
  })

  it('rejects degenerate radii and unknown orientations by name', () => {
    expect(() => filletRim({ radius: 0 }, cube20())).toThrow(/non-zero number of millimetres/)
    expect(() => filletRim({ radius: NaN }, cube20())).toThrow(/non-zero number of millimetres/)
    expect(() => filletRim({ radius: 25 }, cube20())).toThrow(/narrower than the solid's 20mm extent/)
    expect(() => filletRim({ radius: -25 }, cube20())).toThrow(/narrower than the solid's 20mm extent/)
    expect(() => filletRim({ radius: 3, orientation: 'q+' }, cube20())).toThrow(/orientation must be one of/)
  })

  it('flares the rim outward on a negative radius, as V1 does (TODO/core-017)', () => {
    // `util.chamfer`'s slicer is `enlarge(slice, [-radius * 2, -radius * 2])`
    // (`jscad-utils/src/util.js:1608-1624`) and `util.enlarge` adds an absolute delta
    // to each dimension, so a negative radius grows the far slice instead of insetting
    // it. `sliceParams` reads `Math.abs(radius)` for the cut plane, so the band's
    // height and the face it sits on are unchanged — only the direction flips.
    //
    // `jscad-raspberrypi`'s `miniPiTFT.js:125` depends on this to build a clearance
    // frustum, and nothing else in this registry produces one. Rejecting the sign
    // (which this op used to do) forced that recipe to approximate the volume 10mm
    // too small in x and y.
    const flared = chamferRim({ radius: -3, orientation: 'z+' }, cube20())
    const [min, max] = measurements.measureBoundingBox(flared)
    // The face grows by the radius on every side; the band's height is unchanged, so
    // the solid neither gets taller nor moves.
    // 3 decimal places, the same tolerance the bounding-box test above uses and for
    // the same reason: `sectionAt` reads a cross-section through `project`, whose
    // `unionGeom2` round-trip inflates the outline by a shape-dependent ~6e-5mm. On
    // an inward rim that lands inside the remainder and never shows; on an outward
    // flare the loft *is* the bounding box, so it leaks out. 60 nanometres.
    expect(max[0] - min[0]).toBeCloseTo(26, 3)
    expect(max[1] - min[1]).toBeCloseTo(26, 3)
    expect(max[2] - min[2]).toBeCloseTo(20, 3)
    expect(min[2]).toBeCloseTo(-10, 3)

    // And it is a frustum, not a step: the added material tapers from nothing at the
    // cut plane to a full 3mm ledge at the face, so it is well under the 3mm-deep
    // prism a step would add.
    const stepVolume = 26 * 26 * 3 - 20 * 20 * 3
    const added = volumeOf(flared) - volumeOf(cube20())
    expect(added).toBeGreaterThan(0)
    expect(added).toBeLessThan(stepVolume)

    // The inward case is unchanged, and the two are genuinely opposite.
    expect(volumeOf(chamferRim({ radius: 3, orientation: 'z+' }, cube20()))).toBeLessThan(
      volumeOf(cube20())
    )
  })
})

/**
 * A plate with holes through it, built from primitives and `subtract` — not the sketch
 * primitive, so a failure here is the rim sweep's, not the sketch's. The plate's top face
 * is at `z = height / 2` and every hole runs right through it.
 *
 * Alongside the solid, this returns the two numbers the volume oracle needs, derived from
 * the construction rather than measured off the result (see {@link chamferRemoved}):
 *
 * - `perimeter`: every boundary of the top face, holes included, because the rim op
 *   bevels a hole's edge as well as the outside edge.
 * - `corners`: the Steiner constant `Σ tan(turnᵢ / 2)`, the δ² term of a mitred offset's
 *   area. A convex 90° corner adds 1, so an outside rectangle adds 4. A hole's corners are
 *   reflex corners of the *material* and subtract, so a square hole takes 4 away and a
 *   regular n-gon hole takes `n·tan(π/n)` (π in the limit) away.
 *
 * @param {object} spec
 * @param {[number, number]} spec.size Outside of the plate, millimetres.
 * @param {number} [spec.height]
 * @param {[number, number]} [spec.center] Plate centre in X/Y.
 * @param {Array<{ size: [number, number], center: [number, number] } | { radius: number, segments: number, center: [number, number] }>} spec.holes
 * @returns {{ solid: Geom3, perimeter: number, corners: number }}
 */
function plateWithHoles({ size, height = 10, center = [0, 0], holes }) {
  let solid = primitives.cuboid({ size: [size[0], size[1], height], center: [center[0], center[1], 0] })
  let perimeter = 2 * (size[0] + size[1])
  let corners = 4
  for (const hole of holes) {
    if ('radius' in hole) {
      const { radius, segments } = hole
      solid = booleans.subtract(
        solid,
        primitives.cylinder({ radius, segments, height: height * 3, center: [hole.center[0], hole.center[1], 0] })
      )
      perimeter += 2 * segments * radius * Math.sin(Math.PI / segments)
      corners -= segments * Math.tan(Math.PI / segments)
    } else {
      solid = booleans.subtract(
        solid,
        primitives.cuboid({ size: [hole.size[0], hole.size[1], height * 3], center: [hole.center[0], hole.center[1], 0] })
      )
      perimeter += 2 * (hole.size[0] + hole.size[1])
      corners -= 4
    }
  }
  return { solid, perimeter, corners }
}

/**
 * The user's plate from the 2026-10-04 report, built from the numbers in the saved
 * project itself (`examples/chamfer error.ndjson`): a 215.1 × 127.5 mm rectangle with a
 * 120.4 × 65.8 mm rectangular hole, extruded 10 mm. Read from the file, not retyped, so
 * the spec and the fixture cannot drift apart.
 *
 * @returns {{ solid: Geom3, perimeter: number, corners: number }}
 */
function usersPlate() {
  const sketch = chamferErrorProject
    .split('\n')
    .filter((/** @type {string} */ line) => line.trim() !== '')
    .map((/** @type {string} */ line) => JSON.parse(line))
    .find((/** @type {any} */ record) => record.op === 'primitive.sketch')
  const [outside, hole] = sketch.params.slices[0].profiles
  return plateWithHoles({
    size: [outside.widthMm, outside.heightMm],
    height: sketch.params.extrusion.heightMm,
    center: outside.centerMm,
    holes: [{ size: [hole.widthMm, hole.heightMm], center: hole.centerMm }],
  })
}

/**
 * Every holed fixture, with the radii each one takes. Each runs through *both* ops.
 *
 * @type {Array<[string, () => { solid: Geom3, perimeter: number, corners: number }, number[]]>}
 */
const HOLED_PLATES = [
  ["the user's plate (examples/chamfer error.ndjson)", usersPlate, [1, 2, 5]],
  ['a square hole', () => plateWithHoles({ size: [40, 40], holes: [{ size: [20, 20], center: [0, 0] }] }), [2]],
  ['a round hole', () => plateWithHoles({ size: [40, 40], holes: [{ radius: 10, segments: 32, center: [0, 0] }] }), [2]],
  [
    'two holes',
    () => plateWithHoles({ size: [60, 30], holes: [{ size: [10, 10], center: [-12, 0] }, { size: [10, 10], center: [12, 0] }] }),
    [2],
  ],
  ['an off-centre hole', () => plateWithHoles({ size: [40, 40], holes: [{ size: [10, 10], center: [8, -6] }] }), [2]],
  // Walls of 3 mm on two sides, meeting at the plate's corner: 1 mm fits, 2 mm does not
  // (that one is in the rejection block below).
  ['a hole near a corner', () => plateWithHoles({ size: [40, 40], holes: [{ size: [8, 8], center: [13, 13] }] }), [1]],
]

/** @type {Array<[string, 'chamferRim' | 'filletRim', number, () => { solid: Geom3, perimeter: number, corners: number }]>} */
const HOLED_ROWS = HOLED_PLATES.flatMap(([name, build, radii]) =>
  radii.flatMap((radius) => /** @type {const} */ (['chamferRim', 'filletRim']).map((op) => /** @type {any} */ ([name, op, radius, build])))
)

/**
 * Volume a rim op removes (positive radius) or adds (negative), per the analytic oracle.
 * For a flare the offset runs the other way, `A(δ) = A₀ + P·δ + C·δ²`, so the corner term
 * changes sign.
 *
 * @param {'chamferRim' | 'filletRim'} op
 * @param {number} perimeter
 * @param {number} corners
 * @param {number} radius
 * @returns {number} Removed volume, mm³; negative when material is added.
 */
function oracleRemoved(op, perimeter, corners, radius) {
  const r = Math.abs(radius)
  const linear = op === 'chamferRim' ? (perimeter * r ** 2) / 2 : perimeter * r ** 2 * (1 - Math.PI / 4)
  const corner = op === 'chamferRim' ? (corners * r ** 3) / 3 : corners * r ** 3 * (1 + 2 / 3 - Math.PI / 2)
  return radius > 0 ? linear - corner : -(linear + corner)
}

/**
 * The relative tolerance each op is held to. A chamfer is exact in two slices, so only the
 * section read (≤ 1e-3 mm of slab) is left: 0.1 %. A fillet's chords cut inside the arc
 * (see `DEFAULT_RIM_SEGMENTS`): 1 %. Every wrong result in the TODO's table was out by
 * more than 25 %.
 */
const RIM_TOLERANCE = { chamferRim: 1e-3, filletRim: 1e-2 }

/**
 * @param {'chamferRim' | 'filletRim'} op
 * @param {{ radius: number, orientation?: string }} options
 * @param {Geom3} solid
 * @returns {Geom3}
 */
const runRim = (op, options, solid) => (op === 'chamferRim' ? chamferRim(options, solid) : filletRim(options, solid))

describe('rim ops on a face with holes (TODO/core-051)', () => {
  it.each(HOLED_ROWS)('%s: %s r=%d removes the analytic volume from the outside edge and the hole', (_name, op, radius, build) => {
    const { solid, perimeter, corners } = build()
    const removed = volumeOf(solid) - volumeOf(runRim(op, { radius }, solid))
    const expected = oracleRemoved(op, perimeter, corners, radius)
    expect(removed).toBeGreaterThan(0)
    expect(Math.abs(removed - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
  })

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))(
    '%s: an island inside a hole is bevelled too (a tube with a post standing in it)',
    (op) => {
      // Three contours on one face: the tube's outside, its bore, and the post's outside —
      // the post is an island in the bore. Every one of them is a rim the op bevels.
      const tube = booleans.subtract(primitives.cuboid({ size: [40, 40, 10] }), primitives.cuboid({ size: [30, 30, 30] }))
      const solid = booleans.union(tube, primitives.cuboid({ size: [10, 10, 10] }))
      const removed = volumeOf(solid) - volumeOf(runRim(op, { radius: 1.5 }, solid))
      // 160 + 120 + 40 mm of rim; corners +4 (outside) −4 (bore) +4 (post).
      const expected = oracleRemoved(op, 320, 4, 1.5)
      expect(Math.abs(removed - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
    }
  )

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))(
    '%s: works on a face that is not z+ (z− and y+), through the canonical frame',
    (op) => {
      const { solid, perimeter, corners } = plateWithHoles({ size: [40, 40], holes: [{ size: [20, 20], center: [0, 0] }] })
      const expected = oracleRemoved(op, perimeter, corners, 2)
      // The plate is symmetric through z = 0, so its z− face is the same rim.
      const bottom = volumeOf(solid) - volumeOf(runRim(op, { radius: 2, orientation: 'z-' }, solid))
      expect(Math.abs(bottom - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
      // Turned so its holed face points +Y: rotateX(−90°) carries +Z onto +Y.
      const turned = transforms.rotateX(-Math.PI / 2, solid)
      const side = volumeOf(turned) - volumeOf(runRim(op, { radius: 2, orientation: 'y+' }, turned))
      expect(Math.abs(side - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
    }
  )

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))(
    '%s: a negative radius flares the outside edge outward and shrinks the hole (TODO/core-017)',
    (op) => {
      for (const build of [
        () => plateWithHoles({ size: [40, 40], holes: [{ size: [20, 20], center: [0, 0] }] }),
        () => plateWithHoles({ size: [40, 40], holes: [{ radius: 10, segments: 32, center: [0, 0] }] }),
      ]) {
        const { solid, perimeter, corners } = build()
        const flared = runRim(op, { radius: -2 }, solid)
        const added = volumeOf(flared) - volumeOf(solid)
        const expected = -oracleRemoved(op, perimeter, corners, -2)
        expect(added).toBeGreaterThan(0)
        expect(Math.abs(added - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
        // The face grew 2 mm on every side and the solid kept its height.
        const [min, max] = measurements.measureBoundingBox(flared)
        expect(max[0] - min[0]).toBeCloseTo(44, 3)
        expect(max[2] - min[2]).toBeCloseTo(10, 3)
      }
    }
  )

  it('leaves a plate with no hole exactly where it was (the TODO table\'s control row)', () => {
    const { solid } = plateWithHoles({ size: [40, 40], holes: [] })
    expect(volumeOf(solid) - volumeOf(chamferRim({ radius: 2 }, solid))).toBeCloseTo(chamferRemoved(160, 4, 2), 1)
    const filleted = volumeOf(solid) - volumeOf(filletRim({ radius: 2, segments: 256 }, solid))
    expect(filleted).toBeCloseTo(filletRemoved(160, 4, 2), 1)
  })
})

describe('rim ops refuse a radius a holed face cannot take (TODO/core-051)', () => {
  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))(
    '%s: a hole 2 mm from the outside edge takes 0.9 mm but refuses 1.5 mm, naming the wall',
    (op) => {
      const { solid, perimeter, corners } = plateWithHoles({ size: [40, 40], holes: [{ size: [10, 10], center: [13, 0] }] })
      // Both cuts eat into the 2 mm wall from either side: 2 × 1.5 > 2.
      expect(() => runRim(op, { radius: 1.5 }, solid)).toThrow(/radius 1\.5mm is too large for this face/)
      expect(() => runRim(op, { radius: 1.5 }, solid)).toThrow(/wall between a hole and the outside edge is only 2\.00mm wide/)
      const removed = volumeOf(solid) - volumeOf(runRim(op, { radius: 0.9 }, solid))
      const expected = oracleRemoved(op, perimeter, corners, 0.9)
      expect(Math.abs(removed - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
    }
  )

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))('%s: two holes 2 mm apart refuse 1.5 mm, naming them', (op) => {
    const { solid } = plateWithHoles({ size: [60, 30], holes: [{ size: [10, 10], center: [-6, 0] }, { size: [10, 10], center: [6, 0] }] })
    expect(() => runRim(op, { radius: 1.5 }, solid)).toThrow(/wall between two holes is only 2\.00mm wide/)
  })

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))('%s: a hole near a corner refuses a radius its 3 mm walls cannot take', (op) => {
    const { solid } = plateWithHoles({ size: [40, 40], holes: [{ size: [8, 8], center: [13, 13] }] })
    expect(() => runRim(op, { radius: 2 }, solid)).toThrow(/wall between a hole and the outside edge is only 3\.00mm wide/)
  })

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))(
    '%s: a flare that would close a hole is refused, and one that fits is not',
    (op) => {
      // A 4 mm hole: a −3 mm flare shrinks it 3 mm from every side, through nothing and
      // out the other side. offset() does not stop at empty (see the core-003 block), so
      // without the check this returns a hole that has quietly turned inside out.
      const { solid, perimeter, corners } = plateWithHoles({ size: [40, 40], holes: [{ size: [4, 4], center: [0, 0] }] })
      expect(() => runRim(op, { radius: -3 }, solid)).toThrow(/a 3mm flare closes a hole in this face/)
      const added = volumeOf(runRim(op, { radius: -1.5 }, solid)) - volumeOf(solid)
      const expected = -oracleRemoved(op, perimeter, corners, -1.5)
      expect(Math.abs(added - expected) / expected).toBeLessThan(RIM_TOLERANCE[op])
    }
  )
})

describe('the sweep verifies slice correspondence instead of assuming it (TODO/core-051)', () => {
  // A plate section with a square hole, wound as geom2 winds it: material on the left.
  const section = geometries.geom2.create([
    ...[[-20, -20], [20, -20], [20, 20], [-20, 20]].map((point, index, ring) => [point, ring[(index + 1) % 4]]),
    ...[[-10, -10], [-10, 10], [10, 10], [10, -10]].map((point, index, ring) => [point, ring[(index + 1) % 4]]),
  ].map((side) => /** @type {any} */ (side)))
  const contours = geometries.geom2.toOutlines(section)

  it('pairs each contour with its own inset, in base order, every vertex on its mitre', () => {
    const inset = expansions.offset({ delta: -2, corners: 'edge' }, section)
    const aligned = alignInsetContours(contours, inset, 2, 'test')
    expect(aligned).toHaveLength(contours.length)
    aligned.forEach((ring, ringIndex) => {
      expect(ring).toHaveLength(contours[ringIndex].length)
      ring.forEach((point, index) => {
        const from = contours[ringIndex][index]
        // A 90° corner's mitre moves it √2 × inset, diagonally.
        expect(Math.hypot(point[0] - from[0], point[1] - from[1])).toBeCloseTo(2 * Math.SQRT2, 6)
      })
    })
  })

  it('throws, rather than lofting, when the inset is not the one claimed', () => {
    const inset = expansions.offset({ delta: -3, corners: 'edge' }, section)
    expect(() => alignInsetContours(contours, inset, 2, 'test')).toThrow(/do not correspond/)
  })

  it('throws when one contour moved and another did not (no uniform inset explains it)', () => {
    // Outside inset by 2, hole left alone: the counts and orientations all match, which is
    // exactly the case the old vertex-count check let through.
    const outer = geometries.geom2.fromPoints(
      /** @type {any} */ ([[-18, -18], [18, -18], [18, 18], [-18, 18]])
    )
    const hole = geometries.geom2.toSides(section).slice(4)
    const lopsided = geometries.geom2.create([...geometries.geom2.toSides(outer), ...hole])
    expect(() => alignInsetContours(contours, lopsided, 2, 'test')).toThrow(/do not correspond/)
  })
})

describe('why there is no general edge fillet here (TODO/core-003 finding, kept executable)', () => {
  it('cannot erode a solid: expand rejects a negative delta despite documenting one', () => {
    // expand.js's own docstring says "Contract is expand using a negative delta", but
    // expandGeom3 unions the shell back onto the original and builds spheres of the
    // given radius, so a negative delta throws. No erosion means no erode-then-dilate
    // rounding, which is the standard way to fillet without edge topology.
    expect(() => expansions.expand({ delta: -3, corners: 'round' }, cube20())).toThrow(/radius must be positive/)
  })

  it('offsets a 2D outline through zero and back, inverted, instead of emptying it', () => {
    // The reason assertRadiusFits samples the whole inset range. A 4×4 square:
    const square = primitives.rectangle({ size: [4, 4] })
    /** @param {number} delta */
    const areaAt = (delta) =>
      measurements.measureArea(expansions.offset({ delta, corners: 'edge' }, square))
    expect(areaAt(-1)).toBeCloseTo(4, 6)
    expect(areaAt(-2)).toBeCloseTo(0, 6)
    // Past the collapse the outline comes back with positive area, inside the original.
    expect(areaAt(-2.1)).toBeCloseTo(0.04, 6)
    expect(areaAt(-3)).toBeCloseTo(4, 6)
  })

  it('dilates rather than fillets: minkowski and expand grow the part by the radius', () => {
    const rounded = minkowski.minkowskiSum(cube20(), primitives.sphere({ radius: 3, segments: 16 }))
    const bounds = measurements.measureBoundingBox(rounded)
    // A fillet keeps the box at ±10. Both of V3's rounding operations push it to ±13,
    // round every convex edge at once, and cannot be aimed at a chosen edge.
    expect(bounds[1][0]).toBeCloseTo(13, 6)
    expect(volumeOf(rounded)).toBeCloseTo(
      volumeOf(expansions.expand({ delta: 3, corners: 'round', segments: 16 }, cube20())),
      6
    )
  })

  it('leaves boolean results without the edge topology an edge fillet would need', () => {
    const drilled = booleans.subtract(cube20(), primitives.cylinder({ radius: 5, height: 40, segments: 32 }))
    // A raw primitive is a closed manifold: every edge is shared by exactly two faces.
    expect(unmatchedEdges(cube20())).toBe(0)
    // A boolean result is not. BSP splitting leaves T-junctions, so ~42% of edges have
    // no partner and no half-edge graph can be built over the faces — there is nothing
    // stable to name when a user clicks "this edge".
    expect(unmatchedEdges(drilled)).toBeGreaterThan(100)

    // A manifold mesh IS recoverable, but only by triangulating, which destroys the
    // planar-face identity an edge fillet would have to select against: recovering the
    // feature edges again would mean dihedral-angle edge-loop extraction, i.e. writing
    // a mesh fillet engine that the kernel does not provide.
    const repaired = generalize({ snap: true, triangulate: true }, drilled)
    expect(unmatchedEdges(repaired)).toBe(0)
    expect(geometries.geom3.toPolygons(repaired).length).toBeGreaterThan(
      geometries.geom3.toPolygons(drilled).length
    )
  })
})

/**
 * Count undirected edges that are not shared by exactly two polygons.
 *
 * @param {Geom3} geometry
 * @returns {number}
 */
function unmatchedEdges(geometry) {
  /** @type {Map<string, number>} */
  const counts = new Map()
  /** @param {number[]} vertex */
  const key = (vertex) => vertex.map((/** @type {number} */ value) => value.toFixed(9)).join(',')
  for (const polygon of geometries.geom3.toPolygons(geometry)) {
    const { vertices } = polygon
    for (let index = 0; index < vertices.length; index += 1) {
      const a = key(vertices[index])
      const b = key(vertices[(index + 1) % vertices.length])
      const edge = a < b ? `${a}|${b}` : `${b}|${a}`
      counts.set(edge, (counts.get(edge) ?? 0) + 1)
    }
  }
  let unmatched = 0
  for (const count of counts.values()) if (count !== 2) unmatched += 1
  return unmatched
}

describe('rim ops name sloped or curved walls in plain words (TODO/core-176)', () => {
  /** @typedef {[number, number][]} Ring */
  /** @param {number} width @param {number} height @returns {Ring} */
  const block = (width, height) => [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]]
  /** @param {number} width @param {number} height @returns {Ring} */
  const rhombus = (width, height) => [[width / 2, 0], [0, height / 2], [-width / 2, 0], [0, -height / 2]]
  /** @param {Ring} ring @param {number} deg @returns {Ring} */
  const turned = (ring, deg) => {
    const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
    return ring.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos])
  }
  /** @param {Ring[]} rings @param {number[]} [heights] */
  const loft = (rings, heights) => buildLoft(loftRings(rings.map((pointsMm, index) => ({ zMm: heights?.[index] ?? 6 * index, pointsMm })), 0))
  const ops = /** @type {const} */ ([['Fillet', filletRim], ['Chamfer', chamferRim]])
  /** @param {string} name @param {number} radius */
  const sentence = (name, radius) =>
    `modify.${name.toLowerCase()}Rim: ${name} needs walls square to the face for ${radius} mm back from it, but here they slope or curve: ` +
    `pick another face, or on a Loft, add a slice with the same outline more than ${radius} mm past that end.`
  /** @param {() => unknown} run */
  const messageOf = (run) => {
    try {
      run()
    } catch (error) {
      return /** @type {Error} */ (error).message
    }
    return 'accepted'
  }

  const curved = [block(20, 10), rhombus(20, 10), block(20, 10)]
  // Each row used to say something else: the label is what it was.
  it.each([
    ['not prismatic: rectangle, rhombus, rectangle', curved, 'z+', 0.2],
    ['not prismatic: the same, bottom', curved, 'z-', 0.5],
    ['not prismatic: tapered flat walls', [block(20, 10), block(16, 6)], 'z+', 2],
    ['vertex count changes', curved, 'z+', 0.02],
    ['a raw kernel error on open geometry', [block(20, 10), rhombus(20, 10)], 'z+', 0.2],
    ['a raw kernel error on three points', curved, 'z-', 0.02],
    ['a raw kernel error: a square twisted 5 degrees', [block(20, 20), turned(block(20, 20), 5)], 'z+', 1],
    ['a wall 0.00mm wide', [block(20, 20), rhombus(20, 20)], 'z+', 0.02],
    ['a sliver of a wall 0.12mm wide', [block(20, 10), [[-10, -5], [10, -5], [5, 5], [-5, 5]]], 'y-', 0.2],
    ['a raw kernel error: walls sloped by a hair', [block(4, 4), block(3.99, 3.99)], 'z+', 2.2],
    ['a 0.05mm radius called wider than the section', [Array.from({ length: 64 }, (_, i) => [10 * Math.cos((Math.PI * i) / 32), 10 * Math.sin((Math.PI * i) / 32)]), block(14, 14)], 'z+', 0.05],
  ])('%s', (_was, rings, orientation, radius) => {
    const solid = loft(/** @type {Ring[]} */ (rings))
    for (const [name, op] of ops) {
      expect(messageOf(() => op({ radius, orientation, segments: 32 }, solid))).toBe(sentence(name, radius))
    }
  })

  it('slices do not correspond: a Fillet still says so, a Chamfer the walls lean inside of is built (TODO/core-206)', () => {
    // Two walls lean in 5 mm over 6 mm, less than a 45 degree Chamfer cuts. It was already built at
    // 0.015 and 0.05 mm; at 0.02 mm leftover corners in the section got in the way.
    const solid = loft([block(20, 10), [[-10, -5], [10, -5], [5, 5], [-5, 5]]])
    expect(messageOf(() => filletRim({ radius: 0.02, segments: 32 }, solid))).toBe(sentence('Fillet', 0.02))
    const chamfered = chamferRim({ radius: 0.02 }, solid)
    expect(volumeOf(booleans.subtract(chamfered, solid))).toBeLessThan(1e-5)
    expect(volumeOf(booleans.subtract(solid, chamfered))).toBeCloseTo(0.0086, 3)
  })

  it.each([
    ['rectangle, rhombus, rectangle', curved, [0, 6, 12]],
    ['a square twisted 25 degrees', [block(20, 20), turned(block(20, 20), 25)], [0, 6]],
    ['a tapered block', [block(20, 14), block(16, 10)], [0, 6]],
  ])('%s: the way out works, a slice with the end outline past that end', (_label, rings, heights) => {
    const list = /** @type {Ring[]} */ (rings)
    const last = heights[heights.length - 1]
    const above = loft([...list, list[list.length - 1]], [...heights, last + 3.5])
    const below = loft([list[0], ...list], [-3.5, ...heights])
    for (const [, op] of ops) {
      expect(messageOf(() => op({ radius: 3, orientation: 'z+', segments: 32 }, above))).toBe('accepted')
      expect(messageOf(() => op({ radius: 3, orientation: 'z-', segments: 32 }, below))).toBe('accepted')
    }
  })

  it('keeps the message that names the real cause', () => {
    // Too big for the part, on curved walls.
    expect(() => filletRim({ radius: 12 }, loft(curved))).toThrow(/narrower than the solid's 12mm extent/)
    // Too big for the cross-section itself: half the 6 mm top is 3 mm, and half a 6 mm tall side is too.
    const narrow = loft([block(20, 10), block(16, 6), block(16, 6)], [0, 6, 9.5])
    expect(() => filletRim({ radius: 3 }, narrow)).toThrow(/too narrow for a 3 mm Fillet/)
    const twisted = loft([block(20, 20), turned(block(20, 20), 90)])
    expect(() => filletRim({ radius: 3, orientation: 'x+' }, twisted)).toThrow(/too narrow for a 3 mm Fillet/)
    // A step inside the band, every wall upright.
    const stepped = booleans.union(cube20(), primitives.cuboid({ size: [6, 6, 2], center: [0, 0, 11] }))
    expect(() => filletRim({ radius: 3 }, stepped)).toThrow(/has a step or floor 2 mm in/)
  })
})

describe('rim ops name a step inside the radius in plain words (TODO/core-188)', () => {
  const ops = /** @type {const} */ ([['Fillet', filletRim], ['Chamfer', chamferRim]])
  /** @param {number[]} size @param {number[]} center */
  const box = (size, center) => primitives.cuboid({ size: /** @type {[number, number, number]} */ (size), center: /** @type {[number, number, number]} */ (center) })
  /** @param {number} radius @param {number} x @param {number} z @param {number} height */
  const peg = (radius, x, z, height) => primitives.cylinder({ radius, height, center: [x, 0, z], segments: 32 })
  const boss = () => booleans.union(cube20(), box([6, 6, 2], [0, 0, 11]))
  /** @param {typeof filletRim} op @param {{ radius: number, orientation?: string }} options @param {Geom3} solid */
  const messageOf = (op, options, solid) => {
    try {
      op({ segments: 16, ...options }, solid)
    } catch (error) {
      return /** @type {Error} */ (error).message
    }
    return 'accepted'
  }
  /** @param {string} name @param {number} size @param {string} depth @param {string} [what] */
  const sentence = (name, size, depth, what = 'radius') =>
    `modify.${name.toLowerCase()}Rim: ${name} reaches ${size} mm in from the face, but the shape has a step or floor ${depth} mm in: ` +
    `the ${what} must be less than ${depth} mm here, or pick another face.`

  it.each([
    ['a boss', boss, 2, 3],
    ['a radius exactly as deep as the step', boss, 2, 2],
    ['a blind square pocket', () => booleans.subtract(cube20(), box([8, 8, 4], [0, 0, 10])), 2, 3],
    ['a counterbored through hole', () => booleans.subtract(cube20(), peg(2, 0, 0, 30), peg(5, 0, 10, 4)), 2, 5],
    ['stacked bosses: the step nearest the face', () => booleans.union(cube20(), box([14, 14, 2], [0, 0, 11]), box([8, 8, 3], [0, 0, 13.5])), 3, 8],
    ['an L-shaped part', () => booleans.union(box([20, 10, 10], [0, 0, 0]), box([8, 10, 10], [-6, 0, 10])), 10, 12],
    ['a notch along an edge', () => booleans.subtract(cube20(), box([20, 6, 4], [0, 10, 10])), 2, 3],
    ['an overhang, seen from above', () => booleans.union(box([8, 8, 10], [0, 0, -5]), box([20, 20, 3], [0, 0, 1.5])), 3, 5],
    ['a floating piece over a gap', () => booleans.union(box([20, 20, 10], [0, 0, 0]), box([20, 20, 2], [0, 0, 8])), 2, 3],
    ['a moved part', () => transforms.translate([500, -300, 77.7], boss()), 2, 3],
    ['a part turned about Z', () => transforms.rotateZ(0.4, boss()), 2, 3],
    ['a cross hole deeper than the step', () => booleans.subtract(boss(), transforms.rotateY(Math.PI / 2, peg(1, 0, 0, 40))), 2, 12],
  ])('%s', (_label, make, depth, radius) => {
    const solid = make()
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius }, solid)).toBe(sentence(name, radius, String(depth)))
      // The limit is real: a radius just under it is not refused for the step.
      expect(messageOf(op, { radius: depth - 0.01 }, solid)).not.toMatch(/step or floor/)
    }
  })

  it.each([
    ['a boss', boss, 1.99],
    ['a blind square pocket', () => booleans.subtract(cube20(), box([8, 8, 4], [0, 0, 10])), 1.99],
    ['a counterbored through hole', () => booleans.subtract(cube20(), peg(2, 0, 0, 30), peg(5, 0, 10, 4)), 1.99],
    ['stacked bosses', () => booleans.union(cube20(), box([14, 14, 2], [0, 0, 11]), box([8, 8, 3], [0, 0, 13.5])), 2.99],
  ])('%s: a radius under the step is accepted', (_label, make, radius) => {
    for (const [, op] of ops) expect(messageOf(op, { radius }, make())).toBe('accepted')
  })

  it.each(RIM_ORIENTATIONS.map((orientation) => [orientation]))('a step on the %s face', (orientation) => {
    const axis = 'xyz'.indexOf(orientation[0])
    const sign = orientation[1] === '+' ? 1 : -1
    const size = [6, 6, 6]
    const center = [0, 0, 0]
    size[axis] = 2
    center[axis] = sign * 11
    const solid = booleans.union(cube20(), box(size, center))
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius: 3, orientation }, solid)).toBe(sentence(name, 3, '2'))
      expect(messageOf(op, { radius: 1.99, orientation }, solid)).toBe('accepted')
    }
  })

  it('a flare: the limit is on the flare', () => {
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius: -3 }, boss())).toBe(sentence(name, 3, '2', 'flare'))
      expect(messageOf(op, { radius: -1.99 }, boss())).toBe('accepted')
    }
  })

  it.each([
    [1.9996, '1.999'],
    [0.0199, '0.019'],
  ])('never rounds the step %s mm in up: says %s', (depth, shown) => {
    const solid = booleans.union(cube20(), box([6, 6, depth], [0, 0, 10 + depth / 2]))
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius: 3 }, solid)).toBe(sentence(name, 3, shown))
      expect(messageOf(op, { radius: Number(shown) - 0.001 }, solid)).toBe('accepted')
    }
  })

  it('names no radius when the step is too close to the face for one', () => {
    const solid = booleans.union(cube20(), box([6, 6, 0.005], [0, 0, 10.0025]))
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius: 1 }, solid)).toBe(
        `modify.${name.toLowerCase()}Rim: ${name} reaches 1 mm in from the face, but the shape has a step or floor only 0.005 mm in: pick another face.`
      )
    }
  })

  it('a slope nearer the face than the step keeps the sloped sentence', () => {
    // A round cross hole under the top, above a shoulder 8 mm in.
    const post = booleans.union(cube20(), box([6, 6, 8], [0, 0, 14]))
    const holed = booleans.subtract(post, transforms.translate([0, 0, 14], transforms.rotateY(Math.PI / 2, peg(1, 0, 0, 40))))
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius: 9 }, holed)).toMatch(new RegExp(`^modify\\.\\w+: ${name} needs walls square to the face`))
    }
  })

  it('keeps the measured detail as the cause', () => {
    try {
      filletRim({ radius: 3 }, boss())
    } catch (error) {
      expect(String(/** @type {Error} */ (error).cause)).toMatch(/400\.000mm² at the cut plane to 36\.000mm²/)
      return
    }
    throw new Error('accepted')
  })
})

describe('rim ops refuse walls the sweep would build in the wrong place (TODO/core-187)', () => {
  /** @typedef {[number, number][]} Ring */
  /** @param {number} width @param {number} height @param {number} [x] @returns {Ring} */
  const block = (width, height, x = 0) => [
    [x - width / 2, -height / 2],
    [x + width / 2, -height / 2],
    [x + width / 2, height / 2],
    [x - width / 2, height / 2],
  ]
  /** @param {Ring[]} rings @param {number[]} heights */
  const loft = (rings, heights) => buildLoft(loftRings(rings.map((pointsMm, index) => ({ zMm: heights[index], pointsMm })), 0))
  /** A 20 x 10 mm block, 6 mm tall, its top shifted in X. @param {number} shift */
  const leaning = (shift) => loft([block(20, 10), block(20, 10, shift)], [0, 6])
  const ops = /** @type {const} */ ([['Fillet', filletRim], ['Chamfer', chamferRim]])
  /** @param {typeof filletRim} op @param {{ radius: number, orientation?: string }} options @param {Geom3} solid */
  const messageOf = (op, options, solid) => {
    try {
      op({ segments: 16, ...options }, solid)
    } catch (error) {
      return /** @type {Error} */ (error).message
    }
    return 'accepted'
  }
  /** @param {string} name @param {number} size */
  const sentence = (name, size) =>
    `modify.${name.toLowerCase()}Rim: ${name} needs walls square to the face for ${size} mm back from it, but here they slope or curve: ` +
    `pick another face, or on a Loft, add a slice with the same outline more than ${size} mm past that end.`

  it.each([
    ['top shifted 3 mm, 3 mm', () => leaning(3), 3, 'z+'],
    ['the same, bottom', () => leaning(3), 3, 'z-'],
    ['the same, 0.2 mm', () => leaning(3), 0.2, 'z+'],
    ['the same, flared', () => leaning(3), -2, 'z+'],
    ['the same, far from the origin', () => transforms.translate([1e4, 1e4, 0], leaning(3)), 3, 'z+'],
    ['the same, on its side', () => transforms.rotateY(Math.PI / 2, leaning(3)), 3, 'x+'],
    ['a 1 mm part, a quarter of the radius out', () => loft([block(1, 1), block(1, 1, 0.1)], [0, 0.4]), 0.2, 'z+'],
    ['20 x 10 turning into 10 x 20', () => loft([block(20, 10), block(20, 10), block(10, 20)], [0, 3, 6]), 3, 'z+'],
    ['a bulge between two equal sections', () => loft([block(20, 10), block(20, 10), block(21, 11), block(20, 10)], [0, 5, 6.5, 8]), 3, 'z+'],
    ['a large block widening 0.1 mm a side', () => loft([block(199.8, 199.8), block(200.2, 200.2)], [0, 6]), 3, 'z+'],
    [
      'a cross hole that would be filled in',
      () => booleans.subtract(primitives.cuboid({ size: [40, 40, 20] }), transforms.translate([0, 0, 7], transforms.rotateY(Math.PI / 2, primitives.cylinder({ radius: 1, height: 60, segments: 24 })))),
      5,
      'z+',
    ],
  ])('refuses %s', (_label, build, radius, orientation) => {
    const solid = build()
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius, orientation }, solid)).toBe(sentence(name, Math.abs(radius)))
    }
  })

  it('refuses a Fillet that would put material back on a wall already cut further in', () => {
    // A pinch between equal sections: the Chamfer passes inside it, the Fillet would fill it in.
    const pinched = loft([block(20, 10), block(20, 10), block(19, 9), block(20, 10)], [0, 5, 6.5, 8])
    expect(messageOf(filletRim, { radius: 3 }, pinched)).toBe(sentence('Fillet', 3))
    const chamfered = chamferRim({ radius: 3 }, pinched)
    expect(measurements.measureVolume(booleans.subtract(chamfered, pinched))).toBeCloseTo(0, 3)
  })

  it('allows a wall 0.05 mm out of place, and a tenth of the radius on a small rim', () => {
    // Over a 3 mm band of a 6 mm block, half the shift.
    for (const [, op] of ops) {
      expect(messageOf(op, { radius: 3 }, leaning(0.09))).toBe('accepted')
      expect(messageOf(op, { radius: 3 }, leaning(0.11))).not.toBe('accepted')
      // Over a 0.2 mm band of a 0.4 mm part, the limit is 0.02 mm.
      expect(messageOf(op, { radius: 0.2 }, loft([block(1, 1), block(1, 1, 0.03)], [0, 0.4]))).toBe('accepted')
      expect(messageOf(op, { radius: 0.2 }, loft([block(1, 1), block(1, 1, 0.05)], [0, 0.4]))).not.toBe('accepted')
    }
  })

  it('still builds a block that narrows gently towards the face', () => {
    const tapered = loft([block(200.9, 200.9), block(199.1, 199.1)], [0, 6])
    for (const [, op] of ops) expect(messageOf(op, { radius: 3 }, tapered)).toBe('accepted')
  })

  it('still chamfers a face next to one already chamfered', () => {
    const cube = primitives.cuboid({ size: [100, 100, 100] })
    const both = chamferRim({ radius: 0.5, orientation: 'x+' }, chamferRim({ radius: 0.5, orientation: 'z+' }, cube))
    // Exact: each chamfer is the cube cut by 45 degree planes, so the order cannot matter.
    const other = chamferRim({ radius: 0.5, orientation: 'z+' }, chamferRim({ radius: 0.5, orientation: 'x+' }, cube))
    expect(measurements.measureVolume(both)).toBeCloseTo(measurements.measureVolume(other), 3)
    measurements.measureBoundingBox(both).flat().forEach((value, index) => expect(value).toBeCloseTo(index < 3 ? -50 : 50, 9))
  })

  it('refuses a Fillet that would round over the chamfer on the next face, adding material to it', () => {
    // Only the middle of the sloped wall is in the wrong place, never its edges.
    const chamfered = chamferRim({ radius: 0.5, orientation: 'z+' }, primitives.cuboid({ size: [100, 100, 100] }))
    expect(messageOf(filletRim, { radius: 0.5, orientation: 'x+' }, chamfered)).toBe(sentence('Fillet', 0.5))
  })

  it('the way out works on a leaning Loft: a slice with the shifted outline past that end', () => {
    const above = loft([block(20, 10), block(20, 10, 3), block(20, 10, 3)], [0, 6, 9.5])
    const below = loft([block(20, 10), block(20, 10), block(20, 10, 3)], [-3.5, 0, 6])
    for (const [, op] of ops) {
      expect(messageOf(op, { radius: 3, orientation: 'z+' }, above)).toBe('accepted')
      expect(messageOf(op, { radius: 3, orientation: 'z-' }, below)).toBe('accepted')
    }
    const top = geometries.geom3
      .toPolygons(chamferRim({ radius: 3 }, above))
      .flatMap(({ vertices }) => vertices)
      .filter((vertex) => vertex[2] > 9.499)
      .map((vertex) => vertex[0])
    expect(Math.min(...top)).toBeCloseTo(-4, 3)
    expect(Math.max(...top)).toBeCloseTo(10, 3)
  })
})

describe('rim ops do not depend on where an upright holed body stands or how it is turned (TODO/core-206)', () => {
  // A boolean leaves corners in the middle of straight edges. JSCAD's section kept some of them once a
  // body was turned or moved, and `expansions.offset` slid their inset along the edge by up to 0.34 mm.
  /** @param {number} radius @param {number} segments @param {[number, number]} at @param {number} [height] @param {number} [z] */
  const drill = (radius, segments, [x, y], height = 40, z = 0) => primitives.cylinder({ radius, segments, height, center: [x, y, z] })
  const plate = () => primitives.cuboid({ size: [20, 15, 10] })

  /** @type {Array<[string, () => Geom3]>} */
  const bodies = [
    ['one hole', () => booleans.subtract(plate(), drill(2, 24, [2, 0]))],
    ['three holes', () => booleans.subtract(plate(), drill(1, 16, [-6, 3]), drill(1.2, 24, [1, -3.5]), drill(0.8, 32, [6.5, 2]))],
    [
      'a slot',
      () => booleans.subtract(plate(), booleans.union(drill(1.2, 24, [-4, 1]), drill(1.2, 24, [4, 1]), primitives.cuboid({ size: [8, 2.4, 40], center: [0, 1, 0] }))),
    ],
    ['a hole and a pocket the rim does not reach', () => booleans.subtract(plate(), drill(1.5, 24, [-4, 0]), drill(2, 24, [4, 0], 5, -4))],
  ]
  /** @type {Array<[number, [number, number, number]]>} */
  const places = [
    [0.3, [123.4, -56.7, 8.9]],
    [0, [123.4, -56.7, 8.9]],
    [2.1, [0, 0, 0]],
    [4.7, [-871.3, 640.9, 955.1]],
  ]
  /** Stands a body made with its rim face up so that face points the way `orientation` says. @type {Record<string, (g: Geom3) => Geom3>} */
  const facing = {
    'z+': (g) => g,
    'z-': (g) => transforms.rotateX(Math.PI, g),
    'x+': (g) => transforms.rotateY(Math.PI / 2, g),
    'x-': (g) => transforms.rotateY(-Math.PI / 2, g),
    'y+': (g) => transforms.rotateX(-Math.PI / 2, g),
    'y-': (g) => transforms.rotateX(Math.PI / 2, g),
  }

  /**
   * @param {'chamferRim' | 'filletRim'} op @param {number} radius @param {string} orientation @param {Geom3} solid
   * @param {number} expected Volume of the same op on the body where it was made.
   */
  const expectSameRim = (op, radius, orientation, solid, expected) => {
    const options = { radius, orientation, segments: 6 }
    const result = op === 'chamferRim' ? chamferRim(options, solid) : filletRim(options, solid)
    expect(Math.abs(volumeOf(result) - expected) / expected).toBeLessThan(2e-5)
    expect(openEdgesOf(makeWatertight(result)).openEdges).toBe(0)
  }

  const rows = bodies.flatMap(([name, build]) => /** @type {const} */ (['chamferRim', 'filletRim']).map((op) => /** @type {const} */ ([name, op, build])))

  it.each(rows)('%s: %s builds the same rim turned and moved, inward and as a flare', (_name, op, build) => {
    const body = build()
    for (const radius of [1, -0.5]) {
      const expected = volumeOf(runRim(op, /** @type {any} */ ({ radius, segments: 6 }), body))
      for (const [angle, by] of places) expectSameRim(op, radius, 'z+', transforms.translate(by, transforms.rotateZ(angle, body)), expected)
    }
  })

  it.each(RIM_ORIENTATIONS)('the %s face of a turned and moved body with a hole', (orientation) => {
    const body = bodies[0][1]()
    const solid = transforms.translate([123.4, -56.7, 8.9], facing[orientation](transforms.rotateZ(0.3, body)))
    for (const op of /** @type {const} */ (['chamferRim', 'filletRim'])) {
      expectSameRim(op, 1, orientation, solid, volumeOf(runRim(op, /** @type {any} */ ({ radius: 1, segments: 6 }), body)))
    }
  })

  it('keeps every corner of a finely cut round edge, however gently it bends', () => {
    // 512 sides on a 5 mm radius: each corner is 4e-4 mm off the line between its neighbours.
    const round = transforms.translate([123.4, -56.7, 8.9], transforms.rotateZ(0.3, primitives.cylinder({ radius: 5, height: 10, segments: 512 })))
    const chamfered = chamferRim({ radius: 1 }, round)
    const [, max] = measurements.measureBoundingBox(chamfered)
    const top = new Set(
      geometries.geom3.toPolygons(chamfered).flatMap(({ vertices }) =>
        vertices.filter((vertex) => max[2] - vertex[2] < 1e-6).map((vertex) => `${vertex[0].toFixed(5)},${vertex[1].toFixed(5)}`)
      )
    )
    expect(top.size).toBe(512)
  })

  it.each(/** @type {const} */ (['chamferRim', 'filletRim']))('%s: still refuses a radius too wide for the wall beside a hole, by name', (op) => {
    // The hole's edge is 1.5 mm from the outside edge.
    const solid = transforms.translate([123.4, -56.7, 8.9], transforms.rotateZ(0.3, booleans.subtract(plate(), drill(2, 24, [0, 4]))))
    expect(() => runRim(op, { radius: 1 }, solid)).toThrow(/the wall between a hole and the outside edge is only 1\.50mm wide/)
    expect(() => runRim(op, { radius: 0.7 }, solid)).not.toThrow()
  })
})

describe('rim ops refuse a small upright step the sweep would remove or fill (TODO/core-205)', () => {
  // All under 1 % of a 100 x 100 mm face, so the areas at the cut plane and at the face pass as equal.
  const ops = /** @type {const} */ ([['Fillet', filletRim], ['Chamfer', chamferRim]])
  /** @param {number[]} size @param {number[]} [center] */
  const box = (size, center = [0, 0, 0]) => primitives.cuboid({ size: /** @type {any} */ (size), center: /** @type {any} */ (center) })
  /** @param {number} radius @param {number} height @param {number} z */
  const peg = (radius, height, z) => primitives.cylinder({ radius, height, center: [0, 0, z], segments: 32 })
  /** Its top is at z = 5. */
  const block = () => box([100, 100, 10])
  /** The top `depth` mm sticks out `width` mm on +X. @param {number} width @param {number} depth */
  const lip = (width, depth) => booleans.union(block(), box([1 + width, 100, depth], [49.5 + width / 2, 0, 5 - depth / 2]))
  /** The top `depth` mm is set in `width` mm on +X. @param {number} width @param {number} depth */
  const notch = (width, depth) => booleans.subtract(block(), box([width + 1, 102, depth + 1], [50.5 - width / 2, 0, 5.5 - depth / 2]))
  /** A pocket in the middle of the face. @param {number} depth */
  const pocket = (depth) => booleans.subtract(block(), box([5, 5, depth * 2], [0, 0, 5]))
  /** @param {typeof filletRim} op @param {{ radius: number, orientation?: string }} options @param {Geom3} solid */
  const messageOf = (op, options, solid) => {
    try {
      op({ segments: 16, ...options }, solid)
    } catch (error) {
      return /** @type {Error} */ (error).message
    }
    return 'accepted'
  }
  /** @param {string} name @param {number} size @param {number} depth @param {string} [what] */
  const sentence = (name, size, depth, what = 'radius') =>
    `modify.${name.toLowerCase()}Rim: ${name} reaches ${size} mm in from the face, but the shape has a step or floor ${depth} mm in: ` +
    `the ${what} must be less than ${depth} mm here, or pick another face.`
  /** @param {Geom3} result @param {Geom3} solid Material the op put where there was none. */
  const added = (result, solid) => volumeOf(booleans.subtract(result, solid))

  it.each([
    ['a lip', () => lip(0.5, 1.5), 1.5, 3],
    ['a pocket in the middle of the face', () => pocket(2), 2, 3],
    ['a gap hidden under the face', () => booleans.subtract(block(), box([5, 5, 1], [0, 0, 3.5])), 1, 3],
    ['a counterbore wider than the rim cuts there', () => booleans.subtract(block(), peg(2, 20, 0), peg(4, 4, 5)), 2, 3],
    ['a lip and a notch that cancel in area', () => booleans.union(notch(0.5, 1.5), box([1.5, 100, 1.5], [-49.75, 0, 4.25])), 1.5, 3],
    ['a tier shifted sideways, the same size as the one below', () => booleans.union(cube20(), box([20, 20, 2], [3, 0, 11])), 2, 3],
    ['a notch exactly as deep as the radius', () => notch(0.5, 3), 3, 3],
    ['a lip exactly as deep as the radius', () => lip(0.5, 3), 3, 3],
    ['a notch a hair deeper than the radius', () => notch(0.5, 3.0005), 3, 3],
    ['a lip a hair shallower than the radius', () => lip(0.5, 2.9995), 2.999, 3],
    ['two pockets: the one nearest the face', () => booleans.subtract(pocket(2), box([5, 5, 2], [20, 0, 5])), 1, 3],
    ['a pocket below a nick too shallow to matter', () => booleans.subtract(pocket(2), box([5, 5, 0.06], [20, 0, 5])), 2, 3],
    ['a moved and turned part', () => transforms.translate([500, -300, 77.7], transforms.rotateZ(0.4, lip(0.5, 1.5))), 1.5, 3],
  ])('refuses %s, and a radius under the step is accepted', (_label, make, depth, radius) => {
    const solid = make()
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius }, solid)).toBe(sentence(name, radius, depth))
      expect(messageOf(op, { radius: depth - 0.01 }, solid)).toBe('accepted')
    }
  })

  it.each(RIM_ORIENTATIONS)('refuses a pocket in the %s face', (orientation) => {
    const axis = 'xyz'.indexOf(orientation[0])
    const [size, center] = [[5, 5, 5], [0, 0, 0]]
    size[axis] = 4
    center[axis] = orientation[1] === '+' ? 50 : -50
    const solid = booleans.subtract(box([100, 100, 100]), box(size, center))
    for (const [name, op] of ops) expect(messageOf(op, { radius: 3, orientation }, solid)).toBe(sentence(name, 3, 2))
  })

  it('a notch: a Chamfer that cuts deeper than it at every height is right, a Fillet would fill part of it in', () => {
    const solid = notch(0.5, 1.5)
    const chamfered = chamferRim({ radius: 3 }, solid)
    expect(added(chamfered, solid)).toBeCloseTo(0, 6)
    // The same rim as on the plain block.
    expect(volumeOf(chamfered)).toBeCloseTo(volumeOf(chamferRim({ radius: 3 }, block())), 3)
    expect(messageOf(filletRim, { radius: 3 }, solid)).toBe(sentence('Fillet', 3, 1.5))
    // At 1.7 mm the Chamfer is only 0.2 mm in at the shoulder.
    expect(messageOf(chamferRim, { radius: 1.7 }, solid)).toBe(sentence('Chamfer', 1.7, 1.5))
  })

  it('a square counterbore the Chamfer cuts away, corners included, is still built', () => {
    // At the shoulder the rim is 1.2 mm in, and the counterbore's corners are 1.41 mm from the hole's.
    const solid = booleans.subtract(block(), box([4, 4, 20]), box([6, 6, 1.6], [0, 0, 5]))
    expect(added(chamferRim({ radius: 2 }, solid), solid)).toBeCloseTo(0, 6)
  })

  it('a flare: a lip it grows past is built, a notch it would fill is not', () => {
    for (const [name, op] of ops) expect(messageOf(op, { radius: -3 }, notch(0.5, 1.5))).toBe(sentence(name, 3, 1.5, 'flare'))
    expect(messageOf(chamferRim, { radius: -3 }, lip(0.5, 1.5))).toBe('accepted')
  })

  it.each([
    ['a lip 0.05 mm out', () => lip(0.05, 1.5)],
    ['a notch 0.05 mm in', () => notch(0.05, 2.9)],
    ['a pocket 0.05 mm deep', () => pocket(0.05)],
    ['a collar 0.05 mm out all round', () => booleans.union(block(), box([100.1, 100.1, 1.5], [0, 0, 4.25]))],
    ['a lip that starts a hair under the cut plane, which the sweep carries up', () => lip(0.5, 3.0005)],
  ])('still builds %s', (_label, make) => {
    for (const [, op] of ops) expect(messageOf(op, { radius: 3 }, make())).toBe('accepted')
  })

  it('refuses the same steps at 0.07 mm', () => {
    for (const solid of [lip(0.07, 1.5), pocket(0.07)]) {
      for (const [, op] of ops) expect(messageOf(op, { radius: 3 }, solid)).toMatch(/has a step or floor/)
    }
    // A Chamfer is 0.1 mm in at 2.9 mm, past this notch.
    expect(messageOf(filletRim, { radius: 3 }, notch(0.07, 2.9))).toMatch(/has a step or floor 2\.9 mm in/)
  })
})

describe('rim ops say a face is too narrow in plain words (TODO/core-211)', () => {
  const ops = /** @type {const} */ ([['Fillet', filletRim], ['Chamfer', chamferRim]])
  /** @param {number[]} size @param {number[]} [center] */
  const box = (size, center = [0, 0, 0]) => primitives.cuboid({ size: /** @type {any} */ (size), center: /** @type {any} */ (center) })
  const lShaped = () => booleans.union(box([20, 10, 10], [0, 0, 5]), box([8, 10, 10], [-6, 0, 15]))
  const boss = () => booleans.union(cube20(), box([1, 1, 5], [0, 0, 12.5]))
  /** @param {typeof filletRim} op @param {{ radius: number, orientation?: string, segments?: number }} options @param {Geom3} solid */
  const messageOf = (op, options, solid) => {
    try {
      op({ segments: 16, ...options }, solid)
    } catch (error) {
      return /** @type {Error} */ (error).message
    }
    return 'accepted'
  }
  /** @param {string} name @param {number} radius @param {number} [limit] */
  const sentence = (name, radius, limit) =>
    `modify.${name.toLowerCase()}Rim: This face is too narrow for a ${radius} mm ${name}: ` +
    (limit === undefined ? 'use a smaller radius, or pick another face.' : `the radius must be ${limit} mm or less here, or pick another face.`)

  it.each([
    ['the L-shaped part, whose upright is 8 mm wide', lShaped, 9, 3.99],
    ['a 1 x 1 x 5 mm boss, at half its width', boss, 0.5, 0.49],
    ['a 1 x 1 x 5 mm boss, near its step', boss, 4, 0.49],
    ['a 4 mm post', () => box([4, 4, 20]), 3, 1.99],
  ])('%s', (_label, make, radius, limit) => {
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius }, make())).toBe(sentence(name, radius, limit))
      expect(messageOf(op, { radius: limit }, make())).toBe('accepted')
    }
  })

  it('names no number for a hairline face', () => {
    for (const [name, op] of ops) expect(messageOf(op, { radius: 1 }, box([0.01, 10, 20]))).toBe(sentence(name, 1))
  })

  it('keeps the step sentence first where the step is what the radius meets', () => {
    for (const [name, op] of ops) {
      expect(messageOf(op, { radius: 12 }, lShaped())).toContain(`${name} reaches 12 mm in from the face, but the shape has a step or floor 10 mm in`)
    }
  })

  /** @param {Array<[number, number]>} points @param {number} [height] */
  const prism = (points, height = 30) => extrusions.extrudeLinear({ height }, primitives.polygon({ points }))
  const circle = (/** @type {number} */ radius, /** @type {number} */ height, center = [0, 0, 0]) =>
    primitives.cylinder({ radius, height, segments: 64, center: /** @type {any} */ (center) })
  const star = () =>
    prism(Array.from({ length: 10 }, (_unused, i) => /** @type {[number, number]} */ ([(i % 2 ? 4 : 10) * Math.cos((i * Math.PI) / 5), (i % 2 ? 4 : 10) * Math.sin((i * Math.PI) / 5)])))
  /** @type {Array<[string, () => Geom3]>} */
  const many = [
    ['square post', () => box([6, 6, 30])],
    ['thin plate', () => box([40, 3, 30])],
    ['cylinder', () => circle(3, 30)],
    ['slot', () => booleans.union(circle(3, 30, [-10, 0, 0]), circle(3, 30, [10, 0, 0]), box([20, 6, 30]))],
    ['L outline', () => prism([[0, 0], [20, 0], [20, 4], [6, 4], [6, 18], [0, 18]])],
    ['T outline', () => prism([[0, 0], [20, 0], [20, 4], [12, 4], [12, 20], [8, 20], [8, 4], [0, 4]])],
    ['star', star],
    ['ring', () => booleans.subtract(circle(10, 30), circle(7, 90))],
    ['two separate posts, one narrower', () => booleans.union(box([12, 12, 30]), box([3, 3, 30], [20, 0, 0]))],
    ['square post, turned and moved', () => transforms.translate([37.1, -12.4, 5], transforms.rotateZ(0.41, box([6, 6, 30])))],
    ['island in a hole', () => booleans.union(booleans.subtract(box([30, 30, 30]), box([20, 20, 90])), box([4, 4, 30]))],
    ['tiny post', () => box([0.3, 0.3, 2])],
    ['large post', () => box([300, 300, 900])],
    // Past where its outline closes, an inward offset re-opens it inside out; few slices miss that.
    ['32-sided round post', () => primitives.cylinder({ radius: 3.1, height: 30, segments: 32 })],
  ]
  it.each(many)('any number named is accepted: %s', (_label, make) => {
    const solid = make()
    let named = 0
    for (const orientation of RIM_ORIENTATIONS) {
      const bounds = measurements.measureBoundingBox(solid)
      const axis = 'xyz'.indexOf(orientation[0])
      // A radius past half of every width across the face, still shorter than the part along it.
      const radius = Math.floor((bounds[1][axis] - bounds[0][axis]) * 0.9 * 1000) / 1000
      for (const [name, op] of ops) {
        const limit = /This face is too narrow for a [\d.]+ mm \w+: the radius must be ([\d.]+) mm or less here/.exec(messageOf(op, { radius, orientation }, solid))
        if (!limit) continue
        named += 1
        // The Fillet slice count differs by design resolution.
        for (const share of [1, 0.6]) {
          for (const segments of [8, 32, 64]) {
            expect(messageOf(op, { radius: Number(limit[1]) * share, orientation, segments }, solid), `${name} ${orientation} ${limit[1]} x${segments}`).toBe('accepted')
          }
        }
      }
    }
    expect(named).toBeGreaterThan(0)
  })
})
