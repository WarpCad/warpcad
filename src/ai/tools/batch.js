// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one write path (`TODO/ai-002`): `create`, `operate` and `apply_records` all land
 * through {@link applySteps}, so every AI write gets the same atomicity, origin, caps
 * and error wording.
 *
 * ## `apply_records` takes steps, not raw records
 *
 * The spec names the batch tool `apply_records(records[])`. It takes a list of
 * **steps**, each one `{ create: … }` or `{ operate: … }` with the same input the
 * single tools take, rather than raw op records. Raw records would be the
 * `add_feature(op, params)` catch-all the spec forbids: a record can name any op, skip
 * the placement step, forget the `consumes` a boolean needs, or invent ids. Every record
 * a step produces is still built by `create.js`/`operate.js`, so it is the same record
 * the UI would have appended. A step names a body an earlier step of the same call made
 * as `@1`, `@2`, …, since its real id is only issued when the step is built.
 *
 * A `{ copy: … }` step (`TODO/FIND-ai-045`) is the `copy` tool's input: a create whose op and
 * params are read off a body or a part (`create.js`'s `buildCopyRecords`), so a cutter shaped
 * like a round pin and the cut it makes land together.
 *
 * ## Atomic: all or none
 *
 * `document.appendAll`'s fast path is *not* atomic across a batch (its own doc comment
 * says so: a failure part-way leaves the earlier records in). So each step is inserted
 * with `document.insertAt` at the marker (where `appendAll` would put it, rolled back
 * or not), which re-folds atomically and refuses with a row-named `ReplayRejection`.
 * The whole call runs inside `document.batch`, which puts the captured state back if
 * any step throws. A rejected call therefore leaves the entries, the marker and both
 * undo stacks exactly as they were. No new public hook in `src/core/document.js` was
 * needed.
 *
 * ## Design intent (`TODO/ai-003`)
 *
 * Every record a call appends carries the same intent: the turn's request (`ctx.request`) and
 * the call's optional one-line `rationale`, composed and capped by `src/core/intent.js`. It is
 * passed to `insertAt` on the transaction and lands on the entry beside `origin`, so the
 * records themselves are exactly what the UI would have appended. With no request, the bound
 * prompt's text stands in (`TODO/ai-031`, `./prompt.js`).
 *
 * ## `prompt` (`TODO/ai-031`)
 *
 * `apply_records` takes the user's request as `prompt`: it is bound to the call (`./prompt.js`
 * `bindPrompt`), becomes the request every record's intent is composed from, and is stored —
 * linked to every record the call made — only once the call has landed, so a refused call
 * writes no prompt either. An empty prompt, or one over the cap, refuses the call before
 * anything is built.
 *
 * ## Twists that could not be followed (`TODO/ai-096`)
 *
 * A Loft whose Twist is too large for a pair of slices joins other corners and still builds, so a
 * step that makes one says so in the result: `twistNotes`, one `{ bodyId, note }` per pair, in the
 * Slices card's words (`twistSentence`). It is read off the solid the step's own fold just built,
 * before a later step can use it up, so nothing is matched or built twice. Only the call that
 * makes a Loft says it, and these three tools are the only ones that can: `set_params` does not
 * take `slices`, and a Twist cannot be bound to a variable.
 *
 * ## Origin
 *
 * Every record is appended with `ctx.origin`, `ai` or `mcp`, never `local`, so none of it
 * reaches the user's undo stack. One AI *turn* becoming one undo unit is the agent's
 * branch-and-land (`ai-005`, decision 5), which builds on a forked document and lands it
 * with one append. This module is what runs against that fork.
 *
 * @module ai/tools/batch
 */

import { applyViewHides } from '../../core/groupMerge.js'
import { ReplayRejection } from '../../core/document.js'
import { composeIntent } from '../../core/intent.js'
import { unfollowedTwistsOf } from '../../core/kernel/registry.js'
import { twistNotes, twistSentence } from '../../sketch/profile.js'
import { buildCopyRecords, buildCreateRecords, copyInputSchema, createInputSchema, validateCreateInput } from './create.js'
import { buildOperateRecords, operateInputSchema, validateOperateInput } from './operate.js'
import { assertWriteOrigin } from './limits.js'
import { sceneSummary } from './read.js'
import { RATIONALE_PROPERTY, checkInput, objectSchema, splitRationale } from './schema.js'
import { PROMPT_PROPERTY, bindPrompt, knownIds, linkProduced } from './prompt.js'
import { preparePrompt } from '../../core/prompt.js'

/** @typedef {import('./index.js').ToolContext} ToolContext */
/** @typedef {import('../../core/kernel/registry.js').RegistryEntry} RegistryEntry */
/** @typedef {Readonly<Record<string, RegistryEntry>>} Registry */

/**
 * @typedef {{ create: import('./create.js').CreateInput } | { operate: import('./operate.js').OperateInput } | { copy: import('./create.js').CopyInput }} Step
 */

/**
 * @typedef {object} AppliedStep
 * @property {number} batchStep 1-based position in the call.
 * @property {'create' | 'operate' | 'copy'} tool
 * @property {string} bodyId The body this step made or changed.
 * @property {string[]} recordIds What it appended, in order.
 */

/** A step that could not be built or would not fold. */
class StepFailure extends Error {
  /**
   * @param {number} batchStep
   * @param {number} step The 1-based History row it would have been.
   * @param {unknown} cause
   */
  constructor(batchStep, step, cause) {
    const rejection = cause instanceof ReplayRejection ? cause : null
    const message = cause instanceof Error ? cause.message : String(cause)
    super(message)
    this.batchStep = batchStep
    this.step = rejection ? rejection.step.step : step
    this.reason = rejection ? rejection.step.reason : message
  }
}

/** A cap that stopped the turn part-way through building. */
class LimitFailure extends Error {
  /** @param {import('./limits.js').LimitHit} hit */
  constructor(hit) {
    super(hit.error)
    this.hit = hit
  }
}

/**
 * A batch reference (`@n`) to the body an earlier step of this call made.
 *
 * @param {string} id
 * @param {AppliedStep[]} applied
 * @param {number} batchStep
 * @returns {string}
 */
function resolveBatchRef(id, applied, batchStep) {
  if (!id.startsWith('@')) return id
  const n = Number(id.slice(1))
  if (!Number.isInteger(n) || n < 1 || n >= batchStep) {
    const range = batchStep === 1 ? 'the first step has no earlier step to name' : `step ${batchStep} can name @1 to @${batchStep - 1}`
    throw new Error(`"${id}" does not name an earlier step of this call — ${range}`)
  }
  return applied[n - 1].bodyId
}

/**
 * The sentences for the Loft a step has just landed, or none.
 *
 * @param {ToolContext['document']} document
 * @param {import('./create.js').BuiltStep} built
 * @returns {Array<{ bodyId: string, note: string }>}
 */
function twistNotesOf(document, built) {
  const sketch = built.records.find((record) => record.op === 'primitive.sketch')
  if (!sketch) return []
  const body = document.bodies().find((candidate) => candidate.id === built.bodyId)
  const pairs = body && unfollowedTwistsOf(body.geometry)
  const slices = /** @type {import('../../sketch/profile.js').Slice[]} */ (sketch.params?.slices)
  // The card shows the sentence under the upper slice's row, so here it has to name that slice.
  return Object.entries(twistNotes(slices, pairs)).map(([upperId, note]) => ({
    bodyId: built.bodyId,
    note: `Slice ${slices.findIndex((slice) => slice.id === upperId) + 1}: ${twistSentence(note)}`,
  }))
}

/**
 * Build and land a list of steps as one atomic append.
 *
 * @param {ToolContext} ctx
 * @param {Step[]} steps
 * @param {Registry} ops
 * @param {string} [rationale] The model's one-line reason for this call (`TODO/ai-003`).
 * @returns {Record<string, any>} `{ applied, scene }` on success, with `twistNotes` when a Loft
 *   it made could not follow a Twist; `{ error, step, reason,
 *   batchStep }` for a step that would not build; a {@link import('./limits.js').LimitHit}
 *   for a cap.
 */
export function applySteps(ctx, steps, ops, rationale) {
  const { document, origin, turn } = ctx
  const intent = composeIntent(ctx.request ?? ctx.prompt?.text, rationale)
  const transaction = intent === undefined ? { origin } : { origin, intent }
  assertWriteOrigin(origin)
  if (steps.length === 0) return { error: 'There are no steps to apply.' }
  // Every step appends at least one record, so this refuses an oversized call before
  // building anything.
  const early = turn.canAppend(steps.length)
  if (early) return early

  /** @type {AppliedStep[]} */
  const applied = []
  /** @type {Array<{ bodyId: string, note: string }>} */
  const notes = []
  let total = 0
  try {
    document.batch(() => {
      steps.forEach((step, index) => {
        const batchStep = index + 1
        const at = document.rollbackAt() ?? document.entries.length
        const tool = 'create' in step ? 'create' : 'copy' in step ? 'copy' : 'operate'
        /** @param {string} id */
        const resolve = (id) => resolveBatchRef(id, applied, batchStep)
        let built
        try {
          if ('create' in step) built = buildCreateRecords(document, step.create, ops, ctx.references)
          else if ('copy' in step) built = buildCopyRecords(document, step.copy, ops, resolve)
          else built = buildOperateRecords(document, step.operate, ops, resolve)
        } catch (error) {
          throw new StepFailure(batchStep, at + 1, error)
        }
        const hit = turn.canAppend(total + built.records.length)
        if (hit) throw new LimitFailure(hit)
        try {
          document.insertAt(at, built.records, transaction)
          applyViewHides(document, built.bodyId, built.viewHides ?? [], { origin })
        } catch (error) {
          throw new StepFailure(batchStep, at + 1, error)
        }
        total += built.records.length
        notes.push(...twistNotesOf(document, built))
        applied.push({
          batchStep,
          tool,
          bodyId: built.bodyId,
          recordIds: built.records.map((record) => /** @type {string} */ (record.id)),
        })
      })
    })
  } catch (failure) {
    if (failure instanceof LimitFailure) return failure.hit
    if (failure instanceof StepFailure) {
      return { error: failure.message, step: failure.step, reason: failure.reason, batchStep: failure.batchStep }
    }
    throw failure
  }
  turn.commitRecords(total)
  return { applied, ...(notes.length === 0 ? {} : { twistNotes: notes }), scene: sceneSummary(document) }
}

/**
 * @param {Registry} ops
 * @returns {import('./index.js').Tool}
 */
export function createApplyRecordsTool(ops) {
  const createSchema = createInputSchema(ops)
  const operateSchema = operateInputSchema(ops)
  const copySchema = copyInputSchema()
  const inputSchema = objectSchema(
    {
      steps: {
        type: 'array',
        description: 'The steps, in order. A later step names a body an earlier step made as "@1", "@2", … (1-based).',
        items: {
          anyOf: [
            objectSchema({ create: createSchema }, ['create']),
            objectSchema({ operate: operateSchema }, ['operate']),
            objectSchema({ copy: copySchema }, ['copy']),
          ],
        },
      },
      rationale: RATIONALE_PROPERTY,
      prompt: PROMPT_PROPERTY,
    },
    ['steps']
  )
  return {
    name: 'apply_records',
    description:
      'Apply several create, operate and copy steps as one atomic change: every step lands, or none does and the document is unchanged. ' +
      'Use it for anything that only makes sense whole, e.g. a part and the cut that shapes it. Returns each step’s body id and the scene afterwards. ' +
      'Pass `prompt` (the user’s words as received) to record the request with the change, if you have not called record_prompt for it.',
    inputSchema,
    validate: (input) => {
      // Anything that is not even `{ steps: [...] }` gets the generic checker's words.
      if (typeof input !== 'object' || input === null || !Array.isArray(/** @type {any} */ (input).steps)) {
        return checkInput(inputSchema, input)
      }
      const { errors: rationaleErrors } = splitRationale(input)
      if (rationaleErrors.length > 0) return rationaleErrors
      const extra = Object.keys(input).filter((key) => key !== 'steps' && key !== 'rationale' && key !== 'prompt')
      if (extra.length > 0) return [`input has unknown field ${JSON.stringify(extra[0])}`]
      const prompt = /** @type {any} */ (input).prompt
      if (prompt !== undefined && typeof prompt !== 'string') return ['input.prompt must be a string']
      /** @type {any[]} */
      const steps = /** @type {any} */ (input).steps
      /** @type {string[]} */
      const errors = []
      steps.forEach((step, index) => {
        const path = `input.steps[${index}]`
        const keys = step && typeof step === 'object' && !Array.isArray(step) ? Object.keys(step) : []
        if (keys.length !== 1 || (keys[0] !== 'create' && keys[0] !== 'operate' && keys[0] !== 'copy')) {
          errors.push(`${path} must have exactly one of "create", "operate", "copy"`)
        } else if (keys[0] === 'create') {
          errors.push(...validateCreateInput(ops, createSchema, step.create, `${path}.create`))
        } else if (keys[0] === 'copy') {
          errors.push(...checkInput(copySchema, step.copy, `${path}.copy`))
        } else {
          errors.push(...validateOperateInput(operateSchema, step.operate, `${path}.operate`))
        }
      })
      return errors.slice(0, 5)
    },
    transports: ['ai', 'mcp'],
    run: (ctx, input) => {
      if (input.prompt !== undefined) {
        const prepared = preparePrompt(input.prompt)
        if (!prepared.ok) return { error: `The prompt was not recorded, so nothing was applied: ${prepared.reason}.`, reason: prepared.reason }
        bindPrompt(ctx, prepared.text)
        const known = knownIds(ctx.document)
        // The prompt is this call's request: what its records' intent is composed from.
        const result = applySteps({ ...ctx, request: prepared.text }, input.steps, ops, input.rationale)
        if (result.error !== undefined || result.stop === true) return result
        const problem = linkProduced(ctx, known)
        const id = ctx.prompt?.id ?? null
        return {
          ...result,
          ...(id === null ? {} : { prompt: { id, text: prepared.text, truncated: prepared.truncated } }),
          ...(problem === undefined ? {} : { promptNotRecorded: problem }),
        }
      }
      return applySteps(ctx, input.steps, ops, input.rationale)
    },
  }
}
