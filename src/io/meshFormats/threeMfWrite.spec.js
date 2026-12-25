// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { listZipEntries, readZipEntry } from '../../core/zip.js'
import { parseThreeMf } from './threeMf.js'
import { writeThreeMf } from './threeMfWrite.js'

const { booleans, primitives } = modeling

/** @param {number} size @param {[number, number, number]} [center] */
const cube = (size, center = [0, 0, 0]) => primitives.cuboid({ size: [size, size, size], center })

/** @param {Uint8Array} zip */
function modelEntry(zip) {
  const listed = listZipEntries(zip)
  if (!listed.ok) throw new Error(listed.reason)
  return /** @type {any} */ (listed.entries.get('3D/3dmodel.model'))
}

/** @param {Uint8Array} bytes */
async function modelText(bytes) {
  const read = await readZipEntry(bytes, modelEntry(bytes), 1 << 26)
  if (!read.ok) throw new Error(read.reason)
  return new TextDecoder().decode(read.bytes)
}

/** @param {Uint8Array} bytes */
async function readBack(bytes) {
  const read = await parseThreeMf(bytes)
  if (!read.ok) throw new Error(read.reason)
  return read
}

/** @param {ArrayLike<number>} positions */
function boxOf(positions) {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (let index = 0; index < positions.length; index += 1) {
    const axis = index % 3
    box[axis] = Math.min(box[axis], positions[index])
    box[axis + 3] = Math.max(box[axis + 3], positions[index])
  }
  return box
}

describe('writeThreeMf (io-066)', () => {
  it('reads back as the same parts, names, colours and sizes, in millimetres', async () => {
    // On the serializers' snap grid (2e-5 mm for this size), which 3MF shares with STL.
    const { bytes, triangleCount } = await writeThreeMf([
      { name: 'Sign', parts: [
        { name: 'Base', color: 0xffffff, solid: cube(2, [1.25, 0.5, 0.1234]) },
        { name: 'Letter', color: 0xff0000, solid: cube(1, [4, 0, 0]) },
      ] },
    ])
    const read = await readBack(bytes)
    expect(read.unitScale).toBe(1)
    expect(read.parts.map(({ name, color, colorAlpha }) => ({ name, color, colorAlpha }))).toEqual([
      { name: 'Base', color: 0xffffff, colorAlpha: undefined },
      { name: 'Letter', color: 0xff0000, colorAlpha: undefined },
    ])
    const boxes = read.parts.map((part) => boxOf(part.positions))
    const wanted = [[0.25, -0.5, -0.8766, 2.25, 1.5, 1.1234], [3.5, -0.5, -0.5, 4.5, 0.5, 0.5]]
    boxes.forEach((box, part) => box.forEach((value, index) => expect(Math.abs(value - wanted[part][index])).toBeLessThan(1e-6)))
    expect(triangleCount).toBe(24)
    expect(read.triangleCount).toBe(24)
  })

  it('puts a body with several parts under one parent object, and a body with one straight in the build', async () => {
    const text = await modelText((await writeThreeMf([
      { name: 'Sign', parts: [{ name: 'A', color: 1, solid: cube(1) }, { name: 'B', color: 2, solid: cube(1, [5, 0, 0]) }] },
      { name: 'Cube 1', parts: [{ name: 'Cube 1', color: 1, solid: cube(1, [9, 0, 0]) }] },
    ])).bytes)
    expect(text.match(/<item /g)).toHaveLength(2)
    expect(text.match(/<component /g)).toHaveLength(2)
    // The core specification: an object made of components carries no property of its own.
    expect(text).toMatch(/<object id="\d+" type="model" name="Sign"><components>/)
    expect(text).toContain('unit="millimeter"')
  })

  it('gives every colour a colour group of its own, the one form OrcaSlicer and Bambu Studio both read', async () => {
    const text = await modelText((await writeThreeMf([
      { name: 'S', parts: [
        { name: 'A', color: 0xff0000, solid: cube(1) },
        { name: 'B', color: 0x0000ff, solid: cube(1, [3, 0, 0]) },
        { name: 'C', color: 0xff0000, solid: cube(1, [6, 0, 0]) },
      ] },
    ])).bytes)
    expect(text).toContain('xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"')
    expect([...text.matchAll(/<m:colorgroup id="(\d+)"><m:color color="([^"]+)"\/><\/m:colorgroup>/g)].map((m) => [m[1], m[2]])).toEqual([['1', '#FF0000'], ['2', '#0000FF']])
    expect([...text.matchAll(/ pid="(\d+)" pindex="0"/g)].map((m) => m[1])).toEqual(['1', '2', '1'])
  })

  it('escapes markup in names, and drops what XML 1.0 cannot hold', async () => {
    const { bytes } = await writeThreeMf([
      { name: '</object><!DOCTYPE x>', parts: [
        { name: `<b> & "quoted" 'it'`, color: 1, solid: cube(1) },
        { name: 'a\u0000b\u001fc\ufffed\ud800e\tf', color: 1, solid: cube(1, [3, 0, 0]) },
        { name: '\u0001', color: 1, solid: cube(1, [6, 0, 0]) },
      ] },
    ])
    const read = await readBack(bytes)
    expect(read.parts.map((part) => part.name)).toEqual([`<b> & "quoted" 'it'`, 'abcde f', '</object><!DOCTYPE x>'])
    expect(await modelText(bytes)).not.toContain('<!DOCTYPE')
  })

  it('writes the same bytes for the same input', async () => {
    const build = async () => (await writeThreeMf([{ name: 'S', parts: [{ name: 'A', color: 3, solid: primitives.cylinder({ radius: 3, height: 4, segments: 24 }) }] }])).bytes
    expect(await build()).toEqual(await build())
  })

  it('shares corners, so every side of a boolean result is walked once each way by index', async () => {
    const solid = booleans.subtract(cube(20), primitives.cylinder({ radius: 3.3, height: 40, segments: 32 }))
    const text = await modelText((await writeThreeMf([{ name: 'S', parts: [{ name: 'A', color: 3, solid }] }])).bytes)
    /** @type {Map<string, number>} */
    const sides = new Map()
    for (const [, ...corners] of text.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"\/>/g)) {
      expect(new Set(corners).size).toBe(3)
      corners.forEach((from, at) => sides.set(`${from}>${corners[(at + 1) % 3]}`, (sides.get(`${from}>${corners[(at + 1) % 3]}`) ?? 0) + 1))
    }
    expect(sides.size).toBeGreaterThan(30)
    for (const [side, count] of sides) {
      expect(count).toBe(1)
      expect(sides.get(side.split('>').reverse().join('>'))).toBe(1)
    }
  })

  it('refuses a coordinate that is not a number, rather than writing one', async () => {
    const solid = cube(1)
    solid.polygons[0].vertices[0][0] = Number.NaN
    await expect(async () => writeThreeMf([{ name: 'S', parts: [{ name: 'A', color: 3, solid }] }])).rejects.toThrow(/finite/)
  })

  it('deflates the model, and the reader of imports reads it (io-068)', async () => {
    const { bytes } = await writeThreeMf([{ name: 'S', parts: [{ name: 'A', color: 3, solid: primitives.cylinder({ radius: 3, height: 4, segments: 64 }) }] }])
    const entry = modelEntry(bytes)
    expect(entry.method).toBe(8)
    expect(entry.compressedSize).toBeLessThan(entry.uncompressedSize / 2)
    expect((await readBack(bytes)).parts.map((part) => part.name)).toEqual(['S'])
  })
})
