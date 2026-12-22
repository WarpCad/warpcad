// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'

/**
 * The Operations toolbar and `NavigationChrome` never intersect at phone width
 * (`TODO/ui-043`), for every combination of selection count and phone-width bottom
 * sheet the two controls have to coexist with.
 *
 * ## The measured baseline this spec guards against regressing
 *
 * At **390x844 WebKit**, with **exactly one body selected and the Inspector's bottom
 * sheet open** (which auto-opens on any selection — `ui-011`), the toolbar measured
 * `top 61, bottom 228` and the chrome `top 207, bottom 407` — a **21px overlap**,
 * reproducing `TODO/ui-043`'s own recorded numbers exactly. Investigating further
 * (this task's own Step 3, not assumed from the TODO file) found a **second,
 * previously unmeasured overlap**: at **two** selected with the Inspector still open
 * (`ui-041`/`ui-042`'s own drives only ever measured two-selected with the *Objects*
 * sheet open, never with the Inspector's own full sheet), the toolbar measured
 * `bottom 213` against the same chrome `top 207` — a further **6px overlap**. Both are
 * asserted against here, not just the one the file named.
 *
 * The fix (`OperationsToolbar.vue`) shortens the disabled-state legend at phone width
 * so it stops wrapping to a second line, and trims the toolbar's own internal
 * spacing (container gap/padding, the gap between wrapped button rows) within the
 * same `@media (max-width: 640px)` block that already governs this toolbar's other
 * phone-only compaction — never `--layout-inspector-sheet-height`/`--layout-bottom-panel-height`
 * (CLAUDE.md's explicit "do not shrink a bottom sheet's height" rule) and never
 * `--tap-compact` (the shared 38px touch-target token `NavigationChrome.vue` and
 * `SketchToolbar.vue` also read).
 *
 * ## Engines and viewports
 *
 * All three reference viewports (this file's whole point is a phone-width layout
 * bug, but `CLAUDE.md` asks any layout/overlay spec to run at all three and guard
 * against a laptop/tablet regression too — at >=641px neither sheet pushes the
 * chrome at all, so the overlap assertions are expected to hold trivially there,
 * which is itself the regression guard). Chromium and WebKit (Firefox fails at
 * browser launch in this sandbox — `TROUBLESHOOTING.md` — and is not claimed).
 */

/** @param {import('@playwright/test').Page} page */
function storeApi(page) {
  return {
    /** @param {(api: any, arg: any) => any} fn @param {any} [arg] */
    run: (fn, arg) =>
      page
        .evaluateHandle(async () => {
          const documentModule = await window.__e2eImport('/src/stores/document.js')
          const selectionModule = await window.__e2eImport('/src/stores/selection.js')
          const api = {
            documentStore: documentModule.useDocumentStore(),
            selection: selectionModule.useSelectionStore(),
          }
          return api
        })
        .then(async (handle) => {
          try {
            return await handle.evaluate(fn, arg)
          } finally {
            await handle.dispose()
          }
        }),
  }
}

/**
 * A cube and a translated-away hardware bolt (a composite with named parts, so the
 * object list's disclosure chevron has something to expand — `TODO/ui-042`).
 * Neither overlaps the other; nothing here runs a boolean, so overlap is irrelevant.
 *
 * The translate record deliberately carries `consumes`, not `supersedes` — the same
 * shortcut `inspector-object-list.e2e.js`'s own `seedEnclosed` uses — so this fixture never
 * assumes which id (the created record's or the translate's) ends up naming the
 * lineage; {@link bodyIdByName} below reads it back rather than hardcoding it,
 * exactly as that file's own `bodyNamed` does.
 *
 * @param {import('@playwright/test').Page} page
 */
async function seedScene(page) {
  await storeApi(page).run((api) => {
    api.documentStore.append({
      id: 'cubeA',
      op: 'primitive.cuboid',
      name: 'Cube 1',
      params: { size: [40, 40, 40], center: [0, 0, 20] },
    })
    api.documentStore.append({
      id: 'boltA',
      op: 'hardware.bolt',
      name: 'Bolt 1',
      params: { spec: 'm10 hex', length: 30 },
    })
    api.documentStore.append({
      id: 'boltAt',
      op: 'transform.translate',
      name: 'Bolt 1',
      target: 'boltA',
      consumes: ['boltA'],
      params: { vector: [120, 0, 0] },
    })
  })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
}

/**
 * The scene list's own reported id for a body named `name` — never assumed from the
 * id an `append` call happened to use, since `consumes` mints a fresh lineage rooted
 * at its own record id (see {@link seedScene}'s own note).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
async function bodyIdByName(page, name) {
  const id = await page.evaluate((name) => {
    const li = Array.from(document.querySelectorAll('[data-testid="scene-bodies"] li')).find(
      (node) => node.getAttribute('data-body-name') === name,
    )
    return li?.getAttribute('data-body-id') ?? null
  }, name)
  if (!id) throw new Error(`no body named ${name} in the scene list`)
  return id
}

/**
 * Select exactly `count` bodies (0, 1 or 2) through the selection store directly —
 * this spec's whole claim is about layout, not about how a selection is reached, so
 * seeding it this way (the same technique `inspector-object-list.e2e.js`/`ui-041` uses) keeps
 * every state cheap and exact rather than depending on click geometry.
 *
 * @param {import('@playwright/test').Page} page
 * @param {0 | 1 | 2} count
 * @param {[string, string]} ids The two real body ids, in selection order.
 */
async function selectCount(page, count, ids) {
  await storeApi(page).run(
    (api, { count, ids }) => {
      api.selection.clear()
      for (let index = 0; index < count; index += 1) api.selection.toggle(ids[index])
    },
    { count, ids },
  )
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', String(count))
}

/**
 * Bounding rectangle of a test id, or `null` when it is not rendered (a sheet that
 * is closed, a toolbar hidden while the sketch editor is open — neither happens in this spec, but the
 * null case is checked explicitly rather than assumed away).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 */
function rectOf(page, testId) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`)
    if (!el) return null
    const box = el.getBoundingClientRect()
    if (box.width === 0 && box.height === 0) return null
    return { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
  }, testId)
}

/** @param {{ left: number, top: number, right: number, bottom: number }} a @param {typeof a} b */
function rectsOverlap(a, b) {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
}

/** Trial-click: does the topmost element at the target's own centre belong to it? */
async function trialClickable(page, testId) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`)
    if (!el) return { found: false, topmostIsItem: false }
    const box = el.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const top = document.elementFromPoint(x, y)
    return {
      found: true,
      topmostIsItem: top !== null && (el === top || el.contains(top) || top.contains(el)),
    }
  }, testId)
}

/** The flat row, where the toolbar shows it (the labelled tier, at laptop width). */
const FLAT_TOOLBAR_BUTTONS = [
  'operation-union',
  'operation-subtract',
  'operation-intersect',
  'operation-group',
  'operation-align', // one button since TODO/ui-060 (Snap folded into it)
  'operation-fillet',
  'operation-chamfer',
  'operation-enlarge',
  'operation-fit',
  'operation-bisect',
]

/** What the groups tier keeps on the row itself (`TODO/ui-204`): the launchers and To library. */
const GROUP_TOOLBAR_BUTTONS = ['ops-group-combine', 'ops-group-arrange', 'ops-group-shape', 'op-library-save']

const CHROME_BUTTONS = ['nav-mode-orbit', 'nav-mode-pan', 'nav-mode-select']

/**
 * Put the object list on screen. Since `TODO/ui-049` it lives in the Inspector, so
 * "the Objects sheet" is the Inspector's own sheet showing the list: tap the tab if the
 * sheet is down (it reads `Objects (n)` with nothing selected — the new state this task
 * adds, and so the one most worth measuring), then the section header if it is folded.
 *
 * @param {import('@playwright/test').Page} page
 */
async function openObjects(page) {
  const list = page.getByTestId('object-list')
  if (await list.isVisible()) return
  const inspector = page.getByTestId('inspector')
  if ((await inspector.getAttribute('data-open')) !== 'true' && (await page.getByTestId('inspector-tab').isVisible())) {
    await page.getByTestId('inspector-tab').click()
  }
  if (!(await list.isVisible())) await page.getByTestId('inspector-objects-header').click()
  await expect(list).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
async function openHistory(page) {
  const panel = page.getByTestId('timeline-panel')
  if (await panel.isVisible()) return
  await page.getByTestId('timeline-toggle').click()
  await expect(panel).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
async function closeSheets(page) {
  // With nothing selected an open Inspector sheet is the list the user opened from its
  // tab: tap the tab to put it down again. With a selection the sheet is the Inspector's
  // own auto-open, which is the `inspector-auto` state this spec measures on purpose.
  const inspector = page.getByTestId('inspector')
  if (
    (await inspector.getAttribute('data-state')) === 'empty' &&
    (await inspector.getAttribute('data-open')) === 'true' &&
    (await page.getByTestId('inspector-tab').isVisible())
  ) {
    await page.getByTestId('inspector-tab').click()
    await expect(inspector).toHaveAttribute('data-open', 'false')
  }
  const history = page.getByTestId('timeline-panel')
  if (await history.isVisible()) {
    await page.getByTestId('timeline-toggle').click()
    await expect(history).toBeHidden()
  }
}

/**
 * Assert the toolbar and the chrome do not intersect right now, and that every
 * toolbar button and every named chrome button passes a trial click — "receives
 * pointer events", not just "exists in the DOM", per `ui-035`'s own precedent
 * (`boolean-operations.e2e.js`) for exactly this class of defect.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} label For the assertion messages.
 */
async function assertNoOverlapAndReachable(page, label) {
  // Since `TODO/ui-202` the cluster is one popup icon below the labelled Library tier. This spec's
  // claim is about what *stays* beside the toolbar: the icon (or the open inline cluster) must never
  // intersect it. The popup is a transient overlay above the icon, opened below to reach the buttons.
  const toolbar = await rectOf(page, 'operations-toolbar')
  const chrome = await rectOf(page, 'navigation-chrome')
  expect(toolbar, `${label}: toolbar must be rendered`).not.toBeNull()
  expect(chrome, `${label}: chrome must be rendered`).not.toBeNull()
  expect(
    rectsOverlap(/** @type {any} */ (toolbar), /** @type {any} */ (chrome)),
    `${label}: toolbar ${JSON.stringify(toolbar)} intersects chrome ${JSON.stringify(chrome)}`,
  ).toBe(false)

  // Since `TODO/ui-204` the phone and the tablet show four launchers, not the flat row.
  const tier = await page.getByTestId('operations-toolbar').getAttribute('data-ops-tier')
  for (const testId of tier === 'groups' ? GROUP_TOOLBAR_BUTTONS : FLAT_TOOLBAR_BUTTONS) {
    const reach = await trialClickable(page, testId)
    expect(reach.found, `${label}: ${testId} must be rendered`).toBe(true)
    expect(reach.topmostIsItem, `${label}: ${testId} trial click lands on it`).toBe(true)
  }
  const expand = page.getByTestId('nav-expand-toggle')
  const collapsed = await expand.isVisible()
  if (collapsed) {
    await expand.click()
    await expect(expand).toHaveAttribute('aria-expanded', 'true')
  }
  for (const testId of CHROME_BUTTONS) {
    const reach = await trialClickable(page, testId)
    expect(reach.found, `${label}: ${testId} must be rendered`).toBe(true)
    expect(reach.topmostIsItem, `${label}: ${testId} trial click lands on it`).toBe(true)
  }
  if (collapsed) {
    await expand.click()
    await expect(expand).toHaveAttribute('aria-expanded', 'false')
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
})

test('Operations toolbar and navigation chrome never intersect, every control stays clickable, across 0/1/2 selected and none/Inspector/Objects/History sheets (TODO/ui-043)', async ({
  page,
}) => {
  await seedScene(page)
  const cubeId = await bodyIdByName(page, 'Cube 1')
  const boltId = await bodyIdByName(page, 'Bolt 1')

  for (const count of /** @type {const} */ ([0, 1, 2])) {
    // --- none: at 0 selected this is really "nothing open"; at 1/2 selected the
    // Inspector auto-opens (`ui-011`) — this is the state the TODO's own 21px number
    // and this task's own newly-found 6px number both come from. ---------------------
    await closeSheets(page)
    await selectCount(page, count, [cubeId, boltId])
    await assertNoOverlapAndReachable(page, `count=${count} sheet=inspector-auto`)

    // --- The object list open in the Inspector (ui-041/ui-042's regression surface,
    // moved by ui-049; at 0 selected this is the sheet opened from its `Objects (n)` tab). -
    await openObjects(page)
    await assertNoOverlapAndReachable(page, `count=${count} sheet=objects`)
    await closeSheets(page)

    // --- History sheet open (ui-032's own regression surface). ------------------------
    await openHistory(page)
    await assertNoOverlapAndReachable(page, `count=${count} sheet=history`)
    await closeSheets(page)
  }
})

test('the phone toolbar is one row of four launchers about 100px tall, with the operand line back under it (TODO/ui-204)', async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.name.endsWith('-phone'), 'the one-row launchers are the phone layout; the other widths are asserted in panel-tiers')
  await seedScene(page)
  const cubeId = await bodyIdByName(page, 'Cube 1')
  const boltId = await bodyIdByName(page, 'Bolt 1')
  await closeSheets(page)
  await selectCount(page, 2, [cubeId, boltId])
  await expect(page.getByTestId('operations-toolbar')).toHaveAttribute('data-ops-tier', 'groups')
  const toolbar = /** @type {NonNullable<Awaited<ReturnType<typeof rectOf>>>} */ (await rectOf(page, 'operations-toolbar'))
  const row = await rectOf(page, 'operations-groups')
  expect(row, 'the launcher row is rendered').not.toBeNull()
  // One row of four buttons: every button shares the row's top and the row is one button tall.
  const tops = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-testid="operations-groups"] .ops__btn')).map((el) => Math.round(el.getBoundingClientRect().top)),
  )
  expect(tops).toHaveLength(4)
  expect(new Set(tops).size, `all four on one row: ${tops}`).toBe(1)
  // About 216 x 100: the old three-row icon block was 216 x 190.
  expect(toolbar.bottom - toolbar.top, 'toolbar height').toBeLessThanOrEqual(110)
  expect(toolbar.right - toolbar.left, 'toolbar width').toBeLessThanOrEqual(216)
  // The operand line is not hidden behind a long-press any more, and sits inside the toolbar.
  const operands = page.getByTestId('operation-operands')
  await expect(operands).toBeVisible()
  const operandBox = /** @type {NonNullable<Awaited<ReturnType<typeof rectOf>>>} */ (await rectOf(page, 'operation-operands'))
  expect(operandBox.top).toBeGreaterThanOrEqual(toolbar.top)
  expect(operandBox.bottom).toBeLessThanOrEqual(toolbar.bottom + 0.5)
  await expect(page.getByTestId('operation-operand-base')).toHaveText('Cube 1')
  await assertNoOverlapAndReachable(page, 'phone launchers, 2 selected')
})

test('a group pop-out opens over the Inspector sheet and every member is reachable (TODO/ui-204)', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.endsWith('-phone'), 'the sheets cover the pop-out only at phone width')
  await seedScene(page)
  const cubeId = await bodyIdByName(page, 'Cube 1')
  const boltId = await bodyIdByName(page, 'Bolt 1')
  await closeSheets(page)
  await selectCount(page, 2, [cubeId, boltId])
  await expect(page.getByTestId('inspector')).toHaveAttribute('data-open', 'true')
  for (const [group, members] of /** @type {const} */ ([
    ['combine', ['operation-union', 'operation-subtract', 'operation-intersect', 'operation-group', 'operation-hinge-between']],
    ['arrange', ['operation-align', 'op-overlap']],
  ])) {
    await page.getByTestId(`ops-group-${group}`).click()
    await expect(page.getByTestId('ops-group-popover')).toBeVisible()
    for (const testId of members) {
      const reach = await trialClickable(page, testId)
      expect(reach.found, `${testId} rendered`).toBe(true)
      expect(reach.topmostIsItem, `${testId} is not under the Inspector sheet`).toBe(true)
    }
    await page.getByTestId(`ops-group-${group}`).click()
    await expect(page.getByTestId('ops-group-popover')).toHaveCount(0)
  }
})

test('Align and Split carry a one-word label under the glyph in the icons tier, and it fits the row (TODO/ui-159 item 4)', async ({
  page,
}) => {
  await seedScene(page)
  const cubeId = await bodyIdByName(page, 'Cube 1')
  const boltId = await bodyIdByName(page, 'Bolt 1')
  await selectCount(page, 1, [cubeId, boltId])
  const tier = await page.getByTestId('operations-toolbar').getAttribute('data-ops-tier')
  test.skip(tier === 'groups', 'the groups tier shows Align and Split as full-width pop-out rows, already named')
  for (const [testId, word] of [
    ['operation-align', 'Align'],
    ['op-split', 'Split'],
  ]) {
    const button = page.getByTestId(testId)
    const label = button.locator('.ops__label')
    await expect(label, `${testId} label visible`).toBeVisible()
    await expect(label).toHaveText(word)
    const buttonBox = await button.boundingBox()
    const labelBox = await label.boundingBox()
    const glyphBox = await button.locator('.ops__glyph').boundingBox()
    expect(buttonBox && labelBox && glyphBox).toBeTruthy()
    // Inside the button, never spilling into a neighbour or the row below.
    expect(labelBox.x, `${testId} label inside left`).toBeGreaterThanOrEqual(buttonBox.x - 0.5)
    expect(labelBox.x + labelBox.width, `${testId} label inside right`).toBeLessThanOrEqual(buttonBox.x + buttonBox.width + 0.5)
    expect(labelBox.y + labelBox.height, `${testId} label inside bottom`).toBeLessThanOrEqual(buttonBox.y + buttonBox.height + 0.5)
    if (tier === 'icons') expect(labelBox.y, `${testId} label under the glyph`).toBeGreaterThanOrEqual(glyphBox.y + glyphBox.height - 2)
  }
  await assertNoOverlapAndReachable(page, 'align/split labelled')
})

test('a taller object list (a composite expanded, TODO/ui-042, in the Inspector since ui-049) does not reintroduce the overlap (TODO/ui-043)', async ({
  page,
}) => {
  await seedScene(page)
  const cubeId = await bodyIdByName(page, 'Cube 1')
  const boltId = await bodyIdByName(page, 'Bolt 1')
  await selectCount(page, 1, [cubeId, boltId])
  await openObjects(page)

  const expandButton = page.getByTestId(`objects-expand-${boltId}`)
  await expect(expandButton).toBeVisible()
  await expandButton.click()
  await expect(page.getByTestId(`objects-parts-${boltId}`)).toBeVisible()

  await assertNoOverlapAndReachable(page, 'count=1 sheet=objects (composite expanded)')

  // Select a second body too — the combination `ui-042`'s own re-check drove but this
  // task's own toolbar-height change had not yet landed for.
  await selectCount(page, 2, [cubeId, boltId])
  await assertNoOverlapAndReachable(page, 'count=2 sheet=objects (composite expanded)')
})
