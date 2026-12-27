// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The surface of an optimised density field (`TODO/FIND-core-143`): a closed triangle mesh around
 * the cells whose density is above an iso value, in document millimetres, and the same surface as
 * a kernel solid repaired by `makeWatertight` (`io-004`), the repair every export runs.
 *
 * ## How
 *
 * Marching cubes over the cell centres, with each cube split into six tetrahedra that share its
 * main diagonal (the Freudenthal, or Kuhn, split). Neighbouring cubes split their shared face
 * along the same diagonal, so the tetrahedra fit face to face, and marching a tetrahedron has no
 * ambiguous case: the surface is closed and manifold by construction, which plain marching cubes
 * with the 256-case table is not (its face ambiguity leaves holes). The field is padded with a
 * layer of zeros all round, so the surface closes at the edge of the grid.
 *
 * A vertex is made once per lattice edge it lies on and shared by every triangle that uses it.
 * Its position along the edge is held to 5 % … 95 %, so no two vertices come closer than a
 * twentieth of a cell and the export's weld (`measureEpsilon`, 1e-5 of the part's size) never
 * fuses two of them. Each triangle faces from the inside to the outside of its tetrahedron.
 *
 * On a field of 0s and 1s at iso 0.5 the surface lies on the cells' own faces where they are flat
 * (a kept mounting face is reproduced on its plane). A convex edge is cut by half a cell, a 45° chamfer, or left square,
 * by which way it faces: the split's diagonal runs through some edges and across others. A box keeps two of the four edges
 * along each axis, so what is left of a flat face is not centred on it (`TODO/FIND-core-185`).
 *
 * ## Onto the original's planes
 *
 * The cells' faces are where whole cells put them, up to half a cell from the body they were cut from.
 * {@link moveSurface} moves the surface by a map of each axis onto itself (`./keptFaces.js` makes it),
 * so a face on a lattice plane lands on the original's plane (`TODO/FIND-core-153`).
 *
 * ## The result is a mesh
 *
 * A surface from a density field is a mesh, so in the document it is a mesh asset (`asset.mesh`,
 * `src/io/meshAsset.js`), not editable features: it has no sketch, no dimensions and no history
 * to change. The positions and indices here are the asset's layout before encoding.
 *
 * Framework-free, DOM-free, worker-safe.
 *
 * @module core/analysis/topopt/extract
 */

import modeling from '@jscad/modeling'

import { makeWatertight, openEdgesOf } from '../../kernel/watertight.js'

const { geometries } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number, number]} Vec3 */

/** The nearest a vertex comes to a sample point, as a share of the lattice edge. */
const EDGE_MARGIN = 0.05

/** The six tetrahedra of a cube, as cube-corner bits (x = 1, y = 2, z = 4), all on the 0–7 diagonal. */
const TETRAHEDRA = [
  [0, 1, 3, 7],
  [0, 1, 5, 7],
  [0, 2, 3, 7],
  [0, 2, 6, 7],
  [0, 4, 5, 7],
  [0, 4, 6, 7],
]

/**
 * @typedef {object} FieldInput
 * @property {ArrayLike<number>} field One value a cell, cell order (`core-140`'s numbering).
 * @property {[number, number, number]} dims Cells along x, y and z.
 * @property {Vec3} originMm The low corner of cell (0, 0, 0).
 * @property {number} cellSizeMm
 */

/**
 * @typedef {object} ExtractedSurface
 * @property {true} ok
 * @property {Float64Array} positions Three a vertex, mm.
 * @property {Uint32Array} indices Three a triangle, counter-clockwise seen from outside.
 * @property {number} vertexCount
 * @property {number} triangleCount
 * @property {number} volumeMm3 The volume the mesh encloses.
 * @property {number} openEdges After `makeWatertight`, by `openEdgesOf`: 0 for a closed surface.
 * @property {Geom3} geometry The same surface as a kernel solid, after `makeWatertight`.
 */

/** @typedef {{ ok: false, reason: string }} ExtractRefusal */

/**
 * Where planes square to the world axes go: for each axis, `[from, to]` pairs in mm, both ascending. A
 * coordinate between two pairs moves in proportion; one outside them moves as the end pair does.
 *
 * @typedef {[[number, number][], [number, number][], [number, number][]]} AxisMaps
 */

/**
 * Extract the closed surface of a cell field.
 *
 * @param {FieldInput} input
 * @param {{ iso?: number }} [options] `iso`: default 0.5.
 * @returns {ExtractedSurface | ExtractRefusal}
 */
export function extractSurface(input, options = {}) {
  const iso = options.iso ?? 0.5
  const { field, dims, originMm, cellSizeMm: h } = input
  const [nx, ny, nz] = dims
  if (![nx, ny, nz].every((n) => Number.isInteger(n) && n >= 1)) return { ok: false, reason: 'The field needs whole positive dimensions.' }
  if (field.length !== nx * ny * nz) {
    return { ok: false, reason: `The field has ${field.length} values for ${nx} × ${ny} × ${nz} = ${nx * ny * nz} cells.` }
  }
  if (!(h > 0)) return { ok: false, reason: 'The cell size must be a positive number of millimetres.' }
  // Samples on the padded lattice: sample (a, b, c) is cell (a − 1, b − 1, c − 1), 0 outside.
  const sx = nx + 2
  const sy = ny + 2
  const sz = nz + 2
  const sample = new Float64Array(sx * sy * sz)
  let any = false
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const v = field[i + nx * (j + ny * k)]
        sample[i + 1 + sx * (j + 1 + sy * (k + 1))] = v
        if (v > iso) any = true
      }
    }
  }
  if (!any) return { ok: false, reason: `No cell is above ${iso}, so there is no surface: the field is empty.` }

  const corner = [0, 1, sx, sx + 1, sx * sy, sx * sy + 1, sx * sy + sx, sx * sy + sx + 1]
  /** @type {Map<number, number>} Lattice edge (lo · samples + hi) → vertex. */
  const vertexOf = new Map()
  /** @type {number[]} */
  const positions = []
  /** @type {number[]} */
  const indices = []
  const samples = sample.length
  const at = new Float64Array(3)
  const bt = new Float64Array(3)

  /** @param {number} s @param {Float64Array} out */
  const samplePosition = (s, out) => {
    out[0] = originMm[0] + ((s % sx) - 0.5) * h
    out[1] = originMm[1] + ((Math.floor(s / sx) % sy) - 0.5) * h
    out[2] = originMm[2] + (Math.floor(s / (sx * sy)) - 0.5) * h
  }

  /** @param {number} inside @param {number} outside @returns {number} */
  const vertex = (inside, outside) => {
    const lo = Math.min(inside, outside)
    const hi = Math.max(inside, outside)
    const key = lo * samples + hi
    const known = vertexOf.get(key)
    if (known !== undefined) return known
    const a = sample[lo]
    const b = sample[hi]
    let t = (iso - a) / (b - a)
    if (!Number.isFinite(t)) t = 0.5
    t = Math.min(1 - EDGE_MARGIN, Math.max(EDGE_MARGIN, t))
    samplePosition(lo, at)
    samplePosition(hi, bt)
    const index = positions.length / 3
    positions.push(at[0] + t * (bt[0] - at[0]), at[1] + t * (bt[1] - at[1]), at[2] + t * (bt[2] - at[2]))
    vertexOf.set(key, index)
    return index
  }

  const p = [0, 0, 0, 0]
  /** @type {number[]} */
  const ins = []
  /** @type {number[]} */
  const outs = []
  for (let c = 0; c < sz - 1; c++) {
    for (let b = 0; b < sy - 1; b++) {
      for (let a = 0; a < sx - 1; a++) {
        const base = a + sx * (b + sy * c)
        let above = 0
        for (let q = 0; q < 8; q++) if (sample[base + corner[q]] > iso) above += 1
        if (above === 0 || above === 8) continue
        for (const tet of TETRAHEDRA) {
          ins.length = 0
          outs.length = 0
          for (let q = 0; q < 4; q++) {
            p[q] = base + corner[tet[q]]
            if (sample[p[q]] > iso) ins.push(p[q])
            else outs.push(p[q])
          }
          if (ins.length === 0 || ins.length === 4) continue
          if (ins.length === 1) {
            triangle(vertex(ins[0], outs[0]), vertex(ins[0], outs[1]), vertex(ins[0], outs[2]))
          } else if (ins.length === 3) {
            triangle(vertex(ins[0], outs[0]), vertex(ins[1], outs[0]), vertex(ins[2], outs[0]))
          } else {
            const a0 = vertex(ins[0], outs[0])
            const a1 = vertex(ins[0], outs[1])
            const b1 = vertex(ins[1], outs[1])
            const b0 = vertex(ins[1], outs[0])
            triangle(a0, a1, b1)
            triangle(a0, b1, b0)
          }
        }
      }
    }
  }

  /**
   * Add a triangle facing from the tetrahedron's inside corners to its outside ones.
   * @param {number} i0 @param {number} i1 @param {number} i2
   */
  function triangle(i0, i1, i2) {
    const ux = positions[3 * i1] - positions[3 * i0]
    const uy = positions[3 * i1 + 1] - positions[3 * i0 + 1]
    const uz = positions[3 * i1 + 2] - positions[3 * i0 + 2]
    const vx = positions[3 * i2] - positions[3 * i0]
    const vy = positions[3 * i2 + 1] - positions[3 * i0 + 1]
    const vz = positions[3 * i2 + 2] - positions[3 * i0 + 2]
    const nx_ = uy * vz - uz * vy
    const ny_ = uz * vx - ux * vz
    const nz_ = ux * vy - uy * vx
    // Outward: from the mean of the inside corners to the mean of the outside ones.
    let dx = 0
    let dy = 0
    let dz = 0
    for (const s of outs) {
      samplePosition(s, at)
      dx += at[0] / outs.length
      dy += at[1] / outs.length
      dz += at[2] / outs.length
    }
    for (const s of ins) {
      samplePosition(s, at)
      dx -= at[0] / ins.length
      dy -= at[1] / ins.length
      dz -= at[2] / ins.length
    }
    if (nx_ * dx + ny_ * dy + nz_ * dz >= 0) indices.push(i0, i1, i2)
    else indices.push(i0, i2, i1)
  }

  const positionArray = Float64Array.from(positions)
  const indexArray = Uint32Array.from(indices)
  let volume = 0
  /** @type {any[]} */
  const polygons = []
  for (let t = 0; t < indexArray.length; t += 3) {
    /** @type {Vec3[]} */
    const vertices = []
    for (let q = 0; q < 3; q++) {
      const o = indexArray[t + q] * 3
      vertices.push([positionArray[o], positionArray[o + 1], positionArray[o + 2]])
    }
    const [v0, v1, v2] = vertices
    volume += v0[0] * (v1[1] * v2[2] - v1[2] * v2[1]) - v0[1] * (v1[0] * v2[2] - v1[2] * v2[0]) + v0[2] * (v1[0] * v2[1] - v1[1] * v2[0])
    polygons.push(geometries.poly3.create(vertices))
  }
  const geometry = makeWatertight(geometries.geom3.create(polygons))
  return {
    ok: true,
    positions: positionArray,
    indices: indexArray,
    vertexCount: positionArray.length / 3,
    triangleCount: indexArray.length / 3,
    volumeMm3: volume / 6,
    openEdges: openEdgesOf(geometry).openEdges,
    geometry,
  }
}

/** A coordinate this near a mapped plane is on it, as a share of the coordinate (at least 1 mm). */
const ON_PLANE = 1e-9

/**
 * The vertices of a surface moved by a map of each axis onto itself. Only positions change, so the
 * triangles, and with them the closure, are the ones that came in. Each map keeps the order of the
 * coordinates, so {@link extractSurface}'s triangles never turn over: the corners of each lie on a
 * lattice of half cells inside one cube, where a triangle's projection along an axis keeps its sense
 * unless it was edge-on. A coordinate on a mapped plane lands on its target exactly, to the last bit.
 *
 * @param {ArrayLike<number>} positions Three a vertex, mm.
 * @param {AxisMaps} maps
 * @returns {Float64Array}
 */
export function moveSurface(positions, maps) {
  const out = Float64Array.from(positions)
  for (let i = 0; i < out.length; i++) out[i] = mapped(out[i], maps[i % 3])
  return out
}

/**
 * @param {number} value
 * @param {[number, number][]} map
 * @returns {number}
 */
function mapped(value, map) {
  if (map.length === 0) return value
  const near = ON_PLANE * Math.max(1, Math.abs(value))
  let after = 0
  while (after < map.length && map[after][0] < value - near) after += 1
  if (after < map.length && Math.abs(map[after][0] - value) <= near) return map[after][1]
  if (after === 0) return value + map[0][1] - map[0][0]
  const [from, to] = map[after - 1]
  if (after === map.length) return value + to - from
  const [nextFrom, nextTo] = map[after]
  return to + ((value - from) * (nextTo - to)) / (nextFrom - from)
}
