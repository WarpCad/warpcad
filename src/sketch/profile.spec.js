// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — fixture outlines are plain literals; the module under test types them.
import { describe, expect, it } from 'vitest'

import {
  EXTRUSION_DEFAULTS,
  addProfile,
  appendVertex,
  popVertex,
  addSlice,
  circleFromDrag,
  convertToOutline,
  deleteVertex,
  deleteVertexProblem,
  emptySketchParams,
  insertVertex,
  moveVertex,
  isClosed,
  methodProblem,
  polygonFromDrag,
  profileAtPoint,
  rectFromDrag,
  regionOf,
  removeProfile,
  removeSlice,
  selfIntersects,
  setRole,
  setSliceTransform,
  signedAreaMm2,
  sliceTransformMm,
  sketchProblem,
  sliceProblem,
  toPointsMm,
  twistNotes,
  validateSketchParams,
  MAX_HELICAL_SLICES,
  withMethod,
} from './profile.js'

/** @returns {import('./profile.js').Slice} */
function slice(profiles, zMm = 0) {
  return { id: 's1', zMm, profiles }
}

const circle = (id, role, radiusMm, centerMm = [0, 0]) => ({ id, kind: 'circle', role, centerMm, radiusMm })
const square = (id, role, sizeMm, centerMm = [0, 0]) => ({
  id,
  kind: 'rect',
  role,
  centerMm,
  widthMm: sizeMm,
  heightMm: sizeMm,
})

describe('toPointsMm', () => {
  it('builds a counter-clockwise ring for every closed kind', () => {
    for (const profile of [
      circle('c', 'solid', 10),
      square('r', 'solid', 20),
      { id: 'p', kind: 'polygon', role: 'solid', centerMm: [0, 0], radiusMm: 10, sides: 6, rotationDeg: 0 },
      { id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [0, 10], [10, 10], [10, 0]] },
    ]) {
      const points = toPointsMm(profile, 32)
      expect(signedAreaMm2(points), profile.kind).toBeGreaterThan(0)
    }
  })

  it('makes a regular hexagon with a vertex on +X — primitive.hexagon expressed as a sketch', () => {
    const points = toPointsMm({ id: 'p', kind: 'polygon', role: 'solid', centerMm: [0, 0], radiusMm: 20, sides: 6, rotationDeg: 0 })
    expect(points).toHaveLength(6)
    expect(points[0][0]).toBeCloseTo(20, 9)
    expect(points[0][1]).toBeCloseTo(0, 9)
    // Area of a regular hexagon of circumradius r: (3√3/2)·r².
    expect(signedAreaMm2(points)).toBeCloseTo((3 * Math.sqrt(3) / 2) * 400, 6)
  })

  it('approximates a circle to within segmentation', () => {
    const points = toPointsMm(circle('c', 'solid', 20), 64)
    expect(points).toHaveLength(64)
    expect(signedAreaMm2(points)).toBeCloseTo(Math.PI * 400, -1)
  })
})

describe('isClosed — the degenerate cases', () => {
  it('a zero-radius circle is not a closed outline', () => {
    expect(isClosed(circle('c', 'solid', 0))).toBe(false)
  })

  it('a rectangle with no height is not closed', () => {
    expect(isClosed({ id: 'r', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 10, heightMm: 0 })).toBe(false)
  })

  it('an open polyline is not closed, even with plenty of points', () => {
    expect(
      isClosed({ id: 'l', kind: 'polyline', role: 'solid', closed: false, pointsMm: [[0, 0], [10, 0], [10, 10]] }),
    ).toBe(false)
  })

  it('a "closed" polyline of coincident points is not closed — it encloses nothing', () => {
    expect(
      isClosed({ id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[5, 5], [5, 5], [5, 5], [5, 5]] }),
    ).toBe(false)
  })

  it('a polyline with a zero-length segment (a doubled point) still closes', () => {
    expect(
      isClosed({ id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [10, 0], [10, 0], [10, 10]] }),
    ).toBe(true)
  })

  it('a closed polyline whose points are all collinear is not closed', () => {
    expect(
      isClosed({ id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [5, 0], [10, 0]] }),
    ).toBe(false)
  })
})

describe('selfIntersects', () => {
  it('flags a bow-tie', () => {
    const bowTie = { id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [10, 10], [10, 0], [0, 10]] }
    expect(selfIntersects(bowTie)).toBe(true)
  })

  it('does not flag a plain square, or a doubled point', () => {
    expect(
      selfIntersects({ id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [10, 0], [10, 0], [10, 10], [0, 10]] }),
    ).toBe(false)
  })

  it('never flags a circle, rectangle or polygon', () => {
    expect(selfIntersects(circle('c', 'solid', 5))).toBe(false)
    expect(selfIntersects(square('r', 'solid', 5))).toBe(false)
  })
})

describe('regionOf', () => {
  it('splits a slice into solid and hole rings, ignoring open and degenerate outlines', () => {
    const region = regionOf(
      slice([
        circle('outer', 'solid', 20),
        circle('inner', 'hole', 15),
        circle('dot', 'solid', 0),
        { id: 'open', kind: 'polyline', role: 'solid', closed: false, pointsMm: [[0, 0], [5, 5]] },
      ]),
      32,
    )
    expect(region.solids).toHaveLength(1)
    expect(region.holes).toHaveLength(1)
    expect(region.openCount).toBe(1)
  })

  it('orders steps largest first, so a solid inside a hole stays as an island', () => {
    // Nested solid-in-hole-in-solid: 40 mm square, a 30 mm hole, a 10 mm island.
    const region = regionOf(
      slice([square('island', 'solid', 10), square('outer', 'solid', 40), square('hole', 'hole', 30)]),
      32,
    )
    expect(region.steps.map((step) => step.id)).toEqual(['outer', 'hole', 'island'])
    expect(region.steps.map((step) => step.role)).toEqual(['solid', 'hole', 'solid'])
  })

  it('keeps a hole outside every solid without throwing — it simply removes nothing', () => {
    const region = regionOf(slice([square('a', 'solid', 10), square('b', 'hole', 4, [100, 100])]), 32)
    expect(region.holes).toHaveLength(1)
    expect(sliceProblem(slice([square('a', 'solid', 10), square('b', 'hole', 4, [100, 100])]))).toBeNull()
  })
})

describe('sliceProblem — what keeps Done disabled', () => {
  it('needs at least one closed solid outline', () => {
    expect(sliceProblem(slice([]))).toMatch(/closed solid outline/)
    expect(sliceProblem(slice([circle('h', 'hole', 5)]))).toMatch(/closed solid outline/)
  })

  it('refuses a hole equal to its solid — the region would be empty', () => {
    expect(sliceProblem(slice([square('a', 'solid', 10), square('b', 'hole', 10)]))).toMatch(/nothing left/)
  })

  it('refuses a self-intersecting outline', () => {
    const bowTie = { id: 'l', kind: 'polyline', role: 'solid', closed: true, pointsMm: [[0, 0], [10, 10], [10, 0], [0, 10]] }
    expect(sliceProblem(slice([bowTie]))).toMatch(/crosses itself/)
  })
})

describe('methodProblem — method gating by slice count', () => {
  // Clear of the revolve axis (x = 10..30), so every single-slice method accepts it.
  const one = { ...emptySketchParams(), slices: [slice([circle('a', 'solid', 10, [20, 0])])] }
  const three = {
    ...emptySketchParams(),
    slices: [
      { id: 's1', zMm: 0, profiles: [circle('a', 'solid', 10)] },
      { id: 's2', zMm: 100, profiles: [circle('b', 'solid', 8)] },
      { id: 's3', zMm: 200, profiles: [circle('c', 'solid', 6)] },
    ],
  }

  it('Loft needs two or more slices', () => {
    expect(methodProblem(one, 'loft')).toBe('Loft needs two or more slices')
    expect(methodProblem(three, 'loft')).toBeNull()
  })

  it('every other method uses exactly one slice', () => {
    for (const method of ['linear', 'revolve', 'helical', 'outline']) {
      expect(methodProblem(one, method), method).toBeNull()
      expect(methodProblem(three, method), method).toMatch(/uses one slice — remove the others or pick Loft/)
    }
  })

  it('Revolve and Helical refuse an outline crossing the axis (x < 0)', () => {
    const crossing = { ...one, slices: [slice([circle('a', 'solid', 10, [5, 20])])] }
    expect(methodProblem(crossing, 'revolve')).toMatch(/axis/)
    expect(methodProblem(crossing, 'helical')).toMatch(/axis/)
    const clear = { ...one, slices: [slice([square('a', 'solid', 10, [15, 5])])] }
    expect(methodProblem(clear, 'revolve')).toBeNull()
  })

  it('Loft refuses holes, and two slices at the same Z', () => {
    const withHole = {
      ...three,
      slices: [
        { id: 's1', zMm: 0, profiles: [circle('a', 'solid', 10), circle('h', 'hole', 3)] },
        { id: 's2', zMm: 100, profiles: [circle('b', 'solid', 8)] },
      ],
    }
    expect(methodProblem(withHole, 'loft')).toMatch(/one Solid outline and no Holes/)
    const sameZ = {
      ...three,
      slices: [
        { id: 's1', zMm: 50, profiles: [circle('a', 'solid', 10)] },
        { id: 's2', zMm: 50, profiles: [circle('b', 'solid', 8)] },
      ],
    }
    expect(methodProblem(sameZ, 'loft')).toMatch(/same Z/)
  })
})

describe('sketchProblem — the whole-sketch Done gate', () => {
  it('is null for a buildable tube', () => {
    const params = { ...emptySketchParams(), slices: [slice([circle('a', 'solid', 20), circle('b', 'hole', 15)])] }
    expect(sketchProblem(params)).toBeNull()
  })

  it('names the slice that has nothing to extrude', () => {
    expect(sketchProblem(emptySketchParams())).toMatch(/closed solid outline/)
  })
})

describe('draft edits — pure, never mutating', () => {
  it('adds, re-roles and removes a profile on one slice', () => {
    const start = emptySketchParams()
    const added = addProfile(start, 0, circle('p1', 'solid', 10))
    expect(start.slices[0].profiles).toHaveLength(0)
    expect(added.slices[0].profiles).toHaveLength(1)
    const holed = setRole(added, 0, 'p1', 'hole')
    expect(holed.slices[0].profiles[0].role).toBe('hole')
    expect(added.slices[0].profiles[0].role).toBe('solid')
    expect(removeProfile(holed, 0, 'p1').slices[0].profiles).toHaveLength(0)
  })

  it('adds a slice above the highest one, and refuses to delete the last', () => {
    const one = emptySketchParams()
    const two = addSlice(one, 's2')
    expect(two.slices).toHaveLength(2)
    expect(two.slices[1].zMm).toBeGreaterThan(two.slices[0].zMm)
    expect(removeSlice(two, 1).slices).toHaveLength(1)
    expect(() => removeSlice(one, 0)).toThrow(/at least one slice/)
  })

  it('switches method with that method’s defaults, keeping the slices', () => {
    const params = withMethod(emptySketchParams(), 'revolve')
    expect(params.extrusion).toEqual({ method: 'revolve', ...EXTRUSION_DEFAULTS.revolve })
  })
})

describe('drag → profile', () => {
  it('a circle from centre to rim', () => {
    expect(circleFromDrag('c', [1, 2], [4, 6])).toMatchObject({ kind: 'circle', centerMm: [1, 2], radiusMm: 5, role: 'solid' })
  })

  it('a rectangle from corner to corner, in either direction', () => {
    expect(rectFromDrag('r', [10, 10], [0, 4])).toMatchObject({ kind: 'rect', centerMm: [5, 7], widthMm: 10, heightMm: 6 })
  })

  it('a polygon from centre to a vertex keeps that vertex', () => {
    const polygon = polygonFromDrag('p', [0, 0], [0, 10], 6)
    const points = toPointsMm(polygon)
    expect(points[0][0]).toBeCloseTo(0, 9)
    expect(points[0][1]).toBeCloseTo(10, 9)
  })
})

describe('profileAtPoint — editor picking', () => {
  it('prefers the smallest closed outline containing the point, so the inner of two concentric circles wins', () => {
    const profiles = [circle('outer', 'solid', 20), circle('inner', 'hole', 15)]
    expect(profileAtPoint(profiles, [2, 1], 0.5)).toBe('inner')
    expect(profileAtPoint(profiles, [17, 0], 0.5)).toBe('outer')
    expect(profileAtPoint(profiles, [50, 50], 0.5)).toBeNull()
  })

  it('picks an open polyline by its stroke', () => {
    const open = { id: 'open', kind: 'polyline', role: 'solid', closed: false, pointsMm: [[0, 0], [10, 0]] }
    expect(profileAtPoint([open], [5, 0.2], 0.5)).toBe('open')
    expect(profileAtPoint([open], [5, 3], 0.5)).toBeNull()
  })

  it('an open chain is selectable along every segment, and never by "inside" it', () => {
    const chain = { id: 'chain', kind: 'polyline', role: 'solid', closed: false, pointsMm: [[0, 0], [10, 0], [10, 10], [0, 10]] }
    expect(profileAtPoint([chain], [10, 5], 0.5)).toBe('chain')
    expect(profileAtPoint([chain], [5, 10.2], 0.5)).toBe('chain')
    // The open "C" encloses (5, 5) visually but is not a closed outline: no interior to hit.
    expect(profileAtPoint([chain], [5, 5], 0.5)).toBeNull()
  })

  it('a stroke beats an interior: a tap on a small circle\'s edge picks it, not the big circle around it', () => {
    const profiles = [circle('big', 'solid', 50), circle('small', 'solid', 10)]
    expect(profileAtPoint(profiles, [10, 0], 0.5)).toBe('small')
    // And on the big circle's stroke, away from the small one, the big one.
    expect(profileAtPoint(profiles, [50, 0], 0.5)).toBe('big')
  })

  it('of two strokes both within tolerance, the nearer wins', () => {
    const profiles = [circle('a', 'solid', 20), circle('b', 'solid', 20.4)]
    expect(profileAtPoint(profiles, [20.35, 0], 0.5)).toBe('b')
    expect(profileAtPoint(profiles, [20.05, 0], 0.5)).toBe('a')
  })

  it('nothing to pick: no profiles, or every one out of reach', () => {
    expect(profileAtPoint([], [0, 0], 0.5)).toBeNull()
    expect(profileAtPoint([circle('a', 'solid', 5)], [30, 30], 0.5)).toBeNull()
  })
})

describe('validateSketchParams — untrusted input never throws past a reason', () => {
  it('accepts the documented record shape', () => {
    expect(
      validateSketchParams({
        center: [0, 0, 0],
        slices: [
          {
            id: 's1',
            zMm: 0,
            profiles: [
              { id: 'p1', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 20 },
              { id: 'p2', kind: 'circle', role: 'hole', centerMm: [0, 0], radiusMm: 15 },
            ],
          },
        ],
        extrusion: { method: 'linear', heightMm: 30, twistDeg: 0, twistSteps: 1 },
      }),
    ).toBeNull()
  })

  it.each([
    ['no slices', { slices: [], extrusion: { method: 'linear', heightMm: 1 } }],
    ['an unknown kind', { slices: [{ id: 's', zMm: 0, profiles: [{ id: 'p', kind: 'spline', role: 'solid' }] }], extrusion: { method: 'linear', heightMm: 1 } }],
    ['an unknown role', { slices: [{ id: 's', zMm: 0, profiles: [{ ...circle('p', 'solid', 1), role: 'void' }] }], extrusion: { method: 'linear', heightMm: 1 } }],
    ['a NaN radius', { slices: [{ id: 's', zMm: 0, profiles: [circle('p', 'solid', Number.NaN)] }], extrusion: { method: 'linear', heightMm: 1 } }],
    ['an unknown method', { slices: [{ id: 's', zMm: 0, profiles: [] }], extrusion: { method: 'sweep' } }],
    ['a non-numeric height', { slices: [{ id: 's', zMm: 0, profiles: [] }], extrusion: { method: 'linear', heightMm: '30' } }],
    ['a string for slices', { slices: 'lots', extrusion: { method: 'linear', heightMm: 1 } }],
  ])('rejects %s with a reason', (_label, params) => {
    expect(validateSketchParams(params)).toEqual(expect.any(String))
  })
})

describe('vertex editing (TODO/sketch-002) — pure, never mutating', () => {
  const outline = (pointsMm, closed = true) => ({ id: 'p1', kind: 'polyline', role: 'solid', closed, pointsMm })
  const square = () => outline([[0, 0], [10, 0], [10, 10], [0, 10]])

  it('moves one vertex and leaves the others, and the original, alone', () => {
    const start = square()
    const moved = moveVertex(start, 2, [12, 14])
    expect(moved.pointsMm).toEqual([[0, 0], [10, 0], [12, 14], [0, 10]])
    expect(start.pointsMm[2]).toEqual([10, 10])
    expect(moved.id).toBe('p1')
    expect(moved.role).toBe('solid')
  })

  it('refuses a move with a bad index or a non-finite point', () => {
    expect(() => moveVertex(square(), 4, [0, 0])).toThrow(/point/)
    expect(() => moveVertex(square(), -1, [0, 0])).toThrow(/point/)
    expect(() => moveVertex(square(), 0, [Number.NaN, 0])).toThrow(/finite/)
  })

  it('inserts at a segment midpoint, right after the segment start', () => {
    const inserted = insertVertex(square(), 0)
    expect(inserted.pointsMm).toEqual([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]])
    expect(square().pointsMm).toHaveLength(4)
  })

  it('inserts on the closing segment of a closed outline (last point back to the first)', () => {
    const inserted = insertVertex(square(), 3)
    expect(inserted.pointsMm).toEqual([[0, 0], [10, 0], [10, 10], [0, 10], [0, 5]])
    // The area is unchanged: the new point is on the edge.
    expect(Math.abs(signedAreaMm2(inserted.pointsMm))).toBeCloseTo(100, 9)
  })

  it('inserts at a given point instead of the midpoint', () => {
    expect(insertVertex(square(), 0, [3, -2]).pointsMm[1]).toEqual([3, -2])
  })

  it('an open chain has no closing segment to insert on', () => {
    const chain = outline([[0, 0], [10, 0], [10, 10]], false)
    expect(insertVertex(chain, 1).pointsMm).toEqual([[0, 0], [10, 0], [10, 5], [10, 10]])
    expect(() => insertVertex(chain, 2)).toThrow(/segment/)
  })

  it('deletes down to 3 points: the 4th → 3rd delete succeeds and 3 → 2 is refused', () => {
    const four = square()
    expect(deleteVertexProblem(four)).toBeNull()
    const three = deleteVertex(four, 0)
    expect(three.pointsMm).toEqual([[10, 0], [10, 10], [0, 10]])
    expect(isClosed(three)).toBe(true)
    expect(deleteVertexProblem(three)).toBe('An outline needs at least 3 points')
    expect(() => deleteVertex(three, 1)).toThrow('An outline needs at least 3 points')
  })

  it('an open line keeps at least 2 points', () => {
    const chain = outline([[0, 0], [10, 0], [10, 10]], false)
    const two = deleteVertex(chain, 1)
    expect(two.pointsMm).toEqual([[0, 0], [10, 10]])
    expect(deleteVertexProblem(two)).toBe('A line needs at least 2 points')
  })

  it('vertex edits refuse a shape with no free points', () => {
    const circle = { id: 'c', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 5 }
    expect(() => moveVertex(circle, 0, [0, 0])).toThrow(/Convert to outline/)
    expect(() => insertVertex(circle, 0)).toThrow(/Convert to outline/)
    expect(deleteVertexProblem(circle)).toMatch(/Convert to outline/)
  })

  describe('convertToOutline — same shape, free points', () => {
    it('a rectangle becomes its four corners, counter-clockwise, with the same area, id and role', () => {
      const rect = { id: 'r', kind: 'rect', role: 'hole', centerMm: [5, 5], widthMm: 20, heightMm: 10 }
      const out = convertToOutline(rect)
      expect(out).toMatchObject({ id: 'r', kind: 'polyline', role: 'hole', closed: true })
      expect(out.pointsMm).toHaveLength(4)
      expect(signedAreaMm2(out.pointsMm)).toBeCloseTo(200, 9)
      expect(out.pointsMm).toContainEqual([15, 10])
    })

    it('a circle becomes a ring whose area is within 1 % of the circle', () => {
      const circle = { id: 'c', kind: 'circle', role: 'solid', centerMm: [3, -4], radiusMm: 25 }
      const out = convertToOutline(circle)
      expect(out.pointsMm.length).toBeGreaterThanOrEqual(24)
      const area = signedAreaMm2(out.pointsMm)
      expect(area).toBeGreaterThan(0)
      expect(Math.abs(area - Math.PI * 625) / (Math.PI * 625)).toBeLessThan(0.01)
      for (const [x, y] of out.pointsMm) expect(Math.hypot(x - 3, y + 4)).toBeCloseTo(25, 9)
    })

    it('a polygon keeps every corner exactly where it was, so its area is unchanged', () => {
      const polygon = { id: 'g', kind: 'polygon', role: 'solid', centerMm: [0, 0], radiusMm: 10, sides: 6, rotationDeg: 15 }
      const out = convertToOutline(polygon)
      expect(out.pointsMm).toHaveLength(6)
      expect(signedAreaMm2(out.pointsMm)).toBeCloseTo(signedAreaMm2(toPointsMm(polygon)), 9)
      expect(signedAreaMm2(out.pointsMm)).toBeCloseTo((3 * Math.sqrt(3) / 2) * 100, 9)
    })

    it('a polyline is returned as it is; a degenerate shape is refused', () => {
      const poly = square()
      expect(convertToOutline(poly)).toBe(poly)
      expect(() => convertToOutline({ id: 'z', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 0 })).toThrow(/nothing to convert/)
      expect(() => convertToOutline({ id: 'z', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 0, heightMm: 5 })).toThrow(/nothing to convert/)
    })
  })
})

// --- continuous Line chain (TODO/sketch-006) -------------------------------------

describe('continuous Line chain helpers (TODO/sketch-006)', () => {
  const open = (points) => ({ id: 'c', kind: 'polyline', role: 'solid', closed: false, pointsMm: points })
  const opts = { closeToleranceMm: 2, minLengthMm: 0.5 }

  it('appends a vertex to an open chain', () => {
    const out = appendVertex(open([[0, 0], [10, 0]]), [10, 10], opts)
    expect(out.outcome).toBe('added')
    expect(out.profile.pointsMm).toEqual([[0, 0], [10, 0], [10, 10]])
    expect(out.profile.closed).toBe(false)
  })

  it('closes when the point lands on the first vertex and there are at least 3 vertices', () => {
    const out = appendVertex(open([[0, 0], [10, 0], [10, 10]]), [0.5, -0.5], opts)
    expect(out.outcome).toBe('closed')
    expect(out.profile.closed).toBe(true)
    expect(out.profile.pointsMm).toEqual([[0, 0], [10, 0], [10, 10]])
  })

  it('refuses to close a 2-vertex chain — a point on the first vertex is ignored', () => {
    const chain = open([[0, 0], [10, 0]])
    const out = appendVertex(chain, [0.5, 0.5], opts)
    expect(out.outcome).toBe('ignored')
    expect(out.profile).toBe(chain)
  })

  it('ignores a degenerate (zero-length) segment from the last vertex', () => {
    const chain = open([[0, 0], [10, 0]])
    expect(appendVertex(chain, [10, 0], opts).outcome).toBe('ignored')
    expect(appendVertex(chain, [10.2, 0.1], opts).outcome).toBe('ignored')
  })

  it('pops the last vertex and keeps the chain; one segment left means the chain is discarded', () => {
    expect(popVertex(open([[0, 0], [10, 0], [10, 10]])).pointsMm).toEqual([[0, 0], [10, 0]])
    expect(popVertex(open([[0, 0], [10, 0]]))).toBeNull()
  })

  it('a one-segment chain is a valid open outline as it stands', () => {
    const one = open([[0, 0], [10, 0]])
    expect(isClosed(one)).toBe(false)
    expect(one.pointsMm).toHaveLength(2)
  })
})

// --- curve provenance and per-slice offset/twist (TODO/sketch-008) ----------

describe('curve provenance — a polyline may say which curve made it (TODO/sketch-008)', () => {
  const airfoil = (source = { curve: 'naca4', params: { code: '2412', chordMm: 120, points: 80 }, atMm: [0, 0] }) => ({
    id: 'p1',
    kind: 'polyline',
    role: 'solid',
    closed: true,
    pointsMm: [[0, 0], [10, 0], [10, 10], [0, 10]],
    source,
  })
  const params = (profile) => ({ slices: [{ id: 's1', zMm: 0, profiles: [profile] }], extrusion: { method: 'linear', heightMm: 10 } })

  it('accepts a polyline with a well-formed source, and one without', () => {
    expect(validateSketchParams(params(airfoil()))).toBeNull()
    const { source: _none, ...plain } = airfoil()
    expect(validateSketchParams(params(plain))).toBeNull()
  })

  it.each([
    ['an unknown curve', { curve: 'spiral', params: {}, atMm: [0, 0] }, /source\.curve/],
    ['params that are not an object', { curve: 'naca4', params: 'big', atMm: [0, 0] }, /source\.params/],
    ['a bad placement point', { curve: 'naca4', params: {}, atMm: [0, 'x'] }, /source\.atMm/],
    ['a source that is not an object', 'naca 2412', /source/],
  ])('rejects %s by name', (_label, source, reason) => {
    expect(validateSketchParams(params(airfoil(source)))).toMatch(reason)
  })

  it('a source is only for polylines', () => {
    const tagged = { ...circle('c', 'solid', 5), source: { curve: 'naca4', params: {}, atMm: [0, 0] } }
    expect(validateSketchParams(params(tagged))).toMatch(/source/)
  })

  it('its points are not individually editable until Convert to outline, which drops the source', () => {
    const profile = airfoil()
    expect(() => moveVertex(profile, 1, [3, 3])).toThrow(/Convert to outline/)
    expect(() => insertVertex(profile, 0)).toThrow(/Convert to outline/)
    expect(deleteVertexProblem(profile)).toMatch(/Convert to outline/)
    const converted = convertToOutline(profile)
    expect(converted.source).toBeUndefined()
    expect(converted.pointsMm).toEqual(profile.pointsMm)
    expect(converted.id).toBe('p1')
    expect(moveVertex(converted, 1, [3, 3]).pointsMm[1]).toEqual([3, 3])
  })
})

describe('per-slice offset and twist (TODO/sketch-008)', () => {
  const base = () => ({
    slices: [
      { id: 's1', zMm: 0, profiles: [square('a', 'solid', 10)] },
      { id: 's2', zMm: 50, profiles: [square('b', 'solid', 10)] },
    ],
    extrusion: { method: 'loft', resolution: 0 },
  })

  it('validates offsetMm and rotateDeg when present', () => {
    const ok = base()
    ok.slices[1] = { ...ok.slices[1], offsetMm: [30, 0], rotateDeg: -2 }
    expect(validateSketchParams(ok)).toBeNull()
    const badOffset = base()
    badOffset.slices[1] = { ...badOffset.slices[1], offsetMm: [30] }
    expect(validateSketchParams(badOffset)).toMatch(/slices\[1\]\.offsetMm/)
    const badTwist = base()
    badTwist.slices[1] = { ...badTwist.slices[1], rotateDeg: Number.POSITIVE_INFINITY }
    expect(validateSketchParams(badTwist)).toMatch(/slices\[1\]\.rotateDeg/)
  })

  it('setSliceTransform is a pure edit and refuses non-finite values', () => {
    const before = base()
    const after = setSliceTransform(before, 1, { offsetMm: [30, -4], rotateDeg: -2 })
    expect(after.slices[1].offsetMm).toEqual([30, -4])
    expect(after.slices[1].rotateDeg).toBe(-2)
    expect(before.slices[1].offsetMm).toBeUndefined()
    expect(after.slices[0]).toBe(before.slices[0])
    // A partial change keeps the other half.
    expect(setSliceTransform(after, 1, { rotateDeg: 3 }).slices[1].offsetMm).toEqual([30, -4])
    expect(() => setSliceTransform(before, 1, { rotateDeg: Number.NaN })).toThrow(/twist/)
    expect(() => setSliceTransform(before, 1, { offsetMm: [1, Number.NaN] })).toThrow(/offset/)
  })

  it('sliceTransformMm turns about the slice origin, then shifts — degrees in, millimetres out', () => {
    const turned = sliceTransformMm({ id: 's', zMm: 0, profiles: [], offsetMm: [30, 0], rotateDeg: 90 }, [
      [10, 0],
      [0, 10],
    ])
    expect(turned[0][0]).toBeCloseTo(30, 9)
    expect(turned[0][1]).toBeCloseTo(10, 9)
    expect(turned[1][0]).toBeCloseTo(20, 9)
    expect(turned[1][1]).toBeCloseTo(0, 9)
    // No transform: the very same points.
    const plain = [[1, 2]]
    expect(sliceTransformMm({ id: 's', zMm: 0, profiles: [] }, plain)).toBe(plain)
  })
})

describe('a helical sketch\'s turns ceiling (TODO/core-132)', () => {
  const helical = (/** @type {Record<string, number>} */ extra) => ({
    slices: [{ id: 's1', zMm: 0, profiles: [{ id: 'p1', kind: 'circle', role: 'solid', centerMm: [10, 0], radiusMm: 2 }] }],
    extrusion: { method: 'helical', pitchMm: 8, turns: 2, endOffsetMm: 0, segmentsPerTurn: 32, ...extra },
  })

  it('accepts the slice budget exactly and refuses one slice more', () => {
    expect(MAX_HELICAL_SLICES).toBe(20000)
    expect(validateSketchParams(helical({ turns: 625, segmentsPerTurn: 32 }))).toBeNull()
    expect(validateSketchParams(helical({ turns: 625.03125, segmentsPerTurn: 32 }))).toMatch(/turns.*segmentsPerTurn.*20000/)
  })

  it.each([[1e9, 32], [1000, 1024], [1e308, 3]])('refuses %s turns at %s per turn, saying what to do', (turns, segmentsPerTurn) => {
    expect(validateSketchParams(helical({ turns, segmentsPerTurn }))).toMatch(/reduce/)
  })

  it('keeps zero and negative turns refused', () => {
    expect(validateSketchParams(helical({ turns: 0 }))).toBe('extrusion.turns must be greater than 0')
    expect(validateSketchParams(helical({ turns: -3 }))).toBe('extrusion.turns must be greater than 0')
  })
})

describe('twistNotes (TODO/ui-230): what the Slices card says for a Twist that could not be followed', () => {
  const at = (id, rotateDeg) => ({ id, zMm: 0, profiles: [], ...(rotateDeg ? { rotateDeg } : {}) })

  it('is keyed by the upper slice, names the lower one by its row, and offers the Twist halfway', () => {
    const slices = [at('s1', 30), at('s3'), at('s2', 180)]
    expect(twistNotes(slices, [{ lowerId: 's1', upperId: 's2' }])).toEqual({ s2: { fromRow: 1, halfwayDeg: 105 } })
    expect(twistNotes([at('a'), at('b', -150.6)], [{ lowerId: 'a', upperId: 'b' }])).toEqual({ b: { fromRow: 1, halfwayDeg: -75.3 } })
  })

  it('says nothing about a pair with no turn between them, or with no report', () => {
    expect(twistNotes([at('a', 40), at('b', 400)], [{ lowerId: 'a', upperId: 'b' }])).toEqual({})
    expect(twistNotes([at('a'), at('b', 150)], undefined)).toEqual({})
  })
})
