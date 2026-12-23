// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The input meshes for the tetrahedral-meshing spike (`TODO/FIND-core-148`), and the figures that
 * predict a mesher's trouble with each. **It runs no mesher.** The owner chose the narrow spike
 * (2026-12-23): no third-party code is built, downloaded or run, so this script only writes the
 * files a later, owner-approved task would feed to TetGen, fTetWild or Gmsh, and prints the command
 * line that task would run. Times, sizes and failure rates are that task's to measure.
 *
 * ## What is written
 *
 * The triangles the export writes, exactly as `core-140`'s voxeliser takes them: `closedShellsOf`
 * (`exportSolidsOf`, then `makeWatertight`), then `triangleSoup` per shell. Per input, into the
 * output folder:
 *
 * - `<name>.stl`, the binary STL the app's own export writes (`exportBodies`), which all three
 *   meshers read;
 * - `<name>.off`, the analysis triangles with corners welded as the export welds them (TetGen and
 *   fTetWild read OFF, and a shared corner list is what a constrained mesher needs);
 * - `<name>.geo`, a three-line Gmsh script that merges the STL and asks for a volume. Written, not
 *   run, and not validated against Gmsh.
 *
 * ## What is printed, per input
 *
 * Solids and connected shells, triangles, corners (welded, and how many an exact weld would make), zero-area triangles the soup dropped, open edges before and after the
 * export's repair (`openEdgesOf`: before is how barely watertight the kernel's own surface is),
 * volume as the kernel holds it and as the export's repair leaves it (`massPropertiesOf`), smallest edge, smallest triangle angle, triangles under 1° and 5°,
 * the thinnest wall (`wallThickness`, the figure `check_printability` reads) and the near-flush gap:
 * the smallest distance under 1 mm between two parallel, overlapping, non-coplanar facets, labelled
 * `skin` (material between, the faces point apart), `slot` (empty between, the faces point at each
 * other) or `step` (both face the same way). That last figure is closed finding `core-111`'s.
 *
 * Usage: node bench/analysis-tet-mesh.mjs [outDir]
 *   outDir defaults to `<os tmpdir>/warpcad-tet-mesh-spike`; a folder inside this repository is
 *   refused, so no input mesh is ever committed.
 *
 * Plain Node, no browser, no dependency. Millimetres throughout.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import modeling from '@jscad/modeling'
import { tmpdir } from 'node:os'
import { join, relative, resolve, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

import { naca4 } from '../src/sketch/curves.js'
import { evaluate, evaluateOp } from '../src/core/kernel/index.js'
import { exportSolidsOf } from '../src/core/kernel/group.js'
import { triangleSoup } from '../src/core/kernel/meshQuery.js'
import { policyFor } from '../src/core/kernel/tessellation.js'
import { CornerIdentity, openEdgesOf } from '../src/core/kernel/watertight.js'
import { exportBodies } from '../src/core/export.js'
import { wallThickness } from '../src/core/kernel/measure.js'
import { closedShellsOf, massPropertiesOf } from '../src/core/analysis/massProperties.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
/** The resolution a new document starts at, as `core-140`'s spec uses. */
const policy = policyFor('normal')
/** Facets further apart than this are not "near-flush". */
const NEAR_FLUSH_LIMIT_MM = 1
/** Facets closer than this are coplanar, not near-flush. */
const COPLANAR_MM = 1e-7
/** Two unit normals within 1° are parallel: a near-flush face is often tilted a hair (a skin the export's repair turned into a wedge). */
const PARALLEL_COS = Math.cos(Math.PI / 180)

/** @typedef {import('../src/core/kernel/meshQuery.js').TriangleSoup} TriangleSoup */

/**
 * @param {string} id
 * @param {number} chordMm
 * @param {number} points
 */
function airfoil(id, chordMm, points) {
  const params = { code: '2412', chordMm, points, closedTrailingEdge: true }
  return {
    id,
    kind: 'polyline',
    role: 'solid',
    closed: true,
    pointsMm: naca4('2412', chordMm, { points, closedTrailingEdge: true }),
    source: { curve: 'naca4', params, atMm: [0, 0] },
  }
}

/**
 * Records evaluated as the app evaluates a document; the scene group.
 *
 * @param {object[]} records
 */
const doc = (records) => evaluate(records, { policy }).group

/** @param {number} offsetMm The `core-111` cubes' miss in Y. */
const nearFlushCut = (offsetMm) =>
  doc([
    { id: 'base', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [20, 20, 20] } },
    { id: 'tool', op: 'primitive.cuboid', params: { size: [40, 40, 40], center: [40, 20 + offsetMm, 20] } },
    { id: 'cut', op: 'boolean.subtract', params: {}, target: 'base', operands: ['tool'], name: 'Cut' },
  ])

/** @type {{ name: string, what: string, build: () => any }[]} */
const INPUTS = [
  {
    name: 'bracket',
    what: 'e2e/fixtures/bracket.warpcad: a 40 x 20 x 4 base and a 4 x 20 x 30 upright, two cuboids touching',
    build: () => {
      // Read the fixture as a document, exactly as `voxelize.spec.js` does.
      const text = readFileSync(join(ROOT, 'e2e', 'fixtures', 'bracket.warpcad'), 'utf8')
      return doc(text.split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l)))
    },
  },
  {
    name: 'wing-knife-edge',
    what: 'scenario 17 wing panel: NACA 2412, 120 mm root to 70 mm tip over 200 mm, closed (knife-edge) trailing edge',
    build: () =>
      evaluateOp(
        'primitive.sketch',
        {
          center: [0, 0, 0],
          slices: [
            { id: 's1', zMm: 0, profiles: [airfoil('root', 120, 80)] },
            { id: 's2', zMm: 200, offsetMm: [30, 0], rotateDeg: -2, profiles: [airfoil('tip', 70, 60)] },
          ],
          extrusion: { method: 'loft', resolution: 0 },
        },
        { policy },
      ),
  },
  {
    name: 'helical-gear',
    what: "core-140's gear: 24 teeth, module 2, 10 mm thick, 25 deg helix",
    build: () => evaluateOp('gear.spur', { teeth: 24, moduleMm: 2, thicknessMm: 10, helixAngleDeg: 25 }, { policy }),
  },
  {
    name: 'thin-wall-cup',
    what: 'a 30 x 30 x 20 open box with 0.8 mm walls and floor (a subtract)',
    build: () =>
      doc([
        { id: 'outer', op: 'primitive.cuboid', params: { size: [30, 30, 20], center: [0, 0, 10] } },
        { id: 'inner', op: 'primitive.cuboid', params: { size: [28.4, 28.4, 20], center: [0, 0, 10.8] } },
        { id: 'cup', op: 'boolean.subtract', params: {}, target: 'outer', operands: ['inner'], name: 'Cup' },
      ]),
  },
  {
    name: 'two-islands',
    what: 'one union of two 10 mm cubes 10 mm apart: one body, two shells',
    build: () =>
      doc([
        { id: 'a', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [0, 0, 5] } },
        { id: 'b', op: 'primitive.cuboid', params: { size: [10, 10, 10], center: [20, 0, 5] } },
        { id: 'both', op: 'boolean.union', params: {}, target: 'a', operands: ['b'], name: 'Both' },
      ]),
  },
  {
    name: 'boolean-sliver-scoop',
    what: 'a 40 x 40 x 20 block minus a 20 mm cylinder whose side reaches 0.02 mm into one face (near-tangent cut)',
    build: () =>
      doc([
        { id: 'block', op: 'primitive.cuboid', params: { size: [40, 40, 20], center: [20, 20, 10] } },
        { id: 'rod', op: 'primitive.cylinder', params: { diameter: 20, height: 30, center: [49.98, 20, 10] } },
        { id: 'scoop', op: 'boolean.subtract', params: {}, target: 'block', operands: ['rod'], name: 'Scoop' },
      ]),
  },
  {
    name: 'near-flush-0.001',
    what: "closed finding core-111's cubes, missed by 0.001 mm: under the 0.01 mm rule, so the cut goes through",
    build: () => nearFlushCut(0.001),
  },
  {
    name: 'near-flush-0.0101',
    what: "the same cubes missed by 0.0101 mm: just over the rule, so a 0.0101 mm skin is kept on purpose",
    build: () => nearFlushCut(0.0101),
  },
]

/**
 * Corners welded the way the export welds them: {@link CornerIdentity} on the shell's own
 * `measureEpsilon` snap grid, each corner written at the first coordinate seen. The repaired
 * shells share corners by that identity, not always bit for bit (a boolean leaves `39.98` and
 * `39.980000000000004`), so an exact-coordinate weld would hand a mesher a cracked surface.
 * `exact` counts the corners an exact weld would have made, to show how many differ only below
 * the weld radius.
 *
 * @param {TriangleSoup[]} soups
 * @param {number} epsilon
 * @returns {{ points: number[], triangles: number[], exact: number }}
 */
function weld(soups, epsilon) {
  const identity = new CornerIdentity(epsilon)
  /** @type {Set<string>} */
  const exactKeys = new Set()
  /** @type {number[]} */
  const points = []
  /** @type {number[]} */
  const triangles = []
  for (const soup of soups) {
    const p = soup.positions
    for (let k = 0; k < soup.count * 3; k += 1) {
      const vertex = /** @type {[number, number, number]} */ ([p[k * 3], p[k * 3 + 1], p[k * 3 + 2]])
      exactKeys.add(vertex.join(','))
      const id = identity.idOf(vertex)
      if (id * 3 === points.length) points.push(...vertex)
      triangles.push(id)
    }
  }
  return { points, triangles, exact: exactKeys.size }
}

/**
 * Smallest edge, smallest angle, and how many triangles are slivers.
 *
 * @param {TriangleSoup[]} soups
 */
function triangleQuality(soups) {
  let minEdgeMm = Infinity
  let minAngleDeg = Infinity
  let under1 = 0
  let under5 = 0
  for (const soup of soups) {
    const p = soup.positions
    for (let t = 0; t < soup.count; t += 1) {
      const o = t * 9
      const a = Math.hypot(p[o + 3] - p[o + 6], p[o + 4] - p[o + 7], p[o + 5] - p[o + 8])
      const b = Math.hypot(p[o] - p[o + 6], p[o + 1] - p[o + 7], p[o + 2] - p[o + 8])
      const c = Math.hypot(p[o] - p[o + 3], p[o + 1] - p[o + 4], p[o + 2] - p[o + 5])
      minEdgeMm = Math.min(minEdgeMm, a, b, c)
      // Each angle from the law of cosines, clamped against rounding; the smallest is opposite the shortest side.
      const angle = (/** @type {number} */ opp, /** @type {number} */ s1, /** @type {number} */ s2) =>
        (Math.acos(Math.max(-1, Math.min(1, (s1 * s1 + s2 * s2 - opp * opp) / (2 * s1 * s2)))) * 180) / Math.PI
      const smallest = Math.min(angle(a, b, c), angle(b, a, c), angle(c, a, b))
      minAngleDeg = Math.min(minAngleDeg, smallest)
      if (smallest < 1) under1 += 1
      if (smallest < 5) under5 += 1
    }
  }
  return { minEdgeMm, minAngleDeg, under1, under5 }
}

/**
 * Do two triangles, given as 2D corners, overlap with positive area? Separating axes over all six
 * edge normals; touching along an edge or a corner counts as apart.
 *
 * @param {number[]} a Six numbers.
 * @param {number[]} b Six numbers.
 */
function overlap2d(a, b) {
  for (const tri of [a, b]) {
    for (let e = 0; e < 3; e += 1) {
      const x0 = tri[e * 2]
      const y0 = tri[e * 2 + 1]
      const x1 = tri[((e + 1) % 3) * 2]
      const y1 = tri[((e + 1) % 3) * 2 + 1]
      const nx = y1 - y0
      const ny = x0 - x1
      let aMin = Infinity
      let aMax = -Infinity
      let bMin = Infinity
      let bMax = -Infinity
      for (let k = 0; k < 3; k += 1) {
        const pa = a[k * 2] * nx + a[k * 2 + 1] * ny
        const pb = b[k * 2] * nx + b[k * 2 + 1] * ny
        aMin = Math.min(aMin, pa)
        aMax = Math.max(aMax, pa)
        bMin = Math.min(bMin, pb)
        bMax = Math.max(bMax, pb)
      }
      const slack = 1e-9 * Math.hypot(nx, ny)
      if (aMax <= bMin + slack || bMax <= aMin + slack) return false
    }
  }
  return true
}

/**
 * The smallest distance under {@link NEAR_FLUSH_LIMIT_MM} between two parallel facets (within 1°)
 * that overlap seen along their normal and are not coplanar, with what lies between them. Measured
 * between the two facets' centroids along the normal, so a wedge reads its mean thickness there.
 *
 * @param {TriangleSoup[]} soups
 * @returns {{ gapMm: number, kind: 'skin' | 'slot' | 'step' } | null}
 */
function nearFlushGap(soups) {
  /** @type {Map<string, { d: number, s: number, t: number, soup: TriangleSoup }[]>} */
  const groups = new Map()
  /** @type {Map<string, number[]>} */
  const axisOf = new Map()
  for (const soup of soups) {
    for (let t = 0; t < soup.count; t += 1) {
      let nx = soup.normals[t * 3]
      let ny = soup.normals[t * 3 + 1]
      let nz = soup.normals[t * 3 + 2]
      // One key per line of directions: flip so the largest component is positive.
      const big = Math.abs(nx) >= Math.abs(ny) && Math.abs(nx) >= Math.abs(nz) ? nx : Math.abs(ny) >= Math.abs(nz) ? ny : nz
      const s = big < 0 ? -1 : 1
      nx *= s
      ny *= s
      nz *= s
      // Coarse (about 0.6°), so a facet tilted a hair still meets its partner. A pair split across
      // a bucket boundary is missed; this is a bench figure, not a check.
      const key = `${Math.round(nx * 1e2)},${Math.round(ny * 1e2)},${Math.round(nz * 1e2)}`
      if (!axisOf.has(key)) axisOf.set(key, [nx, ny, nz])
      const list = groups.get(key) ?? []
      list.push({ d: 0, s, t, soup })
      groups.set(key, list)
    }
  }
  // Each facet's centroid along its group's axis.
  for (const [key, list] of groups) {
    const [ax, ay, az] = /** @type {number[]} */ (axisOf.get(key))
    for (const f of list) {
      const p = f.soup.positions
      const o = f.t * 9
      f.d = (ax * (p[o] + p[o + 3] + p[o + 6]) + ay * (p[o + 1] + p[o + 4] + p[o + 7]) + az * (p[o + 2] + p[o + 5] + p[o + 8])) / 3
    }
  }
  /** @type {{ gapMm: number, kind: 'skin' | 'slot' | 'step' } | null} */
  let best = null
  for (const [key, list] of groups) {
    if (list.length < 2) continue
    const [ax, ay, az] = /** @type {number[]} */ (axisOf.get(key))
    // An in-plane basis for the 2D overlap test.
    const helper = Math.abs(ax) < 0.9 ? [1, 0, 0] : [0, 1, 0]
    let ux = ay * helper[2] - az * helper[1]
    let uy = az * helper[0] - ax * helper[2]
    let uz = ax * helper[1] - ay * helper[0]
    const ul = Math.hypot(ux, uy, uz)
    ux /= ul
    uy /= ul
    uz /= ul
    const vx = ay * uz - az * uy
    const vy = az * ux - ax * uz
    const vz = ax * uy - ay * ux
    /** @param {{ t: number, soup: TriangleSoup }} f */
    const flat = (f) => {
      const p = f.soup.positions
      const o = f.t * 9
      const out = []
      for (let k = 0; k < 3; k += 1) {
        const x = p[o + k * 3]
        const y = p[o + k * 3 + 1]
        const z = p[o + k * 3 + 2]
        out.push(x * ux + y * uy + z * uz, x * vx + y * vy + z * vz)
      }
      return out
    }
    list.sort((a, b) => a.d - b.d)
    for (let i = 0; i < list.length; i += 1) {
      const fi = list[i]
      // A facet's own normal is fi.s times the axis; only facets with a near-parallel true normal count.
      const ni = fi.soup.normals
      for (let j = i + 1; j < list.length; j += 1) {
        const fj = list[j]
        const gap = fj.d - fi.d
        if (gap >= NEAR_FLUSH_LIMIT_MM || (best && gap >= best.gapMm)) break
        if (gap <= COPLANAR_MM) continue
        const nj = fj.soup.normals
        const cos =
          ni[fi.t * 3] * nj[fj.t * 3] + ni[fi.t * 3 + 1] * nj[fj.t * 3 + 1] + ni[fi.t * 3 + 2] * nj[fj.t * 3 + 2]
        if (Math.abs(cos) < PARALLEL_COS) continue
        if (!overlap2d(flat(fi), flat(fj))) continue
        // fj lies `gap` further along +axis than fi. Same facing is a step; opposite facings with
        // fi facing −axis and fj facing +axis point apart (material between: a skin), else a slot.
        const kind = fi.s === fj.s ? 'step' : fi.s < 0 ? 'skin' : 'slot'
        best = { gapMm: gap, kind }
        break
      }
    }
  }
  return best
}

/**
 * @param {{ points: number[], triangles: number[] }} welded
 * @returns {string}
 */
function off({ points, triangles }) {
  const lines = ['OFF', `${points.length / 3} ${triangles.length / 3} 0`]
  for (let i = 0; i < points.length; i += 3) lines.push(`${points[i]} ${points[i + 1]} ${points[i + 2]}`)
  for (let i = 0; i < triangles.length; i += 3) lines.push(`3 ${triangles[i]} ${triangles[i + 1]} ${triangles[i + 2]}`)
  return `${lines.join('\n')}\n`
}

/**
 * How many connected surfaces the welded triangles make (corners shared = connected).
 *
 * @param {{ points: number[], triangles: number[] }} welded
 * @returns {number}
 */
function connectedShells({ points, triangles }) {
  const parent = Int32Array.from({ length: points.length / 3 }, (_, i) => i)
  /** @param {number} i */
  const root = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let t = 0; t < triangles.length; t += 3) {
    const a = root(triangles[t])
    parent[root(triangles[t + 1])] = a
    parent[root(triangles[t + 2])] = a
  }
  const roots = new Set()
  for (let i = 0; i < parent.length; i += 1) roots.add(root(i))
  return roots.size
}

/** @param {number} x */
const fmt = (x) => (Number.isFinite(x) ? Number(x.toPrecision(4)).toString() : '—')
/** @param {number} x Volumes to 0.01 mm³, so a 0.01 mm skin shows. */
const vol = (x) => x.toFixed(2)

/**
 * Where to write, refusing anywhere inside this repository.
 *
 * @param {string | undefined} arg
 * @returns {string}
 */
function outDirFrom(arg) {
  const dir = resolve(arg ?? join(tmpdir(), 'warpcad-tet-mesh-spike'))
  const rel = relative(ROOT, dir)
  if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
    console.error(`Refusing to write inside the repository (${dir}). Give a folder outside it.`)
    process.exit(1)
  }
  return dir
}

const outDir = outDirFrom(process.argv[2])
mkdirSync(outDir, { recursive: true })

console.log(`# Tetrahedral-meshing spike inputs (core-148, narrow), ${new Date().toISOString().slice(0, 10)}, Node ${process.version}`)
console.log(`\nNo mesher was run. Files in ${outDir}\n`)
const header = [
  'input',
  'solids / shells',
  'triangles',
  'corners (exact)',
  'zero-area dropped',
  'open edges raw → repaired',
  'volume mm³, kernel → export',
  'smallest edge mm',
  'smallest angle °',
  'tris < 1° / < 5°',
  'thinnest wall mm',
  'near-flush gap mm',
]
console.log(`| ${header.join(' | ')} |`)
console.log(`|${header.map(() => '---').join('|')}|`)

/** @type {string[]} */
const notes = []
/** @type {string[]} */
const commands = []
for (const input of INPUTS) {
  const geometry = input.build()
  const raw = exportSolidsOf(geometry)
  let kernelVolume = 0
  for (const { solid } of raw) kernelVolume += modeling.measurements.measureVolume(solid)
  let rawOpen = 0
  let rawFanned = 0
  for (const { solid } of raw) {
    rawOpen += openEdgesOf(solid).openEdges
    for (const polygon of solid.polygons ?? []) rawFanned += Math.max(0, polygon.vertices.length - 2)
  }
  const closed = closedShellsOf(geometry)
  if (!closed.ok) {
    console.log(`| ${input.name} | refused: ${closed.reason} |`)
    continue
  }
  let repairedOpen = 0
  for (const shell of closed.shells) repairedOpen += openEdgesOf(shell).openEdges
  const soups = closed.shells.map((shell) => triangleSoup(shell))
  let fanned = 0
  for (const shell of closed.shells) for (const polygon of shell.polygons) fanned += Math.max(0, polygon.vertices.length - 2)
  const triangles = soups.reduce((n, s) => n + s.count, 0)
  const epsilon = Math.max(...closed.shells.map((shell) => modeling.measurements.measureEpsilon(shell)))
  const welded = weld(soups, epsilon)
  const mass = massPropertiesOf(geometry)
  const q = triangleQuality(soups)
  const wall = wallThickness(geometry)
  const gap = nearFlushGap(soups)
  console.log(
    `| ${input.name} | ${closed.shells.length} / ${connectedShells(welded)} | ${triangles} | ${welded.points.length / 3} (${welded.exact}) | ${fanned - triangles} | ${rawOpen} → ${repairedOpen} | ${vol(kernelVolume)} → ${mass.ok ? vol(mass.volumeMm3) : 'refused'} | ${fmt(q.minEdgeMm)} | ${fmt(q.minAngleDeg)} | ${q.under1} / ${q.under5} | ${wall.minMm === null ? '—' : fmt(wall.minMm)} | ${gap ? `${fmt(gap.gapMm)} (${gap.kind})` : 'none under 1'} |`,
  )
  notes.push(`- ${input.name}: ${input.what}. Raw export: ${raw.length} solid(s), ${rawFanned} fanned triangles.`)
  const base = join(outDir, input.name)
  // The bytes the app's File → Export writes for this body.
  const stl = exportBodies([{ id: input.name, name: input.name, geometry }], 'stl')
  writeFileSync(`${base}.stl`, stl.bytes)
  if (stl.triangleCount !== triangles) notes.push(`  - ${input.name}: the exported STL holds ${stl.triangleCount} triangles, the analysis soup ${triangles}.`)
  writeFileSync(`${base}.off`, off(welded))
  writeFileSync(`${base}.geo`, `Merge "${input.name}.stl";\nSurface Loop(1) = Surface{:};\nVolume(1) = {1};\n`)
  commands.push(
    `- ${input.name}: \`tetgen -pq1.414o2 ${input.name}.off\` · \`FloatTetwild_bin -i ${input.name}.off -o ${input.name}.msh\` · \`gmsh ${input.name}.geo -3 -order 2 -o ${input.name}.msh\``,
  )
}
console.log('\nInputs:\n')
for (const line of notes) console.log(line)
console.log('\nWhat a later, owner-approved task would run (printed, NOT run; flags from each project\'s own docs, untested here):\n')
for (const line of commands) console.log(line)
