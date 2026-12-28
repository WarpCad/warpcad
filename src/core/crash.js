// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Telling a fault in the program from a step the kernel refused (`TODO/core-204`). A module of its
 * own so the fold and the repeat evaluator can both ask without importing each other.
 *
 * @module core/crash
 */

/** What JavaScript throws by itself. No op refuses a step with one of these. */
const CRASHES = [TypeError, RangeError, ReferenceError, SyntaxError, EvalError, URIError]

/**
 * `TODO/core-204`: whether a caught build error is a fault in the program (a missing value, a stack
 * or an array too large) and not an op's own refusal, which is always an `Error` it wrote itself.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isCrash(error) {
  return !(error instanceof Error) || error.name === 'InternalError' || CRASHES.some((kind) => error instanceof kind)
}
