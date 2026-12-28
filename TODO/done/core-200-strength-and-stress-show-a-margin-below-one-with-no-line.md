---
title: "Strength check and Stress analysis show a margin below 1 with no line saying the part would break"
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found while doing core-184)
depends: [core-184]
status: done
---

**What shipped (2026-12-28).** A Strength check or Stress analysis with a margin below 1 carries one line, as the
tool's `warning`, which the card already shows outlined as an alert, in the Analyse panel and the Assistant. No
component, tool description or schema changed. It is judged on the unrounded figure, and a margin below 1 is never
written as 1. Differences from the proposal below: a Stress analysis has only the across-layer margin, so its line
speaks of the layers and names no other material or orientation; a snap fit is told to bend less or use a longer or
thinner arm; a column that buckles "would buckle"; a named alternative whose range goes below 1 says so. The line is
not repeated in `summary`, which the Assistant shows directly above the card. Not covered: a Stress analysis peak over
the plastic's strength along the layers (OWNER.md Q341); the wing card (NOTICED.md).

## Problem

`core-184` made a lightened part's margin below 1 say that the part would break at this load. The Strength check and
Stress analysis cards (`analysisCardOf` in `src/ai/analysisCard.js`, shown in the Analyse panel and in the Assistant)
list a margin below 1 like any other, with only "No safety factor, and not a pass."

## Goal

A margin below 1 is said plainly on those cards and in the two tools' answers.

## Affected files

- `src/ai/analysisCard.js`, `src/ai/tools/strength.js`, `src/ai/tools/stress.js`, their specs

## Proposed fix

Reuse `belowOne`. Write the line for a check of the part as it is: at this load the part would break; lower the load or
make the part bigger. Name each material it is true of, in the recommended print orientation. When another orientation
or material on the same card reaches 1 or more, say that in place of "make the part bigger".

## Interaction model

- **Precondition:** a finished Strength check or Stress analysis with a margin below 1.
- **Trigger:** none; it is part of the result.
- **Feedback:** the line on the card, and in the tool's answer.

## Documentation

`docs/strength-checks.md`, where the margin is explained: the line and one example.

## Testing

- **Unit:** `analysisCard.spec.js`, `strength.spec.js`, `stress.spec.js`: below 1 carries the line, 1 and above do not.
- **E2E spec:** `e2e/analysis-panel.e2e.js`, a Strength check under 1, three engines and three viewports.
- **Acceptance scenarios this could break:** 34, 35, 37, 38 (re-drive those that show a margin).

## Effort

S

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
