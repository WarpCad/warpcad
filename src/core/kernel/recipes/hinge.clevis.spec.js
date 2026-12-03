// SPDX-License-Identifier: AGPL-3.0-or-later
// `hinge.clevis` (TODO/core-095): the PiPiece camera-to-screen pivot. Its parts, the bolt and
// hardware clear of both halves at a close fit, the tang never meeting the clevis across the
// range, every pin and nut style closed, the PiPiece flow (a box unioned with `clevis`, less
// `keepOutB`) closed and clear of the tang through a real document, core-064's rule re-run with
// `keepOutB`, and a save and reload.
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { keepsToolBody } from '../../booleanConsumes.js'
import { createDocument } from '../../document.js'
import { booleanRecord } from '../../operationRecords.js'
import { parseProject, serializeProject } from '../../project.js'
import { hingeDimensions } from '../../hinge/dimensions.js'
import { exportSolidsOf, isGroup } from '../group.js'
import { evaluateOp } from '../index.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'

vi.setConfig({ testTimeout: 60_000 })

const { booleans, measurements, primitives } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

const LOCAL = Object.freeze({ origin: 'local' })

/**
 * @param {Record<string, unknown>} params
 * @returns {Record<string, Geom3>}
 */
function partsOf(params) {
  const value = evaluateOp('hinge.clevis', params)
  if (!isGroup(value)) throw new Error('expected a Group')
  return /** @type {Record<string, Geom3>} */ (value.parts)
}

/** @param {Geom3} solid */
const volume = (solid) => measurements.measureVolume(solid)
/**
 * @param {Geom3} a
 * @param {Geom3} b
 */
const overlap = (a, b) => volume(booleans.intersect(a, b))
/** @param {Geom3} solid */
const openEdges = (solid) => openEdgesOf(makeWatertight(solid)).openEdges

describe('hinge.clevis parts', () => {
  it('a bolted pivot is the clevis, the tang and its hardware; the drill parts are hidden', () => {
    const value = evaluateOp('hinge.clevis', {})
    if (!isGroup(value)) throw new Error('expected a Group')
    expect(value.names).toEqual(['clevis', 'tang', 'bolt', 'washer', 'springWasher', 'nut'])
    expect(Object.keys(value.parts)).toEqual(expect.arrayContaining(['keepOutA', 'keepOutB', 'boltBore']))
  })

  it('exports one shell per visible part, never the keep-outs', () => {
    const value = evaluateOp('hinge.clevis', {})
    expect(exportSolidsOf(/** @type {any} */ (value)).map((s) => s.part)).toEqual(['clevis', 'tang', 'bolt', 'washer', 'springWasher', 'nut'])
  })
})

describe('the bolt and its hardware clear both halves at a close fit', () => {
  for (const params of [{}, { nutStyle: 'proud', head: 'proud', plainWashers: 'both', springWasherAt: 'nut' }, { nutType: 'nyloc' }, { springWasher: 'disc' }, { boltSize: 'm3' }, { boltSize: 'm8' }]) {
    it(JSON.stringify(params), () => {
      const parts = partsOf(params)
      for (const name of ['bolt', 'nut', 'washer', 'springWasher', 'nutWasher']) {
        if (!parts[name]) continue
        expect(overlap(parts[name], parts.clevis), `${name} ∩ clevis`).toBeLessThan(1e-6)
        expect(overlap(parts[name], parts.tang), `${name} ∩ tang`).toBeLessThan(1e-6)
      }
    })
  }

  it('the head sits flush in its counterbore, and the nut flush in its trap', () => {
    const d = hingeDimensions('hinge.clevis', {})
    const [headMin] = measurements.measureBoundingBox(partsOf({}).bolt)
    expect(headMin[0]).toBeCloseTo(-d.lengthMm / 2, 6)
    const [, nutMax] = measurements.measureBoundingBox(partsOf({}).nut)
    expect(nutMax[0]).toBeCloseTo(d.lengthMm / 2, 6)
  })
})

describe('the tang never meets the clevis across the range, sampled at 15°', () => {
  for (const params of [{}, { pin: 'printInPlace' }, { pin: 'printInPlace', pinStyle: 'cone' }, { pin: 'rod' }]) {
    it(JSON.stringify(params), () => {
      const { range } = hingeDimensions('hinge.clevis', params)
      const poses = []
      for (let a = Math.ceil(range.minDeg / 15) * 15; a <= range.maxDeg; a += 15) poses.push(a)
      poses.push(range.maxDeg)
      for (const angleDeg of poses) {
        const { clevis, tang } = partsOf({ ...params, angleDeg })
        expect(overlap(clevis, tang), `${angleDeg}°`).toBeLessThan(1e-6)
      }
    })
  }

  it('the pose turns the tang only: its base swings from +Y to +Z at 90°', () => {
    const flat = partsOf({})
    const up = partsOf({ angleDeg: 90 })
    expect(measurements.measureBoundingBox(up.clevis)).toEqual(measurements.measureBoundingBox(flat.clevis))
    expect(measurements.measureBoundingBox(flat.tang)[1][1]).toBeCloseTo(15, 6)
    expect(measurements.measureBoundingBox(up.tang)[1][2]).toBeCloseTo(15, 6)
  })
})

describe('every clevis is closed', () => {
  for (const params of [
    {},
    { clevisBase: 'none' },
    { pin: 'printInPlace' },
    { pin: 'printInPlace', bore: 'round' },
    { pin: 'printInPlace', pinStyle: 'cone' },
    { pin: 'rod' },
    { nutStyle: 'proud' },
    { nutStyle: 'insert' },
    { nutStyle: 'selfTap' },
    { nutType: 'nyloc' },
    { springWasher: 'disc' },
    { springWasher: 'none', plainWashers: 'none', boltSize: 'm1.6' },
    { springWasher: 'none', plainWashers: 'none', boltSize: 'm20' },
    { angleDeg: 90 },
  ]) {
    it(JSON.stringify(params), () => {
      for (const [name, solid] of Object.entries(partsOf(params))) expect(openEdges(solid), name).toBe(0)
    })
  }
})

describe('a body under the tang, with the tang turned up off it, less keepOutA, is closed (TODO/core-105)', () => {
  // Posed, the tang's block leaves the bottom and only its disc reaches z = -R. At any pose a whole
  // number of facets (7.5°) the disc's row of corners was lowest, on the top front edge (y = 0,
  // z = -R) of a body let in under the tang: a line contact, an edge four faces share (two of the
  // disc's bottom facets, the body's front and top), which keepOutA's ends cut short and the repair
  // could not close. 1 open edge.
  for (const params of [
    { pin: 'rod', angleDeg: 90 },
    { pin: 'rod', angleDeg: 135 },
    { angleDeg: 30 },
    { angleDeg: 45 },
    { angleDeg: 60 },
    { angleDeg: 90 },
  ]) {
    it(`${JSON.stringify(params)}: closed in both orders, and clear of the clevis`, () => {
      const R = hingeDimensions('hinge.clevis', params).knuckleRadiusMm
      const underTang = primitives.cuboid({ size: [44, 19, 9], center: [0, 9.5, -R - 4.5] })
      const { clevis, tang, keepOutA } = partsOf(params)
      const orders = {
        'union, then less keepOutA': booleans.subtract(booleans.union(underTang, tang), keepOutA),
        'less keepOutA, then union': booleans.union(booleans.subtract(underTang, keepOutA), tang),
      }
      for (const [order, body] of Object.entries(orders)) {
        expect(openEdgesOf(makeWatertight(body), { limit: 5 }), order).toEqual({ openEdges: 0, where: [] })
        expect(overlap(body, clevis), order).toBeLessThan(1e-6)
      }
    })
  }

  // At ±180° (only the baseless clevis turns that far) the tang's block lies flat along −Y, its
  // bottom at -R, and met the body's top front edge (y = 0, z = -R) along a line: the block's
  // bottom, a 16 µm strip of its end face under the disc's flat facet, and the body's front and
  // top shared one edge. 1 open edge (TODO/core-106).
  for (const params of [
    { clevisBase: 'none', angleDeg: 180 },
    { clevisBase: 'none', angleDeg: -180 },
  ]) {
    it(`${JSON.stringify(params)}: closed in both orders, and clear of the clevis (TODO/core-106)`, () => {
      const R = hingeDimensions('hinge.clevis', params).knuckleRadiusMm
      const underTang = primitives.cuboid({ size: [44, 19, 9], center: [0, 9.5, -R - 4.5] })
      const { clevis, tang, keepOutA } = partsOf(params)
      const orders = {
        'union, then less keepOutA': booleans.subtract(booleans.union(underTang, tang), keepOutA),
        'less keepOutA, then union': booleans.union(booleans.subtract(underTang, keepOutA), tang),
      }
      for (const [order, body] of Object.entries(orders)) {
        expect(openEdgesOf(makeWatertight(body), { limit: 5 }), order).toEqual({ openEdges: 0, where: [] })
        expect(overlap(body, clevis), order).toBeLessThan(1e-6)
      }
    })
  }

  it('at 90° the tang’s lowest point is a facet half a sagitta up; at 0° its block still sits flat at -R', () => {
    const d = hingeDimensions('hinge.clevis', {})
    const R = d.knuckleRadiusMm
    const lowestOf = (/** @type {Geom3} */ solid) => measurements.measureBoundingBox(solid)[0][2]
    expect(lowestOf(partsOf({ angleDeg: 90 }).tang)).toBeCloseTo(-R * Math.cos(Math.PI / d.segments), 9)
    expect(lowestOf(partsOf({}).tang)).toBeCloseTo(-R, 9)
  })
})

describe('the PiPiece flow: camera housing ∪ clevis, less keepOutB', () => {
  /** The camera housing: a box the clevis's base plate sits 1 mm into, across its whole length. */
  function housing() {
    const d = hingeDimensions('hinge.clevis', {})
    const lug = /** @type {NonNullable<typeof d.lug>} */ (d.lug)
    const top = -lug.lengthMm - lug.baseThicknessMm + 1
    /** @type {[number, number, number]} */
    const size = [d.lengthMm + 10, 20, 30]
    /** @type {[number, number, number]} */
    const center = [0, top - 10, 0]
    return { d, size, center }
  }

  it('is closed and clear of the tang, the bolt and the washers, at 0° and 90°', () => {
    const { size, center } = housing()
    const box = primitives.cuboid({ size, center })
    for (const angleDeg of [0, 90]) {
      const parts = partsOf({ angleDeg })
      const camera = booleans.subtract(booleans.union(box, parts.clevis), parts.keepOutB)
      expect(openEdges(camera)).toBe(0)
      expect(overlap(camera, parts.tang)).toBeLessThan(1e-6)
      for (const name of ['bolt', 'washer', 'springWasher', 'nut']) expect(overlap(camera, parts[name]), name).toBeLessThan(1e-6)
    }
  })

  it('in a document, through the toolbar’s records: Union and Subtract on the clevis part keep the tang and hardware (ui-141)', () => {
    const { size, center } = housing()
    const document = createDocument()
    document.append({ id: 'camera', op: 'primitive.cuboid', name: 'Camera', params: { size, center } }, LOCAL)
    document.append({ id: 'pivot', op: 'hinge.clevis', name: 'Clevis pivot 1', params: { boltSize: 'm5', springWasher: 'split', springWasherAt: 'head', nutStyle: 'trap' } }, LOCAL)
    // The clevis part first, so the group's other parts stay; then the camera housing.
    const union = booleanRecord(document, 'boolean.union', [
      { id: 'pivot', terminal: 'pivot', name: 'Clevis pivot 1', ref: { id: 'pivot', pieces: 'clevis' } },
      { id: 'camera', terminal: 'camera', name: 'Camera', ref: 'camera' },
    ])
    document.append(union, LOCAL)
    const unionId = /** @type {string} */ (union.id)
    const cut = booleanRecord(document, 'boolean.subtract', [
      { id: 'pivot', terminal: unionId, name: 'Union 1', ref: { id: unionId, pieces: 'clevis' } },
      { id: 'pivot', terminal: unionId, name: 'Union 1', ref: { id: unionId, pieces: 'keepOutB' } },
    ])
    document.append(cut, LOCAL)
    const bodies = document.bodies()
    expect(bodies).toHaveLength(1)
    const result = /** @type {any} */ (bodies[0].geometry)
    expect(result.names).toEqual(['clevis', 'tang', 'bolt', 'washer', 'springWasher', 'nut'])
    expect(openEdges(result.parts.clevis)).toBe(0)
    expect(overlap(result.parts.clevis, result.parts.tang)).toBeLessThan(1e-6)
    expect(volume(result.parts.clevis)).toBeGreaterThan(volume(partsOf({}).clevis) + 1000)

    // Save and reload: the hinge and its params come back, and so does the cut.
    const parsed = parseProject(serializeProject(document))
    const reopened = createDocument()
    reopened.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    expect(reopened.bodies().map((body) => body.id)).toEqual([cut.id])
    expect(volume(/** @type {any} */ (reopened.bodies()[0].geometry).parts.clevis)).toBeCloseTo(volume(result.parts.clevis), 6)
    const record = parsed.entries.map((entry) => /** @type {any} */ (entry).record ?? entry).find((r) => r.id === 'pivot')
    expect(record.params).toEqual({ boltSize: 'm5', springWasher: 'split', springWasherAt: 'head', nutStyle: 'trap' })
  })
})

describe('core-064 re-run with keepOutB: a cut with only the hinge’s drill parts leaves the hinge', () => {
  it('Subtract a separate housing by keepOutB: the housing is retired, the pivot stays', () => {
    const document = createDocument()
    document.append({ id: 'screen', op: 'primitive.cuboid', name: 'Screen', params: { size: [30, 20, 20], center: [0, 0, 0] } }, LOCAL)
    document.append({ id: 'pivot', op: 'hinge.clevis', name: 'Clevis pivot 1', params: {} }, LOCAL)
    const operand = { id: 'pivot', terminal: 'pivot', name: 'Clevis pivot 1', ref: { id: 'pivot', pieces: 'keepOutB' } }
    expect(keepsToolBody(document, 'boolean.subtract', operand, 1)).toBe(true)
    const cut = booleanRecord(document, 'boolean.subtract', [{ id: 'screen', terminal: 'screen', name: 'Screen', ref: 'screen' }, operand])
    expect(cut.consumes).toEqual(['screen'])
    document.append(cut, LOCAL)
    expect(document.bodies().map((body) => body.id)).toEqual(['pivot', cut.id])
  })
})
