---
title: "Lighten's pocket layout still turns on tiny differences in the load or the part"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (the half of core-169 left open)
depends: [core-169]
status: open
---

## Problem

**Waits on the owner: `TODO/OWNER.md` Q329.** Not in the runner's queue until it is answered.

`core-169` made every browser engine give the same layout. It did not make the layout steady: a load turned by 1e-9 of its
size can still give other pockets and another verdict. On the `choose` parts (`bench/lighten-spread.mjs`, Node, seven
tilts) the pockets' stress over the mesh's spreads by 21.4 points on long-z, 68.4 on slab-edge, 6.6 on held-out-push and
30.7 on corner; 21 of 28 runs land.

**Cause, found 2026-12-27.** The optimality-criteria update overshoots once the penalty has climbed: on held-out-push at
step 40, 49 % of the densities reversed direction from one step to the next, and a difference of 1e-9 grows into another
layout.

## What was tried

Five candidates, measured under a rule fixed first. Tables: `docs/decisions/3d-print-analysis.md`, "The second attempt".

- A move limit for each density (candidate 2: times 0.7 after the density turned back, times 1.2 after it went on, held
  between 0.005 and 0.05) won on `choose`: mean spread 31.8 to 9.9, 21 to 26 of 28 landing.
- On `confirm` it was steadier (mean spread 14.5 to 1.0, 34 to 35 of 35 landing) and failed one clause: push-45's median
  rose from -29.4 to -25.2 %, and no part may rise more than 2 points. So nothing was kept.
- It took 21 % longer over `choose` in total, and 37 % longer on the two-axis part (162.3 to 222.5 s).

## Affected files

- `src/core/analysis/topopt/` (`simp.js`, `cuts.js`, `columns.js`), their specs
- `bench/lighten-spread.mjs`

## Proposed fix

Depends on Q329.

- **If the rule is relaxed** for parts whose median stays well under the mesh: write the new clause into the bench header
  and fix it before any run. `confirm` is used up, so add new held-out parts first. Then retest candidate 2, and candidate 4
  (2 with the exponent min(0.5, 1/(1+p)), p the penalty: `choose` mean spread 1.0, 28 of 28, failed on held-out-push by
  6.2 points). Time the two-axis case separately.
- **If the rule stays**, close this finding.

Keep the loop on `topopt/sameMaths.js`: `**`, `Math.tanh`, `log`, `hypot` and `cbrt` differ by engine.

### Candidate 2's source change

**Rejected under the rule. It never ran under Vitest in its final form or in a browser.** Its spec changes are not kept
here: three existing cases broke (the `core-167` and `core-169` bit-identity cases, whose [24, 6, 12] slab splits in two at
40 steps, and the phase-order case in `asPockets.spec.js`).

```diff
diff --git a/src/core/analysis/topopt/cuts.js b/src/core/analysis/topopt/cuts.js
index c095223f..ccf5884d 100644
--- a/src/core/analysis/topopt/cuts.js
+++ b/src/core/analysis/topopt/cuts.js
@@ -22,6 +22,12 @@
  * - **The stress as well as the stiffness** ({@link createStressNorm}). A short neck hardly bends the part, so
  *   stiffness alone does not see it.
  *
+ * ## What keeps it steady
+ *
+ * The optimality criteria overshoot once the penalty has climbed: half the densities went up one iteration and down the
+ * next, at the move limit, and a load turned by 1e-9 grew into another layout. So each density has a limit of its own, which
+ * shrinks when it turns back and grows when it goes on ({@link fitSteps}, `TODO/FIND-core-182`).
+ *
  * Optimising a thinner outline beside the drawn one (the robust formulation of the projection's paper) did
  * not help, with either order of the filters. The figures are in the decision, and so is a block where a joint
  * is still over-stressed: whoever uses the outline must solve the part it makes and compare.
@@ -50,6 +56,12 @@ export const CUT_SETTINGS = Object.freeze({
   iterations: 200,
   /** The most a design density moves in an iteration. */
   moveLimit: 0.05,
+  /** What a density's own limit is multiplied by when it has turned back ({@link fitSteps}). */
+  stepShrink: 0.7,
+  /** And when it goes on the same way. */
+  stepGrow: 1.2,
+  /** The least that limit gets. */
+  leastMove: 0.005,
   /** The penalty at the end; it climbs from 1 (a convex problem) over the first 40 % of the run. */
   penalty: 4,
   /** The projection's last sharpness; it doubles from 2 every tenth of the run, from half way. */
@@ -78,6 +90,22 @@ export function cutSchedule(iteration, iterations, lastPenalty) {
   return { penalty, beta: doublings < 0 ? 1 : Math.min(CUT_SETTINGS.maxBeta, 2 ** (1 + doublings)) }
 }
 
+/**
+ * Fit each density's move limit to its last two moves: less where it turned back, more where it went on.
+ *
+ * @param {Float64Array} limit One a density; changed in place.
+ * @param {Float64Array} move The last iteration's.
+ * @param {Float64Array} before The one before's.
+ */
+export function fitSteps(limit, move, before) {
+  const { moveLimit, stepShrink, stepGrow, leastMove } = CUT_SETTINGS
+  for (let e = 0; e < limit.length; e++) {
+    const way = move[e] * before[e]
+    if (way < 0) limit[e] = Math.max(leastMove, limit[e] * stepShrink)
+    else if (way > 0) limit[e] = Math.min(moveLimit, limit[e] * stepGrow)
+  }
+}
+
 /**
  * The fewest iterations a layout can settle in: it may only once the projection is at its sharpest.
  *
diff --git a/src/core/analysis/topopt/simp.js b/src/core/analysis/topopt/simp.js
index af73d265..bda0663b 100644
--- a/src/core/analysis/topopt/simp.js
+++ b/src/core/analysis/topopt/simp.js
@@ -52,7 +52,7 @@
  * ## Straight cuts
  *
  * With {@link TopologyProblem.cutAxis} the layout is held to cuts that go straight through along one axis
- * (`./cuts.js`): the same loop runs on one layer of the body, with a projection, smaller steps and the
+ * (`./cuts.js`): the same loop runs on one layer of the body, with a projection, smaller steps fitted to each density and the
  * stress weighed in, and the solution carries the {@link CutOutline} as well. With {@link TopologyProblem.cutAxes} it is
  * held to cuts along two axes (`./columns.js`): the same settings, on the whole body. Without either nothing here changes.
  *
@@ -82,7 +82,7 @@ import { solveStatic } from '../fem/solveStatic.js'
 import { solvePcg } from '../linalg/pcg.js'
 import { createVoxelGrid, islandsOf } from '../mesh/grid.js'
 import { columnsOf, createProductField, outlineOfColumns } from './columns.js'
-import { CUT_SETTINGS, createStressNorm, cutSchedule, outlineOf, slabOfCut } from './cuts.js'
+import { CUT_SETTINGS, createStressNorm, cutSchedule, fitSteps, outlineOf, slabOfCut } from './cuts.js'
 import { extractSurface } from './extract.js'
 import {
   MAX_OVERHANG_DEG,
@@ -536,6 +536,10 @@ async function optimiseGrid(problem, options, cut) {
   const x = new Float64Array(size)
   for (let e = 0; e < size; e++) x[e] = still[e] === 1 ? 1 : start
   const xnew = new Float64Array(size)
+  /** The most each density may move, and its last two moves. */
+  const limit = new Float64Array(size).fill(moveLimit)
+  const move = new Float64Array(size)
+  const moveBefore = new Float64Array(size)
   const history = new Float64Array(maxIterations)
   const target = fraction * elements
   const stressWeight = cut ? (options.stressWeight ?? CUT_SETTINGS.stressWeight) : 0
@@ -622,6 +626,7 @@ async function optimiseGrid(problem, options, cut) {
     if (!(dcScale > 0)) dcScale = 1
     const dvFloor = 1e-9 * (dvScale > 0 ? dvScale : 1)
 
+    if (cut) fitSteps(limit, move, moveBefore)
     // Optimality criteria: bisect the multiplier until the physical volume meets the target.
     let l1 = 0
     let l2 = 1e9
@@ -633,13 +638,17 @@ async function optimiseGrid(problem, options, cut) {
           continue
         }
         const ratio = Math.max(0, -dc[e] / dcScale) / Math.max(dv[e], dvFloor) / lmid
-        xnew[e] = Math.max(0, x[e] - moveLimit, Math.min(1, x[e] + moveLimit, x[e] * Math.sqrt(ratio)))
+        xnew[e] = Math.max(0, x[e] - limit[e], Math.min(1, x[e] + limit[e], x[e] * Math.sqrt(ratio)))
       }
       if (physical(xnew) > target) l1 = lmid
       else l2 = lmid
     }
     let change = 0
-    for (let e = 0; e < size; e++) change = Math.max(change, Math.abs(xnew[e] - x[e]))
+    moveBefore.set(move)
+    for (let e = 0; e < size; e++) {
+      move[e] = xnew[e] - x[e]
+      change = Math.max(change, Math.abs(move[e]))
+    }
     x.set(xnew)
     iterations += 1
     let volume = 0
```

## Effort

L

## Testing

- **Unit:** `cuts.spec.js`'s "a load turned by 1e-9" case holds its bound, or a tighter one. A case for the step-fitting
  function, and new fixtures for the three cases above.
- **E2E spec:** none new; `e2e/analysis-panel.e2e.js`'s Lighten tests stay green on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
