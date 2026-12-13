---
title: Bringing in a newer copy from your own gist or snippet reads as one change not saved there
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table
depends: [io-047]
status: open
---

> Filed 2026-12-13 by `io-047`'s Step 6 drive.

## Problem

Publish a project to a gist (or a public snippet). On a second device, open the project file, add a body and save to
the same gist. Back on the first device, with nothing unsaved, open the short link and tap **Open it to edit**. The
step comes in (*Merged 1 step from …*), and once that notice goes the chip reads *Gist: 1 change not saved*
(*Snippet: 1 change not saved*), although the step it counts is the one that came from the gist.

**Reproduced** 2026-12-13 on chromium 1440x900, webkit 390x844 and firefox 820x1180, production build, fake APIs
with sentinel tokens.

Not checked: whether the merged project file holds anything the remote copy lacks. **Update from gist** and the merge
that **Save to gist** runs first may read the same way, or may not.

## Affected files

- `src/stores/persistence.js` (`countingOnlyChanges`, `gistBehind`), `src/stores/remoteShare.js`
- `e2e/gist-share.e2e.js`, `e2e/gitlab-share.e2e.js`

## Proposed fix

When a merge of the remote copy starts level with it and ends with the same content as that copy, keep the chip on
*Saved to …*. With something unsaved before the merge, keep counting it.

## Effort

S.

## Testing

Unit: merge a newer copy from the gist while level (chip stays *Saved to gist*) and with an unsaved step (that step is
still counted). A **Merge file…** of a file that is not the gist's copy is still counted. E2E: two devices, then
**Open it to edit**, for a gist and a snippet; all three engines through the rotating pair.

**Acceptance scenarios:** 30 (steps 7 and 10). **Closed findings to re-run:** `io-019`, `io-047`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
