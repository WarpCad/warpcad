// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fakeGitHub, routeFakeGitHub } from '../support/fakeGistApi.js'
import { settle, shot } from './support.js'

/**
 * Docs media for `docs/sharing.md` (`TODO/io-016`): the Shared view at phone width, what someone
 * who taps a WarpCad link sees — the project's name, the model with the navigation pad and the
 * view box, and the buttons under it; then the **Export STL** sheet (`TODO/ui-166`). The link is made by the app's own
 * encoder from a docs fixture and opened cold, as from a text message. The header of a **gist link**, with **About** and
 * **View on GitHub** (`TODO/ui-171`), is read from the e2e fake gist API: no real network. Phone only, Chromium only.
 *
 * Not an acceptance check: scenario 29 is driven by hand on a real iPhone.
 */
test.describe('docs media: the Shared view', () => {
  test.skip(({ viewport }) => viewport?.width !== 390, 'phone only')

  test('shared-view.png: a shared cube and sphere, opened from a link', async ({ page }) => {
    const text = readFileSync(join(process.cwd(), 'e2e', 'docs', 'fixtures', 'cube-and-sphere.ndjson'), 'utf8')
    await page.goto('/')
    await expect(page.getByTestId('app-root')).toBeVisible()
    const hash = await page.evaluate(async (projectText) => {
      const { parseNdjson } = await window.__e2eImport('/src/core/ndjson.js')
      const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
      const url = await encodeShareLink(parseNdjson(projectText).records, { name: 'Phone stand' })
      return url.slice(url.indexOf('#'))
    }, text)

    // A fresh page, as a tapped link opens one.
    const viewer = await page.context().newPage()
    await viewer.goto(`/${hash}`)
    await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    const viewport = viewer.getByTestId('viewport')
    await expect(viewport).toHaveAttribute('data-webgl', 'ready')
    await expect(viewport).toHaveAttribute('data-body-count', '2')
    await expect.poll(async () => Number(await viewport.getAttribute('data-frames-rendered'))).toBeGreaterThan(1)
    await settle(viewer)
    await shot(viewer, 'shared-view.png')

    await viewer.getByTestId('shared-export-open').click()
    await expect(viewer.getByTestId('shared-export-summary')).toHaveText('Exports 2 parts as phone-stand-stl.zip')
    await settle(viewer)
    await shot(viewer, 'shared-export.png')
  })

  test('shared-about-popup.png: a shared project whose description opens over the model', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('app-root')).toBeVisible()
    const hash = await page.evaluate(async () => {
      const { createDocument } = await window.__e2eImport('/src/core/document.js')
      const { serializeProject } = await window.__e2eImport('/src/core/project.js')
      const { parseNdjson } = await window.__e2eImport('/src/core/ndjson.js')
      const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
      const doc = createDocument()
      doc.append({ id: 'cube-1', op: 'primitive.cuboid', name: 'Cube 1', params: { size: [20, 20, 20], center: [-15, 0, 10] } }, { origin: 'local' })
      doc.append({ id: 'sphere-1', op: 'primitive.sphere', name: 'Sphere 1', params: { diameter: 20, center: [15, 0, 10] } }, { origin: 'local' })
      doc.setDescription('Fan duct for a **120 mm** fan to a 40 mm hose.\n\n- Print the three parts upright\n- The elbow needs *supports*', { origin: 'local' })
      const url = await encodeShareLink(parseNdjson(serializeProject(doc)).records, { name: 'Fan duct' })
      return url.slice(url.indexOf('#'))
    })

    const viewer = await page.context().newPage()
    await viewer.goto(`/${hash}`)
    await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await expect(viewer.getByTestId('shared-about')).toBeVisible()
    const viewport = viewer.getByTestId('viewport')
    await expect(viewport).toHaveAttribute('data-webgl', 'ready')
    await expect.poll(async () => Number(await viewport.getAttribute('data-frames-rendered'))).toBeGreaterThan(1)
    await settle(viewer)
    await shot(viewer, 'shared-about-popup.png')
  })

  test('shared-gist-header.png: a gist link’s header, with About and View on GitHub', async ({ page }) => {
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
    const fake = fakeGitHub()
    const id = 'c0ffee00c0ffee00c0ffee00c0ffee00'
    fake.gists.set(id, {
      id,
      public: false,
      description: 'Fan duct',
      owner: 'janecoder',
      files: { 'fan-duct.warpcad': text },
      revisions: ['a'.repeat(40)],
      updatedAt: '2026-10-28T14:05:00Z',
    })

    const viewer = await page.context().newPage()
    await routeFakeGitHub(viewer, fake)
    await viewer.goto(`/#/gist/${id}`)
    await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'ready')
    await viewer.getByTestId('shared-about-close').click()
    await expect(viewer.getByTestId('shared-about')).toHaveCount(0)
    // The dismissed popup hands focus back to About; the picture is of the header at rest.
    await expect(viewer.getByTestId('shared-about-open')).toBeFocused()
    await viewer.getByTestId('shared-about-open').blur()
    await expect(viewer.getByTestId('shared-gist-link')).toBeVisible()
    await shot(viewer, 'shared-gist-header.png', { locator: viewer.locator('.shared__head') })
  })

  test('shared-opening.png: a heavy link while it opens, with Cancel (TODO/FIND-core-123)', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('app-root')).toBeVisible()
    // Sixty spheres, each unioned into the last: a link of about 2 kB and several seconds of building.
    const hash = await page.evaluate(async () => {
      const { encodeShareLink } = await window.__e2eImport('/src/core/shareLink.js')
      const records = [{ id: 's0', op: 'primitive.sphere', name: 'Sphere 0', params: { diameter: 20, center: [0, 0, 10] } }]
      let previous = 's0'
      for (let index = 1; index <= 60; index += 1) {
        records.push({ id: `s${index}`, op: 'primitive.sphere', name: `Sphere ${index}`, params: { diameter: 20, center: [index * 7, (index % 3) * 5, 10] } })
        records.push({ id: `u${index}`, op: 'boolean.union', name: `Union ${index}`, target: previous, operands: [`s${index}`], consumes: [previous, `s${index}`] })
        previous = `u${index}`
      }
      const url = await encodeShareLink(records, { name: 'Chain of spheres' })
      return url.slice(url.indexOf('#'))
    })

    const viewer = await page.context().newPage()
    // A still spinner, so the picture does not depend on which frame of the turn it caught.
    await viewer.emulateMedia({ reducedMotion: 'reduce' })
    await viewer.goto(`/${hash}`)
    await expect(viewer.getByTestId('shared-view')).toHaveAttribute('data-state', 'opening')
    await expect(viewer.getByTestId('shared-cancel')).toBeVisible()
    await settle(viewer)
    await shot(viewer, 'shared-opening.png')
    // Leave the build unfinished: closing the page ends its worker.
    await viewer.close()
  })
})
