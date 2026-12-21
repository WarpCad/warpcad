---
title: Open it to edit and Make a copy on your own link rebuild the project on the main thread
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-20 from `core-129`
depends: []
status: done
---

> Filed by `core-129`, which seeded the visitor's **Make my own copy to edit** and left these two paths.

> **What shipped (2026-12-21):** as proposed. `stores/share.js` gained `foldSeeds()`, and `remoteShare.js` reads it before
> leaving the Shared view. Neither path was timed; `stores/share.spec.js` counts the kernel's booleans instead (4 to 0 for
> the copy, 5 to 1 for Open it to edit, the one being `core-129`'s merge limit: a new row over the browser's own operand).

## Problem

Every Shared view, gist and snippet links included, is built in the worker (`share.show`), and `core-129` made the
visitor's copy load from those builds. On the owner's **own** gist or snippet link the two buttons in
`src/stores/remoteShare.js` pass no seeds:

- **Make a copy** (`makeOwnCopy`) hands the copy's text to `persistence.openText`, which builds every record again on
  the main thread.
- **Open it to edit** (`openOwnToEdit`) calls `persistence.mergeText`, which folds the incoming side on the main thread.
  Rows the browser already holds are in its cache; rows new to it are not.

Impact: a heavy project the worker took seconds to build freezes the tab for about as long on either tap. The link is
the person's own, so a stranger cannot reach this. Read from the code, not timed.

## Affected files

- `src/stores/remoteShare.js`, `src/stores/share.js` (the seeds are kept beside `shared`)

## Proposed fix

Give `remoteShare.js` the Shared view's seeds: pass them as `foldSeeds` on the `sharedOpen` request in `makeOwnCopy` and
to `mergeText` in `openOwnToEdit`. Read them before `share.leave()`, which drops them.

## Effort

S

## Testing

- Unit: with a fake build worker, neither path calls the kernel for a record the worker built (`share.spec.js`'s
  `countingBooleans`), and each result equals a plain load of the same text.
- E2E: none new; `gist-share.e2e.js` and `gitlab-share.e2e.js` must stay green on all engines.
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 30. **Closed findings to re-run:** `core-129`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
