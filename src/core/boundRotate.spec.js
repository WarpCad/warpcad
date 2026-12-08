// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/core-118`: a rotate step's angle and pivot can follow a project variable.
 *
 * Two halves, one per bullet of the finding:
 *
 * - **The pivot follows the body.** A turn made by the gizmo, the Inspector or the
 *   assistant (`transform.js`'s `rotateRecord`) is written with `pivot: 'body'`: it turns
 *   about the body's own centre *as the step is evaluated*, so a body whose centre is
 *   bound turns on the spot wherever the variable puts it. A record without the marker
 *   keeps its stored `center` (or the world origin, with none) exactly as before.
 * - **The angle is bindable.** The geometry follows the bound value, and so does every
 *   reader of the body's absolute rotation — the Inspector's readout, a later move's
 *   carried copy, the typed-rotation path and the sketch frame.
 */
import { describe, expect, it } from 'vitest'

import { LOCAL } from './__fixtures__/piScenes.js'
import { createDocument } from './document.js'
import { boundsOf } from './kernel/group.js'
import { frameApply, sketchFrameOf } from './kernel/sketchFrame.js'
import { stepParamEditRecord } from './paramEdit.js'
import { matrixFromDeg } from './rotation.js'
import { rotateRecord, rotateToRecord, rotationOf, translateRecord } from './transform.js'
import { bindParam, bindabilityError, bindableParams, defineFormula, defineVariable, setVariable } from './variables.js'

/** @typedef {import('./document.js').WarpDocument} WarpDocument */

const TOLERANCE_DIGITS = 6

/**
 * A body's world bounding-box centre and size, in mm.
 *
 * @param {WarpDocument} document
 * @param {string} id
 */
function boxOf(document, id) {
  const body = document.bodies().find((candidate) => candidate.id === id)
  if (body === undefined) throw new Error(`no body ${id}`)
  const [min, max] = boundsOf(body.geometry)
  return {
    center: [0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2),
    size: [0, 1, 2].map((axis) => max[axis] - min[axis]),
  }
}

/**
 * @param {readonly number[]} actual
 * @param {readonly number[]} expected
 */
function expectVecClose(actual, expected) {
  expect(actual).toHaveLength(expected.length)
  expected.forEach((value, index) => expect(actual[index]).toBeCloseTo(value, TOLERANCE_DIGITS))
}

/**
 * Two degree triples name the same orientation (Euler triples are not unique: 180° about Z
 * may come back as [180, 180, 0]).
 *
 * @param {readonly number[]} actualDeg
 * @param {readonly number[]} expectedDeg
 */
function expectSameOrientation(actualDeg, expectedDeg) {
  expectVecClose(matrixFromDeg(actualDeg), matrixFromDeg(expectedDeg))
}

/** A 40 × 10 × 10 bar resting on the grid, its X centre bound to `x`. */
function boundBar() {
  const document = createDocument()
  defineVariable(document, { name: 'x', kind: 'number', value: 0, unit: 'mm' }, LOCAL)
  document.append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [40, 10, 10], center: [0, 0, 5] } }, LOCAL)
  bindParam(document, 'bar', 'center.0', 'x', LOCAL)
  return document
}

/** A bar whose turn about Z is bound to a number that depends on a choice. */
function cameraBar() {
  const document = createDocument()
  defineVariable(
    document,
    { name: 'camera', kind: 'enum', value: 'v2', options: [{ value: 'v2', label: 'Camera Module 2' }, { value: 'hq', label: 'HQ Camera' }] },
    LOCAL,
  )
  defineFormula(document, { name: 'turn', formula: 'if(camera == "hq", 180, 90)', unit: 'deg' }, LOCAL)
  document.append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [40, 10, 10], center: [0, 0, 5] } }, LOCAL)
  const turn = rotateRecord(document, 'bar', [0, 0, 90])
  document.append(turn, LOCAL)
  bindParam(document, /** @type {string} */ (turn.id), 'angles.2', 'turn', LOCAL)
  return { document, turnId: /** @type {string} */ (turn.id) }
}

describe('a rotate step can be bound (TODO/core-118)', () => {
  it('no longer refuses a transform.rotate record, and offers its angles and an explicit pivot', () => {
    const explicit = { op: 'transform.rotate', params: { angles: [0, 0, 90], center: [1, 2, 3], rotation: [0, 0, 90] } }
    expect(bindabilityError(explicit)).toBeNull()
    expect(bindableParams(explicit.op, explicit.params).map((slot) => slot.path)).toEqual([
      'angles.0',
      'angles.1',
      'angles.2',
      'center.0',
      'center.1',
      'center.2',
    ])
  })

  it('does not offer the centre of a turn that follows the body, and never the carried rotation', () => {
    const following = { op: 'transform.rotate', params: { angles: [0, 0, 90], center: [1, 2, 3], pivot: 'body', rotation: [0, 0, 90] } }
    expect(bindableParams(following.op, following.params).map((slot) => slot.path)).toEqual(['angles.0', 'angles.1', 'angles.2'])
  })

  it('refuses to bind the centre of a turn that follows the body, naming why', () => {
    const document = boundBar()
    const turn = rotateRecord(document, 'bar', [0, 0, 90])
    document.append(turn, LOCAL)
    expect(() => bindParam(document, /** @type {string} */ (turn.id), 'center.0', 'x', LOCAL)).toThrow(/own centre/)
  })
})

describe('the pivot follows the body (TODO/core-118)', () => {
  it('a turn records that it follows the body, with the centre it had when it was made', () => {
    const document = boundBar()
    const turn = rotateRecord(document, 'bar', [0, 0, 90])
    expect(turn.params?.pivot).toBe('body')
    expectVecClose(/** @type {number[]} */ (turn.params?.center), [0, 0, 5])
  })

  it('a bound-centre bar turned 90° stays centred when the variable changes', () => {
    const document = boundBar()
    document.append(rotateRecord(document, 'bar', [0, 0, 90]), LOCAL)
    expectVecClose(boxOf(document, 'bar').center, [0, 0, 5])
    expectVecClose(boxOf(document, 'bar').size, [10, 40, 10])

    setVariable(document, 'x', 50, LOCAL)
    expectVecClose(boxOf(document, 'bar').center, [50, 0, 5])
    expectVecClose(boxOf(document, 'bar').size, [10, 40, 10])

    setVariable(document, 'x', -25, LOCAL)
    expectVecClose(boxOf(document, 'bar').center, [-25, 0, 5])
  })

  it('an existing record with an explicit centre turns about that centre exactly as before', () => {
    const document = boundBar()
    document.append(
      { id: 'old-turn', op: 'transform.rotate', target: 'bar', supersedes: 'bar', params: { angles: [0, 0, 90], center: [10, 0, 5], rotation: [0, 0, 90] } },
      LOCAL,
    )
    setVariable(document, 'x', 50, LOCAL)
    // (50, 0) about (10, 0) by 90° → (10, 40).
    expectVecClose(boxOf(document, 'bar').center, [10, 40, 5])
  })

  it('a record with no centre still turns about the world origin', () => {
    const document = boundBar()
    document.append({ id: 'bare-turn', op: 'transform.rotate', target: 'bar', supersedes: 'bar', params: { angles: [0, 0, 90] } }, LOCAL)
    setVariable(document, 'x', 50, LOCAL)
    expectVecClose(boxOf(document, 'bar').center, [0, 50, 5])
  })

  it('the built lineage carries the centre the turn was really made about, for the sketch frame', () => {
    const document = boundBar()
    document.append(rotateRecord(document, 'bar', [0, 0, 90]), LOCAL)
    setVariable(document, 'x', 50, LOCAL)
    const built = document.builtLineageOf('bar')
    expectVecClose(built[0].params?.center, [50, 0, 5])
    expectVecClose(built[1].params?.center, [50, 0, 5])
    expect(built[1].params?.pivot).toBeUndefined()
    // The raw lineage is untouched: the binding and the marker are what the user wrote.
    expect(document.lineageOf('bar')[0].params?.center[0]).toEqual({ $var: 'x' })
    expect(document.lineageOf('bar')[1].params?.pivot).toBe('body')
    // A point one along local X ends up one along world Y, from the bar's real centre.
    expectVecClose(frameApply(sketchFrameOf(built), [1, 0, 0]), [50, 1, 5])
  })

  it('editing the centre of a turn that follows the body pins the turn to that centre', () => {
    const document = boundBar()
    const turn = rotateRecord(document, 'bar', [0, 0, 90])
    document.append(turn, LOCAL)
    const edited = stepParamEditRecord(document, /** @type {string} */ (turn.id), { center: [10, 0, 5] })
    expect(edited?.params?.center).toEqual([10, 0, 5])
    expect(edited?.params?.pivot).toBeUndefined()
  })
})

describe('a bound angle (TODO/core-118)', () => {
  it('an angle bound to a choice-dependent number updates the body', () => {
    const { document } = cameraBar()
    expectVecClose(boxOf(document, 'bar').size, [10, 40, 10])
    setVariable(document, 'camera', 'hq', LOCAL)
    expectVecClose(boxOf(document, 'bar').size, [40, 10, 10])
    setVariable(document, 'camera', 'v2', LOCAL)
    expectVecClose(boxOf(document, 'bar').size, [10, 40, 10])
  })

  it('the body reports the rotation the bound angle produced, through a later move', () => {
    const { document } = cameraBar()
    document.append(translateRecord(document, 'bar', [0, 30, 0]), LOCAL)
    expectSameOrientation(rotationOf(document, 'bar'), [0, 0, 90])

    setVariable(document, 'camera', 'hq', LOCAL)
    expectSameOrientation(rotationOf(document, 'bar'), [0, 0, 180])
    expectVecClose(boxOf(document, 'bar').center, [0, 30, 5])
  })

  it('a later turn composes on top of whatever the bound angle now is', () => {
    const { document } = cameraBar()
    setVariable(document, 'camera', 'hq', LOCAL)
    document.append(rotateRecord(document, 'bar', [0, 0, 90]), LOCAL)
    expectSameOrientation(rotationOf(document, 'bar'), [0, 0, 270])

    // The later turn was committed while the bound angle was 180; switching back must not
    // leave its stale carried copy behind.
    setVariable(document, 'camera', 'v2', LOCAL)
    expectSameOrientation(rotationOf(document, 'bar'), [0, 0, 180])
    expectVecClose(boxOf(document, 'bar').size, [40, 10, 10])
  })

  it('a typed absolute rotation lands where it was typed after the bound angle changed', () => {
    const { document } = cameraBar()
    setVariable(document, 'camera', 'hq', LOCAL)
    document.append(rotateToRecord(document, 'bar', [0, 0, 90]), LOCAL)
    expectSameOrientation(rotationOf(document, 'bar'), [0, 0, 90])
    expectVecClose(boxOf(document, 'bar').size, [10, 40, 10])
  })

  it('the built lineage carries the resolved angle', () => {
    const { document, turnId } = cameraBar()
    setVariable(document, 'camera', 'hq', LOCAL)
    const built = document.builtLineageOf('bar')
    const turn = built.find((record) => record.id === turnId)
    expect(turn?.params?.angles).toEqual([0, 0, 180])
    expect(document.recordOf(turnId)?.params?.angles[2]).toEqual({ $var: 'turn' })
  })

  it('a lineage with no bound angle keeps reading its carried rotation literally', () => {
    const document = createDocument()
    document.append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [40, 10, 10], center: [0, 0, 5] } }, LOCAL)
    // A hand-written carried value that does not match the angles: read back as written.
    document.append(
      { id: 'odd', op: 'transform.rotate', target: 'bar', supersedes: 'bar', params: { angles: [0, 0, 90], center: [0, 0, 5], rotation: [0, 0, 45] } },
      LOCAL,
    )
    expect(rotationOf(document, 'bar')).toEqual([0, 0, 45])
  })
})
