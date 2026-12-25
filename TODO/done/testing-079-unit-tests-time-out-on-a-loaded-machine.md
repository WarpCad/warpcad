---
title: Three unit specs time out when the Mac is busy
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-25 (found landing ui-214)
depends: []
status: done
---

**Closed 2026-12-25:** filed as `testing-078` in lane a3 while main closed another finding under that number (the lane specs' 30 s limits and a thin-walled box half the size, `done/testing-078`), so this is `testing-079`. That landing covered the landing cases and the `perf-012` case here. What was left is the docs' bracket in `src/ai/tools/lighten.spec.js`: it takes 21.5 s by itself on a busy Mac against the file's 60 s, and now has its own 180 s limit. No mesh, worker count or assertion changed.

## Problem

The landing run of `ui-214` (`npm run test:unit`, 15,194 tests, other lanes working) failed 10 tests, all with
`TestTimeoutError`, none with a wrong value:

- `scripts/agents/landing.spec.js`, "a crash at every step of land finish", 8 of the 10 steps, at the 5 s default;
- `src/ai/tools/lighten.spec.js`, "the docs’ bracket at the default cells" (`core-153`), at 60 s;
- `src/core/analysis/fem/solveModal.spec.js`, the thin-walled box (`perf-012`), at 120 s.

Run by themselves straight afterwards (`npx vitest run` on the three files, load average still 12 to 16 on 14 CPUs)
all 120 tests passed; the landing cases took 2.1 to 3.4 s each, close enough to 5 s that a busy machine passes it.
`lane.mjs land check` counts each as a new failure, so a lane holding the landing turn has to run the suite again
while the others wait.

## Affected files

- `scripts/agents/landing.spec.js`, `src/ai/tools/lighten.spec.js`, `src/core/analysis/fem/solveModal.spec.js`
- `vitest.config.js`

## Proposed fix

Make each of the three independent of load: give the landing cases a time limit that fits their git work, and either
shrink the two numerical cases or run them in a project with fewer workers. No assertion changes.

## Effort

S

## Testing

- **Unit:** the full suite, twice, while another heavy job runs: no timeouts.
- **Acceptance scenarios this could break:** none; only tests change.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
