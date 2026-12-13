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
 * ## Parts (`TODO/io-050`)
 *
 * Each body has a tick: a visible one starts ticked, a hidden one unticked. Only what the person
 * changed is remembered, beside the level, so an untouched body keeps following its eye.
 * {@link measure} measures **every** body, and {@link sizes} leaves out the unticked ones, so a tick
 * updates the count and total at once.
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
  isStlPartTicked,
  normalizeGistStlChoice,
  stlPartsLeftOut,
} from '../core/gistExtras.js'
import { gistFileName } from '../core/gistLink.js'
import { isBodyDrawn } from '../core/visibility.js'
import { useDocumentStore } from './document.js'
import { measureStlLevels, planExtras, stlGroupsOf } from './remoteShare.js'

/** The `localStorage` key prefix; the project id follows. */
export const GIST_STL_KEY_PREFIX = 'warpcad.gistStl.'

/** @typedef {{ includeStl: boolean, stlQuality: string | null, parts?: Record<string, boolean> }} GistStlChoice */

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

  /** The precondition: at least one body (a hidden one can be ticked, `TODO/io-050`). */
  const canInclude = computed(() => documentStore.bodies.length > 0)
  /** Why the checkbox is disabled, or `''`. */
  const whyNot = computed(() => (canInclude.value ? '' : 'Add a body first: there is nothing to export as STL.'))

  /** What the person ticked or unticked by hand, by body id. @type {import('vue').ComputedRef<Record<string, boolean>>} */
  const parts = computed(() => choice.value.parts ?? {})
  /** The hidden bodies that would get no file. */
  const hiddenNames = computed(() => stlPartsLeftOut(/** @type {any} */ (documentStore.bodies), parts.value).hidden)

  /**
   * Every level as measured, over every body; `{}` until measured and again after any change to the
   * project. Plain data, replaced whole (never deep-reactive).
   *
   * @type {import('vue').ShallowRef<import('../core/gistExtras.js').GistStlSizes>}
   */
  const measured = shallowRef({})
  /** The staged files the measurement was taken with: they decide which names a body steps around. */
  const measuredExtras = shallowRef(/** @type {readonly string[] | undefined} */ (undefined))
  const estimating = ref(false)
  let generation = 0

  watch(
    () => documentStore.version,
    () => {
      // Runs on every edit for the app's lifetime (the File menu's publisher makes this store at start):
      // nothing is replaced unless there was something to outdate.
      generation += 1
      if (Object.keys(measured.value).length > 0) measured.value = {}
      if (estimating.value) estimating.value = false
    },
    { flush: 'sync' }
  )

  /** The project file's name a publish would write, for naming around it. */
  function projectFileName() {
    return gistFileName(toRaw(documentStore.raw).name() || 'project')
  }

  /**
   * A publish's choice with every body ticked: what is measured.
   *
   * @param {readonly string[] | undefined} extras
   */
  function everyPart(extras) {
    const all = Object.fromEntries(toRaw(documentStore.raw).bodies().map((body) => [body.id, true]))
    return { ...(extras === undefined ? {} : { extras }), includeStl: true, parts: all }
  }

  /** Each body's own STL name, by body id. */
  const nameOf = computed(() => {
    void documentStore.version
    const { own } = planExtras(toRaw(documentStore.raw), everyPart(measuredExtras.value), [projectFileName()])
    return new Map(own.map((entry) => [entry.ids[0], entry.name]))
  })

  /** The sizes of what would be written: the measurement without the unticked bodies' files. */
  const sizes = computed({
    get() {
      const levels = Object.entries(measured.value)
      if (levels.length === 0) return measured.value
      const skip = new Set(documentStore.bodies.filter((body) => !isStlPartTicked(/** @type {any} */ (body), parts.value)).map((body) => nameOf.value.get(body.id)))
      return Object.fromEntries(
        levels.map(([level, size]) => [level, { files: size?.files.filter((file) => !skip.has(file.name)) ?? [], failed: size?.failed.filter((name) => !skip.has(name)) ?? [] }])
      )
    },
    set(next) {
      measured.value = next
    },
  })

  /** The **Parts** list: one row a body. `empty`: measured, and it has no solid at any level. */
  const partRows = computed(() => {
    const levels = Object.values(measured.value)
    return documentStore.bodies.map((body) => {
      const name = nameOf.value.get(body.id) ?? ''
      const empty = levels.length > 0 && levels.every((level) => level?.failed.includes(name))
      return {
        id: body.id,
        name: body.name,
        hidden: !isBodyDrawn(/** @type {any} */ (body)),
        ticked: !empty && isStlPartTicked(/** @type {any} */ (body), parts.value),
        empty,
      }
    })
  })

  /**
   * Tick or untick one body. Only a difference from its eye is kept, and ids gone from the scene are
   * dropped.
   *
   * @param {string} id
   * @param {boolean} on
   */
  function setPart(id, on) {
    const bodies = documentStore.bodies
    const body = bodies.find((candidate) => candidate.id === id)
    if (body === undefined) return
    const next = Object.fromEntries(bodies.filter((other) => Object.hasOwn(parts.value, other.id)).map((other) => [other.id, parts.value[other.id]]))
    if (on === isBodyDrawn(/** @type {any} */ (body))) delete next[id]
    else next[id] = on
    const { includeStl, stlQuality } = choice.value
    save(Object.keys(next).length === 0 ? { includeStl, stlQuality } : { includeStl, stlQuality, parts: next })
  }

  /**
   * Measure every body's STL, and the staged ones, at all four levels, in the export worker.
   *
   * @param {{ extras?: readonly string[] }} [options] `extras`: the staged files left ticked.
   * @returns {Promise<void>}
   */
  async function measure(options = {}) {
    const mine = (generation += 1)
    estimating.value = true
    measuredExtras.value = options.extras
    const raw = toRaw(documentStore.raw)
    const groups = stlGroupsOf(raw, everyPart(options.extras), [projectFileName()])
    const result = await measureStlLevels(raw, groups)
    if (mine !== generation) return
    measured.value = result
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
    void documentStore.version
    const raw = toRaw(documentStore.raw)
    const { staged, own } = planExtras(raw, { ...options, includeStl: true, parts: parts.value }, [projectFileName()])
    if (own.length === 0 && documentStore.bodies.length > 0) return 'Tick a part to include'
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

  return { includeStl, stlQuality, setIncludeStl, setStlQuality, canInclude, whyNot, parts, partRows, hiddenNames, setPart, sizes, estimating, measure, refusal, refusalFor }
})
