// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { exportBodies } from './export.js'
import { runExportJob } from './exportJob.js'
import { add, addHole, createGroup } from './kernel/group.js'
import { evaluate } from './kernel/index.js'
import { packBodies } from './kernel/transport.js'
import { recordsForDrop } from './library.js'
import { crc32 } from './zip.js'

/**
 * STL, OBJ and glTF do not change when a model has colours (`TODO/io-066`). The sizes and CRCs
 * below were recorded on `252ddb44`, before the 3MF export touched the shared export code. A
 * deliberate change to the repair or the serializers moves them: re-record then, and say so.
 */

const LOCAL = { origin: 'local' }

/** A white cube with a red cylinder sunk into it, grouped and coloured as the Inspector does it. */
function colouredGroup() {
  const document = createDocument({ resolution: 'normal' })
  document.append({ id: 'a', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, LOCAL)
  document.append({ id: 'b', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 12, height: 20, center: [2, 3, 22] } }, LOCAL)
  document.append({ id: 'g', op: 'group.assemble', name: 'Sign', target: 'a', operands: ['b'], consumes: ['a', 'b'], params: { names: ['Base', 'Peg'] } }, LOCAL)
  document.setColorOverride('g', { color: 0xffffff, subPart: 'Base' }, LOCAL)
  document.setColorOverride('g', { color: 0xff0000, subPart: 'Peg' }, LOCAL)
  return document.bodies()
}

/** A gear pair (separate shells), one gear recoloured. */
function colouredGears() {
  const document = createDocument({ resolution: 'normal' })
  for (const record of recordsForDrop('gear.pair', { x: 0, y: 0 }, document)) document.append(record, LOCAL)
  const [body] = document.bodies()
  document.setColorOverride(body.id, { color: 0x00ff00, subPart: /** @type {any} */ (body.geometry).names[0] }, LOCAL)
  return document.bodies()
}

/** A coloured group with a hole through both parts and a hidden third part. */
function holedGroup() {
  const { byId } = evaluate([
    { id: 'a', op: 'primitive.cuboid', params: { size: [20, 20, 10], center: [0, 0, 5] } },
    { id: 'b', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [0, 0, 12] } },
    { id: 'h', op: 'primitive.cylinder', params: { diameter: 4, height: 60, center: [0, 0, 0] } },
  ])
  const solid = (/** @type {string} */ id) => /** @type {any} */ (byId.get(id))
  let group = add(createGroup('Holed'), solid('a'), 'low', { color: 0x0000ff })
  group = add(group, solid('b'), 'high', { color: 0xffff00 })
  group = add(group, solid('h'), 'ghost', { hidden: true, color: 0x123456 })
  return [{ id: 'h', name: 'Holed', geometry: addHole(group, solid('h')) }]
}

/** @param {Uint8Array} bytes */
const print = (bytes) => `${bytes.byteLength}:${crc32(bytes).toString(16)}`

describe('STL, OBJ and glTF bytes for a coloured model are what they were before io-066', () => {
  it.each([
    ['a coloured group', colouredGroup, '9784:cb0b75b6', '5061:8a23a63', '9632:b9451d8d'],
    ['a coloured gear pair', colouredGears, '175284:80eb8028', '140598:bf23ab96', '417963:776985cd'],
    ['a coloured group with a hole and a hidden part', holedGroup, '16284:bae8717e', '11999:197f0524', '15663:e01c48c2'],
  ])('%s', async (_name, build, stl, obj, glb) => {
    const bodies = build()
    const packed = () => packBodies(bodies)
    const seen = {
      stl: print(exportBodies(bodies, 'stl').bytes),
      packedStl: print(/** @type {Uint8Array} */ ((await runExportJob({ format: 'stl', bodies: packed() })).bytes)),
      obj: print(exportBodies(bodies, 'obj').bytes),
      // glTF is meshed on the main thread from these solids, so they are what must not move.
      glb: print(new TextEncoder().encode(JSON.stringify(((await runExportJob({ format: 'glb', bodies: packed() })).solids ?? []).map((solid) => [solid.name, [...solid.polygons.counts], [...solid.polygons.positions]])))),
    }
    expect(seen).toEqual({ stl, packedStl: stl, obj, glb })
  })
})
