# Enter new todo requests

New requests, one per section so they can be bulk created.  Once new todo's are created, remove them from here.

## ui: a sketch inside a group shows no Height and no Edit sketch

Requested by the owner on 2026-12-26, from a converted Adafruit Feather. The owner wants parts to be editable in the finished
model, not only through History. A Cube or Cylinder inside a group already shows its fields (`ui-104`); a sketch does not.
`step2warpcad` writes a part with holes as a group (one visible piece, hidden holes that cut it), and the visible piece is
often a sketch. On the Feather that leaves 13 groups with no fields on their main outline, and 5 chips with none on any piece.

Repro: open `~/Downloads/2821 Adafruit ESP8266 Feather (editable parts).warpcad`, select `SOT23-5:U2`, then tap a piece under
**Parts**. The Inspector shows no Height and no **Edit sketch**. By hand: group a sketch with a Cube and tap the sketch.

Cause, from reading the code: `Inspector.vue` draws `SketchBodyFields` only when `!body.subPart`. `SketchBodyFields.vue` also
reads and writes through `props.body.id`, which for a part is the group's id, so removing that condition alone is not enough.
`partParamEditability` (`src/core/paramEdit.js`) refuses composites and shapes with no params of their own, not sketches, and
returns the part's `rootId`.

Fix idea: show the section for a sketch part, read its params from that `rootId`, save fields through the part path in
`useParamCommands.js` (it runs the impact check), and open the sketch editor on that `rootId`. Not tried yet.

Done when, for a sketch in a group that hidden holes cut:

- Height (and the other methods' fields) can be typed in the Inspector, the holes cut again, and one Undo puts it back.
- **Edit sketch** opens on the part's own plane, also after the group was moved or turned. **Done** and **Cancel** return to it.
- The part keeps its name, colour and Hidden by default, and the group keeps its other parts.
- A sketch part that can't be edited says why.
- It works at phone and tablet width too.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
