---
title: A published gist lists the STL before the README, so the prompts are the second file
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table
depends: [io-043, io-048]
status: done
---

> Filed 2026-12-11 from the owner's report on gist `63af82a0f8abdbf1c6e6cc7cc13a9bfb`, saved from the native app.

> **What shipped (2026-12-11):** option 1. `bodyStlExtras(bodies, taken, projectStem)` names each generated STL `<stem>_<body>.stl`; `planExtras` takes the stem from the reserved project file. Agent-staged files keep their names. Old gists rename on their next Update through the README's Files line. Recorded in `docs/decisions/gist-storage.md` and `docs/sharing.md`. E2E ran on webkit-laptop + chromium-phone only (a gist has no WebGL path).

## Problem

Publish a project with **Include STL files** ticked. On github.com the gist lists `subtract-1.stl` first and
`toy-tugboat-sonnet.md` (the README with the prompts) second, `toy-tugboat-sonnet.warpcad` third. A reader lands on a
229 KB mesh instead of the brief, and GitHub titles a gist by its first file, so the gist is titled `subtract-1.stl`.

**Cause (confirmed with `gh api gists/<id>`).** WarpCad cannot set an order: GitHub returns and renders a gist's
files sorted by file name, byte for byte. The README is `<project>.md` (`io-043`), the STL is the body's name
(`subtract-1.stl`), and `s` sorts before `t`. Any STL or note whose name sorts below the project's name wins first
place. `io-043` fixed the *title* by leaving `README.md`'s capital `R` behind; this is the same trap from the other side.

## Is order controllable? Yes, through names only

The order is the sort of the names, so the fix is to choose names that keep the README first:

1. **Prefix generated STLs and notes with the project stem**, joined by a character above `.` in ASCII (`_`):
   `toy-tugboat-sonnet_subtract-1.stl`. Byte order then gives `<stem>.md`, `<stem>.warpcad`, `<stem>_...`.
   (`-` would not work: `-` sorts before `.`, so `<stem>-x.stl` precedes `<stem>.md`.)
2. Alternatively name the README so it sorts before everything (a leading character below `0`-`9`, `a`-`z`), at the
   cost of the gist title no longer being the plain project name `io-043` wanted. Recommended: option 1.

Decide which in the task, record it in `docs/decisions/gist-storage.md` (the `io-043` section), and keep the rename
rule: gists already published keep their old names until their next Update, nothing is rewritten in the background.

## Affected files

- `src/core/gistExtras.js` (the staged-file naming near `GIST_EXTRA_EXTENSIONS`, and the collision loop that adds `-2`, `-3`)
- `src/core/gistReadme.js` (`gistReadmeFileName`) if option 2
- `src/composables/useGistPublish.js`, `src/stores/remoteShare.js` (the write; GitLab snippets keep the order you give them, so check they still match)
- `docs/decisions/gist-storage.md`, the Share sheet help page in `docs/`

## Proposed fix

Name every generated extra so it sorts after the README and the project file. Update the README's **Files** line and
the load path (`readGist`'s lookup of `<stem>-readme.md`, `<stem>.md`, `README.md`) so an old gist with a plain-named
STL still opens, and an Update of an old gist renames its STL the same way the README rename works (new file written,
old set to `null`, first write only).

## Effort

S.

## Testing

Unit: a pure `sortedGistFileNames` check that, for projects named `a`, `toy-tugboat-sonnet`, `z` and bodies named
`subtract-1`, `a`, `Z`, the README is first and the project file second under plain byte order; an old-name gist
loads and its next Update renames the STL.
E2E: extend `e2e/gist-share.e2e.js` with a fake gist API that returns files sorted by name, publish with STL on, assert
the README is first. Chromium only (no WebGL path); all three viewports not needed.
Reproduction to re-run: the gist above (publish, read `gh api gists/<id>` keys in order).

**Acceptance scenarios:** 30. **Closed findings to re-run:** `io-043`, `io-048`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
