// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'

import { observe } from '../core/__fixtures__/documentObservation.js'
import { createDocument } from '../core/document.js'
import * as kernelBooleans from '../core/kernel/retessellate.js'
import { parseNdjson, serializeNdjson } from '../core/ndjson.js'
import { serializeProject } from '../core/project.js'
import { foldProjectText, runSharedBuildJob } from '../core/sharedBuild.js'
import { SHARED_BUILD_TIME_LIMIT_MS, setSharedBuildWorkerFactory } from '../core/sharedBuildClient.js'
import { useDocumentStore } from './document.js'
import { useFileMenuStore } from './fileMenu.js'
import { usePersistenceStore } from './persistence.js'
import { GIST_PROVIDER, createLinkState } from './remoteShare.js'
import { useShareStore } from './share.js'
import { useSharedOpenStore } from './sharedOpen.js'
import { useTimelineStore } from './timeline.js'

/**
 * `TODO/ui-091`: the Shared view holds the decoded project's description and offers it once per
 * link, as a popup — never for the owner's own link, never before the project is ready.
 */

const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }

/** @param {string} [description] */
function recordsWith(description = '') {
  const doc = createDocument({ mintProjectId: () => 'senderproject0001' })
  doc.append(CUBE, { origin: 'local' })
  if (description !== '') doc.setDescription(description, { origin: 'local' })
  return parseNdjson(serializeProject(doc)).records
}

/** @param {object[]} records */
const decoded = (records) => /** @type {any} */ ({ ok: true, records, name: 'Duct', note: '' })

beforeEach(() => setActivePinia(createPinia()))

describe('share store — the description popup (TODO/ui-091)', () => {
  it('exposes the decoded project’s description once ready, and nothing while opening or incomplete', async () => {
    const share = useShareStore()
    const token = share.begin()
    expect(share.description).toBe('')
    expect(share.offerAbout(false)).toBe(false)
    expect(share.aboutOpen).toBe(false)
    share.fail(token, 'malformed')
    expect(share.offerAbout(false)).toBe(false)
    expect(share.aboutOpen).toBe(false)

    const next = share.begin()
    expect(await share.show(next, decoded(recordsWith('Fan duct. **Print upright.**')))).toBe(true)
    expect(share.description).toBe('Fan duct. **Print upright.**')
  })

  it('opens once per link; reopening is by openAbout only', async () => {
    const share = useShareStore()
    await share.show(share.begin(), decoded(recordsWith('Fan duct')))
    expect(share.offerAbout(false)).toBe(true)
    expect(share.aboutOpen).toBe(true)
    share.closeAbout()
    expect(share.aboutOpen).toBe(false)
    expect(share.offerAbout(false)).toBe(false)
    expect(share.aboutOpen).toBe(false)
    share.openAbout()
    expect(share.aboutOpen).toBe(true)
  })

  it('does not open for the owner’s own link, but the About button still can', async () => {
    const share = useShareStore()
    await share.show(share.begin(), decoded(recordsWith('Fan duct')))
    expect(share.offerAbout(true)).toBe(false)
    expect(share.aboutOpen).toBe(false)
    share.openAbout()
    expect(share.aboutOpen).toBe(true)
  })

  it('does not open for a project with no description, and openAbout is a no-op for it', async () => {
    const share = useShareStore()
    await share.show(share.begin(), decoded(recordsWith()))
    expect(share.offerAbout(false)).toBe(false)
    share.openAbout()
    expect(share.aboutOpen).toBe(false)
  })

  it('a new link offers again; leaving clears the state', async () => {
    const share = useShareStore()
    await share.show(share.begin(), decoded(recordsWith('One')))
    share.offerAbout(false)
    share.closeAbout()
    await share.show(share.begin(), decoded(recordsWith('Two')))
    expect(share.aboutOpen).toBe(false)
    expect(share.offerAbout(false)).toBe(true)
    share.leave()
    expect(share.aboutOpen).toBe(false)
    expect(share.description).toBe('')
  })
})

/**
 * A stand-in for `sharedBuild.worker.js` at the boundary (`CLAUDE.md`): it announces itself, then
 * runs the real job out of band — or never answers (`silent`), as a runaway build would not.
 */
class FakeBuildWorker {
  /** @param {'answer' | 'silent'} behaviour */
  constructor(behaviour) {
    this.behaviour = behaviour
    /** @type {Record<string, Function[]>} */
    this.listeners = { message: [], error: [] }
    this.terminated = false
    queueMicrotask(() => this.emit('message', { data: { ready: true } }))
  }

  /** @param {string} type @param {Function} listener */
  addEventListener(type, listener) {
    this.listeners[type]?.push(listener)
  }

  /** @param {string} type @param {Function} listener */
  removeEventListener(type, listener) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((entry) => entry !== listener)
  }

  terminate() {
    this.terminated = true
  }

  /** @param {string} type @param {any} event */
  emit(type, event) {
    if (this.terminated) return
    for (const listener of [...(this.listeners[type] ?? [])]) listener(event)
  }

  /** @param {{ text: string }} message */
  postMessage(message) {
    this.text = message.text
    if (this.behaviour === 'silent') return
    setTimeout(() => this.emit('message', { data: { ok: true, result: runSharedBuildJob(message.text) } }), 0)
  }
}

/** @param {'answer' | 'silent'} behaviour */
function useFakeBuildWorker(behaviour) {
  /** @type {FakeBuildWorker[]} */
  const made = []
  setSharedBuildWorkerFactory(() => {
    const worker = new FakeBuildWorker(behaviour)
    made.push(worker)
    return /** @type {any} */ (worker)
  })
  return made
}

/** Let the fake worker's ready message and any zero-delay answer arrive. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('share store — a shared project is built in a worker, with Cancel and a time limit (TODO/FIND-core-123)', () => {
  afterEach(() => {
    setSharedBuildWorkerFactory(null)
    vi.useRealTimers()
  })

  it('stays on the opening screen while the worker builds, then shows the project', async () => {
    const made = useFakeBuildWorker('answer')
    const share = useShareStore()
    const pending = share.show(share.begin(), decoded(recordsWith('Fan duct')))
    expect(share.phase).toBe('opening')
    expect(share.document()).toBeNull()
    await expect(pending).resolves.toBe(true)
    expect(made).toHaveLength(1)
    expect(share.phase).toBe('ready')
    expect(share.description).toBe('Fan duct')
    expect(share.document()?.bodies().map((body) => body.id)).toEqual(['cube-1'])
    expect(useTimelineStore().watching).toBe(true)
  })

  it('Cancel stops the build, says why, and leaves no state behind', async () => {
    const made = useFakeBuildWorker('silent')
    const share = useShareStore()
    const timeline = useTimelineStore()
    const persistence = usePersistenceStore()
    const revision = share.revision
    const pending = share.show(share.begin(), decoded(recordsWith('Fan duct')))
    await settle()
    expect(share.phase).toBe('opening')

    share.cancel()
    expect(share.phase).toBe('incomplete')
    expect(share.reason).toBe('cancelled')
    await expect(pending).resolves.toBe(false)
    expect(made[0].terminated).toBe(true)
    expect(share.document()).toBeNull()
    expect(share.description).toBe('')
    expect(share.aboutOpen).toBe(false)
    expect(share.revision).toBe(revision)
    expect(timeline.watching).toBe(false)
    // Opening never writes: autosave stays suspended until the person leaves for the editor.
    expect(persistence.autosaveSuspended).toBe(true)

    share.start()
    expect(share.phase).toBe('off')
    expect(share.reason).toBe('')
    expect(persistence.autosaveSuspended).toBe(false)
  })

  it('an answer that arrives after Cancel is dropped', async () => {
    const made = useFakeBuildWorker('silent')
    const share = useShareStore()
    const records = recordsWith()
    const pending = share.show(share.begin(), decoded(records))
    await settle()
    share.cancel()
    await pending
    // The worker was terminated; even if its answer were already queued, nothing reads it.
    made[0].terminated = false
    made[0].emit('message', { data: { ok: true, result: runSharedBuildJob(/** @type {string} */ (made[0].text)) } })
    await settle()
    expect(share.phase).toBe('incomplete')
    expect(share.document()).toBeNull()
  })

  it('the time limit stops a build that runs too long and says so', async () => {
    vi.useFakeTimers()
    const made = useFakeBuildWorker('silent')
    const share = useShareStore()
    const pending = share.show(share.begin(), decoded(recordsWith()))
    await vi.advanceTimersByTimeAsync(SHARED_BUILD_TIME_LIMIT_MS)
    await expect(pending).resolves.toBe(false)
    expect(share.phase).toBe('incomplete')
    expect(share.reason).toBe('too-slow')
    expect(made[0].terminated).toBe(true)
    expect(share.document()).toBeNull()
  })

  it('Cancel before the link has even been read stops it from being shown', async () => {
    const share = useShareStore()
    const token = share.begin()
    share.cancel()
    expect(await share.show(token, decoded(recordsWith()))).toBe(false)
    expect(share.phase).toBe('incomplete')
    expect(share.reason).toBe('cancelled')
  })

  it('Cancel does nothing once the project is showing', async () => {
    const share = useShareStore()
    await share.show(share.begin(), decoded(recordsWith()))
    share.cancel()
    expect(share.phase).toBe('ready')
    expect(share.document()).not.toBeNull()
  })

  it('a newer link stops the older build', async () => {
    const made = useFakeBuildWorker('silent')
    const share = useShareStore()
    const older = share.show(share.begin(), decoded(recordsWith()))
    await settle()
    share.begin()
    await expect(older).resolves.toBe(false)
    expect(made[0].terminated).toBe(true)
    expect(share.phase).toBe('opening')
  })
})

/**
 * `TODO/FIND-core-129`: **Make my own copy to edit** loads the copy into the live document. The
 * copy is the shared text with a new project id, so every record matches what the worker built for
 * the Shared view; the load takes those values instead of building the project again on the main
 * thread. Counted, not timed: the copy's load runs no boolean here.
 */
describe('share store — Make my own copy takes what the Shared view built (TODO/FIND-core-129)', () => {
  afterEach(() => {
    setSharedBuildWorkerFactory(null)
    vi.restoreAllMocks()
  })

  /**
   * A chain of spheres, each unioned into the last: every row past the first is a boolean. Also
   * the project as it stood one union earlier — the same project, an ancestor of it.
   */
  function chainProject(lastDiameter = 20) {
    const doc = createDocument({ mintProjectId: () => 'chainproject0001' })
    doc.append({ id: 's0', op: 'primitive.sphere', name: 'S0', params: { diameter: 20, center: [0, 0, 10] } }, { origin: 'local' })
    let previous = 's0'
    let earlier = ''
    for (let index = 1; index <= 4; index += 1) {
      if (index === 4) earlier = serializeProject(doc)
      const diameter = index === 4 ? lastDiameter : 20
      doc.append({ id: `s${index}`, op: 'primitive.sphere', name: `S${index}`, params: { diameter, center: [index * 7, 0, 10] } }, { origin: 'local' })
      doc.append({ id: `u${index}`, op: 'boolean.union', name: `U${index}`, target: previous, operands: [`s${index}`], consumes: [previous, `s${index}`] }, { origin: 'local' })
      previous = `u${index}`
    }
    return { records: parseNdjson(serializeProject(doc)).records, earlier }
  }

  /** @param {number} [lastDiameter] */
  const chainRecords = (lastDiameter) => chainProject(lastDiameter).records

  /**
   * Count the kernel's booleans while `run` runs (and settles).
   *
   * @param {() => Promise<unknown>} run
   */
  async function countingBooleans(run) {
    const spies = ['union', 'subtract', 'intersect'].map((name) => vi.spyOn(/** @type {any} */ (kernelBooleans), name))
    try {
      await run()
      return spies.reduce((sum, spy) => sum + spy.mock.calls.length, 0)
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  }

  it('the copy’s load builds nothing the Shared view already built, and equals a plain load of the same text', async () => {
    useFakeBuildWorker('answer')
    const share = useShareStore()
    const persistence = usePersistenceStore()
    const sharedOpen = useSharedOpenStore()
    expect(await share.show(share.begin(), decoded(chainRecords()))).toBe(true)

    // Taken by hand so the copy's text is in reach; the File menu takes it the same way.
    share.makeCopy()
    const request = /** @type {import('./sharedOpen.js').SharedOpenRequest} */ (sharedOpen.request)
    expect(request).not.toBeNull()
    sharedOpen.request = null
    const menu = useFileMenuStore()
    const booleans = await countingBooleans(async () => {
      menu.requestOpenShared(request)
      await vi.waitFor(() => expect(persistence.loading).toBe(''))
      await settle()
    })
    const live = toRaw(useDocumentStore().raw)
    expect(live.bodies().map((body) => body.id)).toEqual(['u4'])
    expect(booleans).toBe(0)
    expect(observe(live)).toEqual(observe(foldProjectText(request.copyText, null)))

    // The values it took are the document's own now: the next re-fold of the whole log (here,
    // suppressing the last union) takes every unchanged row from its cache, as after any load.
    const refold = await countingBooleans(async () => {
      live.setSuppressed('u4', true, { origin: 'local' })
    })
    expect(live.bodies().map((body) => body.id)).toEqual(['u3', 's4'])
    expect(refold).toBe(0)
  })

  it('a record that differs from what the Shared view built builds here, and the result matches a plain load', async () => {
    useFakeBuildWorker('answer')
    const share = useShareStore()
    const persistence = usePersistenceStore()
    const sharedOpen = useSharedOpenStore()
    expect(await share.show(share.begin(), decoded(chainRecords(20)))).toBe(true)
    share.makeCopy()
    const request = /** @type {import('./sharedOpen.js').SharedOpenRequest} */ (sharedOpen.request)
    request.leave()

    // The last sphere differs: it and the union that takes it build; the rest is taken as built.
    const other = serializeNdjson(chainRecords(26))
    const plain = await countingBooleans(async () => {
      foldProjectText(other, null)
    })
    const seeded = await countingBooleans(() => persistence.openText(other, 'Chain', /** @type {any} */ ({ foldSeeds: request.foldSeeds })))
    expect(seeded).toBeGreaterThan(0)
    expect(seeded).toBeLessThan(plain)
    expect(observe(toRaw(useDocumentStore().raw))).toEqual(observe(foldProjectText(other, null)))
  })

  it('Merge their changes of the same project re-sent folds the incoming side from the same builds', async () => {
    useFakeBuildWorker('answer')
    const share = useShareStore()
    const persistence = usePersistenceStore()
    const sharedOpen = useSharedOpenStore()
    const { records, earlier } = chainProject()
    // The browser holds the same project (same id), one union short: the merge offer applies.
    expect((await persistence.openText(earlier, 'Chain')).ok).toBe(true)
    expect(await share.show(share.begin(), decoded(records))).toBe(true)
    share.makeCopy()
    const request = /** @type {import('./sharedOpen.js').SharedOpenRequest} */ (sharedOpen.request)
    sharedOpen.request = null
    const menu = useFileMenuStore()
    menu.requestOpenShared(request)
    expect(menu.confirm).toBe('share-update')
    const before = await countingBooleans(async () => {
      foldProjectText(request.theirText, null)
    })
    const booleans = await countingBooleans(async () => {
      menu.confirmMerge()
      await vi.waitFor(() => expect(persistence.loading).toBe(''))
      await settle()
    })
    expect(toRaw(useDocumentStore().raw).bodies().map((body) => body.id)).toEqual(['u4'])
    // The incoming side's fold takes every build. The one boolean left is the live re-fold of the
    // row new to this browser: its operand is the browser's own `u3`, not the worker's, so it builds.
    expect(before).toBe(4)
    expect(booleans).toBe(1)
  })

  /**
   * The owner's own gist or snippet link on screen (`TODO/FIND-core-133`): the Shared view built
   * it, and the link state holds the file as read, as `gist.js` and `snippet.js` hand it over.
   *
   * @param {object[]} records
   */
  async function showOwnLink(records) {
    const share = useShareStore()
    expect(await share.show(share.begin(), decoded(records))).toBe(true)
    const link = createLinkState(GIST_PROVIDER, share)
    const text = serializeNdjson(records)
    link.showLink(link.beginLink('abc123'), { description: '', own: true, text, records, name: 'Chain' })
    return { link, text }
  }

  it('Make a copy on your own link builds nothing the Shared view already built (TODO/FIND-core-133)', async () => {
    useFakeBuildWorker('answer')
    const persistence = usePersistenceStore()
    const sharedOpen = useSharedOpenStore()
    const { link } = await showOwnLink(chainRecords())
    link.makeOwnCopy()
    const request = /** @type {import('./sharedOpen.js').SharedOpenRequest} */ (sharedOpen.request)
    sharedOpen.request = null
    const menu = useFileMenuStore()
    const booleans = await countingBooleans(async () => {
      menu.requestOpenShared(request)
      await vi.waitFor(() => expect(persistence.loading).toBe(''))
      await settle()
    })
    const live = toRaw(useDocumentStore().raw)
    expect(live.bodies().map((body) => body.id)).toEqual(['u4'])
    expect(booleans).toBe(0)
    expect(observe(live)).toEqual(observe(foldProjectText(request.copyText, null)))
  })

  it('Open it to edit folds the gist’s side from the Shared view’s builds (TODO/FIND-core-133)', async () => {
    useFakeBuildWorker('answer')
    const persistence = usePersistenceStore()
    const { records, earlier } = chainProject()
    // The browser holds the same project, one union short.
    expect((await persistence.openText(earlier, 'Chain')).ok).toBe(true)
    const { link, text } = await showOwnLink(records)
    const booleans = await countingBooleans(async () => {
      expect(await link.openOwnToEdit()).toMatchObject({ ok: true })
      await settle()
    })
    const live = toRaw(useDocumentStore().raw)
    expect(live.bodies().map((body) => body.id)).toEqual(['u4'])
    // As for the visitor's merge above: only the live re-fold of the new union builds (its operand
    // is the browser's own `u3`). Unseeded, the incoming side's four unions build as well.
    expect(booleans).toBe(1)
    expect(observe(live)).toEqual(observe(foldProjectText(text, null)))
  })
})
