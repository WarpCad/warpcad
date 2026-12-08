// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `set_condition` tool (`TODO/FIND-ai-060`): the Inspector's Condition row, for an agent, so one
 * project can hold a cut or a body per option (`core/condition.js`).
 *
 * For a per-option cut the condition belongs on the **boolean step alone**: switched off, it passes
 * its base through and still uses up the cutter. Conditioning the cutter too leaves any later cut in
 * the chain with nothing to build on once the option changes (`TODO/FIND-core-119`).
 *
 * Unlike the Inspector, it refuses rather than leaving a row broken, and it refuses a condition
 * that cannot be evaluated instead of writing one.
 *
 * @module ai/tools/condition
 */

import { conditionContextOf, evaluateCondition } from '../../core/condition.js'
import { ReplayRejection } from '../../core/document.js'
import { composeIntent } from '../../core/intent.js'
import { assertWriteOrigin } from './limits.js'
import { sceneSummary } from './read.js'
import { objectSchema, withRationale } from './schema.js'

/** @typedef {import('./index.js').Tool} Tool */

/** @returns {Tool} */
export function createSetConditionTool() {
  return {
    name: 'set_condition',
    description:
      'Make steps exist only for some options, e.g. { "ids": ["subtract-abcdef-1"], "when": { "var": "piModel", "in": [4] } }, or remove the condition with "when": null. ' +
      'when reads a choice or yes/no variable ({ var, in }), or a choice param of a body ({ ref, param, in }); it never reads a number. ' +
      'For a cut or a union that only some options have, give the BOOLEAN step’s id only: switched off, it leaves its first operand as it was and the other bodies stay used up. Do not also condition the cutting body, which breaks later steps. ' +
      'An id is a body id (its creation step, which covers its later moves too) or a step id from get_timeline. Build the steps first, then call this. ' +
      'get_timeline and describe_step report it. The user can undo it with Undo AI turn. ' +
      'Refused, changing nothing, for an unknown id or variable, a value the variable cannot hold, or when a step that stays would need one that is left out.',
    inputSchema: withRationale(
      objectSchema(
        {
          ids: { type: 'array', items: { type: 'string' }, description: 'The body or step ids that get the same condition.' },
          when: {
            description: 'The condition, or null to remove it.',
            anyOf: [
              objectSchema(
                {
                  var: { type: 'string', description: 'A choice or yes/no variable. Give var, or ref and param.' },
                  ref: { type: 'string', description: 'A body id whose choice param is read.' },
                  param: { type: 'string', description: 'That param’s name, e.g. "model".' },
                  in: { type: 'array', items: { anyOf: [{ type: 'number' }, { type: 'string' }, { type: 'boolean' }] }, description: 'The values for which the steps exist.' },
                },
                ['in'],
              ),
              { type: 'null' },
            ],
          },
        },
        ['ids', 'when'],
      ),
    ),
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      assertWriteOrigin(ctx.origin)
      const { document } = ctx
      const { ids, when } = input
      if (ids.length === 0) return { error: 'ids must name at least one body or step.' }
      const unknown = ids.find((/** @type {string} */ id) => document.recordOf(id) === undefined)
      if (unknown !== undefined) return { error: `There is no step "${unknown}" in this document. Body ids come from describe_scene, step ids from get_timeline.` }
      if (when !== null) {
        const verdict = evaluateCondition(when, conditionContextOf(document.entries, document.rollbackAt() ?? document.entries.length))
        if (verdict.state === 'invalid') return { error: /** @type {string} */ (verdict.reason) }
      }

      const revision = [...new Set(/** @type {string[]} */ (ids))].flatMap((id) => {
        const { when: previous, ...rest } = /** @type {import('../../core/kernel/registry.js').OpRecord} */ (document.recordOf(id))
        if (JSON.stringify(previous ?? null) === JSON.stringify(when)) return []
        return [{ id, record: when === null ? rest : { ...rest, when } }]
      })
      const done = { ids, when }
      if (revision.length === 0) return { conditioned: { ...done, unchanged: true }, scene: sceneSummary(document) }

      const intent = composeIntent(ctx.request ?? ctx.prompt?.text, input.rationale)
      try {
        document.reviseRecords(revision, {
          origin: /** @type {string} */ (ctx.origin),
          label: when === null ? 'Remove condition' : 'Set condition',
          ...(intent === undefined ? {} : { intent }),
        })
      } catch (error) {
        if (error instanceof ReplayRejection) return { error: `${error.message}. Nothing was changed.`, step: error.step.step, reason: error.step.reason }
        if (error instanceof Error) return { error: error.message.replace(/^document\.reviseRecords: /, '') }
        throw error
      }
      return { conditioned: done, scene: sceneSummary(document) }
    },
  }
}
