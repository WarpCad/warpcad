// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A body's straight edges as `describe_body` lists them and `tilt` names them
 * (`TODO/FIND-ai-057`). Apart from `./tilt.js` so `./read.js` can list edges without importing it
 * back.
 *
 * An edge id is `e<index>-<check>`: the index in `hinge/edges.js`'s order, which is stable for
 * unchanged geometry, and a short check of the edge's ends. A body that has changed moves its
 * edges and the check no longer matches, so a stale id is refused rather than turning the body
 * about a different edge.
 *
 * @module ai/tools/edgeList
 */

import { bodyPolygonsOf, featureEdgesOf } from '../../core/hinge/edges.js'

/** @typedef {[number, number, number]} Vec3 */

/** @param {readonly number[]} vector @returns {Vec3} Rounded to a micrometre, never `-0`. */
const micro = (vector) => /** @type {Vec3} */ (vector.map((value) => Math.round(value * 1e6) / 1e6 + 0))

/** `describe_body` lists at most this many edges, the longest, so a dense mesh stays small. */
export const MAX_LISTED_EDGES = 24



/**
 * @param {Vec3} from
 * @param {Vec3} to
 * @returns {string} Four hex digits that change when either end moves by about a micrometre.
 */
function checkOf(from, to) {
  let hash = 0
  for (const value of [...from, ...to]) hash = (Math.imul(hash, 31) + Math.round(value * 1e3)) | 0
  return (hash >>> 0).toString(16).padStart(8, '0').slice(-4)
}

/**
 * Every straight feature edge of a body, each with its id.
 *
 * @param {any} geometry A body's geometry.
 * @returns {{ id: string, fromMm: Vec3, toMm: Vec3, lengthMm: number }[]}
 */
export function allEdgesOf(geometry) {
  return featureEdgesOf(bodyPolygonsOf(geometry)).map((edge, index) => ({
    id: `e${index}-${checkOf(edge.startMm, edge.endMm)}`,
    fromMm: edge.startMm,
    toMm: edge.endMm,
    lengthMm: edge.lengthMm,
  }))
}

/**
 * What `describe_body` lists: up to {@link MAX_LISTED_EDGES} edges (the longest, if there are more), in id
 * order, with how many there are.
 *
 * @param {any} geometry
 * @returns {{ edges: { id: string, fromMm: Vec3, toMm: Vec3 }[], edgeCount: number }}
 */
export function listedEdgesOf(geometry) {
  const all = allEdgesOf(geometry)
  const longest = new Set([...all].sort((p, q) => q.lengthMm - p.lengthMm).slice(0, MAX_LISTED_EDGES))
  return {
    edges: all.filter((edge) => longest.has(edge)).map((edge) => ({ id: edge.id, fromMm: micro(edge.fromMm), toMm: micro(edge.toMm) })),
    edgeCount: all.length,
  }
}

