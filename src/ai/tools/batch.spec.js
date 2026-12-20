// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it } from 'vitest'

import { createDocument } from '../../core/document.js'
import { definePartFromSelection, recordsForDrop } from '../../core/library.js'
import { canonicalJSON } from '../../core/merge/state.js'
import { projectPartsSnapshot, resetUserParts, setLibraryParts } from '../../core/userPart.js'
import { makeContext } from './__fixtures__/context.js'
import { createToolRegistry } from './index.js'
import { LIMITS, createTurn } from './limits.js'

const tools = createToolRegistry()

afterEach(() => resetUserParts())

/**
 * Everything a rejected batch must leave exactly as it was.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 */
function state(document) {
  return JSON.stringify({
    entries: document.entries,
    bodies: document.bodies().map((body) => [body.id, body.recordId]),
    rollbackAt: document.rollbackAt(),
    canUndo: document.canUndo(),
    pendingUndo: document.pendingUndo()?.label ?? null,
  })
}

const CUBE = { create: { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [20, 20, 20] } } }
const SPHERE = { create: { op: 'primitive.sphere', positionMm: [10, 0, 0], params: { diameter: 20 } } }

describe('apply_records — several steps, one atomic append', () => {
  it('builds a whole cube-sphere-subtract in one call, naming earlier steps by @n', () => {
    const document = createDocument({ replica: 'abcdef' })
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'apply_records', {
        steps: [CUBE, SPHERE, { operate: { op: 'boolean.subtract', operands: [{ id: '@1' }, { id: '@2' }] } }],
      })
    )
    expect(result.error).toBeUndefined()
    expect(result.applied).toEqual([
      { batchStep: 1, tool: 'create', bodyId: 'cuboid-abcdef-1', recordIds: ['cuboid-abcdef-1'] },
      { batchStep: 2, tool: 'create', bodyId: 'sphere-abcdef-2', recordIds: ['sphere-abcdef-2'] },
      { batchStep: 3, tool: 'operate', bodyId: 'bool-abcdef-3', recordIds: ['bool-abcdef-3'] },
    ])
    expect(result.scene.count).toBe(1)
    expect(document.entries.every((entry) => entry.origin === 'ai')).toBe(true)
  })

  it('leaves the document unchanged when the third record is invalid — all or none', () => {
    const document = createDocument({ replica: 'abcdef' })
    document.appendAll(recordsForDrop('primitive.cone', { x: -50, y: 0 }, document), { origin: 'local' })
    const before = state(document)
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'apply_records', {
        steps: [CUBE, SPHERE, { operate: { op: 'modify.filletRim', operands: [{ id: '@1' }], params: { radius: 500, orientation: 'z+' } } }],
      })
    )
    expect(result.batchStep).toBe(3)
    expect(result.error).toMatch(/can't be built/)
    expect(state(document)).toBe(before)
  })

  it('leaves the document unchanged when a later step names a body that does not exist', () => {
    const document = createDocument({ replica: 'abcdef' })
    const before = state(document)
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'apply_records', {
        steps: [CUBE, SPHERE, { operate: { op: 'boolean.subtract', operands: [{ id: '@1' }, { id: 'ghost-9' }] } }],
      })
    )
    expect(result).toMatchObject({ batchStep: 3 })
    expect(result.reason).toMatch(/ghost-9/)
    expect(state(document)).toBe(before)
  })

  it('a refused call leaves the merge state identical: a merge of a hidden body leaves no view switch behind (TODO/FIND-core-124)', () => {
    const document = createDocument({ replica: 'abcdef' })
    const made = /** @type {any} */ (tools.run(makeContext({ document }), 'apply_records', { steps: [CUBE, SPHERE] }))
    const [cube, sphere] = made.applied.map((/** @type {any} */ step) => step.bodyId)
    document.setViewHidden(sphere, { hidden: true }, { origin: 'local' })
    const before = state(document)
    const merge = canonicalJSON(document.mergeState())
    const hidden = document.viewHidden()
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'apply_records', {
        steps: [
          { operate: { op: 'group.merge', operands: [{ id: cube }, { id: sphere }] } },
          { operate: { op: 'boolean.subtract', operands: [{ id: '@1' }, { id: 'ghost-9' }] } },
        ],
      })
    )
    expect(result).toMatchObject({ batchStep: 2 })
    expect(state(document)).toBe(before)
    expect(document.viewHidden()).toEqual(hidden)
    expect(canonicalJSON(document.mergeState())).toBe(merge)
  })

  // `create` offers no `user.*` op, so no tool call places a My parts part: the batch and the
  // re-fold under it are driven directly.
  it.each([
    ['a batch whose later step throws', (/** @type {any} */ document, /** @type {any[]} */ records) =>
      document.batch(() => {
        document.appendAll(records.slice(0, 1), { origin: 'ai' })
        document.appendAll(records.slice(1), { origin: 'ai' })
      })],
    ['an insert whose later record throws', (/** @type {any} */ document, /** @type {any[]} */ records) =>
      document.insertAt(document.entries.length, records, { origin: 'ai' })],
  ])('%s after placing a library part adopts nothing (TODO/core-127)', (_name, run) => {
    const source = createDocument({ replica: 'aaaaaa' })
    source.append({ id: 'cube-1', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [0, 0, 5] } }, { origin: 'local' })
    const part = definePartFromSelection(source, 'cube-1', { name: 'Block' })
    setLibraryParts([part])
    const document = createDocument({ replica: 'abcdef', publishesUserParts: true })
    tools.run(makeContext({ document }), 'apply_records', { steps: [CUBE] })
    const before = state(document)
    const merge = canonicalJSON(document.mergeState())
    const layer = projectPartsSnapshot()
    const records = [
      { id: 'block-1', op: part.op, params: {} },
      { id: 'bool-1', op: 'boolean.subtract', target: 'block-1', operands: ['ghost-9'], consumes: ['block-1', 'ghost-9'], params: {} },
    ]

    expect(() => run(document, records)).toThrow(/ghost-9/)

    expect(state(document)).toBe(before)
    expect(document.userParts()).toEqual([])
    expect(canonicalJSON(document.mergeState())).toBe(merge)
    expect(projectPartsSnapshot()).toEqual(layer)
  })

  it('Undo of a placed part keeps its definition, as before', () => {
    const source = createDocument({ replica: 'aaaaaa' })
    source.append({ id: 'cube-1', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [0, 0, 5] } }, { origin: 'local' })
    const part = definePartFromSelection(source, 'cube-1', { name: 'Block' })
    setLibraryParts([part])
    const document = createDocument({ replica: 'abcdef' })
    document.batch(() => document.append({ id: 'block-1', op: part.op, params: {} }, { origin: 'local' }))
    document.undo()
    expect(document.userParts().map((carried) => carried.op)).toEqual([part.op])
  })

  it('refuses an @n that points at itself, a later step, or nothing', () => {
    for (const ref of ['@2', '@3', '@0', '@x']) {
      const document = createDocument({ replica: 'abcdef' })
      const result = /** @type {any} */ (
        tools.run(makeContext({ document }), 'apply_records', {
          steps: [CUBE, { operate: { op: 'transform.translate', operands: [{ id: ref }], params: { deltaMm: [0, 0, 1] } } }],
        })
      )
      expect(result.reason, ref).toMatch(/@/)
      expect(document.entries, ref).toHaveLength(0)
    }
  })

  it('resolves @n to a placed composite’s body, so the next step builds on its drop translate', () => {
    const document = createDocument({ replica: 'abcdef' })
    const result = /** @type {any} */ (
      tools.run(makeContext({ document }), 'apply_records', {
        steps: [
          { create: { op: 'hardware.washer', positionMm: [0, 0, 0] } },
          { operate: { op: 'transform.translate', operands: [{ id: '@1' }], params: { deltaMm: [0, 0, 10] } } },
        ],
      })
    )
    expect(result.error).toBeUndefined()
    expect(result.applied[0].recordIds).toHaveLength(2)
    const move = document.entries.at(-1)?.record
    expect(move?.supersedes).toBe(result.applied[0].recordIds[1])
    expect(document.bodies()).toHaveLength(1)
  })

  it('refuses an empty batch', () => {
    const result = /** @type {any} */ (tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }) }), 'apply_records', { steps: [] }))
    expect(result.error).toBeDefined()
  })
})

describe('the caps, enforced in the registry rather than the prompt', () => {
  it('refuses more records in one call than the per-call cap, before building anything, and stops the turn', () => {
    const document = createDocument({ replica: 'abcdef' })
    const turn = createTurn()
    const steps = Array.from({ length: LIMITS.recordsPerCall + 1 }, (_, index) => ({
      create: { op: 'primitive.cuboid', positionMm: [index * 50, 0, 0] },
    }))
    const result = /** @type {any} */ (tools.run(makeContext({ document, turn }), 'apply_records', { steps }))
    expect(result).toMatchObject({ limit: 'recordsPerCall', stop: true })
    expect(document.entries).toHaveLength(0)
    expect(turn.stats.stopped).toBe(true)
  })

  it('counts a composite’s two records against the per-call cap, not one', () => {
    const document = createDocument({ replica: 'abcdef' })
    const steps = Array.from({ length: 26 }, (_, index) => ({ create: { op: 'hardware.nut', positionMm: [index * 30, 0, 0] } }))
    const result = /** @type {any} */ (tools.run(makeContext({ document }), 'apply_records', { steps }))
    expect(result).toMatchObject({ limit: 'recordsPerCall', stop: true })
    expect(document.entries).toHaveLength(0)
  })

  it('refuses the call that would cross the per-turn cap, keeping what earlier calls landed', () => {
    const document = createDocument({ replica: 'abcdef' })
    const turn = createTurn({ limits: { ...LIMITS, recordsPerTurn: 3 } })
    const ctx = makeContext({ document, turn })
    expect(/** @type {any} */ (tools.run(ctx, 'apply_records', { steps: [CUBE, SPHERE] })).error).toBeUndefined()
    const before = state(document)
    const result = /** @type {any} */ (
      tools.run(ctx, 'apply_records', { steps: [{ create: { op: 'primitive.cone', positionMm: [50, 0, 0] } }, { create: { op: 'primitive.cone', positionMm: [90, 0, 0] } }] })
    )
    expect(result).toMatchObject({ limit: 'recordsPerTurn', stop: true })
    expect(state(document)).toBe(before)
    expect(turn.stats.records).toBe(2)
  })

  it('does not charge a rejected batch against the turn', () => {
    const turn = createTurn()
    tools.run(makeContext({ document: createDocument({ replica: 'abcdef' }), turn }), 'apply_records', {
      steps: [CUBE, { operate: { op: 'boolean.subtract', operands: [{ id: '@1' }, { id: 'nope-1' }] } }],
    })
    expect(turn.stats.records).toBe(0)
  })
})

describe('origin scoping — one AI turn is never on the local undo stack', () => {
  it('a local undo removes the human’s step and leaves the AI’s record in place', () => {
    const document = createDocument({ replica: 'abcdef' })
    document.appendAll(recordsForDrop('primitive.cuboid', { x: 0, y: 0 }, document), { origin: 'local' })
    tools.run(makeContext({ document }), 'apply_records', { steps: [{ create: { op: 'primitive.sphere', positionMm: [60, 0, 0] } }] })
    expect(document.pendingUndo()?.records.map((record) => record.id)).toEqual(['cuboid-abcdef-1'])
    document.undo()
    expect(document.bodies().map((body) => body.id)).toEqual(['sphere-abcdef-2'])
    expect(document.originOf('sphere-abcdef-2')).toBe('ai')
    expect(document.canUndo()).toBe(false)
  })

  it('refuses to run any tool under the local origin', () => {
    const document = createDocument({ replica: 'abcdef' })
    expect(() => tools.run(makeContext({ document, origin: 'local' }), 'apply_records', { steps: [CUBE] })).toThrow(/local/)
    expect(document.entries).toHaveLength(0)
  })
})
