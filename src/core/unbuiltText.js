// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the app says when the open project has steps this build can't build (`TODO/core-204`): how
 * many, what the model or the file is missing, and which steps, by History number and label. The
 * reason for each is on its History row. Framework-free.
 *
 * @module core/unbuiltText
 */

import { buildNameIndex, describeRow, ROW_NAME_LIMIT } from './timelineLabel.js'

/** How many steps the sentence names before it counts the rest. */
const NAMED_STEPS = 3

/** What follows the count, for one step and for several. */
const CONSEQUENCES = Object.freeze({
  open: ['so the model is shown without it', 'so the model is shown without them'],
  export: ["so the exported file won't include it", "so the exported file won't include them"],
})

/**
 * @param {Pick<import('./document.js').WarpDocument, 'unbuiltSteps' | 'recordOf' | 'records'>} document
 * @param {'open' | 'export'} subject What the reader is looking at: the model, or a file to be written.
 * @returns {string} One sentence, or `''` when every step is built. Labels are document text.
 */
export function describeUnbuilt(document, subject) {
  const steps = document.unbuiltSteps()
  if (steps.length === 0) return ''
  const names = buildNameIndex(document.records)
  const named = steps.slice(0, NAMED_STEPS).map((step) => {
    const label = step.id === '' ? step.label : describeRow(document.recordOf(step.id), names, { maxNames: ROW_NAME_LIMIT })
    return `step ${step.step} (${label})`
  })
  const more = steps.length - named.length
  const list = more > 0 ? `${named.join(', ')} and ${more} more` : named.join(', ')
  const one = steps.length === 1
  return `${one ? '1 step' : `${steps.length} steps`} can't be built, ${CONSEQUENCES[subject][one ? 0 : 1]}: ${list}.`
}
