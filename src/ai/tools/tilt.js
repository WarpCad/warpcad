// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The agent's side of the Tilt test (`TODO/FIND-ai-057`): how a model names an edge to tilt a body
 * about, and the one shared way `check_clearance` and `capture_view` read a `tilt` input.
 *
 * The edges are `hinge/edges.js`'s straight feature edges of the body as drawn, in that module's
 * order, which is stable for unchanged geometry. An edge id is `e<index>-<check>`: the index, and a
 * short check of the edge's ends. A body that has changed since `describe_body` listed its edges
 * moves the edges, and the check no longer matches, so a stale id is refused rather than turning the
 * body about a different edge.
 *
 * Framework-free: it runs in plain Node, on the MCP path too.
 *
 * @module ai/tools/tilt
 */

import { checkTiltAngleSync, prepareTiltSync, releaseTiltSync, sweepTiltSync } from '../../core/tilt.js'
import { UserFacingError } from '../../core/userError.js'
import { allEdgesOf } from './edgeList.js'
import { findBody, round, round3 } from './read.js'
import { objectSchema } from './schema.js'

/** @typedef {[number, number, number]} Vec3 */

/**
 * @typedef {object} TiltInput
 * @property {string} id The body to tilt.
 * @property {string} edge An edge id from `describe_body`.
 * @property {number} [angleDeg]
 * @property {boolean} [includeHidden]
 */

/**
 * The body and edge a `tilt` input names, or why not.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {TiltInput} tilt
 * @returns {{ body: import('../../core/document.js').Body, edge: { fromMm: Vec3, toMm: Vec3 }, error?: undefined } | { error: string }}
 */
export function resolveTilt(document, tilt) {
  const found = findBody(document, tilt.id)
  if (found.reason !== undefined) return { error: found.reason }
  const { body } = found
  const edge = allEdgesOf(body.geometry).find((candidate) => candidate.id === tilt.edge)
  if (edge === undefined) return { error: `${body.name} (${body.id}) has no edge "${tilt.edge}" now: it may have changed. Call describe_body again for its edges.` }
  return { body, edge: { fromMm: edge.fromMm, toMm: edge.toMm } }
}

/**
 * @param {boolean} withHidden
 * @param {string} angleNote
 */
export function tiltSchema(withHidden, angleNote) {
  return objectSchema(
    {
      id: { type: 'string', description: 'The body that tilts (describe_scene).' },
      edge: { type: 'string', description: 'The edge it turns about: an id from describe_body’s edges.' },
      angleDeg: { type: 'number', description: angleNote },
      ...(withHidden ? { includeHidden: { type: 'boolean', description: 'Also check hidden parts such as clearance-* zones.' } } : {}),
    },
    withHidden ? ['id', 'edge'] : ['id', 'edge', 'angleDeg'],
    'Tilt a body about one of its edges. A positive angle turns anticlockwise looking from the edge’s toMm end back to its fromMm end.'
  )
}

/** @param {{ id: string, name: string, part?: string }} ref @returns {string} */
const labelOf = (ref) => (ref.part === undefined ? ref.name : `${ref.name} › ${ref.part}`)

/** @param {number} value @returns {string} */
const degText = (value) => `${Math.round(value * 100) / 100}°`

/**
 * The Tilt test, asked of a document: at one angle, or swept over ±45°. In this thread and
 * read-only, through the same `core/tilt.js` the Tilt test's panel uses.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {TiltInput} tilt
 * @returns {Record<string, any>} The result, or `{ error }`.
 */
export function checkTiltTool(document, tilt) {
  const resolved = resolveTilt(document, tilt)
  if (resolved.error !== undefined) return { error: resolved.error }
  const { body, edge } = resolved
  const named = { id: body.id, name: body.name, edge: tilt.edge }
  /** @type {import('../../core/tilt.js').TiltPreparation | undefined} */
  let preparation
  try {
    preparation = prepareTiltSync(document, body.id, edge, { includeHidden: tilt.includeHidden === true })
    const notChecked = preparation.notChecked.length === 0 ? {} : { notChecked: preparation.notChecked.map((other) => ({ id: other.id, name: other.name })) }
    const seated = preparation.seated.map((ref) => labelOf(ref))
    if (preparation.checked.length === 0) {
      return { tilt: named, hits: [], ...notChecked, message: `Nothing else is within reach of ${body.name} tilting ±45° about that edge, so nothing can be hit.` }
    }
    if (tilt.angleDeg !== undefined) {
      const check = checkTiltAngleSync(preparation, tilt.angleDeg)
      const hits = (check.overlaps ?? []).map((overlap) => ({
        body: overlap.b.name,
        bodyId: overlap.b.id,
        ...(overlap.b.part === undefined ? {} : { part: overlap.b.part }),
        ...(overlap.b.clearance === true ? { clearance: true } : {}),
        ...(seated.includes(labelOf(overlap.b)) ? { seated: true } : {}),
        volumeMm3: round(overlap.volumeMm3),
        boundsMm: [round3(overlap.boundsMm[0]), round3(overlap.boundsMm[1])],
      }))
      return {
        tilt: { ...named, angleDeg: tilt.angleDeg },
        hits,
        ...(seated.length === 0 ? {} : { seated }),
        ...notChecked,
        message:
          hits.length === 0
            ? `At ${degText(tilt.angleDeg)} ${body.name} hits nothing.`
            : `At ${degText(tilt.angleDeg)} ${body.name} hits ${hits.map((hit) => labelOf({ id: hit.bodyId, name: hit.body, part: hit.part })).join(', ')}.`,
      }
    }
    const sweep = sweepTiltSync(preparation)
    const parts = sweep.parts.map((part) => ({
      body: part.name,
      bodyId: part.id,
      ...(part.part === undefined ? {} : { part: part.part }),
      ...(part.clearance === true ? { clearance: true } : {}),
      intervals: part.intervals.map((interval) => ({ fromDeg: round(interval.fromDeg), toDeg: round(interval.toDeg), ...(interval.seated === true ? { seated: true } : {}) })),
    }))
    // Where to look first: the middle of the hit that begins closest to 0°, either way, since a
    // tilt that has to rock in meets that one first. Hits already there when seated, and hidden
    // clearance zones, are not what a picture should show.
    /** @type {{ onsetDeg: number, midDeg: number } | undefined} */
    let nearest
    for (const part of sweep.parts) {
      if (part.clearance === true) continue
      for (const interval of part.intervals) {
        if (interval.seated === true) continue
        const onsetDeg = Math.min(Math.abs(interval.fromDeg), Math.abs(interval.toDeg))
        if (nearest === undefined || onsetDeg < nearest.onsetDeg) nearest = { onsetDeg, midDeg: (interval.fromDeg + interval.toDeg) / 2 }
      }
    }
    const worstDeg = nearest === undefined ? undefined : round(nearest.midDeg)
    const lines = sweep.parts.flatMap((part) =>
      part.intervals.map((interval) => `${labelOf(part)} from ${degText(interval.fromDeg)} to ${degText(interval.toDeg)}${interval.seated === true ? ' (already there when seated)' : ''}`)
    )
    return {
      tilt: { ...named, rangeDeg: sweep.rangeDeg },
      hits: parts,
      ...(worstDeg === undefined ? {} : { captureAtDeg: worstDeg }),
      ...(seated.length === 0 ? {} : { seated }),
      ...notChecked,
      message: lines.length === 0 ? `Tilting ${body.name} from ${sweep.rangeDeg[0]}° to ${sweep.rangeDeg[1]}° hits nothing.` : `${body.name} hits ${lines.join('; ')}.`,
    }
  } catch (error) {
    if (error instanceof UserFacingError) return { error: error.message }
    throw error
  } finally {
    if (preparation !== undefined) releaseTiltSync(preparation)
  }
}
