// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Is a direct sparse solver worth having next to `core-139`'s iterative one (`TODO/FIND-build-049`)?
 *
 * The candidate is Eigen's `SimplicialLDLT` (MPL-2.0) built to WASM with Emscripten. Emscripten is not
 * part of this repository's toolchain, so this script measures the **algorithm** that build would run, in
 * plain JavaScript, against `core-139`'s Jacobi-preconditioned conjugate gradient
 * (`src/core/analysis/linalg/pcg.js`) on the same CSR matrices:
 *
 * - **Direct:** a simplicial up-looking LDLᵀ (the algorithm of Eigen's `SimplicialLDLT`: an elimination
 *   tree, column counts, then one row of L at a time), written here from the textbook description
 *   (T. A. Davis, *Direct Methods for Sparse Linear Systems*, SIAM 2006, ch. 4). No code is copied
 *   from Eigen or from LDL. The fill-reducing ordering is **geometric nested dissection** on the voxel
 *   lattice (a node plane splits the longest side, recursively), which on a regular grid fills no more
 *   than Eigen's default AMD ordering does, so the fill and time here are, if anything, optimistic for
 *   an AMD build. Frame cases (tens of unknowns) keep their natural order.
 * - **Iterative:** `solvePcg` with its Jacobi preconditioner, tolerance 1e-8 relative, as core-139
 *   ships it.
 *
 * Cases:
 * - `frame:<id>`: every frame case in `src/core/analysis/__fixtures__/validation/frame.json` that has
 *   an answer (the two refusal cases are skipped). The stiffness of the free degrees of freedom is
 *   rebuilt here from `frame/element.js`, and the bench checks its direct answer against `solveFrame`'s
 *   own dense LDLᵀ before timing anything.
 * - `laplace-47`, `cube-32`, `beam-99x17x17`: `bench/analysis-solve.mjs`'s cases (core-139), the same
 *   sizes, element and load.
 * - `cube-16`, `cube-24`: the cube at smaller sizes, to show how direct cost grows in 3D.
 * - `plate-100x100x1`, `strip-400x4x2`: thin parts, clamped on one edge and loaded across their
 *   thickness at the other: the bending-dominated case FIND-build-049 says the iterative solver may
 *   stall on.
 *
 * Timing: wall clock by `performance.now()` around each phase. Each case is built once, then solved
 * `--runs` times by each solver (default 3; 1 for cases over 50,000 unknowns, unless `--runs` is
 * given), and the median with [min–max] is printed. A frame case's solve takes microseconds, so one
 * "run" there repeats the solve until 20 ms have passed and reports the time per solve.
 *
 * Memory: counted, not sampled. Each figure is the byteLength of the typed arrays the solver holds at
 * its peak: for PCG the CSR matrix plus its six vectors (x, r, z, p, q and the inverse diagonal); for
 * LDLᵀ the CSR input, the permuted upper triangle it factors, L (pattern and values), D and its
 * workspace. The process's peak RSS so far is printed beside it as a check.
 *
 * A factor that would exceed `--max-factor-gib` (default 3.5, under wasm32's 4 GiB address space) is
 * not computed: its fill, multiply-adds and memory are still printed from the symbolic phase.
 *
 * Usage: node bench/analysis-direct-solver.mjs [--case frame,cube-16,…] [--runs N] [--max-factor-gib 3.5]
 *   `--case frame` selects every frame case; any other name is a case above.
 *
 * Plain Node, no browser, no dependency, nothing shipped.
 */
import { readFileSync } from 'node:fs'
import { cpus, loadavg, totalmem } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { solveFrame } from '../src/core/analysis/frame/solve.js'
import { globalStiffness, localStiffness, memberAxes, memberSection } from '../src/core/analysis/frame/element.js'
import { csrFromTriplets, csrMultiply, csrOperator } from '../src/core/analysis/linalg/csr.js'
import { norm2 } from '../src/core/analysis/linalg/dense.js'
import { solvePcg } from '../src/core/analysis/linalg/pcg.js'
import { hex8Stiffness } from './analysis-solve.mjs'

/** @typedef {import('../src/core/analysis/linalg/csr.js').CsrMatrix} CsrMatrix */

const HERE = dirname(fileURLToPath(import.meta.url))
const TOLERANCE = 1e-8
const MiB = 2 ** 20

// ---------------------------------------------------------------------------------------------
// Direct: ordering, symbolic and numeric LDLᵀ, solve
// ---------------------------------------------------------------------------------------------

/**
 * Nested dissection of a px × py × pz node lattice: order each half, then the node plane between them.
 *
 * @param {number} px @param {number} py @param {number} pz Nodes along each axis.
 * @param {(node: number) => number[]} equationsOf The unknowns of a node (none for a held node).
 * @param {number} unknowns
 * @returns {Int32Array} perm, new position → original unknown.
 */
export function nestedDissection(px, py, pz, equationsOf, unknowns) {
  const perm = new Int32Array(unknowns)
  let next = 0
  const emit = (/** @type {number[]} */ lo, /** @type {number[]} */ hi) => {
    for (let k = lo[2]; k < hi[2]; k++) for (let j = lo[1]; j < hi[1]; j++) for (let i = lo[0]; i < hi[0]; i++) {
      for (const e of equationsOf(i + px * (j + py * k))) perm[next++] = e
    }
  }
  /** @param {number[]} lo @param {number[]} hi */
  const dissect = (lo, hi) => {
    const ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]]
    const axis = ext.indexOf(Math.max(...ext))
    if (ext[0] * ext[1] * ext[2] <= 8 || ext[axis] < 3) { emit(lo, hi); return }
    const mid = (lo[axis] + hi[axis]) >> 1
    const leftHi = [...hi]; leftHi[axis] = mid
    const rightLo = [...lo]; rightLo[axis] = mid + 1
    const sepLo = [...lo]; sepLo[axis] = mid
    const sepHi = [...hi]; sepHi[axis] = mid + 1
    dissect(lo, leftHi)
    dissect(rightLo, hi)
    emit(sepLo, sepHi)
  }
  dissect([0, 0, 0], [px, py, pz])
  if (next !== unknowns) throw new Error(`nestedDissection: ordered ${next} of ${unknowns} unknowns`)
  return perm
}

/**
 * @typedef {object} LdlFactor
 * @property {number} n
 * @property {Int32Array} perm new → original
 * @property {Int32Array} iperm original → new
 * @property {Int32Array} Lp Column starts of L (strictly lower, unit diagonal implied), length n + 1.
 * @property {Int32Array} Li Row of each entry.
 * @property {Float64Array} Lx Value of each entry.
 * @property {Float64Array} D
 */

/**
 * @typedef {object} LdlOutcome
 * @property {LdlFactor | null} factor Null when only the symbolic phase ran, or the matrix is not positive-definite.
 * @property {string} status `factored`, `symbolic only (…)` or `not positive-definite at …`.
 * @property {number} nnzL Entries of L below the diagonal.
 * @property {number} multiplyAdds Of the numeric factorisation, from the column counts.
 * @property {number} peakBytes Typed arrays held at the factorisation's peak, the CSR input included.
 * @property {number} factorBytes What a later solve keeps: L, D and the permutation.
 * @property {{ permuteMs: number, symbolicMs: number, numericMs: number }} ms
 */

/**
 * Factor P·A·Pᵀ = L·D·Lᵀ for a symmetric positive-definite A given in full CSR.
 *
 * @param {CsrMatrix} A
 * @param {Int32Array} perm new → original
 * @param {{ maxFactorBytes?: number }} [options]
 * @returns {LdlOutcome}
 */
export function ldlFactor(A, perm, options = {}) {
  const n = A.rows
  const { rowPtr, colIndex, values } = A
  const csrBytes = rowPtr.byteLength + colIndex.byteLength + values.byteLength

  // The upper triangle of C = P·A·Pᵀ by columns: column k holds the rows i ≤ k.
  let t0 = performance.now()
  const iperm = new Int32Array(n)
  for (let k = 0; k < n; k++) iperm[perm[k]] = k
  const Cp = new Int32Array(n + 1)
  for (let r = 0; r < n; r++) {
    const k = iperm[r]
    for (let p = rowPtr[r]; p < rowPtr[r + 1]; p++) if (iperm[colIndex[p]] <= k) Cp[k + 1]++
  }
  for (let k = 0; k < n; k++) Cp[k + 1] += Cp[k]
  const fill = Cp.slice(0, n)
  const Ci = new Int32Array(Cp[n])
  const Cx = new Float64Array(Cp[n])
  for (let r = 0; r < n; r++) {
    const k = iperm[r]
    for (let p = rowPtr[r]; p < rowPtr[r + 1]; p++) {
      const i = iperm[colIndex[p]]
      if (i <= k) { Ci[fill[k]] = i; Cx[fill[k]++] = values[p] }
    }
  }
  const permuteMs = performance.now() - t0

  // Symbolic: the elimination tree and the count of each column of L.
  t0 = performance.now()
  const parent = new Int32Array(n)
  const flag = new Int32Array(n)
  const Lnz = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    parent[k] = -1
    flag[k] = k
    for (let p = Cp[k]; p < Cp[k + 1]; p++) {
      for (let i = Ci[p]; i < k && flag[i] !== k; i = parent[i]) {
        if (parent[i] === -1) parent[i] = k
        Lnz[i]++
        flag[i] = k
      }
    }
  }
  const Lp = new Int32Array(n + 1)
  let multiplyAdds = 0
  for (let k = 0; k < n; k++) {
    Lp[k + 1] = Lp[k] + Lnz[k]
    multiplyAdds += (Lnz[k] * (Lnz[k] + 1)) / 2
  }
  const nnzL = Lp[n]
  const symbolicMs = performance.now() - t0

  const cBytes = Cp.byteLength + Ci.byteLength + Cx.byteLength
  const workBytes = 4 * n * 5 + 8 * n * 2 // parent, flag, Lnz, pattern, iperm; D, Y
  const lBytes = Lp.byteLength + nnzL * 12
  const peakBytes = csrBytes + cBytes + lBytes + workBytes + perm.byteLength
  const factorBytes = lBytes + 8 * n + 8 * n
  const result = { nnzL, multiplyAdds, peakBytes, factorBytes }
  const maxFactorBytes = options.maxFactorBytes ?? Infinity
  if (peakBytes > maxFactorBytes || nnzL > 0x7fffffff) {
    return { factor: null, status: `symbolic only (${(peakBytes / 2 ** 30).toFixed(1)} GiB over the cap)`, ...result, ms: { permuteMs, symbolicMs, numericMs: NaN } }
  }

  // Numeric: row k of L from the rows above it, along the elimination tree.
  t0 = performance.now()
  const Li = new Int32Array(nnzL)
  const Lx = new Float64Array(nnzL)
  const D = new Float64Array(n)
  const Y = new Float64Array(n)
  const pattern = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    Y[k] = 0
    let top = n
    flag[k] = k
    Lnz[k] = 0
    for (let p = Cp[k]; p < Cp[k + 1]; p++) {
      let i = Ci[p]
      Y[i] += Cx[p]
      let len = 0
      for (; flag[i] !== k; i = parent[i]) { pattern[len++] = i; flag[i] = k }
      while (len > 0) pattern[--top] = pattern[--len]
    }
    let d = Y[k]
    Y[k] = 0
    for (; top < n; top++) {
      const i = pattern[top]
      const yi = Y[i]
      Y[i] = 0
      const end = Lp[i] + Lnz[i]
      for (let p = Lp[i]; p < end; p++) Y[Li[p]] -= Lx[p] * yi
      const lki = yi / D[i]
      d -= lki * yi
      Li[end] = k
      Lx[end] = lki
      Lnz[i]++
    }
    if (!(d > 0) || !Number.isFinite(d)) {
      return { factor: null, status: `not positive-definite at pivot ${k} (d = ${d})`, ...result, ms: { permuteMs, symbolicMs, numericMs: performance.now() - t0 } }
    }
    D[k] = d
  }
  const numericMs = performance.now() - t0
  return { factor: { n, perm, iperm, Lp, Li, Lx, D }, status: 'factored', ...result, ms: { permuteMs, symbolicMs, numericMs } }
}

/**
 * x = A⁻¹·b from the factor: permute, L, D, Lᵀ, permute back.
 *
 * @param {LdlFactor} f
 * @param {Float64Array} b
 * @returns {Float64Array}
 */
export function ldlSolve(f, b) {
  const { n, perm, Lp, Li, Lx, D } = f
  const y = new Float64Array(n)
  for (let k = 0; k < n; k++) y[k] = b[perm[k]]
  for (let j = 0; j < n; j++) {
    const yj = y[j]
    for (let p = Lp[j]; p < Lp[j + 1]; p++) y[Li[p]] -= Lx[p] * yj
  }
  for (let j = 0; j < n; j++) y[j] /= D[j]
  for (let j = n - 1; j >= 0; j--) {
    let s = y[j]
    for (let p = Lp[j]; p < Lp[j + 1]; p++) s -= Lx[p] * y[Li[p]]
    y[j] = s
  }
  const x = new Float64Array(n)
  for (let k = 0; k < n; k++) x[perm[k]] = y[k]
  return x
}

// ---------------------------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} BuiltCase
 * @property {string} name
 * @property {CsrMatrix} A
 * @property {Float64Array} b
 * @property {Int32Array} perm
 * @property {string} ordering
 * @property {(x: Float64Array) => number} [checkAgainst] Relative difference from a reference answer.
 */

/** @returns {BuiltCase[]} */
function frameCases() {
  const corpus = JSON.parse(readFileSync(join(HERE, '../src/core/analysis/__fixtures__/validation/frame.json'), 'utf8'))
  /** @type {BuiltCase[]} */
  const out = []
  for (const c of corpus.cases) {
    if (c.expected === 'refusal') continue
    const model = { ...c.geometry, ...c.material, ...c.loads, ...c.conditions }
    const built = frameSystem(model)
    const reference = solveFrame(model)
    if (!reference.ok) throw new Error(`frame:${c.id}: solveFrame refused: ${reference.reason}`)
    const ids = model.nodes.map((/** @type {{ id: string }} */ n) => n.id)
    const u = new Float64Array(ids.length * 6)
    ids.forEach((/** @type {string} */ id, /** @type {number} */ node) => {
      const r = reference.result.nodes[id]
      u.set([r.displacementMm.x, r.displacementMm.y, r.displacementMm.z, r.rotationRad.x, r.rotationRad.y, r.rotationRad.z], node * 6)
    })
    const uFree = Float64Array.from(built.free, (d) => u[d])
    out.push({
      name: `frame:${c.id.replace(/^frame-/, '')}`,
      A: built.A,
      b: built.b,
      perm: Int32Array.from({ length: built.A.rows }, (_, i) => i),
      ordering: 'natural',
      checkAgainst: (x) => relativeDifference(x, uFree),
    })
  }
  return out
}

const PLANE_HELD = /** @type {Record<string, number[]>} */ ({ xy: [2, 3, 4], xz: [1, 3, 5], yz: [0, 4, 5] })

/**
 * The free-dof stiffness and load of a frame model, assembled as `solveFrame` does (same elements,
 * same held degrees of freedom). The fixtures are valid models, so this does not re-validate them.
 *
 * @param {any} m
 */
function frameSystem(m) {
  const index = new Map(m.nodes.map((/** @type {{ id: string }} */ n, /** @type {number} */ i) => [n.id, i]))
  const nDof = m.nodes.length * 6
  const held = new Uint8Array(nDof)
  const hasBeam = new Uint8Array(m.nodes.length)
  /** @type {{ map: number[], kg: Float64Array }[]} */
  const elements = []
  for (const mem of m.members) {
    const kind = mem.kind ?? 'beam'
    const a = index.get(mem.start), b = index.get(mem.end)
    const section = memberSection(typeof mem.section === 'string' ? m.sections[mem.section] : mem.section)
    const material = typeof mem.material === 'string' ? m.materials[mem.material] : mem.material
    if (!section.ok) throw new Error(section.reason)
    const shear = kind === 'beam' ? material.shearModulusMPa ?? material.modulusMPa / (2 * (1 + material.poissonRatio)) : undefined
    const frame = memberAxes(m.nodes[a].positionMm, m.nodes[b].positionMm, mem.orientation)
    if (!frame.ok) throw new Error(frame.reason)
    const k = localStiffness({
      kind,
      lengthMm: frame.lengthMm,
      modulusMPa: material.modulusMPa,
      shearModulusMPa: shear,
      areaMm2: section.areaMm2,
      secondMomentYMm4: section.secondMomentYMm4 ?? undefined,
      secondMomentZMm4: section.secondMomentZMm4 ?? undefined,
      torsionConstantMm4: section.torsionConstantMm4 ?? undefined,
    })
    if (kind === 'beam') hasBeam[a] = hasBeam[b] = 1
    const map = [0, 1, 2, 3, 4, 5].map((d) => a * 6 + d).concat([0, 1, 2, 3, 4, 5].map((d) => b * 6 + d))
    elements.push({ map, kg: globalStiffness(k, frame.axes) })
  }
  const names = ['x', 'y', 'z', 'rx', 'ry', 'rz']
  for (const s of m.supports) {
    const node = index.get(s.node)
    const dofs = s.restrain === 'fixed' ? [0, 1, 2, 3, 4, 5] : s.restrain === 'pinned' ? [0, 1, 2] : s.restrain.map((/** @type {string} */ r) => names.indexOf(r))
    for (const d of dofs) held[node * 6 + d] = 1
  }
  for (let node = 0; node < m.nodes.length; node++) {
    if (m.plane !== undefined) for (const d of PLANE_HELD[m.plane]) held[node * 6 + d] = 1
    if (!hasBeam[node]) for (let d = 3; d < 6; d++) held[node * 6 + d] = 1
  }
  const F = new Float64Array(nDof)
  for (const l of m.loads ?? []) {
    const node = index.get(l.node)
    for (let c = 0; c < 3; c++) {
      F[node * 6 + c] += l.forceN?.[c] ?? 0
      F[node * 6 + 3 + c] += l.momentNmm?.[c] ?? 0
    }
  }
  /** @type {number[]} */
  const free = []
  const eq = new Int32Array(nDof).fill(-1)
  for (let d = 0; d < nDof; d++) if (!held[d]) { eq[d] = free.length; free.push(d) }
  /** @type {number[]} */ const rows = []
  /** @type {number[]} */ const cols = []
  /** @type {number[]} */ const vals = []
  for (const { map, kg } of elements) {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const r = eq[map[i]], c = eq[map[j]]
      if (r >= 0 && c >= 0 && kg[i * 12 + j] !== 0) { rows.push(r); cols.push(c); vals.push(kg[i * 12 + j]) }
    }
  }
  const A = csrFromTriplets(free.length, free.length, rows, cols, vals)
  return { A, b: Float64Array.from(free, (d) => F[d]), free }
}

/**
 * A box of nx × ny × nz voxels clamped on x = 0 with a total force on x = max, as
 * `bench/analysis-solve.mjs` builds it, assembled into CSR and ordered by nested dissection.
 *
 * @param {string} name
 * @param {number} nx @param {number} ny @param {number} nz
 * @param {[number, number, number]} force N
 * @returns {BuiltCase}
 */
function voxelCase(name, nx, ny, nz, force) {
  const ke = hex8Stiffness(1, 3500, 0.35)
  const px = nx + 1, py = ny + 1, pz = nz + 1
  const node = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => i + px * (j + py * k)
  const equation = new Int32Array(px * py * pz * 3).fill(-1)
  let unknowns = 0
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 1; i < px; i++) {
    for (let d = 0; d < 3; d++) equation[3 * node(i, j, k) + d] = unknowns++
  }
  const elements = nx * ny * nz
  const capacity = elements * 576
  const rows = new Int32Array(capacity), cols = new Int32Array(capacity), vals = new Float64Array(capacity)
  const dofs = new Int32Array(24)
  let t = 0
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    for (let a = 0; a < 8; a++) {
      const n = node(i + (a & 1), j + ((a >> 1) & 1), k + ((a >> 2) & 1))
      for (let d = 0; d < 3; d++) dofs[3 * a + d] = equation[3 * n + d]
    }
    for (let r = 0; r < 24; r++) {
      if (dofs[r] < 0) continue
      for (let c = 0; c < 24; c++) {
        if (dofs[c] < 0) continue
        rows[t] = dofs[r]; cols[t] = dofs[c]; vals[t] = ke[r * 24 + c]; t++
      }
    }
  }
  const A = csrFromTriplets(unknowns, unknowns, rows.subarray(0, t), cols.subarray(0, t), vals.subarray(0, t))
  const b = new Float64Array(unknowns)
  const faceNodes = py * pz
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) {
    for (let d = 0; d < 3; d++) b[equation[3 * node(nx, j, k) + d]] += force[d] / faceNodes
  }
  const perm = nestedDissection(px, py, pz, (n) => [0, 1, 2].map((d) => equation[3 * n + d]).filter((e) => e >= 0), unknowns)
  return { name, A, b, perm, ordering: 'nested dissection' }
}

/**
 * The 7-point Laplacian on an m³ grid with b = 1, as `bench/analysis-solve.mjs` builds it.
 *
 * @param {number} m
 * @returns {BuiltCase}
 */
function laplaceCase(m) {
  const n = m ** 3
  /** @type {number[]} */ const rows = []
  /** @type {number[]} */ const cols = []
  /** @type {number[]} */ const vals = []
  const at = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => i + m * (j + m * k)
  for (let k = 0; k < m; k++) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const r = at(i, j, k)
    rows.push(r); cols.push(r); vals.push(6)
    for (const [a, b, c] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
      if (a < 0 || b < 0 || c < 0 || a >= m || b >= m || c >= m) continue
      rows.push(r); cols.push(at(a, b, c)); vals.push(-1)
    }
  }
  const A = csrFromTriplets(n, n, rows, cols, vals)
  const perm = nestedDissection(m, m, m, (node) => [node], n)
  return { name: `laplace-${m}`, A, b: new Float64Array(n).fill(1), perm, ordering: 'nested dissection' }
}

/** @type {Record<string, () => BuiltCase[]>} In rising size, so the peak-RSS column climbs case by case. */
const CASES = {
  frame: frameCases,
  'strip-400x4x2': () => [voxelCase('strip-400x4x2', 400, 4, 2, [0, 0, -1])],
  'cube-16': () => [voxelCase('cube-16', 16, 16, 16, [1000, 0, 0])],
  'cube-24': () => [voxelCase('cube-24', 24, 24, 24, [1000, 0, 0])],
  'plate-100x100x1': () => [voxelCase('plate-100x100x1', 100, 100, 1, [0, 0, -10])],
  'laplace-47': () => [laplaceCase(47)],
  'beam-99x17x17': () => [voxelCase('beam-99x17x17', 99, 17, 17, [0, 0, -100])],
  'cube-32': () => [voxelCase('cube-32', 32, 32, 32, [1000, 0, 0])],
}

// ---------------------------------------------------------------------------------------------
// Measurement
// ---------------------------------------------------------------------------------------------

/** @param {Float64Array} a @param {Float64Array} b */
function relativeDifference(a, b) {
  let d = 0, s = 0
  for (let i = 0; i < a.length; i++) { d += (a[i] - b[i]) ** 2; s += b[i] ** 2 }
  return Math.sqrt(d) / Math.sqrt(s)
}

/** @param {CsrMatrix} A @param {Float64Array} x @param {Float64Array} b */
function residual(A, x, b) {
  const ax = new Float64Array(A.rows)
  csrMultiply(A, x, ax)
  for (let i = 0; i < ax.length; i++) ax[i] = b[i] - ax[i]
  return norm2(ax) / norm2(b)
}

/**
 * Time `fn` `runs` times; when one call is under 20 ms, a run repeats it until 20 ms pass.
 *
 * @template T
 * @param {number} runs
 * @param {() => T | Promise<T>} fn
 * @returns {Promise<{ ms: number[], last: T }>} ms per call, one entry a run.
 */
async function timeRuns(runs, fn) {
  /** @type {number[]} */
  const ms = []
  // The first call warms the JIT. One that takes a second or more counts as the first run instead,
  // since repeating it only to throw it away would double a long case's time.
  const first = performance.now()
  let last = await fn()
  const firstMs = performance.now() - first
  if (firstMs >= 1000 && runs > 0) { ms.push(firstMs); runs-- }
  for (let run = 0; run < runs; run++) {
    let calls = 0
    const t0 = performance.now()
    let elapsed = 0
    do {
      last = await fn()
      calls++
      elapsed = performance.now() - t0
    } while (elapsed < 20 && calls < 100000)
    ms.push(elapsed / calls)
  }
  return { ms, last }
}

/** @param {number[]} v */
const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1]

/** @param {number} ms */
function fmtMs(ms) {
  if (!Number.isFinite(ms)) return 'n/a'
  if (ms < 1) return `${(ms * 1000).toFixed(1)} µs`
  if (ms < 1000) return `${ms.toFixed(1)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

/** @param {number[]} v */
const fmtRuns = (v) => v.length > 1 ? `${fmtMs(median(v))} [${fmtMs(Math.min(...v))}–${fmtMs(Math.max(...v))}]` : fmtMs(v[0])

/** @param {number} bytes */
const fmtMiB = (bytes) => bytes < MiB ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / MiB).toFixed(1)} MiB`

/** @param {string[]} argv */
function parseArgs(argv) {
  const out = { cases: Object.keys(CASES), runs: /** @type {number | null} */ (null), maxFactorGiB: 3.5 }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--case') out.cases = argv[++i].split(',')
    else if (argv[i] === '--runs') out.runs = Math.max(1, Number(argv[++i]))
    else if (argv[i] === '--max-factor-gib') out.maxFactorGiB = Number(argv[++i])
  }
  return out
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const machine = `${cpus()[0]?.model ?? 'unknown CPU'}, ${cpus().length} cores, ${(totalmem() / 2 ** 30).toFixed(0)} GB, Node ${process.version}, ${process.platform}-${process.arch}`
  console.log(`Machine: ${machine}; load average at start ${loadavg().map((l) => l.toFixed(1)).join(" ")} (other processes share the cores)`)
  console.log(`PCG: core-139 solvePcg, Jacobi, tolerance ${TOLERANCE} relative, at most 20,000 iterations. LDLᵀ: simplicial up-looking, JavaScript.`)
  console.log(`Runs: ${args.runs ?? '3 (1 over 50,000 unknowns)'}; wall clock, median [min–max]; a frame solve repeats to 20 ms a run. Factor cap ${args.maxFactorGiB} GiB.`)
  console.log('')
  const timing = [
    '| case | unknowns | stored A | ordering | PCG iterations | PCG solve | LDLᵀ order+symbolic | LDLᵀ factor | LDLᵀ solve (each further load) | LDLᵀ total ÷ PCG | status |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
  ]
  const memory = [
    '| case | nnz(L) | fill (L ÷ lower A) | factor multiply-adds | PCG memory | LDLᵀ peak memory | LDLᵀ factor kept | PCG residual | LDLᵀ residual / after 1 refinement | ‖x_PCG − x_ref‖ ÷ ‖x_ref‖ (x_ref: refined LDLᵀ) | LDLᵀ vs solveFrame | peak RSS so far |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ]
  console.log(timing.join('\n'))
  for (const name of args.cases) {
    const make = CASES[name]
    if (!make) { console.error(`unknown case ${name}; known: ${Object.keys(CASES).join(', ')}`); process.exitCode = 1; continue }
    for (const c of make()) {
      const n = c.A.rows
      const runs = args.runs ?? (n > 50000 ? 1 : 3)
      const stored = c.A.values.length
      const lowerA = (stored - n) / 2

      const op = csrOperator(c.A)
      const pcg = await timeRuns(runs, () => solvePcg(op, c.b, { tolerance: TOLERANCE, maxIterations: 20000 }))
      const pcgBytes = c.A.rowPtr.byteLength + c.A.colIndex.byteLength + c.A.values.byteLength + 6 * 8 * n

      /** @type {LdlOutcome | undefined} */
      let outcome
      /** @type {number[]} */ const orderSymbolic = []
      /** @type {number[]} */ const numeric = []
      for (let run = 0; run < runs; run++) {
        const inner = await timeRuns(0, () => ldlFactor(c.A, c.perm, { maxFactorBytes: args.maxFactorGiB * 2 ** 30 }))
        outcome = inner.last
        orderSymbolic.push(outcome.ms.permuteMs + outcome.ms.symbolicMs)
        numeric.push(outcome.ms.numericMs)
        if (!outcome.factor) break
      }
      const o = /** @type {LdlOutcome} */ (outcome)
      let solveRuns = [NaN], xd = null, xRefined = null
      if (o.factor) {
        const f = o.factor
        const s = await timeRuns(runs, () => ldlSolve(f, c.b))
        solveRuns = s.ms
        xd = s.last
        // One step of iterative refinement, for a reference answer better than either solver's own.
        const r = new Float64Array(n)
        csrMultiply(c.A, xd, r)
        for (let i = 0; i < n; i++) r[i] = c.b[i] - r[i]
        const dx = ldlSolve(f, r)
        xRefined = Float64Array.from(xd, (v, i) => v + dx[i])
      }
      // A frame factor is microseconds, too short to split by phase: time the whole factorisation by
      // repetition, and print it in the factor column alone.
      const tiny = Boolean(o.factor) && n < 1000
      if (tiny) {
        const whole = await timeRuns(runs, () => ldlFactor(c.A, c.perm))
        orderSymbolic.length = numeric.length = 0
        numeric.push(...whole.ms)
      }
      const directTotal = (tiny ? 0 : median(orderSymbolic)) + median(numeric) + median(solveRuns)
      const ratio = o.factor ? `${(directTotal / median(pcg.ms)).toPrecision(2)}×` : 'n/a'
      const status = `PCG ${pcg.last.reason}; LDLᵀ ${o.status}`
      const row = `| ${c.name} | ${n.toLocaleString('en')} | ${stored.toLocaleString('en')} | ${c.ordering} | ${pcg.last.iterations} | ${fmtRuns(pcg.ms)} | ${tiny ? "in the factor" : fmtRuns(orderSymbolic)} | ${o.factor ? fmtRuns(numeric) : 'not run'} | ${o.factor ? fmtRuns(solveRuns) : 'n/a'} | ${ratio} | ${status} |`
      console.log(row)
      timing.push(row)

      const pcgResidual = residual(c.A, pcg.last.x, c.b)
      const ldlResidual = xd ? residual(c.A, xd, c.b).toExponential(1) : 'n/a'
      const refinedResidual = xRefined ? residual(c.A, xRefined, c.b).toExponential(1) : 'n/a'
      const gap = xRefined ? relativeDifference(pcg.last.x, xRefined).toExponential(1) : 'n/a'
      const vsFrame = xd && c.checkAgainst ? c.checkAgainst(xd).toExponential(1) : '—'
      const rss = `${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MiB`
      memory.push(`| ${c.name} | ${o.nnzL.toLocaleString('en')} | ${(o.nnzL / Math.max(1, lowerA)).toFixed(1)} | ${o.multiplyAdds.toExponential(2)} | ${fmtMiB(pcgBytes)} | ${fmtMiB(o.peakBytes)} | ${fmtMiB(o.factorBytes)} | ${pcgResidual.toExponential(1)} | ${ldlResidual} / ${refinedResidual} | ${gap} | ${vsFrame} | ${rss} |`)
    }
  }
  console.log('')
  console.log(memory.join('\n'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
