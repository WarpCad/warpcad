// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Can `lighten_part`'s result be editable features instead of a mesh? (`TODO/done/core-152-lightened-part-as-editable-features.md`,
 * `docs/decisions/3d-print-analysis.md`, "A lightened part as editable features"). A research
 * prototype, not shipped code: nothing under `src/` imports it.
 *
 * For each case it makes four bodies and measures them the same way:
 *
 * - `original`: the body as drawn.
 * - `mesh`: what `lighten_part` lands today: cells fitted to the box where a size fits, then
 *   `optimiseTopology`, then the surface moved onto the original's planes and decimated on them.
 * - `project`: today's free 3D layout averaged along one axis, traced and cut as pockets. Route (a).
 * - `pockets`: the optimiser held to straight-through cuts (one density a column, along one axis, or
 *   along several whose cuts multiply), traced and cut as pockets. Routes (c) and (a) together. The `slab`
 *   route is the shipped optimiser with a `cutAxis` (`src/core/analysis/topopt/cuts.js`, core-154) and the
 *   shipped fit (`src/core/analysis/topopt/pockets.js`, core-155); `project`, and `pockets` on the 3D design
 *   cells and along several axes, are still this file's own optimiser and fit.
 *
 * ## The fitted body
 *
 * Real timeline records, evaluated by the real document: the original's own records, then for each
 * axis a `primitive.sketch` holding every pocket outline, a `transform.rotate` when the axis is not
 * Z, and one `boolean.subtract`. The outline is a level curve of the smoothed density. The shipped fit
 * places its points on the level between samples; this file's own steps by whole samples, an eighth of a cell.
 *
 * ## Equal mass
 *
 * The level is bisected until the evaluated body's volume equals the mesh's, so both are compared at
 * the same mass. The level it took is reported (0.5 is the optimiser's own answer).
 *
 * ## Like with like
 *
 * Every body is cut on the same lattice (the original's box in whole cells), with the same loads and
 * supports on the same faces, and solved by the shipped `solveStatic`. Peaks: over the whole body, and
 * `clear` of the held and loaded faces (CLEAR_MM), where a rigid clamp's own peak does not reach.
 * `p99.9` is the von Mises stress that 0.1 % of the volume is above: it moves less with the cells.
 *
 * Usage: node bench/lighten-as-features.mjs [--case block,block-long,…|all] [--cells 1,0.625]
 *   [--routes project,pockets,slab] [--iterations 80] [--axes xz] [--build 0,0,1] [--design-cells 3000]
 *   [--slab-cell 0.8333] [--slab-iterations 200] [--radius 2.5] [--cache <dir>] [--json <file>] [--jobs 4]
 *   `--cells` are the stress lattice's cell sizes in mm (default: each case's own two).
 *   `--cache` keeps the optimisers' output between runs, for work on the fitting alone.
 *
 * Plain Node, no browser, no dependency.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import modeling from '@jscad/modeling'

import { DECIMATION_TOLERANCE_CELLS } from '../src/ai/tools/lighten.js'
import { LIMITS } from '../src/ai/tools/limits.js'
import { closedShellsOf, massPropertiesOf } from '../src/core/analysis/massProperties.js'
import { assembleOperator, distributeForce } from '../src/core/analysis/fem/assemble.js'
import { hex8Stiffness } from '../src/core/analysis/fem/hex8.js'
import { resolveMaterial, solveStatic } from '../src/core/analysis/fem/solveStatic.js'
import { solvePcg } from '../src/core/analysis/linalg/pcg.js'
import * as gridModule from '../src/core/analysis/mesh/grid.js'
import { SIDES, regionNodes } from '../src/core/analysis/mesh/regions.js'
import { scanOccupancy, voxelize } from '../src/core/analysis/mesh/voxelize.js'
import { CUT_SETTINGS } from '../src/core/analysis/topopt/cuts.js'
import { decimateTopologySurface } from '../src/core/analysis/topopt/decimate.js'
import { MIN_MEMBER_MM, createDensityFilter, createOverhangFilter, overhangViolations } from '../src/core/analysis/topopt/filters.js'
import { axisMapsOf, keptFaceOf, keptFaceOffsetMm, meshTreeOf, originalSurfaceOf } from '../src/core/analysis/topopt/keptFaces.js'
import { fitPockets, pocketRecords } from '../src/core/analysis/topopt/pockets.js'
import { optimiseTopology } from '../src/core/analysis/topopt/simp.js'
import { createDocument } from '../src/core/document.js'
import { triangleSoup } from '../src/core/kernel/meshQuery.js'
import { makeWatertight } from '../src/core/kernel/watertight.js'
import { simplifyPoints } from '../src/sketch/simplify.js'
import { contoursOf, ringSelfIntersects } from '../src/sketch/trace.js'

const { geometries, maths } = modeling

/** @typedef {import('../src/core/analysis/mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {0 | 1 | 2} AxisIndex */
/** @typedef {{ min: Vec3, max: Vec3 }} Box */

/** PLA, g/mm³ (`materials.js`: 1.24 g/cm³). */
const PLA_G_PER_MM3 = 1.24e-3
/** 50 lb under standard gravity, N. */
const FIFTY_LB_N = 222.411
/** The build angle a downward face may lean. */
const OVERHANG_DEG = 45
/** Overhang is counted past these angles from the build direction; 90 is a flat ceiling. */
const OVERHANG_PAST_DEG = [46, 55, 80]
/** How far from a held or loaded face the `clear` peak starts, mm. */
const CLEAR_MM = 5
/** Samples a design cell is split into, each way, before the outline is traced. */
const UPSAMPLE = 8
/** The smoothing kernel's radius and the outline's simplification tolerance, in design cells. */
const SMOOTH_CELLS = 1
const SIMPLIFY_CELLS = 0.15
/** How far a cut runs past an open face, mm: no coplanar faces for the boolean. */
const OVERSHOOT_MM = 1
/** The smallest pocket cut, mm²: two printable walls each way. */
const MIN_POCKET_MM2 = (2 * MIN_MEMBER_MM) ** 2
/** The projection's last sharpness. */
const MAX_BETA = 16
const AXIS_NAMES = ['x', 'y', 'z']
/** In-plane axes (u, v) of a cut along each axis, right-handed: u × v = axis, but for y, where the turn flips it. */
const PLANE = /** @type {const} */ ([[1, 2], [0, 2], [0, 1]])

const block = (/** @type {Vec3} */ size) => [{ id: 'part', op: 'primitive.cuboid', name: 'Block', params: { size, center: [0, 0, size[2] / 2] } }]
const lBracket = [
  { id: 'arm', op: 'primitive.cuboid', name: 'Arm', params: { size: [40, 20, 4], center: [0, 0, 2] } },
  { id: 'plate', op: 'primitive.cuboid', name: 'Back plate', params: { size: [4, 20, 34], center: [-18, 0, 17] } },
  { id: 'part', op: 'boolean.union', name: 'Bracket', target: 'arm', operands: ['plate'], consumes: ['arm', 'plate'] },
]
const down = (/** @type {number} */ n) => /** @type {Vec3} */ ([0, 0, -n])

/**
 * @typedef {object} Case
 * @property {string} what
 * @property {any[]} records The original; its body is `part`.
 * @property {any[]} fixed
 * @property {{ side?: string, atMm?: Vec3, radiusMm?: number, forceN: Vec3 }[]} loads
 * @property {any[]} keep
 * @property {number} fraction
 * @property {Vec3} build
 * @property {string} axes The cuts allowed, such as `y` or `yz`.
 * @property {number[]} cells Stress lattices, mm.
 */

/** @type {Record<string, Case>} */
const CASES = {
  block: {
    what: 'ai-081’s block as its recorded turn asks it: held at the back (+y), 50 lb on the front, top and back kept, printed on the front',
    records: block([60, 20, 30]),
    fixed: [{ side: 'plusY' }],
    loads: [{ side: 'minusY', forceN: down(FIFTY_LB_N) }],
    keep: [{ side: 'plusY' }, { side: 'plusZ' }],
    fraction: 0.4,
    build: [0, -1, 0],
    axes: 'x',
    cells: [1, 0.625],
  },
  'block-long': {
    what: 'the same block held at an end (−x), 50 lb on the other, printed on the held face: the long way, so it bends',
    records: block([60, 20, 30]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: down(FIFTY_LB_N) }],
    keep: [{ side: 'minusX' }],
    fraction: 0.4,
    build: [1, 0, 0],
    axes: 'y',
    cells: [1, 0.625],
  },
  bracket: {
    what: 'the docs’ L-shaped bracket: held at −x, 20 N down on the arm’s end, the back kept, printed as it sits',
    records: lBracket,
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: down(20) }],
    keep: [{ side: 'minusX' }],
    fraction: 0.4,
    build: [0, 0, 1],
    axes: 'yz',
    cells: [0.5, 0.4],
  },
  'thin-web': {
    what: 'degenerate: 20 % kept, so webs come out thinner than two design cells',
    records: block([60, 20, 30]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: down(FIFTY_LB_N) }],
    keep: [{ side: 'minusX' }],
    fraction: 0.2,
    build: [1, 0, 0],
    axes: 'y',
    cells: [1, 0.625],
  },
  'through-kept': {
    what: 'degenerate: cuts along z with the top (+z) kept, so a through hole would break a kept face',
    records: block([60, 20, 30]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: down(FIFTY_LB_N) }],
    keep: [{ side: 'minusX' }, { side: 'plusZ' }],
    fraction: 0.4,
    build: [0, 0, 1],
    axes: 'z',
    cells: [1, 0.625],
  },
  askew: {
    what: 'degenerate: a layout with no symmetry, pushed out and down at once, printed as it sits',
    records: block([60, 20, 30]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: [150, 0, -FIFTY_LB_N] }],
    keep: [{ side: 'minusX' }],
    fraction: 0.4,
    build: [0, 0, 1],
    axes: 'y',
    cells: [1, 0.625],
  },
  'held-out': {
    what: 'a check (core-154), seen while tuning but not used to choose the setting: a longer, taller block, 150 N straight down, printed as it sits',
    records: block([70, 20, 35]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: down(150) }],
    keep: [{ side: 'minusX' }],
    fraction: 0.4,
    build: [0, 0, 1],
    axes: 'y',
    cells: [1, 0.625],
  },
  'held-out-push': {
    what: 'a check (core-154), seen while tuning but not used to choose the setting: a shorter block pushed in and down, printed as it sits',
    records: block([50, 20, 30]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: [-100, 0, -150] }],
    keep: [{ side: 'minusX' }],
    fraction: 0.4,
    build: [0, 0, 1],
    axes: 'y',
    cells: [1, 0.625],
  },
  'held-out-tall': {
    what: 'held out of all tuning (core-154), first run after the setting was frozen: a taller block pushed out and down, printed as it sits',
    records: block([65, 20, 40]),
    fixed: [{ side: 'minusX' }],
    loads: [{ side: 'plusX', forceN: [80, 0, -180] }],
    keep: [{ side: 'minusX' }],
    fraction: 0.4,
    build: [0, 0, 1],
    axes: 'y',
    cells: [1, 0.625],
  },
  corner: {
    what: 'degenerate: a load no straight cut can see, 50 lb at one corner of the free end, held on part of the back',
    records: block([60, 20, 30]),
    fixed: [{ atMm: [-30, 4, 10], radiusMm: 9 }],
    loads: [{ atMm: [30, -7, 24], radiusMm: 4, forceN: down(FIFTY_LB_N) }],
    keep: [{ atMm: [-30, 4, 10], radiusMm: 9 }],
    fraction: 0.4,
    build: [1, 0, 0],
    axes: 'y',
    cells: [1, 0.625],
  },
}

// ---- the constrained optimiser ---------------------------------------------------------------

/**
 * A plane of columns: the design grid seen along one axis, as a grid one cell thick, so the shipped
 * density and overhang filters work on it as they are.
 *
 * @param {VoxelGrid} grid
 * @param {Uint8Array} passive One an element.
 * @param {AxisIndex} axis
 */
function planeOf(grid, passive, axis) {
  const [u, v] = PLANE[axis]
  const dims = /** @type {Vec3} */ ([grid.dims[0], grid.dims[1], grid.dims[2]])
  dims[axis] = 1
  const index = new Int32Array(3)
  const cellOf = (/** @type {number} */ e) => {
    const cell = grid.elementCell[e]
    index[0] = cell % grid.dims[0]
    index[1] = Math.floor(cell / grid.dims[0]) % grid.dims[1]
    index[2] = Math.floor(cell / (grid.dims[0] * grid.dims[1]))
    const along = index[axis]
    index[axis] = 0
    return { cell: index[0] + dims[0] * (index[1] + dims[1] * index[2]), along }
  }
  const occupancy = new Uint8Array(dims[0] * dims[1] * dims[2])
  const free = new Uint8Array(occupancy.length)
  for (let e = 0; e < grid.elementCount; e++) {
    const { cell } = cellOf(e)
    occupancy[cell] = 1
    if (passive[e] === 0) free[cell] = 1
  }
  const plane = gridModule.createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims, occupancy })
  const elementAt = new Int32Array(occupancy.length).fill(-1)
  for (let c = 0; c < plane.elementCount; c++) elementAt[plane.elementCell[c]] = c
  // A column with a kept cell and a free one: the cut stops short of the kept cells, so they must be at an end.
  let low = 0
  let high = grid.dims[axis]
  const column = new Int32Array(grid.elementCount)
  /** @type {Map<number, number[]>} */
  const keptAt = new Map()
  for (let e = 0; e < grid.elementCount; e++) {
    const { cell, along } = cellOf(e)
    column[e] = elementAt[cell]
    if (passive[e] === 1 && free[cell] === 1) keptAt.set(column[e], [...(keptAt.get(column[e]) ?? []), along])
  }
  const middle = grid.dims[axis] / 2
  for (const list of keptAt.values()) {
    for (const along of list) {
      if (along < middle) low = Math.max(low, along + 1)
      else high = Math.min(high, along)
    }
  }
  const fixed = Uint8Array.from({ length: plane.elementCount }, (_, c) => (free[plane.elementCell[c]] === 1 ? 0 : 1))
  return { axis, u, v, plane, column, passive: fixed, elementAt, low, high, openLow: low === 0, openHigh: high === grid.dims[axis] }
}

/**
 * SIMP with one density a column instead of one a cell; with several axes a cell's density is the
 * product of its columns', so a cut along any axis empties it. The filters, the element, the operator
 * and the inner solve are the shipped ones.
 *
 * @param {ReturnType<typeof setUp>} problem
 * @param {{ axes: AxisIndex[], iterations: number, build: Vec3, radiusMm: number }} options
 */
async function optimiseCuts(problem, { axes, iterations, build, radiusMm }) {
  const { grid, passive, supports, loads, fraction } = problem
  const material = /** @type {any} */ (resolveMaterial({ id: 'pla' }))
  const h = grid.cellSizeMm
  const elements = grid.elementCount
  const planes = axes.map((axis) => {
    const plane = planeOf(grid, passive, axis)
    if (!plane.openLow && !plane.openHigh) throw new Error(`both ends of a cut along ${AXIS_NAMES[axis]} are kept faces, so it would be a closed cavity`)
    const filter = createDensityFilter(plane.plane, Math.max(1.5, radiusMm / h))
    // A cut along the build direction is upright walls: nothing to hold.
    const overhang = build[axis] !== 0 ? null : createOverhangFilter(plane.plane, { buildDirection: build, maxOverhangDeg: OVERHANG_DEG, passive: plane.passive })
    const count = plane.plane.elementCount
    const make = () => new Float64Array(count)
    const x = make()
    for (let c = 0; c < count; c++) x[c] = plane.passive[c] === 1 ? 1 : fraction ** (1 / axes.length)
    return { ...plane, filter, overhang, count, x, sharp: make(), slope: make(), next: make(), rho: make(), xi: make(), gXi: make(), vXi: make(), gRho: make(), vRho: make(), g: make(), dv: make() }
  })
  const held = new Uint8Array(grid.nodeCount * 3)
  for (const support of supports) for (const node of support.nodes) held.fill(1, 3 * node, 3 * node + 3)
  const force = new Float64Array(grid.nodeCount * 3)
  for (const load of loads) distributeForce(grid, load.nodes, load.forceN, force)
  const ke = hex8Stiffness(h, material.modulusMpa, material.poissonRatio, {})
  const scale = new Float64Array(elements)
  const operator = assembleOperator(grid, ke, held, scale)
  const b = new Float64Array(operator.size)
  for (let dof = 0; dof < force.length; dof++) if (operator.equationOf[dof] >= 0) b[operator.equationOf[dof]] = force[dof]
  /** @type {Float64Array<ArrayBufferLike>} */
  let u = new Float64Array(operator.size)
  const density = new Float64Array(elements)

  // The projection that sharpens the filtered field (Wang, Lazarov & Sigmund, Struct. Multidisc. Optim.
  // 43 (2011) 767–784, eq. 9, η = 0.5): without it the outline is a guess inside a band of grey.
  let beta = 1
  const physical = (/** @type {'x' | 'next'} */ field) => {
    const half = Math.tanh(beta / 2)
    for (const p of planes) {
      p.filter.apply(p[field], p.rho)
      for (let c = 0; c < p.count; c++) {
        const t = Math.tanh(beta * (p.rho[c] - 0.5))
        p.sharp[c] = (half + t) / (2 * half)
        p.slope[c] = (beta * (1 - t * t)) / (2 * half)
      }
      if (p.overhang !== null) p.overhang.apply(p.sharp, p.xi)
      else for (let c = 0; c < p.count; c++) p.xi[c] = p.passive[c] === 1 ? 1 : p.sharp[c]
    }
    let sum = 0
    for (let e = 0; e < elements; e++) {
      let d = 1
      if (passive[e] === 0) for (const p of planes) d *= p.xi[p.column[e]]
      density[e] = d
      sum += d
    }
    return sum
  }
  const local = new Float64Array(24)
  let used = 0
  let change = 1
  while (used < iterations && (change > 0.01 || beta < MAX_BETA)) {
    // Sharper by doubling over the second half of the run.
    beta = used < iterations * 0.4 ? 1 : Math.min(MAX_BETA, 2 ** (1 + Math.floor((used - iterations * 0.4) / (iterations * 0.1))))
    physical('x')
    // The penalty climbs from 1 (a convex problem) to 3: starting at 3, a column that is dear while another
    // axis has not cleared it yet is emptied for good.
    const penalty = Math.min(3, 1 + (2 * used) / (iterations * 0.4))
    for (let e = 0; e < elements; e++) scale[e] = 1e-9 + density[e] ** penalty * (1 - 1e-9)
    const solved = await solvePcg(operator, b, { x0: u, tolerance: 1e-4 })
    if (!solved.converged) throw new Error(`an inner solve did not converge at iteration ${used + 1}`)
    u = solved.x
    for (const p of planes) {
      p.gXi.fill(0)
      p.vXi.fill(0)
    }
    for (let e = 0; e < elements; e++) {
      if (passive[e] === 1) continue
      for (let j = 0; j < 24; j++) {
        const c = operator.elementDofs[e * 24 + j]
        local[j] = c < 0 ? 0 : u[c]
      }
      let energy = 0
      for (let i = 0; i < 24; i++) {
        let s = 0
        for (let j = 0; j < 24; j++) s += ke[i * 24 + j] * local[j]
        energy += local[i] * s
      }
      for (const p of planes) {
        let others = 1
        for (const q of planes) if (q !== p) others *= q.xi[q.column[e]]
        p.gXi[p.column[e]] -= penalty * density[e] ** (penalty - 1) * energy * others
        p.vXi[p.column[e]] += others
      }
    }
    let gScale = 0
    let vScale = 0
    for (const p of planes) {
      if (p.overhang !== null) {
        p.overhang.backward(p.gXi, p.gRho)
        p.overhang.backward(p.vXi, p.vRho)
      } else {
        for (let c = 0; c < p.count; c++) {
          p.gRho[c] = p.passive[c] === 1 ? 0 : p.gXi[c]
          p.vRho[c] = p.passive[c] === 1 ? 0 : p.vXi[c]
        }
      }
      for (let c = 0; c < p.count; c++) {
        p.gRho[c] *= p.slope[c]
        p.vRho[c] *= p.slope[c]
      }
      p.filter.backward(p.gRho, p.g)
      p.filter.backward(p.vRho, p.dv)
      for (let c = 0; c < p.count; c++) {
        gScale = Math.max(gScale, Math.abs(p.g[c]))
        vScale = Math.max(vScale, p.dv[c])
      }
    }
    let l1 = 0
    let l2 = 1e9
    for (let step = 0; step < 200 && (l2 - l1) / (l1 + l2) > 1e-3; step++) {
      const mid = 0.5 * (l1 + l2)
      for (const p of planes) {
        for (let c = 0; c < p.count; c++) {
          if (p.passive[c] === 1) {
            p.next[c] = 1
            continue
          }
          const ratio = Math.max(0, -p.g[c] / gScale) / Math.max(p.dv[c] / vScale, 1e-9) / mid
          p.next[c] = Math.max(0, p.x[c] - 0.2, Math.min(1, p.x[c] + 0.2, p.x[c] * Math.sqrt(ratio)))
        }
      }
      if (physical('next') > fraction * elements) l1 = mid
      else l2 = mid
    }
    change = 0
    for (const p of planes) {
      for (let c = 0; c < p.count; c++) change = Math.max(change, Math.abs(p.next[c] - p.x[c]))
      p.x.set(p.next)
    }
    used += 1
    if (process.env.LIGHTEN_TRACE !== undefined) console.error(`iteration ${used}: change ${change.toFixed(3)}, inner ${solved.iterations}`)
  }
  let grey = 0
  for (const d of density) grey += (4 * d * (1 - d)) / elements
  return { fields: planes.map((p) => ({ axis: p.axis, field: Array.from(p.xi) })), iterations: used, greyPercent: 100 * grey }
}

/**
 * The shipped optimiser held to cuts along one axis (`cutAxis`, core-154): the body in cells of `cellMm`, of
 * which it solves one layer.
 *
 * @param {Case} subject @param {any} geometry @param {Box} box @param {AxisIndex} axis @param {number} cellMm @param {number | null} iterations
 */
async function shippedCuts(subject, geometry, box, axis, cellMm, iterations) {
  const centre = /** @type {Vec3} */ ([0, 1, 2].map((a) => (box.max[a] + box.min[a]) / 2))
  const dims = /** @type {Vec3} */ ([0, 1, 2].map((a) => Math.round((box.max[a] - box.min[a]) / cellMm)))
  const { occupancy } = scanOccupancy(soupsOf(geometry), centre, dims, cellMm)
  const grid = gridModule.createVoxelGrid({ originMm: /** @type {Vec3} */ (centre.map((c, a) => c - (dims[a] * cellMm) / 2)), cellSizeMm: cellMm, dims, occupancy })
  const { kept, loads, supports } = problemOn(subject, grid, 1)
  const outcome = await optimiseTopology(
    { grid, kept, loads, supports, material: { id: 'pla' }, volumeFraction: subject.fraction, buildDirection: subject.build, maxOverhangDeg: OVERHANG_DEG, cutAxis: /** @type {'x' | 'y' | 'z'} */ (AXIS_NAMES[axis]) },
    { extract: false, ...(iterations === null ? {} : { maxIterations: iterations }) },
  )
  if (!outcome.ok) throw new Error(outcome.reason)
  const outline = /** @type {import('../src/core/analysis/topopt/cuts.js').CutOutline} */ (outcome.outline)
  let grey = 0
  let inside = 0
  for (const [c, d] of outline.density.entries()) if (outline.inside[c] === 1) {
    grey += 4 * d * (1 - d)
    inside += 1
  }
  // Plain arrays, so the cache can hold it.
  return { outline: { ...outline, density: Array.from(outline.density), kept: Array.from(outline.kept), inside: Array.from(outline.inside) }, iterations: outcome.iterations, greyPercent: (100 * grey) / inside }
}

/**
 * The shipped fit of an outline, landed in a document after the original's own records.
 *
 * @param {Case} subject @param {any} geometry @param {any} outline From {@link shippedCuts}, perhaps out of the cache.
 * @param {number} volumeMm3 @param {Box} box
 */
async function shippedFit(subject, geometry, outline, volumeMm3, box) {
  const keptFaces = subject.keep.filter(({ side }) => side !== undefined).map(({ side }) => {
    const [axis, sign] = SIDES[/** @type {keyof typeof SIDES} */ (side)]
    return { axis, sign, atMm: (sign < 0 ? box.min : box.max)[axis] }
  })
  const typed = { ...outline, density: Float64Array.from(outline.density), kept: Uint8Array.from(outline.kept), inside: Uint8Array.from(outline.inside) }
  const outcome = await fitPockets({ outline: typed, original: geometry, targetVolumeMm3: volumeMm3, keptFaces })
  if (!outcome.ok) throw new Error(outcome.reason)
  const document = createDocument({ resolution: 'normal' })
  document.appendAll(structuredClone(subject.records), { origin: 'remote' })
  const records = [...subject.records, ...pocketRecords(document, { id: 'part', terminal: 'part', name: 'Block', ref: 'part' }, outcome.cut)]
  return { records, geometry: evaluated(records), level: outcome.level, cuts: [outcome.cut], ownVolumeMm3: outcome.ownVolumeMm3, openLevels: outcome.openTrials }
}

// ---- from a density field to timeline records --------------------------------------------------

/**
 * A density field smoothed and sampled finely, on a plane padded by two design cells whose values
 * repeat the nearest cell inside: a cut that reaches an open face then runs past it, and a kept face
 * on the outline stays solid to the edge of the pad.
 *
 * @param {ReturnType<typeof planeOf>} plane
 * @param {number[]} field One a column.
 * @param {number} margin Samples to keep solid beside a kept cell: 0 for the first axis, one more for each
 *   after it, so two cuts never stop in the same plane (the boolean leaves open edges there).
 */
function smoothField(plane, field, margin) {
  const { u, v, elementAt, passive } = plane
  const dims = plane.plane.dims
  const pad = 2
  const nu = dims[u] + 2 * pad
  const nv = dims[v] + 2 * pad
  const strideU = u === 0 ? 1 : dims[0]
  const strideV = v === 1 ? dims[0] : dims[0] * dims[1]
  /** @type {number[]} */
  const known = []
  for (let j = 0; j < dims[v]; j++) for (let i = 0; i < dims[u]; i++) if (elementAt[i * strideU + j * strideV] >= 0) known.push(i, j)
  const value = new Float64Array(nu * nv)
  const kept = new Uint8Array(nu * nv)
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      let best = Infinity
      let c = -1
      for (let k = 0; k < known.length; k += 2) {
        const d = (known[k] + pad - i) ** 2 + (known[k + 1] + pad - j) ** 2
        if (d < best) {
          best = d
          c = elementAt[known[k] * strideU + known[k + 1] * strideV]
        }
      }
      value[i + nu * j] = field[c]
      kept[i + nu * j] = passive[c]
    }
  }
  const width = nu * UPSAMPLE
  const height = nv * UPSAMPLE
  const reach = Math.max(1, Math.round(SMOOTH_CELLS * UPSAMPLE))
  // A cone-weighted mean over the smoothing radius, of the cells as they are (piecewise constant).
  /** @type {number[]} */
  const kernel = []
  let total = 0
  for (let dj = -reach; dj <= reach; dj++) {
    for (let di = -reach; di <= reach; di++) {
      const w = reach + 0.5 - Math.hypot(di, dj)
      if (w > 0) {
        kernel.push(di, dj, w)
        total += w
      }
    }
  }
  const at = (/** @type {number} */ x, /** @type {number} */ y) => {
    const i = Math.min(nu - 1, Math.max(0, Math.floor(x / UPSAMPLE)))
    const j = Math.min(nv - 1, Math.max(0, Math.floor(y / UPSAMPLE)))
    return i + nu * j
  }
  const fine = new Float64Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // The kept cells are solid whatever is beside them.
      if (kept[at(x, y)] === 1 || [[-margin, 0], [margin, 0], [0, -margin], [0, margin]].some(([dx, dy]) => kept[at(x + dx, y + dy)] === 1)) {
        fine[x + width * y] = 2
        continue
      }
      let s = 0
      for (let k = 0; k < kernel.length; k += 3) s += kernel[k + 2] * value[at(x + kernel[k], y + kernel[k + 1])]
      fine[x + width * y] = s / total
    }
  }
  const h = plane.plane.cellSizeMm
  const origin = [plane.plane.originMm[u] - pad * h, plane.plane.originMm[v] - pad * h]
  return { fine, width, height, stepMm: h / UPSAMPLE, origin }
}

/** @param {number[][]} ring */
function areaOf(ring) {
  let twice = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    twice += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(twice / 2)
}

/**
 * The pocket outlines where the field is under a level, in plane millimetres.
 *
 * @param {ReturnType<typeof smoothField>} smooth
 * @param {number} level
 * @param {number} cellMm
 */
function pocketsAt(smooth, level, cellMm) {
  const { fine, width, height, stepMm, origin } = smooth
  const mask = Uint8Array.from(fine, (value) => (value < level ? 1 : 0))
  /** @type {{ role: 'solid' | 'hole', pointsMm: [number, number][] }[]} */
  const pockets = []
  for (const ring of contoursOf(mask, width, height)) {
    let twice = 0
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      twice += a[0] * b[1] - b[0] * a[1]
    }
    const role = twice < 0 ? 'solid' : 'hole'
    /** @type {[number, number][]} */
    const mm = ring.map(([x, y]) => [origin[0] + x * stepMm, origin[1] + y * stepMm])
    // A pocket less than two walls across is not worth a feature; an island of material that small is a spur.
    if (areaOf(mm) < MIN_POCKET_MM2) continue
    let tolerance = SIMPLIFY_CELLS * cellMm
    let simple = simplifyPoints(mm, tolerance, true)
    while (simple !== null && ringSelfIntersects(simple) && tolerance > 1e-3) simple = simplifyPoints(mm, (tolerance /= 2), true)
    if (simple === null) continue
    pockets.push({ role, pointsMm: simple.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]) })
  }
  return pockets
}

/**
 * Material standing free inside a cut that goes right through is not joined to anything: it carries no load, and
 * the optimiser drops such pieces from its own mesh (`keepLoadedPieces`). One holding a kept cell stays, and the
 * body is then refused for being in two pieces.
 *
 * @param {ReturnType<typeof planeOf>} plane
 * @param {ReturnType<typeof pocketsAt>} pockets
 */
function withoutCrumbs(plane, pockets) {
  if (!plane.openLow || !plane.openHigh) return pockets
  const { u, v, passive } = plane
  const { dims, originMm, cellSizeMm: h, elementCell } = plane.plane
  const holdsKept = (/** @type {[number, number][]} */ ring) => {
    for (let c = 0; c < passive.length; c++) {
      if (passive[c] === 0) continue
      const at = [elementCell[c] % dims[0], Math.floor(elementCell[c] / dims[0]) % dims[1], Math.floor(elementCell[c] / (dims[0] * dims[1]))]
      const x = originMm[u] + (at[u] + 0.5) * h
      const y = originMm[v] + (at[v] + 0.5) * h
      let inside = false
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside
      }
      if (inside) return true
    }
    return false
  }
  return pockets.filter((pocket) => pocket.role === 'solid' || holdsKept(pocket.pointsMm))
}

/**
 * The timeline: the original's records, then a sketch of pockets, its turn and a Subtract an axis.
 *
 * @param {Case} subject
 * @param {VoxelGrid} grid
 * @param {{ plane: ReturnType<typeof planeOf>, pockets: ReturnType<typeof pocketsAt> }[]} cuts
 * @param {Box} box The original's.
 */
function recordsOf(subject, grid, cuts, box) {
  const records = structuredClone(subject.records)
  let last = 'part'
  for (const { plane, pockets } of cuts) {
    if (!pockets.some((pocket) => pocket.role === 'solid')) continue
    const { axis } = plane
    const name = AXIS_NAMES[axis]
    const base = grid.originMm[axis]
    const h = grid.cellSizeMm
    const from = plane.openLow ? box.min[axis] - OVERSHOOT_MM : base + plane.low * h
    const to = plane.openHigh ? box.max[axis] + OVERSHOOT_MM : base + plane.high * h
    // Local (x, y, z) → world: along z as drawn; along y by a turn of 90° about x, (x, −z, y); along x, (z, x, y).
    const start = axis === 1 ? -to : from
    const sketch = `pockets-${name}`
    records.push({
      id: sketch,
      op: 'primitive.sketch',
      name: `Pockets along ${name.toUpperCase()}`,
      params: {
        center: [0, 0, start],
        slices: [{ id: 's1', zMm: 0, profiles: pockets.map((pocket, i) => ({ id: `p${i + 1}`, kind: 'polyline', role: pocket.role, closed: true, pointsMm: pocket.pointsMm })) }],
        extrusion: { method: 'linear', heightMm: to - from, twistDeg: 0, twistSteps: 1 },
      },
    })
    let cutter = sketch
    if (axis !== 2) {
      cutter = `${sketch}-turn`
      records.push({ id: cutter, op: 'transform.rotate', target: sketch, supersedes: sketch, params: { angles: axis === 1 ? [90, 0, 0] : [90, 0, 90], center: [0, 0, 0] } })
    }
    records.push({ id: `cut-${name}`, op: 'boolean.subtract', name: 'Lightened', target: last, operands: [cutter], consumes: [last, cutter] })
    last = `cut-${name}`
  }
  return records
}

/** @param {any[]} records */
function evaluated(records) {
  const document = createDocument({ resolution: 'normal' })
  document.appendAll(records, { origin: 'remote' })
  const bodies = document.bodies()
  if (bodies.length !== 1) throw new Error(`the timeline has ${bodies.length} bodies, not one`)
  return bodies[0].geometry
}

/**
 * Bisect the level until the fitted body's volume is the target's.
 *
 * @param {Case} subject
 * @param {ReturnType<typeof setUp>} problem
 * @param {{ axis: AxisIndex, field: number[] }[]} fields
 * @param {number} volumeMm3
 * @param {Box} box
 */
function fit(subject, problem, fields, volumeMm3, box) {
  const { grid, passive } = problem
  const planes = fields.map(({ axis, field }, order) => {
    const plane = planeOf(grid, passive, axis)
    if (!plane.openLow && !plane.openHigh) throw new Error(`both ends of a cut along ${AXIS_NAMES[axis]} are kept faces, so it would be a closed cavity`)
    return { plane, smooth: smoothField(plane, field, order) }
  })
  let openLevels = 0
  /** A level whose boolean comes out open is nudged, up to four times, and counted. @param {number} level */
  const at = (level) => {
    for (let nudge = 0; ; nudge++) {
      const made = build(level + 0.004 * nudge)
      if (!('reason' in made)) return made
      openLevels += 1
      if (nudge === 4) throw new Error(`the fitted body is not a closed solid: ${made.reason}`)
    }
  }
  const build = (/** @type {number} */ level) => {
    const cuts = planes.map(({ plane, smooth }) => ({ plane, pockets: withoutCrumbs(plane, pocketsAt(smooth, level, grid.cellSizeMm)) }))
    const records = recordsOf(subject, grid, cuts, box)
    const geometry = evaluated(records)
    const properties = massPropertiesOf(geometry)
    if (!properties.ok) return { reason: properties.reason }
    return { level, records, geometry, volumeMm3: properties.volumeMm3, cuts }
  }
  // A higher level counts more of the field as empty: less volume.
  let low = 0.02
  let high = 0.98
  let best = at(0.5)
  const own = best
  for (let step = 0; step < 12 && Math.abs(best.volumeMm3 / volumeMm3 - 1) > 0.002; step++) {
    if (best.volumeMm3 > volumeMm3) low = best.level
    else high = best.level
    best = at((low + high) / 2)
  }
  return { ...best, ownVolumeMm3: own.volumeMm3, openLevels }
}

// ---- measuring ---------------------------------------------------------------------------------

/** @param {any} geometry @returns {Float64Array[]} Triangles, nine numbers each, a shell. */
function soupsOf(geometry) {
  const shells = closedShellsOf(geometry)
  if (!shells.ok) throw new Error(shells.reason)
  return shells.shells.map((/** @type {any} */ shell) => triangleSoup(shell))
}

/**
 * A lattice without the pieces that touch neither a support nor a load: a spur thinner than a cell leaves one or
 * two cells joined to nothing, and they carry nothing. A severed load path is not hidden: its piece is loaded or held.
 *
 * @param {Case} subject @param {VoxelGrid} grid
 */
function withoutLoosePieces(subject, grid) {
  const islands = gridModule.islandsOf(grid)
  if (islands.count === 1) return { grid, dropped: 0 }
  const touched = new Uint8Array(grid.nodeCount)
  for (const region of [...subject.fixed, ...subject.loads]) for (const node of regionNodes(gridModule, grid, region)) touched[node] = 1
  const used = new Uint8Array(islands.count)
  for (let e = 0; e < grid.elementCount; e++) for (let a = 0; a < 8; a++) if (touched[grid.elementNodes[e * 8 + a]] === 1) used[islands.elementIsland[e]] = 1
  const occupancy = Uint8Array.from(grid.occupancy)
  let dropped = 0
  for (let e = 0; e < grid.elementCount; e++) {
    if (used[islands.elementIsland[e]] === 1) continue
    occupancy[grid.elementCell[e]] = 0
    dropped += 1
  }
  return { grid: gridModule.createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: grid.dims, occupancy }), dropped }
}

/**
 * One body on a stress lattice, with the case's supports and loads.
 *
 * @param {Case} subject
 * @param {any[]} soups
 * @param {{ min: Vec3, max: Vec3 }} box The original's.
 * @param {number} cellMm
 */
async function stressOf(subject, soups, box, cellMm) {
  const dims = /** @type {Vec3} */ ([0, 1, 2].map((a) => Math.round((box.max[a] - box.min[a]) / cellMm)))
  const centre = /** @type {Vec3} */ ([0, 1, 2].map((a) => (box.max[a] + box.min[a]) / 2))
  const scanned = scanOccupancy(soups, centre, dims, cellMm).occupancy
  const originMm = /** @type {Vec3} */ (centre.map((c, a) => c - (dims[a] * cellMm) / 2))
  const { grid, dropped } = withoutLoosePieces(subject, gridModule.createVoxelGrid({ originMm, cellSizeMm: cellMm, dims, occupancy: scanned }))
  const occupancy = grid.occupancy
  const supports = subject.fixed.map((region) => ({ nodes: regionNodes(gridModule, grid, region), label: 'held' }))
  const loads = subject.loads.map((region) => ({ nodes: regionNodes(gridModule, grid, region), forceN: region.forceN, label: 'load' }))
  const solved = await solveStatic({ grid, material: { id: 'pla' }, supports, loads, buildDirection: subject.build }, { tolerance: 1e-7 })
  if (!solved.ok) return { cellMm, error: solved.reason }
  const position = new Float64Array(3)
  /** @type {number[]} */
  const near = []
  for (const { nodes } of [...supports, ...loads]) {
    for (const node of nodes) {
      gridModule.nodePositionMm(grid, node, position)
      near.push(position[0], position[1], position[2])
    }
  }
  const vonMises = solved.result.vonMisesMpa
  // Cells by falling stress, so only the first few need their distance to the held and loaded nodes.
  const order = Array.from(vonMises.keys()).sort((a, b) => vonMises[b] - vonMises[a])
  let clear = 0
  /** @type {number[] | null} */
  let clearAt = null
  for (const e of order) {
    gridModule.cellCentreMm(grid, grid.elementCell[e], position)
    let close = false
    for (let k = 0; k < near.length && !close; k += 3) close = Math.hypot(position[0] - near[k], position[1] - near[k + 1], position[2] - near[k + 2]) < CLEAR_MM
    if (close) continue
    clear = vonMises[e]
    clearAt = Array.from(position, (p) => Math.round(p * 10) / 10)
    break
  }
  return {
    cellMm,
    cells: grid.elementCount,
    dropped,
    pieces: gridModule.islandsOf(grid).count,
    peak: solved.result.peak.vonMises.valueMpa,
    peakAt: solved.result.peak.vonMises.atMm?.map((p) => Math.round(p * 10) / 10),
    clear,
    clearAt,
    p999: vonMises[order[Math.floor(order.length * 0.001)]],
    layer: solved.result.peak.layerNormal.valueMpa,
    movesMm: solved.result.peak.displacement.valueMm,
    unsupportedCells: overhangViolations({ occupancy, dims }, { buildDirection: subject.build, maxOverhangDeg: OVERHANG_DEG, toleranceCells: 1 }).count,
  }
}

/**
 * The area of downward faces past the overhang limit (a degree of slack), the plate's own face left out.
 *
 * @param {any[]} soups
 * @param {Vec3} build
 */
function overhangArea(soups, build) {
  let plate = Infinity
  const heightOf = (/** @type {Float64Array} */ p, /** @type {number} */ o) => p[o] * build[0] + p[o + 1] * build[1] + p[o + 2] * build[2]
  for (const soup of soups) for (let o = 0; o < soup.count * 9; o += 3) plate = Math.min(plate, heightOf(soup.positions, o))
  const limits = OVERHANG_PAST_DEG.map((deg) => Math.sin((deg * Math.PI) / 180))
  const areas = limits.map(() => 0)
  for (const soup of soups) {
    for (let t = 0; t < soup.count; t++) {
      const n = heightOf(soup.normals, 3 * t)
      if (-n <= limits[0]) continue
      const top = Math.max(heightOf(soup.positions, 9 * t), heightOf(soup.positions, 9 * t + 3), heightOf(soup.positions, 9 * t + 6))
      if (top > plate + 1e-6) for (const [i, limit] of limits.entries()) if (-n > limit) areas[i] += soup.areas[t]
    }
  }
  return areas
}

/**
 * The area of a body's surface lying exactly in each kept side's plane.
 *
 * @param {any[]} soups
 * @param {any[]} keep
 * @param {{ min: Vec3, max: Vec3 }} box
 */
function keptArea(soups, keep, box) {
  let area = 0
  for (const { side } of keep) {
    if (side === undefined) continue
    const axis = 'XYZ'.indexOf(side.at(-1))
    const at = side.startsWith('minus') ? box.min[axis] : box.max[axis]
    for (const soup of soups) {
      for (let t = 0; t < soup.count; t++) {
        const o = 9 * t + axis
        if ([o, o + 3, o + 6].every((p) => Math.abs(soup.positions[p] - at) < 1e-4)) area += soup.areas[t]
      }
    }
  }
  return area
}

/** @param {Float64Array | number[]} positions @param {Uint32Array | number[]} indices */
function solidOf(positions, indices) {
  const { geom3, poly3 } = geometries
  const polygons = []
  for (let t = 0; t < indices.length; t += 3) {
    polygons.push(poly3.create([0, 1, 2].map((c) => maths.vec3.fromValues(positions[3 * indices[t + c]], positions[3 * indices[t + c] + 1], positions[3 * indices[t + c] + 2]))))
  }
  return makeWatertight(geom3.create(polygons))
}

/** The design grid with its supports, loads and kept cells, as `lighten_part` sets it up. @param {Case} subject @param {any} geometry @param {number} designCells */
function setUp(subject, geometry, designCells) {
  let cut = voxelize(geometry, { cellCount: designCells, fitBox: true })
  if (cut.ok && cut.cellCount > LIMITS.lightenCells) cut = voxelize(geometry, { cellCount: designCells })
  if (!cut.ok) throw new Error(cut.reason)
  return problemOn(subject, cut.grid, 1)
}

/**
 * The original's faces under the kept, loaded and held regions, in the order `lighten_part` gives them.
 *
 * @param {Case} subject @param {any} geometry @param {VoxelGrid} grid
 */
function namedFacesOf(subject, geometry, grid) {
  const original = originalSurfaceOf(geometry)
  if (original === null) throw new Error('the original has no closed surface')
  const faces = [...subject.keep, ...subject.loads, ...subject.fixed].map((region) => {
    const nodes = regionNodes(gridModule, grid, region)
    if (region.side === undefined) return keptFaceOf(original, grid, { nodes, atMm: /** @type {Vec3} */ (region.atMm) })
    const [axis, sign] = SIDES[/** @type {keyof typeof SIDES} */ (region.side)]
    return keptFaceOf(original, grid, { nodes, side: { axis, sign } })
  })
  return { original, faces }
}

/** @param {Case} subject @param {VoxelGrid} grid @param {number} layers How many cells deep a kept face is kept. */
function problemOn(subject, grid, layers) {
  const supports = subject.fixed.map((region) => ({ nodes: regionNodes(gridModule, grid, region), label: 'held' }))
  const loads = subject.loads.map((region) => ({ nodes: regionNodes(gridModule, grid, region), forceN: region.forceN, label: 'load' }))
  const mark = (/** @type {Int32Array[]} */ lists) => {
    const node = new Uint8Array(grid.nodeCount)
    for (const list of lists) for (const n of list) node[n] = 1
    return Uint8Array.from({ length: grid.elementCount }, (_, e) => {
      for (let a = 0; a < 8; a++) if (node[grid.elementNodes[e * 8 + a]] === 1) return 1
      return 0
    })
  }
  const kept = mark(subject.keep.map((region) => regionNodes(gridModule, grid, region)))
  const passive = mark(loads.map((load) => load.nodes))
  for (let e = 0; e < passive.length; e++) passive[e] |= kept[e]
  // Deeper by growing over shared nodes, for cells finer than a wall.
  for (let layer = 1; layer < layers; layer++) {
    const node = new Uint8Array(grid.nodeCount)
    for (let e = 0; e < passive.length; e++) if (passive[e] === 1) for (let a = 0; a < 8; a++) node[grid.elementNodes[e * 8 + a]] = 1
    for (let e = 0; e < passive.length; e++) for (let a = 0; a < 8; a++) if (node[grid.elementNodes[e * 8 + a]] === 1) passive[e] = 1
  }
  return { grid, supports, loads, kept, passive, fraction: subject.fraction }
}

/**
 * A body that is already an extrusion along the cut's axis, with nothing kept across its ends, needs
 * only a slab of it one cell thick carrying its share of the load: the same outline from a small part
 * of the cells, so they can be much finer. `null` when the body is not one.
 *
 * @param {Case} subject @param {any} geometry @param {ReturnType<typeof setUp>} problem @param {Box} box
 * @param {AxisIndex} axis @param {number} cellMm
 */
function slabOf(subject, geometry, problem, box, axis, cellMm) {
  const plane = planeOf(problem.grid, problem.passive, axis)
  if (!plane.openLow || !plane.openHigh) return null
  const perColumn = new Int32Array(plane.plane.elementCount)
  for (const c of plane.column) perColumn[c] += 1
  if (perColumn.some((n) => n !== problem.grid.dims[axis])) return null
  const centre = /** @type {Vec3} */ ([0, 1, 2].map((a) => (box.max[a] + box.min[a]) / 2))
  const dims = /** @type {Vec3} */ ([0, 1, 2].map((a) => (a === axis ? 1 : Math.round((box.max[a] - box.min[a]) / cellMm))))
  const { occupancy } = scanOccupancy(soupsOf(geometry), centre, dims, cellMm)
  const grid = gridModule.createVoxelGrid({ originMm: /** @type {Vec3} */ (centre.map((c, a) => c - (dims[a] * cellMm) / 2)), cellSizeMm: cellMm, dims, occupancy })
  const onSlab = (/** @type {any} */ region) => (region.atMm === undefined ? region : { ...region, atMm: region.atMm.map((/** @type {number} */ p, /** @type {number} */ a) => (a === axis ? centre[a] : p)) })
  const share = cellMm / (box.max[axis] - box.min[axis])
  const slab = { ...subject, fixed: subject.fixed.map(onSlab), keep: subject.keep.map(onSlab), loads: subject.loads.map((l) => ({ ...onSlab(l), forceN: /** @type {Vec3} */ (l.forceN.map((f) => f * share)) })) }
  return problemOn(slab, grid, Math.ceil(MIN_MEMBER_MM / cellMm))
}

/** @param {string | null} cache @param {string} key @param {() => Promise<any>} make */
async function cached(cache, key, make) {
  if (cache === null) return make()
  const file = join(cache, `${createHash('sha1').update(key).digest('hex').slice(0, 16)}.json`)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const value = await make()
  mkdirSync(cache, { recursive: true })
  writeFileSync(file, JSON.stringify(value))
  return value
}

/**
 * @param {string} name
 * @param {{ cells: number[] | null, iterations: number, axes: string | null, designCells: number, slabMm: number, radiusMm: number, routes: string[], build: Vec3 | null, cache: string | null, slabIterations: number | null }} options
 */
async function runCase(name, options) {
  const subject = options.build === null ? CASES[name] : { ...CASES[name], build: options.build }
  const axes = /** @type {AxisIndex[]} */ (Array.from(options.axes ?? subject.axes, (letter) => AXIS_NAMES.indexOf(letter)))
  const original = evaluated(subject.records)
  const properties = massPropertiesOf(original)
  if (!properties.ok) throw new Error(properties.reason)
  const soups0 = soupsOf(original)
  /** @type {Box} */
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  for (const soup of soups0) {
    for (let p = 0; p < soup.count * 9; p++) {
      box.min[p % 3] = Math.min(box.min[p % 3], soup.positions[p])
      box.max[p % 3] = Math.max(box.max[p % 3], soup.positions[p])
    }
  }
  const problem = setUp(subject, original, options.designCells)
  const { grid } = problem
  const key = JSON.stringify([subject.records, subject.fixed, subject.loads, subject.keep, subject.fraction, subject.build, options.iterations, options.designCells])
  const timed = async (/** @type {() => Promise<any>} */ work) => {
    const start = performance.now()
    const value = await work()
    return { ...value, seconds: (performance.now() - start) / 1000 }
  }

  // The cells are in the key, so a result cached before them is not read.
  const free = await cached(options.cache, `free kept-faces ${grid.cellSizeMm} ${grid.dims} ${key}`, () =>
    timed(async () => {
      const { original: drawn, faces } = namedFacesOf(subject, original, grid)
      if (faces.some((face) => face.missedMm > 0)) return { error: 'a named face is thinner than a cell, which lighten_part refuses' }
      const outcome = await optimiseTopology(
        { grid, kept: problem.kept, loads: problem.loads, supports: problem.supports, material: { id: 'pla' }, volumeFraction: subject.fraction, buildDirection: subject.build, maxOverhangDeg: OVERHANG_DEG },
        { maxIterations: options.iterations },
      )
      if (!outcome.ok) return { error: outcome.reason }
      if (outcome.surface === null) return { error: 'no surface' }
      const landed = decimateTopologySurface(outcome, DECIMATION_TOLERANCE_CELLS * grid.cellSizeMm, axisMapsOf(drawn, grid, faces))
      const surface = /** @type {NonNullable<typeof landed.surface>} */ (landed.surface)
      // As the tool reports `keptFaces.worstMm`; the mesh there is stored in 32 bits.
      const stored = meshTreeOf(Float32Array.from(surface.positions), surface.indices)
      const printed = gridModule.createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: grid.dims, occupancy: Uint8Array.from(outcome.solid) })
      const keptOffMm = Math.max(0, ...faces.map((face) => keptFaceOffsetMm(face, drawn, stored, grid, printed) ?? 0))
      const own = await toolStress(subject, problem, outcome.solid)
      return {
        solid: Array.from(outcome.solid),
        positions: Array.from(surface.positions),
        indices: Array.from(surface.indices),
        trianglesBefore: landed.decimation?.trianglesBefore,
        keptOffMm,
        iterations: outcome.iterations,
        reportedPeak: own,
      }
    }),
  )

  /** @type {any[]} */
  const rows = []
  const cells = options.cells ?? subject.cells
  const measure = async (/** @type {string} */ body, /** @type {any} */ geometry, /** @type {Record<string, any>} */ extra, on = cells) => {
    const soups = soupsOf(geometry)
    const mass = massPropertiesOf(geometry)
    if (!mass.ok) throw new Error(mass.reason)
    const stress = await Promise.all(on.map((cellMm) => (body === 'mesh' || body === 'original' ? cached(options.cache, `stress ${body} ${cellMm} ${key}`, () => stressOf(subject, soups, box, cellMm)) : stressOf(subject, soups, box, cellMm))))
    rows.push({
      body,
      ...extra,
      triangles: soups.reduce((sum, soup) => sum + soup.count, 0),
      massG: mass.volumeMm3 * PLA_G_PER_MM3,
      overhangMm2: overhangArea(soups, subject.build),
      keptMm2: keptArea(soups, subject.keep, box),
      stress,
    })
    return mass.volumeMm3
  }
  // The drawn body is context, not a contender, and has the most cells: the first lattice is enough.
  await measure('original', original, { features: subject.records.length }, cells.slice(0, 1))
  let targetVolume = subject.fraction * properties.volumeMm3
  if (free.error !== undefined) rows.push({ body: 'mesh', error: free.error })
  else targetVolume = await measure('mesh', solidOf(free.positions, free.indices), { features: 0, seconds: free.seconds, iterations: free.iterations, reportedPeak: free.reportedPeak, keptOffMm: free.keptOffMm })

  const fitted = async (/** @type {string} */ body, /** @type {ReturnType<typeof setUp>} */ on, /** @type {() => Promise<any>} */ make) => {
    // The shipped optimiser gives an outline, for the shipped fit; this file's own give fields, for its own.
    try {
      const made = await make()
      const start = performance.now()
      const result = made.outline === undefined ? fit(subject, on, made.fields, targetVolume, box) : await shippedFit(subject, original, made.outline, targetVolume, box)
      const fitSeconds = (performance.now() - start) / 1000
      const pockets = result.cuts.flatMap((cut) => cut.pockets)
      await measure(body, result.geometry, {
        features: result.records.length,
        added: result.records.length - subject.records.length,
        pockets: pockets.length,
        points: pockets.reduce((sum, pocket) => sum + pocket.pointsMm.length, 0),
        level: result.level,
        openLevels: result.openLevels,
        ownMassG: result.ownVolumeMm3 * PLA_G_PER_MM3,
        seconds: made.seconds,
        fitSeconds,
        iterations: made.iterations,
        greyPercent: made.greyPercent,
        edit: editCheck(result.records, subject, box),
        records: result.records,
      })
    } catch (error) {
      rows.push({ body, error: error instanceof Error ? error.message : String(error) })
    }
  }
  if (free.error === undefined && options.routes.includes('project')) {
    for (const axis of axes) {
      await fitted(`project-${AXIS_NAMES[axis]}`, problem, async () => ({ fields: [{ axis, field: projection(problem, free.solid, axis) }], seconds: free.seconds }))
    }
  }
  const letters = axes.map((axis) => AXIS_NAMES[axis]).join('')
  const cutOn = (/** @type {string} */ body, /** @type {ReturnType<typeof setUp>} */ on) =>
    fitted(body, on, () =>
      cached(options.cache, `${body} ${axes} ${on.grid.cellSizeMm} ${options.radiusMm} ${key}`, () =>
        timed(() => optimiseCuts(on, { axes, iterations: options.iterations, build: subject.build, radiusMm: options.radiusMm })),
      ),
    )
  if (options.routes.includes('pockets')) await cutOn(`pockets-${letters}`, problem)
  const slab = axes.length === 1 && options.routes.includes('slab') ? slabOf(subject, original, problem, box, axes[0], options.slabMm) : null
  if (slab !== null) {
    await fitted(`slab-${letters}`, slab, () =>
      cached(options.cache, `shipped cuts outline ${axes} ${options.slabMm} ${options.slabIterations} ${JSON.stringify(CUT_SETTINGS)} ${key}`, () =>
        timed(() => shippedCuts(subject, original, box, axes[0], options.slabMm, options.slabIterations)),
      ),
    )
  }
  // How far the free layout is from straight-through cuts: the share of its free cells that differ from
  // the rest of their column, along each axis (0 %: already an extrusion).
  const straight = free.error !== undefined ? undefined : AXIS_NAMES.map((_, axis) => {
    const { passive } = problem
    const plane = planeOf(grid, passive, /** @type {AxisIndex} */ (axis))
    const solid = new Float64Array(plane.plane.elementCount)
    const all = new Float64Array(solid.length)
    for (let e = 0; e < grid.elementCount; e++) {
      if (passive[e] === 1) continue
      solid[plane.column[e]] += free.solid[grid.elementCell[e]]
      all[plane.column[e]] += 1
    }
    let differ = 0
    let total = 0
    for (let c = 0; c < all.length; c++) {
      differ += Math.min(solid[c], all[c] - solid[c])
      total += all[c]
    }
    return (100 * differ) / total
  })
  return { name, what: subject.what, straight, designCellMm: grid.cellSizeMm, designCells: grid.elementCount, rows }
}

/** The peak `lighten_part` reports today: solveStatic on the optimiser's own solid cells. @param {Case} subject @param {ReturnType<typeof setUp>} problem @param {Uint8Array} solid */
async function toolStress(subject, problem, solid) {
  const { grid } = problem
  const printed = gridModule.createVoxelGrid({ originMm: grid.originMm, cellSizeMm: grid.cellSizeMm, dims: grid.dims, occupancy: Uint8Array.from(solid) })
  const moved = (/** @type {Int32Array} */ nodes) => Int32Array.from(Array.from(nodes, (n) => printed.nodeOfLattice[grid.latticeOfNode[n]]).filter((n) => n >= 0))
  const solved = await solveStatic({
    grid: printed,
    material: { id: 'pla' },
    supports: problem.supports.map((s) => ({ ...s, nodes: moved(s.nodes) })),
    loads: problem.loads.map((l) => ({ ...l, nodes: moved(l.nodes) })),
    buildDirection: subject.build,
  })
  return solved.ok ? solved.result.peak.vonMises.valueMpa : null
}

/** The free layout's mean over each column's free cells. @param {ReturnType<typeof setUp>} problem @param {number[]} solid @param {AxisIndex} axis */
function projection(problem, solid, axis) {
  const { grid, passive } = problem
  const plane = planeOf(grid, passive, axis)
  const sum = new Float64Array(plane.plane.elementCount)
  const count = new Float64Array(sum.length)
  for (let e = 0; e < grid.elementCount; e++) {
    if (passive[e] === 1) continue
    sum[plane.column[e]] += solid[grid.elementCell[e]]
    count[plane.column[e]] += 1
  }
  return Array.from(sum, (s, c) => (count[c] === 0 ? 1 : s / count[c]))
}

/**
 * Is it editable? Move the largest closed pocket 0.5 mm in its sketch and evaluate again: one closed
 * body, the kept faces unchanged.
 *
 * @param {any[]} records
 * @param {Case} subject
 * @param {{ min: Vec3, max: Vec3 }} box
 */
function editCheck(records, subject, box) {
  const edited = structuredClone(records)
  const sketch = edited.find((record) => record.op === 'primitive.sketch')
  if (sketch === undefined) return 'nothing to edit'
  const profiles = sketch.params.slices[0].profiles
  const largest = profiles.reduce((/** @type {any} */ a, /** @type {any} */ b) => (areaOf(b.pointsMm) > areaOf(a.pointsMm) ? b : a))
  for (const point of largest.pointsMm) point[0] += 0.5
  try {
    const geometry = evaluated(edited)
    const mass = massPropertiesOf(geometry)
    if (!mass.ok) return mass.reason
    const before = keptArea(soupsOf(evaluated(records)), subject.keep, box)
    const after = keptArea(soupsOf(geometry), subject.keep, box)
    return Math.abs(after - before) < 1e-6 ? 'ok' : `kept faces moved by ${(after - before).toFixed(2)} mm²`
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

// ---- the command line --------------------------------------------------------------------------

/** @param {string} flag @param {string | null} fallback */
function flagOf(flag, fallback) {
  const at = process.argv.indexOf(`--${flag}`)
  return at < 0 ? fallback : process.argv[at + 1]
}

const fixed = (/** @type {number | undefined} */ value, /** @type {number} */ digits) => (value === undefined || value === null ? '' : value.toFixed(digits))

/** @param {any} report */
function print(report) {
  console.log(`\n## ${report.name}\n\n${report.what}. Design cells: ${report.designCells} of ${report.designCellMm.toFixed(2)} mm.\n`)
  console.log('| body | features | pockets / points | mass g | level | lattice mm | cells | peak MPa | clear MPa | p99.9 MPa | across layers MPa | moves mm | overhang mm² / cells | kept faces mm² | optimise s |')
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
  for (const row of report.rows) {
    if (row.error !== undefined) {
      console.log(`| ${row.body} | **refused or failed**: ${row.error} |`)
      continue
    }
    for (const [i, s] of row.stress.entries()) {
      const head = i > 0 ? '| | | | | ' : `| ${row.body} | ${row.features}${row.added === undefined ? '' : ` (+${row.added})`} | ${row.pockets === undefined ? '' : `${row.pockets} / ${row.points}`} | ${fixed(row.massG, 2)}${row.ownMassG === undefined ? '' : ` (own ${fixed(row.ownMassG, 2)})`} | ${fixed(row.level, 3)} `
      if (s.error !== undefined) console.log(`${head}| ${s.cellMm} | **${s.error}** |`)
      else
        console.log(
          `${head}| ${s.cellMm} | ${s.cells}${s.pieces > 1 ? ` in ${s.pieces} pieces` : ''} | ${fixed(s.peak, 2)} | ${fixed(s.clear, 2)} | ${fixed(s.p999, 2)} | ${fixed(s.layer, 2)} | ${fixed(s.movesMm, 3)} | ${row.overhangMm2.map((/** @type {number} */ a) => a.toFixed(0)).join(', ')} / ${s.unsupportedCells} | ${fixed(row.keptMm2, 1)} | ${i === 0 ? fixed(row.seconds, 1) : ''} |`,
        )
    }
  }
  if (report.straight !== undefined) console.log(`\nThe free layout’s cells that differ from their column: ${report.straight.map((/** @type {number} */ s, /** @type {number} */ a) => `${s.toFixed(0)} % along ${AXIS_NAMES[a]}`).join(', ')}.`)
  for (const row of report.rows) {
    if (row.reportedPeak !== undefined) console.log(`\n${row.body}: lighten_part itself reports ${fixed(row.reportedPeak, 2)} MPa (the optimiser's own cells). Its held, loaded and kept faces are within ${fixed(row.keptOffMm, 4)} mm of the original's.`)
    if (row.edit !== undefined) console.log(`\n${row.body}: a pocket moved 0.5 mm and evaluated again: ${row.edit}. Fitted in ${fixed(row.fitSeconds, 1)} s; ${row.openLevels} trial${row.openLevels === 1 ? '' : 's'} came out of the boolean open.`)
  }
}

async function main() {
  const asked = flagOf('case', 'block,block-long,bracket') ?? ''
  const names = asked === 'all' ? Object.keys(CASES) : asked.split(',')
  for (const name of names) if (CASES[name] === undefined) throw new Error(`no case ${name}: ${Object.keys(CASES).join(', ')}, or all`)
  const cells = flagOf('cells', null)
  const json = flagOf('json', null)
  /** @type {any[]} */
  let reports
  if (names.length === 1) {
    reports = [
      await runCase(names[0], {
        cells: cells === null ? null : cells.split(',').map(Number),
        iterations: Number(flagOf('iterations', '80')),
        axes: flagOf('axes', null),
        designCells: Number(flagOf('design-cells', '3000')),
        slabMm: Number(flagOf('slab-cell', String(5 / 6))),
        radiusMm: Number(flagOf('radius', '2.5')),
        routes: (flagOf('routes', 'project,pockets,slab') ?? '').split(','),
        build: /** @type {Vec3 | null} */ (flagOf('build', null)?.split(',').map(Number) ?? null),
        cache: flagOf('cache', null),
        slabIterations: flagOf('slab-iterations', null) === null ? null : Number(flagOf('slab-iterations', null)),
      }),
    ]
  } else {
    // One process a case: they share nothing.
    const passed = process.argv.slice(2).filter((_, i, all) => !['--case', '--json', '--jobs'].includes(all[i]) && !['--case', '--json', '--jobs'].includes(all[i - 1]))
    reports = new Array(names.length)
    let next = 0
    const jobs = Math.max(1, Number(flagOf('jobs', '4')))
    const worker = async () => {
      while (next < names.length) {
        const i = next++
        const out = join(tmpdir(), `lighten-as-features-${process.pid}-${i}.json`)
        const code = await new Promise((resolve) => {
          spawn(process.execPath, [fileURLToPath(import.meta.url), '--case', names[i], '--json', out, '--quiet', ...passed], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', resolve)
        })
        if (code !== 0) throw new Error(`case ${names[i]} failed`)
        reports[i] = JSON.parse(readFileSync(out, 'utf8'))[0]
        rmSync(out)
      }
    }
    await Promise.all(Array.from({ length: jobs }, worker))
  }
  if (json !== null) writeFileSync(json, JSON.stringify(reports, null, 1))
  if (process.argv.includes('--quiet')) return
  console.log(`# lighten-as-features, ${new Date().toISOString().slice(0, 10)}, Node ${process.version}, ${cpus()[0].model}, load ${loadavg()[0].toFixed(1)}`)
  for (const report of reports) print(report)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
