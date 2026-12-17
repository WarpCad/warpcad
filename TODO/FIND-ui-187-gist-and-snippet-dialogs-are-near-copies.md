---
title: The GitHub and GitLab connect dialogs and their stores are near copies
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: [ui-185]
status: open
---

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
