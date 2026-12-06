// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `check_clearance` (`TODO/ai-007`): do two bodies clear each other, and by how much — a Pi
 * board inside its enclosure, a wing spar that must slide into its socket.
 *
 * Overlap is an exact kernel intersection (`overlapVolume`); a gap is the closest approach of
 * the two surfaces (`minimumDistance`, vertex-to-surface both ways — exact whenever the
 * closest point touches a vertex, which covers faces, corners and faceted curves; see
 * `src/core/kernel/measure.js`).
 *
 * Either side may name parts of a group (`aPieces`, `bPieces`, `TODO/FIND-ai-041` gap 4), so the
 * gap between a Base and a Pin inside one body is measured rather than taken on trust. The
 * parts are flattened by the same `combine` a boolean's `{ id, pieces }` operand is, so what is
 * measured is what a cut would use.
 *
 * Whether they overlap, which parts hit, and the gap come from `src/core/overlap.js`'s
 * `overlapsOf` (`TODO/FIND-core-113`), the function the person's overlap view reads too, so the
 * agent and the person get the same answer. That includes its noise floors: an overlap under
 * 1e-6 mm³ or thinner than 0.01 mm is a touch. `overlaps` lists each overlap by part
 * (`aPart`/`bPart`), and `includeHidden` adds a group's hidden `clearance-*` parts, which answers
 * "does the case block the plug?". `overlapVolumeMm3` stays the exact volume the two sides share,
 * measured on their unions as before, so parts that overlap each other are not counted twice.
 *
 * @module ai/tools/clearance
 */

import { combine, isGroup } from '../../core/kernel/group.js'
import { overlapVolume } from '../../core/kernel/measure.js'
import { overlapsOf } from '../../core/overlap.js'
import { mmText } from './printability.js'
import { findBody, round, round3 } from './read.js'
import { objectSchema } from './schema.js'
import { checkTiltTool, tiltSchema } from './tilt.js'

/** @typedef {import('./index.js').Tool} Tool */

/**
 * One side of the check: a whole body, or the named parts of one.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {string} id
 * @param {string | undefined} pieces Comma-separated part names, or absent for the whole body.
 * @returns {{ geometry: any, named: { id: string, name: string, pieces?: string }, error?: undefined } | { error: string }}
 */
function sideOf(document, id, pieces) {
  const found = findBody(document, id)
  if (found.reason !== undefined) return { error: found.reason }
  const { body } = found
  if (pieces === undefined) return { geometry: body.geometry, named: { id: body.id, name: body.name } }
  if (!isGroup(body.geometry)) return { error: `${body.name} (${body.id}) is a single solid and has no parts to name; leave its pieces out.` }
  const known = Object.keys(body.geometry.parts)
  const names = pieces.split(',').map((piece) => piece.trim())
  const unknown = names.find((name) => !known.includes(name))
  if (unknown !== undefined) return { error: `${body.name} has no part named "${unknown}"; its parts are ${known.join(', ')}.` }
  return { geometry: combine(body.geometry, names.join(',')), named: { id: body.id, name: body.name, pieces: names.join(',') } }
}

/** @returns {Tool} */
export function createClearanceTool() {
  return {
    name: 'check_clearance',
    description:
      'Clearance between two bodies by id: the smallest gap between their surfaces (mm) and the closest points, ' +
      'or, if they interpenetrate, the volume they share (mm³). Use it for parts that must fit together or slide. ' +
      'aPieces/bPieces narrow a side to named parts of a group, so a and b may be the same body when they name different parts. ' +
      'overlaps lists each overlap by the parts involved (aPart, bPart) with its volume and box; includeHidden also checks ' +
      'hidden parts such as clearance-ethernet, the space a plug needs. ' +
      'tilt (instead of a and b) turns one body about one of its edges (ids from describe_body) and checks it against everything it can reach: ' +
      'with angleDeg, that one angle; without, it sweeps ±45° and returns the angle ranges where each part is hit. Use it when a part rocks or rotates into place. ' +
      'A sweep can take seconds on a detailed project.',
    inputSchema: objectSchema(
      {
        a: { type: 'string', description: 'A body id from describe_scene.' },
        aPieces: { type: 'string', description: 'Optional: comma-separated part names of a, from describe_body, to measure just those parts.' },
        b: { type: 'string', description: 'Another body id, or the same one with different pieces.' },
        bPieces: { type: 'string', description: 'Optional: comma-separated part names of b.' },
        includeHidden: { type: 'boolean', description: 'Optional: also check hidden parts of a group, such as clearance-* zones (the space a plug or a fan needs).' },
        tilt: tiltSchema(true, 'Optional: one angle in degrees to check; leave it out to sweep -45° to 45°.'),
      },
      []
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      if (input.tilt !== undefined) {
        if (input.a !== undefined || input.b !== undefined) return { error: 'Give either tilt, or a and b; not both.' }
        return checkTiltTool(ctx.document, { ...input.tilt, includeHidden: input.tilt.includeHidden ?? input.includeHidden })
      }
      if (input.a === undefined || input.b === undefined) return { error: 'check_clearance needs a and b (two body ids), or tilt.' }
      if (input.a === input.b && (input.aPieces === undefined || input.bPieces === undefined || input.aPieces === input.bPieces)) {
        return { error: 'check_clearance needs two different bodies, or two different parts of one body (aPieces, bPieces); a and b are the same.' }
      }
      const a = sideOf(ctx.document, input.a, input.aPieces)
      if (a.error !== undefined) return { error: a.error }
      const b = sideOf(ctx.document, input.b, input.bPieces)
      if (b.error !== undefined) return { error: b.error }
      const named = { a: a.named, b: b.named }

      const report = overlapsOf(
        ctx.document,
        [
          { id: a.named.id, ...(a.named.pieces === undefined ? {} : { pieces: a.named.pieces }) },
          { id: b.named.id, ...(b.named.pieces === undefined ? {} : { pieces: b.named.pieces }) },
        ],
        { includeHidden: input.includeHidden === true }
      )
      const [pair] = report.pairs
      const overlaps = pair.overlaps.map((overlap) => ({
        ...(overlap.a.part === undefined ? {} : { aPart: overlap.a.part }),
        ...(overlap.b.part === undefined ? {} : { bPart: overlap.b.part }),
        volumeMm3: round(overlap.volumeMm3),
        boundsMm: [round3(overlap.boundsMm[0]), round3(overlap.boundsMm[1])],
      }))
      const zones = zoneText(pair.overlaps.filter((overlap) => overlap.a.clearance === true || overlap.b.clearance === true))
      if (pair.overlapping) {
        const overlap = overlapVolume(a.geometry, b.geometry)
        const material = pair.overlaps.filter((entry) => entry.a.clearance !== true && entry.b.clearance !== true)
        return {
          ...named,
          interpenetrating: true,
          overlapVolumeMm3: round(overlap),
          gapMm: 0,
          closestMm: null,
          overlaps,
          message: `They overlap by ${mmText(overlap)} mm³ — the bodies interpenetrate.${partsText(material)}${zones}`,
        }
      }
      if (pair.gapMm === null) return { error: 'One of the bodies has no surface to measure from.' }
      const gapMm = round(pair.gapMm)
      return {
        ...named,
        interpenetrating: false,
        overlapVolumeMm3: 0,
        gapMm,
        closestMm: pair.closestMm === null ? null : { onA: round3(pair.closestMm.onA), onB: round3(pair.closestMm.onB) },
        overlaps,
        message: (pair.touching ? 'They touch: no gap and no overlap.' : `${mmText(gapMm)} mm apart at the closest point.`) + zones,
      }
    },
  }
}

/** @typedef {import('../../core/kernel/overlap.js').Overlap} Overlap */

/** @param {import('../../core/kernel/overlap.js').PartRef} ref @returns {string} */
function partLabel(ref) {
  return ref.part ?? ref.name
}

/**
 * Which parts hit, when either side is a group: ` Parts that hit: ethernet and Cube 1 (40 mm³).`
 *
 * @param {readonly Overlap[]} overlaps
 * @returns {string}
 */
function partsText(overlaps) {
  if (!overlaps.some((overlap) => overlap.a.part !== undefined || overlap.b.part !== undefined)) return ''
  const list = overlaps.map((overlap) => `${partLabel(overlap.a)} and ${partLabel(overlap.b)} (${mmText(overlap.volumeMm3)} mm³)`)
  return ` Parts that hit: ${list.join('; ')}.`
}

/**
 * The clearance zones entered: space a plug or a fan needs, not material.
 *
 * @param {readonly Overlap[]} overlaps
 * @returns {string}
 */
function zoneText(overlaps) {
  if (overlaps.length === 0) return ''
  const list = overlaps.map((overlap) => {
    const zone = overlap.a.clearance === true ? overlap.a : overlap.b
    const other = zone === overlap.a ? overlap.b : overlap.a
    return `${partLabel(other)} enters ${zone.part} (${mmText(overlap.volumeMm3)} mm³)`
  })
  return ` Clearance zones (space kept clear, not material): ${list.join('; ')}.`
}
