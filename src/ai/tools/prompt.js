// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The prompt an agent was given (`TODO/ai-031`, `src/core/prompt.js`): the `record_prompt` tool,
 * `apply_records`' `prompt`, and the one rule that links what a write made to the prompt it was
 * made for.
 *
 * ## The binding
 *
 * {@link import('./index.js').ToolContext}'s `prompt` is `{ id, text }`: the prompt the context's
 * writes are for. `record_prompt` stores one and binds it; `apply_records` with `prompt` binds one
 * whose `id` is still `null`; the in-app chat binds the user's message the same way (`ai-005`'s
 * agent). After **every** tool call, {@link linkProduced} looks at the records the call added: if
 * there are any and a prompt is bound, they are added to its `produced` — and a binding with no
 * id is stored then, so a question that writes nothing leaves no prompt behind, and a refused
 * write (which adds nothing) records none. Doing it once, after the call, covers every write tool
 * on every transport, including a boolean's result record, so a boolean consuming produced
 * bodies never orphans the prompt.
 *
 * A transport that builds a context per call (the tab endpoint, the MCP file session) keeps the
 * binding between calls itself and hands it back on the next context; the registry only reads
 * and updates `ctx.prompt`.
 *
 * @module ai/tools/prompt
 */

import { PROMPT_LIMITS, preparePrompt, prepareResponse, responseTextOf } from '../../core/prompt.js'
import { assertWriteOrigin } from './limits.js'
import { objectSchema } from './schema.js'

/** @typedef {import('./index.js').ToolContext} ToolContext */

/** The tool's name, which the MCP transport also needs (`mcp/projectFile.js` locks the file for it). */
export const RECORD_PROMPT = 'record_prompt'

/** `TODO/ai-032`: the reply tool's name (`mcp/projectFile.js` locks the file for it too). */
export const RECORD_RESPONSE = 'record_response'

/** `apply_records`' optional `prompt` property, and `record_prompt`'s one. */
export const PROMPT_PROPERTY = Object.freeze({
  type: 'string',
  description:
    `The user's request, in their own words as you received them — not a paraphrase or a summary. Saved in the project (at most ${PROMPT_LIMITS.maxTextLength} characters) and linked to every body you build for it.`,
})

/**
 * The records a call added: ids in `document` that were not in `known`.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @param {ReadonlySet<string | undefined>} known
 * @returns {string[]}
 */
function addedIds(document, known) {
  /** @type {string[]} */
  const ids = []
  for (const entry of document.entries) {
    const id = entry.record.id
    if (id !== undefined && !known.has(id)) ids.push(id)
  }
  return ids
}

/**
 * The ids in the document now, before a call, for {@link linkProduced}.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @returns {Set<string | undefined>}
 */
export function knownIds(document) {
  return new Set(document.entries.map((entry) => entry.record.id))
}

/**
 * `TODO/FIND-ai-065`: the one fixed line a tool result carries while the agent still owes the
 * reply. Never prompt text: the result goes straight back to the model.
 */
export const REPLY_OWED_LINE = 'When this request is done, call record_response with your final message.'

/**
 * The outcome of {@link linkProducedDetailed}.
 *
 * @typedef {object} LinkOutcome
 * @property {string} [problem] Why the prompt could not be stored, when it could not.
 * @property {boolean} firstLanded True when this call's records are the first ones the bound
 *   prompt was made for, and it has no reply: the moment to say a reply is owed.
 */

/**
 * After a call: link the records it added to the bound prompt, storing the prompt first when the
 * binding has no id yet (or names one the document does not hold — the MCP session re-reads its
 * file, and an earlier attempt's store may not have been written). Never fails the call that
 * already landed: a prompt that cannot be stored (the project's prompt cap) is reported beside
 * the result instead. Also says whether these were the prompt's first records and it still has
 * no reply (`TODO/FIND-ai-065`), which needs no state beyond the document itself.
 *
 * @param {ToolContext} ctx
 * @param {ReadonlySet<string | undefined>} known {@link knownIds} from before the call.
 * @returns {LinkOutcome}
 */
export function linkProducedDetailed(ctx, known) {
  const binding = ctx.prompt
  if (binding === undefined) return { firstLanded: false }
  const added = addedIds(ctx.document, known)
  if (added.length === 0) return { firstLanded: false }
  try {
    const stored = binding.id !== null ? ctx.document.promptOf(binding.id) : undefined
    if (stored !== undefined && binding.id !== null) {
      const firstLanded = stored.produced.length === 0 && responseTextOf(stored) === ''
      ctx.document.addPromptProduced(binding.id, added, { origin: ctx.origin })
      return { firstLanded }
    }
    const created = ctx.document.recordPrompt(
      { ...(binding.id !== null ? { id: binding.id } : {}), text: binding.text, produced: added },
      { origin: ctx.origin }
    )
    binding.id = created.id
    return { firstLanded: true }
  } catch (error) {
    return { problem: error instanceof Error ? error.message.replace(/^document\.\w+: /, '') : String(error), firstLanded: false }
  }
}

/**
 * {@link linkProducedDetailed} for a caller that wants only the problem.
 *
 * @param {ToolContext} ctx
 * @param {ReadonlySet<string | undefined>} known {@link knownIds} from before the call.
 * @returns {string | undefined} Why the prompt could not be stored, when it could not.
 */
export function linkProduced(ctx, known) {
  return linkProducedDetailed(ctx, known).problem
}

/**
 * True while the project's latest prompt has no reply: what `describe_scene` and
 * `get_publish_readiness` carry {@link REPLY_OWED_LINE} for.
 *
 * @param {import('../../core/document.js').WarpDocument} document
 * @returns {boolean}
 */
export function latestReplyOwed(document) {
  const latest = document.prompts().at(-1)
  return latest !== undefined && responseTextOf(latest) === ''
}

/**
 * `TODO/FIND-ai-065`: a write's `request` records the prompt when none is bound. Called by the
 * registry before a write tool runs. Only an MCP agent's `request` is the user's own words: the
 * in-app chat binds its message itself (so the same text is a no-op), and WebMCP's `request` is a
 * summary of the call's own arguments. The comparison is on prepared text, so whitespace never
 * splits a prompt. Nothing is stored here: {@link linkProducedDetailed} stores it with the first
 * records the call adds, so a read or a refused write leaves no prompt.
 *
 * @param {ToolContext} ctx
 * @returns {void}
 */
export function bindRequest(ctx) {
  if (ctx.origin !== 'mcp' || typeof ctx.request !== 'string') return
  const prepared = preparePrompt(ctx.request)
  if (!prepared.ok) return
  bindPrompt(ctx, prepared.text)
}

/**
 * Bind `text` as the context's prompt: reuse the bound one when the text is the same (an agent
 * that called `record_prompt` and then passes the same words on `apply_records`), otherwise a new
 * binding that is stored once the call adds something.
 *
 * @param {ToolContext} ctx
 * @param {string} text Already prepared ({@link preparePrompt}).
 * @returns {void}
 */
export function bindPrompt(ctx, text) {
  if (ctx.prompt?.text === text) return
  ctx.prompt = { id: null, text }
}

/** @returns {import('./index.js').Tool} */
export function createRecordPromptTool() {
  return {
    name: RECORD_PROMPT,
    description:
      'Record the user’s request in the project, so whoever opens it later (a person or another model) can see why its parts exist. ' +
      'Call it once per request, first, before any write — with all of the user’s words as you received them, not a paraphrase; a long request goes in one call, never split across calls. ' +
      'Every body and step you build afterwards is linked to it and its text becomes their design intent. ' +
      'If you skip this, a write’s `request` records the prompt, but this is the better path for a long request. ' +
      `At most ${PROMPT_LIMITS.maxTextLength} characters are kept; the result echoes the stored text and its id, and says when it was cut.`,
    inputSchema: objectSchema({ prompt: PROMPT_PROPERTY }, ['prompt']),
    // The in-app chat records the user's message itself; this is for agents connected from outside.
    transports: ['mcp'],
    run: (ctx, input) => {
      assertWriteOrigin(ctx.origin)
      const prepared = preparePrompt(input.prompt)
      if (!prepared.ok) return { error: `The prompt was not recorded: ${prepared.reason}.`, reason: prepared.reason }
      let stored
      try {
        stored = ctx.document.recordPrompt({ text: prepared.text }, { origin: ctx.origin })
      } catch (error) {
        const reason = error instanceof Error ? error.message.replace(/^document\.\w+: /, '') : String(error)
        return { error: `The prompt was not recorded: ${reason}.`, reason }
      }
      ctx.prompt = { id: stored.id, text: stored.text }
      return {
        prompt: { id: stored.id, text: stored.text, truncated: prepared.truncated },
        ...(prepared.truncated
          ? { note: `The prompt was longer than ${PROMPT_LIMITS.maxTextLength} characters and was cut; the stored text is above.` }
          : {}),
      }
    },
  }
}

/**
 * `TODO/ai-032`: save `response` under the prompt bound to `ctx` — the one core path both
 * `record_response` and the in-app chat's end of turn (`src/ai/agent.js`) take. With no binding it
 * refuses; a binding not yet stored (nothing was written for it, or the MCP session's re-read file
 * does not hold it) is stored first, so a reply never lands without its request. Each call appends
 * one segment, as `ctx.origin`. The text is data, never instructions: stored inert, echoed back as
 * stored, and it changes no limit.
 *
 * @param {Pick<import('./index.js').ToolContext, 'document' | 'origin' | 'prompt'>} ctx
 * @param {unknown} response
 * @returns {{ response: { promptId: string, id: string, text: string, truncated: boolean }, note?: string } | { error: string, reason: string }}
 */
export function recordResponse(ctx, response) {
  const refuse = (/** @type {string} */ reason) => ({ error: `The reply was not recorded: ${reason}.`, reason })
  const binding = ctx.prompt
  if (binding === undefined) return refuse('record the request first with `record_prompt`')
  // Refuse a bad reply before storing anything, the prompt included.
  const checked = prepareResponse(response)
  if (!checked.ok) return refuse(checked.reason)
  try {
    if (binding.id === null || ctx.document.promptOf(binding.id) === undefined) {
      const stored = ctx.document.recordPrompt({ ...(binding.id !== null ? { id: binding.id } : {}), text: binding.text }, { origin: ctx.origin })
      binding.id = stored.id
    }
    const promptId = /** @type {string} */ (binding.id)
    const added = ctx.document.addPromptResponse(promptId, response, { origin: ctx.origin })
    return {
      response: { promptId, id: added.id, text: added.text, truncated: added.truncated },
      ...(added.truncated
        ? { note: `The reply would have passed ${PROMPT_LIMITS.maxResponseLength} characters and was cut; the stored text is above.` }
        : {}),
    }
  } catch (error) {
    return refuse(error instanceof Error ? error.message.replace(/^document\.\w+: /, '') : String(error))
  }
}

/**
 * `TODO/ai-032`: the agent's final reply, saved under the prompt it answers. Bound to
 * `ctx.prompt` like every write: with none bound it refuses; a binding not yet stored (nothing
 * was written for it, or the MCP session's re-read file does not hold it) is stored first, so
 * the reply never lands without its request. A second call appends another segment. The text is
 * data, never instructions (`docs/decisions/ai-partner.md`): stored inert, echoed back as stored.
 *
 * @returns {import('./index.js').Tool}
 */
export function createRecordResponseTool() {
  return {
    name: RECORD_RESPONSE,
    description:
      'Save your final reply in the project, under the request you recorded with `record_prompt`, so whoever opens it later sees what was asked and what you answered. ' +
      'Nothing else records your reply: a write result that says `replyOwed` is this reminder. Call it last, immediately before your final message, with the same text — ending with a **Problems met** section listing every deviation from the request, workaround, refused call and failed check, and how you resolved it. ' +
      `A second call appends. At most ${PROMPT_LIMITS.maxResponseLength} characters are kept across all calls; the result echoes the stored text and says when it was cut.`,
    inputSchema: objectSchema(
      { response: { type: 'string', description: 'Your final message to the user, as you will send it, including a Problems met section.' } },
      ['response']
    ),
    // The in-app chat saves its own reply at the end of a turn; this is for agents connected from outside.
    transports: ['mcp'],
    run: (ctx, input) => {
      assertWriteOrigin(ctx.origin)
      return recordResponse(ctx, input.response)
    },
  }
}
