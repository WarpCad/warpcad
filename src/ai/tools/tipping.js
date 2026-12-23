// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `analyse_tipping` (`TODO/ai-085`): "will this lamp base or phone stand fall over? How far can I tip
 * it, or the shelf under it, before it goes, and which way does it go first?" A thin wrapper over
 * `core/analysis/tipping.js`: the support polygon of the body's lowest points, its centre of mass,
 * and the tip angle over each base edge.
 *
 * ## What the tool decides, and says so
 *
 * - **The part** is one body, standing as modelled (Z up) on its lowest points, alone on a flat,
 *   level, rigid surface. Other bodies in the scene are ignored. Anything that is not a closed solid
 *   is refused with `massPropertiesOf`'s sentence.
 * - **The masses**, when given, are `analyse_hull`'s: the whole weight with the part's own included,
 *   each a weight in kilograms and a place (`positionMm`, a body's centre by `bodyId`, or with
 *   neither the part's own centre). Without them the part is a uniform solid.
 * - **The edge-id hand-off.** When the edge it tips over first is one of the body's straight edges
 *   (`allEdgesOf`, within {@link EDGE_MATCH_MM} at both ends), the result carries that `describe_body`
 *   edge id, and `tilt`: `{ id, edge, angleDeg }`, ready for `capture_view`, signed in `tiltSchema`'s
 *   convention (positive turns anticlockwise looking from the edge's `toMm` back to its `fromMm`) so
 *   that it lifts the base off the far side and puts the part on the point of tipping.
 *
 * Read-only. Units: millimetres, degrees, kilograms; points in world millimetres; directions as world
 * XY unit vectors.
 *
 * @module ai/tools/tipping
 */

import { massPropertiesOf } from '../../core/analysis/massProperties.js'
import { tippingOf } from '../../core/analysis/tipping.js'
import { allEdgesOf } from './edgeList.js'
import { pointMassesOf } from './hull.js'
import { findBody } from './read.js'
import { objectSchema, vectorSchema } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('../../core/analysis/tipping.js').TipEdge} TipEdge */

/** How close a base edge's ends must be to a body edge's ends to be that edge, mm. */
export const EDGE_MATCH_MM = 0.01
/** Base edges whose angles are this close to the smallest tie with it, degrees. */
const TIE_DEG = 0.01

/** @param {number} value @returns {number} Five significant figures, never `-0`. */
const sig = (value) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(5)) + 0)
/** @param {number} value @returns {string} For a sentence: three significant figures. */
const text = (value) => String(Number(value.toPrecision(3)) + 0)
/** @param {readonly number[]} point @returns {string} */
const pointText = (point) => `(${point.map(text).join(', ')}) mm`

/**
 * Every number rounded to five significant figures.
 *
 * @param {any} value
 * @returns {any}
 */
function rounded(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? sig(value) : value
  if (Array.isArray(value)) return value.map((entry) => rounded(entry))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, rounded(entry)]))
  return value
}

/**
 * The body edge a base edge lies on, within {@link EDGE_MATCH_MM} at both ends either way round, and
 * the signed tilt about it (in `tiltSchema`'s convention) that turns the base off the surface by the
 * edge's tip angle.
 *
 * @param {any} geometry
 * @param {TipEdge} critical A base edge of kind `edge`.
 * @returns {{ edgeId: string, angleDeg: number } | undefined}
 */
function matchEdge(geometry, critical) {
  const from = /** @type {Vec3} */ (critical.fromMm)
  const to = /** @type {Vec3} */ (critical.toMm)
  /** @param {readonly number[]} p @param {readonly number[]} q */
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= EDGE_MATCH_MM
  const edge = allEdgesOf(geometry).find((candidate) => (near(candidate.fromMm, from) && near(candidate.toMm, to)) || (near(candidate.fromMm, to) && near(candidate.toMm, from)))
  if (edge === undefined) return undefined
  // Turning +θ about u = to − from moves a point at the base's inward side n by sin θ (u × n); the
  // base lifts when (u × n) points up.
  const ux = edge.toMm[0] - edge.fromMm[0]
  const uy = edge.toMm[1] - edge.fromMm[1]
  const [nx, ny] = [-critical.towards.vectorXY[0], -critical.towards.vectorXY[1]]
  const sign = ux * ny - uy * nx > 0 ? 1 : -1
  return { edgeId: edge.id, angleDeg: sign * critical.tipAngleDeg }
}

/**
 * @param {TipEdge} edge
 * @returns {string} Where the edge is, in words.
 */
const placeOf = (edge) => (edge.kind === 'end' ? `the end of its base at ${pointText(/** @type {Vec3} */ (edge.pointMm))}` : `its edge from ${pointText(/** @type {Vec3} */ (edge.fromMm))} to ${pointText(/** @type {Vec3} */ (edge.toMm))}`)

/** @returns {Tool} */
export function createTippingTool() {
  return {
    name: 'analyse_tipping',
    description:
      'Read-only: the angle at which a part standing on a flat, level surface tips over (TODO/ai-085): "will this lamp base fall over, how far can I tilt it before it goes, and which way does it go first?". Call this rather than working it out from measure. ' +
      'ids is ONE body, standing as modelled (Z up) on its lowest points; other bodies are ignored. masses (optional) is analyse_hull\u2019s list, the whole weight with the part\u2019s own included: each entry is massKg in kilograms plus a place, ' +
      'either positionMm (world millimetres) or bodyId (that body\u2019s centre), or neither (the part\u2019s own centre); without masses the part is a uniform solid. ' +
      'Returns verdict (stands, balances, or falls when the centre of mass is already outside the base), tipAngleDeg (the smallest tilt in degrees, about one base edge, that brings the centre of mass over that edge; negative when it falls), ' +
      'pushFraction (the sideways push at the centre of mass, as a fraction of the weight, that starts it), tipsTowards (a world XY unit vector and words), the critical edge in world millimetres, every edge smallest angle first, the support polygon, ' +
      'and the centre of mass with its height in millimetres. When the critical edge is one of the body\u2019s straight edges it carries the describe_body edgeId and tilt { id, edge, angleDeg }: pass that tilt to capture_view to picture the part on the point of tipping. ' +
      'Friction is not checked: on a slope it can slide before it tips. Quote the assumptions and notChecked.',
    inputSchema: objectSchema(
      {
        ids: { type: 'array', items: { type: 'string' }, description: 'Exactly one body id from describe_scene: the part standing on the surface.' },
        masses: {
          type: 'array',
          minItems: 1,
          description: 'Optional. Everything the part weighs, its own weight included, each with a weight and a place (a weighted base, a battery inside). Without it the part is a uniform solid.',
          items: objectSchema(
            {
              massKg: { type: 'number', description: 'The weight of this item, in kilograms (a 150 g battery is 0.15).' },
              positionMm: vectorSchema(3, 'Where its centre sits, [x, y, z] in world millimetres. Give this or bodyId.'),
              bodyId: { type: 'string', description: 'The id of a body in the project whose centre is where this mass sits. Give this or positionMm; with neither, the part\u2019s own centre.' },
            },
            ['massKg'],
          ),
        },
      },
      ['ids'],
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      const ids = Array.isArray(input.ids) ? input.ids : []
      if (ids.length !== 1) {
        return {
          error:
            ids.length === 0
              ? 'Name one body: analyse_tipping reads exactly one body in ids, the part standing on the surface. Call describe_scene for the ids there are.'
              : `analyse_tipping reads one body at a time; ${ids.length} ids were given. Name the part in ids, and give any other body\u2019s weight in masses with its bodyId.`,
        }
      }
      if (input.masses !== undefined && (!Array.isArray(input.masses) || input.masses.length === 0)) {
        return { error: 'masses, when given, is a list of at least one entry with massKg; leave it out to treat the part as a uniform solid.' }
      }
      const found = findBody(ctx.document, ids[0])
      if (found.reason !== undefined) return { error: found.reason }
      const body = found.body
      const own = massPropertiesOf(body.geometry)
      if (!own.ok) return { error: `It cannot be checked for tipping: ${own.reason}` }

      /** @type {{ points: { massKg: number, positionMm: Vec3 }[], described: string[] } | undefined} */
      let placed
      if (input.masses !== undefined) {
        const resolved = pointMassesOf(ctx.document, input.masses, own.centroidMm, 'the part\u2019s own centre')
        if ('error' in resolved) return { error: resolved.error }
        placed = resolved
      }
      const tipping = tippingOf(body.geometry, placed === undefined ? {} : { pointMasses: placed.points })
      if (!tipping.ok) return { error: `It cannot be checked for tipping: ${tipping.reason}` }

      const critical = tipping.critical
      const match = critical !== undefined && critical.kind === 'edge' ? matchEdge(body.geometry, critical) : undefined
      const ties = critical === undefined ? 0 : tipping.edges.filter((edge) => edge !== critical && Math.abs(edge.tipAngleDeg - critical.tipAngleDeg) <= TIE_DEG).length
      const h = tipping.heightMm

      const assumptions = [
        'The part stands alone, as modelled (Z up), on a flat, level, rigid surface at its lowest point; other bodies in the scene are ignored.',
        `The base is the outline (convex hull) of the points within 0.01 mm of the lowest point, ${tipping.contactCount} of them.`,
        placed === undefined
          ? 'Uniform density: the centre of mass is the solid\u2019s centroid. A print\u2019s walls and infill put the real one somewhat off it; give masses for a weighted base or a battery inside.'
          : 'The masses below are all the weight, each a point at the place given.',
        'A curved base is faceted, so the angle is as accurate as the mesh\u2019s segments.',
        ...(placed === undefined ? [] : placed.described.map((line, index) => `Mass ${index + 1}: ${line}.`)),
      ]
      const notChecked = [
        'Friction: on a slope the part can slide before it tips, when the friction coefficient is below the tangent of the tip angle (pushFraction).',
        'Dynamics: this is static only, with no rocking, bouncing or a part set down hard.',
        'A soft or uneven surface, and anything leaning on or fixed to the part.',
      ]

      /** @type {string[]} */
      const parts = []
      if (tipping.verdict === 'falls') {
        parts.push(
          critical === undefined
            ? `It falls: it stands on a single point and its centre of mass is not over it, so it goes over ${tipping.tipsTowards.words}.`
            : `It falls: its centre of mass is ${text(-critical.distanceMm)} mm outside its base, past ${placeOf(critical)}, so it goes over ${tipping.tipsTowards.words} as it stands. Widen the base there, or move weight back over it.`,
        )
      } else if (tipping.verdict === 'balances') {
        parts.push(`It balances: it tips at 0°, and any push sends it over.`)
      } else if (critical !== undefined) {
        parts.push(
          `It stands, and tips at ${text(tipping.tipAngleDeg)}° over ${placeOf(critical)} first, ${tipping.tipsTowards.words}${ties > 0 ? ` (${ties} other edge${ties === 1 ? ' ties' : 's tie'} with it)` : ''}. ` +
            `A sideways push of ${text(tipping.pushFraction)} times its weight at its centre of mass, ${text(h)} mm up, starts it.`,
        )
      }
      if (tipping.note !== undefined) parts.push(tipping.note)
      if (match !== undefined) {
        parts.push(
          tipping.verdict === 'stands'
            ? `That edge is ${match.edgeId} in describe_body; capture_view with this result\u2019s tilt shows it on the point of tipping.`
            : `That edge is ${match.edgeId} in describe_body.`,
        )
      }
      parts.push('Friction was not checked: on a slope it can slide before it tips.')

      /** @param {TipEdge} edge */
      const row = (edge) => ({ ...edge, ...(edge === critical && match !== undefined ? { edgeId: match.edgeId } : {}) })
      /** @type {Record<string, any>} */
      const out = {
        body: { id: body.id, op: body.op },
        verdict: tipping.verdict,
        tipAngleDeg: tipping.tipAngleDeg,
        pushFraction: tipping.pushFraction,
        tipsTowards: tipping.tipsTowards,
        ...(critical === undefined ? {} : { critical: row(critical) }),
        ...(match !== undefined && tipping.verdict === 'stands' ? { tilt: { id: body.id, edge: match.edgeId, angleDeg: match.angleDeg } } : {}),
        edges: tipping.edges.map(row),
        base: tipping.base.kind,
        supportPolygonMm: tipping.base.pointsMm,
        baseAreaMm2: tipping.base.areaMm2,
        surfaceZMm: tipping.surfaceZMm,
        centreOfMassMm: tipping.centreOfMassMm,
        centreOfMassHeightMm: h,
        ...(placed === undefined ? {} : { massKg: placed.points.reduce((sum, entry) => sum + entry.massKg, 0) }),
        summary: parts.join(' '),
        ...(tipping.note === undefined ? {} : { note: tipping.note }),
        assumptions,
        notChecked,
      }
      return rounded(out)
    },
  }
}
