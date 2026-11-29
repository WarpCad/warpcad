---
title: Hinges — print-in-place and bolted butt hinges and clevis pivots, placed from the Library
category: core
kind: feature
priority: medium
model: opus
milestone: none — Findings table, requested by the owner 2026-11-29
depends: []
status: done
---

> **Retirement note (2026-11-29):** the core half shipped. The split follows the `core-074` / `ui-080` line this file
> allows: the Library rows, the Inspector, the Assistant entries, `docs/hinges.md`, its media and `e2e/hinges.e2e.js` are
> `ui-165`. Neither op has `ui`, so no one can place a hinge from the app yet.
>
> **What shipped.** `hinge.butt` and `hinge.clevis` (registered with `separateParts`, drill parts `keepOutA`,
> `keepOutB` and `boltBore`). `src/core/hinge/dimensions.js` resolves every number and every refusal
> (`HingeParameterError` with `param`). `motion.js` gives the range of motion in the section across the axis, `readouts.js`
> the readouts, History summary and bought hardware, and `catalogue.js` the four Library rows and every Inspector field
> with its group and when it applies. `hardware.washer` gained `type` (`plain`, `split`, `disc`) and `hardware.nut` gained
> `type` (`hex`, `nyloc`), both defaulting to what saved projects already build. The bill of materials lists a bolted
> hinge's bolt, nut and washers, or a rod hinge's rod. The tables are new: DIN 127 B split washers M2–M12 and DIN 2093
> series A disc springs M3–M12 (`spring-washer-specs.js`), and ISO 10511 nyloc heights M3–M12 (`nut-specs.js`). Each
> source is cited in its file. M5 split reads 5.1 / 9.2 / 1.2 mm.
>
> **Different from the file below** (`TODO/OWNER.md` Q161 asks the owner to confirm):
>
> - **A bolted hinge's knuckle Ø and lug thickness are derived**, because the file's fixed defaults conflict: an M5
>   counterbore holding the head, a split washer and a plain washer is 7.2 mm deep (more than a 5 mm lug), and a 10 mm
>   washer needs more than a 12 mm lug. M5 clevis: 15 mm knuckles, 9.5 mm lugs, 24.6 mm long, **M5 × 20 (needs ≥ 19.6
>   mm)**, not M5 × 25. A butt hinge's head and nut stand proud by default (its 7.68 mm knuckles cannot hold a recess).
> - **Bolt sizes are metric only** (M1.6–M20). Spring washers stop at M12 and nyloc nuts start at M3 (the tables'
>   ranges), and a missing row is refused by name. **Bolt head** is socket or hex (hex from M10). **Fit** is close or
>   loose: a tap fit would thread the bolt into the print.
> - **The keep-outs and bolt bore are hidden**, not translucent, so an export writes only the printed halves and the
>   hardware. They are still selectable as sub-part operands.
> - **The pose clamps and warns** (a readout warning), as the file says, rather than refusing.
> - A bolted or rod hinge's keep-out gap is the knuckle gap (there is no radial clearance to use). A rod pin's bore wall
>   is 1.2 mm, like a printed pin's.
> - A heat-set insert's hole defaults to 1.3 × the bolt and its depth to 2 × the bolt (`insertDiameterMm`,
>   `insertDepthMm`, params the file did not list).
> - Leaf screw holes are countersunk for a metric flat-head size.
>
> **Found and filed.** `core-097`: a body whose top face is coplanar with a butt leaf's top face unions with 2 open edges
> (a kernel weld case, `core-091`'s family). Every other combination is closed, the PiPiece flow included. `core-098`:
> the one-step "hinge between two bodies" (the manual path is eight actions). `ui-165` also records that Union must take
> the hinge's part **first**, or the whole hinge is retired.

## Goal

Owner request, 2026-11-29: "I want to be able to easily add hinges, both print in place ones, and ones that use a
bolt to hold them together. For example, I want to add a hinge to the PiPiece camera that allows the camera and screen
to pivot (making it easier to see the screen when it's on a telescope). This would use a M5 bolt with a spring washer."

Today the only way to make a hinge is by hand: two cylinders per knuckle, a bore, a pin, the clearances worked out on
paper, and the bolt, nut and washers placed one at a time from Hardware. Nothing keeps those numbers consistent when one
changes.

**Done** looks like this. A **Hinges** section in the Library offers a butt hinge and a clevis pivot, each in a
print-in-place or a bolted form. Dragging a row into the view places a complete, posed hinge. Selecting it shows every
dimension below in the Inspector, and edits rebuild it with the clearances, bore, bolt length and hardware kept
consistent. A person can union each half onto their own bodies and subtract the keep-outs, and the result prints and
turns. For the bolted forms, the bill of materials lists the bolt, nut and washers the hinge needs. The PiPiece example
below works end to end, with an M5 bolt and a split spring washer.

## Terminology

Use these names in code, the Inspector, History and `docs/hinges.md`. Several are easy to get wrong ("barrel hinge" is a
concealed cabinet hinge, not "a hinge with no leaves"; "spring washer" means different parts in UK and US usage).

| Term | Meaning here |
|---|---|
| **Hinge axis** | The line the two halves rotate about. Along +X in the hinge's own frame. |
| **Leaf** | The flat plate on each half of a butt hinge, fixed to one body. Leaf A and Leaf B. |
| **Knuckle** | A short cylinder around the hinge axis, also called the barrel or curl. Knuckles alternate between the leaves: A, B, A, … |
| **Knuckle count** | The total number of knuckles on both leaves. 3 or 5 is usual. |
| **Pin** | The axle through every knuckle. Printed, a bought steel or filament rod, or a bolt. |
| **Bore** | The hole through a knuckle or lug that the pin turns in. |
| **Radial clearance** | Gap per side between the pin and its bore. |
| **Axial clearance** (knuckle gap) | Gap along the axis between neighbouring knuckles of opposite leaves. |
| **Butt hinge** | Two rectangular leaves joined by alternating knuckles. The common door or box-lid hinge. |
| **Clevis** (fork) | A U-shaped fork with two **lugs** (ears) and a bore through both. |
| **Tang** (eye, tongue) | The single lug that sits between the clevis lugs. A clevis and tang together is a **knuckle joint** or **clevis pivot**. |
| **Lug** | A tab with a rounded end and a bore. The clevis has two lugs and the tang has one. |
| **Print-in-place** | Printed already assembled. The pin is fused to one half and turns freely in the other half's bore. |
| **Captive pin** | Print-in-place pin style: a cylinder fused to the outer knuckles that passes through a larger bore in the inner ones. |
| **Cone pin** | Print-in-place pin style: each knuckle face carries a male cone that sits in a female conical socket on its neighbour. At 45° it prints without support. |
| **Teardrop bore** | A bore whose top is a 45° point instead of an arc, so a horizontal bore prints without sagging. |
| **Counterbore** | A flat-bottomed recess that sinks the bolt head (and its washer) flush. |
| **Nut trap** | A hex pocket that holds the nut so it can't turn, letting the bolt be tightened from the head alone. |
| **Friction pivot** | A bolted pivot clamped hard enough that friction holds it at any angle. This is the PiPiece case. |
| **Preload** | The axial clamping force a spring washer keeps on the stack as the plastic creeps. |
| **Spring washer (split lock washer)** | DIN 127 B: a split ring twisted into a helix. This is what "spring washer" means in the owner's request. |
| **Disc spring (Belleville washer)** | DIN 2093: a coned disc. It gives steadier preload than a split washer and is the usual choice for a friction pivot. Offered as an alternative, not the default. |
| **Nyloc nut** | ISO 10511: a hex nut with a nylon insert, which keeps it from backing off as the pivot turns. |
| **Grip length** | The total thickness the bolt clamps: lugs, axial clearances and washers. |
| **Pose angle** | The angle Leaf B or the tang is shown at, so a person can check clearance against their bodies. 0° = flat open. |

## Design

### Two ops, one shared resolver

Both ops are creation composites (`operandCount: 0`) in a new `hinge.*` namespace, in the shape of `thread.pair` and
`gear.pair`. One record makes every part, so the clearances can't drift apart.

- **`hinge.butt`**: two leaves, `knuckles` alternating knuckles, and a pin the full length.
- **`hinge.clevis`**: a clevis (two lugs, optionally joined by a base plate) on side A, a tang on side B, and a
  pin or bolt through all three. This is the PiPiece camera-to-screen pivot.

The shared parameters and every derived number go in framework-free `src/core/hinge/` (`catalogue.js` for the schema,
`dimensions.js`, `readouts.js`), mirroring `src/core/thread/` and `src/core/gear/`. The recipes only build geometry from
the resolved numbers.

### Parameters

Millimetres and degrees. Each default below is this file's choice; see "Defaults to confirm".

**Every hinge**

| Param | Butt default | Clevis default | Notes |
|---|---|---|---|
| `pin` | `printInPlace` | `bolt` | `printInPlace` \| `bolt` \| `rod` (a bought pin; the bore is sized from `rodDiameterMm` and `fit`) |
| `lengthMm` | 40 | derived | Butt: overall length along the axis. Clevis: lug thicknesses plus clearances (a readout). |
| `knuckles` | 5 | 3 (fixed) | Butt only, integer ≥ 2. The clevis always has three: lug, tang, lug. |
| `knuckleDiameterMm` | 8 | 2.4 × bolt Ø (12 for M5) | Knuckle or lug outside diameter. |
| `axialClearanceMm` | 0.4 | 0.3 | Knuckle gap. |
| `angleDeg` | 0 | 0 | Pose angle. Rotates side B about the axis. Never changes the geometry of either half. |

**Butt leaves**: `leafWidthMm` 15 (axis to outer edge), `leafThicknessMm` 2, and `leafAlign`, `tangent` (default: the
leaf's mounting face is tangent to the knuckles, so it sits flat on a body) or `centred` (the axis is in the leaf's
mid-plane). `leafHoles`: `none` (default, for unioning) or a countersunk-screw size from the fastener table, with
`leafHoleCount` 2 per leaf.

**Clevis lugs**: `lugLengthMm` 15 (axis to the lug's base), `clevisLugThicknessMm` 5, `tangThicknessMm` 5, `clevisBase`
`plate` (a bridge joining the two clevis lugs at their base) or `none` (each lug unions to the body on its own).
`baseThicknessMm` 3.

**Print-in-place** (shown only when `pin` is `printInPlace`): `pinStyle` `captive` (default) or `cone`,
`pinDiameterMm` (default half the knuckle Ø), `radialClearanceMm` 0.4, `bore` `teardrop` (default) or `round`,
`coneAngleDeg` 45 (cone style only).

**Bolted** (shown only when `pin` is `bolt`):

| Param | Default | Notes |
|---|---|---|
| `boltSize` | `m5` | Any metric or imperial size in `bolt-specs.js`. |
| `boltType` | `socket` | The fastener table's head types. |
| `fit` | `close` | Bore diameter from `bolt-specs.js`'s `fitDiameterMm` for the size and fit (M5 close is that table's number, not retyped here). |
| `head` | `counterbore` | `counterbore` \| `proud`. The counterbore is sized for the head plus every washer under it. |
| `nutStyle` | `trap` | `trap` (hex pocket in the far lug) \| `proud` (the nut stands outside) \| `insert` (heat-set insert bore, `joint.screwBoss`'s rule) \| `selfTap` (pilot at 0.8 × Ø, `SELF_TAP_PILOT_RATIO`) |
| `nutType` | `hex` | `hex` \| `nyloc`. Nyloc needs a new ISO 10511 row set in `nut-specs.js`. |
| `springWasher` | `split` | `none` \| `split` (DIN 127 B) \| `disc` (DIN 2093, Belleville) |
| `springWasherAt` | `head` | `head` \| `nut`. Under the head is the default, because a nut trap leaves the head as the only side that turns. |
| `plainWashers` | `head` | `none` \| `head` \| `nut` \| `both`. ISO 7089, the existing `washer-specs.js`. |

Clearance and fit numbers come from the existing tables (`bolt-specs.js`, `fit-clearances.js`, `washer-specs.js`,
`nut-specs.js`, `thread-pitches.js`). None is retyped in a hinge file.

### Parts each record emits

Every part has a stable name, so the existing sub-part operands (`ui-040`, `ui-035`) can pick it.

- **`leafA`** and **`leafB`** (butt), or **`clevis`** and **`tang`** (clevis): the printed halves, knuckles and bores
  included. A print-in-place captive pin is fused into `leafA` / `clevis`, so each side is one closed solid and the
  two never touch.
- **`keepOutA`** and **`keepOutB`**: drill parts (`DRILL_PARTS`, `core-064`'s rule), translucent like a thread cutter.
  Each is a cylinder of `knuckleDiameterMm / 2 + radialClearanceMm` over the **other** side's knuckles, extended by the
  axial clearance. Subtracting `keepOutB` from the body that `leafA` is unioned to stops that body fusing to B's knuckles,
  at any pose angle: the knuckles are cylinders about the axis, so the keep-out does not depend on `angleDeg`.
- **Bolted only**: `boltBore`, a drill part that carries the bore, counterbore and nut trap on past the lugs, so a body
  unioned over a lug is bored out too. Plus `bolt`, `nut`, `springWasher` and `washer`, built by the existing
  `hardware.bolt` / `hardware.nut` / `hardware.washer` records (not copies), hidden from print export the way a placed
  bolt already is, and tallied by `src/core/bom.js`.

### Derived numbers (readouts, computed in `core/hinge/readouts.js`, never in a component)

- Bore Ø; minimum wall around the bore; pin-to-bore radial clearance actually achieved.
- **Grip length**, and **bolt length needed** = grip + washers under the head + (nut height + 1.5 × pitch protrusion if
  the nut stands proud, or the engagement depth for trap, insert or self-tap). The readout picks the shortest stock
  length in the bolt table that fits: "M5 × 25 (needs ≥ 21.4 mm)". With no stock length long enough, the record is
  refused by name.
- **Range of motion** for the bare hinge, analytic for flat leaves and round lugs: the angles at which the leaves (or the
  tang and the clevis base) meet. Collisions with the person's own bodies are out of scope.
- The spring washer is modelled at its flat (compressed) thickness; the readout notes its free height.

### Refusals (structured errors with the param named, as `ThreadParameterError` does)

`knuckles` < 2; a knuckle shorter than 2 × the axial clearance; a radial clearance that leaves the knuckle wall under
`JOINT_WALL_MM` (1.2 mm); a bolt bore leaving under `SCREW_BOSS_WALL_MM` (2 mm) of wall; a nut trap deeper than its lug
minus a 1.2 mm floor; a counterbore deeper than its lug; a cone that meets the pin's own bore; `angleDeg` outside the
range of motion (the pose clamps and says so, rather than building an interfering pose).

### Out of scope, as follow-ups once this lands

- A one-step **"Hinge between two selected bodies"** operation that picks an edge, places the hinge and does the unions
  and subtracts. This task's docs example shows the manual path. If that path is more than six actions, the
  implementing run files the follow-up rather than building it here.
- Stops and detents (ratchet faces on the clevis lug faces), living hinges, lift-off (pintle and gudgeon) hinges,
  piano (continuous) hinges as their own type, spring-return hinges, shoulder bolts (ISO 7379).
- Modelling friction torque or preload as a number.

## Interaction model

- **Precondition**: nothing, for placing (a creation, `operandCount: 0`). Editing needs exactly one hinge selected;
  with anything else selected the hinge fields are absent, not disabled and empty. Attaching a hinge to bodies uses the
  existing Union and Subtract, which stay gated on their own operand counts (exactly two, sub-part aware). This task adds
  no operation.
- **Trigger**: a **Hinges** section in the Library (`src/core/library.js` `SECTION_DEFINITIONS`, `collapsible: true`
  like Gears and Threads; no component names a hinge kind). Four rows in this order: *Print-in-place hinge*
  (`hinge.butt`, `pin: printInPlace`), *Bolted hinge* (`hinge.butt`, `pin: bolt`), *Bolted clevis pivot*
  (`hinge.clevis`, `pin: bolt`), *Print-in-place clevis pivot* (`hinge.clevis`, `pin: printInPlace`). Dragging a row arms
  placement: the ghost follows the pointer (mouse or touch) and commits on release, as every Library row does. It is
  never inserted at the origin.
- **Feedback**: the hinge appears under the pointer, axis along the view's X, leaves flat on the grid at pose 0°. It
  becomes the selection and the Inspector opens. History reads `Clevis pivot 1 · M5 · split washer` or
  `Hinge 1 · print-in-place · 5 knuckles`, built from the record so an edit never leaves a stale name. Keep-outs and
  the bolt bore render translucent, as tool parts. The bolt, nut and washers render as hardware.
- **Selection response**: Inspector groups **Type** (pin, pin style), **Size** (length, knuckles, knuckle Ø),
  **Leaves** or **Lugs**, **Clearances**, **Hardware** (bolted only: bolt size and type, fit, head, nut style and type,
  spring washer and its side, plain washers), and **Pose** (angle). Fields that don't apply to the chosen `pin` are
  absent. If the catalogue schema can't yet hide a field by another field's value, that is added in
  `core/hinge/catalogue.js` and the shared Inspector schema code, not in a hinge-specific component. Read-only readouts
  as listed under Derived numbers. Edits go through `ui-052`'s composite-params path, so a union that consumed `leafA`
  is repaired, not orphaned. The move/rotate gizmo attaches as for any body. Changing **Pose** with the gizmo is not
  offered: it rotates the whole hinge.
- **Selection count**: n/a for creation; exactly one for editing.
- **Small-screen behavior**: Hinges is a collapsible group in the phone Library sheet. The Inspector is the existing
  bottom sheet. Every row and field keeps a 44 px tap target; `knuckles` is a stepper; pickers are native selects at
  phone width.
- `data-testid`s follow the registry (`library-row-hinge.butt`, `library-row-hinge.clevis`, plus each row's choice) and
  each field carries `data-testid="hinge-<param>"`.
- **The Assistant and MCP** reach both ops through the one tool registry: `create` offers them, and `set_params` reaches
  every field (`ai-054`'s rule). The tool descriptions use the terminology above and describe `knuckles` as a whole
  number (`ai-053`).

## Documentation

- **Page**: new `docs/hinges.md`, with a sidebar entry (`.claude/commands/docs.md` Step 4), the terminology table in
  plain words, and a pointer from `docs/hardware-library.md` for the spring washer and nyloc additions.
- **Example 1, print-in-place** (verbatim steps, millimetres): "Open the Library, expand **Hinges**, drag
  **Print-in-place hinge** into the view and release. In the Inspector set **Length** 40, **Knuckles** 5,
  **Radial clearance** 0.4. Export it and print it flat, with the hinge axis parallel to the bed and no supports. Snap
  the knuckles free with a gentle twist."
- **Example 2, the PiPiece camera and screen** (verbatim): "Place a box for the camera housing and a box for the
  screen housing. Drag **Bolted clevis pivot** into the view and release. Set **Bolt** to **M5**, **Spring washer** to
  **Split**, **at head**, **Nut** to **Trap**. Read **Bolt length needed** (M5 × 25). Snap the clevis's base to the
  camera housing's top edge, and turn **Pose** to 90° to check the screen housing clears. Select the camera housing and
  the hinge's **clevis** part and press **Union**; do the same with the screen housing and **tang**. Then subtract
  **keepOutB** from the camera housing and **keepOutA** from the screen housing. Print both, press the nut into its trap,
  put the spring washer under the bolt head, and tighten until the screen holds its angle." Explain why a split washer
  works but a disc spring holds a steadier friction, and why the nut trap means tightening from the head.
- **Media**: `e2e/docs/hinges.docs.js` produces a still of the Inspector for a bolted clevis
  (`docs/screenshots/hinges-clevis-inspector.png`) and a short movie of the drag-in
  (`docs/media/hinges-place.gif`), both embedded in `docs/hinges.md`. Encode the movie through a scoped `moviesDir`,
  never `npm run docs:gifs`, which rewrites every GIF.

## Affected files

- `src/core/hinge/catalogue.js`, `dimensions.js`, `readouts.js`, `motion.js` (range of motion), each with a spec.
- `src/core/kernel/recipes/hinge.common.js`, `hinge.butt.js`, `hinge.clevis.js`, each with a spec.
- `src/core/kernel/tables/spring-washer-specs.js` (new, DIN 127 B split and DIN 2093 disc, M2–M12, each source cited
  in the file the way `washer-specs.js` does; M5 split should read about 5.1 id / 9.2 od / 1.2 thick, checked against
  the standard and not taken from this file). `nut-specs.js` gains ISO 10511 nyloc heights.
- `src/core/kernel/recipes/hardware.washer.js` (`type: plain | split | disc`, defaulting to `plain` so saved projects
  are unchanged) and `hardware.nut.js` (`type: hex | nyloc`, defaulting to `hex`).
- `src/core/kernel/registry.js` (register both ops with `ui`; `DRILL_PARTS` for `keepOutA`, `keepOutB`, `boltBore`).
- `src/core/library.js` (`SECTION_DEFINITIONS`, `ROW_ORDER`), `src/core/bom.js` (the hinge's hardware parts).
- `src/ai/tools/` only if `create` or `set_params` need more than the registry gives them.
- `docs/hinges.md`, `docs/hardware-library.md`, `e2e/hinges.e2e.js`, `e2e/docs/hinges.docs.js`.

## Defaults to confirm (log as one `TODO/OWNER.md` question when this ships)

Radial clearance 0.4 mm and axial 0.4 mm (butt) / 0.3 mm (clevis); captive pin over cone as the print-in-place default;
teardrop bore on by default; split washer as the default spring washer (the owner named it) with disc offered; spring
washer under the head; nut trap by default; knuckle Ø 2.4 × bolt Ø for the clevis.

## Effort

L. The geometry, clearances and refusals are the Opus half. The Library rows, docs and e2e follow the `ui-080`
pattern. If one run can't hold it all, split along the same line `core-074` / `ui-080` did and say so in this file.

## Testing

- **Numerics** (`toBeCloseTo`, 0.01 mm): bore Ø equals the table's fit diameter for each bolt size; knuckle positions
  alternate A, B, A with the stated axial gap; the knuckle lengths sum with the gaps to `lengthMm`; grip length and
  bolt length needed for M3, M5 and M8 with each nut style; the chosen stock length is the shortest that fits; the
  range of motion for tangent and centred leaves; `angleDeg` rotates side B about the axis and leaves side A unmoved.
- **Fit proof**, as `core-074`'s was: pin ∩ the other side's bore has volume under 0.1 % of the pin at the default
  radial clearance; with clearance 0 it does interfere (a control that proves the test can fail); `leafA ∩ leafB` is
  empty at every pose angle in the range, sampled at 15°; the bolt ∩ each lug is empty at `close` fit.
- **Keep-out proof**: a box unioned to `leafA` minus `keepOutB` does not intersect `leafB` at pose 0°, 90° and the range
  limit.
- **Degenerate cases**: every refusal under Design, each named by its param; `knuckles` of 2, 3 and an even 4; a
  0.05 mm clearance (accepted, warned); the largest and smallest table bolt; a disc washer with a counterbore; a pose at
  exactly the range limit.
- **Watertight**: every op × pin × pin style × nut style combination is closed (`watertight.js`), and so is a box
  unioned with `clevis` minus `keepOutB`, the PiPiece flow. That flow exercises the subtract path `core-091` and `core-094`
  were filed against, and if it leaves open edges, file a finding rather than widening this task.
- **Saved projects**: a `hardware.washer` and a `hardware.nut` record without `type` still build exactly as before.
- **A real `e2e/hinges.e2e.js` that navigates to `/`**: drag *Bolted clevis pivot* in, set M5 with a split washer and
  assert the bolt-length readout; change Pose and assert side B's bounding box turns; drag *Print-in-place hinge* in as
  a **second** hinge and confirm **both remain**; union `clevis` with a box and subtract `keepOutB`, and confirm the
  result and that `tang`, the bolt and the washers survive the union (`ui-141`'s failure). Then save, reload and confirm
  the hinge and its params come back.
- Runs at **phone, tablet and laptop** with a snapshot at each, and on **Chromium, Firefox and WebKit**. It touches the
  WebGL viewport, the kernel worker and persistence.
- **Acceptance scenarios to re-drive**: 1 (two bodies remain), 2 (hardware property edit, now with washer and nut types),
  3 (Library drag and snap), 4 (boolean gating with sub-part operands), 5 (hidden-part boolean: the keep-outs and bolt
  bore), 6 (group vs sub-part selection), 7 (touch-only navigation with a hinge in the scene), 10 (save and reload),
  11 (export a hinge and open it elsewhere).
- **Closed findings re-run**: `core-064` (a subtract's tool part survives) with `keepOutB`; `ui-141` (a toolbar boolean
  on a group part keeps the other parts) with `clevis`; `core-089` (a merged assembly exports open edges) on a unioned
  hinge; `ui-053` (the first Library drag after Escape is ignored) and `ui-072` (the second phone Library drag) on a
  Hinges row; `ai-053` (counts described as millimetres) on `knuckles`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
