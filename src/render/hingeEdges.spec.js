// SPDX-License-Identifier: AGPL-3.0-or-later
// Hinge between's screen-space edge pick (TODO/core-098): the distance to a segment, a finger
// getting more room than a mouse, and the nearer of two overlapping edges winning.
import { describe, expect, it } from 'vitest'
import { OrthographicCamera, Scene } from 'three'

import { EDGE_PICK_TOLERANCE_PX, createHingeEdgeView, distanceToSegmentPx } from './hingeEdges.js'

/** @typedef {import('../core/hinge/edges.js').FeatureEdge} FeatureEdge */

/**
 * A straight edge between two points; its faces do not matter to the pick.
 *
 * @param {[number, number, number]} startMm
 * @param {[number, number, number]} endMm
 * @returns {FeatureEdge}
 */
function edge(startMm, endMm) {
  const face = { normalUnit: /** @type {[number, number, number]} */ ([0, 0, 1]), inwardUnit: /** @type {[number, number, number]} */ ([1, 0, 0]) }
  return {
    startMm,
    endMm,
    midMm: [(startMm[0] + endMm[0]) / 2, (startMm[1] + endMm[1]) / 2, (startMm[2] + endMm[2]) / 2],
    directionUnit: [0, 1, 0],
    lengthMm: Math.hypot(endMm[0] - startMm[0], endMm[1] - startMm[1], endMm[2] - startMm[2]),
    faces: [face, face],
    convex: true,
  }
}

/** A 200 x 200 px view looking down -Z, 1 mm per pixel, centred on the origin. */
function view() {
  const camera = new OrthographicCamera(-100, 100, 100, -100, 0.1, 1000)
  camera.position.set(0, 0, 500)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  const scene = new Scene()
  return createHingeEdgeView({
    scene: () => scene,
    camera: () => camera,
    viewportRect: { left: 0, top: 0, width: 200, height: 200 },
    colors: () => ({ edge: 0, highlight: 0, ghost: 0 }),
    scheduleRender: () => {},
  })
}

describe('distanceToSegmentPx', () => {
  it('is the perpendicular distance inside the segment, the distance to an end past it', () => {
    expect(distanceToSegmentPx(5, 3, 0, 0, 10, 0)).toBeCloseTo(3, 12)
    expect(distanceToSegmentPx(14, 3, 0, 0, 10, 0)).toBeCloseTo(5, 12)
    expect(distanceToSegmentPx(-3, -4, 0, 0, 10, 0)).toBeCloseTo(5, 12)
  })

  it('treats a zero-length segment as a point', () => {
    expect(distanceToSegmentPx(3, 4, 1, 1, 1, 1)).toBeCloseTo(Math.hypot(2, 3), 12)
  })
})

describe('createHingeEdgeView hitTest', () => {
  it('a mouse picks within its tolerance; a finger reaches further', () => {
    const edges = view()
    // A vertical edge through the middle of the view: screen x = 100.
    edges.setEdges([{ bodyId: 'a', edges: [edge([0, -50, 0], [0, 50, 0])] }])
    const out = { bodyId: '', index: -1 }
    expect(edges.hitTest(100 + EDGE_PICK_TOLERANCE_PX.mouse - 1, 100, false, out)).toBe(true)
    expect(out).toEqual({ bodyId: 'a', index: 0 })
    expect(edges.hitTest(100 + EDGE_PICK_TOLERANCE_PX.mouse + 2, 100, false, out)).toBe(false)
    expect(edges.hitTest(100 + EDGE_PICK_TOLERANCE_PX.mouse + 2, 100, true, out)).toBe(true)
    expect(edges.hitTest(100 + EDGE_PICK_TOLERANCE_PX.touch + 2, 100, true, out)).toBe(false)
  })

  it('takes the nearest edge on screen, and between two that overlap, the one nearer the camera', () => {
    const edges = view()
    edges.setEdges([
      { bodyId: 'a', edges: [edge([0, -50, 0], [0, 50, 0]), edge([20, -50, 0], [20, 50, 0])] },
      { bodyId: 'b', edges: [edge([0, -50, 10], [0, 50, 10])] },
    ])
    const out = { bodyId: '', index: -1 }
    expect(edges.hitTest(117, 100, false, out)).toBe(true)
    expect(out).toEqual({ bodyId: 'a', index: 1 })
    // At x = 100 body A's edge and body B's lie on one screen line; B's is 10 mm nearer the camera.
    expect(edges.hitTest(101, 100, false, out)).toBe(true)
    expect(out).toEqual({ bodyId: 'b', index: 0 })
  })

  it('projects a world point to client pixels', () => {
    const edges = view()
    expect(edges.project([30, 40, 0])).toEqual({ x: expect.closeTo(130, 9), y: expect.closeTo(60, 9) })
  })
})
