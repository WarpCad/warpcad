---
title: Lighten can refuse pockets when the fit's nearest volume is a quarter percent off the target
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-25 (seen in Node after core-167)
depends: [core-167]
status: done
---

**Shipped 2026-12-26.** Where the fit would refuse for `volume`, it now searches once more with only the pockets there
were at the last level that left too much, which widen slightly. No tolerance or constant changed: widening the 0.2 %
was measured and rejected, as were a finer simplify tolerance and holding the number of pockets. **This rarely changes
the final answer.** The new reproducer (30 × 15 × 15 mm, 0.54 % off) passes the fit and is then refused by the stress
gate, 15.6 % over the mesh, so it still gets the mesh, with a truer reason. Record:
`docs/decisions/3d-print-analysis.md`, "The volume that steps past the target".

## Problem

In Node, `core-167` made one test part lose its pockets. `held-out-push` (a 50 × 20 × 30 mm block held at −X with that
face kept, 222.411 N on +X toward (−100, 0, −150), 40 %, PLA, printed as it sits) got 9 pockets at 5.0 % over the mesh
before, and now gets the mesh: *"no set of straight pockets comes out at this mass"*. The outline fit picks a level of
the density to trace; the volume it traces jumps between levels, and the nearest it reaches is 11,841 mm³ against
11,871 mm³ wanted, 0.25 % off where 0.2 % is allowed (`topopt/pockets.js`, `fitPockets`).

**The built app does not show it** (2026-12-25, one run each): the same part gets 8 pockets in Chromium (2.3 % under the
mesh), 9 in WebKit (3.5 % over) and 9 in Firefox (3.8 % over). The old build in Chromium gave 9 at 3.7 %. So the fit can
refuse a part over a very small jump, and which part and which engine meets it is chance.

The layout changed only by rounding. Six other rounding steps of the unit loads would have landed this part in Node;
`core-167` kept 2⁻³², fixed before any result, because choosing a step to rescue one part would be tuning.

**Since `core-169` (2026-12-26) no kept part shows it.** The optimiser's arithmetic changed, and `held-out-push` lands
pockets in Node and in all three engines (7 of 7 tilts in `bench/lighten-spread.mjs`). That is another draw, not a fix: the
fit is unchanged. The task needs another reproducer (search tilts and parts for the refusal before changing anything).

## Affected files

- `src/core/analysis/topopt/pockets.js`, its spec

## Proposed fix

When no level comes within the tolerance, close the last gap another way (offset one outline, or move the simplify
tolerance) before refusing. Widening the 0.2 % alone is the smaller change; either way the reported mass is already the
part's own.

## Effort

S

## Testing

- **Unit:** a reproducer found for this task lands pockets in Node; a case whose volume is far off is still refused with the same code.
- **E2E spec:** none new; `e2e/analysis-panel.e2e.js`'s Lighten tests stay green on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
