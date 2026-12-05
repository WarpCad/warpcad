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
 * ## The short link, `#/snippet/<id>` (`TODO/io-045`)
 *
 * `<host>/#/snippet/<id>` opens a **public** snippet in the Shared view, the way `#/gist/<id>` opens
 * a gist (`gistLink.js`). This is the only place that builds or parses the route. The host is
 * `io-016`'s {@link SHARE_HOST}, never `location.origin`, and the accepted shapes (a bare hash, a
 * relative `/#…`, the full link on that host) are `gistLink.js`'s own `hashOf`.
 *
 * @module core/gitlabLink
 */

import { hashOf } from './gistLink.js'
import { SHARE_HOST } from './shareLink.js'

/** The one GitLab host this app talks to. Self-managed GitLab is out of scope (the CSP names each host). */
export const GITLAB_ORIGIN = 'https://gitlab.com'

const ID_PATTERN = /^[1-9][0-9]{0,15}$/

/** The route prefix, as it appears in `location.hash`. */
export const SNIPPET_ROUTE = '#/snippet/'
/** The whole hash: the route, a valid id, at most one trailing slash, nothing else. */
const HASH_PATTERN = /^#\/snippet\/([1-9][0-9]{0,15})\/?$/
/** The route at the start of a hash, whatever follows — for "this link looks incomplete". */
const ROUTE_AT_START = /^#\/snippet\//
/** A GitLab username, as `GET /user` answers it (the rule `gitlabSnippetBackend.js` checks). */
const USERNAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,254}$/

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

/**
 * Build the short link for a snippet.
 *
 * @param {string} id A snippet id ({@link isSnippetId}).
 * @param {{ host?: string }} [options] `host` overrides {@link SHARE_HOST}, for tests and the dev host.
 * @returns {string} `<host>/#/snippet/<id>`.
 * @throws {Error} When `id` is not a snippet id. The message does not quote the value.
 */
export function snippetLink(id, options = {}) {
  if (!isSnippetId(id)) throw new Error('Not a GitLab snippet id')
  return `${options.host ?? SHARE_HOST}/${SNIPPET_ROUTE}${id}`
}

/**
 * Read a snippet id from a hash (`#/snippet/<id>`), a relative `/#/snippet/<id>`, or the full link on
 * `host`. Strict, like `parseGistHash`: whitespace, a query, an extra segment, an encoded character
 * or a bad id all give null, and a gist route is never a snippet route. Never throws.
 *
 * @param {string} text
 * @param {{ host?: string }} [options]
 * @returns {string | null}
 */
export function parseSnippetHash(text, options = {}) {
  if (typeof text !== 'string') return null
  const hash = hashOf(text, options.host ?? SHARE_HOST)
  if (hash === null) return null
  const match = HASH_PATTERN.exec(hash)
  return match !== null && isSnippetId(match[1]) ? match[1] : null
}

/**
 * Whether `text` is a `#/snippet/…` route at all, valid id or not — what boot uses to choose the
 * snippet branch (and its "this link looks incomplete" screen) over the editor.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function isSnippetLink(text) {
  if (typeof text !== 'string') return false
  const at = text.indexOf('#')
  return at !== -1 && ROUTE_AT_START.test(text.slice(at))
}

/**
 * Whether `value` is a GitLab username as this app stores one (the snippet field's `owner`).
 *
 * @param {unknown} value
 * @returns {value is string}
 */
export function isGitLabUsername(value) {
  return typeof value === 'string' && USERNAME_PATTERN.test(value)
}
