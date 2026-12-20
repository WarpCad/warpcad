---
title: A shared link cannot be opened inside the native app
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-20:** File ▾ → Open link… as proposed, plus three things the text did not name. The dialog finds the
> link inside the whole message **Copy link** puts on the clipboard. A link opened this way has **Back to my project** in
> the Shared view, since a native app has no reload or address bar to return with (Q266). The row is dimmed with its
> reason while a sketch is open, because leaving the editor threw the unfinished sketch away (Q267). The refusal
> words and the link finder are in `src/core/openLink.js`.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

The only way into the Shared view is `location.hash` (`useShareLink.js:70-78`: boot and `hashchange`). In a browser the
person pastes the link into the address bar. The native app has no address bar and no control that takes a link: no
other caller of the link decoders exists (`core/shareLink.js`, `core/gistLink.js`, `core/gitlabLink.js`). So someone who
is sent `app.warpcad.com/#/gist/…` and owns the app can open it only in a browser, and a project made in the browser
this way never reaches the app's Documents.

The planned route is universal links (`warpcad-native` `M19-build-030`), which is held for 1.1, needs the store build
and an association file on the site, and covers iOS first. Its text also predates two of the three routes: it claims
`/share/*` only, not `/gist/*` or `/snippet/*` (listed in the audit report for the native repository; not edited here).

- **Platforms:** all five native apps. **Status:** confirmed in code.

## Affected files

- `src/composables/useShareLink.js:70-78`
- `src/core/shareLink.js`, `src/core/gistLink.js:24`, `src/core/gitlabLink.js:33`
- `src/components/storage/FileMenu.vue`, `src/stores/fileMenu.js`

## Proposed fix

**Decided 2026-12-18 (owner): add File ▾ → Open link… everywhere.** A small dialog with one field; the pasted text goes
through the existing decoders and then the same `share.begin` / `show` path a hash takes. It works on all five platforms
before universal links exist, and in an installed PWA too (no address bar there either). It shows in the browser as well
as in the shell, so there is one File menu. Offered and not chosen: waiting for `build-030` with no web change.

The dialog is a `BaseDialog` with a `TextInput`, a Paste button where `navigator.clipboard.readText` exists, and the
decoders' own refusal text for anything that is not a WarpCad link. The link is data: it is decoded, never navigated to.

## Interaction model

- **Precondition:** none. **Trigger:** File ▾ → Open link…, in the open group beside Open….
- **Feedback:** the Shared view's opening screen, then the project; a refusal line in the dialog for a bad link.
- **Placement / Selection response / Selection count:** n/a.
- **Small-screen behavior:** same menu row; the dialog is full width at phone size with buttons at tap size.

## Documentation

`docs/sharing.md` ("Open a link someone sent you"): the steps, with one still of the dialog from an `e2e/docs/` shot;
`docs/native-apps.md` points to it.

## Effort

M

## Testing

- Unit: the dialog's store action: each of the three link kinds reaches `share.begin`; a non-link is refused with the
  decoder's words and nothing else changes.
- E2E at `/`: a new `e2e/open-link.e2e.js`: paste a generated `#/share/` link and a mocked gist link, see the Shared
  view. All three engines and viewports (it ends in the viewport), with a snapshot of the dialog; one case under the
  faked shell in `e2e/native-shell.e2e.js`.
- **Acceptance scenarios:** 29, 30. **Closed findings to re-run:** `core-123` (the opening screen and Cancel).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
