// SPDX-License-Identifier: AGPL-3.0-or-later
//
// A lane's `/run-todos` batch, kept as `state/batch-<lane>.json` under `.agents`: outside the lane's folders,
// so a lane session changes it only through `lane.mjs batch`, which takes fixed actions and stores their values
// as data. Owed bookkeeping (edits for the next landing to make) is carried into the next batch.

import { LaneError } from './claims.mjs'
import { readState, writeState } from './state.mjs'

/**
 * @typedef {{ lane: string, startedAt: string, size: number, capHours: number, done: string[], waiting: string[],
 *   failed: { id: string, why: string, branch: string|null }[], owed: string[], endedBecause: string|null,
 *   endedAt?: string }} Batch
 */

const ID = /^[a-z]+-\d+[a-z]?$/

/**
 * The flags each action takes, all required unless marked optional.
 * @type {Record<string, { required: string[], optional?: string[] }>}
 */
export const BATCH_ACTIONS = {
  start: { required: ['size', 'cap-hours'] },
  done: { required: ['id'] },
  waiting: { required: ['id'] },
  failed: { required: ['id', 'why'], optional: ['branch'] },
  owe: { required: ['what'] },
  paid: { required: [] },
  end: { required: ['because'] },
}

/** @param {string} lane @returns {string} */
const fileOf = (lane) => `state/batch-${lane}.json`

/**
 * @param {string} agentsDir
 * @param {string} lane
 * @returns {Batch|null}
 */
export function readBatch(agentsDir, lane) {
  return readState(agentsDir, fileOf(lane), null)
}

/**
 * Parse `<action> --name=value …` against {@link BATCH_ACTIONS}.
 * @param {string[]} args
 * @returns {{ action: string, values: Record<string, string> }}
 */
export function parseBatch(args) {
  const [action, ...rest] = args
  const spec = BATCH_ACTIONS[action]
  if (!spec) throw new LaneError(`batch takes one of: ${Object.keys(BATCH_ACTIONS).join(', ')}`)
  const allowed = [...spec.required, ...(spec.optional ?? [])]
  const values = {}
  for (const arg of rest) {
    const m = /^--([a-z-]+)=(.+)$/s.exec(arg)
    if (!m || !allowed.includes(m[1]) || m[1] in values) throw new LaneError(`batch ${action} takes ${allowed.map((n) => `--${n}=…`).join(' ') || 'no flags'}`)
    values[m[1]] = m[2]
  }
  const missing = spec.required.filter((n) => !(n in values))
  if (missing.length) throw new LaneError(`batch ${action} needs ${missing.map((n) => `--${n}=…`).join(' ')}`)
  return { action, values }
}

/**
 * Apply one action to a lane's batch. Needs the state lock.
 * @param {{ agentsDir: string, lane: string, action: string, values: Record<string, string>, now?: number }} opts
 * @returns {Batch}
 */
export function changeBatch({ agentsDir, lane, action, values, now = Date.now() }) {
  const at = new Date(now).toISOString()
  const old = readBatch(agentsDir, lane)
  const open = old && !old.endedBecause ? old : null
  if ('id' in values && !ID.test(values.id)) throw new LaneError(`not a task id: ${values.id}`)
  /** @type {Batch} */
  let next
  if (action === 'start') {
    if (open) throw new LaneError(`lane ${lane}'s batch from ${open.startedAt} is still open: end it first (batch end --because=…)`)
    const size = Number(values.size)
    const capHours = Number(values['cap-hours'])
    if (!Number.isInteger(size) || size < 1 || !(capHours > 0)) throw new LaneError('batch start needs a whole --size of 1 or more and a --cap-hours above 0')
    next = { lane, startedAt: at, size, capHours, done: [], waiting: [], failed: [], owed: old?.owed ?? [], endedBecause: null }
  } else if (action === 'owe' || action === 'paid') {
    if (!old) throw new LaneError(`lane ${lane} has no batch`)
    next = { ...old, owed: action === 'owe' ? [...old.owed, values.what] : [] }
  } else {
    if (!open) throw new LaneError(`lane ${lane} has no open batch: run batch start`)
    const { id } = values
    if (action === 'done') next = { ...open, done: [...new Set([...open.done, id])], waiting: open.waiting.filter((w) => w !== id) }
    else if (action === 'waiting') next = { ...open, waiting: [...new Set([...open.waiting, id])] }
    else if (action === 'failed') next = { ...open, failed: [...open.failed, { id, why: values.why, branch: values.branch ?? null }] }
    else next = { ...open, endedBecause: values.because, endedAt: at }
  }
  writeState(agentsDir, fileOf(lane), next)
  return next
}
