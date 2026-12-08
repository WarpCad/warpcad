// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A body's absolute rotation, and its transform rows as the kernel built them, once a rotate
 * step reads a project variable (`TODO/core-118`).
 *
 * ## How a bound angle composes with later moves
 *
 * `transform.js` carries a body's **absolute** rotation on every transform record it writes,
 * because a turned solid's polygons carry no memory of the angle that made them. That carried
 * value is a literal computed at commit time, so once a rotate step's angle follows a variable
 * it goes stale the moment the variable changes — on that row and on every later move, whose
 * copies were computed from it.
 *
 * The rule: **from the first rotate row whose angle is bound, a lineage's rotation is derived,
 * not read.** It starts from the carried value just above that row and composes each rotate
 * row's *resolved* angles onto it (`R(angles)·R(before)`, `rotation.js`'s `composeDeg`, the same
 * arithmetic `transform.js` used to write the literals). Every other row leaves it alone — a
 * move, a recolour, a fillet do not turn a body. A lineage with no bound angle is never
 * touched: its carried literals are read exactly as before, hand-written odd values included.
 *
 * The literals are left as they are in the log. Nothing rewrites a record when a variable
 * changes, so switching a choice and switching it back leaves the file byte-identical.
 *
 * ## The built row
 *
 * A reader that replays a lineage itself (`kernel/sketchFrame.js`'s frame, `gear/
 * meshOperation.js`'s pose) needs the numbers the kernel used, not a `{ "$var" }` binding or a
 * `pivot: 'body'` marker. {@link builtRecordOf} is that row: bindings resolved, and a turn about
 * the body's own centre given that centre, measured on the geometry it turned.
 *
 * Framework-free, per CLAUDE.md's Project Structure.
 *
 * @module core/boundRotation
 */

import { boxCenterOf } from './kernel/group.js'
import { BODY_PIVOT } from './kernel/registry.js'
import { composeDeg } from './rotation.js'
import { isBinding } from './variables.js'

/** @typedef {import('./kernel/registry.js').OpRecord} OpRecord */
/** @typedef {import('./kernel/group.js').Group} Group */
/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {[number, number, number]} Vec3Deg */

/** @param {unknown} value @returns {value is Vec3Deg} */
function isFiniteVec3(value) {
  return Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
}

/**
 * Does this row turn its body by an angle that follows a project variable?
 *
 * @param {OpRecord} record The row as written, bindings in place.
 * @returns {boolean}
 */
export function hasBoundAngle(record) {
  if (record.op !== 'transform.rotate') return false
  const angles = record.params?.angles
  return isBinding(angles) || (Array.isArray(angles) && angles.some(isBinding))
}

/**
 * The row as the kernel built it: `foldRecord` itself (bindings already resolved by the fold),
 * except that a turn about its body's own centre comes back with that centre in `center` and
 * no `pivot` marker — so a reader that replays it with "to the centre, turn, and back" lands
 * where the kernel did.
 *
 * @param {OpRecord} foldRecord The row with its bindings resolved.
 * @param {Geom3 | Group | undefined} source The geometry the row was applied to.
 * @returns {OpRecord}
 */
export function builtRecordOf(foldRecord, source) {
  if (foldRecord.op !== 'transform.rotate' || foldRecord.params?.pivot !== BODY_PIVOT || source === undefined) return foldRecord
  const { pivot: _pivot, ...params } = foldRecord.params
  return { ...foldRecord, params: { ...params, center: boxCenterOf(source) } }
}

/**
 * @typedef {object} RotationStep
 * @property {OpRecord} record The row as written.
 * @property {OpRecord} foldRecord The row with its bindings resolved.
 * @property {boolean} passThrough The fold kept the body as it was (a broken row, or one a
 *   condition switched off): it was not turned.
 * @property {Vec3Deg | undefined} derivedBefore The lineage's derived rotation just above this
 *   row, or `undefined` while the carried literals are still the truth.
 * @property {Vec3Deg} carriedBefore The carried literal just above this row, read the way
 *   `document.bodies()` reads one.
 */

/**
 * The body's absolute rotation after one row of its lineage, when it has to be derived — or
 * `undefined` when the row's carried literal is still the truth (no bound angle at or above it).
 *
 * @param {RotationStep} step
 * @returns {Vec3Deg | undefined}
 */
export function derivedRotationAfter({ record, foldRecord, passThrough, derivedBefore, carriedBefore }) {
  if (derivedBefore === undefined && !hasBoundAngle(record)) return undefined
  const before = derivedBefore ?? carriedBefore
  if (record.op !== 'transform.rotate' || passThrough) return before
  const angles = foldRecord.params?.angles ?? [0, 0, 0]
  // A row whose angles did not resolve to numbers was refused by the kernel and never folded;
  // this keeps the derivation from throwing where the fold already reported.
  if (!isFiniteVec3(angles)) return before
  return composeDeg(angles, before)
}
