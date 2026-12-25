// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How long the stress-analysis linear solve takes (`TODO/FIND-core-139`): Jacobi-preconditioned
 * conjugate gradient (`src/core/analysis/linalg/pcg.js`) on systems of about 100,000 unknowns. The
 * target is under 10 s on the reference laptop and a phone.
 *
 * Cases, each generated from the parameters below (no fixture files):
 *
 * - `laplace` — the 7-point Laplacian on a 47³ grid (103,823 unknowns), assembled as CSR. The
 *   textbook case, and a lower bound: 7 entries a row and one unknown per node.
 * - `cube-csr` / `cube-free` — a voxel cube of 32³ linear-elastic hex8 elements, clamped on one face
 *   and pulled on the opposite one (104,544 unknowns). The system a voxel stress analysis solves:
 *   3 unknowns a node, up to 81 entries a row. `-csr` assembles it from triplets; `-free` never
 *   assembles it, and applies K·x element by element from the one 24 × 24 element stiffness every
 *   voxel shares (the matrix-free route the task names).
 * - `beam-csr` / `beam-free` — a 99 × 17 × 17-element cantilever (96,228 unknowns), clamped at one end
 *   and loaded sideways at the other: a slender part, the badly conditioned case (a shelf bracket).
 *
 * - `fem-cantilever` (`TODO/FIND-core-141`) — the real solver, `solveBlock` from
 *   `src/core/analysis/fem/solveStatic.js`, end to end (element, matrix-free operator, solve, stress)
 *   on a 100 × 10 × 10 mm cantilever at voxelize's default mesh: 140 × 14 × 14 cells, 94,500 unknowns.
 *   Its element is the incompatible-modes hex8, not the one below. Reports the tip deflection's error
 *   against Euler–Bernoulli beside the time.
 *
 * - `fem-modal-bracket` (`TODO/perf-011`): the docs' L-bracket (a 40 × 20 × 4 mm arm and a 4 × 20 × 34 mm
 *   plate) as the Analyse panel's Vibration solves it: `voxelize` at 8,000 cells asked, held at −X, six modes.
 *   `fem-modal-bracket-cg` is the same without the factored stiffness, as it was before perf-011: it takes
 *   several minutes, so it runs only when named with `--case`.
 * - `fem-modal-box` and `fem-modal-tube` (`TODO/perf-012`): the same solve on a 60 × 40 × 30 mm box with
 *   2 mm walls, open at the top (the cut refines to 15,744 cells) and open at both ends (38,880 cells).
 *
 * **Preconditioners** (`TODO/perf-013`): `--preconditioners node|chromium|firefox|webkit` solves one part three ways
 * instead of the cases above: `multigrid` (`fem/multigrid.js`, what ships), `jacobi` (what shipped before) and `ldl` (the
 * stiffness factored, `fem/factorStiffness.js`). The part is a 60 × 30 × 20 mm block with straight round holes, 77,184
 * cells at the default 0.625 mm, held at one end and pushed down at the other: the size and the kind of part Lighten's
 * stress checks solve. In a browser the modules are served as they are and run on the page. `--with` picks the ways,
 * `--cell` the cell size (it must divide 60, 30 and 20), `--max-factor-mib` refuses a larger factor (its size is counted
 * before it is allocated).
 *
 * The element is a standard trilinear hex8 with 2 × 2 × 2 Gauss points, E = 3,500 MPa, ν = 0.35
 * (PLA-like), 1 mm voxels. It lives here, not in `src/`: the voxel mesh itself is a later task's.
 *
 * Usage: node bench/analysis-solve.mjs [--case laplace,cube-csr,...] [--runs 1] [--write]
 *   `--write` saves `bench/results/<date>-core-139.md`.
 *        node bench/analysis-solve.mjs --preconditioners chromium [--with multigrid,jacobi,ldl] [--cell 0.625] [--runs 1]
 *   [--max-factor-mib 512]
 *
 * Plain Node, no browser but for `--preconditioners`. The solver modules are the ones a worker would load.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { cpus, loadavg, totalmem } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import modeling from '@jscad/modeling'

import { csrFromTriplets, csrOperator } from '../src/core/analysis/linalg/csr.js'
import { norm2 } from '../src/core/analysis/linalg/dense.js'
import { solveBlock } from '../src/core/analysis/fem/solveStatic.js'
import { solveModal, solveModalBlock } from '../src/core/analysis/fem/solveModal.js'
import { voxelize } from '../src/core/analysis/mesh/voxelize.js'
import { solvePcg } from '../src/core/analysis/linalg/pcg.js'

const TOLERANCE = 1e-8

/**
 * The 24 × 24 stiffness of a cubic hex8 element of side h, row-major; dof 3a + d is node a's
 * displacement along axis d, node a = ix + 2·iy + 4·iz.
 *
 * @param {number} h Side, mm.
 * @param {number} e Young's modulus, MPa.
 * @param {number} nu Poisson's ratio.
 * @returns {Float64Array}
 */
export function hex8Stiffness(h, e, nu) {
  const lambda = (e * nu) / ((1 + nu) * (1 - 2 * nu))
  const mu = e / (2 * (1 + nu))
  const d = [
    [lambda + 2 * mu, lambda, lambda, 0, 0, 0],
    [lambda, lambda + 2 * mu, lambda, 0, 0, 0],
    [lambda, lambda, lambda + 2 * mu, 0, 0, 0],
    [0, 0, 0, mu, 0, 0],
    [0, 0, 0, 0, mu, 0],
    [0, 0, 0, 0, 0, mu],
  ]
  const g = 1 / Math.sqrt(3)
  const detJ = (h / 2) ** 3
  const k = new Float64Array(24 * 24)
  for (const gx of [-g, g]) for (const gy of [-g, g]) for (const gz of [-g, g]) {
    /** @type {number[][]} 6 × 24 */
    const b = Array.from({ length: 6 }, () => new Array(24).fill(0))
    for (let a = 0; a < 8; a++) {
      const sx = (a & 1) ? 1 : -1, sy = (a & 2) ? 1 : -1, sz = (a & 4) ? 1 : -1
      const dx = (sx * (1 + sy * gy) * (1 + sz * gz)) / 8 * (2 / h)
      const dy = (sy * (1 + sx * gx) * (1 + sz * gz)) / 8 * (2 / h)
      const dz = (sz * (1 + sx * gx) * (1 + sy * gy)) / 8 * (2 / h)
      const c = 3 * a
      b[0][c] = dx; b[1][c + 1] = dy; b[2][c + 2] = dz
      b[3][c] = dy; b[3][c + 1] = dx
      b[4][c + 1] = dz; b[4][c + 2] = dy
      b[5][c] = dz; b[5][c + 2] = dx
    }
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
      let s = 0
      for (let p = 0; p < 6; p++) {
        if (b[p][i] === 0) continue
        let dbj = 0
        for (let q = 0; q < 6; q++) dbj += d[p][q] * b[q][j]
        s += b[p][i] * dbj
      }
      k[i * 24 + j] += s * detJ
    }
  }
  return k
}

/**
 * A box of nx × ny × nz voxels, clamped on the x = 0 face, with a total force F on the x = max face
 * spread over its nodes.
 *
 * @param {number} nx @param {number} ny @param {number} nz
 * @param {[number, number, number]} force Total load, N.
 */
function voxelBox(nx, ny, nz, force) {
  const px = nx + 1, py = ny + 1, pz = nz + 1
  const node = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => i + px * (j + py * k)
  const equation = new Int32Array(px * py * pz * 3).fill(-1)
  let unknowns = 0
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 1; i < px; i++) {
    for (let d = 0; d < 3; d++) equation[3 * node(i, j, k) + d] = unknowns++
  }
  const elements = nx * ny * nz
  const dofs = new Int32Array(elements * 24)
  let e = 0
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, e++) {
    for (let a = 0; a < 8; a++) {
      const n = node(i + (a & 1), j + ((a >> 1) & 1), k + ((a >> 2) & 1))
      for (let d = 0; d < 3; d++) dofs[e * 24 + 3 * a + d] = equation[3 * n + d]
    }
  }
  const b = new Float64Array(unknowns)
  const faceNodes = py * pz
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) {
    for (let d = 0; d < 3; d++) b[equation[3 * node(nx, j, k) + d]] += force[d] / faceNodes
  }
  return { unknowns, elements, dofs, b }
}

/**
 * @param {{ unknowns: number, elements: number, dofs: Int32Array }} mesh
 * @param {Float64Array} ke
 */
function assembleVoxels(mesh, ke) {
  const capacity = mesh.elements * 576
  const rows = new Int32Array(capacity), cols = new Int32Array(capacity), vals = new Float64Array(capacity)
  let t = 0
  for (let e = 0; e < mesh.elements; e++) {
    const base = e * 24
    for (let i = 0; i < 24; i++) {
      const r = mesh.dofs[base + i]
      if (r < 0) continue
      for (let j = 0; j < 24; j++) {
        const c = mesh.dofs[base + j]
        if (c < 0) continue
        rows[t] = r; cols[t] = c; vals[t] = ke[i * 24 + j]; t++
      }
    }
  }
  return { triplets: t, matrix: csrFromTriplets(mesh.unknowns, mesh.unknowns, rows.subarray(0, t), cols.subarray(0, t), vals.subarray(0, t)) }
}

/**
 * K·x without assembling K: every voxel shares `ke`.
 *
 * @param {{ unknowns: number, elements: number, dofs: Int32Array }} mesh
 * @param {Float64Array} ke
 * @returns {import('../src/core/analysis/linalg/dense.js').LinearOperator}
 */
function matrixFreeVoxels(mesh, ke) {
  const local = new Float64Array(24)
  const { dofs, elements, unknowns } = mesh
  return {
    size: unknowns,
    apply(x, out) {
      out.fill(0)
      for (let e = 0; e < elements; e++) {
        const base = e * 24
        for (let j = 0; j < 24; j++) { const c = dofs[base + j]; local[j] = c < 0 ? 0 : x[c] }
        for (let i = 0; i < 24; i++) {
          const r = dofs[base + i]
          if (r < 0) continue
          let s = 0
          const row = i * 24
          for (let j = 0; j < 24; j++) s += ke[row + j] * local[j]
          out[r] += s
        }
      }
    },
    diagonal() {
      const d = new Float64Array(unknowns)
      for (let e = 0; e < elements; e++) {
        for (let i = 0; i < 24; i++) { const r = dofs[e * 24 + i]; if (r >= 0) d[r] += ke[i * 24 + i] }
      }
      return d
    },
  }
}

/** @param {number} m */
function laplace3d(m) {
  const n = m ** 3
  const capacity = n * 7
  const rows = new Int32Array(capacity), cols = new Int32Array(capacity), vals = new Float64Array(capacity)
  let t = 0
  const at = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => i + m * (j + m * k)
  for (let k = 0; k < m; k++) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const r = at(i, j, k)
    rows[t] = r; cols[t] = r; vals[t] = 6; t++
    for (const [a, b, c] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
      if (a < 0 || b < 0 || c < 0 || a >= m || b >= m || c >= m) continue
      rows[t] = r; cols[t] = at(a, b, c); vals[t] = -1; t++
    }
  }
  const b = new Float64Array(n).fill(1)
  return { triplets: t, matrix: csrFromTriplets(n, n, rows.subarray(0, t), cols.subarray(0, t), vals.subarray(0, t)), b }
}

const KE = hex8Stiffness(1, 3500, 0.35)

/** The real solver's case: not a bare operator, so `main` runs it through `solveBlock` instead. */
const FEM_CASE = 'fem-cantilever'

/** The modal solver's case: `solveModalBlock` end to end on a small cantilever, its first frequency against Euler–Bernoulli. */
const MODAL_CASE = 'fem-modal-cantilever'

/** @returns {Promise<string>} One table row. */
async function femCantilever(/** @type {number} */ runs) {
  const E = 3500
  const input = {
    sizeMm: /** @type {[number, number, number]} */ ([100, 10, 10]),
    cellSizeMm: 10 / 14,
    material: { modulusMpa: E, poissonRatio: 0.35 },
    supports: [{ face: /** @type {const} */ ('minusX') }],
    loads: [{ face: /** @type {const} */ ('plusX'), forceN: /** @type {[number, number, number]} */ ([0, 0, -20]) }],
    tolerance: TOLERANCE,
  }
  /** @type {number[]} */
  const seconds = []
  let t0 = performance.now()
  const last = await solveBlock(input)
  seconds.push((performance.now() - t0) / 1000)
  for (let run = 1; run < runs; run++) {
    t0 = performance.now()
    await solveBlock(input)
    seconds.push((performance.now() - t0) / 1000)
  }
  if (!last.ok) return `| ${FEM_CASE} | — | — | — | — | — | — | refused: ${last.reason} | — | |`
  const exact = (20 * 100 ** 3) / (3 * E * ((10 * 10 ** 3) / 12))
  const tip = -last.result.faces.plusX.meanDisplacementMm.z
  const mid = median(seconds)
  const iterations = last.result.iterations
  return `| ${FEM_CASE} | ${last.unknowns.toLocaleString('en')} | (in solve) | ${iterations} | ${mid.toFixed(2)} [${Math.min(...seconds).toFixed(2)}–${Math.max(...seconds).toFixed(2)}] | ${((mid * 1000) / Math.max(1, iterations)).toFixed(2)} | ${last.result.relativeResidual.toExponential(1)} | converged | ${mid < 10 ? 'yes' : 'no'} | ${last.elementCount.toLocaleString('en')} cells, incompatible-modes hex8, whole solve incl. stress; tip ${((tip / exact - 1) * 100).toFixed(2)} % from Euler–Bernoulli |`
}

/** @returns {Promise<string>} One table row: the first bending frequency of a 100 × 10 × 10 mm PLA cantilever in 2.5 mm cells. */
async function femModalCantilever(/** @type {number} */ runs) {
  const input = {
    sizeMm: /** @type {[number, number, number]} */ ([100, 10, 10]),
    cellSizeMm: 2.5,
    material: { modulusMpa: 3250, poissonRatio: 0.35, densityTonnePerMm3: 1.24e-9 },
    supports: [{ face: /** @type {const} */ ('minusX') }],
    modeCount: 3,
  }
  /** @type {number[]} */
  const seconds = []
  let last = await (async () => { const t0 = performance.now(); const r = await solveModalBlock(input); seconds.push((performance.now() - t0) / 1000); return r })()
  for (let run = 1; run < runs; run++) {
    const t0 = performance.now()
    last = await solveModalBlock(input)
    seconds.push((performance.now() - t0) / 1000)
  }
  if (!last.ok) return `| ${MODAL_CASE} | — | — | — | — | — | — | refused: ${last.reason} | — | |`
  const exact = (1.87510407 ** 2 / (2 * Math.PI)) * Math.sqrt((3250 * (10 * 10 ** 3) / 12) / (1.24e-9 * 100 * 100 ** 4))
  const f1 = last.result.modes[0].frequencyHz
  const mid = median(seconds)
  return `| ${MODAL_CASE} | ${last.unknowns.toLocaleString('en')} | (in solve) | — | ${mid.toFixed(2)} [${Math.min(...seconds).toFixed(2)}–${Math.max(...seconds).toFixed(2)}] | — | — | first frequency ${f1.toFixed(2)} Hz | ${mid < 10 ? 'yes' : 'no'} | ${((f1 / exact - 1) * 100).toFixed(2)} % from Euler–Bernoulli ${exact.toFixed(2)} Hz |`
}

/** The thin parts Vibration is timed on. */
const thinPart = {
  bracket: () =>
    modeling.booleans.union(
      modeling.primitives.cuboid({ size: [40, 20, 4], center: [0, 0, 2] }),
      modeling.primitives.cuboid({ size: [4, 20, 34], center: [-18, 0, 17] }),
    ),
  /** 60 × 40 × 30 mm, 2 mm walls and floor. */
  box: () =>
    modeling.booleans.subtract(
      modeling.primitives.cuboid({ size: [60, 40, 30], center: [0, 0, 15] }),
      modeling.primitives.cuboid({ size: [56, 36, 30], center: [0, 0, 17] }),
    ),
  /** The same with no floor. */
  tube: () =>
    modeling.booleans.subtract(
      modeling.primitives.cuboid({ size: [60, 40, 30], center: [0, 0, 15] }),
      modeling.primitives.cuboid({ size: [56, 36, 40], center: [0, 0, 15] }),
    ),
}

/** Each thin case's part, and the options that tell the bracket's two apart. */
const THIN_CASES = /** @type {Record<string, { part: keyof typeof thinPart, options: import('../src/core/analysis/fem/solveModal.js').ModalOptions }>} */ ({
  'fem-modal-bracket': { part: 'bracket', options: {} },
  'fem-modal-bracket-cg': { part: 'bracket', options: { maxFactorBytes: 0 } },
  'fem-modal-box': { part: 'box', options: {} },
  'fem-modal-tube': { part: 'tube', options: {} },
})

/** @returns {Promise<string>} One table row. */
async function femModalThin(/** @type {string} */ name, /** @type {number} */ runs) {
  const { part, options } = THIN_CASES[name]
  const body = thinPart[part]()
  const t0 = performance.now()
  const cut = voxelize(body, { cellCount: 8000 })
  const cutMs = performance.now() - t0
  if (!cut.ok) return `| ${name} | — | — | — | — | — | — | refused: ${cut.reason} | — | |`
  const { grid } = cut
  const px = grid.dims[0] + 1
  const nodes = Array.from({ length: grid.nodeCount }, (_, n) => n).filter((n) => grid.latticeOfNode[n] % px === 0)
  /** @type {number[]} */
  const seconds = []
  let last
  for (let run = 0; run < runs; run++) {
    const start = performance.now()
    last = await solveModal({ grid, material: { id: 'pla' }, supports: [{ nodes }], modeCount: 6 }, options)
    seconds.push((performance.now() - start) / 1000)
  }
  if (!last?.ok) return `| ${name} | — | — | — | — | — | — | refused: ${last?.reason} | — | |`
  const { iterations, solves, steps, modes } = last.result
  const mid = median(seconds)
  return `| ${name} | ${last.unknowns.toLocaleString('en')} | ${cutMs.toFixed(0)} | ${iterations} | ${mid.toFixed(2)} [${Math.min(...seconds).toFixed(2)}–${Math.max(...seconds).toFixed(2)}] | ${((mid * 1000) / Math.max(1, iterations)).toFixed(2)} | — | first frequency ${modes[0].frequencyHz.toFixed(2)} Hz | ${mid < 10 ? 'yes' : 'no'} | ${grid.elementCount.toLocaleString('en')} cells, ${steps} subspace steps, ${solves} solves, ${(iterations / solves).toFixed(1)} iterations a solve |`
}

/** @type {Record<string, () => { unknowns: number, op: any, b: Float64Array, assemblyMs: number, note: string }>} */
const CASES = {
  laplace() {
    const t0 = performance.now()
    const { matrix, b, triplets } = laplace3d(47)
    return { unknowns: matrix.rows, op: csrOperator(matrix), b, assemblyMs: performance.now() - t0, note: `${triplets.toLocaleString('en')} triplets, ${matrix.values.length.toLocaleString('en')} stored` }
  },
  'cube-csr'() {
    const t0 = performance.now()
    const mesh = voxelBox(32, 32, 32, [1000, 0, 0])
    const { matrix, triplets } = assembleVoxels(mesh, KE)
    return { unknowns: mesh.unknowns, op: csrOperator(matrix), b: mesh.b, assemblyMs: performance.now() - t0, note: `${triplets.toLocaleString('en')} triplets, ${matrix.values.length.toLocaleString('en')} stored` }
  },
  'cube-free'() {
    const t0 = performance.now()
    const mesh = voxelBox(32, 32, 32, [1000, 0, 0])
    return { unknowns: mesh.unknowns, op: matrixFreeVoxels(mesh, KE), b: mesh.b, assemblyMs: performance.now() - t0, note: `${mesh.elements.toLocaleString('en')} elements, matrix-free` }
  },
  'beam-csr'() {
    const t0 = performance.now()
    const mesh = voxelBox(99, 17, 17, [0, 0, -100])
    const { matrix, triplets } = assembleVoxels(mesh, KE)
    return { unknowns: mesh.unknowns, op: csrOperator(matrix), b: mesh.b, assemblyMs: performance.now() - t0, note: `${triplets.toLocaleString('en')} triplets, ${matrix.values.length.toLocaleString('en')} stored` }
  },
  'beam-free'() {
    const t0 = performance.now()
    const mesh = voxelBox(99, 17, 17, [0, 0, -100])
    return { unknowns: mesh.unknowns, op: matrixFreeVoxels(mesh, KE), b: mesh.b, assemblyMs: performance.now() - t0, note: `${mesh.elements.toLocaleString('en')} elements, matrix-free` }
  },
}

/** @param {string[]} argv */
function parseArgs(argv) {
  const out = { cases: [...Object.keys(CASES), FEM_CASE, MODAL_CASE, 'fem-modal-bracket', 'fem-modal-box', 'fem-modal-tube'], runs: 1, write: false, where: /** @type {string | null} */ (null), ways: ['multigrid', 'jacobi', 'ldl'], cell: 0.625, maxFactorMib: 512 }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--case') out.cases = argv[++i].split(',')
    else if (argv[i] === '--runs') out.runs = Math.max(1, Number(argv[++i]))
    else if (argv[i] === '--write') out.write = true
    else if (argv[i] === '--preconditioners') out.where = argv[++i]
    else if (argv[i] === '--with') out.ways = argv[++i].split(',')
    else if (argv[i] === '--cell') out.cell = Number(argv[++i])
    else if (argv[i] === '--max-factor-mib') out.maxFactorMib = Number(argv[++i])
  }
  return out
}

/** @param {number[]} values */
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1]

/**
 * One pocketed part, solved each way. Runs in Node or on a browser page, so it closes over nothing.
 *
 * @param {{ base: string, cellSizeMm: number, ways: string[], runs: number, maxFactorBytes: number }} options `base` is `src/core/analysis/`.
 */
async function solveEachWay({ base, cellSizeMm, ways, runs, maxFactorBytes }) {
  const { blockGrid } = await import(`${base}fem/solveStatic.js`)
  const { assembleOperator, distributeForce } = await import(`${base}fem/assemble.js`)
  const { hex8Stiffness: elementOf } = await import(`${base}fem/hex8.js`)
  const { factorStiffness } = await import(`${base}fem/factorStiffness.js`)
  const { createMultigrid } = await import(`${base}fem/multigrid.js`)
  const { solvePcg: solve } = await import(`${base}linalg/pcg.js`)
  const holes = []
  for (let x = 6; x < 60; x += 12) for (let y = 5; y < 30; y += 10) holes.push({ centreMm: [x, y], diameterMm: 8.5 })
  const { grid, nodesOf } = blockGrid({ sizeMm: [60, 30, 20], cellSizeMm, holes })
  const held = new Uint8Array(grid.nodeCount * 3)
  for (const node of nodesOf('minusX')) held.fill(1, 3 * node, 3 * node + 3)
  const force = new Float64Array(grid.nodeCount * 3)
  distributeForce(grid, nodesOf('plusX'), [0, -222.4, 0], force)
  const ke = elementOf(cellSizeMm, 3250, 0.35, {})
  const operator = assembleOperator(grid, ke, held)
  const b = new Float64Array(operator.size)
  for (let dof = 0; dof < force.length; dof++) if (operator.equationOf[dof] >= 0) b[operator.equationOf[dof]] = force[dof]
  const rows = []
  for (const way of ways) {
    for (let run = 0; run < runs; run++) {
      const start = performance.now()
      const setUp =
        way === 'multigrid' ? await createMultigrid(grid, ke, operator)
          : way === 'ldl' ? await factorStiffness(grid, ke, operator, new Float64Array(operator.size), { maxFactorBytes })
            : { ok: true, bytes: 0, precondition: undefined }
      const ready = performance.now()
      if (!setUp.ok) {
        rows.push({ way, reason: setUp.reason, setUpMs: ready - start })
        continue
      }
      const solved = await solve(operator, b, { preconditioner: setUp.precondition })
      let largest = 0
      for (const v of solved.x) largest = Math.max(largest, Math.abs(v))
      rows.push({ way, reason: solved.reason, setUpMs: ready - start, solveMs: performance.now() - ready, iterations: solved.iterations, residual: solved.relativeResidual, bytes: setUp.bytes, largestMm: largest })
    }
  }
  return { cells: grid.elementCount, unknowns: operator.size, rows }
}

/** `--preconditioners`. @param {ReturnType<typeof parseArgs>} args */
async function preconditioners(args) {
  const options = { cellSizeMm: args.cell, ways: args.ways, runs: args.runs, maxFactorBytes: args.maxFactorMib * 2 ** 20 }
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const before = loadavg()[0]
  let answer
  if (args.where === 'node') answer = await solveEachWay({ ...options, base: new URL('../src/core/analysis/', import.meta.url).href })
  else {
    const playwright = /** @type {any} */ (await import('@playwright/test'))
    const server = createServer((request, response) => {
      const path = new URL(request.url ?? '/', 'http://localhost').pathname
      // Only the solver's own modules, which import nothing but each other.
      if (!/^\/src\/core\/[\w/.-]+\.js$/.test(path) || path.includes('..')) return response.writeHead(path === '/' ? 200 : 404, { 'content-type': 'text/html' }).end('<!doctype html>')
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(join(root, path)))
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)))
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())
    const browser = await playwright[/** @type {string} */ (args.where)].launch()
    try {
      const page = await browser.newPage()
      await page.goto(`http://127.0.0.1:${port}/`)
      answer = await page.evaluate(`(${solveEachWay})(${JSON.stringify({ ...options, base: '/src/core/analysis/' })})`)
    } finally {
      await browser.close()
      server.close()
    }
  }
  console.log(`${args.where}, ${answer.cells.toLocaleString('en')} cells, ${answer.unknowns.toLocaleString('en')} unknowns, load average ${before.toFixed(1)} before and ${loadavg()[0].toFixed(1)} after\n`)
  console.log('| preconditioner | iterations | set-up (s) | solve (s) | it holds (MiB) | true residual | largest movement (mm) | ended |\n|---|---|---|---|---|---|---|---|')
  for (const row of answer.rows) {
    const cells = row.solveMs === undefined ? ['—', (row.setUpMs / 1000).toFixed(2), '—', '—', '—', '—'] : [row.iterations, (row.setUpMs / 1000).toFixed(2), (row.solveMs / 1000).toFixed(2), (row.bytes / 2 ** 20).toFixed(0), row.residual.toExponential(1), row.largestMm.toPrecision(9)]
    console.log(`| ${[row.way, ...cells, row.reason].join(' | ')} |`)
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.where !== null) return preconditioners(args)
  const machine = `${cpus()[0]?.model ?? 'unknown CPU'}, ${cpus().length} cores, ${(totalmem() / 2 ** 30).toFixed(0)} GB, Node ${process.version}, ${process.platform}-${process.arch}`
  const lines = [
    `Machine: ${machine}`,
    `Tolerance: ${TOLERANCE} relative, Jacobi preconditioner, runs: ${args.runs}`,
    '',
    '| case | unknowns | build (ms) | iterations | solve (s), median [min–max] | ms / iteration | true residual | reason | under 10 s | note |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ]
  console.log(lines.join('\n'))
  for (const name of args.cases) {
    if (name === FEM_CASE) {
      const row = await femCantilever(args.runs)
      console.log(row)
      lines.push(row)
      continue
    }
    if (name === MODAL_CASE) {
      const row = await femModalCantilever(args.runs)
      console.log(row)
      lines.push(row)
      continue
    }
    if (name in THIN_CASES) {
      const row = await femModalThin(name, args.runs)
      console.log(row)
      lines.push(row)
      continue
    }
    const make = CASES[name]
    if (!make) { console.error(`unknown case ${name}; known: ${[...Object.keys(CASES), FEM_CASE, MODAL_CASE, ...Object.keys(THIN_CASES)].join(', ')}`); process.exitCode = 1; continue }
    const built = make()
    /** @type {number[]} */
    const seconds = []
    let t0 = performance.now()
    const last = await solvePcg(built.op, built.b, { tolerance: TOLERANCE, maxIterations: 20000 })
    seconds.push((performance.now() - t0) / 1000)
    for (let run = 1; run < args.runs; run++) {
      t0 = performance.now()
      await solvePcg(built.op, built.b, { tolerance: TOLERANCE, maxIterations: 20000 })
      seconds.push((performance.now() - t0) / 1000)
    }
    // The residual, measured here rather than taken from the solver.
    const ax = new Float64Array(built.unknowns)
    built.op.apply(last.x, ax)
    for (let i = 0; i < ax.length; i++) ax[i] = built.b[i] - ax[i]
    const residual = norm2(ax) / norm2(built.b)
    const mid = median(seconds)
    const row = `| ${name} | ${built.unknowns.toLocaleString('en')} | ${built.assemblyMs.toFixed(0)} | ${last.iterations} | ${mid.toFixed(2)} [${Math.min(...seconds).toFixed(2)}–${Math.max(...seconds).toFixed(2)}] | ${((mid * 1000) / Math.max(1, last.iterations)).toFixed(2)} | ${residual.toExponential(1)} | ${last.reason} | ${mid < 10 ? 'yes' : 'no'} | ${built.note} |`
    console.log(row)
    lines.push(row)
  }
  if (args.write) {
    const date = new Date().toISOString().slice(0, 10)
    const file = join(dirname(fileURLToPath(import.meta.url)), 'results', `${date}-core-139.md`)
    mkdirSync(dirname(file), { recursive: true })
    const body = `# Analysis solve, ${date} (\`TODO/FIND-core-139\`)\n\n\`node bench/analysis-solve.mjs --runs ${args.runs} --write\`\n\n${lines.join('\n')}\n\n<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->\n`
    writeFileSync(file, body)
    console.log(`\nwrote ${file}`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
