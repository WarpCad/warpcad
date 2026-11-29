---
title: Hinges section in the Library, drag-to-place, and the hinge Inspector
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, split from core-095 on 2026-11-29 (the ui-080 half of the core-074 / ui-080 line)
depends: [core-095, ui-052]
status: done
---

> **What shipped (2026-11-29).** **Hinges** is a collapsible Library section with **two** rows, not four:
> **Hinge** (`hinge.butt`) and **Clevis pivot** (`hinge.clevis`), each with a **Pin** choice picked before the
> drag. Its options come from `HINGE_LIBRARY_ROWS` (`HINGE_UI` in `src/core/hinge/catalogue.js`). The Library keys
> every row by op, so four rows would have needed a separate row id; core-095's own test ids
> (`library-row-hinge.butt` "plus each row's choice") assumed this shape. The Inspector reads `hingeParamSchema`
> (every applicable field at the value it builds with, `knuckles` and `leafHoleCount` as whole-number steppers,
> `data-testid="hinge-<param>"`), under group headings that `ParamFields.vue` now renders from a generic `heading`
> hint. The readouts and warnings come from `hingeReadouts`, and History and the bill of materials use
> `hingeSummary`. The Assistant's `create` offers both ops through `ui`.
>
> **Union order:** the toolbar decides it, not the docs. `booleanRecord` puts a group's part first for Union and
> Intersect whichever was picked first, so the hinge's tang and hardware survive either order. Subtract is never
> reordered. A ui-040 e2e test that pinned the old result (the group's other cube gone) now asserts the new one.
> The e2e and `docs/hinges.md` subtract the keep-out **before** the Union, because a selection holds one part per
> body. `TODO/OWNER.md` Q162 asks the owner to confirm both calls. The printer check is `TODO/OWNER.md` X18.

## Goal

`core-095` built `hinge.butt` and `hinge.clevis` in the kernel, but nothing in the app reaches them: neither op has `ui`,
so there is no Library row, no Inspector field and no Assistant `create` entry. This task makes them reachable and
documented, exactly as `ui-080` did for threads. **Done** is `core-095`'s own Done paragraph from the person's side: a
**Hinges** section in the Library with four rows, a drag that places a posed hinge, every field in the Inspector, the
PiPiece example working end to end in the app, and `docs/hinges.md`.

Everything the UI needs is already in framework-free core, so no component names a hinge param:

- `src/core/hinge/catalogue.js`: `HINGE_LIBRARY_ROWS` (the four rows, labels and params, in order), `HINGE_FIELDS`
  (every field's label, group, kind, unit, options and a one-line description), `HINGE_GROUPS`, and `hingeFieldsFor(op,
  params)`, which returns only the fields that apply to the record's `pin` (and nut style, base, and so on), each with
  the value it builds with, derived ones included.
- `src/core/hinge/readouts.js`: `hingeReadouts` (rows and warnings, `prefix: 'hinge'`), `hingeSummary` (History's
  `M5 · split washer`), `hingeHardware` (already used by `src/core/bom.js`).
- `src/core/hinge/dimensions.js`: `HingeParameterError` with `param`, for the Inspector to point at the field.

## Interaction model

`core-095`'s Interaction model section is the spec, verbatim; read it there. What it adds on top:

- **Library**: a `hinges` section in `src/core/library.js` `SECTION_DEFINITIONS` (`collapsible: true`), with the four
  rows from `HINGE_LIBRARY_ROWS`. Give `hinge.butt` and `hinge.clevis` `ui` in `kernel/registry.js` from the catalogue
  (as `THREAD_UI` does). Two rows share an op and differ by `pin`; follow how a Library row carries a `choice` or
  fixed params (check `library.js`'s row model before inventing one).
- **Inspector**: a `PARAM_SCHEMAS` entry per op in `kernel/registry.js` built from `hingeFieldsFor`. `knuckles` and
  `leafHoleCount` are steppers (integers, never millimetres). Derived defaults (a bolted hinge's knuckle Ø and lug
  thickness) show the derived value until the person types one; typing one writes it to the record. Readouts from
  `hingeReadouts`, warnings shown as the gear and thread readouts show theirs.
- **History** reads `Clevis pivot 1 · M5 · split washer` from `hingeSummary`.
- **Assistant / MCP**: `create` offers both ops and `set_params` reaches every field (`ai-054`), with the catalogue's
  descriptions (`ai-053`: counts are whole numbers).

### Found in core-095: Union order decides whether the hinge survives

Driven in `hinge.clevis.spec.js` through `operationRecords.js`'s `booleanRecord`, the record the toolbar writes:

- **The clevis part first, then the housing** → `keepParts: true`. The result is the hinge group with the housing fused
  into `clevis`, and `tang`, `bolt`, `washer`, `springWasher` and `nut` kept. Then **Subtract** with base `clevis` and
  tool `keepOutB` (both parts of that one body) keeps everything and is closed (0 open edges).
- **The housing first, then the clevis part** → a plain Union that retires both operands, so the tang and the hardware
  are gone (`ui-141`'s symptom, from the other order).

`core-095`'s doc example says "Select the camera housing and the hinge's **clevis** part and press **Union**", which
reads as the losing order. Either the docs say "the hinge's clevis part first", or the toolbar treats a composite's
part as the base whichever was picked first. Decide which (the second is a toolbar change, not hinge-specific), and
drive both orders in the e2e spec.

## Documentation

`core-095`'s Documentation section, verbatim (page `docs/hinges.md`, the two examples, the terminology table in plain
words, the pointer from `docs/hardware-library.md`, `e2e/docs/hinges.docs.js` media through a scoped `moviesDir`). Two
corrections from what core-095 measured:

- The default bolted clevis wants **M5 × 20** (needs ≥ 19.6 mm), not M5 × 25: its lugs default to 9.5 mm so the
  counterbore holds the head, the split washer and the plain washer with a 2 mm floor. Read the number off the readout
  when the page is written.
- The Union steps follow whichever answer the Union-order question above gets.

## Affected files

- `src/core/kernel/registry.js` (`ui` and `PARAM_SCHEMAS` for both ops), `src/core/library.js`.
- `src/components/` only if the Inspector needs a field kind it lacks (a stepper exists for gears).
- `src/ai/tools/` only if `create` or `set_params` need more than the registry gives.
- `docs/hinges.md`, `docs/hardware-library.md`, `docs/README.md` (sidebar), `docs/help-slugs.json` if needed.
- `e2e/hinges.e2e.js`, `e2e/docs/hinges.docs.js`.

## Effort

M. The `ui-080` pattern, with the catalogue already written.

## Testing

`core-095`'s **A real `e2e/hinges.e2e.js`** bullet, verbatim: drag *Bolted clevis pivot* in, set M5 with a split washer
and assert the bolt-length readout; change Pose and assert side B's bounding box turns; drag *Print-in-place hinge* in as
a **second** hinge and confirm **both remain**; union `clevis` with a box and subtract `keepOutB`, and confirm the result
and that `tang`, the bolt and the washers survive the union; save, reload and confirm the hinge and its params come back.
Plus both Union orders (above).

- Phone, tablet and laptop with a snapshot at each; Chromium, Firefox and WebKit (WebGL viewport, kernel worker,
  persistence).
- **Acceptance scenarios to re-drive**: 1, 2, 3, 4, 5, 6, 7, 10, 11 (`core-095`'s list; core-095 itself could drive none
  of them with a hinge, since no control reached one).
- **A printer item**: once a hinge exports from the app, file `TODO/OWNER.md` §7's print check (`TODO/VERIFY.md`
  core-095 #1, moved here): the default print-in-place hinge turns after printing flat with no supports, and the bolted
  clevis with an M5 × 20, a split washer and a trapped nut holds an angle.
- **Closed findings re-run**: `ui-141` with `clevis`; `ui-053` and `ui-072` on a Hinges row; `ai-053` on `knuckles`;
  `core-089` (a merged assembly exports open edges) on a unioned hinge exported from the app.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
