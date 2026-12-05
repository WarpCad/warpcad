// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the gist client (`gistBackend.js`, `TODO/io-017`) and the GitLab snippet client
 * (`gitlabSnippetBackend.js`, `TODO/io-044`) share, moved here rather than copied: the transport
 * wrapper that keeps a thrown `fetch`'s text out of every error, the file-name rule, the fixed
 * rule that picks the project file, and the byte-capped read.
 *
 * Every helper that can fail takes the caller's own `fail(kind)`, so each client keeps its own
 * error class and wording and this module words nothing.
 *
 * Framework-free: no Vue, no DOM beyond `fetch`/`TextEncoder`/`TextDecoder`, no storage.
 *
 * @module storage/snippetCommon
 */

import { LEGACY_PROJECT_EXTENSIONS, PROJECT_EXTENSION, isProjectFileName } from '../core/projectFile.js'

/**
 * The kinds a shared helper can fail with.
 *
 * @typedef {'offline' | 'malformed' | 'too-large' | 'empty' | 'no-project-file' | 'ambiguous'} CommonFailureKind
 */

/** @typedef {(kind: CommonFailureKind) => Error} FailWith */

/**
 * The file chosen when a snippet or gist holds several project files, in order of preference: the
 * saved extension's `project.warpcad`, then the legacy `project.ndjson` (`TODO/io-035`).
 */
export const PROJECT_FILE_PREFERENCE = Object.freeze([PROJECT_EXTENSION, ...LEGACY_PROJECT_EXTENSIONS].map((extension) => `project${extension}`))

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
export function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * A file name both services accept and this app will put in a URL: a plain name, no path, no
 * controls, at most 255 characters.
 *
 * @param {unknown} name
 * @returns {name is string}
 */
export function isFileName(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 255 &&
    name !== '.' &&
    name !== '..' &&
    !/[/\\\u0000-\u001f\u007f]/.test(name)
  )
}

/**
 * The injected `fetch`, else the global one.
 *
 * @param {typeof globalThis.fetch | undefined} injected
 * @param {string} what Who needs it, for the programming error when there is none.
 * @returns {typeof globalThis.fetch}
 */
export function fetchOf(injected, what) {
  const fetchImpl = injected ?? globalThis.fetch?.bind(globalThis)
  if (typeof fetchImpl !== 'function') throw new Error(`${what} needs a fetch implementation`)
  return fetchImpl
}

/**
 * One request: no cache, no cookies. A thrown `fetch` is a transport failure whose text can quote
 * the request (URL and headers); it becomes `fail('offline')` and is never kept, not even as `cause`.
 *
 * @param {typeof globalThis.fetch} fetchImpl
 * @param {string} url
 * @param {RequestInit} init
 * @param {FailWith} fail
 * @returns {Promise<any>}
 */
export async function request(fetchImpl, url, init, fail) {
  try {
    return await fetchImpl(url, { cache: 'no-store', credentials: 'omit', ...init })
  } catch {
    throw fail('offline')
  }
}

/**
 * The body as JSON, or `fail('malformed')`.
 *
 * @param {any} response
 * @param {FailWith} fail
 * @returns {Promise<any>}
 */
export async function readJson(response, fail) {
  try {
    return await response.json()
  } catch {
    throw fail('malformed')
  }
}

/**
 * The project file's name by the fixed rule: the single project file of either extension
 * (`*.warpcad` or a legacy `*.ndjson`); with several, `project.warpcad`, then `project.ndjson`;
 * otherwise refuse rather than guess (`TODO/io-035`). Every other file is ignored, never read.
 *
 * @param {string[]} names Every file name, already checked by the caller.
 * @param {FailWith} fail
 * @returns {string}
 */
export function chooseProjectFile(names, fail) {
  if (names.length === 0) throw fail('empty')
  const projects = names.filter(isProjectFileName)
  if (projects.length === 1) return projects[0]
  if (projects.length === 0) throw fail('no-project-file')
  const preferred = PROJECT_FILE_PREFERENCE.find((name) => projects.includes(name))
  if (preferred !== undefined) return preferred
  throw fail('ambiguous')
}

/**
 * Whether `text`'s UTF-8 length is above `max`, without encoding it when the answer is obvious.
 *
 * @param {string} text
 * @param {number} max
 * @returns {boolean}
 */
export function overBytes(text, max) {
  if (text.length > max) return true
  if (text.length * 3 <= max) return false
  return new TextEncoder().encode(text).length > max
}

/**
 * The body's bytes, refusing (and cancelling the stream) as soon as they pass `max`, and refusing
 * up front when `Content-Length` already says so.
 *
 * @param {any} response
 * @param {number} max
 * @param {FailWith} fail
 * @returns {Promise<Uint8Array>}
 */
export async function cappedBytes(response, max, fail) {
  const declared = Number(response.headers?.get?.('content-length'))
  if (Number.isFinite(declared) && declared > max) throw fail('too-large')
  const reader = response.body?.getReader?.()
  if (reader) {
    /** @type {Uint8Array[]} */
    const chunks = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > max) {
        void reader.cancel().catch(() => {})
        throw fail('too-large')
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    return bytes
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.byteLength > max) throw fail('too-large')
  return bytes
}

/**
 * `bytes` as UTF-8 text, or `fail('malformed')` for anything that is not.
 *
 * @param {Uint8Array} bytes
 * @param {FailWith} fail
 * @returns {string}
 */
export function decodeUtf8(bytes, fail) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw fail('malformed')
  }
}
