// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A link a person pasted into **File ▾ → Open link…** (`TODO/ui-191`): which of the three routes it holds, and what to
 * say when it holds none. The routes themselves are read by `shareLink.js`, `gistLink.js` and `gitlabLink.js`; this
 * only finds the link inside what was pasted, which is often the whole message **Copy link** puts on the clipboard,
 * with a line of words in front (a single-line field keeps them and drops the line break).
 *
 * The link is data: it is decoded, never navigated to. A share link carries its project, so any host is accepted, as
 * the decoder does. A gist or snippet link must be on {@link SHARE_HOST}, or have no host at all.
 *
 * Framework-free. No refusal quotes what was pasted.
 *
 * @module core/openLink
 */

import { SHARE_HOST } from './shareLink.js'

/** What the dialog says to text with no WarpCad link in it. */
export const NOT_A_LINK_MESSAGE =
  "That isn't a WarpCad link. A WarpCad link has #/share/, #/gist/ or #/snippet/ in it. Paste the whole link."

/** An optional `https://host…/` or `/` in front of one of the three routes, then everything up to a space or bracket. */
const LINK_PATTERN = /(?:https?:\/\/[^\s<>"'#]*|\/)?#\/(share|gist|snippet)\/[^\s<>"']*/
/** What a sentence or an email puts after a link; none of it can end a WarpCad link. */
const TRAILING = /[.,;:!?)\]}]+$/

/**
 * @typedef {object} PastedLink
 * @property {'share' | 'gist' | 'snippet'} kind
 * @property {string} link A full URL, `/#/…` or `#/…`, in the shapes the three decoders accept.
 */

/**
 * @param {string} text What was pasted.
 * @returns {PastedLink | null} The first WarpCad link in it, or `null`.
 */
export function findWarpCadLink(text) {
  const match = LINK_PATTERN.exec(text)
  if (match === null) return null
  const kind = /** @type {PastedLink['kind']} */ (match[1])
  const link = match[0].replace(TRAILING, '')
  if (kind !== 'share' && /^https?:/.test(link) && !link.startsWith(`${SHARE_HOST}/#`)) return null
  // `app.warpcad.com/#/…`, typed without a scheme, is left with the `/#/…` part.
  return { kind, link }
}

/**
 * The dialog's words for a share link the decoder refused, in the Shared view's own wording.
 *
 * @param {import('./shareLink.js').ShareFailure} reason
 * @returns {string}
 */
export function shareRefusal(reason) {
  if (reason === 'unsupported-version') return 'This link was made by a newer version of WarpCad. Update the app, then try again.'
  if (reason === 'too-large') return 'This link is too big to open. Ask the person who sent it to send the file instead.'
  return 'This link looks incomplete. Ask the person who sent it to send it again, or to send the file instead.'
}
