// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — duck-typed fakes of the storage boundary.
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useShareLink } from '../composables/useShareLink.js'
import { gistMessage } from '../core/gistMessages.js'
import { NOT_A_LINK_MESSAGE, shareRefusal } from '../core/openLink.js'
import { encodeShareLink } from '../core/shareLink.js'
import { snippetMessage } from '../core/snippetMessages.js'
import { useFileMenuStore } from './fileMenu.js'
import { useGistStore } from './gist.js'
import { setPersistenceDependencies, usePersistenceStore } from './persistence.js'
import { useShareStore } from './share.js'
import { useSketchEditorStore } from './sketchEditor.js'
import { useSnippetStore } from './snippet.js'

/** `TODO/ui-191`: File ▾ → Open link…, the store action behind the dialog. */
describe('the Open link… action', () => {
  let menu, share, gist, snippet, persistence

  beforeEach(() => {
    setActivePinia(createPinia())
    setPersistenceDependencies({
      backend: { async load() { return null }, async save() {}, async keepUnreadable() {} },
      files: { capabilities: { mode: 'fallback' } },
    })
    menu = useFileMenuStore()
    share = useShareStore()
    gist = useGistStore()
    snippet = useSnippetStore()
    persistence = usePersistenceStore()
    vi.spyOn(persistence, 'start').mockResolvedValue()
    vi.spyOn(share, 'begin')
    vi.spyOn(share, 'show').mockResolvedValue(true)
    vi.spyOn(share, 'offerAbout').mockReturnValue(false)
    vi.spyOn(gist, 'start').mockResolvedValue()
    vi.spyOn(snippet, 'start').mockResolvedValue()
    vi.spyOn(gist, 'readGist').mockRejectedValue(new Error('offline'))
    vi.spyOn(snippet, 'readSnippet').mockRejectedValue(new Error('offline'))
    // What the root view wires: it takes the link the store asks to open.
    useShareLink({ env: { hash: () => '', clearHash: () => {}, onHashChange: () => () => {} } })
  })

  afterEach(() => vi.restoreAllMocks())

  const opened = async (text) => {
    menu.openMenu()
    menu.requestOpenLink()
    expect(menu.menuOpen).toBe(false)
    expect(menu.openLinkOpen).toBe(true)
    expect(menu.anyOpen).toBe(true)
    return menu.submitOpenLink(text)
  }

  it('a share link reaches share.begin, shows the decoded project and closes the dialog', async () => {
    const link = await encodeShareLink([], { name: 'Stand' })
    expect(await opened(`Here's a model I made in WarpCad: Stand\n${link}`)).toBe(true)
    expect(share.begin).toHaveBeenCalledTimes(1)
    expect(share.returnable).toBe(true)
    expect(menu.openLinkOpen).toBe(false)
    await vi.waitFor(() => expect(share.show).toHaveBeenCalledWith(expect.any(Number), expect.objectContaining({ name: 'Stand' })))
  })

  it('a gist link reaches share.begin and reads that gist', async () => {
    const id = 'b'.repeat(32)
    expect(await opened(`https://app.warpcad.com/#/gist/${id}`)).toBe(true)
    expect(share.begin).toHaveBeenCalledTimes(1)
    expect(share.returnable).toBe(true)
    await vi.waitFor(() => expect(gist.readGist).toHaveBeenCalledWith(id))
  })

  it('a snippet link reaches share.begin and reads that snippet', async () => {
    expect(await opened('https://app.warpcad.com/#/snippet/42')).toBe(true)
    expect(share.begin).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(snippet.readSnippet).toHaveBeenCalledWith('42'))
  })

  it.each([
    ['not a link', 'buy milk', NOT_A_LINK_MESSAGE],
    ['a cut-off share link', 'https://app.warpcad.com/#/share/v1/AAAA', shareRefusal('malformed')],
    ['a newer share format', 'https://app.warpcad.com/#/share/v9/AAAA', shareRefusal('unsupported-version')],
    ['a gist link with a bad id', 'https://app.warpcad.com/#/gist/nope', gistMessage('invalid-link', 'open')],
    ['a snippet link with a bad id', 'https://app.warpcad.com/#/snippet/0x1', snippetMessage('invalid-link', 'open')],
  ])('%s is refused in the dialog and nothing else changes', async (_name, text, words) => {
    expect(await opened(text)).toBe(false)
    expect(menu.openLinkError).toBe(words)
    expect(menu.openLinkOpen).toBe(true)
    expect(share.begin).not.toHaveBeenCalled()
    expect(share.phase).toBe('off')
    expect(persistence.start).not.toHaveBeenCalled()
  })

  it('closing the dialog clears the refusal, and Escape closes it', async () => {
    await opened('nope')
    expect(menu.dismissTopmost()).toBe(true)
    expect(menu.openLinkOpen).toBe(false)
    expect(menu.openLinkError).toBe('')
  })

  it('a link still being read when the dialog is cancelled opens nothing', async () => {
    const link = await encodeShareLink([], { name: 'Stand' })
    menu.requestOpenLink()
    const pending = menu.submitOpenLink(link)
    menu.closeOpenLink()
    expect(await pending).toBe(false)
    expect(share.begin).not.toHaveBeenCalled()
  })

  it('is dimmed with its reason while a sketch is open, which leaving the editor would throw away', async () => {
    const sketch = useSketchEditorStore()
    sketch.$patch({ active: true })
    expect(menu.openLinkReason).toBe('Finish or cancel the sketch first')
    menu.openMenu()
    menu.requestOpenLink()
    expect(menu.openLinkOpen).toBe(false)
    expect(menu.menuOpen).toBe(true)
    sketch.$patch({ active: false })
    expect(menu.openLinkReason).toBe('')
  })

  it('a later link opened from the address bar is not marked as returnable', async () => {
    await opened('https://app.warpcad.com/#/snippet/42')
    share.begin()
    expect(share.returnable).toBe(false)
  })
})
