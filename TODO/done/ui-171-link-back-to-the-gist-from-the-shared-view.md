---
title: Link back to the gist from the shared view of a gist link
category: ui
kind: feature
priority: high
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: []
status: done
---

**What shipped (2026-12-05).** As proposed: `gistPageUrl(id)` in `src/core/gistLink.js` (used by
`gistPublish.js` and `gistBackend.js` too) and **View on GitHub** beside **About** in `SharedView.vue`.
One thing more than the file asked for, needed for "absent for long links": a long share link pasted
over a gist view did not reset the gist store, so the old link's phase, id and description stayed (and
a gist read landing late marked the long link `failed`). `openShareLink` now calls the new
`gist.endLink()`.

## Goal

Someone who opens a `#/gist/<id>` link can get back to the gist on GitHub: a link beside **About** in
the shared view's header opens `https://gist.github.com/<id>`. The gist page holds the README, the
published STL files and the revision history, and today nothing in the app points at it from the
shared view.

Done when the link is on screen for every gist link that shows a model (a visitor's and the owner's
own), with or without a project description, and absent for long `#/share/v1/…` links.

**Scope:** the shared view only. A link in the editor after **Make my own copy to edit** is not
part of this task: the copy has no tie to the sender's gist.

## Interaction model

- **Precondition** — a gist link is on screen in the shared view (`gist.linkPhase` is `shown` or
  `own-link`). No link while the gist is opening, after it failed to open, or for a long share link.
- **Trigger** — a link in the header of `SharedView.vue`, next to **About**, labelled
  **View on GitHub** (`data-testid="shared-gist-link"`). When there is no description, and so no
  **About** button, it sits where **About** would.
- **Feedback** — the gist page opens in a new tab, and the model stays on screen in the old one. In
  the native shell it opens in the system browser.
- **Placement** — n/a (no geometry).
- **Selection response** — n/a (the shared view has no selection).
- **Selection count** — n/a.
- **Small-screen behavior** — same row as **About** at every width. Each has a tap target at least
  44 px tall, and at 390 px the row causes no horizontal scroll and does not shrink the model by
  more than it did with **About** alone.

## Documentation

- **Page** — `docs/sharing.md`, "If someone sent you a gist link".
- **Example** — someone sends a `https://app.warpcad.com/#/gist/` link: tap it, wait for the model,
  tap **View on GitHub** under the name; the gist opens in a new tab with its README and files;
  close the tab to return to the model.
- **Media** — add or update a shot in `e2e/docs/shared-view.docs.js` of a gist link's header showing
  both controls, embed it in that section, and re-record any other still the header change moves.

## Affected files

- `src/components/layout/SharedView.vue` (header, and its doc comment)
- `src/components/controls/ExternalLink.vue` (reuse: new tab on the web, system browser natively)
- `src/stores/gist.js` (`linkId`, `linkPhase`)
- `src/core/gistLink.js` (`isGistId`; a page URL builder belongs here if one is shared)
- `src/stores/gistPublish.js`, `src/storage/gistBackend.js` (each already builds the page URL by hand)
- `src/components/layout/SharedView.spec.js`, `e2e/gist-share.e2e.js`, `docs/sharing.md`

## Proposed fix

Add `gistPageUrl(id)` to `src/core/gistLink.js`, refusing anything `isGistId` refuses, and use it in
the two places that build the URL today. The URL comes from the validated id in the hash, never
from a field of the gist's response, so a hostile gist cannot choose where the link goes.

In `SharedView.vue`, put **About** and an `ExternalLink` in one header row, styled alike. The
`variant="link"` button's styling is the model. `gist.linkId` is set while the gist is still
opening, so gate on `linkPhase`, not on the id.

## Effort

S

## Testing

- **Unit** — `gistLink.spec.js`: the URL for a 20 and a 32 character id; throws for a bad id.
  `SharedView.spec.js`: the link and its `href` for `shown` and `own-link`; present without a
  description; absent for a long link, while opening, and when the gist failed.
- **E2E** — `e2e/gist-share.e2e.js` against the fake gist API, from `/`: open a gist link cold, check
  the link's `href`, `target` and `rel`, activate it and catch the popup (route `gist.github.com`
  so nothing leaves the machine), and check the model is still there. Repeat for the owner's own
  link, and assert no link on a long share link in `e2e/share-link.e2e.js`.
- **Responsive and browsers** — all three viewports with a snapshot of the header at each, measuring
  the 44 px targets and no horizontal scroll. Layout and a new-tab gesture on touch, so all three
  engines by the rotating pair.
- **Acceptance** — re-drive scenarios 29 and 30; add the link to scenario 30's expectations.
- **Closed findings to re-run** — `ui-091` (About popup, and focus returns to its button), `ui-166`
  (Export STL from a gist link), `io-017` (opening a gist link never writes).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
