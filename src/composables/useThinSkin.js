// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How thick a skin the selected body's Subtract left (`TODO/FIND-ui-172`).
 *
 * Asked of the evaluation worker only for the body being looked at, so a rebuild costs nothing
 * more than it did. One answer is kept per cut solid: moving the result keeps it, and any edit
 * that rebuilds the cut asks again.
 */
import { onScopeDispose, shallowRef, watch } from 'vue'

import { createEvaluationChannel, noteWorkerLost, workerGeometryKey, workerHoldsGeometry } from '../core/kernel/evaluationClient.js'
import { packGeometry, packGeometryInSlices } from '../core/kernel/transport.js'
import { subtractBehind } from '../core/thinSkin.js'
import { useDocumentStore } from '../stores/document.js'

/** @type {WeakMap<object, number | null>} Answers by the cut solid they are about. */
const known = new WeakMap()

/** How long after a cut or a selection lands before asking, ms. */
const SETTLE_MS = 250

const nextTask = () => /** @type {Promise<void>} */ (new Promise((resolve) => setTimeout(resolve, 0)))

/**
 * @param {() => string} bodyId The selected body (its lineage root).
 * @returns {Readonly<import('vue').ShallowRef<number | null>>} Millimetres, or `null` for no note.
 */
export function useThinSkin(bodyId) {
  const documentStore = useDocumentStore()
  const thicknessMm = shallowRef(/** @type {number | null} */ (null))
  const channel = createEvaluationChannel('skin')
  /** The cut solid the note is about, so a late answer for another one is dropped. */
  let wanted = /** @type {object | null} */ (null)

  async function ask() {
    const found = subtractBehind(documentStore.raw, bodyId())
    const values = found === null ? [] : [found.resultId, ...found.operands.map((ref) => ref.id)].map((id) => documentStore.raw.scene.byId.get(id))
    const [result, ...operands] = /** @type {any[]} */ (values)
    const complete = found !== null && values.every((value) => value !== undefined)
    if (complete && result === wanted) return
    wanted = complete ? result : null
    thicknessMm.value = complete ? (known.get(result) ?? null) : null
    if (!complete || known.has(result)) return

    // The check waits its turn behind the landing: the cut's own frame and measurement come first.
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS))
    if (wanted !== result) return

    const pieces = found.operands.map((ref) => ref.pieces)
    const keys = operands.map((value) => workerGeometryKey(value))
    const whole = (/** @type {any} */ value) => packGeometry(value, { planes: true })
    const sliced = (/** @type {any} */ value) => packGeometryInSlices(value, { planes: true, yieldToEventLoop: nextTask })
    const send = async (/** @type {boolean} */ allowNamed) => {
      // TODO/core-086: an operand the worker already holds from the cut is named, so a dense one is
      // neither packed nor unioned again; the rest go a slice at a time (TODO/core-085).
      const sent = []
      for (const [index, value] of operands.entries()) sent.push(allowNamed && workerHoldsGeometry(keys[index]) ? { cached: keys[index] } : await sliced(value))
      const job = /** @type {const} */ ({ kind: 'skin', operands: sent, pieces, result: await sliced(result) })
      // For a worker that died: everything whole, built on this thread.
      const repack = () => /** @type {const} */ ({ kind: 'skin', operands: operands.map(whole), pieces, result: whole(result) })
      return channel.request(job, { transfer: true, repack })
    }
    let outcome = await send(true)
    if (!outcome.superseded && outcome.result.kind === 'skin' && outcome.result.missing !== undefined) {
      noteWorkerLost(outcome.result.missing)
      outcome = await send(false)
    }
    if (outcome.superseded || outcome.result.kind !== 'skin') return
    if (outcome.result.error !== undefined) console.error('thin-skin check failed', outcome.result.error)
    const answer = outcome.result.skinMm ?? null
    known.set(result, answer)
    if (wanted === result) thicknessMm.value = answer
  }

  watch(
    [bodyId, () => documentStore.version],
    () => {
      ask().catch((error) => console.error('thin-skin check failed', error))
    },
    { immediate: true }
  )
  onScopeDispose(() => {
    wanted = null
  })

  return thicknessMm
}
