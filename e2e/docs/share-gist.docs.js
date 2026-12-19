// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { fakeGitHub, routeFakeGitHub } from '../support/fakeGistApi.js'
import { loadScene, openApp, shot } from './support.js'

/**
 * Docs media for `docs/sharing.md` (`TODO/io-017`): the Share sheet at phone width just after
 * **Publish to a gist** — the **Short link with GitHub** group showing *Published*, with Copy gist
 * link, Update gist, Open on GitHub and Stop sharing, and the disclosure line. Phone only,
 * Chromium only. GitHub is the e2e fake (`e2e/support/fakeGistApi.js`): no real network and no
 * real token. The clock in the status pill is pinned to the docs' 14:05 (UTC, the context's zone).
 *
 * `share-gist-prompts-missing.png` (`TODO/FIND-ai-065`) is the note for an agent-made project whose request
 * was never recorded.
 *
 * `gist-stl-option.png` (`TODO/FIND-io-048`) is **File ▾ → Save as gist…** with **Include STL files**
 * ticked and **Quality** at Fine, the size line under it. A native select's open list is drawn by the
 * operating system, outside the page, so the picture shows the chosen level rather than the list open.
 *
 * Not an acceptance check: scenario 30 is driven by hand.
 */
const TOKEN = 'github_pat_DOCS_SENTINEL_not_a_real_token'

test.describe('docs media: the Share sheet gist group', () => {
  test.skip(({ viewport }) => viewport?.width !== 390, 'phone only')
  test.use({ timezoneId: 'UTC' })

  test('share-gist.png: a cube and a sphere, published as a gist', async ({ page }) => {
    await routeFakeGitHub(page, fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } }))
    await page.addInitScript(() => {
      // The clipboard and the OS share sheet are the boundary; the picture shows a successful copy.
      const copied = /** @type {string[]} */ ([])
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (/** @type {string} */ text) => copied.push(text),
          write: async () => copied.push('copied'),
        },
      })
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    })
    await openApp(page)
    await loadScene(page, 'cube-and-sphere.ndjson', 2)

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()

    const button = page.getByTestId('share-open')
    if (await button.isVisible()) {
      await button.click()
    } else {
      await page.getByTestId('file-menu-button').click()
      await page.getByTestId('file-share').click()
    }
    await expect(page.getByTestId('share-sheet')).toBeVisible()
    await page.getByTestId('share-name').fill('Phone stand')
    await page.getByTestId('share-gist-publish').click()
    await expect(page.getByTestId('share-gist-group')).toHaveAttribute('data-state', 'published')
    // The pill's time, pinned: the docs' example says 14:05.
    await page.evaluate(async () => {
      const { useGistStore } = await window.__e2eImport('/src/stores/gist.js')
      useGistStore().noteOutcome({ ok: true, publishedAt: Date.UTC(2026, 9, 27, 14, 5) })
    })
    await expect(page.getByTestId('share-gist-status')).toHaveText('Published · secret · 14:05')
    // The toast is on a timer; the picture is of the sheet, not of a moment.
    await expect(page.getByTestId('share-toast')).toBeHidden({ timeout: 8000 })
    await page.getByTestId('share-name').blur()
    await shot(page, 'share-gist.png')
  })

  test('gist-prompts.png: the Include prompts in the README box and its note, before publishing', async ({ page }) => {
    await routeFakeGitHub(page, fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } }))
    await openApp(page)
    await loadScene(page, 'cube-and-sphere.ndjson', 2)
    // The request that made the first body, as an agent's write records it.
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const store = useDocumentStore()
      store.raw.recordPrompt({ text: 'a 140 × 250 mm fan duct, 1.6 mm walls', produced: [store.bodies[0].id] }, { origin: 'mcp' })
      store.refresh()
    })

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()

    const button = page.getByTestId('share-open')
    if (await button.isVisible()) {
      await button.click()
    } else {
      await page.getByTestId('file-menu-button').click()
      await page.getByTestId('file-share').click()
    }
    await expect(page.getByTestId('share-sheet')).toBeVisible()
    await expect(page.getByTestId('share-gist-prompts')).toBeChecked()
    await expect(page.getByTestId('share-gist-prompts-note')).toHaveText('1 prompt — the request and the reply — will be in the README. The project file has them either way.')
    await shot(page, 'gist-prompts.png')
  })

  /**
   * `TODO/FIND-ai-065`: the note in the gist group when an agent made the project and its request
   * was never recorded. The agent's body is added through the document's own setter with origin
   * `mcp`, as an agent's write lands; no prompt exists, so Include prompts in the README is absent.
   */
  test('share-gist-prompts-missing.png: the note for an agent-made project with no recorded request', async ({ page }) => {
    await routeFakeGitHub(page, fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } }))
    await openApp(page)
    await loadScene(page, 'cube-and-sphere.ndjson', 2)
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const store = useDocumentStore()
      store.raw.append({ id: 'agent-ball', op: 'primitive.sphere', name: 'Ball', params: { diameter: 10 } }, { origin: 'mcp' })
      store.refresh()
    })

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()

    const button = page.getByTestId('share-open')
    if (await button.isVisible()) {
      await button.click()
    } else {
      await page.getByTestId('file-menu-button').click()
      await page.getByTestId('file-share').click()
    }
    await expect(page.getByTestId('share-sheet')).toBeVisible()
    await expect(page.getByTestId('share-gist-prompts-missing')).toContainText("An agent made this project but its request isn't recorded")
    await page.getByTestId('share-gist-prompts-missing').scrollIntoViewIfNeeded()
    await shot(page, 'share-gist-prompts-missing.png')
  })

  /**
   * `TODO/io-040`: the Share sheet after an agent finished — the Name already filled in and an
   * **Also include** list with an STL ticked. Staged through the document's own setters, as the agent's
   * `set_project_name` and `stage_gist_files` tools do (`origin: 'mcp'`).
   */
  test('share-gist-staged-by-agent.png: the name and an STL staged by an agent', async ({ page }) => {
    await routeFakeGitHub(page, fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } }))
    await openApp(page)
    await loadScene(page, 'cube-and-sphere.ndjson', 2)
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const store = useDocumentStore()
      store.raw.setName('Cable clip', { origin: 'mcp' })
      store.raw.setGistExtras([{ kind: 'stl', name: 'cable-clip.stl', ids: [] }], { origin: 'mcp' })
      store.refresh()
    })

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()

    const button = page.getByTestId('share-open')
    if (await button.isVisible()) {
      await button.click()
    } else {
      await page.getByTestId('file-menu-button').click()
      await page.getByTestId('file-share').click()
    }
    await expect(page.getByTestId('share-sheet')).toBeVisible()
    await expect(page.getByTestId('share-name')).toHaveValue('Cable clip')
    await expect(page.getByTestId('share-gist-extra-check-cable-clip.stl')).toBeChecked()
    await page.getByTestId('share-gist-extras').scrollIntoViewIfNeeded()
    await shot(page, 'share-gist-staged-by-agent.png')
  })

  /**
   * `TODO/io-023`: the README a publish writes, as text — the description, the request and the
   * reply, the variables with a range. Published through the real Share sheet against the fake;
   * the README is then shown in a `<pre>` (GitHub's rendering is GitHub's). The two values that
   * differ on every run — the fake's random gist id and the *Last published* time — are swapped for
   * fixed ones in the picture (not in the README), so the picture is the same every run.
   */
  test('gist-readme-brief.png: the README a publish writes, as text', async ({ page }) => {
    const fake = fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } })
    await routeFakeGitHub(page, fake)
    await openApp(page)
    await loadScene(page, 'cube-and-sphere.ndjson', 2)
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const { defineVariable } = await window.__e2eImport('/src/core/variables.js')
      const store = useDocumentStore()
      const prompt = store.raw.recordPrompt({ text: 'A fan duct with an inlet_diameter variable between 40 and 120 mm.', produced: [store.bodies[0].id] }, { origin: 'mcp' })
      store.raw.addPromptResponse(prompt.id, 'Made the duct; inlet_diameter is 80 mm.\n\nProblems met: none.', { origin: 'mcp' })
      defineVariable(store.raw, { name: 'inlet_diameter', kind: 'number', value: 80, unit: 'mm', min: 40, max: 120 }, { origin: 'mcp' })
      store.raw.setDescription('A **wall-mounted** fan duct for a closet.\n\n- prints in *PETG*\n- walls are `1.6` mm', { origin: 'local' })
      store.refresh()
    })

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()
    const button = page.getByTestId('share-open')
    if (await button.isVisible()) {
      await button.click()
    } else {
      await page.getByTestId('file-menu-button').click()
      await page.getByTestId('file-share').click()
    }
    await page.getByTestId('share-name').fill('Fan duct')
    await page.getByTestId('share-gist-publish').click()
    await expect(page.getByTestId('share-gist-group')).toHaveAttribute('data-state', 'published')

    const [gist] = [...fake.gists.values()]
    const readme = String(gist.files['fan-duct.md'])
      .replaceAll(gist.id, '0123456789abcdef0123456789abcdef')
      .replace(/^- Last published .*$/m, '- Last published 2026-10-27 14:05 UTC')
    expect(readme).toContain('## Variables')
    await page.evaluate((text) => {
      const pre = document.createElement('pre')
      pre.dataset.testid = 'docs-readme'
      pre.textContent = text
      pre.style.cssText =
        'position:fixed;inset:0;margin:0;padding:16px;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere;' +
        'font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--surface-1);color:var(--text-1);z-index:2147483647'
      document.body.append(pre)
    }, readme)
    await shot(page, 'gist-readme-brief.png', { locator: page.getByTestId('docs-readme') })
  })

  test('gist-stl-option.png: Include STL files ticked in Save as gist…, Quality Fine, one part hidden, with the Parts list and the size line', async ({ page }) => {
    await routeFakeGitHub(page, fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } }))
    await openApp(page)
    await loadScene(page, 'cube-and-cylinder.ndjson', 2)
    // `TODO/io-050`: the second part is hidden, as its eye would leave it.
    await page.evaluate(async () => {
      const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
      const store = useDocumentStore()
      store.setViewHidden(store.bodies[1].id, { hidden: true })
    })

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()

    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-save-as-gist').scrollIntoViewIfNeeded()
    await page.getByTestId('file-save-as-gist').click()
    await expect(page.getByTestId('save-gist-dialog')).toBeVisible()
    await page.getByTestId('save-gist-name').fill('Part')
    await page.getByTestId('save-gist-stl-include').check()
    await page.getByTestId('save-gist-stl-quality').selectOption('fine')
    await expect(page.getByTestId('save-gist-stl-estimate')).toHaveText(/^1 STL file at Fine, about .* in all\./, { timeout: 20_000 })
    await page.getByTestId('save-gist-name').blur()
    await shot(page, 'gist-stl-option.png', { locator: page.getByTestId('save-gist-dialog') })
  })

  test('write-target-confirm.png: the question before the first write to a gist this browser never wrote', async ({ page }) => {
    const fake = fakeGitHub({ tokens: { [TOKEN]: { login: 'janecoder', kind: 'fine-grained', expiry: '2026-11-27 14:05:00 UTC' } } })
    await routeFakeGitHub(page, fake)
    await openApp(page)
    await loadScene(page, 'cube-and-sphere.ndjson', 2)
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('gist-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('gist-connect-open').click()
    await page.getByTestId('gist-connect-token').fill(TOKEN)
    await page.getByTestId('gist-connect-submit').click()
    await expect(page.getByTestId('gist-connect-status')).toContainText('Connected as janecoder')
    await page.getByTestId('gist-connect-done').click()

    // The project names a gist this browser has not written, as a file from another device does.
    const id = 'c0ffee00c0ffee00c0ffee00c0ffee00'
    const revision = 'a'.repeat(40)
    const text = await page.evaluate(
      async ({ id, revision }) => {
        const { useDocumentStore } = await window.__e2eImport('/src/stores/document.js')
        const { serializeProject } = await window.__e2eImport('/src/core/project.js')
        const store = useDocumentStore()
        store.raw.setGist({ id, public: false, lastRevision: revision, owner: 'janecoder' }, { origin: 'gist' })
        store.refresh()
        return serializeProject(store.raw)
      },
      { id, revision },
    )
    fake.gists.set(id, {
      id,
      public: false,
      description: 'Bracket',
      owner: 'janecoder',
      files: { 'bracket.warpcad': text },
      revisions: [revision],
      updatedAt: '2026-12-03T10:00:00Z',
    })
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('file-save-as-gist').scrollIntoViewIfNeeded()
    await page.getByTestId('file-save-as-gist').click()
    await expect(page.getByTestId('write-target-text')).toContainText('your gist Bracket, last updated Dec 3, 2026')
    await shot(page, 'write-target-confirm.png', { locator: page.getByTestId('write-target-confirm') })
  })
})
