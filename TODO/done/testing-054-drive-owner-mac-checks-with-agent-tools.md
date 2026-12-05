---
title: Drive the owner Mac checks that Playwright, safaridriver, claude -p and curl can settle
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from an owner-queue read at the owner's request
depends: []
status: done
---

> **What shipped (2026-12-05).** Five items left the owner queue: M6, M12, M24 and E6 passed; M9 failed and is filed as
> `ui-170`. Seven stay with a dated line saying what was seen: M2 (headless `claude -p` does not expand an `@` resource
> mention), M8 and M23 (`safaridriver` still cannot open a session; M23's geometry passed in Playwright and its text now
> says view cube), M16 (the DMG step again timed out on Finder, `-1712`), and I14 to I16 (turning access on takes a click
> in the native window and the macOS firewall is on; only loopback tests ran). Also filed: `ui-169`, the header's History
> label spilling out of its button at 641 to about 800 px.

## Problem

`TODO/OWNER.md` holds checks that were filed for the owner but have a mechanical pass condition, or a judgement a
fresh reader can give from a picture. They were found by reading the whole queue on 2026-12-05.

## Affected files

- `TODO/OWNER.md`, `TODO/VERIFY.md`
- New `TODO/FIND-…` files for any failure

## Proposed fix

Drive each item below. Never use an API key: model runs are `claude -p` on the subscription.

| Item | Route |
|---|---|
| M2, M6 | `claude -p --model haiku` with the `warpcad` MCP server on a scratch project file: attach `warpcad://guide`, list and run the prompts. If headless mode cannot show an item, leave it and say why |
| M8 | Desktop Safari through safaridriver (OWNER.md U3 is done): the Connect sheet's WebKit note |
| M9 | Screenshot of a selected body's Transform section, judged by a fresh reader who is not told which fields are read-only |
| M12 | Playwright drive at 1440x900: where a box-select can start under the Operations toolbar; measure the dead zone |
| M16 | `npm run mac:build` in `../warpcad-native`. If macOS asks for Finder control, stop and leave the item |
| M23 | safaridriver at about 720 px wide: the Combine pop-out against the orientation triad, and the outside click |
| M24 | A throttled load in Chromium, Firefox and WebKit, with frames captured from navigation to first UI |
| E6 | A comma-decimal locale in all three engines: typing `2,5` into Radius, Offset and Size X. The device item stays if only a real keyboard can show it |
| I14, I15, I16 | The Mac shell (`npm run mac:dev`): `curl` against the LAN address from this Mac, for the status codes each item names |

A check that passes: its VERIFY.md row becomes `OK` with the date, engine and evidence, and the OWNER.md item moves to
**Answered**. A failure files a finding. One that cannot be settled stays, with a line saying what was seen. Never
drive the owner's own browser profile, and never write to real GitHub.

## Effort

M

## Testing

Every item listed is settled, moved or annotated with dated evidence; `npm run roadmap:check` and `npm run spdx` pass.
No acceptance scenario is affected (no product change in this task).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
