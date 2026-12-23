// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Stress in each cell of a solved voxel mesh (`TODO/FIND-core-141`): the full tensor at the cell
 * centre, its von Mises equivalent, its largest principal stress, and the stress on the plane of
 * the print layers.
 *
 * Von Mises is the yield measure of a ductile metal. A printed plastic is closer to brittle, and a
 * stress concentration factor is defined on the largest normal stress, so the largest principal
 * stress is reported beside it.
 *
 * ## The stress across the layers
 *
 * A printed part is weakest where its layers bond. With n the unit build direction (the printer's
 * +Z in the body's frame, the `buildDirection` of `core-136`'s `printedAllowables`), the traction on
 * a layer plane is t = σ·n. Its normal part σ_nn = nᵀ·σ·n pulls layers apart (positive in tension);
 * its in-plane part |t − σ_nn·n| slides them over each other. `core-136`'s across-layer allowable
 * is a tensile strength straight across the layers, so σ_nn is what it is compared against
 * (`./solveStatic.js`); the shear is reported beside it, unjudged, since the material table has no
 * interlayer shear strength.
 *
 * ## Where in the cell
 *
 * At the centre, where the trilinear brick's strain is most accurate (and the incompatible modes
 * add nothing, `./hex8.js`): one value a cell, which is what a voxel field drawn on the part shows.
 *
 * Results are plain `Float64Array`s, each over a buffer of its own, so a worker transfers them and
 * a caller never puts them in a reactive store (`CLAUDE.md`, Performance). Framework-free.
 *
 * @module core/analysis/fem/stress
 */

import { centroidStrainMatrix, isotropicElasticity } from './hex8.js'

/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {[number, number, number]} Vec3 */

/**
 * @typedef {object} ElementStresses
 * @property {Float64Array} stressMpa Six a cell, Voigt order xx, yy, zz, xy, yz, zx, MPa.
 * @property {Float64Array} vonMisesMpa One a cell.
 * @property {Float64Array} maxPrincipalMpa One a cell: the largest principal stress (the most tensile direction).
 * @property {Float64Array} layerNormalMpa σ_nn, the stress straight across the layers, tension positive.
 * @property {Float64Array} layerShearMpa The shear on the layer plane, its magnitude.
 */

/**
 * The von Mises equivalent of the stress at `s[offset … offset + 5]`.
 *
 * @param {ArrayLike<number>} s Voigt order xx, yy, zz, xy, yz, zx.
 * @param {number} offset
 * @returns {number} MPa.
 */
export function vonMises(s, offset) {
  const xx = s[offset], yy = s[offset + 1], zz = s[offset + 2]
  const xy = s[offset + 3], yz = s[offset + 4], zx = s[offset + 5]
  const a = xx - yy, b = yy - zz, c = zz - xx
  return Math.sqrt(0.5 * (a * a + b * b + c * c) + 3 * (xy * xy + yz * yz + zx * zx))
}

/**
 * The largest principal stress of the stress at `s[offset … offset + 5]`: the largest eigenvalue of
 * the symmetric 3 × 3 tensor, in closed form (the trigonometric solution of the characteristic
 * cubic; Smith, "Eigenvalues of a symmetric 3 × 3 matrix", Comm. ACM 4 (1961) 168).
 *
 * @param {ArrayLike<number>} s Voigt order xx, yy, zz, xy, yz, zx.
 * @param {number} offset
 * @returns {number} MPa.
 */
export function maxPrincipal(s, offset) {
  const xx = s[offset], yy = s[offset + 1], zz = s[offset + 2]
  const xy = s[offset + 3], yz = s[offset + 4], zx = s[offset + 5]
  const offDiagonal = xy * xy + yz * yz + zx * zx
  const mean = (xx + yy + zz) / 3
  const a = xx - mean, b = yy - mean, c = zz - mean
  const p = Math.sqrt((a * a + b * b + c * c + 2 * offDiagonal) / 6)
  if (p === 0) return mean
  // det((σ − mean·I) / p) / 2, held to [−1, 1] against rounding.
  const det = (a * (b * c - yz * yz) - xy * (xy * c - yz * zx) + zx * (xy * yz - b * zx)) / (p * p * p)
  const r = Math.min(1, Math.max(-1, det / 2))
  return mean + 2 * p * Math.cos(Math.acos(r) / 3)
}

/**
 * The stress on the plane normal to `direction`: writes [σ_nn, |τ|] into `out`.
 *
 * @param {ArrayLike<number>} s Voigt order, at `offset`.
 * @param {number} offset
 * @param {Readonly<Vec3>} direction Any non-zero length; the sign does not matter.
 * @param {Float64Array} out Two numbers, overwritten.
 */
export function layerStress(s, offset, direction, out) {
  const length = Math.hypot(direction[0], direction[1], direction[2])
  const nx = direction[0] / length, ny = direction[1] / length, nz = direction[2] / length
  const xx = s[offset], yy = s[offset + 1], zz = s[offset + 2]
  const xy = s[offset + 3], yz = s[offset + 4], zx = s[offset + 5]
  const tx = xx * nx + xy * ny + zx * nz
  const ty = xy * nx + yy * ny + yz * nz
  const tz = zx * nx + yz * ny + zz * nz
  const normal = tx * nx + ty * ny + tz * nz
  out[0] = normal
  out[1] = Math.hypot(tx - normal * nx, ty - normal * ny, tz - normal * nz)
}

/**
 * The stress at every cell's centre from the nodal displacements.
 *
 * @param {VoxelGrid} grid
 * @param {Float64Array} displacementMm Three a node (x, y, z), mm.
 * @param {{ modulusMpa: number, poissonRatio: number }} material
 * @param {Readonly<Vec3>} buildDirection The printer's +Z in the body's frame.
 * @returns {ElementStresses}
 * @throws {RangeError} For a displacement array of the wrong length or a zero build direction.
 */
export function elementStresses(grid, displacementMm, material, buildDirection) {
  if (displacementMm.length !== grid.nodeCount * 3) {
    throw new RangeError(`stress: ${displacementMm.length} displacements for ${grid.nodeCount} nodes`)
  }
  if (!(Math.hypot(buildDirection[0], buildDirection[1], buildDirection[2]) > 0)) {
    throw new RangeError('stress: the build direction must not be zero')
  }
  const d = isotropicElasticity(material.modulusMpa, material.poissonRatio)
  const b = centroidStrainMatrix(grid.cellSizeMm)
  // D·B₀, 6 × 24: a cell's stress straight from its 24 displacements.
  const db = new Float64Array(144)
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 24; c++) {
      let s = 0
      for (let t = 0; t < 6; t++) s += d[r * 6 + t] * b[t * 24 + c]
      db[r * 24 + c] = s
    }
  }
  const count = grid.elementCount
  const stressMpa = new Float64Array(count * 6)
  const vonMisesMpa = new Float64Array(count)
  const maxPrincipalMpa = new Float64Array(count)
  const layerNormalMpa = new Float64Array(count)
  const layerShearMpa = new Float64Array(count)
  const local = new Float64Array(24)
  const layer = new Float64Array(2)
  const nodes = grid.elementNodes
  for (let e = 0; e < count; e++) {
    for (let a = 0; a < 8; a++) {
      const n = 3 * nodes[e * 8 + a]
      local[3 * a] = displacementMm[n]
      local[3 * a + 1] = displacementMm[n + 1]
      local[3 * a + 2] = displacementMm[n + 2]
    }
    const o = e * 6
    for (let r = 0; r < 6; r++) {
      let s = 0
      const row = r * 24
      for (let c = 0; c < 24; c++) s += db[row + c] * local[c]
      stressMpa[o + r] = s
    }
    vonMisesMpa[e] = vonMises(stressMpa, o)
    maxPrincipalMpa[e] = maxPrincipal(stressMpa, o)
    layerStress(stressMpa, o, buildDirection, layer)
    layerNormalMpa[e] = layer[0]
    layerShearMpa[e] = layer[1]
  }
  return { stressMpa, vonMisesMpa, maxPrincipalMpa, layerNormalMpa, layerShearMpa }
}
