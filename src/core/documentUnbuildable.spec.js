// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { chamferOnLoft, cubeRecord, earlierRegistry, leaningLoft, unbuildableProjectText } from './__fixtures__/unbuildable.js'
import { observe } from './__fixtures__/documentObservation.js'
import { createDocument } from './document.js'
import { registry } from './kernel/index.js'
import { parseProject, serializeProject } from './project.js'

/**
 * `TODO/core-204`: a project opens when one of its steps can no longer be built. The step stays in
 * the log as it was, marked broken, and nothing about it is written to the file.
 */

const local = { origin: 'local' }

/**
 * @param {string} text
 * @param {Parameters<typeof createDocument>[0]} [options]
 */
function open(text, options) {
  const parsed = parseProject(text)
  const document = createDocument(options)
  document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
  return document
}

const brokenIds = (/** @type {any} */ document) => document.brokenSteps().map((/** @type {any} */ step) => step.id)
const bodyIds = (/** @type {any} */ document) => document.bodies().map((/** @type {any} */ body) => body.id)

describe('a project with a step this build cannot build (TODO/core-204)', () => {
  it('opens with that step broken and everything else built', () => {
    const document = open(unbuildableProjectText())
    expect(bodyIds(document)).toEqual(['loft-1', 'cube-1'])
    expect(brokenIds(document)).toEqual(['loft-1-chamfer'])
    expect(document.brokenSteps()[0].reason).toMatch(/^can't be built: modify\.chamferRim: Chamfer needs walls square/)
    expect(document.unbuiltSteps().map((step) => [step.id, step.step])).toEqual([['loft-1-chamfer', 2]])
    expect(document.canUndo()).toBe(false)
  })

  it('writes the file back byte for byte, again and again', () => {
    const text = unbuildableProjectText()
    const once = serializeProject(open(text))
    expect(once).toBe(text)
    expect(serializeProject(open(once))).toBe(text)
    // The build that wrote it still opens what this one saved, with the step built.
    expect(brokenIds(open(once, { registry: earlierRegistry }))).toEqual([])
  })

  it('writes a version 1 file back byte for byte too', () => {
    const text = [leaningLoft, chamferOnLoft, cubeRecord('cube-1', [60, 0, 5])].map((record) => JSON.stringify(record)).join('\n') + '\n'
    const document = open(text)
    expect(brokenIds(document)).toEqual(['loft-1-chamfer'])
    expect(serializeProject(document)).toBe(text)
  })

  it('keeps the step through an unrelated edit, a save and a reopen', () => {
    const text = unbuildableProjectText()
    const document = open(text)
    document.append(cubeRecord('cube-9', [90, 0, 5]), local)
    document.replaceRecord('cube-1', cubeRecord('cube-1', [70, 0, 5]), local)
    const saved = parseProject(serializeProject(document))
    const before = parseProject(text).entries.find((entry) => entry.record.id === 'loft-1-chamfer')
    expect(saved.entries.find((entry) => entry.record.id === 'loft-1-chamfer')).toEqual(before)
    expect(before).toMatchObject({ origin: 'ai', intent: 'soften the top edge' })
    const again = open(serializeProject(document))
    expect(brokenIds(again)).toEqual(['loft-1-chamfer'])
    expect(bodyIds(again)).toEqual(['loft-1', 'cube-1', 'cube-9'])
  })

  it('leaves out what is built on a step that made a body, and says so for each', () => {
    const text = unbuildableProjectText((document) => {
      document.append({ id: 'post', op: 'primitive.cylinder', name: 'Post', params: { diameter: 5, height: 10, center: [60, 0, 5] } }, local)
      document.append({ id: 'post-move', op: 'transform.translate', target: 'post', supersedes: 'post', params: { vector: [1, 0, 0] } }, local)
      document.append({ id: 'cut', op: 'boolean.subtract', name: 'Cut', target: 'cube-1', operands: ['post-move'], consumes: ['cube-1', 'post-move'] }, local)
    }).replace('"diameter":5', '"diameter":-5')
    const document = open(text)
    expect(brokenIds(document)).toEqual(['loft-1-chamfer', 'post', 'post-move', 'cut'])
    expect(document.unbuiltSteps().map((step) => step.id)).toEqual(['loft-1-chamfer', 'post', 'post-move', 'cut'])
    expect(serializeProject(document)).toBe(text)
    expect(brokenIds(open(serializeProject(document)))).toHaveLength(4)
  })

  it('keeps a part hidden in the view even when the part is missing here', () => {
    const text = unbuildableProjectText((document) => {
      document.append({ id: 'bolt', op: 'hardware.bolt', name: 'Bolt', params: { spec: 'm10 hex', length: 30 } }, local)
      document.append({ id: 'group', op: 'group.assemble', name: 'Group', target: 'loft-1-move', operands: ['bolt'], consumes: ['loft-1-move', 'bolt'], params: { names: ['post', 'bolt'] } }, local)
      const group = /** @type {any} */ (document.bodies().find((body) => body.id === 'group')).geometry
      document.setViewHidden('group', { subPart: group.names[1], hidden: true }, local)
    })
    // The Group cannot be built here either, so its body has none of the parts it was hidden by.
    const broken = { ...registry, 'group.assemble': { ...registry['group.assemble'], build: () => { throw new Error('group.assemble: not today') } } }
    const document = open(text, { registry: broken })
    expect(brokenIds(document)).toEqual(['loft-1-chamfer', 'group'])
    expect(serializeProject(document)).toBe(text)
  })
})

describe('the broken mark goes when the step can be built (TODO/core-204)', () => {
  it('on a later build that can build it, with nothing left behind', () => {
    const document = open(serializeProject(open(unbuildableProjectText())), { registry: earlierRegistry })
    expect(document.brokenSteps()).toEqual([])
    expect(document.unbuiltSteps()).toEqual([])
    expect(document.entries.some((entry) => entry.leftBroken === true)).toBe(false)
  })

  it('on an edit of an earlier step, and it is an ordinary step again', () => {
    const document = open(unbuildableProjectText())
    const upright = structuredClone(leaningLoft)
    upright.params.slices[1].profiles[0].centerMm = [0, 0]
    document.replaceRecord('loft-1', upright, local)
    expect(document.brokenSteps()).toEqual([])
    expect(document.unbuiltSteps()).toEqual([])
    // Breaking it again is refused by name, as for any step.
    expect(() => document.replaceRecord('loft-1', leaningLoft, local)).toThrow(/^Step 2 \(/)
    // Undo goes back to the project as it was opened, broken step and all, and Redo forward.
    document.undo()
    expect(brokenIds(document)).toEqual(['loft-1-chamfer'])
    document.redo()
    expect(document.brokenSteps()).toEqual([])
  })

  it('and Undo goes back to it by a full re-fold as well as by restoring', () => {
    const document = open(unbuildableProjectText(), { restorableSteps: 0 })
    const upright = structuredClone(leaningLoft)
    upright.params.slices[1].profiles[0].centerMm = [0, 0]
    document.replaceRecord('loft-1', upright, local)
    document.append(cubeRecord('cube-9', [90, 0, 5]), local)
    document.undo()
    document.undo()
    expect(brokenIds(document)).toEqual(['loft-1-chamfer'])
    expect(observe(document)).toEqual(observe(open(unbuildableProjectText())))
    document.redo()
    expect(document.brokenSteps()).toEqual([])
  })

  it('deleting the body it belongs to ends the message, and Undo brings it back', () => {
    const document = open(unbuildableProjectText())
    document.append({ id: 'gone', op: 'body.delete', supersedes: 'loft-1-move' }, local)
    expect(document.unbuiltSteps()).toEqual([])
    expect(brokenIds(open(serializeProject(document)))).toEqual(['loft-1-chamfer'])
    document.undo()
    expect(document.unbuiltSteps()).toHaveLength(1)
  })

  it('suppressing it, rolling back past it and forward again all still work', () => {
    const document = open(unbuildableProjectText())
    document.rollBackTo('loft-1', local)
    document.rollForward(local)
    expect(brokenIds(document)).toEqual(['loft-1-chamfer'])
    const leaf = open([leaningLoft, chamferOnLoft].map((record) => JSON.stringify(record)).join('\n') + '\n')
    leaf.setSuppressed('loft-1-chamfer', true, local)
    expect(leaf.unbuiltSteps()).toEqual([])
    leaf.setSuppressed('loft-1-chamfer', false, local)
    expect(brokenIds(leaf)).toEqual(['loft-1-chamfer'])
  })
})

describe('what is still refused whole (TODO/core-204)', () => {
  const lines = (/** @type {any[]} */ ...records) => records.map((record) => JSON.stringify(record)).join('\n') + '\n'
  const cube = cubeRecord('cube-1', [0, 0, 5])

  it('an op this build does not know, even beside a step it cannot build', () => {
    expect(() => open(lines(cube, { id: 'x', op: 'future.warp', params: {} }))).toThrow(/future\.warp/)
    expect(() => open(lines(leaningLoft, chamferOnLoft, { id: 'x', op: 'future.warp', params: {} }))).toThrow(/future\.warp/)
    const over = { id: 'c', op: 'primitive.cylinder', params: { diameter: 10, height: 5, segments: 100000 } }
    expect(() => open(lines(over, { id: 'x', op: 'future.warp', params: {} }))).toThrow(/future\.warp/)
  })

  it('a step that names a record the file does not hold, or one that comes after it', () => {
    const move = { id: 'm', op: 'transform.translate', target: 'cube-1', supersedes: 'cube-1', params: { vector: [1, 0, 0] } }
    expect(() => open(lines(move))).toThrow(/needs/)
    expect(() => open(lines(move, cube))).toThrow(/needs/)
  })

  it('a broken lineage: two steps that both replace one body', () => {
    const move = (/** @type {string} */ id) => ({ id, op: 'transform.translate', target: 'cube-1', supersedes: 'cube-1', params: { vector: [1, 0, 0] } })
    expect(() => open(lines(cube, move('m1'), move('m2')))).toThrow(/already been superseded/)
  })

  it('a damaged record, even though the kernel is what notices it', () => {
    const big = { id: 'big', op: 'primitive.sphere', params: { diameter: 5, center: [0, 0, 0] } }
    // No sizes at all, two steps with one id, a step short of a body, and an address that is not one.
    expect(() => open(lines({ id: 'a', op: 'primitive.cuboid' }))).toThrow(/^Step 1 \(/)
    expect(() => open(lines(cube, { ...big, id: 'cube-1' }))).toThrow(/cube-1/)
    expect(() => open(lines(cube, { id: 'u', op: 'boolean.union', target: 'cube-1', consumes: ['cube-1'] }))).toThrow(/operand/)
    expect(() => open(lines(cube, { id: 'f', op: 'modify.chamferRim', params: { radius: 1 } }))).toThrow(/operand/)
    expect(() => open(lines(cube, { id: 'f', op: 'modify.chamferRim', target: { id: 'cube-1', pieces: 'tap' }, params: { radius: 1 } }))).toThrow(/pieces/)
    expect(() => open(lines(cube, { id: 'f', op: 'modify.chamferRim', target: 7, params: { radius: 1 } }))).toThrow()
  })

  it('a kernel crash, which is a fault here and not something said about the step', () => {
    for (const crash of [() => { throw new TypeError('x is undefined') }, () => { throw new RangeError('Invalid array length') }]) {
      const crashing = { ...registry, 'modify.chamferRim': { ...registry['modify.chamferRim'], build: crash } }
      const document = createDocument({ registry: crashing })
      document.append(cubeRecord('mine', [0, 0, 5]), local)
      const parsed = parseProject(unbuildableProjectText())
      expect(() => document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)).toThrow(/^Step 2 \(/)
      expect(bodyIds(document)).toEqual(['mine'])
    }
  })

  it('and a new step that cannot be built is still refused outright', () => {
    const document = open(unbuildableProjectText())
    expect(() => document.append({ ...chamferOnLoft, id: 'again', target: 'loft-1-move', supersedes: 'loft-1-move' }, local)).toThrow(/walls square/)
    expect(() => document.replaceRecord('cube-1', { ...cubeRecord('cube-1', [0, 0, 5]), params: { size: [-1, 1, 1], center: [0, 0, 0] } }, local)).toThrow(/^Step 4 \(/)
    expect(brokenIds(document)).toEqual(['loft-1-chamfer'])
  })
})

describe('two copies with a step neither can build (TODO/core-204)', () => {
  it('merge without a conflict and without a flag, in either order', () => {
    const text = unbuildableProjectText()
    const mine = open(text)
    const theirs = open(text)
    mine.append(cubeRecord('mine-1', [90, 0, 5]), local)
    theirs.append(cubeRecord('theirs-1', [120, 0, 5]), local)
    const outcome = mine.mergeFrom(theirs.mergeState(), { origin: 'merge' })
    expect(outcome.conflicts).toEqual([])
    expect(outcome.change.added).toEqual(['theirs-1'])
    expect(outcome.change.revised).toEqual([])
    expect(brokenIds(mine)).toEqual(['loft-1-chamfer'])
    expect(serializeProject(mine)).not.toContain('leftBroken')
    theirs.mergeFrom(mine.mergeState(), { origin: 'merge' })
    expect(bodyIds(theirs)).toEqual(bodyIds(mine))
    expect(theirs.mergeFrom(mine.mergeState(), { origin: 'merge' }).change.revised).toEqual([])
  })
})
