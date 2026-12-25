// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — a duck-typed Worker at the boundary, and records built from the real document.
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { createDocument } from '../core/document.js'
import { disposeExportWorker, setExportWorkerFactory } from '../core/exportClient.js'
import { packError, runExportJob, runPartsJob, runPrintPiecesJob } from '../core/exportJob.js'
import { parseNdjson } from '../core/ndjson.js'
import { serializeProject } from '../core/project.js'
import { readZip } from '../core/zip.js'
import { useDocumentStore } from './document.js'
import { useHoverHighlightStore } from './hoverHighlight.js'
import { useSettingsStore } from './settings.js'
import { setSharedExportDependencies, useSharedExportStore } from './sharedExport.js'
import { useShareStore } from './share.js'

/** `TODO/ui-166` — Export STL from the Shared view. */

const local = { origin: 'local' }

/** @param {(doc: any) => void} build */
function recordsOf(build) {
  const doc = createDocument({ resolution: 'normal', mintProjectId: () => 'senderproject0001' })
  build(doc)
  return parseNdjson(serializeProject(doc)).records
}

const cubeAndCylinder = (doc) => {
  doc.append({ id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, local)
  doc.append({ id: 'cyl-1', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 40, height: 10, center: [60, 0, 5] } }, local)
}

async function openLink(build = cubeAndCylinder, name = 'Closet fan duct') {
  const share = useShareStore()
  await share.show(share.begin(), { ok: true, records: recordsOf(build), name, note: '' })
  return share
}

/** Answers like the real worker, or never. */
function useWorker({ silent = false } = {}) {
  const posted = []
  setExportWorkerFactory(() => {
    const listeners = { message: [], error: [], messageerror: [] }
    return /** @type {any} */ ({
      addEventListener: (type, fn) => listeners[type].push(fn),
      removeEventListener: (type, fn) => (listeners[type] = listeners[type].filter((entry) => entry !== fn)),
      terminate() {},
      postMessage(message) {
        posted.push(message)
        if (silent) return
        queueMicrotask(async () => {
          let data
          try {
            const result =
              message.mode === 'parts'
                ? runPartsJob(message)
                : message.mode === 'print-pieces'
                  ? runPrintPiecesJob(message)
                  : await runExportJob(message)
            data = { id: message.id, ok: true, result }
          } catch (error) {
            data = { id: message.id, ok: false, error: packError(error) }
          }
          for (const fn of [...listeners.message]) fn({ data })
        })
      },
    })
  })
  return posted
}

let downloads = []

beforeEach(() => {
  setActivePinia(createPinia())
  downloads = []
  setSharedExportDependencies({
    download: async (result) => {
      downloads.push(result)
      return { native: false }
    },
  })
})

afterEach(() => {
  setSharedExportDependencies(null)
  setExportWorkerFactory(null)
  disposeExportWorker()
  vi.useRealTimers()
})

describe('sharedExport — what is ticked and what is offered', () => {
  it('is unavailable outside the Shared view, and for a project with no body', async () => {
    const store = useSharedExportStore()
    expect(store.available).toBe(false)
    expect(store.open()).toBe(false)
    await openLink(() => {})
    expect(store.available).toBe(false)
  })

  it('starts on Print with every drawn body ticked and a hidden one not', async () => {
    await openLink((doc) => {
      cubeAndCylinder(doc)
      doc.setViewHidden('cyl-1', { hidden: true }, local)
    })
    const store = useSharedExportStore()
    expect(store.open()).toBe(true)
    expect(store.resolution).toBe('print')
    expect(store.rows.map((row) => [row.name, row.hidden, row.ticked])).toEqual([
      ['Cube 1', false, true],
      ['Cylinder 1', true, false],
    ])
  })

  it('All, None, and nothing ticked', async () => {
    await openLink()
    const store = useSharedExportStore()
    store.open()
    store.tickNone()
    expect(store.canExport).toBe(false)
    expect(store.blockedText).toBe('Tick a part to export')
    expect(store.summary).toBe('')
    store.tickAll()
    expect(store.rows.every((row) => row.ticked)).toBe(true)
    expect(store.canExport).toBe(true)
  })

  it('offers Files only when there is a choice, and says what will be written', async () => {
    await openLink()
    const store = useSharedExportStore()
    store.open()
    expect(store.layoutOptions.map((option) => option.value)).toEqual(['separate', 'combined'])
    expect(store.layout).toBe('separate')
    expect(store.summary).toBe('Exports 2 parts as closet-fan-duct-stl.zip')
    store.chooseLayout('combined')
    expect(store.summary).toBe('Exports 2 parts together as warpcad-scene.stl')
    store.toggle('cube-1')
    expect(store.layoutOptions).toEqual([])
    expect(store.layout).toBe('single')
    expect(store.summary).toBe('Exports Cylinder 1 as cylinder-1.stl')
  })

  it('offers Print pieces for a split body', async () => {
    await openLink((doc) => {
      doc.append({ id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [300, 20, 20], center: [150, 0, 10] } }, local)
      doc.append({ id: 'split-1', op: 'modify.splitWithJoint', target: 'bar', supersedes: 'bar', params: { axis: 'x', offsetMm: 150, joint: 'dowel', clearanceMm: 0.2 } }, local)
    })
    const store = useSharedExportStore()
    store.open()
    expect(store.layoutOptions.map((option) => option.value)).toEqual(['single', 'pieces'])
    store.chooseLayout('pieces')
    expect(store.summary).toBe('Exports print pieces as bar-print-pieces.zip')
  })

  it('highlights the ticked parts only when some, not all, are ticked', async () => {
    await openLink()
    const store = useSharedExportStore()
    const hover = useHoverHighlightStore()
    store.open()
    expect(hover.many).toBeNull()
    store.toggle('cube-1')
    expect(hover.many).toEqual(['cyl-1'])
    store.tickAll()
    expect(hover.many).toBeNull()
    store.toggle('cube-1')
    store.close()
    expect(hover.many).toBeNull()
  })
})

describe('sharedExport — the export', () => {
  it('Print sends a re-fold; Same as design and the design’s own preset do not', async () => {
    await openLink()
    const posted = useWorker()
    const store = useSharedExportStore()
    for (const [choice, refolds] of [['print', true], ['design', false], ['normal', false]]) {
      store.open()
      store.chooseResolution(choice)
      store.toggle('cube-1')
      await store.commit()
      expect(posted.at(-1).refold !== undefined, choice).toBe(refolds)
    }
  })

  it('exports one part, announces it on the Shared view and closes', async () => {
    const share = await openLink()
    const store = useSharedExportStore()
    store.open()
    store.toggle('cube-1')
    await store.commit()
    expect(downloads.map((file) => file.filename)).toEqual(['cylinder-1.stl'])
    expect(share.status).toMatch(/^Exported cylinder-1\.stl — [\d,]+ triangles$/)
    expect(store.isOpen).toBe(false)
  })

  it('exports separate files as a project-named zip', async () => {
    await openLink()
    const store = useSharedExportStore()
    store.open()
    await store.commit()
    expect(downloads[0].filename).toBe('closet-fan-duct-stl.zip')
    expect(readZip(downloads[0].bytes).map((file) => file.name)).toEqual(['cube-1.stl', 'cylinder-1.stl'])
  })

  it('exports the SHARED bodies when the live document holds another project', async () => {
    useDocumentStore().raw.append({ id: 'cube-1', op: 'primitive.sphere', name: 'Mine', params: { diameter: 5 } }, local)
    await openLink()
    const store = useSharedExportStore()
    store.open()
    await store.commit()
    expect(readZip(downloads[0].bytes).map((file) => file.name)).toEqual(['cube-1.stl', 'cylinder-1.stl'])
  })

  it('a refusal names the part, keeps the sheet open and downloads nothing', async () => {
    await openLink((doc) => {
      doc.append({ id: 'b', op: 'primitive.cuboid', name: 'Swallowed', params: { size: [4, 4, 4], center: [40, 0, 5] } }, local)
      doc.append({ id: 'c', op: 'primitive.cuboid', name: 'Cutter', params: { size: [8, 8, 8], center: [40, 0, 5] } }, local)
      doc.append({ id: 's', op: 'boolean.subtract', name: 'Swallowed', target: 'b', operands: ['c'] }, local)
    })
    const store = useSharedExportStore()
    store.open()
    await store.commit()
    expect(store.error).toContain('Swallowed')
    expect(store.isOpen).toBe(true)
    expect(downloads).toEqual([])
  })

  it('Cancel stops a slow export, and says Exporting only once it is slow', async () => {
    await openLink()
    useWorker({ silent: true })
    vi.useFakeTimers()
    const store = useSharedExportStore()
    store.open()
    const running = store.commit()
    expect(store.pending).toBe(false)
    vi.advanceTimersByTime(150)
    expect(store.pending).toBe(true)
    expect(store.pendingFile).toBe('closet-fan-duct-stl.zip')
    store.close()
    await running
    expect(downloads).toEqual([])
    expect(store.exporting).toBe(false)
    expect(store.error).toBe('')
  })

  it('leaving the view mid-export closes the sheet and downloads nothing', async () => {
    const share = await openLink()
    useWorker({ silent: true })
    const store = useSharedExportStore()
    store.open()
    const running = store.commit()
    share.leave()
    await running
    await nextTick()
    expect(store.isOpen).toBe(false)
    expect(downloads).toEqual([])
    expect(share.status).toBe('')
  })

  it('another link replacing this one closes the sheet', async () => {
    await openLink()
    const store = useSharedExportStore()
    store.open()
    await openLink()
    expect(store.isOpen).toBe(false)
  })

  it('leaves settings and the live document alone', async () => {
    const settings = useSettingsStore()
    const live = useDocumentStore().raw
    await openLink()
    const before = JSON.stringify(settings.$state)
    const version = live.version
    const store = useSharedExportStore()
    store.open()
    store.chooseResolution('fine')
    await store.commit()
    expect(JSON.stringify(settings.$state)).toBe(before)
    expect(live.version).toBe(version)
    expect(live.entries).toEqual([])
  })
})
