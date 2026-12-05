---
title: Add a GitLab snippet client beside the gist client
category: io
kind: feature
priority: high
model: opus
milestone: none — Findings table, owner request 2026-12-05
depends: []
status: done
---

**What shipped (2026-12-05).** As proposed, with these differences. The helpers both clients need
moved to a new `src/storage/snippetCommon.js`. Every legacy token is refused, not only an `api` one
(OWNER.md Q176); a token that may not read its account or itself is accepted (Q177); a stale write
returns `{ stale: true, current }` (Q178). Added after review: no request follows a redirect, because
a browser re-sends the custom `PRIVATE-TOKEN` header to another origin (assumption A8). Nothing has
been tried with a real GitLab token: OWNER.md K8.

## Goal

A framework-free `src/storage/gitlabSnippetBackend.js` that publishes a project as a GitLab.com
personal snippet, updates it, deletes it, and reads a public one with no token. Done when it passes
the same kind of unit suite `gistBackend.js` has, against a fake GitLab API. No screen changes;
`io-045` adds those.

Research, measurements and the options rejected are in
[`docs/decisions/snippet-storage.md`](../../docs/decisions/snippet-storage.md). Do not redo them.

## Interaction model

n/a: a storage client with no user-visible surface.

## Affected files

- `src/storage/gitlabSnippetBackend.js`, `.spec.js` (new)
- `src/storage/gistBackend.js` (the shape to mirror; move helpers both need, such as the capped
  read, to a shared module rather than copying them)
- `src/storage/hostedBackend.js` (`HostedError`, token shape rules)
- `src/storage/tokenStorage.js` (a separate key, `gitlab-snippet`)
- `src/core/gitlabLink.js`, `.spec.js` (new: id check and page address, like `gistLink.js`)
- `e2e/support/fakeGitlabApi.js` (new)
- `docs/decisions/snippet-storage.md`

## Proposed fix

- **Same credential rules as the gist client.** One authenticated origin, the constant
  `https://gitlab.com`; the token only in the `PRIVATE-TOKEN` header; no server text in an error;
  ids and file names validated before a URL is built.
- **Operations:** `validateSnippetToken`, `createSnippet` (private unless `public === true`),
  `updateSnippet` (`files[]` actions, at most 10 files), `deleteSnippet`, `readSnippet`.
- **Read through the API** (`/api/v4/snippets/:id/files/HEAD/:path/raw`). The `raw_url` values in a
  response have no CORS header. Cap bytes with the `io-016` limit.
- **Refuse legacy `api` tokens.** Only a fine-grained token is accepted.
- **Stale writes.** There is no revision list. Compare `updated_at` and the project file's text
  with what this device last wrote or read, and merge before writing when either differs. Record in
  the decision record what window that leaves.
- **Real-token checks** (the six items under "Not yet measured"). Build against the documented
  behaviour and the fake. Add one `TODO/OWNER.md` item asking for a throwaway fine-grained token,
  with exact creation steps, saved to the Keychain and never pasted into a chat. Do not stop the
  task for it. Mark every assumption in the module comment.

## Effort

M

## Testing

- **Unit:** every operation and every status mapping; a token with CR/LF; a bad id; more than 10
  files; a response whose id does not match; a file over the byte cap; a failed `fetch` whose
  message quotes the token (it must not reach the error).
- **E2E:** none yet (no surface). `io-045` drives the fake from `/`.
- **Browsers:** unit only.
- **Acceptance:** none.
- **Closed findings to re-run:** the `gistBackend.spec.js` cases from `io-017`, `io-037`, `io-038`
  and `io-043` stay green after any helper moves.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
