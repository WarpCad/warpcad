// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createDocument } from './document.js'
import { applyMergeUndo, mergeSnapshotOf, planMergeUndo } from './mergeUndo.js'

/**
 * `TODO/ai-081`: an AI turn that hides a body (`lighten_part` hides the part it replaces) lands the
 * hide by merge, and **Undo AI turn** must show it again. A hide is a view switch, not a row, so the
 * snapshots carry the hidden switches and the plan puts back each one the merge changed — only
 * while it is still what the merge left.
 */

/** A live document with two cubes, and a fork of it seeded by merge, as the agent makes one. */
function liveAndFork() {
  const live = createDocument()
  live.append({ id: 'a-1', op: 'primitive.cuboid', name: 'A', params: { size: [10, 10, 10], center: [0, 0, 5] } }, { origin: 'local' })
  live.append({ id: 'b-1', op: 'primitive.cuboid', name: 'B', params: { size: [10, 10, 10], center: [30, 0, 5] } }, { origin: 'local' })
  const fork = createDocument()
  fork.mergeFrom(live.mergeState(), { origin: 'merge' })
  return { live, fork }
}

/**
 * Land the fork on the live document as the agent does, and return the turn's snapshots.
 *
 * @param {ReturnType<typeof createDocument>} live
 * @param {ReturnType<typeof createDocument>} fork
 */
function land(live, fork) {
  const base = mergeSnapshotOf(live)
  const landed = live.mergeFrom(fork.mergeState(), { origin: 'ai' })
  return { base, merged: mergeSnapshotOf(live), change: landed.change }
}

describe('Undo of a merge puts back the hides it changed (ai-081)', () => {
  it('the snapshot carries the hidden switches', () => {
    const { live } = liveAndFork()
    expect(mergeSnapshotOf(live).viewHidden).toEqual([])
    live.setViewHidden('a-1', { hidden: true }, { origin: 'local' })
    expect(mergeSnapshotOf(live).viewHidden).toEqual([JSON.stringify(['a-1'])])
  })

  it('a body the turn hid is shown again', () => {
    const { live, fork } = liveAndFork()
    fork.setViewHidden('a-1', { hidden: true }, { origin: 'ai' })
    fork.append({ id: 'c-1', op: 'primitive.cuboid', name: 'C', params: { size: [5, 5, 5], center: [60, 0, 2.5] } }, { origin: 'ai' })
    const turn = land(live, fork)
    expect(live.viewHidden()).toEqual({ 'a-1': { body: true } })
    const plan = planMergeUndo(turn.base, turn.merged, mergeSnapshotOf(live), turn.change)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.viewHidden).toEqual([{ bodyId: 'a-1', hidden: false }])
    applyMergeUndo(live, plan, { origin: 'ai' })
    expect(live.viewHidden()).toBeNull()
    expect(live.bodies().map((body) => body.id)).toEqual(['a-1', 'b-1'])
  })

  it('a body the turn showed is hidden again', () => {
    const { live } = liveAndFork()
    live.setViewHidden('b-1', { hidden: true }, { origin: 'local' })
    const fork = createDocument()
    fork.mergeFrom(live.mergeState(), { origin: 'merge' })
    fork.setViewHidden('b-1', { hidden: false }, { origin: 'ai' })
    fork.append({ id: 'c-1', op: 'primitive.cuboid', name: 'C', params: { size: [5, 5, 5], center: [60, 0, 2.5] } }, { origin: 'ai' })
    const turn = land(live, fork)
    expect(live.viewHidden()).toBeNull()
    const plan = planMergeUndo(turn.base, turn.merged, mergeSnapshotOf(live), turn.change)
    if (!plan.ok) throw new Error(plan.message)
    applyMergeUndo(live, plan, { origin: 'ai' })
    expect(live.viewHidden()).toEqual({ 'b-1': { body: true } })
  })

  it('a hide the person changed since the merge is theirs, and stays', () => {
    const { live, fork } = liveAndFork()
    fork.setViewHidden('a-1', { hidden: true }, { origin: 'ai' })
    fork.append({ id: 'c-1', op: 'primitive.cuboid', name: 'C', params: { size: [5, 5, 5], center: [60, 0, 2.5] } }, { origin: 'ai' })
    const turn = land(live, fork)
    live.setViewHidden('a-1', { hidden: false }, { origin: 'local' })
    live.setViewHidden('b-1', { hidden: true }, { origin: 'local' })
    const plan = planMergeUndo(turn.base, turn.merged, mergeSnapshotOf(live), turn.change)
    if (!plan.ok) throw new Error(plan.message)
    expect(plan.viewHidden).toEqual([])
    applyMergeUndo(live, plan, { origin: 'ai' })
    expect(live.viewHidden()).toEqual({ 'b-1': { body: true } })
  })

  it('a hide on a body the undo takes out is skipped, not refused', () => {
    const { live, fork } = liveAndFork()
    fork.append({ id: 'c-1', op: 'primitive.cuboid', name: 'C', params: { size: [5, 5, 5], center: [60, 0, 2.5] } }, { origin: 'ai' })
    fork.setViewHidden('c-1', { hidden: true }, { origin: 'ai' })
    const turn = land(live, fork)
    const plan = planMergeUndo(turn.base, turn.merged, mergeSnapshotOf(live), turn.change)
    if (!plan.ok) throw new Error(plan.message)
    expect(() => applyMergeUndo(live, plan, { origin: 'ai' })).not.toThrow()
    expect(live.bodies().map((body) => body.id)).toEqual(['a-1', 'b-1'])
  })

  it('a plan without view switches (an older caller) applies as before', () => {
    const { live, fork } = liveAndFork()
    fork.append({ id: 'c-1', op: 'primitive.cuboid', name: 'C', params: { size: [5, 5, 5], center: [60, 0, 2.5] } }, { origin: 'ai' })
    const turn = land(live, fork)
    const plan = planMergeUndo(turn.base, turn.merged, mergeSnapshotOf(live), turn.change)
    if (!plan.ok) throw new Error(plan.message)
    applyMergeUndo(live, { target: plan.target, rollbackAt: plan.rollbackAt, settings: plan.settings }, { origin: 'merge' })
    expect(live.bodies().map((body) => body.id)).toEqual(['a-1', 'b-1'])
  })
})
