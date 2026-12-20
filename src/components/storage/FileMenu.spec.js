// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — duck-typed fakes of the storage boundary; the components are typechecked.
import { createPinia, setActivePinia } from 'pinia'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

enableAutoUnmount(afterEach)

import { useAiChatStore } from '../../stores/aiChat.js'
import { useDocumentStore } from '../../stores/document.js'
import { useFileMenuStore } from '../../stores/fileMenu.js'
import { setGistDependencies, useGistStore } from '../../stores/gist.js'
import { useHostedStore, setHostedDependencies } from '../../stores/hosted.js'
import { setExportDependencies } from '../../stores/exportDialog.js'
import { setPersistenceDependencies, usePersistenceStore } from '../../stores/persistence.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useTimelineStore } from '../../stores/timeline.js'
import FileMenu from './FileMenu.vue'

/**
 * `TODO/ui-033` — the File ▾ menu, at component level: what each item is *called* (by
 * capability, never a "Save" that can only download), which group shows when, and the two
 * keyboard shortcuts. `e2e/save-load-ui.e2e.js` is the reachability half; this is the label
 * and gating logic, which is where a wrong answer is cheap to pin.
 */

const cube = (id) => ({
  id,
  op: 'primitive.cuboid',
  name: id,
  params: { size: [10, 10, 10], center: [0, 0, 5] },
})

function fakeFiles(mode) {
  return {
    capabilities:
      mode === 'native'
        ? { mode, canSaveInPlace: true, saveLabel: 'Save', saveAsLabel: 'Save As…', openLabel: 'Open…' }
        : { mode, canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
    saves: [],
    opens: 0,
    async save(text, options) {
      this.saves.push(options)
      return { ok: true, mode, name: 'warpcad-project.warpcad' }
    },
    async open() {
      this.opens += 1
      return { ok: false, cancelled: true }
    },
    adopt() {},
    forgetHandle() {},
  }
}

const okClient = {
  apiOrigin: 'https://api.github.com',
  calls: [],
  async read() {
    this.calls.push('read')
    return { exists: false, sha: null, text: null }
  },
  async write() {
    this.calls.push('write')
    return { sha: 'sha-1' }
  },
}

const body = () => new (class { q(id) { return document.body.querySelector(`[data-testid="${id}"]`) } })()

/** @param {'native' | 'fallback'} mode */
function setup(mode) {
  setActivePinia(createPinia())
  const files = fakeFiles(mode)
  setPersistenceDependencies({
    backend: { async load() { return null }, async save() {}, async keepUnreadable() {} },
    files,
  })
  okClient.calls = []
  setHostedDependencies({
    client: okClient,
    credentials: { async read() { return null }, async write() {}, async clear() {}, close() {} },
  })
  const wrapper = mount(FileMenu, { attachTo: document.body })
  return { wrapper, files }
}

async function openMenu(wrapper) {
  await wrapper.get('[data-testid="file-menu-button"]').trigger('click')
  await nextTick()
}

describe('FileMenu — labels by capability (TODO/ui-033, data-002 §9)', () => {
  it('fallback browsers get ONE item, "Download copy", and no Save As…', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    const save = body().q('file-save')
    expect(save?.textContent?.trim()).toBe('Download copy')
    expect(body().q('file-save-as')).toBeNull()
    expect(body().q('file-open')?.textContent?.trim()).toBe('Open…')
    // Never a control called "Save" that can only download a copy. (`Save as gist…` /
    // `Save to gist`, TODO/io-021, really save — to GitHub — so they are not that control.)
    expect(body().q('file-menu')?.textContent).not.toMatch(/\bSave\b(?! to| as gist)/)
  })

  it('File System Access browsers get Save and Save As…, both addressable', async () => {
    const { wrapper } = setup('native')
    await openMenu(wrapper)
    expect(body().q('file-save')?.textContent?.trim()).toBe('Save')
    expect(body().q('file-save-as')?.textContent?.trim()).toBe('Save As…')
  })

  it('Save-family items are enabled with nothing selected and on an empty scene', async () => {
    const { wrapper } = setup('native')
    await openMenu(wrapper)
    expect(body().q('file-save').disabled).toBe(false)
    expect(body().q('file-save-as').disabled).toBe(false)
    expect(body().q('file-open').disabled).toBe(false)
  })

  it('choosing Save closes the menu and saves; Save As passes the flag', async () => {
    const { wrapper, files } = setup('native')
    await openMenu(wrapper)
    body().q('file-save').click()
    await nextTick()
    expect(body().q('file-menu')).toBeNull()
    await openMenu(wrapper)
    body().q('file-save-as').click()
    await vi.waitFor(() => expect(files.saves).toEqual([{ saveAs: false }, { saveAs: true }]))
  })
})

describe('FileMenu — Save as gist… (TODO/io-021)', () => {
  const GIST_ID = 'aa11bb22cc33dd44ee55ff6677889900'
  let gistBackend

  beforeEach(() => {
    const records = new Map()
    gistBackend = {
      validateGistToken: vi.fn(async () => ({ login: 'octocat', expiresAt: null, broaderThanNeeded: false, tokenKind: 'fine-grained' })),
      createGist: vi.fn(async () => ({ id: GIST_ID, revision: '1'.repeat(40), url: '', rawUrls: {} })),
      updateGist: vi.fn(async () => ({ id: GIST_ID, revision: '2'.repeat(40), url: '', rawUrls: {} })),
      deleteGist: vi.fn(),
      readGist: vi.fn(async () => ({ id: GIST_ID, description: 'Bracket', text: '', revision: '2'.repeat(40), updatedAt: null, fileName: 'bracket.warpcad' })),
    }
    setGistDependencies({
      backend: gistBackend,
      credentials: {
        async read(key) { return records.get(key) ?? null },
        async write(key, record) { records.set(key, record) },
        async clear(key) { records.delete(key) },
        close() {},
      },
    })
  })
  afterEach(() => setGistDependencies(null))

  /** The labels of the "This device" group's items, in order. */
  const deviceItems = () =>
    Array.from(document.body.querySelectorAll('[role="group"][aria-label="This device"] [data-testid]'))
      .map((el) => el.getAttribute('data-testid'))
      .filter((id) => !id.endsWith('-reason'))

  it('sits directly under Save As… (or the one Download copy item), dimmed with its reason on an empty scene', async () => {
    const { wrapper } = setup('native')
    await openMenu(wrapper)
    const items = deviceItems()
    expect(items.indexOf('file-save-as-gist')).toBe(items.indexOf('file-save-as') + 1)
    const item = body().q('file-save-as-gist')
    expect(item.textContent).toContain('Save as gist…')
    expect(item.getAttribute('aria-disabled')).toBe('true')
    expect(body().q('file-save-as-gist-reason')?.textContent?.trim()).toBe('Nothing to save yet')
    item.click()
    await nextTick()
    expect(body().q('save-gist-dialog')).toBeNull()
    expect(gistBackend.createGist).not.toHaveBeenCalled()
  })

  it('on a download-only browser it follows Download copy', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    const items = deviceItems()
    expect(items.indexOf('file-save-as-gist')).toBe(items.indexOf('file-save') + 1)
  })

  it('with a body it is enabled, with no reason, and opens the dialog', async () => {
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await openMenu(wrapper)
    const item = body().q('file-save-as-gist')
    expect(item.getAttribute('aria-disabled')).toBeNull()
    expect(body().q('file-save-as-gist-reason')).toBeNull()
    item.click()
    await nextTick()
    await nextTick()
    expect(body().q('file-menu')).toBeNull()
    expect(body().q('save-gist-dialog')).not.toBeNull()
  })

  it('reads "Save to gist" (no ellipsis) once the project is saved to a gist from this account', async () => {
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await useGistStore().connect('github_pat_UNIT_SENTINEL_gist_not_a_real_token')
    await useFileMenuStore().saveAsGist({ name: 'Bracket', public: false })
    await openMenu(wrapper)
    expect(body().q('file-save-as-gist')?.textContent?.trim()).toBe('Save to gist')
  })

  it('Ctrl/Cmd+S with a gist target stays local: no gist call', async () => {
    const { files } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await useGistStore().connect('github_pat_UNIT_SENTINEL_gist_not_a_real_token')
    await useFileMenuStore().saveAsGist({ name: 'Bracket', public: false })
    gistBackend.readGist.mockClear()
    gistBackend.updateGist.mockClear()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(files.saves).toHaveLength(1))
    expect(gistBackend.readGist).not.toHaveBeenCalled()
    expect(gistBackend.updateGist).not.toHaveBeenCalled()
  })
})

describe('FileMenu — the hosted group (TODO/ui-033, data-002 §11)', () => {
  it('not connected: only "Connect repository…", and no dot on the File button', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    expect(body().q('hosted-connect')?.textContent).toMatch(/Connect repository/)
    expect(body().q('hosted-save')).toBeNull()
    expect(body().q('hosted-load')).toBeNull()
    expect(body().q('hosted-autopush')).toBeNull()
    expect(body().q('hosted-disconnect')).toBeNull()
    expect(wrapper.find('[data-testid="file-menu-dot"]').exists()).toBe(false)
  })

  it('connected: Save to / Load from name the repository, Auto-push is a checkable item, off', async () => {
    const { wrapper } = setup('fallback')
    await useHostedStore().connect({ token: 'ghp_SENTINEL', owner: 'octo', repo: 'parts' })
    await openMenu(wrapper)
    expect(body().q('hosted-save')?.textContent).toMatch(/Save to octo\/parts/)
    expect(body().q('hosted-load')?.textContent).toMatch(/Load from octo\/parts/)
    const auto = body().q('hosted-autopush')
    expect(auto.getAttribute('role')).toBe('menuitemcheckbox')
    expect(auto.getAttribute('aria-checked')).toBe('false')
    expect(body().q('hosted-disconnect')).not.toBeNull()
    expect(body().q('hosted-connect')).toBeNull()
    expect(wrapper.get('[data-testid="file-menu-dot"]').attributes('data-dot-state')).toBe('in-sync')
  })

  it('Save to owner/repo writes once; Ctrl/Cmd+S alone never does', async () => {
    const { wrapper, files } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await useHostedStore().connect({ token: 'ghp_SENTINEL', owner: 'octo', repo: 'parts' })
    okClient.calls = []

    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true) // the browser's own Save Page never opens
    await vi.waitFor(() => expect(files.saves).toHaveLength(1))
    expect(okClient.calls).toEqual([])

    await openMenu(wrapper)
    body().q('hosted-save').click()
    await vi.waitFor(() => expect(okClient.calls).toContain('write'))
  })

  it('a hosted failure state is on the File button without opening the menu', async () => {
    const { wrapper } = setup('fallback')
    const hosted = useHostedStore()
    await hosted.connect({ token: 'ghp_SENTINEL', owner: 'octo', repo: 'parts' })
    hosted.divergent = true
    await nextTick()
    const dot = wrapper.get('[data-testid="file-menu-dot"]')
    expect(dot.attributes('data-dot-state')).toBe('paused')
    expect(wrapper.get('[data-testid="file-menu-button"]').attributes('aria-label')).toMatch(/octo\/parts/)
  })
})

describe('FileMenu — Open… and the replace confirm (TODO/ui-033, data-002 §10)', () => {
  it('Open… on an empty scene goes straight to the picker', async () => {
    const { wrapper, files } = setup('fallback')
    await openMenu(wrapper)
    body().q('file-open').click()
    expect(files.opens).toBe(1)
    expect(body().q('file-open-confirm')).toBeNull()
  })

  it('Open… on a non-empty scene confirms first, with the confirmed wording, and Cancel opens nothing', async () => {
    const { wrapper, files } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await openMenu(wrapper)
    body().q('file-open').click()
    await nextTick()
    const dialog = body().q('file-open-confirm')
    expect(dialog?.textContent).toContain(
      'Open replaces the current project. Save or download it first if you want to keep it.',
    )
    expect(files.opens).toBe(0)
    body().q('file-open-confirm-cancel').click()
    await nextTick()
    expect(body().q('file-open-confirm')).toBeNull()
    expect(files.opens).toBe(0)

    await openMenu(wrapper)
    body().q('file-open').click()
    await nextTick()
    body().q('file-open-confirm-replace').click()
    expect(files.opens).toBe(1)
  })

  it('Ctrl/Cmd+O runs the same confirm, and Escape dismisses it', async () => {
    const { files } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    const event = new KeyboardEvent('keydown', { key: 'o', metaKey: true, bubbles: true, cancelable: true })
    window.dispatchEvent(event)
    await nextTick()
    expect(event.defaultPrevented).toBe(true)
    expect(body().q('file-open-confirm')).not.toBeNull()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()
    expect(body().q('file-open-confirm')).toBeNull()
    expect(files.opens).toBe(0)
  })
})

describe('FileMenu — while History is previewing (TODO/ui-033, data-002 §14)', () => {
  it('Save/Open stay enabled, and the menu says Save writes the project, not the preview', async () => {
    const { wrapper } = setup('fallback')
    const doc = useDocumentStore()
    doc.append(cube('cube-1'))
    doc.append(cube('cube-2'))
    useTimelineStore().selectRow('cube-1')
    expect(useTimelineStore().previewing).toBe(true)
    await openMenu(wrapper)
    expect(body().q('file-save').disabled).toBe(false)
    expect(body().q('file-open').disabled).toBe(false)
    expect(body().q('file-menu-preview-note')?.textContent).toMatch(/current project/i)
  })
})

describe('FileMenu — dismissing a persistent message (TODO/ui-033, data-002 "one status surface")', () => {
  it('offers Dismiss only while there is an error, and Dismiss clears it from the chip', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    expect(body().q('file-menu-status-dismiss')).toBeNull()
    await wrapper.get('[data-testid="file-menu-button"]').trigger('click') // close

    usePersistenceStore().errorMessage = "Couldn't open notes.txt: line 1 is not valid JSON"
    await nextTick()
    await openMenu(wrapper)
    expect(body().q('file-menu-status')?.textContent).toContain('notes.txt')
    body().q('file-menu-status-dismiss').click()
    await nextTick()
    expect(usePersistenceStore().errorMessage).toBe('')
    expect(body().q('file-menu-status-dismiss')).toBeNull()
  })
})

describe('FileMenu — Export… (TODO/ui-034, data-002 §12)', () => {
  it('sits right after Share… near the top of the "This device" group, before Open… (New is first, TODO/ui-054; moved up by TODO/ui-128)', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    const group = document.body.querySelector('[role="group"][aria-label="This device"]')
    const ids = Array.from(group.querySelectorAll('button')).map((b) => b.getAttribute('data-testid'))
    // Save as gist… (TODO/io-021) under the save item; Merge file… (TODO/ui-062) directly under
    // Open…; Share… (TODO/io-016) before Export…, the pair moved up under Save as gist… so Share is
    // not the 11th row of the menu (TODO/ui-128).
    // Import model… and Import part file… (TODO/ui-107) right after Merge file….
    // Save as snippet… (TODO/io-045) right after Save as gist….
    expect(ids).toEqual([
      'file-new',
      'file-save',
      'file-save-as-gist',
      'file-save-as-snippet',
      'file-share',
      'file-export',
      'file-open',
      'file-open-link',
      'file-merge',
      'file-import-model',
      'file-import-part',
    ])
  })

  it('an empty scene: dimmed, with the reason visible AND as the accessible description', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    const item = body().q('file-export')
    expect(item.textContent).toContain('Export…')
    expect(item.getAttribute('aria-disabled')).toBe('true')
    expect(item.getAttribute('title')).toBe('Nothing to export')
    const reason = body().q('file-export-reason')
    expect(reason.textContent.trim()).toBe('Nothing to export')
    expect(item.getAttribute('aria-describedby')).toBe(reason.id)
    expect(reason.id).not.toBe('')
  })

  it('pressing the dimmed item does nothing — the menu stays, no popover', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    body().q('file-export').click()
    await nextTick()
    expect(body().q('file-menu')).not.toBeNull()
    expect(body().q('export-popover')).toBeNull()
  })

  it('while History previews it is dimmed with the way out as the reason', async () => {
    const { wrapper } = setup('fallback')
    const doc = useDocumentStore()
    doc.append(cube('cube-1'))
    doc.append(cube('cube-2'))
    useTimelineStore().selectRow('cube-1')
    await openMenu(wrapper)
    expect(body().q('file-export').getAttribute('aria-disabled')).toBe('true')
    expect(body().q('file-export-reason').textContent.trim()).toBe('Return to the latest step to export')
  })

  it('with a body it is live (no reason, no aria-disabled), and pressing it swaps the menu for the popover', async () => {
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await openMenu(wrapper)
    const item = body().q('file-export')
    expect(item.getAttribute('aria-disabled')).toBeNull()
    expect(body().q('file-export-reason')).toBeNull()
    item.click()
    await nextTick()
    expect(body().q('file-menu')).toBeNull()
    expect(body().q('export-popover')).not.toBeNull()
  })

  it('opening the File menu does not disturb the selection Export\'s scope depends on', async () => {
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    useSelectionStore().select('cube-1')
    await openMenu(wrapper)
    body().q('file-export').click()
    await nextTick()
    expect(useSelectionStore().ids).toEqual(['cube-1'])
    expect(body().q('export-scope-selection').checked).toBe(true)
  })

  it('Escape closes the popover first, and swallows the key only then', async () => {
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await openMenu(wrapper)
    body().q('file-export').click()
    await nextTick()
    const first = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    window.dispatchEvent(first)
    await nextTick()
    expect(first.defaultPrevented).toBe(true)
    expect(body().q('export-popover')).toBeNull()
    const second = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    window.dispatchEvent(second)
    expect(second.defaultPrevented).toBe(false)
  })

  it('clicking the backdrop closes the popover without exporting anything', async () => {
    const downloads = []
    setExportDependencies({ download: (r) => downloads.push(r), loadGltfExporter: async () => async () => ({}) })
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await openMenu(wrapper)
    body().q('file-export').click()
    await nextTick()
    body().q('export-backdrop').click()
    await nextTick()
    expect(body().q('export-popover')).toBeNull()
    expect(downloads).toEqual([])
  })
})

describe('FileMenu — Merge file… (TODO/ui-062)', () => {
  it('an empty project: dimmed, "Nothing to merge into" printed under it and as its description', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    const item = body().q('file-merge')
    expect(item.textContent).toContain('Merge file…')
    expect(item.getAttribute('aria-disabled')).toBe('true')
    expect(item.getAttribute('title')).toBe('Nothing to merge into')
    const reason = body().q('file-merge-reason')
    expect(reason.textContent.trim()).toBe('Nothing to merge into')
    expect(item.getAttribute('aria-describedby')).toBe(reason.id)
    expect(reason.id).not.toBe('')
  })

  it('pressing the dimmed item does nothing — no picker', async () => {
    const { wrapper, files } = setup('fallback')
    await openMenu(wrapper)
    body().q('file-merge').click()
    await nextTick()
    expect(files.opens).toBe(0)
    expect(body().q('file-menu')).not.toBeNull()
  })

  it('while History previews: dimmed with "Return to the latest step to merge"', async () => {
    const { wrapper } = setup('fallback')
    const doc = useDocumentStore()
    doc.append(cube('cube-1'))
    doc.append(cube('cube-2'))
    useTimelineStore().selectRow('cube-1')
    await openMenu(wrapper)
    expect(body().q('file-merge').getAttribute('aria-disabled')).toBe('true')
    expect(body().q('file-merge-reason').textContent.trim()).toBe('Return to the latest step to merge')
  })

  it('while an AI turn is landing: dimmed, with the reason', async () => {
    const { wrapper } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    useAiChatStore().running = true
    await openMenu(wrapper)
    expect(body().q('file-merge').getAttribute('aria-disabled')).toBe('true')
    expect(body().q('file-merge-reason').textContent.trim()).toBe('Wait for the Assistant to finish')
  })

  it('with a step: live, and pressing it closes the menu and opens the same picker Open uses — no replace-confirm', async () => {
    const { wrapper, files } = setup('fallback')
    useDocumentStore().append(cube('cube-1'))
    await openMenu(wrapper)
    const item = body().q('file-merge')
    expect(item.getAttribute('aria-disabled')).toBeNull()
    expect(body().q('file-merge-reason')).toBeNull()
    item.click()
    await nextTick()
    expect(body().q('file-menu')).toBeNull()
    expect(body().q('file-open-confirm')).toBeNull()
    await vi.waitFor(() => expect(files.opens).toBe(1))
  })
})

describe('FileMenu — Resolution (TODO/core-035)', () => {
  it('has its own Design group whose one row reads the current setting', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    const group = document.body.querySelector('[role="group"][aria-label="Design"]')
    expect(group).not.toBeNull()
    expect(body().q('file-resolution').textContent.trim()).toBe('Resolution: Normal…')
  })

  it('opens the popover in place of the menu; choosing Fine commits it, relabels the row, and is one Undo', async () => {
    const { wrapper } = setup('fallback')
    const documentStore = useDocumentStore()
    documentStore.append({ id: 'c', op: 'primitive.cylinder', name: 'Cylinder 1', params: { diameter: 20, height: 10 } })
    await openMenu(wrapper)
    body().q('file-resolution').click()
    await nextTick()
    expect(body().q('file-menu')).toBeNull()
    expect(body().q('resolution-popover')).not.toBeNull()
    expect(body().q('resolution-option-legacy')).toBeNull()
    const fine = body().q('resolution-option-fine')
    fine.checked = true
    fine.dispatchEvent(new Event('change'))
    await nextTick()
    expect(documentStore.resolution).toBe('fine')
    expect(documentStore.undoLabel).toBe('Resolution → Fine')
    body().q('resolution-close').click()
    await nextTick()
    expect(body().q('resolution-popover')).toBeNull()
    await openMenu(wrapper)
    expect(body().q('file-resolution').textContent.trim()).toBe('Resolution: Fine…')
  })

  it('Escape closes the popover', async () => {
    const { wrapper } = setup('fallback')
    await openMenu(wrapper)
    body().q('file-resolution').click()
    await nextTick()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(body().q('resolution-popover')).toBeNull()
  })
})

describe('FileMenu — an Open in progress (TODO/core-032)', () => {
  it('the File button reads busy with a visible "Opening…" indicator, and Open… is disabled until it lands', async () => {
    setActivePinia(createPinia())
    const files = fakeFiles('fallback')
    /** @type {() => void} */
    let release = () => {}
    setPersistenceDependencies({
      backend: { async load() { return null }, async save() {}, async keepUnreadable() {} },
      files,
      nextPaint: () => new Promise((resolve) => (release = () => resolve(undefined))),
    })
    setHostedDependencies({
      client: okClient,
      credentials: { async read() { return null }, async write() {}, async clear() {}, close() {} },
    })
    const wrapper = mount(FileMenu, { attachTo: document.body })
    const persistence = usePersistenceStore()

    expect(wrapper.find('[data-testid="file-open-pending"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="file-menu-button"]').attributes('aria-busy')).toBeUndefined()

    const text = JSON.stringify(cube('theirs')) + '\n'
    const opening = persistence.openText(text, 'theirs.ndjson')
    await nextTick()

    const button = wrapper.get('[data-testid="file-menu-button"]')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.attributes('aria-label')).toContain('Opening theirs.ndjson…')
    expect(wrapper.get('[data-testid="file-open-pending"]').text()).toContain('Opening')

    await openMenu(wrapper)
    expect(body().q('file-menu-status')?.textContent).toContain('Opening theirs.ndjson…')
    expect(body().q('file-open')?.disabled).toBe(true)
    body().q('file-open').click()
    expect(files.opens).toBe(0)

    release()
    await opening
    await nextTick()
    expect(wrapper.find('[data-testid="file-open-pending"]').exists()).toBe(false)
    expect(button.attributes('aria-busy')).toBeUndefined()
    expect(body().q('file-open')?.disabled).toBe(false)
  })
})

describe('FileMenu — Import model… and Import part file… (TODO/ui-107)', () => {
  it('each opens its own picker inside the click and closes the menu; the model picker offers .stl and .3mf with no capture', async () => {
    const { wrapper } = setup('fallback')
    const model = wrapper.get('[data-testid="file-import-model-input"]').element
    const part = wrapper.get('[data-testid="file-import-part-input"]').element
    expect(model.getAttribute('accept')).toBe('.stl,.3mf')
    expect(model.hasAttribute('capture')).toBe(false)
    expect(part.getAttribute('accept')).toBe('.json,application/json')
    const modelClick = vi.spyOn(model, 'click').mockImplementation(() => {})
    const partClick = vi.spyOn(part, 'click').mockImplementation(() => {})
    await openMenu(wrapper)
    body().q('file-import-model').click()
    await nextTick()
    expect(modelClick).toHaveBeenCalledTimes(1)
    expect(useFileMenuStore().menuOpen).toBe(false)
    await openMenu(wrapper)
    body().q('file-import-part').click()
    await nextTick()
    expect(partClick).toHaveBeenCalledTimes(1)
  })

  it('while History previews a past step both are dimmed with the reason under the label, and do nothing', async () => {
    const { wrapper } = setup('fallback')
    const documentStore = useDocumentStore()
    documentStore.append({ id: 'a', op: 'primitive.cuboid', name: 'a', params: { size: [10, 10, 10], center: [0, 0, 5] } })
    documentStore.append({ id: 'b', op: 'primitive.cuboid', name: 'b', params: { size: [10, 10, 10], center: [0, 0, 5] } })
    useTimelineStore().selectRow('a')
    const model = wrapper.get('[data-testid="file-import-model-input"]').element
    const modelClick = vi.spyOn(model, 'click').mockImplementation(() => {})
    await openMenu(wrapper)
    const item = body().q('file-import-model')
    expect(item.getAttribute('aria-disabled')).toBe('true')
    expect(body().q('file-import-model-reason').textContent.trim()).toBe('Return to the latest step to import')
    expect(body().q('file-import-part-reason').textContent.trim()).toBe('Return to the latest step to import')
    item.click()
    await nextTick()
    expect(modelClick).not.toHaveBeenCalled()
    expect(useFileMenuStore().menuOpen).toBe(true)
  })
})
