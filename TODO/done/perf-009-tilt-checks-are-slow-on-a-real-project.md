---
title: Tilt checks take 40–150 ms and a sweep 17–40 s on the owner's Pi case
category: perf
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed by core-114
depends: []
status: done
---

> **Closed 2026-12-14: the exact check is fixed; the quick check still misses its target.** Each fixed part is now
> intersected with its own piece of the moving body instead of the whole clipped body. In headless Chromium with the real
> worker on the owner's project, all eight bodies shown, the exact check went from 125–138 ms to 36–39 ms at the median and
> from 171–177 ms to 50–56 ms at p95 (target under 150 ms); with only the Pi shown, 29–40 ms became 2–4 ms. Answers are
> unchanged over 52 exact checks on that project, and over 960 before-and-after checks on random multi-part scenes. The quick
> check is 28–30 ms at the median and 35–40 ms at p95 with all bodies shown (target under 30 ms; 7–14 ms at p95 with only
> the Pi), and the sweep is still 27–30 s with all bodies shown, 2.6–4.3 s with the Pi alone. The quick-check remainder is
> [`perf-010`](../DEFER-perf-010-quick-tilt-check-over-30-ms-with-every-body-shown.md), deferred (OWNER.md Q207). Full
> numbers: [`bench/results/2026-12-13-perf-009.md`](../../bench/results/2026-12-13-perf-009.md).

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

**Measured again by `ui-177` (2026-12-13), in Chromium with the real worker** on the same project
(a Pi 4; only the Pi and the Pi case shown, about the far bottom edge): first answer 96 ms after the
edge tap, a quick check back 62 ms after the thumb stopped while the sweep ran and 3 ms after it,
a ±45° sweep in 4.5 s, frames 16.7 ms median and 16.8 ms worst while dragging, no long tasks. The
sweep now goes to the worker in requests of about 60 ms. The Node figures above overstate what a
person sees; re-measure in the browser before spending on this, and measure with more bodies shown.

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
