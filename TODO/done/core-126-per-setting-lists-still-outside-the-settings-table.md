---
title: Three per-setting lists are still hand-wired outside the settings table
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from `core-124`
depends: []
status: done
---

> **What shipped (2026-12-18).** Three columns on `DOCUMENT_SETTINGS`: `undoneByMergeUndo`, `savedByTheSave` and `words`. `planMergeUndo` and `applyMergeUndo` (`src/core/mergeUndo.js`), `describeMerge` (`src/stores/merge.js`) and `sameButForSaveField` (`src/stores/persistence.js`) walk the table. Every answer is kept (Undo merge still leaves the gist and snippet; the save still writes both itself). **The snippet's missing words were an omission:** `39efca53` (io-045) never touched `src/stores/merge.js`, and io-045's file does not mention the merge line, so a snippet-only merge said "has nothing this project doesn't already have"; it now says "Merged the GitLab snippet link from ...". Whether Undo merge should take back the gist and snippet is a product question: OWNER.md Q225 (recommendation: keep).

> Filed 2026-12-18 by `core-124`, which put the document settings in one table (`src/core/documentSettings.js`).

## Problem

Three lists still name settings one by one, so a new row in the table does not reach them:

- `planMergeUndo` (`src/core/mergeUndo.js`, about `:202-228`) has its own `if` per setting for what Undo merge and Undo
  AI turn put back. It leaves out the gist and the snippet, probably on purpose (they record an external fact, which an
  undo cannot take back), but nothing says so, and a new setting is silently left out too. A column on the table such as
  `undoneByMergeUndo` would absorb it. Whether those two should be undone is a product question; the column keeps today's
  answer.
- `REGISTER_WORDS` (`src/stores/merge.js:71`) words each changed register for the "Merged …" line. It has no `snippet`
  entry, so a merge that changes only the snippet says "has nothing this project doesn't already have". The `gist` entry
  carries a `TODO/io-017` comment and the snippet has none, and `io-045` does not mention it, so this looks like an
  omission, not a decision. Investigate, then add the entry or write down why not. A `words` field on the table would
  make the omission impossible.
- `sameButForSaveField` (`src/stores/persistence.js:535`) names the gist and the snippet as the fields a save writes
  itself. A `savedByTheSave` flag on the table would do the same.

## Affected files

- `src/core/documentSettings.js`, `src/core/mergeUndo.js`, `src/stores/merge.js`, `src/stores/persistence.js`, and the
  specs of each

## Proposed fix

Add the three columns, make the three places walk the table, and keep every current answer except the snippet's missing
words. Extend `documentSettings.spec.js` so a row without a value for each column fails.

## Interaction model

n/a: no control is added or changed. The one visible change is the merge line for a snippet-only merge.

## Documentation

None.

## Effort

S

## Testing

Unit: a merge that changes only the snippet is described; Undo merge puts back exactly the settings it did before. No e2e.

**Acceptance scenarios:** 10, 22. **Closed findings to re-run:** `data-010`, `io-045`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
