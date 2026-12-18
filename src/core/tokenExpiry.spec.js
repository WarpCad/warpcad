// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { NO_EXPIRY_TEXT, expiryText } from './tokenExpiry.js'

/** @type {string | undefined} */
let savedTz
beforeAll(() => {
  savedTz = process.env.TZ
})
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ
  else process.env.TZ = savedTz
})

describe('expiryText', () => {
  for (const tz of ['America/Los_Angeles', 'UTC', 'Pacific/Auckland']) {
    it(`reads the UTC day of a GitHub time in ${tz}`, () => {
      process.env.TZ = tz
      expect(expiryText('2026-11-27T02:30:00.000Z')).toBe('expires 27 Nov 2026')
      expect(expiryText('2026-11-27T23:59:00.000Z')).toBe('expires 27 Nov 2026')
    })
    it(`reads a GitLab date as that day in ${tz}`, () => {
      process.env.TZ = tz
      expect(expiryText('2027-12-01')).toBe('expires 1 Dec 2027')
    })
  }

  it('says so plainly when there is no date or it does not read', () => {
    expect(expiryText(null)).toBe(NO_EXPIRY_TEXT)
    expect(expiryText(undefined)).toBe(NO_EXPIRY_TEXT)
    expect(expiryText('')).toBe(NO_EXPIRY_TEXT)
    expect(expiryText('soon')).toBe(NO_EXPIRY_TEXT)
  })
})
