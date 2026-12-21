// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A `0xRRGGBB` colour as `[r, g, b]` in 0-1, by the same `/ 255` V1's `.color()` used, so a V1
 * fixture's recorded colour compares with exact equality. A spec oracle: no recipe converts this way.
 *
 * @param {number} hex
 * @returns {[number, number, number]}
 */
export function hexToUnitRgb(hex) {
  return [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255]
}
