// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — drives teleported DOM through `document.body` queries.
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { createDocument } from '../../core/document.js'
import { parseNdjson } from '../../core/ndjson.js'
import { serializeProject } from '../../core/project.js'
import { resetOverlayStack } from '../../composables/useOverlayStack.js'
import { setSharedExportDependencies, useSharedExportStore } from '../../stores/sharedExport.js'
import { useShareStore } from '../../stores/share.js'
import SharedExportSheet from './SharedExportSheet.vue'

enableAutoUnmount(afterEach)

/** `TODO/ui-166` — the Shared view's Export STL sheet. */

const q = (id) => document.body.querySelector(`[data-testid="${id}"]`)
const all = (id) => [...document.body.querySelectorAll(`[data-testid="${id}"]`)]
const local = { origin: 'local' }

async function openLink(names = ['Cube 1', 'Cube 2']) {
  const doc = createDocument({ resolution: 'normal', mintProjectId: () => 'senderproject0001' })
  names.forEach((name, i) =>
    doc.append({ id: `c${i}`, op: 'primitive.cuboid', name, params: { size: [10, 10, 10], center: [i * 20, 0, 5] } }, local)
  )
  const share = useShareStore()
  await share.show(share.begin(), { ok: true, records: parseNdjson(serializeProject(doc)).records, name: 'Duct', note: '' })
  return share
}

let opener = null

/** A button standing in for the opener, so focus return can be seen. */
function mountSheet() {
  opener = document.createElement('button')
  document.body.append(opener)
  opener.focus()
  mount(SharedExportSheet, { attachTo: document.body, global: { stubs: { HelpButton: true } } })
  return opener
}

beforeEach(() => {
  setActivePinia(createPinia())
  setSharedExportDependencies({ download: async () => ({ native: false }) })
})

afterEach(() => {
  setSharedExportDependencies(null)
  resetOverlayStack()
  // Only the stand-in opener: Vue removes what it mounted (`enableAutoUnmount`).
  opener?.remove()
})

describe('SharedExportSheet', () => {
  it('labels the parts, resolution, files and the line saying what is written', async () => {
    await openLink()
    mountSheet()
    useSharedExportStore().open()
    await nextTick()
    expect(q('shared-export').getAttribute('aria-label')).toBe('Export STL')
    expect(all('shared-export-part').map((row) => row.textContent.trim())).toEqual(['Cube 1', 'Cube 2'])
    expect(q('shared-export-resolution').value).toBe('print')
    expect(q('shared-export').textContent).toContain('Same as design (Normal)')
    expect(q('shared-export').textContent).toContain('One file per part (.zip)')
    expect(q('shared-export').textContent).toContain('All in one file')
    expect(q('shared-export-summary').textContent).toContain('Exports 2 parts as duct-stl.zip')
  })

  it('takes focus on opening and gives it back on Esc', async () => {
    await openLink()
    const opener = mountSheet()
    useSharedExportStore().open()
    await nextTick()
    await nextTick()
    expect(q('shared-export').contains(document.activeElement)).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    await nextTick()
    expect(q('shared-export')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('None disables Export and says why; All brings it back', async () => {
    await openLink()
    mountSheet()
    useSharedExportStore().open()
    await nextTick()
    q('shared-export-none').click()
    await nextTick()
    expect(q('shared-export-commit').disabled).toBe(true)
    expect(q('shared-export-blocked').textContent).toContain('Tick a part to export')
    q('shared-export-all').click()
    await nextTick()
    expect(q('shared-export-commit').disabled).toBe(false)
  })

  it('shows a refusal in an alert', async () => {
    await openLink()
    mountSheet()
    const store = useSharedExportStore()
    store.open()
    setSharedExportDependencies({
      download: async () => {
        throw new Error('disk full')
      },
    })
    await store.commit()
    await nextTick()
    expect(document.body.querySelector('[role="alert"]').textContent).toContain('disk full')
  })

  it('renders a name holding HTML as text', async () => {
    await openLink(['<img src=x onerror="window.__pwned=1">'])
    mountSheet()
    useSharedExportStore().open()
    await nextTick()
    expect(q('shared-export').querySelector('img')).toBeNull()
    expect(all('shared-export-part')[0].textContent).toContain('<img src=x')
  })
})
