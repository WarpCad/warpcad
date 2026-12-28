// SPDX-License-Identifier: AGPL-3.0-or-later
// A lofted wing cut across its span leaves two closed pieces (TODO/core-177). Two faults in how
// `@jscad/modeling` merges the fragments of a flat face, both fixed in `retessellate.js`: a whole strip of
// the cut face cancelled out (z = 315: 59 mm² of 1147), or a corner of it did (z = 55, 505, 555 and 625).
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { naca4 } from '../../sketch/curves.js'
import { parseThreeMf } from '../../io/meshFormats/threeMf.js'
import { exportBodies, exportThreeMf } from '../export.js'
import { evaluateOp } from './index.js'
import { bisect, volumeOf } from './group.js'
import { splitWithJoint } from './split.js'
import { policyFor } from './tessellation.js'
import { makeWatertight, openEdgesOf } from './watertight.js'

const { geometries, measurements } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * A NACA wing panel standing on its root, `sliceCount` sections over `spanMm`: by default chord 150 to 87 mm,
 * with 3 degrees of washout. Built as the app builds a Loft.
 *
 * @param {number} sliceCount
 * @param {number} spanMm
 * @param {{ code: string, rootMm: number, taperMm: number, washoutDeg: number, points: number }} [section]
 * @returns {Geom3}
 */
function wing(sliceCount, spanMm, { code, rootMm, taperMm, washoutDeg, points } = { code: '2412', rootMm: 150, taperMm: 63, washoutDeg: 3, points: 80 }) {
  const slices = Array.from({ length: sliceCount }, (_, index) => {
    const share = index / (sliceCount - 1)
    const turn = (-washoutDeg * share * Math.PI) / 180
    const pointsMm = naca4(code, rootMm - taperMm * share, { points }).map(([x, y]) => [
      x * Math.cos(turn) - y * Math.sin(turn),
      x * Math.sin(turn) + y * Math.cos(turn),
    ])
    return { id: `s${index}`, zMm: spanMm * share, profiles: [{ id: `p${index}`, kind: 'polyline', role: 'solid', closed: true, pointsMm }] }
  })
  return /** @type {Geom3} */ (
    evaluateOp('primitive.sketch', { center: [0, 0, 0], slices, extrusion: { method: 'loft', resolution: 0 } }, { policy: policyFor('normal') })
  )
}

/**
 * Directed sides not walked exactly once each way, and triangles with no area.
 *
 * @param {number[][][]} triangles Corners are one corner only when their numbers are equal.
 */
function strictCount(triangles) {
  /** @type {Map<string, number>} */
  const walks = new Map()
  let collapsed = 0
  for (const triangle of triangles) {
    const keys = triangle.map((vertex) => vertex.map((value) => value + 0).join())
    if (new Set(keys).size < 3) collapsed += 1
    else keys.forEach((key, at) => walks.set(`${key}>${keys[(at + 1) % 3]}`, (walks.get(`${key}>${keys[(at + 1) % 3]}`) ?? 0) + 1))
  }
  let open = 0
  for (const [side, count] of walks) {
    const [from, to] = side.split('>')
    if (count !== 1 || walks.get(`${to}>${from}`) !== 1) open += 1
  }
  return { open, collapsed }
}

/** The triangles of a binary STL, as a slicer reads them. @param {Geom3} solid */
function stlTriangles(solid) {
  const { bytes } = exportBodies([{ id: 'piece', name: 'Piece', geometry: solid }], 'stl')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Array.from({ length: view.getUint32(80, true) }, (_, index) =>
    [0, 1, 2].map((corner) => [0, 1, 2].map((axis) => view.getFloat32(84 + 50 * index + 12 + 12 * corner + 4 * axis, true)))
  )
}

/** The triangles of a 3MF, by its own corner numbers. @param {Geom3} solid */
async function threeMfTriangles(solid) {
  const { bytes } = await exportThreeMf([{ id: 'piece', name: 'Piece', geometry: solid }])
  const read = await parseThreeMf(bytes)
  if (!read.ok) throw new Error(read.reason)
  const { indices } = read.parts[0]
  return Array.from({ length: indices.length / 3 }, (_, at) => [0, 1, 2].map((corner) => [indices[3 * at + corner]]))
}

/** Area of the faces in the plane `z`, positive facing up. @param {Geom3} solid @param {number} z */
function capAreaMm2(solid, z) {
  let area = 0
  for (const { vertices } of geometries.geom3.toPolygons(solid)) {
    if (vertices.some((vertex) => Math.abs(vertex[2] - z) > 1e-6)) continue
    const own = vertices.reduce((sum, [x, y], at) => {
      const next = vertices[(at + 1) % vertices.length]
      return sum + (x * next[1] - next[0] * y) / 2
    }, 0)
    area += own
  }
  return area
}

/** Closed in the kernel's own count and in both files. @param {Geom3} solid */
async function expectClosed(solid) {
  expect(openEdgesOf(makeWatertight(solid)).openEdges).toBe(0)
  expect(strictCount(stlTriangles(solid))).toEqual({ open: 0, collapsed: 0 })
  expect(strictCount(await threeMfTriangles(solid))).toEqual({ open: 0, collapsed: 0 })
}

const wing64 = wing(64, 630)
const wingMm3 = volumeOf(wing64)

// Up to 2 s a case alone, and past the default 5 s in a full run beside other lanes.
describe('a 64-slice wing cut across its span (TODO/core-177)', { timeout: 30_000 }, () => {
  it('Split at half span leaves two closed pieces that add up to the wing', async () => {
    const { A, B } = splitWithJoint(wing64, { axis: 'z', offsetMm: 315, joint: 'none' }).parts
    await expectClosed(A)
    await expectClosed(B)
    // B read 6,202 mm³ too much: the missing strip's area times a third of its height.
    expect(volumeOf(A) + volumeOf(B)).toBeCloseTo(wingMm3, 2)
    // Both cut faces whole, flat and facing out of their piece.
    expect(capAreaMm2(A, 315)).toBeCloseTo(1147.2429, 3)
    expect(capAreaMm2(B, 315)).toBeCloseTo(-1147.2429, 3)
    expect(measurements.measureBoundingBox(A)[1][2]).toBeCloseTo(315, 9)
    expect(measurements.measureBoundingBox(B)[0][2]).toBeCloseTo(315, 9)
  })

  // At 71 and 555 mm one piece's STL also had a side four triangles shared (TODO/core-189): a needle folded
  // back on the face beside it, which the serializer then gave one corner twice.
  it.each([55, 71, 105, 455, 505, 555, 625])('and at %d mm', async (offsetMm) => {
    const { negative, positive } = bisect(wing64, 'z', offsetMm).parts
    await expectClosed(negative)
    await expectClosed(positive)
    expect(volumeOf(negative) + volumeOf(positive)).toBeCloseTo(wingMm3, 2)
    // At 555 mm the cut itself, before any repair, leaves the two faces 1.2e-5 mm² apart.
    expect(capAreaMm2(negative, offsetMm) + capAreaMm2(positive, offsetMm)).toBeCloseTo(0, offsetMm === 555 ? 4 : 6)
  })

  it.each(['pins', 'dowel', 'tongue'])('with a %s joint, piece B is closed too', async (joint) => {
    const { A, B } = splitWithJoint(wing64, { axis: 'z', offsetMm: 315, joint, clearanceMm: 0.2 }).parts
    await expectClosed(A)
    await expectClosed(B)
  })

  it('with half the slices', async () => {
    const half = wing(32, 620)
    const { negative, positive } = bisect(half, 'z', 310).parts
    await expectClosed(negative)
    await expectClosed(positive)
    expect(volumeOf(negative) + volumeOf(positive)).toBeCloseTo(volumeOf(half), 2)
  })

  // The upper piece's STL had 4 open sides while `openEdgesOf` read 0 (TODO/core-207): the snap crossed a
  // needle in the cut face over itself, and the serializer left it out.
  it('a 40-slice wing at 461 mm', async () => {
    const other = wing(40, 500, { code: '4415', rootMm: 120, taperMm: 40, washoutDeg: 5, points: 60 })
    const { negative, positive } = bisect(other, 'z', 461).parts
    await expectClosed(negative)
    await expectClosed(positive)
    expect(volumeOf(negative) + volumeOf(positive)).toBeCloseTo(volumeOf(other), 2)
    expect(measurements.measureBoundingBox(makeWatertight(positive))).toEqual(measurements.measureBoundingBox(positive))
    expect(capAreaMm2(negative, 461) + capAreaMm2(positive, 461)).toBeCloseTo(0, 6)
  })
})
