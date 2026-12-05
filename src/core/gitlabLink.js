// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * GitLab.com snippet ids and addresses (`TODO/io-044`), as `gistLink.js` is for gists.
 *
 * A snippet id becomes a path segment on `gitlab.com`, so it is validated strictly — a positive
 * decimal integer within the safe range, written as GitLab writes it (no sign, no leading zero) —
 * and anything else is refused rather than normalised. `gitlabSnippetBackend.js` validates with
 * {@link isSnippetId} before it builds any API URL, and every page address is built here from a
 * validated id, never taken from a response (`web_url`).
 *
 * Unlike a secret gist id, a snippet id is **not** a capability: GitLab has no unlisted snippet, and
 * a private one is readable only with the owner's token (`docs/decisions/snippet-storage.md`).
 *
 * The `#/…` short-link route for snippets is `io-045`'s, not this module's yet.
 *
 * @module core/gitlabLink
 */

/** The one GitLab host this app talks to. Self-managed GitLab is out of scope (the CSP names each host). */
export const GITLAB_ORIGIN = 'https://gitlab.com'

const ID_PATTERN = /^[1-9][0-9]{0,15}$/

/**
 * Whether `value` is exactly a GitLab snippet id, as a string.
 *
 * @param {unknown} value
 * @returns {value is string}
 */
export function isSnippetId(value) {
  return typeof value === 'string' && ID_PATTERN.test(value) && Number.isSafeInteger(Number(value))
}

/**
 * The id a GitLab response gives (a JSON number, or a string), as an id string, or `null` when it is
 * not one.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function snippetIdOf(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : null
  return isSnippetId(value) ? value : null
}

/**
 * The snippet's own page on GitLab.com.
 *
 * @param {string} id A snippet id ({@link isSnippetId}).
 * @returns {string} `https://gitlab.com/-/snippets/<id>`.
 * @throws {Error} When `id` is not a snippet id. The message does not quote the value.
 */
export function snippetPageUrl(id) {
  if (!isSnippetId(id)) throw new Error('Not a GitLab snippet id')
  return `${GITLAB_ORIGIN}/-/snippets/${id}`
}
