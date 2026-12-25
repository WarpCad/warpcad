// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Human labels for a timeline row (`TODO/ui-032`).
 *
 * `src/core/document.js` already labels a record — but deliberately *shallowly*,
 * for the Undo tooltip, and its own module doc draws the line this file sits on
 * the other side of:
 *
 * > `ui-032`'s timeline rows want the richer `Chamfer Top (+Z) 5 mm on Cube 1`,
 * > which reads params and belongs with the panel that shows them, not here.
 *
 * "Belongs with the panel" is where it belongs *conceptually*; CLAUDE.md's
 * Conventions put the code in `src/core/` all the same — "geometry logic belongs
 * in `src/core/`, not in components", and formatting six op families' params into
 * millimetres and face names is exactly the kind of thing that rots when it lives
 * in a `.vue` file. So: pure, framework-free, and unit-tested against the exact
 * strings `TODO/ACCEPTANCE.md` scenario 12 reads off the screen.
 *
 * Two rules the tests pin down and the panel depends on:
 *
 * - **A label never throws.** The list renders suppressed, inactive and *broken*
 *   rows too, and a label that threw on a malformed record would take the whole
 *   panel down with it — strictly worse than an ugly row, and precisely when the
 *   user most needs to see what went wrong.
 * - **A subject is resolved back to the body's name, never the acting record's
 *   id.** A transform or a param-edit record carries no name of its own (see
 *   `src/core/transform.js` on why), so the walk back along `supersedes` is the
 *   only thing standing between the user and a row that reads `Move move-7`.
 *
 * @module core/timelineLabel
 */

import { RIM_ORIENTATIONS } from './kernel/fillet.js'
import { colorIntToCssHex } from './colorOverride.js'
import { normalizeBodyName } from './naming.js'
import { formatCount } from '../io/meshAsset.js'
import { hingeSummary } from './hinge/readouts.js'
import { threadSummary } from './thread/readouts.js'

/** @typedef {import('./kernel/registry.js').OpRecord} OpRecord */

/**
 * The six rim faces in plain language — never "edge", per `ui-027`'s labelling
 * requirement, since these ops round or bevel a whole *face's* rim.
 *
 * Canonical here rather than in `OperationsToolbar.vue`, which is where they
 * were first written: the History panel has to render the same words for a past
 * chamfer that the popover offered when it was created, and two copies of this
 * table would drift into a row saying `Top (+Z)` beside a form saying `z+`.
 *
 * @type {ReadonlyArray<{ value: string, label: string }>}
 */
export const RIM_FACE_OPTIONS = Object.freeze([
  { value: 'z+', label: 'Top (+Z)' },
  { value: 'z-', label: 'Bottom (−Z)' },
  { value: 'y+', label: 'Front (+Y)' },
  { value: 'y-', label: 'Back (−Y)' },
  { value: 'x+', label: 'Right (+X)' },
  { value: 'x-', label: 'Left (−X)' },
])

// A label missing for a real orientation would silently print the raw `z-` in
// the panel. Cheap to assert once at module load; impossible to notice later.
/* c8 ignore next 3 */
if (RIM_FACE_OPTIONS.length !== RIM_ORIENTATIONS.length) {
  throw new Error('timelineLabel: RIM_FACE_OPTIONS must cover every RIM_ORIENTATIONS value')
}

/** @type {Readonly<Record<string, string>>} */
const FACE_LABELS = Object.freeze(
  Object.fromEntries(RIM_FACE_OPTIONS.map((option) => [option.value, option.label]))
)

/**
 * Verb per op — the same shallow table `document.js` keeps for the Undo tooltip,
 * repeated rather than exported from there on purpose: that one is private to a
 * framework-free module whose contract is "name the action", and this one is
 * free to grow richer per-op formatting (below) without changing what a button
 * says it will do.
 */
const VERBS = Object.freeze({
  'transform.translate': 'Move',
  'transform.rotate': 'Rotate',
  'boolean.union': 'Union',
  'boolean.subtract': 'Subtract',
  'boolean.intersect': 'Intersect',
  'group.assemble': 'Group',
  'group.merge': 'Merge',
  'group.snap': 'Snap',
  'group.align': 'Align',
  'modify.filletRim': 'Fillet',
  'modify.chamferRim': 'Chamfer',
  'modify.enlarge': 'Resize',
  'modify.offset': 'Offset',
  'modify.fit': 'Fit',
  'modify.bisect': 'Bisect',
  'transform.mirror': 'Mirror',
  'body.delete': 'Delete',
})

/** Ops whose row reads `<Verb> <face> <radius> mm on <subject>`. */
const RIM_OPS = new Set(['modify.filletRim', 'modify.chamferRim'])

/**
 * A millimetre value as a user would write it: `5`, not `5.0`; `2.5`, not
 * `2.50000001`.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function formatMmBare(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '?'
  // Three decimals is past anything a rim radius field offers and short of
  // floating-point noise; `Number` then drops the trailing zeros.
  return String(Number(value.toFixed(3)))
}

/**
 * Map every record id to the **body name** a user would call it — its own
 * `name`, or the nearest named ancestor along `supersedes`.
 *
 * Built once per render of the list rather than walked per row: a long log
 * walked per row is quadratic, and the panel re-derives this on every version
 * bump.
 *
 * @param {readonly OpRecord[]} records
 * @returns {Map<string, string>} Ids with no resolvable name are simply absent,
 *   so a caller can tell "unnamed" from "named the empty string".
 */
export function buildNameIndex(records) {
  /** @type {Map<string, OpRecord>} */
  const byId = new Map()
  for (const record of records ?? []) {
    if (record && typeof record.id === 'string') byId.set(record.id, record)
  }

  /** @type {Map<string, string>} */
  const names = new Map()
  for (const [id, record] of byId) {
    // Cycle-guarded: a malformed document must give a short answer, not hang
    // the render loop. Same defence `document.js`'s `displayNameOf` takes.
    const seen = new Set()
    let cursor = /** @type {OpRecord | undefined} */ (record)
    let cursorId = id
    while (cursor !== undefined && !seen.has(cursorId)) {
      seen.add(cursorId)
      if (typeof cursor.name === 'string' && cursor.name.length > 0) {
        names.set(id, cursor.name)
        break
      }
      if (typeof cursor.supersedes !== 'string') break
      cursorId = cursor.supersedes
      cursor = byId.get(cursorId)
    }
  }

  // `TODO/core-038`: a `style.rename` renames the whole lineage, newest wins, blank clears —
  // every row of that lineage then reads the new name, the same rule `document.js` applies.
  /** @type {Map<string, string | null>} */
  const overrides = new Map()
  for (const [id, record] of byId) {
    if (record.op !== 'style.rename') continue
    const checked = normalizeBodyName(record.params?.name === undefined ? null : record.params.name)
    if (!checked.ok) continue
    overrides.set(rootOf(id, byId), checked.name)
  }
  if (overrides.size > 0) {
    for (const id of byId.keys()) {
      const override = overrides.get(rootOf(id, byId))
      if (typeof override === 'string') names.set(id, override)
    }
  }
  return names
}

/**
 * The lineage root of `id` along `supersedes`, cycle-guarded.
 *
 * @param {string} id
 * @param {Map<string, OpRecord>} byId
 * @returns {string}
 */
function rootOf(id, byId) {
  const seen = new Set()
  let cursor = id
  for (;;) {
    seen.add(cursor)
    const next = byId.get(cursor)?.supersedes
    if (typeof next !== 'string' || seen.has(next) || !byId.has(next)) return cursor
    cursor = next
  }
}

/**
 * The name to print for a reference, or `undefined` when nothing names it.
 *
 * @param {unknown} ref A bare id, or a `{ id, pieces }` sub-part address
 *   (`core-024`) — the two shapes an operand can take.
 * @param {Map<string, string>} names
 * @returns {string | undefined}
 */
function nameOf(ref, names) {
  if (typeof ref === 'string') return names.get(ref)
  if (ref && typeof ref === 'object' && typeof (/** @type {any} */ (ref).id) === 'string') {
    return names.get(/** @type {any} */ (ref).id)
  }
  return undefined
}

/**
 * How many names a step's row prints before it counts the rest (`TODO/ui-220`): the base and two
 * operands, so two or three shapes read in full.
 */
export const ROW_NAME_LIMIT = 3

/**
 * The first `max` names joined, then how many were left out: `A + B + C + 57 more`.
 *
 * @param {readonly string[]} list
 * @param {string} separator
 * @param {number} max
 * @returns {string}
 */
function joinNames(list, separator, max) {
  const shown = list.slice(0, max).join(separator)
  return list.length > max ? `${shown} + ${list.length - max} more` : shown
}

/**
 * One row's label — the string the History list actually shows.
 *
 * @param {OpRecord | undefined} record
 * @param {Map<string, string>} names From {@link buildNameIndex}.
 * @param {{ maxNames?: number }} [options] `maxNames` shortens a step that names more than that
 *   many; without it every name is printed, which is what the Assistant is told.
 * @returns {string} Always a non-empty string; see the module note on why this
 *   never throws.
 */
export function describeRow(record, names, { maxNames = Infinity } = {}) {
  if (!record || typeof record.op !== 'string' || record.op.length === 0) return 'Unknown step'

  const index = names ?? new Map()
  const params = record.params ?? {}
  const subject = nameOf(record.supersedes ?? record.target, index)
  const verb = /** @type {Record<string, string>} */ (VERBS)[record.op]

  // A merge (`TODO/core-076`): the result carries the target's name, so the row says what went
  // into what. With no member merging (a Hide tick on whole parts) it is a plain Group in a
  // different record, and reads like one.
  if (record.op === 'group.merge' && Array.isArray(params.members)) {
    const members = /** @type {Array<{ name?: string }>} */ (params.members)
    const named = [record.target, ...(record.operands ?? [])].map((ref) => nameOf(ref, index))
    const known = (/** @type {Array<string | undefined>} */ list) => /** @type {string[]} */ (list.filter((name) => name !== undefined))
    if (members.every((member) => member?.name !== undefined)) return `Group ${joinNames(known(named), ' + ', maxNames)}`.trimEnd()
    if (named[0] === undefined) return 'Merge'
    // The target is one of the names, so the sources get one fewer.
    const sources = known(named.slice(1))
    return sources.length > 0 ? `Merge ${joinNames(sources, ', ', maxNames - 1)} into ${named[0]}` : `Merge into ${named[0]}`
  }

  // A boolean or a group: its geometry *is* its operands, so the row names them
  // rather than pretending one of them is the subject — the same reasoning
  // `document.js`'s consumption note gives for not inheriting an operand's op.
  if (verb !== undefined && record.consumes !== undefined) {
    // `OperationsToolbar`'s `run()` writes the base as `target` and only the
    // *rest* as `operands`, so the base leads; a record with no `target` (an
    // MCP/older shape) falls back to `consumes`, which lists everything.
    const refs = record.target !== undefined
      ? [record.target, ...(record.operands ?? [])]
      : (record.operands ?? record.consumes)
    const operands = refs
      .map((ref) => nameOf(ref, index))
      .filter((name) => name !== undefined)
    return operands.length > 0 ? `${verb} ${joinNames(operands, ' + ', maxNames)}` : verb
  }

  // A rename (`TODO/core-038`): the subject already reads as its new name, so say so.
  if (record.op === 'style.rename') {
    const cleared = params.name === null || params.name === undefined
    if (cleared) return subject === undefined ? 'Reset name' : `Reset name of ${subject}`
    return subject === undefined ? 'Rename' : `Rename ${subject}`
  }

  // A colour step (`TODO/ui-037`): which colour, on which part, of what — or a
  // reset, which has no colour to print. Built here rather than from the verb
  // table because the interesting part of the row is the value, as with a rim op.
  if (record.op === 'style.recolor') {
    const on = subject === undefined ? '' : ` on ${subject}`
    if (record.colorOverride === null) return `Reset color${on}`
    const part = typeof record.subPart === 'string' ? `${record.subPart} ` : ''
    // `TODO/ui-174`: the opacity, when the row carries one. A keep-part-colours row changed only
    // that (at 100 % too), so it claims no colour.
    const percent = Math.round((typeof record.colorAlpha === 'number' ? record.colorAlpha : 1) * 100)
    // `TODO/FIND-ai-073`: an opacity with no colour has none to claim either.
    if (record.keepPartColors === true || record.colorOverride === undefined) return `Opacity ${percent} %${on}`
    const value = typeof record.colorOverride === 'number' ? colorIntToCssHex(record.colorOverride) : '?'
    return `Color ${part}${value}${percent < 100 ? ` at ${percent} %` : ''}${on}`
  }

  // A reference photo (`TODO/sketch-003`): a data row, not a body — named by its size.
  if (record.op === 'asset.image') {
    const width = Number.isInteger(params.widthPx) ? params.widthPx : '?'
    const height = Number.isInteger(params.heightPx) ? params.heightPx : '?'
    return `Reference image ${width} × ${height} px`
  }

  // An imported model (`TODO/io-009`): the build row is named by its file and size, and the
  // data row it reads from — a data row, not a body — by its size alone.
  if (record.op === 'import.mesh') {
    const name = typeof params.name === 'string' ? params.name.trim().slice(0, 80) : ''
    const count = Number.isInteger(params.triangleCount) && params.triangleCount >= 0 ? ` (${formatCount(params.triangleCount)} triangles)` : ''
    return `Imported mesh${name === '' ? '' : ` ${name}`}${count}`
  }
  if (record.op === 'asset.mesh') {
    return Number.isInteger(params.triangleCount) ? `Mesh data (${formatCount(params.triangleCount)} triangles)` : 'Mesh data'
  }

  // A project variable (`TODO/core-050`, shown by `TODO/ui-059`): named by what it defines, not
  // "var-3 — placed" — it builds nothing and is not a body.
  if (record.op === 'var.define') {
    return typeof params.name === 'string' && params.name.length > 0 ? `Define ${params.name}` : 'Define variable'
  }
  // A formula variable (`TODO/FIND-core-078`): it calculates rather than defines.
  if (record.op === 'var.derive') {
    return typeof params.name === 'string' && params.name.length > 0 ? `Calculate ${params.name}` : 'Calculate variable'
  }

  // A linked Repeat (`TODO/core-061`): the targets are the interesting half.
  if (record.op === 'pattern.repeat') {
    const targets = Array.isArray(params.targets) ? params.targets.filter((target) => typeof target === 'string') : []
    return targets.length === 0 ? 'Repeat' : `Repeat → ${joinNames(targets, ', ', maxNames)}`
  }

  // Removing one part of a group (`TODO/ui-051`): the part is the interesting half.
  if (record.op === 'group.removePart') {
    const part = typeof params.part === 'string' && params.part.length > 0 ? params.part : 'part'
    return subject === undefined ? `Remove ${part}` : `Remove ${part} from ${subject}`
  }

  // Marking a part hidden by default, or shown (`TODO/ui-093`).
  if (record.op === 'group.setPartHidden') {
    const part = typeof params.part === 'string' && params.part.length > 0 ? params.part : 'part'
    const action = params.hidden === false ? 'Show' : 'Hide'
    return subject === undefined ? `${action} ${part} by default` : `${action} ${part} by default on ${subject}`
  }

  // Renaming a part of a group (`TODO/ui-094`).
  if (record.op === 'group.renamePart') {
    const part = typeof params.part === 'string' && params.part.length > 0 ? params.part : 'part'
    const to = typeof params.to === 'string' && params.to.length > 0 ? params.to : 'a new name'
    return subject === undefined ? `Rename ${part} to ${to}` : `Rename ${part} to ${to} on ${subject}`
  }

  if (RIM_OPS.has(record.op)) {
    const face = FACE_LABELS[params.orientation] ?? FACE_LABELS['z+']
    const size = `${face} ${formatMmBare(params.radius)} mm`
    return subject === undefined ? `${verb} ${size}` : `${verb} ${size} on ${subject}`
  }

  // A baked `transform.translate` built by `src/core/transform.js`'s
  // `alignToOriginRecord` (`TODO/ui-050`) is, on the wire, indistinguishable
  // from an ordinary drag or typed Position — deliberately, so gizmo/field
  // sync and Undo scoping are automatic. `params.alignedTo` is the one flag
  // that lets this row read "Align to origin" instead of the plain "Move" a
  // user would otherwise have no way to tell apart from a drag they didn't
  // make.
  if (record.op === 'transform.translate' && params.alignedTo === true) {
    return subject === undefined ? 'Align to origin' : `Align to origin on ${subject}`
  }

  // The Mesh operation (`TODO/ui-058`, `core/gear/meshOperation.js`) is a baked translate or
  // rotate too, for the same reason; `params.meshedTo` names the gear it was meshed to (a lineage
  // root, so a rename reads through), and `meshedPart` / `meshedToPart` the parts addressed.
  if ((record.op === 'transform.translate' || record.op === 'transform.rotate') && typeof params.meshedTo === 'string') {
    const part = (/** @type {unknown} */ name) => (typeof name === 'string' && name.length > 0 ? ` › ${name}` : '')
    const anchorName = index.get(params.meshedTo)
    const moving = subject === undefined ? undefined : `${subject}${part(params.meshedPart)}`
    if (moving === undefined) return 'Mesh'
    return anchorName === undefined ? `Mesh ${moving}` : `Mesh ${moving} to ${anchorName}${part(params.meshedToPart)}`
  }

  if (verb !== undefined) return subject === undefined ? verb : `${verb} ${subject}`

  // No verb: this is a *creation* op. Either it created the body, or — since
  // `ui-029` — it rebuilt one from edited params, reusing the creation op over
  // the lineage's terminal. Calling the second one "placed" would put two
  // placement rows in the list for one body, which is the confusion §13's row
  // text exists to prevent.
  if (record.supersedes !== undefined) {
    return subject === undefined ? 'Edited' : `${subject} — edited`
  }
  // The name index first (`TODO/core-121`): a `style.rename` renames the whole lineage, so the
  // placement row reads the same name as every later row of the body.
  const noun = nameOf(record.id, index) ?? record.name ?? record.id ?? record.op
  // A thread says what it is now (`TODO/ui-080`): `M6×1 · 20 mm`, read from the row's params
  // so an edit never leaves a stale size behind in its name.
  // A hinge does the same: `M5 · split washer` (`TODO/ui-165`).
  const size = threadSummary(record.op, params) ?? hingeSummary(record.op, params) ?? null
  return `${noun}${size === null ? '' : ` · ${size}`} — placed`
}
