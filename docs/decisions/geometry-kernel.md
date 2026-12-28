# Geometry kernel: `@jscad/modeling` (JSCAD V3)

Status: **Committed**. Formalizes `Initial design.md` §2 as the Library-decision
record `CLAUDE.md`'s Library-decisions rubric requires before the Stack table's
"Geometry kernel" row can move from Open to Committed.

## Options considered

| Library | Kernel type | Bundle/runtime | Ecosystem fit here |
|---|---|---|---|
| **`@jscad/modeling`** (JSCAD V3) | Pure-JS BSP tree (same lineage as V1's `@jscad/csg`) | Pure JS, no WASM, small | **Direct migration path** from `jscad-utils`/`jscad-hardware`/`jscad-raspberrypi` — same boolean semantics, same author (`jscad`/`z3dev`), same mental model this project already has three libraries and two real reference apps built against |
| `manifold-3d` (previous attempt's pick) | WASM, manifold-mesh guaranteed-watertight booleans | WASM (~1-2MB), fast on complex booleans | Rejected last time for unrelated reasons per `PREVIOUS-ATTEMPT.md` (it "still looks like the right call in isolation" — the *project*, not the library, failed). Has **zero** compatibility with the V1 API surface this attempt is explicitly trying to port; every primitive/hardware/raspberrypi call would need a from-scratch rewrite, not a port |
| `OpenCascade.js` | Full BREP/NURBS kernel (OCCT via WASM) | WASM, tens of MB | Most capable (real fillets/chamfers on arbitrary edges, STEP import/export) but heaviest, steepest API, and furthest from anything this project's source libraries already do |
| `three-csg`/`three-bvh-csg` forks | BSP or mesh-boolean over three.js `BufferGeometry` | Pure JS | Ties geometry representation directly to the renderer, which `CLAUDE.md`'s Architecture explicitly warns against ("geometry always derived... kernel adapter... swappable"); also not what any of the three source libraries target |

## Rejection table

| Rejected option | Specific reason |
|---|---|
| `manifold-3d` | No path to reuse `jscad-utils`/`jscad-hardware`/`jscad-raspberrypi` or the `picam-2`/`picam-touch` reference apps at all — every primitive, every hardware size table, every `Group`/`snap`/`align` helper would be a rewrite from zero, not a port. That tradeoff might be worth it if raw boolean performance or watertightness guarantees were the driving requirement, but the driving requirement here is explicitly "build what `picam-2`/`picam-touch` build," which JSCAD V3 does directly and manifold-3d does not. |
| `OpenCascade.js` | Real BREP fillets/chamfers would fix a genuine known gap (see Open items below), but the WASM payload and API complexity are large costs for a project whose reference designs (enclosures, brackets, hardware assemblies) don't need NURBS surfaces — and it shares manifold-3d's problem of zero continuity with the existing V1 libraries. |
| `three-csg`/`three-bvh-csg` | Couples the document/geometry layer to the rendering library, which `CLAUDE.md`'s "no mesh as document state, kernel is swappable" architecture rule exists specifically to prevent. |

## Manifold-3d experience, factored in explicitly (not skipped)

`PREVIOUS-ATTEMPT.md` records manifold-3d as sound "in isolation" — the previous
project's failure was assembly and verification process, not the kernel. That
experience doesn't argue against manifold-3d technically; it's neutral on the kernel
question. What overrides it here is a different requirement this attempt has that the
first attempt didn't: **direct source-level continuity with three existing,
hand-maintained JSCAD V1 libraries and two working reference applications.** That's a
project-shape decision, not a technical-superiority one, and it's why JSCAD V3 wins
this comparison despite manifold-3d's real performance/robustness advantages on raw
booleans.

## This is a project-shape call, not a pure technical-superiority call

Worth stating explicitly, since it cuts against the usual "pick the most capable
kernel" instinct: on raw technical merits alone, `manifold-3d` (guaranteed watertight
booleans, WASM performance on complex operations) or `OpenCascade.js` (real BREP
fillets/chamfers, STEP I/O) would each have a plausible case. JSCAD V3 wins here
because this attempt's actual requirement — ported from the original kickoff note — is
continuity with `jscad-utils`, `jscad-hardware`, `jscad-raspberrypi`, and the
`picam-2`/`picam-touch` reference apps, all of which are JSCAD V1. Only JSCAD V3 offers
a direct porting path to that surface; the other two would mean rebuilding the entire
primitive/hardware/raspberrypi vocabulary from zero regardless of their other merits.

## Open sub-decision this doc surfaces, not resolves

`jscad-object-api` (a third-party library restoring chained/OOP ergonomics on top of
`@jscad/modeling`'s functional API) is a candidate alternative to hand-porting
`jscad-utils`'s `Group`/`snap`/`align` vocabulary. This needs its own quick health
check (stars/issues/last-release) before the kernel-adapter task (`core-001`) starts —
flagged here, not decided, per `CLAUDE.md`'s "several real options" rule. Resolving it
is `core-001`'s job, not this document's.

## Sources

`Initial design.md` §2 and §5 (JSCAD's own V1→V2 migration guide and V3 wiki, checked
directly against current docs during that design pass), `PREVIOUS-ATTEMPT.md` (the
manifold-3d retrospective this decision factors in).

---

# Addendum (TODO/core-003): fillet/chamfer and Bearing, spiked

**Does not change the decision.** `@jscad/modeling` stays committed. What it changes is
two rows of `Initial design.md` §6 that were marked *Native (tentative)* pending this
spike, and one factual claim in §5.

Everything below was run against **`@jscad/modeling` 2.13.0**, the version in
`package.json`, and against the **actual vendored V1 source** — `jscad-utils` and
`jscad-hardware` are both present under `node_modules/`, so the V1 side of every
comparison here is read from source, not recalled from the published API docs. The
executable form of these findings lives in `src/core/kernel/fillet.spec.js`, so a
future version of the kernel that changes any of it fails the build rather than
silently invalidating this page.

## Finding 1 — Fillet/chamfer: the §6 row was asking for the wrong thing

§6 lists *"Fillet / Chamfer | 1 item (edge/face) selected | radius, orientation |
Native (tentative)"*, and §11 worried that V1's BSP-based implementation might not
survive the port. Reading V1's actual implementation first reframes the question:

**V1 never had an arbitrary-edge fillet.** `jscad-utils/src/util.js` defines
`fillet(object, radius, orientation, options)` and `chamfer(...)` as thin wrappers over
one shared `util.reShape` (util.js:1023-1068). `reShape` cuts a band of height `radius`
off **one axis-aligned end face**, takes a single `sectionCut` cross-section at the cut
plane, lofts a stack of `util.enlarge`-inset copies of that one section through
`slices2poly`, and unions the result back onto the remainder. The `orientation`
parameter in §6's own params column is the tell — it is a face name (`'z+'`), not an
edge reference. So the operation is a **whole-rim** round or bevel of one face, and it
is only correct where the solid is prismatic through the band it touches.

That reframing splits the §6 row cleanly in two.

### 1a. The V1 rim semantics port to V3 fully. Confirmed, shipped, tested.

Every piece `reShape` needed has a V3 equivalent:

| V1 (`@jscad/csg`) | V3 (`@jscad/modeling` 2.13.0) |
|---|---|
| `CSG.sectionCut` | `extrusions.project` over a thin intersected slab (V3 has no section-cut; see caveat below) |
| `CAG` `util.enlarge` inset | `expansions.offset({delta: -δ})` — 2D **does** support a negative delta |
| `slices2poly` + `CAG._toWallPolygons` + `CSG.Connector` frames | `extrusions.extrudeFromSlices` (walls the slices internally) |
| `.cutByPlane` / `union` | `booleans.intersect` / `booleans.union` |

`src/core/kernel/fillet.js` implements this as `filletRim`/`chamferRim`, registered as
the native ops **`modify.filletRim`** and **`modify.chamferRim`** (`operandCount: 1`).
Accuracy against hand-derived analytic volumes — removed material is
`∫₀ʳ [P·δ(z) − C·δ(z)²] dz` for footprint perimeter `P` and Steiner corner constant
`C = Σ cot(θᵢ/2)`, with `C = 4` measured, not assumed:

| Fixture | Analytic | Measured | Relative error |
|---|---|---|---|
| 20mm cube, r=3, 128 slices | 7855.841mm³ | 7855.841mm³ | 1e-7 |
| 20mm cube chamfer, r=3 | 7676.000mm³ | 7676.012mm³ | 1.6e-6 |
| **Boolean-union bar** (35×20×20 from two overlapping cubes), r=3, 128 slices | 13797.898mm³ | 13797.901mm³ | 2.2e-7 |
| **Reflex-corner L** (concave footprint), r=2, 256 slices | 9900.059mm³ | 9899.658mm³ | 4.1e-5 |

The two lower rows are the point: `TODO/core-003` explicitly asked for a
*non-primitive mesh, not just a raw cuboid edge*. The sweep is exact on a
boolean-union result and handles a reflex (concave) footprint corner. Error converges
from below, halving per doubling of slice count — the chorded profile always removes
slightly too much, never too little. Cost is 2ms at 32 slices and 19ms at 128 for the
union bar, comfortably inside a worker.

**The caveat, and it is enforced rather than documented away.** Because the algorithm
sweeps one cross-section, it is only valid where the solid is prismatic through the rim
band. V1 shared this limitation and never checked it — which is exactly the *"real
edge-case coverage was never characterized"* risk §11 flagged. Measured concretely:
filleting the top of a cube-plus-dome with a 3mm radius **silently added ~131mm³**
(8576mm³ out of an 8445mm³ solid), returning a plausible, wrong solid with no error.
`fillet.js` now compares the section at the cut plane against the section at the face
and throws when they diverge by more than 1%. Area says nothing about where the walls are: a
20 x 10 x 6 mm Loft with its top shifted 3 mm sideways took a 3 mm Chamfer and came back 21.5 mm wide where it was 23
(`TODO/core-187`). So a second check, `assertWallsFollowSweep`, tests points on every sloped polygon in the band: each
must lie between the section's outline and the rim profile, within 0.05 mm (at most a tenth of the radius, at least
0.002 mm). Measured: of 500 random Lofts, 308 are still accepted (at most 0.043 mm off) and 31 newly refused (at
least 0.047 mm off); 250 random upright bodies did not change. It cost 0.3 to 1.2 ms on a 9,053-polygon body whose
operation takes 4.4 s, and about 200 ms on a contrived 31,228 sloping polygons.

**Flat steps (`TODO/core-205`, 2026-12-28).** An upright step under 1 % of the face has no sloped polygon, so neither
check above saw it: a 0.5 mm lip on a 100 x 100 mm block was cut off, and a 5 x 5 x 2 mm pocket in the middle of its top
filled completely (50 mm³), with no message. A third check, `assertStepsFollowSweep`, runs last and applies the second
check's rule to flat steps: at its height a step must be inside the outline and no further in than the rim profile,
within the same tolerance plus 0.001 mm. Each polygon is tested whole, not at points. Upright walls still need no test:
followed down, a wall that is out of place ends on a slope or a flat, and both are tested. A step no deeper than the
tolerance passes. A step within 0.001 mm of the cut plane is wrong, facing up, only where the section has material, and
facing down only where it has none.

A failing step is refused, with `core-188`'s sentence, rather than kept: keeping it needs a loft with one outline above
the step and another below. Before and after, on the code of 2026-12-28:

| Bodies | Accepted, identical by hash | Already refused, same message | Newly refused |
|---|---|---|---|
| 53 library parts | 665 | 1,720 | 2 (`raspberrypi.spacer`, 3 mm on Top: it had lost 1,119 of 2,440 mm³) |
| 149 handmade bodies | 3,736 | 5,165 | 202 |
| Every step of 17 bundled and fixture projects | 6,621 | 5,474 | 0 |

About 7,600 runs, mostly on heavy bodies, were skipped by a time limit per body. On 750 random bodies (1,500 runs) all
880 new refusals had had wrong material, and the 342 accepted results were identical. Errors now refused include
counterbores (5.6 to 117 mm³ filled), magnet pockets (11 to 70), a groove (76 to 80), a rabbet (5.5 to 32) and slits of
0.005 to 0.3 mm under the top (11 to 719). Cost: 2.3 ms on a plate with 100 holes (operation 1.8 s), 0.8 ms on a
2,048-sided cylinder, 21 ms on a 2,048-sided shoulder in the band (140 ms before the sides were sorted into strips).

The limits. The depth named is a limit, not a promise: of 874 random refusals, 52 had a second step or a narrow face. On
a notch, a larger Chamfer can also work, because it cuts deeper. Steps up to 0.05 mm are still cut off or filled in. A
slit of 0.05 mm or less under the face is refused although a step that small passes, as `core-187` likewise refuses a
hidden hole of any size.

**Too narrow a face (`TODO/core-211`, 2026-12-28).** The two "wider than the cross-section" refusals are now one plain
sentence that names the widest radius that works, to 0.01 mm. The number is found by halving over the sweep's own two
checks and named only if every check of the sweep passes at it. Words only: nothing is accepted or refused differently.
No number is named above 600 section corners (about 0.5 s more there) or below 0.01 mm. On a round face it can sit
under the widest accepted radius: `offset` re-opens a closed outline inside out, and coarse slicing steps over that (a
32-sided post of 3.1 mm radius closes at 3.08 mm and still builds at 3.18 mm with 8 slices).

Two further guards came out of the spike:

- **`expand({delta: -δ})` on a solid throws**, despite `expand.js`'s own docstring
  promising *"Contract is expand using a negative delta"* — `expandGeom3` unions the
  shell back onto the original and builds spheres of the given radius, so the radius
  check rejects it. There is **no solid erosion in V3 at all.**
- **A 2D inward `offset` collapses through zero and comes back inverted, silently.**
  On a 4×4mm square: δ=−2 gives area 0 as expected, but δ=−2.1 returns a 0.2×0.2 square
  and δ=−3 a 2×2 square — positive area, sitting inside the original outline, so
  neither an area>0 test nor a containment test catches it. The radius guard therefore
  samples 17 insets across the whole range and requires the area to fall monotonically;
  a two-slice chamfer would otherwise step straight over the collapse.

**Leftover corners are dropped before the inset (`TODO/core-206`, 2026-12-27).** A boolean leaves corners in the middle
of straight edges, and `extrusions.project` does not always merge them away, least often on a body that was both turned
and moved (why it merges on some bodies and not others was not traced). `expansions.offset` puts an inset corner where
the two moved sides cross, and at such a corner they are one line but for rounding, so the point slid along the edge: up
to 0.34 mm on a 20 x 15 mm plate with a hole, where the corner match allows about 0.000001 mm. Fillet and Chamfer
refused the body with "slices do not correspond". `dropStraightCorners` removes corners within 0.000001 mm of the line
between their neighbours from the section, not from the body. Over 250 random holed bodies, turned, moved, both or
neither, Fillet and Chamfer went from up to 228 refusals to none, and 990 builds that already worked are unchanged.

Rejected: sweeping at the origin and moving the result back (still refused 117 and 118 of 250 turned and moved, and
would change the coordinates of moved bodies that build), and a looser or position-scaled corner-match tolerance (it
would have to accept 0.34 mm, so a ring could match the wrong contour). Thresholds from 0.00000000001 to 0.000001 mm
all refused nothing; 0.000000000001 mm still refused 16.

The limit: a body with slanted walls can still be accepted at one very small radius and refused at another (a Loft with
two walls leaning in 5 mm over 6 mm builds a Chamfer at 0.02 and 0.03 mm, not 0.025). That was not traced.

### 1b. Arbitrary-edge fillet/chamfer is NOT achievable on this kernel

Not "hard" — unavailable, for three independent reasons, any one of which is fatal:

1. **No such operation exists.** The full 2.13.0 export surface has no fillet or
   chamfer of any kind. The nearest neighbours are `expansions.expand`,
   `minkowski.minkowskiSum`, and the `roundedCuboid`/`roundedCylinder`/
   `roundedRectangle` primitives, which bake rounding in at construction.
2. **No erosion, so the standard workaround is closed off.** Rounding a solid without
   edge topology is normally erode-by-r then dilate-by-r. V3 cannot erode (above).
   What it can do is dilate: `minkowskiSum(cube, sphere(3))` and
   `expand({delta: 3, corners: 'round'})` return *bit-identical* results
   (16959.21mm³, 182 polygons) — and both grow the part, pushing a ±10mm cube to
   ±13mm. That is an offset, not a fillet: it rounds every convex edge at once, leaves
   concave edges sharp, cannot be aimed at a chosen edge, and changes the part's
   nominal dimensions. Useful for clearance shells; not a fillet.
3. **There is no edge to select.** This is the deepest one. `geom3` is a polygon soup
   with no shared-vertex or half-edge structure, and boolean results are not even
   edge-consistent: subtracting a cylinder from a cube yields 104 polygons in which
   **112 of 264 undirected edges (42%) have no second face** — BSP splitting leaves
   T-junctions. `modifiers.generalize({snap: true, triangulate: true})` *does* repair
   it to a fully closed manifold (0 unmatched edges), but only by triangulating, which
   shatters every planar face into coplanar triangles and destroys the face identity an
   edge fillet selects against. Recovering feature edges from there means dihedral-angle
   edge-loop extraction, then offsetting, blending and self-intersection handling — i.e.
   writing a mesh fillet engine from scratch. There is also nothing stable to *name*: a
   document that records `fillet(edge #7)` has no durable referent across a rebuild.

### The OpenCascade.js question, put to the user explicitly

Per §11's own instruction, this is surfaced rather than quietly resolved or dropped:

> **Open question for the roadmap, not for this spike to decide.** WarpCad can have
> V1-equivalent rim fillets and chamfers on `@jscad/modeling` today — they are built,
> tested, and registered. It cannot have "select an edge, round it" on this kernel at
> any reasonable cost, and no amount of adapter work changes that, because the
> limitation is in the geometry representation rather than in a missing function.
> Getting true edge fillets means a second kernel: **`OpenCascade.js` (OCCT/BREP)
> alongside JSCAD V3**, which the decision above already rejected as a *sole* kernel on
> payload (tens of MB of WASM), API complexity, and zero continuity with the V1
> libraries this project ports. Those objections all still hold for it as a *primary*
> kernel, and none of them are automatically fatal for a lazily-loaded secondary one.
>
> The three honest options, in ascending cost:
>
> 1. **Ship rim fillet/chamfer only** and drop arbitrary-edge fillet from the catalog.
>    Costs nothing; matches what `picam-2`/`picam-touch` actually do, since V1 never
>    offered edge fillets either and those designs were built without them.
> 2. **Defer.** Ship option 1 now, revisit if real designs turn out to need it.
> 3. **Fork to a dual-kernel architecture** — JSCAD V3 for the catalog, OpenCascade.js
>    loaded on demand for BREP fillets and STEP I/O. This is a genuine architecture
>    change, not a library addition: two geometry representations, a conversion boundary
>    between them, and a much larger `src/core/kernel/` adapter. It should be scoped as
>    its own milestone with the user's explicit go-ahead, never absorbed into a
>    fillet-shaped feature task.
>
> Nothing downstream is blocked while this is open, because option 1 is already
> implemented. **`docs-003`'s roadmap should not commit any task that promises
> edge-selected fillets until this is answered.**

### Answered (2026-09-17): Option 1 — ship rim-only, drop edge fillet from the catalog

The user chose the zero-cost option explicitly, not by default or by inaction: rim
fillet/chamfer (`modify.filletRim`/`modify.chamferRim`, shipped in `ui-027`) is the
catalog's whole fillet/chamfer surface, permanently, not a placeholder pending a
second kernel. Arbitrary-edge fillet/chamfer is **out of scope for this project** —
not deferred, not revisited unless a real design need overturns this decision
explicitly and re-opens it as its own question, the same way any other closed
architectural decision here would be revisited (see this file's own header on
re-running the Library-decisions health check only when a deferred dependency is
actually about to be pulled in — the analogous trigger here is a real design that
needs it, not a calendar date).

No `OpenCascade.js` dependency is added, no dual-kernel fork is scoped. `TODO/ROADMAP.md`'s
M4 `edge-fillet` row is closed accordingly — see that file for the exact record.

## Finding 2 — Bearing: the risk was a phantom, and §5's premise is wrong

§6 marks Bearing *Native (tentative)*, sourced to `hardware.Bearing`, and §5 says its
`.addConnector`/`.connect` mating *"needs a v3-native equivalent, not a literal port."*
Checked against the vendored source, three claims in that chain do not hold:

1. **There is no `Bearing` in `jscad-hardware`.** Its only factories are `Bolt`,
   `Washer` and `Nut` (`jscad-hardware.jscad:20,56,81`); a case-insensitive search for
   "bearing" across the package returns nothing but a jQuery false positive in its docs
   bundle. §6's own prose already hedged this — *"`Bolt`, `Nut`, `Washer` (and arguably
   `Bearing`)"* — and the source settles it. There is no size table and no reference
   implementation to port or diff against.
2. **`addConnector`/`.connect` appear nowhere in `jscad-utils`.** `CSG.Connector` is
   used in exactly two places (`util.js:795-810` and `858-901`), both *inside*
   `solidFromSlices`/`slices2poly`, purely as the position/axis/normal frame that tells
   `CAG._toWallPolygons` how to orient consecutive loft slices. It is **loft plumbing
   for the fillet code path above**, not an assembly-mating API — and V3's
   `extrudeFromSlices` absorbs that job entirely, which is why the ported rim ops need
   no connector type.
3. **V3 has no first-class `connectors` type either.** §5's migration table claims
   *"First-class `connectors`/`curves` (arc, NURBS) geometry types"*. In 2.13.0 there is
   no `connectors` module at all, and `curves` contains exactly one member, `bezier`.
   (`primitives.arc` exists, but as a `path2` producer.) **§5 should be corrected**; it
   is the one factual error this spike found in that table.

So the mating question has no V1 requirement behind it — but the *capability* is worth
confirming, and it is already in the tree. Assembly mating is bounding-box frame
arithmetic, which is precisely what `core-001` ported into `src/core/kernel/group.js`
as `snap`/`align`. Verified against a 608 bearing (ID 8, OD 22, thickness 7 — a
catalogue size typed in by hand, **not** read from a spec file, since none exists here)
mated to a Ø8×40 shaft:

```
align(g, 'bearing', shaft, 'xy')  →  concentric
snap(g, 'bearing', shaft, 'z', 'outside-')  →  seated on the shaft end, z 20..27
snap(g, 'bearing', shaft, 'z', 'inside+')   →  flush inside the end,   z 13..20
```

**Conclusion: Bearing is `composite`, not `native`.** Its geometry is an ordinary tube
— `subtract(cylinder(OD), cylinder(ID))`, measured 2305.363mm³ against an ideal
2309.071mm³ at 64 segments — which decomposes into `primitive.*`/`boolean.*` exactly
like Bolt does, and its mating is covered by the existing Group helpers. It is
deliberately **not** registered yet, for a different reason than fillet: not
infeasibility, but the absence of a real spec table to verify against, which would
break the against-V1-output discipline `hardware.bolt` established. It belongs beside
Bolt/Nut/Washer as a composite recipe once a spec table exists.

## What this changes in `Initial design.md`

| Section | Was | Should be |
|---|---|---|
| §6 Operation table | Fillet / Chamfer — *Native (tentative)*, "1 item (edge/face) selected" | **Native (confirmed)** as `modify.filletRim`/`modify.chamferRim`, **1 item selected, `orientation` names a face, not an edge**. Edge-selected fillet is not on the roadmap pending the OpenCascade.js question above. |
| §6 Creation table | Bearing — *Native (tentative)*, source `hardware.Bearing` | **Composite**, source: none — no `Bearing` exists in `jscad-hardware`. Blocked on a spec table, not on kernel capability. |
| §5 Connectors/curves row | "V3: first-class `connectors`/`curves` (arc, NURBS)" | **Incorrect for 2.13.0.** No `connectors` module; `curves` is `bezier` only. V1's `CSG.Connector` was loft plumbing, replaced by `extrudeFromSlices`. |
| §11 risk 1 | "may not have a clean V3 equivalent... needs a spike" | **Resolved.** Rim ops: yes, shipped. Edge fillet: no, and the kernel-fork question is now open and explicit above. |
| §11 risk 6 (Bearing) | "most likely to actually need the native-op exception" | **Resolved.** Neither needs it as a *creation* op; Bearing is composite. |

## Offsetting a solid

Added 2026-11-19 for `TODO/ai-049`. The question: how does the kernel grow or shrink a solid so
every face moves by one distance (a clearance cutter that is exactly 0.2 mm bigger, a part that is
exactly 0.2 mm smaller)? The code is `src/core/kernel/offset.js` (`modify.offset`, param `distanceMm`).

### What was measured

`@jscad/modeling` 2.13.0's `expand` was tried first, as the TODO required:

| Case | `expand` result |
|---|---|
| Negative delta (shrink) on a solid | **Throws** "radius must be positive". V3 has no solid erosion. |
| A box grown by `d` | Every convex edge becomes a cylinder of radius `d` and every corner a sphere octant, so the box is no longer a box and does not match `modify.enlarge` even where enlarge is exact. |
| Time: L-shaped part | about 20 ms |
| Time: 32-segment cylinder | about 316 ms |
| Time: 20 mm block with one 32-segment bore | about 2.6 s (104 polygons in, 930 out), a union of hundreds of pieces per call |

`modify.offset` (a mitred vertex offset: each corner moves to where the moved planes of the faces
around it meet) measured in under 5 ms on the Housing fixture's parts, 27 ms on the Pi board (436
corners) and 155 ms on a plate with six 64-segment holes and a 128-segment boss (1,812 corners).

### Options compared

| Option | Shrink | Corners | Cost | Health (checked 2026-11-19) |
|---|---|---|---|---|
| `@jscad/modeling` `expand` | No | Rounded (`round`) or chamfered (`chamfer`), never sharp | 20 ms to 2.6 s on the cases above | 2.13.0, last published 2026-11-07, 1.6 MB unpacked, the kernel already in use |
| `booleans.minkowski` `minkowskiSum` of the solid with a small cube or sphere | Grow only (no erosion, above) | With a sphere it returns bit-identical results to `expand` (finding 1), so every convex edge is rounded; with a cube it grows by `d` on each axis, not along each normal, so slanted faces move too little | Not timed here; same result as `expand` for the sphere case | Part of `@jscad/modeling` 2.13.0 (see the `expand` row) |
| `modify.enlarge` (scale about the bounds centre) | Yes, but the same scale on every axis | Sharp | Instant | In-tree. **Exact only for boxes and cylinders**: for anything else the gap differs face to face |
| `manifold-3d` (WASM) | Its offset is 2D (`CrossSection.offset`), so it does not offset a solid | n/a | n/a | 3.5.5, last published 2026-11-13, 2.8 MB unpacked, WASM. Already rejected as the kernel above |
| `OpenCascade.js` (`BRepOffsetAPI_MakeOffsetShape`) | Yes | Sharp or rounded by mode | Fast, on a BREP | 1.1.1, last published 2023-03-23, 66.7 MB unpacked. Far heavier than the whole app; see the kernel question above |
| **Mitred vertex offset (shipped)** | Yes | **Sharp**, exact where three faces meet | Under 160 ms on the largest case measured | In-tree, about one module, framework-free |

### Rejection table

| Rejected option | Specific reason |
|---|---|
| `expand` | Cannot shrink, rounds every convex edge so the result is not the shape a clearance needs, and is the slowest option (2.6 s for a block with one bore). |
| `minkowskiSum` | Bit-identical to `expand` with a sphere (rounds every convex edge), and with a cube it moves slanted faces by the wrong amount. It also cannot shrink. |
| `modify.enlarge` | Scales about the bounds centre, so only a box or a cylinder gets the same gap on every face. Kept as the fallback when an offset refuses. |
| `manifold-3d` | Its offset is 2D only, and adopting its WASM kernel for one operation reverses the decision above. |
| `OpenCascade.js` | 66.7 MB, unmaintained since 2023, and its offset belongs to the BREP kernel this project did not adopt. |

### Known limits

- **Approximate corners.** Where four or more faces with different planes meet at a point (a cone
  tip, a sphere's facets) the moved planes need not share a point; the least-squares point is
  used. Exact when they do share one (a regular pyramid's tip), approximate on a sphere.
- **Opposed coplanar faces.** A corner where two faces in one plane face opposite ways (a part
  flush with another's face and running past it, like the Pi's AV jack barrel under its block) is
  refused, because any distance would have to move that corner both ways.
- **Topology changes are refused, not repaired.** Past half of the thinnest wall, pin, gap or slot,
  the true offset changes topology (a wall vanishes, two faces merge). A corner-moving offset
  cannot do that, so it names the distance and where, and the caller falls back to
  `modify.enlarge` or leaves the pair alone.
- **Sharp corners are not rounded.** A true constant-distance offset would round every convex edge
  of a grown part; this one keeps them sharp, which is what a clearance cutter for a printed part
  wants, and is a choice the owner can reverse (`TODO/OWNER.md`).

**Note, 2026-12-25 (`core-166`).** JSCAD's booleans split by `poly3.plane`, which is wrong for a face with a corner
along a straight side. Offset now cuts such a face into triangles of its own corners (`cutUnsteadyFaces`), so its
result is safe to pass to a boolean wherever it is turned. No corner moves. See `TROUBLESHOOTING.md`, 2026-12-25.

## Helical threads (`core-074`, 2026-11-28)

A thread is its cross-section twisted once per lead (the worm's method, `gears.md`), with the end chamfer clamped into
each slice and a nut's collar as an outer loop, so no 3D boolean is used and the built solid is checked closed.

- `extrudeFromSlices` splits a hole loop's twisted quads on the other diagonal from a solid's, which left a nut's bore
  0.2 % off its cutter. `kernel/thread.js` builds the walls itself with one diagonal.
- Two section points 0.2 µm apart left an M20 × 40 internal buttress with 384 open edges after the export weld, so
  sampled points are kept a minimum distance apart.
- A boolean between a thread and a block used to leave open edges (21 of 80 swept settings): the BSP boolean misplaces
  cap fragments. `core-091` closes them in the export repair (`watertight.js`, `closeLeftoverLoops`);
  `bench/thread-cut-sweep.mjs` reads 0 for all 80. Not solved: CuraEngine, which welds within 30 µm, still reports
  overlapping faces on some small thread cuts, as it did before (`core-096`).

## JSCAD's coplanar merge, ported and corrected (`core-177`, 2026-12-26)

`@jscad/modeling` 2.13.0 merges the flat fragments a boolean leaves with a sweep
(`modifiers.retessellate`) that has two faults. On the right-hand side it steps past one corner at each
height, so three corners within about 2 µm in height stop that side moving. And it takes a side to run
straight on past a corner that bends by up to about a quarter of a degree. Split and Bisect on a 64-slice
wing came out with open edges from both. `src/core/kernel/retessellate.js` is a port of the sweep (MIT,
see `LICENSING.md`) with both corrected. **On an upgrade, check whether both are fixed upstream: then that
file can go.** Patching `node_modules` (or `patch-package`) was the other way, not taken because it would
add a dependency.

**Every boolean on solids goes through it (`core-190`, 2026-12-28).** `core-177` moved only Split, Bisect and
the joint booleans. `union`, `subtract` and `intersect` there now take what JSCAD's take (lists, nested
lists, one operand) and hand 2D outlines, and anything refused, on to JSCAD's own, so callers changed only
their import. `booleans.spec.js` fails on a file under `src/` that goes back to `modeling.booleans`.

- On a 24-slice wing with a box, through the registry, 10 of 90 Union and Subtract runs were still open after
  the repair with JSCAD's merge (6 to 16 edges); none of the 90 is now. The largest volume error fell from
  1.66 mm3 to 0.0006 mm3.
- Elsewhere results barely move. Of 3,981 default-built ops and recipes, 3,979 are bit-identical and the other
  two differ by at most 0.0003 mm3; 767 of 767 bodies from the example, docs and e2e projects are
  bit-identical. No closed body became open. Saved wing-like models rebuild very slightly differently.
- No slower (Node, median): a plate less 100 holes 3,812 to 3,604 ms, a block less an M10 thread 943 to 794 ms,
  a 24-slice wing less a box 92.9 to 85.3 ms, a 64-slice wing plus a box 232 to 236 ms.
- One cost: the export of a block cut with an M6 left-hand ISO `thread.rod` holds 2 triangles with no area
  (was 0) and 10 fold lines in the Cura check (was 8), all on one 23 µm side. It stays closed and its volume
  is slightly nearer the true one. The limits in `watertightThreadCut.spec.js` moved for that setting only.
- Not solved: open results that come from the cutting step itself, not the merge. Wing profiles with a normal
  number of points still refuse Fillet at 0.2 mm and above, as before.

## Text labels: cover the strokes flat, extrude once (`core-213`, 2026-12-28)

A label was one extrusion per pen stroke, then a 3D union, and many came out open ("Label" itself: 32 bad sides in the
STL). Two causes. A stroke that crosses itself (`8`, `&`, `@`, `^`, `{`) is thickened into an outline that crosses
itself, and `extrudeLinear` caps it as if it did not: "8" alone had 38 open edges. And the union of sound strokes
leaves bad sides at some bends ("a" at size 12: 6). JSCAD has no step that gives a clean 2D area, so
`kernel/region.js` does: each stroke is thickened flat with `expand`, the area the outlines cover together is found on a
whole-number grid at the STL writer's snap, and that is extruded once, capped by `flatFaces.js`'s triangulator
(`extrudeLinear` only as the fallback, used by 1 of 13,440 labels tried).

| Route | Why not |
|---|---|
| JSCAD's 2D union, then one extrusion | It works through a 3D one: 12 of 98 labels still open at size 10, and 2 throw |
| The `core-177` repaired union (`retessellate.js`) | The same labels stayed open |
| Split strokes where they cross, then the repaired union | "a", "e" and "@" still had 6 bad sides at size 12 |
| `extrudeLinear` for the caps | It passes over a corner in line with its neighbours, which opens the cap |

Measured: 4,860 labels (sizes 4 to 50, strokes 0.6 to 3, heights 0.4 to 10) all closed, worst volume error 0.31 %
against the area the strokes cover (of a 972 sample built the old way, 155 were open); about 70,800 random labels, all
closed. "Label" builds in 0.6 ms (was 2.8).

- Volumes are smaller than before where strokes overlap or crossed themselves: "8" at size 10 is 189.4 mm3 (was 238.2,
  faulty caps included), and `,` `6` `9` `;` `e` report up to 17 % less.
- The outline a person sees changed only for "8" and "^", both wrong before. Saved labels rebuild with the new shape.
- The dots (`i`, `j`, `!`, `?`, `.`, `:`, `;`) are hollow diamonds, as before: the stroke is far wider than the dot's loop
  and `expand` turns its inner edge inside out.
- `strokeWidth` is how far a stroke reaches to **each side** of its line, so a stroke is twice that across.
- Not solved: `boolean.union` of sound, overlapping stroke prisms can still come out open. `core-190` moved
  Union to the corrected merge and the counts did not change (`%` 7, `@` 72 and 48, `a` 6), so the cutting step
  is the cause.

## Warped Loft walls (`core-171`, 2026-12-25)

**Decided 2026-12-28 (owner):** keep the new shapes, and say in the release note that saved Lofts can change shape when opened (Q318).

A wall between a lower and an upper edge that run different ways is not flat. The smooth wall is the ruled surface of
straight lines from each point of the lower edge to the matching point of the upper one. `extrudeFromSlices` always
splits it from lower point *i* to upper point *i + 1*: inside the smooth wall when the upper outline is turned one way,
outside it when turned the other, so left and right twists and mirrored Lofts came out different sizes (a 20 mm square
twisted 30°: 6,309 and 8,976 mm³). `kernel/loft.js` now builds the walls itself: a warped one gets **one point at the
middle of the smooth wall** and four triangles round it. The point is inside the wall, so neighbours and caps are
untouched and the solid stays closed. The volume is the smooth wall's, the mean of the two diagonals'.

A wall whose triangles stray no more than 1/20,000 of the longer outline's perimeter (`FLAT_WALL_RATIO`) is built as
before, polygon for polygon.

Rectangle 20 × 10 to rhombus 20 × 10, 6 mm tall (smooth 800 mm³):

| Option | Result | Why not |
|---|---|---|
| **A middle point, four triangles** | 800 mm³, farthest 0.56 mm (from 1.51), 20 polygons | Chosen |
| The other diagonal | 1,000 mm³ | The same bias the other way |
| Alternating diagonals | Right only when walls cancel | Hexagon to square −4.6 % |
| Diagonal nearest the smooth wall | No choice to make | Both are always equally far |
| Strips of 2 or 4 | 36 or 68 polygons | Flat neighbours must be split too |
| A 4 × 4 grid | 787.5 mm³, 132 polygons | More polygons, not exact |

Limits and measurements:

- Square 20 to diamond: 1,200 → 1,600 mm³ (smooth 1,600), farthest 1.63 → 0.74 mm. L twisted 20°: 2,016 → 2,572.
  Hexagon to square, 20 mm tall: 9,962 → 8,885. Triangle to square: 3,134 → 2,653. Two-slice wings with washout are
  about 0.2 to 0.3 % lighter.
- Unchanged polygon for polygon: Lofts with only flat walls, and finely sliced sections with micrometre warps (a
  64-slice wing). 42 gear, thread and bolt builds hashed identical.
- Wall polygons at most double. The slowest measured case, a 40-slice vase twisted 4° a slice, went from 5,116 to
  10,108 polygons, a cut from 127 to 319 ms and a union from 116 to 240 ms. Building time did not change measurably.
- In 1,800 random concave Lofts the middle point never created crossing walls, and removed 21 of the 35 that had them.
- A rim Fillet on a rectangle-to-rhombus-to-rectangle Loft was accepted at 0.2 and 0.5 mm only because of how the
  diagonal leaned; it is now refused, today as walls that "slope or curve" (`TODO/core-176`). Rim Fillet already refused almost every warped Loft.

## Twisted extrude walls (`core-179`, 2026-12-26)

**Decided 2026-12-28 (owner):** keep the new shapes, and say in the release note that saved helical gears and worms can change shape when opened (Q327).

Each step of a twisted extrude has warped walls, and `extrudeFromSlices` (so `extrudeLinear` too) cuts every one along
the same diagonal. That puts material inside the smooth wall when the outline turns one way and outside it the other, so
the two hands of one shape differed: a 20 mm square, 20 mm tall, turned 30° was 7,898 or 8,098 mm³. A step of height `h`
and turn `θ` encloses, for each loop, `h · (area · (2 + cos θ) / 3 ± sin θ · Σ side² / 12)`: the smooth walls, a little
under `area · h` because their middle cuts the corner, then the diagonal's share, with the sign of the turn.

`kernel/twist.js` builds a sketch's Twist and the helical and herringbone gears, choosing loop by loop (worm threads
have their own rules, below):

- **The diagonal that widens the loop** (an outline grows, a hole opens), when the sides are short
  (`Σ side² ≤ 4 · area · |θ|`, so most gear teeth). No extra triangles, and its gain makes up for the smooth walls'
  loss. A left-hand outline always had this diagonal, so left-hand helical teeth are unchanged.
- **A middle point and four triangles**, as a warped Loft wall has, when the sides are long. The volume is the smooth
  walls', `θ² / 6` under `area · h` per step: 0.05 % at 3°.

| Volume in mm³ at Normal, right / left | Before | After, both | Exact |
|---|---|---|---|
| Square 20, 20 tall, 30° | 7,898.4 / 8,097.8 | 7,998.1 | 8,000 |
| 30 × 16 × 30, 90° | 14,199.9 (right) | 14,397.2 | 14,400 |
| 100 × 3 × 30, 90° | 8,781.6 (right) | 9,000.2 | 9,000 |
| Helical z20 m2 30°, bored | 15,662.9 / 15,722.1 | 15,717.9 | |
| Herringbone z20 m2 30° | 31,385.1 | 31,435.7 | |
| Ring z40 m1 20° | 7,724.7 / 7,822.2 | 7,800.7 | |

| Rejected | Why |
|---|---|
| More steps with the one diagonal | The difference between the hands falls only in proportion to the step |
| A middle point on every wall | Twice the triangles on every gear, for a volume no nearer the true one |
| The widening diagonal on every wall | On long sides it adds far more than the smooth walls lose |
| Alternating diagonals | Right only where the walls cancel |

Costs and limits:

- The square goes from 116 to 228 polygons, and cutting a hole in the 100 × 3 bar from 100 to 256 ms (Node). Gears
  gain 0 to 9 % at Normal and none at Print in the cases measured.
- Saved models rebuild slightly differently. No corner moves. On right-hand helical gears the surface between the
  corners moves out by at most 0.025 mm (m0.5, 20°) to 0.101 mm (m3, 45°) at Normal, 0.008 to 0.020 mm at Print. Herringbone teeth, in either hand, move by up to 0.063 mm at Normal.
- Twisted sketches with a hole cut later have more near-coincident points than before: at Normal a reader that merges
  points within 10 µm sees open edges in 64 of 300 files (was 31), within 1 µm in 10 (was 2). With exact points, 2 of
  550 (was 1 of 600).
- **The worm's thread** was left as it was here. `core-193`, below, changed it.

### A worm's thread (`core-193`, 2026-12-27)

A worm was one `extrudeLinear`, so its right hand was up to 2.9 % lighter than its true volume and its left up to 0.5 %
heavier. Building it as above left more cuts through it open.

**Cause.** A thread turns a few degrees a step for whole turns, so walls stacked up it can lie within 1° of dozens of
others without being coplanar ("near neighbours" below). The JSCAD boolean splits them at corners that do not meet, by
more than `makeWatertight` closes. The evidence: changing only the walls removes most open cuts, the near-neighbour
counts mostly track them, and 85 of 106 open sides in 40 right-hand Legacy cuts lay on the bore. It was **not** traced
to a line of the boolean, and `watertight.js` is unchanged. Two surfaces did it:

- the turned bore, at Legacy, whose step is 11.23° where a flat of the bore is 11.25°: 56 near neighbours a facet in a
  right hand, 28 in a left;
- the flanks on the widening diagonal, at Print: 35 near neighbours each, against 0.8 on the other.

**The rules** (`buildTwist` with `thread: true`):

1. A round hole on the axis does not turn. Its walls are flat rectangles, on the hidden `bore` cylinder's polygon.
   "Round" is all corners as far from the axis (to 1e-4 of the profile's radius) and no side over 1/12 of a turn, so a
   hexagonal, square or off-axis hole still turns.
2. A land (both ends as far from the axis) takes the widening diagonal.
3. A flank takes the narrowing one, which a right hand already had.

Seeded cuts (cross holes, keyways, tilted boxes and tilted holes; m2, Ø20, 20 mm long) still open after
`makeWatertight`:

| Case | Cuts per hand | Left, before → after | Right, before → after |
|---|---|---|---|
| Legacy, 1 start, bore 8 | 360 | 2 → 3 | 74 → 2 |
| Legacy, 1 start, no bore | 120 | 1 → 1 | 3 → 0 |
| Legacy, 2 starts, bore 6 | 120 | 1 → 1 | 24 → 0 |
| Legacy, 4 starts, bore 5 | 120 | 0 → 0 | 24 → 0 |
| Normal, 1 start, bore 8 | 600 left, 840 right | 9 → 2 | 19 → 2 |
| Normal, 1 start, no bore | 120 | 1 → 0 | 3 → 0 |
| Normal, 2 and 4 starts, bored | 120 each | 0 → 0 | 0 → 0 |
| Print, 1 start, bore 8 | 120 | 39 → 4 | 3 → 1 |
| Print, 1 start, no bore | 120 | 14 → 1 | 2 → 0 |
| Print, 2 starts, bore 6 | 120 | 0 → 1 | 0 → 0 |

In all, 219 of 4,320 cuts were open before and 18 after. Where a case is one cut worse, that is too few to tell from
chance. Print with 4 starts was not swept.

| Rejected (1 start, bore 8; open of 120, left / right) | Legacy | Normal | Print | Why |
|---|---|---|---|---|
| `extrudeLinear`, as it was | 0 / 23 | 2 / 3 | 39 / 3 | The two hands differ |
| `buildTwist` as for gears | 63 / 36 | 15 / 0 | 12 / 14 | More open cuts |
| The left hand as it was, and mirrored for the right | 0 / 0 | 2 / 1 | 39 / not run | Equal hands, but a mirror image would have the left hand's Print rate too |
| Straight bore, all of the outline widened | 0 / 0 | 1 / 0 | 9 / 11 | Right hand worse than before at Print, though nearest the true volume (0.3 %) |
| Straight bore, a middle point | 2 / 0 | 2 / 1 | 2 / 1 | About 1.7 times the polygons |
| Straight bore, all of the outline narrowed | not run | not run | 2 / 2 | Up to 2.8 % too light |

What a saved worm does now:

- Both hands have one volume (within 1e-9), a little under section × length: for m2 Ø20, 0.64 to 0.88 % under at Normal,
  0.80 to 1.22 % at Legacy, 0.14 to 0.19 % at Print. The worst measured is 1.65 % (m0.5, Normal).
- No corner of the thread moves. A bored right hand gains 0.06 to 1.27 %: its flanks are unchanged and its lands move
  out, inside their own circle, by up to 0.18 mm at Normal, 0.04 mm at Print and 0.35 mm at Legacy (m3).
- A bored left hand loses 0.07 to 1.85 %: its flanks move in by up to 0.08 mm at Normal, 0.02 mm at Print and 0.13 mm
  at Legacy. **The trade-off: a left hand was nearer its true volume before.**
- Worms with no bore change by about as much.
- A left hand's bore was pinched and is now clear to its flats (Ø8 at Normal: smallest radius 3.879 → 3.951 mm).
- A bored worm has 13 to 24 % fewer polygons. 45 other gear and twisted-sketch builds are unchanged.

## Loft corner matching (`core-168`, `core-172`, `core-173`, `core-180`, `core-181`, 2026-12-26; `core-195`, 2026-12-28)

**Decided 2026-12-28 (owner):** keep the new shapes, and say in the release note that saved Lofts can change shape when opened (Q319, Q326, Q328, Q337, Q338, Q342).

Neighbouring outlines with the same number of points are joined vertex by vertex when that gives clearly flatter walls
than joining by distance round the outline (`core-168`). The full rules are in the comments of `src/sketch/resample.js`.

Points that only lie along a straight side are not counted as corners (`core-172` for slices with different numbers of
points, `core-180` for equal numbers too). The outlines are matched on the corners, and each side point goes the same
share along the matching side of every other ring, so no drawn point is lost.

- A point is on a side when it lies within **1/1000 of the side's length** of the straight line between the side's ends,
  turns less than 25 degrees, and does not run backwards. All points between two corners are checked against the final
  side.
- One outline alone: points are only looked past if what remains is a polygon by the existing rule (fewer than 8
  corners, or every corner at least 25 degrees), so a curve is left whole. Never fewer than 3 corners. Rounded outlines
  are decided against a neighbour (`core-181` below).
- The new matching is used only if it joins some pair corner to corner that was not before (`core-180` below says what
  counts as before). A pair that would lose that keeps every point counted, and only that pair (`core-195` below).
  Otherwise the matching with every point counted runs unchanged.

| Rejected | Why |
|---|---|
| An absolute distance | The answer changes with the drawing's scale |
| A bare angle | A point 0.01 mm off line turns 0.1 degrees in the middle of a side but about 45 degrees beside a corner |
| Distance alone, without the 25 degree limit | Drops real corners of a foil 0.05 mm thick and 100 mm long |

Limits and measurements:

- The tolerance is a step: on a 16 mm side, a point 0.0159 mm off gives 872.413 mm3 and 0.0161 mm off gives 870.007.
- Matching 40 slices of 250 and 251 points, mostly in line, takes about 84 ms where it took 52 ms (laptop, Node). Outlines
  of 8 and 9 points stay near 1 ms.

### Twist (`core-173`)

A slice's typed Twist is known, so corners are matched on the outlines **before** their twist and the points they are
built from turn afterwards (`loftRings` takes `untwistedMm` per slice). Only the turn between neighbours counts. A turn
drawn into an outline is not known and is matched as before.

Two cases are matched with the twist on, as before:

- **Round outlines** (12 or more evenly spaced points on a circle). A turned circle is the same circle.
- **Walls that would cross** (`src/sketch/loftWalls.js`). Ruled walls narrow as the turn grows and cross before 180
  degrees. The built walls are tested, and a pair whose walls cross, or whose waist falls under 1 % of the smaller end's
  area, goes back to the previous joining. Only that pair does. `loftRings` reports it, and the Slices card says so under
  the upper slice (`ui-230`), advising a slice in between with the Twist halfway: a new slice has Twist 0, so adding one
  alone can leave the whole turn above it. In 3,000 random pairs each, a halfway slice cleared 479 of 482 regular cases and 663
  of 748 irregular ones.

| Twist is followed up to | Degrees |
|---|---|
| 20 x 10 mm rectangle to 16 x 6 mm | 144.5 |
| Equal squares or rectangles | 168.5 |
| Regular hexagon | 169.5 |
| An L | 134 |
| NACA 2412 wing | 133 |
| 200 random irregular pairs | median 133.5, lowest 5 % below 92.5, minimum 46.5 |

| Rejected | Why |
|---|---|
| A fixed angle limit | Crossing starts anywhere from 46.5 to about 170 degrees |
| An area test alone | Missed crossings with up to 99 % of the area left |
| Refusing such a twist | Saved projects would stop opening |

Matching a twisted wing of 40 slices by 200 points takes 58.5 ms where it took 38 ms (laptop, Node).

### Where the bottom outline starts (`core-178`)

Joined by distance, two rings line up exactly only at their starts, so another start is another solid. The bottom ring
started at its farthest +X vertex, which is the other end of a mirrored outline, and a vertical right-hand side was a tie
broken by which corner was drawn first (253 of 300 rectangle-to-random pairs changed when only that differed).

The ends of the farthest +X **and** farthest -X sides are now all tried, a plan is made from each, and the one whose
walls carry the outline sideways least is kept (`wallTravel`). On curves only the end farthest from the centre counts, so
an airfoil still starts at its trailing edge. Between rings joined corner to corner, a drawn turn of the whole outline
counts half (`DRAWN_TURN_SHARE`; 0.4 to 0.6 behaves alike). An exact tie keeps the old start.

| Rejected | Why |
|---|---|
| Least wall warp | More crossing walls |
| Leaving drawn turns out everywhere | 106 crossing Lofts against 78, and pinched rectangle-to-L Lofts |
| Counting drawn turns in full | A rectangle drawn turned 60 degrees slips to its next corner (breaks the `core-168` test) |

Mirrored Lofts that did not match, of 600 per class, before and after: similar outlines 155 and 0; equal counts 251 and
0; different counts 600 and 0; different counts with side points 568 and 0; different counts with Twist 600 and 0;
rectangle below random 252 and 0, and circle below random 300 and 0 (of 300). Self-crossing walls fell from 78 to 50 in
32,000 Lofts.

**Saved Lofts between irregular outlines change shape.** An L of 15 x 20 mm with 4 mm arms under a centred 16 x 6 mm
rectangle, 6 mm tall, goes from 450 to 703.127 mm3 (before, 450 to 703.127 by which way the L faced). Random outlines
with equal counts changed in 144 of 600 (median 1.4 %, most 39 %), different counts in 288 of 600 (median 2 %, most
40 %), twisted pairs by a median of 5.6 to 7.4 % (most 128 %, with a few larger outliers). An L with a rectangle changed
in 163 of 300 with the L below, by at most 4.9 %. Circle under aerofoil: 62 of 300, at most 8.4 %. Blunt trailing edge
wings: 265 of 1,000, at most 0.95 %; drawn with the trailing edge toward -X, 269 of 300, at most 2.2 %. Unchanged in
every case tried: rectangle and circle pairs in any order, regular polygons, circle to ellipse, L to L, trapezoids,
rectangle to rhombus, sharp-edged wings, and the Loft fixtures (bit-identical).

Limits:

- Closed in part by `core-191`, below: a Loft depending on which way both outlines face on the plane.
- Outlines that are each their own mirror image could lean one way, and the two ways differed in volume. Closed by
  `core-192`, below, where both are symmetric in the same direction.
- Three slices still differ from their mirror image in 41 to 103 of 600, by at most 0.0094 % of volume.

Time, before and after (laptop, Node): 40 circles by 200 points 48 and 49 ms; a 40-slice twisted wing 66 and 66 ms; the
worst case, 40 irregular outlines of 250 and 251 points, 69 and 154 ms.

### Facing on the plane (`core-191`)

`core-178` tried only the ends of the farthest +X and -X sides, so turning both outlines together, or mirroring both in a
slanting line, still changed the solid. What the bottom outline is now decides where it may start, and none of the
choices reads the plane's axes:

- A polygon is tried from every corner of its convex hull, and `wallTravel` picks. An exact tie keeps the old start.
- A curve with one sharp far end (a wing section) starts there whichever way it points.
- A start whose walls cross is passed over when another start's walls do not. Without this the extra starts newly pinched
  5 of 18,000 fuzzed pairs.
- Where the steps of an L cancel exactly, `wallWarp` returned the angle of rounding noise. "No turn fits" now gives a
  warp of 1 and keeps the start.

| Rejected | Why |
|:---|:---|
| Trying the hull on regular polygons too | Changed 38 of 72 regular-polygon-under-rectangle Lofts, by up to 24.5 % |
| Trying every far point of a curve with no sharp end | Changed 24 of 45 rounded-rectangle Lofts |
| No cap on hull corners (the cap is 14) | 20 gear slices went from 53 ms to 3.1 s |
| Taking the other corner when no turn fits | About 90 to 107 newly pinched Lofts per 1,500 tapered Ls |

Of 600 random pairs with different corner counts, turned 90 degrees: 535 changed before, 0 after; turned 33 degrees: 328
and 0; mirrored in a line at 17 degrees: 312 and 0. Tapered Ls drawn turned, against their mirror image (4 runs of 500):
12, 10, 14 and 10 before, 0 after. Wings mirrored in a slanting line match to 6 parts per million of volume, not exactly.

**Saved Lofts between irregular outlines change shape.** Changed, median and largest change in volume, bottom under top:
L under rectangle 7 of 100 (0.79 %, 2.31 %); rhombus under rectangle, circle, hexagon and L 2 of 10 (most 24.5 %); plus
sign under the same 4 of 10 (11.1 %, 16.8 %); chamfered rectangle 4 of 10 (5.4 %); trapezoid 4 of 10 (3.0 %, 5.5 %);
random with equal counts 41 of 300 (0.76 %, 12.2 %); random with different counts 155 of 300 (1.06 %, 19.9 %); the same
with a Twist 159 of 300 (3.99 %, 128 %); random with side points 140 of 300 (0.98 %, 20 %); random under circle 148 of
300 (0.02 %, 1.46 %). Bit-identical: rectangle and circle pairs in any order, regular polygons with each other, circle to
ellipse, L to L, trapezoid to trapezoid and to rectangle, rectangle to rhombus, rounded rectangles, 600 wings, the 738
Lofts the kernel, fillet, wing, gear, export and AI-tool specs build, and both tugboat hulls. No run on the final code
(18,000 fuzzed pairs and 5,000 multi-slice or twisted Lofts) left a Loft newly open or newly pinched.

Tapered Ls drawn turned changed in 530 of 1,500 (median 15.3 %, most 63.7 % in a run of 300), and tapered-L crossings
fell from 509 to 96. Of the 530, 302 had not depended on facing at the 120 angles tried. 301 of those already ran
through themselves; one was sound (about 24.6 x 28.1 x 7.4 mm with a 0.7 copy turned -118 degrees, 1455 to 1329 mm3,
sound both ways).

Limits:

- Closed by `core-212`, below: where the bottom outline is a circle, an ellipse, a rounded rectangle, a regular
  polygon of five or more corners, or has more than 14 hull corners (a gear), and the outlines are not symmetric in the
  same direction, it still depended on facing.
- Three slices with a small Twist can still depend on facing, by at most 7.6 % (142 % before); other multi-slice cases by
  at most 0.034 %.
- The crossing test is skipped for Lofts that need more than 256 shared stations.

Planning time, before and after (Node, ms): a 250 and 251-point pair 2.97 and 3.00; 40 such slices 81.7 and 87.9; a
40-slice twisted wing 25.4 and 24.2; 20 gear slices 51.3 and 51.8; 18 slices of unrelated jagged outlines of 13 and 14
corners 0.62 and 32.1, the slowest ratio.

### Even walls between symmetric outlines (`core-192`)

Outlines joined by distance line up exactly only at their starts, and a start was a vertex. A rectangle has no vertex on
its line of symmetry, so between a rectangle and a circle or a hexagon the walls started at a corner and leaned one way.
The volume depended on which way: a 5 mm radius circle under a centred 6 x 16 mm rectangle, 6 mm up, was about 424 mm3,
and under the same rectangle 16 x 6 about 515. Both are now about 532.

A last step in `chooseLoftPlan`, `evenedOut`, lines such pairs up again where the line of symmetry, through each outline's
own centre, crosses it, adding a temporary point where there is no vertex. It runs when every outline is its own mirror
image in a line of one common direction, to within 1e-6 of its size (a circle counts for any direction). Where the lines
lie does not matter, so an offset never changes which points are joined (15,540 swept positions, no change).

The old plan is kept when the outlines share no direction, are already even, a corner-to-corner pair is not even about the
line, more than 256 shared stations would be needed, or the even walls would cross with their Twist on.

**Saved Lofts between symmetric outlines change shape.** Change in volume by family, 300 seeded Lofts each, bottom under
top, median and range: rectangle under circle 0.03 % (0 to 1.2); circle under rectangle 10.3 % (0 to 26.9); rectangle
under regular polygon 0.36 % (0 to 5.0); regular polygon under rectangle 3.95 % (0 to 27.8); rounded rectangle under
rounded rectangle 0.19 % (0 to 10.2); rounded rectangle under rectangle 1.10 % (0 to 15.0); plus sign under rectangle
1.33 % (0 to 8.1); random symmetric outlines 0.35 % (0 to 32.5). With a Twist, rectangle under regular polygon changed
by -47.6 to 34.0 % in 1,000: the old lean added to a Twist one way and cancelled it the other. A 20 x 10 mm rectangle
under a 6 mm radius hexagon was 871 mm3 at +30 degrees and 729 at -30, and is 835 both ways. No case changed out of 300
for each of: rectangle and rectangle, L and L, L and rectangle, rhombus and rectangle, rhombus and L, wing and wing,
irregular pairs. Both tugboat Lofts are unchanged. Of the 738 Lofts the specs build, 8 changed. No Loft newly open or
crossing, and no corner lost.

Limits:

- At a large Twist, where the even walls would cross and the old ones do not, the old walls are used. A 20 x 10 mm
  rectangle under a 6 mm radius hexagon steps from about 444 to 586 mm3 near 120 degrees, a step it did not have before.
  Near -120 degrees the old jump (834 to 341) is now smaller (834 to 444).
- A rectangle under a rhombus, or a square under a diamond, still leans: they are joined corner to corner, which is
  treated as a drawn turn.
- Lofts needing more than 256 shared stations keep the old walls.
- At an explicit high resolution the extra points may be placed unevenly.

Time (Node): a rectangle under a 250-point circle plans in about 12.7 to 18.2 ms.

### Starts taken from the rings above (`core-212`)

Circles, ellipses, slots, rounded rectangles, regular polygons of five or more corners and outlines of more than 14
hull corners have no corner of their own to start at, so they still started at the farthest +X or -X end. Now their
vertices are ranked by how well the rings above match from there (the sum, over neighbouring pairs, of how far apart
the two shapes lie), the bottoms of that mismatch first. As many are planned as a budget of 64 pair plans allows (64
starts for two slices, 32 for three, never under 8). The farthest +X and -X ends are always among them. As before, the
walls that carry the outline sideways least and do not cross win, and where the outlines are symmetric in the same
direction `core-192` still decides. The test for crossing walls gives the same answers faster.

Volumes in mm3, 6 mm up, both outlines turned 0, 33 and 90 degrees, before and now:

| Bottom under top | Before | Now |
|:---|:---|:---|
| 5 mm radius circle under an L of 15 x 20 mm with 4 mm arms | 581.6 / 617.4 / 610.5 | 617.8 |
| Hexagon of 8 mm radius under a 15 x 9 rectangle drawn turned 20 degrees | 901.5 / 816.6 / 909.0 | 909.0 |
| 24 x 10 ellipse under the same turned rectangle | 965.9 / 974.7 / 909.7 | 975.0 |
| 20 x 10 rectangle with 2 mm corners under the L | 937.1 / 964.2 / 991.6 | 991.6 |
| 10 mm radius circle under a 30 mm NACA 2412 | 1128.3 / 1202.1 / 1213.6 | 1213.6 |
| 11 x 11 with 1 mm corners under a Z (12 wide, 7 tall, 4 mm bars) turned 105 degrees | 509.8 / 502.1 / 527.6 | 527.6 |

| Rejected | Why |
|:---|:---|
| Planning from every vertex | Too slow |
| Planning from 8 starts | Up to 20 % still depended on facing |
| Capping the crossing checks | Missed sound starts |

Checked by script on 12,276 random Lofts (slot, circle, octagon, 16-point star, egg or rounded rectangle under a D, T,
Z, trapezoid, triangle or teardrop, two and three slices, no Twist), each turned and mirrored: one still depends on
facing by more than 0.1 % (0.16 %, two slices, a trapezoid on top). None newly crosses itself and 331 that crossed no
longer do, none that was independent of facing changed, and no drawn point was lost. The old and new crossing tests
agreed on 122,416 ring pairs.

**Saved Lofts with such a bottom outline change shape**, nearly always slightly fuller. Under an L or an irregular
outline, about 0.2 to 2 % at the median by bottom shape, up to 20 %. A circle under a wing section, about 8 %. Under a Z
or S, about 1 to 10 % at the median and up to 49 %. With a Twist, up to 58 %. A gear under a plain rectangle changes by
a median of 6.6 %, at most 17.8 %. Unchanged: circles, ellipses, rounded rectangles and regular polygons under plain
rectangles or circles, wings, the 668 Lofts captured from the specs, and both tugboats and the e2e and docs Lofts
rebuilt by script.

Planning time, before and now (Node, ms): a 64-point circle under an L 1.3 and 2.4; a 128-point circle under a wing 10.0
and 4.3; a 120-point gear under an L 2.4 and 35.7; 24 slices from a 128-point circle to a wing 34 and 75.7.

Limits:

- Three slices still depend on facing, nearly always by under 0.02 %. The exceptions found are an ellipse under an S
  (6.7 %) and a circle under an S with small Twists (1.5 %, 2 of 960).
- Lofts needing more than 256 shared stations: at most 1.1 % on large ellipse pairs (measured on an earlier version of
  this change).
- Two like polygons or gears set half a tooth apart, with a Twist, are a true tie and still depend on facing.
- With a Twist, the "Twist not followed" notice shows on slightly fewer Lofts overall, but newly on 28 of 1,200, all of
  which already showed it when drawn facing another way.

### Equal point counts (`core-180`)

`core-172` left outlines with equal numbers of points as they were, so 5 points over 5, the extra ones on different
sides, joined a corner to a side point: a 20 x 10 to 16 x 6 mm Loft, 6 mm tall, gave 869.576 mm3 where 872 is right.

Removing that gate was not enough on its own. A pair joined with every point counted was taken as corner to corner
whenever its walls came out flat enough, and a corner joined to a side point beside it can pass that. It now counts only
if, when both outlines have the same number of real corners, every corner shares a station with a corner of the other.
When the numbers differ some corner has to join a point on a side, and the drawn order says which (a house shape over a
rectangle with a point under its ridge).

| Rejected | Why |
|---|---|
| Removing the equal-count gate alone | Two rectangles still missed in 179 of 400 cases (329 before) |
| Accepting corner matches made by distance | Changed 3 twisted Lofts with unequal counts that `core-172` had right |
| Using the corners-only plan when it is not corner to corner itself | At most 5 more cases per 400, for a wider change |

Measured on random shapes, 2,800 Lofts per row. A miss is a volume that differs from the same outlines without the
extra points.

| Case | Misses, before and after | Crossing walls | Differs from its mirror image |
|---|---|---|---|
| Two slices | 2,645 to 246 | 9 to 0 | |
| Upper outline drawn turned | 2,798 to 359 | 14 to 0 | |
| Typed Twist up to 90 degrees | 2,796 to 438 | 15 to 5 | 68 to 0 |
| Three slices | 2,775 to 106 | 23 to 0 | 232 to 50 |

No drawn point was lost, and 1,920 solids built with no open edge. Unchanged: aerofoils, circles and ellipses (also
with side points), rounded rectangles, regular polygons, Ls, rectangle to rhombus, 6,000 random pairs with equal counts
and no side points, and the tugboat, wing and wing-load fixtures (the two wings compared from their curves, without tip
offset and washout). Changed: 16 of 72 hand-made flat-bottomed foils of 8 to 12 points, by at most 0.06 % (1.7 % with a
Twist).

**Saved Lofts with points along straight sides can change shape.** In practice only these do. Change in volume, median,
95th percentile and largest: two slices 1.2, 11.5 and 31 %; drawn turned 1.6, 11 and 62 %; three slices 1.1, 8 and
62 %; typed Twist 4.0, 29 and 216 % (the largest a thin L at a steep Twist that falls back).

Limits:

- When one outline has more real corners than its neighbour, a side point can still be joined to a corner. `core-195`
  below stops that pair deciding for the other pairs of the same Loft.
- A wrong corner is still joined in about 10 of 2,800 plain cases, 14 drawn turned and 34 twisted.
- Side points on the same side of each outline, at different shares, are still joined one to one (8 to 9 % of two-slice
  cases). It matters only where the wall is curved.
- 18 of 2,800 twisted Lofts and 1 three-slice Loft end farther from the right volume than before: the corner-matched
  walls appear to cross, so the pair falls back. In a separate run of 8,000 twisted pairs, crossing walls went from 39
  to 10, 8 of them new.

Time, before and after (Node, median of 9): 40 circles by 200 points 37.5 and 37.9 ms; a 40-slice twisted wing 55 and
65 ms; 40 random outlines of 250 points 71 and 71 ms; 40 irregular outlines of 250 points, mostly in line, 72 and
130 ms.

### One slice with another number of corners (`core-195`)

The choice between counting corners and counting every point was made once for the whole Loft. With three or more
slices, one with another number of corners could make a pair lose the match it had by every point, so corners-only
matching was refused for all of them, and a pair with equal corners stayed joined corner to side point. Now only the
pair that would lose its match counts every point again; the rest stay on corners. Ring length and station order are
still shared, so:

- A counted pair can put a side point somewhere other than its share of the way along. The pairs above bend their scale
  there too, so they still join each point of a side to the same share of the matching side.
- A point on a side that a counted pair joins to a corner shares that corner's station, and no station repeats on both
  rings of a pair.
- The mixed plan is refused where its walls, built with their Twist, would cross and those of the plan with every point
  counted would not.

Examples, slices 6 mm apart. 20 x 10 with a point halfway along the bottom side, 16 x 6 with one halfway along the top
side, then a house 12 wide, 5 to the eaves and 3 more to the ridge: the lower pair goes from 870.79 to 872 mm3 and the
whole Loft is 1396 mm3. 20 x 10, 8 x 16 and a house 8 x 12 + 4, the same way: the lower pair goes from 956 to 1056 mm3.
A house 20 x 10 + 5 under three rectangles with side points: two upper pairs go from 1139 to 1160 and from 708.96 to
756 mm3.

| Rejected, on 348 random Lofts whose mend was cancelled | Why |
|---|---|
| Always counting corners only | Leaves 2 cancelled, but loses a drawn match (a ridge over the point drawn for it) in all 363 pairs that had one, and 13 new crossings |
| No crossing check | Leaves 15, with 12 new crossings |
| No bent scale above a counted pair | Leaves 124 |
| Chosen | Leaves 26, no new crossing |

Measured on random shapes.

- 7,700 Lofts of 3 to 5 slices, some twisted: 494 had a cancelled mend before, 48 after. 467 changed as drawn; median
  change 0.4 to 1.4 % by group, largest 15.0 %. Whole-Loft volume ended nearer that of the same Loft without its side
  points in 301 and farther in 166, because errors that used to cancel no longer do. Pair by pair in the untwisted runs,
  pairs with equal corners got nearer 347 times and farther 3 times (under 0.5 %).
- 21,211 Lofts of 2 to 5 slices (rectangles, trapezoids, houses, arrows, Ls, triangles, hexagons, circles): 947 changed,
  none newly crossed itself and no drawn point was lost. All 5,285 two-slice Lofts and every Loft without side points
  were unchanged. Among the changed ones, 19 depended on the way they faced by over 0.1 % before and 19 after.
- Project Lofts: 668 captured from the specs, both tugboats and the end-to-end ones rebuilt by script are bit-identical.
  `airfoil-wing.json` and `wing-loads.json` were not compared directly.

**Saved Lofts of three or more slices with points along straight sides can change shape**, by the figures above.

Limits:

- One twisted four-slice Loft in the design set (1 of 700) does newly cross.
- In a few Lofts a dependence on the way the outlines face is new, at most 3.9 %.

Planning time is unchanged on ordinary Lofts (a 24-slice wing 8.4 ms, a gear under an L 34 ms); 24 rectangles with two
houses among them went from 10.7 to 11.5 ms (Node).

### Straight sides of rounded outlines (`core-181`)

A rounded rectangle counts as a curve, so a point partway along one of its straight sides was not looked past and
pinched the Loft: 20 x 10 r2 to 16 x 6 r2, 6 mm tall, 8 chords per corner, gave 847.766 mm3 with the point and 850.915
without it.

One outline cannot say whether such a point is on a side or is a sample of a curve: a slot looks like a flat-bottomed
wing section. Two neighbours can. Points in line with a side of a curve are looked past only when what is left of it and
of a neighbouring slice is the same number of steps running the same way all round (wall warp at most 1/1000, a turn of
the whole outline taken out). The `core-180` check then decides as before. Beside an arc a point must also be within 0.3
degrees of the side as seen from its nearer end, or the first chord of a fine arc is swallowed.

| Rejected | Why |
|---|---|
| Dropping the curve check for one outline | Swallows arc ends: 6 of 600 rounded pairs without side points and 20 of 600 rounded-over-circle Lofts changed, by up to 26 % |
| Looking past points wherever the "half the warp" rule passes | 344 of 1,000 D sections changed (median 1.5 %, most 30 %) |
| A warp threshold of 5e-3 or 2e-2 | 2 and 92 of 1,000 D sections changed |
| Judging flat walls from the planned start vertex | Missed 56 of 200 drawn turned (ignoring the start: 11 of 300) |

Measured on random Lofts, 400 per cell. A miss is a volume that differs from the same Loft without the side points.
Before and after:

| Outlines | Two slices | Twist up to 90 degrees | Drawn turned | Three slices |
|---|---|---|---|---|
| Rounded rectangles | 313 to 0 | 319 to 7 | 325 to 13 | 327 to 0 |
| Slots | 366 to 0 | 388 to 25 | 381 to 14 | 391 to 0 |
| Some corners rounded | 360 to 0 | 367 to 3 | 353 to 12 | 373 to 0 |
| Different chord counts per corner | 107 to 53 | 359 to 304 | 109 to 69 | 187 to 73 |

No drawn point was lost, no Loft ended farther from the right volume than before, no walls newly crossed, mirrored Lofts
that did not match fell from 642 to 1, and 400 solids built with no open edge. Bit-identical: aerofoils, flat-bottomed
and D sections, circles and ellipses, regular polygons, Ls, rectangles, rectangle to rhombus, random polygons, and
rounded rectangles without a side point, alone or over a circle, rectangle or aerofoil.

**Saved Lofts with a point on a straight side of a rounded outline, next to a slice with matching rounding, change
shape.** Change in volume, median, 95th percentile and largest of 1,000: rounded rectangles of any proportions 0.41, 6.6
and 18 %; proportions within 10 % of each other 0.04, 0.3 and 0.9 %; slots 0.45, 3.1 and 9.5 %; two corners rounded 0.67,
7.2 and 25 %; with a Twist 1.8, 10.5 and 37 %. In three slices, the joint from a mended slice to a foil or circle also
moves, by up to 3 %, to what it is without the point.

Limits:

- Outlines whose sides and arcs run differently, such as rounded trapezoids with different slants, are not mended (132 of
  400 still miss, median 1.9 %, most 10.8 %). Mending them also changed D sections.
- Different chord counts per corner: 53 of 400 still miss (median 0.9 %).
- Points typed to 0.1 mm are often too coarse for the warp limit (85 of 500 right with 8 chords per corner, 361 with 2);
  0.01 mm or finer was right in 500 of 500.

Time, before and after (Node, median of 9, noisy computer): 40 circles by 200 points 43 and 43 ms; a 40-slice twisted
wing 85 and 98; 40 irregular outlines of 250 points, mostly in line, 164 and 132; 40 rounded outlines of 36 points 26 and
26, plus one side point each 27 and 52; 40 rounded of 133 points 100 and 197; 40 flat-bottomed foils of 200 points 59 and
67.

## Hinges (`core-095`, 2026-11-29)

`hinge.butt` and `hinge.clevis` are composites built from cylinders, boxes, cones and booleans: no new native op.
`src/core/hinge/dimensions.js` resolves every number once, and the recipes only emit records.

- **One keep-out rule does three jobs.** A cylinder of the knuckle radius plus the outer gap, over the other side's
  knuckles, cuts each half's leaf where the other side's knuckles turn (to half the axial gap, so no cut face lies on a
  knuckle's end face), and the same cylinder to the full gap is the hidden `keepOutA` / `keepOutB` a person subtracts
  from their own bodies. Because it is round about the axis, it holds at any pose.
- **Range of motion is 2D.** Every part is a prism along the axis, so a collision is asked in the section across it:
  two rectangles' overlap, outside the keep-out disc's faceted inradius (`src/core/hinge/motion.js`). It matches the
  closed forms for centred and tangent leaves to 0.1°.
- **Facets are fixed by the hinge, not the document resolution**: at least 48, a multiple of 8 (a teardrop's 45°
  tangent is a vertex), and enough that each faceted gap stays three quarters open. Nested round parts share a count
  and phase, so a pin's polygon sits inside its bore's at any pose.
- **Measured**: every op × pin × pin style × nut style combination is closed, and so is the PiPiece flow (a box
  unioned with `clevis`, less `keepOutB`). Not closed: a body whose top face is coplanar with a butt leaf's top face
  unions with 2 open edges (`core-097`).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
