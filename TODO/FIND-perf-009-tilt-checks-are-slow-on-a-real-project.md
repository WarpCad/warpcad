---
title: Tilt checks take 40–150 ms and a sweep 17–40 s on the owner's Pi case
category: perf
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed by core-114
depends: []
status: open
---

## Problem

`core-114`'s targets are a quick check under 30 ms and an exact check under 150 ms in Chromium. On the
test fixture the engine is far inside them. On the owner's real `~/src/jscad/picam-touch/picam-touch.warpcad`
(Pi case against the Pi 4, measured in Node without a worker on the reference laptop, 2026-12-06) it is not:

| Check | Measured |
|---|---|
| Prepare | about 430 ms |
| Quick check at 12° | 41–152 ms |
| Sweep over 0–45° (270–390 samples) | 17–40 s, longer with `includeHidden` |

`ui-177`'s slider calls the quick check per drag event, so 40–150 ms is a visible stutter, and a 17–40 s
sweep for tick marks is too long to wait for.

## Proposed fix

Profile first (`.claude/prompts/perf-benchmark.md`, in Chromium with the real worker). Likely levers: a
cheaper per-part reject before any boolean (the case has about 150 feature edges and the Pi about 25
parts), clipping the Pi's parts once per preparation as well as the moving body, a coarse-to-fine sweep that
bisects only where a coarse sample changes state (the 0.2 mm step is the no-tunnelling guarantee, so keep it
for thin features only), and skipping parts whose box never meets the swept box.

## Affected files

- `src/core/kernel/tilt.js`, `src/core/tilt.js`

## Effort

M

## Testing

- **Perf** — before and after on `picam-touch.warpcad` (local only, never copied into the repository),
  and the fixture's results unchanged in `src/core/tilt.spec.js` (including the no-tunnelling test).
- **Acceptance** — none beyond what `core-114` re-ran.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
