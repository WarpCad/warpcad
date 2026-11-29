// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the app knows about each thread recipe beyond building it (TODO/ui-080): the Library
 * row (`ui` on the registry entry), the Inspector's field schema, and how Size, Series,
 * Major Ø and Pitch stay consistent through an edit.
 *
 * The registry reads all of it from here, as it reads the gears' (`../gear/catalogue.js`), so
 * the Library panel, the Inspector, History's Edit form, variable binding and the AI create
 * tool describe a thread the same way and no component names one.
 *
 * ## The record an edit keeps
 *
 * A standard thread carries `size` and `series` with that pair's `majorDiameterMm` and
 * `pitchMm`; typing another diameter or pitch makes `size` `'custom'` and drops `series`.
 * {@link normalizeThreadParams} only ever **fills** what a record omits: an edit is merged
 * before it is normalized, so correcting a value here would undo the user's own change.
 * {@link reconcileThreadEdit} is what knows which keys the edit named.
 *
 * Framework-free and kernel-free: no Vue, no DOM, no `@jscad/modeling`.
 *
 * @module core/thread/catalogue
 */

import { nutSpecs } from '../kernel/tables/nut-specs.js'
import { THREAD_SERIES, standardThread, threadPitches } from '../kernel/tables/thread-pitches.js'
import { DEFAULT_CLEARANCE_MM, THREAD_HANDS, THREAD_LIMITS, THREAD_PROFILES } from './profile.js'

/** @typedef {import('../kernel/registry.js').OpUi} OpUi */
/** @typedef {import('./profile.js').ThreadProfile} ThreadProfile */
/** @typedef {import('../kernel/tables/thread-pitches.js').ThreadSeries} ThreadSeries */

/** The thread recipes, in the Library's order. */
export const THREAD_OPS = Object.freeze(/** @type {const} */ (['thread.rod', 'thread.hole', 'thread.nut', 'thread.pair']))

/** The `size` of a thread whose diameter and pitch are the record's own. */
export const CUSTOM_SIZE = 'custom'

/** The ops with an internal side, which is the only side `clearanceMm` changes. */
const WITH_CLEARANCE = Object.freeze(['thread.hole', 'thread.nut', 'thread.pair'])

/**
 * A typed value this close to a size's own is that size: the fields show two decimals, so a
 * #10-32's 0.79375 mm pitch is read, and typed back, as 0.79.
 */
const SAME_MM = 5e-3

/** @type {Readonly<Record<ThreadProfile, string>>} */
const PROFILE_LABELS = Object.freeze({ iso: 'ISO 60°', acme: 'Acme 29°', square: 'Square', buttress: 'Buttress' })

/** @param {string} key */
const isMetric = (key) => threadPitches[key].system === 'metric'

/** @param {string} key */
function sizeLabel(key) {
  if (isMetric(key)) return key.toUpperCase()
  return key.startsWith('#') ? key : `${key} in`
}

/** @param {string} key */
const diameterOf = (key) => standardThread(key, 'coarse')?.majorDiameterMm ?? standardThread(key, 'fine')?.majorDiameterMm ?? 0

/**
 * Every size, metric then unified, each by diameter (an object's own key order would put `'1'`
 * first), then Custom.
 */
const SIZE_OPTIONS = Object.freeze([
  ...Object.keys(threadPitches)
    .sort((a, b) => Number(!isMetric(a)) - Number(!isMetric(b)) || diameterOf(a) - diameterOf(b))
    .map((key) => Object.freeze({ value: key, label: sizeLabel(key) })),
  Object.freeze({ value: CUSTOM_SIZE, label: 'Custom' }),
])

/**
 * A record's `size` as a table key or `'custom'`; `undefined` for anything else (a bound
 * value, an unknown name — the recipe reports those).
 *
 * @param {unknown} size
 * @returns {string | undefined}
 */
export function threadSizeKey(size) {
  if (typeof size !== 'string') return undefined
  const key = size.trim().toLowerCase()
  return key === CUSTOM_SIZE || Object.hasOwn(threadPitches, key) ? key : undefined
}

/**
 * The series a size has, preferring the one asked for.
 *
 * @param {string} key A table key.
 * @param {unknown} series
 * @returns {ThreadSeries}
 */
function seriesFor(key, series) {
  const asked = THREAD_SERIES.find((candidate) => candidate === series) ?? 'coarse'
  return standardThread(key, asked) !== undefined ? asked : asked === 'coarse' ? 'fine' : 'coarse'
}

/** @param {string | undefined} key A thread size. */
const nutRowOf = (key) => (key === undefined ? undefined : (nutSpecs[key] ?? nutSpecs[`${key} hex`]))

/**
 * A record read with every value its size implies filled in: `series`, `majorDiameterMm`,
 * `pitchMm`, and a nut's `shape`, `widthMm` and height. Nothing a record carries is changed,
 * except the spelling of a standard `size` (`'M6'` → `'m6'`).
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {Record<string, any>} `params` itself when there is nothing to fill.
 */
export function normalizeThreadParams(op, params) {
  let next = params
  /**
   * @param {string} key
   * @param {unknown} value
   */
  const fill = (key, value) => {
    if (next[key] === undefined && value !== undefined) next = { ...next, [key]: value }
  }
  if (params.size === undefined && params.majorDiameterMm !== undefined) next = { ...next, size: CUSTOM_SIZE }
  const size = threadSizeKey(next.size)
  if (size !== undefined && size !== next.size) next = { ...next, size }
  if (size !== undefined && size !== CUSTOM_SIZE && (next.series === undefined || THREAD_SERIES.includes(next.series))) {
    fill('series', seriesFor(size, 'coarse'))
    const standard = standardThread(size, next.series)
    fill('majorDiameterMm', standard?.majorDiameterMm)
    fill('pitchMm', standard?.pitchMm)
  }
  if (op === 'thread.nut') {
    const row = nutRowOf(size)
    fill('shape', 'hex')
    fill('widthMm', row?.acrossFlatsMm)
    fill('lengthMm', row?.heightMm)
  }
  return next
}

/**
 * After an edit, bring the values it did not name into line with the ones it did: a new Size
 * or Series takes its diameter and pitch (a nut also its table width and height, where the
 * table has the size); a diameter or pitch that is not the size's makes the thread Custom. A
 * bound (`{ $var }`) value is never overwritten.
 *
 * @param {string} op
 * @param {Record<string, any>} params The complete params after the change.
 * @param {readonly string[]} changedKeys
 * @returns {Record<string, any>} `params` itself when there is nothing to change.
 */
export function reconcileThreadEdit(op, params, changedKeys) {
  const named = (/** @type {string} */ key) => changedKeys.includes(key)
  const size = threadSizeKey(params.size)
  if (size === undefined) return params
  const next = { ...params }
  /**
   * @param {string} key
   * @param {unknown} value
   */
  const follow = (key, value) => {
    if (named(key) || value === undefined || (next[key] !== null && typeof next[key] === 'object')) return
    next[key] = value
  }
  const choosing = named('size') || named('series')
  if (size === CUSTOM_SIZE) {
    if (named('size') && !named('series')) delete next.series
    return next
  }
  if (next.series !== undefined && !THREAD_SERIES.includes(next.series)) return params
  if (choosing) follow('series', seriesFor(size, next.series))
  const standard = standardThread(size, next.series ?? 'coarse')
  if (standard === undefined) return next
  if (choosing) {
    follow('majorDiameterMm', standard.majorDiameterMm)
    follow('pitchMm', standard.pitchMm)
  }
  if (op === 'thread.nut' && named('size')) {
    const row = nutRowOf(size)
    follow('widthMm', row?.acrossFlatsMm)
    follow('lengthMm', row?.heightMm)
  }
  for (const [key, own] of /** @type {const} */ ([
    ['majorDiameterMm', standard.majorDiameterMm],
    ['pitchMm', standard.pitchMm],
  ])) {
    if (!named(key) || typeof next[key] !== 'number') continue
    if (Math.abs(next[key] - own) <= SAME_MM) next[key] = own
    else {
      next.size = CUSTOM_SIZE
      delete next.series
    }
  }
  return next
}

/**
 * @param {string} key
 * @param {string} label
 * @param {Record<string, unknown>} extra
 */
const field = (key, label, extra) => ({ label, testId: `thread-${key}`, ...extra })

/**
 * @param {string} key
 * @param {string} label
 * @param {unknown} fallback The value the recipe builds with when a record has none.
 * @param {Record<string, unknown>} [extra]
 */
const mm = (key, label, fallback, extra = { exclusiveMin: 0 }) =>
  field(key, label, { kind: 'number', unit: 'mm', ...extra, ...(fallback === undefined ? {} : { default: fallback }) })

/**
 * @param {string} key
 * @param {string} label
 * @param {readonly { value: string, label: string }[]} options
 * @param {string} fallback
 */
const choice = (key, label, options, fallback) => field(key, label, { kind: 'enum', options, default: fallback })

/**
 * The Inspector's fields for a thread, in the order it lists them.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {Record<string, any>}
 */
export function threadParamSchema(op, params) {
  const read = normalizeThreadParams(op, params)
  const size = threadSizeKey(read.size)
  const standardSize = size === undefined || size === CUSTOM_SIZE ? undefined : size
  const standard = standardSize === undefined ? undefined : standardThread(standardSize, seriesFor(standardSize, read.series))
  const row = op === 'thread.nut' ? nutRowOf(size) : undefined
  /** @type {Record<string, any>} */
  const schema = { size: choice('size', 'Size', SIZE_OPTIONS, CUSTOM_SIZE) }
  if (standardSize !== undefined) {
    const words = isMetric(standardSize) ? { coarse: 'Coarse', fine: 'Fine' } : { coarse: 'Coarse (UNC)', fine: 'Fine (UNF)' }
    const options = THREAD_SERIES.filter((series) => standardThread(standardSize, series) !== undefined).map((series) => ({ value: series, label: words[series] }))
    schema.series = choice('series', 'Series', options, seriesFor(standardSize, 'coarse'))
  }
  schema.majorDiameterMm = mm('majorDiameterMm', 'Major Ø', standard?.majorDiameterMm)
  schema.pitchMm = mm('pitchMm', 'Pitch', standard?.pitchMm)
  schema.lengthMm = mm('lengthMm', 'Length', row?.heightMm)
  schema.starts = field('starts', 'Starts', { kind: 'number', unit: '', min: 1, max: THREAD_LIMITS.starts, integer: true, stepper: true, default: 1 })
  schema.hand = choice(
    'hand',
    'Hand',
    THREAD_HANDS.map((hand) => ({ value: hand, label: hand === 'right' ? 'Right' : 'Left' })),
    'right'
  )
  schema.profile = choice(
    'profile',
    'Profile',
    THREAD_PROFILES.map((profile) => ({ value: profile, label: PROFILE_LABELS[profile] })),
    'iso'
  )
  if (WITH_CLEARANCE.includes(op)) schema.clearanceMm = mm('clearanceMm', 'Clearance', DEFAULT_CLEARANCE_MM, { min: 0 })
  schema.chamferMm = mm('chamferMm', 'Lead-in chamfer', 0, { min: 0 })
  if (op === 'thread.nut') {
    schema.shape = choice(
      'shape',
      'Shape',
      [
        { value: 'hex', label: 'Hex' },
        { value: 'round', label: 'Round' },
      ],
      'hex'
    )
    schema.widthMm = mm('widthMm', read.shape === 'round' ? 'Outer Ø' : 'Across flats', row?.acrossFlatsMm)
  }
  return schema
}

/**
 * @param {string} label
 * @param {Record<string, any>} defaults
 * @returns {Readonly<OpUi>}
 */
const row = (label, defaults) => Object.freeze({ label, defaults: Object.freeze(defaults), orderedBySchema: true })

/** M6 coarse: a size most printers can make and most drawers hold. */
const M6 = Object.freeze({ size: 'm6', series: 'coarse' })

/**
 * The Library row of each thread recipe. A nut's height and width come from the nut table, so
 * its defaults name neither; the pair is shorter, since it draws two threads.
 *
 * @type {Readonly<Record<string, Readonly<OpUi>>>}
 */
export const THREAD_UI = Object.freeze({
  'thread.rod': row('Threaded rod', { ...M6, lengthMm: 20 }),
  'thread.hole': row('Thread hole (cutter)', { ...M6, lengthMm: 20, clearanceMm: DEFAULT_CLEARANCE_MM }),
  'thread.nut': row('Threaded nut', { ...M6, clearanceMm: DEFAULT_CLEARANCE_MM }),
  'thread.pair': row('Rod + hole pair', { ...M6, lengthMm: 12, clearanceMm: DEFAULT_CLEARANCE_MM }),
})
