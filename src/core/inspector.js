// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the Inspector panel shows for the current selection.
 *
 * ## Why this is not inside `Inspector.vue`
 *
 * CLAUDE.md's registry-driven rule, the same one `src/core/library.js` answers
 * for the Library panel's rows: "read the registry, don't hardcode a list" is
 * the right instinct, and it produces a broken UI unless the registry itself
 * encodes what the UI needs to act on. A panel with one hand-written form per
 * primitive type would go stale the moment an eighth primitive is registered —
 * so the fields come from the op's own `ui.defaults` schema in the kernel
 * registry, plus whatever extra params the record actually carries, and the
 * component only lays out pixels.
 *
 * Framework-free (CLAUDE.md's Project Structure): no Vue, no DOM, no three.js.
 * `src/composables/useSelectedBody.js` is the thin reactive wrapper.
 *
 * ## Scope
 *
 * `TODO/ui-011` is display-only: this describes what a body currently *is*. It
 * deliberately provides no writer — editing a field and pushing a new record
 * back into the document is `ui-012`'s contract, and building half of it here
 * would leave two half-owners of the same behaviour.
 *
 * @module core/inspector
 */

import { recipeColorOf } from './colorOverride.js'
import { brokenDependentsOf, brokenReferencesOf } from './dependents.js'
import { boundsOf, hasNamedParts, hiddenNamesOf, isGroup, localBoundsOf } from './kernel/group.js'
import { lookupEntry, normalizedParams, paramOptions, registry as defaultRegistry } from './kernel/registry.js'
import { shaftFeaturesOf } from './gear/features.js'
import { gearReadouts } from './gear/readouts.js'
import { hingeReadouts } from './hinge/readouts.js'
import { threadReadouts, triangleCountOf } from './thread/readouts.js'
import { currentParamsRecordOf, partRecordsOf } from './paramEdit.js'
import { REPEAT_OP, moveRefusalText } from './repeat.js'
import { bindabilityError, bindableParams, isBinding, isFormula, resolveParams, variablesOf } from './variables.js'
import { UserFacingError } from './userError.js'

/** @typedef {import('./document.js').Body} Body */
/** @typedef {import('./kernel/registry.js').OpRecord} OpRecord */
/** @typedef {import('./kernel/registry.js').RegistryEntry} RegistryEntry */
/** @typedef {[number, number, number]} Vec3Mm */

/**
 * Which named part **inside** a body the selection currently points at
 * (`TODO/ui-016`), as `src/stores/selection.js` holds it.
 *
 * @typedef {object} SubPartRef
 * @property {string} bodyId The body the depth belongs to. Checked against the
 *   actual selection before it is honoured, so a depth left behind by a
 *   multi-select describes nothing rather than the wrong thing.
 * @property {string} partName
 */

/**
 * A param slot bound to a project variable (`TODO/ui-059`): what the Inspector shows as a
 * chip in place of the editor.
 *
 * @typedef {object} FieldBinding
 * @property {string} name The variable's name.
 * @property {string} [problem] Why it cannot resolve (`"wall" is not defined in this
 *   project`), when it cannot — the chip's error state. Core's own words.
 */

/**
 * @typedef {object} FieldComponent
 * @property {string} label Component name, e.g. `"X"` or `"A"`.
 * @property {number} value The **resolved** value when the slot is bound.
 * @property {FieldBinding} [bound] Set when this element is bound to a variable.
 */

/**
 * @typedef {object} ParamField
 * @property {string} key Param name as the record stores it, e.g. `"innerDiameter"`.
 * @property {string} label Human label, e.g. `"Inner diameter"`.
 * @property {'number' | 'vector' | 'text' | 'enum'} kind `enum` (`TODO/ui-052`) is a
 *   composite's catalogue choice — a Pi's model, a bolt's spec — with the values the
 *   registry says it may take; the Inspector renders it as a native `<select>`.
 * @property {string} unit `"mm"` for lengths, `""` for anything unitless.
 * @property {any} [value] Present on `number`, `text` and `enum` fields — an enum's
 *   value keeps its own type (a Pi's model is the number `4`, not `"4"`).
 * @property {FieldComponent[]} [components] Present on `vector` fields.
 * @property {ReadonlyArray<{ value: any, label: string }>} [options] Present on `enum`
 *   fields: every value the recipe accepts, given the other params.
 * @property {FieldBinding} [bound] Set when the whole value is bound to a project variable
 *   (`TODO/ui-059`); {@link ParamField.value} is then the **resolved** value, read-only.
 * @property {boolean} [integer] The schema's hints (`TODO/ui-057`), carried as they are:
 *   a whole number, a stepper with its `min`/`max`, one-tap `quickPicks`, a derived `note`,
 *   the `shaft` group, and an own `testId`.
 * @property {boolean} [stepper]
 * @property {number} [step]
 * @property {number} [min]
 * @property {number} [max]
 * @property {readonly number[]} [quickPicks]
 * @property {string} [note]
 * @property {string} [group]
 * @property {string} [heading] A section heading shown before the first field that carries it
 *   (`TODO/ui-165`: a hinge's Type, Size, Lugs, Hardware and Pose).
 * @property {string} [testId]
 */

/**
 * One part of a composite body (`TODO/ui-049`).
 *
 * @typedef {object} PartEntry
 * @property {string} name The part's name, exactly as `pieces` takes it.
 * @property {boolean} hidden In the group but not drawn by default.
 */

/**
 * @typedef {object} BodyDescription
 * @property {string} id The body's own id — the **group's** id even when this
 *   describes one part inside it, because that is still the only thing the
 *   document can be asked about. See {@link BodyDescription.subPart} for why
 *   nothing may write through it in that state.
 * @property {string} name
 * @property {string} op
 * @property {string} opLabel Registry `ui.label` where there is one, else the op.
 * @property {boolean} isRecipe True for a composite recipe — a ready-made
 *   catalogue part (`hardware.*`) rather than a primitive or an operation's
 *   result. `TODO/ui-030`: what the panel needs to explain *why* such a part's
 *   parameters are read-only, which is a different reason from a fillet having
 *   frozen them.
 * @property {ParamField[]} params The op's own schema — never position/rotation.
 * @property {Vec3Mm} positionMm Bounding-box centre of the **evaluated** solid.
 * @property {Vec3Mm} rotationDeg Degrees, per axis.
 * @property {Vec3Mm} sizeMm Overall **world-axis** bounding-box size — the
 *   solid's shadow on the grid. Equal to {@link BodyDescription.localSizeMm}
 *   until the body is rotated; after that it is the larger box the tilted part
 *   fits inside, which is what the gizmo sizes itself to clear.
 * @property {[Vec3Mm, Vec3Mm]} boundsMm `[min, max]`, world-axis-aligned.
 * @property {Vec3Mm} localSizeMm The part's **own** size, measured on its own
 *   axes — the numbers the dimension lines quote (`TODO/ui-023`).
 * @property {[Vec3Mm, Vec3Mm]} localBoundsMm `[min, max]` in the body's local
 *   frame, anchored at {@link BodyDescription.positionMm}: a local point maps
 *   back to world as `positionMm + R(rotationDeg)·(local − positionMm)`.
 * @property {PartEntry[]} parts Every part of the body's group, in the group's own
 *   order — the visible parts (the group's `names` list), then the hidden ones
 *   (`hiddenNamesOf()`: a bolt's `tap`/`tap-*`, a washer's `clearance`), each flagged
 *   (`TODO/ui-049`). The exact tree the Inspector's object list shows under a
 *   composite's ▸, so the **Parts** section and the list can never name different
 *   parts. Supersedes `ui-047`'s hidden-only `hiddenParts: string[]`. `[]` for a bare
 *   solid — the **Parts** section is absent, not disabled, whenever this is empty — and
 *   always `[]` on a description built by {@link describeSubPart}: a part has no parts
 *   of its own.
 * @property {import('./gear/readouts.js').GearReadouts} [readouts] A gear's derived numbers
 *   (`TODO/ui-057`): the whole gear's or pair's, or one gear of a pair when drilled into it.
 * @property {import('./gear/features.js').ShaftGroup} [shaft] A gear's Shaft & hub features.
 * @property {string[]} visibleParts The mirror image of
 *   the hidden entries of {@link BodyDescription.parts}: names of parts the group **does**
 *   draw by default, in the same group-order — literally the group's own
 *   `names` list (`TODO/ui-050`), not a re-derived one, so it can never drift
 *   from what `combine()`/`boundsOf()` actually union. Feeds the Inspector's
 *   Align-to-origin **Reference** dropdown, which offers one option per entry
 *   here plus "Whole object" — a hidden part is never offered, because
 *   `boundsOf()` already ignores it and nobody means "put the invisible
 *   clearance on the floor". `[]` for a bare solid (the select is hidden
 *   rather than showing a one-option dropdown) and always `[]` on a
 *   description built by {@link describeSubPart}, for the same reason
 *   {@link BodyDescription.parts} is.
 * @property {{ color: number, colorAlpha?: number }} [recipeColor] The recipe's
 *   own baked-in colour for whatever this description is *of* (`TODO/render-003`):
 *   the drilled-into part's colour from `describeSubPart`, or, from `describeBody`,
 *   the single visible part's colour when the body has exactly one — a group with
 *   more than one differently-coloured visible part (a bolt's gray head and
 *   silver thread) has no single "whole body" answer, so this is absent there.
 *   Absent whenever the recipe never coloured the part, or the body is not a
 *   composite recipe at all. This is what the Inspector's Color control shows as
 *   the swatch's un-overridden default, in place of the theme palette.
 * @property {import('./dependents.js').Breakage[]} [brokenDependents] `TODO/ui-052`: rows
 *   elsewhere left broken against this body's parts — the Pi's warning banner ("2 items
 *   refer to parts this Pi 5 doesn't have"). Present only when `describeSelection` was
 *   given the document.
 * @property {import('./dependents.js').BrokenReference[]} [brokenReferences] The other
 *   side: this body's own rows left broken against another body's parts — the cube's
 *   banner ("Snapped to Raspberry Pi 1 ▸ avjack, which no longer exists").
 * @property {import('./document.js').RowCondition | null} [condition] The condition on
 *   this body's creation record, if any — the Inspector's Condition row.
 * @property {BindControl} [bind] `TODO/ui-059`: what the per-field bind control may offer for
 *   this body — `core-050`'s `bindableParams` for its creation record, and core's own reason
 *   when the whole record is unbindable. Present only when `describeSelection` was given the
 *   document, and never on a drilled-into part.
 * @property {{ groupName: string, partName: string }} [subPart] Present only
 *   while the selection is drilled into one named part of a group
 *   (`TODO/ui-016`). Its presence is the signal that **everything here is
 *   display-only**: `document.bodies()` exposes group-level ids only, so there
 *   is no record a `transform.*` op could target that means "just this part".
 *   A gizmo attached in this state would either throw on drag or silently move
 *   the whole group — breaking CLAUDE.md's "gizmo and numeric fields drive the
 *   same underlying transform" contract — so the UI hides the gizmo and freezes
 *   the Transform fields whenever this is set.
 * @property {import('./repeat.js').RepeatInfo} [repeat] `TODO/ui-069`: set on a repeat body
 *   (`TODO/core-061`) and on any part drilled into one — what it repeats, on which targets,
 *   and which members are broken. Its Parameters are then the **source's**, shown read-only.
 * @property {string} [moveRefusal] `TODO/ui-069`: set on a whole repeat body. A repeat is
 *   never moved or turned on its own (`core-061` decision 6), so the gizmo stays off and the
 *   Transform fields are frozen, with this sentence where the gizmo would be.
 */

/**
 * @typedef {object} BindControl
 * @property {string} recordId The creation record the slots belong to — what `bindParam` takes.
 * @property {import('./variables.js').BindableSlot[]} slots Every slot that may be bound,
 *   by `path` (`model`, `size.0`).
 * @property {string | null} reason Core's reason the **whole** record cannot be bound, or
 *   `null` when it can.
 */

/**
 * @typedef {object} SelectionDescription
 * @property {'empty' | 'single' | 'multi' | 'inactive'} state `inactive` (`TODO/ui-052`):
 *   the one selected id is a body a condition is keeping out of the fold — selectable
 *   from the object list so its condition can be edited, but not drawn, so there is no
 *   geometry to describe and `body` stays `null` (no gizmo, no dimension lines).
 * @property {number} count
 * @property {BodyDescription | null} body Only ever set in the `single` state.
 * @property {import('./document.js').InactiveBody} [inactive] Only in the `inactive` state.
 */

/**
 * Params that are never rendered as editable dimensions of the part.
 *
 * `center` is the body's *position* — it belongs to the Transform section, and
 * showing it twice under two different names would let a user edit one and
 * wonder why the other disagreed. `segments` is a tessellation detail: changing
 * it alters how finely a curve is approximated, not how big the part is.
 */
const HIDDEN_PARAMS = Object.freeze(new Set(['center', 'segments']))

/**
 * Component labels for vector params, keyed by param name rather than by op — so
 * a new op reusing `size` gets axis labels for free, and one reusing `sides`
 * gets edge labels.
 *
 * `size` really is an X/Y/Z extent. `sides` is a triangle's three edge lengths,
 * which are *not* axes: labelling them X/Y/Z would be a lie on screen.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const VECTOR_COMPONENT_LABELS = Object.freeze({
  size: Object.freeze(['X', 'Y', 'Z']),
  sides: Object.freeze(['A', 'B', 'C']),
})

/** Fallback component labels for a vector param nothing knows the shape of. */
const NUMBERED_COMPONENT_LABELS = Object.freeze(['1', '2', '3', '4'])

/**
 * Param names whose plain camel-case split reads wrong.
 * @type {Readonly<Record<string, string>>}
 */
const PARAM_LABEL_OVERRIDES = Object.freeze({
  sides: 'Side lengths',
})

/** Params measured in millimetres. Anything else carries no unit. */
const MM_PARAMS = Object.freeze(
  new Set(['size', 'sides', 'diameter', 'innerDiameter', 'topDiameter', 'height', 'length', 'strokeWidth', 'roundRadius'])
)

/**
 * `innerDiameter` → `"Inner diameter"`. One capital word, the rest lower case —
 * sentence case, which is what every other label in this UI uses.
 *
 * @param {string} key
 * @returns {string}
 */
export function labelForParam(key) {
  if (PARAM_LABEL_OVERRIDES[key]) return PARAM_LABEL_OVERRIDES[key]
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Turn one param value into a field descriptor.
 *
 * @param {string} key
 * @param {unknown} value
 * @returns {ParamField | null} `null` for a value with no sensible field —
 *   an object, a nested array — rather than rendering `[object Object]`.
 */
function fieldFor(key, value) {
  const unit = MM_PARAMS.has(key) ? 'mm' : ''
  const label = labelForParam(key)

  if (Array.isArray(value)) {
    const labels = VECTOR_COMPONENT_LABELS[key] ?? NUMBERED_COMPONENT_LABELS
    const components = value.map((entry, index) => ({
      label: labels[index] ?? String(index + 1),
      value: typeof entry === 'number' ? entry : Number.NaN,
    }))
    if (components.some((component) => !Number.isFinite(component.value))) return null
    return { key, label, kind: 'vector', unit, components }
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { key, label, kind: 'number', unit, value }
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return { key, label, kind: 'text', unit: '', value: String(value) }
  }
  return null
}

/**
 * A record's params as the Inspector shows them (`TODO/ui-059`): every binding replaced by
 * the value its variable currently has, and each bound slot remembered so the field can
 * render a chip instead of an editor.
 *
 * A binding that cannot resolve (an undefined name) is left as a placeholder the field
 * builder can still draw — `0` inside a list, nothing for a whole value — and carries the
 * problem, so the chip's error state says why rather than the field silently vanishing.
 *
 * A slot bound to a **measuring formula** (`TODO/FIND-core-078`) shows the value **its row
 * used** — `used`, from `document.boundValuesOf` — never one re-derived here: the formula's
 * table value is its value at the end of the log, which a later step may have changed.
 *
 * @param {Record<string, any>} params The record's own params, bindings as written.
 * @param {ReadonlyMap<string, import('./variables.js').Variable> | undefined} variables
 * @param {Readonly<Record<string, number | boolean | string>>} [used] What each bound slot's
 *   row used, by path.
 * @returns {{ params: Record<string, any>, bound: Map<string, FieldBinding> }}
 */
function shownParamsOf(params, variables, used = undefined) {
  /** @type {Map<string, FieldBinding>} */
  const bound = new Map()
  if (variables === undefined) return { params, bound }
  const { params: resolved, errors } = resolveParams(params, variables)
  const problems = new Map(errors.map((error) => [error.path, error.reason]))
  /** @type {Record<string, any>} */
  const shown = { ...resolved }
  for (const [key, value] of Object.entries(params)) {
    if (isBinding(value)) {
      const name = String(value.$var)
      const rowValue = isFormula(variables.get(name)) && used !== undefined && Object.hasOwn(used, key) ? used[key] : undefined
      const problem = rowValue === undefined ? problems.get(key) : undefined
      bound.set(key, problem === undefined ? { name } : { name, problem })
      if (rowValue !== undefined) shown[key] = rowValue
      else if (problem !== undefined) delete shown[key]
    } else if (Array.isArray(value) && value.some((entry) => isBinding(entry))) {
      const next = Array.isArray(shown[key]) ? shown[key].slice() : value.slice()
      value.forEach((entry, index) => {
        if (!isBinding(entry)) return
        const name = String(entry.$var)
        const path = `${key}.${index}`
        const rowValue = isFormula(variables.get(name)) && used !== undefined && Object.hasOwn(used, path) ? used[path] : undefined
        const problem = rowValue === undefined ? problems.get(path) : undefined
        bound.set(path, problem === undefined ? { name } : { name, problem })
        if (rowValue !== undefined) next[index] = rowValue
        else if (problem !== undefined) next[index] = 0
      })
      shown[key] = next
    }
  }
  return { params: shown, bound }
}

/**
 * Put each remembered binding back onto its field.
 *
 * @param {ParamField[]} fields
 * @param {Map<string, FieldBinding>} bound
 * @returns {ParamField[]}
 */
function withBindings(fields, bound) {
  if (bound.size === 0) return fields
  const next = fields.map((field) => {
    const whole = bound.get(field.key)
    if (field.kind === 'vector' && field.components) {
      const components = field.components.map((component, index) => {
        const entry = bound.get(`${field.key}.${index}`)
        return entry === undefined ? component : { ...component, bound: entry }
      })
      return { ...field, components }
    }
    return whole === undefined ? field : { ...field, bound: whole }
  })
  // A whole value whose variable is missing has no value to draw: a read-only stand-in,
  // so the chip can still say what is wrong.
  for (const [path, entry] of bound) {
    if (path.includes('.') || next.some((field) => field.key === path)) continue
    next.push({ key: path, label: labelForParam(path), kind: 'text', unit: '', value: '', bound: entry })
  }
  return next
}

/** The schema hints a field carries to the panel unchanged (`TODO/ui-057`). */
const FIELD_HINTS = Object.freeze(['integer', 'stepper', 'step', 'quickPicks', 'note', 'group', 'heading', 'testId'])

/**
 * @param {import('./kernel/registry.js').ParamSchema} option
 * @returns {Record<string, any>}
 */
function hintsOf(option) {
  const source = /** @type {Record<string, any>} */ (option)
  const hints = Object.fromEntries(FIELD_HINTS.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]))
  // A stepper's buttons stop at the range's ends; a typed field is refused by name instead.
  return source.stepper ? { ...hints, min: source.min, max: source.max } : hints
}

/**
 * Turn a composite's fields into what its editable-param schema says they are
 * (`TODO/ui-052`): a catalogue choice becomes an `enum` with its options, and a schema
 * param the record does not carry (a Pi placed with no `clearance`) is shown at the
 * recipe's own default rather than hidden.
 *
 * @param {ParamField[]} fields
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {ParamField[]}
 */
function withSchema(fields, op, params) {
  const schema = paramOptions(op, params)
  const keys = Object.keys(schema)
  if (keys.length === 0) return fields
  // A Library default the record does not carry and the schema does not describe is not a
  // field: a wood-screw gauge with no pilot-hole data has no Fit (`TODO/core-060`), even
  // though the row's defaults name one.
  const carried = fields.filter((field) => schema[field.key] !== undefined || params[field.key] !== undefined)
  const next = carried.map((field) => {
    const option = schema[field.key]
    // A user part's exposed number is labelled by what the person called it, not by its key.
    if (option?.kind === 'number' && field.kind === 'number') return { ...field, label: option.label, unit: option.unit, ...hintsOf(option) }
    if (option?.kind !== 'enum') return field
    return { key: field.key, label: option.label, kind: /** @type {const} */ ('enum'), unit: '', value: params[field.key] ?? field.value, options: option.options, ...hintsOf(option) }
  })
  for (const key of keys) {
    if (next.some((field) => field.key === key)) continue
    const option = schema[key]
    if (option.kind === 'number' && option.default !== undefined) {
      next.push({ key, label: option.label, kind: 'number', unit: option.unit, value: option.default, ...hintsOf(option) })
    } else if (option.kind === 'enum' && (params[key] ?? option.default) !== undefined) {
      next.push({ key, label: option.label, kind: 'enum', unit: '', value: params[key] ?? option.default, options: option.options, ...hintsOf(option) })
    }
  }
  return next
}

/**
 * A composite's fields, in the schema's own order where its entry asks for that (a gear:
 * the order never depends on which value a user happened to edit first).
 *
 * @param {RegistryEntry} entry
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {ParamField[]}
 */
function compositeFields(entry, op, params) {
  if (!entry.ui?.orderedBySchema) return withSchema(fieldsFor(params, entry), op, params)
  // A gear shows what it is built with: the record's own values and the recipe's defaults
  // (the schema's), never the Library row's, which are only where a drag starts.
  const own = fieldsFor(params, { ...entry, ui: { ...entry.ui, defaults: {} } })
  const schemaKeys = paramOptions(op, params)
  const fields = withSchema(own, op, params).filter((field) => Object.hasOwn(schemaKeys, field.key))
  const order = Object.keys(paramOptions(op, params))
  const rank = (/** @type {ParamField} */ field) => (order.includes(field.key) ? order.indexOf(field.key) : order.length)
  return [...fields].sort((a, b) => rank(a) - rank(b))
}

/**
 * A gear's or thread's derived numbers, absent for anything else.
 *
 * @param {string} op
 * @param {Record<string, any>} params Bindings resolved.
 * @param {unknown} geometry What was built, for a thread's triangle count.
 * @returns {import('./gear/readouts.js').GearReadouts | null}
 */
function readoutsFor(op, params, geometry) {
  return (
    gearReadouts(op, params) ??
    (op.startsWith('thread.') ? threadReadouts(op, params, triangleCountOf(geometry)) : null) ??
    (op.startsWith('hinge.') ? hingeReadouts(op, params) : null)
  )
}

/**
 * A part's readouts (`TODO/ui-057`, `TODO/ui-080`) and a gear's shaft features, absent for
 * anything else.
 *
 * @param {string} op
 * @param {Record<string, any>} params Bindings resolved.
 * @param {unknown} geometry
 * @returns {Pick<BodyDescription, 'readouts' | 'shaft'>}
 */
function derivedExtras(op, params, geometry) {
  const readouts = readoutsFor(op, params, geometry)
  const shaft = shaftFeaturesOf(op, params)
  return { ...(readouts ? { readouts } : {}), ...(shaft ? { shaft } : {}) }
}

/**
 * A **native** op's fields with its schema laid on top (`TODO/core-080`: a Cube's Corner
 * radius and Rounded axis). Unlike a composite's, the schema *extends* the generic fields
 * rather than replacing them: Size stays the vector {@link fieldsFor} reads off the record.
 * The described fields follow the generic ones in the schema's own order, so which one a
 * user happened to edit first never reorders the panel.
 *
 * @param {ParamField[]} fields
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {ParamField[]}
 */
function withNativeSchema(fields, op, params) {
  const schema = paramOptions(op, params)
  const keys = Object.keys(schema)
  if (keys.length === 0) return fields
  const described = withSchema(fields, op, params)
  return [
    ...fields.filter((field) => schema[field.key] === undefined),
    ...keys.flatMap((key) => described.filter((field) => field.key === key)),
  ]
}

/**
 * The op's field list: the registry schema's own key order first — that is the
 * order a user of the op expects to read them in, and it is stable — then any
 * extra param the record actually carries.
 *
 * The second half matters: a cone with a `topDiameter` is a frustum, and the
 * registry's `defaults` do not mention `topDiameter` at all. A schema read from
 * `defaults` alone would silently hide a value that is genuinely shaping the
 * solid on screen.
 *
 * @param {Record<string, any>} params The record's own params.
 * @param {RegistryEntry | undefined} entry
 * @returns {ParamField[]}
 */
function fieldsFor(params, entry) {
  const schemaKeys = entry?.ui?.defaults ? Object.keys(entry.ui.defaults) : []
  /** @type {string[]} */
  const keys = []
  for (const key of schemaKeys) {
    if (!HIDDEN_PARAMS.has(key) && !keys.includes(key)) keys.push(key)
  }
  for (const key of Object.keys(params)) {
    if (!HIDDEN_PARAMS.has(key) && !keys.includes(key)) keys.push(key)
  }

  /** @type {ParamField[]} */
  const fields = []
  for (const key of keys) {
    const value = params[key] ?? entry?.ui?.absent?.[key] ?? entry?.ui?.defaults?.[key]
    const field = fieldFor(key, value)
    if (field) fields.push(field)
  }
  return fields
}

/**
 * Rotation currently applied to a body, in degrees.
 *
 * `ui-011` built this as a seam returning `[0, 0, 0]` — a real measurement at the
 * time, since nothing in the registry could rotate a solid. `ui-012` made it
 * real: a rotated solid's polygons carry no memory of the angle that produced
 * them, so the absolute rotation rides along on each transform record's params
 * and `document.js` surfaces the terminal record's copy as `Body.rotationDeg`.
 * See `src/core/transform.js` for why it is carried rather than re-derived.
 *
 * The `params.rotation` fallback stays for a body whose *creation* record carried
 * a rotation directly — a composite recipe's output, or a loaded document.
 *
 * @param {Body} body
 * @returns {Vec3Mm} Degrees per axis.
 */
export function rotationOf(body) {
  const carried = body.rotationDeg
  if (Array.isArray(carried) && carried.length === 3 && carried.every(Number.isFinite)) {
    return [carried[0], carried[1], carried[2]]
  }
  const rotation = body.params?.rotation
  if (Array.isArray(rotation) && rotation.length === 3 && rotation.every(Number.isFinite)) {
    return [rotation[0], rotation[1], rotation[2]]
  }
  return [0, 0, 0]
}

/**
 * Describe one body for the Inspector and the viewport's dimension lines.
 *
 * Position and size come off the **evaluated geometry**, not off the record's
 * `center` param, and the difference is visible: a cylinder dropped on the grid
 * has `center.z` equal to half its height, and a body moved by a later
 * `transform.translate` record has a `center` param that no longer says where it
 * is at all. The Transform section has to show where the solid actually is.
 *
 * @param {Body} body From `document.bodies()`.
 * @param {Readonly<Record<string, RegistryEntry>>} [ops] Catalogue; the real one
 *   by default. A test passes a fake (CLAUDE.md: "always mock at the boundary").
 * @param {ReadonlyMap<string, import('./variables.js').Variable>} [variables] The project's
 *   variables (`TODO/ui-059`): a bound param shows the variable's value, marked bound.
 * @param {Readonly<Record<string, number | boolean | string>>} [used] What each bound slot of
 *   the shown record used at its row (`document.boundValuesOf`, `TODO/FIND-core-078`).
 * @returns {BodyDescription}
 */
export function describeBody(body, ops = defaultRegistry, variables = undefined, used = undefined) {
  // `lookupEntry`, not `ops[body.op]`: a placed user part (`TODO/ui-055`) is a runtime entry
  // under `user.*`, reachable only through the real catalogue.
  const entry = lookupEntry(body.op, ops)
  const [min, max] = boundsOf(body.geometry)
  /** @type {Vec3Mm} */
  const positionMm = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  const rotationDeg = rotationOf(body)
  // The part's own size, on its own axes (`TODO/ui-023`). Anchored at
  // `positionMm` so the dimension lines can map a local corner straight back
  // into world space without needing a second pivot from anywhere else.
  const [localMin, localMax] = localBoundsOf(body.geometry, rotationDeg, positionMm)
  // Whole-body recipe colour (`TODO/render-003`): only defensible when there is
  // exactly one visible part, since that is the only case where "the whole
  // body's colour" and "that one part's colour" are the same claim.
  const geometry = body.geometry
  const recipeColor =
    isGroup(geometry) && geometry.names.length === 1
      ? recipeColorOf(geometry.colors, geometry.names[0])
      : undefined
  // The exact list `boundsOf()`/`combine()` union by default — see this
  // field's own doc comment on why it is that list itself, not a re-derived
  // one (`TODO/ui-050`).
  const visibleParts = isGroup(geometry) ? [...geometry.names] : []
  // `hasNamedParts`, not `isGroup`: the same condition the renderer, the object
  // list and `choosePart` use for "this body can be addressed part by part", so the
  // Parts section never offers a row that selecting would refuse.
  /** @type {PartEntry[]} */
  const parts = hasNamedParts(geometry)
    ? [
        ...visibleParts.map((name) => ({ name, hidden: false })),
        ...hiddenNamesOf(geometry).map((name) => ({ name, hidden: true })),
      ]
    : []

  // `TODO/ui-069`: a repeat body's own params say *which* targets, not what anything is. Show
  // the source's instead (what every member is), read-only — `paramEdit.js` refuses the edit, and
  // the panel points at the source, where edits happen (`core-061` decision 6).
  const repeat = body.op === REPEAT_OP ? body.repeat : undefined
  const shownOp = repeat?.sourceOp ?? body.op
  const shownEntry = repeat === undefined ? entry : lookupEntry(shownOp, ops)
  // A composite is shown in its op's current shape (`TODO/core-060`: a legacy
  // `{ spec: 'm10 hex' }` bolt reads as Type hex, Size m10). Reading never rewrites the
  // record; the first edit does (`paramEdit.js`).
  const rawParams = repeat?.sourceParams ?? body.params ?? {}
  const own = shownEntry?.kind === 'composite' ? normalizedParams(shownOp, rawParams) : rawParams
  const { params: shown, bound } = shownParamsOf(own, variables, repeat === undefined ? used : undefined)
  return {
    id: body.id,
    name: body.name,
    op: body.op,
    opLabel: repeat === undefined ? (entry?.ui?.label ?? body.op) : `Repeat of ${shownEntry?.ui?.label ?? shownOp}`,
    isRecipe: entry?.kind === 'composite',
    params: withBindings(
      shownEntry?.kind === 'composite'
        ? compositeFields(shownEntry, shownOp, shown)
        : withNativeSchema(fieldsFor(shown, shownEntry), shownOp, shown),
      bound,
    ),
    positionMm,
    rotationDeg,
    parts,
    visibleParts,
    sizeMm: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    boundsMm: [
      [min[0], min[1], min[2]],
      [max[0], max[1], max[2]],
    ],
    localSizeMm: [
      localMax[0] - localMin[0],
      localMax[1] - localMin[1],
      localMax[2] - localMin[2],
    ],
    localBoundsMm: [
      [localMin[0], localMin[1], localMin[2]],
      [localMax[0], localMax[1], localMax[2]],
    ],
    ...(recipeColor ? { recipeColor } : {}),
    ...derivedExtras(shownOp, shown, geometry),
    ...(repeat === undefined ? {} : { repeat, moveRefusal: moveRefusalText(repeat.sourceName, repeat.seedName) }),
  }
}

/**
 * Describe one named part inside a Group-valued body (`TODO/ui-016`).
 *
 * Measured off the part's own solid rather than the group's combined one, which
 * is the entire visible point: the dimension lines and the Size row have to
 * shrink to the part a user just clicked, not keep quoting the assembly.
 *
 * @param {Body} body A body whose `geometry` is a Group.
 * @param {string} partName
 * @param {readonly OpRecord[]} records
 * @param {Readonly<Record<string, RegistryEntry>>} ops
 * @param {ReadonlyMap<string, import('./variables.js').Variable>} [variables] So a bound
 *   param of the part's own record shows its value, not the raw binding (`TODO/ui-059`).
 * @returns {BodyDescription}
 * @throws {Error} When the group has no such part — the same contract
 *   `group.js`'s own `pick()` has, and for the same reason: a silent empty
 *   description would read on screen as a body that lost its geometry.
 */
export function describeSubPart(body, partName, records, ops = defaultRegistry, variables = undefined) {
  const group = body.geometry
  if (!isGroup(group)) {
    throw new UserFacingError('inspector/describesubpart-body-is-not-a-group-it-has-no-pa', `describeSubPart: body "${body.id}" is not a group, it has no part "${partName}"`)
  }
  const part = group.parts[partName]
  if (!part) {
    throw new Error(
      `describeSubPart: no part named "${partName}" in body "${body.id}" ` +
        `(parts: ${Object.keys(group.parts).join(',') || 'none'})`
    )
  }

  const record = partRecordsOf(body.id, records).get(partName)
  const entry = record ? ops[record.op] : undefined
  // `TODO/ui-104`: the same field list a whole body of this op gets — a Cube part shows
  // Corner radius and Rounded axis, at their defaults when the record omits them — because
  // a native part's fields are now editable (`paramEdit.js`'s `partParamEditRecord`). A
  // bound value stays a chip, so an edit can never silently overwrite its binding.
  const { params: shown, bound } = shownParamsOf(record?.params ?? {}, variables)
  const params =
    record === undefined
      ? []
      : withBindings(
          entry?.kind !== 'composite'
            ? withNativeSchema(fieldsFor(shown, entry), record.op, shown)
            : // A gear keeps its own labels and units inside a group (`TODO/ui-057`).
              entry.ui?.orderedBySchema
              ? compositeFields(entry, record.op, shown)
              : fieldsFor(shown, entry),
          bound,
        )
  const [min, max] = boundsOf(part)
  /** @type {Vec3Mm} */
  const positionMm = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  // The whole group's carried rotation: every part was turned with it, so the
  // part's own local frame is the group's frame (`core-004`'s composed triple).
  const rotationDeg = rotationOf(body)
  const [localMin, localMax] = localBoundsOf(part, rotationDeg, positionMm)
  const recipeColor = recipeColorOf(group.colors, partName)

  return {
    id: body.id,
    name: partName,
    // Case 2 leaves both blank rather than borrowing the group's own op, which
    // would claim on screen that this part *is* a `kit.board`.
    op: record?.op ?? '',
    opLabel: entry?.ui?.label ?? (record ? record.op : 'Part'),
    // Never flagged a recipe: whether a part's fields may be edited is
    // `partParamEditability`'s answer (`TODO/ui-104`), which refuses a composite part
    // with its own reason rather than `ui-030`'s whole-body one.
    isRecipe: false,
    params,
    positionMm,
    rotationDeg,
    parts: [],
    visibleParts: [],
    sizeMm: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    boundsMm: [
      [min[0], min[1], min[2]],
      [max[0], max[1], max[2]],
    ],
    localSizeMm: [
      localMax[0] - localMin[0],
      localMax[1] - localMin[1],
      localMax[2] - localMin[2],
    ],
    localBoundsMm: [
      [localMin[0], localMin[1], localMin[2]],
      [localMax[0], localMax[1], localMax[2]],
    ],
    subPart: { groupName: body.name, partName },
    ...(record === undefined ? pairPartReadouts(body, partName, part, variables) : readoutsOf(record.op, shown, part)),
    ...(recipeColor ? { recipeColor } : {}),
    // `TODO/ui-069`: a member of a repeat — Delete here removes that one repeat.
    ...(body.repeat === undefined ? {} : { repeat: body.repeat }),
  }
}

/**
 * @param {string} op
 * @param {Record<string, any>} params Bindings resolved.
 * @param {unknown} geometry
 * @returns {Pick<BodyDescription, 'readouts'>}
 */
function readoutsOf(op, params, geometry) {
  const readouts = readoutsFor(op, params, geometry)
  return readouts ? { readouts } : {}
}

/** The parts of each multi-part gear or thread op that have readouts of their own. */
const READABLE_PARTS = Object.freeze({
  'gear.pair': /^(drive|pinion)$/,
  'gear.bevelPair': /^(drive|pinion)$/,
  'gear.wormPair': /^(worm|wheel)$/,
  'gear.planetary': /^(sun|planet-\d+|ring|carrier|pins)$/,
  'thread.pair': /^(rod|hole)$/,
})

/**
 * One part of a placed pair or planetary set, read out when it is selected (`TODO/ui-057`,
 * `TODO/core-049`).
 *
 * @param {Body} body
 * @param {string} partName
 * @param {unknown} part The part's own solid.
 * @param {ReadonlyMap<string, import('./variables.js').Variable> | undefined} variables
 * @returns {Pick<BodyDescription, 'readouts'>}
 */
function pairPartReadouts(body, partName, part, variables) {
  if (!Object.hasOwn(READABLE_PARTS, body.op)) return {}
  if (!READABLE_PARTS[/** @type {keyof typeof READABLE_PARTS} */ (body.op)].test(partName)) return {}
  const { params } = shownParamsOf(body.params ?? {}, variables)
  const readouts = gearReadouts(body.op, params, partName) ?? readoutsFor(body.op, params, part)
  return readouts ? { readouts } : {}
}

/**
 * Describe a whole selection — the state machine
 * `docs/decisions/interaction-model-qa.md` control 3 Q15 specifies.
 *
 * - **0 selected** → the Inspector's empty state.
 * - **exactly 1** → the full contract: params, transform, gizmo, dimension lines.
 * - **2+** → no per-item fields. There is no single object to describe, and
 *   CLAUDE.md gates single-object tools on selection *count*, not presence. The
 *   `body` is `null` rather than left at the previous single selection, which is
 *   what stops a stale set of fields describing something the user is no longer
 *   looking at.
 *
 * A selected id the document no longer holds resolves to the empty state rather
 * than throwing: a panel that crashes on a stale id takes the whole app with it.
 *
 * A `subPart` narrows the `single` state to one named part of a Group-valued
 * body (`TODO/ui-016`) — but only one whose `bodyId` really is the single
 * selected body. A depth left pointing somewhere else (a Shift-click grew the
 * selection and shrank it back, a stale id) falls straight back to the
 * whole-body description rather than throwing or describing a part of something
 * the user is no longer looking at.
 *
 * @param {readonly Body[]} bodies Every body currently in the document.
 * @param {readonly string[]} selectedIds
 * @param {object} [options]
 * @param {SubPartRef | null} [options.subPart] Active pick depth, if any.
 * @param {readonly OpRecord[]} [options.records] The document's records, needed
 *   only to recover a sub-part's own op/params (case 1). Without them a
 *   sub-part is still described, by name and measurement alone.
 * @param {Readonly<Record<string, RegistryEntry>>} [options.ops] Catalogue; the
 *   real one by default. A test passes a fake (CLAUDE.md: "mock at the boundary").
 * @param {import('./document.js').WarpDocument} [options.document] The live document,
 *   for what only the log knows (`TODO/ui-052`): broken dependents, conditions, and
 *   whether a selected id is a body a condition has switched off. Without it those are
 *   simply not reported.
 * @returns {SelectionDescription}
 */
export function describeSelection(bodies, selectedIds, options = {}) {
  const ops = options.ops ?? defaultRegistry
  const document = options.document
  const variables = document === undefined ? undefined : new Map(variablesOf(document).map((variable) => [variable.name, variable]))
  if (selectedIds.length >= 2) {
    return { state: 'multi', count: selectedIds.length, body: null }
  }
  if (selectedIds.length === 1) {
    const body = bodies.find((candidate) => candidate.id === selectedIds[0])
    if (body) {
      const subPart = options.subPart
      if (subPart && subPart.bodyId === body.id) {
        return {
          state: 'single',
          count: 1,
          body: describeSubPart(body, subPart.partName, options.records ?? [], ops, variables),
        }
      }
      if (document === undefined) return { state: 'single', count: 1, body: describeBody(body, ops, variables) }
      const creation = currentParamsRecordOf(document.lineageOf(body.id))
      const used = creation?.id === undefined ? undefined : document.boundValuesOf(creation.id)
      const description = describeBody(body, ops, variables, used)
      return {
        state: 'single',
        count: 1,
        body: {
          ...description,
          brokenDependents: brokenDependentsOf(document, body.id),
          brokenReferences: brokenReferencesOf(document, body.id),
          condition: document.conditionOf(body.id),
          // A repeat's params are its source's, bound (or not) on the source (`TODO/ui-069`).
          ...(creation === undefined || creation.op === REPEAT_OP
            ? {}
            : {
                bind: {
                  recordId: /** @type {string} */ (creation.id),
                  slots: bindableParams(creation.op, creation.params ?? {}, undefined, variables),
                  reason: bindabilityError(creation),
                },
              }),
        },
      }
    }
    const inactive = document?.inactiveBodies().find((candidate) => candidate.id === selectedIds[0])
    if (inactive) return { state: 'inactive', count: 1, body: null, inactive }
  }
  return { state: 'empty', count: 0, body: null }
}
