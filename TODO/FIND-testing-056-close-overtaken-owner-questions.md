---
title: Close the owner questions that later work has overtaken
category: testing
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from an owner-queue read at the owner's request
depends: []
status: open
---

## Problem

`TODO/OWNER.md` §2 holds about 150 questions, some older than the work that settled them. Seen on 2026-12-05:
Q96, Q97 and Q98 ask whether to keep splits whose follow-ups (`ui-145`, `docs-038`, `ui-146`) are now closed; Q151 asks
whether `core-091` should run next, and it is closed; Q140 asks about parked gear work of which `ui-058` and `core-062`
are closed. Each one costs the owner a minute and can no longer change anything.

## Affected files

- `TODO/OWNER.md`, `TODO/VERIFY.md`
- New `TODO/FIND-…` files for any failure

## Proposed fix

Read every question in §2 against `TODO/done/`, the current source and the running app. Where later work or a
recorded owner decision has already settled it, move it to **Answered** as `Not asked: overtaken` with the evidence (task
id, commit or `file:line`), and update its VERIFY.md row. Where it is only partly overtaken, rewrite the question to what
is still open. Where the app no longer behaves as the question says, correct the text. **Never answer a live product or
taste question**: those stay for the owner. Update the counts in *At a glance* and the group headings.

## Effort

M

## Testing

Every item listed is settled, moved or annotated with dated evidence; `npm run roadmap:check` and `npm run spdx` pass.
No acceptance scenario is affected (no product change in this task).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
