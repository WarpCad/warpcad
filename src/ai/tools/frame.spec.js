// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { LIMITS } from './limits.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'

/**
 * `TODO/ai-079` — `analyse_frame`: a thin wrapper over the `core-138` solver. The numbers here are
 * closed forms: a 100 kg load on four legs is 980.665 / 4 = 245.17 N a leg, a symmetric two-bar
 * bracket carries P / (2·sin 45°) in each bar, and Euler's load is π²·E·I / (K·L)².
 */

const tools = createToolRegistry()
const STANDARD_GRAVITY = 9.80665

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input */
const call = (document, input) => /** @type {any} */ (tools.run(makeContext({ document }), 'analyse_frame', input))

/** @param {import('../../core/document.js').WarpDocument} document @param {any} input @returns {string} */
function create(document, input) {
  const result = /** @type {any} */ (tools.run(makeContext({ document }), 'create', input))
  expect(result.error).toBeUndefined()
  return result.applied[0].bodyId
}

/** @param {any} member */
const withoutSection = (member) => {
  const { section: _section, ...rest } = member
  return rest
}

const LEG = { shape: 'circle', diameterMm: 20 }

/** A four-legged stool: legs 400 mm, seat rails 300 mm square, feet pinned, 100 kg shared by the seat corners. */
function stool(/** @type {Record<string, any>} */ legExtra = {}) {
  const corners = [
    [-150, -150],
    [150, -150],
    [150, 150],
    [-150, 150],
  ]
  return {
    nodes: corners.flatMap(([x, y], i) => [
      { id: `foot${i}`, positionMm: [x, y, 0] },
      { id: `top${i}`, positionMm: [x, y, 400] },
    ]),
    members: [
      ...corners.map((_, i) => ({ id: `leg${i}`, start: `foot${i}`, end: `top${i}`, section: LEG, ...legExtra })),
      ...corners.map((_, i) => ({ id: `rail${i}`, start: `top${i}`, end: `top${(i + 1) % 4}`, section: { shape: 'rectangle', widthMm: 15, depthMm: 25 } })),
    ],
    supports: corners.map((_, i) => ({ node: `foot${i}`, restrain: 'pinned' })),
    loads: corners.map((_, i) => ({ node: `top${i}`, weight: { value: 25, unit: 'kg' } })),
  }
}

describe('analyse_frame — the stool', () => {
  it('splits 100 kg into 245 N a leg and gives each leg a buckling margin with its end condition stated', () => {
    const result = call(createDocument(), stool())
    expect(result.error).toBeUndefined()
    const each = (100 * STANDARD_GRAVITY) / 4
    for (let i = 0; i < 4; i += 1) {
      expect(result.reactions[`foot${i}`].forceN.z).toBeCloseTo(each, 1)
      const leg = result.members[`leg${i}`]
      expect(leg.axialN).toBeCloseTo(-each, 1)
      expect(leg.axialState).toBe('compression')
      expect(leg.buckling.endCondition).toBe('pinned-pinned')
      expect(leg.buckling.effectiveLengthFactor).toBe(1)
      expect(leg.buckling.assumed).toMatch(/not given.*pinned-pinned/i)
    }
    // Euler, E = 3250 MPa (PLA), I = π·d⁴/64: P_cr = π²·E·I / L².
    const I = (Math.PI * 20 ** 4) / 64
    const critical = (Math.PI ** 2 * 3250 * I) / 400 ** 2
    expect(result.members.leg0.buckling.criticalLoadN).toBeCloseTo(critical, 0)
    expect(result.members.leg0.buckling.margin).toBeCloseTo(critical / each, 1)
    expect(result.summary).toMatch(/245/)
    expect(result.assumptions.length).toBeGreaterThan(0)
    expect(result.notChecked.length).toBeGreaterThan(0)
  })

  it('a leg free at the top and fixed at the floor buckles at a quarter of the load; fixed at both ends at four times', () => {
    const pinned = call(createDocument(), stool())
    const free = call(createDocument(), stool({ endCondition: 'fixed-free' }))
    const held = call(createDocument(), stool({ endCondition: 'fixed-fixed' }))
    expect(free.members.leg0.buckling.effectiveLengthFactor).toBe(2)
    expect(free.members.leg0.buckling.margin).toBeCloseTo(pinned.members.leg0.buckling.margin / 4, 2)
    expect(held.members.leg0.buckling.margin).toBeCloseTo(pinned.members.leg0.buckling.margin * 4, 1)
    expect(free.members.leg0.buckling.assumed).toMatch(/fixed-free/)
  })

  it('reads a leg’s section from the body it names', () => {
    const document = createDocument()
    const leg = create(document, { op: 'primitive.cylinder', positionMm: [0, 0, 0], params: { diameter: 20, height: 400 } })
    const input = stool()
    input.members = input.members.map((/** @type {any} */ member, /** @type {number} */ i) => (i < 4 ? { ...withoutSection(member), body: leg } : member))
    const result = call(document, input)
    expect(result.error).toBeUndefined()
    const I = (Math.PI * 20 ** 4) / 64
    expect(result.members.leg0.section.source).toBe('body')
    // A faceted cylinder is a little under the true circle (0.6 % in area); the load is still 245 N.
    expect(result.members.leg0.section.areaMm2).toBeCloseTo(Math.PI * 100, -1)
    expect(Math.abs(result.members.leg0.section.secondMomentMm4 / I - 1)).toBeLessThan(0.02)
    expect(result.members.leg0.axialN).toBeCloseTo(-(100 * STANDARD_GRAVITY) / 4, 1)
  })
})

describe('analyse_frame — a two-bar bracket', () => {
  const bracket = () => ({
    plane: 'xz',
    nodes: [
      { id: 'wallA', positionMm: [-100, 0, 0] },
      { id: 'wallB', positionMm: [100, 0, 0] },
      { id: 'tip', positionMm: [0, 0, 100] },
    ],
    members: [
      { id: 'left', start: 'wallA', end: 'tip', kind: 'truss', section: { areaMm2: 100 } },
      { id: 'right', start: 'wallB', end: 'tip', kind: 'truss', section: { areaMm2: 100 } },
    ],
    supports: [
      { node: 'wallA', restrain: 'pinned' },
      { node: 'wallB', restrain: 'pinned' },
    ],
    loads: [{ node: 'tip', forceN: [0, 0, -1000] }],
  })

  it('carries 707 N in compression in each bar and reacts 500 N up at each wall', () => {
    const result = call(createDocument(), bracket())
    expect(result.error).toBeUndefined()
    expect(result.members.left.axialN).toBeCloseTo(-1000 / (2 * Math.SQRT1_2) / 1, 0)
    expect(result.members.right.axialN).toBeCloseTo(-707.1, 0)
    expect(result.reactions.wallA.forceN.z).toBeCloseTo(500, 1)
    expect(result.reactions.wallB.forceN.z).toBeCloseTo(500, 1)
    expect(result.nodes.tip.displacementMm.z).toBeLessThan(0)
  })

  it('states a truss bar’s ends as pinned and gives no buckling margin for a bar in tension', () => {
    const input = bracket()
    input.loads = [{ node: 'tip', forceN: [0, 0, 1000] }]
    const result = call(createDocument(), input)
    expect(result.members.left.axialState).toBe('tension')
    expect(result.members.left.buckling.margin).toBeNull()
    expect(result.members.left.buckling.endCondition).toBe('pinned-pinned')
  })
})

describe('analyse_frame — refusals', () => {
  it('refuses a model with no supports, in a sentence', () => {
    const input = stool()
    input.supports = []
    const result = call(createDocument(), input)
    expect(result.error).toMatch(/no supports/i)
  })

  it('refuses a mechanism and names the loose node', () => {
    const result = call(createDocument(), {
      nodes: [
        { id: 'wall', positionMm: [0, 0, 0] },
        { id: 'tip', positionMm: [100, 0, 0] },
      ],
      members: [{ id: 'bar', start: 'wall', end: 'tip', kind: 'truss', section: { areaMm2: 50 } }],
      supports: [{ node: 'wall', restrain: 'pinned' }],
      loads: [{ node: 'tip', forceN: [0, 0, -10] }],
    })
    expect(result.error).toMatch(/mechanism/i)
    expect(result.error).toMatch(/tip/)
  })

  it('refuses a member that names a body that is not there', () => {
    const input = stool()
    input.members[0] = { ...withoutSection(input.members[0]), body: 'cylinder-nope-1' }
    const result = call(createDocument(), input)
    expect(result.error).toMatch(/leg0/)
    expect(result.error).toMatch(/cylinder-nope-1/)
  })

  it('refuses a member with neither a body nor a section', () => {
    const input = stool()
    input.members[0] = withoutSection(input.members[0])
    expect(call(createDocument(), input).error).toMatch(/leg0.*body.*section/i)
  })

  it('refuses an end condition that is not one of the four, at the schema', () => {
    const result = call(createDocument(), stool({ endCondition: 'glued' }))
    expect(result.error).toBeDefined()
    expect(result.applied).toBeUndefined()
  })

  it('refuses more nodes than the cap, and more members than the cap, and says so', () => {
    const nodes = Array.from({ length: LIMITS.frameNodes + 1 }, (_, i) => ({ id: `n${i}`, positionMm: [i, 0, 0] }))
    const tooManyNodes = call(createDocument(), { nodes, members: [], supports: [] })
    expect(tooManyNodes.error).toMatch(new RegExp(`at most ${LIMITS.frameNodes} nodes`))
    const members = Array.from({ length: LIMITS.frameMembers + 1 }, (_, i) => ({ id: `m${i}`, start: 'n0', end: 'n1', section: { areaMm2: 1 } }))
    const tooManyMembers = call(createDocument(), { nodes: nodes.slice(0, 2), members, supports: [] })
    expect(tooManyMembers.error).toMatch(new RegExp(`at most ${LIMITS.frameMembers} members`))
  })

  it('writes nothing to the document', () => {
    const document = createDocument()
    const before = document.entries.length
    call(document, stool())
    expect(document.entries.length).toBe(before)
  })
})

describe('analyse_frame — the closed findings it re-runs', () => {
  it('ai-053: every schema description whose name carries a unit names that unit', () => {
    const tool = tools.toolsFor('mcp').find((entry) => entry.name === 'analyse_frame')
    /** @type {string[]} */
    const bad = []
    /** @param {any} schema @param {string} path */
    const walk = (schema, path) => {
      if (schema?.properties) for (const [key, child] of Object.entries(schema.properties)) walk(child, key)
      if (schema?.items?.properties) walk(schema.items, '')
      const unit = /Mm4$/.test(path) ? /mm⁴/ : /Mm2$/.test(path) ? /square millimetres/ : /Mm$/.test(path) ? /millimetres/ : /N$/.test(path) ? /newtons/ : undefined
      if (unit !== undefined && !unit.test(schema?.description ?? '')) bad.push(path)
    }
    walk(/** @type {any} */ (tool).inputSchema, '')
    expect(bad).toEqual([])
  })

  it('ai-050: the tool is listed on every transport, WebMCP included', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp', 'webmcp'])) {
      expect(tools.toolsFor(transport).map((entry) => entry.name)).toContain('analyse_frame')
    }
  })
})
