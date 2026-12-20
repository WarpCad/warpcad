// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { bytesToBase64, formatFileSize } from './byteSize.js'

describe('formatFileSize', () => {
  it('words a size on one decimal base at the boundaries', () => {
    expect(formatFileSize(0)).toBe('0 bytes')
    expect(formatFileSize(999)).toBe('999 bytes')
    expect(formatFileSize(1000)).toBe('1 KB')
    expect(formatFileSize(1024)).toBe('1 KB')
    expect(formatFileSize(999_999)).toBe('1.0 MB')
    expect(formatFileSize(1_000_000)).toBe('1.0 MB')
  })

  it('keeps the gist wording for ordinary sizes', () => {
    expect(formatFileSize(512)).toBe('512 bytes')
    expect(formatFileSize(12_400)).toBe('12 KB')
    expect(formatFileSize(1_250_000)).toBe('1.3 MB')
  })

  it('goes on to GB, and never prints a negative size', () => {
    expect(formatFileSize(2_500_000_000)).toBe('2.5 GB')
    expect(formatFileSize(-5)).toBe('0 bytes')
  })

  it('shows a tenth of a KB when asked, as the share link size does', () => {
    expect(formatFileSize(2300, { tenths: true })).toBe('2.3 KB')
    expect(formatFileSize(500, { tenths: true })).toBe('0.5 KB')
  })
})

describe('bytesToBase64', () => {
  /** @param {number} n */
  const sample = (n) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) % 256)

  it.each([
    ['empty', 0],
    ['one byte', 1],
    ['just under a chunk', 0x8000 - 1],
    ['a chunk boundary', 0x8000],
    ['one past a chunk', 0x8000 + 1],
    ['1 MB', 1_000_000],
  ])('matches Buffer for %s', (_, size) => {
    const bytes = sample(size)
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'))
  })
})
