// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect } from '@playwright/test'

/**
 * Shared by the specs that press a `nav-*` button. Below the labelled Library tier (phone and tablet)
 * the navigation controls are one popup icon (`TODO/ui-202`), so a button is only there once the popup
 * is open, and a press anywhere outside it (a canvas drag, a Library drop) closes it again. Each group
 * of presses therefore opens it first.
 */

/**
 * Open the navigation popup if the cluster is collapsed to its icon; a no-op while the cluster is
 * inline (laptop) or the popup is already open.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function openNavChrome(page) {
  const toggle = page.getByTestId('nav-expand-toggle')
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  }
}

/**
 * The locator for a navigation button, with the popup open first when it has to be.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} testId
 */
export async function navButton(page, testId) {
  await openNavChrome(page)
  return page.getByTestId(testId)
}

/**
 * The **Section** button (`TODO/ui-203`), which lives in the navigation controls' mode row: inside the
 * popup at phone and tablet, so the popup is opened first when it has to be.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function sectionToggle(page) {
  await openNavChrome(page)
  return page.getByTestId('section-toggle')
}

/**
 * Assert whether Section is on without disturbing the popup: inline, by the button's pressed state; at
 * phone and tablet, by the "section on" badge on the collapsed icon. (Opening the popup to read the
 * button would put it on the Esc stack above the cut, and change what the next Esc does.)
 *
 * @param {import('@playwright/test').Page} page
 * @param {boolean} on
 */
export async function expectSectionPressed(page, on) {
  if (await page.getByTestId('nav-expand-toggle').isVisible()) {
    await expect(page.getByTestId('nav-section-badge')).toHaveCount(on ? 1 : 0)
  } else {
    await expect(page.getByTestId('section-toggle')).toHaveAttribute('aria-pressed', on ? 'true' : 'false')
  }
}

/**
 * `TODO/ui-221`: from tablet width up a panel hung in the view's left corner stops above the navigation
 * controls, so every one of their buttons is the topmost element at its own centre. Named by test id,
 * with whatever covers it.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} panelTestId The panel that has to be up, so an absent one cannot pass.
 * @param {string} state
 */
export async function expectNavClear(page, panelTestId, state) {
  await expect
    .poll(
      () =>
        page.getByTestId('navigation-chrome').evaluate((chrome, panelTestId) => {
          if (document.querySelector(`[data-testid="${panelTestId}"]`) === null) return ['the panel is not up']
          return [...chrome.querySelectorAll('button')].flatMap((button) => {
            const box = button.getBoundingClientRect()
            if (box.width === 0) return []
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
            return button.contains(hit) ? [] : [`${button.dataset.testid} under ${hit?.closest('[data-testid]')?.getAttribute('data-testid') ?? 'something else'}`]
          })
        }, panelTestId),
      { message: `${state}: navigation buttons with something on top` },
    )
    .toEqual([])
}
