// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { PI_CASE_HINGE, piAndTiltCase } from '../../core/__fixtures__/piScenes.js'
import { createDocument } from '../../core/document.js'
import { boundsOf } from '../../core/kernel/group.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'
import { MAX_LISTED_EDGES } from './edgeList.js'

/**
 * `TODO/FIND-ai-057`: the agent checks and pictures a tilt through the tools it already has:
 * `describe_body`'s edges, `check_clearance`'s `tilt`, `capture_view`'s `tilt`.
 */

const tools = createToolRegistry()
const ctxOf = (/** @type {any} */ document, /** @type {any} */ extra = {}) => ({ ...makeContext({ document }), ...extra })

/** The id of the case edge that is the owner's hinge. */
function hingeEdgeId(/** @type {any} */ document) {
  const described = /** @type {any} */ (tools.run(ctxOf(document), 'describe_body', { id: 'case' }))
  const near = (/** @type {number[]} */ p, /** @type {readonly number[]} */ q) => p.every((value, axis) => Math.abs(value - q[axis]) < 1e-6)
  const edge = described.edges.find((/** @type {any} */ e) => (near(e.fromMm, PI_CASE_HINGE.fromMm) && near(e.toMm, PI_CASE_HINGE.toMm)) || (near(e.toMm, PI_CASE_HINGE.fromMm) && near(e.fromMm, PI_CASE_HINGE.toMm)))
  expect(edge).toBeDefined()
  return /** @type {string} */ (edge.id)
}

describe('describe_body edges', () => {
  it('a cuboid lists its 12 edges, each with an id and both ends', () => {
    const document = createDocument()
    const made = /** @type {any} */ (tools.run(ctxOf(document), 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 20, 30] } }))
    const result = /** @type {any} */ (tools.run(ctxOf(document), 'describe_body', { id: made.applied[0].bodyId }))
    expect(result.edgeCount).toBe(12)
    expect(result.edges).toHaveLength(12)
    expect(new Set(result.edges.map((/** @type {any} */ e) => e.id)).size).toBe(12)
    expect(result.edges[0]).toMatchObject({ id: expect.stringMatching(/^e\d+-[0-9a-f]{4}$/), fromMm: expect.any(Array), toMm: expect.any(Array) })
  })

  it('a dense body lists no more than 24, and says how many there are', () => {
    const document = createDocument()
    const made = /** @type {any} */ (tools.run(ctxOf(document), 'create', { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [10, 10, 10] } }))
    // 18 boxes' worth of edges through one repeat is heavy; a staircase of unions is simpler.
    let id = made.applied[0].bodyId
    for (let i = 1; i <= 6; i += 1) {
      const step = /** @type {any} */ (tools.run(ctxOf(document), 'create', { op: 'primitive.cuboid', positionMm: [i * 4, 0, i * 4], params: { size: [10, 10, 10] } }))
      const joined = /** @type {any} */ (tools.run(ctxOf(document), 'operate', { op: 'boolean.union', operands: [{ id }, { id: step.applied[0].bodyId }] }))
      expect(joined.error).toBeUndefined()
      id = joined.applied[0].bodyId
    }
    const result = /** @type {any} */ (tools.run(ctxOf(document), 'describe_body', { id }))
    expect(result.edgeCount).toBeGreaterThan(MAX_LISTED_EDGES)
    expect(result.edges).toHaveLength(MAX_LISTED_EDGES)
  })
})

/** The angle, one way or the other, at which the case hits the ethernet jack: edge direction decides the sign. */
function ethernetAngle(/** @type {any} */ document, /** @type {string} */ edge) {
  for (const angleDeg of [8, -8]) {
    const result = /** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge, angleDeg } }))
    if (result.hits.some((/** @type {any} */ hit) => hit.part === 'ethernet')) return angleDeg
  }
  throw new Error('no ethernet hit at ±8°')
}

describe('check_clearance tilt', { timeout: 60_000 }, () => {
  it('a sweep finds the ethernet jack where core-114 does', () => {
    const document = piAndTiltCase()
    const result = /** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge: hingeEdgeId(document) } }))
    expect(result.error).toBeUndefined()
    expect(result.hits.length).toBeGreaterThan(0)
    const ethernet = result.hits.find((/** @type {any} */ hit) => hit.part === 'ethernet')
    expect(ethernet).toMatchObject({ body: 'Pi 5', bodyId: 'pi' })
    // Tilting the way a case rocks in gives core-114's 3.55° to 13.18°, mirrored if the edge runs the
    // other way. Tilting the other way, into the board, is a separate hit the sweep also reports.
    const near = ethernet.intervals.filter((/** @type {any} */ interval) => Math.abs(interval.fromDeg + 13.1782) < 0.02 || Math.abs(interval.fromDeg - 3.5539) < 0.02)
    expect(near).toHaveLength(1)
    const [interval] = near
    expect(Math.abs(Math.abs(interval.toDeg) - (Math.abs(interval.fromDeg) > 10 ? 3.5539 : 13.1782))).toBeLessThan(0.02)
    expect(result.message).toMatch(/Pi 5 › ethernet from/)
    expect(typeof result.captureAtDeg).toBe('number')
  })

  it('one angle inside the hit names the part and its volume; seated hits nothing', () => {
    const document = piAndTiltCase()
    const edge = hingeEdgeId(document)
    const angleDeg = ethernetAngle(document, edge)
    const inside = /** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge, angleDeg } }))
    const jack = inside.hits.find((/** @type {any} */ hit) => hit.part === 'ethernet')
    expect(jack.volumeMm3).toBeGreaterThan(1)
    expect(inside.message).toMatch(/Pi 5 › ethernet/)
    const seated = /** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge, angleDeg: 0 } }))
    expect(seated.error).toBeUndefined()
    expect(seated.hits).toEqual([])
  })

  it('refuses a stale edge id, an angle out of range, a missing body, and a tilt mixed with a and b', () => {
    const document = piAndTiltCase()
    const edge = hingeEdgeId(document)
    expect(/** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge: 'e0-ffff' } })).error).toMatch(/describe_body again/)
    expect(/** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge: 'e999-0000' } })).error).toMatch(/describe_body again/)
    expect(/** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge, angleDeg: 80 } })).error).toMatch(/outside/)
    expect(/** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'nope-1', edge } })).error).toMatch(/nope-1/)
    expect(/** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', { tilt: { id: 'case', edge }, a: 'pi', b: 'case' })).error).toMatch(/not both/)
    expect(/** @type {any} */ (tools.run(ctxOf(document), 'check_clearance', {})).error).toMatch(/needs a and b/)
  })
})

describe('capture_view tilt', { timeout: 60_000 }, () => {
  /** @param {any} document @param {any} input */
  function capture(document, input) {
    /** @type {any[]} */
    const requests = []
    const fake = {
      capture: (/** @type {any} */ request) => {
        requests.push(request)
        return { mediaType: /** @type {'image/png'} */ ('image/png'), data: 'x', widthPx: request.widthPx, heightPx: request.heightPx, contentFraction: 0.5 }
      },
    }
    const result = /** @type {any} */ (tools.run({ ...makeContext({ document }), capture: fake }, 'capture_view', input))
    return { result, requests }
  }

  it('draws the case turned about its edge, with the ethernet overlap to paint red', () => {
    const document = piAndTiltCase()
    const edge = hingeEdgeId(document)
    const { result, requests } = capture(document, { view: 'iso', tilt: { id: 'case', edge, angleDeg: ethernetAngle(document, edge) } })
    expect(result.error).toBeUndefined()
    expect(result.tilted).toMatchObject({ id: 'case', edge })
    expect(result.overlapsDrawn).toBeGreaterThan(0)
    const [request] = requests
    expect(request.overlapSolids.length).toBeGreaterThan(0)
    const seated = boundsOf(/** @type {any} */ (document.bodies().find((/** @type {any} */ body) => body.id === 'case')).geometry)
    const drawn = boundsOf(request.bodies.find((/** @type {any} */ body) => body.id === 'case').geometry)
    // The case moved: its box is not where it sat.
    expect(Math.abs(drawn[1][2] - seated[1][2]) + Math.abs(drawn[0][2] - seated[0][2])).toBeGreaterThan(1)
  })

  it('draws no red at an angle that hits nothing, and refuses a stale edge or tilt with overlaps', () => {
    const document = piAndTiltCase()
    const edge = hingeEdgeId(document)
    const clear = capture(document, { view: 'iso', tilt: { id: 'case', edge, angleDeg: 0 } })
    expect(clear.result.overlapsDrawn).toBe(0)
    expect(capture(document, { view: 'iso', tilt: { id: 'case', edge: 'e0-ffff', angleDeg: 5 } }).result.error).toMatch(/describe_body again/)
    expect(capture(document, { view: 'iso', overlaps: ['case', 'pi'], tilt: { id: 'case', edge, angleDeg: 5 } }).result.error).toMatch(/not both/)
  })

  it('is refused on the MCP path, where there is no viewport', () => {
    const document = piAndTiltCase()
    const result = /** @type {any} */ (tools.run(ctxOf(document), 'capture_view', { view: 'iso', tilt: { id: 'case', edge: hingeEdgeId(document), angleDeg: 5 } }))
    expect(result.error).toMatch(/browser viewport/)
  })
})
