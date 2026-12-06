// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { createDocument } from '../../core/document.js'
import { calcSnap, mirrorRotationDeg, volumeOf } from '../../core/kernel/group.js'
import { registry } from '../../core/kernel/registry.js'
import { recordsForDrop } from '../../core/library.js'
import { rotateRecord, translateRecord } from '../../core/transform.js'
import { fakeRegistry } from './__fixtures__/fakeRegistry.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'
import { NOT_OFFERED, OPERATIONS, operableOps } from './operate.js'
import { checkInput } from './schema.js'

const LOCAL = { origin: 'local' }

/**
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {string} op
 * @param {{ x: number, y: number }} pointMm
 * @param {Record<string, any>} [overrides]
 * @returns {string}
 */
function place(document, op, pointMm, overrides = {}) {
  const records = recordsForDrop(op, pointMm, document, overrides)
  document.appendAll(records, LOCAL)
  return /** @type {string} */ (records[0].id)
}

/**
 * @param {number} count
 * @returns {{ document: import('../../core/document.js').WarpDocument, ids: string[] }}
 */
function cubes(count) {
  const document = createDocument({ replica: 'abcdef' })
  const ids = Array.from({ length: count }, (_, index) => place(document, 'primitive.cuboid', { x: index * 15, y: 0 }, { size: [20, 20, 20] }))
  return { document, ids }
}

describe('operableOps — operations are their own list', () => {
  it('offers only ops the registry has, each needing at least one operand', () => {
    const ops = operableOps(registry)
    expect(ops).toEqual(Object.keys(OPERATIONS).sort())
    for (const op of ops) expect(registry[op]?.operandCount, op).not.toBe(0)
  })

  it('accounts for every operation in the registry: offered, or not offered with a stated reason — never both, never neither', () => {
    for (const [op, entry] of Object.entries(registry)) {
      if (entry.operandCount === 0) continue
      const offered = op in OPERATIONS
      const declined = op in NOT_OFFERED
      expect(offered !== declined, `${op} must be in exactly one of OPERATIONS / NOT_OFFERED`).toBe(true)
      if (declined) expect(NOT_OFFERED[op].length, op).toBeGreaterThan(10)
    }
    for (const op of Object.keys(NOT_OFFERED)) expect(registry[op], op).toBeDefined()
  })

  it('points the recolour op at its own tool, set_color (TODO/ai-056)', () => {
    expect(NOT_OFFERED['style.recolor']).toMatch(/set_color/)
  })

  it('offers only the mapped ops a fake registry has', () => {
    expect(operableOps(fakeRegistry)).toEqual(['boolean.subtract', 'transform.translate'])
  })
})

describe('operand-count refusals — the same acceptsOperandCount the toolbar uses', () => {
  const tools = createToolRegistry()

  /** @type {Array<[string, Record<string, any>, number[], number[]]>} */
  const classes = [
    // op, params, accepted counts, refused counts
    ['boolean.subtract', {}, [2, 3], [0, 1]],
    ['boolean.union', {}, [2, 3], [0, 1]],
    ['modify.enlarge', { deltaMm: [1, 1, 1] }, [1], [0, 2, 3]],
    ['modify.offset', { distanceMm: 0.2 }, [1], [0, 2, 3]],
    ['transform.translate', { deltaMm: [0, 0, 5] }, [1], [0, 2, 3]],
  ]

  for (const [op, params, accepted, refused] of classes) {
    for (const count of refused) {
      it(`${op} refuses ${count} operand(s) by name and changes nothing`, () => {
        const { document, ids } = cubes(3)
        const before = JSON.stringify(document.entries)
        const result = /** @type {any} */ (
          tools.run(makeContext({ document }), 'operate', { op, operands: ids.slice(0, count).map((id) => ({ id })), params })
        )
        expect(result.error).toBeDefined()
        expect(result.reason).toMatch(new RegExp(`${op.replace('.', '\\.')} needs ${registry[op].operandCount === '2+' ? '2 or more' : 'exactly 1'} operand`))
        expect(JSON.stringify(document.entries)).toBe(before)
      })
    }
    for (const count of accepted) {
      it(`${op} accepts ${count} operand(s)`, () => {
        const { document, ids } = cubes(3)
        const result = /** @type {any} */ (
          tools.run(makeContext({ document }), 'operate', { op, operands: ids.slice(0, count).map((id) => ({ id })), params })
        )
        expect(result.error).toBeUndefined()
      })
    }
  }

  it('refuses a creation op — operate never creates (the zero-operand class)', () => {
    const { document } = cubes(1)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'primitive.cuboid', operands: [] }))
    expect(result.reason).toMatch(/input\.op must be one of/)
  })
})

describe('operand ids — only ids the document issued, for bodies that are on screen', () => {
  const tools = createToolRegistry()

  it('refuses an unknown id', () => {
    const { document, ids } = cubes(1)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'boolean.subtract', operands: [{ id: ids[0] }, { id: 'sphere-abcdef-42' }] }))
    expect(result.reason).toMatch(/sphere-abcdef-42/)
    expect(result.reason).toMatch(/no body/)
  })

  it('refuses a body whose row is suppressed', () => {
    const { document, ids } = cubes(2)
    document.setSuppressed(ids[1], true, LOCAL)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'boolean.subtract', operands: [{ id: ids[0] }, { id: ids[1] }] }))
    expect(result.reason).toMatch(new RegExp(`${ids[1]}.*not a body on screen`))
  })

  it('refuses a body that only exists past the rollback marker', () => {
    const { document, ids } = cubes(3)
    document.rollBackTo(ids[1], LOCAL)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'boolean.subtract', operands: [{ id: ids[0] }, { id: ids[2] }] }))
    expect(result.reason).toMatch(new RegExp(`${ids[2]}.*not a body on screen`))
  })

  it('refuses a body an earlier boolean consumed', () => {
    const { document, ids } = cubes(3)
    const ctx = makeContext({ document })
    tools.run(ctx, 'operate', { op: 'boolean.union', operands: [{ id: ids[0] }, { id: ids[1] }] })
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'boolean.subtract', operands: [{ id: ids[2] }, { id: ids[0] }] }))
    expect(result.reason).toMatch(new RegExp(`${ids[0]}.*not a body on screen`))
  })

  it('refuses the same body named twice', () => {
    const { document, ids } = cubes(1)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'boolean.union', operands: [{ id: ids[0] }, { id: ids[0] }] }))
    expect(result.reason).toMatch(/twice/)
  })

  it('refuses a part address on an op that cannot take one, by name', () => {
    const { document, ids } = cubes(1)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'modify.enlarge', operands: [{ id: ids[0], pieces: 'head' }], params: { deltaMm: [1, 1, 1] } }))
    expect(result.reason).toMatch(/modify\.enlarge.*part/)
  })

  it('subtracts just a bolt’s tap when the operand names it, as the toolbar’s drilled-in selection does', () => {
    const document = createDocument({ replica: 'abcdef' })
    const plate = place(document, 'primitive.cuboid', { x: 0, y: 0 }, { size: [40, 40, 6] })
    const bolt = place(document, 'hardware.bolt', { x: 0, y: 0 })
    // A placed composite's current record is its drop translate, not the recipe record.
    const boltTerminal = /** @type {string} */ (document.currentIdOf(bolt))
    expect(boltTerminal).not.toBe(bolt)
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'operate', { op: 'boolean.subtract', operands: [{ id: plate }, { id: bolt, pieces: 'tap' }] })
    )
    expect(result.error).toBeUndefined()
    const record = document.entries.at(-1)?.record
    expect(record?.target).toBe(plate)
    expect(record?.operands).toEqual([{ id: boltTerminal, pieces: 'tap' }])
    expect(record?.consumes).toEqual([plate, boltTerminal])
  })

  it('subtracting a Pi’s hole1 leaves the Pi, so the next call can drill hole2 with it (TODO/core-064)', () => {
    const document = createDocument({ replica: 'abcdef' })
    const plate = place(document, 'primitive.cuboid', { x: 30, y: 30 }, { size: [100, 80, 2] })
    const pi = place(document, 'raspberrypi.bplus', { x: 0, y: 0 })
    const context = makeContext({ document })
    for (const hole of ['hole1', 'hole2']) {
      const base = /** @type {string} */ (document.currentIdOf(plate))
      const piTerminal = /** @type {string} */ (document.currentIdOf(pi))
      const result = /** @type {any} */ (
        tools.run(context, 'operate', { op: 'boolean.subtract', operands: [{ id: document.rootOf(base) ?? base }, { id: pi, pieces: hole }] })
      )
      expect(result.error, hole).toBeUndefined()
      const record = document.entries.at(-1)?.record
      expect(record?.operands).toEqual([{ id: piTerminal, pieces: hole }])
      expect(record?.consumes).toEqual([base])
      expect(document.bodies().map((body) => body.id)).toContain(pi)
    }
    expect(document.bodies()).toHaveLength(2)
  })
})

describe('the records operate writes are the ones the UI writes', () => {
  const tools = createToolRegistry()

  it('a boolean: named, first operand as target, consumes every operand — the Operations toolbar’s shape', () => {
    const { document, ids } = cubes(2)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'boolean.subtract', operands: ids.map((id) => ({ id })) }))
    expect(document.entries.at(-1)?.record).toEqual({
      id: 'bool-abcdef-3',
      op: 'boolean.subtract',
      name: 'Subtract 1',
      target: ids[0],
      operands: [ids[1]],
      consumes: ids,
    })
    expect(result.applied[0].bodyId).toBe('bool-abcdef-3')
    expect(result.scene.count).toBe(1)
  })

  it('names operands by their current record, so a moved body is cut where it now is', () => {
    const { document, ids } = cubes(2)
    const move = translateRecord(document, ids[1], [0, 0, 5])
    document.append(move, LOCAL)
    tools.run(makeContext({ document }), 'operate', { op: 'boolean.union', operands: ids.map((id) => ({ id })) })
    const record = document.entries.at(-1)?.record
    expect(record?.operands).toEqual([move.id])
    expect(record?.consumes).toEqual([ids[0], move.id])
  })

  it('a move and a turn are transform.js’s own records', () => {
    const { document, ids } = cubes(1)
    const ctx = makeContext({ document })
    const expectedMove = translateRecord(createDocumentLike(document), ids[0], [1, 2, 3])
    tools.run(ctx, 'operate', { op: 'transform.translate', operands: [{ id: ids[0] }], params: { deltaMm: [1, 2, 3] } })
    expect(document.entries.at(-1)?.record).toEqual(expectedMove)
    const expectedTurn = rotateRecord(createDocumentLike(document), ids[0], [0, 0, 90])
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'transform.rotate', operands: [{ id: ids[0] }], params: { deltaDeg: [0, 0, 90] } }))
    expect(document.entries.at(-1)?.record).toEqual(expectedTurn)
    // A move continues the body: same id afterwards.
    expect(result.applied[0].bodyId).toBe(ids[0])
  })

  it('a rim fillet supersedes its target, unnamed', () => {
    const { document, ids } = cubes(1)
    tools.run(makeContext({ document }), 'operate', { op: 'modify.filletRim', operands: [{ id: ids[0] }], params: { radius: 2, orientation: 'z+' } })
    expect(document.entries.at(-1)?.record).toEqual({
      id: 'fillet-abcdef-2',
      op: 'modify.filletRim',
      target: ids[0],
      supersedes: ids[0],
      params: { radius: 2, orientation: 'z+' },
    })
  })

  it('a group names its parts after the bodies it gathers', () => {
    const { document, ids } = cubes(2)
    tools.run(makeContext({ document }), 'operate', { op: 'group.assemble', operands: ids.map((id) => ({ id })) })
    expect(document.entries.at(-1)?.record).toMatchObject({
      op: 'group.assemble',
      name: 'Group 1',
      target: ids[0],
      operands: [ids[1]],
      consumes: ids,
      params: { names: ['Cube 1', 'Cube 2'] },
    })
  })

  it('a group over a recoloured solid keeps the colour (TODO/core-077)', () => {
    const { document, ids } = cubes(2)
    document.setColorOverride(ids[0], { color: 0xff0000 }, LOCAL)
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'operate', { op: 'group.assemble', operands: ids.map((id) => ({ id })) }))
    expect(result.error).toBeUndefined()
    expect(document.entries.at(-1)?.record).toMatchObject({
      op: 'group.merge',
      params: { members: [{ name: 'Cube 1', colors: { 'Cube 1': { color: 0xff0000 } } }, { name: 'Cube 2' }] },
    })
    const merged = /** @type {any} */ (document.bodies().find((body) => body.id === result.applied[0].bodyId))
    expect(merged.geometry.colors['Cube 1']).toEqual({ color: 0xff0000, alpha: 1 })
  })

  describe('group.merge (TODO/core-076)', () => {
    /** Two groups of two cubes each, the second recoloured and with one part hidden in the view. */
    function twoGroups() {
      const { document, ids } = cubes(4)
      const run = (/** @type {any} */ input) => /** @type {any} */ (tools.run(makeContext({ document }), 'operate', input))
      const a = run({ op: 'group.assemble', operands: [{ id: ids[0] }, { id: ids[1] }] }).applied[0].bodyId
      const b = run({ op: 'group.assemble', operands: [{ id: ids[2] }, { id: ids[3] }] }).applied[0].bodyId
      document.setColorOverride(b, { color: 0xff0000 }, LOCAL)
      document.setViewHidden(b, { subPart: 'Cube 3', hidden: true }, LOCAL)
      return { document, run, a, b }
    }
    /** @param {import('../../core/document.js').WarpDocument} document @param {string} id */
    const bodyOf = (document, id) => /** @type {any} */ (document.bodies().find((body) => body.id === id))

    it('writes the planner’s record, colours baked in, and hides carried', () => {
      const { document, run, a, b } = twoGroups()
      const terminal = document.currentIdOf(b)
      const result = run({ op: 'group.merge', operands: [{ id: a }, { id: b }], params: { members: [{}, { prefix: 'c-', hidden: true }] } })
      expect(result.error).toBeUndefined()
      const id = result.applied[0].bodyId
      const merged = bodyOf(document, id)
      expect(merged.name).toBe('Group 1')
      expect(Object.keys(merged.geometry.parts)).toEqual(['Cube 1', 'Cube 2', 'c-Cube 3', 'c-Cube 4'])
      expect(merged.geometry.names).toEqual(['Cube 1', 'Cube 2'])
      expect(merged.geometry.colors['c-Cube 4']).toEqual({ color: 0xff0000, alpha: 1 })
      expect(merged.viewHiddenParts).toEqual(['c-Cube 3'])
      expect(document.entries.at(-1)?.record).toMatchObject({ op: 'group.merge', target: a, operands: [terminal] })
    })

    it('with no members, every body with parts merges and a solid is one part', () => {
      const { document, run, a } = twoGroups()
      const solo = place(document, 'primitive.cuboid', { x: 90, y: 0 }, { size: [2, 2, 2] })
      const result = run({ op: 'group.merge', operands: [{ id: solo }, { id: a }] })
      expect(Object.keys(bodyOf(document, result.applied[0].bodyId).geometry.parts)).toEqual(['Cube 1', 'Cube 2', 'Cube 5'])
    })

    it('refuses a collision, naming the prefix to use, rather than filling one in', () => {
      const { document } = cubes(0)
      const run = (/** @type {any} */ input) => /** @type {any} */ (tools.run(makeContext({ document }), 'operate', input))
      const one = place(document, 'hardware.bolt', { x: 0, y: 0 })
      const two = place(document, 'hardware.bolt', { x: 60, y: 0 })
      const before = document.entries.length
      const result = run({ op: 'group.merge', operands: [{ id: one }, { id: two }] })
      expect(result.reason).toMatch(/already a part of Bolt \/ screw 1/)
      expect(result.reason).toMatch(/"Bolt \/ screw 2-"/)
      expect(document.entries).toHaveLength(before)
    })

    it('refuses a prefix or hidden on the body that keeps its names, and a wrong-length members', () => {
      const { run, a, b } = twoGroups()
      expect(run({ op: 'group.merge', operands: [{ id: a }, { id: b }], params: { members: [{ prefix: 'x' }, {}] } }).reason).toMatch(/keeps its names/)
      expect(run({ op: 'group.merge', operands: [{ id: a }, { id: b }], params: { members: [{}] } }).reason).toMatch(/one member per operand/)
      expect(run({ op: 'group.merge', operands: [{ id: a }, { id: b }], params: { members: [{}, { name: 'n', prefix: 'x' }] } }).reason).toMatch(/both name and prefix/)
    })

    it('a part address is refused, as on any whole-body op', () => {
      const { run, a, b } = twoGroups()
      expect(run({ op: 'group.merge', operands: [{ id: a, pieces: 'Cube 1' }, { id: b }] }).reason).toMatch(/cannot take a part address/)
    })

    it('group.assemble refuses an operand with named parts and points at group.merge', () => {
      const { document, run, a, b } = twoGroups()
      const before = document.entries.length
      const result = run({ op: 'group.assemble', operands: [{ id: a }, { id: b }] })
      expect(result.reason).toMatch(/has named parts.*group\.merge/)
      expect(document.entries).toHaveLength(before)
    })

    it('cutting with a hidden part of a merged group leaves it in the scene', () => {
      const { document, run, a, b } = twoGroups()
      const merged = run({ op: 'group.merge', operands: [{ id: a }, { id: b }], params: { members: [{}, { prefix: 'c-', hidden: true }] } }).applied[0].bodyId
      const plate = place(document, 'primitive.cuboid', { x: 45, y: 0 }, { size: [100, 100, 2] })
      const cut = run({ op: 'boolean.subtract', operands: [{ id: plate }, { id: merged, pieces: 'c-Cube 3' }] })
      expect(cut.error).toBeUndefined()
      expect(document.bodies().map((body) => body.id)).toContain(merged)
    })
  })

  it('a snap supersedes the moving body and keeps the reference', () => {
    const { document, ids } = cubes(2)
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'operate', { op: 'group.snap', operands: ids.map((id) => ({ id })), params: { axes: 'z', orientation: 'outside+' } })
    )
    expect(document.entries.at(-1)?.record).toEqual({
      id: 'snap-abcdef-3',
      op: 'group.snap',
      target: ids[0],
      operands: [ids[1]],
      supersedes: ids[0],
      params: { axes: 'z', deltaMm: 0, orientation: 'outside+' },
    })
    expect(result.scene.count).toBe(2)
  })

  it('a mirror is a new body, carrying the reflected rotation', () => {
    const { document, ids } = cubes(1)
    tools.run(makeContext({ document }), 'operate', { op: 'transform.mirror', operands: [{ id: ids[0] }], params: { axis: 'x', planeMm: 30 } })
    expect(document.entries.at(-1)?.record).toEqual({
      id: 'mirror-abcdef-2',
      op: 'transform.mirror',
      name: 'Mirror 1',
      target: ids[0],
      params: { axis: 'x', pointMm: [30, 0, 0], rotation: mirrorRotationDeg([0, 0, 0], 'x') },
    })
    expect(document.bodies()).toHaveLength(2)
  })

  it('a bisect without a tilt writes the plain two-field shape', () => {
    const { document, ids } = cubes(1)
    tools.run(makeContext({ document }), 'operate', { op: 'modify.bisect', operands: [{ id: ids[0] }], params: { axis: 'z', offsetMm: 5, angleDeg: 0 } })
    expect(document.entries.at(-1)?.record?.params).toEqual({ axis: 'z', offsetMm: 5 })
  })

  it('a kernel refusal comes back in the document’s own ReplayRejection words, with the step', () => {
    const { document, ids } = cubes(1)
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'operate', { op: 'modify.filletRim', operands: [{ id: ids[0] }], params: { radius: 50, orientation: 'z+' } })
    )
    expect(result.error).toMatch(/^Step 2 \(Fillet Cube 1\) can't be built: /)
    expect(result.step).toBe(2)
    expect(result.reason).toMatch(/^can't be built: /)
    expect(document.entries).toHaveLength(1)
  })

  it('works against a fake registry: a real subtract of two placed blocks', () => {
    const fakeTools = createToolRegistry({ registry: fakeRegistry })
    const document = createDocument({ registry: fakeRegistry, replica: 'abcdef' })
    const ctx = makeContext({ document })
    fakeTools.run(ctx, 'create', { op: 'fake.block', positionMm: [0, 0, 0], params: { sizeMm: 20 } })
    fakeTools.run(ctx, 'create', { op: 'fake.block', positionMm: [10, 0, 0], params: { sizeMm: 20 } })
    const result = /** @type {any} */ (fakeTools.run(ctx, 'operate', { op: 'boolean.subtract', operands: [{ id: 'block-abcdef-1' }, { id: 'block-abcdef-2' }] }))
    expect(result.error).toBeUndefined()
    expect(volumeOf(document.bodies()[0].geometry)).toBeCloseTo(20 * 20 * 20 / 2, 6)
  })
})

/**
 * A second document folded from the same entries, so a record builder can be run
 * against it without advancing the live document's id counter first.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @returns {import('../../core/document.js').WarpDocument}
 */
function createDocumentLike(document) {
  // Same replica id, and `loadEntries` moves the clock past every counter in the log, so the
  // twin mints exactly the ids the live document will (`TODO/data-008`).
  const twin = createDocument({ replica: document.replicaId() })
  twin.loadEntries(document.entries.map((entry) => ({ record: entry.record, origin: entry.origin })))
  return twin
}

describe('group.snap orientation — the description names the side calcSnap actually uses (TODO/ai-022)', () => {
  const tools = createToolRegistry()
  const operate = /** @type {any} */ (tools.tools.find((candidate) => candidate.name === 'operate'))

  /** The `orientation` property's description, found wherever the operate schema nests it. */
  const orientationDescription = () => {
    /** @param {unknown} node @returns {string | undefined} */
    const search = (node) => {
      if (node === null || typeof node !== 'object') return undefined
      const schema = /** @type {any} */ (node)
      if (schema.properties?.orientation?.description) return schema.properties.orientation.description
      for (const value of Object.values(schema)) {
        /** @type {string | undefined} */
        const found = search(value)
        if (found !== undefined) return found
      }
      return undefined
    }
    return search(operate.inputSchema)
  }

  it('says outside+ puts the first body on the second’s − side, the side the kernel measures', () => {
    const description = orientationDescription()
    expect(description).toMatch(/"outside\+" puts the first body on the second[’']s − side/)
    expect(description).not.toMatch(/"outside\+" puts the first body on the second[’']s \+ side/)
  })

  it.each([
    ['outside+', 'below'],
    ['outside-', 'above'],
  ])('agrees with a measured %s snap: the first body ends up %s the second', (orientation, side) => {
    const { primitives, measurements, transforms } = modeling
    const small = primitives.cuboid({ size: [4, 4, 4] })
    const big = primitives.cuboid({ size: [10, 10, 10] })
    const vector = calcSnap(small, big, 'z', orientation)
    const moved = transforms.translate(vector, small)
    const [movedMin, movedMax] = measurements.measureBoundingBox(moved)
    const [bigMin, bigMax] = measurements.measureBoundingBox(big)
    const movedCentre = (movedMin[2] + movedMax[2]) / 2
    const bigCentre = (bigMin[2] + bigMax[2]) / 2
    if (side === 'below') {
      expect(movedMax[2]).toBeCloseTo(bigMin[2], 9)
      expect(movedCentre).toBeLessThan(bigCentre)
    } else {
      expect(movedMin[2]).toBeCloseTo(bigMax[2], 9)
      expect(movedCentre).toBeGreaterThan(bigCentre)
    }
  })
})

describe('modify.splitWithJoint — the AI can ask for every stage-1 joint (TODO/core-075)', () => {
  const spec = OPERATIONS['modify.splitWithJoint']

  it('accepts a dowel joint with its jointOptions, and hand placements including a dowel', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'dowel' })).toEqual([])
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'dowel', jointOptions: { stock: 'steel', sizeMm: 4 } })).toEqual([])
    expect(
      checkInput(spec.params, {
        axis: 'x',
        offsetMm: 150,
        placements: [{ kind: 'dowel', uMm: 0, vMm: 0, sizeMm: 4, stock: 'filament' }, { kind: 'wedge', uMm: 5, vMm: 0 }, { kind: 'pins' }],
      })
    ).toEqual([])
  })

  it('refuses an unknown joint or placement kind by name', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'glue-gun' }).join(' ')).toMatch(
      /joint.*pins.*tongue.*dowel.*butterfly.*tenon.*magnets.*none/
    )
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, placements: [{ kind: 'rivet' }] }).join(' ')).toMatch(
      /placements\[0\]\.kind.*pins.*tongue.*wedge.*screwBoss.*dowel/
    )
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, jointOptions: { stock: 'gold' } }).join(' ')).toMatch(/stock.*printed.*steel.*filament/)
  })

  it('says in its description when to use each joint, and that placements reach wedges and screw bosses', () => {
    const words = JSON.stringify(spec.params) + spec.description
    expect(words).toMatch(/dowel/)
    expect(words).toMatch(/screwBoss/)
    expect(words).toMatch(/steel/)
  })

  it('builds a record that carries placements and jointOptions as given', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'primitive.cuboid', { x: 0, y: 0 }, { size: [300, 20, 20] })
    const operand = { id, ref: id, terminal: id }
    const record = spec.build(
      document,
      /** @type {any} */ ([operand]),
      { axis: 'x', offsetMm: 150, joint: 'dowel', jointOptions: { stock: 'steel' } },
      'modify.splitWithJoint'
    )
    expect(record.params).toMatchObject({ axis: 'x', offsetMm: 150, joint: 'dowel', jointOptions: { stock: 'steel' } })
    const placed = spec.build(
      document,
      /** @type {any} */ ([operand]),
      { axis: 'x', offsetMm: 150, placements: [{ kind: 'dowel' }] },
      'modify.splitWithJoint'
    )
    expect(placed.params?.placements).toEqual([{ kind: 'dowel' }])
    expect(placed.params?.joint).toBeUndefined()
  })
})

describe('modify.splitWithJoint — the AI can ask for butterfly keys (TODO/core-075 stage 2)', () => {
  const spec = OPERATIONS['modify.splitWithJoint']

  it('accepts joint butterfly with its jointOptions, and a butterfly placement', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'butterfly' })).toEqual([])
    expect(
      checkInput(spec.params, {
        axis: 'x',
        offsetMm: 150,
        joint: 'butterfly',
        jointOptions: { count: 2, side: 'v+', depthMm: 5, sizeMm: 8 },
      })
    ).toEqual([])
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'butterfly', jointOptions: { through: true } })).toEqual([])
    expect(
      checkInput(spec.params, {
        axis: 'x',
        offsetMm: 150,
        placements: [{ kind: 'butterfly', uMm: 0, vMm: 10, side: 'v+', depthMm: 5, sizeMm: 8 }, { kind: 'butterfly' }],
      })
    ).toEqual([])
  })

  it('refuses an unknown placement kind or side by name, listing butterfly', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, placements: [{ kind: 'rivet' }] }).join(' ')).toMatch(
      /placements\[0\]\.kind.*pins.*tongue.*wedge.*screwBoss.*dowel.*butterfly/
    )
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'butterfly', jointOptions: { side: 'top' } }).join(' ')).toMatch(
      /side.*u-.*u\+.*v-.*v\+/
    )
  })

  it('says in its description what butterfly keys are for and how a side is named', () => {
    const words = JSON.stringify(spec.params) + spec.description
    expect(words).toMatch(/butterfly/)
    expect(words).toMatch(/pull-apart|pull apart/)
    expect(words).toMatch(/v\+/)
  })

  it('builds a record that carries butterfly jointOptions as given', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'primitive.cuboid', { x: 0, y: 0 }, { size: [300, 120, 10] })
    const operand = { id, ref: id, terminal: id }
    const record = spec.build(
      document,
      /** @type {any} */ ([operand]),
      { axis: 'x', offsetMm: 150, joint: 'butterfly', jointOptions: { side: 'v+', depthMm: 5 } },
      'modify.splitWithJoint'
    )
    expect(record.params).toMatchObject({ joint: 'butterfly', jointOptions: { side: 'v+', depthMm: 5 } })
  })
})

describe('modify.splitWithJoint — the AI can ask for tenons and magnets (TODO/core-075 stage 3)', () => {
  const spec = OPERATIONS['modify.splitWithJoint']

  it('accepts joint tenon and joint magnets with their jointOptions, and tenon and magnet placements', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'tenon' })).toEqual([])
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'tenon', jointOptions: { sizeMm: 20, thicknessMm: 5 } })).toEqual([])
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'magnets' })).toEqual([])
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'magnets', jointOptions: { sizeMm: 6, thicknessMm: 3 } })).toEqual([])
    expect(
      checkInput(spec.params, {
        axis: 'x',
        offsetMm: 150,
        placements: [
          { kind: 'tenon', uMm: 0, vMm: 5, sizeMm: 14, thicknessMm: 3.5 },
          { kind: 'magnet', uMm: 40, vMm: 5, sizeMm: 6, thicknessMm: 3 },
          { kind: 'tenon' },
          { kind: 'magnet' },
        ],
      })
    ).toEqual([])
  })

  it('refuses an unknown joint or placement kind by name, listing tenon and magnets', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'glue-gun' }).join(' ')).toMatch(/joint.*tenon.*magnets.*none/)
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, placements: [{ kind: 'rivet' }] }).join(' ')).toMatch(
      /placements\[0\]\.kind.*butterfly.*tenon.*magnet/
    )
  })

  it('says in its description what tenons and magnets are for, and the magnet sizes', () => {
    const words = JSON.stringify(spec.params) + spec.description
    expect(words).toMatch(/tenon/)
    expect(words).toMatch(/twist/)
    expect(words).toMatch(/magnets/)
    expect(words).toMatch(/apart on purpose/)
    expect(words).toMatch(/6×3/)
    expect(words).toMatch(/thicknessMm/)
  })

  it('builds a record that carries tenon or magnet jointOptions as given, and the kernel takes it', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'primitive.cuboid', { x: 0, y: 0 }, { size: [300, 120, 10] })
    const operand = { id, ref: id, terminal: id }
    const record = spec.build(
      document,
      /** @type {any} */ ([operand]),
      { axis: 'x', offsetMm: 150, joint: 'magnets', jointOptions: { sizeMm: 6, thicknessMm: 3 } },
      'modify.splitWithJoint'
    )
    expect(record.params).toMatchObject({ joint: 'magnets', jointOptions: { sizeMm: 6, thicknessMm: 3 } })
  })
})

describe('modify.splitWithJoint — the AI can ask for seam profiles (TODO/core-075 stage 4)', () => {
  const spec = OPERATIONS['modify.splitWithJoint']

  it('accepts joint dovetail, puzzle, lap and finger with their jointOptions', () => {
    for (const [joint, jointOptions] of /** @type {const} */ ([
      ['dovetail', { heightMm: 5, sizeMm: 4 }],
      ['puzzle', { count: 3, sizeMm: 8 }],
      ['lap', { lapMm: 30 }],
      ['finger', { count: 5, depthMm: 20 }],
    ])) {
      expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint }), joint).toEqual([])
      expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint, jointOptions }), joint).toEqual([])
    }
  })

  it('refuses an unknown joint by name, listing the profiles', () => {
    expect(checkInput(spec.params, { axis: 'x', offsetMm: 150, joint: 'glue-gun' }).join(' ')).toMatch(/joint.*dovetail.*puzzle.*lap.*finger.*none/)
  })

  it('says in its description what each profile is for, the lap-only pairing and the dovetail’s slide', () => {
    const words = JSON.stringify(spec.params) + spec.description
    expect(words).toMatch(/dovetail/)
    expect(words).toMatch(/slides on from one end/)
    expect(words).toMatch(/plate-like/)
    expect(words).toMatch(/lapMm/)
    expect(words).toMatch(/heightMm/)
    expect(words).toMatch(/lap with placements/)
  })

  it('a half lap keeps its joint alongside magnet and dowel placements; the kernel takes the record', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'primitive.cuboid', { x: 0, y: 0 }, { size: [300, 120, 24] })
    const operand = { id, ref: id, terminal: id }
    const params = { axis: 'x', offsetMm: 150, joint: 'lap', jointOptions: { lapMm: 40 }, placements: [{ kind: 'magnet' }] }
    expect(checkInput(spec.params, params)).toEqual([])
    const record = spec.build(document, /** @type {any} */ ([operand]), params, 'modify.splitWithJoint')
    expect(record.params).toMatchObject({ joint: 'lap', jointOptions: { lapMm: 40 }, placements: [{ kind: 'magnet' }] })
    // Any other joint with placements is still written as the placements alone.
    const pins = spec.build(document, /** @type {any} */ ([operand]), { axis: 'x', offsetMm: 150, joint: 'pins', placements: [{ kind: 'pins' }] }, 'modify.splitWithJoint')
    expect(pins.params?.joint).toBeUndefined()
  })
})

describe('group.setPartHidden — the AI can mark a part hidden by default (TODO/ui-093)', () => {
  const tools = createToolRegistry()

  it('writes the UI’s record, and refuses an unknown part naming the real ones', () => {
    const { document, ids } = cubes(2)
    const ctx = makeContext({ document })
    const grouped = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.assemble', operands: ids.map((id) => ({ id })) }))
    const bodyId = grouped.applied[0].bodyId
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.setPartHidden', operands: [{ id: bodyId }], params: { part: 'Cube 2', hidden: true } }))
    expect(result.error).toBeUndefined()
    expect(document.entries.at(-1)?.record).toMatchObject({
      op: 'group.setPartHidden',
      target: bodyId,
      supersedes: bodyId,
      params: { part: 'Cube 2', hidden: true },
    })
    const bad = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.setPartHidden', operands: [{ id: bodyId }], params: { part: 'Nope', hidden: true } }))
    expect(JSON.stringify(bad)).toMatch(/Cube 1/)
  })
})

describe('a boolean on part of a group keeps the other parts (TODO/FIND-ai-041 gap 1)', () => {
  const tools = createToolRegistry()

  /**
   * Cubes 1 and 2 grouped (x −10…10 and 5…25), cube 3 left loose (x 20…40), so cube 3
   * overlaps only part "Cube 2", by 5 mm in x.
   *
   * @returns {{ document: import('../../core/document.js').WarpDocument, ctx: any, group: string, cutter: string }}
   */
  function groupAndCutter() {
    const { document, ids } = cubes(3)
    const ctx = makeContext({ document })
    const grouped = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.assemble', operands: [{ id: ids[0] }, { id: ids[1] }] }))
    return { document, ctx, group: grouped.applied[0].bodyId, cutter: ids[2] }
  }

  it('subtract with { id: group, pieces } cuts only that part and leaves the rest of the group', () => {
    const { document, ctx, group, cutter } = groupAndCutter()
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'boolean.subtract', operands: [{ id: group, pieces: 'Cube 2' }, { id: cutter }] }))
    expect(result.error).toBeUndefined()
    const body = /** @type {any} */ (document.bodies().find((candidate) => candidate.id === result.applied[0].bodyId))
    expect(Object.keys(body.geometry.parts ?? {}).sort()).toEqual(['Cube 1', 'Cube 2'])
    expect(volumeOf(body.geometry.parts['Cube 1'])).toBeCloseTo(8000, 3)
    expect(volumeOf(body.geometry.parts['Cube 2'])).toBeCloseTo(6000, 3)
    expect(document.entries.at(-1)?.record).toMatchObject({ op: 'boolean.subtract', params: { keepParts: true } })
  })

  it('intersect and union keep the other parts the same way', () => {
    const cut = groupAndCutter()
    const kept = /** @type {any} */ (tools.run(cut.ctx, 'operate', { op: 'boolean.intersect', operands: [{ id: cut.group, pieces: 'Cube 2' }, { id: cut.cutter }] }))
    const intersected = /** @type {any} */ (cut.document.bodies().find((candidate) => candidate.id === kept.applied[0].bodyId))
    expect(volumeOf(intersected.geometry.parts['Cube 1'])).toBeCloseTo(8000, 3)
    expect(volumeOf(intersected.geometry.parts['Cube 2'])).toBeCloseTo(2000, 3)

    const join = groupAndCutter()
    const joined = /** @type {any} */ (tools.run(join.ctx, 'operate', { op: 'boolean.union', operands: [{ id: join.group, pieces: 'Cube 2' }, { id: join.cutter }] }))
    const united = /** @type {any} */ (join.document.bodies().find((candidate) => candidate.id === joined.applied[0].bodyId))
    expect(volumeOf(united.geometry.parts['Cube 1'])).toBeCloseTo(8000, 3)
    expect(volumeOf(united.geometry.parts['Cube 2'])).toBeCloseTo(14000, 3)
  })

  it('a whole-body base is unchanged: no keepParts, and a flat result', () => {
    const { document, ctx, group, cutter } = groupAndCutter()
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'boolean.subtract', operands: [{ id: group }, { id: cutter }] }))
    expect(document.entries.at(-1)?.record.params).toBeUndefined()
    const body = /** @type {any} */ (document.bodies().find((candidate) => candidate.id === result.applied[0].bodyId))
    expect(body.geometry.parts).toBeUndefined()
  })
})

describe('group.renamePart — the AI can name a group’s parts (TODO/ui-094)', () => {
  const tools = createToolRegistry()

  it('writes the UI’s record, and refuses an unknown part naming the real ones, and a taken name', () => {
    const { document, ids } = cubes(2)
    const ctx = makeContext({ document })
    const grouped = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.assemble', operands: ids.map((id) => ({ id })) }))
    const bodyId = grouped.applied[0].bodyId
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.renamePart', operands: [{ id: bodyId }], params: { part: 'Cube 2', to: 'Lid' } }))
    expect(result.error).toBeUndefined()
    expect(document.entries.at(-1)?.record).toMatchObject({
      op: 'group.renamePart',
      target: bodyId,
      supersedes: bodyId,
      params: { part: 'Cube 2', to: 'Lid' },
    })
    const bad = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.renamePart', operands: [{ id: bodyId }], params: { part: 'Nope', to: 'X' } }))
    expect(JSON.stringify(bad)).toMatch(/Cube 1, Lid/)
    const taken = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.renamePart', operands: [{ id: bodyId }], params: { part: 'Cube 1', to: 'Lid' } }))
    expect(JSON.stringify(taken)).toMatch(/already has a part called Lid/)
  })
})

describe('style.rename — the AI can name a body (TODO/FIND-ai-041 gap 3)', () => {
  const tools = createToolRegistry()

  it('writes document.renameBody’s own record, under the call’s origin', () => {
    const { document, ids } = cubes(2)
    const twin = cubes(2).document
    const ctx = makeContext({ document, origin: 'mcp' })
    const grouped = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'group.assemble', operands: ids.map((id) => ({ id })) }))
    tools.run(makeContext({ document: twin, origin: 'mcp' }), 'operate', { op: 'group.assemble', operands: ids.map((id) => ({ id })) })
    const bodyId = grouped.applied[0].bodyId
    const result = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'style.rename', operands: [{ id: bodyId }], params: { name: 'Enclosure' } }))
    expect(result.error).toBeUndefined()
    expect(result.applied[0].bodyId).toBe(bodyId)
    expect(document.bodies().find((body) => body.id === bodyId)?.name).toBe('Enclosure')
    twin.renameBody(bodyId, 'Enclosure', { origin: 'mcp' })
    expect(document.entries.at(-1)?.record).toEqual(twin.entries.at(-1)?.record)
    expect(document.entries.at(-1)?.origin).toBe('mcp')
  })

  it('refuses a blank name and a part address, and changes nothing', () => {
    const { document, ids } = cubes(1)
    const ctx = makeContext({ document })
    const before = JSON.stringify(document.entries)
    const blank = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'style.rename', operands: [{ id: ids[0] }], params: { name: ' ' } }))
    expect(blank.reason).toMatch(/name must not be blank/)
    const part = /** @type {any} */ (tools.run(ctx, 'operate', { op: 'style.rename', operands: [{ id: ids[0], pieces: 'x' }], params: { name: 'Lid' } }))
    expect(part.reason).toMatch(/cannot take a part address/)
    expect(JSON.stringify(document.entries)).toBe(before)
  })
})
