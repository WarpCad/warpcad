// SPDX-License-Identifier: AGPL-3.0-or-later
// A thread subtracted from a block exports closed (TODO/FIND-core-091). The kernel's BSP boolean
// splits the block's caps by the cutter's thousands of thin triangles and leaves, now and then, a
// cap fragment floating, missing, overlapping the hole, or split at one end into corners a weld
// or two apart; `closeLeftoverLoops` (watertight.js) closes what every other pass leaves. Here:
// one setting of the finding's sweep for each shape of defect, the three cuts the app's own parts
// met, and the rule that a surface already closed, or open for another reason, comes back as it
// was. The whole 80-setting sweep, with the other open settings, is `bench/thread-cut-sweep.mjs`
// (all of them here cost the unit suite 29 s, and other heavy specs timed out beside it).
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { curaMeshCheck } from './__fixtures__/curaMesh.js'
import { createDocument } from '../document.js'
import { exportBodies } from '../export.js'
import { libraryRow } from '../library.js'
import { exportSolidsOf } from './group.js'
import { evaluateOp } from './index.js'
import * as booleans from './retessellate.js'
import { CornerIdentity, closeLeftoverLoops, makeWatertight, openEdgesOf } from './watertight.js'

// Booleans on twisted meshes: slow-but-correct under full-suite load (TODO/testing-004).
vi.setConfig({ testTimeout: 60_000 })

const { geometries, measurements, primitives } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').maths.vec3.Vec3} Vec3 */

/**
 * Binary STL to triangles, by its fixed layout.
 *
 * @param {Uint8Array} bytes
 * @returns {number[][][]}
 */
function parseBinaryStl(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(80, true)
  expect(bytes.byteLength).toBe(84 + 50 * count)
  /** @type {number[][][]} */
  const triangles = []
  for (let index = 0; index < count; index += 1) {
    const base = 84 + 50 * index
    /** @type {number[][]} */
    const triangle = []
    for (let vertex = 0; vertex < 3; vertex += 1) {
      triangle.push([0, 1, 2].map((axis) => view.getFloat32(base + 12 + vertex * 12 + axis * 4, true)))
    }
    triangles.push(triangle)
  }
  return triangles
}

/**
 * Undirected edges not used by exactly two triangles, once each way, with corners compared bit for
 * bit (`weldMm` 0) or rounded to a `weldMm` grid.
 *
 * @param {number[][][]} triangles
 * @param {number} weldMm
 * @returns {number}
 */
function openEdgesAt(triangles, weldMm) {
  /** @param {number[]} vertex */
  const key = (vertex) => (weldMm === 0 ? vertex.join(',') : vertex.map((value) => Math.round(value / weldMm)).join(','))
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

/** @param {number[][][]} triangles @returns {number} Triangles with no area. */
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
 * The volume a block keeps when a straight cutter runs through it along Z: the cutter's section
 * is the same all the way along (no lead-in chamfer by default), so the part of it inside the block
 * is its volume in proportion to the length inside. This does not use the boolean: the kernel's
 * `intersect` makes the same cap mistakes as its `subtract`, mirrored, and so agrees with the open
 * result rather than with the closed one (measured: the M6 hole's floating lid is missing from the
 * intersection, 4.7e-5 of the volume). On the 60 sweep settings that were closed before, this
 * reference agrees with the export to 7.9e-7.
 *
 * @param {[number, number, number]} blockSize
 * @param {number} blockZ The block's centre on Z.
 * @param {Geom3} cutter
 * @param {number} cutterZ The cutter's centre on Z.
 * @param {number} lengthMm The cutter's length.
 * @returns {number}
 */
function keptVolume(blockSize, blockZ, cutter, cutterZ, lengthMm) {
  const inside =
    Math.min(blockZ + blockSize[2] / 2, cutterZ + lengthMm / 2) - Math.max(blockZ - blockSize[2] / 2, cutterZ - lengthMm / 2)
  return blockSize[0] * blockSize[1] * blockSize[2] - (measurements.measureVolume(cutter) * inside) / lengthMm
}

/**
 * The cut through the export path, checked as a slicer reads the file: closed at the file's own
 * corners, no triangle without area, the box the kernel's, and the volume {@link keptVolume}.
 *
 * Welded coarser, at 1 µm or 10 µm, 35 of the 80 sweep settings fold a few sides (2-24, and the
 * M4 square rod hundreds), most of them settings this repair never touched: that is the class
 * `FIND-core-090` met on gears, not this finding, so it is not asserted here.
 *
 * @param {Geom3} cut
 * @param {number} expectedVolume
 * @param {{ boxWithinMm?: number, flatTriangles?: number }} [options] See the M4 buttress and M6 ISO rods below.
 */
function expectClosedCut(cut, expectedVolume, options = {}) {
  const repaired = makeWatertight(cut)
  expect(openEdgesOf(repaired).openEdges, 'open edges after the repair').toBe(0)
  const triangles = parseBinaryStl(exportBodies([{ id: 'cut', name: 'Cut', geometry: cut }], 'stl').bytes)
  expect(openEdgesAt(triangles, 0), 'open edges in the STL, corners bit for bit').toBe(0)
  expect(degenerateTriangles(triangles), 'triangles with no area').toBeLessThanOrEqual(options.flatTriangles ?? 0)
  const [min, max] = measurements.measureBoundingBox(repaired)
  const [kernelMin, kernelMax] = measurements.measureBoundingBox(cut)
  if (options.boxWithinMm === undefined) {
    expect([min, max]).toEqual([kernelMin, kernelMax])
  } else {
    for (let axis = 0; axis < 3; axis += 1) {
      expect(Math.abs(min[axis] - kernelMin[axis])).toBeLessThanOrEqual(options.boxWithinMm)
      expect(Math.abs(max[axis] - kernelMax[axis])).toBeLessThanOrEqual(options.boxWithinMm)
    }
  }
  expect(Math.abs(measurements.measureVolume(repaired) / expectedVolume - 1), 'volume against the cutter-free reference').toBeLessThan(1e-5)
}

/** @type {Record<string, number>} */
const DIAMETER = { m4: 4, m6: 6, m10: 10, m16: 16, m20: 20 }

describe('a thread cut from a block exports closed (FIND-core-091)', () => {
  // The finding's sweep: a cutter 2d long, subtracted from a centred [2d + 4, 2d + 4, 2d − 2]
  // block. Each of these exported open before (open edges after the repair, measured 2026-11-28):
  // the names say which shapes it takes to close it, measured 2026-11-29. One or two per shape.
  for (const [op, size, profile, hand, before, note] of /** @type {const} */ ([
    ['thread.hole', 'm6', 'iso', 'right', 9, 'two floating cap fragments'],
    ['thread.hole', 'm20', 'acme', 'left', 3, 'a thin loop: a corner 0.8 ε from a side’s end'],
    ['thread.rod', 'm4', 'square', 'left', 94, 'sides split at one end into corners 1-4 ε apart'],
    ['thread.rod', 'm4', 'buttress', 'left', 3, 'a sliver triangle over a 13-gon’s corner'],
    ['thread.rod', 'm6', 'iso', 'left', 7, 'a thin loop and a sliver gap 1.2 ε wide'],
    ['thread.rod', 'm6', 'buttress', 'left', 10, 'two missing cap fragments'],
    ['thread.rod', 'm10', 'iso', 'left', 11, 'two floating cap fragments and a thin loop'],
    ['thread.rod', 'm16', 'buttress', 'right', 5, 'a missing cap fragment, 0.18 mm²'],
  ])) {
    it(`${op} ${size} ${profile} ${hand} (${before} open before: ${note})`, () => {
      const d = DIAMETER[size]
      const value = /** @type {any} */ (evaluateOp(op, { size, lengthMm: 2 * d, profile, hand }))
      const cutter = /** @type {Geom3} */ (value.parts[op === 'thread.hole' ? 'hole' : 'rod'])
      /** @type {[number, number, number]} */
      const blockSize = [2 * d + 4, 2 * d + 4, 2 * d - 2]
      const cut = booleans.subtract(primitives.cuboid({ size: blockSize }), cutter)
      const rod = op === 'thread.rod' && size === 'm4' ? profile : ''
      expectClosedCut(cut, keptVolume(blockSize, 0, cutter, 0, 2 * d), {
        // The kernel's cut has one corner 4.9 µm above the cap, and only one polygon uses it: a
        // triangle standing on the cap whose other top corner is 1 nm away across and inside the
        // weld, so it walks out to that corner and straight back. The loop split
        // (watertight.js's splitAtRepeatedCorners, since io-031) drops it as a zero-width spike,
        // and the box comes out that much lower: inside the serializer's 1e-4 mm cell, so the
        // written file's is the same. Keeping the bound would mean keeping the fold
        // (FIND-core-096, measured 2026-12-02).
        boxWithinMm: rod === 'buttress' && hand === 'left' ? 1e-5 : undefined,
        // The cap has a corner at (0.4774, 2.6767), 11 nm inside the side past it. JSCAD's merge
        // dropped it; the kernel's keeps it (TODO/core-190), so the cap is cut in two there to stay
        // convex, and the serializer's snap lays two triangles of that cut on a line. The file is
        // closed and the cut's volume nearer the true one. The other 79 settings write none.
        flatTriangles: op === 'thread.rod' && size === 'm6' && profile === 'iso' ? 2 : undefined,
      })
    })
  }

  // The app's own parts, as `docs/threads.md`'s worked example places them: a cube at Position
  // (0, 0, z) and a Library thread hole moved to its own Z, subtracted through the document.
  for (const [label, size, clearanceMm, lengthMm, blockSize, blockZ, cutterZ, before] of /** @type {const} */ ([
    ['M8 at 0.15 mm clearance, 14 long, through 20 × 20 × 10 (a cap overlapping the hole)', 'm8', 0.15, 14, [20, 20, 10], 5, 5, 3],
    ['M10 at 0.2 mm, 14 long, moved to Z 7', 'm10', 0.2, 14, [20, 20, 10], 5, 7, 3],
    ['M12 at 0.2 mm, 16 long, through 24 × 24 × 12 at Z 6', 'm12', 0.2, 16, [24, 24, 12], 6, 6, 5],
  ])) {
    it(`the app's ${label} (${before} open before)`, () => {
      const params = { ...libraryRow('thread.hole').defaults, size, clearanceMm, lengthMm }
      const document = createDocument()
      const LOCAL = { origin: 'local' }
      document.append({ id: 'block-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [...blockSize], center: [0, 0, blockZ] } }, LOCAL)
      document.append({ id: 'tool-1', op: 'thread.hole', name: 'Thread hole 1', params }, LOCAL)
      document.append({ id: 'tool-2', op: 'transform.translate', name: 'Move 1', target: 'tool-1', params: { vector: [0, 0, cutterZ] } }, LOCAL)
      document.append(
        { id: 'cut-1', op: 'boolean.subtract', name: 'Subtract 1', target: 'block-1', operands: ['tool-2'], consumes: ['block-1', 'tool-2'] },
        LOCAL
      )
      const body = document.bodies().find((entry) => entry.id === 'cut-1')
      const solids = exportSolidsOf(/** @type {any} */ (body?.geometry))
      expect(solids).toHaveLength(1)
      const cutter = /** @type {Geom3} */ (/** @type {any} */ (evaluateOp('thread.hole', params)).parts.hole)
      expectClosedCut(solids[0].solid, keptVolume([...blockSize], blockZ, cutter, cutterZ, lengthMm))
    })
  }
})

describe('a thread cut loads in a slicer without folding (FIND-core-096)', () => {
  // CuraEngine 5.13.0 joins corners within 30 µm as it loads a file, and logs "Overlapping faces"
  // where two triangles then lie flat on each other across one side. Of the 83 cuts of
  // `FIND-core-091` (80 sweep settings, three app cuts), 16 logged it (measured 2026-12-02 with
  // the real CuraEngine and with `curaMeshCheck`, which agree on which files log it). Two causes:
  //
  // - **The cutter's own rows** (13 settings and the app's M8). A thread was built with 48 rings a
  //   turn (`thread.js`), so its rows were pitch / 48 apart along Z: 14.6 µm for M4, 20.8 for M6,
  //   26 for M8, 31.3 for M10. Below 30 µm, Cura's uneven join folds a few of them where a flank
  //   crosses a flat facet. Every folded pair was made of the cutter's own corners, and the cutter
  //   exported alone logged it too. Since FIND-core-100 the default count keeps rows at least
  //   31 µm apart where the crest stays within 25 µm of round (`defaultSegmentsPerTurn`), and none
  //   of the 16 cuts folds, the real CuraEngine included.
  // - **Strips the boolean leaves on a cap** (the M4 square left rod, the M6 buttress left hole).
  //   The flat-face cleanup (`flatFaces.js`) rebuilds a cap that has slivers in it. On the M4 square
  //   rod it ran while the cap was still open, gave up, and nothing cleaned the cap after
  //   `closeLeftoverLoops` closed it (238 lines); it now runs again after that pass.

  /**
   * Cura's folds in a written STL, with the two triangles' corners.
   *
   * @param {Uint8Array} bytes
   * @returns {{ side: number[][], corners: number[][] }[]} `side` in micrometres, as Cura melds it.
   */
  function foldsOf(bytes) {
    const triangles = parseBinaryStl(bytes)
    return curaMeshCheck(bytes).folds.map(({ side, triangles: pair }) => ({ side, corners: pair.flatMap((index) => triangles[index]) }))
  }

  /**
   * Whether every point lies within 2e-4 mm (the serializer's snap here, with float32) of a corner
   * of `solid`.
   *
   * @param {Geom3} solid
   * @returns {(point: number[]) => boolean}
   */
  function cornerOf(solid) {
    const CELL = 2e-4
    /** @type {Map<string, number[][]>} */
    const cells = new Map()
    for (const polygon of geometries.geom3.toPolygons(solid)) {
      for (const vertex of polygon.vertices) {
        const key = vertex.map((value) => Math.round(value / CELL)).join(',')
        const list = cells.get(key) ?? []
        list.push(vertex)
        cells.set(key, list)
      }
    }
    return (point) => {
      const [i, j, k] = point.map((value) => Math.round(value / CELL))
      for (let di = -1; di <= 1; di += 1) {
        for (let dj = -1; dj <= 1; dj += 1) {
          for (let dk = -1; dk <= 1; dk += 1) {
            for (const vertex of cells.get(`${i + di},${j + dj},${k + dk}`) ?? []) {
              if (Math.hypot(vertex[0] - point[0], vertex[1] - point[1], vertex[2] - point[2]) < CELL) return true
            }
          }
        }
      }
      return false
    }
  }

  /** @param {string} op @param {string} size @param {string} profile @param {string} hand */
  function sweepCut(op, size, profile, hand) {
    const d = DIAMETER[size]
    const value = /** @type {any} */ (evaluateOp(op, { size, lengthMm: 2 * d, profile, hand }))
    const cutter = /** @type {Geom3} */ (value.parts[op === 'thread.hole' ? 'hole' : 'rod'])
    const cut = booleans.subtract(primitives.cuboid({ size: [2 * d + 4, 2 * d + 4, 2 * d - 2] }), cutter)
    return { cutter, cut, bytes: exportBodies([{ id: 'cut', name: 'Cut', geometry: cut }], 'stl').bytes }
  }

  // The cap strips move with the cutter's mesh: which ones the boolean leaves depends on where the
  // cutter's corners fall on the cap. At 48 a turn the M4 square left rod had one (12 lines, two
  // 6 mm × 50 nm polygons `closeLeftoverLoops` filled) and the M6 buttress left hole another (13
  // lines, two cap polygons walking one 0.5 µm side the same way). At core-100's counts the
  // boolean leaves neither, and leaves a new one on the M6 ISO left rod below.
  for (const [op, size, profile, hand] of /** @type {const} */ ([
    ['thread.rod', 'm4', 'square', 'left'],
    ['thread.hole', 'm6', 'buttress', 'left'],
  ])) {
    it(`${op} ${size} ${profile} ${hand} does not fold: the cap strip it had at 48 a turn is gone`, () => {
      expect(foldsOf(sweepCut(op, size, profile, hand).bytes)).toEqual([])
    })
  }

  it('the M6 ISO left rod folds only along one 23 µm side of its bottom cap (none at 48 a turn)', () => {
    const { cutter, bytes } = sweepCut('thread.rod', 'm6', 'iso', 'left')
    const folds = foldsOf(bytes)
    // Measured 2026-12-03: 8 lines, the real CuraEngine 5.13.0 too, all on one side from
    // (0.509, 2.677) to (0.532, 2.677) on the block's bottom face. No folded pair is the
    // cutter's alone, and the cutter exported alone folds nowhere: a strip the boolean leaves,
    // which the cleanup does not reach (FIND-core-100 leaves it). 10 lines since core-190, on the same
    // side: the strip has one more corner.
    expect(folds.length).toBeLessThanOrEqual(10)
    const onCutter = cornerOf(cutter)
    for (const { side, corners } of folds) {
      expect(corners.every(onCutter)).toBe(false)
      for (const [x, y, z] of side) {
        expect(z).toBe(-5000)
        expect(y).toBe(2677)
        expect(x).toBeGreaterThanOrEqual(509)
        expect(x).toBeLessThanOrEqual(532)
      }
    }
    expect(curaMeshCheck(exportBodies([{ id: 'cutter', name: 'Cutter', geometry: cutter }], 'stl').bytes).overlapping).toBe(0)
  })

  // FIND-core-100: the default ring count now keeps a thread's rows at least 31 µm apart
  // (`MIN_ROW_GAP_MM` in `../thread/profile.js`) where a crest stays within 25 µm of round, which
  // covers M4 to M8 coarse. These two cuts folded only on the cutter's rows at 48 a turn (6 and 8
  // lines, measured 2026-12-02).
  for (const [op, size, profile, hand] of /** @type {const} */ ([
    ['thread.hole', 'm6', 'acme', 'left'],
    ['thread.hole', 'm4', 'iso', 'left'],
  ])) {
    it(`${op} ${size} ${profile} ${hand} does not fold: its cutter’s rows are 31 µm apart`, () => {
      const { bytes } = sweepCut(op, size, profile, hand)
      expect(foldsOf(bytes)).toEqual([])
    })
  }

  // At 48 a turn, 12 of the 16 M4 cutters, 4 of the M6 and 3 of the M8 folded alone (measured
  // 2026-12-03 with `curaMeshCheck`).
  it.each(['m4', 'm6', 'm8'])('no %s cutter folds alone at the default, any profile, hand or side', (size) => {
    const d = Number(size.slice(1))
    /** @type {string[]} */
    const folding = []
    for (const op of ['thread.hole', 'thread.rod']) {
      for (const profile of ['iso', 'acme', 'square', 'buttress']) {
        for (const hand of ['right', 'left']) {
          const value = /** @type {any} */ (evaluateOp(op, { size, lengthMm: 2 * d, profile, hand }))
          const cutter = /** @type {Geom3} */ (value.parts[op === 'thread.hole' ? 'hole' : 'rod'])
          const { overlapping } = curaMeshCheck(exportBodies([{ id: 'cutter', name: 'Cutter', geometry: cutter }], 'stl').bytes)
          if (overlapping > 0) folding.push(`${op} ${profile} ${hand}: ${overlapping}`)
        }
      }
    }
    expect(folding).toEqual([])
  })

  it('an M10 cutter, rows 31 µm apart, does not fold alone', () => {
    const cutter = /** @type {Geom3} */ (/** @type {any} */ (evaluateOp('thread.hole', { size: 'm10', lengthMm: 20, profile: 'acme', hand: 'left' })).parts.hole)
    expect(curaMeshCheck(exportBodies([{ id: 'cutter', name: 'Cutter', geometry: cutter }], 'stl').bytes).overlapping).toBe(0)
  })

  it('the app’s M8 at 0.15 mm clearance does not fold (4 lines on its cutter’s rows at 48 a turn)', () => {
    const params = { ...libraryRow('thread.hole').defaults, size: 'm8', clearanceMm: 0.15, lengthMm: 14 }
    const document = createDocument()
    const LOCAL = { origin: 'local' }
    document.append({ id: 'block-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 10], center: [0, 0, 5] } }, LOCAL)
    document.append({ id: 'tool-1', op: 'thread.hole', name: 'Thread hole 1', params }, LOCAL)
    document.append({ id: 'tool-2', op: 'transform.translate', name: 'Move 1', target: 'tool-1', params: { vector: [0, 0, 5] } }, LOCAL)
    document.append(
      { id: 'cut-1', op: 'boolean.subtract', name: 'Subtract 1', target: 'block-1', operands: ['tool-2'], consumes: ['block-1', 'tool-2'] },
      LOCAL
    )
    const body = document.bodies().find((entry) => entry.id === 'cut-1')
    const solid = exportSolidsOf(/** @type {any} */ (body?.geometry))[0].solid
    expect(foldsOf(exportBodies([{ id: 'cut', name: 'Cut', geometry: solid }], 'stl').bytes)).toEqual([])
  })
})

describe('closeLeftoverLoops — only a surface left open by a flat face changes', () => {
  /**
   * The repair's own inputs for a polygon list: per-polygon corner ids at the serializer's weld.
   *
   * @param {Vec3[][]} faces
   */
  function prepared(faces) {
    const solid = geometries.geom3.create(faces.map((vertices) => geometries.poly3.create(vertices)))
    const epsilon = measurements.measureEpsilon(solid)
    const identity = new CornerIdentity(epsilon)
    const polygons = faces.map((vertices) => ({ vertices: vertices.slice() }))
    const ids = polygons.map(({ vertices }) => vertices.map((vertex) => identity.idOf(vertex)))
    return { polygons, ids, cornerCount: identity.size, tolerance: epsilon }
  }

  /** A 10 mm cube's six faces, wound outward, the top split in two along a diagonal. @returns {Vec3[][]} */
  const cube = () => [
    [[0, 0, 0], [0, 10, 0], [10, 10, 0], [10, 0, 0]],
    [[0, 0, 10], [10, 0, 10], [10, 10, 10]],
    [[0, 0, 10], [10, 10, 10], [0, 10, 10]],
    [[0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]],
    [[10, 0, 0], [10, 10, 0], [10, 10, 10], [10, 0, 10]],
    [[10, 10, 0], [0, 10, 0], [0, 10, 10], [10, 10, 10]],
    [[0, 10, 0], [0, 0, 0], [0, 0, 10], [0, 10, 10]],
  ]

  it('a closed surface is not touched', () => {
    const input = prepared(cube())
    const before = input.polygons.slice()
    expect(closeLeftoverLoops(input.polygons, input.ids, input.cornerCount, input.tolerance)).toBe(0)
    expect(input.polygons).toEqual(before)
  })

  it('an open sheet (an imported plate, say) comes back as it was', () => {
    const input = prepared([
      [[0, 0, 0], [10, 0, 0], [10, 10, 0]],
      [[0, 0, 0], [10, 10, 0], [0, 10, 0]],
    ])
    const before = input.polygons.slice()
    expect(closeLeftoverLoops(input.polygons, input.ids, input.cornerCount, input.tolerance)).toBe(0)
    expect(input.polygons).toEqual(before)
  })

  it('a cube missing its top keeps its hole: no face in that plane says which way it faces', () => {
    const input = prepared(cube().filter((face) => !face.every((vertex) => vertex[2] === 10)))
    const before = input.polygons.slice()
    expect(closeLeftoverLoops(input.polygons, input.ids, input.cornerCount, input.tolerance)).toBe(0)
    expect(input.polygons).toEqual(before)
  })

  it('a fragment lying on the top face, sharing no side, is removed and the box kept', () => {
    const input = prepared([...cube(), [[2, 2, 10], [4, 2, 10], [3, 4, 10]]])
    expect(closeLeftoverLoops(input.polygons, input.ids, input.cornerCount, input.tolerance)).toBe(1)
    expect(input.polygons).toHaveLength(7)
    const repaired = geometries.geom3.create(input.polygons.map(({ vertices }) => geometries.poly3.create(vertices)))
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(measurements.measureBoundingBox(repaired)).toEqual([[0, 0, 0], [10, 10, 10]])
    expect(measurements.measureVolume(repaired)).toBeCloseTo(1000, 9)
  })

  // The searches for a loop's own corners compare every one with every other, which on an open
  // imported mesh with a boundary of 20,000 sides took 29 s. A boolean leaves at most about 90
  // open sides (the M4 square rod), so a surface with more than 512 is left alone.
  it('a surface with more open sides than any boolean leaves comes back as it was', () => {
    /** @param {number} count Fragments lying on the top face, three open sides each. */
    const strewn = (count) =>
      prepared([
        ...cube(),
        ...Array.from({ length: count }, (_, at) => {
          const x = 0.5 + (at % 20) * 0.45
          const y = 0.5 + Math.floor(at / 20) * 0.45
          return /** @type {Vec3[]} */ ([[x, y, 10], [x + 0.2, y, 10], [x + 0.1, y + 0.2, 10]])
        }),
      ])
    const few = strewn(170)
    expect(closeLeftoverLoops(few.polygons, few.ids, few.cornerCount, few.tolerance)).toBe(170)
    const many = strewn(171)
    const before = many.polygons.slice()
    expect(closeLeftoverLoops(many.polygons, many.ids, many.cornerCount, many.tolerance)).toBe(0)
    expect(many.polygons).toEqual(before)
  })

  it('a missing piece of the top face, its rim walked by the top alone, is filled from its corners', () => {
    // The top as four triangles round its centre, one of them gone.
    const faces = cube().filter((face) => !face.every((vertex) => vertex[2] === 10))
    /** @type {Vec3[]} */
    const top = [[0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]]
    for (let at = 0; at < 3; at += 1) faces.push([[5, 5, 10], top[at], top[at + 1]])
    // Of the fourth, two pieces stay; the third, (5, 5)–(0, 0)–(1, 7), is the hole.
    const input = prepared([...faces, [[5, 5, 10], [0, 10, 10], [1, 7, 10]], [[1, 7, 10], [0, 10, 10], [0, 0, 10]]])
    expect(closeLeftoverLoops(input.polygons, input.ids, input.cornerCount, input.tolerance)).toBeGreaterThan(0)
    const repaired = geometries.geom3.create(input.polygons.map(({ vertices }) => geometries.poly3.create(vertices)))
    expect(openEdgesOf(repaired).openEdges).toBe(0)
    expect(measurements.measureVolume(repaired)).toBeCloseTo(1000, 9)
  })
})
