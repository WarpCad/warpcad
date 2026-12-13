// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — drives duck-typed fakes of the gist client, the credential store and the clipboard.
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, toRaw } from 'vue'

import { createDocument } from '../../core/document.js'
import { gistLink } from '../../core/gistLink.js'
import { gistMessage } from '../../core/gistMessages.js'
import { parseProject, serializeProject } from '../../core/project.js'
import { useDocumentStore } from '../../stores/document.js'
import { useFileMenuStore } from '../../stores/fileMenu.js'
import { setGistDependencies, useGistStore } from '../../stores/gist.js'
import { useGistStlChoiceStore } from '../../stores/gistStlChoice.js'
import { setPersistenceDependencies, usePersistenceStore } from '../../stores/persistence.js'
import ShareGistGroup from './ShareGistGroup.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/io-017` Stage 2 — the Share sheet's **Short link with GitHub** group, against the real
 * document, persistence and gist stores and `useGistPublish`. Only the boundary is faked: the gist
 * client, the credential store, IndexedDB and the clipboard (jsdom has no `ClipboardItem`, so the
 * plain `writeText` path is what runs here; the e2e covers the other).
 */

const TOKEN = 'github_pat_UNIT_SENTINEL_gist_not_a_real_token'
const ID = 'aa11bb22cc33dd44ee55ff6677889900'
const REV1 = '1'.repeat(40)
const REV2 = '2'.repeat(40)
const CUBE = { id: 'cube-1', op: 'primitive.cuboid', name: 'Base', params: { size: [20, 20, 20], center: [0, 0, 10] } }
const SECRET =
  "A secret gist is not private: anyone with the link can read it, including this project's notes and instructions. Publishing sends the whole project to GitHub."

const q = (id) => document.body.querySelector(`[data-testid="${id}"]`)
const flush = async () => {
  for (let i = 0; i < 4; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

let backend
let copied

function memoryCredentials() {
  const records = new Map()
  return {
    records,
    async read(key) {
      const value = records.get(key)
      return value === undefined ? null : { ...value }
    },
    async write(key, record) {
      records.set(key, { ...record })
    },
    async clear(key) {
      records.delete(key)
    },
    close() {},
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  backend = {
    validateGistToken: vi.fn(async () => ({ login: 'octocat', expiresAt: null, broaderThanNeeded: false, tokenKind: 'fine-grained' })),
    createGist: vi.fn(async () => ({ id: ID, revision: REV1, url: `https://gist.github.com/${ID}`, rawUrls: {} })),
    updateGist: vi.fn(async () => ({ id: ID, revision: REV2, url: `https://gist.github.com/${ID}`, rawUrls: {} })),
    deleteGist: vi.fn(async () => {}),
    readGist: vi.fn(async () => ({ id: ID, description: '', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' })),
  }
  setGistDependencies({ backend, credentials: memoryCredentials() })
  setPersistenceDependencies({
    backend: { load: async () => null, save: async () => {}, keepUnreadable: async () => {} },
    files: {
      capabilities: { mode: 'fallback', canSaveInPlace: false, saveLabel: 'Download copy', saveAsLabel: null, openLabel: 'Open…' },
      currentName: null,
      save: async () => ({ ok: true, mode: 'fallback', name: 'a.warpcad' }),
      open: async () => ({ ok: false, cancelled: true }),
      adopt() {},
      forgetHandle() {},
    },
  })
  copied = []
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async (text) => copied.push(text)) },
  })
  useDocumentStore().append(CUBE)
  usePersistenceStore().projectName = 'Phone stand'
})

afterEach(() => {
  usePersistenceStore().stop()
  setGistDependencies(null)
  setPersistenceDependencies(null)
})

function render(props = {}) {
  return mount(ShareGistGroup, { attachTo: document.body, props })
}

/** The generated README in a gist's files: the one `.md` named after the project (`TODO/io-043`). @param {Record<string, string>} files */
const readmeIn = (files) => Object.entries(files).find(([name]) => name.endsWith('.md'))?.[1]

describe('ShareGistGroup', () => {
  it('not connected: Connect GitHub for short links opens the token dialog, and the disclosure is there', async () => {
    const wrapper = render()
    await flush()
    expect(q('share-gist-group').getAttribute('data-state')).toBe('off')
    expect(q('share-gist-publish')).toBeNull()
    expect(q('share-gist-disclosure').textContent).toBe(SECRET)
    q('share-gist-connect').click()
    expect(useFileMenuStore().gistConnectOpen).toBe(true)
    expect(backend.createGist).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('over the long-link ceiling the gist button is the primary action', async () => {
    render({ tooBig: true })
    await flush()
    expect(q('share-gist-connect').classList.contains('base-button--primary')).toBe(true)
  })

  it('Publish to a gist: secret by default, the short link copied, a toast, then the published controls', async () => {
    await useGistStore().connect(TOKEN)
    const wrapper = render()
    await flush()
    expect(q('share-gist-public').checked).toBe(false)
    q('share-gist-publish').click()
    await flush()
    expect(backend.createGist).toHaveBeenCalledTimes(1)
    expect(backend.createGist.mock.calls[0][0].public).toBe(false)
    expect(copied).toEqual([gistLink(ID)])
    expect(wrapper.emitted('toast')?.at(-1)).toEqual(['Published. Link copied'])
    expect(q('share-gist-group').getAttribute('data-state')).toBe('published')
    expect(q('share-gist-status').textContent).toMatch(/^Published · secret · \d\d:\d\d$/)
    expect(q('share-gist-update')).not.toBeNull()
    expect(q('share-gist-page').getAttribute('href')).toBe(`https://gist.github.com/${ID}`)
    expect(q('share-gist-public')).toBeNull()
  })

  it('Make it public publishes a public gist, and the disclosure says anyone can find it', async () => {
    await useGistStore().connect(TOKEN)
    render()
    await flush()
    q('share-gist-public').click()
    await nextTick()
    expect(q('share-gist-disclosure').textContent.startsWith('Anyone can find this.')).toBe(true)
    q('share-gist-publish').click()
    await flush()
    expect(backend.createGist.mock.calls[0][0].public).toBe(true)
    expect(q('share-gist-status').textContent).toContain('public')
  })

  it('while GitHub is being talked to, everything is disabled and the reason is on screen', async () => {
    await useGistStore().connect(TOKEN)
    let release
    backend.createGist.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve({ id: ID, revision: REV1, url: '', rawUrls: {} }))),
    )
    render()
    await flush()
    q('share-gist-publish').click()
    await flush()
    expect(q('share-gist-busy').textContent).toBe('Publishing to GitHub…')
    expect(q('share-gist-publish').disabled).toBe(true)
    expect(q('share-gist-public').disabled).toBe(true)
    release()
    await flush()
    expect(q('share-gist-busy')).toBeNull()
  })

  it('a clipboard that refuses shows the link to copy by hand', async () => {
    await useGistStore().connect(TOKEN)
    navigator.clipboard.writeText = vi.fn(async () => {
      throw new Error('NotAllowedError')
    })
    const wrapper = render()
    await flush()
    q('share-gist-publish').click()
    await flush()
    expect(wrapper.emitted('toast')?.at(-1)).toEqual(['Published'])
    expect(q('share-gist-link-text').value).toBe(gistLink(ID))
  })

  it('Update gist patches the same gist and says so; a gist that now holds a different project refuses in fixed words', async () => {
    await useGistStore().connect(TOKEN)
    const wrapper = render()
    await flush()
    q('share-gist-publish').click()
    await flush()
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: '', revision: REV2, updatedAt: null, fileName: 'phone-stand.warpcad' })
    backend.updateGist.mockResolvedValueOnce({ id: ID, revision: '3'.repeat(40), url: '', rawUrls: {} })
    q('share-gist-update').click()
    await flush()
    expect(wrapper.emitted('toast')?.at(-1)).toEqual(['Gist updated'])
    expect(backend.updateGist.mock.calls.at(-1)[0].id).toBe(ID)

    const stranger = createDocument({ foldCache: null })
    stranger.append({ id: 'ball-1', op: 'primitive.sphere', name: 'Ball', params: { diameter: 30, center: [0, 0, 15] } }, { origin: 'local' })
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: serializeProject(stranger), revision: '9'.repeat(40), updatedAt: null, fileName: 'phone-stand.warpcad' })
    const calls = backend.updateGist.mock.calls.length
    q('share-gist-update').click()
    await flush()
    expect(q('share-gist-error').textContent).toBe(gistMessage('different-project', 'update'))
    expect(backend.updateGist.mock.calls.length).toBe(calls)
  })

  it('io-019: Update gist on a gist another device updated merges it in, then updates: both steps go up', async () => {
    await useGistStore().connect(TOKEN)
    const wrapper = render()
    await flush()
    q('share-gist-publish').click()
    await flush()
    const projectFile = (call) => Object.entries(call.files).find(([name, text]) => name.endsWith('.warpcad') && typeof text === 'string')[1]
    const parsed = parseProject(projectFile(backend.createGist.mock.calls[0][0]))
    const phone = createDocument({ foldCache: null })
    phone.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    phone.append({ id: 'phone-1', op: 'primitive.sphere', name: 'Knob', params: { diameter: 8, center: [0, 30, 4] } }, { origin: 'local' })
    backend.readGist.mockResolvedValueOnce({ id: ID, description: '', text: serializeProject(phone), revision: '9'.repeat(40), updatedAt: null, fileName: 'phone-stand.warpcad' })
    backend.updateGist.mockResolvedValueOnce({ id: ID, revision: '3'.repeat(40), url: '', rawUrls: {} })

    q('share-gist-update').click()
    await flush()

    expect(wrapper.emitted('toast')?.at(-1)).toEqual(['Gist updated'])
    expect(q('share-gist-error')).toBeNull()
    const sent = parseProject(projectFile(backend.updateGist.mock.calls.at(-1)[0]))
    expect(sent.entries.map((entry) => entry.record.id).sort()).toEqual(['cube-1', 'phone-1'])
  })

  it('Stop sharing asks first; Keep sharing deletes nothing; Stop sharing deletes the gist', async () => {
    await useGistStore().connect(TOKEN)
    const wrapper = render()
    await flush()
    q('share-gist-publish').click()
    await flush()
    q('share-gist-stop').click()
    await nextTick()
    expect(q('share-gist-stop-confirm').textContent).toContain('the link stops working')
    expect(q('share-gist-stop-confirm').textContent).toContain('may remain')
    q('share-gist-stop-cancel').click()
    await nextTick()
    expect(backend.deleteGist).not.toHaveBeenCalled()
    q('share-gist-stop').click()
    await nextTick()
    q('share-gist-stop-yes').click()
    await flush()
    expect(backend.deleteGist).toHaveBeenCalledWith(expect.objectContaining({ id: ID }))
    expect(wrapper.emitted('toast')?.at(-1)).toEqual(['Stopped sharing. The link no longer works'])
    expect(q('share-gist-group').getAttribute('data-state')).toBe('connected')
    expect(q('share-gist-publish')).not.toBeNull()
  })

  it('a project carrying someone else’s gist offers Publish, with a note, not Update', async () => {
    await useGistStore().connect(TOKEN)
    useDocumentStore().raw.setGist({ id: ID, public: false, lastRevision: REV1, owner: 'someone-else' }, { origin: 'gist' })
    useDocumentStore().refresh()
    render()
    await flush()
    expect(q('share-gist-other-owner')).not.toBeNull()
    expect(q('share-gist-publish')).not.toBeNull()
    expect(q('share-gist-update')).toBeNull()
  })

  it('Include prompts in the README is on by default, shown only with prompts, and its note counts them', async () => {
    await useGistStore().connect(TOKEN)
    const documentStore = useDocumentStore()
    render()
    await flush()
    expect(q('share-gist-prompts')).toBeNull()

    toRaw(documentStore.raw).recordPrompt({ text: 'a fan duct', produced: ['cube-1'] }, { origin: 'mcp' })
    documentStore.refresh()
    await flush()
    expect(q('share-gist-prompts').checked).toBe(true)
    expect(q('share-gist-prompts-note').textContent).toBe('1 prompt — the request and the reply — will be in the README. The project file has them either way.')
  })

  it('names a missing request or reply beside where Include prompts would sit, and blocks nothing (ai-065)', async () => {
    await useGistStore().connect(TOKEN)
    const documentStore = useDocumentStore()
    const document = toRaw(documentStore.raw)
    render()
    await flush()
    // Local history, no prompt: nothing to say.
    expect(document.entries.every((entry) => entry.origin === 'local')).toBe(true)
    expect(q('share-gist-prompts-missing')).toBeNull()

    // Agent-made history and no recorded request.
    document.append({ id: 'ball', op: 'primitive.sphere', name: 'Ball', params: { diameter: 10 } }, { origin: 'mcp' })
    documentStore.refresh()
    await flush()
    expect(q('share-gist-prompts-missing').textContent).toContain("An agent made this project but its request isn't recorded, so the README won't say how it was made.")
    expect(q('share-gist-prompts')).toBeNull()
    expect(q('share-gist-publish').disabled).toBe(false)

    // A request with no reply.
    const prompt = document.recordPrompt({ text: 'a ball', produced: ['ball'] }, { origin: 'mcp' })
    documentStore.refresh()
    await flush()
    expect(q('share-gist-prompts-missing').textContent).toContain('The latest request has no reply recorded.')
    expect(q('share-gist-prompts-missing').textContent).toContain('Add reply…')
    expect(q('share-gist-prompts')).not.toBeNull()

    // Once the reply exists, the note goes away.
    document.addPromptResponse(prompt.id, 'Made a ball.', { origin: 'mcp' })
    documentStore.refresh()
    await flush()
    expect(q('share-gist-prompts-missing')).toBeNull()
  })

  it('unticking it publishes without the prompts in the README, and the project file keeps them', async () => {
    await useGistStore().connect(TOKEN)
    const documentStore = useDocumentStore()
    toRaw(documentStore.raw).recordPrompt({ text: 'a fan duct', produced: ['cube-1'] }, { origin: 'mcp' })
    documentStore.refresh()
    render()
    await flush()
    q('share-gist-prompts').click()
    await nextTick()
    expect(q('share-gist-prompts-note').textContent).toBe('The request and the reply are left out of the README. The project file still has them.')
    q('share-gist-publish').click()
    await flush()

    const created = backend.createGist.mock.calls[0][0]
    expect(readmeIn(created.files)).not.toContain('How this was made')
    const projectFile = Object.entries(created.files).find(([name]) => !name.endsWith('.md'))
    expect(projectFile[1]).toContain('a fan duct')
  })

  it('ticked, the published README lists the prompt under How this was made', async () => {
    await useGistStore().connect(TOKEN)
    const documentStore = useDocumentStore()
    toRaw(documentStore.raw).recordPrompt({ text: 'a fan duct', produced: ['cube-1'] }, { origin: 'mcp' })
    documentStore.refresh()
    render()
    await flush()
    q('share-gist-publish').click()
    await flush()
    expect(readmeIn(backend.updateGist.mock.calls.at(-1)[0].files)).toContain('> a fan duct')
  })

  /** `TODO/io-041` — the README text limit: shown with the box ticked, warns before it cuts, and is what Publish sends. */
  describe('README text limit (io-041)', () => {
    async function threeLongTurns() {
      await useGistStore().connect(TOKEN)
      const documentStore = useDocumentStore()
      for (const n of [1, 2, 3]) {
        const id = toRaw(documentStore.raw).recordPrompt({ text: `request ${n} ${'q'.repeat(2000)}`, produced: ['cube-1'] }, { origin: 'mcp' })
        toRaw(documentStore.raw).addPromptResponse(id?.id ?? id, `reply ${n} ${'a'.repeat(2000)}`, { origin: 'mcp' })
      }
      documentStore.refresh()
      render()
      await flush()
    }

    it('shows the field with the box ticked and hides it unticked', async () => {
      await threeLongTurns()
      expect(q('share-gist-prompt-limit').value).toBe('6000')
      q('share-gist-prompts').click()
      await nextTick()
      expect(q('share-gist-prompt-limit')).toBeNull()
      expect(q('share-gist-prompt-limit-note')).toBeNull()
    })

    it('says what would be cut at the default, then fits when the limit is raised', async () => {
      await threeLongTurns()
      expect(q('share-gist-prompt-limit-note').textContent.trim()).toMatch(/^Over the limit: .*Raise the limit to [\d,]+ to show everything\.$/)
      const input = q('share-gist-prompt-limit')
      input.value = '20000'
      input.dispatchEvent(new Event('input'))
      await nextTick()
      expect(q('share-gist-prompt-limit-note').textContent.trim()).toMatch(/^All 3 requests and replies fit \([\d,]+ of 20,000\)\.$/)
    })

    it('publishes with the limit typed, and the README carries the whole third turn', async () => {
      await threeLongTurns()
      const input = q('share-gist-prompt-limit')
      input.value = '20000'
      input.dispatchEvent(new Event('input'))
      await nextTick()
      q('share-gist-publish').click()
      await flush()
      const readme = readmeIn(backend.updateGist.mock.calls.at(-1)[0].files)
      expect(readme).toContain('reply 3 ')
      expect(readme).not.toContain('Reply omitted, see project file.')
    })

    it('publishes with the default limit when the field is blank, and the README says where a reply is omitted', async () => {
      await threeLongTurns()
      const input = q('share-gist-prompt-limit')
      input.value = ''
      input.dispatchEvent(new Event('input'))
      await nextTick()
      q('share-gist-publish').click()
      await flush()
      const readme = readmeIn(backend.updateGist.mock.calls.at(-1)[0].files)
      expect(readme).toContain('Reply omitted, see project file.')
    })
  })
})

/** `TODO/FIND-io-048` — **Include STL files** in the Share sheet: a person's option, no agent. */
describe('ShareGistGroup — Include STL files (io-048)', () => {
  beforeEach(async () => {
    await useGistStore().connect(TOKEN)
  })

  it('is unticked by default, with no Quality picker until ticked', async () => {
    render()
    await flush()
    expect(q('share-gist-stl-include').checked).toBe(false)
    expect(q('share-gist-stl-include').disabled).toBe(false)
    expect(q('share-gist-stl-quality')).toBeNull()
    expect(q('share-gist-stl-estimate')).toBeNull()
  })

  it('ticking it reveals a native Quality select with the four levels, the design\'s preselected, each with a size once measured', async () => {
    render()
    await flush()
    q('share-gist-stl-include').click()
    await flush()
    const select = q('share-gist-stl-quality')
    expect(select.tagName).toBe('SELECT')
    expect([...select.options].map((option) => option.value)).toEqual(['draft', 'normal', 'fine', 'print'])
    expect(select.value).toBe('normal')
    await vi.waitFor(() => expect(q('share-gist-stl-estimate').textContent).toMatch(/^1 STL file at Normal, .* in all\./))
    expect([...select.options].every((option) => / — /.test(option.textContent))).toBe(true)
    select.value = 'fine'
    select.dispatchEvent(new Event('change'))
    await flush()
    expect(q('share-gist-stl-estimate').textContent).toMatch(/^1 STL file at Fine/)
    expect(useGistStlChoiceStore().stlQuality).toBe('fine')
  })

  it('a hidden body starts unticked and says so; with nothing ticked Publish is disabled (io-050)', async () => {
    useDocumentStore().setViewHidden('cube-1', { hidden: true })
    render()
    await flush()
    q('share-gist-stl-include').click()
    await flush()
    const part = q('share-gist-stl-part-cube-1')
    expect(part.checked).toBe(false)
    expect(part.closest('label').textContent).toContain('hidden in the view')
    expect(q('share-gist-stl-refusal').textContent).toBe('Tick a part to include')
    expect(q('share-gist-publish').disabled).toBe(true)
    part.click()
    await flush()
    expect(q('share-gist-stl-refusal')).toBeNull()
    expect(q('share-gist-publish').disabled).toBe(false)
  })

  it('the result row names a hidden body left out (io-050)', async () => {
    useDocumentStore().append({ id: 'cyl-1', op: 'primitive.cylinder', name: 'Lid', params: { diameter: 16, height: 20, center: [-40, 0, 10] } })
    useDocumentStore().setViewHidden('cyl-1', { hidden: true })
    render()
    await flush()
    q('share-gist-stl-include').click()
    await flush()
    q('share-gist-publish').click()
    await flush()
    await vi.waitFor(() => expect(q('share-gist-stl-result')?.textContent).toBe('STL files at Normal: project_base.stl (hidden, no STL: Lid)'))
  })

  it('publishes the STL beside the project and README, and the result row names it', async () => {
    render()
    await flush()
    q('share-gist-stl-include').click()
    await flush()
    q('share-gist-publish').click()
    await flush()
    await vi.waitFor(() => expect(backend.createGist).toHaveBeenCalledTimes(1))
    expect(Object.keys(backend.createGist.mock.calls[0][0].files)).toContain('project_base.stl')
    await vi.waitFor(() => expect(q('share-gist-stl-result')?.textContent).toBe('STL files at Normal: project_base.stl'))
  })

  it('a level too fine for GitHub\'s file limit is refused before the tap: Publish is disabled and the refusal names the level that fits', async () => {
    render()
    await flush()
    q('share-gist-stl-include').click()
    await flush()
    await vi.waitFor(() => expect(q('share-gist-stl-estimate').textContent).toMatch(/in all/))
    const choice = useGistStlChoiceStore()
    choice.sizes = {
      draft: { files: [{ name: 'base.stl', bytes: 4_000_000 }], failed: [] },
      normal: { files: [{ name: 'base.stl', bytes: 12_000_000 }], failed: [] },
      fine: { files: [{ name: 'base.stl', bytes: 20_000_000 }], failed: [] },
      print: { files: [{ name: 'base.stl', bytes: 30_000_000 }], failed: [] },
    }
    await flush()
    expect(q('share-gist-stl-refusal').textContent).toBe(
      "base.stl would be about 12.0 MB at Normal, over GitHub's 10.0 MB limit for one file. Draft fits: about 4.0 MB."
    )
    expect(q('share-gist-publish').disabled).toBe(true)
    q('share-gist-publish').click()
    await flush()
    expect(backend.createGist).not.toHaveBeenCalled()
  })

  it('is remembered for the project: the next opening of the sheet starts ticked', async () => {
    const first = render()
    await flush()
    q('share-gist-stl-include').click()
    await flush()
    first.unmount()
    render()
    await flush()
    expect(q('share-gist-stl-include').checked).toBe(true)
    expect(q('share-gist-stl-quality')).not.toBeNull()
  })
})
