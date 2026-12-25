// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where the faces a lightening is told to keep are on the original, how to move the cells' surface onto
 * them, and how far they end up from the original's (`TODO/FIND-core-153`).
 *
 * ## Why
 *
 * The design is drawn round whole cells, so a flat face lands on the nearest plane between two layers of
 * cells: up to half a cell from where it was on the body. `voxelize`'s `fitBox` avoids that when some cell
 * size fits the body's box; this handles every other body, and a kept face inside the box.
 *
 * ## How
 *
 * - {@link keptFaceOf}: the flat, axis-square planes of the original under one held, loaded or kept
 *   region, and the plane between cells that stands for them.
 * - {@link axisMapsOf}: one increasing map for each axis, taking each such lattice plane to the original's
 *   (`moveSurface`, `./extract.js`, applies it). Moving whole planes, not the kept face's vertices alone,
 *   leaves no crease at the face's rim and cannot turn a triangle over. The ends of the grid go to the
 *   ends of the body's box the same way.
 * - {@link keptFaceOffsetMm}: the distance left, measured on the mesh that is stored.
 *
 * A face that is not flat, or not square to the world axes (a turned body, a round), has no such plane:
 * its cells step along it. It is not moved, and its measured distance says how far off it is.
 *
 * Framework-free, DOM-free. World millimetres.
 *
 * @module core/analysis/topopt/keptFaces
 */

import { TriangleTree, triangleSoup } from '../../kernel/meshQuery.js'
import { closedShellsOf } from '../massProperties.js'
import { nodePositionMm, surfaceNodesOf } from '../mesh/grid.js'

/** @typedef {import('../../kernel/meshQuery.js').TriangleSoup} TriangleSoup */
/** @typedef {import('../mesh/grid.js').VoxelGrid} VoxelGrid */
/** @typedef {import('./extract.js').AxisMaps} AxisMaps */
/** @typedef {0 | 1 | 2} Axis */
/** @typedef {[number, number, number]} Vec3 */

/** A triangle whose corners differ by no more than this along an axis is square to it, mm; so are two planes this near one plane. */
const SQUARE_MM = 1e-4
/** The least area a plane needs to count as a flat face, in cell faces: less is a facet of a round, or a speck. */
const MIN_FACE_CELLS = 0.5
/** How little of a layer may be left between two mapped planes, as a share of what it was: no sliver triangles. */
const MIN_STRETCH = 0.25
/** The most places a stepped face is measured at. */
const MAX_SAMPLES = 400

/**
 * The original's triangles, as the voxel grid was cut from them, with a tree for nearest-point questions.
 *
 * @typedef {object} OriginalSurface
 * @property {TriangleSoup} soup
 * @property {TriangleTree} tree
 * @property {Vec3} low The box's low corner, mm.
 * @property {Vec3} high
 */

/**
 * @typedef {object} KeptRegion
 * @property {ArrayLike<number>} nodes The grid's surface nodes the region took.
 * @property {{ axis: Axis, sign: 1 | -1 }} [side] The region is a whole side: the outermost extent that way.
 * @property {Vec3} [atMm] Otherwise the point it was given as,
 * @property {readonly number[]} [normal] and the way the face there looks, when that was given.
 */

/**
 * @typedef {object} KeptPlane
 * @property {Axis} axis
 * @property {1 | -1} sign The way the face looks along the axis.
 * @property {number} atMm The original's plane.
 * @property {number} latticeMm The plane between cells that stands for it.
 * @property {boolean} moved Whether this is the plane the lattice plane goes to; the others are lesser flats within half a cell of it.
 */

/**
 * @typedef {object} KeptFace
 * @property {boolean} squareToAxes Whether the original has a flat face there square to a world axis.
 * @property {KeptPlane[]} planes Empty when it has not.
 * @property {number} missedMm How far the cells are from the original's face when that is more than half a cell
 *   (a part thinner than a cell carries it, and the cells have lost it); `Infinity` when no cell face looks that
 *   way there; 0 otherwise.
 * @property {ArrayLike<number>} nodes
 */

/**
 * @param {import('@jscad/modeling').geometries.geom3.Geom3 | import('../../kernel/group.js').Group} geometry A body `voxelize` has cut.
 * @returns {OriginalSurface | null} `null` for a body with no closed surface, which `voxelize` refuses.
 */
export function originalSurfaceOf(geometry) {
  const closed = closedShellsOf(geometry)
  if (!closed.ok) return null
  const soups = closed.shells.map((shell) => triangleSoup(shell))
  const count = soups.reduce((sum, soup) => sum + soup.count, 0)
  const soup = { count, positions: new Float64Array(count * 9), normals: new Float64Array(count * 3), areas: new Float64Array(count) }
  let at = 0
  for (const part of soups) {
    soup.positions.set(part.positions, at * 9)
    soup.normals.set(part.normals, at * 3)
    soup.areas.set(part.areas, at)
    at += part.count
  }
  /** @type {Vec3} */
  const low = [Infinity, Infinity, Infinity]
  /** @type {Vec3} */
  const high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < soup.positions.length; i += 1) {
    low[i % 3] = Math.min(low[i % 3], soup.positions[i])
    high[i % 3] = Math.max(high[i % 3], soup.positions[i])
  }
  return { soup, tree: new TriangleTree(soup), low, high }
}

/**
 * A finished mesh, ready to measure.
 *
 * @param {ArrayLike<number>} positions Three a vertex, mm.
 * @param {ArrayLike<number>} indices Three a triangle.
 * @returns {TriangleTree}
 */
export function meshTreeOf(positions, indices) {
  const count = indices.length / 3
  const soup = { count, positions: new Float64Array(count * 9), normals: new Float64Array(count * 3), areas: new Float64Array(count) }
  for (let corner = 0; corner < indices.length; corner += 1) {
    for (let axis = 0; axis < 3; axis += 1) soup.positions[3 * corner + axis] = positions[3 * indices[corner] + axis]
  }
  const p = soup.positions
  for (let t = 0; t < count; t += 1) {
    const o = 9 * t
    const [ux, uy, uz] = [p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]]
    const [vx, vy, vz] = [p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]]
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const twice = Math.hypot(normal[0], normal[1], normal[2])
    soup.areas[t] = twice / 2
    for (let axis = 0; axis < 3; axis += 1) soup.normals[3 * t + axis] = twice > 0 ? normal[axis] / twice : 0
  }
  return new TriangleTree(soup)
}

/**
 * The original's flat, axis-square faces looking one way, by plane.
 *
 * @param {TriangleSoup} soup
 * @param {Axis} axis
 * @param {1 | -1} sign
 * @param {number} minAreaMm2 Planes with less than this are left out.
 * @returns {{ atMm: number, areaMm2: number }[]} Ascending.
 */
function flatFaces(soup, axis, sign, minAreaMm2) {
  /** @type {{ atMm: number, areaMm2: number }[]} */
  const triangles = []
  const p = soup.positions
  for (let t = 0; t < soup.count; t += 1) {
    if (!(sign * soup.normals[3 * t + axis] > 0)) continue
    const [a, b, c] = [p[9 * t + axis], p[9 * t + 3 + axis], p[9 * t + 6 + axis]]
    const low = Math.min(a, b, c)
    const high = Math.max(a, b, c)
    if (high - low <= SQUARE_MM) triangles.push({ atMm: (low + high) / 2, areaMm2: soup.areas[t] })
  }
  triangles.sort((a, b) => a.atMm - b.atMm)
  /** @type {{ atMm: number, areaMm2: number }[]} */
  const planes = []
  for (const { atMm, areaMm2 } of triangles) {
    const last = planes.at(-1)
    if (last !== undefined && atMm - last.atMm <= SQUARE_MM) last.areaMm2 += areaMm2
    else planes.push({ atMm, areaMm2 })
  }
  return planes.filter((plane) => plane.areaMm2 >= minAreaMm2)
}

/**
 * The original's face or faces under one region, and the lattice planes that stand for them.
 *
 * @param {OriginalSurface} original
 * @param {VoxelGrid} grid
 * @param {KeptRegion} region
 * @returns {KeptFace}
 */
export function keptFaceOf(original, grid, region) {
  const { soup } = original
  const half = (grid.cellSizeMm / 2) * (1 + 1e-9)
  const minArea = MIN_FACE_CELLS * grid.cellSizeMm ** 2
  /** @type {KeptFace} */
  const face = { squareToAxes: false, planes: [], missedMm: 0, nodes: region.nodes }
  /** Where the cells put the region's face looking that way, nearest to a coordinate. */
  const latticePlane = latticePlanesOf(grid, region.nodes)

  /** @type {{ axis: Axis, sign: 1 | -1, atMm: number }[]} */
  const named = []
  if (region.side !== undefined) {
    const { axis, sign } = region.side
    const end = (sign > 0 ? original.high : original.low)[axis]
    if (flatFaces(soup, axis, sign, minArea).some((plane) => Math.abs(plane.atMm - end) <= SQUARE_MM)) named.push({ axis, sign, atMm: end })
  } else if (region.atMm !== undefined) {
    named.push(...flatFacesAt(original, region.atMm, region.normal).filter(({ axis, sign, atMm }) =>
      flatFaces(soup, axis, sign, minArea).some((plane) => Math.abs(plane.atMm - atMm) <= SQUARE_MM),
    ))
  }
  for (const { axis, sign, atMm } of named) {
    face.squareToAxes = true
    const latticeMm = latticePlane(axis, sign, atMm)
    const off = Math.abs(latticeMm - atMm)
    if (off > half) {
      face.missedMm = Math.max(face.missedMm, off)
      continue
    }
    if (region.side === undefined) {
      face.planes.push({ axis, sign, atMm, latticeMm, moved: true })
      continue
    }
    // A side may have flats closer together than the cells can tell apart: the largest is the one kept in place.
    const flats = flatFaces(soup, axis, sign, minArea).filter((plane) => Math.abs(plane.atMm - latticeMm) <= half)
    const largest = flats.reduce((best, plane) => (plane.areaMm2 > best.areaMm2 ? plane : best))
    for (const plane of flats) face.planes.push({ axis, sign, atMm: plane.atMm, latticeMm, moved: plane === largest })
  }
  return face
}

/**
 * The axis-square faces of the original nearest to a point: one, or those that meet at it.
 *
 * @param {OriginalSurface} original
 * @param {Vec3} point
 * @param {readonly number[] | undefined} normal
 * @returns {{ axis: Axis, sign: 1 | -1, atMm: number }[]}
 */
function flatFacesAt(original, point, normal) {
  const { soup } = original
  const length = normal === undefined ? 0 : Math.hypot(normal[0], normal[1], normal[2])
  const [nx, ny, nz] = normal ?? [0, 0, 0]
  /** The cosine `surfaceNodesNearPoint` takes a normal by. @param {number} t */
  const looks = (t) => length === 0 || (soup.normals[3 * t] * nx + soup.normals[3 * t + 1] * ny + soup.normals[3 * t + 2] * nz) / length >= 0.5
  const scratch = new Float64Array(3)
  /** How far some triangles are from the point. @param {number[]} triangles */
  const distance = (triangles) => new TriangleTree(pick(soup, triangles)).closestPoint(point[0], point[1], point[2], Infinity, scratch)
  /** @type {number[]} */
  const facing = []
  for (let t = 0; t < soup.count; t += 1) if (looks(t)) facing.push(t)
  if (facing.length === 0) return []
  // Every triangle as near as the nearest: asked one at a time, of the few whose box is that near.
  const reach = distance(facing) + SQUARE_MM
  const near = facing.filter((t) => [0, 1, 2].every((axis) => {
    const [a, b, c] = [soup.positions[9 * t + axis], soup.positions[9 * t + 3 + axis], soup.positions[9 * t + 6 + axis]]
    return Math.min(a, b, c) <= point[axis] + reach && Math.max(a, b, c) >= point[axis] - reach
  }))
  /** @type {{ axis: Axis, sign: 1 | -1, atMm: number }[]} */
  const found = []
  for (const t of near) {
    if (distance([t]) > reach) continue
    for (const axis of /** @type {Axis[]} */ ([0, 1, 2])) {
      const [a, b, c] = [soup.positions[9 * t + axis], soup.positions[9 * t + 3 + axis], soup.positions[9 * t + 6 + axis]]
      if (Math.max(a, b, c) - Math.min(a, b, c) > SQUARE_MM) continue
      const sign = soup.normals[3 * t + axis] > 0 ? 1 : -1
      if (!found.some((other) => other.axis === axis && other.sign === sign && Math.abs(other.atMm - a) <= SQUARE_MM)) found.push({ axis, sign, atMm: a })
    }
  }
  return found
}

/** @param {TriangleSoup} soup @param {number[]} triangles @returns {TriangleSoup} */
function pick(soup, triangles) {
  return {
    count: triangles.length,
    positions: Float64Array.from(triangles.flatMap((t) => [...soup.positions.subarray(9 * t, 9 * t + 9)])),
    normals: Float64Array.from(triangles.flatMap((t) => [...soup.normals.subarray(3 * t, 3 * t + 3)])),
    areas: Float64Array.from(triangles.map((t) => soup.areas[t])),
  }
}

/**
 * @param {VoxelGrid} grid
 * @param {ArrayLike<number>} nodes
 * @returns {(axis: Axis, sign: 1 | -1, atMm: number) => number} The coordinate, nearest to `atMm`, of a node whose
 *   cell faces look that way; `Infinity` for none.
 */
function latticePlanesOf(grid, nodes) {
  const surface = surfaceNodesOf(grid)
  /** @type {Map<number, number>} */
  const outward = new Map()
  for (let slot = 0; slot < surface.nodes.length; slot += 1) outward.set(surface.nodes[slot], surface.outward[slot])
  const position = new Float64Array(3)
  return (axis, sign, atMm) => {
    // `OUTWARD`'s bits: +x, −x, +y, −y, +z, −z.
    const bit = 1 << (2 * axis + (sign > 0 ? 0 : 1))
    let best = Infinity
    for (let i = 0; i < nodes.length; i += 1) {
      if (((outward.get(nodes[i]) ?? 0) & bit) === 0) continue
      nodePositionMm(grid, nodes[i], position)
      if (Math.abs(position[axis] - atMm) < Math.abs(best - atMm)) best = position[axis]
    }
    return best
  }
}

/**
 * One increasing map an axis, taking the kept faces' lattice planes to the original's planes and the ends of
 * the grid to the ends of the body's box. Earlier faces win: a plane that would fold a layer of cells flat
 * between it and one already placed is left where it falls, and {@link keptFaceOffsetMm} says how far that is.
 *
 * @param {OriginalSurface} original
 * @param {VoxelGrid} grid
 * @param {readonly KeptFace[]} faces The ones that matter most first.
 * @returns {AxisMaps}
 */
export function axisMapsOf(original, grid, faces) {
  /** @type {AxisMaps} */
  const maps = [[], [], []]
  /** @param {Axis} axis @param {number} from @param {number} to */
  const place = (axis, from, to) => {
    const map = maps[axis]
    const after = map.findIndex(([other]) => other > from - SQUARE_MM)
    const at = after < 0 ? map.length : after
    // Already placed: the first one there stands.
    if (at < map.length && Math.abs(map[at][0] - from) <= SQUARE_MM) return
    for (const other of [map[at - 1], map[at]]) {
      if (other !== undefined && (to - other[1]) / (from - other[0]) < MIN_STRETCH) return
    }
    map.splice(at, 0, [from, to])
  }
  for (const face of faces) for (const plane of face.planes) if (plane.moved) place(plane.axis, plane.latticeMm, plane.atMm)
  for (const axis of /** @type {Axis[]} */ ([0, 1, 2])) {
    const low = grid.originMm[axis]
    const high = low + grid.dims[axis] * grid.cellSizeMm
    place(axis, low, original.low[axis])
    place(axis, high, original.high[axis])
  }
  return maps
}

/**
 * How far a kept face of the finished mesh is from the original's, mm. A flat, axis-square one: the farthest
 * any corner of the mesh's face lies from the original's plane. Any other: the farthest the mesh is from the
 * original's surface, at the region's nodes whose material is still there, edges included.
 *
 * @param {KeptFace} face
 * @param {OriginalSurface} original
 * @param {TriangleTree} mesh The finished mesh.
 * @param {VoxelGrid} grid The grid the region's nodes are of.
 * @param {VoxelGrid} printed The finished design's cells, on the same lattice.
 * @returns {number | null} `null` when none of the face is left to measure: held, but not kept.
 */
export function keptFaceOffsetMm(face, original, mesh, grid, printed) {
  if (face.squareToAxes) {
    /** @type {number | null} */
    let worst = null
    for (const plane of face.planes) {
      const off = flatOffsetMm(mesh.soup, plane, grid.cellSizeMm)
      if (off !== null) worst = Math.max(worst ?? 0, off)
    }
    return worst
  }
  /** @type {number[]} */
  const left = []
  for (let i = 0; i < face.nodes.length; i += 1) if (printed.nodeOfLattice[grid.latticeOfNode[face.nodes[i]]] >= 0) left.push(face.nodes[i])
  const stride = Math.max(1, Math.ceil(left.length / MAX_SAMPLES))
  const position = new Float64Array(3)
  const on = new Float64Array(3)
  /** @type {number | null} */
  let worst = null
  for (let i = 0; i < left.length; i += stride) {
    nodePositionMm(grid, left[i], position)
    if (!Number.isFinite(original.tree.closestPoint(position[0], position[1], position[2], Infinity, on))) continue
    const [x, y, z] = on
    worst = Math.max(worst ?? 0, mesh.closestPoint(x, y, z, Infinity, on))
  }
  return worst
}

/**
 * @param {TriangleSoup} soup
 * @param {KeptPlane} plane
 * @param {number} cellMm
 * @returns {number | null} `null` when no face of the mesh looks that way within a cell of the plane.
 */
function flatOffsetMm(soup, plane, cellMm) {
  /** @type {number[]} */
  const offs = []
  for (let t = 0; t < soup.count; t += 1) {
    // Steeper than any chamfer: the face itself, or a face pulled a little out of true.
    if (plane.sign * soup.normals[3 * t + plane.axis] < 0.9) continue
    const p = soup.positions
    const o = 9 * t + plane.axis
    const off = Math.max(Math.abs(p[o] - plane.atMm), Math.abs(p[o + 3] - plane.atMm), Math.abs(p[o + 6] - plane.atMm))
    if (off <= cellMm) offs.push(off)
  }
  if (offs.length === 0) return null
  // The nearest face and what belongs to it: another face of the part is at least a quarter of a cell on.
  const nearest = Math.min(...offs)
  return Math.max(...offs.filter((off) => off <= nearest + 0.1 * cellMm))
}
