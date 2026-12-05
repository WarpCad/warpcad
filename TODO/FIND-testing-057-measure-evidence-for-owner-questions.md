---
title: Settle or inform the owner questions that turn on a measurement
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from an owner-queue read at the owner's request
depends: []
status: open
---

## Problem

Several `TODO/OWNER.md` questions ask the owner to judge a number or a picture that has not been taken.

## Affected files

- `TODO/OWNER.md`, `TODO/VERIFY.md`
- New `TODO/FIND-…` files for any failure

## Proposed fix

Run after `testing-056`, and skip anything it closed.

| Item | Measurement |
|---|---|
| Q16, Q17 | A fresh reader looks at the pictures in `TODO/owner-media/`; record the verdict beside each question |
| Q49 | The merge section's share of several real project files, against `data-012`'s earlier 34 to 43 % |
| Q51 | The Help precache's size on a current build, and what narrowing the globs would save |
| Q92 | The size of the boolean bounding-box sliver on the cases the question names |
| Q93 | The guard margins in `snap-align-operation.e2e.js`; this is a test-only choice, so take the recommendation if the numbers support it |

Add the result to each question's **Background**. Close a question only when the measurement leaves nothing to decide,
or when it is purely a test-engineering choice.

## Effort

M

## Testing

Every item listed is settled, moved or annotated with dated evidence; `npm run roadmap:check` and `npm run spdx` pass.
No acceptance scenario is affected (no product change in this task).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
