// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { CONTACT_TOLERANCE_MM, tippingOf } from './tipping.js'

const { booleans, geometries, primitives, transforms } = modeling

/**
 * `TODO/ai-085` — the angle at which a part standing on a level surface tips over. The base is
 * the convex hull in XY of the vertices within 0.01 mm of the lowest z; the centre of mass is the
 * solid centroid (or the weighted point of given masses); over each base edge the tip angle is
 * atan2(d, h), d the inward distance from the centre of mass to the edge's line and h its height.
 * Every figure here is worked by hand, to 0.01°.
 */

const DEG = 180 / Math.PI

/**
 * @param {import('./tipping.js').TippingResult} result
 * @returns {import('./tipping.js').Tipping}
 */
function ok(result) {
  if (!result.ok) throw new Error(`expected a tipping result, got a refusal: ${result.reason}`)
  return result
}

/**
 * @param {import('./tipping.js').Tipping} result
 * @returns {Required<Omit<import('./tipping.js').TipEdge, 'pointMm'>>} The critical edge of a polygon base.
 */
function crit(result) {
  if (result.critical === undefined) throw new Error('expected a critical edge')
  return /** @type {any} */ (result.critical)
}

/** @param {[number, number, number]} size @param {[number, number, number]} center */
const box = (size, center) => primitives.cuboid({ size, center })

describe('tippingOf — a box against atan(d / h) (TODO/ai-085)', () => {
  it('a 60 × 60 × 200 box on its end tips at atan(30 / 100) = 16.70° over every edge, pushFraction 0.3', () => {
    const result = ok(tippingOf(box([60, 60, 200], [0, 0, 100])))
    expect(result.verdict).toBe('stands')
    expect(result.surfaceZMm).toBeCloseTo(0, 9)
    expect(result.heightMm).toBeCloseTo(100, 6)
    expect(result.base.kind).toBe('polygon')
    expect(result.base.pointsMm.length).toBe(4)
    expect(result.base.areaMm2).toBeCloseTo(3600, 6)
    expect(result.edges.length).toBe(4)
    for (const edge of result.edges) {
      expect(edge.tipAngleDeg).toBeCloseTo(Math.atan(0.3) * DEG, 2)
      expect(edge.tipAngleDeg).toBeCloseTo(16.7, 2)
      expect(edge.pushFraction).toBeCloseTo(0.3, 6)
      expect(edge.distanceMm).toBeCloseTo(30, 6)
      expect(edge.lengthMm).toBeCloseTo(60, 6)
    }
    expect(result.tipAngleDeg).toBeCloseTo(16.7, 2)
    expect(result.pushFraction).toBeCloseTo(0.3, 6)
    // The direction is one of the four axis directions, as a unit vector with its words.
    const [x, y] = result.tipsTowards.vectorXY
    expect(Math.hypot(x, y)).toBeCloseTo(1, 9)
    expect(Math.abs(x) + Math.abs(y)).toBeCloseTo(1, 9)
    expect(result.tipsTowards.words).toMatch(/^towards [+−][XY]$/)
    expect(result.centreOfMassMm[2]).toBeCloseTo(100, 6)
  })

  it('the same box lying flat (200 × 60 × 60, centre 30 mm up): 45.00° across its long edges, 73.30° over its short ends', () => {
    const result = ok(tippingOf(box([200, 60, 60], [0, 0, 30])))
    expect(result.heightMm).toBeCloseTo(30, 6)
    const byLength = [...result.edges].sort((p, q) => q.lengthMm - p.lengthMm)
    expect(byLength[0].lengthMm).toBeCloseTo(200, 6)
    expect(byLength[0].tipAngleDeg).toBeCloseTo(45, 2)
    expect(byLength[1].tipAngleDeg).toBeCloseTo(45, 2)
    expect(byLength[2].lengthMm).toBeCloseTo(60, 6)
    expect(byLength[2].tipAngleDeg).toBeCloseTo(Math.atan(100 / 30) * DEG, 2)
    expect(byLength[2].tipAngleDeg).toBeCloseTo(73.3, 2)
    expect(byLength[3].tipAngleDeg).toBeCloseTo(73.3, 2)
    // Smallest first, and the smallest is the answer: across a long edge, towards ±Y.
    expect(result.edges.map((edge) => edge.tipAngleDeg)).toEqual([...result.edges.map((edge) => edge.tipAngleDeg)].sort((p, q) => p - q))
    expect(result.tipAngleDeg).toBeCloseTo(45, 2)
    expect(Math.abs(result.tipsTowards.vectorXY[1])).toBeCloseTo(1, 9)
    expect(result.tipsTowards.words).toMatch(/^towards [+−]Y$/)
  })

  it('a box away from the origin gives the same angles, and its base and critical edge in world mm', () => {
    const result = ok(tippingOf(box([60, 60, 200], [500, -300, 250])))
    expect(result.surfaceZMm).toBeCloseTo(150, 9)
    expect(result.heightMm).toBeCloseTo(100, 6)
    expect(result.tipAngleDeg).toBeCloseTo(16.7, 2)
    for (const point of result.base.pointsMm) {
      expect(Math.abs(point[0] - 500)).toBeCloseTo(30, 6)
      expect(Math.abs(point[1] + 300)).toBeCloseTo(30, 6)
      expect(point[2]).toBeCloseTo(150, 9)
    }
    const { fromMm, toMm } = crit(result)
    expect(fromMm[2]).toBeCloseTo(150, 9)
    expect(toMm[2]).toBeCloseTo(150, 9)
  })
})

describe('tippingOf — shapes whose centre of mass is not over the middle (TODO/ai-085)', () => {
  // A plate 100 (x) × 80 (y) × 10 on the surface and an upright 10 × 80 × 80 on its −X end.
  // Plate 80,000 mm³ at (50, 40, 5); upright 64,000 mm³ at (5, 40, 50): centre (30, 40, 25).
  const bracket = () => booleans.union(box([100, 80, 10], [50, 40, 5]), box([10, 80, 80], [5, 40, 50]))

  it('an L-bracket tips first over its −X edge, atan(30 / 25), and says so', () => {
    const result = ok(tippingOf(bracket()))
    expect(result.centreOfMassMm[0]).toBeCloseTo(30, 6)
    expect(result.centreOfMassMm[2]).toBeCloseTo(25, 6)
    expect(result.heightMm).toBeCloseTo(25, 6)
    expect(result.verdict).toBe('stands')
    expect(result.tipAngleDeg).toBeCloseTo(Math.atan(30 / 25) * DEG, 2)
    expect(result.tipsTowards.vectorXY[0]).toBeCloseTo(-1, 9)
    expect(result.tipsTowards.vectorXY[1]).toBeCloseTo(0, 9)
    expect(result.tipsTowards.words).toBe('towards −X')
    expect(crit(result).fromMm[0]).toBeCloseTo(0, 6)
    expect(crit(result).toMm[0]).toBeCloseTo(0, 6)
    // The others, worked: ±Y at atan(40 / 25), +X at atan(70 / 25).
    const angles = result.edges.map((edge) => edge.tipAngleDeg)
    expect(angles[1]).toBeCloseTo(Math.atan(40 / 25) * DEG, 2)
    expect(angles[2]).toBeCloseTo(Math.atan(40 / 25) * DEG, 2)
    expect(angles[3]).toBeCloseTo(Math.atan(70 / 25) * DEG, 2)
  })

  it('a part on four feet stands on the foot pads only, and its base spans them', () => {
    // A 100 × 100 × 10 top at z 10 to 20 on four Ø10 feet at (±40, ±40), z 0 to 11 (overlapping the top).
    const foot = (/** @type {number} */ x, /** @type {number} */ y) => primitives.cylinder({ radius: 5, height: 11, center: [x, y, 5.5], segments: 32 })
    const table = booleans.union(box([100, 100, 10], [0, 0, 15]), foot(-40, -40), foot(40, -40), foot(40, 40), foot(-40, 40))
    const result = ok(tippingOf(table))
    expect(result.contactCount).toBeGreaterThan(4)
    for (const point of result.base.pointsMm) {
      const nearest = Math.min(...[[-40, -40], [40, -40], [40, 40], [-40, 40]].map(([x, y]) => Math.hypot(point[0] - x, point[1] - y)))
      expect(nearest).toBeLessThanOrEqual(5 + 1e-6)
    }
    const xs = result.base.pointsMm.map((point) => point[0])
    const ys = result.base.pointsMm.map((point) => point[1])
    expect(Math.min(...xs)).toBeCloseTo(-45, 6)
    expect(Math.max(...xs)).toBeCloseTo(45, 6)
    expect(Math.min(...ys)).toBeCloseTo(-45, 6)
    expect(Math.max(...ys)).toBeCloseTo(45, 6)
    // The span between two feet is 45 mm from the centre, which sits over the middle.
    expect(crit(result).distanceMm).toBeCloseTo(45, 6)
    expect(result.tipAngleDeg).toBeCloseTo(Math.atan(45 / result.heightMm) * DEG, 2)
  })

  it('a body whose centre of mass overhangs its base falls, towards the overhang', () => {
    // A 20 mm cube on the surface at x 0 to 20, carrying a 200 × 20 × 10 arm out to x = 200 on top.
    // Cube 8000 at x 10; arm 40,000 at x 100: centre x = 85, well past the cube's +X edge at 20.
    const crane = booleans.union(box([20, 20, 20], [10, 0, 10]), box([200, 20, 10], [100, 0, 25]))
    const result = ok(tippingOf(crane))
    expect(result.centreOfMassMm[0]).toBeCloseTo(85, 6)
    expect(result.verdict).toBe('falls')
    expect(crit(result).distanceMm).toBeCloseTo(-65, 6)
    expect(result.tipAngleDeg).toBeLessThan(0)
    expect(result.pushFraction).toBeLessThan(0)
    expect(result.tipsTowards.vectorXY[0]).toBeCloseTo(1, 9)
    expect(result.tipsTowards.words).toBe('towards +X')
  })

  it('a heavy mass high up lowers the angle against the bare part; one low down raises it', () => {
    const tower = box([60, 60, 200], [0, 0, 100])
    const bare = ok(tippingOf(tower)).tipAngleDeg
    // 1 kg of part at its centre (z 100) and 1 kg at z 190: centre at z 145, atan(30 / 145).
    const high = ok(tippingOf(tower, { pointMasses: [{ massKg: 1, positionMm: [0, 0, 100] }, { massKg: 1, positionMm: [0, 0, 190] }] }))
    expect(high.heightMm).toBeCloseTo(145, 6)
    expect(high.tipAngleDeg).toBeCloseTo(Math.atan(30 / 145) * DEG, 2)
    expect(high.tipAngleDeg).toBeLessThan(bare)
    // And 1 kg at z 10: centre at z 55, atan(30 / 55).
    const low = ok(tippingOf(tower, { pointMasses: [{ massKg: 1, positionMm: [0, 0, 100] }, { massKg: 1, positionMm: [0, 0, 10] }] }))
    expect(low.heightMm).toBeCloseTo(55, 6)
    expect(low.tipAngleDeg).toBeCloseTo(Math.atan(30 / 55) * DEG, 2)
    expect(low.tipAngleDeg).toBeGreaterThan(bare)
  })

  it('a mass off to one side moves the centre of mass and the direction it goes first', () => {
    const tower = box([60, 60, 200], [0, 0, 100])
    // 1 kg at the centre and 1 kg at x = 20, z = 100: centre at x 10, so +X is 20 mm in, −X 40.
    const result = ok(tippingOf(tower, { pointMasses: [{ massKg: 1, positionMm: [0, 0, 100] }, { massKg: 1, positionMm: [20, 0, 100] }] }))
    expect(result.centreOfMassMm[0]).toBeCloseTo(10, 6)
    expect(result.tipAngleDeg).toBeCloseTo(Math.atan(20 / 100) * DEG, 2)
    expect(result.tipsTowards.words).toBe('towards +X')
  })

  it('names a diagonal direction with both axes', () => {
    // The tower turned 45° about Z: each edge faces a diagonal.
    const turned = transforms.rotateZ(Math.PI / 4, box([60, 60, 200], [0, 0, 100]))
    const result = ok(tippingOf(turned))
    expect(result.tipAngleDeg).toBeCloseTo(16.7, 2)
    expect(Math.abs(result.tipsTowards.vectorXY[0])).toBeCloseTo(Math.SQRT1_2, 9)
    expect(result.tipsTowards.words).toMatch(/^towards [+−]X and [+−]Y/)
  })
})

describe('tippingOf — degenerate bases and bodies, each a sentence and never NaN (TODO/ai-085)', () => {
  it('a cone on its tip balances on a point: 0°, and it says a round part rolls rather than tips', () => {
    // A square pyramid upside down: its apex at the origin, its 40 mm base at z = 50.
    /** @type {[number, number, number][]} */
    const points = [
      [0, 0, 0],
      [-20, -20, 50],
      [20, -20, 50],
      [20, 20, 50],
      [-20, 20, 50],
    ]
    const faces = [
      [0, 2, 1],
      [0, 3, 2],
      [0, 4, 3],
      [0, 1, 4],
      [1, 2, 3, 4],
    ]
    const cone = primitives.polyhedron({ points, faces, orientation: 'outward' })
    const result = ok(tippingOf(cone))
    expect(result.base.kind).toBe('point')
    expect(result.contactCount).toBe(1)
    expect(result.verdict).toBe('balances')
    expect(result.tipAngleDeg).toBe(0)
    expect(result.pushFraction).toBe(0)
    expect(result.edges).toEqual([])
    expect(result.note).toMatch(/point/i)
    expect(result.note).toMatch(/rolls/i)
    expect(JSON.stringify(result)).not.toMatch(/NaN|null/)
  })

  it('a cylinder on its side balances on a line: 0° across it, and each end of the line still gets its angle', () => {
    // Ø40 × 100 along X after the turn, lowest along a line of vertices at z = −20, y = 0, x −50 to 50.
    const roller = transforms.rotateY(Math.PI / 2, primitives.cylinder({ radius: 20, height: 100, segments: 16 }))
    const result = ok(tippingOf(roller))
    expect(result.base.kind).toBe('line')
    expect(result.base.pointsMm.length).toBe(2)
    expect(result.base.areaMm2).toBe(0)
    expect(result.verdict).toBe('balances')
    expect(result.tipAngleDeg).toBeCloseTo(0, 6)
    const across = result.edges.filter((edge) => edge.kind === 'edge')
    expect(across.length).toBe(2)
    for (const edge of across) {
      expect(edge.tipAngleDeg).toBeCloseTo(0, 6)
      expect(edge.lengthMm).toBeCloseTo(100, 6)
    }
    const ends = result.edges.filter((edge) => edge.kind === 'end')
    expect(ends.length).toBe(2)
    for (const end of ends) {
      expect(end.distanceMm).toBeCloseTo(50, 6)
      expect(end.tipAngleDeg).toBeCloseTo(Math.atan(50 / 20) * DEG, 2)
      expect(Math.abs(/** @type {number[]} */ (end.pointMm)[0])).toBeCloseTo(50, 6)
    }
    expect(result.note).toMatch(/line/i)
    expect(result.note).toMatch(/rolls/i)
    expect(JSON.stringify(result)).not.toMatch(/NaN/)
  })

  it('a 0.01 mm sheet is refused as a flat sheet with no height to tip', () => {
    const result = tippingOf(box([50, 50, 0.01], [0, 0, 0.005]))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/flat sheet/i)
  })

  it('a mass placed below the surface it stands on is refused', () => {
    const result = tippingOf(box([60, 60, 200], [0, 0, 100]), { pointMasses: [{ massKg: 1, positionMm: [0, 0, -500] }] })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/below/i)
  })

  it('an open mesh is refused with massPropertiesOf’s own sentence', () => {
    const polygons = geometries.geom3.toPolygons(primitives.cuboid({ size: [10, 10, 10] }))
    const result = tippingOf(geometries.geom3.create(polygons.slice(1)))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/^Not watertight: /)
  })

  it('an empty body is refused', () => {
    const result = tippingOf(geometries.geom3.create())
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/no solid geometry/)
  })

  it('takes its contacts within the flush tolerance of the lowest point, 0.01 mm', () => {
    expect(CONTACT_TOLERANCE_MM).toBe(0.01)
    // A box whose −X half is 0.005 mm lower than its +X half still stands on both halves.
    const stepped = booleans.union(box([30, 60, 100], [-15, 0, 50]), box([30, 60, 100], [15, 0, 50.005]))
    const result = ok(tippingOf(stepped))
    const xs = result.base.pointsMm.map((point) => point[0])
    expect(Math.min(...xs)).toBeCloseTo(-30, 6)
    expect(Math.max(...xs)).toBeCloseTo(30, 6)
  })
})
