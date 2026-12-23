// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { tiltPose } from '../../core/kernel/tilt.js'
import { makeContext } from './__fixtures__/context.js'
import { allEdgesOf } from './edgeList.js'
import { createToolRegistry } from './index.js'

/**
 * `TODO/ai-085` — `analyse_tipping`: "will this lamp base fall over, how far can I tip it, and which
 * way does it go first?" A wrapper over `core/analysis/tipping.js`. It reads one body as modelled
 * (Z up, on its lowest points), optionally with the masses `analyse_hull` takes, and hands the agent
 * the critical edge's `describe_body` id with the signed angle `capture_view`'s `tilt` wants.
 */

const tools = createToolRegistry()
const DEG = 180 / Math.PI

/** @param {import('../../core/document.js').WarpDocument} document @param {string} tool @param {any} input */
const call = (document, tool, input) => /** @type {any} */ (tools.run(makeContext({ document }), tool, input))

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input @returns {string} */
function create(document, input) {
  const result = call(document, 'create', input)
  expect(result.error).toBeUndefined()
  return /** @type {string} */ (result.applied[0].bodyId)
}

/** A 60 × 60 × 200 box standing on its end on the grid. */
function tower() {
  const document = createDocument()
  const id = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [60, 60, 200] } })
  return { document, id }
}

/**
 * @param {ArrayLike<number>} m Column-major 4 × 4.
 * @param {ArrayLike<number>} p
 * @returns {[number, number, number]}
 */
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]

describe('analyse_tipping — the tool (TODO/ai-085)', () => {
  it('is offered to the Assistant and over MCP, and never writes', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp'])) {
      expect(tools.toolsFor(transport).map((tool) => tool.name)).toContain('analyse_tipping')
    }
    const { document, id } = tower()
    const before = JSON.stringify(document.entries)
    const result = call(document, 'analyse_tipping', { ids: [id] })
    expect(result.error).toBeUndefined()
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('answers the 60 × 60 × 200 box on its end: stands, 16.7°, pushFraction 0.3, with its base and centre of mass', () => {
    const { document, id } = tower()
    const result = call(document, 'analyse_tipping', { ids: [id] })
    expect(result.error).toBeUndefined()
    expect(result.body.id).toBe(id)
    expect(result.verdict).toBe('stands')
    expect(result.tipAngleDeg).toBeCloseTo(Math.atan(0.3) * DEG, 2)
    expect(result.pushFraction).toBeCloseTo(0.3, 4)
    expect(result.edges.length).toBe(4)
    expect(result.supportPolygonMm.length).toBe(4)
    expect(result.centreOfMassMm[2]).toBeCloseTo(100, 3)
    expect(result.centreOfMassHeightMm).toBeCloseTo(100, 3)
    expect(result.tipsTowards.words).toMatch(/^towards [+−][XY]$/)
    expect(result.summary).toMatch(/16\.7°/)
    expect(result.assumptions.join(' ')).toMatch(/level/i)
    expect(result.assumptions.join(' ')).toMatch(/uniform/i)
    const notChecked = result.notChecked.join(' ')
    expect(notChecked).toMatch(/friction/i)
    expect(notChecked).toMatch(/slide/i)
    expect(notChecked).toMatch(/static|rocking|dynamic/i)
    expect(`${result.assumptions.join(' ')} ${notChecked}`).toMatch(/facet/i)
    expect(JSON.stringify(result)).not.toMatch(/NaN/)
  })

  it('refuses zero ids and two ids with a sentence', () => {
    const { document, id } = tower()
    expect(call(document, 'analyse_tipping', { ids: [] }).error).toMatch(/one body/i)
    const other = create(document, { op: 'primitive.cuboid', positionMm: [200, 0, 0], params: { size: [10, 10, 10] } })
    expect(call(document, 'analyse_tipping', { ids: [id, other] }).error).toMatch(/one body at a time|2 ids/i)
  })

  it('refuses an unknown body, and a stale bodyId in masses', () => {
    const { document, id } = tower()
    expect(call(document, 'analyse_tipping', { ids: ['nope'] }).error).toMatch(/no body "nope"/)
    const result = call(document, 'analyse_tipping', { ids: [id], masses: [{ massKg: 1 }, { massKg: 0.5, bodyId: 'gone-9' }] })
    expect(result.error).toMatch(/Mass 2/)
    expect(result.error).toMatch(/gone-9/)
  })

  it('refuses a mass with no weight', () => {
    const { document, id } = tower()
    expect(call(document, 'analyse_tipping', { ids: [id], masses: [{ massKg: 0 }] }).error).toMatch(/massKg/)
  })

  it('takes masses as analyse_hull does: a weight placed high lowers the angle', () => {
    const { document, id } = tower()
    // 1 kg at the box's own centre (no place given) and 1 kg at z 190: centre at z 145.
    const result = call(document, 'analyse_tipping', { ids: [id], masses: [{ massKg: 1 }, { massKg: 1, positionMm: [0, 0, 190] }] })
    expect(result.error).toBeUndefined()
    expect(result.centreOfMassHeightMm).toBeCloseTo(145, 3)
    expect(result.tipAngleDeg).toBeCloseTo(Math.atan(30 / 145) * DEG, 2)
    expect(result.assumptions.join(' ')).toMatch(/Mass 2: 1 kg at \(0, 0, 190\) mm/)
  })

  it('places a mass at another body’s centre', () => {
    const { document, id } = tower()
    const lump = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 180], params: { size: [10, 10, 10] } })
    const result = call(document, 'analyse_tipping', { ids: [id], masses: [{ massKg: 1 }, { massKg: 1, bodyId: lump }] })
    expect(result.error).toBeUndefined()
    expect(result.centreOfMassHeightMm).toBeCloseTo((100 + 185) / 2, 3)
  })

  it('returns the critical edge’s describe_body id for a box, with a signed angle that lifts the base off the far side', () => {
    const { document, id } = tower()
    const result = call(document, 'analyse_tipping', { ids: [id] })
    expect(typeof result.critical.edgeId).toBe('string')
    expect(result.tilt.id).toBe(id)
    expect(result.tilt.edge).toBe(result.critical.edgeId)
    expect(Math.abs(result.tilt.angleDeg)).toBeCloseTo(Math.atan(0.3) * DEG, 2)

    // The id is the body's own edge, at the critical edge's place.
    const body = document.bodies().find((candidate) => candidate.id === id)
    const edge = allEdgesOf(body?.geometry).find((candidate) => candidate.id === result.critical.edgeId)
    expect(edge).toBeDefined()
    if (edge === undefined) return

    // Turned by tilt.angleDeg about that edge (capture_view's pose), the base corners off the edge
    // rise, and the centre of mass comes to sit right over the edge: on the point of tipping.
    const pose = tiltPose(edge, result.tilt.angleDeg, new Float64Array(16))
    const ux = edge.toMm[0] - edge.fromMm[0]
    const uy = edge.toMm[1] - edge.fromMm[1]
    const length = Math.hypot(ux, uy)
    const offEdge = (/** @type {number[]} */ point) => Math.abs(((point[0] - edge.fromMm[0]) * uy - (point[1] - edge.fromMm[1]) * ux) / length)
    const far = result.supportPolygonMm.filter((/** @type {number[]} */ point) => offEdge(point) > 1)
    expect(far.length).toBe(2)
    for (const point of far) expect(apply(pose, point)[2]).toBeGreaterThan(10)
    const centre = apply(pose, result.centreOfMassMm)
    expect(offEdge(centre)).toBeCloseTo(0, 2)
    expect(centre[2]).toBeGreaterThan(100)
    // The opposite sign would drive the base into the surface instead.
    const wrong = tiltPose(edge, -result.tilt.angleDeg, new Float64Array(16))
    for (const point of far) expect(apply(wrong, point)[2]).toBeLessThan(-10)
  })

  it('returns no edge id for a part on feet, whose critical edge spans two feet and is no edge of the body', () => {
    const document = createDocument()
    const top = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 10], params: { size: [100, 100, 10] } })
    const feet = [
      [-40, -40],
      [40, -40],
      [40, 40],
      [-40, 40],
    ].map(([x, y]) => create(document, { op: 'primitive.cylinder', positionMm: [x, y, 0], params: { diameter: 10, height: 11 } }))
    const joined = call(document, 'operate', { op: 'boolean.union', operands: [{ id: top }, ...feet.map((foot) => ({ id: foot }))] })
    expect(joined.error).toBeUndefined()
    const table = document.bodies().find((body) => body.op === 'boolean.union')
    const result = call(document, 'analyse_tipping', { ids: [/** @type {string} */ (table?.id)] })
    expect(result.error).toBeUndefined()
    expect(result.verdict).toBe('stands')
    expect(result.critical.edgeId).toBeUndefined()
    expect(result.tilt).toBeUndefined()
    expect(result.summary).not.toMatch(/edge id/i)
  })

  it('lays a cylinder on its side and answers without NaN: on a line it balances and rolls, on a facet it barely stands', () => {
    const document = createDocument()
    const id = create(document, { op: 'primitive.cylinder', positionMm: [0, 0, 0], params: { diameter: 40, height: 100 } })
    const turned = call(document, 'operate', { op: 'transform.rotate', operands: [{ id }], params: { deltaDeg: [0, 90, 0] } })
    expect(turned.error).toBeUndefined()
    const result = call(document, 'analyse_tipping', { ids: [document.bodies()[0].id] })
    expect(result.error).toBeUndefined()
    expect(JSON.stringify(result)).not.toMatch(/NaN/)
    if (result.base === 'line') {
      expect(result.verdict).toBe('balances')
      expect(result.tipAngleDeg).toBeCloseTo(0, 3)
      expect(result.summary).toMatch(/rolls/)
    } else {
      // Lying on one facet of the faceted circle: a narrow strip, a small angle across it.
      expect(result.base).toBe('polygon')
      expect(result.tipAngleDeg).toBeLessThan(10)
    }
  })

  it('says a part whose centre of mass overhangs its base falls, names the edge, and offers no tilt to picture', () => {
    const document = createDocument()
    const foot = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [20, 20, 20] } })
    const arm = create(document, { op: 'primitive.cuboid', positionMm: [90, 0, 20], params: { size: [200, 20, 10] } })
    expect(call(document, 'operate', { op: 'boolean.union', operands: [{ id: foot }, { id: arm }] }).error).toBeUndefined()
    const result = call(document, 'analyse_tipping', { ids: [document.bodies()[0].id] })
    expect(result.verdict).toBe('falls')
    expect(result.tipAngleDeg).toBeLessThan(0)
    expect(result.tipsTowards.words).toBe('towards +X')
    expect(result.summary).toMatch(/^It falls: its centre of mass is 65 mm outside its base/)
    expect(result.tilt).toBeUndefined()
    expect(result.summary).not.toMatch(/capture_view/)
  })

  it('refuses a flat sheet with no height to tip (an open body is the core spec’s, with massPropertiesOf’s sentence)', () => {
    const document = createDocument()
    const sheet = create(document, { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [50, 50, 0.01] } })
    expect(call(document, 'analyse_tipping', { ids: [sheet] }).error).toMatch(/flat sheet/i)
  })

  it('carries the edge-id hand-off into its description, with units on every number', () => {
    const tool = tools.toolsFor('mcp').find((candidate) => candidate.name === 'analyse_tipping')
    expect(tool?.description).toMatch(/capture_view/)
    expect(tool?.description).toMatch(/degrees/)
    expect(tool?.description).toMatch(/kilograms/)
    const masses = /** @type {any} */ (tool?.inputSchema).properties.masses.items.properties
    expect(masses.massKg.description).toMatch(/kilograms/)
    expect(masses.positionMm.description).toMatch(/millimetres/)
  })
})
