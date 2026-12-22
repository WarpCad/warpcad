// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A body's mass properties (`TODO/FIND-core-135`): volume, centroid and inertia tensor, for
 * the strength and vibration tools `docs/decisions/3d-print-analysis.md` plans.
 *
 * ## What is measured
 *
 * The triangles the export would write, not the kernel's union: {@link closedShellsOf} takes
 * `exportSolidsOf` (a gear set's parts one by one, a hidden part left out) and repairs each
 * shell with `makeWatertight`, exactly as `check_printability` does
 * (`src/ai/tools/printability.js`). A shell still open after repair is refused with the same
 * sentence that check gives, because an open surface encloses no definite volume.
 *
 * ## How
 *
 * The divergence theorem turns each volume integral (1, x, y, z, x², y², z², xy, yz, zx) into
 * a sum over the surface triangles; the per-triangle closed forms are Eberly's ("Polyhedral
 * Mass Properties (Revisited)", 2002). Volume is the first of those sums, not a second
 * implementation of `measurements.measureVolume`: the spec checks the two agree with
 * `analyseGeometry` (`src/core/kernel/measure.js`). Coordinates are taken relative to the
 * shells' box centre before summing, so a part far from the origin loses no precision.
 *
 * ## Units
 *
 * Millimetres in. Volume mm³, centroid mm, and the inertia tensor at **unit density**, mm⁵
 * (∫r² dV). Multiplying by a density in t/mm³ gives t·mm²; that is `core-136`'s job, not
 * this module's. The tensor is about the centroid, on world axes, with the products of
 * inertia carried negated (`I_xy = −∫xy dV`), the convention whose eigenvalues are the
 * principal moments.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure). Results are memoised by
 * geometry object, like `measure.js`'s cache: kernel values are immutable, so identity is
 * "unchanged".
 *
 * @module core/analysis/massProperties
 */

import modeling from '@jscad/modeling'

import { exportSolidsOf } from '../kernel/group.js'
import { triangleSoup } from '../kernel/meshQuery.js'
import { makeWatertight, openEdgesOf } from '../kernel/watertight.js'

const { geometries } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('../kernel/group.js').Group} Group */
/** @typedef {[number, number, number]} Vec3Mm */
/** @typedef {[Vec3Mm, Vec3Mm, Vec3Mm]} Matrix3 */

/**
 * @typedef {object} Refusal
 * @property {false} ok
 * @property {string} reason One sentence a person can act on.
 */

/**
 * @typedef {object} ClosedShells
 * @property {true} ok
 * @property {Geom3[]} shells The repaired solids the export would write, each closed.
 */

/**
 * @typedef {object} MassProperties
 * @property {true} ok
 * @property {number} volumeMm3 mm³.
 * @property {Vec3Mm} centroidMm The centre of volume, mm, world frame.
 * @property {Matrix3} inertiaTensorMm5 About the centroid, world axes, unit density, mm⁵.
 *   Symmetric; off-diagonals are the negated products of inertia.
 * @property {Vec3Mm} principalMomentsMm5 The tensor's eigenvalues, largest first, mm⁵.
 * @property {Matrix3} principalAxes Unit world vectors, one per principal moment, same order.
 */

/** @typedef {MassProperties | Refusal} MassPropertiesResult */
/** @typedef {ClosedShells | Refusal} ClosedShellsResult */

/** @type {WeakMap<object, ClosedShellsResult>} */
const shellsCache = new WeakMap()
/** @type {WeakMap<object, MassPropertiesResult>} */
const massCache = new WeakMap()

/**
 * The closed shells a body's export writes (`exportSolidsOf`, then `makeWatertight`), or a
 * refusal naming why there are none: no solid, or open or non-manifold edges after repair
 * (counted by `openEdgesOf`, the walk `check_printability` reports). Memoised by geometry
 * object. Shared with `./sectionProperties.js`, so a mass and a section are of one surface.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @returns {ClosedShellsResult}
 */
export function closedShellsOf(geometry) {
  const known = shellsCache.get(geometry)
  if (known !== undefined) return known
  const result = findClosedShells(geometry)
  shellsCache.set(geometry, result)
  return result
}

/**
 * @param {Geom3 | Group} geometry
 * @returns {ClosedShellsResult}
 */
function findClosedShells(geometry) {
  /** @type {{ part?: string, solid: Geom3 }[]} */
  let exported
  try {
    exported = exportSolidsOf(geometry)
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error)
    return { ok: false, reason: `It has no solid geometry to measure: ${why}.` }
  }
  const solids = exported
    .map(({ solid }) => solid)
    .filter((solid) => solid && Array.isArray(solid.polygons) && geometries.geom3.toPolygons(solid).length > 0)
  if (solids.length === 0) return { ok: false, reason: 'It has no solid geometry to measure.' }
  const shells = solids.map((solid) => makeWatertight(solid))
  let openEdges = 0
  /** @type {number[][]} */
  const where = []
  for (const shell of shells) {
    const open = openEdgesOf(shell)
    openEdges += open.openEdges
    where.push(...open.where)
  }
  if (openEdges > 0) {
    return {
      ok: false,
      reason:
        `Not watertight: ${openEdges} edge${openEdges === 1 ? ' is' : 's are'} open or shared by more than two faces, ` +
        `first at ${pointText(where[0])}. Mass and section properties need a closed solid; repair it first.`,
    }
  }
  return { ok: true, shells }
}

/**
 * @param {number[] | undefined} point
 * @returns {string}
 */
function pointText(point) {
  if (point === undefined) return 'an unknown point'
  return `(${point.map((value) => (Math.round(value * 100) / 100 + 0).toString()).join(', ')}) mm`
}

/**
 * Volume, centroid and inertia tensor of a closed body, by the divergence theorem over the
 * triangles its export writes. Unit density: the tensor is mm⁵ (see the module comment).
 * Refused with a sentence, never NaN, for an open, non-manifold, empty, zero-volume or
 * inside-out body.
 *
 * @param {Geom3 | Group} geometry Document millimetres.
 * @returns {MassPropertiesResult}
 */
export function massPropertiesOf(geometry) {
  const known = massCache.get(geometry)
  if (known !== undefined) return known
  const result = computeMassProperties(geometry)
  massCache.set(geometry, result)
  return result
}

/**
 * @param {Geom3 | Group} geometry
 * @returns {MassPropertiesResult}
 */
function computeMassProperties(geometry) {
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return closed
  const soups = closed.shells.map((shell) => triangleSoup(shell))

  // A reference point inside the shells' box, so the sums below are of small numbers.
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const soup of soups) {
    const p = soup.positions
    for (let index = 0; index < p.length; index += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = p[index + axis]
        if (value < min[axis]) min[axis] = value
        if (value > max[axis]) max[axis] = value
      }
    }
  }
  if (!(max[0] >= min[0])) return { ok: false, reason: 'It has no solid geometry to measure.' }
  const ox = (min[0] + max[0]) / 2
  const oy = (min[1] + max[1]) / 2
  const oz = (min[2] + max[2]) / 2
  const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2])

  // ∫1, ∫x, ∫y, ∫z, ∫x², ∫y², ∫z², ∫xy, ∫yz, ∫zx — before Eberly's constant factors.
  const sums = new Float64Array(10)
  for (const soup of soups) accumulate(soup.positions, soup.count, ox, oy, oz, sums)
  const volume = sums[0] / 6
  const sx = sums[1] / 24
  const sy = sums[2] / 24
  const sz = sums[3] / 24
  const sxx = sums[4] / 60
  const syy = sums[5] / 60
  const szz = sums[6] / 60
  const sxy = sums[7] / 120
  const syz = sums[8] / 120
  const szx = sums[9] / 120

  // Zero to within rounding of a box this size: a sliver of zero thickness, or nothing.
  if (Math.abs(volume) <= 1e-9 * diagonal ** 3) {
    return { ok: false, reason: 'It encloses no volume (a surface of zero thickness), so it has no mass properties.' }
  }
  if (volume < 0) {
    return { ok: false, reason: 'It is inside out (its faces point inward), so its volume reads negative; flip it first.' }
  }

  const cx = sx / volume
  const cy = sy / volume
  const cz = sz / volume
  const xx = syy + szz - volume * (cy * cy + cz * cz)
  const yy = sxx + szz - volume * (cx * cx + cz * cz)
  const zz = sxx + syy - volume * (cx * cx + cy * cy)
  const xy = -(sxy - volume * cx * cy)
  const yz = -(syz - volume * cy * cz)
  const zx = -(szx - volume * cz * cx)
  /** @type {Matrix3} */
  const inertiaTensorMm5 = [
    [xx, xy, zx],
    [xy, yy, yz],
    [zx, yz, zz],
  ]
  const { values, vectors } = symmetricEigen3(inertiaTensorMm5)
  return {
    ok: true,
    volumeMm3: volume,
    centroidMm: [cx + ox, cy + oy, cz + oz],
    inertiaTensorMm5,
    principalMomentsMm5: values,
    principalAxes: vectors,
  }
}

/**
 * Add one soup's triangles to the ten surface sums (Eberly 2002), each corner taken
 * relative to `(ox, oy, oz)`. Triangles wind counter-clockwise seen from outside, as every
 * `@jscad/modeling` polygon does.
 *
 * @param {Float64Array} p `count × 9` corners, mm.
 * @param {number} count
 * @param {number} ox
 * @param {number} oy
 * @param {number} oz
 * @param {Float64Array} sums Ten running sums, mutated.
 */
function accumulate(p, count, ox, oy, oz, sums) {
  for (let triangle = 0; triangle < count; triangle += 1) {
    const o = triangle * 9
    const x0 = p[o] - ox
    const y0 = p[o + 1] - oy
    const z0 = p[o + 2] - oz
    const x1 = p[o + 3] - ox
    const y1 = p[o + 4] - oy
    const z1 = p[o + 5] - oz
    const x2 = p[o + 6] - ox
    const y2 = p[o + 7] - oy
    const z2 = p[o + 8] - oz
    const a1 = x1 - x0
    const b1 = y1 - y0
    const c1 = z1 - z0
    const a2 = x2 - x0
    const b2 = y2 - y0
    const c2 = z2 - z0
    const d0 = b1 * c2 - b2 * c1
    const d1 = a2 * c1 - a1 * c2
    const d2 = a1 * b2 - a2 * b1

    // Eberly's subexpressions, per axis: f1 = Σw, f2 = Σw², f3 = Σw³, g_i = ∂f3/∂w_i-ish.
    const tx0 = x0 + x1
    const f1x = tx0 + x2
    const tx1 = x0 * x0
    const tx2 = tx1 + x1 * tx0
    const f2x = tx2 + x2 * f1x
    const f3x = x0 * tx1 + x1 * tx2 + x2 * f2x
    const g0x = f2x + x0 * (f1x + x0)
    const g1x = f2x + x1 * (f1x + x1)
    const g2x = f2x + x2 * (f1x + x2)

    const ty0 = y0 + y1
    const f1y = ty0 + y2
    const ty1 = y0 * y0
    const ty2 = ty1 + y1 * ty0
    const f2y = ty2 + y2 * f1y
    const f3y = y0 * ty1 + y1 * ty2 + y2 * f2y
    const g0y = f2y + y0 * (f1y + y0)
    const g1y = f2y + y1 * (f1y + y1)
    const g2y = f2y + y2 * (f1y + y2)

    const tz0 = z0 + z1
    const f1z = tz0 + z2
    const tz1 = z0 * z0
    const tz2 = tz1 + z1 * tz0
    const f2z = tz2 + z2 * f1z
    const f3z = z0 * tz1 + z1 * tz2 + z2 * f2z
    const g0z = f2z + z0 * (f1z + z0)
    const g1z = f2z + z1 * (f1z + z1)
    const g2z = f2z + z2 * (f1z + z2)

    sums[0] += d0 * f1x
    sums[1] += d0 * f2x
    sums[2] += d1 * f2y
    sums[3] += d2 * f2z
    sums[4] += d0 * f3x
    sums[5] += d1 * f3y
    sums[6] += d2 * f3z
    sums[7] += d0 * (y0 * g0x + y1 * g1x + y2 * g2x)
    sums[8] += d1 * (z0 * g0y + z1 * g1y + z2 * g2y)
    sums[9] += d2 * (x0 * g0z + x1 * g1z + x2 * g2z)
  }
}

/**
 * Eigenvalues and unit eigenvectors of a symmetric 3 × 3 matrix, by cyclic Jacobi rotations.
 * Values largest first; `vectors[i]` belongs to `values[i]`.
 *
 * @param {Matrix3} matrix Symmetric; not modified.
 * @returns {{ values: Vec3Mm, vectors: Matrix3 }}
 */
export function symmetricEigen3(matrix) {
  const a = matrix.map((row) => [...row])
  // Columns of v are the eigenvectors.
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  const scale = Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]) + Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2])
  for (let sweep = 0; sweep < 50; sweep += 1) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2])
    if (!(off > 1e-15 * scale)) break
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (a[p][q] === 0) continue
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      for (let k = 0; k < 3; k += 1) {
        const akp = a[k][p]
        const akq = a[k][q]
        a[k][p] = c * akp - s * akq
        a[k][q] = s * akp + c * akq
      }
      for (let k = 0; k < 3; k += 1) {
        const apk = a[p][k]
        const aqk = a[q][k]
        a[p][k] = c * apk - s * aqk
        a[q][k] = s * apk + c * aqk
      }
      for (let k = 0; k < 3; k += 1) {
        const vkp = v[k][p]
        const vkq = v[k][q]
        v[k][p] = c * vkp - s * vkq
        v[k][q] = s * vkp + c * vkq
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i])
  /** @type {Vec3Mm} */
  const values = [a[order[0]][order[0]], a[order[1]][order[1]], a[order[2]][order[2]]]
  /** @type {Matrix3} */
  const vectors = /** @type {Matrix3} */ (order.map((column) => [v[0][column], v[1][column], v[2][column]]))
  return { values, vectors }
}
