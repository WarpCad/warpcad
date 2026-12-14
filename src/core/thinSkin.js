// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The document side of the thin-skin note (`TODO/FIND-ui-172`): which Subtract made a body, and
 * how the note reads. The geometry is `kernel/skin.js`'s.
 *
 * Framework-free.
 *
 * @module core/thinSkin
 */

/**
 * @typedef {object} SubtractBehind
 * @property {string} resultId The Subtract record: its value is the solid as the cut left it.
 * @property {{ id: string, pieces?: string }[]} operands The base first.
 */

/** Later steps that carry a body without reshaping it, so its skin is as thick as it was cut. */
const KEEPS_SHAPE = /^(transform|style)\./

/**
 * The Subtract a body is the result of, or `null`: its lineage starts at one and nothing since has
 * reshaped it.
 *
 * @param {Pick<import('./document.js').WarpDocument, 'lineageOf'>} document
 * @param {string} bodyId The lineage root.
 * @returns {SubtractBehind | null}
 */
export function subtractBehind(document, bodyId) {
  const [root, ...later] = document.lineageOf(bodyId)
  if (root?.op !== 'boolean.subtract' || typeof root.id !== 'string') return null
  if (!later.every((record) => KEEPS_SHAPE.test(record.op))) return null
  const operands = [root.target, ...(root.operands ?? [])]
    .filter((ref) => ref !== undefined && ref !== null)
    .map((ref) => (typeof ref === 'string' ? { id: ref } : /** @type {{ id: string, pieces?: string }} */ (ref)))
  return { resultId: root.id, operands }
}

/**
 * @param {number} thicknessMm
 * @returns {string} The note, to two decimals as the Inspector's own fields are.
 */
export function thinSkinText(thicknessMm) {
  return `This cut leaves a skin ${Number(thicknessMm.toFixed(2))} mm thick.`
}
