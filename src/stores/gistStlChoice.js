// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * **Include STL files** and its **Quality** for a gist publish (`TODO/FIND-io-048`): the person's
 * choice, remembered **per project on this device**, and the size each level would publish at.
 *
 * ## Where the choice lives
 *
 * In `localStorage`, under `warpcad.gistStl.<project id>` (the document's merge project id, which a
 * saved file carries, so reopening the project finds it). Never in the document: it is how this person
 * likes to publish, not part of the design, and an agent never sets it (the same reasoning as the
 * README text limit beside it, which is device-wide). A project with no id yet, or a browser that
 * refuses storage, keeps the choice for this session only. Off by default, so a plain publish is
 * unchanged; with no level chosen, the design's resolution is used.
 *
 * ## Sizes, measured off the main thread
 *
 * {@link measure} asks the export worker for every STL's size at each of the four levels
 * (`remoteShare.measureStlLevels`): the design's level from the live bodies, the others re-folded in
 * the worker. Any change to the project outdates them. `refusal` is core's `checkGistStlLevel` for a
 * gist: the Share sheet and the Save-as-gist dialog disable their publish while it is non-empty.
 *
 * @module stores/gistStlChoice
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef, toRaw, watch } from 'vue'

import {
  SHARE_FILE_LIMITS,
  checkGistStlLevel,
  defaultGistStlQuality,
  isGistStlQuality,
  normalizeGistStlChoice,
} from '../core/gistExtras.js'
import { gistFileName } from '../core/gistLink.js'
import { isBodyDrawn } from '../core/visibility.js'
import { useDocumentStore } from './document.js'
import { measureStlLevels, planExtras, stlGroupsOf } from './remoteShare.js'

/** The `localStorage` key prefix; the project id follows. */
export const GIST_STL_KEY_PREFIX = 'warpcad.gistStl.'

/** @typedef {{ includeStl: boolean, stlQuality: string | null }} GistStlChoice */

/** @returns {Storage | null} */
function storage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export const useGistStlChoiceStore = defineStore('gistStlChoice', () => {
  const documentStore = useDocumentStore()

  /** Bumped on every change this store makes, so a read of storage is redone. */
  const revision = ref(0)
  /** This session's choices by project key: what wins when storage refuses, and the id-less project's. */
  /** @type {Map<string, GistStlChoice>} */
  const memory = new Map()

  /** The open project's key: its merge project id, `''` before it has one. */
  const projectKey = computed(() => {
    void documentStore.version
    void documentStore.loadRevision
    return toRaw(documentStore.raw).mergeState().projectId ?? ''
  })

  /**
   * @param {string} key
   * @returns {GistStlChoice}
   */
  function load(key) {
    const remembered = memory.get(key)
    if (remembered !== undefined) return remembered
    if (key === '') return normalizeGistStlChoice(undefined)
    try {
      const text = storage()?.getItem(`${GIST_STL_KEY_PREFIX}${key}`) ?? null
      return normalizeGistStlChoice(text === null ? undefined : JSON.parse(text))
    } catch {
      return normalizeGistStlChoice(undefined)
    }
  }

  const choice = computed(() => {
    void revision.value
    return load(projectKey.value)
  })

  /** **Include STL files**: off unless this person turned it on for this project. */
  const includeStl = computed(() => choice.value.includeStl)
  /** The level the STLs are built at: the one chosen, else the design's (Normal for a Legacy design). */
  const stlQuality = computed(() => choice.value.stlQuality ?? defaultGistStlQuality(documentStore.resolution))

  /** @param {GistStlChoice} next */
  function save(next) {
    const key = projectKey.value
    memory.set(key, next)
    revision.value += 1
    if (key === '') return
    try {
      storage()?.setItem(`${GIST_STL_KEY_PREFIX}${key}`, JSON.stringify(next))
    } catch {
      /* private window or blocked storage: remembered for this session only */
    }
  }

  /** @param {boolean} on */
  function setIncludeStl(on) {
    save({ ...choice.value, includeStl: on === true })
  }

  /** @param {string} level One of `GIST_STL_QUALITIES`; anything else is ignored. */
  function setStlQuality(level) {
    if (!isGistStlQuality(level)) return
    save({ ...choice.value, stlQuality: level })
  }

  /** The precondition: at least one visible body. */
  const canInclude = computed(() => documentStore.bodies.some((body) => isBodyDrawn(/** @type {any} */ (body))))
  /** Why the checkbox is disabled, or `''`. */
  const whyNot = computed(() => {
    if (canInclude.value) return ''
    return documentStore.bodies.length === 0
      ? 'Add a body first: there is nothing to export as STL.'
      : 'Every body is hidden: show one to export it as STL.'
  })

  /**
   * The sizes by level, `{}` until measured and again after any change to the project.
   * Plain data, replaced whole (never deep-reactive).
   *
   * @type {import('vue').ShallowRef<import('../core/gistExtras.js').GistStlSizes>}
   */
  const sizes = shallowRef({})
  const estimating = ref(false)
  let generation = 0

  watch(
    () => documentStore.version,
    () => {
      // Runs on every edit for the app's lifetime (the File menu's publisher makes this store at start):
      // nothing is replaced unless there was something to outdate.
      generation += 1
      if (Object.keys(sizes.value).length > 0) sizes.value = {}
      if (estimating.value) estimating.value = false
    },
    { flush: 'sync' }
  )

  /** The project file's name a publish would write, for naming around it. */
  function projectFileName() {
    return gistFileName(toRaw(documentStore.raw).name() || 'project')
  }

  /**
   * Measure every STL the publish would write at all four levels, in the export worker.
   *
   * @param {{ extras?: readonly string[] }} [options] `extras`: the staged files left ticked.
   * @returns {Promise<void>}
   */
  async function measure(options = {}) {
    const mine = (generation += 1)
    estimating.value = true
    const raw = toRaw(documentStore.raw)
    const groups = stlGroupsOf(raw, { ...options, includeStl: true }, [projectFileName()])
    const measured = await measureStlLevels(raw, groups)
    if (mine !== generation) return
    sizes.value = measured
    estimating.value = false
  }

  /**
   * The refusal before the tap for a gist, `''` when the chosen level fits (or the option is off).
   *
   * @param {{ extras?: readonly string[] }} [options]
   * @returns {string}
   */
  function refusalFor(options = {}) {
    if (!includeStl.value) return ''
    const raw = toRaw(documentStore.raw)
    const { staged, own } = planExtras(raw, { ...options, includeStl: true }, [projectFileName()])
    const notes = staged.filter((extra) => extra.kind === 'note').length
    const stlFiles = staged.length - notes + own.length
    const check = checkGistStlLevel({ sizes: sizes.value, quality: stlQuality.value, limits: SHARE_FILE_LIMITS.gist, otherFiles: 2 + notes, stlFiles })
    return check.ok ? '' : check.message
  }

  /** {@link refusalFor} with every staged file included. */
  const refusal = computed(() => {
    void documentStore.version
    return refusalFor()
  })

  return { includeStl, stlQuality, setIncludeStl, setStlQuality, canInclude, whyNot, sizes, estimating, measure, refusal, refusalFor }
})
