// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How a token's expiry reads on screen (`TODO/ui-187`). One formatter for every provider, so the
 * connect dialogs cannot drift apart again: the date is **the day the provider named, in UTC**,
 * whatever timezone the viewer is in. A token that expires at 02:30 UTC on 27 Nov reads
 * `27 Nov 2026` in Los Angeles too, not `26 Nov`.
 *
 * Framework-free: no Vue, no DOM.
 *
 * @module core/tokenExpiry
 */

/** What the screens say when the provider gave no date, or one that does not read. */
export const NO_EXPIRY_TEXT = 'no expiry date reported'

/**
 * `expires 27 Nov 2026`, or {@link NO_EXPIRY_TEXT}. Accepts what the two providers store: a full
 * ISO time (GitHub, `2026-11-27T14:05:00.000Z`) or a bare date (GitLab, `2027-12-01`, read as that
 * day in UTC).
 *
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function expiryText(value) {
  if (typeof value !== 'string' || value === '') return NO_EXPIRY_TEXT
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value)
  if (Number.isNaN(date.getTime())) return NO_EXPIRY_TEXT
  return `expires ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`
}
