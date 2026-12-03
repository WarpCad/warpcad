// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the three `thread.*` recipes share (TODO/core-074): one parameter record, resolved one
 * way, so a `thread.rod` and a `thread.hole` given the same params are a mating pair — and the
 * clearance between them is applied in exactly one place, the internal side's section
 * (`../../thread/profile.js`).
 *
 * ## The record
 *
 * `size` (a standard size, spelt as the fastener tables spell it: `m6`, `#10`, `1/4`; any case)
 * with `series` (`coarse`, the default, or `fine`) fills `majorDiameterMm` and `pitchMm` from
 * `../tables/thread-pitches.js`. Either may be given as well and then wins — a custom pitch
 * stays editable. Without a size, both are required. `lengthMm` is required (a nut can take its
 * height from the nut table instead, `./thread.nut.js`). The rest default as
 * `threadDimensions` says: `starts` 1, `hand` `'right'`, `profile` `'iso'`, `clearanceMm`
 * 0.15, `chamferMm` 0, `segmentsPerTurn` `defaultSegmentsPerTurn`'s (48 for M10 coarse and up,
 * fewer below, so a slicer's 30 µm weld does not join a ring to the next). Unknown params are refused
 * by name rather than ignored.
 *
 * `size: 'custom'` (the Inspector's Custom, TODO/ui-080) is the same as no size: `series` is
 * ignored, and `majorDiameterMm` and `pitchMm` are the record's own.
 *
 * Recipes build nothing and import no `@jscad/modeling`; each emits one `profile.thread`
 * record with every value resolved, so the record replays the same whatever the table says
 * later.
 *
 * @module core/kernel/recipes/thread.common
 */

import { CUSTOM_SIZE } from '../../thread/catalogue.js'
import { v1ColorToRecord } from '../colors.js'
import { THREAD_SERIES, standardThread, threadPitches } from '../tables/thread-pitches.js'
import { ThreadParameterError, threadDimensions } from '../../thread/profile.js'

/** The params every `thread.*` recipe takes, canonical spelling, in Inspector order. */
export const THREAD_PARAMS = Object.freeze([
  'size',
  'series',
  'majorDiameterMm',
  'pitchMm',
  'lengthMm',
  'starts',
  'hand',
  'profile',
  'clearanceMm',
  'chamferMm',
  'segmentsPerTurn',
])

/** How a cutter is drawn: translucent orange, so it reads as a tool and not as a body. */
export const CUTTER_COLOR = Object.freeze(v1ColorToRecord('orange', 0.45))

/** @typedef {import('../../thread/profile.js').ThreadDimensions} ThreadDimensions */

/**
 * @typedef {object} ResolvedThread
 * @property {Record<string, unknown>} params The `profile.thread` params, every value resolved (no `side`).
 * @property {ThreadDimensions} dims
 * @property {string | undefined} size The table key, when a size was given.
 */

/**
 * Resolve a `thread.*` record's params: refuse unknown ones, fill the size's diameter and
 * pitch, and check everything through `threadDimensions`.
 *
 * @param {Record<string, unknown>} params
 * @param {{ op: string, extra?: readonly string[], defaults?: Record<string, unknown> }} options
 *   `extra`: the recipe's own params, accepted and left to it. `defaults`: values a recipe
 *   supplies when the record has none (a nut's height).
 * @returns {ResolvedThread}
 * @throws {ThreadParameterError}
 */
export function resolveThread(params, { op, extra = [], defaults = {} }) {
  for (const key of Object.keys(params)) {
    if (!THREAD_PARAMS.includes(key) && !extra.includes(key)) {
      throw new ThreadParameterError(`${op}: unknown param "${key}" — expected one of ${[...THREAD_PARAMS, ...extra].join(', ')}`, key, 'thread/unknown-param')
    }
  }
  /** @type {Record<string, unknown>} */
  const p = { ...defaults, ...params }
  if (typeof p.size === 'string' && p.size.trim().toLowerCase() === CUSTOM_SIZE) {
    delete p.size
    delete p.series
  }
  /** @type {string | undefined} */
  let size
  if (p.size !== undefined) {
    if (typeof p.size !== 'string' || !Object.hasOwn(threadPitches, p.size.trim().toLowerCase())) {
      throw new ThreadParameterError(`${op}: size ${JSON.stringify(p.size)} is not a standard thread size — give majorDiameterMm and pitchMm instead`, 'size')
    }
    size = p.size.trim().toLowerCase()
    const series = p.series ?? 'coarse'
    if (!THREAD_SERIES.includes(/** @type {any} */ (series))) {
      throw new ThreadParameterError(`${op}: series must be ${THREAD_SERIES.map((s) => `'${s}'`).join(' or ')}, got ${String(series)}`, 'series')
    }
    const standard = standardThread(size, /** @type {'coarse' | 'fine'} */ (series))
    if (p.majorDiameterMm === undefined) {
      p.majorDiameterMm = standard?.majorDiameterMm ?? standardThread(size, 'fine')?.majorDiameterMm
    }
    if (p.pitchMm === undefined) {
      if (standard === undefined) {
        throw new ThreadParameterError(`${op}: ${size} has no ${String(series)} pitch in the standard table — use the other series or give pitchMm`, 'series')
      }
      p.pitchMm = standard.pitchMm
    }
  } else if (p.series !== undefined) {
    throw new ThreadParameterError(`${op}: series needs a size to choose a pitch from`, 'series')
  } else if (p.pitchMm === undefined && p.majorDiameterMm !== undefined) {
    throw new ThreadParameterError(`${op}: pitchMm is required — give a size (such as m6) or pitchMm`, 'pitchMm', 'thread/missing')
  }
  const dims = threadDimensions(/** @type {any} */ (p), { op })
  return {
    params: {
      majorDiameterMm: dims.majorDiameterMm,
      pitchMm: dims.pitchMm,
      lengthMm: dims.lengthMm,
      starts: dims.starts,
      hand: dims.hand,
      profile: dims.profile,
      clearanceMm: dims.clearanceMm,
      chamferMm: dims.chamferMm,
      segmentsPerTurn: dims.segmentsPerTurn,
    },
    dims,
    size,
  }
}
