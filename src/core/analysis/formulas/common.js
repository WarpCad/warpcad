// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The shape every hand formula returns (`TODO/FIND-core-137`), and the input checks they share.
 *
 * A formula returns either a {@link FormulaResult}: its name, its equation, its source, every
 * input echoed with its unit, the result (each value's unit in its key, `stressMPa`), and its
 * validity (the limits it was derived under, what of this call falls outside them, and what it
 * assumes); or a {@link FormulaRefusal} with one sentence a person can act on. A result never
 * holds `NaN` or `Infinity`: a non-finite input is echoed as `null`, and a computation that
 * overflows becomes a refusal.
 *
 * Units are N, mm, MPa throughout (`docs/decisions/3d-print-analysis.md`, Physics). Every input's
 * name ends in its unit (`lengthMm`, `loadN`, `modulusMPa`, `tipMassG`), or is a count (`teeth`)
 * or a ratio echoed with the unit `1`.
 *
 * Framework-free and DOM-free (CLAUDE.md, Project Structure).
 *
 * @module core/analysis/formulas/common
 */

/**
 * A number and its unit. `value` is `null` only when the input given was not a finite number.
 *
 * @typedef {object} Quantity
 * @property {number | null} value
 * @property {string} unit `mm`, `mm²`, `mm⁴`, `N`, `N/mm`, `N·mm`, `MPa`, `g`, `°`, `count`, or `1` for a ratio.
 */

/**
 * @typedef {object} Validity
 * @property {boolean} inRange Every input lies inside the limits below.
 * @property {string[]} limits The conditions the formula was derived under, always stated.
 * @property {string[]} flags What of this call falls outside them, and what was done (clamped, or kept and flagged).
 * @property {string[]} assumptions What the result takes for granted.
 */

/**
 * @template R
 * @typedef {object} FormulaResult
 * @property {true} ok
 * @property {string} formula The formula's name.
 * @property {string} equation As written in the source.
 * @property {string} source Where it comes from.
 * @property {Record<string, Quantity>} inputs
 * @property {R} result
 * @property {Validity} validity
 */

/**
 * @typedef {object} FormulaRefusal
 * @property {false} ok
 * @property {string} reason One sentence a person can act on.
 * @property {string} formula
 * @property {Record<string, Quantity>} inputs
 */

/**
 * Echo inputs with their units, a non-finite number as `null`.
 *
 * @param {Record<string, [unknown, string]>} entries name → [value, unit]
 * @returns {Record<string, Quantity>}
 */
export function echoInputs(entries) {
  /** @type {Record<string, Quantity>} */
  const out = {}
  for (const [name, [value, unit]] of Object.entries(entries)) {
    if (value === undefined) continue
    out[name] = { value: typeof value === 'number' && Number.isFinite(value) ? value : null, unit }
  }
  return out
}

/**
 * @param {string} formula
 * @param {Record<string, Quantity>} inputs
 * @param {string} reason
 * @returns {FormulaRefusal}
 */
export function refuse(formula, inputs, reason) {
  return { ok: false, reason, formula, inputs }
}

/**
 * The reason a value is not a finite number greater than zero, or `null` when it is.
 *
 * @param {unknown} value
 * @param {string} what How the reason names it ("The length", "The load").
 * @param {string} unit
 * @returns {string | null}
 */
export function notPositive(value, what, unit) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${what} must be a finite number, in ${unit}.`
  if (value <= 0) return `${what} must be greater than zero, in ${unit}; got ${value}.`
  return null
}

/**
 * The reason a value is not a finite number of zero or more, or `null` when it is.
 *
 * @param {unknown} value
 * @param {string} what
 * @param {string} unit
 * @returns {string | null}
 */
export function negative(value, what, unit) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${what} must be a finite number, in ${unit}.`
  if (value < 0) return `${what} cannot be negative, in ${unit}; got ${value}.`
  return null
}

/**
 * The first reason in the list, or `null` when every check passed.
 *
 * @param {(string | null)[]} reasons
 * @returns {string | null}
 */
export function firstReason(reasons) {
  for (const reason of reasons) if (reason) return reason
  return null
}

/**
 * Wrap a computed result, refusing it if any number in it is not finite (an overflow from
 * extreme but finite inputs).
 *
 * @template {Record<string, unknown>} R
 * @param {{ formula: string, equation: string, source: string, inputs: Record<string, Quantity>, result: R,
 *   limits: string[], flags?: string[], assumptions?: string[] }} parts
 * @returns {FormulaResult<R> | FormulaRefusal}
 */
export function finish(parts) {
  const { formula, equation, source, inputs, result, limits, flags = [], assumptions = [] } = parts
  for (const [key, value] of Object.entries(result)) {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      return refuse(formula, inputs, `The inputs are too extreme to compute ${key}; check their sizes and units.`)
    }
  }
  return {
    ok: true,
    formula,
    equation,
    source,
    inputs,
    result,
    validity: { inRange: flags.length === 0, limits, flags, assumptions },
  }
}
