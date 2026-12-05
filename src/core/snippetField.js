// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The project's `snippet` field (`TODO/io-045`): which GitLab snippet this project is saved as,
 * beside `gistField.js`'s `gist` and following the same rules.
 *
 * `{ id, public, updatedAt, owner }`:
 *
 * - `id` — the snippet id (`gitlabLink.js`'s {@link isSnippetId}). Not a capability: GitLab has no
 *   unlisted snippet, so a private one is readable only with its owner's token;
 * - `public` — whether it was saved public (only a public snippet has a share link);
 * - `updatedAt` — the snippet's `updated_at` after this project last wrote or merged it, so **Save
 *   to snippet** knows when another device saved in between and merges that first. `null` when
 *   GitLab's answer had none (assumption A4 in `gitlabSnippetBackend.js`): the next save then reads
 *   and merges before it writes;
 * - `owner` — the GitLab username that saved it, or `null` when the token may not read its account
 *   (`validateSnippetToken`'s `username: null`). Only the owner can save to or delete a snippet, so
 *   the screens treat a field whose owner is not the connected account as "not saved from here".
 *
 * An **external fact**, not a modelling step: outside both undo stacks, merged last-writer-wins as
 * one register. In the file it is the state line's `merge.snippet` (`merge/section.js`), value and
 * stamp together, which a build that predates it ignores (an unknown section key is skipped; an
 * unknown name under `merge.registers` would refuse the file). A copy drops it (`shareCopy.js`).
 *
 * Untrusted when read from a file: {@link normalizeSnippetField} keeps only these four fields.
 *
 * Framework-free.
 *
 * @module core/snippetField
 */

import { isGitLabUsername, isSnippetId } from './gitlabLink.js'

/** GitLab's `updated_at` is an ISO 8601 time; anything longer than this is not one. */
const MAX_TIME_CHARS = 40
const TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T[0-9:.+\-Z]+$/

/**
 * @typedef {object} SnippetField
 * @property {string} id
 * @property {boolean} public
 * @property {string | null} updatedAt
 * @property {string | null} owner
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * A validated copy of a snippet field: exactly the four fields, in a fixed order.
 *
 * @param {unknown} value
 * @returns {SnippetField}
 * @throws {Error} Naming the field that is wrong; the message never quotes the value.
 */
export function normalizeSnippetField(value) {
  if (!isRecord(value)) throw new Error('snippet must be an object')
  if (!isSnippetId(value.id)) throw new Error('snippet id is not a GitLab snippet id')
  if (typeof value.public !== 'boolean') throw new Error('snippet public must be true or false')
  const updatedAt = value.updatedAt ?? null
  if (updatedAt !== null && (typeof updatedAt !== 'string' || updatedAt.length > MAX_TIME_CHARS || !TIME_PATTERN.test(updatedAt))) {
    throw new Error('snippet updatedAt is not a time')
  }
  const owner = value.owner ?? null
  if (owner !== null && !isGitLabUsername(owner)) throw new Error('snippet owner is not a GitLab username')
  return { id: value.id, public: value.public, updatedAt, owner }
}

/**
 * @param {SnippetField | null} a
 * @param {SnippetField | null} b
 * @returns {boolean}
 */
export function sameSnippetField(a, b) {
  if (a === null || b === null) return a === b
  return a.id === b.id && a.public === b.public && a.updatedAt === b.updatedAt && a.owner === b.owner
}
