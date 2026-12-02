// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The flat-face sliver pass (`TODO/FIND-io-032`) on small, hand-built cases. The dense-scan
 * reproductions, measured against CuraEngine's own load check, are in `watertightDense.spec.js`.
 */
import { describe, expect, it } from 'vitest'

import { SLIVER_RADIUS, cleanFlatFaces, triangulateFace } from './flatFaces.js'

/** @typedef {[number, number, number]} Vec3 */

/** @param {Vec3[]} points @param {number[][]} triangles @returns {number} Total area seen from +z. */
function areaFromAbove(points, triangles) {
  let total = 0
  for (const [a, b, c] of triangles) {
    total += ((points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) - (points[b][1] - points[a][1]) * (points[c][0] - points[a][0])) / 2
  }
  return total
}

describe('triangulateFace', () => {
  const up = /** @type {Vec3} */ ([0, 0, 1])

  it('keeps a corner that sits on a straight side, since a neighbour still uses it', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 5, 0],
      [10, 10, 0],
      [0, 10, 0],
    ]
    const triangles = /** @type {number[][]} */ (triangulateFace([[0, 1, 2, 3, 4]], points, up))
    expect(triangles).toHaveLength(3)
    expect(new Set(triangles.flat())).toEqual(new Set([0, 1, 2, 3, 4]))
    for (const triangle of triangles) expect(areaFromAbove(points, [triangle])).toBeGreaterThan(0)
    expect(areaFromAbove(points, triangles)).toBeCloseTo(100, 12)
  })

  it('bridges a hole into the outer loop', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
      [4, 4, 0],
      [4, 6, 0],
      [6, 6, 0],
      [6, 4, 0],
    ]
    // The hole is walked clockwise seen from +z.
    const triangles = /** @type {number[][]} */ (triangulateFace([[0, 1, 2, 3], [4, 5, 6, 7]], points, up))
    expect(triangles).toHaveLength(8)
    for (const triangle of triangles) expect(areaFromAbove(points, [triangle])).toBeGreaterThan(0)
    expect(areaFromAbove(points, triangles)).toBeCloseTo(96, 12)
  })

  it('never joins two corners a polygon outside the face already joins', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
    ]
    const count = points.length
    // Forbid the diagonal 0–2 and the triangulation must use 1–3.
    const triangles = /** @type {number[][]} */ (triangulateFace([[0, 1, 2, 3]], points, up, new Set([0 * count + 2])))
    expect(triangles).toHaveLength(2)
    for (const triangle of triangles) expect(triangle.includes(0) && triangle.includes(2)).toBe(false)
  })

  it('triangulates a face pinched at a corner as two outer loops', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [5, 5, 0],
      [0, 10, 0],
      [10, 0, 0],
      [10, 10, 0],
    ]
    const triangles = /** @type {number[][]} */ (
      triangulateFace(
        [
          [0, 1, 2],
          [1, 3, 4],
        ],
        points,
        up
      )
    )
    expect(triangles).toHaveLength(2)
    expect(areaFromAbove(points, triangles)).toBeCloseTo(50, 12)
  })

  // TODO/FIND-core-094: the pinch splits a hole at a neck into two holes through one corner. The
  // small one's rightmost corner is nearest that shared corner, and the old cut from one to the
  // other ran along the small hole's own side: the ring crossed itself and no ear was left.
  it('joins a hole that shares a corner with a hole joined before it at that corner', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [20, 0, 0],
      [20, 20, 0],
      [0, 20, 0],
      // The big hole, clockwise from +z: x 4 to 14, y 4 to 12.
      [4, 4, 0],
      [4, 12, 0],
      [14, 12, 0],
      [14, 4, 0],
      // The small hole, clockwise, through the big hole's corner (4, 12); rightmost at (6, 13).
      [4.5, 14, 0],
      [6, 13, 0],
    ]
    const loops = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [5, 8, 9],
    ]
    const triangles = /** @type {number[][]} */ (triangulateFace(loops, points, up))
    expect(triangles).not.toBeNull()
    for (const triangle of triangles) expect(areaFromAbove(points, [triangle])).toBeGreaterThan(0)
    expect(areaFromAbove(points, triangles)).toBeCloseTo(400 - 80 - 1.75, 12)
    // Every side of every loop is a side of exactly one triangle, walked the loop's way.
    const sides = new Set(triangles.flatMap(([a, b, c]) => [`${a}>${b}`, `${b}>${c}`, `${c}>${a}`]))
    for (const loop of loops) for (let at = 0; at < loop.length; at += 1) expect(sides.has(`${loop[at]}>${loop[(at + 1) % loop.length]}`)).toBe(true)
  })

  it('joins a hole that touches the outer loop at one of its corners there', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
      // A triangle hole, clockwise from +z, with a corner on the outer loop's corner (10, 10).
      [7, 6, 0],
      [6, 7, 0],
    ]
    const triangles = /** @type {number[][]} */ (triangulateFace([[0, 1, 2, 3], [2, 4, 5]], points, up))
    expect(triangles).not.toBeNull()
    for (const triangle of triangles) expect(areaFromAbove(points, [triangle])).toBeGreaterThan(0)
    expect(areaFromAbove(points, triangles)).toBeCloseTo(100 - 3.5, 12)
  })

  it('works on a face seen from below: winding follows the normal', () => {
    /** @type {Vec3[]} */
    const points = [
      [0, 0, 0],
      [0, 10, 0],
      [10, 10, 0],
      [10, 0, 0],
    ]
    const triangles = /** @type {number[][]} */ (triangulateFace([[0, 1, 2, 3]], points, [0, 0, -1]))
    expect(triangles).toHaveLength(2)
    expect(areaFromAbove(points, triangles)).toBeCloseTo(-100, 12)
  })
})

/**
 * A closed tent: a 10 mm square base at z = 0, facing up, over an apex 5 mm below it. The base is
 * cut into strips as `@jscad/modeling`'s sweep would cut it, at y = 5 and y = `5 + gap`, and the
 * two sides along x = 0 and x = 10 carry those strip corners, as `watertight.js` leaves them after
 * repairing the T-junctions.
 *
 * @param {number} gap
 * @returns {{ polygons: { vertices: Vec3[] }[], ids: number[][], cornerCount: number }}
 */
function tent(gap) {
  const y1 = 5 + gap
  /** @type {Vec3} */
  const apex = [5, 5, -5]
  /** @type {Vec3[][]} */
  const faces = [
    [
      [0, 0, 0],
      [10, 0, 0],
      [10, 5, 0],
      [0, 5, 0],
    ],
    [
      [0, 5, 0],
      [10, 5, 0],
      [10, y1, 0],
      [0, y1, 0],
    ],
    [
      [0, y1, 0],
      [10, y1, 0],
      [10, 10, 0],
      [0, 10, 0],
    ],
    [[10, 0, 0], [0, 0, 0], apex],
    [[10, 10, 0], [10, y1, 0], [10, 5, 0], [10, 0, 0], apex],
    [[0, 10, 0], [10, 10, 0], apex],
    [[0, 0, 0], [0, 5, 0], [0, y1, 0], [0, 10, 0], apex],
  ]
  /** @type {Map<string, number>} */
  const idOf = new Map()
  const ids = faces.map((vertices) =>
    vertices.map((vertex) => {
      const key = vertex.join(',')
      if (!idOf.has(key)) idOf.set(key, idOf.size)
      return /** @type {number} */ (idOf.get(key))
    })
  )
  return { polygons: faces.map((vertices) => ({ vertices })), ids, cornerCount: idOf.size }
}

/** @param {{ vertices: Vec3[] }[]} polygons @returns {number} */
function volumeOf(polygons) {
  let volume = 0
  for (const { vertices } of polygons) {
    for (let at = 1; at + 1 < vertices.length; at += 1) {
      const [a, b, c] = [vertices[0], vertices[at], vertices[at + 1]]
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
    }
  }
  return volume
}

/** @param {number[][]} ids @returns {number} Directed sides not walked back exactly once. */
function unmatchedSides(ids) {
  /** @type {Map<string, number>} */
  const sides = new Map()
  for (const polygon of ids) {
    for (let at = 0; at < polygon.length; at += 1) {
      const key = `${polygon[at]}>${polygon[(at + 1) % polygon.length]}`
      sides.set(key, (sides.get(key) ?? 0) + 1)
    }
  }
  let unmatched = 0
  for (const [key, walks] of sides) {
    const [from, to] = key.split('>')
    if (walks !== 1 || sides.get(`${to}>${from}`) !== 1) unmatched += 1
  }
  return unmatched
}

describe('cleanFlatFaces', () => {
  it('re-triangulates a face the sweep cut a 10 µm strip into, and takes the strip corners out of its neighbours', () => {
    const { polygons, ids, cornerCount } = tent(0.01)
    expect(unmatchedSides(ids)).toBe(0)
    const volume = volumeOf(polygons)
    const changed = cleanFlatFaces(polygons, ids, cornerCount, new Uint8Array(cornerCount), 1e-4)
    expect(changed).toBeGreaterThan(0)

    // Closed, the same volume, and no corner left on the base at the strip's heights.
    expect(unmatchedSides(ids)).toBe(0)
    expect(volumeOf(polygons)).toBeCloseTo(volume, 12)
    for (const { vertices } of polygons) {
      for (const vertex of vertices) expect(vertex[2] === 0 && (vertex[1] === 5 || vertex[1] === 5.01)).toBe(false)
    }
    // The base is now two triangles over the square, none of them a sliver.
    const base = polygons.filter(({ vertices }) => vertices.every((vertex) => vertex[2] === 0))
    expect(base).toHaveLength(2)
    for (const { vertices } of base) {
      const [a, b, c] = vertices
      const doubled = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      const longest = Math.max(...[0, 1, 2].map((at) => Math.hypot(vertices[(at + 1) % 3][0] - vertices[at][0], vertices[(at + 1) % 3][1] - vertices[at][1])))
      expect(doubled / longest).toBeGreaterThan(SLIVER_RADIUS)
    }
    // The sides lost their strip corners: back to a triangle each.
    expect(polygons.filter(({ vertices }) => vertices.length === 3)).toHaveLength(polygons.length)
  })

  it('leaves a flat face with no sliver in it exactly as it was', () => {
    // A 1 mm strip is no sliver: nothing to do, and nothing is rebuilt.
    const { polygons, ids, cornerCount } = tent(1)
    const before = polygons.slice()
    expect(cleanFlatFaces(polygons, ids, cornerCount, new Uint8Array(cornerCount), 1e-4)).toBe(0)
    expect(polygons).toEqual(before)
    for (let at = 0; at < polygons.length; at += 1) expect(polygons[at]).toBe(before[at])
  })

})

/**
 * Which of the six bounding-box faces each corner id's vertices lie on, exactly: bit `2 × axis`
 * for the minimum, `2 × axis + 1` for the maximum. An independent copy of what `watertight.js`
 * hands {@link cleanFlatFaces}.
 *
 * @param {{ vertices: Vec3[] }[]} polygons @param {number[][]} ids @param {number} cornerCount
 * @returns {Uint8Array}
 */
function boxFaces(polygons, ids, cornerCount) {
  const [min, max] = boundsOf(polygons)
  const faces = new Uint8Array(cornerCount)
  polygons.forEach(({ vertices }, index) =>
    vertices.forEach((vertex, corner) => {
      for (let axis = 0; axis < 3; axis += 1) {
        if (vertex[axis] === min[axis]) faces[ids[index][corner]] |= 1 << (2 * axis)
        if (vertex[axis] === max[axis]) faces[ids[index][corner]] |= 1 << (2 * axis + 1)
      }
    })
  )
  return faces
}

/** @param {{ vertices: Vec3[] }[]} polygons @returns {[Vec3, Vec3]} */
function boundsOf(polygons) {
  /** @type {Vec3} */
  const min = [Infinity, Infinity, Infinity]
  /** @type {Vec3} */
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { vertices } of polygons) {
    for (const vertex of vertices) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], vertex[axis])
        max[axis] = Math.max(max[axis], vertex[axis])
      }
    }
  }
  return [min, max]
}

/**
 * A closed pyramid over a flat base at z = 0 facing up, the base given as the polygons the
 * sweep left (counter-clockwise from +z), and one triangle down to `apex` for every side of the
 * base's outline. Every outline corner is used by the base and two of those triangles, so none
 * is a straight-through corner: what happens to it is a collapse or nothing.
 *
 * @param {Vec3[][]} base
 * @param {Vec3} apex
 * @returns {{ polygons: { vertices: Vec3[] }[], ids: number[][], cornerCount: number }}
 */
function pyramid(base, apex) {
  /** @type {Map<string, number>} */
  const idOf = new Map()
  /** @type {Vec3[]} */
  const points = []
  /** @param {Vec3} vertex */
  const id = (vertex) => {
    const key = vertex.join(',')
    if (!idOf.has(key)) {
      idOf.set(key, points.length)
      points.push(vertex)
    }
    return /** @type {number} */ (idOf.get(key))
  }
  const baseIds = base.map((vertices) => vertices.map(id))
  /** @type {Set<string>} */
  const sides = new Set()
  for (const polygon of baseIds) {
    for (let at = 0; at < polygon.length; at += 1) {
      const from = polygon[at]
      const to = polygon[(at + 1) % polygon.length]
      if (sides.has(`${to}>${from}`)) sides.delete(`${to}>${from}`)
      else sides.add(`${from}>${to}`)
    }
  }
  const apexId = id(apex)
  const sideIds = [...sides].map((key) => {
    const [from, to] = key.split('>').map(Number)
    return [to, from, apexId]
  })
  const ids = [...baseIds, ...sideIds]
  return { polygons: ids.map((polygon) => ({ vertices: polygon.map((at) => points[at]) })), ids, cornerCount: points.length }
}

/** @param {{ vertices: Vec3[] }[]} polygons @returns {Set<string>} */
const cornersOf = (polygons) => new Set(polygons.flatMap(({ vertices }) => vertices.map((vertex) => vertex.join(','))))

/**
 * Run the pass with the mesh's own box faces, and check what must hold whatever it did: closed,
 * the same volume, and the bounding box bit for bit.
 *
 * @param {{ polygons: { vertices: Vec3[] }[], ids: number[][], cornerCount: number }} mesh
 * @returns {number} What {@link cleanFlatFaces} returned.
 */
function cleanKeepingTheBox({ polygons, ids, cornerCount }) {
  expect(unmatchedSides(ids)).toBe(0)
  const volume = volumeOf(polygons)
  const box = boundsOf(polygons)
  const changed = cleanFlatFaces(polygons, ids, cornerCount, boxFaces(polygons, ids, cornerCount), 1e-4)
  expect(unmatchedSides(ids)).toBe(0)
  expect(volumeOf(polygons)).toBeCloseTo(volume, 6)
  expect(boundsOf(polygons)).toEqual(box)
  return changed
}

// TODO/FIND-core-090. Every corner of a gear's cap is on the bounding box (the cap is z = min or
// max), so a pass that pinned every corner on the box never cleaned a cap. The rule is the corner
// fuse's (FIND-core-089): a corner goes only where each box face it lies on is still held, exactly.
describe('cleanFlatFaces on the bounding box (core-090)', () => {
  it('takes a sweep corner on a box edge out when the corners either side of it hold its box faces', () => {
    // (0, 5, 0) lies on x = 0 and z = 0; so do (0, 0, 0) and (0, 10, 0) either side of it.
    const mesh = tent(0.01)
    expect(cleanKeepingTheBox(mesh)).toBeGreaterThan(0)
    const corners = cornersOf(mesh.polygons)
    for (const corner of ['0,5,0', '0,5.01,0', '10,5,0', '10,5.01,0']) expect(corners.has(corner), corner).toBe(false)
    expect(mesh.polygons.filter(({ vertices }) => vertices.every((vertex) => vertex[2] === 0))).toHaveLength(2)
  })

  it('keeps a straight-through corner that is the only one on a box face', () => {
    // The strip corner bulges 1e-7 mm past x = 0 (inside the 1e-6 straightness test): it alone
    // holds the box's x minimum, so taking it out would shrink the box.
    const mesh = tent(0.01)
    for (const { vertices } of mesh.polygons) {
      for (let at = 0; at < vertices.length; at += 1) if (vertices[at].join(',') === '0,5,0') vertices[at] = [-1e-7, 5, 0]
    }
    cleanKeepingTheBox(mesh)
    const corners = cornersOf(mesh.polygons)
    expect(corners.has('-1e-7,5,0')).toBe(true)
    // Its neighbour on the same side holds only z = 0, which the base's other corners also hold.
    expect(corners.has('0,5.01,0')).toBe(false)
  })

  it('collapses a short outline side on a box edge onto the box corner, never the corner onto it', () => {
    // E = (0, 0.01, 0) is on x = 0 and z = 0; A = (0, 0, 0) is on those and y = 0 too. E may
    // become A; A may not become E (it would leave y = 0).
    const mesh = pyramid(
      [
        [[0, 0, 0], [10, 0, 0], [0, 0.01, 0]],
        [[0, 0.01, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]],
      ],
      [5, 5, -5]
    )
    expect(cleanKeepingTheBox(mesh)).toBeGreaterThan(0)
    const corners = cornersOf(mesh.polygons)
    expect(corners.has('0,0.01,0')).toBe(false)
    expect(corners.has('0,0,0')).toBe(true)
    expect(mesh.polygons.filter(({ vertices }) => vertices.every((vertex) => vertex[2] === 0))).toHaveLength(2)
  })

  it('collapses nothing when one end of the short side alone holds a box face and the other a face it lacks', () => {
    // E = (-1e-7, 0.01, 0) alone holds x minimum; A = (0, 0, 0) holds y minimum, which E lacks.
    const mesh = pyramid(
      [
        [[0, 0, 0], [10, 0, 0], [-1e-7, 0.01, 0]],
        [[-1e-7, 0.01, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]],
      ],
      [5, 5, -5]
    )
    cleanKeepingTheBox(mesh)
    const corners = cornersOf(mesh.polygons)
    expect(corners.has('-1e-7,0.01,0')).toBe(true)
    expect(corners.has('0,0,0')).toBe(true)
  })

  it('keeps the box when a corner shared by two polygons holds a box face in only one of them', () => {
    // Two vertices of one corner id: the base's first strip has it at x = -1e-7, alone on the box's
    // x minimum, every other polygon 1e-15 inside that, and one of those is walked first. The base
    // is rebuilt, so its new triangles must be given the vertex on the box (measured on a cut
    // gear's cap, FIND-core-090: 1.8e-15 mm, on x minimum and y maximum).
    const mesh = tent(0.01)
    mesh.polygons[0].vertices[0] = [-1e-7, 0, 0]
    for (const { vertices } of mesh.polygons.slice(1)) {
      for (let at = 0; at < vertices.length; at += 1) if (vertices[at].join(',') === '0,0,0') vertices[at] = [-1e-7 + 1e-15, 0, 0]
    }
    mesh.polygons.push(/** @type {{ vertices: Vec3[] }} */ (mesh.polygons.shift()))
    mesh.ids.push(/** @type {number[]} */ (mesh.ids.shift()))
    cleanKeepingTheBox(mesh)
  })
})
