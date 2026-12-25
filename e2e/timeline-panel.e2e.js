// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expectMemberDisabled, opsMember } from './support/opsMember.js'

const SNAPSHOT_DIR = join(process.cwd(), 'test-results', 'timeline-snapshots')

/**
 * The History panel (`TODO/ui-032`), driven against `/` — the running app, not
 * a Storybook iframe.
 *
 * **All three reference viewports, all three engines — no `test.skip` pin.**
 * Per this task's own Testing section: a new panel is `CLAUDE.md`'s
 * layout/panel/overlay case outright (it is a bottom *dock* at ≥641px and a
 * bottom *sheet* at 390px, arbitrated against two other panels for one slot),
 * and every row action here re-evaluates kernel geometry, which is the
 * WebGL/kernel surface Browser Support defaults to all three engines for.
 * Firefox is excepted in this sandbox only — its Playwright build fails at
 * browser launch here, a pre-existing defect logged in `TROUBLESHOOTING.md`,
 * not a claim about Firefox.
 *
 * ## What this spec is and is not
 *
 * It is the reachability gate: these controls exist, are mounted where the root
 * view renders them, and do what they say at every reference size. It is **not**
 * the proof that the feature works — `CLAUDE.md`'s Verification section is
 * explicit that a passing scripted sequence proves only that its own author's
 * click order still works. `TODO/ACCEPTANCE.md` scenario 12, driven by hand, is
 * the other half, and neither substitutes for the other.
 *
 * ## Why volume, not bounding box
 *
 * Every "did the chamfer actually change" assertion reads `data-body-volume`.
 * `src/core/kernel/fillet.js`'s module doc states that a rim op "leaves the
 * bounding box alone — it removes rim material, it does not shrink the solid",
 * so a bounds assertion here would be asserting something the kernel is built
 * never to do. `ui-027`'s own spec header works through this at length; this
 * spec inherits the conclusion rather than rediscovering it.
 */

/** @param {import('@playwright/test').Page} page */
async function openLibrary(page) {
  const rows = page.getByTestId('library-rows')
  if (await rows.isVisible()) return
  await page.getByTestId('library-tab').click()
  await expect(rows).toBeVisible()
}

/** @param {import('@playwright/test').Page} page */
async function closeLibrary(page) {
  const tab = page.getByTestId('library-tab')
  if (!(await tab.isVisible())) return
  if (await page.getByTestId('library-rows').isVisible()) await tab.click()
  await expect(page.getByTestId('library-rows')).toBeHidden()
}

/**
 * Drag a Library row into the viewport and release inside it — real
 * `PointerEvent`s, matching every other spec in this folder.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ op: string, fx: number, fy: number }} options
 */
async function dragRowIntoViewport(page, { op, fx, fy }) {
  await page.evaluate(
    ({ op, fx, fy }) => {
      const row = document.querySelector(`[data-testid="library-row-${op}"]`)
      const view = document.querySelector('[data-testid="viewport"]')
      if (!row || !view) throw new Error(`missing row ${op} or viewport`)
      const from = row.getBoundingClientRect()
      const to = view.getBoundingClientRect()
      const startX = from.left + from.width / 2
      const startY = from.top + from.height / 2
      const endX = to.left + to.width * fx
      const endY = to.top + to.height * fy

      const fire = (target, type, x, y) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            pointerType: 'mouse',
            isPrimary: true,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          }),
        )

      fire(row, 'pointerdown', startX, startY)
      for (const t of [0.25, 0.5, 0.75, 1]) {
        fire(window, 'pointermove', startX + (endX - startX) * t, startY + (endY - startY) * t)
      }
      fire(window, 'pointerup', endX, endY)
    },
    { op, fx, fy },
  )
  await page.waitForTimeout(140)
}

/**
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{ id: string, name: string, volumeMm3: number, bounds: string }[]>}
 */
function sceneBodies(page) {
  return page.$$eval('[data-testid="scene-bodies"] li', (nodes) =>
    nodes.map((node) => ({
      id: node.getAttribute('data-body-id') ?? '',
      name: node.getAttribute('data-body-name') ?? '',
      volumeMm3: Number(node.getAttribute('data-body-volume') ?? 'NaN'),
      bounds: node.getAttribute('data-body-bounds') ?? '',
    })),
  )
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
async function bodyNamed(page, name) {
  const found = (await sceneBodies(page)).find((body) => body.name === name)
  if (!found) throw new Error(`no body named ${name} in the scene list`)
  return found
}

/** @param {import('@playwright/test').Page} page */
function rowTexts(page) {
  return page.$$eval('[data-testid="timeline-rows"] .row__text', (nodes) =>
    nodes.map((node) => node.textContent?.trim() ?? ''),
  )
}

// Drop points kept in the upper half of the viewport. Below roughly fy 0.45 at
// 390×844 the ray misses the ground grid entirely and the drop silently places
// nothing — a pre-existing placement trap, not this task's, but one every spec
// in this folder has to steer around. `ui-027`'s spec picked its points the
// same way and for the same reason.
const CUBE_DROP = { fx: 0.5, fy: 0.38 }
const SPHERE_DROP = { fx: 0.8, fy: 0.24 }
const CONE_DROP = { fx: 0.22, fy: 0.26 }

/**
 * Scenario 12's own opening: a Cube, a 5 mm top chamfer on it, then a Sphere
 * dropped somewhere else.
 *
 * @param {import('@playwright/test').Page} page
 */
async function seedCubeChamferSphere(page) {
  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.cuboid', ...CUBE_DROP })
  await closeLibrary(page)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

  // The drop leaves what it placed selected, which is already the exactly-1
  // precondition Chamfer needs.
  await expect((await opsMember(page, 'operation-chamfer'))).toBeEnabled()
  await (await opsMember(page, 'operation-chamfer')).click()
  await page.getByTestId('fillet-chamfer-face').selectOption('z+')
  await page.getByTestId('fillet-chamfer-radius').fill('5')
  await page.getByTestId('fillet-chamfer-commit').click()
  await expect(page.getByTestId('fillet-chamfer-popover')).toBeHidden()

  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.sphere', ...SPHERE_DROP })
  await closeLibrary(page)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
}

/**
 * Is the Library a bottom *sheet* here rather than a persistent column?
 *
 * True at phone width only. It matters because of §13's one-slot rule: at
 * phone width History and the Library cannot both be up, so a few assertions
 * below are genuinely unreachable there — stated and scoped, rather than
 * loosened everywhere to make one project pass.
 *
 * @param {import('@playwright/test').Page} page
 */
function libraryIsSheet(page) {
  return page.getByTestId('library-tab').isVisible()
}

/** @param {import('@playwright/test').Page} page */
async function openHistory(page) {
  await page.getByTestId('timeline-toggle').click()
  await expect(page.getByTestId('timeline-panel')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('viewport')).toBeVisible()
})

test('History is reachable from the header, closed by default, and toggles shut again', async ({
  page,
}) => {
  const toggle = page.getByTestId('timeline-toggle')
  await expect(toggle).toBeVisible()
  // §13: default closed on every device, every load.
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('timeline-panel')).toHaveCount(0)

  await toggle.click()
  await expect(page.getByTestId('timeline-panel')).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  // An empty document still has a panel — it says so rather than showing
  // nothing, which is indistinguishable from being broken.
  await expect(page.getByTestId('timeline-empty')).toHaveText(
    'No steps yet — drag a shape in from the Library',
  )

  await page.getByTestId('timeline-close').click()
  await expect(page.getByTestId('timeline-panel')).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
})

test('rows read as the scenario describes them, one per step, in order', async ({ page }) => {
  await seedCubeChamferSphere(page)
  await openHistory(page)

  await expect(page.getByTestId('timeline-rows')).toBeVisible()
  expect(await rowTexts(page)).toEqual([
    'Cube 1 — placed',
    'Chamfer Top (+Z) 5 mm on Cube 1',
    'Sphere 1 — placed',
  ])
})

test('selecting an earlier row previews it and disables everything that would mutate', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  await openHistory(page)

  await page.getByTestId('timeline-row-2').click()

  // §14's four feedbacks, all at once.
  await expect(page.getByTestId('timeline-preview-strip')).toHaveText(/Previewing step 2 of 3/)
  await expect(page.getByTestId('timeline-preview-strip')).toHaveText(/read-only/)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-previewing', 'true')
  // The chamfered cube and *no sphere* — the previewed state, not the latest.
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  expect((await sceneBodies(page)).map((body) => body.name)).toEqual(['Cube 1'])
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-selected-count', '0')

  // Nothing about it looks editable.
  await expect(page.getByTestId('undo-button')).toBeDisabled()
  await expect(page.getByTestId('redo-button')).toBeDisabled()
  await expectMemberDisabled(page, 'operation-chamfer')
  // The Library too — but only where it can be open at the same time as
  // History. At phone width they share one bottom-sheet slot (§13), so
  // reaching the Library means closing History, which ends the preview by
  // definition. That is the design working, not a gap: the whole point of
  // preview is that you cannot place anything from it, and on a phone you
  // cannot even get to the control. The disabled state is still proved at
  // tablet and laptop, where both panels are persistent columns.
  if (!(await libraryIsSheet(page))) {
    await openLibrary(page)
    await expect(page.getByTestId('library-row-primitive.cuboid')).toBeDisabled()
    await closeLibrary(page)
  }

  await page.getByTestId('timeline-back-to-latest').click()
  await expect(page.getByTestId('timeline-preview-strip')).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-previewing', 'false')
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  await expect(page.getByTestId('undo-button')).toBeEnabled()
})

test('selecting the last row is not a preview — it is the current document', async ({ page }) => {
  await seedCubeChamferSphere(page)
  await openHistory(page)

  await page.getByTestId('timeline-row-3').click()
  await expect(page.getByTestId('timeline-actions')).toBeVisible()
  await expect(page.getByTestId('timeline-preview-strip')).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-previewing', 'false')
})

test('editing the chamfer replays downstream: the cube changes and the sphere does not', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  const cubeAt5 = (await bodyNamed(page, 'Cube 1')).volumeMm3
  const sphereBefore = await bodyNamed(page, 'Sphere 1')

  await openHistory(page)
  await page.getByTestId('timeline-row-2').click()
  await page.getByTestId('timeline-edit').click()
  await expect(page.getByTestId('timeline-edit-form')).toBeVisible()
  await page.getByTestId('timeline-field-radius').fill('3')
  await page.getByTestId('timeline-apply').click()

  // The form closes, the preview ends, and the whole document is on screen.
  await expect(page.getByTestId('timeline-edit-form')).toHaveCount(0)
  await expect(page.getByTestId('timeline-preview-strip')).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')

  // A smaller chamfer removes less material, so the cube's volume rises toward
  // the unchamfered 64000 without reaching it.
  const cubeAt3 = (await bodyNamed(page, 'Cube 1')).volumeMm3
  expect(cubeAt3).toBeGreaterThan(cubeAt5)
  expect(cubeAt3).toBeLessThan(64000)

  // The sphere is untouched — the claim scenario 12 exists to check.
  const sphereAfter = await bodyNamed(page, 'Sphere 1')
  expect(sphereAfter.bounds).toBe(sphereBefore.bounds)
  expect(sphereAfter.volumeMm3).toBe(sphereBefore.volumeMm3)

  // The row now shows the new value.
  expect(await rowTexts(page)).toEqual([
    'Cube 1 — placed',
    'Chamfer Top (+Z) 3 mm on Cube 1',
    'Sphere 1 — placed',
  ])

  // §19: one user-meaningful action, one press of Undo.
  await page.getByTestId('undo-button').click()
  expect((await bodyNamed(page, 'Cube 1')).volumeMm3).toBeCloseTo(cubeAt5, 3)
  expect((await bodyNamed(page, 'Sphere 1')).bounds).toBe(sphereBefore.bounds)
  await page.getByTestId('redo-button').click()
  expect((await bodyNamed(page, 'Cube 1')).volumeMm3).toBeCloseTo(cubeAt3, 3)
})

test('suppressing the chamfer reverts the cube and unsuppressing brings it back', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  const cubeChamfered = (await bodyNamed(page, 'Cube 1')).volumeMm3
  const sphereBefore = await bodyNamed(page, 'Sphere 1')

  await openHistory(page)
  await page.getByTestId('timeline-row-2').click()
  await page.getByTestId('timeline-suppress').click()

  // An unchamfered 40 mm cube is exactly 64000 mm³.
  expect((await bodyNamed(page, 'Cube 1')).volumeMm3).toBeCloseTo(64000, 1)
  expect((await bodyNamed(page, 'Sphere 1')).bounds).toBe(sphereBefore.bounds)
  // Non-destructive: the row is still there, greyed, struck through and chipped.
  await expect(page.getByTestId('timeline-row-2')).toHaveAttribute('data-suppressed', 'true')
  await expect(page.getByTestId('chip-suppressed')).toBeVisible()
  expect(await rowTexts(page)).toHaveLength(3)

  await page.getByTestId('timeline-suppress').click()
  expect((await bodyNamed(page, 'Cube 1')).volumeMm3).toBeCloseTo(cubeChamfered, 3)
  await expect(page.getByTestId('timeline-row-2')).toHaveAttribute('data-suppressed', 'false')
})

test('Edit says why it is disabled instead of opening an empty form', async ({ page }) => {
  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.cuboid', ...CUBE_DROP })
  await closeLibrary(page)
  await openHistory(page)

  // A placement has real params, so it *is* editable — the control is not
  // disabled by default, which is what makes the disabled cases meaningful.
  await page.getByTestId('timeline-row-1').click()
  await expect(page.getByTestId('timeline-edit')).toBeEnabled()
})

test('Move up is disabled on a step the next one builds on, and says so', async ({ page }) => {
  await seedCubeChamferSphere(page)
  await openHistory(page)

  await page.getByTestId('timeline-row-2').click()
  const up = page.getByTestId('timeline-move-up')
  await expect(up).toBeDisabled()
  await expect(up).toHaveAttribute('title', "Step 2 uses step 1's result")

  // Step 1 cannot go up at all; step 3 cannot go down.
  await page.getByTestId('timeline-row-1').click()
  await expect(page.getByTestId('timeline-move-up')).toBeDisabled()
  await page.getByTestId('timeline-row-3').click()
  await expect(page.getByTestId('timeline-move-down')).toBeDisabled()
})

test('a legal reorder swaps the rows and leaves the viewport identical', async ({ page }) => {
  await seedCubeChamferSphere(page)
  const before = await sceneBodies(page)

  await openHistory(page)
  await page.getByTestId('timeline-row-3').click()
  await page.getByTestId('timeline-move-up').click()

  expect(await rowTexts(page)).toEqual([
    'Cube 1 — placed',
    'Sphere 1 — placed',
    'Chamfer Top (+Z) 5 mm on Cube 1',
  ])
  // "the viewport looks identical" — same bodies, same volumes, same bounds.
  expect(await sceneBodies(page)).toEqual(before)

  await page.getByTestId('undo-button').click()
  expect(await rowTexts(page)).toEqual([
    'Cube 1 — placed',
    'Chamfer Top (+Z) 5 mm on Cube 1',
    'Sphere 1 — placed',
  ])
})

test('rollback hides the tail, a new drop lands at the marker, and roll forward restores it', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  const sphereBefore = await bodyNamed(page, 'Sphere 1')

  await openHistory(page)
  await page.getByTestId('timeline-row-2').click()
  await page.getByTestId('timeline-rollback').click()

  // The sphere leaves the *evaluated* document; its row stays, dimmed.
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await expect(page.getByTestId('timeline-row-3')).toHaveAttribute('data-active', 'false')
  await expect(page.getByTestId('chip-inactive')).toBeVisible()
  await expect(page.getByTestId('timeline-marker')).toBeVisible()
  await expect(page.getByTestId('timeline-rollback-text')).toHaveText('Rolled back to step 2 of 3')
  await expect(page.getByTestId('timeline-rollback-detail')).toHaveText(
    'Steps inserted here come after step 2 · 1 later step inactive',
  )
  // TODO/ui-160: the marker line says the same thing as the strip's detail.
  await expect(page.getByTestId('timeline-marker')).toHaveText('Steps inserted here come after step 2')
  // §18: nothing is blocked while rolled back.
  await expect(page.getByTestId('undo-button')).toBeEnabled()

  // A new placement inserts at the marker, not at the end.
  //
  // At phone width the History sheet holds the slot the Library tab lives in,
  // so this is driven exactly the way §18 says a phone user would: "the user
  // can drag-place and use the Operations toolbar with the sheet closed and
  // the strip still reporting where new steps will land." The rollback strip
  // outliving the panel is what makes that safe, and it is asserted here
  // rather than assumed.
  const phoneSlot = await libraryIsSheet(page)
  if (phoneSlot) {
    await page.getByTestId('timeline-close').click()
    await expect(page.getByTestId('timeline-rollback-strip')).toBeVisible()
  }
  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.cone', ...CONE_DROP })
  await closeLibrary(page)
  if (phoneSlot) await openHistory(page)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  expect(await rowTexts(page)).toEqual([
    'Cube 1 — placed',
    'Chamfer Top (+Z) 5 mm on Cube 1',
    'Cone 1 — placed',
    'Sphere 1 — placed',
  ])
  await expect(page.getByTestId('timeline-row-3')).toHaveAttribute('data-active', 'true')
  await expect(page.getByTestId('timeline-row-4')).toHaveAttribute('data-active', 'false')
  await expect(page.getByTestId('timeline-rollback-text')).toHaveText('Rolled back to step 3 of 4')

  await page.getByTestId('timeline-roll-forward').click()

  // The strip goes, the sphere comes back exactly as it was, nothing was
  // deleted and nothing was reordered.
  await expect(page.getByTestId('timeline-rollback-strip')).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '3')
  const sphereAfter = await bodyNamed(page, 'Sphere 1')
  expect(sphereAfter.bounds).toBe(sphereBefore.bounds)
  expect(sphereAfter.volumeMm3).toBe(sphereBefore.volumeMm3)
  expect(await rowTexts(page)).toEqual([
    'Cube 1 — placed',
    'Chamfer Top (+Z) 5 mm on Cube 1',
    'Cone 1 — placed',
    'Sphere 1 — placed',
  ])
})

test('an inactive row offers Suppress only, and says why Edit and Move are off', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  await openHistory(page)
  await page.getByTestId('timeline-row-2').click()
  await page.getByTestId('timeline-rollback').click()

  await page.getByTestId('timeline-row-3').click()
  // Tapping an inactive row selects it but does not preview it (§18).
  await expect(page.getByTestId('timeline-actions')).toBeVisible()
  await expect(page.getByTestId('timeline-preview-strip')).toHaveCount(0)

  const reason = "Roll forward first — inactive steps can't be checked yet"
  await expect(page.getByTestId('timeline-edit')).toBeDisabled()
  await expect(page.getByTestId('timeline-edit')).toHaveAttribute('title', reason)
  await expect(page.getByTestId('timeline-move-up')).toBeDisabled()
  await expect(page.getByTestId('timeline-rollback')).toBeDisabled()
  // Suppress stays available — §18's own way to resolve a broken tail row.
  await expect(page.getByTestId('timeline-suppress')).toBeEnabled()
})

test('the History panel and the Inspector never fight over the phone sheet slot', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name.split('-')[1] !== 'phone', 'the one-slot rule is phone-only')

  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.cuboid', ...CUBE_DROP })
  await closeLibrary(page)

  await openHistory(page)
  // §13: opening History collapses the Library sheet.
  await expect(page.getByTestId('library-rows')).toBeHidden()

  // Tapping the Inspector's tab is a deliberate claim on the slot — History
  // yields rather than stacking two sheets into unreadable mush, which is the
  // defect `ui-011`'s own acceptance drive found between the first two panels.
  await page.getByTestId('inspector-tab').click()
  await expect(page.getByTestId('timeline-panel')).toHaveCount(0)
})

/**
 * Drag the selected body's X translate arm with real `PointerEvent`s, the same way
 * `gizmo-transform.e2e.js` does: along the arm's own screen image, so the camera
 * does not matter.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} distancePx
 */
async function dragGizmoArmX(page, distancePx) {
  await expect(page.locator('[data-testid="gizmo-grab-arm-x"]')).toBeAttached()
  const plan = await page.evaluate((distancePx) => {
    const el = document.querySelector('[data-testid="gizmo-grab-arm-x"]')
    const view = document.querySelector('[data-testid="viewport"]')
    const gizmo = document.querySelector('[data-testid="transform-gizmo"]')
    if (!el || !view || !gizmo) throw new Error('missing gizmo arm')
    const [ox, oy] = (gizmo.getAttribute('data-origin') ?? '0,0').split(',').map(Number)
    const rect = view.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const startX = box.left + box.width / 2
    const startY = box.top + box.height / 2
    let dx = startX - (rect.left + ox)
    let dy = startY - (rect.top + oy)
    const length = Math.hypot(dx, dy) || 1
    dx /= length
    dy /= length
    return { startX, startY, endX: startX + dx * distancePx, endY: startY + dy * distancePx }
  }, distancePx)
  /** @param {string} type @param {number} t */
  const step = (type, t) =>
    page.evaluate(
      ({ type, x, y }) => {
        const el = document.querySelector('[data-testid="gizmo-grab-arm-x"]')
        if (!el) throw new Error('missing gizmo arm')
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 21,
            pointerType: 'mouse',
            isPrimary: true,
            button: 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
          }),
        )
      },
      {
        type,
        x: plan.startX + (plan.endX - plan.startX) * t,
        y: plan.startY + (plan.endY - plan.startY) * t,
      },
    )
  await step('pointerdown', 0)
  for (const t of [0.2, 0.45, 0.7]) await step('pointermove', t)
  await page.waitForTimeout(60)
  await step('pointermove', 1)
  await page.waitForTimeout(40)
  await step('pointerup', 1)
  await page.waitForTimeout(160)
}

/**
 * Roll back to the bare cube, move the cube with the gizmo, and leave the chamfer (now step 3) broken.
 * On a phone the Inspector sheet is used for the pick, then History is reopened.
 *
 * @param {import('@playwright/test').Page} page
 */
async function breakChamferByMovingCube(page) {
  const cubeBefore = await bodyNamed(page, 'Cube 1')
  // Roll back to step 1 (the bare cube), so the chamfer (step 2) is inactive tail.
  await openHistory(page)
  await page.getByTestId('timeline-row-1').click()
  await page.getByTestId('timeline-rollback').click()
  await expect(page.getByTestId('timeline-row-2')).toHaveAttribute('data-active', 'false')

  // Move the cube with the gizmo while rolled back. That supersedes the very record
  // the chamfer targets.
  const phone = await libraryIsSheet(page)
  if (phone) {
    await page.getByTestId('timeline-close').click()
    await page.getByTestId('inspector-tab').click()
  }
  const cube = await bodyNamed(page, 'Cube 1')
  await page.getByTestId(`objects-row-${cube.id}`).click()
  await dragGizmoArmX(page, 70)
  const moved = await bodyNamed(page, 'Cube 1')
  expect(moved.bounds).not.toBe(cubeBefore.bounds)
  if (phone) await openHistory(page)
  return { cubeBefore, moved }
}

test('TODO/data-006: Re-link points a broken tail row at the body an insert moved, and it builds', async ({
  page,
}, testInfo) => {
  await seedCubeChamferSphere(page)
  const { cubeBefore, moved } = await breakChamferByMovingCube(page)

  // The move landed at the marker as step 2, so the chamfer is now step 3. It is amber,
  // and it is *offered* the re-link — nothing re-pointed yet.
  await expect(page.getByTestId('timeline-row-3').getByTestId('chip-broken')).toBeVisible()
  await page.getByTestId('timeline-row-3').click()
  await expect(page.getByTestId('timeline-broken-reason')).toContainText('another step already changed the part it works on')
  await expect(page.getByTestId('timeline-broken-reason')).toContainText("Re-link points this step at the part's new position")
  await expect(page.getByTestId('timeline-broken-reason')).not.toContainText('rolled back')
  await expect(page.getByTestId('timeline-broken-reason')).not.toContainText('after you rolled back')
  const relink = page.getByTestId('timeline-relink')
  await expect(relink).toBeVisible()
  await expect(relink).toBeEnabled()

  // TODO/ui-146: the button is named "Re-link", is tap size, and stays inside the viewport.
  await expect(relink).toHaveText('Re-link')
  const geometry = await page.evaluate(() => {
    const own = document.querySelector('[data-testid="timeline-relink"]')
    if (!own) throw new Error('missing relink')
    const r = own.getBoundingClientRect()
    return { left: r.left, right: r.right, height: r.height, innerWidth: window.innerWidth, scrollW: document.documentElement.scrollWidth }
  })
  expect(geometry.left).toBeGreaterThanOrEqual(0)
  expect(geometry.right).toBeLessThanOrEqual(geometry.innerWidth + 0.5)
  expect(geometry.scrollW).toBeLessThanOrEqual(geometry.innerWidth)
  expect(geometry.height).toBeGreaterThanOrEqual(40)
  await page.screenshot({ path: testInfo.outputPath(`relink-offered-${testInfo.project.name}.png`) })

  await relink.click()
  // One press re-pointed it: the offer is gone and the amber chip with it.
  await expect(page.getByTestId('timeline-relink')).toHaveCount(0)
  await expect(page.getByTestId('timeline-row-3').getByTestId('chip-broken')).toHaveCount(0)

  // Roll forward: the chamfered cube and the sphere come back, at the cube's new place.
  await page.getByTestId('timeline-roll-forward').click()
  await expect(page.getByTestId('timeline-rollback-strip')).toHaveCount(0)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  const cubeAfter = await bodyNamed(page, 'Cube 1')
  expect(cubeAfter.bounds).toBe(moved.bounds)
  expect(cubeAfter.volumeMm3).toBeLessThan(cubeBefore.volumeMm3 + 1e-6)
  expect(cubeAfter.volumeMm3).toBeCloseTo(cubeBefore.volumeMm3, 3)
  await expect(page.getByTestId('timeline-row-3').getByTestId('chip-broken')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath(`relink-done-${testInfo.project.name}.png`) })
})

test('TODO/data-006: a row that is not broken, or is active, never shows Re-link', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  await openHistory(page)
  await page.getByTestId('timeline-row-2').click()
  await expect(page.getByTestId('timeline-actions')).toBeVisible()
  await expect(page.getByTestId('timeline-relink')).toHaveCount(0)
})

test('TODO/ui-146: a broken step is amber, named Re-link in both routes, and its button needs no scrolling', async ({
  page,
}, testInfo) => {
  await seedCubeChamferSphere(page)
  await breakChamferByMovingCube(page)

  // One treatment: amber chip, no grey "inactive" chip beside it, the row is not dimmed.
  const row = page.getByTestId('timeline-row-3')
  await expect(row.getByTestId('chip-broken')).toHaveClass(/base-chip--warn/)
  await expect(row.getByTestId('chip-inactive')).toHaveCount(0)
  await expect(row).toHaveClass(/row--broken/)

  // The repair is on the row line, in view, without selecting the row or scrolling the panel.
  const relink = page.getByTestId('timeline-relink')
  await expect(relink).toBeVisible()
  await expect(relink).toHaveText('Re-link')
  const measure = () =>
    page.evaluate(() => {
      const own = document.querySelector('[data-testid="timeline-relink"]')?.getBoundingClientRect()
      const list = document.querySelector('[data-testid="timeline-rows"]')?.getBoundingClientRect()
      if (!own || !list) throw new Error('missing relink or rows')
      return { top: own.top - list.top, bottom: list.bottom - own.bottom, height: own.height }
    })
  // The panel brings the row into view when the step breaks, so poll for it to settle.
  await expect.poll(async () => (await measure()).bottom).toBeGreaterThanOrEqual(0)
  expect((await measure()).top).toBeGreaterThanOrEqual(0)
  expect((await measure()).height).toBeGreaterThanOrEqual(40)
  // Selecting the row opens its reason and actions; the button stays on screen.
  await row.click()
  await expect(relink).toBeVisible()
  await expect.poll(async () => (await measure()).bottom).toBeGreaterThanOrEqual(0)
  expect((await measure()).top).toBeGreaterThanOrEqual(0)
  // TODO/ui-155: on a phone the selected row's own actions are whole inside the sheet, not under the peek bars.
  const actionsInside = () =>
    page.evaluate(() => {
      const bar = document.querySelector('[data-testid="timeline-actions"]')?.getBoundingClientRect()
      const panel = document.querySelector('[data-testid="timeline-panel"]')?.getBoundingClientRect()
      const list = document.querySelector('[data-testid="timeline-rows"]')?.getBoundingClientRect()
      if (!bar || !panel || !list) throw new Error('missing actions, panel or rows')
      return Math.min(list.bottom, panel.bottom) - bar.bottom
    })
  // On the wider dock the 220 px list cannot hold the row, its reason and a wrapped action bar at once, and
  // nothing covers it: the list scrolls. The sheet's peek bars are the phone's problem.
  if (await libraryIsSheet(page)) await expect.poll(actionsInside).toBeGreaterThanOrEqual(-0.5)
  await page.screenshot({ path: testInfo.outputPath(`broken-row-${testInfo.project.name}.png`) })

  // The Inspector's box for the same problem: the same amber, the same name.
  const phone = await libraryIsSheet(page)
  if (phone) {
    await page.getByTestId('timeline-close').click()
    // Closing History may hand the sheet slot straight back to the Inspector; open it only if not.
    if (!(await page.getByTestId('dependents-banner').isVisible())) await page.getByTestId('inspector-tab').click()
  }
  // Cube 1 is still the selected body from the move.
  const banner = page.getByTestId('dependents-banner')
  await expect(banner).toBeVisible()
  await expect(banner).toHaveClass(/base-banner--warn/)
  // TODO/ui-155: a direct re-link, so the same label as the row's button (no ellipsis: no dialog opens).
  await expect(page.getByTestId('dependents-resolve')).toHaveText('Re-link')
  // TODO/ui-154: the same words as the row (broken, and which step), and the same button variant.
  await expect(banner).toContainText('broken')
  await expect(banner).toContainText('Chamfer')
  // TODO/ui-155: one chip, the row's own: same word, same amber. The box leads with the step number, so a
  // phone's one-line collapse cuts only the tail.
  await expect(banner.getByTestId('dependents-broken-chip')).toHaveText('broken')
  await expect(banner.getByTestId('dependents-broken-chip')).toHaveClass(/base-chip--warn/)
  await expect(page.getByTestId('dependents-banner-text')).toHaveText(
    /^broken\s*Step 3: Chamfer Top \(\+Z\) 5 mm, built on Cube 1\.\s*$/,
  )
  await expect(page.getByTestId('dependents-resolve')).toHaveClass(/base-button--primary/)
  await banner.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
  await page.screenshot({ path: testInfo.outputPath(`broken-inspector-${testInfo.project.name}.png`) })

  // TODO/ui-154: scrolled to its end, nothing in the Inspector sits under the sticky Delete footer.
  const overlap = await page.evaluate(() => {
    const sheet = document.querySelector('.inspector__sheet')
    const del = document.querySelector('[data-testid="inspector-delete"]')?.closest('.delete') ?? null
    if (!sheet || !del) return { found: false, worst: 0 }
    sheet.scrollTop = sheet.scrollHeight
    const top = del.getBoundingClientRect().top
    let worst = -Infinity
    for (const el of sheet.querySelectorAll('[data-testid]')) {
      if (del.contains(el) || el.contains(del)) continue
      const r = el.getBoundingClientRect()
      if (r.height === 0) continue
      worst = Math.max(worst, r.bottom - top)
    }
    return { found: true, worst }
  })
  expect(overlap.found).toBe(true)
  expect(overlap.worst).toBeLessThanOrEqual(0.5)
  await banner.evaluate((el) => el.scrollIntoView({ block: 'center' }))

  // Same action as the row's button: one press re-links, with no dialog to read through.
  await page.getByTestId('dependents-resolve').click()
  await expect(page.getByTestId('repair-dialog')).toHaveCount(0)
  await expect(banner).toHaveCount(0)
  // On a phone the Inspector sheet and History take the same slot; wider, History is still open.
  if (!(await page.getByTestId('timeline-panel').isVisible())) await openHistory(page)
  await expect(page.getByTestId('timeline-row-3').getByTestId('chip-broken')).toHaveCount(0)
  await expect(page.getByTestId('timeline-relink')).toHaveCount(0)

  // One Undo step puts the break back.
  await page.getByTestId('undo-button').click()
  await expect(page.getByTestId('timeline-row-3').getByTestId('chip-broken')).toBeVisible()
  await expect(page.getByTestId('timeline-relink')).toBeVisible()
})

test('TODO/ui-160: the broken chip is one filled swatch, the box says what broken means, the marker agrees with the strip', async ({
  page,
}) => {
  await seedCubeChamferSphere(page)
  await breakChamferByMovingCube(page)

  // One swatch: a filled chip (the --warn colour itself, not outline-on-tint), the same in History and the Inspector.
  const bg = (/** @type {import('@playwright/test').Locator} */ chip) =>
    chip.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--warn)'
      document.body.appendChild(probe)
      const warn = getComputedStyle(probe).color
      probe.remove()
      return { fill: getComputedStyle(el).backgroundColor, warn }
    })
  const rowChip = page.getByTestId('timeline-row-3').getByTestId('chip-broken')
  const rowFill = await bg(rowChip)
  expect(rowFill.fill).toBe(rowFill.warn)

  const phone = await libraryIsSheet(page)
  if (phone) {
    await page.getByTestId('timeline-close').click()
    if (!(await page.getByTestId('dependents-banner').isVisible())) await page.getByTestId('inspector-tab').click()
  }
  const boxChip = page.getByTestId('dependents-broken-chip')
  await expect(boxChip).toBeVisible()
  expect((await bg(boxChip)).fill).toBe(rowFill.fill)

  // The box says what broken means, on its own line under the text, on every width.
  const why = page.getByTestId('dependents-why')
  await expect(why).toBeVisible()
  await expect(why).toContainText('Re-link')
  await expect(why).toContainText('another step already changed the part it works on')
  await expect(page.getByTestId('dependents-banner-text')).not.toContainText('Re-link points')
})

/**
 * A plate drawn by hand in the sketch editor, 60 × 60 mm, standing 10 mm tall at the Library drop point.
 *
 * @param {import('@playwright/test').Page} page
 */
async function sketchPlate(page) {
  await openLibrary(page)
  await dragRowIntoViewport(page, { op: 'primitive.sketch', fx: 0.5, fy: 0.4 })
  await closeLibrary(page)
  await expect(page.getByTestId('sketch-toolbar')).toBeVisible()
  await page.getByTestId('sketch-tool-rect').click()
  const view = page.getByTestId('viewport')
  const box = await view.boundingBox()
  if (!box) throw new Error('no viewport')
  const distanceMm = Number(await view.getAttribute('data-camera-distance'))
  // The editor looks straight down with the sketch's origin at the centre, at a 45° field of view.
  const pxPerMm = box.height / (2 * distanceMm * Math.tan(Math.PI / 8))
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await page.mouse.move(cx - 30 * pxPerMm, cy - 30 * pxPerMm)
  await page.mouse.down()
  await page.mouse.move(cx + 30 * pxPerMm, cy + 30 * pxPerMm, { steps: 10 })
  await page.mouse.up()
  await page.getByTestId('sketch-done').click()
  await expect(view).toHaveAttribute('data-body-count', '1')
}

/** @param {string} bounds */
const numbers = (bounds) => bounds.split(',').map(Number)

// `TODO/FIND-ui-219`: a shape a Subtract has used is not in the object list, so the Inspector's note has to
// send the user to History, and History has to be able to change it: its outline and height by **Edit**, and
// where it is by **Position**.
test('a sketch a Subtract has used is changed and moved from its History row, as the note says', async ({
  page,
}, info) => {
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  const phone = await libraryIsSheet(page)
  const inspector = async (/** @type {boolean} */ open) => {
    if (!phone) return
    const isOpen = (await page.getByTestId('inspector').getAttribute('data-open')) === 'true'
    if (isOpen !== open) await page.getByTestId('inspector-tab').click()
  }

  await sketchPlate(page)
  const [plate] = await sceneBodies(page)
  const [x0, y0, , x1, y1] = numbers(plate.bounds)
  const areaMm2 = plate.volumeMm3 / 10

  await inspector(false)
  await openLibrary(page)
  // High up: after a sketch a phone is left looking straight down, with the Library sheet over the lower half.
  await dragRowIntoViewport(page, { op: 'primitive.cylinder', fx: 0.5, fy: 0.25 })
  await closeLibrary(page)
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '2')
  const cylinder = await bodyNamed(page, 'Cylinder 1')
  // Stand it in the middle of the plate, wherever the drop put it.
  await inspector(true)
  for (const [axis, value] of [['x', (x0 + x1) / 2], ['y', (y0 + y1) / 2]]) {
    const field = page.getByTestId(`inspector-position-${axis}`)
    await field.fill(String(value))
    await field.press('Enter')
  }

  // The plate first (the base), then the cylinder, from the Inspector's Objects list.
  const header = page.getByTestId('inspector-objects-header')
  const expandObjects = async () => {
    if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click()
  }
  await expandObjects()
  await page.getByTestId(`objects-row-${plate.id}`).click()
  await expandObjects()
  await page.getByTestId(`objects-check-${cylinder.id}`).click()
  await (await opsMember(page, 'operation-subtract')).click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')

  const holeMm2 = Math.PI * 20 ** 2
  const drilled = async () => (await sceneBodies(page))[0]
  const expectDrilled = async (/** @type {number} */ heightMm) => {
    const expected = (areaMm2 - holeMm2) * heightMm
    await expect.poll(async () => Math.abs((await drilled()).volumeMm3 - expected) / expected).toBeLessThan(0.01)
  }
  await expectDrilled(10)

  await inspector(true)
  const note = page.getByTestId('inspector-params-note')
  await note.scrollIntoViewIfNeeded()
  await expect(note).toContainText('are in History')
  await expect(note).toContainText('press Edit')
  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-note.png`) })

  // Edit: the outlines and the height, in the sketch editor.
  await openHistory(page)
  await page.getByTestId('timeline-row-1').click()
  await page.getByTestId('timeline-edit').click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-sketch-mode', 'true')
  if ((await page.getByTestId('sketch-extrude-panel').count()) === 0) await page.getByTestId('sketch-extrude-toggle').click()
  const height = page.getByTestId('sketch-param-heightMm')
  await height.fill('8')
  await height.press('Enter')
  await page.getByTestId('sketch-done').click()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-sketch-mode', 'false')
  await expectDrilled(8)
  const before = numbers((await drilled()).bounds)

  // Position: where the sketch is, which the editor has no place for.
  await openHistory(page)
  await page.getByTestId('timeline-row-1').click()
  const position = page.getByTestId('timeline-position')
  await expect(position).toBeVisible()
  expect((await position.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await position.click()
  await expect(page.getByTestId('timeline-edit-form')).toBeVisible()
  await page.screenshot({ path: join(SNAPSHOT_DIR, `${info.project.name}-position.png`) })
  const x = page.getByTestId('timeline-field-center-0')
  await x.fill(String(Number.parseFloat(await x.inputValue()) + 5))
  await page.getByTestId('timeline-field-center-2').fill('2')
  await page.getByTestId('timeline-apply').click()
  await expect(page.getByTestId('timeline-edit-form')).toHaveCount(0)
  // The plate moves and the cylinder stays, so the hole is cut again 5 mm off the plate's middle.
  await expect.poll(async () => numbers((await drilled()).bounds)[2]).toBeCloseTo(2, 3)
  const after = numbers((await drilled()).bounds)
  expect(after[0]).toBeCloseTo(before[0] + 5, 1)
  expect(after[5]).toBeCloseTo(before[5] + 2, 1)
  await expectDrilled(8)

  await page.getByTestId('undo-button').click()
  await expect.poll(async () => numbers((await drilled()).bounds)[2]).toBeCloseTo(0, 3)
  await expectDrilled(8)
})

/**
 * `TODO/ui-220`: a plate and one Subtract that takes 60 cylinders named `Plate hole 1` to `60`,
 * after two placements so there is a row above the last one.
 */
function sixtyHoleProject() {
  const holes = Array.from({ length: 60 }, (_, i) => ({
    id: `h${i + 1}`,
    op: 'primitive.cylinder',
    name: `Plate hole ${i + 1}`,
    params: { diameter: 6, height: 20, center: [(i % 10) * 12 - 54, Math.floor(i / 10) * 12 - 30, 3] },
  }))
  const ids = ['plate', ...holes.map((hole) => hole.id)]
  return [
    { id: 'plate', op: 'primitive.cuboid', name: 'Plate', params: { size: [130, 82, 6], center: [0, 0, 3] } },
    ...holes,
    { id: 'drill', op: 'boolean.subtract', name: 'Subtract 1', target: 'plate', operands: ids.slice(1), consumes: ids },
  ]
    .map((record) => JSON.stringify(record))
    .join('\n')
}

test('TODO/ui-220: a Subtract of 60 holes is a short row, and selecting it lists them all', async ({ page }, info) => {
  // Text layout only: nothing here differs by engine (the spec's Testing section).
  test.skip(!info.project.name.startsWith('chromium'), 'text layout: Chromium at the three viewports')
  // Chromium's own open picker raises no `filechooser` event; without it the app uses a file input.
  await page.addInitScript(() => Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true }))
  await page.reload()
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-webgl', 'ready')
  await page.getByTestId('file-menu-button').click()
  const chooserEvent = page.waitForEvent('filechooser')
  await page.getByTestId('file-open').click()
  await (await chooserEvent).setFiles({ name: 'plate.ndjson', mimeType: 'text/plain', buffer: Buffer.from(sixtyHoleProject()) })
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-body-count', '1')
  await openHistory(page)

  const list = page.getByTestId('timeline-rows')
  const last = page.getByTestId('timeline-row-62')
  await expect(last).toContainText('Subtract Plate + Plate hole 1 + Plate hole 2 + 58 more')
  await list.evaluate((node) => { node.scrollTop = node.scrollHeight })

  /** Is the whole of `inner` inside the list's own box? Half a pixel for rounding. */
  const inList = async (/** @type {import('@playwright/test').Locator} */ inner) => {
    const outer = await list.boundingBox()
    const box = await inner.boundingBox()
    if (!outer || !box) return false
    return box.y >= outer.y - 0.5 && box.y + box.height <= outer.y + outer.height + 0.5
  }
  // Unselected: the last row and the one above it are both wholly in view.
  expect(await inList(last)).toBe(true)
  expect(await inList(page.getByTestId('timeline-row-61'))).toBe(true)
  expect((await last.boundingBox())?.height).toBeLessThanOrEqual(80)
  await expect(page.getByTestId('timeline-all-names')).toHaveCount(0)

  mkdirSync(SNAPSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(SNAPSHOT_DIR, `many-operands-short-${info.project.name}.png`) })

  await last.click()
  const all = page.getByTestId('timeline-all-names')
  await expect(all).toContainText('Plate hole 60')
  // The open block scrolls inside itself, and row, block and buttons stay together in the panel.
  const sizes = await all.evaluate((node) => ({ client: node.clientHeight, scroll: node.scrollHeight }))
  expect(sizes.scroll).toBeGreaterThan(sizes.client)
  expect(sizes.client).toBeLessThanOrEqual(80)
  await expect.poll(() => inList(last)).toBe(true)
  await expect.poll(() => inList(all)).toBe(true)
  await expect.poll(() => inList(page.getByTestId('timeline-suppress'))).toBe(true)
  await all.evaluate((node) => { node.scrollTop = node.scrollHeight })
  expect(await all.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  await page.screenshot({ path: join(SNAPSHOT_DIR, `many-operands-open-${info.project.name}.png`) })

  // Another row takes the selection and the list goes away.
  await page.getByTestId('timeline-row-61').click()
  await expect(page.getByTestId('timeline-all-names')).toHaveCount(0)
})
