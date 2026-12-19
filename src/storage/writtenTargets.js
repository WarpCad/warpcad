// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The gists and snippets **this browser has written** (`TODO/io-056`). A project file says which
 * gist or snippet it is saved to, and that is only a claim: it may name any gist of the person who
 * opens it. A successful write from here is the proof, kept in `localStorage` so it survives a
 * reload. A first write to an id that is not in the list asks first (`stores/targetConfirm.js`).
 *
 * Ids only, never a token or project content. Where storage is missing or refuses, the list lasts
 * as long as the page, so the worst case is being asked again.
 *
 * Framework-free.
 *
 * @module storage/writtenTargets
 */

/** The `localStorage` key: a JSON array of `gist:<id>` / `snippet:<id>`, newest last. */
export const WRITTEN_TARGETS_KEY = 'warpcad.writtenTargets'
/** The most ids kept; the oldest are forgotten first. */
const MAX_TARGETS = 500

/** @typedef {'gist' | 'snippet'} TargetKind */
/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} TargetStorage */

/** @type {TargetStorage | null | undefined} `undefined`: the browser's `localStorage`. */
let injected
/** What could not be stored. */
let unstored = /** @type {Set<string>} */ (new Set())

/**
 * Specs only: the storage to use instead of `localStorage` (`null`: none), and forget what this
 * page remembered. `undefined` goes back to `localStorage`.
 *
 * @param {TargetStorage | null | undefined} storage
 */
export function setWrittenTargetsStorage(storage) {
  injected = storage
  unstored = new Set()
}

/** @returns {TargetStorage | null | undefined} */
const storageNow = () => (injected === undefined ? globalThis.localStorage : injected)

/** @returns {string[]} */
function stored() {
  try {
    const value = JSON.parse(storageNow()?.getItem(WRITTEN_TARGETS_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : []
  } catch {
    return []
  }
}

/**
 * Note that this browser has written the gist or snippet `id`.
 *
 * @param {TargetKind} kind
 * @param {string} id
 */
export function rememberWrittenTarget(kind, id) {
  const key = `${kind}:${id}`
  try {
    const storage = storageNow()
    if (!storage) throw new Error('no storage')
    const list = stored()
    if (list.includes(key)) return
    storage.setItem(WRITTEN_TARGETS_KEY, JSON.stringify([...list, key].slice(-MAX_TARGETS)))
  } catch {
    unstored.add(key)
  }
}

/**
 * @param {TargetKind} kind
 * @param {string} id
 * @returns {boolean} Whether this browser has written it.
 */
export function hasWrittenTarget(kind, id) {
  const key = `${kind}:${id}`
  return unstored.has(key) || stored().includes(key)
}
