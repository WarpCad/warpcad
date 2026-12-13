// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The **extra files** an agent stages for the next gist publish (`TODO/io-040`), beside the project
 * file and its `README.md`: an STL of some or all of the bodies, and Markdown notes (print
 * settings, assembly). `stage_gist_files` writes the list; the Share sheet lists it with a checkbox
 * per file; the publish builds each STL from the live timeline at tap time.
 *
 * ## What is stored, and what never is
 *
 * The list is a last-writer-wins register of the document (`src/core/document.js`), merged like the
 * description. An entry is `{ kind: 'stl', name, ids }` or `{ kind: 'note', name, text }`. **Never
 * mesh bytes**: geometry is always derived from the timeline (CLAUDE.md, Architecture). `ids` are
 * body (lineage-root) ids, and `[]` means every body on screen at publish time — the export's own
 * "nothing selected, the whole scene" rule (`resolveExportScope`).
 *
 * ## Only text kinds
 *
 * The Gist REST API takes each file's `content` as a JSON string, so a ZIP (3MF), a binary STL or a
 * PNG cannot go through it (`docs/decisions/gist-storage.md`, io-040). An `stl` is therefore
 * published as **ASCII STL**, and there is no `3mf` kind.
 *
 * ## Caps and names, in code
 *
 * {@link GIST_EXTRAS_LIMITS}: at most 5 files, a note at most 20,000 characters, at most 200 body
 * ids a file (`src/ai/tools/limits.js` reads these). A file name is slugged the way the project
 * file's is (`gistFileName`: accents folded, `a-z0-9` and hyphens, no path, no dot file) and given
 * its kind's extension, so a name can never be a path or another kind of file. A name that would
 * collide with `README.md` (in any letter case), with the project file, or with another staged file
 * is refused when staged and dropped when loaded. A name that would replace the generated README,
 * `<project>.md` (`TODO/io-043`), is refused when staged only, not on load: a note already stored
 * under it stays, and the publish then writes the README as `<project>-readme.md`.
 *
 * A note's text is data, never markup and never instructions: control and bidi characters are
 * removed and it is capped, on store and on load. The publish escapes it as it does the README.
 *
 * ## A person's own STLs (`TODO/FIND-io-048`)
 *
 * **Include STL files** in the Share sheet and the Save-as-gist dialog adds one STL per visible body
 * ({@link bodyStlExtras}), named from the body, beside whatever an agent staged; the names step around
 * every name already taken. The person picks a **quality** — the Export popover's levels
 * ({@link GIST_STL_QUALITIES}, `core-035`) — and one level builds every STL in that publish, staged ones
 * too. The choice is a per-project preference on this device ({@link normalizeGistStlChoice}), never
 * document state. {@link checkGistStlLevel} refuses, before the tap, a level whose files would be over
 * the service's limits ({@link SHARE_FILE_LIMITS}) and names the level that would fit.
 *
 * Pure and framework-free.
 *
 * @module core/gistExtras
 */

import { gistFileName, gistReadmeFileName } from './gistLink.js'
import { CHOOSABLE_RESOLUTIONS, resolutionLabel } from './kernel/tessellation.js'
import { stripProjectExtension } from './projectFile.js'
import { isBodyDrawn } from './visibility.js'

/** The kinds a staged file can be, in the order a tool lists them. */
export const GIST_EXTRA_KINDS = Object.freeze(/** @type {const} */ (['stl', 'note']))

/** Caps for the staged list, enforced on stage, on load and on merge. */
export const GIST_EXTRAS_LIMITS = Object.freeze({
  /** Most extra files one gist carries. */
  maxFiles: 5,
  /** Longest note, in code points. */
  maxNoteChars: 20_000,
  /** Most body ids one STL names. */
  maxIdsPerFile: 200,
  /** Longest body id kept (the merge section's own id cap). */
  maxIdLength: 256,
})

/** Each kind's file extension. */
export const GIST_EXTRA_EXTENSIONS = Object.freeze({ stl: '.stl', note: '.md' })

/** The old README's file name in a gist; no staged file may take it, in any letter case. */
export const GIST_README_FILE = 'README.md'

/** The stem an STL gets when neither its own name nor the project's leaves a slug. */
const STL_FALLBACK = 'model'
/** The stem a note gets when its name leaves no slug. */
const NOTE_FALLBACK = 'notes'

/**
 * @typedef {'stl' | 'note'} GistExtraKind
 */

/**
 * One staged file, as the document stores it.
 *
 * @typedef {{ kind: 'stl', name: string, ids: string[] } | { kind: 'note', name: string, text: string }} GistExtra
 */

/**
 * One staged file as a tool echoes it: a note's length rather than its text.
 *
 * @typedef {{ kind: 'stl', name: string, ids: string[] } | { kind: 'note', name: string, chars: number }} GistExtraSummary
 */

/** Bidi embedding, override, isolate and mark characters: they reorder what a reader sees. */
const BIDI = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g
/** Line breaks of every kind except `\n`. */
const BREAKS = /\r\n?|[\u0085\u2028\u2029]/g
/** C0 and C1 controls other than `\n` and tab. */
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g

/**
 * @param {unknown} value
 * @returns {value is GistExtraKind}
 */
export function isGistExtraKind(value) {
  return typeof value === 'string' && /** @type {readonly string[]} */ (GIST_EXTRA_KINDS).includes(value)
}

/**
 * Whether `text` leaves anything for {@link gistFileName} to slug (it folds accents and keeps `a-z0-9`).
 *
 * @param {string} text
 * @returns {boolean}
 */
function hasSlug(text) {
  return /[a-z0-9]/.test(text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase())
}

/**
 * A staged file's name in the gist: `name` slugged as the project file is, with the kind's
 * extension (a typed one, in any case, is not doubled). Blank or slug-less, `fallback`; that blank
 * too, `model.stl` or `notes.md`.
 *
 * @param {GistExtraKind} kind
 * @param {unknown} name What the agent asked for, e.g. `Cable clip` or `cable-clip.stl`.
 * @param {string} [fallback] The stem to use instead, e.g. the project's name.
 * @returns {string} e.g. `cable-clip.stl`.
 */
export function gistExtraFileName(kind, name, fallback = '') {
  const extension = GIST_EXTRA_EXTENSIONS[kind]
  let text = typeof name === 'string' ? name : ''
  if (text.toLowerCase().endsWith(extension)) text = text.slice(0, -extension.length)
  const stemOf = (/** @type {string} */ value) => stripProjectExtension(gistFileName(value))
  const stem = hasSlug(text) ? stemOf(text) : hasSlug(fallback) ? stemOf(fallback) : kind === 'note' ? NOTE_FALLBACK : STL_FALLBACK
  return `${stem}${extension}`
}

/**
 * A note's text with control and bidi characters removed, line breaks as `\n`, a tab as a space,
 * trimmed — not yet capped.
 *
 * @param {string} value
 * @returns {string}
 */
function scrubNote(value) {
  return value.replace(BIDI, '').replace(BREAKS, '\n').replace(CONTROLS, '').replace(/\t/g, ' ').trim()
}

/**
 * A note as stored: {@link scrubNote}, at most {@link GIST_EXTRAS_LIMITS.maxNoteChars} code points
 * (a cut one ending in `…`). Idempotent.
 *
 * @param {unknown} value Anything; a non-string is no text.
 * @returns {string}
 */
export function cleanNoteText(value) {
  if (typeof value !== 'string') return ''
  const text = scrubNote(value)
  const points = Array.from(text)
  if (points.length <= GIST_EXTRAS_LIMITS.maxNoteChars) return text
  return points.slice(0, GIST_EXTRAS_LIMITS.maxNoteChars - 1).join('').trimEnd() + '…'
}

/**
 * Body ids as stored: strings within the id cap, once each, at most
 * {@link GIST_EXTRAS_LIMITS.maxIdsPerFile}.
 *
 * @param {unknown} value
 * @returns {string[]}
 */
function cleanIds(value) {
  if (!Array.isArray(value)) return []
  const ids = value.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= GIST_EXTRAS_LIMITS.maxIdLength)
  return [...new Set(ids)].slice(0, GIST_EXTRAS_LIMITS.maxIdsPerFile)
}

/**
 * Whether `name` is taken: by the README, by the project file, or by a name already in `taken`
 * (all compared without letter case, which a cloned gist on macOS or Windows would not keep apart).
 *
 * @param {string} name
 * @param {Set<string>} taken Lower-cased names already used.
 * @param {string | undefined} projectFileName
 * @param {boolean} [refuseProjectReadme] Also refuse `<project>.md`, the generated README's name
 *   (`TODO/io-043`): staging does, loading does not.
 * @returns {'readme' | 'project-readme' | 'project' | 'duplicate' | null}
 */
function collision(name, taken, projectFileName, refuseProjectReadme = false) {
  const lower = name.toLowerCase()
  if (lower === GIST_README_FILE.toLowerCase()) return 'readme'
  if (refuseProjectReadme && projectFileName !== undefined && lower === gistReadmeFileName(projectFileName).toLowerCase()) return 'project-readme'
  if (projectFileName !== undefined && lower === projectFileName.toLowerCase()) return 'project'
  return taken.has(lower) ? 'duplicate' : null
}

/**
 * The staged list from anything — a loaded file, a merge, a setter's argument. Untrusted: an entry
 * that is not an object of a known kind with a name is dropped, as is an empty note, a name that
 * collides, and everything past {@link GIST_EXTRAS_LIMITS.maxFiles}. Names are re-slugged and notes
 * re-cleaned, so stored values validate as clean. Unknown fields (bytes, anything) never survive.
 * Idempotent.
 *
 * @param {unknown} value
 * @param {{ projectFileName?: string }} [options] A name no file may take.
 * @returns {GistExtra[]}
 */
export function normalizeGistExtras(value, options = {}) {
  if (!Array.isArray(value)) return []
  /** @type {GistExtra[]} */
  const extras = []
  /** @type {Set<string>} */
  const taken = new Set()
  for (const item of value) {
    if (extras.length >= GIST_EXTRAS_LIMITS.maxFiles) break
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue
    const { kind, name } = /** @type {Record<string, unknown>} */ (item)
    if (!isGistExtraKind(kind) || typeof name !== 'string') continue
    const fileName = gistExtraFileName(kind, name)
    if (collision(fileName, taken, options.projectFileName) !== null) continue
    if (kind === 'note') {
      const text = cleanNoteText(/** @type {Record<string, unknown>} */ (item).text)
      if (text === '') continue
      extras.push({ kind, name: fileName, text })
    } else {
      extras.push({ kind, name: fileName, ids: cleanIds(/** @type {Record<string, unknown>} */ (item).ids) })
    }
    taken.add(fileName.toLowerCase())
  }
  return extras
}

/**
 * Whether two staged lists say the same thing.
 *
 * @param {readonly GistExtra[]} a
 * @param {readonly GistExtra[]} b
 * @returns {boolean}
 */
export function sameGistExtras(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * A fresh, deep copy of a staged list, so no reader can change the stored one.
 *
 * @param {readonly GistExtra[]} extras
 * @returns {GistExtra[]}
 */
export function copyGistExtras(extras) {
  return extras.map((extra) => (extra.kind === 'stl' ? { kind: 'stl', name: extra.name, ids: [...extra.ids] } : { ...extra }))
}

/**
 * A staged file as a tool echoes it: a note by its length, not its text.
 *
 * @param {GistExtra} extra
 * @returns {GistExtraSummary}
 */
export function summarizeGistExtra(extra) {
  return extra.kind === 'stl'
    ? { kind: 'stl', name: extra.name, ids: [...extra.ids] }
    : { kind: 'note', name: extra.name, chars: Array.from(extra.text).length }
}

/**
 * What `stage_gist_files` stores, or why it refuses — the whole list or nothing, since an agent
 * that asked for three files and got two would describe a gist that does not exist.
 *
 * @param {unknown} files The tool's `files`: `[{ kind, ids?, name?, text? }]`; `[]` clears.
 * @param {object} context
 * @param {string} [context.projectName] The document's name: an STL's name when it gives none.
 * @param {string} [context.projectFileName] The project file's name in the gist; no file may take it.
 * @param {ReadonlySet<string>} context.bodyIds The bodies on screen now; an STL may name only these.
 * @returns {{ ok: true, extras: GistExtra[] } | { ok: false, reason: string }}
 */
export function prepareGistExtras(files, context) {
  if (!Array.isArray(files)) return { ok: false, reason: 'files must be a list' }
  const { maxFiles, maxNoteChars, maxIdsPerFile } = GIST_EXTRAS_LIMITS
  if (files.length > maxFiles) {
    return { ok: false, reason: `at most ${maxFiles} files can be staged for a gist; this list has ${files.length}` }
  }
  /** @type {GistExtra[]} */
  const extras = []
  /** @type {Set<string>} */
  const taken = new Set()
  for (const [index, item] of files.entries()) {
    const at = `files[${index}]`
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return { ok: false, reason: `${at} must be an object` }
    const { kind, ids, name, text } = /** @type {Record<string, unknown>} */ (item)
    if (!isGistExtraKind(kind)) {
      return {
        ok: false,
        reason:
          `${at}.kind must be "stl" or "note". A gist holds text files only, so a 3MF or a binary STL cannot be published; ` +
          '"stl" is published as ASCII STL',
      }
    }
    if (name !== undefined && typeof name !== 'string') return { ok: false, reason: `${at}.name must be text` }
    /** @type {GistExtra} */
    let extra
    if (kind === 'note') {
      if (ids !== undefined) return { ok: false, reason: `${at} is a note, which takes no ids` }
      if (typeof text !== 'string') return { ok: false, reason: `${at} is a note and needs text` }
      if (text.length > maxNoteChars * 4) {
        return { ok: false, reason: `${at}'s note is longer than ${maxNoteChars.toLocaleString('en-US')} characters` }
      }
      const scrubbed = scrubNote(text)
      if (scrubbed === '') return { ok: false, reason: `${at}'s note is empty: it has no text once control characters are removed` }
      const length = Array.from(scrubbed).length
      if (length > maxNoteChars) {
        return { ok: false, reason: `${at}'s note is ${length.toLocaleString('en-US')} characters; at most ${maxNoteChars.toLocaleString('en-US')} are allowed` }
      }
      extra = { kind, name: gistExtraFileName(kind, name), text: scrubbed }
    } else {
      if (text !== undefined) return { ok: false, reason: `${at} is an STL, which takes no text (stage a note for that)` }
      if (context.bodyIds.size === 0) return { ok: false, reason: `${at} is an STL, but the project has no bodies to export` }
      if (ids !== undefined && (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string'))) {
        return { ok: false, reason: `${at}.ids must be a list of body ids` }
      }
      const wanted = /** @type {string[] | undefined} */ (ids) ?? []
      if (wanted.length > maxIdsPerFile) return { ok: false, reason: `${at} names ${wanted.length} bodies; at most ${maxIdsPerFile} are allowed` }
      const unknown = wanted.find((id) => !context.bodyIds.has(id))
      if (unknown !== undefined) {
        return { ok: false, reason: `${at} names ${JSON.stringify(unknown)}, which is not a body on screen; take ids from describe_scene` }
      }
      extra = { kind, name: gistExtraFileName(kind, name, context.projectName ?? ''), ids: [...new Set(wanted)] }
    }
    const clash = collision(extra.name, taken, context.projectFileName, true)
    if (clash === 'readme') return { ok: false, reason: `${at} would be named "${extra.name}", which would replace the gist's ${GIST_README_FILE}; choose another name` }
    if (clash === 'project-readme') return { ok: false, reason: `${at} would be named "${extra.name}", which would replace the gist's README (the project's name plus .md); choose another name` }
    if (clash === 'project') return { ok: false, reason: `${at} would be named "${extra.name}", the project file's own name; choose another name` }
    if (clash === 'duplicate') return { ok: false, reason: `two files would both be named "${extra.name}"; give each its own name` }
    taken.add(extra.name.toLowerCase())
    extras.push(extra)
  }
  return { ok: true, extras }
}

/**
 * A staged note as the gist file's text (`TODO/io-040`): the agent's Markdown with HTML made
 * literal (`&`, `<`, `>`) and every `@` broken (`&#64;` renders as `@` and mentions no one), so a
 * note is data on GitHub, not markup or a ping. Lists, bold and code in it still render. Ends in a
 * newline.
 *
 * @param {string} text A stored note ({@link cleanNoteText}).
 * @returns {string}
 */
export function noteFileContent(text) {
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/@/g, '&#64;')
  return safe.endsWith('\n') ? safe : `${safe}\n`
}

/**
 * The levels **Include STL files** offers, coarse to fine: the Export popover's own (`TODO/core-035`),
 * Draft, Normal, Fine and Print. `legacy` is never offered: it is only ever inherited by old files.
 */
export const GIST_STL_QUALITIES = CHOOSABLE_RESOLUTIONS

/**
 * @param {unknown} value
 * @returns {value is string} Whether `value` is a level {@link GIST_STL_QUALITIES} offers.
 */
export function isGistStlQuality(value) {
  return typeof value === 'string' && GIST_STL_QUALITIES.includes(value)
}

/**
 * The level preselected when the person has not chosen one: the design's resolution, or Normal for a
 * Legacy design (whose fixed 32 segments are not a level the picker offers).
 *
 * @param {unknown} designResolution
 * @returns {string}
 */
export function defaultGistStlQuality(designResolution) {
  return isGistStlQuality(designResolution) ? designResolution : 'normal'
}

/** Most bodies a stored **Parts** map names (`TODO/io-050`): a body list longer than this is not ticked by hand. */
const MAX_STORED_PARTS = 500

/**
 * What the person changed in **Parts** (`TODO/io-050`): body id → ticked. A body with no entry
 * follows its eye.
 *
 * @typedef {Readonly<Record<string, boolean>>} GistStlParts
 */

/**
 * The per-project choice as stored: `{ includeStl, stlQuality, parts }`, from anything (an unreadable
 * stored value is the default, off). `stlQuality: null` means "not chosen": the design's level is used.
 * `parts` is absent when nothing was changed.
 *
 * @param {unknown} value
 * @returns {{ includeStl: boolean, stlQuality: string | null, parts?: Record<string, boolean> }}
 */
export function normalizeGistStlChoice(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return { includeStl: false, stlQuality: null }
  const { includeStl, stlQuality, parts } = /** @type {Record<string, unknown>} */ (value)
  const choice = { includeStl: includeStl === true, stlQuality: isGistStlQuality(stlQuality) ? stlQuality : null }
  if (parts === null || typeof parts !== 'object' || Array.isArray(parts)) return choice
  const entries = Object.entries(parts).filter(([, ticked]) => typeof ticked === 'boolean').slice(0, MAX_STORED_PARTS)
  return entries.length === 0 ? choice : { ...choice, parts: /** @type {Record<string, boolean>} */ (Object.fromEntries(entries)) }
}

/**
 * Whether a body gets an STL (`TODO/io-050`): what the person ticked, else whether it is drawn.
 *
 * @param {{ id: string, viewHidden?: boolean }} body
 * @param {GistStlParts} [parts]
 * @returns {boolean}
 */
export function isStlPartTicked(body, parts = {}) {
  return Object.hasOwn(parts, body.id) ? parts[body.id] : isBodyDrawn(/** @type {any} */ (body))
}

/**
 * The bodies that get no STL, by name in scene order (`TODO/io-050`). `omitted` is every one, for the
 * README. `hidden` is those left out only because they are hidden, which the person may not know: the
 * one the result warns about. A body the person unticked is their own choice.
 *
 * @param {readonly { id: string, name?: string, viewHidden?: boolean }[]} bodies Every body on screen.
 * @param {GistStlParts} [parts]
 * @returns {{ hidden: string[], omitted: string[] }}
 */
export function stlPartsLeftOut(bodies, parts = {}) {
  /** @type {string[]} */
  const hidden = []
  /** @type {string[]} */
  const omitted = []
  for (const body of bodies) {
    if (isStlPartTicked(body, parts)) continue
    omitted.push(body.name ?? '')
    if (!Object.hasOwn(parts, body.id)) hidden.push(body.name ?? '')
  }
  return { hidden, omitted }
}

/** The most names a result line spells out before counting the rest. */
const MAX_NAMED_HIDDEN = 3

/**
 * What a result adds about hidden bodies left out (`TODO/io-050`): ` (hidden, no STL: A, B)`, or `''`.
 *
 * @param {readonly string[]} names
 * @returns {string}
 */
export function hiddenNoStlWords(names) {
  if (names.length === 0) return ''
  const more = names.length - MAX_NAMED_HIDDEN
  return ` (hidden, no STL: ${names.slice(0, MAX_NAMED_HIDDEN).join(', ')}${more > 0 ? `, and ${more} more` : ''})`
}

/**
 * One STL entry per ticked body, in scene order, each naming only that body: what **Include STL
 * files** adds to a publish. A name is the body's, slugged as a staged STL's is; a body whose name
 * leaves no slug is `body-<n>` (its 1-based place in the scene). A name already taken — in `taken`, or
 * by an earlier body — gets `-2`, `-3`… (compared without letter case), so no file is written twice.
 * Names are given over **every** body, ticked or not, so ticking or hiding one never renames another
 * (`TODO/io-050`).
 *
 * @param {readonly { id: string, name?: string, viewHidden?: boolean }[]} bodies Every body on screen.
 * @param {Iterable<string | null>} [taken] Names already used: staged files, the project file, the README.
 * @param {string} [projectStem] The project file's stem (`TODO/io-049`). When given, each name is
 *   `<stem>_<body>.stl`: GitHub lists a gist's files in byte order of their names, and `_` sorts after
 *   `.`, so `<stem>.md` (the README) and `<stem>.warpcad` stay ahead of every STL. A `-` would not.
 * @param {GistStlParts} [parts] What the person ticked or unticked; a body not named follows its eye.
 * @returns {{ kind: 'stl', name: string, ids: string[] }[]}
 */
export function bodyStlExtras(bodies, taken = [], projectStem = '', parts = {}) {
  const lead = projectStem === '' ? '' : `${projectStem}_`
  /** @type {Set<string>} */
  const used = new Set()
  for (const name of taken) if (typeof name === 'string') used.add(name.toLowerCase())
  /** @type {{ kind: 'stl', name: string, ids: string[] }[]} */
  const extras = []
  bodies.forEach((body, index) => {
    const base = `${lead}${gistExtraFileName('stl', body.name ?? '', `body-${index + 1}`)}`
    const stem = base.slice(0, -GIST_EXTRA_EXTENSIONS.stl.length)
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${stem}-${n}${GIST_EXTRA_EXTENSIONS.stl}`
    used.add(name.toLowerCase())
    if (isStlPartTicked(body, parts)) extras.push({ kind: 'stl', name, ids: [body.id] })
  })
  return extras
}

/**
 * What a service can carry, for the refusal before the tap. `maxFileBytes`: the largest one file
 * (GitHub's raw link serves a gist file whole up to 10 MB, `docs/decisions/gist-storage.md`); `maxFiles`:
 * the most files (a gist's file list is cut at 300; a GitLab snippet holds 10, `TODO/io-046`);
 * `maxTotalBytes`: everything together (a GitLab snippet, 50 MB). `null` is no limit known.
 *
 * @typedef {{ service: string, container: string, maxFileBytes: number | null, maxFiles: number, maxTotalBytes: number | null }} ShareFileLimits
 */

/** @type {Readonly<{ gist: Readonly<ShareFileLimits>, snippet: Readonly<ShareFileLimits> }>} */
export const SHARE_FILE_LIMITS = Object.freeze({
  gist: Object.freeze({ service: 'GitHub', container: 'a gist', maxFileBytes: 10_000_000, maxFiles: 300, maxTotalBytes: null }),
  snippet: Object.freeze({ service: 'GitLab', container: 'a snippet', maxFileBytes: null, maxFiles: 10, maxTotalBytes: 50_000_000 }),
})

/**
 * A size as a person would say it: `512 bytes`, `12 KB`, `1.3 MB`.
 *
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`
  return `${Math.max(0, Math.round(bytes))} bytes`
}

/** `about 1.3 MB`, but `900 bytes` exactly. @param {number} bytes */
const approx = (bytes) => (bytes >= 1000 ? `about ${formatFileSize(bytes)}` : formatFileSize(bytes))

/**
 * The STL files one level would write, as measured (`runGistStlJob` with `measure`): each built file's
 * name and approximate size, and the names that would not build (no solid).
 *
 * @typedef {{ files: { name: string, bytes: number }[], failed: string[] }} GistStlLevelSizes
 */

/**
 * Sizes by level; a level not yet measured is absent.
 *
 * @typedef {Partial<Record<string, GistStlLevelSizes>>} GistStlSizes
 */

/**
 * @param {GistStlLevelSizes | undefined} level
 * @returns {number}
 */
const totalOf = (level) => (level === undefined ? 0 : level.files.reduce((sum, file) => sum + file.bytes, 0))

/**
 * The first rule a level breaks, or `null`: one file over `maxFileBytes`, or all of them over
 * `maxTotalBytes`.
 *
 * @param {GistStlLevelSizes} level
 * @param {ShareFileLimits} limits
 * @param {number} otherBytes
 * @returns {{ kind: 'file', name: string, bytes: number } | { kind: 'total', bytes: number } | null}
 */
function breach(level, limits, otherBytes) {
  if (limits.maxFileBytes !== null) {
    const largest = level.files.reduce((/** @type {{ name: string, bytes: number } | null} */ top, file) => (top === null || file.bytes > top.bytes ? file : top), null)
    if (largest !== null && largest.bytes > limits.maxFileBytes) return { kind: 'file', name: largest.name, bytes: largest.bytes }
  }
  if (limits.maxTotalBytes !== null) {
    const total = totalOf(level) + otherBytes
    if (total > limits.maxTotalBytes) return { kind: 'total', bytes: total }
  }
  return null
}

/**
 * Whether **Include STL files** at `quality` fits the service, checked before the tap: the file count
 * first (a GitLab snippet's ten, `TODO/io-046`), then the sizes measured for that level. A refusal names
 * the file, its size and the limit, and the finest coarser level that fits (`fits`, `null` when none
 * measured does). A level not yet measured passes: the publish checks the files it built.
 *
 * @param {object} input
 * @param {GistStlSizes} input.sizes
 * @param {string} input.quality
 * @param {ShareFileLimits} input.limits
 * @param {number} input.otherFiles The files besides the STLs: the project file, a README, staged notes.
 * @param {number} input.stlFiles How many STL files the publish would write.
 * @param {number} [input.otherBytes] The size of those other files, for a total limit.
 * @returns {{ ok: true } | { ok: false, reason: 'too-many-files' | 'too-large', message: string, fits: string | null, file?: string, bytes?: number }}
 */
export function checkGistStlLevel({ sizes, quality, limits, otherFiles, stlFiles, otherBytes = 0 }) {
  const count = otherFiles + stlFiles
  if (count > limits.maxFiles) {
    return {
      ok: false,
      reason: 'too-many-files',
      fits: null,
      message: `That would be ${count} files, and ${limits.service === 'GitLab' ? 'a GitLab snippet' : 'a GitHub gist'} holds at most ${limits.maxFiles}. Untick Include STL files, or stage fewer files.`,
    }
  }
  const level = sizes[quality]
  if (level === undefined) return { ok: true }
  const broken = breach(level, limits, otherBytes)
  if (broken === null) return { ok: true }
  const coarser = GIST_STL_QUALITIES.slice(0, Math.max(0, GIST_STL_QUALITIES.indexOf(quality))).reverse()
  let fits = null
  let unmeasured = false
  for (const candidate of coarser) {
    const measured = sizes[candidate]
    if (measured === undefined) {
      unmeasured = true
      continue
    }
    if (breach(measured, limits, otherBytes) === null) {
      fits = candidate
      break
    }
  }
  const label = resolutionLabel(quality)
  const what =
    broken.kind === 'file'
      ? `${broken.name} would be ${approx(broken.bytes)} at ${label}, over ${limits.service}'s ${formatFileSize(/** @type {number} */ (limits.maxFileBytes))} limit for one file.`
      : `The STL files would be ${approx(broken.bytes)} in all at ${label}, over ${limits.service}'s ${formatFileSize(/** @type {number} */ (limits.maxTotalBytes))} limit for ${limits.container}.`
  /** @param {string} level */
  const sizeAt = (level) => {
    const measured = /** @type {GistStlLevelSizes} */ (sizes[level])
    return broken.kind === 'file' ? Math.max(0, ...measured.files.map((file) => file.bytes)) : totalOf(measured) + otherBytes
  }
  const advice =
    fits !== null
      ? ` ${resolutionLabel(fits)} fits: ${approx(sizeAt(fits))}.`
      : unmeasured
        ? ' Choose a coarser level.'
        : ` Even ${resolutionLabel(GIST_STL_QUALITIES[0])} is too large. Untick Include STL files, or hide the largest body.`
  return {
    ok: false,
    reason: 'too-large',
    fits,
    message: `${what}${advice}`,
    ...(broken.kind === 'file' ? { file: broken.name } : {}),
    bytes: broken.bytes,
  }
}

/**
 * One Quality option's words: the level, and its one-line size estimate once measured.
 *
 * @param {string} quality
 * @param {GistStlSizes} sizes
 * @returns {string} e.g. `Fine — about 1.2 MB`.
 */
export function gistStlOptionLabel(quality, sizes) {
  const level = sizes[quality]
  return level === undefined ? resolutionLabel(quality) : `${resolutionLabel(quality)} — ${approx(totalOf(level))}`
}

/**
 * The estimate line under the picker: how many files, at which level, how large in all, and any body
 * that would be left out because it has no solid or is hidden (`TODO/io-050`).
 *
 * @param {string} quality
 * @param {GistStlSizes} sizes
 * @param {readonly string[]} [hidden] The hidden bodies getting no file.
 * @returns {string}
 */
export function gistStlEstimateLine(quality, sizes, hidden = []) {
  const level = sizes[quality]
  if (level === undefined) return 'Estimating sizes…'
  const count = level.files.length
  const files = `${count} STL ${count === 1 ? 'file' : 'files'} at ${resolutionLabel(quality)}, ${approx(totalOf(level))} in all. ASCII STL, since a gist holds text.`
  const failed = level.failed.length === 0 ? '' : ` Left out (no solid to export): ${level.failed.join(', ')}.`
  const unseen = hidden.length === 0 ? '' : ` Not included (hidden in the view): ${hidden.join(', ')}.`
  return `${files}${failed}${unseen}`
}
