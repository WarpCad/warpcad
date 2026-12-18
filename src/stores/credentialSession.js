// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The credential half of a share store, once (`TODO/ui-187`). `stores/gist.js` and
 * `stores/snippet.js` each held a copy of this code; a credential fix had to be made in both. What
 * differs between the services is passed in; what must never differ is here:
 *
 * - **The token lives in this closure and nowhere else**: not in a `ref`, not in a getter, not in
 *   anything returned except {@link CredentialSession.token}, which only the store's `authorized()`
 *   calls, per request. Not in dev-tools, a Pinia plugin or an error report.
 * - `connect(candidate)` trims, validates **before** storing anything, and reports a token the
 *   browser would not store as a `storage` failure, not as connected.
 * - `start()` restores a stored record **without touching the network**, once; a `connect` that
 *   finishes while the read is in flight wins.
 * - `disconnect()` forgets the token in memory and **really deletes** the stored record.
 * - A failure carries fixed wording from the service's messages, never the input or the provider's text.
 *
 * @module stores/credentialSession
 */

import { isWellFormedToken } from '../storage/hostedBackend.js'

/**
 * @template Info
 * @typedef {object} CredentialSessionOptions
 * @property {import('../storage/tokenStorage.js').CredentialStore} credentials
 * @property {string} key The stored record's key (`GIST_CREDENTIAL_KEY`…): one per service.
 * @property {(token: string) => Promise<Info>} validate The service's probe. Throws on a token it refuses.
 * @property {(info: Info) => Record<string, unknown>} recordOf The record to store besides the token.
 * @property {(record: Record<string, any>) => boolean} accept Take the non-secret fields of a stored
 *   record into the store's state; `false` when the record is not one of this service's.
 * @property {() => void} reset Clear the store's non-secret state.
 * @property {(error: unknown) => { ok: false, kind: string, message: string }} failureOf A probe failure as fixed wording.
 * @property {() => { ok: false, kind: string, message: string }} storageFailure The browser would not store it.
 * @property {(failure: { ok: false, kind: string, message: string } | null) => void} noteFailure Told the
 *   outcome of every connect (`null` after a success) and of a disconnect.
 */

/**
 * @typedef {object} CredentialSession
 * @property {() => Promise<void>} start
 * @property {(candidate: unknown) => Promise<{ ok: true, info: any } | { ok: false, kind: string, message: string }>} connect
 * @property {() => Promise<void>} disconnect
 * @property {() => string} token The held token, `''` when not connected. For per-request use only; never store it.
 */

/**
 * @template Info
 * @param {CredentialSessionOptions<Info>} options
 * @returns {CredentialSession}
 */
export function createCredentialSession(options) {
  const { credentials, key, validate, recordOf, accept, reset, failureOf, storageFailure, noteFailure } = options

  let token = ''
  let started = false
  /** @type {Promise<void> | null} */
  let startPromise = null

  /** @param {Record<string, any> | null} record */
  function adopt(record) {
    if (record === null || !isWellFormedToken(record.token) || !accept(record)) return false
    token = record.token
    return true
  }

  function start() {
    if (started && startPromise !== null) return startPromise
    started = true
    startPromise = (async () => {
      const record = await credentials.read(key)
      // A connect that finished while this read was in flight wins.
      if (token === '') adopt(record)
    })()
    return startPromise
  }

  /** @param {unknown} candidate */
  async function connect(candidate) {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : ''
    /** @type {Info} */
    let info
    try {
      info = await validate(trimmed)
    } catch (error) {
      const failure = failureOf(error)
      noteFailure(failure)
      return failure
    }
    const record = { token: trimmed, ...recordOf(info) }
    try {
      await credentials.write(key, record)
    } catch {
      const failure = storageFailure()
      noteFailure(failure)
      return failure
    }
    started = true
    startPromise ??= Promise.resolve()
    adopt(record)
    noteFailure(null)
    return { ok: /** @type {const} */ (true), info }
  }

  async function disconnect() {
    token = ''
    reset()
    noteFailure(null)
    await credentials.clear(key)
  }

  return { start, connect, disconnect, token: () => token }
}
