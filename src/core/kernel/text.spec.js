// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { getEntry } from './registry.js'
import { MAX_LABEL_CHARS, solidOfStrokes } from './text.js'
import { evaluate, evaluateOp } from './index.js'
import { makeWatertight, openEdgesOf } from './watertight.js'
import { PRINTABLE, areaOfStrokes, volumeOfLabel, writtenStl } from './__fixtures__/strokeLabels.js'
import { LIBRARY_SECTIONS, restingCenter } from '../library.js'

const { measurements, geometries } = modeling

/**
 * @param {Record<string, any>} params
 * @returns {import('@jscad/modeling').geometries.geom3.Geom3}
 */
function build(params) {
  return /** @type {any} */ (getEntry('text.label').build?.({ params, inputs: [] }))
}

/** @param {any} solid */
function size(solid) {
  const [min, max] = measurements.measureBoundingBox(solid)
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
}

describe('text.label (TODO/render-002)', () => {
  it('is a 0-operand native op with Library metadata', () => {
    const entry = getEntry('text.label')
    expect(entry.kind).toBe('native')
    expect(entry.operandCount).toBe(0)
    expect(entry.ui?.label).toBe('Text')
  })

  it('extrudes a string into a solid whose thickness is heightMm', () => {
    const solid = build({ text: 'HI', size: 10, strokeWidth: 1.5, height: 3 })
    expect(geometries.geom3.isA(solid)).toBe(true)
    const [w, d, h] = size(solid)
    expect(h).toBeCloseTo(3, 6)
    expect(w).toBeGreaterThan(5)
    // `size` is the cap height; stroke ends are flat, so nothing is added above it.
    expect(d).toBeCloseTo(10, 1)
  })

  it('a longer string is wider than a shorter one at the same size', () => {
    const a = size(build({ text: 'AB', size: 10, strokeWidth: 1, height: 2 }))[0]
    const b = size(build({ text: 'ABCD', size: 10, strokeWidth: 1, height: 2 }))[0]
    expect(b).toBeGreaterThan(a * 1.6)
  })

  it('is centred on `center` by bounding box, like every primitive', () => {
    const solid = build({ text: 'Hi', size: 10, strokeWidth: 1, height: 2, center: [5, -7, 20] })
    const [min, max] = measurements.measureBoundingBox(solid)
    expect((min[0] + max[0]) / 2).toBeCloseTo(5, 6)
    expect((min[1] + max[1]) / 2).toBeCloseTo(-7, 6)
    expect((min[2] + max[2]) / 2).toBeCloseTo(20, 6)
  })

  it('throws on an empty or whitespace-only string rather than returning nothing', () => {
    expect(() => build({ text: '', size: 10, strokeWidth: 1, height: 2 })).toThrow(/text\.label.*text/)
    expect(() => build({ text: '   ', size: 10, strokeWidth: 1, height: 2 })).toThrow(/drawable/)
  })

  it.each(['size', 'strokeWidth', 'height'])('rejects a non-positive %s', (key) => {
    const params = { text: 'A', size: 10, strokeWidth: 1, height: 2, [key]: 0 }
    expect(() => build(params)).toThrow(new RegExp(`text\\.label.*${key}`))
  })

  it('evaluates through the real fold to a solid', () => {
    const solid = evaluateOp('text.label', { text: 'A', size: 10, strokeWidth: 1, height: 2 })
    expect(geometries.geom3.isA(solid)).toBe(true)
  })

  it('has a Library row in its own section, resting on the working plane', () => {
    const section = LIBRARY_SECTIONS.find((s) => s.id === 'text')
    expect(section?.title).toBe('Text')
    const [row] = section?.rows ?? []
    expect(row.op).toBe('text.label')
    expect(row.operandCount).toBe(0)
    const [x, y, z] = restingCenter('text.label', row.defaults, { x: 12, y: 8 })
    expect(x).toBe(12)
    expect(y).toBe(8)
    expect(z).toBeCloseTo(row.defaults.height / 2, 6)
  })
})

describe('text.label length ceiling (TODO/core-132)', () => {
  it('accepts exactly the ceiling and refuses one character more, saying what to do', () => {
    expect(MAX_LABEL_CHARS).toBe(256)
    const solid = build({ text: 'I'.repeat(MAX_LABEL_CHARS), size: 10, strokeWidth: 1, height: 2 })
    expect(geometries.geom3.isA(solid)).toBe(true)
    expect(() => build({ text: 'I'.repeat(MAX_LABEL_CHARS + 1), size: 10, strokeWidth: 1, height: 2 })).toThrow(
      /text\.label: text is 257 characters.*256.*shorten/
    )
  })

  it('keeps empty and blank text refused', () => {
    expect(() => build({ text: '', size: 10, strokeWidth: 1, height: 2 })).toThrow(/at least one drawable/)
    expect(() => build({ text: '   ', size: 10, strokeWidth: 1, height: 2 })).toThrow(/at least one drawable/)
  })
})

/**
 * What is wrong with a label: open sides as built, repaired and in the STL, and either volume more than
 * 0.5 % out. Empty when nothing is.
 *
 * @param {{ text: string, size: number, strokeWidth: number, height: number }} params
 */
function faultsOf(params) {
  const solid = build(params)
  const written = writtenStl(solid)
  const volume = volumeOfLabel(params)
  const name = `${JSON.stringify(params.text)} ${params.size}/${params.strokeWidth}/${params.height}`
  const faults = []
  if (written.badSides > 0) faults.push(`${name}: ${written.badSides} bad sides in the STL`)
  const { openEdges } = openEdgesOf(makeWatertight(solid))
  if (openEdges > 0) faults.push(`${name}: ${openEdges} open edges`)
  for (const [where, measured] of /** @type {const} */ ([['solid', measurements.measureVolume(solid)], ['STL', written.volume]])) {
    const error = (measured / volume - 1) * 100
    if (Math.abs(error) > 0.5) faults.push(`${name}: ${where} volume ${error.toFixed(2)} % out`)
  }
  return faults
}

describe('text.label is one closed solid (TODO/core-213)', () => {
  const WORDS = ['Label', '208', 'Left', 'v2.8', 'WarpCad', 'Pi 5', 'A B', '8\n8', '\u00e9']

  it.each([10, 12])('for every printable character and the words at size %d', (size) => {
    expect([...PRINTABLE, ...WORDS].flatMap((text) => faultsOf({ text, size, strokeWidth: 1.5, height: 2 }))).toEqual([])
  })

  it('from size 4 to 50, stroke 0.6 to 3 and height 0.4 to 10', () => {
    const faults = []
    let turn = 0
    for (const size of [4, 7, 18, 50]) {
      for (const strokeWidth of [0.6, 1.5, 3]) {
        for (const text of [...PRINTABLE, ...WORDS]) {
          turn += 1
          faults.push(...faultsOf({ text, size, strokeWidth, height: [0.4, 2, 10][turn % 3] }))
        }
      }
    }
    expect(faults).toEqual([])
  }, 60_000)

  // Each came out open while this was being built: two parts of the letter meeting at one point, specks
  // where a folded edge pokes through, a cap corner in line with its neighbours, a needle of a cap triangle.
  it.each([
    ['G', 4, 2.2, 2],
    ['Pi 5', 4, 1, 0.4],
    ['}', 13.97, 1.79, 8.06],
    ['}', 20.1, 2.6, 2.6],
    ['&', 5, 3, 2],
    ['3a(', 5.9, 2.3, 0.8],
    ['@8B', 10, 8, 2],
    ['8', 10, 20, 2],
  ])('%s at size %d, stroke %d, height %d', (text, size, strokeWidth, height) => {
    expect(faultsOf({ text, size, strokeWidth, height })).toEqual([])
  })

  it('"8" weighs 189.4 mm3, with both of its holes open', () => {
    const solid = build({ text: '8', size: 10, strokeWidth: 1.5, height: 2 })
    // The task's 210.6 was sampled on JSCAD's caps, which covered part of a hole.
    expect(measurements.measureVolume(solid)).toBeCloseTo(189.4, 1)
    // The middle of each ring of the 8, out of the solid: no face of the top covers it.
    const top = geometries.geom3.toPolygons(solid).filter(({ vertices }) => vertices.every(([, , z]) => z > 0.99))
    /** @param {number} x @param {number} y */
    const covered = (x, y) =>
      top.some(({ vertices }) => vertices.every(([ax, ay], at) => {
        const [bx, by] = vertices[(at + 1) % vertices.length]
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0
      }))
    expect(covered(0, 2.7)).toBe(false)
    expect(covered(0, -2.1)).toBe(false)
    expect(covered(0, 0.7)).toBe(true)
  })

  // Sizes and volumes as they were before the change, for labels that were sound then.
  it.each([
    ['HI', 202],
    ['1', 78.5108],
    ['O', 171.004],
    ['B', 199.1138],
    ['a', 122.9679],
    ['i', 56.1645],
  ])('leaves "%s" as it was', (text, volume) => {
    expect(measurements.measureVolume(build({ text, size: 10, strokeWidth: 1.5, height: 2 }))).toBeCloseTo(volume, 2)
  })

  it('stays one solid when its letters do not touch', () => {
    const solid = build({ text: 'I I', size: 10, strokeWidth: 1, height: 2 })
    expect(geometries.geom3.isA(solid)).toBe(true)
    expect(measurements.measureVolume(solid)).toBeCloseTo(2 * 2 * 10 * 2, 3)
  })
})

describe('what a project does with a label (TODO/core-213)', () => {
  /** @param {string} text @param {any[]} records */
  const fold = (text, ...records) =>
    evaluate([{ id: 'text', op: 'text.label', params: { text, size: 10, strokeWidth: 1.5, height: 2 } }, ...records])

  // Saved steps find their face by its direction. The first six took these before; a corner of the
  // outline a fraction of a micrometre off its wall's line made them refuse.
  it.each(['E', 'R', 'a', 'g', 't', 'u', '8'])('rounds and bevels the top of "%s"', (text) => {
    for (const op of ['modify.filletRim', 'modify.chamferRim']) {
      const cut = /** @type {any} */ (fold(text, { id: 'cut', op, target: 'text', params: { radius: 0.2, orientation: 'z+' } }).byId.get('cut'))
      const written = writtenStl(cut)
      expect(written.badSides).toBe(0)
      const whole = volumeOfLabel({ text, size: 10, strokeWidth: 1.5, height: 2 })
      expect(written.volume).toBeLessThan(whole)
      expect(written.volume).toBeGreaterThan(whole * 0.97)
    }
  })

  it('splits "208" into two closed pieces', () => {
    const { byId } = fold('208', { id: 'cut', op: 'modify.splitWithJoint', target: 'text', params: { axis: 'x', offsetMm: 15, joint: 'none' } })
    const cut = /** @type {import('./group.js').Group} */ (byId.get('cut'))
    const pieces = cut.names.map((name) => writtenStl(cut.parts[name]))
    expect(pieces.map(({ badSides }) => badSides)).toEqual([0, 0])
    const whole = volumeOfLabel({ text: '208', size: 10, strokeWidth: 1.5, height: 2 })
    expect(Math.abs(pieces[0].volume + pieces[1].volume - whole)).toBeLessThan(whole * 0.001)
  })

  it.each(['8', 'Label', '208', '@', '&'])('cuts "%s" into a plate and stands it on one', (text) => {
    const half = volumeOfLabel({ text, size: 10, strokeWidth: 1.5, height: 1 })
    const plate = { id: 'plate', op: 'primitive.cuboid', params: { size: [40, 20, 2] } }
    const raised = { id: 'raised', op: 'transform.translate', target: 'text', params: { vector: [0, 0, 1] } }
    for (const [op, volume] of /** @type {const} */ ([['boolean.subtract', 1600 - half], ['boolean.union', 1600 + half]])) {
      const { byId } = fold(text, plate, raised, { id: 'both', op, operands: ['plate', 'raised'], params: {} })
      const written = writtenStl(/** @type {any} */ (byId.get('both')))
      expect(written.badSides).toBe(0)
      expect(Math.abs(written.volume - volume)).toBeLessThan(half * 0.01)
    }
  })
})

describe('solidOfStrokes (TODO/core-213)', () => {
  /** @typedef {[number, number]} Point */
  /** @type {Point[]} */
  const across = [[0, 0], [10, 0]]

  it('has nothing to thicken in no strokes, a single point or a stroke of no length', () => {
    expect(solidOfStrokes([], 1, 2)).toBeNull()
    expect(solidOfStrokes([[[3, 4]]], 1, 2)).toBeNull()
    expect(solidOfStrokes([[[3, 4], [3, 4]]], 1, 2)).toBeNull()
  })

  it.each([
    ['a repeated point', [[[0, 0], [5, 0], [5, 0], [10, 0]]], 40],
    ['a point in line', [[[0, 0], [5, 0], [10, 0]]], 40],
    ['the same stroke twice', [across, across], 40],
    ['the same stroke the other way', [across, [[10, 0], [0, 0]]], 40],
    ['a stroke that goes on along another', [across, [[5, 0], [15, 0]]], 60],
    ['strokes that touch along a side', [across, [[0, 2], [10, 2]]], 80],
    ['strokes that touch end to end', [across, [[10, 0], [20, 0]]], 80],
    ['strokes that touch at one corner', [across, [[10, 2], [20, 2]]], 80],
    ['strokes that cross', [across, [[5, -5], [5, 5]]], 72],
    ['strokes that do not meet', [across, [[0, 9], [10, 9]]], 80],
  ])('closes %s', (_name, strokes, volume) => {
    const solid = solidOfStrokes(/** @type {any} */ (strokes), 1, 2)
    if (solid === null) throw new Error('no solid')
    const written = writtenStl(solid)
    expect(written.badSides).toBe(0)
    // Where two parts share a corner, one is cut back 0.1 mm: 0.005 mm2 of its face.
    expect(Math.abs(written.volume - volume)).toBeLessThan(0.02)
  })

  it('measures strokes the way this spec does', () => {
    expect(areaOfStrokes([across, [[5, -5], [5, 5]]], 1)).toBeCloseTo(36, 9)
  })
})
