// SPDX-License-Identifier: AGPL-3.0-or-later
//
// TODO/FIND-ui-172: a Subtract that leaves a skin from 0.01 mm up to the thin limit reports its
// thickness. Nothing else does: a missing note is better than a wrong one.
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { runEvaluationJob } from './evaluationJob.js'
import { combine } from './group.js'
import { evaluateOp, getEntry } from './index.js'
import { THIN_SKIN_LIMIT_MM, thinSkinMm } from './skin.js'
import { packGeometry } from './transport.js'

const { booleans, primitives, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * A box from its two corners.
 *
 * @param {[number, number, number]} min
 * @param {[number, number, number]} max
 */
function box(min, max) {
  return primitives.cuboid({
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
  })
}

/**
 * The registry's Subtract, as a document runs it, then the skin it left.
 *
 * @param {Geom3} base
 * @param {...Geom3} tools
 */
function skinOfCut(base, ...tools) {
  const build = /** @type {(args: object) => Geom3} */ (getEntry('boolean.subtract').build)
  return thinSkinMm(base, tools, build({ params: {}, inputs: [base, ...tools] }))
}

/** The docs example: two 40 mm cubes overlapping 20 mm in X, the second `y` mm off in Y. */
const cubes = (/** @type {number} */ y) =>
  skinOfCut(box([-20, -20, 0], [20, 20, 40]), box([0, -20 + y, 0], [40, 20 + y, 40]))

describe('thinSkinMm', () => {
  it('is under one common nozzle width', () => {
    expect(THIN_SKIN_LIMIT_MM).toBe(0.4)
  })

  it.each([0.01, 0.2, 0.39])('reports a %s mm skin between two offset cubes', (offset) => {
    expect(cubes(offset)).toBeCloseTo(offset, 3)
    expect(cubes(-offset)).toBeCloseTo(offset, 3)
  })

  it.each([0, 0.001, 0.0099, 0.4, 0.5, 5])('reports nothing for an offset of %s mm', (offset) => {
    expect(cubes(offset)).toBeNull()
  })

  it('reports the floor a blind hole leaves', () => {
    const plate = box([0, 0, 0], [20, 20, 5])
    const drill = primitives.cylinder({ radius: 3, height: 10, center: [10, 10, 5.2] })
    expect(skinOfCut(plate, drill)).toBeCloseTo(0.2, 3)
  })

  it('reports the web two tools leave between them', () => {
    const block = box([0, 0, 0], [30, 10, 10])
    expect(skinOfCut(block, box([5, -1, -1], [10, 11, 11]), box([10.25, -1, -1], [15, 11, 11]))).toBeCloseTo(0.25, 3)
  })

  it('reports the thinnest of several', () => {
    const block = box([0, 0, 0], [30, 10, 10])
    expect(skinOfCut(block, box([0.3, -1, -1], [5, 11, 11]), box([20, -1, -1], [29.9, 11, 11]))).toBeCloseTo(0.1, 3)
  })

  it('reports nothing for a plain thin wall that no cut left', () => {
    // A 0.2 mm plate, and a cut through the middle of it.
    expect(skinOfCut(box([0, 0, 0], [20, 20, 0.2]), box([5, 5, -1], [10, 10, 1]))).toBeNull()
  })

  it('reports nothing when the cut face is flush with a wall the base already had', () => {
    // A box with a cavity 0.2 mm inside one face, and a tool that only enlarges the cavity sideways.
    const shell = booleans.subtract(box([0, 0, 0], [20, 20, 20]), box([0.2, 5, 5], [10, 15, 15]))
    expect(thinSkinMm(shell, [box([0.2, 6, 6], [12, 14, 14])], booleans.subtract(shell, box([0.2, 6, 6], [12, 14, 14])))).toBeNull()
  })

  it('reports the wall left between a cut and a cavity already there', () => {
    const shell = booleans.subtract(box([0, 0, 0], [20, 20, 20]), box([5, 5, 5], [15, 15, 15]))
    expect(skinOfCut(shell, box([-5, 6, 6], [4.8, 14, 14]))).toBeCloseTo(0.2, 3)
  })

  it('reports nothing when another tool takes the skin away', () => {
    const block = box([0, 0, 0], [20, 10, 10])
    expect(skinOfCut(block, box([0.2, -1, -1], [10, 11, 11]), box([-1, -1, -1], [0.3, 11, 11]))).toBeNull()
  })

  it('reports nothing where the two faces are not parallel', () => {
    const block = box([0, 0, 0], [40, 40, 10])
    const tool = transforms.rotateZ(Math.PI / 360, box([0.2, 5, -1], [10, 15, 11]))
    expect(skinOfCut(block, tool)).toBeNull()
  })

  it('reports nothing for a cut that misses the base', () => {
    expect(skinOfCut(box([0, 0, 0], [10, 10, 10]), box([20, 0, 0], [30, 10, 10]))).toBeNull()
  })
})

describe("the worker's skin job", () => {
  const base = box([-20, -20, 0], [20, 20, 40])
  const tool = box([0, -19.8, 0], [40, 20.2, 40])

  it('answers from packed operands and the result', () => {
    const result = booleans.subtract(base, tool)
    const job = { kind: /** @type {const} */ ('skin'), operands: [packGeometry(base), packGeometry(tool)], result: packGeometry(result) }
    const answer = /** @type {{ kind: string, skinMm: number | null }} */ (runEvaluationJob(job))
    expect(answer.kind).toBe('skin')
    expect(answer.skinMm).toBeCloseTo(0.2, 3)
  })

  it('cuts with just the named part of a group operand', () => {
    const bolt = evaluateOp('hardware.bolt', { spec: 'm10 hex', length: 30 })
    const [first] = /** @type {any} */ (bolt).names
    const block = box([-30, -30, -30], [30, 30, 30])
    const result = booleans.subtract(block, combine(/** @type {any} */ (bolt), first))
    const job = { kind: /** @type {const} */ ('skin'), operands: [packGeometry(block), packGeometry(/** @type {any} */ (bolt))], pieces: [undefined, first], result: packGeometry(result) }
    expect(runEvaluationJob(job)).toEqual({ kind: 'skin', skinMm: null })
  })

  it('names an operand the worker holds, and says which it has lost', () => {
    const held = new Map([['g1', base]])
    const cache = { get: (/** @type {string} */ key) => held.get(key), set: () => {}, clear: () => {} }
    const job = { kind: /** @type {const} */ ('skin'), operands: [{ cached: 'g1' }, packGeometry(tool)], result: packGeometry(booleans.subtract(base, tool)) }
    expect(runEvaluationJob(job, cache)).toMatchObject({ kind: 'skin', skinMm: expect.closeTo(0.2, 3) })
    held.clear()
    const again = { ...job, operands: [{ cached: 'g1' }, packGeometry(tool)], result: packGeometry(base) }
    expect(runEvaluationJob(again, cache)).toEqual({ kind: 'skin', missing: ['g1'] })
  })

  it('reports a failure instead of throwing', () => {
    const job = { kind: /** @type {const} */ ('skin'), operands: [], result: packGeometry(base) }
    expect(runEvaluationJob(job)).toMatchObject({ kind: 'skin', error: expect.any(String) })
  })
})
