// SPDX-License-Identifier: AGPL-3.0-or-later
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDocument } from '../core/document.js'
import { parseNdjson } from '../core/ndjson.js'
import { serializeProject } from '../core/project.js'
import { runSharedBuildJob } from '../core/sharedBuild.js'
import { SHARED_BUILD_TIME_LIMIT_MS, setSharedBuildWorkerFactory } from '../core/sharedBuildClient.js'
import { usePersistenceStore } from './persistence.js'
import { useShareStore } from './share.js'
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
