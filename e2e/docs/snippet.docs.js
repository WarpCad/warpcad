// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

import { fakeGitLab, routeFakeGitLab, seedSnippet } from '../support/fakeGitlabApi.js'
import { openApp, shot } from './support.js'

/**
 * Docs media for `docs/sharing.md` (`TODO/io-045`), at phone width: the **Connect GitLab for
 * snippets** sheet with a token pasted (a sentinel, so it shows as dots), and the header of a
 * **snippet link** with **About** and **View on GitLab**. Phone only, Chromium only, like every
 * docs still. GitLab is the e2e fake (`e2e/support/fakeGitlabApi.js`): no real network and no real
 * token exists anywhere in these pictures.
 *
 * Not an acceptance check: scenario 30 is covered by the app-level specs.
 */
test.describe('docs media: GitLab snippets', () => {
  test.skip(({ viewport }) => viewport?.width !== 390, 'phone only')

  test('snippet-connect.png: File ▾ → Connect GitLab for snippets…, token pasted', async ({ page }) => {
    await routeFakeGitLab(page, fakeGitLab())
    await openApp(page)
    await page.getByTestId('file-menu-button').click()
    await page.getByTestId('snippet-connect-open').scrollIntoViewIfNeeded()
    await page.getByTestId('snippet-connect-open').click()
    await expect(page.getByTestId('snippet-connect-dialog')).toBeVisible()
    await page.getByTestId('snippet-connect-token').fill('glpat-DOCS_SENTINEL_not_a_real_token')
    await expect(page.getByTestId('snippet-connect-submit')).toBeEnabled()
    await page.getByTestId('snippet-connect-token').blur()
    await shot(page, 'snippet-connect.png')
  })

  test('shared-snippet-header.png: a snippet link’s header, with About and View on GitLab', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('app-root')).toBeVisible()
    const text = await page.evaluate(async () => {
      const { createDocument } = await window.__e2eImport('/src/core/document.js')
      const { serializeProject } = await window.__e2eImport('/src/core/project.js')
      const doc = createDocument()
      doc.append({ id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [0, 0, 10] } }, { origin: 'local' })
      doc.setDescription('Fan duct for a **120 mm** fan to a 40 mm hose.', { origin: 'local' })
      return serializeProject(doc)
    })
    const fake = fakeGitLab()
    const snippet = seedSnippet(fake, { owner: 'janecoder', title: 'Fan duct', visibility: 'public', files: { 'fan-duct.warpcad': text } })

    const viewer = await page.context().newPage()
    await routeFakeGitLab(viewer, fake)
    await viewer.goto(`/#/snippet/${snippet.id}`)
    await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await viewer.getByTestId('shared-about-close').click()
    await expect(viewer.getByTestId('shared-about')).toHaveCount(0)
    // The dismissed popup hands focus back to About; the picture is of the header at rest.
    await expect(viewer.getByTestId('shared-about-open')).toBeFocused()
    await viewer.getByTestId('shared-about-open').blur()
    await expect(viewer.getByTestId('shared-snippet-link')).toBeVisible()
    await shot(viewer, 'shared-snippet-header.png', { locator: viewer.locator('.shared__head') })
  })
})
