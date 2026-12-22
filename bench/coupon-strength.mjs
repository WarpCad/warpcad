// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Turns the owner's break loads for the printed test coupons (`TODO/FIND-testing-076`) into bending
 * strengths and an across-layer factor. The procedure is `bench/fixtures/analysis-coupons.md`.
 *
 * Three-point bend of a rectangular bar of width b and height h on a span L, load F at mid-span:
 * maximum outer-fibre stress sigma = 3·F·L / (2·b·h²). Units are N and mm, so sigma is in MPa.
 * The bar is measured as printed (the break is across the bar's own 10 × 4 section), so the section
 * dimensions come from the printed bar, not the model.
 *
 * Input is a CSV with the header `material,orientation,bar,load_kg`, one row per bar broken. A row
 * with an empty load is a bar not yet broken (or one that slipped): it is counted and skipped.
 * `orientation` is `flat`, `edge` or `standing`; `material` is `PLA` or `PETG`.
 *
 * Usage: node bench/coupon-strength.mjs <breaks.csv> [--write]
 *   `--write` saves `bench/results/analysis/coupons-<date>.md`. Without any measured load the
 *   script prints that and writes nothing: it never invents a figure.
 *
 * Plain Node, no browser. Framework-free.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Standard gravity, m/s²: converts a luggage-scale reading in kg to newtons. */
export const GRAVITY = 9.80665

/** A bar counts as an outlier when its strength is this far (as a fraction) from the group median. */
export const OUTLIER_FRACTION = 0.25

/** The three print orientations the procedure names, in report order. */
export const ORIENTATIONS = /** @type {const} */ (['flat', 'edge', 'standing'])

/**
 * Three-point bending strength of a rectangular bar.
 * @param {number} loadN Break load at mid-span, N.
 * @param {number} spanMm Distance between the two supports, mm.
 * @param {number} widthMm Bar width b (across the load), mm.
 * @param {number} heightMm Bar height h (along the load), mm.
 * @returns {number} sigma in MPa, or NaN for a non-positive or non-finite input.
 */
export function bendingStrengthMpa(loadN, spanMm, widthMm, heightMm) {
  const ok = [loadN, spanMm, widthMm, heightMm].every((v) => Number.isFinite(v) && v > 0)
  if (!ok) return NaN
  return (3 * loadN * spanMm) / (2 * widthMm * heightMm * heightMm)
}

/**
 * @param {number[]} values
 * @returns {number} Median, NaN for an empty list.
 */
export function median(values) {
  if (values.length === 0) return NaN
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/**
 * @param {number[]} values
 * @returns {number} Mean, NaN for an empty list.
 */
export function mean(values) {
  return values.length === 0 ? NaN : values.reduce((a, b) => a + b, 0) / values.length
}

/**
 * Sample standard deviation (n − 1), NaN for fewer than two values.
 * @param {number[]} values
 * @returns {number}
 */
export function sampleSd(values) {
  if (values.length < 2) return NaN
  const m = mean(values)
  return Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / (values.length - 1))
}

/**
 * @typedef {object} BreakRow
 * @property {string} material
 * @property {string} orientation
 * @property {string} bar
 * @property {number | null} loadKg Luggage-scale reading at break, kg; null when blank.
 */

/**
 * Parses the break CSV. Blank lines are ignored; a blank or non-numeric load becomes null.
 * @param {string} text
 * @returns {BreakRow[]}
 */
export function parseBreaks(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '')
  if (lines.length === 0) return []
  const head = lines[0].toLowerCase().split(',').map((c) => c.trim())
  const col = (/** @type {string} */ name) => head.indexOf(name)
  const [im, io, ib, il] = ['material', 'orientation', 'bar', 'load_kg'].map(col)
  if (im < 0 || io < 0 || il < 0) throw new Error('header must be material,orientation,bar,load_kg')
  return lines.slice(1).map((line) => {
    const c = line.split(',').map((x) => x.trim())
    const load = c[il] === undefined || c[il] === '' ? NaN : Number(c[il])
    return {
      material: (c[im] ?? '').toUpperCase(),
      orientation: (c[io] ?? '').toLowerCase(),
      bar: ib >= 0 ? (c[ib] ?? '') : '',
      loadKg: Number.isFinite(load) && load > 0 ? load : null,
    }
  })
}

/**
 * @typedef {object} Group
 * @property {string} material
 * @property {string} orientation
 * @property {number} blank Rows with no usable load.
 * @property {number[]} strengthsMpa Every measured bar, in input order.
 * @property {number[]} outliers Strengths flagged as more than {@link OUTLIER_FRACTION} from the median.
 * @property {number} meanMpa Mean of the bars that are not outliers (all of them when n < 3).
 * @property {number} sdMpa Sample standard deviation of the same bars.
 * @property {number} medianMpa Median of every measured bar.
 */

/**
 * Strength per material and orientation, with the outliers named. With fewer than three bars no
 * bar is flagged: a median of one or two is not evidence against either.
 * @param {BreakRow[]} rows
 * @param {{ spanMm?: number, widthMm?: number, heightMm?: number }} [section] Measured section; defaults to the 60 mm span and 10 × 4 mm bar.
 * @returns {Group[]}
 */
export function summarise(rows, section = {}) {
  const { spanMm = 60, widthMm = 10, heightMm = 4 } = section
  /** @type {Map<string, Group>} */
  const groups = new Map()
  for (const r of rows) {
    const key = `${r.material}|${r.orientation}`
    let g = groups.get(key)
    if (!g) {
      g = { material: r.material, orientation: r.orientation, blank: 0, strengthsMpa: [], outliers: [], meanMpa: NaN, sdMpa: NaN, medianMpa: NaN }
      groups.set(key, g)
    }
    const s = r.loadKg === null ? NaN : bendingStrengthMpa(r.loadKg * GRAVITY, spanMm, widthMm, heightMm)
    if (Number.isFinite(s)) g.strengthsMpa.push(s)
    else g.blank += 1
  }
  for (const g of groups.values()) {
    g.medianMpa = median(g.strengthsMpa)
    g.outliers =
      g.strengthsMpa.length >= 3
        ? g.strengthsMpa.filter((s) => Math.abs(s - g.medianMpa) > OUTLIER_FRACTION * g.medianMpa)
        : []
    const kept = g.strengthsMpa.filter((s) => !g.outliers.includes(s))
    g.meanMpa = mean(kept)
    g.sdMpa = sampleSd(kept)
  }
  return [...groups.values()]
}

/**
 * Orientation over flat, per material, from the group means. `standing / flat` is the across-layer
 * factor the material table holds (the standing bar's outer fibre is pulled across the layers); `edge / flat`
 * is the on-edge figure, which is not an across-layer result and is reported separately.
 * @param {Group[]} groups
 * @returns {{ material: string, edgeOverFlat: number, standingOverFlat: number }[]}
 */
export function orientationRatios(groups) {
  const materials = [...new Set(groups.map((g) => g.material))]
  return materials.map((material) => {
    const mean = (/** @type {string} */ o) =>
      groups.find((g) => g.material === material && g.orientation === o)?.meanMpa ?? NaN
    const flat = mean('flat')
    return { material, edgeOverFlat: mean('edge') / flat, standingOverFlat: mean('standing') / flat }
  })
}

/**
 * @param {number} v
 * @param {number} [digits]
 * @returns {string}
 */
function fmt(v, digits = 1) {
  return Number.isFinite(v) ? v.toFixed(digits) : 'n/a'
}

/**
 * The Markdown report. Returns null when no bar has a measured load, so a caller cannot write a
 * results file out of nothing.
 * @param {Group[]} groups
 * @param {string} date ISO date.
 * @returns {string | null}
 */
export function report(groups, date) {
  if (!groups.some((g) => g.strengthsMpa.length > 0)) return null
  const lines = [
    `# Printed coupon results, ${date}`,
    '',
    'Three-point bend, sigma = 3·F·L / (2·b·h²), 60 mm span, 10 × 4 mm section. Procedure: `bench/fixtures/analysis-coupons.md`.',
    '',
    '| Material | Orientation | Bars | Blank | Mean MPa | SD MPa | Outliers (MPa) |',
    '|---|---|---|---|---|---|---|',
    ...groups.map(
      (g) =>
        `| ${g.material} | ${g.orientation} | ${g.strengthsMpa.length} | ${g.blank} | ${fmt(g.meanMpa)} | ${fmt(g.sdMpa)} | ${g.outliers.map((o) => fmt(o)).join(', ') || 'none'} |`,
    ),
    '',
    '| Material | Standing / flat (across-layer factor) | Edge / flat |',
    '|---|---|---|',
    ...orientationRatios(groups).map((r) => `| ${r.material} | ${fmt(r.standingOverFlat, 2)} | ${fmt(r.edgeOverFlat, 2)} |`),
    '',
    '<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->',
    '',
  ]
  return lines.join('\n')
}

/** Command line entry. */
function main() {
  const args = process.argv.slice(2)
  const file = args.find((a) => !a.startsWith('--'))
  if (!file) {
    console.error('usage: node bench/coupon-strength.mjs <breaks.csv> [--write]')
    process.exit(2)
  }
  const groups = summarise(parseBreaks(readFileSync(file, 'utf8')))
  const date = new Date().toISOString().slice(0, 10)
  const text = report(groups, date)
  if (text === null) {
    console.log('No measured loads in the file: nothing to report, nothing written.')
    return
  }
  console.log(text)
  if (args.includes('--write')) {
    const dir = join(dirname(fileURLToPath(import.meta.url)), 'results', 'analysis')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `coupons-${date}.md`), text)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
