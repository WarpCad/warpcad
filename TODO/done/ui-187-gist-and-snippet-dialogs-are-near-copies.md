---
title: The GitHub and GitLab connect dialogs and their stores are near copies
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-18).** Done as proposed for the dialog and the credential store, with the
> scope the finding's Proposed fix names; the other near-copy pairs in the table were left alone on purpose.
>
> - `storage/TokenConnectDialog.vue` is the one token dialog. It takes a provider description
>   (`{ id, service, noun, helpTopic, tokenPage, tokenPageTestid, revokeVerb }`) and the store, and the
>   words only one service has (help paragraphs, the connected rows, GitHub's broader-scope warning) come
>   in as slots. `GistConnectDialog.vue` (338 to 81 lines) and `SnippetConnectDialog.vue` (305 to 72) are
>   now just that description and those slots; every `data-testid`, the wording and the token pages are unchanged.
> - `stores/credentialSession.js` is the one credential-store factory (token in a closure, validate then
>   store, restore without the network, really delete). `stores/gist.js` (415 to 382) and `stores/snippet.js`
>   (294 to 262) keep only their own fields, `authorized()` clients and publishers.
> - `composables/useTokenField.js` holds the uncontrolled password field (never a ref value), used by
>   both and by `ConnectDialog.vue` (the repository token, 279 to 268), which was the third copy.
> - `core/tokenExpiry.js` `expiryText()` reads a token's expiry as the provider's day in UTC. The gist
>   dialog used local time, so a token expiring 02:30 UTC on 27 Nov read 26 Nov west of UTC; the new test
>   (timezone set to Los Angeles) failed first on that.
> - **Not done, and why:** `SaveAsGistDialog`/`SaveAsSnippetDialog`, `gistMessages`/`snippetMessages` and
>   the two Share groups are still near copies. They do not hold a token, the finding's fix does not name
>   them, and `io-045` decided the Share groups stay separate. Logged as a question in `TODO/OWNER.md` (Q224).
> - `src/help/helpButtons.spec.js` now names `TokenConnectDialog.vue` and also checks a provider's
>   `helpTopic: '...'` literal against the topic map.

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

Lines that match once provider names are normalised, against the snippet file's length:

| Pair | Same | Snippet file |
|---|---|---|
| `storage/GistConnectDialog.vue`, `SnippetConnectDialog.vue` | 186 | 214 |
| `storage/SaveAsGistDialog.vue`, `SaveAsSnippetDialog.vue` | 80 | 108 |
| `stores/gist.js`, `snippet.js` | 112 | 140 |
| `core/gistMessages.js`, `snippetMessages.js` | 78 | 106 |
| `layout/ShareGistGroup.vue`, `ShareSnippetGroup.vue` | 139 | 226 |

These dialogs handle access tokens, and `ConnectDialog.vue` holds a third copy of that code, so a credential fix has to be
made three times. They have already drifted: the snippet dialog formats a token's expiry date in UTC
(`SnippetConnectDialog.vue:66`) and the gist dialog in local time (`GistConnectDialog.vue:73`), so the gist one can show
the wrong day.

## Affected files

- the files above, `src/components/storage/ConnectDialog.vue`

## Proposed fix

Extract one token-connect dialog that takes a provider description (`/refactor-ui`), and one credential-store factory.
`stores/remoteShare.js` and `storage/snippetCommon.js` show the pattern. Format expiry dates in UTC. Keep the publishers
and storage clients apart: gists have revisions and snippets do not. Keep the separate Share groups (`io-045` decided
that), the wording and the token pages. After `ui-185`, so the fields move once.

## Interaction model

No control changes. **Small-screen behavior:** same.

## Documentation

None.

## Effort

M

## Testing

- Unit: the expiry date in a timezone west of UTC, for both providers.
- `e2e/gist-share.e2e.js`, `gist-save-as.e2e.js` and `gitlab-share.e2e.js` unchanged and green, three viewports, all
  three engines (IndexedDB).
- **Acceptance scenarios:** 30. **Closed findings to re-run:** `io-017`, `io-044`, `io-045`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
