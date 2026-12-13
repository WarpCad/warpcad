---
title: "Open it to edit" on your own link marks the gist or snippet one change behind
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table
depends: [io-045]
status: done
---

> **Shipped:** the suspected cause held. `WarpDocument.mergeFrom` moves the document's version whatever a merge
> brings, and the chip counts versions. The core keeps doing that (autosave and restore tokens rely on it);
> `stores/persistence.js` now leaves the count alone when a merge leaves the project file byte for byte as it was,
> which covers **Open it to edit**, **Merge file…** and a change to the open file on disk. A merge that does bring
> something in is still counted, filed as `io-051`.

> Filed 2026-12-05 by `io-045`'s Step 6 drive. The gist half reproduces on a build of `b9dd5d95`, before `io-045`;
> the snippet half inherits it.

## Problem

Publish a project to a gist (or save it as a snippet) and wait: the save chip reads *Saved to gist · 14:05*. Paste
the project's own short link into the address bar and tap **Open it to edit**. Nothing differs, and the app says the
copy *has nothing this project doesn't already have*, yet once that notice goes the chip reads *Gist: 1 change not
saved* (*Snippet: 1 change not saved*). A person is told their remote copy is behind when it is not.

**Reproduced** 2026-12-05 on Chromium at 1440x900, production builds, fake APIs with sentinel tokens.

Likely cause, read and not proven: the chip counts document versions since the last write
(`stores/persistence.js`, `gistBehind`), and the round trip through the Shared view and `mergeText` moves the
version although no step changed (`openOwnToEdit` in `stores/remoteShare.js`).

## Affected files

- `src/stores/persistence.js` (`gistBehind`), possibly `src/stores/remoteShare.js`
- `e2e/gist-share.e2e.js`, `e2e/gitlab-share.e2e.js`

## Proposed fix

Find what moves the version, then keep the chip on *Saved to …* when a merge brings in nothing, without hiding a
real unsaved change made before the link was opened.

## Effort

S.

## Testing

Unit: after a no-op merge the chip text is unchanged; with an unsaved edit before it, the chip still counts it.
E2E: publish, open the own link, **Open it to edit**, assert the chip, for a gist and a snippet; all three engines
through the rotating pair.

**Acceptance scenarios:** 30 (step 7). **Closed findings to re-run:** `io-019`, `io-021`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
