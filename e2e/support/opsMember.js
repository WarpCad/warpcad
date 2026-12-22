// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect } from '@playwright/test'

/**
 * Shared by the specs that press an Operations toolbar member (`operation-union`, `op-repeat`, …).
 * Below the labelled tier (the phone at every width, and any pane under `OPS_LABELS_MIN_PANE_PX`,
 * `TODO/ui-204`) the toolbar is group launchers, and a member only exists once its group's pop-out is
 * open (and it closes again when a member runs). So a press first opens the group, and does nothing
 * extra on the laptop, where the flat row shows every member.
 */

/** Which launcher holds each member, from `core/operationGroups.js`. */
export const MEMBER_GROUP = Object.freeze({
  'operation-union': 'combine',
  'operation-subtract': 'combine',
  'operation-intersect': 'combine',
  'operation-group': 'combine',
  'operation-hinge-between': 'combine',
  'operation-align': 'arrange',
  'op-overlap': 'arrange',
  'op-mesh': 'arrange',
  'op-repeat': 'arrange',
  'operation-mirror': 'arrange',
  'op-tilt-test': 'arrange',
  'operation-fillet': 'shape',
  'operation-chamfer': 'shape',
  'operation-enlarge': 'shape',
  'operation-fit': 'shape',
  'operation-bisect': 'shape',
  'op-split': 'shape',
})

/**
 * Open the group that holds `testid` when the toolbar shows launchers and the member is not on
 * screen; a no-op on the flat row, or when the pop-out is already open. A disabled launcher (no member
 * of its group can run) is left alone: the member is then absent, which is what a spec asserting
 * "cannot run" should see.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testid A key of {@link MEMBER_GROUP}.
 */
export async function openOpsGroup(page, testid) {
  const group = MEMBER_GROUP[/** @type {keyof typeof MEMBER_GROUP} */ (testid)]
  if (!group) throw new Error(`${testid} is not an Operations toolbar member`)
  const member = page.getByTestId(testid)
  if (await member.isVisible()) return
  const launcher = page.getByTestId(`ops-group-${group}`)
  if (!(await launcher.isVisible()) || !(await launcher.isEnabled())) return
  await launcher.click()
  await expect(member).toBeVisible()
  // The list fades in (`ops-group-in`). A press that lands mid-animation can find its target moving
  // and make the browser scroll the page to chase it, which shifts every later screen position.
  await page.getByTestId('ops-group-popover').evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
}

/**
 * The locator for a toolbar member, with its group's pop-out open first when it has to be.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testid
 */
export async function opsMember(page, testid) {
  await openOpsGroup(page, testid)
  return page.getByTestId(testid)
}

/**
 * Assert that a member cannot run. On the flat row that is the button itself disabled. At the groups
 * tier the member is only on screen while its group is open, and a group whose members are all
 * disabled has a disabled launcher and no pop-out at all; either way the member cannot be pressed,
 * which is the claim, so a disabled launcher passes and an enabled one is opened and the member
 * checked.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testid A key of {@link MEMBER_GROUP}.
 */
export async function expectMemberDisabled(page, testid) {
  const member = page.getByTestId(testid)
  if (!(await member.isVisible())) {
    const group = MEMBER_GROUP[/** @type {keyof typeof MEMBER_GROUP} */ (testid)]
    const launcher = page.getByTestId(`ops-group-${group}`)
    if (await launcher.isVisible()) {
      if (await launcher.isDisabled()) return
      await openOpsGroup(page, testid)
    }
  }
  await expect(member).toBeDisabled()
}

/**
 * Assert that a member can run: its group opened first where the toolbar shows launchers.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testid A key of {@link MEMBER_GROUP}.
 */
export async function expectMemberEnabled(page, testid) {
  await openOpsGroup(page, testid)
  await expect(page.getByTestId(testid)).toBeEnabled()
}

/**
 * Assert that the member is on the toolbar: its button on the flat row, or at the groups tier its
 * launcher (the member itself only exists inside the open pop-out).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testid A key of {@link MEMBER_GROUP}.
 */
export async function expectMemberPresent(page, testid) {
  const member = page.getByTestId(testid)
  if (await member.isVisible()) return
  await expect(page.getByTestId(`ops-group-${MEMBER_GROUP[/** @type {keyof typeof MEMBER_GROUP} */ (testid)]}`)).toBeVisible()
}

/**
 * Assert a member's own `title` (its reason when disabled). At the groups tier a group whose members
 * cannot run has no pop-out to read it from, and its launcher carries only the lead member's reason,
 * so there the title is not asserted: the member is unreachable, which `expectMemberDisabled` covers.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testid A key of {@link MEMBER_GROUP}.
 * @param {string | RegExp} expected
 */
export async function expectMemberTitle(page, testid, expected) {
  await openOpsGroup(page, testid)
  const member = page.getByTestId(testid)
  if (await member.isVisible()) await expect(member).toHaveAttribute('title', expected)
}
