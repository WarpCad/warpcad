// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry, toStrictWire } from './index.js'
import { STRICT_UNSUPPORTED, keywordsOf } from './schema.js'

/**
 * `TODO/FIND-ai-060`: `set_condition`, the Inspector's Condition row for an agent.
 */

const tools = createToolRegistry()
const LOCAL = { origin: 'local' }

/** @param {import('../../core/document.js').WarpDocument} document @param {string} name @param {any} input @param {string} [origin] */
function run(document, name, input, origin = 'ai') {
  return /** @type {any} */ (tools.run(makeContext({ document, origin }), name, input))
}

/** A case with one port cut per Pi: two cutters, two subtracts, and the `piModel` choice. */
function perOptionCuts() {
  const document = createDocument()
  /** @param {string} id @param {string} name @param {number[]} size @param {number[]} center */
  const cuboid = (id, name, size, center) => document.append({ id, op: 'primitive.cuboid', name, params: { size, center } }, LOCAL)
  cuboid('case-1', 'Case', [60, 40, 20], [0, 0, 10])
  cuboid('usbc-1', 'USB-C', [10, 10, 5], [-15, -20, 10])
  document.append({ id: 'cut-4', op: 'boolean.subtract', operands: ['case-1', 'usbc-1'], consumes: ['case-1', 'usbc-1'] }, LOCAL)
  cuboid('micro-1', 'Micro USB', [8, 10, 4], [15, -20, 10])
  document.append({ id: 'cut-3', op: 'boolean.subtract', operands: ['cut-4', 'micro-1'], consumes: ['cut-4', 'micro-1'] }, LOCAL)
  const defined = run(document, 'define_variable', {
    name: 'piModel',
    kind: 'enum',
    value: 4,
    options: [
      { value: 3, label: 'Pi 3' },
      { value: 4, label: 'Pi 4' },
    ],
  })
  expect(defined.error).toBeUndefined()
  return document
}

const PI4 = { ids: ['cut-4'], when: { var: 'piModel', in: [4] } }
const PI3 = { ids: ['cut-3'], when: { var: 'piModel', in: [3] } }

/** @param {import('../../core/document.js').WarpDocument} document */
const rows = (document) => run(document, 'get_timeline', {}).rows

describe('set_condition', () => {
  it('is a write tool on the ai and mcp transports, with a strict-wire schema', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp'])) expect(tools.toolsFor(transport).map((tool) => tool.name)).toContain('set_condition')
    const tool = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'set_condition'))
    expect(tool.inputSchema.required).toEqual(['ids', 'when'])
    const wire = /** @type {any} */ (toStrictWire(tool.inputSchema))
    for (const keyword of STRICT_UNSUPPORTED) expect(keywordsOf(wire).has(keyword), keyword).toBe(false)
  })

  it.each(['ai', 'mcp'])('gives one project a cut per option, with no broken row at any value (%s)', (origin) => {
    const document = perOptionCuts()
    expect(run(document, 'set_condition', PI4, origin).error).toBeUndefined()
    expect(run(document, 'set_condition', PI3, origin).error).toBeUndefined()
    for (const value of [3, 4, 3]) {
      expect(run(document, 'set_variable', { name: 'piModel', value }, origin).breakages).toEqual([])
      expect(rows(document).filter((/** @type {any} */ row) => row.broken !== null)).toEqual([])
      // The cutter of the switched-off cut is used up with it, not left standing in the scene.
      expect(document.bodies()).toHaveLength(1)
    }
  })

  it('reports the condition in get_timeline and describe_step, and which rows it is leaving out', () => {
    const document = perOptionCuts()
    run(document, 'set_condition', PI3)
    const cut = rows(document).find((/** @type {any} */ row) => row.id === 'cut-3')
    expect(cut).toMatchObject({ when: { var: 'piModel', in: [3] }, condition: 'Only when piModel is Pi 3', excludedByCondition: true })
    expect(run(document, 'describe_step', { id: 'cut-3' })).toMatchObject({ when: { var: 'piModel', in: [3] }, excludedByCondition: true })
    const plain = rows(document).find((/** @type {any} */ row) => row.id === 'case-1')
    expect(plain).not.toHaveProperty('when')
    expect(plain).not.toHaveProperty('excludedByCondition')
  })

  it('removes a condition with when: null', () => {
    const document = perOptionCuts()
    run(document, 'set_condition', PI3)
    const result = run(document, 'set_condition', { ids: ['cut-3'], when: null })
    expect(result.error).toBeUndefined()
    expect(document.recordOf('cut-3')).not.toHaveProperty('when')
    expect(rows(document).some((/** @type {any} */ row) => 'when' in row)).toBe(false)
  })

  it.each([
    [{ ids: [], when: null }, /at least one/],
    [{ ids: ['nope'], when: null }, /no step "nope"/],
    [{ ids: ['cut-3'], when: { var: 'nothing', in: [1] } }, /"nothing" is not defined/],
    [{ ids: ['cut-3'], when: { var: 'piModel', in: [7] } }, /7 is not one of/],
    [{ ids: ['cut-3'], when: { var: 'piModel', in: [] } }, /at least one value/],
    // The cutter alone: the cut that uses it would break.
    [{ ids: ['micro-1'], when: { var: 'piModel', in: [3] } }, /needs Micro USB/],
  ])('refuses %j, changing nothing', (input, message) => {
    const document = perOptionCuts()
    const before = document.records
    expect(run(document, 'set_condition', input).error).toMatch(message)
    expect(document.records).toEqual(before)
  })
})
