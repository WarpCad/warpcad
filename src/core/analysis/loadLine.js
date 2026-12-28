// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a load on a side of a lightened mesh acts (`TODO/FIND-core-202`).
 *
 * Lighten keeps the whole of a loaded or kept face, but the mesh it stores bevels that face's edges unevenly
 * (`./topopt/extract.js`), so the middle of what is left is to one side and a straight pull there bends the part. What
 * the face's middle was cannot be read off the mesh, and the original may since have been edited or deleted. So Lighten
 * saves it when the mesh lands, for each flat side it loaded or kept, on the part's `import.mesh` record as
 * {@link LOAD_LINES_PARAM}. The field is optional and the kernel does not read it: a file without it, or a build that
 * does not know it, has the same body and the load on what is left of the face.
 *
 * ## Following the body, or not
 *
 * The points are in the stored mesh's own coordinates. {@link loadLinesOf} compares every vertex of the body with the
 * stored mesh's. A body that is that mesh moved, turned, resized or mirrored gives one affine map, which carries the
 * points. Anything else (cut, joined, a group) gives none, and there are no lines. A saved face that no longer looks
 * squarely along a world axis is nobody's side, so it is left out too.
 *
 * Framework-free. World millimetres.
 *
 * @module core/analysis/loadLine
 */

import modeling from '@jscad/modeling'

import { MESH_ASSET_OP, decodeMeshAsset } from '../../io/meshAsset.js'
import { IMPORT_MESH_OP } from '../../io/meshPart.js'
import { USER_PART_PREFIX } from '../userPart.js'
import { SIDES } from './mesh/regions.js'

const { geom3 } = modeling.geometries

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('./mesh/regions.js').Side} Side */
/** @typedef {Partial<Record<Side, Vec3>>} FaceMiddles The middle of the face on each side, mm. */

/** The `import.mesh` param the middles are saved in: {@link FaceMiddles}, in the stored mesh's coordinates. */
export const LOAD_LINES_PARAM = 'faceMiddlesMm'

/** A triangle whose corners are all this near the outermost plane is on that side's face, mm (`topopt/keptFaces.js`'s). */
const ON_FACE_MM = 1e-4
/** How far a vertex may be from where the map puts it, as a share of the body's size: rounding, and nothing else. */
const SAME_SHAPE = 1e-7
/** One less the cosine of the angle a face may be off a world axis and still be that side. */
const SQUARE = 1e-9

/**
 * The middle, by area, of a body's flat face on one side.
 *
 * @param {import('../kernel/meshQuery.js').TriangleSoup} soup The body's triangles, world mm.
 * @param {Side} side
 * @returns {Vec3 | null} `null` when the outermost part of that side is not flat: an edge, a point or a round.
 */
export function faceMiddleMm(soup, side) {
  const [axis, sign] = SIDES[side]
  const p = soup.positions
  let end = -Infinity
  for (let i = axis; i < 9 * soup.count; i += 3) end = Math.max(end, sign * p[i])
  /** @type {Vec3} */
  const sum = [0, 0, 0]
  let area = 0
  for (let t = 0; t < soup.count; t += 1) {
    const o = 9 * t
    if (Math.min(sign * p[o + axis], sign * p[o + 3 + axis], sign * p[o + 6 + axis]) < end - ON_FACE_MM) continue
    for (let d = 0; d < 3; d += 1) sum[d] += (soup.areas[t] * (p[o + d] + p[o + 3 + d] + p[o + 6 + d])) / 3
    area += soup.areas[t]
  }
  return area > 0 ? [sum[0] / area, sum[1] / area, sum[2] / area] : null
}

/**
 * Where a load on each side of a body acts, for a body that is a lightened mesh as it landed, or that mesh moved,
 * turned, resized or mirrored.
 *
 * @param {import('../document.js').WarpDocument} document
 * @param {import('../document.js').Body} body One of the document's.
 * @returns {FaceMiddles} By the body's sides as it stands, world mm. Empty for every other body.
 */
export function loadLinesOf(document, body) {
  const stored = storedMeshOf(document, body.recordId)
  if (stored === null || !geom3.isA(body.geometry)) return {}
  const map = mapOf(stored.mesh, geom3.toPolygons(/** @type {any} */ (body.geometry)))
  if (map === null) return {}
  /** @type {FaceMiddles} */
  const lines = {}
  for (const [side, middle] of stored.middles) {
    const [axis, sign] = SIDES[side]
    // The way the face looks now: across both edges that lie in it, and out of the body.
    const normal = cross(map.columns[(axis + 1) % 3], map.columns[(axis + 2) % 3])
    const out = sign * Math.sign(dot(normal, map.columns[axis])) * (1 / Math.hypot(...normal))
    for (const [name, [d, way]] of /** @type {[Side, [0 | 1 | 2, 1 | -1]][]} */ (Object.entries(SIDES))) {
      if (way * out * normal[d] >= 1 - SQUARE) lines[name] = applied(map, middle)
    }
  }
  return lines
}

/**
 * The stored mesh under a body that no other body was made part of, with the middles saved on it.
 *
 * @param {import('../document.js').WarpDocument} document
 * @param {string} recordId
 * @returns {{ mesh: import('../../io/meshAsset.js').IndexedMesh, middles: [Side, Vec3][] } | null}
 */
function storedMeshOf(document, recordId) {
  const visited = new Set()
  /** @type {any} */
  let record = document.recordOf(recordId)
  while (record !== undefined && !String(record.op).startsWith(USER_PART_PREFIX)) {
    // A boolean or a group takes operands; a part of a group is no whole body.
    if (record.operands !== undefined || typeof record.target !== 'string' || visited.has(record.id)) return null
    visited.add(record.id)
    record = document.recordOf(record.target)
  }
  const definition = record === undefined ? undefined : document.userParts().find((part) => part.op === record.op)
  const model = definition?.records.find((entry) => entry.id === definition.result)
  if (definition === undefined || model?.op !== IMPORT_MESH_OP) return null
  const saved = model.params?.[LOAD_LINES_PARAM]
  if (saved === null || typeof saved !== 'object') return null
  // From a file, so checked: anything that is not a point is passed over.
  const middles = /** @type {Side[]} */ (Object.keys(SIDES))
    .filter((side) => Object.hasOwn(saved, side) && Array.isArray(saved[side]) && saved[side].length === 3 && saved[side].every(Number.isFinite))
    .map((side) => /** @type {[Side, Vec3]} */ ([side, saved[side]]))
  const asset = definition.records.find((entry) => entry.op === MESH_ASSET_OP && entry.id === model.target)
  if (middles.length === 0 || asset === undefined) return null
  return { mesh: decodeMeshAsset(/** @type {any} */ (asset)), middles }
}

/** @typedef {{ columns: [Vec3, Vec3, Vec3], from: Vec3, to: Vec3 }} AffineMap `x` goes to `to + columns · (x − from)`. */

/**
 * The one affine map that takes the stored mesh onto a body's polygons, vertex for vertex.
 *
 * @param {import('../../io/meshAsset.js').IndexedMesh} mesh
 * @param {readonly { vertices: ArrayLike<number>[] }[]} polygons
 * @returns {AffineMap | null} `null` when the body is not that mesh.
 */
function mapOf({ positions, indices }, polygons) {
  if (polygons.length !== indices.length / 3 || polygons.some((polygon) => polygon.vertices.length !== 3)) return null
  /** @param {number} corner @returns {Vec3} */
  const storedAt = (corner) => [positions[3 * indices[corner]], positions[3 * indices[corner] + 1], positions[3 * indices[corner] + 2]]
  // A mirror turns each polygon's corners round.
  for (const mirrored of [false, true]) {
    /** @param {number} corner */
    const bodyAt = (corner) => polygons[Math.floor(corner / 3)].vertices[mirrored ? 2 - (corner % 3) : corner % 3]
    const map = fitted(indices.length, storedAt, bodyAt)
    if (map !== null) return map
  }
  return null
}

/**
 * @param {number} count
 * @param {(corner: number) => Vec3} storedAt
 * @param {(corner: number) => ArrayLike<number>} bodyAt
 * @returns {AffineMap | null}
 */
function fitted(count, storedAt, bodyAt) {
  /** The corner that gives the most, and how much. @param {(at: Vec3) => number} measure */
  const best = (measure) => {
    let found = 0
    let most = -Infinity
    for (let corner = 0; corner < count; corner += 1) {
      const value = measure(storedAt(corner))
      if (value > most) [found, most] = [corner, value]
    }
    return found
  }
  // Four corners as far from one plane as the mesh has them.
  const from = storedAt(0)
  const first = best((at) => Math.hypot(...minus(at, from)))
  const u = minus(storedAt(first), from)
  const second = best((at) => Math.hypot(...cross(u, minus(at, from))))
  const v = minus(storedAt(second), from)
  const across = cross(u, v)
  const third = best((at) => Math.abs(dot(across, minus(at, from))))
  const w = minus(storedAt(third), from)
  const volume = dot(across, w)
  const size = Math.hypot(...u)
  if (!(Math.abs(volume) > 1e-9 * size ** 3)) return null

  const to = vec(bodyAt(0))
  const [bu, bv, bw] = [first, second, third].map((corner) => minus(vec(bodyAt(corner)), to))
  // The rows of the inverse of [u v w], times the body's edges.
  const rows = [cross(v, w), cross(w, u), across]
  const columns = /** @type {[Vec3, Vec3, Vec3]} */ ([0, 1, 2].map((c) => [0, 1, 2].map((r) => (bu[r] * rows[0][c] + bv[r] * rows[1][c] + bw[r] * rows[2][c]) / volume)))
  const map = { columns, from, to }
  const near = SAME_SHAPE * Math.max(size, Math.hypot(...bu), Math.hypot(...to))
  for (let corner = 0; corner < count; corner += 1) {
    if (!(Math.hypot(...minus(applied(map, storedAt(corner)), vec(bodyAt(corner)))) <= near)) return null
  }
  return map
}

/** @param {ArrayLike<number>} a @returns {Vec3} */
const vec = (a) => [a[0], a[1], a[2]]
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
/** @param {Vec3} a @param {Vec3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** @param {AffineMap} map @param {Vec3} at @returns {Vec3} */
function applied({ columns, from, to }, at) {
  const d = minus(at, from)
  return /** @type {Vec3} */ ([0, 1, 2].map((r) => to[r] + columns[0][r] * d[0] + columns[1][r] * d[1] + columns[2][r] * d[2]))
}
