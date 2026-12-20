// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a person reads when a GitLab snippet call fails (`TODO/io-045`): the gist flow's pattern
 * (`gistMessages.js`) naming GitLab. One fixed sentence per failure kind and situation; **nothing
 * is ever filled in** — no server text, no token, no snippet id, no project name. Only an error's
 * `kind` is read, never its message.
 *
 * Also here: the two notes the screens show about visibility — GitLab has no unlisted snippet, so a
 * private snippet has no share link and a public one is listed for anyone to browse
 * (`docs/decisions/snippet-storage.md`).
 *
 * Framework-free.
 *
 * @module core/snippetMessages
 */

/** Why a private snippet offers no share link. */
export const PRIVATE_NO_LINK_MESSAGE =
  'Private snippets have no share link: only you can open them, signed in to GitLab. To share a link, save a new public snippet.'

/** The note beside the Public tick, once ticked. */
export const PUBLIC_SNIPPET_NOTE =
  "Public: GitLab lists public snippets for anyone to browse, including this project's notes and instructions. Saving sends the whole project to GitLab."

/** The note beside the Public tick, unticked (the default). */
export const PRIVATE_SNIPPET_NOTE =
  'Private: only you can open it, signed in to GitLab. There is no share link. Saving sends the whole project to GitLab.'

/** A rate-limited call. */
export const SNIPPET_BUSY_MESSAGE = 'GitLab is busy. Try again in a few minutes.'

/**
 * `open` — following a `#/snippet/<id>` link; `connect` — the token dialog; `publish`, `update`,
 * `stop` — the owner's three actions.
 *
 * @typedef {'open' | 'connect' | 'publish' | 'update' | 'stop'} SnippetMessageContext
 */

/**
 * `gitlabSnippetBackend.js`'s failure kinds, plus the workflow's own, with the gist flow's meanings
 * (`gistMessages.js`). `changed-again`: a **Save to snippet** that met another device's save twice
 * in one tap and stopped rather than loop; the next save merges it first.
 *
 * @typedef {import('../storage/gitlabSnippetBackend.js').SnippetFailureKind | 'unreadable' | 'invalid-link'
 *   | 'not-connected' | 'no-bodies' | 'busy' | 'already-published' | 'not-published' | 'storage'
 *   | 'different-project' | 'merge-conflict' | 'merge-unavailable' | 'merge-failed' | 'changed-again'
 *   | 'cancelled' | 'unknown'} SnippetMessageKind
 */

/** @type {readonly SnippetMessageContext[]} */
export const SNIPPET_MESSAGE_CONTEXTS = Object.freeze(['open', 'connect', 'publish', 'update', 'stop'])

/** @type {readonly SnippetMessageKind[]} */
export const SNIPPET_MESSAGE_KINDS = Object.freeze([
  'unauthorized',
  'forbidden',
  'rate-limited',
  'not-found',
  'conflict',
  'offline',
  'server',
  'malformed',
  'invalid',
  'too-many-files',
  'legacy-token',
  'empty',
  'no-project-file',
  'ambiguous',
  'too-large',
  'untrusted-host',
  'unreadable',
  'invalid-link',
  'not-connected',
  'no-bodies',
  'busy',
  'already-published',
  'not-published',
  'storage',
  'different-project',
  'merge-conflict',
  'merge-unavailable',
  'merge-failed',
  'changed-again',
  'unknown',
])

/** Stands for the sentence that names where the project is kept; {@link snippetMessage} fills it in. */
const SAFE = '{safe}'
const CANT_BE_FOUND = "This shared project can't be found."
const CANT_BE_OPENED = "This shared project can't be opened."
const GENERIC = 'Something went wrong talking to GitLab. Try again in a few minutes.'
const NOTHING_SENT = 'so nothing was sent to it.'
const LEGACY = 'This is a legacy GitLab token. Make a fine-grained token with only the Snippet permission.'

/** @type {Partial<Record<SnippetMessageKind, string>>} */
const OPEN = {
  'rate-limited': SNIPPET_BUSY_MESSAGE,
  'not-found': `${CANT_BE_FOUND} It may have been deleted, made private, or the link may be wrong.`,
  empty: `${CANT_BE_FOUND} The snippet is empty.`,
  'no-project-file': `${CANT_BE_FOUND} The snippet has no WarpCad project in it.`,
  ambiguous: `${CANT_BE_FOUND} The snippet holds more than one project and none is named project.warpcad or project.ndjson.`,
  unreadable: `${CANT_BE_OPENED} It may be damaged, or made by a newer WarpCad.`,
  malformed: `${CANT_BE_OPENED} GitLab's answer could not be read.`,
  'too-large': 'This shared project is too large to open.',
  'untrusted-host': `${CANT_BE_OPENED} It points somewhere WarpCad does not read from.`,
  'invalid-link': 'This link looks incomplete. Check that you copied all of it.',
  invalid: 'This link looks incomplete. Check that you copied all of it.',
  offline: 'No network. Check your connection and try again.',
  server: 'GitLab is having trouble right now. Try again in a few minutes.',
  forbidden: 'GitLab refused to show this shared project.',
  unauthorized: 'GitLab refused to show this shared project.',
}

/** @type {Partial<Record<SnippetMessageKind, string>>} */
const SEND = {
  unauthorized: 'GitLab rejected this token. It may have expired or been revoked. Connect again with a new token.',
  forbidden: "This token can't write snippets. Make a fine-grained token with only the Snippet permission.",
  'legacy-token': LEGACY,
  'rate-limited': SNIPPET_BUSY_MESSAGE,
  'not-found': "That snippet can't be found. It may have been deleted on GitLab.",
  conflict: 'This snippet changed while it was being saved. Save to snippet again to merge those changes.',
  unreadable: `The project in the snippet couldn't be read, ${NOTHING_SENT} It may be damaged, or made by a newer WarpCad.`,
  'different-project': `This snippet now holds a different project, ${NOTHING_SENT}`,
  'merge-conflict': "The snippet's changes were merged in, but some steps conflicted. Check them, then save again.",
  'merge-unavailable': 'The snippet has changes to merge first. Return to the latest step and let the Assistant finish, then save again.',
  'merge-failed': `The snippet's changes couldn't be merged in, ${NOTHING_SENT}`,
  'changed-again': 'Another device saved to this snippet a moment ago. Save to snippet again to merge its changes.',
  'untrusted-host': `GitLab answered with a redirect, which WarpCad does not follow, ${NOTHING_SENT}`,
  offline: `No network. ${SAFE}`,
  server: `GitLab is having trouble right now. ${SAFE}`,
  malformed: `GitLab's answer could not be read. ${SAFE}`,
  invalid: `GitLab did not accept this project. ${SAFE}`,
  'too-many-files': "This snippet would hold more than GitLab's 10 files, so nothing was sent. Delete files you don't need on GitLab, then save again.",
  'too-large': `This project is too large to save as a snippet. ${SAFE}`,
  'not-connected': 'Connect GitLab for snippets first.',
  'no-bodies': 'Add something to the project before saving it as a snippet.',
  busy: 'WarpCad is already talking to GitLab. Wait for it to finish.',
  'already-published': 'This project is already saved as a snippet. Use Save to snippet instead.',
  'not-published': 'This project is not saved as a snippet from this GitLab account.',
  storage: "This browser wouldn't store the token, so it is not connected. Check that site storage is allowed.",
}

/** @type {Partial<Record<SnippetMessageKind, string>>} */
const CONNECT = {
  invalid: 'That does not look like a GitLab token. Paste the whole token.',
  'untrusted-host': "GitLab answered with a redirect to somewhere WarpCad will not read from, so the token wasn't sent there and isn't connected.",
  offline: "No network, so the token couldn't be checked. Try again when you're online.",
  server: "GitLab is having trouble right now, so the token couldn't be checked. Try again in a few minutes.",
  malformed: "GitLab's answer could not be read, so the token couldn't be checked. Try again.",
}

/**
 * The sentence for a failure.
 *
 * @param {SnippetMessageKind} kind
 * @param {SnippetMessageContext} context
 * @param {'app' | 'browser'} [host] what the page runs in (`storage/secretPlace.js` `hostWord`), passed in: core
 *   cannot look for itself (`TODO/ui-190`).
 * @returns {string} Fixed wording, never anything passed in.
 */
export function snippetMessage(kind, context, host = 'browser') {
  const known = typeof kind === 'string' && SNIPPET_MESSAGE_KINDS.includes(kind)
  if (!known) return GENERIC
  /** @type {Partial<Record<SnippetMessageKind, string>>[]} */
  const tables = context === 'open' ? [OPEN] : context === 'connect' ? [CONNECT, SEND] : [SEND]
  if (kind === 'storage' && host === 'app') return "This app wouldn't store the token, so it is not connected."
  for (const table of tables) {
    if (Object.hasOwn(table, kind)) return /** @type {string} */ (table[kind]).replace(SAFE, `Your project is still saved in this ${host}.`)
  }
  return GENERIC
}

/** @typedef {{ ok: false, kind: SnippetMessageKind, message: string }} SnippetFailure */

/**
 * A thrown value as a failure to show: a snippet error's `kind` and the fixed sentence; anything
 * else is `unknown`. Never reads the error's message.
 *
 * @param {unknown} error
 * @param {SnippetMessageContext} context
 * @param {'app' | 'browser'} [host] as for {@link snippetMessage}
 * @returns {SnippetFailure}
 */
export function snippetFailureOf(error, context, host = 'browser') {
  const kind = /** @type {any} */ (error)?.kind
  /** @type {SnippetMessageKind} */
  const known = error instanceof Error && typeof kind === 'string' && SNIPPET_MESSAGE_KINDS.includes(/** @type {any} */ (kind))
    ? /** @type {SnippetMessageKind} */ (kind)
    : 'unknown'
  return { ok: false, kind: known, message: snippetMessage(known, context, host) }
}
