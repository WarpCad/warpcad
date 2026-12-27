// SPDX-License-Identifier: AGPL-3.0-or-later
// Twisted extrudes have no handedness (TODO/core-179): turning left and right give mirror images,
// at the volume the section implies. Built through the ops, as a project builds them.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { evaluate, evaluateOp } from './index.js'
import { isGroup } from './group.js'
import { policyFor } from './tessellation.js'
import { spur } from './recipes/gear.spur.js'

const { extrusions, geometries, maths, measurements } = modeling
const DEG = Math.PI / 180

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Geom2 */
/** @typedef {[number, number]} Vec2 */
/** @typedef {{ solid: Vec2[], hole?: Vec2[] }} Outline */

/** @param {number} width @param {number} height @param {number} [x] @param {number} [y] @returns {Vec2[]} */
const block = (width, height, x = 0, y = 0) => [
  [x - width / 2, y - height / 2],
  [x + width / 2, y - height / 2],
  [x + width / 2, y + height / 2],
  [x - width / 2, y + height / 2],
]

/** @type {Record<string, Outline>} */
const OUTLINES = {
  'a square': { solid: block(20, 20) },
  'a lopsided outline': { solid: [[-10, -10], [14, -8], [6, 0], [4, 12], [-9, 7]] },
  'a square with a square hole': { solid: block(20, 20), hole: block(8, 6, 2, 1) },
  'a block off the axis': { solid: block(12, 8, 60, 25) },
}

/** @param {readonly (readonly number[])[]} points */
function areaMm2(points) {
  return points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length]
    return sum + (x * ny - nx * y) / 2
  }, 0)
}

/**
 * A sketch with straight sides, extruded Linear.
 *
 * @param {Outline} outline
 * @param {{ heightMm?: number, twistDeg: number, twistSteps?: number }} extrusion
 * @returns {Geom3}
 */
function twisted({ solid, hole }, { heightMm = 20, twistDeg, twistSteps = 1 }) {
  const shape = (/** @type {string} */ id, /** @type {string} */ role, /** @type {Vec2[]} */ pointsMm) => ({
    id,
    kind: 'polyline',
    role,
    pointsMm,
    closed: true,
  })
  const profiles = [shape('outer', 'solid', solid), ...(hole ? [shape('inner', 'hole', hole)] : [])]
  return /** @type {Geom3} */ (
    evaluateOp(
      'primitive.sketch',
      { center: [0, 0, 0], slices: [{ id: 's', zMm: 0, profiles }], extrusion: { method: 'linear', heightMm, twistDeg, twistSteps } },
      { policy: policyFor('normal') }
    )
  )
}

/** @param {Geom3} solid @returns {number[][][]} */
const facesOf = (solid) => geometries.geom3.toPolygons(solid).map(({ vertices }) => vertices.map((vertex) => Array.from(vertex)))

/**
 * Directed edges not matched once by their reverse, after `round` is applied to each coordinate.
 *
 * @param {Geom3} solid
 * @param {(mm: number) => number} round
 */
function unmatchedEdges(solid, round) {
  /** @type {Map<string, number>} */
  const seen = new Map()
  for (const face of facesOf(solid)) {
    const keys = face.map((vertex) => vertex.map((mm) => round(mm) + 0).join())
    keys.forEach((from, i) => {
      const edge = `${from}|${keys[(i + 1) % keys.length]}`
      seen.set(edge, (seen.get(edge) ?? 0) + 1)
    })
  }
  return [...seen].filter(([edge, count]) => count !== 1 || seen.get(edge.split('|').reverse().join('|')) !== 1).length
}

/** @param {number[][]} face @returns {number[]} The normal, as long as twice the face's area. */
const normalOf = ([a, b, c]) => {
  const [u, v] = [b, c].map((p) => p.map((mm, axis) => mm - a[axis]))
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
}

/**
 * How squarely the worst wall face looks out of the outline side it stands on, as a cosine: 0 or
 * less is a face folded over. A face too small to have a direction fails.
 *
 * @param {Geom3} solid
 * @param {Outline} outline
 * @param {number} twistRadPerMm
 */
function worstOutwardLook(solid, { solid: outer, hole }, twistRadPerMm) {
  const sides = [outer, ...(hole ? [[...hole].reverse()] : [])].flatMap((loop) => loop.map((from, i) => [from, loop[(i + 1) % loop.length]]))
  let worst = 1
  for (const face of wallsOf(facesOf(solid))) {
    const normal = normalOf(face)
    expect(Math.hypot(...normal)).toBeGreaterThan(1e-6)
    const [x, y, z] = [0, 1, 2].map((axis) => (face[0][axis] + face[1][axis] + face[2][axis]) / 3)
    const turn = (/** @type {number[]} */ [px, py], /** @type {number} */ rad) => [
      px * Math.cos(rad) - py * Math.sin(rad),
      px * Math.sin(rad) + py * Math.cos(rad),
    ]
    const [ux, uy] = turn([x, y], -twistRadPerMm * z)
    let nearestMm = Number.POSITIVE_INFINITY
    let outward = [0, 0]
    for (const [[ax, ay], [bx, by]] of sides) {
      const [dx, dy] = [bx - ax, by - ay]
      const t = Math.min(1, Math.max(0, ((ux - ax) * dx + (uy - ay) * dy) / (dx * dx + dy * dy)))
      const distanceMm = Math.hypot(ax + t * dx - ux, ay + t * dy - uy)
      if (distanceMm < nearestMm) [nearestMm, outward] = [distanceMm, [dy, -dx]]
    }
    const [ox, oy] = turn(outward, twistRadPerMm * z)
    worst = Math.min(worst, (normal[0] * ox + normal[1] * oy) / Math.hypot(normal[0], normal[1]) / Math.hypot(ox, oy))
  }
  return worst
}

/** Faces as an unordered set: corners rounded, each face started at its least corner. @param {number[][][]} faces */
const faceSet = (faces) =>
  faces
    .map((face) => {
      const keys = face.map((vertex) => vertex.map((mm) => (Math.round(mm * 1e7) / 1e7 + 0).toFixed(7)).join())
      const first = keys.indexOf([...keys].sort()[0])
      return [...keys.slice(first), ...keys.slice(0, first)].join(' ')
    })
    .sort()

/** Side walls only: how a cap is cut into triangles is earcut's business. @param {number[][][]} faces */
const wallsOf = (faces) => faces.filter((face) => face.some((vertex) => Math.abs(vertex[2] - face[0][2]) > 1e-9))

/** Mirrored in the YZ plane, still facing outward. @param {number[][][]} faces */
const mirrored = (faces) => faces.map((face) => face.map(([x, y, z]) => [-x, y, z]).reverse())

/**
 * @param {Record<string, unknown>} params
 * @param {string} [part]
 * @param {string} [op]
 * @returns {Geom3}
 */
function partOf(params, part = 'gear', op = 'gear.spur') {
  const value = evaluateOp(op, params, { policy: policyFor('normal') })
  if (!isGroup(value) || !value.parts[part]) throw new Error(`no ${part}`)
  return value.parts[part]
}

const cases = Object.keys(OUTLINES).flatMap((name) =>
  /** @type {[number, number][]} */ ([[30, 1], [90, 1], [360, 1], [30, 15], [45, 40]]).map(
    ([twistDeg, twistSteps]) => /** @type {[string, number, number]} */ ([name, twistDeg, twistSteps])
  )
)

describe('a twisted sketch is the same size either way (TODO/core-179)', () => {
  it('a 20 mm square, 20 mm tall, twisted 30 degrees was 7 898 mm³ one way and 8 098 the other', () => {
    for (const twistDeg of [30, -30]) expect(Math.abs(measurements.measureVolume(twisted(OUTLINES['a square'], { twistDeg })) - 8000)).toBeLessThan(2)
  })

  it.each(cases)('%s, ±%d°, Twist steps %d: equal, and area × height within 1 part in 2 000', (name, twistDeg, twistSteps) => {
    const outline = OUTLINES[name]
    const exactMm3 = (areaMm2(outline.solid) - (outline.hole ? areaMm2(outline.hole) : 0)) * 20
    const [ccw, cw] = [twistDeg, -twistDeg].map((deg) => measurements.measureVolume(twisted(outline, { twistDeg: deg, twistSteps })))
    expect(Math.abs(ccw - cw) / exactMm3).toBeLessThan(1e-10)
    expect(Math.abs(ccw - exactMm3) / exactMm3).toBeLessThan(5e-4)
  })

  it('has the smooth walls’ volume exactly: the prism’s × (2 + cos step) / 3', () => {
    for (const outline of Object.values(OUTLINES)) {
      // Measured, not area × height: JSCAD's 2D cut snaps the hole's corners, 1 part in 70 000.
      const prismMm3 = measurements.measureVolume(twisted(outline, { twistDeg: 0 }))
      for (const twistSteps of [20, 45]) {
        const smoothMm3 = (prismMm3 * (2 + Math.cos((90 * DEG) / twistSteps))) / 3
        const volumeMm3 = measurements.measureVolume(twisted(outline, { twistDeg: 90, twistSteps }))
        expect(Math.abs(volumeMm3 - smoothMm3) / smoothMm3).toBeLessThan(1e-10)
      }
    }
  })

  it('turning a mirrored outline the other way gives the mirror image, wall for wall', () => {
    const outline = OUTLINES['a lopsided outline']
    const mirror = { solid: outline.solid.map(([x, y]) => /** @type {Vec2} */ ([-x, y])).reverse() }
    for (const twistSteps of [1, 15]) {
      const left = facesOf(twisted(outline, { twistDeg: 30, twistSteps }))
      const right = facesOf(twisted(mirror, { twistDeg: -30, twistSteps }))
      expect(faceSet(wallsOf(right))).toEqual(faceSet(wallsOf(mirrored(left))))
    }
  })

  it.each(cases)('%s, ±%d°, Twist steps %d: closed, also once rounded for export, and never folded', (name, twistDeg, twistSteps) => {
    const outline = OUTLINES[name]
    for (const deg of [twistDeg, -twistDeg]) {
      const solid = twisted(outline, { twistDeg: deg, twistSteps })
      expect(unmatchedEdges(solid, (mm) => mm)).toBe(0)
      expect(unmatchedEdges(solid, Math.fround)).toBe(0)
      const gridMm = measurements.measureEpsilon(solid)
      expect(unmatchedEdges(solid, (mm) => Math.round(mm / gridMm) * gridMm)).toBe(0)
      expect(worstOutwardLook(solid, outline, (deg * DEG) / 20)).toBeGreaterThan(0.9)
    }
  })

  it('no twist is the plain prism', () => {
    expect(facesOf(twisted(OUTLINES['a square'], { twistDeg: 0 }))).toHaveLength(12)
    expect(measurements.measureVolume(twisted(OUTLINES['a square'], { twistDeg: 0 }))).toBeCloseTo(8000, 9)
  })
})

/** The gear's flat section and the turn its recipe gives it. @param {Record<string, unknown>} params */
function sectionOf(params) {
  const records = spur(params)
  const extrude = records.find((record) => record.op === 'profile.extrudeLinear')
  const byId = evaluate(records, { policy: policyFor('normal') }).byId
  return {
    profile: /** @type {Geom2} */ (/** @type {unknown} */ (byId.get(String(extrude?.target)))),
    twistRad: Number(extrude?.params?.twistDeg) * DEG,
    blank: /** @type {Geom3} */ (byId.get(String(extrude?.id))),
  }
}

const GEAR = Object.freeze({ teeth: 20, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 30, boreMm: 10 })

describe('gears are the same either hand (TODO/core-179)', () => {
  const kinds = /** @type {[string, Record<string, unknown>, string, string][]} */ ([
    ['a helical gear', GEAR, 'gear', 'gear.spur'],
    ['a steep helical gear', { teeth: 12, moduleMm: 3, thicknessMm: 20, helixAngleDeg: 45 }, 'gear', 'gear.spur'],
    ['a herringbone gear', { ...GEAR, thicknessMm: 20, herringbone: true }, 'gear', 'gear.spur'],
    ['a grooved herringbone gear', { ...GEAR, thicknessMm: 20, herringbone: true, grooveMm: 4 }, 'gear', 'gear.spur'],
    ['a ring gear', { teeth: 40, moduleMm: 1, thicknessMm: 10, helixAngleDeg: 20 }, 'gear', 'gear.ring'],
  ])

  it.each(kinds)('%s has one volume in either hand, and is closed', (_name, params, part, op) => {
    const [right, left] = ['right', 'left'].map((handedness) => partOf({ ...params, handedness }, part, op))
    const volumeMm3 = measurements.measureVolume(right)
    expect(Math.abs(volumeMm3 - measurements.measureVolume(left)) / volumeMm3).toBeLessThan(1e-9)
    for (const solid of [right, left]) {
      expect(unmatchedEdges(solid, (mm) => mm)).toBe(0)
      expect(unmatchedEdges(solid, Math.fround)).toBe(0)
    }
  })

  it('a helical gear loses under 0.1 % to its facets, where a right hand lost 0.45', () => {
    const { profile, blank } = sectionOf(GEAR)
    const exactMm3 = measurements.measureArea(profile) * GEAR.thicknessMm
    expect(Math.abs(measurements.measureVolume(blank) - exactMm3) / exactMm3).toBeLessThan(1e-3)
  })

  it('a left-hand gear with no bore keeps every face it had, and a right hand has no more of them', () => {
    const { boreMm: _boreMm, ...solidGear } = GEAR
    const { profile, twistRad, blank } = sectionOf({ ...solidGear, handedness: 'left' })
    const before = extrusions.extrudeLinear({ height: GEAR.thicknessMm, twistAngle: twistRad, twistSteps: 2 }, profile)
    expect(facesOf(blank)).toEqual(facesOf(before))
    expect(facesOf(sectionOf(solidGear).blank)).toHaveLength(facesOf(before).length)
  })

  it('a bore is as open in either hand, and no tighter than its own flats by more than the resolution', () => {
    // A left hand's walls used to cut across it.
    const flatMm = 5 * Math.cos(Math.PI / geometries.geom2.toSides(sectionOf(GEAR).profile).filter(([[x, y]]) => Math.hypot(x, y) < 5.001).length)
    const clearMm = ['right', 'left'].map((handedness) => {
      const inner = wallsOf(facesOf(sectionOf({ ...GEAR, handedness }).blank)).filter((face) => face.every(([x, y]) => Math.hypot(x, y) < 5.001))
      expect(inner.length).toBeGreaterThan(0)
      const middles = inner.flatMap((face) => face.map((from, i) => face[(i + 1) % 3].map((mm, axis) => (mm + from[axis]) / 2)))
      return Math.min(...middles.map(([x, y]) => Math.hypot(x, y)))
    })
    expect(clearMm[0]).toBeCloseTo(clearMm[1], 9)
    expect(clearMm[0]).toBeGreaterThan(flatMm - 0.05)
  })

  it('the two halves of a herringbone mirror each other', () => {
    const { blank } = sectionOf({ ...GEAR, thicknessMm: 20, herringbone: true })
    const walls = wallsOf(facesOf(blank))
    const half = (/** @type {boolean} */ upper) => walls.filter((face) => face.every(([, , z]) => (upper ? z >= 10 - 1e-9 : z <= 10 + 1e-9)))
    const flipped = half(true).map((face) => face.map(([x, y, z]) => [x, y, 20 - z]).reverse())
    expect(faceSet(flipped)).toEqual(faceSet(half(false)))
  })

  it('a herringbone with no helix angle is still, face for face, the one made before', () => {
    const { profile, blank } = sectionOf({ ...GEAR, helixAngleDeg: 0, herringbone: true })
    const base = extrusions.slice.fromSides(geometries.geom2.toSides(profile))
    const before = extrusions.extrudeFromSlices(
      {
        numberOfSlices: 3,
        callback: (_progress, index, slice) =>
          extrusions.slice.transform(maths.mat4.fromTranslation(maths.mat4.create(), [0, 0, 5 * index]), /** @type {any} */ (slice)),
      },
      base
    )
    expect(facesOf(blank)).toEqual(facesOf(before))
  })
})
