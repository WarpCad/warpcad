// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Project variables (`TODO/core-050`): a named value any param of any record can be bound
 * to instead of holding a literal — the jscad1 `const piVersion = 4` at the top of a case
 * design, which every part that cares reads.
 *
 * ## The record, and the binding
 *
 * A variable is a **log record**, `{ id, op: 'var.define', params: { name, kind, value,
 * label?, unit?, min?, max?, options? } }`. It builds nothing: `document.js` routes it past
 * the kernel exactly as it does a reference photo (`asset.image`) — validated, indexed,
 * never folded. Being in the log is what gives it undo/redo, a transaction origin, the
 * NDJSON round trip and the AI's view of the document for free
 * (`docs/decisions/project-variables.md`).
 *
 * A **binding** is plain JSON in a param's own slot, `{ "$var": "piModel" }`, standing for
 * the whole value or for one element of an array param (`"size": [{ "$var": "wall" }, 20,
 * 10]`). Never a function, a code string or an expression. An object carrying `$var` and any
 * other key is refused, so nothing that merely *contains* a `$var` key is ever read as one.
 *
 * ## One resolution point
 *
 * {@link resolveRecord} runs in exactly one place: `document.js`'s fold, where a record's
 * params are handed to the kernel (and `condition.js`, where a ref's param is read). Every
 * op, composite and user part therefore gets variables without knowing they exist, and
 * resolution happens **before** composite expansion. The record kept in the log is never
 * the resolved one — the binding is what the user wrote.
 *
 * ## Read from the log, not from the fold position
 *
 * {@link readVariables} reads every active, unsuppressed definition in the log, wherever it
 * sits — the same decision `condition.js` makes, for the same reason: a person who places
 * the enclosure first and defines `piModel` second must still be able to bind to it. A
 * variable never depends on a record, so reading one can never make a cycle.
 *
 * ## Formula variables (`TODO/FIND-core-078`)
 *
 * A `var.derive` record holds a **formula** (`src/core/formula.js`) instead of a value: a
 * number worked out from other variables and from the measured bounds of bodies and parts.
 * Nothing computed is stored — no value, no tree — and the text is re-parsed on every read.
 * It is bound exactly like any variable, `{ "$var": "overhang" }`; a formula never sits in a
 * param slot. It shares the variable namespace (first definition of a name wins) and the
 * `maxVariables` cap.
 *
 * Two tiers. A **plain** formula reads no part, directly or through another formula: it is
 * worked out once here in {@link readVariables}, in dependency order, independent of where it
 * sits in the log, exactly like a `var.define`. Formula-to-formula loops are found here and
 * named (`a → b → a`). A **measuring** formula reads a part: it has no value of its own and
 * is worked out **at each row that binds it**, against the bodies as they stand just above
 * that row ({@link resolveRecord} with a `read`, `document.js`'s fold step 4). So the old
 * rule, "a variable never depends on a record", now holds for the plain tier only; the row
 * order is what keeps the measuring tier free of cycles — a row can only read rows above it.
 *
 * A formula that cannot be used stays in the table with its `error`, so a binding says
 * "bound to overhang, whose formula can't be used: …", never "not defined". Its result goes
 * through the same slot checks as a literal (Security item 8).
 *
 * ## A binding that cannot be resolved is reported, never guessed
 *
 * A missing variable, a wrong kind, a value outside the param's own limits, an enum value
 * the param no longer offers: each is an error naming the variable, the record and the
 * param, which the fold shows as a broken row. Substituting the literal, or `0`, would
 * change geometry with no explanation.
 *
 * Framework-free, per CLAUDE.md's Project Structure: no Vue, no DOM, no three.js.
 *
 * @module core/variables
 */

import {
  FORMULA_LIMITS,
  FormulaError,
  checkFormula,
  evaluateFormula,
  formulaReferences,
  formulaToDisplay,
  formulaToStored,
  parseFormula,
  printFormula,
  rewriteFormula,
} from './formula.js'
import { BODY_PIVOT, lookupEntry, paramOptions } from './kernel/registry.js'
import { isReservedStepParam, stepParamEditability } from './paramEdit.js'

/** @typedef {import('./kernel/registry.js').OpRecord} OpRecord */
/** @typedef {import('./kernel/registry.js').ParamSchema} ParamSchema */
/** @typedef {import('./kernel/registry.js').ParamTables} ParamTables */
/** @typedef {import('./document.js').DocumentEntry} DocumentEntry */
/** @typedef {import('./document.js').WarpDocument} WarpDocument */
/** @typedef {import('./document.js').TransactionOptions} TransactionOptions */
/** @typedef {import('./document.js').RecordRevision} RecordRevision */

/** The op of a variable definition record. */
export const VARIABLE_OP = 'var.define'

/** The op of a formula variable (`TODO/FIND-core-078`). */
export const FORMULA_OP = 'var.derive'

/** Every op in the variable family starts with this; a newer one is skipped on load. */
export const VARIABLE_OP_PREFIX = 'var.'

/**
 * Is this one of the variable ops this build knows — a value or a formula?
 *
 * @param {unknown} op
 * @returns {boolean}
 */
export function isVariableOp(op) {
  return op === VARIABLE_OP || op === FORMULA_OP
}

/** The one key a binding object carries. */
export const BINDING_KEY = '$var'

/** The kinds a variable may be (v1). No `string`: no op has a free-text geometry param. */
export const VARIABLE_KINDS = Object.freeze(/** @type {const} */ (['number', 'boolean', 'enum']))

/** The units a `number` variable may carry. */
export const VARIABLE_UNITS = Object.freeze(/** @type {const} */ (['mm', 'deg', '']))

/**
 * Caps enforced on load and in the fold, so a hostile file costs a warning, never a hang.
 */
export const VARIABLE_LIMITS = Object.freeze({
  maxNameLength: 40,
  maxLabelLength: 80,
  /** Labels are checked at 80 on load so old projects open; new writes are held to this (`TODO/ui-157`). */
  maxNewLabelLength: 40,
  maxDescriptionLength: 500,
  maxOptions: 100,
  maxOptionLabelLength: 80,
  maxVariables: 500,
  maxBindingsPerDocument: 10000,
})

const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

/** How deep a params walk looks for a binding before it gives up — JSON is never this deep. */
const MAX_WALK_DEPTH = 32

/**
 * @typedef {object} VariableOption
 * @property {string | number} value
 * @property {string} label
 */

/**
 * A variable as the fold reads it — the definition record's params, plus its record id.
 *
 * A formula variable (`formula` present) is always `kind: 'number'`. Its `value` is absent when
 * it cannot be used (`error` says why) and, before a fold, when it is `measuring` — its value
 * then depends on the row that reads it, and {@link variablesOf} fills in the value at the end
 * of the active log.
 *
 * @typedef {object} Variable
 * @property {string} id The `var.define` or `var.derive` record's id.
 * @property {string} name
 * @property {'number' | 'boolean' | 'enum'} kind
 * @property {number | boolean | string} [value]
 * @property {string} [label]
 * @property {string} [description] Why this value: plain text, shown under the name.
 * @property {'mm' | 'deg' | ''} [unit]
 * @property {number} [min]
 * @property {number} [max]
 * @property {readonly VariableOption[]} [options]
 * @property {string} [formula] The stored formula text (bodies as `#id`).
 * @property {boolean} [measuring] It reads a part, directly or through another formula.
 * @property {string} [error] Why the formula cannot be used.
 * @property {readonly FormulaVaries[]} [varies] Where a row read a value that later changed
 *   (from {@link variablesOf} only).
 */

/**
 * A row that read a measuring formula before a later step changed what it measures.
 *
 * @typedef {object} FormulaVaries
 * @property {string} recordId The row that binds the formula.
 * @property {string} path The bound slot.
 * @property {number} valueMm What that row used.
 * @property {number} nowMm The formula's value at the end of the active log.
 * @property {number} atStep The binding row's 1-based step.
 * @property {number} [changedAtStep] The 1-based step that changed it, when one can be named.
 * @property {string} note `Reads Base before step 12 (Move Base) changed it (uses 34 mm, now 41 mm)`.
 */

/**
 * A formula's outcome at one row: its value, or why it has none.
 *
 * @typedef {{ value: number } | { error: string }} FormulaOutcome
 */

/**
 * What a document's last fold worked out for each formula (`TODO/FIND-core-078`).
 *
 * @typedef {object} FormulaResult
 * @property {number} [value] At the end of the active log.
 * @property {string} [error]
 * @property {FormulaVaries[]} varies
 */

/**
 * @typedef {object} BindingError
 * @property {string} path `size.0`, `height`.
 * @property {string} name The variable it names, `''` when it names none.
 * @property {string} reason
 */

/**
 * One slot the bind control may offer.
 *
 * @typedef {object} BindableSlot
 * @property {string} path `key` for the whole value, `key.index` for an array element.
 * @property {string} key
 * @property {number} [index]
 * @property {'number' | 'boolean' | 'enum'} kind
 * @property {string} [label]
 * @property {'mm' | 'deg' | ''} [unit]
 * @property {number} [exclusiveMin]
 * @property {number} [min]
 * @property {number} [max]
 * @property {readonly VariableOption[]} [options]
 * @property {string[]} [dependsOn] An enum whose options follow other params (a bolt's
 *   `fit` follows `spec`): validated after those are resolved.
 */

/**
 * One record that reads a variable.
 *
 * @typedef {object} VariableConsumer
 * @property {string} recordId
 * @property {string} name The record's display name — its own, else its id.
 * @property {'binding' | 'condition' | 'formula'} kind `formula`: a `var.derive` whose formula
 *   names the variable (`name` is then the formula's own name).
 * @property {string} [path] For a binding, the slot it fills.
 */

/** A refused variable command, safe to show as-is. */
export class VariableError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message)
    this.name = 'VariableError'
  }
}

/** Deleting a variable something still reads — carries the list the UI offers to rewrite. */
export class VariableInUseError extends VariableError {
  /**
   * @param {string} name
   * @param {VariableConsumer[]} consumers
   * @param {string} [extra]
   */
  constructor(name, consumers, extra = '') {
    const names = [...new Set(consumers.map((consumer) => consumer.name))].join(', ')
    super(`"${name}" is used by ${names}${extra} — delete and keep current values, or unbind them first`)
    this.name = 'VariableInUseError'
    /** @type {VariableConsumer[]} */
    this.consumers = consumers
  }
}

// --- small helpers -------------------------------------------------------------

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Does this value **claim** to be a binding — an object with a `$var` key? Whether the
 * claim is well formed is {@link bindingShapeError}'s question.
 *
 * @param {unknown} value
 * @returns {value is { $var: unknown }}
 */
export function isBinding(value) {
  return isPlainObject(value) && Object.hasOwn(value, BINDING_KEY)
}

/**
 * Is this binding well formed? Exactly one key, naming a variable.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function bindingShapeError(value) {
  if (!isBinding(value)) return 'not a binding'
  const keys = Object.keys(value)
  if (keys.length !== 1) {
    return `a binding is only { "$var": name } — this one also carries ${keys.filter((key) => key !== BINDING_KEY).map((key) => JSON.stringify(key)).join(', ')}`
  }
  if (typeof value.$var !== 'string' || value.$var.length === 0) {
    return `a binding must name a variable, got ${JSON.stringify(value.$var)}`
  }
  return null
}

/**
 * Why `name` cannot name a variable, or `null`.
 *
 * Identifier-shaped and at most {@link VARIABLE_LIMITS}.maxNameLength characters, and never
 * a name `Object.prototype` already answers to (`__proto__`, `constructor`, …) — the table
 * is a `Map` anyway, but a name like that is a sign of a hostile file, not a design.
 *
 * @param {unknown} name
 * @returns {string | null}
 */
export function variableNameError(name) {
  if (typeof name !== 'string' || name.length === 0) return 'a variable needs a name'
  if (name.length > VARIABLE_LIMITS.maxNameLength) {
    return `a variable name is at most ${VARIABLE_LIMITS.maxNameLength} characters long (this one is ${name.length})`
  }
  if (!NAME_PATTERN.test(name)) {
    return `variable name ${JSON.stringify(name)} must start with a letter or _ and use only letters, digits and _`
  }
  if (name in Object.prototype || name === 'prototype') return `variable name ${JSON.stringify(name)} is reserved`
  return null
}

/**
 * Why a variable definition (a `var.define` record's params) is not usable, or `null`.
 *
 * @param {unknown} definition
 * @returns {string | null}
 */
export function variableDefinitionError(definition) {
  if (!isPlainObject(definition)) return 'a variable definition must be an object'
  const nameError = variableNameError(definition.name)
  if (nameError !== null) return nameError
  const { kind, value } = definition
  if (!VARIABLE_KINDS.includes(/** @type {any} */ (kind))) {
    return `variable "${definition.name}" has kind ${JSON.stringify(kind)} — expected one of ${VARIABLE_KINDS.join(', ')}`
  }
  if (definition.label !== undefined) {
    if (typeof definition.label !== 'string') return `variable "${definition.name}": its label must be text`
    if (definition.label.length > VARIABLE_LIMITS.maxLabelLength) {
      return `variable "${definition.name}": its label is longer than ${VARIABLE_LIMITS.maxLabelLength} characters`
    }
  }
  const descriptionProblem = descriptionError(definition.description, `variable "${definition.name}"`)
  if (descriptionProblem !== null) return descriptionProblem
  const allowed = new Set(['name', 'kind', 'value', 'label', 'description'])
  if (kind === 'number') {
    for (const key of ['unit', 'min', 'max']) allowed.add(key)
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return `variable "${definition.name}" is a number, but its value is ${JSON.stringify(value)}`
    }
    if (definition.unit !== undefined && !VARIABLE_UNITS.includes(definition.unit)) {
      return `variable "${definition.name}": unit ${JSON.stringify(definition.unit)} is not one of mm, deg or none`
    }
    for (const key of /** @type {const} */ (['min', 'max'])) {
      const limit = definition[key]
      if (limit !== undefined && (typeof limit !== 'number' || !Number.isFinite(limit))) {
        return `variable "${definition.name}": ${key} must be a finite number`
      }
    }
    const { min, max } = definition
    if (min !== undefined && max !== undefined && min > max) {
      return `variable "${definition.name}": min ${min} is above max ${max}`
    }
    if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
      return `variable "${definition.name}" must be between ${min ?? '-∞'} and ${max ?? '∞'}, got ${value}`
    }
  } else if (kind === 'boolean') {
    if (typeof value !== 'boolean') {
      return `variable "${definition.name}" is a yes/no, but its value is ${JSON.stringify(value)}`
    }
  } else {
    allowed.add('options')
    const { options } = definition
    if (!Array.isArray(options) || options.length === 0) {
      return `variable "${definition.name}" is a choice, and needs at least one option`
    }
    if (options.length > VARIABLE_LIMITS.maxOptions) {
      return `variable "${definition.name}" has ${options.length} options — at most ${VARIABLE_LIMITS.maxOptions}`
    }
    /** @type {any[]} */
    const seen = []
    for (const option of options) {
      if (!isPlainObject(option) || Object.keys(option).some((key) => key !== 'value' && key !== 'label')) {
        return `variable "${definition.name}": each option is { value, label }`
      }
      const optionValue = option.value
      if (!(typeof optionValue === 'string' || (typeof optionValue === 'number' && Number.isFinite(optionValue)))) {
        return `variable "${definition.name}": option value ${JSON.stringify(optionValue)} must be text or a number`
      }
      if (typeof option.label !== 'string' || option.label.length > VARIABLE_LIMITS.maxOptionLabelLength) {
        return `variable "${definition.name}": option ${JSON.stringify(optionValue)} needs a label of at most ${VARIABLE_LIMITS.maxOptionLabelLength} characters`
      }
      if (seen.some((other) => Object.is(other, optionValue))) {
        return `variable "${definition.name}": option ${JSON.stringify(optionValue)} appears twice`
      }
      seen.push(optionValue)
    }
    if (!seen.some((option) => Object.is(option, value))) {
      return `variable "${definition.name}" is ${JSON.stringify(value)}, which is not one of its options`
    }
  }
  const stranger = Object.keys(definition).find((key) => !allowed.has(key))
  if (stranger !== undefined) return `variable "${definition.name}" has an unknown field ${JSON.stringify(stranger)}`
  return null
}

/**
 * Why a formula definition (a `var.derive` record's params) is malformed, or `null`
 * (`TODO/FIND-core-078`). Only its **shape**: a name, formula text of at most
 * `FORMULA_LIMITS.maxLength` characters, and a `number` variable's optional label, unit and
 * range. Whether the text parses, type-checks and evaluates is {@link readVariables}'s — a
 * formula with a problem in its text is kept, with that problem, so it can be fixed.
 *
 * @param {unknown} definition
 * @returns {string | null}
 */
export function formulaDefinitionError(definition) {
  if (!isPlainObject(definition)) return 'a formula definition must be an object'
  const nameError = variableNameError(definition.name)
  if (nameError !== null) return nameError
  const { name, formula } = definition
  if (typeof formula !== 'string') return `formula "${name}" must be text, got ${typeof formula}`
  if (formula.length > FORMULA_LIMITS.maxLength) {
    return `formula "${name}" is ${formula.length} characters long — at most ${FORMULA_LIMITS.maxLength}`
  }
  if (definition.label !== undefined) {
    if (typeof definition.label !== 'string') return `formula "${name}": its label must be text`
    if (definition.label.length > VARIABLE_LIMITS.maxLabelLength) {
      return `formula "${name}": its label is longer than ${VARIABLE_LIMITS.maxLabelLength} characters`
    }
  }
  if (definition.unit !== undefined && !VARIABLE_UNITS.includes(definition.unit)) {
    return `formula "${name}": unit ${JSON.stringify(definition.unit)} is not one of mm, deg or none`
  }
  for (const key of /** @type {const} */ (['min', 'max'])) {
    const limit = definition[key]
    if (limit !== undefined && (typeof limit !== 'number' || !Number.isFinite(limit))) {
      return `formula "${name}": ${key} must be a finite number`
    }
  }
  if (definition.min !== undefined && definition.max !== undefined && definition.min > definition.max) {
    return `formula "${name}": min ${definition.min} is above max ${definition.max}`
  }
  const descriptionProblem = descriptionError(definition.description, `formula "${name}"`)
  if (descriptionProblem !== null) return descriptionProblem
  const allowed = new Set(['name', 'formula', 'label', 'description', 'unit', 'min', 'max'])
  const stranger = Object.keys(definition).find((key) => !allowed.has(key))
  if (stranger !== undefined) return `formula "${name}" has an unknown field ${JSON.stringify(stranger.slice(0, 40))}`
  return null
}

/**
 * Why a `description` cannot be kept, or `null`. Optional plain text, at most
 * {@link VARIABLE_LIMITS}.maxDescriptionLength characters; it never resolves or binds (`TODO/ui-157`).
 *
 * @param {unknown} description
 * @param {string} subject How the message names the variable, e.g. `variable "wall"`.
 * @returns {string | null}
 */
function descriptionError(description, subject) {
  if (description === undefined) return null
  if (typeof description !== 'string') return `${subject}: its description must be text`
  if (description.length > VARIABLE_LIMITS.maxDescriptionLength) {
    return `${subject}: its description is longer than ${VARIABLE_LIMITS.maxDescriptionLength} characters`
  }
  return null
}

/**
 * Why a whole `var.define` or `var.derive` record is malformed, or `null` — its params, plus
 * the record fields a definition may never carry (it builds nothing, continues no lineage,
 * reads nothing, and is never conditional).
 *
 * @param {OpRecord} record
 * @returns {string | null}
 */
export function variableRecordError(record) {
  if (typeof record.id !== 'string' || record.id.length === 0) return 'a variable definition needs an id'
  for (const field of ['supersedes', 'consumes', 'target', 'operands', 'when', 'name']) {
    if (/** @type {any} */ (record)[field] !== undefined) {
      return `a variable definition may not carry \`${field}\` — it builds nothing and reads nothing`
    }
  }
  return record.op === FORMULA_OP ? formulaDefinitionError(record.params) : variableDefinitionError(record.params)
}

/**
 * Where a binding sits: the top-level param `key`, and the array `index` for an element.
 * Carried structurally — never re-parsed out of `path` — so a hostile param key with a `.`
 * in it cannot be mistaken for an element address.
 *
 * @typedef {object} Slot
 * @property {string} key
 * @property {number} [index]
 */

/**
 * Walk a params value for binding claims, calling `visit` with each one's path (for
 * messages), whether it sits somewhere a binding may stand (a whole value or one array
 * element), and its {@link Slot}.
 *
 * @param {Record<string, any>} params
 * @param {(path: string, binding: { $var: unknown }, placement: 'whole' | 'element' | 'nested', slot: Slot) => void} visit
 * @returns {void}
 */
function walkBindings(params, visit) {
  /**
   * @param {unknown} value
   * @param {string} path
   * @param {number} depth
   * @param {'whole' | 'element' | 'nested'} placement
   * @param {Slot} slot
   */
  const walk = (value, path, depth, placement, slot) => {
    if (depth > MAX_WALK_DEPTH || value === null || typeof value !== 'object') return
    if (isBinding(value)) {
      visit(path, value, placement, slot)
      return
    }
    if (Array.isArray(value)) {
      value.forEach((entry, index) =>
        walk(entry, `${path}.${index}`, depth + 1, placement === 'whole' ? 'element' : 'nested', placement === 'whole' ? { key: slot.key, index } : slot),
      )
      return
    }
    for (const [key, entry] of Object.entries(value)) walk(entry, `${path}.${key}`, depth + 1, 'nested', slot)
  }
  if (!isPlainObject(params)) return
  for (const [key, value] of Object.entries(params)) walk(value, key, 0, 'whole', { key })
}

/**
 * Params with one slot replaced — a copy, never the original. Written with
 * `defineProperty`, so a param key like `__proto__` from a hostile file is an own field like
 * any other, never the prototype.
 *
 * @param {Record<string, any>} params
 * @param {Slot} slot
 * @param {unknown} value
 * @returns {Record<string, any>}
 */
function withSlotValue(params, slot, value) {
  const next = { ...params }
  /** @type {unknown} */
  let field = value
  if (slot.index !== undefined) {
    const list = Array.isArray(params[slot.key]) ? params[slot.key].slice() : []
    list[slot.index] = value
    field = list
  }
  Object.defineProperty(next, slot.key, { value: field, enumerable: true, writable: true, configurable: true })
  return next
}

/** @type {WeakMap<object, number>} Record → how many binding claims its params carry. */
const bindingCountMemo = new WeakMap()

/**
 * How many binding claims a record's params carry — `0` for nearly every record. Memoised
 * per record object: records are immutable once in the log, and the fold asks every time.
 *
 * @param {OpRecord} record
 * @returns {number}
 */
export function bindingCountOf(record) {
  if (record === null || typeof record !== 'object') return 0
  const memo = bindingCountMemo.get(record)
  if (memo !== undefined) return memo
  let count = 0
  walkBindings(record.params ?? {}, () => {
    count += 1
  })
  bindingCountMemo.set(record, count)
  return count
}

/**
 * Does a record carry any binding claim?
 *
 * @param {OpRecord} record
 * @returns {boolean}
 */
export function hasBindings(record) {
  return bindingCountOf(record) > 0
}

/**
 * Does a record take part in variables at all — a definition, a binding, or a condition
 * that reads one? `document.js` re-folds the whole log on an append when the answer is yes
 * anywhere, exactly as it does for conditions.
 *
 * @param {OpRecord} record
 * @returns {boolean}
 */
export function usesVariables(record) {
  if (record === null || typeof record !== 'object') return false
  if (typeof record.op === 'string' && record.op.startsWith(VARIABLE_OP_PREFIX)) return true
  if (isPlainObject(record.when) && Object.hasOwn(record.when, 'var')) return true
  return hasBindings(record)
}

// --- reading the table ------------------------------------------------------------

/**
 * What the fold keeps about a formula beside its {@link Variable}: the tree it parsed, the
 * formulas it reads, and the names it reads at all. Keyed by the frozen variable object, so a
 * copy (`{ ...variable }`) never carries it out of this module.
 *
 * @typedef {object} FormulaInternals
 * @property {import('./formula.js').FormulaNode} tree
 * @property {string[]} names Every variable the formula names.
 * @property {string[]} formulas The named variables that are formulas.
 */

/** @type {WeakMap<object, FormulaInternals>} */
const formulaInternals = new WeakMap()

/**
 * Is this variable a formula (`var.derive`)?
 *
 * @param {Variable | undefined} variable
 * @returns {boolean}
 */
export function isFormula(variable) {
  return variable !== undefined && typeof variable.formula === 'string'
}

/**
 * A name for an error message: control and direction characters removed, cut to 60.
 *
 * @param {string} text
 * @returns {string}
 */
function quoted(text) {
  const clean = String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  return clean.length > 60 ? `${clean.slice(0, 60)}…` : clean
}

/**
 * Why a formula's value is outside its own `min`/`max`, or `null`. They never clamp.
 *
 * @param {Variable} variable
 * @param {number} value
 * @returns {string | null}
 */
function rangeProblem(variable, value) {
  const { min, max } = variable
  if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
    return `"${variable.name}" works out to ${value}, outside its own range ${min ?? '-∞'} to ${max ?? '∞'}`
  }
  return null
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function formulaMessage(error) {
  if (error instanceof FormulaError) return error.message
  throw error
}

/**
 * Every usable variable in a log, by name, and why each unusable definition is not.
 *
 * Only the **active** part counts — before the rollback marker, not suppressed — the same
 * rows the fold reads. The first definition of a name wins; a later one is a problem
 * (`problems` is keyed by record id, or `#<step>` for a record with none).
 *
 * Formulas (`TODO/FIND-core-078`) are parsed from their text here, every time, type-checked,
 * checked for loops and for chains past `FORMULA_LIMITS.maxChainDepth`, and the plain ones
 * worked out in dependency order. A formula that fails any of that is in the table with its
 * `error`; a measuring one has no `value` (`measuring: true` says why). `measuring` in the
 * result says whether any usable formula measures parts, so the fold knows to build a reader.
 *
 * @param {readonly DocumentEntry[]} entries
 * @param {number} [activeCount]
 * @param {{ budget?: { visits: number } }} [options] `budget`: node visits shared with the rest
 *   of one fold (`FORMULA_LIMITS.maxNodeVisitsPerFold`); a fresh one by default.
 * @returns {{ variables: Map<string, Variable>, problems: Map<string, string>, measuring: boolean }}
 */
export function readVariables(entries, activeCount = entries.length, options = {}) {
  /** @type {Map<string, Variable>} */
  const variables = new Map()
  /** @type {Map<string, string>} */
  const problems = new Map()
  /** @type {string[]} */
  const formulaNames = []
  for (let index = 0; index < activeCount && index < entries.length; index += 1) {
    const entry = entries[index]
    if (entry.suppressed === true || !isVariableOp(entry.record?.op)) continue
    const { record } = entry
    const key = record.id ?? `#${index + 1}`
    const problem = variableRecordError(record)
    if (problem !== null) {
      problems.set(key, problem)
      continue
    }
    const params = /** @type {Record<string, any>} */ (record.params)
    if (variables.has(params.name)) {
      problems.set(key, `a variable named "${params.name}" is already defined`)
      continue
    }
    if (variables.size >= VARIABLE_LIMITS.maxVariables) {
      problems.set(key, `a project holds at most ${VARIABLE_LIMITS.maxVariables} variables`)
      continue
    }
    if (record.op === FORMULA_OP) {
      formulaNames.push(params.name)
      variables.set(params.name, /** @type {Variable} */ (Object.freeze({ id: /** @type {string} */ (record.id), ...params, kind: 'number' })))
      continue
    }
    variables.set(params.name, /** @type {Variable} */ (Object.freeze({ id: /** @type {string} */ (record.id), ...params })))
  }
  if (formulaNames.length === 0) return { variables, problems, measuring: false }
  const measuring = settleFormulas(variables, formulaNames, options.budget ?? { visits: FORMULA_LIMITS.maxNodeVisitsPerFold })
  return { variables, problems, measuring }
}

/**
 * Parse, check, order and (for the plain tier) evaluate every formula in `variables`,
 * replacing each placeholder entry with its settled, frozen one. Linear in the formulas and
 * their references: each is parsed once, each edge walked once, each plain formula
 * evaluated once against values already worked out.
 *
 * @param {Map<string, Variable>} variables Mutated.
 * @param {readonly string[]} formulaNames In log order.
 * @param {{ visits: number }} budget
 * @returns {boolean} Whether any usable formula measures parts.
 */
function settleFormulas(variables, formulaNames, budget) {
  /** @type {Map<string, { tree: import('./formula.js').FormulaNode | null, names: string[], formulas: string[], reads: boolean, error?: string, depth: number, measuring: boolean }>} */
  const info = new Map()
  for (const name of formulaNames) {
    const variable = /** @type {Variable} */ (variables.get(name))
    /** @type {import('./formula.js').FormulaNode | null} */
    let tree = null
    /** @type {string | undefined} */
    let error
    let names = /** @type {string[]} */ ([])
    let reads = false
    try {
      tree = parseFormula(/** @type {string} */ (variable.formula))
      const references = formulaReferences(tree)
      names = references.variables
      reads = references.reads.length > 0
      const named = references.reads.find((read) => read.body.kind !== 'id')
      if (named !== undefined) {
        error = `it names the body ${quoted(named.body.text)} by name — a saved formula names each body by its #id`
      } else {
        checkFormula(tree, variables)
      }
    } catch (caught) {
      error = formulaMessage(caught)
    }
    const formulas = names.filter((other) => isFormula(variables.get(other)))
    info.set(name, { tree, names, formulas, reads, ...(error !== undefined ? { error } : {}), depth: 0, measuring: false })
  }

  // Loops, named; and a dependency order (post-order: what a formula reads comes first).
  /** @type {Map<string, 1 | 2>} */
  const state = new Map()
  /** @type {string[]} */
  const stack = []
  /** @type {string[]} */
  const order = []
  /** @param {string} name */
  const visit = (name) => {
    state.set(name, 1)
    stack.push(name)
    for (const next of /** @type {NonNullable<ReturnType<typeof info.get>>} */ (info.get(name)).formulas) {
      const seen = state.get(next)
      if (seen === 1) {
        const loop = [...stack.slice(stack.indexOf(next)), next]
        const text = loop.join(' → ')
        for (const member of loop) {
          const entry = info.get(member)
          if (entry !== undefined && entry.error === undefined) entry.error = `its formula goes round in a circle: ${text}`
        }
      } else if (seen === undefined) {
        visit(next)
      }
    }
    stack.pop()
    state.set(name, 2)
    order.push(name)
  }
  for (const name of formulaNames) if (!state.has(name)) visit(name)

  let anyMeasuring = false
  for (const name of order) {
    const entry = /** @type {NonNullable<ReturnType<typeof info.get>>} */ (info.get(name))
    let depth = 1
    let measuring = entry.reads
    for (const next of entry.formulas) {
      const other = info.get(next)
      if (other === undefined) continue
      depth = Math.max(depth, other.depth + 1)
      measuring = measuring || other.measuring
    }
    entry.depth = depth
    entry.measuring = measuring
    if (entry.error === undefined && depth > FORMULA_LIMITS.maxChainDepth) {
      entry.error = `it chains through more than ${FORMULA_LIMITS.maxChainDepth} formulas`
    }
    const variable = /** @type {Variable} */ (variables.get(name))
    /** @type {Record<string, any>} */
    const settled = { ...variable, measuring }
    if (entry.error !== undefined || entry.tree === null) {
      settled.error = entry.error ?? 'it cannot be read'
    } else if (!measuring) {
      try {
        const value = evaluateFormula(entry.tree, { variables, budget })
        const range = rangeProblem(variable, value)
        if (range === null) settled.value = value
        else settled.error = range
      } catch (caught) {
        settled.error = formulaMessage(caught)
      }
    }
    if (settled.error === undefined && measuring) anyMeasuring = true
    const frozen = /** @type {Variable} */ (Object.freeze(settled))
    if (entry.tree !== null) formulaInternals.set(frozen, { tree: entry.tree, names: entry.names, formulas: entry.formulas })
    variables.set(name, frozen)
  }
  return anyMeasuring
}

/**
 * A {@link FormulaOutcome} as a formula's evaluator sees the variable.
 *
 * @param {FormulaOutcome} outcome
 * @returns {import('./formula.js').FormulaVariable}
 */
function asFormulaVariable(outcome) {
  return 'value' in outcome ? { kind: 'number', value: outcome.value } : { kind: 'number', error: outcome.error }
}

/**
 * Work out formulas **at one row** (`TODO/FIND-core-078`): each named formula, and every
 * formula it reads, once — a measuring one through `read`, which answers for the bodies as
 * they stand just above the row; a plain one from the table, where {@link readVariables}
 * already worked it out. Names that are not formulas are skipped.
 *
 * @param {readonly string[]} names
 * @param {ReadonlyMap<string, Variable>} variables From {@link readVariables}.
 * @param {{ read?: import('./formula.js').FormulaRead, budget?: { visits: number } }} [context]
 * @returns {Map<string, FormulaOutcome>}
 */
export function formulaValuesAt(names, variables, context = {}) {
  /** @type {Map<string, FormulaOutcome>} */
  const results = new Map()
  /** @param {string} name */
  const visit = (name) => {
    if (results.has(name)) return
    const variable = variables.get(name)
    if (variable === undefined || !isFormula(variable)) return
    if (variable.error !== undefined) {
      results.set(name, { error: variable.error })
      return
    }
    const inner = formulaInternals.get(variable)
    if (variable.measuring !== true || inner === undefined) {
      results.set(name, typeof variable.value === 'number' ? { value: variable.value } : { error: 'it has no value' })
      return
    }
    for (const next of inner.formulas) visit(next)
    /** @type {Map<string, import('./formula.js').FormulaVariable>} */
    const table = new Map()
    for (const other of inner.names) {
      const known = results.get(other)
      const entry = known !== undefined ? asFormulaVariable(known) : variables.get(other)
      if (entry !== undefined) table.set(other, entry)
    }
    try {
      const value = evaluateFormula(inner.tree, {
        variables: table,
        ...(context.read !== undefined ? { read: context.read } : {}),
        ...(context.budget !== undefined ? { budget: context.budget } : {}),
      })
      const range = rangeProblem(variable, value)
      results.set(name, range === null ? { value } : { error: range })
    } catch (caught) {
      results.set(name, { error: formulaMessage(caught) })
    }
  }
  for (const name of names) visit(name)
  return results
}

/**
 * The first slot of `record` bound to a **measuring** formula, or `null` — what a repeat,
 * which has no row to measure from, refuses by name (`TODO/FIND-core-078`, v1), and what
 * tells a bind that its check needs a reader.
 *
 * @param {OpRecord} record
 * @param {ReadonlyMap<string, Variable>} variables
 * @returns {{ path: string, name: string } | null}
 */
export function measuringBindingOf(record, variables) {
  for (const { path, name } of bindingsOf(record)) {
    const variable = variables.get(name)
    if (isFormula(variable) && variable?.measuring === true) return { path, name }
  }
  return null
}

/**
 * Every well-placed binding in a record — a whole value or one array element — as its slot
 * path and the variable it names.
 *
 * @param {OpRecord} record
 * @returns {{ path: string, name: string }[]}
 */
export function bindingsOf(record) {
  /** @type {{ path: string, name: string }[]} */
  const found = []
  if (!hasBindings(record)) return found
  walkBindings(record.params ?? {}, (path, binding, placement) => {
    if (placement !== 'nested' && typeof binding.$var === 'string') found.push({ path, name: binding.$var })
  })
  return found
}

/**
 * The variables a document currently has, in log order — what a Variables panel lists.
 *
 * A measuring formula carries the value its last fold worked out at the **end of the active
 * log**, and `varies` (`TODO/FIND-core-078`): the rows that read it before a later change. A
 * bound field's chip shows the value **its row** used instead — `document.boundValuesOf`.
 *
 * @param {Pick<WarpDocument, 'entries' | 'rollbackAt'> & Partial<Pick<WarpDocument, 'formulaResults'>>} document
 * @returns {Variable[]}
 */
export function variablesOf(document) {
  const list = [...readVariables(document.entries, document.rollbackAt() ?? document.entries.length).variables.values()]
  if (!list.some(isFormula)) return list
  const results = document.formulaResults?.()
  return list.map((variable) => {
    if (!isFormula(variable)) return variable
    const result = results?.get(variable.name)
    if (result === undefined) return variable.measuring === true ? variable : { ...variable, varies: [] }
    const { value: _value, error: _error, ...rest } = variable
    return {
      ...rest,
      ...(result.value !== undefined ? { value: result.value } : {}),
      ...(result.error !== undefined ? { error: result.error } : {}),
      varies: result.varies,
    }
  })
}

/**
 * A variable's value, in words: the option's label for a choice, else the value itself.
 *
 * @param {Variable} variable
 * @param {unknown} [value] Defaults to the variable's own.
 * @returns {string}
 */
export function variableValueLabel(variable, value = variable.value) {
  if (variable.kind === 'enum') {
    const option = variable.options?.find((candidate) => Object.is(candidate.value, value))
    if (option !== undefined) return option.label
  }
  if (variable.kind === 'boolean') return value === true ? 'yes' : 'no'
  return `${String(value)}${variable.kind === 'number' && variable.unit ? ` ${variable.unit}` : ''}`
}

// --- resolution ----------------------------------------------------------------------

/**
 * Replace every binding in `params` with its variable's value.
 *
 * Pure. Knows nothing about ops: it checks only that each binding is well formed, sits
 * where a binding may (a whole value, or one element of an array), and names a variable
 * that exists. Kind and range against the op's own schema are {@link resolveRecord}'s.
 * Returns the **same** object when nothing is bound, so a caller can compare by identity.
 *
 * @param {Record<string, any>} params
 * @param {ReadonlyMap<string, Variable>} variables
 * @returns {{ params: Record<string, any>, errors: BindingError[] }}
 */
export function resolveParams(params, variables) {
  /** @type {BindingError[]} */
  const errors = []
  /** @type {Array<{ slot: Slot, value: unknown }>} */
  const replacements = []
  walkBindings(params, (path, binding, placement, slot) => {
    const name = typeof binding.$var === 'string' ? binding.$var : ''
    const shape = bindingShapeError(binding)
    if (shape !== null) {
      errors.push({ path, name, reason: shape })
      return
    }
    if (placement === 'nested') {
      errors.push({ path, name, reason: 'a binding may stand for a whole param or one element of an array param, nothing deeper' })
      return
    }
    const variable = variables.get(name)
    if (variable === undefined) {
      errors.push({ path, name, reason: `"${name}" is not defined in this project` })
      return
    }
    if (typeof variable.error === 'string') {
      errors.push({ path, name, reason: `whose formula can't be used: ${variable.error}` })
      return
    }
    if (variable.value === undefined) {
      errors.push({ path, name, reason: 'which measures parts, so it only has a value at the step that uses it' })
      return
    }
    replacements.push({ slot, value: variable.value })
  })
  if (replacements.length === 0) return { params, errors }
  let resolved = params
  for (const { slot, value } of replacements) resolved = withSlotValue(resolved, slot, value)
  return { params: resolved, errors }
}

/**
 * Why a record cannot carry bindings at all, or `null` — the refusals inherited from
 * `paramEdit.js` rather than invented: a record with no params of its own (a boolean, a
 * group, a reference photo, an undescribed composite) and a variable definition (a binding
 * there would be a variable defined by itself).
 *
 * A `transform.rotate` row is bindable since `TODO/core-118`: the document derives a body's
 * absolute rotation from the **resolved** angles wherever one is bound (see
 * `boundRotation.js`), so a later move's carried copy no longer overwrites it. Its carried
 * `rotation` itself stays refused per slot ({@link slotRefusalOf}).
 *
 * @param {Pick<OpRecord, 'op' | 'params'> & Partial<OpRecord>} record
 * @returns {string | null}
 */
export function bindabilityError(record) {
  if (record.op === VARIABLE_OP || record.op?.startsWith(VARIABLE_OP_PREFIX)) {
    return 'a variable definition cannot itself read a variable'
  }
  if (record.consumes !== undefined) {
    return `a ${record.op} step has no params of its own — its geometry is its operands`
  }
  const verdict = stepParamEditability(/** @type {OpRecord} */ (record))
  if (!verdict.editable) {
    return lookupEntry(record.op)?.kind === 'composite'
      ? `${record.op} does not describe its params, so none of them can be bound`
      : `a ${record.op} step has no params that can be bound`
  }
  return null
}

/**
 * Why one top-level param of a bindable record cannot be bound, or `null` — beyond
 * `paramEdit.js`'s reserved step params, which each caller words itself.
 *
 * `TODO/core-118`: a turn that follows its body (`pivot: 'body'`) is made about the body's
 * own centre as evaluated, and its stored `center` is not read — a binding there would change
 * nothing on screen, the silent class this module refuses rather than accepts.
 *
 * @param {Record<string, unknown>} params The record's params.
 * @param {string} key
 * @returns {string | null}
 */
export function slotRefusalOf(params, key) {
  if (key === 'center' && params?.pivot === BODY_PIVOT) {
    return 'this turn is made about the body\'s own centre, so its stored centre is not read — set the step\'s centre to a point first to pin the turn there'
  }
  return null
}

/**
 * The schema field for a param after resolution, or `undefined` for one the registry does
 * not describe.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @param {ParamTables | undefined} tables
 * @returns {Readonly<Record<string, ParamSchema>>}
 */
function schemaOf(op, params, tables) {
  return tables === undefined ? paramOptions(op, params) : paramOptions(op, params, tables)
}

/**
 * Check one resolved binding against what its slot accepts. Returns the problem, or `null`.
 *
 * @param {Variable} variable
 * @param {ParamSchema | undefined} field The slot's schema, if the registry describes it.
 * @param {'whole' | 'element'} placement
 * @returns {string | null}
 */
function slotProblem(variable, field, placement) {
  const kindWord = { number: 'a number', boolean: 'a yes/no', enum: 'a choice' }[variable.kind]
  if (field !== undefined) {
    if (placement === 'element') return `which is ${kindWord}, but this param is not a list`
    if (field.kind === 'number') {
      if (variable.kind !== 'number') return `which is ${kindWord}, but this param takes a number`
      const value = /** @type {number} */ (variable.value)
      if (field.exclusiveMin !== undefined && !(value > field.exclusiveMin)) {
        return `which is ${value}, and this param must be greater than ${field.exclusiveMin}${field.unit ? ` ${field.unit}` : ''}`
      }
      if ((field.min !== undefined && value < field.min) || (field.max !== undefined && value > field.max)) {
        return `which is ${value}, and this param must be between ${field.min ?? '-∞'} and ${field.max ?? '∞'}${field.unit ? ` ${field.unit}` : ''}`
      }
      return null
    }
    if (variable.kind !== 'enum') return `which is ${kindWord}, but this param is a choice`
    if (!field.options.some((option) => Object.is(option.value, variable.value))) {
      return `which is ${JSON.stringify(variable.value)}, and that is not one of this param's choices`
    }
    return null
  }
  if (placement === 'element') {
    if (variable.kind !== 'number') return `which is ${kindWord}, but an element of this list takes a number`
    return null
  }
  return null
}

/**
 * @typedef {object} ResolveOutcome
 * @property {OpRecord} record
 * @property {string[]} errors
 * @property {Map<string, FormulaOutcome>} [formulaValues] What each formula this record reads
 *   (and each formula those read) worked out to at this row, when it reads any.
 */

/** @type {WeakMap<object, { key: string, result: ResolveOutcome }>} */
const resolveMemo = new WeakMap()

/**
 * Resolve one record's bindings against the variable table, checked against the record's
 * own op schema — the one function the fold calls before a record reaches the kernel.
 *
 * Returns the **same record object** when it carries no binding, and the same resolved
 * object as last time while the values it reads are unchanged — so the kernel's per-record
 * fold cache (`TODO/core-031`, keyed by record identity) still hits. The memo is keyed on each
 * formula's **computed value**, never its text (`TODO/FIND-core-078`): a part edit that leaves
 * a measured number unchanged hands back the same object.
 *
 * A measuring formula is worked out here, through `read` — the bodies as they stand just
 * above this record's row. Without a `read` it has no value, and the binding says so.
 *
 * @param {OpRecord} record
 * @param {ReadonlyMap<string, Variable>} variables
 * @param {{ tables?: ParamTables, recordName?: string, read?: import('./formula.js').FormulaRead, budget?: { visits: number } }} [options]
 *   `tables` replaces the real size tables (a spec's fake); `recordName` is how the errors name
 *   the record; `read` measures parts at this row; `budget` is the fold's shared node budget.
 * @returns {ResolveOutcome}
 */
export function resolveRecord(record, variables, options = {}) {
  if (!hasBindings(record)) return { record, errors: [] }

  /** @type {string[]} */
  const used = []
  walkBindings(record.params ?? {}, (_path, binding) => {
    used.push(typeof binding.$var === 'string' ? binding.$var : '')
  })
  /** @type {Map<string, FormulaOutcome> | null} */
  let formulaValues = null
  let table = variables
  if (used.some((name) => isFormula(variables.get(name)))) {
    formulaValues = formulaValuesAt(used, variables, {
      ...(options.read !== undefined ? { read: options.read } : {}),
      ...(options.budget !== undefined ? { budget: options.budget } : {}),
    })
    table = withFormulaValues(variables, used, formulaValues)
  }
  const memoable = options.tables === undefined
  const key = memoable ? JSON.stringify([options.recordName ?? null, used.map((name) => memoKeyOf(table.get(name)))]) : ''
  const memo = memoable ? resolveMemo.get(record) : undefined
  if (memo !== undefined && memo.key === key) return memo.result

  const resolved = resolveUncached(record, table, options)
  /** @type {ResolveOutcome} */
  const result = formulaValues === null ? resolved : { ...resolved, formulaValues }
  if (memoable) resolveMemo.set(record, { key, result })
  return result
}

/**
 * What a variable contributes to {@link resolveRecord}'s memo key: the whole definition for a
 * value, and only the **outcome** for a formula — its number, or its error — never its text, so
 * a rename that rewrites a formula without changing its value keeps the fold cache warm.
 *
 * @param {Variable | undefined} variable
 * @returns {unknown}
 */
function memoKeyOf(variable) {
  if (variable === undefined) return null
  if (!isFormula(variable)) return variable
  return variable.error !== undefined ? { name: variable.name, error: variable.error } : { name: variable.name, value: variable.value ?? null }
}

/**
 * The variables a record reads, with each formula's value (or error) at this row in place.
 *
 * @param {ReadonlyMap<string, Variable>} variables
 * @param {readonly string[]} used
 * @param {ReadonlyMap<string, FormulaOutcome>} values
 * @returns {Map<string, Variable>}
 */
function withFormulaValues(variables, used, values) {
  /** @type {Map<string, Variable>} */
  const table = new Map()
  for (const name of used) {
    const variable = variables.get(name)
    if (variable === undefined) continue
    const outcome = values.get(name)
    if (outcome === undefined) {
      table.set(name, variable)
      continue
    }
    const { value: _value, error: _error, ...rest } = variable
    table.set(name, Object.freeze('value' in outcome ? { ...rest, value: outcome.value } : { ...rest, error: outcome.error }))
  }
  return table
}

/**
 * @param {OpRecord} record
 * @param {ReadonlyMap<string, Variable>} variables
 * @param {{ tables?: ParamTables, recordName?: string }} options
 * @returns {{ record: OpRecord, errors: string[] }}
 */
function resolveUncached(record, variables, options) {
  const subject = options.recordName ?? (typeof record.name === 'string' && record.name.length > 0 ? record.name : record.id ?? record.op)
  /** @param {Slot} slot */
  const paramWords = (slot) => (slot.index === undefined ? slot.key : `${slot.key}[${slot.index}]`)

  const structural = bindabilityError(record)
  if (structural !== null) return { record, errors: [`${subject}: ${structural}`] }

  const params = record.params ?? {}
  /** @type {string[]} */
  const errors = []
  walkBindings(params, (_path, _binding, _placement, { key }) => {
    if (isReservedStepParam(key)) {
      errors.push(
        `${subject}'s ${key} cannot be bound — ${key === 'rotation' ? 'it is the absolute rotation every later move carries forward, so a bound value would be silently overwritten' : 'it is a tessellation detail, not a dimension'}`,
      )
      return
    }
    const refusal = slotRefusalOf(params, key)
    if (refusal !== null) errors.push(`${subject}'s ${key} cannot be bound — ${refusal}`)
  })
  if (errors.length > 0) return { record, errors }

  const resolved = resolveParams(params, variables)
  for (const error of resolved.errors) {
    const joiner = error.reason.startsWith('whose ') || error.reason.startsWith('which ') ? ', ' : ': '
    errors.push(`${subject}'s ${error.path} is bound to ${error.name ? `"${error.name}"` : 'nothing'}${joiner}${error.reason}`)
  }
  if (errors.length > 0) return { record, errors }

  // Kind and range, against the registry's own schema for the params *after* resolution —
  // so a dependent option list (a bolt's `fit`) is the one for the resolved `spec`.
  const schema = schemaOf(record.op, resolved.params, options.tables)
  walkBindings(params, (_path, binding, placement, slot) => {
    const variable = /** @type {Variable} */ (variables.get(/** @type {string} */ (binding.$var)))
    const field = Object.hasOwn(schema, slot.key) ? schema[slot.key] : undefined
    const problem = slotProblem(variable, field, /** @type {'whole' | 'element'} */ (placement))
    if (problem !== null) errors.push(`${subject}'s ${paramWords(slot)} is bound to "${variable.name}", ${problem}`)
  })
  if (errors.length > 0) return { record, errors }

  // A dependent enum the record holds as a literal — or bound to a variable that is fine on
  // its own — may have been stranded by another binding (a spec change leaves the old fit).
  // Re-checked here, after everything it depends on resolved, and reported, never coerced.
  for (const [key, field] of Object.entries(schema)) {
    if (field.kind !== 'enum') continue
    const value = resolved.params[key]
    if (value === undefined) continue
    if (!field.options.some((option) => Object.is(option.value, value))) {
      const via = isBinding(params[key]) ? ` (from "${params[key].$var}")` : ''
      const choices = field.options.map((option) => JSON.stringify(option.value)).join(', ') || 'none'
      errors.push(`${subject}'s ${key} is ${JSON.stringify(value)}${via}, which is not one of its choices after its bound params resolved — expected one of ${choices}`)
    }
  }
  if (errors.length > 0) return { record, errors }

  return { record: { ...record, params: resolved.params }, errors: [] }
}

// --- what may be bound ----------------------------------------------------------------

/**
 * What a `hardware.bolt` enum's options depend on (`TODO/core-060`). In the current shape
 * Size follows Type and Fit follows both; a legacy record (no `type`) keeps Fit following
 * its suffixed Spec alone.
 *
 * @param {string} key
 * @param {Readonly<Record<string, unknown>>} schema
 * @returns {string[] | undefined}
 */
function boltDependsOn(key, schema) {
  const typed = schema.type !== undefined
  if (key === 'fit') return typed ? ['type', 'spec'] : ['spec']
  if (key === 'spec' && typed) return ['type']
  return undefined
}

/**
 * Every slot of a record's params the bind control may offer — data-driven from the
 * registry's schema (`paramOptions`) and `paramEdit.js`'s editability, never a hand list.
 *
 * - A **described composite** (`paramOptions` has entries) offers its schema params —
 *   enum and number, with their limits — plus any boolean it currently holds as a literal.
 * - A **described native op** (a Cube, `TODO/core-080`) offers its schema params and, as
 *   below, every other literal it holds.
 * - Any **other** op offers each finite-number literal (whole, or each element of a number
 *   array) and each boolean literal. A slot already bound is offered with the kind its
 *   variable has, when `variables` is given.
 * - Never: `rotation`/`segments` (`paramEdit.js`'s reserved step params), or anything on a
 *   record {@link bindabilityError} refuses.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @param {ParamTables} [tables] Size tables; the real ones by default.
 * @param {ReadonlyMap<string, Variable>} [variables] To type a slot that is already bound.
 * @returns {BindableSlot[]}
 */
export function bindableParams(op, params, tables = undefined, variables = undefined) {
  const source = isPlainObject(params) ? params : {}
  if (bindabilityError({ op, params: source }) !== null) return []
  const resolved = variables === undefined ? source : resolveParams(source, variables).params
  const schema = schemaOf(op, resolved, tables)
  /** @type {BindableSlot[]} */
  const slots = []
  const described = Object.keys(schema).length > 0

  /**
   * @param {unknown} value A literal, or a binding.
   * @returns {'number' | 'boolean' | null}
   */
  const literalKind = (value) => {
    if (isBinding(value) && isFormula(variables?.get(String(value.$var)))) return 'number'
    const actual = isBinding(value) ? variables?.get(String(value.$var))?.value : value
    if (typeof actual === 'number' && Number.isFinite(actual)) return 'number'
    if (typeof actual === 'boolean') return 'boolean'
    return null
  }

  // A native op's schema (`TODO/core-080`: a Cube's corner radius and axis) *adds* slots after
  // its plain numbers — a Cube's Size X/Y/Z are still offered off the record below. A
  // composite's schema replaces them.
  const replacesLiterals = described && lookupEntry(op)?.kind !== 'native'
  /** @type {BindableSlot[]} */
  const schemaSlots = []
  if (described) {
    for (const [key, field] of Object.entries(schema)) {
      if (field.kind === 'enum') {
        const dependsOn = op === 'hardware.bolt' ? boltDependsOn(key, schema) : undefined
        schemaSlots.push({ path: key, key, kind: 'enum', label: field.label, options: field.options, ...(dependsOn ? { dependsOn } : {}) })
      } else {
        schemaSlots.push({
          path: key,
          key,
          kind: 'number',
          label: field.label,
          unit: field.unit,
          ...(field.exclusiveMin !== undefined ? { exclusiveMin: field.exclusiveMin } : {}),
          ...(field.min !== undefined ? { min: field.min } : {}),
          ...(field.max !== undefined ? { max: field.max } : {}),
        })
      }
    }
  }
  if (replacesLiterals) slots.push(...schemaSlots)
  for (const [key, value] of Object.entries(source)) {
    if (isReservedStepParam(key) || schema[key] !== undefined || slotRefusalOf(source, key) !== null) continue
    if (replacesLiterals) {
      if (literalKind(value) === 'boolean') slots.push({ path: key, key, kind: 'boolean' })
      continue
    }
    if (Array.isArray(value)) {
      if (value.length === 0 || !value.every((entry) => literalKind(entry) === 'number')) continue
      value.forEach((_entry, index) => slots.push({ path: `${key}.${index}`, key, index, kind: 'number' }))
      continue
    }
    const kind = literalKind(value)
    if (kind !== null) slots.push({ path: key, key, kind })
  }
  if (!replacesLiterals) slots.push(...schemaSlots)
  return slots
}

// --- who reads a variable ---------------------------------------------------------------

/**
 * Every record that reads a variable — its bindings, by slot, and its conditions — in log
 * order, across the whole log (suppressed and rolled-back rows included: a rename or a
 * delete has to rewrite those too, or they would dangle when brought back).
 *
 * @param {readonly DocumentEntry[]} entries
 * @param {string} name
 * @returns {VariableConsumer[]}
 */
export function consumersOf(entries, name) {
  /** @type {VariableConsumer[]} */
  const consumers = []
  for (const { record } of entries) {
    if (record.op === FORMULA_OP) {
      if (formulaNamesOf(record).includes(name) && record.params?.name !== name) {
        consumers.push({ recordId: record.id ?? '', name: String(record.params?.name ?? record.id), kind: 'formula' })
      }
      continue
    }
    if (isVariableOp(record.op)) continue
    const display = typeof record.name === 'string' && record.name.length > 0 ? record.name : record.id ?? record.op
    const recordId = record.id ?? ''
    if (hasBindings(record)) {
      walkBindings(record.params ?? {}, (path, binding) => {
        if (binding.$var === name) consumers.push({ recordId, name: display, kind: 'binding', path })
      })
    }
    if (isPlainObject(record.when) && record.when.var === name) consumers.push({ recordId, name: display, kind: 'condition' })
  }
  return consumers
}

/** @type {WeakMap<object, string[]>} */
const formulaNamesMemo = new WeakMap()

/**
 * The variables a `var.derive` record's formula names, or `[]` when its text does not parse.
 * Memoised per record object (records are immutable once in the log).
 *
 * @param {OpRecord} record
 * @returns {string[]}
 */
function formulaNamesOf(record) {
  const memo = formulaNamesMemo.get(record)
  if (memo !== undefined) return memo
  let names = /** @type {string[]} */ ([])
  const text = record.params?.formula
  if (typeof text === 'string' && text.length <= FORMULA_LIMITS.maxLength) {
    try {
      names = formulaReferences(parseFormula(text)).variables
    } catch (error) {
      formulaMessage(error)
    }
  }
  formulaNamesMemo.set(record, names)
  return names
}

/**
 * Every consumer of a variable **and** of every formula that reads it, transitively
 * (`TODO/FIND-core-078`): changing `wall` reaches whatever binds a formula that reads `wall`.
 * The formulas themselves are listed too (kind `formula`). Each record and slot once.
 *
 * @param {readonly DocumentEntry[]} entries
 * @param {string} name
 * @returns {VariableConsumer[]}
 */
export function transitiveConsumersOf(entries, name) {
  /** @type {VariableConsumer[]} */
  const all = []
  const seenNames = new Set([name])
  const seen = new Set()
  const queue = [name]
  while (queue.length > 0) {
    const next = /** @type {string} */ (queue.shift())
    for (const consumer of consumersOf(entries, next)) {
      const key = `${consumer.recordId}\u0000${consumer.kind}\u0000${consumer.path ?? ''}`
      if (seen.has(key)) continue
      seen.add(key)
      all.push(consumer)
      if (consumer.kind === 'formula' && !seenNames.has(consumer.name)) {
        seenNames.add(consumer.name)
        queue.push(consumer.name)
      }
    }
  }
  return all
}

// --- the commands -------------------------------------------------------------------------

/**
 * @param {WarpDocument} document
 * @returns {ReadonlyMap<string, Variable>}
 */
function tableOf(document) {
  return readVariables(document.entries, document.rollbackAt() ?? document.entries.length).variables
}

/**
 * @param {WarpDocument} document
 * @param {string} name
 * @returns {Variable}
 */
function requireVariable(document, name) {
  const variable = tableOf(document).get(name)
  if (variable === undefined) throw new VariableError(`there is no variable named ${JSON.stringify(name)} in this project`)
  return variable
}

/**
 * @param {WarpDocument} document
 * @param {string} id
 * @returns {OpRecord}
 */
function requireRecord(document, id) {
  const record = document.entries.find((entry) => entry.record.id === id)?.record
  if (record === undefined) throw new VariableError(`there is no step "${id}" in this document`)
  return record
}

/**
 * A record's display name, the way the History names it — the lineage root's name for a
 * transform that carries none of its own.
 *
 * @param {WarpDocument} document
 * @param {OpRecord} record
 * @returns {string}
 */
function displayNameOf(document, record) {
  if (typeof record.name === 'string' && record.name.length > 0) return record.name
  const root = record.id === undefined ? undefined : document.rootOf(record.id)
  const rootName = root === undefined ? undefined : document.recordOf(root)?.name
  return rootName ?? record.id ?? record.op
}

/**
 * Params with every binding to `name` replaced by `replace(binding)`.
 *
 * @param {Record<string, any>} params
 * @param {string} name
 * @param {() => unknown} replace
 * @returns {Record<string, any>}
 */
function rewriteBindings(params, name, replace) {
  /** @type {Slot[]} */
  const slots = []
  walkBindings(params, (_path, binding, placement, slot) => {
    if (binding.$var === name && placement !== 'nested') slots.push(slot)
  })
  let next = params
  for (const slot of slots) next = withSlotValue(next, slot, replace())
  return next
}

/**
 * @param {TransactionOptions} transaction
 * @param {string} label
 * @returns {TransactionOptions}
 */
function labelled(transaction, label) {
  return { label, ...transaction }
}

/**
 * Define a new variable — one appended `var.define` record, one Undo step.
 *
 * @param {WarpDocument} document
 * @param {{ name: string, kind: 'number' | 'boolean' | 'enum', value: number | boolean | string, label?: string, description?: string, unit?: 'mm' | 'deg' | '', min?: number, max?: number, options?: readonly VariableOption[] }} definition
 * @param {TransactionOptions} transaction
 * @returns {{ record: OpRecord, scene: import('./replay.js').Scene }}
 * @throws {VariableError} For a malformed definition or a name already taken.
 */
export function defineVariable(document, definition, transaction) {
  const record = newDefinitionRecord(document, definition)
  return document.append(record, labelled(transaction, `Define ${definition.name}`))
}

/**
 * Validate a definition against the document and build its `var.define` record.
 *
 * @param {WarpDocument} document
 * @param {Parameters<typeof defineVariable>[1]} definition
 * @returns {OpRecord}
 * @throws {VariableError}
 */
function newDefinitionRecord(document, definition) {
  const problem = variableDefinitionError(definition)
  if (problem !== null) throw new VariableError(problem)
  const table = tableOf(document)
  if (table.has(definition.name)) throw new VariableError(`a variable named "${definition.name}" is already defined`)
  if (table.size >= VARIABLE_LIMITS.maxVariables) {
    throw new VariableError(`a project holds at most ${VARIABLE_LIMITS.maxVariables} variables`)
  }
  /** @type {Record<string, any>} */
  const params = JSON.parse(JSON.stringify(definition))
  return { id: document.nextId('var'), op: VARIABLE_OP, params }
}

/**
 * Change a variable's value — a `reviseRecords` on its one definition record, so every
 * bound param on every body takes the new value in **one** re-fold and **one** Undo step.
 * Run `dependents.js`'s `variableImpactOf` first to show what it would break.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {number | boolean | string} value
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError} For an unknown variable or a value outside its own kind/range/options.
 */
export function setVariable(document, name, value, transaction) {
  const revision = setVariableRevision(document, name, value)
  if (revision === null) return { scene: document.scene }
  const variable = requireVariable(document, name)
  return document.reviseRecords([revision], labelled(transaction, `Set ${name} to ${variableValueLabel(variable, value)}`))
}

/**
 * The revision {@link setVariable} commits — what an impact check previews.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {unknown} value
 * @returns {RecordRevision | null} `null` when the value is unchanged.
 * @throws {VariableError}
 */
export function setVariableRevision(document, name, value) {
  const variable = requireVariable(document, name)
  if (isFormula(variable)) {
    throw new VariableError(`"${name}" is a formula, not a value — change its formula with setFormula`)
  }
  const record = requireRecord(document, variable.id)
  const params = { ...record.params, value }
  const problem = variableDefinitionError(params)
  if (problem !== null) throw new VariableError(problem)
  if (Object.is(record.params?.value, value)) return null
  return { id: variable.id, record: { ...record, params } }
}

/**
 * Why a number would be refused by a variable's own range, in the words the Variables panel shows
 * under the field (`TODO/ui-140`): "Must be 5 or more". `null` when it fits, when there is no
 * range, or when the variable is not a plain number (a formula's result is checked by the fold).
 *
 * @param {{ name?: string, kind?: string, min?: number, max?: number, formula?: unknown, value?: unknown }} variable
 * @param {number} value
 * @returns {string | null}
 */
export function variableRangeProblem(variable, value) {
  if (variable.kind !== 'number' || variable.formula !== undefined) return null
  const { min, max } = variable
  const low = typeof min === 'number'
  const high = typeof max === 'number'
  if (low && high && (value < /** @type {number} */ (min) || value > /** @type {number} */ (max))) return `Must be between ${min} and ${max}`
  if (low && value < /** @type {number} */ (min)) return `Must be ${min} or more`
  if (high && value > /** @type {number} */ (max)) return `Must be ${max} or less`
  return null
}

/**
 * Why a new range cannot be put on a variable, in the words shown under its Min or Max field
 * (`TODO/ui-140`), or `null`. A `null` or absent limit is unbounded.
 *
 * @param {{ value?: unknown }} variable
 * @param {{ min?: number | null, max?: number | null }} range The whole range the variable would have.
 * @returns {string | null}
 */
export function variableRangeEditProblem(variable, range) {
  const { min, max } = range
  if (typeof min === 'number' && typeof max === 'number' && min > max) return `Min can't be above Max (${max})`
  const value = variable.value
  if (typeof value === 'number') {
    if (typeof min === 'number' && value < min) return `The value is ${value}, so Min can't be above it`
    if (typeof max === 'number' && value > max) return `The value is ${value}, so Max can't be below it`
  }
  return null
}

/**
 * Set or clear a number variable's `min` and `max` — a `reviseRecords` on its one definition record,
 * one Undo step (`TODO/ui-140`). The same two fields `define_variable` takes; no new model field.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {{ min?: number | null, max?: number | null }} patch A key left out stays as it is; `null` clears it.
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError} For an unknown or non-number variable, min above max, or a value left outside.
 */
export function setVariableRange(document, name, patch, transaction) {
  const revision = setVariableRangeRevision(document, name, patch)
  if (revision === null) return { scene: document.scene }
  return document.reviseRecords([revision], labelled(transaction, `Set ${name} range`))
}

/**
 * The revision {@link setVariableRange} commits.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {{ min?: number | null, max?: number | null }} patch
 * @returns {RecordRevision | null} `null` when nothing changes.
 * @throws {VariableError}
 */
export function setVariableRangeRevision(document, name, patch) {
  const variable = requireVariable(document, name)
  if (isFormula(variable) || variable.kind !== 'number') {
    throw new VariableError(`"${name}" is not a plain number, so it has no range to set`)
  }
  const record = requireRecord(document, variable.id)
  const params = { ...record.params }
  for (const key of /** @type {const} */ (['min', 'max'])) {
    if (!(key in patch)) continue
    if (patch[key] === null || patch[key] === undefined) delete params[key]
    else params[key] = patch[key]
  }
  const problem = variableDefinitionError(params)
  if (problem !== null) throw new VariableError(problem)
  if (Object.is(record.params?.min, params.min) && Object.is(record.params?.max, params.max)) return null
  return { id: variable.id, record: { ...record, params } }
}

/**
 * Set, change or clear a variable's label and description — a `reviseRecords` on its one definition
 * record, one Undo step labelled `Describe <name>` (`TODO/ui-157`). A new label is held to
 * {@link VARIABLE_LIMITS}.maxNewLabelLength; an old, longer one still loads.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {{ label?: string, description?: string }} patch A key left out stays; `''` clears it.
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError} For an unknown variable or a label or description over its limit.
 */
export function describeVariable(document, name, patch, transaction) {
  const variable = requireVariable(document, name)
  const record = requireRecord(document, variable.id)
  const params = { ...record.params }
  for (const key of /** @type {const} */ (['label', 'description'])) {
    const next = patch[key]
    if (next === undefined) continue
    if (typeof next !== 'string') throw new VariableError(`the ${key} must be text`)
    if (key === 'label' && next.length > VARIABLE_LIMITS.maxNewLabelLength && next !== record.params?.label) {
      throw new VariableError(
        `labels are at most ${VARIABLE_LIMITS.maxNewLabelLength} characters (this one is ${next.length}); put the explanation in the description`,
      )
    }
    if (next === '') delete params[key]
    else params[key] = next
  }
  const problem = isFormula(variable) ? formulaDefinitionError(params) : variableDefinitionError(params)
  if (problem !== null) throw new VariableError(problem)
  if (record.params?.label === params.label && record.params?.description === params.description) {
    return { scene: document.scene }
  }
  return document.reviseRecords([{ id: variable.id, record: { ...record, params } }], labelled(transaction, `Describe ${name}`))
}

/**
 * Bind one param slot (`size.0`, `length`) of a record to a variable. The slot must be one
 * {@link bindableParams} offers, and the variable's kind and value must fit it.
 *
 * @param {WarpDocument} document
 * @param {string} recordId
 * @param {string} path
 * @param {string} name
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError}
 */
export function bindParam(document, recordId, path, name, transaction) {
  const table = tableOf(document)
  requireVariable(document, name)
  const { revision, subject } = bindRevisionOf(document, recordId, path, name, table)
  return document.reviseRecords([revision], labelled(transaction, `Bind ${subject} ${path} to ${name}`))
}

/**
 * Create a variable **and** bind one slot to it as **one** Undo step — what the Inspector's
 * "New variable from this value…" does. One `reviseRecords` with the definition appended, not
 * a `document.batch(define; bind)`: `batch` leaves a record step and a row revision as two
 * Undo steps (it only merges record steps), so Undo would have unbound the field and left a
 * stray variable behind. The definition lands at the end of the log, which is fine —
 * bindings read the variable table from the log, not from the fold position.
 *
 * @param {WarpDocument} document
 * @param {string} recordId
 * @param {string} path
 * @param {Parameters<typeof defineVariable>[1]} definition
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError} For a malformed definition, a taken name, or a slot the variable
 *   cannot bind. Nothing is written in that case.
 */
export function bindParamToNewVariable(document, recordId, path, definition, transaction) {
  const record = newDefinitionRecord(document, definition)
  const table = new Map(tableOf(document))
  table.set(definition.name, /** @type {Variable} */ (Object.freeze({ id: /** @type {string} */ (record.id), ...record.params })))
  const { revision, subject } = bindRevisionOf(document, recordId, path, definition.name, table)
  return document.reviseRecords(
    [revision],
    labelled(transaction, `Define ${definition.name} and bind ${subject} ${path}`),
    { append: [record] },
  )
}

/**
 * The revision that binds one slot, with every check {@link bindParam} makes.
 *
 * @param {WarpDocument} document
 * @param {string} recordId
 * @param {string} path
 * @param {string} name
 * @param {ReadonlyMap<string, Variable>} table The variables as they will be — a definition
 *   being created in the same step is already in it.
 * @returns {{ revision: RecordRevision, subject: string }}
 * @throws {VariableError}
 */
function bindRevisionOf(document, recordId, path, name, table) {
  const record = requireRecord(document, recordId)
  const variable = /** @type {Variable} */ (table.get(name))
  const subject = displayNameOf(document, record)
  const structural = bindabilityError(record)
  if (structural !== null) throw new VariableError(`${subject}: ${structural}`)
  const key = path.split('.')[0]
  if (isReservedStepParam(key) || isReservedStepParam(path)) {
    throw new VariableError(`${subject}'s ${key} cannot be bound — ${key === 'rotation' ? 'it is carried forward as an absolute rotation by every later move' : 'it is a tessellation detail'}`)
  }
  const refusal = slotRefusalOf(record.params ?? {}, key)
  if (refusal !== null) throw new VariableError(`${subject}'s ${key} cannot be bound — ${refusal}`)
  const slots = bindableParams(record.op, record.params ?? {}, undefined, table)
  const slot = slots.find((candidate) => candidate.path === path)
  if (slot === undefined) {
    throw new VariableError(
      `${subject} has no bindable param "${path}" — bindable: ${slots.map((candidate) => candidate.path).join(', ') || 'none'}`,
    )
  }
  const kindFits = slot.kind === variable.kind
  if (!kindFits) {
    throw new VariableError(`${subject}'s ${path} takes ${slot.kind === 'enum' ? 'a choice' : slot.kind === 'boolean' ? 'a yes/no' : 'a number'}, and "${name}" is ${variable.kind === 'enum' ? 'a choice' : variable.kind === 'boolean' ? 'a yes/no' : 'a number'}`)
  }
  const params = withSlotValue(record.params ?? {}, slot, { [BINDING_KEY]: name })
  const next = { ...record, params }
  // A measuring formula is checked where it will be read: just above this row, so a forward
  // read or a body reading itself while it is created is refused here, by name. The check
  // resolves every binding the row will hold, so a measuring one already on it needs the
  // reader as much as the one being added (`TODO/FIND-core-112`).
  const read = measuringBindingOf(next, table) === null ? undefined : document.formulaReadAt(recordId)
  const check = resolveRecord(next, table, { recordName: subject, ...(read !== undefined ? { read } : {}) })
  if (check.errors.length > 0) throw new VariableError(check.errors[0])
  return { revision: { id: recordId, record: next }, subject }
}

/**
 * Replace a binding with the value it currently resolves to — the record keeps its
 * geometry, and stops following the variable.
 *
 * @param {WarpDocument} document
 * @param {string} recordId
 * @param {string} path
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError}
 */
export function unbindParam(document, recordId, path, transaction) {
  const record = requireRecord(document, recordId)
  const subject = displayNameOf(document, record)
  /** @type {{ slot: Slot, binding: { $var: unknown } } | undefined} */
  let found
  walkBindings(record.params ?? {}, (candidate, binding, placement, slot) => {
    if (candidate === path && placement !== 'nested') found = { slot, binding }
  })
  if (found === undefined) throw new VariableError(`${subject}'s ${path} is not bound to a variable`)
  const { slot, binding: current } = found
  const variable = tableOf(document).get(String(current.$var))
  if (variable === undefined) {
    throw new VariableError(`${subject}'s ${path} is bound to "${String(current.$var)}", which is not defined — there is no current value to keep; type one in instead`)
  }
  const kept = keptValueOf(document, recordId, path, variable)
  if (kept === undefined) {
    throw new VariableError(`${subject}'s ${path} is bound to "${variable.name}", which has no value at this step — there is no current value to keep; type one in instead`)
  }
  const params = withSlotValue(record.params ?? {}, slot, kept)
  return document.reviseRecords([{ id: recordId, record: { ...record, params } }], labelled(transaction, `Unbind ${subject} ${path}`))
}

/**
 * Rename a variable: its definition and every binding and condition that names it, in one
 * `reviseRecords` batch — one Undo step. Bindings are by name, so this is the whole cost of
 * a readable log.
 *
 * @param {WarpDocument} document
 * @param {string} from
 * @param {string} to
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError}
 */
export function renameVariable(document, from, to, transaction) {
  const variable = requireVariable(document, from)
  const nameError = variableNameError(to)
  if (nameError !== null) throw new VariableError(nameError)
  if (from === to) return { scene: document.scene }
  if (tableOf(document).has(to) || document.entries.some((entry) => isVariableOp(entry.record.op) && entry.record.params?.name === to)) {
    throw new VariableError(`a variable named "${to}" is already defined`)
  }
  /** @type {RecordRevision[]} */
  const changes = []
  for (const { record } of document.entries) {
    if (record.id === undefined) continue
    let next = record
    if (record.id === variable.id) next = { ...record, params: { ...record.params, name: to } }
    // `TODO/FIND-core-078`: a formula naming it is rewritten on its tree, never its text —
    // suppressed and rolled-back rows included, so they do not dangle when brought back.
    if (record.op === FORMULA_OP && formulaNamesOf(record).includes(from)) {
      next = { ...next, params: { ...next.params, formula: rewriteFormulaText(/** @type {string} */ (record.params?.formula), { variable: (name) => (name === from ? to : undefined) }) } }
    }
    if (record.id === variable.id || record.op === FORMULA_OP) {
      if (next !== record) changes.push({ id: record.id, record: next })
      continue
    }
    if (hasBindings(record)) {
      const params = rewriteBindings(record.params ?? {}, from, () => ({ [BINDING_KEY]: to }))
      if (params !== record.params) next = { ...next, params }
    }
    if (isPlainObject(record.when) && record.when.var === from) next = { ...next, when: { ...record.when, var: to } }
    if (next !== record) changes.push({ id: record.id, record: next })
  }
  return document.reviseRecords(changes, labelled(transaction, `Rename ${from} to ${to}`))
}

/**
 * Delete a variable. Refused, with the list of consumers, while anything reads it — unless
 * `keepValues`, which rewrites every binding to the literal it currently resolves to in the
 * same transaction (one Undo step), so nothing is left dangling. A **condition** that reads
 * the variable has no literal to keep and still refuses the delete: edit or remove it first.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {TransactionOptions} transaction
 * @param {{ keepValues?: boolean }} [options]
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableInUseError | VariableError}
 */
export function deleteVariable(document, name, transaction, options = {}) {
  const variable = requireVariable(document, name)
  const consumers = consumersOf(document.entries, name).map((consumer) => {
    if (consumer.kind === 'formula') return consumer
    const record = document.entries.find((entry) => entry.record.id === consumer.recordId)?.record
    return record === undefined ? consumer : { ...consumer, name: displayNameOf(document, record) }
  })
  if (consumers.length > 0 && options.keepValues !== true) throw new VariableInUseError(name, consumers)
  const conditions = consumers.filter((consumer) => consumer.kind === 'condition')
  if (conditions.length > 0) {
    throw new VariableInUseError(name, conditions, ' as a condition, which has no value to keep')
  }
  // A formula that reads it gets its value written in as a number — so only a number can be
  // kept there; a yes/no or a choice a formula compares has no literal to stand in for it.
  const readers = consumers.filter((consumer) => consumer.kind === 'formula')
  const endValue = variablesOf(document).find((candidate) => candidate.name === name)?.value
  if (readers.length > 0 && typeof endValue !== 'number') {
    throw new VariableInUseError(name, readers, ' in a formula, which has no number to keep')
  }
  /** @type {RecordRevision[]} */
  const changes = []
  for (const { record } of document.entries) {
    if (record.id === undefined || record.id === variable.id) continue
    if (record.op === FORMULA_OP) {
      if (!formulaNamesOf(record).includes(name)) continue
      const formula = rewriteFormulaText(/** @type {string} */ (record.params?.formula), { variable: (other) => (other === name ? /** @type {number} */ (endValue) : undefined) })
      changes.push({ id: record.id, record: { ...record, params: { ...record.params, formula } } })
      continue
    }
    if (isVariableOp(record.op) || !hasBindings(record)) continue
    /** @type {Record<string, any>} */
    let params = record.params ?? {}
    for (const { path, name: bound } of bindingsOf(record)) {
      if (bound !== name) continue
      const kept = keptValueOf(document, record.id, path, variable)
      if (kept === undefined) {
        throw new VariableError(`${displayNameOf(document, record)}'s ${path} is bound to "${name}", which has no value at that step — there is no current value to keep`)
      }
      params = rewriteSlot(params, path, kept)
    }
    if (params !== record.params) changes.push({ id: record.id, record: { ...record, params } })
  }
  return document.reviseRecords(changes, labelled(transaction, `Delete variable ${name}`), { remove: [variable.id] })
}

/**
 * The value a bound slot keeps when it stops following its variable: what its row used
 * (`boundValuesOf`, which a measuring formula needs), else the variable's own value.
 *
 * @param {WarpDocument} document
 * @param {string} recordId
 * @param {string} path
 * @param {Variable} variable
 * @returns {number | boolean | string | undefined}
 */
function keptValueOf(document, recordId, path, variable) {
  if (!isFormula(variable)) return variable.value
  const used = document.boundValuesOf(recordId)?.[path]
  return used !== undefined ? used : variable.value
}

/**
 * Params with the one binding at `path` replaced by `value`.
 *
 * @param {Record<string, any>} params
 * @param {string} path
 * @param {unknown} value
 * @returns {Record<string, any>}
 */
function rewriteSlot(params, path, value) {
  /** @type {Slot | undefined} */
  let found
  walkBindings(params, (candidate, _binding, placement, slot) => {
    if (candidate === path && placement !== 'nested') found = slot
  })
  return found === undefined ? params : withSlotValue(params, found, value)
}

/**
 * A record's params with **every** binding replaced by the value its row used — a deep copy
 * (`TODO/FIND-core-078`). What Save to library writes: a saved part carries no variables, so a
 * bound field becomes the number on screen, and a measuring formula the value it had **at that
 * row** (`document.boundValuesOf`), not its end-of-log value. A binding with no value (it does
 * not resolve) is left as it is, for the part's own rebuild check to refuse by name.
 *
 * @param {WarpDocument} document
 * @param {OpRecord} record
 * @returns {Record<string, any>}
 */
export function literalParamsOf(document, record) {
  /** @type {Record<string, any>} */
  let params = JSON.parse(JSON.stringify(record.params ?? {}))
  const bindings = bindingsOf(record)
  if (bindings.length === 0 || record.id === undefined) return params
  const used = document.boundValuesOf(record.id) ?? {}
  for (const { path } of bindings) {
    if (Object.hasOwn(used, path)) params = rewriteSlot(params, path, used[path])
  }
  return params
}

/**
 * A stored formula's text with its tree rewritten (`formula.js`'s `rewriteFormula`): renames,
 * keep-values deletes. Text that does not parse is left exactly as it is.
 *
 * @param {string} text
 * @param {import('./formula.js').FormulaRewrite} rewrite
 * @returns {string}
 */
function rewriteFormulaText(text, rewrite) {
  try {
    return printFormula(rewriteFormula(parseFormula(text), rewrite))
  } catch (error) {
    formulaMessage(error)
    return text
  }
}

// --- formulas (`TODO/FIND-core-078`) ------------------------------------------------------

/**
 * A formula definition as a command takes it: `formula` in the form people type (`Base.width`,
 * `[Cube 1].height`) or the stored form (`#cube-a1-3.width`).
 *
 * @typedef {object} FormulaDefinition
 * @property {string} name
 * @property {string} formula
 * @property {string} [label]
 * @property {string} [description]
 * @property {'mm' | 'deg' | ''} [unit]
 * @property {number} [min]
 * @property {number} [max]
 */

/**
 * The stored form of a typed formula, refused by name — `formula.js`'s `formulaToStored`
 * against the document's bodies.
 *
 * @param {WarpDocument} document
 * @param {unknown} text
 * @returns {string}
 * @throws {VariableError}
 */
function storedFormulaOf(document, text) {
  if (typeof text !== 'string') throw new VariableError(`a formula must be text, got ${typeof text}`)
  if (text.length > FORMULA_LIMITS.maxLength) {
    throw new VariableError(`a formula is at most ${FORMULA_LIMITS.maxLength} characters long (this one is ${text.length})`)
  }
  try {
    return formulaToStored(text, document.formulaLookup())
  } catch (error) {
    throw new VariableError(formulaMessage(error))
  }
}

/**
 * A formula variable as the table would hold it with `record` added (or replacing the record
 * of the same id), and the table itself — what every formula command checks before writing.
 *
 * @param {WarpDocument} document
 * @param {OpRecord} record
 * @returns {{ variable: Variable, table: Map<string, Variable> }}
 * @throws {VariableError} When the formula cannot be used — at the end of the log, for one
 *   that measures parts.
 */
function previewFormula(document, record) {
  const activeCount = document.rollbackAt() ?? document.entries.length
  const active = document.entries.slice(0, activeCount)
  const at = active.findIndex((entry) => entry.record.id === record.id)
  const entries = at === -1 ? [...active, { record, origin: 'local' }] : active.map((entry, index) => (index === at ? { ...entry, record } : entry))
  const { variables } = readVariables(entries)
  const name = /** @type {string} */ (record.params?.name)
  const variable = variables.get(name)
  if (variable === undefined || variable.id !== record.id) throw new VariableError(`a variable named "${name}" is already defined`)
  const outcome = formulaValuesAt([name], variables, { read: document.formulaReadAt(null) }).get(name)
  if (outcome !== undefined && 'error' in outcome) throw new VariableError(`formula "${name}" can't be used: ${outcome.error}`)
  return { variable, table: variables }
}

/**
 * Validate a formula definition against the document and build its `var.derive` record.
 *
 * @param {WarpDocument} document
 * @param {FormulaDefinition} definition
 * @returns {{ record: OpRecord, table: Map<string, Variable> }}
 * @throws {VariableError}
 */
function newFormulaRecord(document, definition) {
  if (!isPlainObject(definition)) throw new VariableError('a formula definition must be an object')
  const nameError = variableNameError(definition.name)
  if (nameError !== null) throw new VariableError(nameError)
  const table = tableOf(document)
  if (table.has(definition.name)) throw new VariableError(`a variable named "${definition.name}" is already defined`)
  if (table.size >= VARIABLE_LIMITS.maxVariables) {
    throw new VariableError(`a project holds at most ${VARIABLE_LIMITS.maxVariables} variables`)
  }
  /** @type {Record<string, any>} */
  const params = JSON.parse(JSON.stringify({ ...definition, formula: storedFormulaOf(document, definition.formula) }))
  const problem = formulaDefinitionError(params)
  if (problem !== null) throw new VariableError(problem)
  const record = { id: document.nextId('var'), op: FORMULA_OP, params }
  return { record, table: previewFormula(document, record).table }
}

/**
 * Define a formula variable — one appended `var.derive` record, one Undo step. Refused, with
 * nothing written, when the formula cannot be used (a syntax or type error, a loop, a body
 * name two bodies share, a part a body does not have, a value outside its own range).
 *
 * @param {WarpDocument} document
 * @param {FormulaDefinition} definition
 * @param {TransactionOptions} transaction
 * @returns {{ record: OpRecord, scene: import('./replay.js').Scene }}
 * @throws {VariableError}
 */
export function defineFormula(document, definition, transaction) {
  const { record } = newFormulaRecord(document, definition)
  return document.append(record, labelled(transaction, `Calculate ${definition.name}`))
}

/**
 * The revision {@link setFormula} commits — what an impact check previews.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {string} formula As typed, or stored.
 * @returns {RecordRevision | null} `null` when the stored formula is unchanged.
 * @throws {VariableError}
 */
export function setFormulaRevision(document, name, formula) {
  const variable = requireVariable(document, name)
  if (!isFormula(variable)) throw new VariableError(`"${name}" is a value, not a formula — change it with setVariable`)
  const record = requireRecord(document, variable.id)
  const stored = storedFormulaOf(document, formula)
  if (record.params?.formula === stored) return null
  const next = { ...record, params: { ...record.params, formula: stored } }
  previewFormula(document, next)
  return { id: variable.id, record: next }
}

/**
 * Change a formula — a `reviseRecords` on its one record, so every bound param takes the new
 * value in **one** re-fold and **one** Undo step. Run `dependents.js`'s impact check first.
 *
 * @param {WarpDocument} document
 * @param {string} name
 * @param {string} formula
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError}
 */
export function setFormula(document, name, formula, transaction) {
  const revision = setFormulaRevision(document, name, formula)
  if (revision === null) return { scene: document.scene }
  return document.reviseRecords([revision], labelled(transaction, `Change formula ${name}`))
}

/**
 * Create a formula **and** bind one slot to it as **one** Undo step — "New formula from this
 * value…", the shape of {@link bindParamToNewVariable}.
 *
 * @param {WarpDocument} document
 * @param {string} recordId
 * @param {string} path
 * @param {FormulaDefinition} definition
 * @param {TransactionOptions} transaction
 * @returns {{ scene: import('./replay.js').Scene }}
 * @throws {VariableError} Nothing is written in that case.
 */
export function bindParamToNewFormula(document, recordId, path, definition, transaction) {
  const { record, table } = newFormulaRecord(document, definition)
  const { revision, subject } = bindRevisionOf(document, recordId, path, definition.name, table)
  return document.reviseRecords([revision], labelled(transaction, `Calculate ${definition.name} and bind ${subject} ${path}`), {
    append: [record],
  })
}

/**
 * Work a formula out **without writing anything** — what a preview line or an agent checking
 * its sum asks. `at` is a record id to read as of that row (the bodies just above it); omitted,
 * the end of the active log.
 *
 * @param {WarpDocument} document
 * @param {string} text As typed, or stored.
 * @param {{ at?: string }} [options]
 * @returns {{ value: number, stored: string, reads: FormulaInputs }}
 * @throws {VariableError} With the formula's own named error, or for an `at` that is no step.
 */
export function evaluateFormulaIn(document, text, options = {}) {
  const stored = storedFormulaOf(document, text)
  if (options.at !== undefined) requireRecord(document, options.at)
  try {
    const tree = parseFormula(stored)
    const table = tableOf(document)
    checkFormula(tree, table)
    const references = formulaReferences(tree)
    const read = document.formulaReadAt(options.at ?? null)
    const values = formulaValuesAt(references.variables, table, { read })
    /** @type {Map<string, import('./formula.js').FormulaVariable>} */
    const variables = new Map()
    for (const name of references.variables) {
      const outcome = values.get(name)
      const entry = outcome !== undefined ? asFormulaVariable(outcome) : table.get(name)
      if (entry !== undefined) variables.set(name, entry)
    }
    const value = evaluateFormula(tree, { variables, read })
    return { value, stored, reads: inputsOfTree(document, tree) }
  } catch (error) {
    throw new VariableError(formulaMessage(error))
  }
}

/**
 * What a formula reads: the variables it names, and each part reading with the body's lineage-root
 * id and its current name (`null` for a body that no longer exists).
 *
 * @typedef {object} FormulaInputs
 * @property {string[]} variables
 * @property {{ bodyId: string, body: string | null, part: string | null, quantity: string }[]} parts
 */

/**
 * What a stored formula reads (`TODO/FIND-core-078`) — what an agent's `list_variables` and
 * `define_formula` report. Text that does not parse reads nothing.
 *
 * @param {WarpDocument} document
 * @param {string} stored
 * @returns {FormulaInputs}
 */
export function formulaInputsOf(document, stored) {
  try {
    return inputsOfTree(document, parseFormula(stored))
  } catch (error) {
    formulaMessage(error)
    return { variables: [], parts: [] }
  }
}

/**
 * @param {WarpDocument} document
 * @param {import('./formula.js').FormulaNode} tree A stored formula's tree (bodies by `#id`).
 * @returns {FormulaInputs}
 */
function inputsOfTree(document, tree) {
  const lookup = document.formulaLookup()
  const { variables, reads } = formulaReferences(tree)
  return {
    variables,
    parts: reads.map((reading) => ({
      bodyId: reading.body.text,
      body: reading.body.kind === 'id' ? lookup.nameOf(reading.body.text) : reading.body.text,
      part: reading.part,
      quantity: reading.quantity,
    })),
  }
}

/**
 * A formula variable's text as a person reads it: body ids swapped for current names, in
 * brackets where needed (`formula.js`'s `formulaToDisplay`). Stored text that does not parse
 * is shown as it is.
 *
 * @param {WarpDocument} document
 * @param {Pick<Variable, 'formula'>} variable
 * @returns {string}
 */
export function displayFormulaOf(document, variable) {
  const stored = variable.formula ?? ''
  try {
    return formulaToDisplay(stored, document.formulaLookup())
  } catch (error) {
    formulaMessage(error)
    return stored
  }
}

/**
 * The formulas that measure one body — directly, or through another formula — and what binds
 * each, for the delete path's dependents list (`TODO/FIND-core-078`). Formula reads are kept
 * out of `referencedIdsOf` on purpose: its row-order checks would pre-empt the fold's named
 * errors.
 *
 * @param {WarpDocument} document
 * @param {string} rootId
 * @returns {{ name: string, recordId: string, consumers: VariableConsumer[] }[]}
 */
export function formulaReadsOf(document, rootId) {
  const table = tableOf(document)
  /** @type {Set<string>} */
  const direct = new Set()
  for (const variable of table.values()) {
    if (!isFormula(variable)) continue
    try {
      const { reads } = formulaReferences(parseFormula(/** @type {string} */ (variable.formula)))
      if (reads.some((reading) => reading.body.kind === 'id' && (document.rootOf(reading.body.text) ?? reading.body.text) === rootId)) direct.add(variable.name)
    } catch (error) {
      formulaMessage(error)
    }
  }
  /** @type {Set<string>} */
  const affected = new Set(direct)
  for (const name of direct) {
    for (const consumer of transitiveConsumersOf(document.entries, name)) if (consumer.kind === 'formula') affected.add(consumer.name)
  }
  return [...table.values()]
    .filter((variable) => affected.has(variable.name))
    .map((variable) => ({
      name: variable.name,
      recordId: variable.id,
      consumers: consumersOf(document.entries, variable.name).filter((consumer) => consumer.kind !== 'formula'),
    }))
}
