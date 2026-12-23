// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The eight-node hexahedron of the voxel stress solver (`TODO/FIND-core-141`), for a cube of side h
 * in isotropic linear elasticity. Every voxel of a grid is the same cube, so a solve computes one
 * 24 × 24 stiffness and shares it across all of them (`./assemble.js`).
 *
 * ## Numbering
 *
 * Corner a = ix + 2·iy + 4·iz (`mesh/grid.js`, `elementNodes`); degree of freedom 3a + d is corner
 * a's displacement along axis d. Strains and stresses are in Voigt order xx, yy, zz, xy, yz, zx,
 * with engineering shear strain (γ = 2ε).
 *
 * ## Two formulations
 *
 * - `full`: the trilinear brick with 2 × 2 × 2 Gauss points, `bench/analysis-solve.mjs`'s element.
 *   It **locks in bending**: its edges stay straight, so a bent cell also shears, and a beam a
 *   few cells deep comes out too stiff (a cantilever 0.86 of its true deflection at two cells through
 *   the depth, 0.96 at four; `./solveStatic.spec.js`).
 * - `incompatible` (the default): the same brick enriched with Wilson's nine incompatible modes,
 *   (1 − ξ²), (1 − η²), (1 − ζ²) on each displacement, condensed out of the element so it keeps 24
 *   degrees of freedom (Wilson, Taylor, Doherty & Ghaboussi 1973; Taylor, Beresford & Wilson 1976,
 *   which is Abaqus's C3D8I). A cube then bends exactly: pure bending stores the exact energy, and a
 *   cantilever two cells deep is within 1.1 % (0.995 at four). On a cube (a constant Jacobian) the modes'
 *   strains integrate to zero, so the element still passes the patch test.
 *
 * The incompatible modes' strains vanish at the cell centre, so the stress at the centre is
 * D·B₀·u for both formulations ({@link centroidStrainMatrix}).
 *
 * Units: mm and MPa, so stiffness is N/mm. Framework-free and worker-safe (`CLAUDE.md`, Project
 * Structure). Built once a solve; the small dense work here is not in any per-iteration path.
 *
 * @module core/analysis/fem/hex8
 */

/** @typedef {'full' | 'incompatible'} Hex8Formulation */

/**
 * @typedef {object} Hex8Options
 * @property {Hex8Formulation} [formulation] Default `incompatible`.
 */

const GAUSS = 1 / Math.sqrt(3)

/**
 * The 6 × 6 isotropic elasticity matrix D (σ = D·ε), row-major, Voigt order xx, yy, zz, xy, yz, zx
 * with engineering shear strain.
 *
 * @param {number} modulusMpa Young's modulus E, MPa.
 * @param {number} poissonRatio ν, in (−1, 0.5).
 * @returns {Float64Array} 36 numbers.
 * @throws {RangeError} For E not a positive finite number or ν outside (−1, 0.5).
 */
export function isotropicElasticity(modulusMpa, poissonRatio) {
  if (!(Number.isFinite(modulusMpa) && modulusMpa > 0)) throw new RangeError(`hex8: the modulus must be a positive number of MPa, got ${modulusMpa}`)
  if (!(Number.isFinite(poissonRatio) && poissonRatio > -1 && poissonRatio < 0.5)) {
    throw new RangeError(`hex8: Poisson's ratio must lie in (−1, 0.5), got ${poissonRatio}`)
  }
  const lambda = (modulusMpa * poissonRatio) / ((1 + poissonRatio) * (1 - 2 * poissonRatio))
  const mu = modulusMpa / (2 * (1 + poissonRatio))
  const d = new Float64Array(36)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) d[i * 6 + j] = lambda
    d[i * 7] = lambda + 2 * mu
    d[(i + 3) * 7] = mu
  }
  return d
}

/**
 * Fill the 6 × 24 strain–displacement matrix B of the trilinear brick at (ξ, η, ζ).
 *
 * @param {number} xi @param {number} eta @param {number} zeta
 * @param {number} h Cube side, mm.
 * @param {Float64Array} b 144 numbers, overwritten.
 */
function fillB(xi, eta, zeta, h, b) {
  b.fill(0)
  const scale = 2 / h / 8
  for (let a = 0; a < 8; a++) {
    const sx = a & 1 ? 1 : -1
    const sy = a & 2 ? 1 : -1
    const sz = a & 4 ? 1 : -1
    const dx = sx * (1 + sy * eta) * (1 + sz * zeta) * scale
    const dy = sy * (1 + sx * xi) * (1 + sz * zeta) * scale
    const dz = sz * (1 + sx * xi) * (1 + sy * eta) * scale
    const c = 3 * a
    b[c] = dx
    b[24 + c + 1] = dy
    b[48 + c + 2] = dz
    b[72 + c] = dy
    b[72 + c + 1] = dx
    b[96 + c + 1] = dz
    b[96 + c + 2] = dy
    b[120 + c] = dz
    b[120 + c + 2] = dx
  }
}

/** The Voigt row of the strain ∂u_c/∂x_k contributes to (engineering shear for c ≠ k). */
const VOIGT_ROW = [
  [0, 3, 5],
  [3, 1, 4],
  [5, 4, 2],
]

/**
 * Fill the 6 × 9 strain matrix G of the incompatible modes at (ξ, η, ζ). Internal degree of
 * freedom 3k + c is mode (1 − ξ_k²) on displacement c; its only gradient is ∂u_c/∂x_k = −2ξ_k·2/h.
 *
 * @param {number[]} natural [ξ, η, ζ]
 * @param {number} h
 * @param {Float64Array} g 54 numbers, overwritten.
 */
function fillG(natural, h, g) {
  g.fill(0)
  for (let k = 0; k < 3; k++) {
    const gradient = (-2 * natural[k] * 2) / h
    for (let c = 0; c < 3; c++) g[VOIGT_ROW[c][k] * 9 + 3 * k + c] = gradient
  }
}

/**
 * out (m × n) += w · Pᵀ·D·Q, for P (6 × m) and Q (6 × n), all row-major.
 *
 * @param {Float64Array} p @param {number} m
 * @param {Float64Array} d
 * @param {Float64Array} q @param {number} n
 * @param {number} w
 * @param {Float64Array} out
 */
function addPtDQ(p, m, d, q, n, w, out) {
  const dq = new Float64Array(6 * n)
  for (let r = 0; r < 6; r++) {
    for (let j = 0; j < n; j++) {
      let s = 0
      for (let t = 0; t < 6; t++) s += d[r * 6 + t] * q[t * n + j]
      dq[r * n + j] = s
    }
  }
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0
      for (let r = 0; r < 6; r++) s += p[r * m + i] * dq[r * n + j]
      out[i * n + j] += w * s
    }
  }
}

/**
 * The 24 × 24 stiffness of a cubic hex8 element of side h, row-major.
 *
 * @param {number} cellSizeMm Side h, mm.
 * @param {number} modulusMpa E, MPa.
 * @param {number} poissonRatio ν.
 * @param {Hex8Options} [options]
 * @returns {Float64Array} 576 numbers, symmetric.
 * @throws {RangeError} For a side that is not positive, a bad E or ν, or an unknown formulation.
 */
export function hex8Stiffness(cellSizeMm, modulusMpa, poissonRatio, options = {}) {
  const formulation = options.formulation ?? 'incompatible'
  if (formulation !== 'full' && formulation !== 'incompatible') throw new RangeError(`hex8: unknown formulation ${formulation}`)
  if (!(Number.isFinite(cellSizeMm) && cellSizeMm > 0)) throw new RangeError(`hex8: the cell size must be a positive number of mm, got ${cellSizeMm}`)
  const h = cellSizeMm
  const d = isotropicElasticity(modulusMpa, poissonRatio)
  const detJ = (h / 2) ** 3
  const kuu = new Float64Array(576)
  const kua = new Float64Array(24 * 9)
  const kaa = new Float64Array(81)
  const b = new Float64Array(144)
  const g = new Float64Array(54)
  for (const zeta of [-GAUSS, GAUSS]) {
    for (const eta of [-GAUSS, GAUSS]) {
      for (const xi of [-GAUSS, GAUSS]) {
        fillB(xi, eta, zeta, h, b)
        addPtDQ(b, 24, d, b, 24, detJ, kuu)
        if (formulation === 'incompatible') {
          fillG([xi, eta, zeta], h, g)
          addPtDQ(b, 24, d, g, 9, detJ, kua)
          addPtDQ(g, 9, d, g, 9, detJ, kaa)
        }
      }
    }
  }
  if (formulation === 'full') return kuu

  // Condense: K = Kuu − Kuα·Kαα⁻¹·Kαu, with Kαα (9 × 9, positive-definite) factored by Cholesky.
  const l = choleskyFactor(kaa, 9)
  const column = new Float64Array(9)
  /** X = Kαα⁻¹·Kαu, 9 × 24. */
  const x = new Float64Array(9 * 24)
  for (let j = 0; j < 24; j++) {
    for (let i = 0; i < 9; i++) column[i] = kua[j * 9 + i]
    choleskySolve(l, 9, column)
    for (let i = 0; i < 9; i++) x[i * 24 + j] = column[i]
  }
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 24; j++) {
      let s = 0
      for (let t = 0; t < 9; t++) s += kua[i * 9 + t] * x[t * 24 + j]
      kuu[i * 24 + j] -= s
    }
  }
  // Symmetric to rounding; make it symmetric exactly, so the operator built on it is.
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < i; j++) {
      const mean = (kuu[i * 24 + j] + kuu[j * 24 + i]) / 2
      kuu[i * 24 + j] = mean
      kuu[j * 24 + i] = mean
    }
  }
  return kuu
}

/**
 * The lower Cholesky factor of a small symmetric positive-definite matrix.
 *
 * @param {Float64Array} a n × n, row-major; not changed.
 * @param {number} n
 * @returns {Float64Array} L, n × n, row-major.
 */
function choleskyFactor(a, n) {
  const l = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = a[i * n + j]
      for (let k = 0; k < j; k++) s -= l[i * n + k] * l[j * n + k]
      if (i === j) {
        if (!(s > 0)) throw new RangeError('hex8: the incompatible modes’ stiffness is not positive-definite')
        l[i * n + i] = Math.sqrt(s)
      } else {
        l[i * n + j] = s / l[j * n + j]
      }
    }
  }
  return l
}

/**
 * Solve L·Lᵀ·x = v in place.
 *
 * @param {Float64Array} l
 * @param {number} n
 * @param {Float64Array} v Overwritten with x.
 */
function choleskySolve(l, n, v) {
  for (let i = 0; i < n; i++) {
    let s = v[i]
    for (let k = 0; k < i; k++) s -= l[i * n + k] * v[k]
    v[i] = s / l[i * n + i]
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = v[i]
    for (let k = i + 1; k < n; k++) s -= l[k * n + i] * v[k]
    v[i] = s / l[i * n + i]
  }
}

/**
 * The 6 × 24 strain–displacement matrix B₀ at the cell centre, row-major: ε = B₀·u for a cell's 24
 * nodal displacements. Exact for a linear field, and the same for both formulations (the
 * incompatible modes' strains vanish at the centre).
 *
 * @param {number} cellSizeMm
 * @returns {Float64Array} 144 numbers.
 * @throws {RangeError} For a side that is not positive.
 */
export function centroidStrainMatrix(cellSizeMm) {
  if (!(Number.isFinite(cellSizeMm) && cellSizeMm > 0)) throw new RangeError(`hex8: the cell size must be a positive number of mm, got ${cellSizeMm}`)
  const b = new Float64Array(144)
  fillB(0, 0, 0, cellSizeMm, b)
  return b
}
