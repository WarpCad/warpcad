// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * GitLab snippets, as the UI sees them (`TODO/io-045`): the GitLab credential, what a save is
 * doing, and what a `#/snippet/<id>` link turned out to be. UI state and orchestration only, the
 * split `stores/gist.js` uses: the client is `src/storage/gitlabSnippetBackend.js`, the credential
 * boundary `src/storage/tokenStorage.js`, the wording `src/core/snippetMessages.js`, and the link
 * state is `stores/remoteShare.js`'s, shared with the gist store. **The snippet a project is saved
 * as lives in the document** (`document.js`'s `snippet`, `src/core/snippetField.js`), never here.
 *
 * ## The credential, `gist.js`'s rules on a third key
 *
 * - Stored under its own key, `GITLAB_SNIPPET_CREDENTIAL_KEY` (`'gitlab-snippet'`), never the gist
 *   or repository token's: each is revocable on its own.
 * - `connect(token)` validates with GitLab **before** storing anything (`validateSnippetToken`:
 *   a legacy token is refused, the write probe creates nothing).
 * - **GitLab may not say whose token it is**: a fine-grained token without the permission to read
 *   the account answers no username (`username: null`), and one that may not read itself no expiry.
 *   Both are kept as `null`; the screens read well without them. Connected means a token is held.
 * - `disconnect()` **really deletes** the stored record.
 * - **The token is never on this store**: a non-reactive closure variable, handed to the client per
 *   call ({@link authorized}). It goes only to `https://gitlab.com`, only in `PRIVATE-TOKEN` (the
 *   client's rule), and a shared link is read **without** it.
 * - `start()` restores a stored connection without touching the network.
 *
 * @module stores/snippet
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { isGitLabUsername } from '../core/gitlabLink.js'
import { snippetFailureOf, snippetMessage } from '../core/snippetMessages.js'
import * as snippetClient from '../storage/gitlabSnippetBackend.js'
import { isWellFormedToken } from '../storage/hostedBackend.js'
import { GITLAB_SNIPPET_CREDENTIAL_KEY, createCredentialStore } from '../storage/tokenStorage.js'
import { SNIPPET_PROVIDER, createLinkState } from './remoteShare.js'
import { useShareStore } from './share.js'

/** @typedef {import('../core/snippetMessages.js').SnippetMessageKind} SnippetMessageKind */
/** @typedef {import('../core/snippetMessages.js').SnippetFailure} SnippetFailure */

/**
 * The snippet client calls this store uses — `gitlabSnippetBackend.js`'s, replaced in tests.
 *
 * @typedef {object} SnippetBackend
 * @property {typeof snippetClient.validateSnippetToken} validateSnippetToken
 * @property {typeof snippetClient.createSnippet} createSnippet
 * @property {typeof snippetClient.updateSnippet} updateSnippet
 * @property {typeof snippetClient.deleteSnippet} deleteSnippet
 * @property {typeof snippetClient.readSnippet} readSnippet
 */

/**
 * @typedef {object} SnippetDependencies
 * @property {SnippetBackend} backend
 * @property {import('../storage/tokenStorage.js').CredentialStore} credentials
 */

/**
 * The calls that need the token, with the token bound in.
 *
 * @typedef {object} AuthorizedSnippetClient
 * @property {(options: Omit<Parameters<typeof snippetClient.createSnippet>[0], 'token' | 'fetch'>) => ReturnType<typeof snippetClient.createSnippet>} createSnippet
 * @property {(options: Omit<Parameters<typeof snippetClient.updateSnippet>[0], 'token' | 'fetch'>) => ReturnType<typeof snippetClient.updateSnippet>} updateSnippet
 * @property {(options: Omit<Parameters<typeof snippetClient.deleteSnippet>[0], 'token' | 'fetch'>) => ReturnType<typeof snippetClient.deleteSnippet>} deleteSnippet
 * @property {(options: { id: string }) => ReturnType<typeof snippetClient.readSnippet>} readSnippet
 *   The owner's read, with the token: the base **Save to snippet** merges.
 */

/** `idle`, or which owner action is talking to GitLab. @typedef {'idle' | 'publishing' | 'updating' | 'stopping'} SnippetPublishState */

/** @type {SnippetDependencies | null} */
let dependencies = null

/**
 * Replace the snippet boundary — for tests, which must never reach a real network, a real token or
 * a real IndexedDB. Pass `null` to go back to the real ones.
 *
 * @param {SnippetDependencies | null} next
 */
export function setSnippetDependencies(next) {
  dependencies = next
}

/** @returns {SnippetDependencies} */
function resolveDependencies() {
  dependencies ??= {
    backend: {
      validateSnippetToken: snippetClient.validateSnippetToken,
      createSnippet: snippetClient.createSnippet,
      updateSnippet: snippetClient.updateSnippet,
      deleteSnippet: snippetClient.deleteSnippet,
      readSnippet: snippetClient.readSnippet,
    },
    credentials: createCredentialStore(),
  }
  return dependencies
}

/** A stored or validated expiry date, or `null`. @param {unknown} value @returns {string | null} */
const dateOf = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null)

export const useSnippetStore = defineStore('snippet', () => {
  const deps = resolveDependencies()
  const share = useShareStore()

  /** The credential. **Closure-scoped, non-reactive, never returned.** */
  let token = ''

  /** Whether a token is held (the username alone cannot say: it may be unknown). */
  const hasToken = ref(false)
  /** The connected GitLab account, or `null` when not connected or GitLab would not say. @type {import('vue').Ref<string | null>} */
  const username = ref(/** @type {string | null} */ (null))
  /** `YYYY-MM-DD`, when GitLab said. @type {import('vue').Ref<string | null>} */
  const expiresAt = ref(/** @type {string | null} */ (null))
  const connected = computed(() => hasToken.value)

  /** @type {import('vue').Ref<SnippetPublishState>} */
  const publishState = ref(/** @type {SnippetPublishState} */ ('idle'))
  /** The last owner action's failure, `''` after a success. @type {import('vue').Ref<SnippetMessageKind | ''>} */
  const lastErrorKind = ref(/** @type {SnippetMessageKind | ''} */ (''))
  const lastErrorMessage = ref('')
  /** A save that succeeded with a caveat: `project-changed`. */
  const lastWarning = ref('')
  /** When the last save succeeded (ms since the epoch), for the status line. @type {import('vue').Ref<number | null>} */
  const lastPublishedAt = ref(/** @type {number | null} */ (null))

  const link = createLinkState(SNIPPET_PROVIDER, share)

  let started = false
  /** @type {Promise<void> | null} */
  let startPromise = null

  /** @param {Record<string, any> | null} record */
  function adopt(record) {
    if (record === null || !isWellFormedToken(record.token)) return false
    token = record.token
    hasToken.value = true
    username.value = isGitLabUsername(record.username) ? record.username : null
    expiresAt.value = dateOf(record.expiresAt)
    return true
  }

  function forget() {
    token = ''
    hasToken.value = false
    username.value = null
    expiresAt.value = null
  }

  /**
   * Restore a stored connection. No network. Idempotent.
   *
   * @returns {Promise<void>}
   */
  function start() {
    if (started && startPromise !== null) return startPromise
    started = true
    startPromise = (async () => {
      const record = await deps.credentials.read(GITLAB_SNIPPET_CREDENTIAL_KEY)
      if (token === '') adopt(record)
    })()
    return startPromise
  }

  /**
   * Validate a token with GitLab and, only if it is a fine-grained token that can write snippets,
   * store it.
   *
   * @param {string} candidate The pasted token; surrounding whitespace is dropped.
   * @returns {Promise<{ ok: true, username: string | null, expiresAt: string | null } | SnippetFailure>}
   */
  async function connect(candidate) {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : ''
    /** @type {import('../storage/gitlabSnippetBackend.js').SnippetTokenInfo} */
    let info
    try {
      info = await deps.backend.validateSnippetToken({ token: trimmed })
    } catch (error) {
      const failure = snippetFailureOf(error, 'connect')
      lastErrorKind.value = failure.kind
      lastErrorMessage.value = failure.message
      return failure
    }
    const record = { token: trimmed, username: info.username, expiresAt: info.expiresAt, tokenKind: info.tokenKind }
    try {
      await deps.credentials.write(GITLAB_SNIPPET_CREDENTIAL_KEY, record)
    } catch {
      /** @type {SnippetFailure} */
      const failure = { ok: false, kind: 'storage', message: snippetMessage('storage', 'connect') }
      lastErrorKind.value = failure.kind
      lastErrorMessage.value = failure.message
      return failure
    }
    started = true
    startPromise ??= Promise.resolve()
    adopt(record)
    lastErrorKind.value = ''
    lastErrorMessage.value = ''
    return { ok: true, username: username.value, expiresAt: expiresAt.value }
  }

  /** Forget the GitLab credential everywhere: memory and IndexedDB. Other tokens are untouched. */
  async function disconnect() {
    forget()
    lastErrorKind.value = ''
    lastErrorMessage.value = ''
    await deps.credentials.clear(GITLAB_SNIPPET_CREDENTIAL_KEY)
  }

  /**
   * The calls that need the token, bound to it — or `null` when not connected.
   *
   * @returns {AuthorizedSnippetClient | null}
   */
  function authorized() {
    if (token === '') return null
    const backend = deps.backend
    // Read at call time, so a Disconnect between handing this out and using it is honoured.
    const current = () => {
      if (token === '') throw new snippetClient.SnippetError('unauthorized', 'Not connected')
      return token
    }
    return {
      createSnippet: (options) => backend.createSnippet({ ...options, token: current() }),
      updateSnippet: (options) => backend.updateSnippet({ ...options, token: current() }),
      deleteSnippet: ({ id }) => backend.deleteSnippet({ token: current(), id }),
      readSnippet: ({ id }) => backend.readSnippet({ token: current(), id }),
    }
  }

  /**
   * Read a public snippet's project file with **no token** — the Shared view's read. Opening a
   * link needs nothing, and a connected account is not sent along.
   *
   * @param {string} id
   * @returns {ReturnType<typeof snippetClient.readSnippet>}
   */
  function readSnippet(id) {
    return deps.backend.readSnippet({ id })
  }

  /** @param {SnippetPublishState} state */
  function setPublishState(state) {
    publishState.value = state
  }

  /**
   * Record the outcome of an owner action for the screens.
   *
   * @param {{ ok: true, publishedAt?: number | null, warning?: string } | SnippetFailure} outcome
   */
  function noteOutcome(outcome) {
    if (outcome.ok) {
      lastErrorKind.value = ''
      lastErrorMessage.value = ''
      lastWarning.value = outcome.warning ?? ''
      if (outcome.publishedAt !== undefined) lastPublishedAt.value = outcome.publishedAt
    } else {
      lastErrorKind.value = outcome.kind
      lastErrorMessage.value = outcome.message
      lastWarning.value = ''
    }
  }

  return {
    username,
    expiresAt,
    connected,
    publishState,
    lastErrorKind,
    lastErrorMessage,
    lastWarning,
    lastPublishedAt,
    linkPhase: link.linkPhase,
    linkReason: link.linkReason,
    linkMessage: link.linkMessage,
    linkDescription: link.linkDescription,
    linkId: link.linkId,
    start,
    connect,
    disconnect,
    authorized,
    readSnippet,
    setPublishState,
    noteOutcome,
    beginLink: link.beginLink,
    showLink: link.showLink,
    failLink: link.failLink,
    endLink: link.endLink,
    openOwnToEdit: link.openOwnToEdit,
    makeOwnCopy: link.makeOwnCopy,
  }
})
