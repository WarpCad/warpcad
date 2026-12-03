// SPDX-License-Identifier: AGPL-3.0-or-later
// Hinge between two selected bodies (TODO/core-098): the hinge's frame on a picked edge, Swap
// sides, an edge owned by either body, turned bodies, and the whole operation folded through a
// real document for all four Library kinds: two closed, one-piece halves, the bolt bore cut
// through both, one Undo, and refusals that append nothing.
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { createDocument } from '../document.js'
import { matrixFromDeg } from '../rotation.js'
import { boundsOf, isGroup } from '../kernel/group.js'
import { makeWatertight } from '../kernel/watertight.js'
import { openEdgesOf } from '../kernel/watertight.js'
import { bodyPolygonsOf, featureEdgesOf } from './edges.js'
import {
  DEFAULT_HINGE_KIND,
  HINGE_BETWEEN_KINDS,
  appendHingeBetween,
  hingeFrameOnEdge,
  hingeRotationDeg,
  hingeSidesOf,
  isHingeBody,
  isHingeSummary,
} from './between.js'

vi.setConfig({ testTimeout: 240_000 })

const { booleans, geometries, measurements } = modeling

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('./edges.js').FeatureEdge} FeatureEdge */

const LOCAL = Object.freeze({ origin: 'local' })

/** Box A, and box B touching it across the plane x = 0. */
const BOX_A = Object.freeze({ size: [30, 50, 20], center: [-15, 0, 10] })
const BOX_B = Object.freeze({ size: [30, 50, 20], center: [15, 0, 10] })

/** @param {Vec3} a @param {Vec3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** @param {Vec3} a @param {Vec3} b */
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** @param {any} bounds @returns {Vec3} */
const centreOf = (bounds) => [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2, (bounds[0][2] + bounds[1][2]) / 2]

/** @param {any} solid */
const volume = (solid) => measurements.measureVolume(solid)
/** @param {any} a @param {any} b */
const overlap = (a, b) => volume(booleans.intersect(a, b))
/** @param {any} solid */
const openEdges = (solid) => openEdgesOf(makeWatertight(solid)).openEdges

/**
 * How many separate closed pieces a solid is: its polygons joined by shared corners.
 *
 * @param {any} solid
 * @returns {number}
 */
function shellsOf(solid) {
  const polygons = geometries.geom3.toPolygons(solid)
  /** @type {Map<string, number>} */
  const ids = new Map()
  /** @type {number[]} */
  const parent = []
  /** @param {number} i @returns {number} */
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const idOf = (/** @type {number[]} */ v) => {
    const key = v.map((c) => Math.round(c * 1e3)).join(',')
    let id = ids.get(key)
    if (id === undefined) {
      id = parent.length
      parent.push(id)
      ids.set(key, id)
    }
    return id
  }
  for (const polygon of polygons) {
    const corners = polygon.vertices.map(idOf)
    for (const corner of corners.slice(1)) parent[find(corner)] = find(corners[0])
  }
  return new Set(parent.map((_, i) => find(i))).size
}

/**
 * A document holding the two boxes, optionally turned together about the origin.
 *
 * @param {Vec3} [turnDeg]
 */
function twoBoxes(turnDeg) {
  const document = createDocument()
  document.append({ id: 'boxA', op: 'primitive.cuboid', name: 'Camera', params: { ...BOX_A } }, LOCAL)
  document.append({ id: 'boxB', op: 'primitive.cuboid', name: 'Screen', params: { ...BOX_B } }, LOCAL)
  if (turnDeg) {
    for (const id of ['boxA', 'boxB']) {
      document.append({ id: `${id}-turn`, op: 'transform.rotate', target: id, supersedes: id, params: { angles: turnDeg, center: [0, 0, 0], rotation: turnDeg } }, LOCAL)
    }
  }
  return document
}

/** @param {any} document @param {string} id */
const bodyOf = (document, id) => document.bodies().find((/** @type {any} */ body) => body.id === id)

/** @param {any} document @param {string} id @returns {FeatureEdge[]} */
const edgesOf = (document, id) => featureEdgesOf(bodyPolygonsOf(bodyOf(document, id).geometry))

/**
 * The edge of `edges` whose midpoint is `pointMm`.
 *
 * @param {FeatureEdge[]} edges
 * @param {Vec3} pointMm
 */
function edgeAt(edges, pointMm) {
  const edge = edges.find((candidate) => distance(candidate.midMm, pointMm) < 1e-6)
  if (!edge) throw new Error(`no edge at ${pointMm}`)
  return edge
}

/** @param {any} frame */
function expectOrthonormal(frame) {
  for (const axis of [frame.xUnit, frame.yUnit, frame.zUnit]) expect(Math.hypot(...axis)).toBeCloseTo(1, 12)
  expect(dot(frame.xUnit, frame.yUnit)).toBeCloseTo(0, 12)
  expect(dot(frame.yUnit, frame.zUnit)).toBeCloseTo(0, 12)
  const z = cross(frame.xUnit, frame.yUnit)
  for (let i = 0; i < 3; i += 1) expect(z[i]).toBeCloseTo(frame.zUnit[i], 12)
}

/** @param {Vec3} a @param {Vec3} b */
function expectSameVector(a, b, digits = 6) {
  for (let i = 0; i < 3; i += 1) expect(a[i]).toBeCloseTo(b[i], digits)
}

describe('HINGE_BETWEEN_KINDS', () => {
  it('are the four Library rows, bolted clevis pivot first by default', () => {
    expect(HINGE_BETWEEN_KINDS.map((kind) => kind.label)).toEqual(['Print-in-place hinge', 'Bolted hinge', 'Bolted clevis pivot', 'Print-in-place clevis pivot'])
    expect(HINGE_BETWEEN_KINDS.find((kind) => kind.id === DEFAULT_HINGE_KIND)?.label).toBe('Bolted clevis pivot')
    expect(hingeSidesOf('hinge.clevis')).toEqual({ a: 'clevis', b: 'tang' })
    expect(hingeSidesOf('hinge.butt')).toEqual({ a: 'leafA', b: 'leafB' })
  })
})

describe('hingeFrameOnEdge', () => {
  const document = twoBoxes()
  const edgesA = edgesOf(document, 'boxA')
  const centreB = centreOf(boundsOf(bodyOf(document, 'boxB').geometry))

  it('on every edge of a box, the hinge is square to the box: axis along the edge, centred on it, Z one of its faces’ normals', () => {
    expect(edgesA).toHaveLength(12)
    for (const edge of edgesA) {
      const frame = hingeFrameOnEdge(edge, 'A', centreB)
      expectOrthonormal(frame)
      expectSameVector(frame.originMm, edge.midMm, 6)
      expect(Math.abs(dot(frame.xUnit, edge.directionUnit))).toBeCloseTo(1, 12)
      expect(edge.faces.some((face) => dot(face.normalUnit, frame.zUnit) > 1 - 1e-12)).toBe(true)
      // Square to the box: every axis is a box axis.
      for (const axis of [frame.xUnit, frame.yUnit, frame.zUnit]) {
        expect(axis.map((v) => Math.abs(v)).sort()).toEqual([expect.closeTo(0, 9), expect.closeTo(0, 9), expect.closeTo(1, 9)])
      }
      // The stored rotation rebuilds the frame (the hinge's local X, Y, Z are the matrix's columns).
      const m = matrixFromDeg(hingeRotationDeg(frame))
      expectSameVector([m[0], m[3], m[6]], frame.xUnit, 9)
      expectSameVector([m[1], m[4], m[7]], frame.yUnit, 9)
      expectSameVector([m[2], m[5], m[8]], frame.zUnit, 9)
    }
  })

  it('on the edge the boxes share, side A reaches into A along its top and side B into B; the hinge sits up out of the top', () => {
    const frame = hingeFrameOnEdge(edgeAt(edgesA, [0, 0, 20]), 'A', centreB)
    expectSameVector(frame.originMm, [0, 0, 20], 9)
    expectSameVector(frame.yUnit, [1, 0, 0], 12)
    expectSameVector(frame.zUnit, [0, 0, 1], 12)
    expectSameVector(frame.xUnit, [0, -1, 0], 12)
  })

  it('on the bottom shared edge, the hinge hangs under the bottom faces', () => {
    const frame = hingeFrameOnEdge(edgeAt(edgesA, [0, 0, 0]), 'A', centreB)
    expectSameVector(frame.yUnit, [1, 0, 0], 12)
    expectSameVector(frame.zUnit, [0, 0, -1], 12)
  })

  it('Swap sides turns the hinge end for end about Z: Y and X reverse, Z and the origin stay', () => {
    const edge = edgeAt(edgesA, [0, 0, 20])
    const frame = hingeFrameOnEdge(edge, 'A', centreB)
    const swapped = hingeFrameOnEdge(edge, 'B', centreB)
    expectSameVector(swapped.originMm, frame.originMm, 12)
    expectSameVector(swapped.zUnit, frame.zUnit, 12)
    expectSameVector(swapped.yUnit, /** @type {Vec3} */ (frame.yUnit.map((v) => -v)), 12)
    expectSameVector(swapped.xUnit, /** @type {Vec3} */ (frame.xUnit.map((v) => -v)), 12)
  })

  it('the same edge picked on either body gives the same hinge', () => {
    const centreA = centreOf(boundsOf(bodyOf(document, 'boxA').geometry))
    const onA = hingeFrameOnEdge(edgeAt(edgesA, [0, 0, 20]), 'A', centreB)
    const onB = hingeFrameOnEdge(edgeAt(edgesOf(document, 'boxB'), [0, 0, 20]), 'B', centreA)
    expectSameVector(onB.originMm, onA.originMm, 6)
    expectSameVector(onB.xUnit, onA.xUnit, 9)
    expectSameVector(onB.yUnit, onA.yUnit, 9)
    expectSameVector(onB.zUnit, onA.zUnit, 9)
  })

  it('turned bodies turn the hinge with them', () => {
    /** @type {Vec3} */
    const turn = [20, -35, 50]
    const turned = twoBoxes(turn)
    const m = matrixFromDeg(turn)
    /** @param {Vec3} v @returns {Vec3} */
    const apply = (v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
    const flat = hingeFrameOnEdge(edgeAt(edgesA, [0, 0, 20]), 'A', centreB)
    const centreTurnedB = centreOf(boundsOf(bodyOf(turned, 'boxB').geometry))
    const frame = hingeFrameOnEdge(edgeAt(edgesOf(turned, 'boxA'), apply([0, 0, 20])), 'A', centreTurnedB)
    expectSameVector(frame.originMm, apply(flat.originMm), 6)
    expectSameVector(frame.xUnit, apply(flat.xUnit), 9)
    expectSameVector(frame.yUnit, apply(flat.yUnit), 9)
    expectSameVector(frame.zUnit, apply(flat.zUnit), 9)
  })
})

describe('appendHingeBetween: two touching boxes fold to two closed one-piece halves', () => {
  for (const kind of HINGE_BETWEEN_KINDS) {
    it(kind.label, () => {
      const document = twoBoxes()
      const centreB = centreOf(boundsOf(bodyOf(document, 'boxB').geometry))
      const frame = hingeFrameOnEdge(edgeAt(edgesOf(document, 'boxA'), [0, 0, 20]), 'A', centreB)
      const volumeA = volume(bodyOf(document, 'boxA').geometry)
      const volumeB = volume(bodyOf(document, 'boxB').geometry)
      const before = document.records.length

      const result = document.batch(() => appendHingeBetween(document, { kindId: kind.id, aId: 'boxA', bId: 'boxB', frame }, (record) => document.appendAll([record], LOCAL)))

      // The records the manual path writes: the hinge (made and posed), cut, cut, join, join.
      const added = document.records.slice(before)
      expect(added.map((record) => record.op)).toEqual([kind.op, 'transform.rotate', 'transform.translate', 'boolean.subtract', 'boolean.subtract', 'boolean.union', 'boolean.union'])
      expect(added[0].params).toEqual({ pin: kind.params.pin })
      expect(added[3].target).toBe('boxA')
      expect(added[3].operands).toEqual([{ id: added[2].id, pieces: 'keepOutB' }])
      expect(added[4].target).toBe('boxB')
      expect(added[4].operands).toEqual([{ id: added[2].id, pieces: 'keepOutA' }])

      const bodies = document.bodies()
      expect(bodies.map((body) => body.id)).toEqual([result.resultId])
      const value = /** @type {any} */ (bodies[0].geometry)
      if (!isGroup(value)) throw new Error('expected a group')
      const sides = hingeSidesOf(kind.op)
      expect(result.partA).toBe(sides.a)
      const partA = value.parts[sides.a]
      const partB = value.parts[sides.b]
      for (const [name, part] of [['A', partA], ['B', partB]]) {
        expect(openEdges(part), `side ${name} open edges`).toBe(0)
        expect(shellsOf(part), `side ${name} pieces`).toBe(1)
      }
      // Each half took its box (less the other half's keep-out), and the halves never meet.
      expect(volume(partA)).toBeGreaterThan(volumeA * 0.85)
      expect(volume(partB)).toBeGreaterThan(volumeB * 0.85)
      expect(overlap(partA, partB)).toBeLessThan(1e-6)
      // A bolted kind's bore is cut through everything joined over a lug or knuckle. Read off the
      // posed hinge itself, so a join that dropped the hidden part cannot skip the check.
      const placed = /** @type {any} */ (document.scene.byId.get(String(added[2].id)))
      expect(Boolean(placed?.parts?.boltBore)).toBe(kind.params.pin === 'bolt')
      if (kind.params.pin === 'bolt') {
        expect(overlap(partA, placed.parts.boltBore), 'side A ∩ boltBore').toBeLessThan(1e-6)
        expect(overlap(partB, placed.parts.boltBore), 'side B ∩ boltBore').toBeLessThan(1e-6)
        for (const name of ['bolt', 'nut', 'washer', 'springWasher']) {
          if (!value.parts[name]) continue
          expect(overlap(partA, value.parts[name]), `side A ∩ ${name}`).toBeLessThan(1e-6)
          expect(overlap(partB, value.parts[name]), `side B ∩ ${name}`).toBeLessThan(1e-6)
        }
      }
      expect(isHingeBody(bodies[0])).toBe(true)

      // One Undo restores both boxes.
      document.undo()
      expect(document.bodies().map((body) => body.id)).toEqual(['boxA', 'boxB'])
      expect(document.records.length).toBe(before)
    })
  }
})

describe('appendHingeBetween across a print gap (docs/hinges.md advises one for print-in-place)', () => {
  for (const kind of HINGE_BETWEEN_KINDS) {
    it(`${kind.label}, 0.4 mm apart: two closed one-piece halves that never meet`, () => {
      const document = createDocument()
      document.append({ id: 'boxA', op: 'primitive.cuboid', name: 'Camera', params: { ...BOX_A, center: [-15.2, 0, 10] } }, LOCAL)
      document.append({ id: 'boxB', op: 'primitive.cuboid', name: 'Screen', params: { ...BOX_B, center: [15.2, 0, 10] } }, LOCAL)
      const centreB = centreOf(boundsOf(bodyOf(document, 'boxB').geometry))
      const frame = hingeFrameOnEdge(edgeAt(edgesOf(document, 'boxA'), [-0.2, 0, 20]), 'A', centreB)
      document.batch(() => appendHingeBetween(document, { kindId: kind.id, aId: 'boxA', bId: 'boxB', frame }, (record) => document.appendAll([record], LOCAL)))
      const value = /** @type {any} */ (document.bodies()[0].geometry)
      const sides = hingeSidesOf(kind.op)
      for (const name of [sides.a, sides.b]) {
        expect(openEdges(value.parts[name]), `${name} open edges`).toBe(0)
        expect(shellsOf(value.parts[name]), `${name} pieces`).toBe(1)
      }
      expect(overlap(value.parts[sides.a], value.parts[sides.b])).toBeLessThan(1e-6)
    })
  }
})

describe('appendHingeBetween refusals append nothing', () => {
  /**
   * @param {(document: any) => any} input
   */
  function refused(input) {
    const document = twoBoxes()
    const before = document.records.length
    const undoBefore = document.canUndo()
    expect(() => document.batch(() => appendHingeBetween(document, input(document), (record) => document.appendAll([record], LOCAL)))).toThrow()
    expect(document.records.length).toBe(before)
    expect(document.bodies().map((body) => body.id)).toEqual(['boxA', 'boxB'])
    expect(document.canUndo()).toBe(undoBefore)
  }

  /** @param {any} document @param {Vec3} pointMm */
  const frameAt = (document, pointMm) => hingeFrameOnEdge(edgeAt(edgesOf(document, 'boxA'), pointMm), 'A', centreOf(boundsOf(bodyOf(document, 'boxB').geometry)))

  it('an unknown kind', () => refused((document) => ({ kindId: 'hinge.nope:bolt', aId: 'boxA', bId: 'boxB', frame: frameAt(document, [0, 0, 20]) })))

  it('a body that is not in the document', () => refused((document) => ({ kindId: DEFAULT_HINGE_KIND, aId: 'boxA', bId: 'gone', frame: frameAt(document, [0, 0, 20]) })))

  it('the same body twice', () => refused((document) => ({ kindId: DEFAULT_HINGE_KIND, aId: 'boxA', bId: 'boxA', frame: frameAt(document, [0, 0, 20]) })))

  it('an edge where the hinge’s side B would not reach body B', () => refused((document) => ({ kindId: DEFAULT_HINGE_KIND, aId: 'boxA', bId: 'boxB', frame: frameAt(document, [-30, 0, 20]) })))
})

describe('isHingeBody', () => {
  it('a hinge is one, a box is not', () => {
    const document = twoBoxes()
    document.append({ id: 'pivot', op: 'hinge.clevis', name: 'Clevis pivot 1', params: { pin: 'bolt' } }, LOCAL)
    expect(isHingeBody(bodyOf(document, 'pivot'))).toBe(true)
    expect(isHingeBody(bodyOf(document, 'boxA'))).toBe(false)
  })

  it('reads a body summary the same way: a hinge op, or a body holding both keep-outs', () => {
    expect(isHingeSummary({ op: 'hinge.butt' })).toBe(true)
    expect(isHingeSummary({ op: 'boolean.union', hiddenPartNames: ['keepOutA', 'keepOutB', 'boltBore'] })).toBe(true)
    expect(isHingeSummary({ op: 'boolean.union', hiddenPartNames: ['keepOutA'] })).toBe(false)
    expect(isHingeSummary({ op: 'primitive.cuboid', hiddenPartNames: [] })).toBe(false)
  })
})
