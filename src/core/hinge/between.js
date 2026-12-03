// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * **Hinge between** two selected bodies (TODO/core-098): put a Library hinge on an edge a person
 * tapped, then cut and join both bodies to it, as one undoable step.
 *
 * ## The frame
 *
 * A hinge is built in its own frame (`./dimensions.js`): the axis along X, centred on the origin,
 * side A toward −Y, side B toward +Y, and a clevis's lugs or a tangent butt leaf resting on
 * `z = −R`. {@link hingeFrameOnEdge} places that frame on a picked edge:
 *
 * - **Origin**: the edge's midpoint, so the axis lies on the edge, centred on it.
 * - **Z**: the outward normal of one of the edge's two faces. That face is the one whose far
 *   side points toward the other body, so both halves lie along the faces the two bodies share
 *   a side of (the tops of two boxes standing side by side) and the knuckles stand out of them.
 * - **Y**: along that face, square to the edge. Side A (−Y) reaches into body A, side B (+Y) into
 *   body B, whichever body owns the edge.
 * - **X** = Y × Z, along the edge.
 *
 * Every axis comes from the edge's own faces, never from the world axes, so a box edge gives a
 * hinge square to the box however the boxes are turned.
 *
 * With the axis on the edge, each half sits half inside its body: a clevis's lug spans `z` from
 * −R to R, and a butt leaf (tangent or centred) lies between −R and R too. So each Union joins
 * solids that overlap, not solids that only touch, and comes out one piece. The knuckles of the
 * other half overlap the body too; that is what the keep-outs are for.
 *
 * ## The records
 *
 * The same records the manual path writes (`docs/hinges.md`, Example 2), cut first, then join:
 *
 * 1. The hinge: the Library's own record for the kind, then a `transform.rotate` and a
 *    `transform.translate` that pose it on the edge (a composite has no position param, as
 *    `../library.js`'s `recordsForDrop` explains).
 * 2. Subtract `keepOutB` from body A, and `keepOutA` from body B. Both keep-outs carry a bolted
 *    hinge's `boltBore` (`../kernel/recipes/hinge.common.js`), so the bore, counterbore and nut
 *    trap are cut through both bodies here. The hinge stays (`../booleanConsumes.js`).
 * 3. Union body A with side A's part, then body B with side B's part. Both name the hinge's part,
 *    so the hinge's other parts (the bolt, the other half) are kept (`TODO/ui-165`).
 *
 * The caller appends them inside one batch with its own origin, so one Undo takes all seven
 * away. Before any cut, the hinge's two halves are checked against the two bodies: an edge where
 * a half would not reach its body is refused, by name, and the batch appends nothing.
 *
 * Framework-free: no Vue, no DOM, no three.js.
 *
 * @module core/hinge/between
 */

import { HINGE_LIBRARY_ROWS } from './catalogue.js'
import { HINGE_OPS } from './dimensions.js'
import { boundsOf, isGroup, pick } from '../kernel/group.js'
import { libraryRow, paramsForDrop } from '../library.js'
import { booleanRecord } from '../operationRecords.js'
import { degFromMatrix } from '../rotation.js'
import { UserFacingError } from '../userError.js'

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('./edges.js').FeatureEdge} FeatureEdge */
/** @typedef {import('../document.js').WarpDocument} WarpDocument */
/** @typedef {import('../kernel/registry.js').OpRecord} OpRecord */

/**
 * One kind of hinge the operation can place: a Library row.
 *
 * @typedef {object} HingeKind
 * @property {string} id `<op>:<pin>`, e.g. `hinge.clevis:bolt`.
 * @property {string} label The Library row's own label.
 * @property {'hinge.butt' | 'hinge.clevis'} op
 * @property {Readonly<Record<string, unknown>>} params What the Library row's drag places.
 */

/**
 * The hinge's frame in world space. The columns of its rotation are X, Y and Z.
 *
 * @typedef {object} HingeFrame
 * @property {Vec3} originMm The edge's midpoint.
 * @property {Vec3} xUnit Along the edge: the hinge axis.
 * @property {Vec3} yUnit From side A toward side B.
 * @property {Vec3} zUnit Out of the face the halves lie along.
 */

/**
 * The four Library kinds, in the Library's order.
 *
 * @type {readonly HingeKind[]}
 */
export const HINGE_BETWEEN_KINDS = Object.freeze(
  HINGE_LIBRARY_ROWS.map((row) => Object.freeze({ id: `${row.op}:${String(row.params.pin)}`, label: row.label, op: row.op, params: row.params }))
)

/** The kind the panel opens on (the owner's decision of 2026-12-02). */
export const DEFAULT_HINGE_KIND = 'hinge.clevis:bolt'

/**
 * The part names of a hinge's two halves.
 *
 * @param {string} op
 * @returns {{ a: string, b: string }}
 */
export function hingeSidesOf(op) {
  return op === 'hinge.clevis' ? { a: 'clevis', b: 'tang' } : { a: 'leafA', b: 'leafB' }
}

/**
 * Whether a body is a hinge, or already holds one (a Hinge between result): the operation is
 * not offered on it.
 *
 * @param {{ op: string, geometry: any }} body
 * @returns {boolean}
 */
export function isHingeBody(body) {
  if (/** @type {readonly string[]} */ (HINGE_OPS).includes(body.op)) return true
  const value = body.geometry
  return isGroup(value) && Object.hasOwn(value.parts, 'keepOutA') && Object.hasOwn(value.parts, 'keepOutB')
}

/**
 * {@link isHingeBody} for a body's plain summary (`stores/document.js`'s `BodySummary`), which
 * the Operations toolbar's gate reads instead of geometry.
 *
 * @param {{ op: string, hiddenPartNames?: readonly string[] }} summary
 * @returns {boolean}
 */
export function isHingeSummary(summary) {
  if (/** @type {readonly string[]} */ (HINGE_OPS).includes(summary.op)) return true
  const hidden = summary.hiddenPartNames ?? []
  return hidden.includes('keepOutA') && hidden.includes('keepOutB')
}

/** @param {Vec3} a @param {Vec3} b */
const dot =(a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/**
 * The hinge's frame on a picked edge. See the module note.
 *
 * @param {FeatureEdge} edge
 * @param {'A' | 'B'} owner Which side's body the edge belongs to.
 * @param {Vec3} otherCentreMm The centre of the other body's bounding box.
 * @returns {HingeFrame}
 */
export function hingeFrameOnEdge(edge, owner, otherCentreMm) {
  const mid = edge.midMm
  /** @type {Vec3} */
  const toOther = [otherCentreMm[0] - mid[0], otherCentreMm[1] - mid[1], otherCentreMm[2] - mid[2]]
  // The face whose far side (away from the edge, out past it) points most toward the other body.
  let face = edge.faces[0]
  if (-dot(edge.faces[1].inwardUnit, toOther) > -dot(face.inwardUnit, toOther) + 1e-9) face = edge.faces[1]
  const z = face.normalUnit
  /** @type {Vec3} */
  const y = owner === 'B' ? [face.inwardUnit[0], face.inwardUnit[1], face.inwardUnit[2]] : [-face.inwardUnit[0], -face.inwardUnit[1], -face.inwardUnit[2]]
  return { originMm: [mid[0], mid[1], mid[2]], xUnit: cross(y, z), yUnit: y, zUnit: [z[0], z[1], z[2]] }
}

/**
 * The `transform.rotate` angles that turn the hinge's own frame onto `frame` (z-y-x, degrees, the
 * convention `../rotation.js` and the kernel share).
 *
 * @param {HingeFrame} frame
 * @returns {Vec3}
 */
export function hingeRotationDeg(frame) {
  const { xUnit: x, yUnit: y, zUnit: z } = frame
  return degFromMatrix([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]])
}

/**
 * @typedef {object} HingeBetweenInput
 * @property {string} kindId One of {@link HINGE_BETWEEN_KINDS}' ids.
 * @property {string} aId Body A's lineage-root id: side A is joined to it.
 * @property {string} bId Body B's.
 * @property {HingeFrame} frame From {@link hingeFrameOnEdge}.
 */

/**
 * @typedef {object} HingeBetweenResult
 * @property {string} hingeId The hinge's creation record, which stays editable.
 * @property {string} resultId The one body left: both halves, both bodies, and the hardware.
 * @property {string} partA Side A's part name in it.
 * @property {string} partB Side B's.
 */

/**
 * Append the whole operation, one record at a time, each built against the document as the last
 * one left it. Call it inside a batch: a throw (a refusal here, or the kernel refusing a record)
 * must leave the document as it was.
 *
 * @param {WarpDocument} document
 * @param {HingeBetweenInput} input
 * @param {(record: OpRecord) => unknown} append Appends one record with the caller's origin.
 * @returns {HingeBetweenResult}
 * @throws {UserFacingError | Error}
 */
export function appendHingeBetween(document, input, append) {
  const kind = HINGE_BETWEEN_KINDS.find((candidate) => candidate.id === input.kindId)
  if (kind === undefined) throw new UserFacingError('hinge.between/kind', `There is no hinge kind "${input.kindId}".`)
  if (input.aId === input.bId) throw new UserFacingError('hinge.between/same-body', 'Pick two different shapes to hinge together.')
  const bodyOf = (/** @type {string} */ id) => {
    const body = document.bodies().find((candidate) => candidate.id === id)
    if (body === undefined) throw new UserFacingError('hinge.between/no-body', 'One of the two shapes is no longer in the project.')
    if (isHingeBody(body)) throw new UserFacingError('hinge.between/hinge', `${body.name} is already a hinge.`)
    return body
  }
  const bodyA = bodyOf(input.aId)
  const bodyB = bodyOf(input.bId)
  const sides = hingeSidesOf(kind.op)
  const angles = hingeRotationDeg(input.frame)

  // 1. The hinge, as the Library places it, then posed on the edge.
  const row = libraryRow(kind.op)
  const params = paramsForDrop(kind.op, { x: 0, y: 0 }, { ...kind.params })
  const hingeId = document.nextId(kind.op.slice(kind.op.indexOf('.') + 1))
  const hingeName = document.nextName(row.nameFor ? row.nameFor(params) : row.label)
  append({ id: hingeId, op: kind.op, name: hingeName, params })
  const turnId = document.nextId(`${hingeId}-turn`)
  append({ id: turnId, op: 'transform.rotate', target: hingeId, supersedes: hingeId, params: { angles, center: [0, 0, 0], rotation: angles } })
  const placedId = document.nextId(`${hingeId}-drop`)
  append({ id: placedId, op: 'transform.translate', target: turnId, supersedes: turnId, params: { vector: [...input.frame.originMm], rotation: angles } })

  const hinge = document.bodies().find((candidate) => candidate.id === hingeId)
  if (hinge === undefined || !isGroup(hinge.geometry)) throw new Error('hinge.between: the hinge did not build')
  requireReach(hinge.geometry, sides.a, bodyA)
  requireReach(hinge.geometry, sides.b, bodyB)

  /** @param {{ id: string, name: string }} body */
  const whole = (body) => {
    const terminal = /** @type {string} */ (document.currentIdOf(body.id))
    return { id: body.id, terminal, name: body.name, ref: terminal }
  }
  /** @param {string} terminal @param {string} pieces */
  const partOf = (terminal, pieces) => ({ id: hingeId, terminal, name: hingeName, ref: { id: terminal, pieces } })

  // 2. Cut first: each body loses the space the other half swings through, and the bolt bore.
  const cutA = booleanRecord(document, 'boolean.subtract', [whole(bodyA), partOf(placedId, 'keepOutB')])
  append(cutA)
  const cutB = booleanRecord(document, 'boolean.subtract', [whole(bodyB), partOf(placedId, 'keepOutA')])
  append(cutB)

  // 3. Then join: each body to its half, naming the hinge's part so the rest of the hinge stays.
  /** @param {OpRecord} record */
  const resultOf = (record) => ({ id: String(record.id), terminal: String(record.id), name: String(record.name), ref: String(record.id) })
  const joinA = booleanRecord(document, 'boolean.union', [resultOf(cutA), partOf(placedId, sides.a)])
  append(joinA)
  const joinB = booleanRecord(document, 'boolean.union', [
    resultOf(cutB),
    { id: String(joinA.id), terminal: String(joinA.id), name: String(joinA.name), ref: { id: String(joinA.id), pieces: sides.b } },
  ])
  append(joinB)
  return { hingeId, resultId: String(joinB.id), partA: sides.a, partB: sides.b }
}

/**
 * Refuse an edge where one of the hinge's halves would not reach its body: their boxes must
 * overlap. A half joined to a body it does not reach would leave two loose pieces in one part.
 *
 * @param {any} hinge The posed hinge's group.
 * @param {string} part
 * @param {{ name: string, geometry: any }} body
 */
function requireReach(hinge, part, body) {
  const [hingeMin, hingeMax] = boundsOf(pick(hinge, part))
  const [bodyMin, bodyMax] = boundsOf(body.geometry)
  for (let axis = 0; axis < 3; axis += 1) {
    if (Math.min(hingeMax[axis], bodyMax[axis]) - Math.max(hingeMin[axis], bodyMin[axis]) <= 1e-3) {
      throw new UserFacingError(
        'hinge.between/out-of-reach',
        `On that edge the hinge would not reach ${body.name}. Tap an edge where the two shapes meet.`
      )
    }
  }
}
