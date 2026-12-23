// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

import { evaluate } from './kernel/index.js'
import { policyFor } from './kernel/tessellation.js'
import { makeWatertight } from './kernel/watertight.js'
import { add, addHole, boundsOf, createGroup, hasSeparateParts, isGroup, markSeparateParts, setPartHidden, volumeOf } from './kernel/group.js'
import { createDocument } from './document.js'
import { libraryRow, recordsForDrop } from './library.js'
import { applyViewHides, planGroupMerge } from './groupMerge.js'
import { booleanRecord } from './operationRecords.js'
import { parseProject, serializeProject } from './project.js'
import {
  EXPORT_FORMATS,
  ExportError,
  exportBodies,
  exportFilename,
  resolveExportScope,
  slugifyName,
  solidsForExport,
} from './export.js'

const { booleans, geometries, measurements, primitives } = modeling

/** @typedef {import('./export.js').ExportBody} ExportBody */

// ---------------------------------------------------------------------------
// An INDEPENDENT reader for the bytes `exportBodies` produces. Nothing below
// imports the serializer packages: the spec is only worth having if the parser
// that judges the output shares no code with the thing that wrote it, so a bug in
// the serializer cannot cancel itself out on the way back in.
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ParsedMesh
 * @property {number} triangleCount
 * @property {number[][][]} triangles Each `[[x,y,z],[x,y,z],[x,y,z]]`.
 */

/**
 * Parse a binary STL by its fixed layout: 80-byte header, uint32 count, then 50 bytes
 * per triangle (12 float32 + a uint16 attribute).
 *
 * @param {Uint8Array} bytes
 * @returns {ParsedMesh}
 */
function parseBinaryStl(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(80, true)
  // The declared count must match the payload exactly, or a slicer reads garbage.
  expect(bytes.byteLength).toBe(84 + 50 * count)
  const triangles = []
  for (let index = 0; index < count; index += 1) {
    const base = 84 + 50 * index
    const triangle = []
    for (let vertex = 0; vertex < 3; vertex += 1) {
      triangle.push([
        view.getFloat32(base + 12 + vertex * 12, true),
        view.getFloat32(base + 16 + vertex * 12, true),
        view.getFloat32(base + 20 + vertex * 12, true),
      ])
    }
    triangles.push(triangle)
  }
  return { triangleCount: count, triangles }
}

/**
 * Parse an OBJ's `v` / `f` lines. Face indices are 1-based, may carry `/vt/vn`
 * suffixes, and a polygon with more than three corners is fanned.
 *
 * @param {Uint8Array} bytes
 * @returns {ParsedMesh & { vertexCount: number }}
 */
function parseObj(bytes) {
  const text = new TextDecoder().decode(bytes)
  /** @type {number[][]} */
  const vertices = []
  /** @type {number[][][]} */
  const triangles = []
  for (const line of text.split('\n')) {
    const parts = line.trim().split(/\s+/)
    if (parts[0] === 'v') vertices.push(parts.slice(1, 4).map(Number))
    if (parts[0] === 'f') {
      const corners = parts.slice(1).map((token) => vertices[Number(token.split('/')[0]) - 1])
      for (const corner of corners) expect(corner).toBeDefined()
      for (let index = 2; index < corners.length; index += 1) {
        triangles.push([corners[0], corners[index - 1], corners[index]])
      }
    }
  }
  return { triangleCount: triangles.length, triangles, vertexCount: vertices.length }
}

/**
 * @param {number[][][]} triangles
 * @returns {[number[], number[]]}
 */
function boundsOfTriangles(triangles) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const triangle of triangles) {
    for (const vertex of triangle) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], vertex[axis])
        max[axis] = Math.max(max[axis], vertex[axis])
      }
    }
  }
  return [min, max]
}

/**
 * Signed volume by the divergence theorem: the sum of `a · (b × c) / 6` over every
 * triangle. Positive for an outward-wound closed surface, and (unlike a bounding box)
 * sensitive to a missing face or flipped winding.
 *
 * @param {number[][][]} triangles
 * @returns {number}
 */
function signedVolume(triangles) {
  let volume = 0
  for (const [a, b, c] of triangles) {
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6
  }
  return volume
}

/**
 * Undirected edges that only one triangle touches. Zero means the surface is closed;
 * a slicer's "non-manifold edges" warning is exactly this number being positive.
 * Vertices are welded by rounding to 1e-3 mm, well above float32 noise and well below
 * any real feature.
 *
 * @param {number[][][]} triangles
 * @returns {number}
 */
function unmatchedEdges(triangles) {
  /** @param {number[]} vertex */
  const key = (vertex) => vertex.map((value) => Math.round(value * 1000)).join(',')
  /** @type {Map<string, number>} */
  const counts = new Map()
  for (const [a, b, c] of triangles) {
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const edge = [key(from), key(to)].sort().join('|')
      counts.set(edge, (counts.get(edge) ?? 0) + 1)
    }
  }
  let unmatched = 0
  for (const count of counts.values()) if (count % 2 !== 0) unmatched += 1
  return unmatched
}

/**
 * The **stricter** reading of the same question, and the one `e2e/export-ui.e2e.js`
 * already applies to a downloaded file: every undirected edge must be used by exactly
 * two triangles, once each way. {@link unmatchedEdges} above counts parity only, so it
 * would forgive four faces meeting on one edge, or two faces wound the same way.
 * Both are asserted from `io-004` on, because a slicer objects to either.
 *
 * @param {number[][][]} triangles
 * @returns {{ open: number, edges: number }}
 */
function openEdges(triangles) {
  /** @param {number[]} vertex */
  const key = (vertex) => vertex.map((value) => Math.round(value * 1000)).join(',')
  /** @type {Map<string, { uses: number, net: number }>} */
  const edges = new Map()
  for (const triangle of triangles) {
    const ids = triangle.map(key)
    for (let index = 0; index < 3; index += 1) {
      const from = ids[index]
      const to = ids[(index + 1) % 3]
      if (from === to) continue
      const forward = from < to
      const edge = forward ? `${from}|${to}` : `${to}|${from}`
      const entry = edges.get(edge) ?? { uses: 0, net: 0 }
      entry.uses += 1
      entry.net += forward ? 1 : -1
      edges.set(edge, entry)
    }
  }
  let open = 0
  for (const { uses, net } of edges.values()) if (uses !== 2 || net !== 0) open += 1
  return { open, edges: edges.size }
}

/**
 * Triangles with no area. Inserting a vertex into an edge is exactly the operation that
 * produces one by accident (three collinear corners), so the repair has to be checked
 * for them rather than assumed clean.
 *
 * @param {number[][][]} triangles
 * @returns {number}
 */
function degenerateTriangles(triangles) {
  let count = 0
  for (const [a, b, c] of triangles) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (!(Math.hypot(...cross) / 2 > 1e-12)) count += 1
  }
  return count
}

/**
 * @param {string} name
 * @param {any} geometry
 * @returns {ExportBody}
 */
const body = (name, geometry) => ({ id: name.toLowerCase().replace(/\s+/g, '-'), name, geometry })

const cube10 = () => primitives.cuboid({ size: [10, 10, 10] })

describe('EXPORT_FORMATS', () => {
  it('names an extension and mime type for each of the three v1 formats', () => {
    expect(Object.keys(EXPORT_FORMATS).sort()).toEqual(['glb', 'obj', 'stl'])
    expect(EXPORT_FORMATS.stl.extension).toBe('stl')
    expect(EXPORT_FORMATS.obj.extension).toBe('obj')
    // glTF is binary .glb: one file, no sidecar .bin to lose (io-003's decision).
    expect(EXPORT_FORMATS.glb.extension).toBe('glb')
    expect(EXPORT_FORMATS.glb.mimeType).toBe('model/gltf-binary')
  })
})

describe('slugifyName', () => {
  it('lowercases and hyphenates a display name', () => {
    expect(slugifyName('Union 1')).toBe('union-1')
    expect(slugifyName('  Cube   1 ')).toBe('cube-1')
  })

  it('drops characters that are unsafe in a filename', () => {
    expect(slugifyName('a/b\\c:d*e?"f<g>h|i')).toBe('a-b-c-d-e-f-g-h-i')
    expect(slugifyName('../../etc/passwd')).toBe('etc-passwd')
  })

  it('falls back to "body" when nothing usable is left', () => {
    expect(slugifyName('')).toBe('body')
    expect(slugifyName('***')).toBe('body')
    expect(slugifyName(undefined)).toBe('body')
  })
})

describe('exportFilename', () => {
  it('uses the slugged display name for one body', () => {
    expect(exportFilename([body('Union 1', cube10())], 'stl')).toBe('union-1.stl')
    expect(exportFilename([body('Cube 1', cube10())], 'obj')).toBe('cube-1.obj')
    expect(exportFilename([body('Cube 1', cube10())], 'glb')).toBe('cube-1.glb')
  })

  it('uses warpcad-scene for several bodies or the whole scene', () => {
    const two = [body('Cube 1', cube10()), body('Cube 2', cube10())]
    expect(exportFilename(two, 'stl')).toBe('warpcad-scene.stl')
    expect(exportFilename(two, 'glb')).toBe('warpcad-scene.glb')
    expect(exportFilename([], 'obj')).toBe('warpcad-scene.obj')
  })

  it('refuses a format it does not know rather than inventing an extension', () => {
    // @ts-expect-error deliberately not an ExportFormat
    expect(() => exportFilename([], 'step')).toThrow(/unknown export format "step"/)
  })
})

describe('resolveExportScope', () => {
  const a = body('Cube 1', cube10())
  const b = body('Cube 2', cube10())
  const c = body('Cube 3', cube10())

  it('exports the whole scene when nothing is selected', () => {
    const scope = resolveExportScope([a, b, c], [])
    expect(scope.scope).toBe('scene')
    expect(scope.bodies).toEqual([a, b, c])
  })

  it('exports just the selected bodies, in scene order, when something is selected', () => {
    const scope = resolveExportScope([a, b, c], [c.id, a.id])
    expect(scope.scope).toBe('selection')
    expect(scope.bodies).toEqual([a, c])
  })

  it('ignores an id that is not a body, but refuses a selection that matches nothing', () => {
    expect(resolveExportScope([a, b], [b.id, 'gone']).bodies).toEqual([b])
    // A stale selection must not quietly widen to the whole scene: the user asked for
    // "just this" and would receive a file with everything in it.
    expect(() => resolveExportScope([a, b], ['gone'])).toThrow(ExportError)
  })

  it('exports the whole parent body for a drilled-in sub-part selection', () => {
    // The selection store keeps `ids` as the body id when a sub-part is drilled into,
    // so the scope is already the parent; a part name is not a body id.
    const scope = resolveExportScope([a, b], [a.id])
    expect(scope.bodies).toEqual([a])
  })
})

describe('exportBodies — STL', () => {
  it('exports a 10 mm cube as a parseable binary STL with the right size, volume and 12 triangles', () => {
    const result = exportBodies([body('Cube 1', cube10())], 'stl')
    expect(result.bytes).toBeInstanceOf(Uint8Array)
    expect(result.filename).toBe('cube-1.stl')
    expect(result.mimeType).toBe(EXPORT_FORMATS.stl.mimeType)
    expect(result.triangleCount).toBe(12)

    const mesh = parseBinaryStl(result.bytes)
    expect(mesh.triangleCount).toBe(12)
    const [min, max] = boundsOfTriangles(mesh.triangles)
    for (let axis = 0; axis < 3; axis += 1) {
      expect(min[axis]).toBeCloseTo(-5, 4)
      expect(max[axis]).toBeCloseTo(5, 4)
    }
    expect(signedVolume(mesh.triangles)).toBeCloseTo(1000, 3)
    expect(unmatchedEdges(mesh.triangles)).toBe(0)
  })

  it('exports a real evaluated union: volume matches the kernel and the surface is watertight', () => {
    // The end-to-end kernel path: op records → the fold → a body → STL bytes → an
    // independent parser. This is scenario 11's byte-level bar, minus only the
    // browser download that the not-yet-built ui-034 owns.
    const { byId } = evaluate([
      { id: 'cube', op: 'primitive.cuboid', params: { size: [20, 20, 20] } },
      { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 12, height: 40, center: [10, 0, 0] } },
      { id: 'u', op: 'boolean.union', target: 'cube', operands: ['cyl'] },
    ])
    const union = /** @type {any} */ (byId.get('u'))
    const result = exportBodies([body('Union 1', union)], 'stl')
    expect(result.filename).toBe('union-1.stl')

    const mesh = parseBinaryStl(result.bytes)
    const kernelVolume = volumeOf(union)
    // float32 coordinates and a re-triangulation move the volume by a hair, not more.
    expect(signedVolume(mesh.triangles) / kernelVolume).toBeCloseTo(1, 4)
    expect(unmatchedEdges(mesh.triangles)).toBe(0)
    const [min, max] = boundsOfTriangles(mesh.triangles)
    expect(min[0]).toBeCloseTo(-10, 3)
    expect(max[0]).toBeCloseTo(16, 3)
    expect(min[2]).toBeCloseTo(-20, 3)
    expect(max[2]).toBeCloseTo(20, 3)
  })

  it('stays watertight on a curved boolean (cube minus a Ø6 bore), the case three.js STLExporter fails', () => {
    // docs/decisions/persistence-export.md measured 100 of 362 edges unmatched for
    // three.js's exporter on exactly this shape, fed by the render mesh bridge.
    const { byId } = evaluate([
      { id: 'cube', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
      { id: 'bore', op: 'primitive.cylinder', params: { diameter: 6, height: 20, segments: 32 } },
      { id: 'd', op: 'boolean.subtract', target: 'cube', operands: ['bore'] },
    ])
    const drilled = /** @type {any} */ (byId.get('d'))
    const mesh = parseBinaryStl(exportBodies([body('Drilled', drilled)], 'stl').bytes)
    expect(unmatchedEdges(mesh.triangles)).toBe(0)
    expect(signedVolume(mesh.triangles) / volumeOf(drilled)).toBeCloseTo(1, 4)
  })
})

describe('exportBodies — ASCII STL (io-040, a gist file is text)', () => {
  it('writes a 10 mm cube as a text STL with 12 facets and the same triangle count', () => {
    const result = exportBodies([body('Cube 1', cube10())], 'stl', { ascii: true })
    const text = new TextDecoder().decode(result.bytes)
    expect(text.startsWith('solid ')).toBe(true)
    expect(text.split('facet normal').length - 1).toBe(12)
    expect(result.triangleCount).toBe(12)
    expect(result.filename).toBe('cube-1.stl')
  })

  it('binary stays the default', () => {
    const result = exportBodies([body('Cube 1', cube10())], 'stl')
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).not.toBe('solid')
    expect(result.triangleCount).toBe(12)
  })
})

describe('exportBodies — OBJ', () => {
  it('exports a 10 mm cube as a parseable OBJ with 8 shared vertices and 12 triangles', () => {
    const result = exportBodies([body('Cube 1', cube10())], 'obj')
    expect(result.filename).toBe('cube-1.obj')
    expect(result.mimeType).toBe(EXPORT_FORMATS.obj.mimeType)
    expect(result.triangleCount).toBe(12)

    const mesh = parseObj(result.bytes)
    // Shared, not per-face, vertices: a cube's 8 corners.
    expect(mesh.vertexCount).toBe(8)
    expect(mesh.triangleCount).toBe(12)
    const [min, max] = boundsOfTriangles(mesh.triangles)
    for (let axis = 0; axis < 3; axis += 1) {
      expect(min[axis]).toBeCloseTo(-5, 6)
      expect(max[axis]).toBeCloseTo(5, 6)
    }
    expect(signedVolume(mesh.triangles)).toBeCloseTo(1000, 6)
    expect(unmatchedEdges(mesh.triangles)).toBe(0)
  })

  it('agrees with the STL of the same solid on triangle count and volume', () => {
    const { byId } = evaluate([
      { id: 'cube', op: 'primitive.cuboid', params: { size: [20, 20, 20] } },
      { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 12, height: 40, center: [10, 0, 0] } },
      { id: 'u', op: 'boolean.union', target: 'cube', operands: ['cyl'] },
    ])
    const union = /** @type {any} */ (byId.get('u'))
    const stl = parseBinaryStl(exportBodies([body('U', union)], 'stl').bytes)
    const obj = parseObj(exportBodies([body('U', union)], 'obj').bytes)
    expect(obj.triangleCount).toBe(stl.triangleCount)
    expect(signedVolume(obj.triangles)).toBeCloseTo(signedVolume(stl.triangles), 2)
  })
})

describe('exportBodies — several bodies and Group-valued bodies', () => {
  it('writes several bodies into ONE file, not one file each', () => {
    // io-003's decision (a): the simplest honest answer, and what a slicer plate or a
    // mesh viewer expects from "export these". The filename says so: warpcad-scene.
    const a = body('Cube 1', cube10())
    const b = body('Cube 2', primitives.cuboid({ size: [4, 4, 4], center: [30, 0, 0] }))
    const result = exportBodies([a, b], 'stl')
    expect(result.filename).toBe('warpcad-scene.stl')
    const mesh = parseBinaryStl(result.bytes)
    expect(mesh.triangleCount).toBe(24)
    expect(signedVolume(mesh.triangles)).toBeCloseTo(1000 + 64, 3)
    const [min, max] = boundsOfTriangles(mesh.triangles)
    expect(min[0]).toBeCloseTo(-5, 4)
    expect(max[0]).toBeCloseTo(32, 4)
    expect(unmatchedEdges(mesh.triangles)).toBe(0)
  })

  it('exports a Group-valued body as one combined solid (its visible parts, unioned)', () => {
    // A hardware/kit part is a Group. The export is what you would print: the
    // combined solid, matching `combine()`, not a pile of overlapping part shells.
    let group = createGroup('bracket')
    group = add(group, primitives.cuboid({ size: [10, 10, 10] }), 'base')
    group = add(group, primitives.cuboid({ size: [10, 10, 10], center: [5, 0, 0] }), 'arm')
    const mesh = parseBinaryStl(exportBodies([body('Bracket', group)], 'stl').bytes)
    expect(signedVolume(mesh.triangles) / volumeOf(group)).toBeCloseTo(1, 4)
    // Overlapping parts fused: 15 wide, not two shells poking through each other.
    expect(volumeOf(group)).toBeCloseTo(1500, 3)
    expect(unmatchedEdges(mesh.triangles)).toBe(0)
  })

  it('leaves a hidden part out, exactly as the group itself does', () => {
    let group = createGroup('with-hidden')
    group = add(group, primitives.cuboid({ size: [10, 10, 10] }), 'shown')
    group = add(group, primitives.cuboid({ size: [50, 50, 50] }), 'tap-clearance', { hidden: true })
    const mesh = parseBinaryStl(exportBodies([body('Part', group)], 'stl').bytes)
    expect(signedVolume(mesh.triangles)).toBeCloseTo(1000, 3)
  })

  it('exports a real composite library item (hardware.bolt) end to end', () => {
    const { byId } = evaluate([{ id: 'b', op: 'hardware.bolt', params: { spec: 'm10 hex', length: 30 } }])
    const bolt = /** @type {any} */ (byId.get('b'))
    const mesh = parseBinaryStl(exportBodies([body('Bolt 1', bolt)], 'stl').bytes)
    expect(mesh.triangleCount).toBeGreaterThan(0)
    expect(signedVolume(mesh.triangles) / volumeOf(bolt)).toBeCloseTo(1, 3)
  })
})

describe('exportBodies — every exported surface is watertight (io-004)', () => {
  // `io-003` measured 0 unmatched edges on two shapes and read that as a property of the
  // kernel-side serializer. It is not: driving `ui-034` found ordinary shapes where the
  // serializer's own T-junction repair silently gives up — a plain Union placed off the
  // origin (6 open edges) and a placed bolt (40, all on the hex head's rim). The table
  // below is the general claim instead of the two-shape one, and it is asserted on the
  // BYTES, through the parsers above, in both kernel-side formats.
  /** @type {[string, (options?: any) => any, number][]} Name, geometry at a fold's options, kernel volume tolerance (relative). */
  const shapes = [
    [
      // io-004 reproduction 1: what ACCEPTANCE scenario 11 step 2 builds by hand.
      'a Union placed away from the origin',
      (options) => {
        const { byId } = evaluate([
          { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 40, height: 50, center: [-100.89, 66.93, 25] } },
          { id: 'cube', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [-95, 75, 20] } },
          { id: 'u', op: 'boolean.union', target: 'cyl', operands: ['cube'] },
        ], options)
        return byId.get('u')
      },
      1e-4,
    ],
    [
      // io-004 reproduction 2: a Group body, exported as its combine()d solid.
      'a placed hardware.bolt (m10 hex, 30 long)',
      (options) => {
        const { byId } = evaluate([{ id: 'b', op: 'hardware.bolt', params: { spec: 'm10 hex', length: 30 } }], options)
        return byId.get('b')
      },
      1e-4,
    ],
    [
      'a hardware.nut',
      (options) => {
        const { byId } = evaluate([{ id: 'n', op: 'hardware.nut', params: { spec: 'm4', fit: 'loose' } }], options)
        return byId.get('n')
      },
      1e-4,
    ],
    [
      'a kit.boardFrame',
      (options) => {
        const { byId } = evaluate([
          {
            id: 'f',
            op: 'kit.boardFrame',
            params: { outerWidth: 40, outerHeight: 30, innerWidth: 30, innerHeight: 20, cornerRadius: 3 },
          },
        ], options)
        return byId.get('f')
      },
      1e-4,
    ],
    [
      // io-003's own two measured shapes, which must STAY at 0 — this is the closed
      // finding whose subsystem this task extends (CLAUDE.md, Verification).
      "io-003's union (a 20 mm cube and a Ø12 cylinder)",
      (options) => {
        const { byId } = evaluate([
          { id: 'cube', op: 'primitive.cuboid', params: { size: [20, 20, 20] } },
          { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 12, height: 40, center: [10, 0, 0] } },
          { id: 'u', op: 'boolean.union', target: 'cube', operands: ['cyl'] },
        ], options)
        return byId.get('u')
      },
      1e-4,
    ],
    [
      "io-003's bored cube (10 mm cube minus a Ø6 bore)",
      (options) => {
        const { byId } = evaluate([
          { id: 'cube', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
          { id: 'bore', op: 'primitive.cylinder', params: { diameter: 6, height: 20, segments: 32 } },
          { id: 'd', op: 'boolean.subtract', target: 'cube', operands: ['bore'] },
        ], options)
        return byId.get('d')
      },
      1e-4,
    ],
    [
      // A body the user has MOVED and TURNED. Kernel geometry carries transforms
      // lazily, so a repair that rebuilt the solid from `geometry.polygons` instead of
      // `toPolygons()` would export it unmoved — or, if it copied the transform matrix
      // onto the rebuilt solid, apply the move twice. Both show up here as a volume or
      // a bounding box that does not match the kernel's.
      'a union that has then been translated and rotated',
      (options) => {
        const { byId } = evaluate([
          { id: 'cube', op: 'primitive.cuboid', params: { size: [20, 20, 20] } },
          { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 12, height: 40, center: [10, 0, 0] } },
          { id: 'u', op: 'boolean.union', target: 'cube', operands: ['cyl'] },
          { id: 'r', op: 'transform.rotate', target: 'u', params: { angles: [0, 0, 37] } },
          { id: 't', op: 'transform.translate', target: 'r', params: { vector: [-100.89, 66.93, 25] } },
        ], options)
        return byId.get('t')
      },
      1e-4,
    ],
  ]

  // `TODO/core-035`: every shape again at **Print** resolution. Far more segments means far
  // more near-collinear vertices for `makeWatertight` to handle, so the closed finding this
  // table guards is re-checked at the finest preset a user can pick, not only at the old 32.
  for (const preset of ['legacy', 'print']) {
  for (const [label, make, tolerance] of shapes) {
    for (const format of /** @type {const} */ (['stl', 'obj'])) {
      it(`writes ${label} as a closed manifold ${format.toUpperCase()} (${preset} resolution)`, () => {
        const geometry = make(preset === 'legacy' ? {} : { policy: policyFor(preset) })
        const result = exportBodies([body('Part 1', geometry)], format)
        const mesh = format === 'stl' ? parseBinaryStl(result.bytes) : parseObj(result.bytes)

        // The bar io-004 was filed for, both readings of it.
        expect(openEdges(mesh.triangles).open, 'undirected edges not used by exactly two faces').toBe(0)
        expect(unmatchedEdges(mesh.triangles)).toBe(0)

        // ...without having quietly changed the solid to get there.
        const kernelVolume = volumeOf(geometry)
        expect(Math.abs(signedVolume(mesh.triangles) / kernelVolume - 1)).toBeLessThan(tolerance)
        expect(signedVolume(mesh.triangles), 'outward winding, so the volume is positive').toBeGreaterThan(0)
        expect(degenerateTriangles(mesh.triangles), 'no zero-area triangles introduced').toBe(0)

        const [kernelMin, kernelMax] = boundsOf(geometry)
        const [min, max] = boundsOfTriangles(mesh.triangles)
        for (let axis = 0; axis < 3; axis += 1) {
          expect(min[axis]).toBeCloseTo(kernelMin[axis], 2)
          expect(max[axis]).toBeCloseTo(kernelMax[axis], 2)
        }
      })
    }
  }
  }

  it('keeps several bodies in one file watertight, each of them', () => {
    const { byId } = evaluate([
      { id: 'cyl', op: 'primitive.cylinder', params: { diameter: 40, height: 50, center: [-100.89, 66.93, 25] } },
      { id: 'cube', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [-95, 75, 20] } },
      { id: 'u', op: 'boolean.union', target: 'cyl', operands: ['cube'] },
      { id: 'b', op: 'hardware.bolt', params: { spec: 'm10 hex', length: 30 } },
    ])
    const union = /** @type {any} */ (byId.get('u'))
    const bolt = /** @type {any} */ (byId.get('b'))
    const mesh = parseBinaryStl(exportBodies([body('Union 1', union), body('Bolt 1', bolt)], 'stl').bytes)
    expect(openEdges(mesh.triangles).open).toBe(0)
    expect(signedVolume(mesh.triangles) / (volumeOf(union) + volumeOf(bolt))).toBeCloseTo(1, 4)
  })
})

// TODO/FIND-core-149: a skin `core-111` keeps on purpose (thicker than 0.01 mm) was written as a
// wedge of half its volume, because the export's sliver cleanup collapsed the 0.0101 mm side across
// it. Read off the bytes. The serializer snaps every coordinate to its grid (`measureEpsilon`, 0.0004
// mm here), so a miss of 0.0101 mm is written at 0.0100: that is its snap, not the repair's, and the
// skin is expected there, whole.
describe('exportBodies — a skin kept on purpose is written whole (core-149)', () => {
  it.each([0.0101, 0.02, 0.03])('two 40 mm cubes cut 20 mm deep, missed by %f mm in Y: the STL holds the whole skin', (missMm) => {
    const cut = /** @type {any} */ (evaluate([
      { id: 'base', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [20, 20, 20] } },
      { id: 'tool', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [40, 20 + missMm, 20] } },
      { id: 'cut', op: 'boolean.subtract', params: {}, target: 'base', operands: ['tool'] },
    ]).byId.get('cut'))
    expect(volumeOf(cut)).toBeCloseTo(20 * 40 * 40 + 20 * 40 * missMm, 6)
    const epsilon = measurements.measureEpsilon(cut)
    const snapped = Math.round(missMm / epsilon) * epsilon
    const { triangles } = parseBinaryStl(exportBodies([body('Cut', cut)], 'stl').bytes)
    expect(openEdges(triangles).open).toBe(0)
    expect(Math.abs(signedVolume(triangles) / (20 * 40 * 40 + 20 * 40 * snapped) - 1)).toBeLessThan(1e-6)
    // The skin's cut face is still flat at y = miss, out to the far end of the cut at x = 40.
    const skin = Math.fround(snapped)
    for (const triangle of triangles) {
      const ys = triangle.map((vertex) => vertex[1])
      if (ys.some((y) => y === skin)) expect(ys.every((y) => y === skin) || triangle.every((vertex) => vertex[0] === triangle[0][0] || vertex[2] === triangle[0][2])).toBe(true)
    }
    expect(triangles.some((triangle) => triangle.some((vertex) => vertex[0] === 40 && vertex[1] === skin))).toBe(true)
  })
})

// TODO/FIND-core-151: the guard core-149 added was 1e-6 of the solid's volume, so in a cube of about
// 140 mm or more the same skin's side collapsed again and the STL held a wedge. Read off the bytes, as
// above: the skin is expected at its snapped thickness, whole.
describe('exportBodies — a skin kept on purpose in a large body is written whole (core-151)', () => {
  it.each([150, 300])('a %i mm cube with a 40 mm cube cut 20 mm in, missed by 0.0101 mm: the STL holds the whole skin', (sizeMm) => {
    const missMm = 0.0101
    const cut = /** @type {any} */ (evaluate([
      { id: 'base', op: 'primitive.cuboid', params: { size: [sizeMm, sizeMm, sizeMm], center: [sizeMm / 2, sizeMm / 2, sizeMm / 2] } },
      { id: 'tool', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [sizeMm, 20 + missMm, 20] } },
      { id: 'cut', op: 'boolean.subtract', params: {}, target: 'base', operands: ['tool'] },
    ]).byId.get('cut'))
    expect(volumeOf(cut)).toBeCloseTo(sizeMm ** 3 - 20 * 40 * 40, 6)
    const epsilon = measurements.measureEpsilon(cut)
    /** @param {number} valueMm */
    const snap = (valueMm) => Math.fround(Math.round(valueMm / epsilon) * epsilon)
    const skin = snap(missMm)
    expect(skin).toBeGreaterThan(0)
    const { triangles } = parseBinaryStl(exportBodies([body('Cut', cut)], 'stl').bytes)
    expect(openEdges(triangles).open).toBe(0)
    // The pocket as the grid writes every one of its walls (x = sizeMm − 20 and z = 40 snap as well).
    // A wedge would lose 2.69 mm³ of skin, which 1e-6 of a 300 mm cube (27 mm³) would not notice, so
    // the volume is checked in mm³.
    const innerWall = snap(sizeMm - 20)
    const expectedMm3 = sizeMm ** 3 - (sizeMm - innerWall) * snap(40) * (snap(40 + missMm) - skin)
    expect(Math.abs(signedVolume(triangles) - expectedMm3)).toBeLessThan(0.05)
    // The skin's cut face is still flat at y = skin, from the inner wall out to x = sizeMm.
    for (const triangle of triangles) {
      const ys = triangle.map((vertex) => vertex[1])
      if (ys.some((y) => y === skin)) expect(ys.every((y) => y === skin) || triangle.every((vertex) => vertex[0] === triangle[0][0] || vertex[2] === triangle[0][2])).toBe(true)
    }
    for (const end of [innerWall, sizeMm]) expect(triangles.some((triangle) => triangle.some((vertex) => vertex[0] === end && vertex[1] === skin)), `a corner of the cut face at x = ${end} mm`).toBe(true)
  })
})

describe('exportBodies — refusals, by name', () => {
  it('refuses an empty scene instead of writing a file with no solids in it', () => {
    let caught
    try {
      exportBodies([], 'stl')
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ExportError)
    expect(/** @type {ExportError} */ (caught).code).toBe('nothing-to-export')
    expect(/** @type {ExportError} */ (caught).message).toMatch(/Nothing to export/)
  })

  it('refuses a body with zero triangles, naming it, in both formats', () => {
    const empty = geometries.geom3.create()
    for (const format of /** @type {const} */ (['stl', 'obj'])) {
      let caught
      try {
        exportBodies([body('Cube 1', cube10()), body('Ghost', empty)], format)
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(ExportError)
      expect(/** @type {ExportError} */ (caught).code).toBe('empty-geometry')
      expect(/** @type {ExportError} */ (caught).bodyName).toBe('Ghost')
      expect(/** @type {ExportError} */ (caught).message).toMatch(/Ghost/)
    }
  })

  it('refuses a Subtract the cutter swallowed whole, by the body name, and never returns bytes (io-039)', () => {
    // A real kernel result: a 3 mm part inside a 20 mm cutter leaves polygons: [] — a body that
    // is still listed in Objects but has no volume.
    const swallowed = modeling.booleans.subtract(
      primitives.cuboid({ size: [3, 3, 3], center: [0, 0, 1.5] }),
      primitives.cuboid({ size: [20, 20, 20], center: [0, 0, 1.5] })
    )
    expect(swallowed.polygons).toHaveLength(0)
    for (const format of /** @type {const} */ (['stl', 'obj'])) {
      let caught
      try {
        exportBodies([body('Subtract 1', swallowed)], format)
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(ExportError)
      expect(/** @type {ExportError} */ (caught).code).toBe('empty-geometry')
      expect(/** @type {ExportError} */ (caught).bodyName).toBe('Subtract 1')
      expect(/** @type {ExportError} */ (caught).message).toContain('"Subtract 1"')
    }
  })

  it('names the body when its geometry cannot be reduced to a solid', () => {
    // A group with no visible parts makes combine() throw; the user needs to be told
    // WHICH body, not shown the kernel's internal message alone.
    const hollow = add(createGroup('hollow'), primitives.cuboid({ size: [1, 1, 1] }), 'only', { hidden: true })
    let caught
    try {
      exportBodies([body('Cube 1', cube10()), body('Hollow One', hollow)], 'stl')
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ExportError)
    expect(/** @type {ExportError} */ (caught).code).toBe('evaluation-failed')
    expect(/** @type {ExportError} */ (caught).bodyName).toBe('Hollow One')
    expect(/** @type {ExportError} */ (caught).message).toMatch(/Hollow One/)
  })

  it('sends glTF to the render module rather than half-supporting it here', () => {
    let caught
    try {
      exportBodies([body('Cube 1', cube10())], 'glb')
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ExportError)
    expect(/** @type {ExportError} */ (caught).code).toBe('unsupported-format')
    expect(/** @type {ExportError} */ (caught).message).toMatch(/render\/export/)
  })

  it('refuses an unknown format', () => {
    // @ts-expect-error deliberately not an ExportFormat
    expect(() => exportBodies([body('Cube 1', cube10())], 'step')).toThrow(/unknown export format "step"/)
  })
})

// ---------------------------------------------------------------------------
// TODO/FIND-core-088: a gear assembly's parts are written as separate closed shells.
// ---------------------------------------------------------------------------

/**
 * Parse an ASCII STL's `vertex` lines, three to a facet.
 *
 * @param {Uint8Array} bytes
 * @returns {number[][][]}
 */
function parseAsciiStl(bytes) {
  const corners = [...new TextDecoder().decode(bytes).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((match) =>
    [match[1], match[2], match[3]].map(Number)
  )
  expect(corners.length % 3).toBe(0)
  const triangles = []
  for (let index = 0; index < corners.length; index += 3) triangles.push(corners.slice(index, index + 3))
  return triangles
}

/**
 * Separate shells in a triangle soup, as a reader that welds corners **by position** sees them:
 * corners closer than `weldMm` (by rounding) become one vertex, and triangles sharing a vertex
 * are one shell. A slicer that splits a file into objects does exactly this, so two parts that
 * shared even one corner would come out as one object here.
 *
 * @param {number[][][]} triangles
 * @param {number} [weldMm]
 * @returns {number}
 */
function shellsOf(triangles, weldMm = 1e-3) {
  /** @param {number[]} vertex */
  const key = (vertex) => vertex.map((value) => Math.round(value / weldMm)).join(',')
  /** @type {Map<string, string>} */
  const parent = new Map()
  /** @param {string} id @returns {string} */
  const find = (id) => {
    let root = id
    while (parent.get(root) !== root) root = /** @type {string} */ (parent.get(root))
    parent.set(id, root)
    return root
  }
  for (const triangle of triangles) {
    const ids = triangle.map(key)
    for (const id of ids) if (!parent.has(id)) parent.set(id, id)
    parent.set(find(ids[0]), find(ids[1]))
    parent.set(find(ids[1]), find(ids[2]))
  }
  return new Set([...parent.keys()].map(find)).size
}

/**
 * The same open-edge reading as {@link openEdges}, with every corner first snapped to a
 * `weldMm` grid (a coarser weld than its own 1e-3 mm).
 *
 * @param {number[][][]} triangles
 * @param {number} weldMm
 * @returns {number}
 */
function openEdgesWelded(triangles, weldMm) {
  return openEdges(triangles.map((triangle) => triangle.map((vertex) => vertex.map((value) => Math.round(value / weldMm) * weldMm))))
    .open
}

describe('exportBodies — a gear assembly writes each part as its own closed shell (core-088)', () => {
  /** @type {Map<string, any>} */
  const folded = new Map()

  /**
   * A Library row's defaults (plus `params`), placed as a drop places it: the recipe record and
   * a trailing `transform.translate` off the origin.
   *
   * @param {string} op
   * @param {Record<string, unknown>} [params]
   * @param {any[]} [more] Records after the drop; the last one's value is returned.
   * @returns {any}
   */
  function placed(op, params = {}, more = []) {
    const cacheKey = JSON.stringify([op, params, more])
    if (!folded.has(cacheKey)) {
      const records = [
        { id: 'g', op, params: { ...libraryRow(op).defaults, ...params } },
        { id: 'g-drop', op: 'transform.translate', target: 'g', params: { vector: [37.3, -12.9, 4] } },
        ...more,
      ]
      const { byId } = evaluate(records)
      folded.set(cacheKey, byId.get(records[records.length - 1].id))
    }
    return folded.get(cacheKey)
  }

  /**
   * @param {any} geometry
   * @param {'stl' | 'obj' | 'ascii'} [format]
   * @returns {number[][][]}
   */
  function written(geometry, format = 'stl') {
    const result = exportBodies([body('Assembly 1', geometry)], format === 'ascii' ? 'stl' : format, { ascii: format === 'ascii' })
    const triangles = format === 'stl' ? parseBinaryStl(result.bytes).triangles : format === 'ascii' ? parseAsciiStl(result.bytes) : parseObj(result.bytes).triangles
    expect(triangles.length).toBe(result.triangleCount)
    return triangles
  }

  /** @param {any} group @returns {number} */
  const partVolumes = (group) => group.names.reduce((/** @type {number} */ sum, /** @type {string} */ name) => sum + volumeOf(group.parts[name]), 0)

  // Measured before the fix (open edges / shells as exported): 196 / 2, 384 / 6, 704 / 2, 216 / 9,
  // 0 / 2, 0 / 2. The planetary row had three planets fused to the ring.
  /** @type {[string, string, Record<string, unknown>, number][]} */
  const assemblies = [
    ['the gear pair', 'gear.pair', {}, 2],
    ['the planetary set', 'gear.planetary', {}, 9],
    ['the planetary set without a carrier', 'gear.planetary', { carrier: false }, 5],
    ['the planetary set at 0.2 mm backlash', 'gear.planetary', { backlashMm: 0.2 }, 9],
    ['the worm pair', 'gear.wormPair', {}, 2],
    ['the bevel pair', 'gear.bevelPair', {}, 2],
  ]
  for (const [label, op, params, shells] of assemblies) {
    it(`writes ${label} at its Library defaults as ${shells} closed shells, one per part`, () => {
      const geometry = placed(op, params)
      expect(hasSeparateParts(geometry)).toBe(true)
      const triangles = written(geometry)
      expect(openEdges(triangles).open, 'undirected edges not used by exactly two faces').toBe(0)
      expect(unmatchedEdges(triangles)).toBe(0)
      expect(shellsOf(triangles)).toBe(shells)
      // Every part, whole: the shells' volumes add up to the parts', not to their union.
      expect(signedVolume(triangles) / partVolumes(geometry)).toBeCloseTo(1, 4)
      expect(degenerateTriangles(triangles)).toBe(0)
    })
  }

  it('keeps zero-backlash gears apart when a reader welds corners by position, even at 0.01 mm', () => {
    // At zero backlash the flanks touch. If touching shells shared a corner, a reader that welds
    // by position would join them into one object, or find an edge used by four faces.
    const triangles = written(placed('gear.planetary'))
    for (const weldMm of [1e-3, 1e-2]) {
      expect(shellsOf(triangles, weldMm), `shells welded at ${weldMm} mm`).toBe(9)
      expect(openEdgesWelded(triangles, weldMm), `open edges welded at ${weldMm} mm`).toBe(0)
    }
  })

  for (const format of /** @type {const} */ (['ascii', 'obj'])) {
    it(`writes the planetary set the same way as ${format === 'ascii' ? 'an ASCII STL' : 'an OBJ'}`, () => {
      const triangles = written(placed('gear.planetary'), format)
      expect(openEdges(triangles).open).toBe(0)
      expect(shellsOf(triangles)).toBe(9)
    })
  }

  it('still unions a group whose parts overlap: two cubes come out as one closed shell', () => {
    let group = createGroup('bracket')
    group = add(group, primitives.cuboid({ size: [10, 10, 10] }), 'base')
    group = add(group, primitives.cuboid({ size: [10, 10, 10], center: [5, 0, 0] }), 'arm')
    expect(hasSeparateParts(group)).toBe(false)
    const triangles = written(group)
    expect(shellsOf(triangles)).toBe(1)
    expect(openEdges(triangles).open).toBe(0)
    expect(signedVolume(triangles) / 1500).toBeCloseTo(1, 4)
  })

  it('keeps the parts separate after the body is turned and mirrored', () => {
    const geometry = placed('gear.planetary', {}, [
      { id: 'turned', op: 'transform.rotate', target: 'g-drop', params: { angles: [30, 0, 45], center: [10, 0, 0] } },
      { id: 'mirrored', op: 'transform.mirror', target: 'turned', params: { axis: 'x' } },
    ])
    const triangles = written(geometry)
    expect(shellsOf(triangles)).toBe(9)
    expect(openEdges(triangles).open).toBe(0)
  })

  it('leaves a hidden part out, and with all but one part hidden writes that part alone', () => {
    const noCarrier = placed('gear.planetary', {}, [
      { id: 'hidden', op: 'group.setPartHidden', target: 'g-drop', params: { part: 'carrier', hidden: true } },
    ])
    expect(shellsOf(written(noCarrier))).toBe(8)

    const parts = ['sun', 'planet-1', 'planet-2', 'planet-3', 'carrier', 'pins']
    const sunAndRing = placed(
      'gear.planetary',
      {},
      parts.slice(1).map((part, index) => ({
        id: `hide-${index}`,
        op: 'group.setPartHidden',
        target: index === 0 ? 'g-drop' : `hide-${index - 1}`,
        params: { part, hidden: true },
      }))
    )
    expect(sunAndRing.names).toEqual(['sun', 'ring'])
    const onlySun = setPartHidden(sunAndRing, 'ring', true)
    const triangles = written(onlySun)
    expect(shellsOf(triangles)).toBe(1)
    expect(openEdges(triangles).open).toBe(0)
    expect(signedVolume(triangles) / volumeOf(onlySun.parts.sun)).toBeCloseTo(1, 4)
  })

  it('unions a body merged with the assembly with the part it overlaps (a union, not separate shells, there)', () => {
    // A cube through the drive gear: separate shells would leave the two interpenetrating.
    const merged = placed('gear.pair', {}, [
      { id: 'cube', op: 'primitive.cuboid', params: { size: [10, 10, 30], center: [37.3, -12.9, 4] } },
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['cube'], params: { members: [{}, { name: 'block' }] } },
    ])
    expect(hasSeparateParts(merged)).toBe(false)
    const triangles = written(merged)
    expect(signedVolume(triangles) / volumeOf(merged)).toBeCloseTo(1, 3)
    expect(signedVolume(triangles)).toBeLessThan(partVolumes(merged) - 1)
  })

  it('loses the whole-group mark once a hole is added, and the file still holds the holed volume', () => {
    const pair = placed('gear.pair')
    const holed = addHole(pair, primitives.cylinder({ radius: 2, height: 40, center: [37.3, -12.9, 4] }))
    expect(hasSeparateParts(holed)).toBe(false)
    expect(signedVolume(written(holed)) / volumeOf(holed)).toBeCloseTo(1, 3)
  })

  it('is a solid like any other once a boolean consumes it', () => {
    const cut = placed('gear.pair', {}, [
      { id: 'tool', op: 'primitive.cuboid', params: { size: [4, 4, 40], center: [37.3, -12.9, 4] } },
      { id: 'cut', op: 'boolean.subtract', target: 'g-drop', operands: ['tool'] },
    ])
    expect(isGroup(cut)).toBe(false)
    expect(shellsOf(written(cut))).toBe(2)
  })

  it('a planetary set dropped from the Library, saved and loaded again, still exports as 9 shells', () => {
    const document = createDocument({ foldCache: null })
    for (const record of recordsForDrop('gear.planetary', { x: 20, y: 10 }, document)) document.append(record, { origin: 'local' })
    const parsed = parseProject(serializeProject(document))
    const fresh = createDocument({ foldCache: null })
    fresh.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    const [loaded] = fresh.bodies()
    const triangles = parseBinaryStl(exportBodies([loaded], 'stl').bytes).triangles
    expect(shellsOf(triangles)).toBe(9)
    expect(openEdges(triangles).open).toBe(0)
  })

  it('refuses a separate-parts body whose every part is empty, by name; one empty part is left out', () => {
    const empty = geometries.geom3.create()
    const ghosts = markSeparateParts(add(add(createGroup('ghosts'), empty, 'a'), empty, 'b'))
    let caught
    try {
      exportBodies([body('Ghost Pair', ghosts)], 'stl')
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ExportError)
    expect(/** @type {ExportError} */ (caught).code).toBe('empty-geometry')
    expect(/** @type {ExportError} */ (caught).bodyName).toBe('Ghost Pair')

    const half = markSeparateParts(add(add(createGroup('half'), cube10(), 'a'), empty, 'b'))
    const triangles = written(half)
    expect(triangles).toHaveLength(12)
  })

  it('names each part after its body for a reader that keeps names (solidsForExport)', () => {
    const entries = solidsForExport([body('Gear pair 24:18', placed('gear.pair')), body('Cube 1', cube10())])
    expect(entries.map((entry) => entry.name)).toEqual(['Gear pair 24:18 / drive', 'Gear pair 24:18 / pinion', 'Cube 1'])
  })
})

// ---------------------------------------------------------------------------
// TODO/FIND-core-089: a gear set merged with another body, or cut, still exports closed.
// ---------------------------------------------------------------------------

/**
 * {@link openEdges} with corners compared **bit for bit** as the file stores them (single
 * precision), the way a reader that welds nothing sees the surface.
 *
 * @param {number[][][]} triangles
 * @returns {number}
 */
function openEdgesExact(triangles) {
  /** @type {Map<string, { uses: number, net: number }>} */
  const edges = new Map()
  for (const triangle of triangles) {
    const ids = triangle.map((vertex) => vertex.join(','))
    for (let index = 0; index < 3; index += 1) {
      const from = ids[index]
      const to = ids[(index + 1) % 3]
      if (from === to) continue
      const forward = from < to
      const edge = forward ? `${from}|${to}` : `${to}|${from}`
      const entry = edges.get(edge) ?? { uses: 0, net: 0 }
      entry.uses += 1
      entry.net += forward ? 1 : -1
      edges.set(edge, entry)
    }
  }
  let open = 0
  for (const { uses, net } of edges.values()) if (uses !== 2 || net !== 0) open += 1
  return open
}

describe('exportBodies — a merged or cut gear set is still closed (core-089)', () => {
  /** Where every set here is dropped, off the origin as a drop puts it. */
  const DROP = /** @type {[number, number, number]} */ ([37.3, -12.9, 4])

  /** @type {Map<string, any>} */
  const folded = new Map()

  /**
   * A Library row at its defaults, placed at {@link DROP}, then `more`; the last record's value.
   *
   * @param {string} op
   * @param {any[]} [more]
   * @returns {any}
   */
  function placed(op, more = []) {
    const cacheKey = JSON.stringify([op, more])
    if (!folded.has(cacheKey)) {
      const records = [
        { id: 'g', op, params: { ...libraryRow(op).defaults } },
        { id: 'g-drop', op: 'transform.translate', target: 'g', params: { vector: DROP } },
        ...more,
      ]
      folded.set(cacheKey, evaluate(records).byId.get(records[records.length - 1].id))
    }
    return folded.get(cacheKey)
  }

  /** @param {string} id @param {[number, number, number]} size @param {[number, number, number]} center */
  const cuboid = (id, size, center) => ({ id, op: 'primitive.cuboid', params: { size, center } })
  /** The set merged with `id` kept as one part, `block`, as Group → Merge writes it. @param {string} id */
  const mergedWith = (id) => ({ id: 'm', op: 'group.merge', target: 'g-drop', operands: [id], params: { members: [{}, { name: 'block' }] } })

  /** @param {any} geometry @returns {number[][][]} */
  const written = (geometry) => parseBinaryStl(exportBodies([body('Merged 1', geometry)], 'stl').bytes).triangles

  /** @param {any} group @returns {number} */
  const partVolumes = (group) => group.names.reduce((/** @type {number} */ sum, /** @type {string} */ name) => sum + volumeOf(group.parts[name]), 0)

  /**
   * Closed however a reader welds: bit for bit, at 1 µm (strictly and by parity), and at 10 µm,
   * with the shell count the same at 1 µm and 10 µm.
   *
   * @param {number[][][]} triangles
   * @param {number} shells
   */
  function expectClosedAtEveryWeld(triangles, shells) {
    expect(openEdgesExact(triangles), 'open edges, corners bit for bit').toBe(0)
    expect(openEdges(triangles).open, 'open edges welded at 1 µm').toBe(0)
    expect(unmatchedEdges(triangles), 'unmatched edges welded at 1 µm').toBe(0)
    expect(openEdgesWelded(triangles, 1e-2), 'open edges welded at 10 µm').toBe(0)
    expect(shellsOf(triangles), 'shells welded at 1 µm').toBe(shells)
    expect(shellsOf(triangles, 1e-2), 'shells welded at 10 µm').toBe(shells)
    expect(degenerateTriangles(triangles)).toBe(0)
  }

  // Measured before (open edges bit for bit / welded at 1 µm): 103 / 91.
  it('writes a gear pair merged with a cube that does not touch it as three closed shells', () => {
    const merged = placed('gear.pair', [cuboid('c', [10, 10, 10], [200, 0, 0]), mergedWith('c')])
    expect(merged.names).toEqual(['drive', 'pinion', 'block'])
    const triangles = written(merged)
    expectClosedAtEveryWeld(triangles, 3)
    expect(signedVolume(triangles) / partVolumes(merged)).toBeCloseTo(1, 4)
  })

  // Measured before: 0 / 0 by luck of the union's order; the drive alone with the cube is the
  // union now, and the pinion its own shell.
  it('writes a gear pair merged with a cube through the drive gear as the drive-and-cube union beside the pinion', () => {
    const merged = placed('gear.pair', [cuboid('c', [10, 10, 30], DROP), mergedWith('c')])
    const triangles = written(merged)
    expectClosedAtEveryWeld(triangles, 2)
    expect(signedVolume(triangles) / volumeOf(merged)).toBeCloseTo(1, 3)
    expect(signedVolume(triangles)).toBeLessThan(partVolumes(merged) - 1)
    expect(solidsForExport([body('Merged 1', merged)]).map((entry) => entry.name)).toEqual(['Merged 1 / drive + block', 'Merged 1 / pinion'])
  })

  // Measured before: 114 / 96 (flush on top), 146 / 113 (along an edge).
  it('keeps a cube that only touches the pair, flush on the drive gear or along an edge, a shell of its own', () => {
    const top = DROP[2] + 8
    for (const center of [
      /** @type {[number, number, number]} */ ([DROP[0], DROP[1], top + 5]),
      /** @type {[number, number, number]} */ ([DROP[0] - 26 - 5, DROP[1], top + 5]),
    ]) {
      const merged = placed('gear.pair', [cuboid('c', [10, 10, 10], center), mergedWith('c')])
      const triangles = written(merged)
      expectClosedAtEveryWeld(triangles, 3)
      expect(signedVolume(triangles) / partVolumes(merged)).toBeCloseTo(1, 4)
    }
  })

  // Measured before: 382 / 361, and 3 shells: the planets fused to the ring, all of it to the plate.
  it('writes a planetary set merged with a base plate flush under it as the nine parts and the plate', () => {
    const set = placed('gear.planetary')
    const [min, max] = boundsOf(set)
    const plate = cuboid('p', [max[0] - min[0] + 10, max[1] - min[1] + 10, 3], [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2] - 1.5])
    const merged = placed('gear.planetary', [plate, mergedWith('p')])
    const triangles = written(merged)
    expectClosedAtEveryWeld(triangles, 10)
    expect(signedVolume(triangles) / partVolumes(merged)).toBeCloseTo(1, 4)
  })

  // Measured before: 508 / 438.
  it('writes two gear pairs merged side by side as four closed shells', () => {
    const merged = placed('gear.pair', [
      { id: 'h', op: 'gear.pair', params: { ...libraryRow('gear.pair').defaults } },
      { id: 'h-drop', op: 'transform.translate', target: 'h', params: { vector: [DROP[0], DROP[1] + 72.9, DROP[2]] } },
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['h-drop'], params: { members: [{}, { prefix: 'b-' }] } },
    ])
    expect(merged.clearSets).toEqual([
      ['drive', 'pinion'],
      ['b-drive', 'b-pinion'],
    ])
    expectClosedAtEveryWeld(written(merged), 4)
  })

  // Measured before core-089: 238 / 196. Before core-090 (bit for bit / 1 µm / 10 µm, strictly):
  // 0 / 0 / 48, the same 48 as the drive gear cut on its own with no assembly involved: the cut
  // re-tessellates the gear's caps into strips thinner than 10 µm, on faces `flatFaces.js` left
  // alone because every corner of a cap lies on the bounding box.
  it('cuts a hole on the set out of the gear it passes through, and leaves the other gear whole', () => {
    const pair = placed('gear.pair')
    const holed = addHole(pair, primitives.cylinder({ radius: 2, height: 40, center: [30, -12.9, 4] }))
    const shells = solidsForExport([body('Pair', holed)])
    expect(shells.map((entry) => entry.name)).toEqual(['Pair / drive', 'Pair / pinion'])
    expect(shells[1].solid).toBe(pair.parts.pinion)
    const triangles = written(holed)
    expectClosedAtEveryWeld(triangles, 2)
    expect(signedVolume(triangles) / volumeOf(holed)).toBeCloseTo(1, 3)
  })

  // TODO/FIND-core-090: the case above with no set at all. Before: 0 / 0 / 48.
  it('closes a lone drive gear with a 2 mm hole cut in it at every weld', () => {
    const cut = /** @type {any} */ (booleans.subtract(placed('gear.pair').parts.drive, primitives.cylinder({ radius: 2, height: 40, center: [30, -12.9, 4] })))
    const triangles = written(cut)
    expectClosedAtEveryWeld(triangles, 1)
    expect(signedVolume(triangles) / volumeOf(cut)).toBeCloseTo(1, 4)
  })

  // Measured before core-089: 238 / 196. Subtract hands back one solid, the union of the set less
  // the tool, so the shells cannot be kept apart; the repair closes it. Before core-090: 0 / 20 /
  // 184, the cut caps' sweep strips again (at 1 µm, two sides shorter than the weld on four faces).
  it('closes a gear pair cut by Subtract at every weld', () => {
    const cut = placed('gear.pair', [
      { id: 'tool', op: 'primitive.cylinder', params: { diameter: 4, height: 40, center: [30, -12.9, 4] } },
      { id: 'cut', op: 'boolean.subtract', target: 'g-drop', operands: ['tool'] },
    ])
    expect(isGroup(cut)).toBe(false)
    const triangles = written(cut)
    expectClosedAtEveryWeld(triangles, 2)
    expect(signedVolume(triangles) / volumeOf(cut)).toBeCloseTo(1, 3)
  })

  // TODO/FIND-core-090: cleaning a cap re-triangulates a face on the bounding box, and the box
  // (which the serializer's snap grid hangs on) must come out of the repair bit for bit. Before,
  // the cut drive gear's box shrank by 1.8e-15 mm on x minimum and y maximum: the cleaned cap was
  // given a corner's copy one ulp inside the box.
  it('keeps every cut or merged gear\'s bounding box bit for bit through the repair', () => {
    const pair = libraryRow('gear.pair').defaults
    const cases = {
      holed: addHole(placed('gear.pair'), primitives.cylinder({ radius: 2, height: 40, center: [30, -12.9, 4] })),
      lone: booleans.subtract(placed('gear.pair').parts.drive, primitives.cylinder({ radius: 2, height: 40, center: [30, -12.9, 4] })),
      subtract: placed('gear.pair', [
        { id: 'tool', op: 'primitive.cylinder', params: { diameter: 4, height: 40, center: [30, -12.9, 4] } },
        { id: 'cut', op: 'boolean.subtract', target: 'g-drop', operands: ['tool'] },
      ]),
      stacked: placed('gear.pair', [
        { id: 'h', op: 'gear.pair', params: { ...pair } },
        { id: 'h-drop', op: 'transform.translate', target: 'h', params: { vector: [DROP[0], DROP[1], DROP[2] + 8] } },
        { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['h-drop'], params: { members: [{}, { prefix: 'b-' }] } },
      ]),
    }
    for (const [name, geometry] of Object.entries(cases)) {
      for (const { solid } of solidsForExport([body(name, geometry)])) {
        const repaired = makeWatertight(solid)
        expect(measurements.measureBoundingBox(repaired), name).toEqual(measurements.measureBoundingBox(solid))
        expect(measurements.measureVolume(repaired) / measurements.measureVolume(solid), name).toBeCloseTo(1, 6)
      }
    }
  })

  // Measured before: 358 / 338. The plate overlaps the carrier and the pins, so those three are
  // one union, beside the other six parts: 6 shells, closed at every weld up to 10 µm.
  it('closes a planetary set merged with a plate that cuts into its carrier', () => {
    const set = placed('gear.planetary')
    const [min, max] = boundsOf(set)
    const plate = cuboid('p', [max[0] - min[0] + 10, max[1] - min[1] + 10, 3], [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2] - 0.5])
    const merged = placed('gear.planetary', [plate, mergedWith('p')])
    const triangles = written(merged)
    expectClosedAtEveryWeld(triangles, 6)
    expect(signedVolume(triangles) / volumeOf(merged)).toBeCloseTo(1, 3)
  })

  // Touching parts (the review of core-089's first cut). Two parts written apart share every side
  // where their faces coincide, so each such side is walked by four triangles: the plain cubes
  // below read 5 open sides that way, the stacked pairs 3,069, the duplicated gear 1,711. Plain
  // parts that touch are one union again; a set part joins another part only where they share
  // corners.

  it('writes two cubes stacked flush beside a gear set as one solid, as before', () => {
    const merged = placed('gear.pair', [
      cuboid('c1', [10, 10, 10], [200, 0, 5]),
      cuboid('c2', [10, 10, 10], [200, 0, 15]),
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['c1', 'c2'], params: { members: [{}, { name: 'c1' }, { name: 'c2' }] } },
    ])
    expectClosedAtEveryWeld(written(merged), 3)
    expect(solidsForExport([body('M', merged)]).map((entry) => entry.name)).toEqual(['M / drive', 'M / pinion', 'M / c1 + c2'])
  })

  it('writes a plate matching a block\'s face, beside a gear set, as one solid with it', () => {
    const merged = placed('gear.pair', [
      cuboid('k', [20, 20, 10], [200, 0, 5]),
      cuboid('p', [20, 20, 2], [200, 0, 11]),
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['k', 'p'], params: { members: [{}, { name: 'block' }, { name: 'plate' }] } },
    ])
    expectClosedAtEveryWeld(written(merged), 3)
  })

  // Before core-090 strictly closed only bit for bit: a 1 µm weld folded 20 sides and a 10 µm one
  // 236, the cap slivers of two gears unioned (see the Subtract case).
  it('unions two identical gear pairs stacked flush gear with gear: a taller drive and a taller pinion', () => {
    const merged = placed('gear.pair', [
      { id: 'h', op: 'gear.pair', params: { ...libraryRow('gear.pair').defaults } },
      { id: 'h-drop', op: 'transform.translate', target: 'h', params: { vector: [DROP[0], DROP[1], DROP[2] + 8] } },
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['h-drop'], params: { members: [{}, { prefix: 'b-' }] } },
    ])
    const triangles = written(merged)
    expectClosedAtEveryWeld(triangles, 2)
    expect(signedVolume(triangles) / partVolumes(merged)).toBeCloseTo(1, 4)
  })

  // Before core-090, welded at 10 µm a strict reading folded 48 sides, the cap slivers again.
  it('unions a spur gear identical to the drive, set flush on it, with the drive', () => {
    const pair = libraryRow('gear.pair').defaults
    const merged = placed('gear.pair', [
      {
        id: 's',
        op: 'gear.spur',
        params: { ...libraryRow('gear.spur').defaults, teeth: pair.driveTeeth, moduleMm: pair.moduleMm, pressureAngleDeg: pair.pressureAngleDeg, thicknessMm: pair.thicknessMm, boreMm: pair.driveBoreMm },
      },
      { id: 's-drop', op: 'transform.translate', target: 's', params: { vector: [DROP[0], DROP[1], DROP[2] + 8] } },
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['s-drop'], params: { members: [{}, { name: 'spur' }] } },
    ])
    expect(solidsForExport([body('M', merged)]).map((entry) => entry.name)).toEqual(['M / drive + spur', 'M / pinion'])
    expectClosedAtEveryWeld(written(merged), 2)
  })

  it('keeps a block cut to the drive gear\'s exact footprint, flush under it, a shell of its own', () => {
    const [min, max] = boundsOf(placed('gear.pair').parts.drive)
    const merged = placed('gear.pair', [
      cuboid('u', [max[0] - min[0], max[1] - min[1], 3], [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2] - 1.5]),
      { id: 'm', op: 'group.merge', target: 'g-drop', operands: ['u'], params: { members: [{}, { name: 'under' }] } },
    ])
    expect(solidsForExport([body('M', merged)]).map((entry) => entry.name)).toEqual(['M / drive', 'M / pinion', 'M / under'])
    expectClosedAtEveryWeld(written(merged), 3)
  })

  // Drilling into one gear (`params.keepParts`, what the toolbar writes for a base named by part).
  // Measured before (open edges bit for bit / 1 µm / 10 µm, shells): drive 0 / 16 / 186, 2; sun
  // 0 / 8 / 212, 6 (the planets fused to the ring); intersect 0 / 16 / 162. A cut or an intersect
  // only shrinks the part, so the set stays separate. Before core-090, welded at 10 µm the cut
  // gear's caps folded (the Subtract case's cap slivers).
  for (const [setOp, part, op, shells] of /** @type {const} */ ([
    ['gear.pair', 'drive', 'boolean.subtract', 2],
    ['gear.planetary', 'sun', 'boolean.subtract', 9],
    ['gear.pair', 'drive', 'boolean.intersect', 2],
  ])) {
    it(`keeps the set's pieces separate after a ${op === 'boolean.subtract' ? 'cut into' : 'trim of'} the ${part} alone (${setOp})`, () => {
      const document = createDocument({ foldCache: null })
      document.appendAll(recordsForDrop(setOp, { x: 0, y: 0 }, document), { origin: 'local' })
      const set = document.bodies()[0]
      const [min, max] = boundsOf(/** @type {any} */ (set.geometry).parts[part])
      const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2]
      const params =
        op === 'boolean.subtract'
          ? { diameter: 2, height: 40, center: [center[0] + (max[0] - min[0]) * 0.22, center[1], 0] }
          : { size: [200, 200, (max[2] - min[2]) / 2], center: [center[0], center[1], min[2] + (max[2] - min[2]) / 4] }
      document.append({ id: 'tool-1', op: op === 'boolean.subtract' ? 'primitive.cylinder' : 'primitive.cuboid', name: 'Tool', params }, { origin: 'local' })
      /** @param {string} rootId @param {string} [pieces] */
      const operand = (rootId, pieces) => {
        const terminal = /** @type {string} */ (document.currentIdOf(rootId))
        return { id: rootId, terminal, name: rootId, ref: pieces === undefined ? terminal : { id: terminal, pieces } }
      }
      document.append(booleanRecord(document, op, [operand(set.id, part), operand('tool-1')]), { origin: 'local' })
      const cut = /** @type {any} */ (document.bodies().find((candidate) => isGroup(candidate.geometry))).geometry
      expect(hasSeparateParts(cut)).toBe(true)
      expect(volumeOf(cut.parts[part])).toBeLessThan(volumeOf(/** @type {any} */ (set.geometry).parts[part]) - 1)
      expectClosedAtEveryWeld(written(cut), shells)
    })
  }

  it('Group → Merge in a document: a dropped gear pair and a cube clear of it, then one dropped onto it', () => {
    for (const [cubeX, shells] of /** @type {const} */ ([
      [150, 3],
      [0, 1],
    ])) {
      const document = createDocument({ foldCache: null })
      const pairRecords = recordsForDrop('gear.pair', { x: 0, y: 0 }, document)
      document.appendAll(pairRecords, { origin: 'local' })
      const cubeRecords = recordsForDrop('primitive.cuboid', { x: cubeX, y: 0 }, document)
      document.appendAll(cubeRecords, { origin: 'local' })
      const operands = document.bodies().map((candidate) => ({ id: candidate.id, terminal: candidate.recordId, name: candidate.name }))
      const plan = planGroupMerge(document, operands)
      expect(plan.errors).toEqual([])
      const id = document.nextId('group')
      document.append(/** @type {any} */ ({ id, ...plan.record }), { origin: 'local' })
      applyViewHides(document, id, plan.viewHides, { origin: 'local' })
      const bodies = document.bodies()
      expect(bodies).toHaveLength(1)
      const triangles = parseBinaryStl(exportBodies(bodies, 'stl').bytes).triangles
      expect(openEdgesExact(triangles), `cube at x ${cubeX}`).toBe(0)
      expect(unmatchedEdges(triangles), `cube at x ${cubeX}`).toBe(0)
      expect(shellsOf(triangles), `cube at x ${cubeX}`).toBe(shells)
    }
  })

  it('a merged group with no gear set in it still exports as one combined solid', () => {
    const merged = evaluate([
      { id: 'a', op: 'primitive.cuboid', params: { size: [10, 10, 10] } },
      { id: 'b', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [30, 0, 0] } },
      { id: 'm', op: 'group.merge', target: 'a', operands: ['b'], params: { members: [{ name: 'a' }, { name: 'b' }] } },
    ]).byId.get('m')
    expect(solidsForExport([body('Two cubes', merged)]).map((entry) => entry.name)).toEqual(['Two cubes'])
  })
})

// ---------------------------------------------------------------------------
// TODO/FIND-core-094: a turned or tilted gear with a hole cut through it still exports closed.
// ---------------------------------------------------------------------------

/**
 * Open edges as a reader that welds corners **by distance** sees them: each corner joins the first
 * corner already seen within `weldMm` of it (first seen wins), or starts a new one. `weldMm` 0
 * compares corners bit for bit. An edge is open unless exactly two triangles use it, once each way.
 *
 * Unlike {@link openEdgesWelded}, no grid is involved, so two corners a hair apart across a grid
 * line still weld, and a chain of corners each within `weldMm` of the next does not collapse.
 *
 * @param {number[][][]} triangles
 * @param {number} weldMm
 * @returns {number}
 */
function openEdgesByDistance(triangles, weldMm) {
  if (weldMm === 0) return openEdgesExact(triangles)
  /** @type {number[][]} */
  const corners = []
  /** @type {Map<string, number[]>} Grid cell of side `weldMm` → corner ids in it. */
  const cells = new Map()
  /** @param {number[]} vertex @returns {number} */
  const idOf = (vertex) => {
    const cell = vertex.map((value) => Math.floor(value / weldMm))
    let found = -1
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          for (const id of cells.get(`${cell[0] + dx},${cell[1] + dy},${cell[2] + dz}`) ?? []) {
            const there = corners[id]
            const near = Math.hypot(there[0] - vertex[0], there[1] - vertex[1], there[2] - vertex[2]) <= weldMm
            if (near && (found === -1 || id < found)) found = id
          }
        }
      }
    }
    if (found !== -1) return found
    corners.push(vertex)
    const key = cell.join(',')
    cells.set(key, [...(cells.get(key) ?? []), corners.length - 1])
    return corners.length - 1
  }
  /** @type {Map<string, { uses: number, net: number }>} */
  const edges = new Map()
  for (const triangle of triangles) {
    const ids = triangle.map(idOf)
    for (let index = 0; index < 3; index += 1) {
      const from = ids[index]
      const to = ids[(index + 1) % 3]
      if (from === to) continue
      const forward = from < to
      const edge = forward ? `${from}|${to}` : `${to}|${from}`
      const entry = edges.get(edge) ?? { uses: 0, net: 0 }
      entry.uses += 1
      entry.net += forward ? 1 : -1
      edges.set(edge, entry)
    }
  }
  let open = 0
  for (const { uses, net } of edges.values()) if (uses !== 2 || net !== 0) open += 1
  return open
}

describe('exportBodies — a turned or tilted gear with a hole through it is still closed (core-094)', { timeout: 20_000 }, () => {
  // Each row cuts and repairs a whole gear: 0.2 to 2 s at load average 40, and one ran past 5000 ms
  // in a full run at load 60. The budget is wide so that only a hang fails it (TODO/testing-052).

  /** Where every gear here is dropped, as `core-089`'s block drops its sets. */
  const DROP = /** @type {[number, number, number]} */ ([37.3, -12.9, 4])

  // The finding's table, measured on the STL bytes at `core-090` (open edges bit for bit / welded
  // by distance at 1 µm / at 10 µm). `core-091`, which shipped after that measurement, had already
  // closed the bevel row and brought the first planetary row to 4 / 41 / 366.
  //
  // Closed by core-094: both planetary rows. A cap's pinch split one hole into several through
  // shared corners, the old hole cut crossed a small hole, and the whole cap kept its sweep strips;
  // a 0.19 µm strip the serializer's snap then dropped was the 4 sides open bit for bit.
  //
  // Closed by core-099: the other five rows. Each had two corners of the file 0.6 to 9.8 µm apart,
  // where the hole's edge crosses the edge between two facets of a tooth's flank: four faces meet
  // there, and the boolean wrote the point as two corners with a short side between them. A reader
  // that welds them flattens the needle triangles between them, so a side reads four times walked.
  // `flatFaces.js` now collapses the pair: it no longer checks a face's loop against that face's
  // own plane, it moves the corner of a third face that touches one end (if that face then bulges
  // under 1e-6 of the solid's volume off its plane), it lets a polygon left
  // out of a face lose a short side of its own, and it drops a pair of new triangles that end up
  // on the same corners walked opposite ways. Was, after core-094: planetary (tilted) 0 / 0 / 12,
  // worm 0 / 2 / 18, spur 0 / 4 / 4, worm wheel 0 / 0 / 6, worm pair 0 / 0 / 6.
  for (const [op, angles, offset, before, now] of /** @type {const} */ ([
    ['gear.bevel', [0, 0, 144.3], [0.7, 1.03], '12 / 12 / 12', '0 / 0 / 0'],
    ['gear.planetary', [89.1, 0, 86.8], [2.41, -2.25], '7 / 44 / 369', '0 / 0 / 0'],
    ['gear.planetary', [0, 0, 268.2], [2.38, 1.98], '0 / 0 / 402', '0 / 0 / 0'],
    ['gear.worm', [0, 0, 212.6], [-4.36, -3.02], '0 / 2 / 18', '0 / 0 / 0'],
    ['gear.spur', [86.2, 0, 137.9], [-0.33, -1.77], '0 / 4 / 4', '0 / 0 / 0'],
    ['gear.wormWheel', [65.8, 0, 5.3], [-2.83, 2.37], '0 / 0 / 6', '0 / 0 / 0'],
    ['gear.wormPair', [83.8, 0, 282.5], [4.66, -0.2], '0 / 0 / 6', '0 / 0 / 0'],
  ])) {
    it(`${op} turned by ${angles.join(', ')}° and cut by a Ø2 mm hole reads ${now} (was ${before})`, () => {
      const cut = /** @type {any} */ (evaluate([
        { id: 'g', op, params: { ...libraryRow(op).defaults } },
        { id: 'g-turn', op: 'transform.rotate', target: 'g', params: { angles: [...angles] } },
        { id: 'g-drop', op: 'transform.translate', target: 'g-turn', params: { vector: DROP } },
        { id: 'tool', op: 'primitive.cylinder', params: { diameter: 2, height: 200, center: [DROP[0] + offset[0], DROP[1] + offset[1], DROP[2]] } },
        { id: 'cut', op: 'boolean.subtract', target: 'g-drop', operands: ['tool'] },
      ]).byId.get('cut'))
      const triangles = parseBinaryStl(exportBodies([body('Cut', cut)], 'stl').bytes).triangles
      expect(
        [0, 1e-3, 1e-2].map((weldMm) => openEdgesByDistance(triangles, weldMm)).join(' / '),
        'open edges bit for bit / welded at 1 µm / at 10 µm'
      ).toBe(now)
      expect(signedVolume(triangles) / volumeOf(cut)).toBeCloseTo(1, 4)
      for (const { solid } of solidsForExport([body('Cut', cut)])) {
        const repaired = makeWatertight(solid)
        expect(measurements.measureBoundingBox(repaired)).toEqual(measurements.measureBoundingBox(solid))
        // Within the 1e-5 budget `flatFaces.js` allows a collapse (`watertightThreadCut.spec.js`
        // holds thread cuts to the same). The planetary rows use most of it: 7.4e-6 and 9.6e-6,
        // where the cleanup closes gaps under the sliver radius between a planet's teeth and the
        // ring's (the tilted row moved 8.9e-6 before core-094, 7.0e-6 before core-099). The others
        // move under 2.5e-6 (the worm 2.5e-6 since core-099, 1.5e-6 before).
        expect(Math.abs(measurements.measureVolume(repaired) / measurements.measureVolume(solid) - 1)).toBeLessThan(1e-5)
      }
    })
  }
})
