---
title: Take Playwright 1.66 once it is released; 1.65's Firefox drops the picked file
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from a dependency update
depends: []
status: done
---

**Done 2026-12-28:** `@playwright/test` 1.66.1 (1.66.0 had a patch release by then), pinned exactly. A bare page on
Firefox 162.0.1, Chromium 161.0.8219.4 and WebKit 27.2 fired no `cancel` with the chooser open, 40 of 40 each. The full
matrix on it: 8821 passed, 3227 skipped, 26 failed, all picture comparisons (12 Firefox, 14 Chromium docs stills). The
same tests under 1.64.1 on the same code showed only shifts of about 1 px and edge shading, so all 26 were re-recorded.
Three of them also pick up earlier app changes that had stayed within tolerance (the `SelectInput` dropdown, the
`CheckboxRow` tick box, new Help pages). The five dev-only stills differ for older app changes and were left
(`TODO/NOTICED.md`). Nothing under `src/` changed.

**Decided 2026-12-17:** wait for the stable 1.66.0 release, not a nightly (`TODO/OWNER.md` Q187).

**Held 2026-12-05 (investigated, nothing to fix in the app): waits for `@playwright/test` 1.66.0.**
`@playwright/test` stays at 1.64.1. The next run starts at **Proposed fix** below. Whether to take a nightly
instead is `TODO/OWNER.md` Q187; the wait itself is W9.

## Problem

`@playwright/test` is held at 1.64.1. With 1.65.2 (Firefox 159.0) the full matrix failed 134 Firefox tests and no
Chromium or WebKit e2e test: a file input fires `cancel`, with no files, as soon as the chooser opens, then `input` and
`change` after `setFiles`. `openWithInput` (`src/storage/fileSystem.js`) treats `cancel` as a dismissed dialog and
removes the input, so nothing loads. The same run also had 25 documentation stills 51 to 85 px over under Chromium 159,
and a few Firefox picture differences.

## Evidence (2026-12-05)

**Bare page, headless Playwright Firefox, 40 runs each** (hidden input appended to `body`, clicked from a button):

| Playwright | Firefox | Chooser open, no file yet | After `setFiles` |
|---|---|---|---|
| 1.64.1 | 157.0 | no event, 40/40 | `input`, `change`, 40/40 |
| 1.65.2 | 159.0 | `cancel` with 0 files, 40/40 | `cancel`, `input`, `change`, 40/40 |
| 1.66.0-alpha-2026-12-05 | 160.0 | no event, 40/40 | `input`, `change`, 40/40 |

**Upstream:** microsoft/playwright #43994 (duplicate #44067) is this bug. The triage there reproduced it and put the
cause in Playwright's own Firefox patch (Juggler's `FilePickerOverride`, which answers `returnCancel` before the files
are assigned), not in Firefox. A maintainer closed it as fixed on `main` by the Firefox roll, to ship in the next
release. 1.65.2 (2026-12-01) does not carry the fix, and no newer stable release exists. A second 1.65 Firefox bug,
#44143 (a second chooser sometimes never opens), is also fixed upstream; it did not reproduce here on any of the three
versions (0 lost in 20 fresh browsers each).

**Desktop Firefox:** only Developer Edition 158.0 is on this Mac, so 159 itself is not checked (`TODO/OWNER.md` M31).
158.0 was driven over WebDriver BiDi with a throwaway profile. The Mac's screen was locked, so the window never had
focus:

- Default preferences: Firefox refused the picker (no dialog window) and fired `cancel`. That is its rule for a window
  that is not active.
- `browser.disable_pickers_background_tabs=false` in the throwaway profile: the real macOS dialog opened and **no
  `cancel` fired** while it was open, nor when a file was then assigned.
- The same on the production build of WarpCad: **File ▾ → Open…**, the dialog stayed up for 5 s with no `cancel` and the
  input still in the page; assigning `e2e/fixtures/bracket.warpcad` gave "Opened bracket.warpcad · 2 steps".

So this is not a bug a user can meet, and `src/storage/` and the other file inputs are unchanged.

**The nightly on the whole Firefox matrix** (1.66.0-alpha-2026-12-05, Firefox 160.0, in a scratch copy of the repo;
`firefox-phone`, `firefox-tablet`, `firefox-laptop`, `storybook-firefox`): 2093 passed, 455 skipped, 10 failed, 9.6 min.
All 10 are picture comparisons; no file input test failed. Not yet examined or re-recorded:

| Snapshot | Projects (`firefox-…`) | Difference |
|---|---|---|
| `help-footer.png` | phone, tablet, laptop | 1 px shorter |
| `split-key-rows.png` | phone | 1 px shorter |
| `split-half-lap-rows.png` | phone | 1 px shorter |
| `user-library-broken-row.png` | phone, laptop | 1 px shorter on phone |
| `gist-extras.png` | phone | 3521 px, ratio 0.03 |
| `number-entry-inspector.png` | phone | 7071 px, ratio 0.03 |
| `help-from-align.png` | tablet | 26803 px, ratio 0.04 |

On 1.64.1 the specs behind these, plus `save-load-ui`, passed on the three Firefox projects (247 passed, 11 skipped),
and `save-load-ui` passed on Chromium and WebKit at all three sizes (190 passed, 20 skipped).

## Affected files

- `package.json`, `package-lock.json`, `docs/screenshots/`, Firefox snapshots under `e2e/`

## Proposed fix

When `npm view @playwright/test version` prints 1.66.0 or later:

1. Take it, run `npx playwright install`, and run the bare-page check above (open a chooser, expect no `cancel`).
2. Run `npm run test:e2e:full`. Look at each picture difference (the seven snapshots above are the expected Firefox
   ones) and re-record only those confirmed as browser drift.
3. Run `npm run docs:screenshots`; compare and re-record the stills the new Chromium moves, on the same terms.

Do not make `openWithInput` ignore an early `cancel`: a real Firefox sends `cancel` only when no dialog will deliver a
file, and the app is right to clean up then.

## Effort

M

## Testing

`npm run test:e2e:full` and `npm run docs:screenshots` pass on the newer Playwright, on all three engines. Acceptance
scenario 10 (save and reload) is driven if `src/storage/` changes.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
