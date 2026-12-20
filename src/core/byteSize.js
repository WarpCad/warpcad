// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Byte counts as words, and bytes as base64: the one place each is done, so the Export popover, the
 * gist limits, the share link and the storage estimate agree on what "1 KB" is (1000 bytes, as the
 * gist limits and every operating system's file manager count it) and on how a megabyte of bytes
 * becomes text. Framework-free.
 *
 * @module core/byteSize
 */

const CHUNK = 0x8000

/**
 * A size as a person would say it: `512 bytes`, `12 KB`, `1.3 MB`, `2.5 GB`. Decimal units (1 KB is
 * 1000 bytes).
 *
 * @param {number} bytes
 * @param {{ tenths?: boolean }} [options] `tenths`: always KB to a tenth below 1 MB (`2.3 KB`), as the share link size reads.
 * @returns {string}
 */
export function formatFileSize(bytes, options = {}) {
  const size = Math.max(0, bytes)
  if (options.tenths === true && size < 1_000_000) return `${(size / 1000).toFixed(1)} KB`
  if (size >= 1_000_000_000) return `${(size / 1_000_000_000).toFixed(1)} GB`
  if (size >= 999_500) return `${(size / 1_000_000).toFixed(1)} MB`
  if (size >= 1000) return `${Math.round(size / 1000)} KB`
  return `${Math.round(size)} bytes`
}

/**
 * Bytes to standard (padded) base64, in chunks: `String.fromCharCode(...bytes)` on a megabyte
 * overflows the argument limit.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function bytesToBase64(bytes) {
  let binary = ''
  for (let index = 0; index < bytes.length; index += CHUNK) {
    binary += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(index, index + CHUNK)))
  }
  return btoa(binary)
}
