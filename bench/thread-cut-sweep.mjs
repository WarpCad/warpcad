// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The 80-setting thread-cut sweep of `TODO/FIND-core-091`.
 *
 * `thread.hole` and `thread.rod`, sizes M4, M6, M10, M16 and M20, length 2 × d, profiles `iso`,
 * `acme`, `square` and `buttress`, both hands, each subtracted from a centred cuboid
 * `[2d + 4, 2d + 4, 2d − 2]`, then exported. Per setting it prints:
 *
 * - `open`: `openEdgesOf(makeWatertight(cut))`, the finding's own reading;
 * - `stl`: open edges in the written binary STL (exactly two faces per side, opposite ways) with
 *   corners compared bit for bit / welded at 1 µm / welded at 10 µm;
 * - `flat`: triangles in the STL with no area;
 * - `cura`: the lines CuraEngine's load check would log as *Overlapping faces*
 *   (`__fixtures__/curaMesh.js`; a pair counts from both sides, and the real CuraEngine folds
 *   repeated lines into one, so it logs fewer). The weld columns do not predict it: Cura joins at
 *   30 µm, unevenly by hash cell (`TODO/FIND-core-096`);
 * - `box`: whether the repaired solid's bounding box is the kernel cut's, bit for bit;
 * - `volume`: the repaired solid's volume against the block's less the cutter's inside it, read
 *   from the cutter's own volume (its section is the same all the way along), not from the
 *   boolean's intersection, which repeats the cut's own mistakes on the caps;
 * - the repair's time.
 *
 * About 100 seconds on an Apple M4 Pro under Node 24, most of it the 80 booleans. `watertightThreadCut.spec.js`
 * runs the settings that were open, and the cuts the app's parts met, in the unit suite.
 *
 * Usage: `node bench/thread-cut-sweep.mjs` — exits non-zero if any setting reads an open edge.
 *
 * @module bench/thread-cut-sweep
 */

import modeling from '@jscad/modeling'

import { exportBodies } from '../src/core/export.js'
import { curaMeshCheck } from '../src/core/kernel/__fixtures__/curaMesh.js'
import { evaluateOp } from '../src/core/kernel/index.js'
import * as booleans from '../src/core/kernel/retessellate.js'
import { makeWatertight, openEdgesOf } from '../src/core/kernel/watertight.js'

const { measurements, primitives } = modeling

/** @type {[string, number][]} */
const SIZES = [
  ['m4', 4],
  ['m6', 6],
  ['m10', 10],
  ['m16', 16],
  ['m20', 20],
]

/**
 * @param {Uint8Array} bytes A binary STL.
 * @returns {number[][][]}
 */
function trianglesOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(80, true)
  const triangles = []
  for (let index = 0; index < count; index += 1) {
    const base = 84 + 50 * index
    const triangle = []
    for (let vertex = 0; vertex < 3; vertex += 1) {
      triangle.push([0, 1, 2].map((axis) => view.getFloat32(base + 12 + vertex * 12 + axis * 4, true)))
    }
    triangles.push(triangle)
  }
  return triangles
}

/**
 * @param {number[][][]} triangles
 * @param {number} weldMm 0 for corners bit for bit.
 * @returns {number} Undirected edges not used by exactly two triangles, once each way.
 */
function openAt(triangles, weldMm) {
  /** @param {number[]} vertex */
  const key = (vertex) => (weldMm === 0 ? vertex.join(',') : vertex.map((value) => Math.round(value / weldMm)).join(','))
  /** @type {Map<string, number[]>} */
  const edges = new Map()
  for (const triangle of triangles) {
    const ids = triangle.map(key)
    for (let index = 0; index < 3; index += 1) {
      const from = ids[index]
      const to = ids[(index + 1) % 3]
      if (from === to) continue
      const edge = from < to ? `${from}|${to}` : `${to}|${from}`
      const entry = edges.get(edge) ?? [0, 0]
      entry[0] += 1
      entry[1] += from < to ? 1 : -1
      edges.set(edge, entry)
    }
  }
  let open = 0
  for (const [uses, net] of edges.values()) if (uses !== 2 || net !== 0) open += 1
  return open
}

/** @param {number[][][]} triangles @returns {number} */
function flatTriangles(triangles) {
  let count = 0
  for (const [a, b, c] of triangles) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    if (!(Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 > 1e-12)) count += 1
  }
  return count
}

let failures = 0
let repairMs = 0
let folding = 0
for (const op of ['thread.hole', 'thread.rod']) {
  for (const [size, d] of SIZES) {
    for (const profile of ['iso', 'acme', 'square', 'buttress']) {
      for (const hand of ['right', 'left']) {
        const value = /** @type {any} */ (evaluateOp(op, { size, lengthMm: 2 * d, profile, hand }))
        const cutter = value.parts[op === 'thread.hole' ? 'hole' : 'rod']
        const height = 2 * d - 2
        const cut = booleans.subtract(primitives.cuboid({ size: [2 * d + 4, 2 * d + 4, height] }), cutter)
        const started = performance.now()
        const repaired = makeWatertight(cut)
        const elapsed = performance.now() - started
        repairMs += elapsed
        const open = openEdgesOf(repaired).openEdges
        const bytes = exportBodies([{ id: 'cut', name: 'Cut', geometry: cut }], 'stl').bytes
        const triangles = trianglesOf(bytes)
        const cura = curaMeshCheck(bytes).overlapping
        if (cura > 0) folding += 1
        const box = JSON.stringify(measurements.measureBoundingBox(repaired)) === JSON.stringify(measurements.measureBoundingBox(cut))
        const expected = (2 * d + 4) ** 2 * height - (measurements.measureVolume(cutter) * height) / (2 * d)
        const volume = measurements.measureVolume(repaired) / expected - 1
        if (open > 0) failures += 1
        console.log(
          `${`${op} ${size} ${profile} ${hand}`.padEnd(30)} open ${String(open).padStart(2)}` +
            `  stl ${[0, 1e-3, 1e-2].map((weld) => openAt(triangles, weld)).join('/').padEnd(11)}` +
            `  flat ${flatTriangles(triangles)}  cura ${String(cura).padStart(3)}  box ${box ? 'same' : 'MOVED'}` +
            `  volume ${volume >= 0 ? '+' : ''}${volume.toExponential(1)}  ${elapsed.toFixed(0)} ms`
        )
      }
    }
  }
}
console.log(
  `\n${failures === 0 ? 'CLOSED' : `${failures} OPEN`} — 80 settings, ${folding} folding in Cura's check, repair ${(repairMs / 1000).toFixed(1)} s in all.`
)
process.exitCode = failures === 0 ? 0 : 1
