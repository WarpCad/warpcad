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
import { useGistStore } from '../../stores/gist.js'
import { useShareStore } from '../../stores/share.js'
import { useSharedExportStore } from '../../stores/sharedExport.js'
import SharedView from './SharedView.vue'

enableAutoUnmount(afterEach)

/** `TODO/ui-091` — the Shared view's About popup and header button. The viewport is stubbed (WebGL). */

const q = (id) => document.body.querySelector(`[data-testid="${id}"]`)

/** @param {string} description */
function records(description) {
  const doc = createDocument({ mintProjectId: () => 'senderproject0001' })
  doc.append({ id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, { origin: 'local' })
  if (description !== '') doc.setDescription(description, { origin: 'local' })
  return parseNdjson(serializeProject(doc)).records
}

function mountView() {
  return mount(SharedView, { attachTo: document.body, global: { stubs: { Viewport: true, ReplaceConfirmDialog: true, SharedExportSheet: true } } })
}

/** @param {string} description @param {boolean} [own] */
async function showLink(description, own = false) {
  const share = useShareStore()
  await share.show(share.begin(), { ok: true, records: records(description), name: 'Duct', note: '' })
  share.offerAbout(own)
  return share
}

beforeEach(() => setActivePinia(createPinia()))

describe('SharedView — the About popup', () => {
  it('opens over the model with the description; View the model dismisses it; About brings it back', async () => {
    await showLink('Fan duct. **Print upright.**')
    mountView()
    await nextTick()
    expect(q('shared-about')).not.toBeNull()
    expect(q('shared-about-text').textContent).toContain('Print upright.')
    q('shared-about-close').click()
    await nextTick()
    await nextTick()
    expect(q('shared-about')).toBeNull()
    expect(document.activeElement).toBe(q('shared-about-open'))
    q('shared-about-open').click()
    await nextTick()
    expect(q('shared-about')).not.toBeNull()
  })

  it('a project with no description has no popup and no About button', async () => {
    await showLink('')
    mountView()
    await nextTick()
    expect(q('shared-about')).toBeNull()
    expect(q('shared-about-open')).toBeNull()
  })

  it('the owner’s own link has no popup but keeps the About button', async () => {
    await showLink('Fan duct', true)
    mountView()
    await nextTick()
    expect(q('shared-about')).toBeNull()
    expect(q('shared-about-open')).not.toBeNull()
  })

  it('shows no popup or button while the link is still opening', async () => {
    useShareStore().begin()
    mountView()
    await nextTick()
    expect(q('shared-about')).toBeNull()
    expect(q('shared-about-open')).toBeNull()
  })
})

describe('SharedView — Export STL (TODO/ui-166)', () => {
  it('offers the button between the main one and Save a copy of the file, and opens the sheet', async () => {
    await showLink('')
    mountView()
    await nextTick()
    const ids = [...q('shared-view').querySelectorAll('.shared__actions [data-testid]')].map((el) => el.dataset.testid)
    expect(ids).toEqual(['shared-copy', 'shared-export-open', 'shared-save-file'])
    expect(q('shared-export-open').textContent.trim()).toBe('Export STL…')
    q('shared-export-open').click()
    expect(useSharedExportStore().isOpen).toBe(true)
  })

  it('the owner’s own link has the button too', async () => {
    await showLink('', true)
    useGistStore().linkPhase = 'own-link'
    mountView()
    await nextTick()
    expect(q('shared-export-open')).not.toBeNull()
  })

  it('a project with no body disables it and says Nothing to export', async () => {
    const share = useShareStore()
    const doc = createDocument({ mintProjectId: () => 'senderproject0002' })
    await share.show(share.begin(), { ok: true, records: parseNdjson(serializeProject(doc)).records, name: 'Empty', note: '' })
    mountView()
    await nextTick()
    expect(q('shared-export-open').disabled).toBe(true)
    expect(q('shared-export-empty').textContent).toBe('Nothing to export')
  })
})

describe('SharedView — View on GitHub (TODO/ui-171)', () => {
  const ID = 'aa11bb22cc33dd44ee55ff6677889900'

  /** @param {'opening' | 'shown' | 'own-link' | 'failed'} phase */
  function gistAt(phase) {
    const gist = useGistStore()
    gist.linkId = ID
    gist.linkPhase = phase
    return gist
  }

  it.each(['shown', 'own-link'])('a %s gist link has a link to the gist beside About', async (phase) => {
    await showLink('Fan duct', phase === 'own-link')
    gistAt(phase)
    mountView()
    await nextTick()
    const link = q('shared-gist-link')
    expect(link).not.toBeNull()
    expect(link.tagName).toBe('A')
    expect(link.textContent.trim()).toBe('View on GitHub')
    expect(link.getAttribute('href')).toBe(`https://gist.github.com/${ID}`)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.parentElement).toBe(q('shared-about-open').parentElement)
    expect(q('shared-about-open').nextElementSibling).toBe(link)
  })

  it('is there without a description, where About would be', async () => {
    await showLink('')
    gistAt('shown')
    mountView()
    await nextTick()
    expect(q('shared-about-open')).toBeNull()
    expect(q('shared-gist-link')).not.toBeNull()
  })

  it('a long share link has none', async () => {
    await showLink('Fan duct')
    mountView()
    await nextTick()
    expect(q('shared-about-open')).not.toBeNull()
    expect(q('shared-gist-link')).toBeNull()
  })

  it('there is none while the gist is opening, although its id is already known', async () => {
    useShareStore().begin()
    gistAt('opening')
    mountView()
    await nextTick()
    expect(q('shared-gist-link')).toBeNull()
  })

  it('there is none when the gist failed to open', async () => {
    const share = useShareStore()
    share.fail(share.begin(), 'unreadable')
    gistAt('failed')
    mountView()
    await nextTick()
    expect(q('shared-view')).not.toBeNull()
    expect(q('shared-gist-link')).toBeNull()
  })
})

describe('SharedView — a heavy link: Cancel and the time limit (TODO/FIND-core-123)', () => {
  it('the opening screen offers Cancel, which stops the opening, says why and offers the editor', async () => {
    const share = useShareStore()
    share.begin()
    mountView()
    await nextTick()
    expect(q('shared-opening')).not.toBeNull()
    const cancel = q('shared-cancel')
    expect(cancel).not.toBeNull()
    expect(cancel.textContent.trim()).toBe('Cancel')
    cancel.click()
    await nextTick()
    expect(share.phase).toBe('incomplete')
    expect(share.reason).toBe('cancelled')
    expect(q('shared-incomplete').getAttribute('data-reason')).toBe('cancelled')
    expect(q('shared-incomplete').textContent).toContain('Opening stopped')
    expect(q('shared-incomplete').textContent).not.toContain('looks incomplete')
    expect(q('shared-start')).not.toBeNull()
  })

  it('the time limit says the project took too long, not that the link is incomplete', async () => {
    const share = useShareStore()
    share.fail(share.begin(), 'too-slow')
    mountView()
    await nextTick()
    expect(q('shared-incomplete').getAttribute('data-reason')).toBe('too-slow')
    expect(q('shared-incomplete').textContent).toContain('took too long to open')
    expect(q('shared-incomplete').textContent).not.toContain('looks incomplete')
  })

  it('a cancelled gist link says it was cancelled, not that the gist could not be read', async () => {
    const share = useShareStore()
    const gist = useGistStore()
    const token = share.begin()
    gist.failLink(gist.beginLink('0123456789abcdef0123'), 'unreadable')
    share.fail(token, 'cancelled')
    mountView()
    await nextTick()
    expect(q('shared-incomplete').textContent).toContain('Opening stopped')
  })

  it('Cancel is gone once the project shows', async () => {
    await showLink('')
    mountView()
    await nextTick()
    expect(q('shared-cancel')).toBeNull()
  })
})
