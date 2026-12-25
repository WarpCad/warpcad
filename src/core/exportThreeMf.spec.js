// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { parseThreeMf } from '../io/meshFormats/threeMf.js'
import { applyViewHides, planGroupMerge } from './groupMerge.js'
import { createDocument } from './document.js'
import { EXPORT_FORMATS, NEUTRAL_PART_COLOR, exportBodies, exportColorsOf, exportFilename, exportThreeMf } from './export.js'
import { refoldRequestOf, runExportJob } from './exportJob.js'
import { add, createGroup } from './kernel/group.js'
import { evaluate } from './kernel/index.js'
import { packBodies } from './kernel/transport.js'
import { libraryRow, recordsForDrop } from './library.js'

const { primitives } = modeling
const LOCAL = { origin: 'local' }
const RED = 0xff0000
const WHITE = 0xffffff
const GREEN = 0x00ff00

/** The documented example: a cylinder standing on a cube, grouped. */
function sign() {
  const document = createDocument({ resolution: 'normal' })
  document.append({ id: 'a', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, LOCAL)
  document.append({ id: 'b', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 12, height: 20, center: [2, 3, 30] } }, LOCAL)
  document.append({ id: 'g', op: 'group.assemble', name: 'Sign', target: 'a', operands: ['b'], consumes: ['a', 'b'], params: { names: ['Base', 'Peg'] } }, LOCAL)
  return document
}

/** @param {Uint8Array} bytes */
async function readBack(bytes) {
  const read = await parseThreeMf(bytes)
  if (!read.ok) throw new Error(read.reason)
  return read.parts
}

/** @param {Uint8Array} bytes @returns {Promise<Record<string, number | undefined>>} */
async function coloursIn(bytes) {
  return Object.fromEntries((await readBack(bytes)).map((part) => [part.name, part.color]))
}

/**
 * Open sides and enclosed volume of a mesh as the file indexes it.
 *
 * @param {{ positions: ArrayLike<number>, indices: ArrayLike<number> }} mesh
 */
function meshCheck({ positions, indices }) {
  /** @type {Map<string, number>} */
  const sides = new Map()
  let volume = 0
  const at = (/** @type {number} */ corner) => [positions[3 * corner], positions[3 * corner + 1], positions[3 * corner + 2]]
  for (let index = 0; index < indices.length; index += 3) {
    const [i, j, k] = [indices[index], indices[index + 1], indices[index + 2]]
    const [a, b, c] = [at(i), at(j), at(k)]
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
    for (const [from, to] of [[i, j], [j, k], [k, i]]) sides.set(`${from},${to}`, (sides.get(`${from},${to}`) ?? 0) + 1)
  }
  let open = 0
  for (const [side, count] of sides) if (count !== 1 || sides.get(side.split(',').reverse().join(',')) !== 1) open += 1
  return { open, volume }
}

/** Both ways a document reaches the export worker: its packed bodies, and its records re-folded. */
const PATHS = /** @type {[string, (document: any) => Promise<Uint8Array>][]} */ ([
  ['packed', async (document) => /** @type {Uint8Array} */ ((await runExportJob({ format: '3mf', bodies: structuredClone(packBodies(document.bodies())) })).bytes)],
  ['re-folded', async (document) => /** @type {Uint8Array} */ ((await runExportJob({ format: '3mf', bodies: [], refold: structuredClone(refoldRequestOf(document, 'fine', [])) })).bytes)],
])

describe('3MF export (io-066)', () => {
  it('is a fourth format, after the three there were', () => {
    expect(Object.keys(EXPORT_FORMATS)).toEqual(['stl', 'obj', 'glb', '3mf'])
    expect(EXPORT_FORMATS['3mf']).toEqual({ label: '3MF', extension: '3mf', mimeType: 'model/3mf' })
    expect(exportFilename([/** @type {any} */ ({ name: 'Sign 1' })], '3mf')).toBe('sign-1.3mf')
  })

  describe.each(PATHS)('colours reach the file by the %s path', (_path, write) => {
    it("a part's own colour, over the whole body's", async () => {
      const document = sign()
      document.setColorOverride('g', { color: WHITE }, LOCAL)
      document.setColorOverride('g', { color: RED, subPart: 'Peg' }, LOCAL)
      expect(await coloursIn(await write(document))).toEqual({ Base: WHITE, Peg: RED })
    })

    it("the whole body's colour, over the recipe's", async () => {
      const document = createDocument({ resolution: 'normal' })
      document.append({ id: 'b', op: 'hardware.bolt', name: 'Bolt 1', params: { spec: 'm10 hex', length: 30 } }, LOCAL)
      document.setColorOverride('b', { color: GREEN }, LOCAL)
      expect(await coloursIn(await write(document))).toEqual({ 'Bolt 1': GREEN })
    })

    it("the recipe's own colours, when the user picked none", async () => {
      const document = createDocument({ resolution: 'normal' })
      document.append({ id: 'b', op: 'hardware.bolt', name: 'Bolt 1', params: { spec: 'm10 hex', length: 30 } }, LOCAL)
      const { colors, names } = /** @type {any} */ (document.bodies()[0].geometry)
      expect(await coloursIn(await write(document))).toEqual(Object.fromEntries(names.map((/** @type {string} */ name) => [name, colors[name].color])))
    })

    it('one fixed grey for a part with no colour, and every colour opaque', async () => {
      const document = sign()
      document.setColorOverride('g', { color: RED, colorAlpha: 0.3, subPart: 'Peg' }, LOCAL)
      const parts = await readBack(await write(document))
      expect(parts.map(({ name, color, colorAlpha }) => [name, color, colorAlpha])).toEqual([['Base', NEUTRAL_PART_COLOR, undefined], ['Peg', RED, undefined]])
    })

    it('a renamed part keeps its colour', async () => {
      const document = sign()
      document.setColorOverride('g', { color: RED, subPart: 'Peg' }, LOCAL)
      document.renamePart('g', 'Peg', 'Letter', LOCAL)
      expect(await coloursIn(await write(document))).toEqual({ Base: NEUTRAL_PART_COLOR, Letter: RED })
    })

    it('a bare solid in its own colour', async () => {
      const document = createDocument({ resolution: 'normal' })
      document.append({ id: 'a', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, LOCAL)
      document.setColorOverride('a', { color: GREEN }, LOCAL)
      expect(await coloursIn(await write(document))).toEqual({ 'Cube 1': GREEN })
    })
  })

  it('writes closed shells whose volumes add up to the STL', async () => {
    const document = createDocument({ resolution: 'normal' })
    document.append({ id: 'a', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [-95, 75, 20] } }, LOCAL)
    document.append({ id: 'b', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 40, height: 50, center: [-100.89, 66.93, 25] } }, LOCAL)
    document.append({ id: 'g', op: 'group.assemble', name: 'Sign', target: 'a', operands: ['b'], consumes: ['a', 'b'], params: { names: ['Base', 'Peg'] } }, LOCAL)
    document.setColorOverride('g', { color: RED, subPart: 'Peg' }, LOCAL)
    const { bytes, triangleCount } = await exportThreeMf(document.bodies())
    const parts = await readBack(bytes)
    const checks = parts.map(meshCheck)
    expect(checks.map(({ open }) => open)).toEqual([0, 0])
    expect(parts.reduce((sum, part) => sum + part.indices.length / 3, 0)).toBe(triangleCount)
    const stl = exportBodies(document.bodies(), 'stl').bytes
    const view = new DataView(stl.buffer, stl.byteOffset)
    const positions = Array.from({ length: view.getUint32(80, true) * 9 }, (_, n) => view.getFloat32(96 + 50 * Math.floor(n / 9) + 4 * (n % 9), true))
    const stlVolume = meshCheck({ positions, indices: positions.map((_, n) => n).slice(0, positions.length / 3) }).volume
    expect(Math.abs(checks[0].volume + checks[1].volume - stlVolume) / stlVolume).toBeLessThan(1e-3)
  })

  it.each([['gear.pair'], ['gear.planetary']])('writes %s as one closed object per gear (core-088)', async (op) => {
    const geometry = /** @type {any} */ (evaluate([{ id: 'p', op, params: libraryRow(op).defaults }]).byId.get('p'))
    const parts = await readBack((await exportThreeMf([{ id: 'p', name: 'Gears', geometry }])).bytes)
    expect(parts).toHaveLength(geometry.names.length)
    expect(parts.map((part) => meshCheck(part).open)).toEqual(parts.map(() => 0))
  })

  it('writes a gear pair merged with a cube through the drive gear, closed, in three colours (core-089)', async () => {
    const document = createDocument({ resolution: 'normal' })
    for (const record of recordsForDrop('gear.pair', { x: 0, y: 0 }, document)) document.append(record, LOCAL)
    const [pair] = document.bodies()
    document.append({ id: 'c', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [10, 10, 30], center: [0, 0, 0] } }, LOCAL)
    const cube = document.bodies()[1]
    const plan = planGroupMerge(document, [pair, cube].map((body) => ({ id: body.id, terminal: body.recordId, name: body.name })))
    document.append(/** @type {any} */ ({ id: 'm', ...plan.record }), LOCAL)
    applyViewHides(document, 'm', plan.viewHides ?? [], LOCAL)
    const [merged] = document.bodies()
    const names = /** @type {any} */ (merged.geometry).names
    ;[RED, GREEN, WHITE].forEach((color, index) => document.setColorOverride(merged.id, { color, subPart: names[index] }, LOCAL))
    const parts = await readBack((await exportThreeMf(document.bodies())).bytes)
    expect(parts.map((part) => part.color)).toEqual([RED, GREEN, WHITE])
    expect(parts.map((part) => meshCheck(part).open)).toEqual([0, 0, 0])
  })

  it('names the body it refuses, as the other formats do (io-039)', async () => {
    const { byId } = evaluate([
      { id: 'a', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
      { id: 'b', op: 'primitive.cuboid', params: { size: [40, 40, 40] } },
      { id: 's', op: 'boolean.subtract', target: 'a', operands: ['b'] },
    ])
    await expect(exportThreeMf([{ id: 's', name: 'Subtract 1', geometry: /** @type {any} */ (byId.get('s')) }])).rejects.toThrow(/Cannot export "Subtract 1": it has no triangles/)
    await expect(exportThreeMf([])).rejects.toThrow(/Nothing to export/)
    const allHidden = add(createGroup('G'), primitives.cuboid({ size: [1, 1, 1] }), 'ghost', { hidden: true })
    await expect(exportThreeMf([{ id: 'g', name: 'Group 1', geometry: allHidden }])).rejects.toThrow(/Cannot export "Group 1"/)
    expect(() => exportBodies(sign().bodies(), '3mf')).toThrow(/exportThreeMf/)
  })

  it('counts the colours a file will have, for the popover, by the same rule', () => {
    const document = sign()
    expect(exportColorsOf(document.bodies())).toEqual([NEUTRAL_PART_COLOR])
    document.setColorOverride('g', { color: RED, subPart: 'Peg' }, LOCAL)
    expect(exportColorsOf(document.bodies())).toEqual([NEUTRAL_PART_COLOR, RED])
    document.setPartHidden('g', 'Peg', true, LOCAL)
    expect(exportColorsOf(document.bodies())).toEqual([NEUTRAL_PART_COLOR])
  })
})
