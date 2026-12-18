// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/FIND-core-124`: **the one table of document settings** — the project metadata that lives
 * outside the fold and outside both undo stacks: it builds nothing, so changing it re-folds
 * nothing, and Undo neither reaches it nor is disturbed by it. Each is one last-writer-wins
 * merge register (`docs/decisions/document-sync.md`).
 *
 * Every place that used to name each setting by hand walks this table instead: the document's
 * captured state (so a failed `batch` or merge puts every setting back, and Undo does not), the
 * transaction mark and stamping (`mergeMark`, `stampSince`), the metadata a loaded file derives
 * (`deriveLegacy`) and the merge section laid over it (`applyMergeOverlay`), a load
 * (`loadEntries`), a merge (`mergeFrom`), and the file's merge section, written
 * (`merge/section.js`) and read (`merge/validate.js`).
 *
 * ## Adding a setting
 *
 * 1. Add **one row** below, at the end (the order is `REGISTER_NAMES`' order, and so the order the
 *    section writes its keys in — appending keeps every existing file byte-identical).
 * 2. Add its register name to `REGISTER_NAMES` and the `MergeRegisters` typedef in
 *    `merge/state.js`, its field to {@link DocumentSettingValues}, and its getter and setter to the
 *    document (`document.js`: the setter validates, compares, then `writeSetting`, and is listed in
 *    `STAMPED_MUTATORS`). A `section` row also needs its field on `MergeOverlay`
 *    (`merge/validate.js`) for the type checker.
 * 3. Fill the three answer columns (`undoneByMergeUndo`, `savedByTheSave`, `words`); a row without them fails
 *    the spec.
 * 4. Add a sample value to `SAMPLES` in `documentSettings.spec.js`.
 *
 * `documentSettings.spec.js` enforces it: every register beyond the fold's own two must be a row
 * here, every `set…` method of the document must be a row's setter (or be named there as not a
 * setting), and every row is looped through batch rollback, a failed merge, Undo and Redo, so a
 * new row is covered without a new test.
 *
 * ## Where a setting is saved (`file`)
 *
 * - `stateLine`: the value is a field of the file's state line (`project.js` writes and reads it),
 *   and only its stamp goes under `merge.registers`. Only the two oldest settings; a released build
 *   refuses a name under `merge.registers` it does not know, so **no new row may use it**.
 * - `section`: value and stamp together as `merge.<register>: [value, stamp]`, beside `project`. An
 *   older build ignores an unknown key of the section, so it still opens the file (and drops the
 *   setting if it saves). A clear is written too (`[null, stamp]`, `['', stamp]`, `[[], stamp]`), so
 *   it keeps beating an older set after a reload. This is the kind every new row uses.
 *
 * ## What is not here
 *
 * The fold's own registers ({@link FOLD_REGISTERS}: the rollback marker and the design resolution)
 * are part of every captured state already and are put back by an Undo too. The view hides
 * (`TODO/ui-089`, one stamped switch per body and part) and the prompts (`TODO/ai-031`, a grow-only
 * set) are document metadata like these, but not one register each, so the document handles them by
 * name beside the table; the same spec covers them by name.
 *
 * Framework-free.
 *
 * @module core/documentSettings
 */

import { AI_STEP_LIMIT, checkAiStepLimit, isAiStepLimit } from './aiBudget.js'
import { DEFAULT_BUILD_VOLUME, normalizeBuildVolume, sameBuildVolume } from './buildVolume.js'
import { cleanDescription } from './description.js'
import { copyGistExtras, normalizeGistExtras, sameGistExtras } from './gistExtras.js'
import { normalizeGistField, sameGistField } from './gistField.js'
import { INSTRUCTIONS_MAX_LENGTH, cleanText } from './intent.js'
import { cleanProjectName } from './projectName.js'
import { normalizeSnippetField, sameSnippetField } from './snippetField.js'

/** @typedef {import('./replica.js').Stamp} Stamp */

/**
 * The settings' live values, by register name — the document holds one of these, replaced, never
 * mutated in place, so a captured state and a transaction's mark can hold it by reference.
 *
 * @typedef {object} DocumentSettingValues
 * @property {string} standingInstructions `TODO/ai-003`: free text injected into every agent turn.
 * @property {import('./buildVolume.js').BuildVolume} buildVolume `TODO/io-007`: the printer's build volume.
 * @property {import('./gistField.js').GistField | null} gist `TODO/io-017`: the gist this project is published as.
 * @property {string} description `TODO/io-023`: the project's description for people.
 * @property {number} aiRecordsPerTurn `TODO/ai-033`: the AI step limit, set only by a person.
 * @property {string} name `TODO/io-040`: the project's name.
 * @property {import('./gistExtras.js').GistExtra[]} gistExtras `TODO/io-040`: the files staged for the next gist publish.
 * @property {import('./snippetField.js').SnippetField | null} snippet `TODO/io-045`: the GitLab snippet this project is saved as.
 */

/** @typedef {keyof DocumentSettingValues} SettingRegister */

/**
 * What `merge/validate.js` hands a `section` row's reader: the stamp reader (counts the stamp
 * toward the file's highest counter; throws the section error naming `where`), a way to refuse the
 * file with a message, and a test for that error.
 *
 * @typedef {object} SectionReader
 * @property {(raw: unknown, where: string) => Stamp} stamp
 * @property {(message: string) => never} fail
 * @property {(error: unknown) => boolean} isSectionError
 */

/**
 * One document setting.
 *
 * @typedef {object} DocumentSetting
 * @property {SettingRegister} register The merge register's name, and the field of
 *   {@link DocumentSettingValues}.
 * @property {string} get The document's getter.
 * @property {string} set The document's setter.
 * @property {'stateLine' | 'section'} file Where a save carries the value; see the module note.
 * @property {() => any} initial A fresh default: a new document's value, and what a load starts from.
 *   A register is derived for a loaded file only when the value differs from it.
 * @property {boolean} undoneByMergeUndo `TODO/core-126`: whether **Undo merge** and **Undo AI turn** put the
 *   setting back (`planMergeUndo`). `false` for the gist and the snippet: they record an external fact (this
 *   project is published as that gist or snippet), which an undo cannot take back. Whether they should be is a
 *   product question (`TODO/OWNER.md`); the column keeps today's answer.
 * @property {boolean} savedByTheSave `TODO/core-126`: whether a save writes the setting itself (the gist and the
 *   snippet: the save that creates the field), so a copy written by that save cannot carry it and a comparison
 *   with it leaves the field out (`sameButForSaveField`).
 * @property {string} words What the "Merged …" line calls the setting when it is the only thing a merge brought.
 * @property {(a: any, b: any) => boolean} same Whether two values say the same thing — what decides
 *   that a transaction wrote the register.
 * @property {(value: any) => any} copy A fresh copy, for a register's value and a getter's answer.
 * @property {(raw: unknown) => any} fromMerged The live value for a merged register's value, which
 *   came from another replica: normalised as a setter would, the default when absent or `null`.
 * @property {(raw: unknown) => any} [fromStateLine] `stateLine` rows: the live value for the state
 *   line's field as `parseProject` hands it to `loadEntries` (`undefined` when absent).
 * @property {(value: unknown) => unknown} [encode] `section` rows: the value a save writes for the
 *   register's value, or `undefined` to write nothing at all.
 * @property {(raw: unknown, reader: SectionReader) => { value: [any, Stamp] } | { problem: string }} [read]
 *   `section` rows: the section's `[value, stamp]`, untrusted — validated and normalised as a setter
 *   would, a malformed one refusing the file by name (`reader.fail`), or (the AI step limit only)
 *   dropped with the reason, which `project.js` names in its load warning.
 */

/**
 * A `[value, stamp]` pair's shape, or refuse the file in the row's words.
 *
 * @param {unknown} raw
 * @param {SectionReader} reader
 * @param {string} message
 * @param {(value: unknown) => boolean} [valueOk]
 * @returns {[unknown, unknown]}
 */
function pairOf(raw, reader, message, valueOk = () => true) {
  if (!Array.isArray(raw) || raw.length !== 2 || !valueOk(raw[0])) reader.fail(message)
  return /** @type {[unknown, unknown]} */ (raw)
}

/**
 * A row for a record-like value that is `null` when unset (the gist, the snippet).
 *
 * @param {object} spec
 * @param {'gist' | 'snippet'} spec.register
 * @param {string} spec.set
 * @param {(value: unknown) => any} spec.normalize Throws on a value a setter would refuse.
 * @param {(a: any, b: any) => boolean} spec.same
 * @param {string} spec.noun For the refusal: `not a <noun>`.
 * @param {string} spec.words The "Merged …" line's name for it.
 * @returns {DocumentSetting}
 */
function fieldRow({ register, set, normalize, same, noun, words }) {
  return {
    register,
    get: register,
    set,
    file: 'section',
    undoneByMergeUndo: false,
    savedByTheSave: true,
    words,
    initial: () => null,
    same,
    copy: (value) => (value === null ? null : { ...value }),
    fromMerged: (raw) => (raw === undefined || raw === null ? null : normalize(raw)),
    encode: (value) => value ?? null,
    read(raw, reader) {
      const pair = pairOf(raw, reader, `merge: \`${register}\` must be [value, stamp]`)
      const stamp = reader.stamp(pair[1], `\`${register}\``)
      let value = null
      if (pair[0] !== null) {
        try {
          value = normalize(pair[0])
        } catch (error) {
          reader.fail(`merge: \`${register}\` — ${error instanceof Error ? error.message : `not a ${noun}`}`)
        }
      }
      return { value: [value, stamp] }
    },
  }
}

/**
 * A row for cleaned text, `''` when unset (the description, the name).
 *
 * @param {object} spec
 * @param {'description' | 'name'} spec.register
 * @param {string} spec.set
 * @param {(value: string) => string} spec.clean
 * @param {string} spec.words The "Merged …" line's name for it.
 * @returns {DocumentSetting}
 */
function textRow({ register, set, clean, words }) {
  return {
    register,
    get: register,
    set,
    file: 'section',
    undoneByMergeUndo: true,
    savedByTheSave: false,
    words,
    initial: () => '',
    same: (a, b) => a === b,
    copy: (value) => value,
    fromMerged: (raw) => clean(/** @type {string} */ (raw ?? '')),
    encode: (value) => (typeof value === 'string' ? value : ''),
    read(raw, reader) {
      const pair = pairOf(raw, reader, `merge: \`${register}\` must be [text, stamp]`, (value) => typeof value === 'string')
      return { value: [clean(/** @type {string} */ (pair[0])), reader.stamp(pair[1], `\`${register}\``)] }
    },
  }
}

/**
 * The table. **Order matters**: it is `REGISTER_NAMES`' order after the fold registers, and the order
 * `merge/section.js` writes the `section` rows' keys in. Append; never reorder.
 *
 * @type {readonly DocumentSetting[]}
 */
export const DOCUMENT_SETTINGS = Object.freeze([
  /** @type {DocumentSetting} */ ({
    register: 'standingInstructions',
    get: 'standingInstructions',
    set: 'setStandingInstructions',
    file: 'stateLine',
    undoneByMergeUndo: true,
    savedByTheSave: false,
    words: 'the standing instructions',
    initial: () => '',
    same: (a, b) => a === b,
    copy: (value) => value,
    fromMerged: (raw) => cleanText(raw ?? '', INSTRUCTIONS_MAX_LENGTH),
    fromStateLine: (raw) => cleanText(raw, INSTRUCTIONS_MAX_LENGTH),
  }),
  /** @type {DocumentSetting} */ ({
    register: 'buildVolume',
    get: 'buildVolume',
    set: 'setBuildVolume',
    file: 'stateLine',
    undoneByMergeUndo: true,
    savedByTheSave: false,
    words: 'the build volume',
    initial: () => ({ ...DEFAULT_BUILD_VOLUME }),
    same: sameBuildVolume,
    copy: (value) => ({ ...value }),
    fromMerged: (raw) => (raw === undefined || raw === null ? { ...DEFAULT_BUILD_VOLUME } : normalizeBuildVolume(/** @type {any} */ (raw))),
    fromStateLine: (raw) => (raw === undefined ? { ...DEFAULT_BUILD_VOLUME } : normalizeBuildVolume(/** @type {any} */ (raw))),
  }),
  fieldRow({ register: 'gist', set: 'setGist', normalize: normalizeGistField, same: sameGistField, noun: 'gist', words: 'the gist link' }),
  textRow({ register: 'description', set: 'setDescription', clean: cleanDescription, words: 'the description' }),
  /** @type {DocumentSetting} */ ({
    register: 'aiRecordsPerTurn',
    get: 'aiRecordsPerTurn',
    set: 'setAiRecordsPerTurn',
    file: 'section',
    undoneByMergeUndo: true,
    savedByTheSave: false,
    words: 'the AI step limit',
    initial: () => AI_STEP_LIMIT.default,
    same: (a, b) => a === b,
    copy: (value) => value,
    fromMerged: (raw) => (isAiStepLimit(raw) ? raw : AI_STEP_LIMIT.default),
    // Written only once a person has set it, and only a number.
    encode: (value) => (typeof value === 'number' ? value : undefined),
    // A setting about how much an agent may do must never cost the user the file: a bad one is
    // dropped, with the reason, and the default applies.
    read(raw, reader) {
      if (!Array.isArray(raw) || raw.length !== 2) return { problem: 'it is not [steps, stamp]' }
      const verdict = checkAiStepLimit(raw[0])
      if (!verdict.ok) return { problem: verdict.reason }
      try {
        return { value: [verdict.value, reader.stamp(raw[1], '`aiRecordsPerTurn`')] }
      } catch (error) {
        if (!reader.isSectionError(error)) throw error
        return { problem: /** @type {Error} */ (error).message.replace(/^merge: /, '') }
      }
    },
  }),
  textRow({ register: 'name', set: 'setName', clean: cleanProjectName, words: 'the project name' }),
  /** @type {DocumentSetting} */ ({
    register: 'gistExtras',
    get: 'gistExtras',
    set: 'setGistExtras',
    file: 'section',
    undoneByMergeUndo: true,
    savedByTheSave: false,
    words: 'the files staged for the gist',
    initial: () => [],
    same: sameGistExtras,
    copy: copyGistExtras,
    fromMerged: (raw) => normalizeGistExtras(raw ?? []),
    encode: (value) => (Array.isArray(value) ? value : []),
    read(raw, reader) {
      const pair = pairOf(raw, reader, 'merge: `gistExtras` must be [list, stamp]', Array.isArray)
      return { value: [normalizeGistExtras(pair[0]), reader.stamp(pair[1], '`gistExtras`')] }
    },
  }),
  fieldRow({ register: 'snippet', set: 'setSnippet', normalize: normalizeSnippetField, same: sameSnippetField, noun: 'snippet', words: 'the GitLab snippet link' }),
])

/** The registers the fold owns, which every captured state already carries; not settings. */
export const FOLD_REGISTERS = Object.freeze(/** @type {const} */ (['rollbackAfter', 'resolution']))

/** The rows whose value and stamp travel together in the file's merge section, in table order. */
export const SECTION_SETTINGS = Object.freeze(DOCUMENT_SETTINGS.filter((setting) => setting.file === 'section'))

/**
 * Every setting at its default: a new document's, and what a load starts from.
 *
 * @returns {DocumentSettingValues}
 */
export function initialSettings() {
  return /** @type {DocumentSettingValues} */ (Object.fromEntries(DOCUMENT_SETTINGS.map((setting) => [setting.register, setting.initial()])))
}

const SETTING_BY_REGISTER = new Map(DOCUMENT_SETTINGS.map((setting) => [setting.register, setting]))

/**
 * The row for a setting's register.
 *
 * @param {SettingRegister} register
 * @returns {DocumentSetting}
 */
export function settingOf(register) {
  const setting = SETTING_BY_REGISTER.get(register)
  if (setting === undefined) throw new Error(`documentSettings: "${String(register)}" is not a document setting`)
  return setting
}
