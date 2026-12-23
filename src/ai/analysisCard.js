// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a `check_strength` result (or an `analyse_stress` one, `TODO/ai-080`) looks like as a card in the Assistant (`TODO/ui-205`): a pure
 * function of the tool's result object, so the card component only lays it out. No Vue, no DOM, no
 * coordinates beyond reading the peak's point out of the result.
 *
 * The card repeats what the tool said and adds nothing: no pass mark, no verdict. The fixed
 * pressure warning is carried through word for word (`src/ai/tools/strength.js`), never reworded
 * here, so the card shows what the model was told to quote.
 *
 * @module ai/analysisCard
 */

/** @typedef {[number, number, number]} Vec3 */

/**
 * @typedef {object} CardNumber
 * @property {string} label What it is ("Peak stress").
 * @property {string} value The figure, with its unit ("16.3 MPa").
 *
 * @typedef {object} CardMargin
 * @property {string} material
 * @property {string} value The margin as a ratio, with its range ("1.2 (1.0 to 1.6)").
 *
 * @typedef {object} AnalysisCard
 * @property {string} title `Strength check`, or for an `analyse_stress` result (`TODO/ai-080`)
 *   `Stress analysis` or `Vibration analysis`.
 * @property {string} whereLead What the place is the place of: `Most stressed`, or `Moves most` for a vibration mode.
 * @property {string} bodyId The body the check was run on.
 * @property {CardNumber[]} numbers The headline figures, each with its unit.
 * @property {string} where The peak's place in words.
 * @property {CardMargin[]} margins Per material, in the recommended orientation; empty for pressure.
 * @property {string} orientation The recommended print orientation, or `''`.
 * @property {string} warning The fixed pressure warning, or `''`.
 * @property {string} loadTest The load-test line, or `''`.
 * @property {Vec3 | null} pointMm Where it is most stressed, world millimetres; `null` when the result gave none.
 * @property {string} label The marker's short label ("16.3 MPa").
 * @property {string} fieldHandle `TODO/FIND-render-012`: the handle of a result field to colour the body
 *   by (`core/analysis/resultField.js`), or `''` when the result carries none.
 */

/** @param {number} value @returns {string} Three significant figures. */
const three = (value) => String(Number(value.toPrecision(3)))

/** @param {unknown} value @returns {value is number} */
const finite = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * @param {any} result A `check_strength` result.
 * @returns {AnalysisCard | null} `null` for anything that is not a strength result.
 */
export function analysisCardOf(result) {
  const peak = result?.peak
  if (!peak || typeof peak !== 'object') return null
  /** @type {CardNumber[]} */
  const numbers = []
  let label = ''
  if (finite(result.load?.newtons)) numbers.push({ label: 'Load', value: `${three(result.load.newtons)} N` })
  if (finite(result.pressure?.megapascals)) numbers.push({ label: 'Pressure', value: `${three(result.pressure.megapascals)} MPa` })
  if (finite(peak.stressMPa)) {
    label = `${three(peak.stressMPa)} MPa`
    numbers.push({ label: 'Peak stress', value: label })
  } else if (finite(peak.strain)) {
    label = `${three(peak.strain * 100)} %`
    numbers.push({ label: 'Peak strain', value: label })
  } else if (finite(peak.frequencyHz)) {
    // `TODO/ai-080`: an analyse_stress vibration result; its field is the first mode's shape.
    label = `${three(peak.frequencyHz)} Hz`
    numbers.push({ label: 'Lowest frequency', value: label })
  } else {
    return null
  }
  const recommended = typeof result.orientation?.recommended === 'string' ? result.orientation.recommended : ''
  /** @type {CardMargin[]} */
  const margins = []
  for (const material of Array.isArray(result.materials) ? result.materials : []) {
    const row = (material?.orientations ?? []).find((/** @type {any} */ entry) => entry?.orientation === recommended) ?? material?.orientations?.[0]
    const margin = row?.margin
    if (!finite(margin?.value)) continue
    const range = finite(margin.min) && finite(margin.max) ? ` (${three(margin.min)} to ${three(margin.max)})` : ''
    margins.push({ material: String(material.name ?? material.id ?? ''), value: `${three(margin.value)}${range}` })
  }
  const at = peak.atMm
  const pointMm = Array.isArray(at) && at.length === 3 && at.every(finite) ? /** @type {Vec3} */ ([at[0], at[1], at[2]]) : null
  const vibration = finite(peak.frequencyHz) && !finite(peak.stressMPa)
  return {
    title: result.mode === 'modal' ? 'Vibration analysis' : result.mode === 'static' ? 'Stress analysis' : 'Strength check',
    whereLead: vibration ? 'Moves most' : 'Most stressed',
    bodyId: typeof result.body?.id === 'string' ? result.body.id : '',
    numbers,
    where: typeof peak.where === 'string' ? peak.where : '',
    margins,
    orientation: recommended,
    warning: typeof result.warning === 'string' ? result.warning : '',
    loadTest: typeof result.loadTest === 'string' ? result.loadTest : '',
    pointMm,
    label,
    fieldHandle: typeof result.field === 'string' ? result.field : '',
  }
}
