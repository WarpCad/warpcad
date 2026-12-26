// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Powers, tanh and lengths that are the same numbers in every browser (`TODO/FIND-core-169`).
 *
 * IEEE 754 fixes the result of `+`, `-`, `*`, `/` and `Math.sqrt`, and JavaScript keeps to it. It does not fix `**`,
 * `Math.tanh`, `Math.log`, `Math.hypot` or `Math.cbrt`: ECMAScript calls them "implementation-approximated", and
 * Chromium, Firefox and WebKit differ in the last digit. Where a result is only shown that does not matter. The layout
 * held to cuts multiplies such a difference to another layout in 200 steps, so its loop takes these functions from here, and
 * nothing from `Math` but `sqrt`, `abs`, `min`, `max` and the roundings.
 *
 * They are good to about 1 part in 10¹⁴, not to the last digit.
 *
 * Framework-free and worker-safe.
 *
 * @module core/analysis/topopt/sameMaths
 */

const bits = new DataView(new ArrayBuffer(8))
/** ln 2, its high part with 21 zero bits at the end so that a whole number of them is exact, and the rest. */
const LN2_HIGH = 6.93147180369123816490e-1
const LN2_LOW = 1.90821492927058770002e-10
const SQRT2 = 1.4142135623730951

/**
 * The natural logarithm.
 *
 * @param {number} x
 * @returns {number} −∞ for 0, NaN below it.
 */
export function logOf(x) {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN
  if (x === Infinity) return x
  // x = m · 2ᵏ with m near 1.
  let k = 0
  let whole = x
  if (whole < 2.2250738585072014e-308) {
    whole *= 18014398509481984 // 2⁵⁴
    k = -54
  }
  bits.setFloat64(0, whole)
  const high = bits.getUint32(0)
  k += (high >>> 20) - 1023
  bits.setUint32(0, (high & 0xfffff) | 0x3ff00000)
  let m = bits.getFloat64(0)
  if (m > SQRT2) {
    m /= 2
    k += 1
  }
  // ln m = 2 · atanh(s), s at most 0.172.
  const s = (m - 1) / (m + 1)
  const s2 = s * s
  let series = 0
  for (let n = 21; n >= 3; n -= 2) series = (series + 1 / n) * s2
  return k * LN2_HIGH + (2 * s + (2 * s * series + k * LN2_LOW))
}

/**
 * e to a power.
 *
 * @param {number} x
 * @returns {number}
 */
export function expOf(x) {
  if (!(x < 709.7)) return x !== x ? NaN : Infinity
  if (x < -745.2) return 0
  const k = Math.round(x / 0.6931471805599453)
  const r = x - k * LN2_HIGH - k * LN2_LOW
  let sum = 1
  for (let n = 14; n >= 1; n--) sum = 1 + (sum * r) / n
  // In two halves, so a result under the smallest normal number is still reached.
  const half = Math.floor(k / 2)
  return sum * twoTo(half) * twoTo(k - half)
}

/** 2 to a whole power from −1022 to 1023. @param {number} k */
function twoTo(k) {
  bits.setUint32(0, (k + 1023) << 20)
  bits.setUint32(4, 0)
  return bits.getFloat64(0)
}

/**
 * x to the power y, for x of 0 or more: a small whole power by multiplying, any other through the logarithm.
 *
 * @param {number} x
 * @param {number} y
 * @returns {number} NaN for an x below 0 with a power that is not a small whole number.
 */
export function powOf(x, y) {
  if (y === 0) return 1
  if (y > 0 && y <= 64 && y === Math.floor(y)) {
    let product = 1
    let square = x
    for (let left = y; left > 0; left >>= 1) {
      if ((left & 1) === 1) product *= square
      square *= square
    }
    return product
  }
  if (x === 0) return y > 0 ? 0 : Infinity
  return expOf(y * logOf(x))
}

/**
 * The hyperbolic tangent.
 *
 * @param {number} x
 * @returns {number}
 */
export function tanhOf(x) {
  const size = Math.abs(x)
  // Past here it rounds to 1.
  if (size > 20) return x < 0 ? -1 : 1
  let t
  if (size < 0.1) {
    // Near 0 the exponentials cancel. The continued fraction does not.
    const x2 = size * size
    t = size / (1 + x2 / (3 + x2 / (5 + x2 / (7 + x2 / (9 + x2 / 11)))))
  } else {
    t = 1 - 2 / (expOf(2 * size) + 1)
  }
  return x < 0 ? -t : t
}

/**
 * The length of a vector, whose components are far from the ends of a double's range.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {number}
 */
export const lengthOf = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z)
