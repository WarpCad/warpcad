---
title: Save and share a project as a GitLab snippet from the app
category: io
kind: feature
priority: high
model: opus
milestone: none — Findings table, owner request 2026-12-05
depends: [io-044]
status: done
---

> **What shipped (2026-12-05).** As proposed, with these differences: the two providers sit as separate rows and
> separate Share-sheet groups (they fit at 390 px); the GitLab group has no **Also include** list, so every staged
> file is saved; a snippet is named only on the first save; visibility is chosen once; there is no README. The
> choices are `TODO/OWNER.md` Q179 to Q186. Tried only against the fake GitLab; the real one is OWNER.md K8.
> Follow-ups filed: `io-046`, `io-047`, and `build-043` in `warpcad-native` (the shell's CSP).

## Goal

A person can connect a GitLab account, save the project as a snippet, save to it again, delete it,
and, for a public snippet, send a link that opens the model in the shared view. GitHub gists keep
working as they do now.

## Interaction model

- **Precondition:** saving needs a connected GitLab token; the connect step is offered when there
  is none. Opening a public link needs nothing.
- **Trigger:** **File ▾ → Save as snippet…** and **Save to snippet**, and a GitLab group in the
  Share sheet, beside the gist entries.
- **Feedback:** the same toasts, save chip and failure wording pattern as the gist flow, naming
  GitLab.
- **Public or private:** private by default. A tick makes it public and says plainly that GitLab
  lists public snippets for anyone to browse. A private snippet offers no share link and says why.
- **Link:** `https://app.warpcad.com/#/snippet/<id>`, with **View on GitLab** in the shared view
  (the pattern `ui-171` adds for gists).
- **Placement:** n/a. **Selection response:** n/a. **Selection count:** n/a.
- **Small-screen behavior:** same menu and sheet as the gist entries at every width. If both
  providers will not fit at 390 px without horizontal scroll, group them under one entry with a
  provider choice inside the dialog.

## Documentation

- **Page:** `docs/sharing.md` and `docs/save-load.md`; `docs/privacy.md` names gitlab.com.
- **Example:** create a fine-grained token with the user Snippet permission (each click named),
  **File ▾ → Save as snippet…**, paste it, tick public, **Save**, copy the link, open it in a
  private window.
- **Media:** a connect dialog shot and a shared view shot in `e2e/docs/`, embedded in
  `docs/sharing.md`.

## Affected files

- `src/stores/gist.js`, `src/stores/gistPublish.js`, `src/composables/useGistPublish.js` (share the
  provider-neutral parts; do not copy them)
- `src/components/storage/` (connect and save dialogs, `FileMenu`, Share sheet group)
- `src/components/layout/SharedView.vue`
- `index.html` or the CSP source (`connect-src` gains exactly `https://gitlab.com`), `e2e/csp.e2e.js`
- the project file's merge section (a `snippet` field beside `merge.gist`, ignored by older builds)
- `e2e/gitlab-share.e2e.js` (new), `docs/privacy.md`

## Proposed fix

Put a small provider interface between the publish workflow and the two clients, then add the
GitLab screens. A copy of a project never keeps the snippet (the `withoutGist` rule). The link's id
comes from the validated hash, never from a response. GitHub-only features that GitLab cannot do
(unlisted links, the parent revision check) are left out and said so in the docs.

**From `io-044` (closed 2026-12-05).** The client is `src/storage/gitlabSnippetBackend.js`.
`updateSnippet` takes `base: { updatedAt, text }` and returns `{ stale: true, current }` without
writing when the snippet changed: merge onto `current` and call again. `validateSnippetToken` may
answer `username: null` and `expiresAt: null`, so the connect dialog must read well without either.
`routeFakeGitLab` cannot produce a redirect yet: add one case where a GitLab route answers 302 to
another origin and check that nothing reaches it (`TODO/VERIFY.md` `io-044` #2).

## Effort

L

## Testing

- **E2E:** `e2e/gitlab-share.e2e.js` from `/` against `fakeGitlabApi.js`: connect, publish private
  (no link offered), publish public, open the link cold, update, merge a change made elsewhere,
  delete, and each failure message.
- **Responsive and browsers:** all three viewports with snapshots; persistence and network, so all
  three engines through the rotating pair.
- **Acceptance:** re-drive 29 and 30, and the save scenarios that open **File ▾**.
- **Closed findings to re-run:** `io-019` (update merges first), `io-021` (Save to gist and
  Ctrl/Cmd+S), `io-040` (staged files, within GitLab's 10), `ui-166` (export from a shared link).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
