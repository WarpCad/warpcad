// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { LOCAL } from '../../core/__fixtures__/piScenes.js'
import { createDocument } from '../../core/document.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry, toStrictWire } from './index.js'
import { STRICT_UNSUPPORTED, keywordsOf } from './schema.js'

/**
 * `TODO/FIND-ai-046`: `set_params`, a direct size edit of a placed body, through the same
 * `paramEditRecord` + `reviseRecords` the Inspector's Parameters section uses.
 */

const tools = createToolRegistry()

/**
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {string} name
 * @param {any} input
 * @param {{ origin?: string }} [options]
 * @returns {any}
 */
function run(document, name, input, options = {}) {
  return tools.run(makeContext({ document, ...options }), name, input)
}

/** A 20 mm cube with a small one snapped on top, so a resize has a dependent to carry. */
function tower() {
  const document = createDocument()
  document.append({ id: 'base-1', op: 'primitive.cuboid', name: 'Base 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, LOCAL)
  document.append({ id: 'top-1', op: 'primitive.cuboid', name: 'Top 1', params: { size: [6, 6, 6], center: [100, 0, 3] } }, LOCAL)
  document.append(
    { id: 'snap-1', op: 'group.snap', target: 'top-1', operands: ['base-1'], supersedes: 'top-1', params: { axes: 'z', orientation: 'outside+', deltaMm: 0 } },
    LOCAL,
  )
  return document
}

/**
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {string} id
 * @returns {number[]}
 */
const sizeOf = (document, id) => /** @type {number[]} */ (run(document, 'describe_scene', {}).bodies.find((/** @type {any} */ body) => body.id === id).sizeMm)

describe('set_params', () => {
  it('is a write tool over ai and mcp, with a strict-wire schema and a rationale', () => {
    for (const transport of /** @type {const} */ (['ai', 'mcp'])) {
      expect(tools.toolsFor(transport).map((tool) => tool.name)).toContain('set_params')
    }
    const tool = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'set_params'))
    const wire = /** @type {any} */ (toStrictWire(tool.inputSchema))
    for (const keyword of STRICT_UNSUPPORTED) expect(keywordsOf(wire).has(keyword), keyword).toBe(false)
    expect('rationale' in tool.inputSchema.properties).toBe(true)
    expect(tool.inputSchema.required).not.toContain('rationale')
  })

  it("changes a box's width, the geometry rebuilds, and the snapped body follows", () => {
    const document = tower()
    const topBefore = run(document, 'describe_body', { id: 'top-1' }).positionMm
    const result = run(document, 'set_params', { id: 'base-1', params: [{ name: 'size', value: [30, 20, 40] }] })
    expect(result.error).toBeUndefined()
    expect(result.edited).toMatchObject({ id: 'base-1', params: { size: [30, 20, 40] } })
    expect(sizeOf(document, 'base-1')).toEqual([30, 20, 40])
    expect(run(document, 'describe_body', { id: 'top-1' }).positionMm).not.toEqual(topBefore)
    expect(result.scene.count).toBe(2)
  })

  it('writes as the AI, so the user’s own undo stack is untouched', () => {
    const document = tower()
    const undoTop = document.pendingUndo()
    run(document, 'set_params', { id: 'base-1', params: [{ name: 'size', value: [30, 20, 20] }], rationale: 'wider base' }, { origin: 'mcp' })
    expect(document.pendingUndo()).toBe(undoTop)
    expect(sizeOf(document, 'base-1')).toEqual([30, 20, 20])
  })

  it('refuses a local origin outright', () => {
    expect(() => run(tower(), 'set_params', { id: 'base-1', params: [{ name: 'size', value: [30, 20, 20] }] }, { origin: 'local' })).toThrow(/local/)
  })

  it('refuses an unknown parameter name, listing the real ones, and changes nothing', () => {
    const document = tower()
    const before = JSON.stringify(document.entries)
    const result = run(document, 'set_params', { id: 'base-1', params: [{ name: 'width', value: 30 }] })
    expect(result.error).toMatch(/no parameter "width"/)
    expect(result.error).toMatch(/size/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('refuses a value the op rejects, and changes nothing', () => {
    const document = tower()
    const before = JSON.stringify(document.entries)
    expect(run(document, 'set_params', { id: 'base-1', params: [{ name: 'size', value: [0, 20, 20] }] }).error).toBeDefined()
    expect(run(document, 'set_params', { id: 'base-1', params: [{ name: 'size', value: 'big' }] }).error).toBeDefined()
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('refuses a parameter bound to a variable, pointing at the variable', () => {
    const document = tower()
    run(document, 'define_variable', { name: 'h', kind: 'number', value: 20, unit: 'mm' })
    run(document, 'bind_param', { id: 'base-1', path: 'size.2', name: 'h' })
    const before = JSON.stringify(document.entries)
    const result = run(document, 'set_params', { id: 'base-1', params: [{ name: 'size', value: [30, 20, 30] }] })
    expect(result.error).toMatch(/bound to "h"/)
    expect(result.error).toMatch(/set_variable/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('refuses an id that is not a body on screen, and a body built from operands', () => {
    const document = tower()
    expect(run(document, 'set_params', { id: 'nope-9', params: [{ name: 'size', value: [1, 1, 1] }] }).error).toBeDefined()
    const merged = run(document, 'operate', { op: 'boolean.union', operands: [{ id: 'base-1' }, { id: 'top-1' }] })
    const result = run(document, 'set_params', { id: merged.applied[0].bodyId, params: [{ name: 'size', value: [1, 1, 1] }] })
    expect(result.error).toMatch(/cannot be rebuilt/)
  })

  it('edits one part of a group by name', () => {
    const document = tower()
    const grouped = run(document, 'operate', { op: 'group.merge', operands: [{ id: 'base-1' }, { id: 'top-1' }] })
    const groupId = grouped.applied[0].bodyId
    const parts = run(document, 'describe_body', { id: groupId }).parts
    const name = parts[0].name ?? parts[0]
    const result = run(document, 'set_params', { id: groupId, part: name, params: [{ name: 'size', value: [25, 20, 20] }] })
    expect(result.error).toBeUndefined()
    expect(result.edited.part).toBe(name)
  })
})

/** `TODO/ai-054`: the settings a gear's Inspector offers that its record omits. */
describe('set_params on settings a record omits', () => {
  /**
   * One body of `op`, dropped from the Library with nothing changed.
   *
   * @param {string} op
   * @returns {{ document: import('../../core/document.js').WarpDocument, id: string }}
   */
  function dropped(op) {
    const document = createDocument()
    const made = run(document, 'create', { op, positionMm: [0, 0, 0], params: {} })
    expect(made.error).toBeUndefined()
    return { document, id: document.bodies()[0].id }
  }

  /**
   * @param {import('../../core/document.js').WarpDocument} document
   * @param {string} id
   * @param {Record<string, any>} changes
   * @returns {any}
   */
  const set = (document, id, changes) =>
    run(document, 'set_params', { id, params: Object.entries(changes).map(([name, value]) => ({ name, value })) })

  /**
   * @param {import('../../core/document.js').WarpDocument} document
   * @param {string} id
   * @returns {Record<string, any>}
   */
  const paramsOf = (document, id) => run(document, 'describe_body', { id }).params

  it('turns a dropped spur gear into a grooved herringbone, one setting at a time', () => {
    const { document, id } = dropped('gear.spur')
    for (const change of [{ herringbone: true }, { handedness: 'left' }, { grooveMm: 2 }]) {
      expect(set(document, id, change).error, Object.keys(change)[0]).toBeUndefined()
    }
    expect(paramsOf(document, id)).toMatchObject({ herringbone: true, handedness: 'left', grooveMm: 2 })
  })

  it('creates a grooved herringbone outright', () => {
    const document = createDocument()
    const made = run(document, 'create', { op: 'gear.spur', positionMm: [0, 0, 0], params: { herringbone: true, grooveMm: 2 } })
    expect(made.error).toBeUndefined()
    expect(paramsOf(document, document.bodies()[0].id)).toMatchObject({ herringbone: true, grooveMm: 2 })
  })

  it('takes the herringbone and its groove in one call', () => {
    const { document, id } = dropped('gear.spur')
    expect(set(document, id, { grooveMm: 2, herringbone: true }).error).toBeUndefined()
    expect(paramsOf(document, id)).toMatchObject({ herringbone: true, grooveMm: 2 })
  })

  it('removes the groove when herringbone is switched off, as the Inspector does', () => {
    const { document, id } = dropped('gear.spur')
    set(document, id, { herringbone: true, grooveMm: 2 })
    expect(set(document, id, { herringbone: false }).error).toBeUndefined()
    expect(paramsOf(document, id).herringbone).toBe(false)
    expect(paramsOf(document, id)).not.toHaveProperty('grooveMm')
  })

  it('refuses a groove without a herringbone, saying what to set, and changes nothing', () => {
    const { document, id } = dropped('gear.spur')
    const before = JSON.stringify(document.entries)
    expect(set(document, id, { grooveMm: 2 }).error).toMatch(/set herringbone: true/)
    expect(set(document, id, { herringbone: false, grooveMm: 2 }).error).toMatch(/set herringbone: true/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('refuses a groove too narrow or too wide, and a hand that is not one, and changes nothing', () => {
    const { document, id } = dropped('gear.spur')
    set(document, id, { herringbone: true })
    const before = JSON.stringify(document.entries)
    expect(set(document, id, { grooveMm: 0 }).error).toMatch(/grooveMm/)
    expect(set(document, id, { grooveMm: 4 }).error).toMatch(/less than half/)
    expect(set(document, id, { handedness: 'up' }).error).toMatch(/not one of/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('lets a ring gear turn herringbone but never take a groove', () => {
    const { document, id } = dropped('gear.ring')
    expect(set(document, id, { herringbone: true }).error).toBeUndefined()
    const result = set(document, id, { grooveMm: 2 })
    expect(result.error).toMatch(/no parameter "grooveMm"/)
    expect(result.error).toMatch(/herringbone/)
  })

  it('reaches a thread’s own pitch, and the size follows as Custom', () => {
    const { document, id } = dropped('thread.rod')
    expect(set(document, id, { pitchMm: 1.25 }).error).toBeUndefined()
    expect(paramsOf(document, id)).toMatchObject({ size: 'custom', pitchMm: 1.25 })
  })

  it('still changes a screw’s clear length, which only a record that has one lists', () => {
    const document = createDocument()
    document.append({ id: 'screw-1', op: 'hardware.screw', name: 'Screw 1', params: { spec: 'm4', length: 10, clearLength: 5 } }, LOCAL)
    expect(set(document, 'screw-1', { clearLength: 8 }).error).toBeUndefined()
    expect(paramsOf(document, 'screw-1').clearLength).toBe(8)
    expect(set(document, 'screw-1', { clearLength: -1 }).error).toMatch(/clearLength/)
  })

  it('rounds a dropped cube’s corners', () => {
    const { document, id } = dropped('primitive.cuboid')
    expect(set(document, id, { roundRadius: 2 }).error).toBeUndefined()
    expect(paramsOf(document, id).roundRadius).toBe(2)
  })
})

/** `TODO/ai-055`: a gear's **Shaft & hub** features, objects mostly, and `null` to remove one. */
describe('set_params on a gear’s Shaft & hub features', () => {
  /** @param {string} op */
  function dropped(op) {
    const document = createDocument()
    expect(run(document, 'create', { op, positionMm: [0, 0, 0], params: {} }).error).toBeUndefined()
    return { document, id: document.bodies()[0].id }
  }

  /**
   * @param {import('../../core/document.js').WarpDocument} document
   * @param {string} id
   * @param {Record<string, any>} changes
   * @returns {any}
   */
  const set = (document, id, changes) =>
    run(document, 'set_params', { id, params: Object.entries(changes).map(([name, value]) => ({ name, value })) })

  /**
   * @param {import('../../core/document.js').WarpDocument} document
   * @param {string} id
   * @returns {Record<string, any>}
   */
  const paramsOf = (document, id) => run(document, 'describe_body', { id }).params

  const HUB = { diameterMm: 20, lengthMm: 10 }

  it('adds a hub, then a set screw through it, then removes both', () => {
    const { document, id } = dropped('gear.spur')
    const bare = sizeOf(document, id)[2]
    expect(set(document, id, { hub: HUB }).error).toBeUndefined()
    expect(sizeOf(document, id)[2]).toBeCloseTo(bare + 10, 6)
    expect(set(document, id, { setScrew: { spec: 'm3' } }).error).toBeUndefined()
    expect(paramsOf(document, id)).toMatchObject({ hub: HUB, setScrew: { spec: 'm3' } })

    const removed = set(document, id, { setScrew: null })
    expect(removed.error).toBeUndefined()
    // The reply says what was asked, `null` included.
    expect(removed.edited.params).toEqual({ setScrew: null })
    expect(paramsOf(document, id)).not.toHaveProperty('setScrew')
    expect(set(document, id, { hub: null }).error).toBeUndefined()
    expect(paramsOf(document, id)).not.toHaveProperty('hub')
    expect(sizeOf(document, id)[2]).toBeCloseTo(bare, 6)
  })

  it('takes every feature a spur gear has, one kind of value at a time', () => {
    const { document, id } = dropped('gear.spur')
    for (const change of [
      { boreFit: 'close' },
      { boreAngleDeg: 30 },
      { dFlatMm: 1 },
      { keywayMm: { width: 2, depth: 1 } },
      { nutTrap: { spec: 'm8', shape: 'hex', side: 'top', fit: 'loose', depthMm: 3 } },
      { lighteningHoles: { count: 4, diameterMm: 6, onRadiusMm: 14 } },
    ]) {
      expect(set(document, id, change).error, Object.keys(change)[0]).toBeUndefined()
      expect(paramsOf(document, id)).toMatchObject(change)
    }
  })

  it('removes a hub and its set screw in one call, and calls removing an absent feature unchanged', () => {
    const { document, id } = dropped('gear.spur')
    expect(set(document, id, { hub: HUB, setScrew: { spec: 'm3' } }).error).toBeUndefined()
    expect(set(document, id, { hub: null, setScrew: null }).error).toBeUndefined()
    expect(paramsOf(document, id)).not.toHaveProperty('hub')
    const before = JSON.stringify(document.entries)
    expect(set(document, id, { keywayMm: null }).edited.unchanged).toBe(true)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('gives a bevel gear a hub and a set screw, and refuses it lightening holes', () => {
    const { document, id } = dropped('gear.bevel')
    expect(set(document, id, { hub: HUB, setScrew: { spec: 'm3' } }).error).toBeUndefined()
    const before = JSON.stringify(document.entries)
    const result = set(document, id, { lighteningHoles: { count: 4, diameterMm: 4, onRadiusMm: 10 } })
    expect(result.error).toMatch(/no parameter "lighteningHoles"/)
    expect(result.error).toMatch(/setScrew/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('refuses a value the recipe refuses, saying why, and changes nothing', () => {
    const { document, id } = dropped('gear.spur')
    const before = JSON.stringify(document.entries)
    expect(set(document, id, { setScrew: { spec: 'm3' } }).error).toMatch(/needs a hub/)
    expect(set(document, id, { hub: { diameterMm: 200, lengthMm: 10 } }).error).toMatch(/hub\.diameterMm/)
    // A shape another feature has is still judged as this one's.
    expect(set(document, id, { hub: { spec: 'm3' } }).error).toMatch(/hub\.spec is not one of/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('refuses to remove a hub a set screw still goes through', () => {
    const { document, id } = dropped('gear.spur')
    set(document, id, { hub: HUB, setScrew: { spec: 'm3' } })
    const before = JSON.stringify(document.entries)
    expect(set(document, id, { hub: null }).error).toMatch(/needs a hub/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })

  it('names the wrong or missing field of a feature, not just the shape', () => {
    const { document, id } = dropped('gear.spur')
    const result = set(document, id, { hub: { diameter: 20, lengthMm: 10 } })
    expect(result.error).toBe('invalid input')
    const wrong = result.reason
    expect(wrong).toMatch(/input\.params\[0\]\.value has unknown field "diameter"/)
    expect(wrong).toMatch(/diameterMm is required/)
    expect(wrong).toMatch(/for hub/)
  })

  it('refuses null for a setting that cannot be removed, saying which can', () => {
    const { document, id } = dropped('gear.spur')
    const before = JSON.stringify(document.entries)
    const result = set(document, id, { teeth: null })
    expect(result.error).toMatch(/teeth cannot be removed/)
    expect(result.error).toMatch(/hub/)
    expect(JSON.stringify(document.entries)).toBe(before)
    const cube = dropped('primitive.cuboid')
    expect(set(cube.document, cube.id, { size: null }).error).toMatch(/size cannot be removed/)
  })
})
