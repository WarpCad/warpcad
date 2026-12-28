// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The export job's resolution override (`TODO/core-035`): when the export asks for a
 * different resolution than the design's, the job receives the document's **records**,
 * folds them itself at the export resolution, and then runs the unchanged
 * `solidsForExport` → `makeWatertight` → serialize path. The design is never touched.
 *
 * Plain Node, no `Worker`: `runExportJob` is exactly what the worker runs.
 */
import { afterEach, describe, expect, it } from 'vitest'
import modeling from '@jscad/modeling'

// The user's saved project from the TODO/core-051 report, as text.
import chamferErrorProject from '../../examples/chamfer error.ndjson?raw'

import { unbuildableProjectText } from './__fixtures__/unbuildable.js'
import { createDocument } from './document.js'
import { ExportError } from './export.js'
import { refoldRequestOf, runExportJob, runGistStlJob, runPartsJob, runPrintPiecesJob } from './exportJob.js'
import { packBodies, unpackSolids } from './kernel/transport.js'
import { readZip } from './zip.js'
import { recordsForDrop } from './library.js'
import { parseProject } from './project.js'
import { resetUserParts, setLibraryParts } from './userPart.js'

const { geometries } = modeling

const local = { origin: 'local' }

/**
 * A binary STL read by its fixed layout — independent of the serializer, as in
 * `export.spec.js`.
 *
 * @param {Uint8Array} bytes
 * @returns {number[][][]}
 */
function stlTriangles(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(80, true)
  expect(bytes.byteLength).toBe(84 + 50 * count)
  const triangles = []
  for (let index = 0; index < count; index += 1) {
    const base = 84 + 50 * index
    const triangle = []
    for (let vertex = 0; vertex < 3; vertex += 1) {
      triangle.push([0, 4, 8].map((offset) => view.getFloat32(base + 12 + vertex * 12 + offset, true)))
    }
    triangles.push(triangle)
  }
  return triangles
}

/**
 * Undirected edges not used by exactly two triangles, once each way — the stricter of
 * `export.spec.js`'s two readings, and the one a slicer applies.
 *
 * @param {number[][][]} triangles
 * @returns {number}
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
  return open
}

/** A normal-resolution design: a 40 mm cube and a Ø50 cylinder, separate bodies. */
function design() {
  const document = createDocument({ resolution: 'normal' })
  document.append({ id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40] } }, local)
  document.append(
    { id: 'cyl-1', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 50, height: 20, center: [80, 0, 0] } },
    local
  )
  return document
}

/**
 * @param {any} document
 * @param {'stl' | 'obj' | 'glb'} format
 * @param {string} resolution
 * @param {string[]} [ids]
 */
function refoldJob(document, format, resolution, ids = []) {
  return runExportJob({ format, bodies: [], refold: refoldRequestOf(document, resolution, ids) })
}

describe('runExportJob — the resolution override re-folds the records', () => {
  it('a Print override writes more triangles than the design resolution', async () => {
    const document = design()
    const atDesign = await runExportJob({ format: 'stl', bodies: packBodies(document.bodies()) })
    const atPrint = await refoldJob(document, 'stl', 'print')
    expect(atPrint.kind).toBe('bytes')
    expect(/** @type {number} */ (atPrint.triangleCount)).toBeGreaterThan(/** @type {number} */ (atDesign.triangleCount))
    expect(stlTriangles(/** @type {Uint8Array} */ (atPrint.bytes)).length).toBe(atPrint.triangleCount)
  })

  it('a Draft override writes fewer', async () => {
    const document = design()
    const atDesign = await runExportJob({ format: 'stl', bodies: packBodies(document.bodies()) })
    const atDraft = await refoldJob(document, 'stl', 'draft')
    expect(/** @type {number} */ (atDraft.triangleCount)).toBeLessThan(/** @type {number} */ (atDesign.triangleCount))
  })

  it('the same resolution as the design gives the identical file', async () => {
    const document = design()
    const atDesign = await runExportJob({ format: 'stl', bodies: packBodies(document.bodies()) })
    const refolded = await refoldJob(document, 'stl', 'normal')
    expect(refolded.bytes).toEqual(atDesign.bytes)
  })

  it('leaves the design document untouched', async () => {
    const document = design()
    const before = JSON.stringify(document.entries)
    const geometry = document.bodies().map((body) => body.geometry)
    const version = document.version
    await refoldJob(document, 'stl', 'print')
    expect(JSON.stringify(document.entries)).toBe(before)
    expect(document.resolution()).toBe('normal')
    expect(document.version).toBe(version)
    document.bodies().forEach((body, index) => expect(body.geometry).toBe(geometry[index]))
  })

  it('the request is plain, structured-cloneable data — records, not geometry', () => {
    const request = refoldRequestOf(design(), 'print', [])
    expect(structuredClone(request)).toEqual(request)
    expect(JSON.parse(JSON.stringify(request))).toEqual(request)
  })

  it('honours the selection scope, by body id', async () => {
    const result = await refoldJob(design(), 'stl', 'print', ['cyl-1'])
    expect(result.filename).toBe('cylinder-1.stl')
  })

  it('exports the active state only while rolled back', async () => {
    const document = design()
    document.rollBackTo('cube-1', local)
    const result = await refoldJob(document, 'stl', 'print')
    expect(result.filename).toBe('cube-1.stl')
  })

  it('refuses, by name, a selection that no longer names anything', async () => {
    let caught
    try {
      await refoldJob(design(), 'stl', 'print', ['gone'])
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ExportError)
  })
})

describe('runExportJob — watertight at Print (io-004 / io-005 re-run at the finest preset)', () => {
  /** @param {(document: any) => void} build */
  async function printStl(build) {
    const document = createDocument({ resolution: 'normal' })
    build(document)
    const result = await refoldJob(document, 'stl', 'print')
    return stlTriangles(/** @type {Uint8Array} */ (result.bytes))
  }

  it('a cube minus a Ø6 bore has 0 open edges', async () => {
    const triangles = await printStl((document) => {
      document.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20] } }, local)
      document.append({ id: 'bore', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 6, height: 30 } }, local)
      document.append(
        { id: 'sub', op: 'boolean.subtract', name: 'Subtract 1', target: 'cube', operands: ['bore'], consumes: ['cube', 'bore'] },
        local
      )
    })
    expect(triangles.length).toBeGreaterThan(0)
    expect(openEdges(triangles)).toBe(0)
  })

  it('a sphere ∪ cube has 0 open edges', async () => {
    const triangles = await printStl((document) => {
      document.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [30, 30, 30] } }, local)
      document.append({ id: 'ball', op: 'primitive.sphere', name: 'Sphere 1', params: { diameter: 34, center: [10, 10, 10] } }, local)
      document.append(
        { id: 'u', op: 'boolean.union', name: 'Union 1', operands: ['cube', 'ball'], consumes: ['cube', 'ball'] },
        local
      )
    })
    expect(openEdges(triangles)).toBe(0)
  })

  it("io-004's two reproductions (the off-origin union and an m10 bolt) have 0 open edges", async () => {
    const triangles = await printStl((document) => {
      document.append(
        { id: 'cyl', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 40, height: 50, center: [-100.89, 66.93, 25] } },
        local
      )
      document.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [-95, 75, 20] } }, local)
      document.append({ id: 'u', op: 'boolean.union', name: 'Union 1', operands: ['cyl', 'cube'], consumes: ['cyl', 'cube'] }, local)
      document.append({ id: 'bolt', op: 'hardware.bolt', name: 'Bolt 1', params: { spec: 'm10 hex', length: 30 } }, local)
    })
    expect(openEdges(triangles)).toBe(0)
  })

  it("io-005: the .glb's repaired solids are closed at Print too", async () => {
    const document = createDocument({ resolution: 'normal' })
    document.append(
      { id: 'cyl', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 40, height: 50, center: [-100.89, 66.93, 25] } },
      local
    )
    document.append({ id: 'cube', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40], center: [-95, 75, 20] } }, local)
    document.append({ id: 'u', op: 'boolean.union', name: 'Union 1', operands: ['cyl', 'cube'], consumes: ['cyl', 'cube'] }, local)
    const result = await refoldJob(document, 'glb', 'print')
    expect(result.kind).toBe('solids')
    const solids = unpackSolids(result.solids ?? [])
    expect(solids).toHaveLength(1)
    // Fan-triangulated exactly as the render mesh (`geom3ToBufferGeometry`) does it.
    const triangles = geometries.geom3
      .toPolygons(solids[0].solid)
      .flatMap((polygon) =>
        polygon.vertices.slice(2).map((vertex, index) => [polygon.vertices[0], polygon.vertices[index + 1], vertex].map((v) => Array.from(v)))
      )
    expect(openEdges(triangles)).toBe(0)
  })

  // TODO/sketch-001: a sketch body is a primitive like any other, so it must export as a
  // closed solid by every extrusion method — ACCEPTANCE scenario 11 at the unit level.
  it.each([
    ['linear', [{ id: 's1', zMm: 0, profiles: [{ id: 'a', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 20 }, { id: 'b', kind: 'circle', role: 'hole', centerMm: [0, 0], radiusMm: 15 }] }], { method: 'linear', heightMm: 30, twistDeg: 0, twistSteps: 1 }],
    ['revolve', [{ id: 's1', zMm: 0, profiles: [{ id: 'a', kind: 'rect', role: 'solid', centerMm: [15, 5], widthMm: 10, heightMm: 10 }] }], { method: 'revolve', angleDeg: 360, startAngleDeg: 0, segments: 48 }],
    ['helical', [{ id: 's1', zMm: 0, profiles: [{ id: 'a', kind: 'circle', role: 'solid', centerMm: [10, 0], radiusMm: 2 }] }], { method: 'helical', pitchMm: 8, turns: 2, endOffsetMm: 0, segmentsPerTurn: 24 }],
    ['outline', [{ id: 's1', zMm: 0, profiles: [{ id: 'a', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 40, heightMm: 30 }] }], { method: 'outline', wallMm: 2, heightMm: 10 }],
    ['loft', [{ id: 's1', zMm: 0, profiles: [{ id: 'a', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 30 }] }, { id: 's2', zMm: 60, profiles: [{ id: 'b', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 30, heightMm: 20 }] }, { id: 's3', zMm: 120, profiles: [{ id: 'c', kind: 'circle', role: 'solid', centerMm: [0, 0], radiusMm: 8 }] }], { method: 'loft', resolution: 0 }],
  ])('a %s sketch body has 0 open edges', async (_method, slices, extrusion) => {
    const triangles = await printStl((document) => {
      document.append({ id: 'sketch-1', op: 'primitive.sketch', name: 'Sketch 1', params: { center: [12.5, -3, 0], slices, extrusion } }, local)
    })
    expect(triangles.length).toBeGreaterThan(0)
    expect(openEdges(triangles)).toBe(0)
  })
})

// TODO/io-006: a rim op on a rim whose edges are *not* axis-aligned. io-004/io-005 only
// measured square rims; a hexagon's four off-axis corners came out of the fillet and the
// chamfer as four sliver holes (12 open edges), because the section the loft starts from
// drifted ~1e-4 mm off the solid's own corners there.
describe('runExportJob — a rim op on a hexagon is watertight (io-006)', () => {
  /** @param {any} document */
  const hexagon = (document) =>
    document.append({ id: 'hex', op: 'primitive.hexagon', name: 'Hexagon 1', params: { diameter: 50, height: 20 } }, local)
  /** @param {any} document */
  const sketchHexagon = (document) =>
    document.append(
      {
        id: 'hex',
        op: 'primitive.sketch',
        name: 'Sketch 1',
        params: {
          center: [0, 0, 0],
          slices: [{ id: 's1', zMm: 0, profiles: [{ id: 'p', kind: 'polygon', role: 'solid', centerMm: [0, 0], radiusMm: 25, sides: 6, rotationDeg: 0 }] }],
          extrusion: { method: 'linear', heightMm: 20, twistDeg: 0, twistSteps: 1 },
        },
      },
      local
    )

  /** @param {any} document */
  const cylinder = (document) =>
    document.append({ id: 'hex', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 40, height: 20, center: [-100.89, 66.93, 25] } }, local)

  /**
   * @param {(document: any) => void} base
   * @param {'modify.filletRim' | 'modify.chamferRim'} op
   * @param {'normal' | 'print'} resolution
   */
  async function stl(base, op, resolution) {
    const document = createDocument({ resolution: 'normal' })
    base(document)
    document.append({ id: 'rim', op, target: 'hex', supersedes: 'hex', params: { radius: 2, orientation: 'z+' } }, local)
    const result =
      resolution === 'normal' ? await runExportJob({ format: 'stl', bodies: packBodies(document.bodies()) }) : await refoldJob(document, 'stl', resolution)
    return stlTriangles(/** @type {Uint8Array} */ (result.bytes))
  }

  it.each([
    ['primitive.hexagon', 'modify.filletRim', 'normal', hexagon],
    ['primitive.hexagon', 'modify.filletRim', 'print', hexagon],
    ['primitive.hexagon', 'modify.chamferRim', 'normal', hexagon],
    ['primitive.hexagon', 'modify.chamferRim', 'print', hexagon],
    ['a sketch polygon', 'modify.filletRim', 'normal', sketchHexagon],
    ['a sketch polygon', 'modify.filletRim', 'print', sketchHexagon],
    ['a sketch polygon', 'modify.chamferRim', 'normal', sketchHexagon],
    ['a sketch polygon', 'modify.chamferRim', 'print', sketchHexagon],
    // Same drift on every off-axis corner, so a cylinder's rim leaked too (32 open edges
    // at normal, 119 at print, before the fix) — measured while fixing io-006.
    ['an off-origin primitive.cylinder', 'modify.filletRim', 'normal', cylinder],
    ['an off-origin primitive.cylinder', 'modify.filletRim', 'print', cylinder],
    ['an off-origin primitive.cylinder', 'modify.chamferRim', 'print', cylinder],
  ])('%s + %s has 0 open edges at %s', async (_name, op, resolution, base) => {
    const triangles = await stl(base, /** @type {any} */ (op), /** @type {any} */ (resolution))
    expect(triangles.length).toBeGreaterThan(20)
    expect(openEdges(triangles)).toBe(0)
  })
})

// TODO/core-051: a rim op on a face with a hole. The sweep now lofts each contour of the
// section against its own inset, so the seam structure where the loft meets the remainder
// changed for every holed face — it must not open edges, at the design resolution or at
// Print. The plate is the user's own saved project, through the real sketch primitive.
describe('runExportJob — a rim op on a face with a hole is watertight (core-051)', () => {
  /** @returns {any[]} The fixture's records, in file order, without its state line. */
  function fixtureRecords() {
    return chamferErrorProject
      .split('\n')
      .filter((/** @type {string} */ line) => line.trim() !== '')
      .map((/** @type {string} */ line) => JSON.parse(line))
      .filter((/** @type {any} */ record) => typeof record.op === 'string')
  }

  /**
   * @param {'modify.filletRim' | 'modify.chamferRim'} op
   * @param {number} radius
   * @param {'normal' | 'print'} resolution
   */
  async function stl(op, radius, resolution) {
    const document = createDocument({ resolution: 'normal' })
    const [sketch, rim] = fixtureRecords()
    document.append(sketch, local)
    document.append({ ...rim, op, params: { ...rim.params, radius } }, local)
    const result =
      resolution === 'normal' ? await runExportJob({ format: 'stl', bodies: packBodies(document.bodies()) }) : await refoldJob(document, 'stl', resolution)
    return stlTriangles(/** @type {Uint8Array} */ (result.bytes))
  }

  it.each([
    // The report's own row: chamfer 5 on z+, as saved.
    ['modify.chamferRim', 5, 'normal'],
    ['modify.chamferRim', 5, 'print'],
    ['modify.chamferRim', 2, 'normal'],
    ['modify.filletRim', 2, 'normal'],
    ['modify.filletRim', 2, 'print'],
  ])('the user\'s holed plate + %s r=%d has 0 open edges at %s', async (op, radius, resolution) => {
    const triangles = await stl(/** @type {any} */ (op), /** @type {number} */ (radius), /** @type {any} */ (resolution))
    expect(triangles.length).toBeGreaterThan(20)
    expect(openEdges(triangles)).toBe(0)
  })
})

describe('a re-fold carries the project\'s user parts to the worker (TODO/core-037)', () => {
  afterEach(() => {
    resetUserParts()
  })

  it('exports a placed user part at another resolution from a registry that has never seen it', async () => {
    setLibraryParts([
      {
        op: 'user.peg',
        name: 'Peg',
        version: 1,
        result: 'r1',
        records: [{ id: 'r1', op: 'primitive.cylinder', params: { height: 10, diameter: 4 } }],
        params: [],
      },
    ])
    const document = createDocument({ publishesUserParts: true, resolution: 'normal' })
    document.appendAll(recordsForDrop('user.peg', { x: 0, y: 0 }, document), { origin: 'local' })
    const request = refoldRequestOf(document, 'fine', [])
    expect(request.userParts?.map((part) => part.op)).toEqual(['user.peg'])
    // What the export worker has: a fresh module instance, no layers registered at all.
    resetUserParts()
    const result = await runExportJob({ format: 'stl', bodies: [], refold: request })
    expect(result).not.toHaveProperty('error')
  })
})

describe('a re-fold carries the per-row Leave-broken flag to the worker (TODO/core-053)', () => {
  /**
   * A design whose second row names an op no registry knows — the user left it broken
   * (`TODO/ui-052`), so the app folds it as skipped and shows the first body.
   *
   * @param {{ suppressed?: boolean }} [extra]
   */
  function withLeftBrokenRow(extra = {}) {
    const document = createDocument({ resolution: 'normal' })
    document.loadEntries(
      [
        {
          record: { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [40, 40, 40] } },
          origin: 'local',
        },
        {
          record: { id: 'gone-1', op: 'user.vanished', name: 'Vanished', params: {} },
          origin: 'local',
          leftBroken: true,
          ...extra,
        },
      ],
      null,
      'normal',
      {}
    )
    return document
  }

  it('copies leftBroken onto the request and the worker folds the row as skipped', async () => {
    const request = refoldRequestOf(withLeftBrokenRow(), 'fine', [])
    expect(request.entries[1].leftBroken).toBe(true)
    expect(request.entries[0].leftBroken).toBeUndefined()
    const result = await runExportJob({ format: 'stl', bodies: [], refold: request })
    expect(result).not.toHaveProperty('error')
  })

  it('keeps leftBroken and suppressed independent when both are set', async () => {
    const request = refoldRequestOf(withLeftBrokenRow({ suppressed: true }), 'fine', [])
    expect(request.entries[1].leftBroken).toBe(true)
    expect(request.entries[1].suppressed).toBe(true)
    await expect(runExportJob({ format: 'stl', bodies: [], refold: request })).resolves.toBeDefined()
  })
})

describe('runExportJob — a gear assembly in the worker (TODO/FIND-core-088)', () => {
  it('writes a dropped gear pair as two closed shells from packed bodies, and prepares one glTF solid per part', async () => {
    const document = createDocument({ resolution: 'normal' })
    for (const record of recordsForDrop('gear.pair', { x: 12, y: -7 }, document)) document.append(record, local)
    const packed = packBodies(document.bodies())
    const stl = await runExportJob({ format: 'stl', bodies: packed })
    const triangles = stlTriangles(/** @type {Uint8Array} */ (stl.bytes))
    expect(openEdges(triangles)).toBe(0)
    const glb = await runExportJob({ format: 'glb', bodies: packed })
    const [{ name }] = document.bodies()
    expect(unpackSolids(glb.solids ?? []).map((entry) => entry.name)).toEqual([`${name} / drive`, `${name} / pinion`])
  })
})

/** @param {Uint8Array} bytes @returns {Map<string, Uint8Array>} */
function unzip(bytes) {
  return new Map(readZip(bytes).map((file) => [file.name, file.bytes]))
}

describe('runPartsJob — one STL per body, zipped (TODO/ui-166)', () => {
  /** @param {[string, string, number][]} parts `[id, name, diameter]`, each a cylinder. */
  function cylinders(parts) {
    const document = createDocument({ resolution: 'normal' })
    parts.forEach(([id, name, diameter], index) =>
      document.append(
        { id, op: 'primitive.cylinder', name, params: { diameter, height: 10, center: [index * 100, 0, 5] } },
        local
      )
    )
    return document
  }

  it('writes one named STL per body and a project zip', () => {
    const document = cylinders([['a', 'Bottom section', 40], ['b', 'Top section', 30]])
    const result = runPartsJob({ bodies: packBodies(document.bodies()), zipStem: 'Closet fan duct' })
    expect(result.filename).toBe('closet-fan-duct-stl.zip')
    expect(result.mimeType).toBe('application/zip')
    expect(result.files.map((file) => file.filename)).toEqual(['bottom-section.stl', 'top-section.stl'])
    const entries = unzip(result.bytes)
    expect([...entries.keys()]).toEqual(['bottom-section.stl', 'top-section.stl'])
    for (const [index, bytes] of [...entries.values()].entries()) {
      expect(stlTriangles(bytes).length).toBe(result.files[index].triangleCount)
    }
    expect(result.triangleCount).toBe(result.files[0].triangleCount + result.files[1].triangleCount)
  })

  it('numbers repeated names and slugs hostile ones', () => {
    const document = cylinders([['a', 'Leg', 10], ['b', 'Leg', 10], ['c', '../../x', 10]])
    const result = runPartsJob({ bodies: packBodies(document.bodies()), zipStem: '../../etc/passwd' })
    expect(result.files.map((file) => file.filename)).toEqual(['leg.stl', 'leg-2.stl', 'x.stl'])
    expect(result.filename).not.toContain('/')
    expect(result.filename.startsWith('.')).toBe(false)
  })

  it('caps an enormous name so the zip still unpacks', () => {
    const document = cylinders([['a', 'n'.repeat(5000), 10]])
    const result = runPartsJob({ bodies: packBodies(document.bodies()), zipStem: 'p'.repeat(5000) })
    expect(result.files[0].filename.length).toBeLessThanOrEqual(100)
    expect(result.filename.length).toBeLessThanOrEqual(100)
  })

  it('refuses the whole export, by name, when one body is empty', () => {
    const document = createDocument({ resolution: 'normal' })
    document.append({ id: 'a', op: 'primitive.cuboid', name: 'Block', params: { size: [10, 10, 10], center: [0, 0, 5] } }, local)
    document.append({ id: 'b', op: 'primitive.cuboid', name: 'Swallowed', params: { size: [4, 4, 4], center: [40, 0, 5] } }, local)
    document.append({ id: 'c', op: 'primitive.cuboid', name: 'Cutter', params: { size: [8, 8, 8], center: [40, 0, 5] } }, local)
    document.append({ id: 's', op: 'boolean.subtract', name: 'Swallowed', target: 'b', operands: ['c'] }, local)
    expect(() => runPartsJob({ bodies: packBodies(document.bodies()), zipStem: 'x' })).toThrow(
      expect.objectContaining({ code: 'empty-geometry', bodyName: 'Swallowed' })
    )
  })

  it('re-folds once at Print for many bodies: finer, 40 mm across, closed', () => {
    const document = cylinders([['a', 'Pipe', 40], ['b', 'Peg', 10]])
    const atDesign = runPartsJob({ bodies: packBodies(document.bodies()), zipStem: 'x' })
    const atPrint = runPartsJob({ bodies: [], refold: refoldRequestOf(document, 'print', ['a', 'b']), zipStem: 'x' })
    expect(atPrint.files[0].triangleCount).toBeGreaterThan(atDesign.files[0].triangleCount)
    const triangles = stlTriangles(/** @type {Uint8Array} */ (unzip(atPrint.bytes).get('pipe.stl')))
    const xs = triangles.flat().map((vertex) => vertex[0])
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(40, 3)
    expect(openEdges(triangles)).toBe(0)
  })

  it('re-folds only the ids asked for', () => {
    const document = cylinders([['a', 'Pipe', 40], ['b', 'Peg', 10]])
    const result = runPartsJob({ bodies: [], refold: refoldRequestOf(document, 'print', ['b']), zipStem: 'x' })
    expect(result.files.map((file) => file.filename)).toEqual(['peg.stl'])
  })
})

describe('runPrintPiecesJob — at another resolution (TODO/ui-166)', () => {
  it('re-folds the records and writes finer pieces', () => {
    const document = createDocument({ resolution: 'normal' })
    document.append({ id: 'a', op: 'primitive.cylinder', name: 'Pipe', params: { diameter: 40, height: 10, center: [0, 0, 5] } }, local)
    const atDesign = runPrintPiecesJob({ bodies: packBodies(document.bodies()) })
    const atPrint = runPrintPiecesJob({ bodies: [], refold: refoldRequestOf(document, 'print', ['a']) })
    expect(atPrint.files[0].triangleCount).toBeGreaterThan(atDesign.files[0].triangleCount)
  })
})

/**
 * `TODO/FIND-io-048`: the gist's STL files, built or measured in one job. A re-fold at the chosen
 * quality runs once for every file; each file is a group of body ids (`[]` = every body), so a
 * person's one-per-body files and an agent's staged ones go through the same pass.
 */
describe('runGistStlJob — the gist\'s ASCII STL files, built or measured (TODO/FIND-io-048)', () => {
  /** A box and a Ø50 cylinder, plus a body a subtract emptied. */
  function scene() {
    const document = design()
    document.append({ id: 'b', op: 'primitive.cuboid', name: 'Swallowed', params: { size: [4, 4, 4], center: [200, 0, 5] } }, local)
    document.append({ id: 'c', op: 'primitive.cuboid', name: 'Cutter', params: { size: [8, 8, 8], center: [200, 0, 5] } }, local)
    document.append({ id: 's', op: 'boolean.subtract', name: 'Swallowed', target: 'b', operands: ['c'] }, local)
    return document
  }
  const groups = [
    { name: 'cube-1.stl', ids: ['cube-1'] },
    { name: 'cylinder-1.stl', ids: ['cyl-1'] },
  ]

  it('builds one ASCII STL per group, each holding only its own bodies', () => {
    const document = design()
    const result = runGistStlJob({ bodies: packBodies(document.bodies()), groups })
    expect(result.files.map((file) => file.name)).toEqual(['cube-1.stl', 'cylinder-1.stl'])
    for (const file of result.files) {
      expect(file.ok).toBe(true)
      if (!file.ok) continue
      expect(file.text?.startsWith('solid ')).toBe(true)
      expect(file.bytes).toBe(file.text?.length)
      expect(file.triangles).toBe((file.text ?? '').split('facet normal').length - 1)
    }
    // A cube is 12 triangles; the cylinder file has none of the cube's corners.
    expect(result.files[0].ok && result.files[0].triangles).toBe(12)
    expect(result.files[1].ok && result.files[1].text).not.toContain('vertex 20 20 20')
  })

  it('an empty id list is every body; an id that is not on screen leaves the group out, named', () => {
    const document = design()
    const result = runGistStlJob({
      bodies: packBodies(document.bodies()),
      groups: [{ name: 'all.stl', ids: [] }, { name: 'gone.stl', ids: ['no-such-body'] }],
    })
    expect(result.files[0]).toMatchObject({ name: 'all.stl', ok: true })
    expect(result.files[1]).toMatchObject({ name: 'gone.stl', ok: false })
  })

  it('a body with no solid fails its own file, by name, and the others still build', () => {
    const document = scene()
    const result = runGistStlJob({
      bodies: packBodies(document.bodies()),
      groups: [...groups, { name: 'swallowed.stl', ids: ['s'] }],
    })
    expect(result.files.map((file) => file.ok)).toEqual([true, true, false])
    const failed = result.files[2]
    expect(!failed.ok && failed.reason).toMatch(/Swallowed/)
  })

  it('re-folds once at the chosen quality: Print is finer than the design, Draft coarser', () => {
    const document = design()
    const at = (/** @type {string} */ level) =>
      runGistStlJob({ bodies: [], refold: refoldRequestOf(document, level, []), groups }).files[1]
    const design_ = runGistStlJob({ bodies: packBodies(document.bodies()), groups }).files[1]
    const print = at('print')
    const draft = at('draft')
    if (!design_.ok || !print.ok || !draft.ok) throw new Error('expected every file to build')
    expect(print.triangles).toBeGreaterThan(design_.triangles)
    expect(draft.triangles).toBeLessThan(design_.triangles)
    expect(document.resolution()).toBe('normal')
  })

  it('measuring writes no text, and each estimate is within 5% of the file a build writes, at every level', () => {
    const document = design()
    for (const level of ['draft', 'normal', 'fine', 'print']) {
      const request = { bodies: [], refold: refoldRequestOf(document, level, []), groups }
      const built = runGistStlJob(request)
      const measured = runGistStlJob({ ...request, measure: true })
      for (const [index, file] of measured.files.entries()) {
        const real = built.files[index]
        if (!file.ok || !real.ok) throw new Error(`expected ${file.name} to build at ${level}`)
        expect('text' in file && file.text !== undefined).toBe(false)
        expect(file.triangles).toBe(real.triangles)
        expect(Math.abs(file.bytes - real.bytes) / real.bytes).toBeLessThan(0.05)
      }
    }
  })

  it('a big scene is estimated from a sample and still lands within 5%', () => {
    const document = createDocument({ resolution: 'print' })
    // A sphere at Print has thousands of facets: more than the sample, so the rest are counted.
    document.append({ id: 'ball', op: 'primitive.sphere', name: 'Ball', params: { diameter: 120 } }, local)
    const request = { bodies: packBodies(document.bodies()), groups: [{ name: 'ball.stl', ids: ['ball'] }] }
    const real = runGistStlJob(request).files[0]
    const measured = runGistStlJob({ ...request, measure: true }).files[0]
    if (!real.ok || !measured.ok) throw new Error('expected the ball to build')
    expect(real.triangles).toBeGreaterThan(2000)
    expect(Math.abs(measured.bytes - real.bytes) / real.bytes).toBeLessThan(0.05)
  })

  it('a re-fold that cannot fold fails every file, named, rather than throwing', () => {
    const request = refoldRequestOf(design(), 'fine', [])
    request.entries.push({ record: /** @type {any} */ ({ id: 'bad', op: 'no.such.op', params: {} }), origin: 'local' })
    const result = runGistStlJob({ bodies: [], refold: request, groups })
    expect(result.files.every((file) => !file.ok)).toBe(true)
  })
})

describe('an export at another resolution of a project with a step this build cannot build (TODO/core-204)', () => {
  function opened() {
    const parsed = parseProject(unbuildableProjectText())
    const document = createDocument()
    document.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    return document
  }

  it('exports what is on screen, without the step', async () => {
    const document = opened()
    const refold = refoldRequestOf(document, 'fine', ['loft-1', 'cube-1'])
    expect(refold.mayFail).toEqual(['loft-1-chamfer'])
    const result = await runExportJob({ format: 'stl', bodies: [], refold })
    expect(result.triangleCount).toBeGreaterThan(0)
  })

  it('still refuses when a step that is on screen fails at that resolution', async () => {
    const refold = { ...refoldRequestOf(opened(), 'fine', ['loft-1', 'cube-1']), mayFail: [] }
    await expect(runExportJob({ format: 'stl', bodies: [], refold })).rejects.toThrow(/Step 2 \(.*can't be built: Chamfer needs walls square/)
  })

  it('a project with nothing broken sends no list', () => {
    const document = createDocument()
    document.append({ id: 'c', op: 'primitive.cuboid', name: 'C', params: { size: [10, 10, 10], center: [0, 0, 5] } }, local)
    expect(refoldRequestOf(document, 'fine', ['c'])).not.toHaveProperty('mayFail')
  })
})
