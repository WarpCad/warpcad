// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { snapViaGizmo } from './support/snapViaGizmo.js'
import { opsMember } from './support/opsMember.js'

/**
 * Split joints that make parts or need parts bought (`TODO/core-075`, stage 1), driven against
 * `/`, the running app: **Split…** → the grouped **Joint** list → **Dowels**, the key rows before
 * Apply, the key parts in the Inspector after it, **Export… → Print pieces** with the key STL
 * and `assembly.txt`, and a hand-placed **Dowel** of bought steel updating **You'll also need**.
 * Stage 4 adds the seam profiles: choosing **Half lap** grows piece A in the pieces list by the
 * lap (the real-bounds fit check), and the other profiles grey out hand placement with the reason.
 *
 * ## Engines and viewports, stated (`CLAUDE.md`, Browser Support / Responsive Layout)
 *
 * All three reference viewports (the sheet is a bottom sheet at phone width, and the grouped
 * list is a native `<select>` there) and all three engines (the kernel worker runs the dowel
 * search, a tap on the cut face over the WebGL canvas places a marker, and a zip download).
 * A snapshot of the pieces list, keys and hardware line included, is taken at each.
 *
 * ## What is seeded and what is clicked
 *
 * The bodies are seeded through the store (a drag cannot place a 300 mm part precisely) and
 * selected through it; Split, the sheet's fields, the face tap, Apply and Export are real
 * clicks. The zip is read by a reader that shares nothing with `src/core/zip.js`.
 */

/**
 * @param {import('@playwright/test').Page} page
 * @param {(api: any, arg: any) => any} fn
 * @param {any} [arg]
 */
function store(page, fn, arg) {
  return page
    .evaluateHandle(async () => {
      const documentModule = await window.__e2eImport('/src/stores/document.js')
      const selectionModule = await window.__e2eImport('/src/stores/selection.js')
      return { documentStore: documentModule.useDocumentStore(), selection: selectionModule.useSelectionStore() }
    })
    .then(async (handle) => {
      try {
        return await handle.evaluate(fn, arg)
      } finally {
        await handle.dispose()
      }
    })
}

/** A 300 × 40 × 12 mm plank, its long side along X, selected. @param {import('@playwright/test').Page} page */
async function seedPlank(page) {
  await store(page, (api) => {
    api.documentStore.append(
      { id: 'plank', op: 'primitive.cuboid', name: 'Plank', params: { size: [300, 40, 12], center: [0, 0, 6] } },
      { origin: 'local' }
    )
    api.selection.select('plank')
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
}

/**
 * A 300 × 120 × 10 mm panel, its long side along X, selected — plate-like across an X cut
 * (10 mm thick, 120 mm of seam), so every seam profile fits it (`TODO/core-075` stage 4).
 *
 * @param {import('@playwright/test').Page} page
 */
async function seedPanel(page) {
  await store(page, (api) => {
    api.documentStore.append(
      { id: 'panel', op: 'primitive.cuboid', name: 'Panel', params: { size: [300, 120, 10], center: [0, 0, 5] } },
      { origin: 'local' }
    )
    api.selection.select('panel')
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
}

/** @param {import('@playwright/test').Page} page */
async function showInspector(page) {
  const sheet = page.getByTestId('inspector-sheet')
  if (await sheet.isVisible()) return
  const tab = page.getByTestId('inspector-tab')
  if (await tab.isVisible()) await tab.click()
  await expect(sheet).toBeVisible()
}

/**
 * A stored-only zip read by hand.
 *
 * @param {Buffer} bytes
 * @returns {{ name: string, bytes: Buffer }[]}
 */
function unzip(bytes) {
  const entries = []
  let at = 0
  while (bytes.readUInt32LE(at) === 0x04034b50) {
    expect(bytes.readUInt16LE(at + 8), 'stored, not deflated').toBe(0)
    const size = bytes.readUInt32LE(at + 18)
    const nameLength = bytes.readUInt16LE(at + 26)
    const extraLength = bytes.readUInt16LE(at + 28)
    const name = bytes.subarray(at + 30, at + 30 + nameLength).toString('utf8')
    const start = at + 30 + nameLength + extraLength
    entries.push({ name, bytes: bytes.subarray(start, start + size) })
    at = start + size
  }
  return entries
}

/** Binary STL → triangle count and lowest Z. @param {Buffer} bytes */
function stlStats(bytes) {
  const count = bytes.readUInt32LE(80)
  expect(bytes.byteLength).toBe(84 + 50 * count)
  let minZ = Infinity
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < 3; c += 1) minZ = Math.min(minZ, bytes.readFloatLE(84 + 50 * i + 12 + 12 * c + 8))
  }
  return { triangles: count, minZ }
}

/** @param {import('@playwright/test').Page} page @param {number} uMm @param {number} vMm */
async function faceToClient(page, uMm, vMm) {
  return page.evaluate(
    ({ uMm, vMm }) => {
      const svg = document.querySelector('[data-testid="cut-plane"]')
      if (!svg) throw new Error('no cut plane')
      const pair = (name) => svg.getAttribute(name).split(',').map(Number)
      const [uX, uY] = pair('data-face-u')
      const [vX, vY] = pair('data-face-v')
      const [cu, cv] = pair('data-face-centre')
      const [hx, hy] = pair('data-handle')
      const box = svg.getBoundingClientRect()
      return { x: box.left + hx + (uMm - cu) * uX + (vMm - cv) * vX, y: box.top + hy + (uMm - cu) * uY + (vMm - cv) * vY }
    },
    { uMm, vMm }
  )
}

/** Wait for the cut plane's projection to hold still. @param {import('@playwright/test').Page} page */
async function waitForStablePlane(page) {
  await page.waitForFunction(
    () =>
      new Promise((resolve) => {
        const read = () => {
          const el = document.querySelector('[data-testid="cut-plane"]')
          return el ? `${el.getAttribute('data-handle')}|${el.getAttribute('data-face-u')}|${el.getAttribute('data-face-v')}` : ''
        }
        let last = read()
        let stable = 0
        const tick = () => {
          const now = read()
          stable = now && now === last ? stable + 1 : 0
          last = now
          if (stable >= 5) resolve(true)
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    undefined,
    { timeout: 10000 }
  )
}

/** Wheel-zoom until the 40 mm face is 3.5-5.5 px/mm, as a person would. @param {import('@playwright/test').Page} page */
async function zoomToFace(page) {
  const readScale = () =>
    page.evaluate(() => Number(document.querySelector('[data-testid="cut-plane"]')?.getAttribute('data-face-u')?.split(',')[0]))
  const seen = []
  for (let i = 0; i < 40; i += 1) {
    const scale = await readScale()
    seen.push(Number(scale.toFixed(2)))
    if (scale >= 3.5 && scale <= 5.5) return
    await page.evaluate((deltaY) => {
      const canvas = document.querySelector('[data-testid="viewport"] canvas')
      const box = canvas.getBoundingClientRect()
      canvas.dispatchEvent(
        new WheelEvent('wheel', { deltaY, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, bubbles: true, cancelable: true })
      )
    }, scale < 3.5 ? -60 : 60)
    await page.waitForTimeout(120)
  }
  throw new Error(`could not zoom the cut face to a tappable size: px/mm went ${seen.join(', ')}`)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
})

test('Dowels from the grouped Joint list: key rows before Apply, key parts after, and Print pieces writes the key file and assembly.txt', async ({
  page,
}) => {
  await seedPlank(page)
  await (await opsMember(page, 'op-split')).click()
  const sheet = page.getByTestId('split-sheet')
  await expect(sheet).toBeVisible()
  await page.getByTestId('split-offset').fill('150')

  // The Joint list is grouped, by hand, with the stage-1 entries under their headings.
  const joint = page.getByTestId('split-joint')
  await expect(joint.locator('optgroup')).toHaveCount(3)
  await expect(joint.locator('optgroup[label="Separate keys to print"] option')).toHaveText(['Butterfly keys', 'Dowels', 'Tenons'])
  await expect(joint.locator('optgroup[label="Hardware you buy"] option')).toHaveText(['Magnets', 'Steel or filament dowels'])
  await expect(joint.locator('optgroup[label="Printed into the pieces"] option')).toHaveText([
    'Pins and sockets',
    'Tongue and groove',
    'Sliding dovetail',
    'Puzzle tabs',
    'Half lap',
    'Finger joint',
  ])

  await joint.selectOption('dowel')
  await expect(page.getByTestId('split-joint-use')).toContainText(/printed lying down/)
  await expect(page.getByTestId('split-dowel-size')).toHaveValue('')

  // Before Apply: the pieces, then the dowels the kernel's search would make, with their fit.
  const keyRow = page.getByTestId('split-key-fit')
  await expect(keyRow).toHaveCount(1)
  await expect(keyRow).toContainText(/Dowel × \d/)
  await expect(keyRow).toHaveAttribute('data-fit', 'fits')
  const count = Number(await keyRow.getAttribute('data-count'))
  expect(count).toBeGreaterThanOrEqual(1)
  await expect(page.getByTestId('split-hardware')).toHaveCount(0)
  await expect(page.locator('[data-testid="split-sheet"] ul[aria-label="Pieces"]')).toHaveScreenshot(
    'split-key-rows.png',
    { animations: 'disabled', maxDiffPixelRatio: 0.03 }
  )

  await expect(page.getByTestId('split-apply')).toBeEnabled()
  await page.getByTestId('split-apply').click()
  await expect(sheet).toHaveCount(0)

  // After Apply: Plank A, Plank B and a key part per dowel in the Inspector's parts list.
  await showInspector(page)
  const parts = page.getByTestId('inspector-parts')
  await expect(parts).toContainText('Plank A')
  await expect(parts).toContainText('Plank B')
  for (let n = 1; n <= count; n += 1) await expect(parts).toContainText(`Plank key ${n}`)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params).toMatchObject({ joint: 'dowel', names: ['Plank A', 'Plank B'] })
  expect(record.params.jointOptions).toBeUndefined()

  // Export… → Print pieces: the two pieces, one dowel file with the count, and assembly.txt.
  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await expect(page.getByTestId('export-popover')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-print-pieces').click()])
  expect(download.suggestedFilename()).toBe('plank-print-pieces.zip')
  const entries = unzip(readFileSync(await download.path()))
  expect(entries.map((entry) => entry.name)).toEqual(['plank-a.stl', 'plank-b.stl', `plank-dowel-x${count}.stl`, 'assembly.txt'])
  const dowel = stlStats(entries[2].bytes)
  expect(dowel.triangles).toBeGreaterThan(0)
  expect(dowel.minZ, 'the dowel lies on the bed').toBeCloseTo(0, 2)
  const text = entries[3].bytes.toString('utf8')
  expect(text).toContain(`plank-dowel-x${count}.stl: print ${count} ×`)
  expect(text).toMatch(/Plank A and Plank B, along X/)
  const listed = page.getByTestId('export-print-piece')
  await expect(listed).toHaveCount(4)
  await expect(listed.nth(2)).toHaveAttribute('data-filename', `plank-dowel-x${count}.stl`)
  await expect(listed.nth(3)).toHaveAttribute('data-filename', 'assembly.txt')
})

test('a hand-placed Dowel of bought steel shows under You’ll also need, and lands in the Bill of materials', async ({ page }) => {
  await seedPlank(page)
  await snapViaGizmo(page, 'right')
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  await page.getByTestId('split-manual-joints').check()
  await expect(page.getByTestId('split-connector-kind')).toBeVisible()
  await expect(page.getByTestId('connector-marker').first()).toBeVisible()
  await expect(page.getByTestId('split-manual-hint')).toHaveAttribute('data-face-view', 'usable')
  await zoomToFace(page)
  await waitForStablePlane(page)

  // Clear the search's seeded posts (select, ×).
  const markers = page.getByTestId('connector-marker')
  while ((await markers.count()) > 0) {
    const box = await markers.first().locator('.marker__hit').boundingBox()
    if (!box) throw new Error('marker has no box')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(markers.first()).toHaveAttribute('data-selected', 'true')
    await page.getByTestId('connector-marker-remove').first().dispatchEvent('pointerdown', { button: 0 })
  }
  await expect(page.getByTestId('split-hardware')).toHaveCount(0)

  // The kind row has Dowel; picking it shows what the dowels are made of.
  await page.getByTestId('split-connector-kind-dowel').click()
  await expect(page.getByTestId('split-connector-kind-dowel')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('split-dowel-stock').selectOption('steel')

  const tap = await faceToClient(page, -8, 6)
  await page.mouse.click(tap.x, tap.y)
  await expect(markers).toHaveCount(1)
  await expect(markers.first()).toHaveAttribute('data-kind', 'dowel')
  await expect(markers.first()).toHaveAttribute('data-state', 'ok')
  await expect(page.getByTestId('split-hardware')).toHaveText(/You'll also need: 1 × steel dowel pin Ø\d+ × \d+ mm/)
  await expect(page.getByTestId('split-key-fit')).toHaveCount(0)

  await expect(page.getByTestId('split-apply')).toBeEnabled()
  await page.getByTestId('split-apply').click()
  await expect(page.getByTestId('split-sheet')).toHaveCount(0)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params.placements).toEqual([expect.objectContaining({ kind: 'dowel', stock: 'steel' })])

  // The bought pin is on the shopping list.
  await showInspector(page)
  const row = page.getByTestId('bom-row').filter({ hasText: 'Steel dowel pin' })
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId('bom-count')).toHaveText('qty 1')
})

test('Butterfly keys (stage 2): key rows before Apply, key parts after, and Print pieces writes one key file and assembly.txt', async ({
  page,
}) => {
  await seedPlank(page)
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')

  const joint = page.getByTestId('split-joint')
  await expect(joint.locator('optgroup[label="Separate keys to print"] option')).toHaveText(['Butterfly keys', 'Dowels', 'Tenons'])
  await joint.selectOption('butterfly')
  await expect(page.getByTestId('split-joint-use')).toContainText(/from outside/)

  const keyRow = page.getByTestId('split-key-fit')
  await expect(keyRow).toHaveCount(1)
  await expect(keyRow).toContainText(/Butterfly key × \d/)
  await expect(keyRow).toHaveAttribute('data-fit', 'fits')
  const count = Number(await keyRow.getAttribute('data-count'))
  expect(count).toBeGreaterThanOrEqual(1)

  await page.getByTestId('split-apply').click()
  await expect(page.getByTestId('split-sheet')).toHaveCount(0)

  await showInspector(page)
  const parts = page.getByTestId('inspector-parts')
  await expect(parts).toContainText('Plank A')
  await expect(parts).toContainText('Plank B')
  for (let n = 1; n <= count; n += 1) await expect(parts).toContainText(`Plank key ${n}`)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params).toMatchObject({ joint: 'butterfly', names: ['Plank A', 'Plank B'] })

  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await expect(page.getByTestId('export-popover')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-print-pieces').click()])
  const entries = unzip(readFileSync(await download.path()))
  expect(entries.map((entry) => entry.name)).toEqual(['plank-a.stl', 'plank-b.stl', `plank-butterfly-key-x${count}.stl`, 'assembly.txt'])
  const key = stlStats(entries[2].bytes)
  expect(key.triangles).toBeGreaterThan(0)
  expect(key.minZ, 'the key lies on the bed').toBeCloseTo(0, 2)
  const text = entries[3].bytes.toString('utf8')
  expect(text).toContain(`plank-butterfly-key-x${count}.stl: print ${count} ×`)
  expect(text).toMatch(/press Plank key 1/)
})

test('a hand-placed Butterfly snaps to the cut-face outline and lands as a key part', async ({ page }) => {
  await seedPlank(page)
  await snapViaGizmo(page, 'right')
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  await page.getByTestId('split-manual-joints').check()
  await expect(page.getByTestId('split-manual-hint')).toHaveAttribute('data-face-view', 'usable')
  await zoomToFace(page)
  await waitForStablePlane(page)

  const markers = page.getByTestId('connector-marker')
  while ((await markers.count()) > 0) {
    const box = await markers.first().locator('.marker__hit').boundingBox()
    if (!box) throw new Error('marker has no box')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(markers.first()).toHaveAttribute('data-selected', 'true')
    await page.getByTestId('connector-marker-remove').first().dispatchEvent('pointerdown', { button: 0 })
  }

  await page.getByTestId('split-connector-kind-butterfly').click()
  await expect(page.getByTestId('split-connector-kind-butterfly')).toHaveAttribute('aria-checked', 'true')
  // Near the top edge, a little off centre: the middle of the face is the plane's drag handle,
  // and the key (24 mm across its ends) must keep clear of the plank's sides.
  const tap = await faceToClient(page, -6, 9)
  await page.mouse.click(tap.x, tap.y)
  await expect(markers).toHaveCount(1)
  await expect(markers.first()).toHaveAttribute('data-kind', 'butterfly')
  await expect(page.getByTestId('split-key-fit')).toContainText(/Butterfly key × 1/)

  await page.getByTestId('split-apply').click()
  await expect(page.getByTestId('split-sheet')).toHaveCount(0)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params.placements).toEqual([expect.objectContaining({ kind: 'butterfly', side: expect.stringMatching(/^[uv][+-]$/) })])
  await showInspector(page)
  await expect(page.getByTestId('inspector-parts')).toContainText('Plank key 1')
})

test('a Butterfly tapped near the top edge at the default framing, with no zoom, places a marker (TODO/ui-143)', async ({ page }) => {
  await seedPlank(page)
  await snapViaGizmo(page, 'right')
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  await page.getByTestId('split-manual-joints').check()
  await expect(page.getByTestId('split-manual-hint')).toHaveAttribute('data-face-view', 'usable')
  await waitForStablePlane(page)
  // No wheel zoom, no pinch: the framing the person gets. The cut face is small here.
  const scale = await page.evaluate(() =>
    Number(document.querySelector('[data-testid="cut-plane"]')?.getAttribute('data-face-u')?.split(',')[0])
  )
  expect(scale, 'the default framing, not a zoomed one').toBeLessThan(3.5)

  // The automatic search seeds markers after the box is ticked (the zoom loop in the sibling spec
  // gives it time); wait for the count to hold still before clearing them, or one lands late.
  let last = -1
  let held = 0
  await expect
    .poll(async () => {
      const now = await page.getByTestId('connector-marker').count()
      held = now === last ? held + 1 : 0
      last = now
      return held
    }, { intervals: [200], timeout: 15000 })
    .toBeGreaterThanOrEqual(8)

  const markers = page.getByTestId('connector-marker')
  while ((await markers.count()) > 0) {
    const box = await markers.first().locator('.marker__hit').boundingBox()
    if (!box) throw new Error('marker has no box')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(markers.first()).toHaveAttribute('data-selected', 'true')
    await page.getByTestId('connector-marker-remove').first().dispatchEvent('pointerdown', { button: 0 })
  }

  await page.getByTestId('split-connector-kind-butterfly').click()
  await expect(page.getByTestId('split-connector-kind-butterfly')).toHaveAttribute('aria-checked', 'true')
  const tap = await faceToClient(page, -6, 9)
  await page.mouse.click(tap.x, tap.y)
  await expect(markers).toHaveCount(1)
  await expect(markers.first()).toHaveAttribute('data-kind', 'butterfly')
  await expect(markers.first()).toHaveAttribute('data-v-mm', '12.00')
  await expect(page.getByTestId('split-key-fit')).toContainText(/Butterfly key × 1/)
})

test('Tenons (stage 3): key rows before Apply, key parts after, and Print pieces writes one tenon file', async ({ page }) => {
  await seedPlank(page)
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  await page.getByTestId('split-joint').selectOption('tenon')

  const keyRow = page.getByTestId('split-key-fit')
  await expect(keyRow).toHaveCount(1)
  await expect(keyRow).toContainText(/Tenon × \d/)
  await expect(keyRow).toHaveAttribute('data-fit', 'fits')
  const count = Number(await keyRow.getAttribute('data-count'))
  expect(count).toBeGreaterThanOrEqual(1)

  await page.getByTestId('split-apply').click()
  await expect(page.getByTestId('split-sheet')).toHaveCount(0)
  await showInspector(page)
  const parts = page.getByTestId('inspector-parts')
  for (let n = 1; n <= count; n += 1) await expect(parts).toContainText(`Plank key ${n}`)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params).toMatchObject({ joint: 'tenon', names: ['Plank A', 'Plank B'] })

  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-print-pieces').click()])
  const entries = unzip(readFileSync(await download.path()))
  expect(entries.map((entry) => entry.name)).toEqual(['plank-a.stl', 'plank-b.stl', `plank-tenon-x${count}.stl`, 'assembly.txt'])
  expect(stlStats(entries[2].bytes).minZ, 'the tenon lies on the bed').toBeCloseTo(0, 2)
  expect(entries[3].bytes.toString('utf8')).toContain(`plank-tenon-x${count}.stl: print ${count} ×`)
})

test('a hand-placed Magnet shows under You’ll also need and lands in the Bill of materials', async ({ page }) => {
  await seedPlank(page)
  await snapViaGizmo(page, 'right')
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  await page.getByTestId('split-manual-joints').check()
  await expect(page.getByTestId('split-connector-kind')).toBeVisible()
  await expect(page.getByTestId('connector-marker').first()).toBeVisible()
  await expect(page.getByTestId('split-manual-hint')).toHaveAttribute('data-face-view', 'usable')
  await zoomToFace(page)
  await waitForStablePlane(page)

  const markers = page.getByTestId('connector-marker')
  while ((await markers.count()) > 0) {
    const box = await markers.first().locator('.marker__hit').boundingBox()
    if (!box) throw new Error('marker has no box')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(markers.first()).toHaveAttribute('data-selected', 'true')
    await page.getByTestId('connector-marker-remove').first().dispatchEvent('pointerdown', { button: 0 })
  }
  await expect(page.getByTestId('split-hardware')).toHaveCount(0)

  await page.getByTestId('split-connector-kind-magnet').click()
  await expect(page.getByTestId('split-connector-kind-magnet')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('split-magnet-size').selectOption({ index: 1 })

  const tap = await faceToClient(page, -8, 6)
  await page.mouse.click(tap.x, tap.y)
  await expect(markers).toHaveCount(1)
  await expect(markers.first()).toHaveAttribute('data-kind', 'magnet')
  await expect(markers.first()).toHaveAttribute('data-state', 'ok')
  await expect(page.getByTestId('split-hardware')).toHaveText(/You'll also need: 2 × magnets \d+ × \d+ mm/)
  await expect(page.getByTestId('split-key-fit')).toHaveCount(0)

  await page.getByTestId('split-apply').click()
  await expect(page.getByTestId('split-sheet')).toHaveCount(0)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params.placements).toEqual([expect.objectContaining({ kind: 'magnet' })])

  await showInspector(page)
  const row = page.getByTestId('bom-row').filter({ hasText: 'Magnets' })
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId('bom-count')).toHaveText('qty 2')
})

test('Half lap (stage 4): the pieces list grows piece A by the lap, and Print pieces writes assembly.txt saying how it goes together', async ({
  page,
}) => {
  await seedPanel(page)
  await (await opsMember(page, 'op-split')).click()
  const sheet = page.getByTestId('split-sheet')
  await expect(sheet).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  const pieceA = page.getByTestId('split-piece-fit').first()
  await expect(pieceA).toContainText('150 × 120 × 10 mm')

  await page.getByTestId('split-joint').selectOption('lap')
  await expect(page.getByTestId('split-joint-use')).toContainText(/half the thickness/)
  await expect(page.getByTestId('split-lap-length')).toHaveValue('')
  // The kernel plans the lap: piece A is 20 mm longer than the offset, and its fit is judged on that.
  await expect(pieceA).toContainText('170 × 120 × 10 mm')
  await expect(page.getByTestId('split-piece-fit').nth(1)).toContainText('150 × 120 × 10 mm')
  await page.getByTestId('split-lap-length').fill('30')
  await page.getByTestId('split-lap-length').blur()
  await expect(pieceA).toContainText('180 × 120 × 10 mm')
  await expect(pieceA).toHaveAttribute('data-fit', 'fits')
  // A half lap keeps hand placement (magnets and dowels only).
  await expect(page.getByTestId('split-manual-joints')).toBeEnabled()
  await expect(page.locator('[data-testid="split-sheet"] ul[aria-label="Pieces"]')).toHaveScreenshot('split-half-lap-rows.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.03,
  })

  await page.getByTestId('split-apply').click()
  await expect(sheet).toHaveCount(0)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params).toMatchObject({ joint: 'lap', jointOptions: { lapMm: 30 }, names: ['Panel A', 'Panel B'] })

  await page.getByTestId('file-menu-button').click()
  await page.getByTestId('file-export').click()
  await expect(page.getByTestId('export-popover')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-print-pieces').click()])
  const entries = unzip(readFileSync(await download.path()))
  expect(entries.map((entry) => entry.name)).toEqual(['panel-a.stl', 'panel-b.stl', 'assembly.txt'])
  const text = entries[2].bytes.toString('utf8')
  expect(text).toMatch(/Panel A and Panel B: a half lap\. Lay Panel B's step over Panel A's along Z/)
  expect(text).toMatch(/Nothing to buy/)
})

test('the other seam profiles (stage 4): each grows piece A, greys out hand placement with the reason, and puzzle tabs refuse a bar by name', async ({
  page,
}) => {
  await seedPanel(page)
  await (await opsMember(page, 'op-split')).click()
  await expect(page.getByTestId('split-sheet')).toBeVisible()
  await page.getByTestId('split-offset').fill('150')
  const joint = page.getByTestId('split-joint')
  const pieceA = page.getByTestId('split-piece-fit').first()
  const manual = page.getByTestId('split-manual-joints')

  // Sliding dovetail: a 5 mm rail on a 10 mm panel; B slides on from one end.
  await joint.selectOption('dovetail')
  await expect(page.getByTestId('split-joint-use')).toContainText(/slides into a channel/)
  await expect(pieceA).toContainText('155 × 120 × 10 mm')
  await expect(manual).toBeDisabled()
  await expect(page.getByTestId('split-manual-blocked')).toContainText(/Sliding dovetail shapes the whole seam/)
  await page.getByTestId('split-dovetail-height').fill('4')
  await page.getByTestId('split-dovetail-height').blur()
  await expect(pieceA).toContainText('154 × 120 × 10 mm')

  // Puzzle tabs: three 8 mm necks with 16 mm heads, 18 mm past the cut.
  await joint.selectOption('puzzle')
  await expect(pieceA).toContainText('168 × 120 × 10 mm')
  await expect(page.getByTestId('split-manual-blocked')).toContainText(/Puzzle tabs shapes the whole seam/)

  // Finger joint: 20 mm deep by default, then three fingers 12 mm deep.
  await joint.selectOption('finger')
  await expect(pieceA).toContainText('170 × 120 × 10 mm')
  await page.getByTestId('split-finger-depth').fill('12')
  await page.getByTestId('split-finger-depth').blur()
  await expect(pieceA).toContainText('162 × 120 × 10 mm')
  await expect(page.getByTestId('split-apply')).toBeEnabled()
  await page.getByTestId('split-apply').click()
  await expect(page.getByTestId('split-sheet')).toHaveCount(0)
  const record = await store(page, (api) => api.documentStore.raw.records.at(-1))
  expect(record.params).toMatchObject({ joint: 'finger', jointOptions: { depthMm: 12 } })

  // A 40 × 12 mm section is not plate-like: puzzle tabs are refused before Apply, by name.
  await store(page, (api) => {
    api.documentStore.append(
      { id: 'bar', op: 'primitive.cuboid', name: 'Bar', params: { size: [300, 40, 12], center: [0, 200, 6] } },
      { origin: 'local' }
    )
    api.selection.select('bar')
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await (await opsMember(page, 'op-split')).click()
  await page.getByTestId('split-offset').fill('150')
  await page.getByTestId('split-joint').selectOption('puzzle')
  await expect(page.getByTestId('split-problem')).toContainText(/puzzle tabs need a plate-like section/)
  await expect(page.getByTestId('split-apply')).toBeDisabled()
})
