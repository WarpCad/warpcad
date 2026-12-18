---
title: Opening another project keeps the previous project's Save file and repository auto-push
category: io
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-18 as proposed, with these particulars.** `openText` now routes through one `replaceProject`; `openText` drops the Save file handle and the watched file, while the disk dialog's Reload keeps them (it re-reads the same file). `persistence.projectReplaced` counts replacing loads so the hosted store reacts without a new dependency. The hosted store records the project id it adopted or last wrote (`adoptedProject`, saved with the connection); `onProjectReplaced` pauses auto-push with the note "Another project opened — auto-push paused until you Save to or Load from the repository" (File menu: "Auto-push paused — another project"), and `writeOnce` refuses a different project as a conflict. A connection stored before the id was recorded checks the repository file on its first write. The Replace dialog says "Auto-push to owner/repo will pause." The native app's `appFile` was not driven (still a hypothesis).

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`persistence.openText` replaces the document but keeps two write targets that belong to the project it replaced. Only
**File ▾ → New** drops them (`ui-054`); every other whole-document load does not.

1. **The local file.** With `my-design.warpcad` open through the File System Access API (Chromium desktop), a share or
   gist link pasted into the same tab and **Make my own copy to edit → Replace** loads the shared project. The next
   Ctrl/Cmd+S writes the shared project over `my-design.warpcad`, with no picker. The Replace dialog says "Save or
   download yours first", which the person did, into the very file that is then overwritten. A local file has no history.
   **Load from repository** (`hosted.js:550`) takes the same path.
2. **The repository.** With a repository connected and Auto-push on, any load that is not New (File → Open, the shared
   copy, a restored autosave of another project) moves `documentStore.version`, the watcher calls
   `pusher.notifyMutation()`, and about 30 s later a `WarpCad: auto-push …` commit replaces the repository's project file
   with the other project. No prompt, and the Replace dialog does not mention the repository. `writeOnce` checks only
   `adopted`, never that the open project is the one that was adopted.

- **Attacker:** anyone who sends a link or a file; it also happens in honest use. **Entry point:** opening it while a file
  handle or an auto-pushing repository is live. **Impact:** the person's own file or repository file is replaced by
  someone else's project. The repository copy is recoverable from git history (a public repository serves the other
  model meanwhile); the local file is not.

Confirmed 2026-12-18 with the real stores over fakes (scratch scripts, not committed): after `openText` of another
project the repository received a second write whose file held the other project's ids, and `saveFile()` returned
`{ ok: true, mode: 'native', name: 'my-design.warpcad' }` with no second picker. Not driven in a browser. The native
app's `appFile` is on the same path: a hypothesis, not run.

## Affected files

- `src/stores/persistence.js:862-883` (`openText`: neither `forgetHandle()` nor `forgetDisk()`), `:1004-1016`
  (`newProject`, which does both, and whose comment states the intent)
- `src/stores/hosted.js:288-304` (`writeOnce`), `:479-491` (`detachForNewProject`, called only from
  `src/stores/fileMenu.js:415-419`), `:674-686` (the watcher)
- `src/stores/fileMenu.js:484`, `src/stores/hosted.js:550` (callers of `openText`)
- `src/storage/fileSystem.js:391` (writes in place)

## Proposed fix

One rule: a load that changes which project is open drops every write target of the old one, unless the caller adopts
a target straight after (`openPicked` adopts the picked file; hosted Load adopts the repository file).

- In `openText`, call `deps.files.forgetHandle()` and `forgetDisk()`. `openPicked` keeps re-adopting after it.
- Have the hosted store remember the project id it adopted or last pushed. On a load whose project id differs, do what
  `detachForNewProject` does (drop `lastSha`, pause auto-push with the visible note). In `writeOnce`, refuse down the
  existing conflict path when the open project's id is not the adopted one, so an explicit Save is covered too.
- Say so in the Replace dialog when a repository is connected ("Auto-push to owner/repo will pause").

## Effort

M

## Testing

- Unit: `persistence.spec.js` (after `openText`, `saveFile` asks where; after `openPicked` it does not);
  `hosted.spec.js` (Open of another project id pauses auto-push and writes nothing; Open of the same project id keeps
  pushing; explicit Save of a different project is refused as a conflict).
- E2E at `/`: extend `e2e/hosted-persistence.e2e.js` (mocked GitHub) with "open another project, wait out the debounce,
  no PUT", and `e2e/share-link.e2e.js` with "copy replaces, Save asks where" on Chromium (File System Access is Chromium
  only; the other engines download). All three engines for the hosted case, laptop viewport plus one phone.
- **Acceptance scenarios:** 8, 10, 29, 30. **Closed findings to re-run:** `ui-054`, `io-011`.
- **Documentation:** `docs/save-load.md`, one sentence under opening a shared copy and one under Auto-push. No new control.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
