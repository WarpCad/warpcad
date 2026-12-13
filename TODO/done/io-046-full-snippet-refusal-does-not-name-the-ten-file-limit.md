---
title: A snippet already holding ten files says only "GitLab did not accept this project"
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table
depends: [io-045]
status: done
---

> **What shipped (2026-12-13).** As proposed: the client's kind is `too-many-files`, with the proposed sentence for
> both a first save and a later one. A first save cannot reach it from the app today (at most five staged files, and
> **Include STL files** has `io-048`'s own refusal).

> Filed 2026-12-05 by `io-045`'s Step 6 drive (fake GitLab, sentinel token).

## Problem

GitLab allows 10 files in a snippet, and **Save to snippet** never deletes a file that is no longer staged
(`stores/snippetPublish.js`). Staged files under changing names, or files a person added on gitlab.com, can
therefore fill a snippet. The next save that would add a file is refused before anything is sent
(`updateSnippet` in `src/storage/gitlabSnippetBackend.js`, kind `invalid`) and the screen reads *GitLab did not
accept this project. Your project is still saved in this browser.* Nothing names the limit or says what to do.

**Reproduce:** save a project as a snippet, add files on GitLab until it holds 10, stage one more note, choose
**File ▾ → Save to snippet**.

## Affected files

- `src/storage/gitlabSnippetBackend.js` (a kind of its own for the file limit)
- `src/core/snippetMessages.js`, `src/core/snippetMessages.spec.js`
- `docs/sharing.md` "What a snippet can't do here"
- `e2e/gitlab-share.e2e.js`

## Proposed fix

Give the limit its own failure kind and a fixed sentence, such as *This snippet would hold more than GitLab's 10
files, so nothing was sent. Delete files you don't need on GitLab, then save again.*

## Effort

S.

## Testing

Unit: the client throws the new kind for create and update past 10 files; the message exists for `publish` and
`update`. E2E: the reproduction above in `e2e/gitlab-share.e2e.js` against `fakeGitlabApi.js`, all three engines
through the rotating pair. Update `docs/sharing.md`.

**Acceptance scenarios:** none (no scenario covers snippets). **Closed findings to re-run:** `io-040`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
