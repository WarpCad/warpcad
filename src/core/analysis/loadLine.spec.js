// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it } from 'vitest'

import { createDocument } from '../document.js'
import { triangleSoup } from '../kernel/meshQuery.js'
import { inPlaceRecord } from '../operationRecords.js'
import { rotateRecord, translateRecord } from '../transform.js'
import { resetUserParts } from '../userPart.js'
import { buildMeshAsset } from '../../io/meshAsset.js'
import { meshPartDefinition, withUnits } from '../../io/meshPart.js'
import { LOAD_LINES_PARAM, faceMiddleMm, loadLinesOf } from './loadLine.js'

/** `TODO/FIND-core-202` — where a load on a side of a lightened mesh acts, and when it is not known. */

const op = { origin: 'local' }

// The parts here share one op, and the registry of parts is shared by every document.
afterEach(resetUserParts)

/** @param {any[]} records */
function soupOf(records) {
  const document = createDocument()
  document.appendAll(records, op)
  return triangleSoup(/** @type {any} */ (/** @type {any} */ (document.bodies().at(-1)).geometry))
}
const box = (/** @type {string} */ id, /** @type {number[]} */ size, /** @type {number[]} */ center) => ({ id, op: 'primitive.cuboid', name: id, params: { size, center } })

/** @param {ArrayLike<number> | null | undefined} at @param {number[]} expected */
function expectAt(at, expected) {
  expect(at).toBeTruthy()
  expected.forEach((value, axis) => expect(/** @type {any} */ (at)[axis]).toBeCloseTo(value, 6))
}

describe('faceMiddleMm — the middle of a flat side, by area', () => {
  it('is the middle of a box’s face, whichever side', () => {
    const soup = soupOf([box('a', [80, 30, 10], [5, -2, 5])])
    expectAt(faceMiddleMm(soup, 'plusX'), [45, -2, 5])
    expectAt(faceMiddleMm(soup, 'minusX'), [-35, -2, 5])
    expectAt(faceMiddleMm(soup, 'plusY'), [5, 13, 5])
    expectAt(faceMiddleMm(soup, 'minusZ'), [5, -2, 0])
  })

  it('is weighed by area, not by how the face is cut into triangles, and only the outermost face counts', () => {
    // Its +x end is an L: 20 × 4 at z 2 and 4 × 12 at y −8, z 10.
    const soup = soupOf([
      box('a', [40, 20, 4], [0, 0, 2]),
      box('b', [40, 4, 12], [0, -8, 10]),
      box('c', [10, 4, 4], [0, 0, 6]),
      { id: 'w', op: 'boolean.union', name: 'w', target: 'a', operands: ['b', 'c'], consumes: ['a', 'b', 'c'] },
    ])
    const [flat, up] = [80, 48]
    expectAt(faceMiddleMm(soup, 'plusX'), [20, (-8 * up) / (flat + up), (2 * flat + 10 * up) / (flat + up)])
  })

  it('is null where a side is a round or a point', () => {
    expect(faceMiddleMm(soupOf([{ id: 'c', op: 'primitive.cone', name: 'c', params: { diameter: 20, topDiameter: 0, height: 20 } }]), 'plusZ')).toBeNull()
    expect(faceMiddleMm(soupOf([{ id: 's', op: 'primitive.sphere', name: 's', params: { diameter: 20, segments: 30 } }]), 'plusX')).toBeNull()
    expect(faceMiddleMm({ count: 0, positions: new Float64Array(0), normals: new Float64Array(0), areas: new Float64Array(0) }, 'plusX')).toBeNull()
  })
})

/** A 40 × 20 × 10 mm block as a lightened mesh, x 10…50, y 0…20, z 5…15, with middles a little off its own. */
const MIDDLES = { plusX: [50, 9.5, 9.75], minusZ: [30, 10.25, 5] }

/** @param {{ middles?: any, flat?: boolean, edit?: (definition: any) => any }} [options] */
async function meshBody({ middles = MIDDLES, flat = false, edit = (definition) => definition } = {}) {
  const positions = new Float32Array(24)
  for (let v = 0; v < 8; v += 1) positions.set([v & 1 ? 50 : 10, v & 2 ? 20 : 0, v & 4 && !flat ? 15 : 5], 3 * v)
  const quads = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]
  const record = await buildMeshAsset({ positions, indices: Uint32Array.from(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) })
  const definition = /** @type {any} */ (meshPartDefinition({ record, name: 'Light', triangleCount: 12 }))
  if (middles !== undefined) definition.records[1].params[LOAD_LINES_PARAM] = middles
  const document = createDocument()
  document.importUserPart(edit(definition), () => [{ id: 'light', op: definition.op, name: 'Light 1', params: {} }], op)
  return document
}
/** @param {any} document @param {string} [id] */
const linesOf = (document, id = 'light') => loadLinesOf(document, document.bodies().find((/** @type {any} */ body) => body.id === id))
/** @param {any} document @param {string} id */
const terminalOf = (document, id) => document.bodies().find((/** @type {any} */ body) => body.id === id).recordId

describe('loadLinesOf — the saved middles, where the body is now', () => {
  it('puts them on the mesh as it was placed, by side, and gives none for a side with none saved', async () => {
    const lines = linesOf(await meshBody())
    // The import centres the mesh on x = y = 0 with its lowest point at z = 0: moved by (−30, −10, −5).
    expect(Object.keys(lines).sort()).toEqual(['minusZ', 'plusX'])
    expectAt(lines.plusX, [20, -0.5, 4.75])
    expectAt(lines.minusZ, [0, 0.25, 0])
  })

  it('follows a move and quarter turns, and names the side the face is on now', async () => {
    const document = await meshBody()
    document.append(translateRecord(document, 'light', [100, 0, 3]), op)
    expectAt(linesOf(document).plusX, [120, -0.5, 7.75])
    document.append({ id: 'turn', op: 'transform.rotate', target: terminalOf(document, 'light'), supersedes: terminalOf(document, 'light'), params: { angles: [0, 0, 90], center: [100, 0, 0] } }, op)
    const lines = linesOf(document)
    expect(Object.keys(lines).sort()).toEqual(['minusZ', 'plusY'])
    expectAt(lines.plusY, [100.5, 20, 7.75])
  })

  it('stretches with a resize, one axis at a time', async () => {
    const document = await meshBody()
    const terminal = terminalOf(document, 'light')
    document.append(inPlaceRecord(document, 'modify.enlarge', { id: 'light', terminal, name: 'Light 1', ref: terminal }, { deltaMm: [0, 20, 0] }), op)
    const body = document.bodies().find((/** @type {any} */ entry) => entry.id !== undefined)
    expectAt(linesOf(document, /** @type {any} */ (body).id).plusX, [20, -1, 4.75])
  })

  it('goes across with a mirror, to the other side', async () => {
    const document = await meshBody()
    document.append({ id: 'copy', op: 'transform.mirror', name: 'Mirror', target: terminalOf(document, 'light'), params: { axis: 'x', pointMm: [50, 0, 0] } }, op)
    const lines = linesOf(document, 'copy')
    expect(Object.keys(lines).sort()).toEqual(['minusX', 'minusZ'])
    expectAt(lines.minusX, [80, -0.5, 4.75])
  })

  it('reads the file in other units with the mesh', async () => {
    const lines = linesOf(await meshBody({ edit: (definition) => withUnits(definition, 'cm') }))
    expectAt(lines.plusX, [200, -5, 47.5])
  })

  it('leaves out a face that is not square to a world axis, and keeps the one that is', async () => {
    const document = await meshBody()
    document.append(rotateRecord(document, 'light', [0, 0, 1]), op)
    expect(Object.keys(linesOf(document))).toEqual(['minusZ'])
  })

  it('gives none once anything is cut from it or joined to it, or it is grouped', async () => {
    for (const kind of ['boolean.subtract', 'boolean.union', 'group.assemble']) {
      const document = await meshBody()
      const terminal = terminalOf(document, 'light')
      document.append(box('tool', [6, 6, 30], [3.3, 2.2, 5]), op)
      const operands = kind === 'group.assemble' ? { operands: [terminal, 'tool'], params: { names: ['a', 'b'] } } : { target: terminal, operands: ['tool'] }
      document.append(/** @type {any} */ ({ id: 'whole', op: kind, name: 'Whole', ...operands, consumes: [terminal, 'tool'] }), op)
      expect(linesOf(document, 'whole')).toEqual({})
    }
  })

  it('gives none for a mesh with nothing usable saved, a flat mesh, or a body that is no mesh', async () => {
    for (const middles of [undefined, null, 7, 'plusX', [], {}, { plusX: 'x' }, { plusX: [1, 2] }, { plusX: [1, null, 3] }, { top: [1, 2, 3] }]) {
      const document = await meshBody({ edit: (definition) => {
        delete definition.records[1].params[LOAD_LINES_PARAM]
        if (middles !== undefined) definition.records[1].params[LOAD_LINES_PARAM] = middles
        return definition
      } })
      expect(linesOf(document)).toEqual({})
    }
    expect(linesOf(await meshBody({ flat: true }))).toEqual({})
    const document = createDocument()
    document.append(box('light', [40, 20, 10], [0, 0, 5]), op)
    expect(linesOf(document)).toEqual({})
  })

  it('survives a merge with another copy of the project', async () => {
    const mine = await meshBody()
    const theirs = createDocument()
    theirs.mergeFrom(mine.mergeState(), { origin: 'remote' })
    expectAt(linesOf(theirs).plusX, [20, -0.5, 4.75])
  })
})
