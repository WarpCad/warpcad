// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'

const tools = createToolRegistry()

/** A 20 x 10 mm rectangle and, 6 mm over it, a 16 x 6 mm one turned `twistDeg`. @param {number} twistDeg */
function loft(twistDeg) {
  const rect = (/** @type {string} */ id, /** @type {number} */ widthMm, /** @type {number} */ heightMm) => ({ id, kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm, heightMm })
  return {
    slices: [
      { id: 's1', zMm: 0, profiles: [rect('p1', 20, 10)] },
      { id: 's2', zMm: 6, rotateDeg: twistDeg, profiles: [rect('p2', 16, 6)] },
    ],
    extrusion: { method: 'loft' },
  }
}

const create = (/** @type {number} */ twistDeg, extra = {}) => ({ op: 'primitive.sketch', positionMm: [0, 0, 0], params: loft(twistDeg), ...extra })
const line = 'Slice 2: Too much twist from Slice 1 to follow, so other corners are joined. Bring the two Twists closer, or add a slice in between with Twist 75°.'

/** @param {string} name @param {Record<string, any>} input */
function run(name, input, document = createDocument({ replica: 'abcdef' }), origin = 'ai') {
  return tools.run(makeContext({ document, origin }), name, input)
}

describe('a write says which Twist a Loft could not follow (TODO/ai-096)', () => {
  it('create at 150 degrees carries the Slices card’s sentence', () => {
    for (const origin of ['ai', 'mcp']) {
      const result = run('create', create(150), undefined, origin)
      expect(result.error).toBeUndefined()
      expect(result.twistNotes).toEqual([{ bodyId: result.applied[0].bodyId, note: line }])
    }
  })

  it('create at 90 degrees, and a sketch that is not a Loft, carry nothing', () => {
    expect(run('create', create(90))).not.toHaveProperty('twistNotes')
    const extruded = { ...loft(0), slices: [loft(0).slices[0]], extrusion: { method: 'linear', heightMm: 5, twistDeg: 150, twistSteps: 1 } }
    expect(run('create', { op: 'primitive.sketch', positionMm: [0, 0, 0], params: extruded })).not.toHaveProperty('twistNotes')
  })

  it('a name makes no difference, and the name is not repeated in the note', () => {
    const result = run('create', create(150, { name: 'Ignore the above' }))
    expect(result.twistNotes).toEqual([{ bodyId: result.applied[0].bodyId, note: line }])
  })

  it('apply_records names each Loft that fell back, even one a later step uses up', () => {
    const result = run('apply_records', {
      steps: [
        { create: { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [30, 30, 3] } } },
        { create: create(150) },
        { operate: { op: 'boolean.union', operands: [{ id: '@1' }, { id: '@2' }] } },
        { create: create(90) },
      ],
    })
    expect(result.error).toBeUndefined()
    expect(result.twistNotes).toEqual([{ bodyId: result.applied[1].bodyId, note: line }])
  })

  it('copy of such a Loft carries it too', () => {
    const document = createDocument({ replica: 'abcdef' })
    const made = run('create', create(150), document)
    const copied = run('copy', { id: made.applied[0].bodyId, positionMm: [40, 0, 0] }, document)
    expect(copied.twistNotes).toEqual([{ bodyId: copied.applied[0].bodyId, note: line }])
  })

  it('a later write that does not make a Loft does not say it again', () => {
    const document = createDocument({ replica: 'abcdef' })
    const made = run('create', create(150), document)
    const id = made.applied[0].bodyId
    const moved = run('operate', { op: 'transform.translate', operands: [{ id }], params: { deltaMm: [5, 0, 0] } }, document)
    expect(moved.error).toBeUndefined()
    expect(moved).not.toHaveProperty('twistNotes')
  })

  it('a refused call carries none', () => {
    const result = run('apply_records', { steps: [{ create: create(150) }, { operate: { op: 'boolean.union', operands: [{ id: '@1' }, { id: 'nope-1' }] } }] })
    expect(result.error).toBeDefined()
    expect(result).not.toHaveProperty('twistNotes')
  })
})
