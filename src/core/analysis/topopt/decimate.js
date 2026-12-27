// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Fewer triangles for an optimised surface before it is stored (`TODO/ai-081`): the surface
 * `./extract.js` draws around a voxel design has several triangles on every cell face, most of them
 * on flat faces and 45° chamfers, and a mesh asset stores every one. This collapses the ones that
 * change the shape by less than a tolerance.
 *
 * ## Method
 *
 * Quadric edge collapse (Garland & Heckbert, "Surface simplification using quadric error metrics",
 * SIGGRAPH 1997), as a **half-edge collapse**: a vertex moves onto a neighbour, so every vertex
 * left is a vertex of the surface it came from. Each vertex carries the sum of the squared-distance
 * quadrics of the original faces' planes it has absorbed, unweighted, so the square root of a
 * collapse's error bounds the farthest the moved vertex lies from any of those planes. A collapse is
 * kept only while that is within `toleranceMm` (plus a rounding allowance of 1e-7 of the part's
 * size, so a collapse inside a flat face always passes), cheapest first.
 *
 * A collapse is refused when it would:
 * - break the surface's topology: the **link condition** (the two ends share exactly the two
 *   neighbours across the edge's two faces), which keeps a closed 2-manifold closed and manifold and
 *   a hole a hole;
 * - turn a face over, or flatten it to nothing (its normal would reverse or vanish);
 * - leave fewer than four faces (a tetrahedron, the least closed surface);
 * - touch an open edge (one face only): an open boundary stays as it is.
 *
 * With `planes`, a vertex on one of those planes never moves off it (`TODO/FIND-core-153`): a kept face
 * stays in its plane whatever the tolerance, and keeps its outline's reach where a shallow chamfer
 * beside it would otherwise be within the tolerance.
 *
 * Flat faces and straight creases collapse at no cost, so their area and the enclosed volume are
 * unchanged; a collapse at a corner moves the surface by at most the tolerance.
 *
 * Framework-free, DOM-free, worker-safe. Typed arrays in and out. Units: millimetres.
 *
 * @module core/analysis/topopt/decimate
 */

import { moveSurface } from './extract.js'

/** @typedef {import('./extract.js').AxisMaps} AxisMaps */

/** The method, in words, for a result's assumptions. */
export const DECIMATION_METHOD =
  'quadric edge collapse (Garland & Heckbert, SIGGRAPH 1997), half-edge, keeping the surface closed and its holes'

/** The rounding allowance, as a share of the part's bounding diagonal. */
const ROUNDING_RATIO = 1e-7

/** A vertex this near a kept plane is on it, as a share of the plane's coordinate (at least 1 mm). */
const ON_PLANE = 1e-9
/** @param {number} value @param {number} at */
const near = (value, at) => Math.abs(value - at) <= ON_PLANE * Math.max(1, Math.abs(at))

/**
 * @typedef {object} IndexedSurface
 * @property {ArrayLike<number>} positions Three a vertex, mm.
 * @property {ArrayLike<number>} indices Three a triangle, counter-clockwise from outside.
 */

/**
 * @typedef {object} DecimatedSurface
 * @property {Float64Array} positions Three a vertex, mm: every one a vertex of the input.
 * @property {Uint32Array} indices Three a triangle, the input's winding.
 * @property {number} vertexCount
 * @property {number} trianglesBefore
 * @property {number} trianglesAfter
 * @property {number} volumeMm3 Enclosed by the result (divergence theorem); 0 for none.
 * @property {number} toleranceMm
 */

/**
 * Collapse the edges of a triangle surface that move it by no more than `toleranceMm`.
 *
 * @param {IndexedSurface} surface
 * @param {{ toleranceMm: number, planes?: readonly (readonly number[])[] }} options `planes`: for each
 *   axis, the coordinates (mm) of planes square to it whose vertices stay on them.
 * @returns {DecimatedSurface}
 * @throws {RangeError} For a tolerance that is negative or not finite.
 */
export function decimateSurface(surface, options) {
  const tolerance = options.toleranceMm
  if (!(Number.isFinite(tolerance) && tolerance >= 0)) throw new RangeError('decimateSurface: the tolerance must be a finite number of millimetres, 0 or more')
  const positions = Float64Array.from(surface.positions)
  const vertexCount = positions.length / 3
  const triangleCount = surface.indices.length / 3
  const tri = Int32Array.from(surface.indices)
  const alive = new Uint8Array(triangleCount).fill(1)
  let live = triangleCount
  if (triangleCount === 0) return pack(positions, tri, alive, 0, tolerance)

  // The triangles round each vertex (dead ones are dropped as they are met).
  /** @type {number[][]} */
  const around = Array.from({ length: vertexCount }, () => [])
  for (let t = 0; t < triangleCount; t++) for (let c = 0; c < 3; c++) around[tri[3 * t + c]].push(t)

  // Each vertex's quadric: the sum of (n·x + d)² over its faces' planes, as the ten terms of a
  // symmetric 4 × 4 matrix (aa ab ac ad bb bc bd cc cd dd).
  const quadric = new Float64Array(vertexCount * 10)
  const normal = new Float64Array(3)
  for (let t = 0; t < triangleCount; t++) {
    const a = tri[3 * t]
    const area2 = faceNormal(positions, a, tri[3 * t + 1], tri[3 * t + 2], normal)
    if (!(area2 > 0)) continue
    const length = Math.sqrt(area2)
    const nx = normal[0] / length
    const ny = normal[1] / length
    const nz = normal[2] / length
    const d = -(nx * positions[3 * a] + ny * positions[3 * a + 1] + nz * positions[3 * a + 2])
    for (let c = 0; c < 3; c++) {
      const q = tri[3 * t + c] * 10
      quadric[q] += nx * nx
      quadric[q + 1] += nx * ny
      quadric[q + 2] += nx * nz
      quadric[q + 3] += nx * d
      quadric[q + 4] += ny * ny
      quadric[q + 5] += ny * nz
      quadric[q + 6] += ny * d
      quadric[q + 7] += nz * nz
      quadric[q + 8] += nz * d
      quadric[q + 9] += d * d
    }
  }

  // Whether each coordinate is on a kept plane square to its axis.
  const held = new Uint8Array(positions.length)
  if (options.planes !== undefined) {
    for (let i = 0; i < positions.length; i++) held[i] = options.planes[i % 3].some((at) => near(positions[i], at)) ? 1 : 0
  }
  /** Moving `from` onto `to` would take it off a kept plane. @param {number} from @param {number} to */
  const leavesPlane = (from, to) => {
    for (let axis = 0; axis < 3; axis++) if (held[3 * from + axis] === 1 && !near(positions[3 * from + axis], positions[3 * to + axis])) return true
    return false
  }

  let diagonal = 0
  {
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    for (let v = 0; v < vertexCount; v++) {
      for (let axis = 0; axis < 3; axis++) {
        low[axis] = Math.min(low[axis], positions[3 * v + axis])
        high[axis] = Math.max(high[axis], positions[3 * v + axis])
      }
    }
    diagonal = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2])
  }
  const allowance = ROUNDING_RATIO * diagonal
  const limit = (tolerance + allowance) ** 2

  /**
   * The error of moving `from` onto `to`: the combined quadric at `to`'s position.
   * @param {number} from @param {number} to
   */
  const costOf = (from, to) => {
    const x = positions[3 * to]
    const y = positions[3 * to + 1]
    const z = positions[3 * to + 2]
    const p = from * 10
    const q = to * 10
    const aa = quadric[p] + quadric[q]
    const ab = quadric[p + 1] + quadric[q + 1]
    const ac = quadric[p + 2] + quadric[q + 2]
    const ad = quadric[p + 3] + quadric[q + 3]
    const bb = quadric[p + 4] + quadric[q + 4]
    const bc = quadric[p + 5] + quadric[q + 5]
    const bd = quadric[p + 6] + quadric[q + 6]
    const cc = quadric[p + 7] + quadric[q + 7]
    const cd = quadric[p + 8] + quadric[q + 8]
    const dd = quadric[p + 9] + quadric[q + 9]
    return Math.max(0, aa * x * x + bb * y * y + cc * z * z + 2 * (ab * x * y + ac * x * z + bc * y * z) + 2 * (ad * x + bd * y + cd * z) + dd)
  }

  /** @param {number} v Live triangles round `v`, the dead ones dropped. */
  const facesOf = (v) => {
    const list = around[v]
    let kept = 0
    for (let i = 0; i < list.length; i++) if (alive[list[i]] === 1) list[kept++] = list[i]
    list.length = kept
    return list
  }
  // A vertex's neighbours, once each, in the order its triangles name them, marked with the round that listed them.
  // Not a `Set` emptied and refilled: a collapse is weighed hundreds of thousands of times, emptying a `Set` makes a new
  // table, and WebKit left those for gigabytes (`TODO/perf-016`).
  const listed = new Int32Array(vertexCount)
  let round = 0
  /** @param {number} v @param {number[]} out */
  const neighboursOf = (v, out) => {
    round += 1
    out.length = 0
    for (const t of facesOf(v)) {
      for (let c = 0; c < 3; c++) {
        const w = tri[3 * t + c]
        if (w !== v && listed[w] !== round) {
          listed[w] = round
          out.push(w)
        }
      }
    }
    return out
  }

  const heap = createHeap()
  const seen = new Set()
  for (let t = 0; t < triangleCount; t++) {
    for (let c = 0; c < 3; c++) {
      const a = tri[3 * t + c]
      const b = tri[3 * t + ((c + 1) % 3)]
      const key = a < b ? a * vertexCount + b : b * vertexCount + a
      if (seen.has(key)) continue
      seen.add(key)
      for (const [from, to] of [[a, b], [b, a]]) {
        if (leavesPlane(from, to)) continue
        const cost = costOf(from, to)
        if (cost <= limit) heap.push(cost, from, to)
      }
    }
  }
  seen.clear()

  /** @type {number[]} */
  const fromNeighbours = []
  /** @type {number[]} */
  const toNeighbours = []
  const before = new Float64Array(3)
  const after = new Float64Array(3)
  /** @type {number[]} */
  const shared = []
  while (heap.size > 0 && live > 4) {
    const { cost: queued, from, to } = heap.pop()
    if (queued > limit) break
    const fromFaces = facesOf(from)
    if (fromFaces.length === 0 || facesOf(to).length === 0) continue
    // Still an edge, and still this cheap (costs only grow as quadrics are added).
    shared.length = 0
    for (const t of fromFaces) if (tri[3 * t] === to || tri[3 * t + 1] === to || tri[3 * t + 2] === to) shared.push(t)
    if (shared.length === 0) continue
    const cost = costOf(from, to)
    if (cost > limit) continue
    if (cost > queued * (1 + 1e-12) + 1e-300) {
      heap.push(cost, from, to)
      continue
    }
    // An open edge, or a non-manifold one: leave it.
    if (shared.length !== 2) continue
    // The link condition.
    neighboursOf(from, fromNeighbours)
    neighboursOf(to, toNeighbours)
    let common = 0
    // `toNeighbours` was listed last, so its members carry this round.
    for (const w of fromNeighbours) if (listed[w] === round) common += 1
    if (common !== 2) continue
    if (live - 2 < 4) break
    // No face turned over or flattened.
    let folds = false
    for (const t of fromFaces) {
      if (shared.includes(t)) continue
      const a = tri[3 * t]
      const b = tri[3 * t + 1]
      const c = tri[3 * t + 2]
      const was = faceNormal(positions, a, b, c, before)
      const now = faceNormal(positions, a === from ? to : a, b === from ? to : b, c === from ? to : c, after)
      const dot = before[0] * after[0] + before[1] * after[1] + before[2] * after[2]
      if (!(now > 1e-12 * was) || !(dot > 0)) {
        folds = true
        break
      }
    }
    if (folds) continue

    // Collapse: the two faces across the edge go; the rest of `from`'s faces take `to`.
    for (const t of shared) {
      alive[t] = 0
      live -= 1
    }
    for (const t of fromFaces) {
      if (alive[t] === 0) continue
      for (let c = 0; c < 3; c++) if (tri[3 * t + c] === from) tri[3 * t + c] = to
      around[to].push(t)
    }
    around[from].length = 0
    for (let k = 0; k < 10; k++) quadric[to * 10 + k] += quadric[from * 10 + k]
    // The edges round `to` are new or dearer: queue them again.
    for (const w of neighboursOf(to, toNeighbours)) {
      for (const [a, b] of [[to, w], [w, to]]) {
        if (leavesPlane(a, b)) continue
        const next = costOf(a, b)
        if (next <= limit) heap.push(next, a, b)
      }
    }
  }
  return pack(positions, tri, alive, triangleCount, tolerance)
}

/**
 * The live triangles and the vertices they use, renumbered.
 *
 * @param {Float64Array} positions
 * @param {Int32Array} tri
 * @param {Uint8Array} alive
 * @param {number} trianglesBefore
 * @param {number} toleranceMm
 * @returns {DecimatedSurface}
 */
function pack(positions, tri, alive, trianglesBefore, toleranceMm) {
  const renumber = new Int32Array(positions.length / 3).fill(-1)
  /** @type {number[]} */
  const kept = []
  /** @type {number[]} */
  const indices = []
  for (let t = 0; t < alive.length; t++) {
    if (alive[t] === 0) continue
    for (let c = 0; c < 3; c++) {
      const v = tri[3 * t + c]
      if (renumber[v] < 0) {
        renumber[v] = kept.length / 3
        kept.push(positions[3 * v], positions[3 * v + 1], positions[3 * v + 2])
      }
      indices.push(renumber[v])
    }
  }
  const out = Float64Array.from(kept)
  const index = Uint32Array.from(indices)
  return {
    positions: out,
    indices: index,
    vertexCount: out.length / 3,
    trianglesBefore,
    trianglesAfter: index.length / 3,
    volumeMm3: enclosedVolumeMm3(out, index),
    toleranceMm,
  }
}

/**
 * The volume an indexed triangle surface encloses, mm³ (divergence theorem): positive when the
 * triangles face out.
 *
 * @param {ArrayLike<number>} positions
 * @param {ArrayLike<number>} indices
 * @returns {number}
 */
export function enclosedVolumeMm3(positions, indices) {
  let six = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3
    const b = indices[t + 1] * 3
    const c = indices[t + 2] * 3
    six +=
      positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) -
      positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c]) +
      positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
  }
  return six / 6
}

/**
 * A face's normal, unnormalised, into `out`; returns its squared length (four times the squared area).
 *
 * @param {Float64Array} positions
 * @param {number} a @param {number} b @param {number} c
 * @param {Float64Array} out
 * @returns {number}
 */
function faceNormal(positions, a, b, c, out) {
  const ux = positions[3 * b] - positions[3 * a]
  const uy = positions[3 * b + 1] - positions[3 * a + 1]
  const uz = positions[3 * b + 2] - positions[3 * a + 2]
  const vx = positions[3 * c] - positions[3 * a]
  const vy = positions[3 * c + 1] - positions[3 * a + 1]
  const vz = positions[3 * c + 2] - positions[3 * a + 2]
  out[0] = uy * vz - uz * vy
  out[1] = uz * vx - ux * vz
  out[2] = ux * vy - uy * vx
  return out[0] * out[0] + out[1] * out[1] + out[2] * out[2]
}

/**
 * A binary min-heap of candidate collapses, cheapest first.
 *
 * @returns {{ size: number, push: (cost: number, from: number, to: number) => void, pop: () => { cost: number, from: number, to: number } }}
 */
function createHeap() {
  /** @type {number[]} */
  const costs = []
  /** @type {number[]} */
  const froms = []
  /** @type {number[]} */
  const tos = []
  /** @param {number} i @param {number} j */
  const swap = (i, j) => {
    ;[costs[i], costs[j]] = [costs[j], costs[i]]
    ;[froms[i], froms[j]] = [froms[j], froms[i]]
    ;[tos[i], tos[j]] = [tos[j], tos[i]]
  }
  return {
    get size() {
      return costs.length
    },
    push(cost, from, to) {
      costs.push(cost)
      froms.push(from)
      tos.push(to)
      let i = costs.length - 1
      while (i > 0) {
        const parent = (i - 1) >> 1
        if (costs[parent] <= costs[i]) break
        swap(i, parent)
        i = parent
      }
    },
    pop() {
      const top = { cost: costs[0], from: froms[0], to: tos[0] }
      const last = costs.length - 1
      swap(0, last)
      costs.pop()
      froms.pop()
      tos.pop()
      let i = 0
      for (;;) {
        const left = 2 * i + 1
        const right = left + 1
        let least = i
        if (left < costs.length && costs[left] < costs[least]) least = left
        if (right < costs.length && costs[right] < costs[least]) least = right
        if (least === i) break
        swap(i, least)
        i = least
      }
      return top
    },
  }
}

/**
 * An optimisation's surface, decimated (`TODO/ai-081`): what the analysis worker's `optimise` job
 * runs when its options carry `decimateToleranceMm`, and what the client runs on this thread when
 * there is no worker. With `faceMaps` the surface is first moved onto the original's planes
 * (`TODO/FIND-core-153`), and the decimation keeps it on them. A refusal, or a result with no surface,
 * is returned as it came.
 *
 * @param {import('./simp.js').TopologyOutcome} outcome
 * @param {number | undefined} toleranceMm
 * @param {AxisMaps} [faceMaps]
 * @returns {import('./simp.js').TopologyOutcome & { decimation?: { method: string, toleranceMm: number, trianglesBefore: number, trianglesAfter: number } }}
 */
export function decimateTopologySurface(outcome, toleranceMm, faceMaps) {
  if (!outcome.ok || outcome.surface === null || toleranceMm === undefined) return outcome
  const { indices } = outcome.surface
  const surface = faceMaps === undefined ? outcome.surface : { positions: moveSurface(outcome.surface.positions, faceMaps), indices }
  const result = decimateSurface(surface, { toleranceMm, planes: faceMaps?.map((map) => map.map(([, to]) => to)) })
  return {
    ...outcome,
    surface: {
      positions: result.positions,
      indices: result.indices,
      vertexCount: result.vertexCount,
      triangleCount: result.trianglesAfter,
      volumeMm3: result.volumeMm3,
      openEdges: openEdgeCount(result.indices),
    },
    decimation: { method: DECIMATION_METHOD, toleranceMm, trianglesBefore: result.trianglesBefore, trianglesAfter: result.trianglesAfter },
  }
}

/**
 * Edges not shared by exactly two faces, once each way: 0 for a closed, oriented surface.
 *
 * @param {Uint32Array} indices
 * @returns {number}
 */
function openEdgeCount(indices) {
  /** @type {Map<number, number>} */
  const directed = new Map()
  let vertices = 0
  for (let i = 0; i < indices.length; i++) vertices = Math.max(vertices, indices[i] + 1)
  for (let t = 0; t < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const key = indices[t + c] * vertices + indices[t + ((c + 1) % 3)]
      directed.set(key, (directed.get(key) ?? 0) + 1)
    }
  }
  let open = 0
  for (const [key, count] of directed) {
    const a = Math.floor(key / vertices)
    const b = key % vertices
    if (count !== 1 || directed.get(b * vertices + a) !== 1) open += 1
  }
  return open
}
