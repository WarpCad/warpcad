// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Spring washer tables for a bolted pivot (TODO/core-095): the split lock washer the owner named
 * and the disc spring offered beside it. Each table is keyed by the bolt size it fits, spelt as
 * the fastener tables spell it (`m5`), so a hinge's `boltSize` looks both up directly.
 *
 * ## `splitWasherSpecs`: DIN 127 form B (rectangular section, plain ends)
 *
 * From Westfield Fasteners' "DIN 127 B — Rectangular Section Helical Spring Washers", Table 1
 * (https://www.westfieldfasteners.co.uk/Standards/Washer-SprgRec-M.html, read 2026-11-29). DIN 127
 * is withdrawn, but suppliers still sell to it. `idMm` is the table's d1 **min** (the bore a bolt
 * of that size passes), `odMm` its d2 **max**, `thicknessMm` the section thickness s (nominal), and
 * `freeHeightMinMm`/`freeHeightMaxMm` the uncompressed height h (min/max). A tightened washer is
 * flat, so a hinge models it at `thicknessMm` and reads its free height out.
 *
 * | Size | d1 min | d2 max | s | b | h min | h max |
 * |---|---|---|---|---|---|---|
 * | M2 | 2.1 | 4.4 | 0.5 | 0.9 | 1.0 | 1.2 |
 * | M2.5 | 2.6 | 5.1 | 0.6 | 1.0 | 1.2 | 1.4 |
 * | M3 | 3.1 | 6.2 | 0.8 | 1.3 | 1.6 | 1.9 |
 * | M4 | 4.1 | 7.6 | 0.9 | 1.5 | 1.8 | 2.1 |
 * | M5 | 5.1 | 9.2 | 1.2 | 1.8 | 2.4 | 2.8 |
 * | M6 | 6.1 | 11.8 | 1.6 | 2.5 | 3.2 | 3.8 |
 * | M8 | 8.1 | 14.8 | 2.0 | 3.0 | 4.0 | 4.7 |
 * | M10 | 10.2 | 18.1 | 2.2 | 3.5 | 4.4 | 5.2 |
 * | M12 | 12.2 | 21.1 | 2.5 | 4.0 | 5.0 | 5.9 |
 *
 * ## `discSpringSpecs`: DIN 2093 series A (Belleville washers)
 *
 * DIN 2093 sizes a disc spring by its outside diameter, not by a bolt. Each bolt size here takes
 * the series A disc whose inside diameter is the next size above the bolt (Di 5.2 for M5). The
 * rows come from fasten.it's reproduction of DIN 2093 (https://fasten.it/en/norms/norm/din_2093,
 * "reproduced by permission of DIN", read 2026-11-29). That page's columns are De, Di, t, h0 (its
 * `t1`) and the free height l0 (its `h1`). The M3 row, 6 × 3.2 × 0.3, is listed there with no
 * series letter. No DIN 2093 disc has a bore small enough for M2 or M2.5, so those sizes have no
 * disc row, and a hinge asking for one is refused by name.
 *
 * | Bolt | De | Di | t | h0 | l0 |
 * |---|---|---|---|---|---|
 * | M3 | 6 | 3.2 | 0.3 | 0.15 | 0.45 |
 * | M4 | 8 | 4.2 | 0.4 | 0.2 | 0.6 |
 * | M5 | 10 | 5.2 | 0.5 | 0.25 | 0.75 |
 * | M6 | 12.5 | 6.2 | 0.7 | 0.3 | 1.0 |
 * | M8 | 16 | 8.2 | 0.9 | 0.45 | 1.25 |
 * | M10 | 20 | 10.2 | 1.1 | 0.45 | 1.55 |
 * | M12 | 25 | 12.2 | 1.5 | 0.55 | 2.05 |
 *
 * A disc spring is modelled flat too, at `thicknessMm`.
 *
 * @module core/kernel/tables/spring-washer-specs
 */

/**
 * One spring washer, in millimetres. `freeHeightMinMm` equals `freeHeightMaxMm` for a disc
 * spring, whose table gives one free height.
 *
 * @typedef {object} SpringWasherSpec
 * @property {number} idMm
 * @property {number} odMm
 * @property {number} thicknessMm The flat (compressed) thickness a hinge models.
 * @property {number} freeHeightMinMm
 * @property {number} freeHeightMaxMm
 * @property {string} standard
 */

/**
 * @param {number} idMm
 * @param {number} odMm
 * @param {number} thicknessMm
 * @param {number} freeHeightMinMm
 * @param {number} freeHeightMaxMm
 * @returns {Readonly<SpringWasherSpec>}
 */
const split = (idMm, odMm, thicknessMm, freeHeightMinMm, freeHeightMaxMm) =>
  Object.freeze({ idMm, odMm, thicknessMm, freeHeightMinMm, freeHeightMaxMm, standard: 'DIN 127 B' })

/**
 * @param {number} odMm
 * @param {number} idMm
 * @param {number} thicknessMm
 * @param {number} freeHeightMm
 * @returns {Readonly<SpringWasherSpec>}
 */
const disc = (odMm, idMm, thicknessMm, freeHeightMm) =>
  Object.freeze({ idMm, odMm, thicknessMm, freeHeightMinMm: freeHeightMm, freeHeightMaxMm: freeHeightMm, standard: 'DIN 2093' })

/**
 * DIN 127 B split lock washers, by bolt size. See the module doc.
 *
 * @type {Readonly<Record<string, Readonly<SpringWasherSpec>>>}
 */
export const splitWasherSpecs = Object.freeze({
  m2: split(2.1, 4.4, 0.5, 1.0, 1.2),
  'm2.5': split(2.6, 5.1, 0.6, 1.2, 1.4),
  m3: split(3.1, 6.2, 0.8, 1.6, 1.9),
  m4: split(4.1, 7.6, 0.9, 1.8, 2.1),
  m5: split(5.1, 9.2, 1.2, 2.4, 2.8),
  m6: split(6.1, 11.8, 1.6, 3.2, 3.8),
  m8: split(8.1, 14.8, 2.0, 4.0, 4.7),
  m10: split(10.2, 18.1, 2.2, 4.4, 5.2),
  m12: split(12.2, 21.1, 2.5, 5.0, 5.9),
})

/**
 * DIN 2093 disc springs, by the bolt size each fits. See the module doc.
 *
 * @type {Readonly<Record<string, Readonly<SpringWasherSpec>>>}
 */
export const discSpringSpecs = Object.freeze({
  m3: disc(6, 3.2, 0.3, 0.45),
  m4: disc(8, 4.2, 0.4, 0.6),
  m5: disc(10, 5.2, 0.5, 0.75),
  m6: disc(12.5, 6.2, 0.7, 1.0),
  m8: disc(16, 8.2, 0.9, 1.25),
  m10: disc(20, 10.2, 1.1, 1.55),
  m12: disc(25, 12.2, 1.5, 2.05),
})

/** The washer types `hardware.washer` builds. `plain` is ISO 7089, `washer-specs.js`. */
export const WASHER_TYPES = Object.freeze(/** @type {const} */ (['plain', 'split', 'disc']))

/** @typedef {typeof WASHER_TYPES[number]} WasherType */

/**
 * The spring washer table for a type.
 *
 * @param {'split' | 'disc'} type
 * @returns {Readonly<Record<string, Readonly<SpringWasherSpec>>>}
 */
export function springWasherTableOf(type) {
  return type === 'split' ? splitWasherSpecs : discSpringSpecs
}
