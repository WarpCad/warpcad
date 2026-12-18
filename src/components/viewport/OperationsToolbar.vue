<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Operations toolbar: Union, Subtract, Intersect (`TODO/ui-014`), Group
 * (`TODO/ui-015`), Snap/Align (`TODO/ui-026`), Fillet/Chamfer (`TODO/ui-027`),
 * and Enlarge/Fit/Bisect (`TODO/ui-028`).
 *
 * This control exists in this shape because of a rule CLAUDE.md calls
 * non-negotiable:
 *
 * > Creation and operation are never the same list. [...] An operation control is
 * > disabled or hidden until its required operands are actually selected.
 *
 * So these buttons are deliberately **not** rows in the Library panel
 * beside Cube and Cylinder, and deliberately not a dropdown built by iterating
 * the registry — the previous attempt's boolean menu was exactly that, and it
 * offered every registered feature type as if they were interchangeable. An
 * operation is a different kind of thing from a creation, it has a precondition,
 * and the control has to say so before it is pressed rather than failing after.
 *
 * Two things follow from that and are the whole behaviour of the first four
 * buttons:
 *
 * 1. **Enablement is gated on selection _count_, not presence.** Fewer than two
 *    solids and Union/Subtract/Intersect/Group are disabled, with a live "N
 *    selected" badge so the requirement is legible *before* it is met rather
 *    than only after.
 * 2. **Order is part of the operand set, not just membership.** Subtract's base
 *    is the solid picked first; everything picked after it is removed from that.
 *    The badge says so in words, and `Viewport.vue` paints the base and the rest
 *    in two different colours so the same fact reads off the scene itself
 *    (`TODO/ACCEPTANCE.md` scenario 4, step 4).
 *
 * The record `run()` appends names operands by `document.currentIdOf(...)`,
 * never by the selection's own ids. A selection holds *lineage root* ids, which
 * stay stable across a move — but the root's entry in the evaluated scene still
 * holds the geometry the body had when it was first placed. Subtracting that
 * would cut a hole where the body used to be, which is exactly the class of bug
 * that looks fine until someone drags something first.
 *
 * ## Snap and Align are a different shape (`TODO/ui-026`)
 *
 * **Since `TODO/ui-060`** they are one **Align** button (1 or 2 selected) whose popover is
 * `AlignPopover.vue`; the record shapes below are unchanged and written there now, and the
 * popover stays open after a tap rather than closing and reselecting. What follows is the
 * `ui-026` reasoning those records still carry.
 *
 * Two more buttons follow the same operand-resolution discipline but diverge on
 * every other axis, and both divergences are load-bearing, not stylistic:
 *
 * 1. **Exactly 2 operands, not "2 or more".** `group.snap`/`group.align`'s
 *    registry entries (`core-013`) throw on any operand count but 2 — the item
 *    being moved, and the item it is moved against — so these two buttons gate
 *    `disabled` on `selection.count !== 2` rather than the shared
 *    `MINIMUM_OPERANDS` used above.
 * 2. **They need parameters a stateless click cannot supply**, so clicking one
 *    while enabled opens a popover — a toggle-to-open/click-again-to-close
 *    control state borrowed from `ui-019`'s mouse-nav settings gear, though
 *    *not* that popover's row-anchored positioning; see the CSS comment on
 *    `.ops__popover` for why that had to diverge — to collect an axis set, an
 *    orientation (Snap only) and a millimetre offset, rather than appending a
 *    record immediately.
 * 3. **The appended record `supersedes`, never `consumes`.** Every button above
 *    reduces its operands into a *new* body and retires every input — that is
 *    what `consumes` means, and it is correct for a boolean or a Group, both of
 *    which build something new out of their operands. `group.snap`/
 *    `group.align` do the opposite: they return the *moved* geometry for the
 *    first operand alone, and the second operand's value is only ever read, not
 *    written. Semantically that is a transform, not a combination — the same
 *    shape `src/core/transform.js`'s `translateRecord`/`rotateRecord` already
 *    use for a gizmo drag — so the record here targets/supersedes the moving
 *    solid's current terminal id, exactly as those do, and (also like those two)
 *    carries no `name`: `src/core/document.js`'s own module doc states that
 *    `Body.name` is read from a lineage's **root** record, never a superseding
 *    one, so a `name` on this record would be silently unused dead weight —
 *    omitting it matches the established `transform.*` precedent rather than the
 *    `consumes`-based booleans' precedent, which is the wrong one to copy here.
 *    Reusing `consumes` instead would silently retire the *reference* solid from
 *    `bodies()` even though its geometry never changed — a real bug, not a style
 *    choice, per this file's own commit history.
 * 4. **The reference operand's own value is measured, never mutated** — so
 *    unlike every button above, both solids remain independently selectable
 *    after a commit. Only the moving solid's selection changes (it stays
 *    selected; the reference drops out of the selection), and because a
 *    `supersedes`-based move never changes its body's *lineage root* id
 *    (`selection.ids[0]` stays valid throughout, the same fact that lets a
 *    gizmo drag skip reselecting), the post-commit selection is
 *    `selection.select(selection.ids[0])` rather than the new record's own id.
 *
 * ### Sub-part-addressed operands (`TODO/ui-035`)
 *
 * `core-013` registered both of these as `rawOperands`/`subPartOperands` entries,
 * so a record may address one operand as `{ id, pieces }` — *measure against this
 * named part of that composite* — instead of as a bare id. `ui-026` never built
 * one: it mapped `selection.ids` straight to ids, so the popover carried a printed
 * disclaimer saying sub-part addressing was unavailable, and the attachment
 * `core-016`'s Raspberry Pi/screen recipes are designed around (a screen's pad
 * against a *particular* hole) was reachable from the command layer and not by
 * hand. `selectedOperands` below closes that: it reads `ui-016`'s pick depth
 * (`selection.subPart`) at commit time and builds the addressed form for whichever
 * operand is drilled into.
 *
 * Three things about it are decisions, not mechanics:
 *
 * 1. **Addressing is asymmetric on purpose.** One operand may be a named part
 *    while the other is a whole body, which is the case the Goal actually names
 *    — a whole screen positioned against one hole on a board. Requiring matched
 *    drill depth on both sides would forbid exactly the realistic use and buy
 *    nothing: the kernel resolves each operand independently (`index.js`'s
 *    `normalizeRef`, `registry.js`'s `referenceOf`), so there is no arithmetic
 *    reason for the two sides to agree. Every other 2-operand control on this
 *    toolbar treats both sides identically, so this is a genuine divergence and
 *    stated here rather than left to be inferred from the code.
 * 2. **`pieces` goes on the operand; `supersedes` stays a bare id.** `supersedes`
 *    names the *record* whose logical body this one continues (`document.js`'s
 *    supersession note) — it is lineage bookkeeping, not an operand, and putting
 *    an object there would break `bodies()` outright. So the same terminal id
 *    appears twice in one record in two different shapes, deliberately.
 * 3. **The addressed part drives the offset; the whole body still moves.** That
 *    is V1's own semantics, carried by `registry.js`'s `group.snap`/`group.align`
 *    entries — a bolt snapped by its head brings its thread along. So a
 *    sub-part-addressed move looks on screen exactly like a whole-object one
 *    (one body slides), which is why the popover now *names* both operands and
 *    their depth: without that, the only way to tell which of two quite
 *    different commits is about to happen is to run it and measure. The
 *    Inspector's own breadcrumb (`ui-016`) is not enough — it is a different
 *    panel, and it only ever describes a single-body selection.
 *
 * This is also the first Snap/Align commit that can be *rejected* by the kernel:
 * a `pieces` naming a part the group does not have, or a bare solid with a stale
 * pick depth hung off it, throws inside the fold (`index.js`). So this pair now
 * carries the same `opError` display Fillet/Chamfer introduced, rather than
 * letting a thrown error vanish into the console mid-click.
 *
 * `deltaMm`'s two ops do not actually share a shape, which the popover's single
 * offset field respects rather than papering over: `group.js`'s `calcSnap`
 * (which `group.snap` calls) only ever adds its `deltaMm` as one scalar across
 * every checked axis (`axisApply`'s `+ (deltaMm ?? 0)`), while `calcCenterWith`
 * (`group.align`) accepts either a scalar or a per-axis vector. Offering a
 * per-axis vector for Snap would silently hand `calcSnap` an array where it
 * expects a number — array-plus-number arithmetic that produces `NaN` with no
 * thrown error, exactly the "wrong geometry with no error" failure class
 * `core-013`'s own `index.js` comments call out for an unrelated case. So this
 * popover offers one scalar offset field for both ops, applied uniformly across
 * whichever axes are checked; a true per-axis Align offset is left for a later
 * task rather than built here on an untested assumption about `calcSnap`.
 *
 * ### The same addressing, for Union/Subtract/Intersect (`TODO/ui-040`)
 *
 * `core-024` opened the other half of that door — the three booleans are
 * `subPartNative` registry entries now, so *"subtract this composite's `tap`,
 * not the whole bolt"* is a record the kernel will evaluate — and nothing in the
 * UI could say it, because `run()` above built every operand from
 * `currentIdOf(id)` alone. That is all this task changes, and three of the four
 * decisions in it are about what it deliberately does **not** change:
 *
 * 1. **`selection.js` is untouched: no relaxed `drillInto`, no second depth
 *    slot.** `TODO/ui-040` proposed one or the other, on the premise that
 *    "shell selected, plus the bolt drilled to `tap`" is not an expressible
 *    selection. It already is, and `ui-035` shipped on exactly that fact: a
 *    depth needs one selected body to be *set*, but `toggle` is deliberately
 *    the one selection path that does not prune it, so clicking the drilled
 *    body out of the selection and back in lands it second with its depth
 *    intact. Both proposed alternatives cost something real for nothing.
 *    Relaxing the exactly-one rule would let a depth attach to a multi-
 *    selection the Inspector cannot display (its breadcrumb only ever
 *    describes a single-body selection), so a user would carry an invisible
 *    pick depth into every count-gated tool on this toolbar — the ambiguity
 *    the task was scoped to avoid, arrived at from the other direction. A
 *    second depth slot would double the state to address a second operand
 *    nothing can use: `group.assemble` refuses `pieces` outright, and the
 *    corpus idiom this exists for cuts *one* composite's named parts out of a
 *    plain shell. Either way `selection.count` is untouched by depth, which is
 *    what keeps every existing count gate meaning exactly what it did.
 * 2. **One operand-building path, not two.** `snapAlignOperands` became
 *    `selectedOperands` and both `run()` and Snap/Align's commit read it (since `ui-060`,
 *    `AlignPopover.vue` reads the same `useSelectedOperands`). The
 *    two buttons groups disagree about operand *count*, *order* and lineage
 *    bookkeeping, but "what does this selection resolve to, at what depth" is
 *    one question with one answer, and having answered it twice is how the two
 *    would drift.
 * 3. **`consumes` stays bare ids, exactly as `supersedes` did.** Both name
 *    *records*, not operands. So a sub-part subtract still retires the whole
 *    bolt from `bodies()` — it was the cutting tool, and a boolean has always
 *    consumed its operands whole. Cutting with one part and keeping the body
 *    would be a non-consuming boolean, which is a different feature.
 * 4. **Group is the exception, and says so on screen.** `group.assemble` (and, since
 *    `TODO/core-076`, `group.merge`, which `GroupMergePopover.vue` writes) is a
 *    plain `native` entry (see its own registry comment on nested composites),
 *    so handing it a `{ id, pieces }` would throw rather than mean anything.
 *    `run()` therefore sends it bare terminal ids even when a depth is set, and
 *    the operand line carries a note saying the depth applies to the three
 *    booleans and not to Group — a silently-ignored address is precisely the
 *    "wrong geometry, no error" class `index.js`'s own operand-resolution note
 *    refuses to allow.
 *
 * ## Fillet and Chamfer are a third shape (`TODO/ui-027`)
 *
 * `core-003` ported `modify.filletRim`/`modify.chamferRim` — rounding or
 * bevelling the whole rim of one axis-aligned **face**. Not an edge: this is
 * the one fillet semantics `@jscad/modeling` can support at all (see the
 * `TODO/core-003` addendum in `docs/decisions/geometry-kernel.md`), and every
 * label in this popover says "face" for exactly that reason.
 *
 * 1. **Exactly 1 operand — CLAUDE.md's own named example.** "A fillet on one
 *    edge... stays disabled unless exactly one applicable object is selected"
 *    is CLAUDE.md's literal wording for a single-object tool; both registry
 *    entries are `native(1, ...)`, a lone `inputs[0]`. So this pair gates
 *    `disabled` on `selection.count !== 1`, its own genuine divergence from
 *    every other button on this toolbar (2+ above, exactly 2 for Snap/Align).
 * 2. **`supersedes`, not `consumes` — but unlike Snap/Align, unnamed.** The op
 *    edits the one solid it targets and replaces it in place, the same shape
 *    `src/core/transform.js`'s `translateRecord`/`rotateRecord` use — so the
 *    record here targets/supersedes the selected solid's current terminal id,
 *    never `operands`/`consumes`. `TODO/ui-027`'s own Affected files note
 *    lists a `name` field in this record's shape; deliberately **not**
 *    followed here, because `transform.js`'s own "Why transform records are
 *    unnamed" section gives a specific, checked reason a supersedes-based
 *    record must stay unnamed (`Body.name` reads from a lineage's *root*
 *    record only, so a name here is dead weight at best and, if this id is
 *    ever handed to `combine()`, a duplicate `group.js` does not deduplicate).
 *    Same precedent Snap/Align already followed one section up.
 * 3. **The first user-facing runtime kernel-error display.** Every op above
 *    validates only shape (enough operands, a real axis string). Fillet/
 *    Chamfer's own registry entries validate a *value* — is this radius
 *    positive, and does it fit the solid it's aimed at (`fillet.js`'s
 *    `requireRadius`/`assertPrismaticBand`/`assertRadiusFits`) — and throw a
 *    real `Error` when it doesn't. Nothing before this task has needed to
 *    show a thrown kernel error to a user rather than let it vanish into the
 *    console, so `opError` below and its popover `<p>` are new ground, not a
 *    third copy of an existing pattern.
 *
 * ## Resize and Bisect are a fourth shape (`TODO/ui-028`)
 *
 * `core-019` ported `modify.enlarge`/`modify.fit`/`modify.bisect` — grow/shrink by
 * a per-axis delta, resize to an absolute per-axis target, and cut one solid into a
 * two-part `negative`/`positive` group. All three are `operandCount: 1`, so they
 * join Fillet/Chamfer's exactly-1 gate (`exactOneDisabled` below, generalised from
 * that pair's own `filletChamferDisabled` rather than duplicated) instead of
 * starting a third selection-count computed.
 *
 * 1. **`supersedes`, not `consumes` — same reasoning as Fillet/Chamfer.** Enlarge
 *    and Fit replace the selected body's geometry in place; Bisect does too, even
 *    though what it replaces it *with* is a two-part group rather than another
 *    solid — `document.js`'s own module doc states `supersedes` says nothing about
 *    the *kind* of geometry on either side of it, only that one logical body's
 *    identity continues. No `name` on the record, for the identical reason
 *    Fillet/Chamfer's own section above gives.
 * 2. **Fit's `0`-means-unchanged sentinel gets a UI affordance, not a silent kernel
 *    match.** Each field defaults to the selected body's own *current* size on that
 *    axis (read from `documentStore.bodies`' own pre-computed `bounds`, never from
 *    raw kernel `geometry` — `stores/document.js`'s own module doc keeps geometry
 *    out of this summary on purpose) rather than `0`, so an untouched field commits
 *    as a no-op scale (target equals current size) without
 *    the user ever having typed the sentinel value by accident. A field the user
 *    *does* set to `0` still means "leave this axis alone" per `fit`'s own doc
 *    comment — the popover's own hint text says so, since typing `0` reads as
 *    "shrink to nothing" to anyone who hasn't read that kernel comment. Commit
 *    stays disabled until at least one field differs from its own opening value,
 *    the same no-op guard Enlarge uses for a zero delta.
 * 3. **Bisect's axis is a dropdown, its offset has no default.** Free axis text
 *    would let a typo reach the kernel as a thrown error instead of a disabled
 *    control; `bisect`'s own doc comment flags `-0`-means-max-face as an easy
 *    convention to get backwards, which is exactly why the offset field is left
 *    blank rather than pre-filled with a value that *looks* safe (`0`, which cuts
 *    at the minimum face, not the centre — `bisect` distinguishes an omitted
 *    offset from a literal `0`, and this popover never omits one).
 *
 * ## Angled Bisect (`TODO/ui-036`)
 *
 * `core-021` shipped `modify.bisect`'s tilted-cut-plane form
 * (`angleDeg`/`rotateAxis`/`rotateOffsetMm`) at the kernel level with, by that
 * file's own admission, "no control anywhere that can reach it." This task adds
 * the three fields to the existing Bisect popover above — no new commit path, no
 * new gating logic, the same `isResizeOp`/`canCommitResize`/`commitResize`
 * plumbing `ui-028` already built, per `core-021`'s own Interaction model section
 * (reused here rather than re-derived, per that file's own note).
 *
 * 1. **Angle defaults to `0`, unlike every other field on this popover.** Every
 *    other field here (Offset, Rotate-offset) is deliberately left blank so a
 *    pre-filled value can never look like a safe default for something that
 *    isn't. Angle is the opposite case: `0` genuinely *is* "no tilt" — the exact
 *    falsy short-circuit `bisect()` itself applies — so defaulting to `0` is
 *    accurate, not a trap.
 * 2. **A falsy Angle must produce a record with the exact same shape as before
 *    this task** — only `axis`/`offsetMm`, no `angleDeg`/`rotateAxis`/
 *    `rotateOffsetMm` keys at all, not those three keys present with falsy
 *    values. `commitResize`'s own regression guard is this shape, not a value
 *    check, per the TODO's own Testing section.
 * 3. **Rotate-axis's default follows the kernel's own per-cut-axis table**
 *    (`DEFAULT_ROTATE_AXIS`, imported from `group.js` rather than duplicated —
 *    the same "import the kernel's constant instead of hand-copying it"
 *    precedent `Viewport.vue` already set for `boundsOf`), and its dropdown only
 *    ever offers the two axes perpendicular to the current cut axis — the
 *    cut axis itself is never a legal tilt axis (`bisect()` throws on that
 *    combination by name). Changing the cut axis re-defaults Rotate-axis rather
 *    than leaving it stranded on a now-invalid value.
 * 4. **Rotate-offset has no default, same convention as the straight Offset
 *    field** — but unlike Offset, an unset Rotate-offset does not block Commit:
 *    the kernel's own default (the third axis's centre) is a real, sensible
 *    answer to "leave it alone," which is exactly the flow this task's own Goal
 *    names as the expected one ("leaving Rotate-offset at its default"). Left
 *    blank, it is *omitted* from `params`, not sent as `0` or `null` — `bisect`'s
 *    doc comment distinguishes an omitted `rotateOffsetMm` (centre) from a
 *    literal `0` (the minimum face), the identical distinction the straight
 *    Offset field already has to make.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, toRaw, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import HelpButton from '../controls/HelpButton.vue'
import BasePopover from '../layout/BasePopover.vue'
import NumberField from '../controls/NumberField.vue'
import AlignPopover from './AlignPopover.vue'
import MeshPopover from '../features/MeshPopover.vue'
import GroupMergePopover from './GroupMergePopover.vue'
import OperationsGroupPopover from './OperationsGroupPopover.vue'

import { operandsHaveParts } from '../../core/groupMerge.js'
import { MESH_DISABLED_HINT, isGearOp } from '../../core/gear/meshOperation.js'
import { bisectParams, booleanRecord, groupRecord, inPlaceRecord, mirrorRecord, operandFromSelection } from '../../core/operationRecords.js'
import { OPERATION_GROUPS, groupStates } from '../../core/operationGroups.js'
import { useOutsideClick } from '../../composables/useOutsideClick.js'
import { overlayStackDepth, useOverlayStack } from '../../composables/useOverlayStack.js'
import { DEFAULT_ROTATE_AXIS } from '../../core/kernel/group.js'
import { useSelectedOperands } from '../../composables/useSelectedBody.js'
import { useDocumentStore } from '../../stores/document.js'
import { useLibraryStore } from '../../stores/library.js'
import { useOverlaysStore } from '../../stores/overlays.js'
import { useRepeatStore } from '../../stores/repeat.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useSplitSheetStore } from '../../stores/splitSheet.js'
import { useHingeBetweenStore } from '../../stores/hingeBetween.js'
import { useTiltTestStore } from '../../stores/tiltTest.js'
import { useOverlapCheckStore } from '../../stores/overlapCheck.js'
import { MAX_OVERLAP_BODIES } from '../../core/overlap.js'
import { isHingeSummary } from '../../core/hinge/between.js'
import { RIM_FACE_OPTIONS } from '../../core/timelineLabel.js'
import { useTimelineStore } from '../../stores/timeline.js'
import { userReason } from '../../core/userReason.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useTierCrossfade } from '../../composables/useTierCrossfade.js'
import { usePopoverDrag } from '../../composables/usePopoverDrag.js'
import SelectInput from '../controls/SelectInput.vue'

const documentStore = useDocumentStore()
const selection = useSelectionStore()

/**
 * The toolbar's tier (`TODO/ui-079`): `labels`, `icons` or `groups`, from the layout store's
 * *computed* viewport-pane width — not the page width — so the tablet's ~520px pane gets the
 * icon-only form that used to be phone-only. Phone is `icons` too, with its own compaction on top
 * (the `max-width: 640px` block at the end of the styles). `groups` is the badge plus one row of
 * group launchers (`TODO/ui-082`, see "The groups tier" below). A tier change crossfades rather
 * than animating label widths. The tier rendered is the store's *content* tier (`ui-079` stage 7):
 * a more compact form comes in at once, a wider one only once the grid tracks have finished growing.
 */
const panelLayout = usePanelLayoutStore()
const { tier: opsTier, fading: opsFading } = useTierCrossfade(() => panelLayout.opsContentTier)

/**
 * The three operations, in the order §6 lists them. Each carries the label its
 * result is named with, so a merged body reads as "Union 1" in the scene list
 * rather than inheriting a name from whichever operand happened to be first.
 *
 * @type {ReadonlyArray<{ op: string, label: string, glyph: string, hint: string }>}
 */
const OPERATIONS = Object.freeze([
  {
    op: 'boolean.union',
    label: 'Union',
    glyph: '∪',
    hint: 'Merge the selected solids into one',
  },
  {
    op: 'boolean.subtract',
    label: 'Subtract',
    glyph: '−',
    hint: 'Remove every later-selected solid from the first',
  },
  {
    op: 'boolean.intersect',
    label: 'Intersect',
    glyph: '∩',
    hint: 'Keep only the volume the selected solids share',
  },
  {
    op: 'group.assemble',
    label: 'Group',
    glyph: '⊞',
    hint: "Combine into one selectable body — each solid's own geometry stays intact",
  },
])

/** The precondition, stated once. CLAUDE.md gates on count, not presence. */
const MINIMUM_OPERANDS = 2

/**
 * §14, point 3: every Operations toolbar button is disabled while a past step
 * is being previewed. Folded into the three existing gates rather than bolted
 * on at each button, so a future button cannot forget it.
 */
const timeline = useTimelineStore()

/**
 * `TODO/ui-052`: a selected body that a condition has switched off (picked from the object
 * list, the only place it can be picked) is in `selection.count` but has no geometry, so
 * no operation can use it. Folded into all three gates, the same way preview is.
 */
const inactiveSelected = computed(() =>
  selection.ids.some((id) => documentStore.inactiveBodies.some((body) => body.id === id)),
)

const disabled = computed(() => selection.count < MINIMUM_OPERANDS || timeline.previewing || inactiveSelected.value)

/** What a disabled button says when hovered or long-pressed. */
const DISABLED_HINT = `Select ${MINIMUM_OPERANDS} or more solids`

/**
 * The same meaning as {@link DISABLED_HINT}, shortened for the badge's own legend
 * line at phone width (`TODO/ui-043`). Below 640px the full sentence next to the
 * count ("0 selected" / "1 selected") does not fit `.ops`'s own gizmo-avoiding
 * `max-width` on one line, and the wrapped second line was measured pushing this
 * toolbar's total height 21px into `NavigationChrome`'s own top edge — the
 * navigation chrome overlap this constant exists to close. Nothing is lost: the
 * full sentence is still what {@link titleFor} returns for every button's
 * `title`/`aria-label`, this toolbar's own established long-press affordance for
 * exactly this width (see that function's own comment).
 */
const DISABLED_HINT_SHORT = `Select ${MINIMUM_OPERANDS}+`

/**
 * @param {{ label: string, hint: string }} operation
 * @returns {string}
 */
function titleFor(operation) {
  if (disabled.value) return DISABLED_HINT
  // The operand summary rides along in the title as well as in the visible
  // line below the buttons (`TODO/ui-040`), because that line is the one piece
  // of this toolbar that does **not** fit at phone width — measured, not
  // assumed: at 390px the column between this toolbar's top and the navigation
  // chrome's own top holds the badge and the button row with a ~6px margin
  // after `TODO/ui-043`'s fix (see that media-query block's own comment for
  // the full arithmetic), so an extra text line would spend the whole margin
  // and then some, either pushing a button under the chrome or painting behind
  // it. Long-press is this toolbar's own established touch affordance for
  // exactly this (it is how the disabled hint above is read on a
  // phone, and `ACCEPTANCE.md` scenario 4 checks it there), so the depth is
  // reachable at every width rather than only where it can be shown outright.
  return `${operation.label} — ${operation.hint} (${operandSummary.value})`
}

/**
 * The error from the last stateless-button commit that the kernel rejected, or
 * `null` (`TODO/ui-040`). Separate from {@link opError}, which belongs to the
 * popovers: the two can be on screen at the same time (a Snap popover is open
 * while Union/Subtract/Intersect are also enabled, since both gates are met at
 * exactly 2 selected), and one shared ref would print the same message twice in
 * two places.
 *
 * @type {import('vue').Ref<string | null>}
 */
const runError = ref(/** @type {string | null} */ (null))

/**
 * The label of the operation the evaluation worker is building (`TODO/core-079`), or `null`.
 * While it is set, the pending line shows and Union/Subtract/Intersect/Group stay held, so a
 * second click cannot start a second cut on operands the first is about to consume.
 */
const pendingLabel = computed(() => {
  const pending = documentStore.pendingOperation
  if (pending === null) return null
  return OPERATIONS.find((operation) => operation.op === pending.op)?.label ?? pending.op
})

/**
 * Run one operation over the current selection.
 *
 * @param {string} op Registry key, e.g. `'boolean.union'`. The result is named by
 *   `core/operationRecords.js` after the op's own label.
 * @returns {void}
 */
function run(op) {
  if (disabled.value) return
  runError.value = null

  // TODO/core-076: a body with named parts has a question to answer first, so Group opens its
  // popover. With none it stays this one click, which is the common case and gains no step.
  if (op === 'group.assemble' && operandsHaveParts(toRaw(documentStore.raw), selectedOperands.value.map((operand) => ({ terminal: operand.terminalId })))) {
    openPopover.value = openPopover.value === 'group-merge' ? null : 'group-merge'
    return
  }

  // Every selected body, resolved to the record that currently represents it and — where the
  // user has drilled in — to a named part (`TODO/ui-040`). The record itself is
  // `core/operationRecords.js`'s, shared with the AI `operate` tool (`TODO/core-081`): a
  // boolean takes part addresses, Group groups whole bodies under their body names.
  const operands = selectedOperands.value.map(operandFromSelection)
  const document = toRaw(documentStore.raw)
  /** @type {import('../../core/kernel/registry.js').OpRecord} */
  let record
  try {
    record = op === 'group.assemble' ? groupRecord(document, operands) : booleanRecord(document, op, operands)
  } catch (error) {
    runError.value = error instanceof Error ? error.message : String(error)
    return
  }
  const id = /** @type {string} */ (record.id)

  // TODO/core-079: a boolean with a multi-part operand (a whole imported model as the cutter)
  // is built in the evaluation worker; the store appends it when it lands, and the pending line
  // below says so meanwhile. With no worker, `operationOffThread` is false and this is skipped.
  if (documentStore.operationOffThread(record)) {
    documentStore.appendOperation(record, { origin: 'local' }).then(
      () => selection.select(id),
      (error) => {
        runError.value = error instanceof Error ? error.message : String(error)
      },
    )
    return
  }

  try {
    documentStore.append(record, { origin: 'local' })
  } catch (error) {
    // New to these four buttons with `TODO/ui-040`: a `pieces` address the fold
    // rejects (a part name the composite no longer has, a pick depth left
    // hanging off a body that is no longer a composite) throws where nothing
    // could throw before — every operand used to be a bare id the fold had
    // already evaluated. Surfaced on the toolbar rather than the console, the
    // path Fillet/Chamfer established and Snap/Align reused; the selection is
    // left alone so the depth can be corrected.
    runError.value = error instanceof Error ? error.message : String(error)
    return
  }

  // The operands are gone as independent bodies (all but a drilling Pi, which is
  // simply deselected), so leaving them selected would point the Inspector and
  // the gizmo at things that are no longer on screen.
  // Selecting the result instead hands it straight to the ordinary
  // selection → inspector → gizmo contract with no special case.
  selection.select(id)
}

// --- Hinge between (TODO/core-098) ------------------------------------------

/**
 * **Hinge between**: exactly two bodies, neither a hinge. It commits nothing itself: it arms the
 * edge pick (`stores/hingeBetween.js`), whose panel (`HingeBetweenPanel.vue`) and 3D view do the
 * rest, so this file keeps only the button, its gate and its title.
 */
const HINGE_OPERATION = Object.freeze({
  op: 'hinge.between',
  label: 'Hinge between',
  glyph: '⊶',
  hint: 'Put a hinge on an edge where the two shapes meet, and join each shape to its half',
})
const hingeBetween = useHingeBetweenStore()

/** Whether either selected body is a hinge already, or holds one. */
const hingeSelected = computed(() =>
  selection.ids.some((id) => {
    const summary = documentStore.bodies.find((body) => body.id === id)
    return summary !== undefined && isHingeSummary(summary)
  }),
)

const hingeDisabled = computed(
  () => selection.count !== 2 || hingeSelected.value || timeline.previewing || inactiveSelected.value || pendingLabel.value !== null,
)

/** @returns {string} */
function hingeTitle() {
  if (selection.count !== 2) return 'Select exactly 2 shapes'
  if (hingeSelected.value) return 'Neither shape can already be a hinge'
  if (hingeDisabled.value) return DISABLED_HINT
  return `${HINGE_OPERATION.label} — ${HINGE_OPERATION.hint}`
}

/** Arm the edge pick on the two selected bodies, first-picked first; a second press cancels it. */
function toggleHingeBetween() {
  if (hingeBetween.armed) {
    hingeBetween.cancel()
    return
  }
  if (hingeDisabled.value) return
  openPopover.value = null
  runError.value = null
  hingeBetween.arm(selection.ids[0], selection.ids[1])
}

// --- Align (TODO/ui-026, unified by TODO/ui-060) ---------------------------

/**
 * The one Align button (`TODO/ui-060`). It replaced Snap and Align (`ui-026`) and absorbed
 * the Inspector's Align to origin row (`ui-050`): its popover, `AlignPopover.vue`, aligns the
 * first-picked body to the second-picked one (a parametric `group.snap`/`group.align`) or to
 * the world origin (a baked `transform.translate`). This file keeps only the button, the
 * toggle and the frame; everything inside the popover is that component's.
 */
const ALIGN_OPERATION = Object.freeze({
  op: 'align',
  label: 'Align',
  glyph: '⇤',
  hint: 'Line the first-picked solid up with the second, or with the origin',
})

/** @type {ReadonlyArray<'x' | 'y' | 'z'>} */
const AXES = Object.freeze(['x', 'y', 'z'])

/**
 * Align's precondition: **1 or 2** selected (`TODO/ui-060`). One body aligns to the world
 * origin; two align the first to the second (or the first alone to the origin). Three or more
 * is out of scope — group them first (`ui-015`) and align the group.
 */
const alignDisabled = computed(
  () => (selection.count !== 1 && selection.count !== 2) || timeline.previewing || inactiveSelected.value,
)

/** What a disabled Align button says when hovered or long-pressed. */
const ALIGN_DISABLED_HINT = 'Select 1 or 2 solids'

/** @returns {string} */
function alignTitle() {
  return alignDisabled.value ? ALIGN_DISABLED_HINT : `${ALIGN_OPERATION.label} — ${ALIGN_OPERATION.hint}`
}

// --- Overlap (TODO/ui-176) --------------------------------------------------

/**
 * **Overlap**, beside Align: two to eight selected. It writes nothing: it opens the check
 * (`stores/overlapCheck.js`), whose list (`OverlapResults.vue`) and red solids in the 3D view do
 * the rest.
 */
const OVERLAP_OPERATION = Object.freeze({
  op: 'overlap.check',
  label: 'Overlap',
  glyph: '⧉',
  hint: 'Show in red where the selected solids hit each other',
})
const overlapCheck = useOverlapCheckStore()

const tooMany = computed(() => selection.count > MAX_OVERLAP_BODIES)

/** Never disabled while open, so the same button puts it away. */
const overlapDisabled = computed(
  () => !overlapCheck.open && (disabled.value || tooMany.value || pendingLabel.value !== null),
)

/** @returns {string} */
function overlapTitle() {
  if (overlapCheck.open) return 'Overlap — close the list'
  if (tooMany.value) return `Select at most ${MAX_OVERLAP_BODIES}`
  if (overlapDisabled.value) return DISABLED_HINT
  return `${OVERLAP_OPERATION.label} — ${OVERLAP_OPERATION.hint}`
}

function toggleOverlapCheck() {
  if (overlapCheck.open) {
    overlapCheck.close()
    return
  }
  if (overlapDisabled.value) return
  closePopover()
  splitSheet.close()
  hingeBetween.cancel()
  tiltTest.cancel()
  runError.value = null
  overlapCheck.start([...selection.ids])
}

// --- Mesh (TODO/ui-058) -----------------------------------------------------

/**
 * **Mesh**, beside Align: the second-picked gear moves onto the first-picked one's mesh
 * position. Its popover, `features/MeshPopover.vue`, says why a pair cannot mesh; the record
 * is `core/gear/meshOperation.js`'s.
 */
const MESH_OPERATION = Object.freeze({
  op: 'mesh',
  label: 'Mesh',
  // U+2699 with the text-presentation selector, so no platform draws it as an emoji.
  glyph: '⚙︎',
  hint: 'Move the second-picked gear to mesh with the first',
})

/**
 * Shown only once the project has a gear (`ui-058`): a gearless project never needs it, and a
 * permanent fifteenth button would cost every toolbar a slot it budgets to the pixel (`ui-043`).
 * CLAUDE.md allows an operation control to be hidden until its operands can exist.
 */
const meshShown = computed(() => documentStore.bodies.some((body) => isGearOp(body.op)))

/** Exactly two selected, each a gear (`gear.*`, or a part of one); `MeshPopover` says the rest. */
const meshDisabled = computed(() => {
  if (selection.count !== 2 || timeline.previewing || inactiveSelected.value) return true
  return !selection.ids.every((id) => isGearOp(documentStore.bodies.find((body) => body.id === id)?.op))
})

/** @returns {string} */
function meshTitle() {
  return meshDisabled.value ? MESH_DISABLED_HINT : `${MESH_OPERATION.label} — ${MESH_OPERATION.hint}`
}

// --- Repeat (TODO/ui-069) ---------------------------------------------------

/**
 * **⟳ Repeat**, beside Align: an operation gated on a drilled-into part (one body, one named
 * part, and at least one other part on it), never a Library entry — the Library is a creation
 * surface (`CLAUDE.md`). It arms the session (`stores/repeat.js`) and the Repeat panel
 * (`RepeatSheet.vue`) opens; pressed again while armed it closes the session, like Cancel.
 */
const REPEAT_OPERATION = Object.freeze({
  op: 'pattern.repeat',
  label: 'Repeat',
  glyph: '⟳',
  hint: 'Make one part on this one, then put the same part on every matching one',
})

const repeat = useRepeatStore()

/** Disabled only while it can neither arm nor close a session. */
const repeatDisabled = computed(() => !repeat.armed && !repeat.armGate.enabled)

/** @returns {string} */
function repeatTitle() {
  if (repeat.armed) return 'Repeat — close the Repeat panel (the first part stays as it is)'
  return repeat.armGate.enabled ? `${REPEAT_OPERATION.label} — ${REPEAT_OPERATION.hint}` : repeat.armGate.reason
}

function toggleRepeat() {
  if (repeat.armed) {
    repeat.cancel()
    return
  }
  repeat.arm()
}

// --- Fillet / Chamfer (TODO/ui-027) -----------------------------------------

/**
 * The two rim ops. See the module doc's "Fillet and Chamfer are a third
 * shape" section for why exactly-1, `supersedes`, and no `name`.
 *
 * @type {ReadonlyArray<{ op: 'modify.filletRim' | 'modify.chamferRim', label: string, glyph: string, hint: string, scopeNote: string }>}
 */
const FILLET_CHAMFER_OPERATIONS = Object.freeze([
  {
    op: 'modify.filletRim',
    label: 'Fillet',
    glyph: '◠',
    hint: 'Round the rim of one face',
    scopeNote: 'Rounds the whole rim of the chosen face — not a single edge.',
  },
  {
    op: 'modify.chamferRim',
    label: 'Chamfer',
    glyph: '◢',
    hint: 'Bevel the rim of one face',
    scopeNote: 'Bevels the whole rim of the chosen face — not a single edge.',
  },
])

/**
 * The six `RIM_ORIENTATIONS` (`src/core/kernel/fillet.js`) by plain-language
 * face label — never "edge", per this task's own labelling requirement.
 *
 * @type {ReadonlyArray<{ value: string, label: string }>}
 */
// Canonical since `TODO/ui-032`: the History panel has to label a *past*
// chamfer with the same words this popover offered when it was created, and two
// copies of this table would drift into a row reading `Top (+Z)` beside a form
// reading `z+`.
const FACE_OPTIONS = RIM_FACE_OPTIONS

/**
 * The exactly-1 precondition, shared by Fillet, Chamfer, Enlarge, Fit and Bisect —
 * CLAUDE.md's single-object-tool case. Named generically (not
 * `filletChamferDisabled`, this constant's original name before `TODO/ui-028`
 * joined three more buttons to the same gate) because it is one selection-count
 * rule five buttons happen to share, not a Fillet/Chamfer-specific concept.
 */
const EXACT_ONE = 1

const exactOneDisabled = computed(() => selection.count !== EXACT_ONE || timeline.previewing || inactiveSelected.value)

/** What a disabled exactly-1-gated button says when hovered or long-pressed. */
const EXACT_ONE_DISABLED_HINT = `Select exactly ${EXACT_ONE} solid`

/**
 * @param {{ label: string, hint: string }} operation
 * @returns {string}
 */
function exactOneTitleFor(operation) {
  return exactOneDisabled.value
    ? EXACT_ONE_DISABLED_HINT
    : `${operation.label} — ${operation.hint}`
}

/**
 * @param {string | null} op
 * @returns {op is 'modify.filletRim' | 'modify.chamferRim'}
 */
function isFilletChamferOp(op) {
  return op === 'modify.filletRim' || op === 'modify.chamferRim'
}

/**
 * @param {string | null} op
 * @returns {op is 'modify.enlarge' | 'modify.fit' | 'modify.bisect'}
 */
function isResizeOp(op) {
  return op === 'modify.enlarge' || op === 'modify.fit' || op === 'modify.bisect'
}

/** Face dropdown state — defaults to the first option, unlike Radius below. */
const faceOrientation = ref(FACE_OPTIONS[0].value)

/**
 * Radius (mm). No default — `modify.filletRim`/`chamferRim`'s own registry
 * entries have none either, and this task's Interaction model says so
 * explicitly, so the popover's commit button stays disabled until a value is
 * actually typed rather than silently committing whatever a stale default was.
 *
 * @type {import('vue').Ref<number | null>}
 */
const radiusMm = ref(/** @type {number | null} */ (null))

/**
 * The first user-facing runtime kernel-error message (see module doc §3), or
 * `null` when nothing has failed. Cleared every time a popover opens or closes
 * so a stale failure from a previous attempt never lingers into the next one.
 *
 * @type {import('vue').Ref<string | null>}
 */
const opError = ref(/** @type {string | null} */ (null))

const canCommitFilletChamfer = computed(
  () =>
    !exactOneDisabled.value &&
    typeof radiusMm.value === 'number' &&
    Number.isFinite(radiusMm.value) &&
    radiusMm.value > 0,
)

/** Which popover is open, or none. */
const openPopover = ref(
  /** @type {'align' | 'mesh' | 'group-merge' | 'modify.filletRim' | 'modify.chamferRim' | 'modify.enlarge' | 'modify.fit' | 'modify.bisect' | 'transform.mirror' | null} */ (
    null
  ),
)
// Dragging the popover's grip (`TODO/ui-087`): the frame is teleported, so the composable finds it
// through the grip rather than through a ref.
// Fillet/Chamfer, Resize and Mirror are `BasePopover` frames, which wire their own drag
// (`TODO/ui-116`); only the two frames this file still owns are wired here.
usePopoverDrag(
  computed(() => (openPopover.value === 'align' || openPopover.value === 'mesh' || openPopover.value === 'group-merge' ? openPopover.value : null)),
)
useOverlayStack(() => openPopover.value !== null, () => closePopover())

// Tell the app an operation popover is open, so a background hosted-conflict dialog is deferred
// rather than stacked over it (TODO/ui-033, data-002 §11 rule 5: "no other popover or dialog
// is open"). Reporting only; nothing here reads it back.
const overlays = useOverlaysStore()
watch(openPopover, (open) => overlays.setOpen('ops-popover', open !== null))
onBeforeUnmount(() => overlays.setOpen('ops-popover', false))

/**
 * `TODO/ui-053`: Escape never had a handler here at all, for any of the three
 * popovers this toolbar owns (Snap/Align, Fillet/Chamfer, Enlarge/Fit/Bisect —
 * they all share `openPopover` and the one backdrop below). Pressing it did
 * nothing, so the popover — and its full-viewport `.ops__popover-backdrop`,
 * teleported to `<body>` with `pointer-events: auto` — stayed mounted. The next
 * pointerdown anywhere, including on a Library row, hit that backdrop instead
 * of its real target; the resulting click landed on the backdrop too (mousedown
 * and mouseup both resolve to the topmost element at their own coordinates, and
 * the backdrop covers the whole screen), which ran `closePopover` instead of
 * starting a placement. To the person doing it, that reads as "the popover
 * closed, then the next drag did nothing" — it is really one event doing both.
 * A second, identical drag then lands normally because the backdrop is gone.
 *
 * Registered on the **capture** phase so it always runs before any other
 * `window` keydown listener regardless of mount order — `TimelineStrips.vue`'s
 * own Escape handler already depends on exactly this priority (it checks
 * `event.defaultPrevented` and backs off), matching the "close the open
 * popover/dialog/menu, else leave preview" order its module doc names.
 *
 * @param {KeyboardEvent} event
 */
function onWindowKeydown(event) {
  if (event.key !== 'Escape') return
  // `TODO/ui-110`: an open popover or group pop-out is on the overlay stack, which closes the top
  // overlay on this same key; the Repeat session below is left alone by that press.
  if (overlayStackDepth() > 0) return
  // `TODO/ui-069`: then the Repeat session — after the Align popover (`ui-060`'s Escape order),
  // and never from inside another dialog, which owns its own Escape.
  const focused = /** @type {Element | null} */ (event.target instanceof Element ? event.target : null)
  const inOtherDialog = focused?.closest('[role="dialog"]:not([data-testid="repeat-sheet"])') != null
  if (repeat.armed && !event.defaultPrevented && !inOtherDialog) {
    event.preventDefault()
    repeat.cancel()
  }
}

onMounted(() => window.addEventListener('keydown', onWindowKeydown, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onWindowKeydown, true))

// --- Enlarge / Fit / Bisect (TODO/ui-028) -----------------------------------

/**
 * The three resize/cut ops. See the module doc's "Resize and Bisect are a
 * fourth shape" section for why exactly-1, `supersedes`, and no `name`.
 *
 * @type {ReadonlyArray<{ op: 'modify.enlarge' | 'modify.fit' | 'modify.bisect', label: string, glyph: string, hint: string }>}
 */
const RESIZE_OPERATIONS = Object.freeze([
  {
    op: 'modify.enlarge',
    label: 'Enlarge',
    glyph: '⤢',
    hint: 'Grow or shrink by a millimetre delta on each axis',
  },
  {
    op: 'modify.fit',
    label: 'Fit',
    glyph: '⇱',
    hint: 'Resize to an absolute millimetre size on each axis',
  },
  {
    op: 'modify.bisect',
    label: 'Bisect',
    glyph: '✂',
    hint: 'Cut into two independently selectable parts along one axis',
  },
])

/** Enlarge's per-axis delta (mm) — defaults to 0 (no-op) on every open. */
const enlargeDeltaMm = reactive(/** @type {Record<'x' | 'y' | 'z', number>} */ ({
  x: 0,
  y: 0,
  z: 0,
}))

/**
 * Fit's per-axis target size (mm) — defaults to the selected body's own
 * *current* size on open, not `0` (`fit`'s own sentinel for "leave this axis
 * alone" — see the module doc). `fitOpenedSizeMm` is a frozen snapshot of that
 * same default, used only to detect whether the user actually changed
 * anything (the same no-op guard Enlarge gets from "at least one field
 * non-zero").
 */
const fitSizeMm = reactive(/** @type {Record<'x' | 'y' | 'z', number>} */ ({ x: 0, y: 0, z: 0 }))
const fitOpenedSizeMm = reactive(
  /** @type {Record<'x' | 'y' | 'z', number>} */ ({ x: 0, y: 0, z: 0 }),
)

/** Fit's aspect-ratio checkbox — defaults unchecked on every open. */
const fitKeepAspectRatio = ref(false)

/** Bisect's axis dropdown — defaults to the first option, like Fillet/Chamfer's Face. */
const bisectAxis = ref(/** @type {'x' | 'y' | 'z'} */ (AXES[0]))

/**
 * Bisect's offset (mm). No default — see the module doc's §3: `bisect` treats
 * an omitted offset as "cut at the centre" and a literal `0` as "cut at the
 * minimum face," two different things, so this popover never pre-fills either.
 *
 * @type {import('vue').Ref<number | null>}
 */
const bisectOffsetMm = ref(/** @type {number | null} */ (null))

/**
 * Bisect's tilt angle, degrees. Defaults to `0` — "no tilt," the exact falsy
 * short-circuit `bisect()` itself applies (`TODO/ui-036`; see the module doc's
 * "Angled Bisect" section for why this is the one field on this popover that
 * *should* default to a real value rather than start blank).
 *
 * @type {import('vue').Ref<number | null>}
 */
const bisectAngleDeg = ref(/** @type {number | null} */ (0))

/**
 * Bisect's tilt axis — the world axis the cut plane rotates about. Only the two
 * axes perpendicular to the current cut axis are legal ({@link bisectRotateAxisOptions}),
 * and this ref is re-defaulted to {@link DEFAULT_ROTATE_AXIS}'s entry for the
 * current cut axis whenever that axis changes (see the `watch` below).
 *
 * @type {import('vue').Ref<'x' | 'y' | 'z'>}
 */
const bisectRotateAxis = ref(/** @type {'x' | 'y' | 'z'} */ (DEFAULT_ROTATE_AXIS[bisectAxis.value]))

/**
 * The two axes perpendicular to the current cut axis — the only legal values
 * for {@link bisectRotateAxis}'s dropdown (`bisect()` throws if the tilt axis
 * equals the cut axis).
 *
 * @type {import('vue').ComputedRef<Array<'x' | 'y' | 'z'>>}
 */
const bisectRotateAxisOptions = computed(() => AXES.filter((axis) => axis !== bisectAxis.value))

// Changing the cut axis can strand Rotate-axis on a value that is no longer in
// `bisectRotateAxisOptions` (e.g. cut axis x -> z with Rotate-axis left on
// 'y', still valid, vs. cut axis x -> y with Rotate-axis on 'y', now invalid
// since it equals the new cut axis) — re-default it to the kernel's own table
// every time, rather than only when the stale value would actually be illegal,
// so "leaving it alone" always reproduces the documented common case.
watch(bisectAxis, (axis) => {
  bisectRotateAxis.value = /** @type {'x' | 'y' | 'z'} */ (DEFAULT_ROTATE_AXIS[axis])
})

/**
 * Bisect's tilt hinge position along the third axis (neither the cut axis nor
 * the tilt axis), millimetres. No default — see the module doc's "Angled
 * Bisect" §4: left blank, this is *omitted* from the record at commit time so
 * the kernel's own default (that axis's centre) applies, rather than sent as a
 * literal `0` or `null`.
 *
 * @type {import('vue').Ref<number | null>}
 */
const bisectRotateOffsetMm = ref(/** @type {number | null} */ (null))

const canCommitResize = computed(() => {
  const op = openPopover.value
  if (!isResizeOp(op) || exactOneDisabled.value) return false
  if (op === 'modify.enlarge') {
    return [enlargeDeltaMm.x, enlargeDeltaMm.y, enlargeDeltaMm.z].some(
      (value) => typeof value === 'number' && Number.isFinite(value) && value !== 0,
    )
  }
  if (op === 'modify.fit') {
    const values = [fitSizeMm.x, fitSizeMm.y, fitSizeMm.z]
    if (!values.every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
      return false
    }
    // A no-op guard, mirroring Enlarge's "at least one non-zero": every field
    // still at the value it opened with means nothing was actually asked for.
    return (
      fitSizeMm.x !== fitOpenedSizeMm.x ||
      fitSizeMm.y !== fitOpenedSizeMm.y ||
      fitSizeMm.z !== fitOpenedSizeMm.z
    )
  }
  // modify.bisect
  return typeof bisectOffsetMm.value === 'number' && Number.isFinite(bisectOffsetMm.value)
})

/** @typedef {import('../../composables/useSelectedBody.js').SelectedOperand} SelectedOperand */

/**
 * Every selected item, resolved into the operands a record would carry right
 * now — the one place this component decides what its operands actually *are*
 * (`TODO/ui-035`, generalised to every button by `TODO/ui-040`). A computed
 * rather than something each commit works out for itself, because the toolbar
 * has to be able to *show* the same answer before anything is committed.
 *
 * Built by `useSelectedOperands` (`src/composables/useSelectedBody.js`), which
 * reads **each** selected body's own address (`TODO/ui-063`). Until then this
 * read one pick-depth slot for the whole selection, so at most one of the two
 * operands could be addressed and the other was silently measured whole —
 * "Raspberry Pi 1 › hole1 to touchScreen2 1 › piMountingPost1" is now one
 * selection and one record.
 *
 * @type {import('vue').ComputedRef<SelectedOperand[]>}
 */
const selectedOperands = useSelectedOperands()

/** Whether any selected operand is currently drilled into a named part. */
const hasSubPartOperand = computed(() =>
  selectedOperands.value.some((operand) => operand.isSubPart),
)

/**
 * Every operand after the first, named — the "…removed from it" half of the
 * badge line. Joined here rather than in the template so the rendered text has
 * no interpolation whitespace to trim around the separator.
 *
 * @type {import('vue').ComputedRef<string>}
 */
const restOperandLabels = computed(() =>
  selectedOperands.value
    .slice(1)
    .map((operand) => operand.label)
    .join(', '),
)

/**
 * The same operand line as one plain string, for a `title`/`aria-label`.
 *
 * @type {import('vue').ComputedRef<string>}
 */
const operandSummary = computed(() => {
  const operands = selectedOperands.value
  if (operands.length === 0) return ''
  const suffix = hasSubPartOperand.value
    ? ' — booleans use that part; Group uses the whole body'
    : ''
  return `${operands[0].label} then ${restOperandLabels.value}${suffix}`
})

// A rejected commit's message describes one particular operand set, so it goes
// stale the moment that set changes — including the pick-depth change that is
// usually how the user *fixes* it. Cleared on any operand change rather than
// only on the next click, so a corrected selection does not sit under a
// message saying the old one was wrong.
watch(selectedOperands, () => {
  runError.value = null
})

/**
 * Any of this toolbar's five exactly-1-gated ops (Fillet, Chamfer, Enlarge,
 * Fit, Bisect) — `TODO/ui-028` joined three more to the pair `isFilletChamferOp`
 * already named, so the two watches below (and each other) need a combined
 * check rather than `isFilletChamferOp` alone missing the new three.
 *
 * @param {string | null} op
 * @returns {boolean}
 */
function isExactOneOp(op) {
  return isFilletChamferOp(op) || isResizeOp(op) || op === 'transform.mirror'
}

// If the selection stops being 1 or 2 while the Align popover is open — a third
// solid picked, or everything deselected — its precondition is no longer met, so it
// closes itself rather than staying open for a tap that has nothing to move.
watch(alignDisabled, (isDisabled) => {
  if (isDisabled && openPopover.value === 'align') openPopover.value = null
})

// The same for Mesh (TODO/ui-058): a third body picked, or a non-gear, closes it.
watch(meshDisabled, (isDisabled) => {
  if (isDisabled && openPopover.value === 'mesh') openPopover.value = null
})

// The same for Group's popover (TODO/core-076) and its 2-or-more precondition.
watch(disabled, (isDisabled) => {
  if (isDisabled && openPopover.value === 'group-merge') openPopover.value = null
})

// Same self-closing discipline for the exactly-1 precondition Fillet, Chamfer,
// Enlarge, Fit and Bisect all share — deselecting, or extending to a second
// solid, while any of their popovers is open.
watch(exactOneDisabled, (isDisabled) => {
  if (isDisabled && isExactOneOp(openPopover.value)) openPopover.value = null
})

/**
 * Open the Align popover, or close it if its own button is clicked again (`TODO/ui-060`).
 * `AlignPopover.vue` is mounted fresh on every open, so its Target and Offset start over;
 * Measure from is remembered for the session in `alignReference.js`.
 *
 * @returns {void}
 */
function toggleAlignPopover() {
  if (alignDisabled.value) return
  opError.value = null
  openPopover.value = openPopover.value === 'align' ? null : 'align'
}

/**
 * Open the Mesh popover, or close it on a second click (`TODO/ui-058`). Mounted fresh on every
 * open, so Swap, Backlash and the two options start over.
 *
 * @returns {void}
 */
function toggleMeshPopover() {
  if (meshDisabled.value) return
  opError.value = null
  openPopover.value = openPopover.value === 'mesh' ? null : 'mesh'
}

/**
 * Open the Fillet or Chamfer popover, or close it if its own button is
 * clicked again — same toggle mechanism as {@link toggleAlignPopover}, reused
 * rather than reinvented a third time, per this task's own Interaction model.
 *
 * @param {'modify.filletRim' | 'modify.chamferRim'} op
 * @returns {void}
 */
function toggleFilletChamferPopover(op) {
  if (exactOneDisabled.value) return
  if (openPopover.value === op) {
    openPopover.value = null
    return
  }
  // A fresh form every time — a face/radius left over from a previous Fillet
  // would otherwise silently carry over onto a different solid or a Chamfer.
  faceOrientation.value = FACE_OPTIONS[0].value
  radiusMm.value = null
  opError.value = null
  openPopover.value = op
}

/** Close whichever popover is open without appending anything. */
function closePopover() {
  openPopover.value = null
  opError.value = null
}

/**
 * Commit the open popover's Fillet or Chamfer. See the module doc's "Fillet
 * and Chamfer are a third shape" section for why this record is `supersedes`-
 * based and unnamed, and for why a thrown kernel error is caught and shown
 * here rather than left to the console — `filletRim`/`chamferRim` validate the
 * radius against the solid's own geometry (`assertPrismaticBand`,
 * `assertRadiusFits`, `requireRadius` in `src/core/kernel/fillet.js`) and
 * throw on a perfectly well-formed request against the wrong shape or size,
 * which no button on this toolbar before this one has needed to surface.
 *
 * @returns {void}
 */
function commitFilletChamfer() {
  const op = openPopover.value
  if (!isFilletChamferOp(op) || !canCommitFilletChamfer.value) return

  const onlyId = selection.onlyId
  if (!onlyId) return

  const operand = selectedOperands.value[0]
  if (!operand) return

  try {
    // Unnamed, `supersedes` the terminal record: `core/operationRecords.js`'s in-place rule.
    const record = inPlaceRecord(toRaw(documentStore.raw), op, operandFromSelection(operand), {
      radius: radiusMm.value,
      orientation: faceOrientation.value,
    })
    documentStore.append(record, { origin: 'local' })
  } catch (error) {
    // The first user-facing runtime kernel-error path on this toolbar — shown
    // in the popover itself rather than only thrown to the console, per the
    // module doc's §3. The popover stays open so the value can be corrected.
    opError.value = error instanceof Error ? error.message : String(error)
    return
  }

  // `supersedes` keeps `onlyId` — the lineage root — valid throughout, the
  // same reason a gizmo drag or a Snap/Align commit never has to reselect.
  selection.select(onlyId)
  closePopover()
}

/**
 * Open the Enlarge, Fit or Bisect popover, or close it if its own button is
 * clicked again — same toggle mechanism as {@link toggleFilletChamferPopover},
 * reused a third time rather than reinvented, per this task's own Interaction
 * model. Each op's fields get their own fresh defaults on open; see the module
 * doc's "Resize and Bisect are a fourth shape" section for why Fit's default is
 * the selected body's own current size rather than `0`.
 *
 * @param {'modify.enlarge' | 'modify.fit' | 'modify.bisect'} op
 * @returns {void}
 */
function toggleResizePopover(op) {
  if (exactOneDisabled.value) return
  if (openPopover.value === op) {
    openPopover.value = null
    return
  }
  opError.value = null
  if (op === 'modify.enlarge') {
    // A fresh delta every time — a value left over from a previous Enlarge
    // would otherwise silently carry over onto a different solid.
    enlargeDeltaMm.x = 0
    enlargeDeltaMm.y = 0
    enlargeDeltaMm.z = 0
  } else if (op === 'modify.fit') {
    // `selection.onlyId` is the lineage root; `documentStore.bodies` is keyed
    // by that same root id (`document.js`'s own `bodies()` convention). Its
    // `bounds` — not `geometry` — is what this reads: the store's own module
    // doc states geometry is deliberately kept out of this summary (Vue deep
    // reactivity over a multi-thousand-vertex solid is a performance bug per
    // CLAUDE.md), so `bounds` (already measured off the body's *current*
    // evaluated shape, not its original creation params — a moved/resized
    // body's own params can be stale, per `document.js`'s supersession note)
    // is the pre-computed size this popover needs without reaching past the
    // store's own boundary.
    const onlyId = selection.onlyId
    const body = onlyId ? documentStore.bodies.find((candidate) => candidate.id === onlyId) : undefined
    const [min, max] = body?.bounds ?? [
      [0, 0, 0],
      [0, 0, 0],
    ]
    const sizeX = max[0] - min[0]
    const sizeY = max[1] - min[1]
    const sizeZ = max[2] - min[2]
    fitSizeMm.x = sizeX
    fitSizeMm.y = sizeY
    fitSizeMm.z = sizeZ
    fitOpenedSizeMm.x = sizeX
    fitOpenedSizeMm.y = sizeY
    fitOpenedSizeMm.z = sizeZ
    fitKeepAspectRatio.value = false
  } else {
    // modify.bisect — axis resets to the first option; offset stays blank
    // (see the module doc's §3 for why no default is pre-filled here).
    // Angle/Rotate-axis/Rotate-offset (TODO/ui-036) reset too: Angle to its
    // own falsy default, Rotate-axis to the kernel's table entry for the
    // just-reset axis (the `watch` above also fires from this assignment, but
    // setting it here too keeps this branch a complete, self-contained reset
    // rather than relying on watcher ordering), Rotate-offset left blank.
    bisectAxis.value = AXES[0]
    bisectOffsetMm.value = null
    bisectAngleDeg.value = 0
    bisectRotateAxis.value = /** @type {'x' | 'y' | 'z'} */ (DEFAULT_ROTATE_AXIS[AXES[0]])
    bisectRotateOffsetMm.value = null
  }
  openPopover.value = op
}

/**
 * Commit the open popover's Enlarge, Fit or Bisect. See the module doc's
 * "Resize and Bisect are a fourth shape" section for why this record is
 * `supersedes`-based and unnamed even for Bisect, whose result is a two-part
 * `Group` rather than another bare solid — `supersedes` continues one body's
 * *identity*, and says nothing about which `KernelGeometry` kind sits on
 * either side of it.
 *
 * @returns {void}
 */
function commitResize() {
  const op = openPopover.value
  if (!isResizeOp(op) || !canCommitResize.value) return

  const onlyId = selection.onlyId
  if (!onlyId) return

  const operand = selectedOperands.value[0]
  if (!operand) return

  /** @type {Record<string, any>} */
  let params
  if (op === 'modify.enlarge') {
    // A per-axis `[x, y, z]` vector — deliberately not the scalar
    // `group.snap`'s identically-named `deltaMm` param takes (`registry.js`'s
    // own comment on the naming collision, and the module doc's §1 above).
    params = { deltaMm: [enlargeDeltaMm.x, enlargeDeltaMm.y, enlargeDeltaMm.z] }
  } else if (op === 'modify.fit') {
    params = {
      sizeMm: [fitSizeMm.x, fitSizeMm.y, fitSizeMm.z],
      keepAspectRatio: fitKeepAspectRatio.value,
    }
  } else {
    // modify.bisect (TODO/ui-036 extends this with the angled form). A falsy Angle keeps the
    // plain two-field shape, and a blank Rotate-offset is omitted: `bisectParams`'s rules.
    params = bisectParams({
      axis: bisectAxis.value,
      offsetMm: bisectOffsetMm.value,
      angleDeg: bisectAngleDeg.value,
      rotateAxis: bisectRotateAxis.value,
      rotateOffsetMm: bisectRotateOffsetMm.value,
    })
  }

  try {
    // Unnamed, `supersedes` the terminal record — the same in-place rule as Fillet/Chamfer.
    documentStore.append(inPlaceRecord(toRaw(documentStore.raw), op, operandFromSelection(operand), params), { origin: 'local' })
  } catch (error) {
    // Same first-user-facing-kernel-error path Fillet/Chamfer established —
    // an out-of-range Enlarge/Fit delta or an unknown Bisect axis surfaces
    // here rather than only in the console. The popover stays open so the
    // value can be corrected.
    opError.value = error instanceof Error ? error.message : String(error)
    return
  }

  // `supersedes` keeps `onlyId` — the lineage root — valid throughout, the
  // same reason a gizmo drag or a Fillet/Chamfer commit never has to reselect.
  selection.select(onlyId)
  closePopover()
}

// --- Split (TODO/io-007) ----------------------------------------------------

/**
 * Split… — cut one body into two printable pieces with a joint. Exactly-1-gated like
 * Bisect beside it, but it opens the **Split sheet** (`SplitSheet.vue`, state in
 * `stores/splitSheet.js`) instead of one of this toolbar's popovers: the sheet has no
 * full-viewport backdrop, because its offset is also set by dragging the cut plane in the
 * viewport, which a backdrop would swallow.
 */
const SPLIT_OPERATION = Object.freeze({
  op: 'modify.splitWithJoint',
  label: 'Split',
  glyph: '◫',
  hint: 'Cut into two printable pieces with a joint',
})

const splitSheet = useSplitSheetStore()
const library = useLibraryStore()

/** Open the Split sheet on the selected body, or close it if it is already open. */
function toggleSplitSheet() {
  if (exactOneDisabled.value) return
  if (splitSheet.isOpen) {
    splitSheet.close()
    return
  }
  closePopover()
  splitSheet.open()
}

// The sheet belongs to one body: a selection that no longer has exactly one in it closes it.
watch(exactOneDisabled, (disabledNow) => {
  if (disabledNow && splitSheet.isOpen) splitSheet.close()
})

// One operation surface at a time: opening any of this toolbar's popovers closes the sheet.
watch(openPopover, (open) => {
  if (open !== null && splitSheet.isOpen) splitSheet.close()
})

// --- Mirror (TODO/ui-039) ---------------------------------------------------

/** The Mirror button (`TODO/ui-039`) — its own constant, not a row in a shared list. */
const MIRROR_OPERATION = Object.freeze({
  op: 'transform.mirror',
  label: 'Mirror',
  glyph: '⇋',
  hint: 'Add a reflected copy across an axis plane',
})


/** Mirror's plane normal — defaults to the first axis on every open. */
const mirrorAxis = ref(/** @type {'x' | 'y' | 'z'} */ (AXES[0]))

/**
 * Where the mirror plane sits along {@link mirrorAxis}, mm. Defaults to `0` (the
 * world plane), not blank: a blank value falls back to the body's own centre in
 * the kernel, and a symmetric body mirrored about its own centre lands exactly
 * on itself, so a default of "centre" would make the first commit look like
 * nothing happened (`core-028`'s retirement note). Blank stays reachable on
 * purpose — it is how a user asks for the centre.
 */
const mirrorPlaneMm = ref(/** @type {number | null} */ (0))

/**
 * Open the Mirror popover, or close it if its own button is clicked again.
 *
 * @returns {void}
 */
function toggleMirrorPopover() {
  if (exactOneDisabled.value) return
  if (openPopover.value === 'transform.mirror') {
    openPopover.value = null
    return
  }
  opError.value = null
  mirrorAxis.value = AXES[0]
  mirrorPlaneMm.value = 0
  openPopover.value = 'transform.mirror'
}

/**
 * Commit Mirror.
 *
 * Deliberately **not** `supersedes`-based, unlike every other exactly-1 control
 * on this toolbar (Fillet, Chamfer, Enlarge, Fit, Bisect): those edit one body
 * in place, so the lineage root — and the selection — stay valid. Mirror
 * appends a record with `target` and *neither* `supersedes` nor `consumes`,
 * which `document.js` treats as a brand-new lineage root: the source body is
 * untouched and a second one appears (`core-028`'s retirement note). The new
 * body is then selected, matching a library drop and a boolean result.
 *
 * @returns {void}
 */
function commitMirror() {
  if (openPopover.value !== 'transform.mirror' || exactOneDisabled.value) return
  const onlyId = selection.onlyId
  if (!onlyId) return

  const operand = selectedOperands.value[0]
  if (!operand) return

  /** @type {import('../../core/kernel/registry.js').OpRecord} */
  let record
  try {
    // A blank plane is left out, so the kernel's own default (the body's centre) applies.
    record = mirrorRecord(toRaw(documentStore.raw), operandFromSelection(operand), { axis: mirrorAxis.value, planeMm: mirrorPlaneMm.value })
    documentStore.append(record, { origin: 'local' })
  } catch (error) {
    opError.value = error instanceof Error ? error.message : String(error)
    return
  }

  // The new lineage root's id is the record's own id.
  selection.select(/** @type {string} */ (record.id))
  closePopover()
}

// --- Tilt test (TODO/ui-177) ------------------------------------------------

/**
 * **Tilt test**: exactly one body selected, and something else shown to check it against. It
 * writes nothing: it arms the session (`stores/tiltTest.js`), whose banner, panel
 * (`TiltTestPanel.vue`) and 3D view do the rest.
 */
const TILT_OPERATION = Object.freeze({
  op: 'tilt.test',
  label: 'Tilt test',
  glyph: '∠',
  hint: 'Rock the selected part on one of its edges and see what it hits',
})
const tiltTest = useTiltTestStore()

/** Whether any body but the selected one is shown. */
const somethingToCheck = computed(() => documentStore.bodies.some((body) => body.id !== selection.onlyId && !body.viewHidden))

const tiltDisabled = computed(() => exactOneDisabled.value || !somethingToCheck.value || pendingLabel.value !== null)

/** @returns {string} */
function tiltTitle() {
  if (selection.count !== 1) return 'Select the one part that tilts'
  if (!somethingToCheck.value) return 'Show another body to check it against'
  if (tiltDisabled.value) return exactOneTitleFor(TILT_OPERATION)
  return `${TILT_OPERATION.label} — ${TILT_OPERATION.hint}`
}

/** Start the test on the selected body; a second press ends it. */
function toggleTiltTest() {
  if (tiltTest.step !== 'off') {
    tiltTest.cancel()
    return
  }
  if (tiltDisabled.value || selection.onlyId === null) return
  closePopover()
  splitSheet.close()
  hingeBetween.cancel()
  runError.value = null
  tiltTest.arm(selection.onlyId)
}

// A surface that needs the view takes over from the Overlap check.
watch([() => tiltTest.step !== 'off', () => splitSheet.isOpen, () => repeat.armed, () => hingeBetween.armed], (surfaces) => {
  if (surfaces.some(Boolean)) overlapCheck.close()
})

// Another of this toolbar's surfaces takes over from the test.
watch([openPopover, () => splitSheet.isOpen, () => repeat.armed], ([popover, split, repeating]) => {
  if (popover !== null || split || repeating) tiltTest.cancel()
})

// --- To library (TODO/ui-055) -------------------------------------------------

/** The Save to library button's title, shared by the flat row and the groups tier's row. */
const librarySaveTitle = computed(() =>
  library.saveGate.enabled ? 'Save to library… — save this group as a part' : library.saveGate.reason,
)

// --- The groups tier (TODO/ui-082) ------------------------------------------

/**
 * In the groups tier the toolbar is the badge plus one row of **group launchers** (Combine,
 * Arrange, Shape — the hand-written table in `core/operationGroups.js`) and To library. A launcher
 * opens a pop-out (`OperationsGroupPopover.vue`) listing its members with labels.
 *
 * - **The gates are the flat row's, read, never re-derived.** {@link groupMembers} resolves each
 *   member from the same `disabled`/`alignDisabled`/`repeatDisabled`/`exactOneDisabled` computeds,
 *   titles and handlers its flat-row button uses, so the selection-count rule (CLAUDE.md) survives
 *   grouping unchanged, and a member keeps its own `data-testid`.
 * - **A launcher is disabled when no member can run**, titled with its lead member's reason; when
 *   some can, a count badge says how many, so enablement reads before the pop-out is opened.
 * - **One pop-out at a time across both panels**: the open group is the layout store's shared
 *   `openPopout` slot (`ops-group:<id>`), which the Library's row and section pop-outs use too
 *   (`ui-081`). Taking the slot closes theirs; their taking it closes this one. A group pop-out may
 *   cover the Library while open, the reverse of `LibrarySectionPopout`'s note.
 * - **Running a member closes the group first**, then runs exactly as the flat-row button does — a
 *   member with its own popover (Align, Fillet/Chamfer, Enlarge/Fit/Bisect, Split, Repeat) opens it
 *   where it opens today.
 * - It closes on a second tap of its launcher, a press outside, Escape (focus returns to the
 *   launcher), a tier change (nothing is left behind when the launchers go), or a selection change
 *   that leaves no member able to run.
 *
 * Phone (≤ 640px) is always the icons tier (`panelLayoutFor`), so it never sees this.
 */
const GROUP_PREFIX = 'ops-group:'

/**
 * @typedef {{ key: string, testid: string, op: string, label: string, glyph: string,
 *   disabled: boolean, title: string, expanded: boolean | undefined, action: () => void }} GroupMember
 */

/**
 * Every grouped member, resolved with the gate, title and handler its flat-row button uses.
 *
 * @type {import('vue').ComputedRef<Record<string, GroupMember>>}
 */
const groupMembers = computed(() => {
  /** @type {Record<string, GroupMember>} */
  const members = {}
  for (const operation of OPERATIONS) {
    const key = operation.label.toLowerCase()
    members[key] = {
      key,
      testid: `operation-${key}`,
      op: operation.op,
      label: operation.label,
      glyph: operation.glyph,
      disabled: disabled.value,
      title: titleFor(operation),
      expanded: operation.op === 'group.assemble' ? openPopover.value === 'group-merge' : undefined,
      action: () => run(operation.op),
    }
  }
  members.hinge = {
    key: 'hinge',
    testid: 'operation-hinge-between',
    op: HINGE_OPERATION.op,
    label: HINGE_OPERATION.label,
    glyph: HINGE_OPERATION.glyph,
    disabled: hingeDisabled.value,
    title: hingeTitle(),
    expanded: hingeBetween.armed,
    action: toggleHingeBetween,
  }
  members.align = {
    key: 'align',
    testid: 'operation-align',
    op: ALIGN_OPERATION.op,
    label: ALIGN_OPERATION.label,
    glyph: ALIGN_OPERATION.glyph,
    disabled: alignDisabled.value,
    title: alignTitle(),
    expanded: openPopover.value === 'align',
    action: toggleAlignPopover,
  }
  members.overlap = {
    key: 'overlap',
    testid: 'op-overlap',
    op: OVERLAP_OPERATION.op,
    label: OVERLAP_OPERATION.label,
    glyph: OVERLAP_OPERATION.glyph,
    disabled: overlapDisabled.value,
    title: overlapTitle(),
    expanded: overlapCheck.open,
    action: toggleOverlapCheck,
  }
  members.mesh = {
    key: 'mesh',
    testid: 'op-mesh',
    op: MESH_OPERATION.op,
    label: MESH_OPERATION.label,
    glyph: MESH_OPERATION.glyph,
    disabled: meshDisabled.value,
    title: meshTitle(),
    expanded: openPopover.value === 'mesh',
    action: toggleMeshPopover,
  }
  members.repeat = {
    key: 'repeat',
    testid: 'op-repeat',
    op: REPEAT_OPERATION.op,
    label: REPEAT_OPERATION.label,
    glyph: REPEAT_OPERATION.glyph,
    disabled: repeatDisabled.value,
    title: repeatTitle(),
    expanded: repeat.armed,
    action: toggleRepeat,
  }
  members.mirror = {
    key: 'mirror',
    testid: 'operation-mirror',
    op: MIRROR_OPERATION.op,
    label: MIRROR_OPERATION.label,
    glyph: MIRROR_OPERATION.glyph,
    disabled: exactOneDisabled.value,
    title: exactOneTitleFor(MIRROR_OPERATION),
    expanded: openPopover.value === 'transform.mirror',
    action: toggleMirrorPopover,
  }
  for (const operation of FILLET_CHAMFER_OPERATIONS) {
    const key = operation.label.toLowerCase()
    members[key] = {
      key,
      testid: `operation-${key}`,
      op: operation.op,
      label: operation.label,
      glyph: operation.glyph,
      disabled: exactOneDisabled.value,
      title: exactOneTitleFor(operation),
      expanded: openPopover.value === operation.op,
      action: () => toggleFilletChamferPopover(operation.op),
    }
  }
  for (const operation of RESIZE_OPERATIONS) {
    const key = operation.label.toLowerCase()
    members[key] = {
      key,
      testid: `operation-${key}`,
      op: operation.op,
      label: operation.label,
      glyph: operation.glyph,
      disabled: exactOneDisabled.value,
      title: exactOneTitleFor(operation),
      expanded: openPopover.value === operation.op,
      action: () => toggleResizePopover(operation.op),
    }
  }
  members.tilt = {
    key: 'tilt',
    testid: 'op-tilt-test',
    op: TILT_OPERATION.op,
    label: TILT_OPERATION.label,
    glyph: TILT_OPERATION.glyph,
    disabled: tiltDisabled.value,
    title: tiltTitle(),
    expanded: tiltTest.step !== 'off',
    action: toggleTiltTest,
  }
  members.split = {
    key: 'split',
    testid: 'op-split',
    op: SPLIT_OPERATION.op,
    label: SPLIT_OPERATION.label,
    glyph: SPLIT_OPERATION.glyph,
    disabled: exactOneDisabled.value,
    title: exactOneTitleFor(SPLIT_OPERATION),
    expanded: splitSheet.isOpen,
    action: toggleSplitSheet,
  }
  return members
})

/** Each launcher's state: enabled count, disabled, title (`groupStates`, unit-tested on its own). */
const groups = computed(() => {
  /** @type {Record<string, import('../../core/operationGroups.js').MemberState>} */
  const states = {}
  for (const [key, member] of Object.entries(groupMembers.value)) {
    states[key] = { enabled: !member.disabled, reason: member.title }
  }
  // Mesh is left out of its group while the project has no gear, as it is off the flat row.
  const shown = meshShown.value
    ? OPERATION_GROUPS
    : OPERATION_GROUPS.map((group) => ({ ...group, members: group.members.filter((key) => key !== 'mesh') }))
  return groupStates(shown, states)
})

/** The group whose pop-out is open, or `null` (a Library pop-out, or none). */
const openGroupId = computed(() => {
  const id = panelLayout.openPopout
  return id !== null && id.startsWith(GROUP_PREFIX) ? id.slice(GROUP_PREFIX.length) : null
})

/** The toolbar's root, for finding a launcher and the open group's footprint. */
const opsEl = ref(/** @type {HTMLElement | null} */ (null))

/**
 * @param {import('../../core/operationGroups.js').GroupState} group
 * @returns {GroupMember[]}
 */
function membersOf(group) {
  return group.members.map((member) => groupMembers.value[member.key])
}

/** @param {string} id @returns {HTMLElement | null} */
function launcherFor(id) {
  return opsEl.value?.querySelector(`[data-testid="ops-group-${id}"]`) ?? null
}

/**
 * A tap on a launcher: open its group (taking the shared slot from whatever had it), or close it.
 *
 * @param {string} id
 * @returns {void}
 */
function toggleGroup(id) {
  const group = groups.value.find((candidate) => candidate.id === id)
  if (!group || group.disabled) return
  panelLayout.openPopout = openGroupId.value === id ? null : `${GROUP_PREFIX}${id}`
}

/** Close this toolbar's group pop-out; another panel's pop-out is left alone. */
function closeGroup() {
  if (openGroupId.value !== null) panelLayout.openPopout = null
}

/**
 * A tap on a member in the open pop-out: close the group, then run the member exactly as its
 * flat-row button would.
 *
 * @param {string} key
 * @returns {void}
 */
function runMember(key) {
  const member = groupMembers.value[key]
  if (!member || member.disabled) return
  closeGroup()
  member.action()
}

// The launchers go with the tier, so the pop-out goes with them, at once.
watch(opsTier, (tier) => {
  if (tier !== 'groups') closeGroup()
})

// Self-closing, as Align's popover is: nothing in the open group can run any more.
watch(groups, (states) => {
  const id = openGroupId.value
  if (id !== null && states.find((state) => state.id === id)?.disabled) closeGroup()
})

useOverlayStack(
  () => openGroupId.value !== null,
  () => {
    const id = openGroupId.value
    closeGroup()
    if (id !== null) void nextTick(() => launcherFor(id)?.focus())
  },
)

// A press outside the open launcher and its pop-out closes it. Observed, never prevented, so a
// tap on the viewport still selects and a tap on a Library launcher still opens its section.
useOutsideClick(
  () => (openGroupId.value === null ? null : (opsEl.value?.querySelector(`[data-group-slot="${openGroupId.value}"]`) ?? null)),
  () => openGroupId.value !== null,
  () => closeGroup(),
)

onBeforeUnmount(() => closeGroup())
</script>

<template>
  <div
    ref="opsEl"
    class="ops"
    data-testid="operations-toolbar"
    :data-enabled="disabled ? 'false' : 'true'"
    :data-error="runError ? 'true' : 'false'"
    :data-selected-count="selection.count"
    :data-ops-tier="opsTier"
    :data-ops-fading="opsFading ? 'true' : 'false'"
    :data-group-open="opsTier === 'groups' && openGroupId !== null ? 'true' : 'false'"
    role="group"
    aria-label="Boolean, group, snap/align, fillet/chamfer and resize/bisect operations"
  >
    <p class="ops__badge" data-testid="operations-count">
      <span class="ops__count">{{ selection.count }} selected</span>
      <!-- The base/subtrahend relationship in words, alongside the two colours
           the scene paints it in. A user who has not read the docs still has to
           be able to tell which solid Subtract is going to cut. -->
      <span v-if="!disabled" class="ops__legend" data-testid="operations-legend">
        <span class="ops__swatch ops__swatch--base" aria-hidden="true" />first is the base
      </span>
      <!-- Two strings, one shown at a time by CSS (`TODO/ui-043`): the full
           sentence in the labels tier, a short one in the icons tier (the phone
           and, since `TODO/ui-079`, the tablet's pane) so the legend never
           wraps to a second line there — see `DISABLED_HINT_SHORT`'s own
           comment for the measured overlap this closes. -->
      <span v-else-if="inactiveSelected" class="ops__legend" data-testid="operations-inactive-note">
        not built — its condition doesn't hold
      </span>
      <span v-else class="ops__legend">
        <span class="ops__legend-full">{{ DISABLED_HINT.toLowerCase() }}</span>
        <span class="ops__legend-short">{{ DISABLED_HINT_SHORT.toLowerCase() }}</span>
      </span>
      <!-- Help for the buttons that commit on one click and so have no pop-up of their own
           (Union, Subtract, Intersect, Group) — `TODO/ui-061`. Never disabled. In the badge row,
           with negative margins, so the toolbar is no taller than before: phone-toolbar-chrome-fit
           (`ui-043`) measures it against the navigation chrome to the pixel. -->
      <HelpButton topic="boolean" class="ops__help" />
    </p>

    <!-- The groups tier (TODO/ui-082): one row of group launchers, each a compact square with its
         glyph, a ▾ and a count of the members that can run; To library stays a button of its own.
         Each launcher's pop-out sits in its slot so a press inside either is not "outside". -->
    <div v-if="opsTier === 'groups'" class="ops__row" data-testid="operations-groups">
      <div v-for="group in groups" :key="group.id" class="ops__group" :data-group-slot="group.id">
        <button
          type="button"
          class="ops__btn ops__launcher"
          :disabled="group.disabled"
          :data-testid="`ops-group-${group.id}`"
          :data-group="group.id"
          aria-haspopup="dialog"
          :aria-expanded="openGroupId === group.id"
          :aria-controls="`ops-group-popover-${group.id}`"
          :title="group.reason"
          :aria-label="group.disabled ? `${group.label} — ${group.reason}` : group.reason"
          @click="toggleGroup(group.id)"
        >
          <span class="ops__glyph" aria-hidden="true">{{ group.glyph }}</span>
          <span class="ops__caret" aria-hidden="true">▾</span>
          <span
            v-if="!group.disabled"
            class="ops__group-count"
            :data-testid="`ops-group-${group.id}-count`"
            aria-hidden="true"
          >{{ group.enabledCount }}</span>
        </button>
        <OperationsGroupPopover
          v-if="openGroupId === group.id"
          :group-id="group.id"
          :label="group.label"
          :members="membersOf(group)"
          @run="runMember"
        />
      </div>

      <button
        type="button"
        class="ops__btn"
        :disabled="!library.saveGate.enabled"
        data-testid="op-library-save"
        data-op="library.save"
        :title="librarySaveTitle"
        :aria-label="librarySaveTitle"
        @click="library.openSave()"
      >
        <span class="ops__glyph" aria-hidden="true">▤</span>
        <span class="ops__label">To library</span>
      </button>
    </div>

    <div v-else class="ops__row">
      <button
        v-for="operation in OPERATIONS"
        :key="operation.op"
        type="button"
        class="ops__btn"
        :disabled="disabled || pendingLabel !== null"
        :data-testid="`operation-${operation.label.toLowerCase()}`"
        :data-op="operation.op"
        :aria-expanded="operation.op === 'group.assemble' ? openPopover === 'group-merge' : undefined"
        :title="titleFor(operation)"
        :aria-label="titleFor(operation)"
        @click="run(operation.op)"
      >
        <span class="ops__glyph" aria-hidden="true">{{ operation.glyph }}</span>
        <span class="ops__label">{{ operation.label }}</span>
      </button>

      <!-- Hinge between (TODO/core-098): exactly 2 selected, neither a hinge. It arms an edge
           pick in the 3D view rather than committing. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="hingeDisabled"
        data-testid="operation-hinge-between"
        :data-op="HINGE_OPERATION.op"
        :aria-expanded="hingeBetween.armed"
        :title="hingeTitle()"
        :aria-label="hingeTitle()"
        @click="toggleHingeBetween"
      >
        <span class="ops__glyph" aria-hidden="true">{{ HINGE_OPERATION.glyph }}</span>
        <span class="ops__label">{{ HINGE_OPERATION.label }}</span>
      </button>

      <!-- Align (TODO/ui-060, replacing ui-026's Snap and Align and ui-050's Inspector
           row): 1 or 2 selected, opening AlignPopover rather than committing. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="alignDisabled"
        data-testid="operation-align"
        :data-op="ALIGN_OPERATION.op"
        :aria-expanded="openPopover === 'align'"
        :title="alignTitle()"
        :aria-label="alignTitle()"
        @click="toggleAlignPopover"
      >
        <span class="ops__glyph" aria-hidden="true">{{ ALIGN_OPERATION.glyph }}</span>
        <span class="ops__label">{{ ALIGN_OPERATION.label }}</span>
      </button>

      <!-- Overlap (TODO/ui-176): 2 to 8 selected. It draws where they hit and writes nothing. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="overlapDisabled"
        data-testid="op-overlap"
        :data-op="OVERLAP_OPERATION.op"
        :data-busy="overlapCheck.status === 'running' ? 'true' : undefined"
        :aria-expanded="overlapCheck.open"
        :title="overlapTitle()"
        :aria-label="overlapTitle()"
        @click="toggleOverlapCheck"
      >
        <span class="ops__glyph" aria-hidden="true">{{ OVERLAP_OPERATION.glyph }}</span>
        <span class="ops__label">{{ OVERLAP_OPERATION.label }}</span>
      </button>

      <!-- Mesh (TODO/ui-058): beside Align, once the project has a gear; exactly two gears
           selected, opening MeshPopover. -->
      <button
        v-if="meshShown"
        type="button"
        class="ops__btn"
        :disabled="meshDisabled"
        data-testid="op-mesh"
        :data-op="MESH_OPERATION.op"
        :aria-expanded="openPopover === 'mesh'"
        :title="meshTitle()"
        :aria-label="meshTitle()"
        @click="toggleMeshPopover"
      >
        <span class="ops__glyph" aria-hidden="true">{{ MESH_OPERATION.glyph }}</span>
        <span class="ops__label">{{ MESH_OPERATION.label }}</span>
      </button>

      <!-- Repeat (TODO/ui-069): beside Align, gated on one drilled-into part; arms the
           Repeat panel (RepeatSheet.vue, mounted by the viewport) rather than a popover. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="repeatDisabled"
        data-testid="op-repeat"
        :data-op="REPEAT_OPERATION.op"
        :aria-expanded="repeat.armed"
        :title="repeatTitle()"
        :aria-label="repeatTitle()"
        @click="toggleRepeat"
      >
        <span class="ops__glyph" aria-hidden="true">{{ REPEAT_OPERATION.glyph }}</span>
        <span class="ops__label">{{ REPEAT_OPERATION.label }}</span>
      </button>

      <!-- Fillet/Chamfer (TODO/ui-027): this toolbar's first exactly-1-gated
           pair, per CLAUDE.md's own single-object-tool rule. Same popover
           toggle mechanism as Snap/Align above, a different field set. -->
      <button
        v-for="operation in FILLET_CHAMFER_OPERATIONS"
        :key="operation.op"
        type="button"
        class="ops__btn"
        :disabled="exactOneDisabled"
        :data-testid="`operation-${operation.label.toLowerCase()}`"
        :data-op="operation.op"
        :aria-expanded="openPopover === operation.op"
        :title="exactOneTitleFor(operation)"
        :aria-label="exactOneTitleFor(operation)"
        @click="toggleFilletChamferPopover(operation.op)"
      >
        <span class="ops__glyph" aria-hidden="true">{{ operation.glyph }}</span>
        <span class="ops__label">{{ operation.label }}</span>
      </button>

      <!-- Enlarge/Fit/Bisect (TODO/ui-028): the same exactly-1 gate as
           Fillet/Chamfer above, reusing that pair's own popover toggle
           mechanism a third time — see the module doc's "Resize and Bisect
           are a fourth shape" section for each op's own field set. -->
      <button
        v-for="operation in RESIZE_OPERATIONS"
        :key="operation.op"
        type="button"
        class="ops__btn"
        :disabled="exactOneDisabled"
        :data-testid="`operation-${operation.label.toLowerCase()}`"
        :data-op="operation.op"
        :aria-expanded="openPopover === operation.op"
        :title="exactOneTitleFor(operation)"
        :aria-label="exactOneTitleFor(operation)"
        @click="toggleResizePopover(operation.op)"
      >
        <span class="ops__glyph" aria-hidden="true">{{ operation.glyph }}</span>
        <span class="ops__label">{{ operation.label }}</span>
      </button>

      <!-- Split (TODO/io-007): exactly-1-gated like Bisect, opening the Split sheet. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="exactOneDisabled"
        data-testid="op-split"
        :data-op="SPLIT_OPERATION.op"
        :aria-expanded="splitSheet.isOpen"
        :title="exactOneTitleFor(SPLIT_OPERATION)"
        :aria-label="exactOneTitleFor(SPLIT_OPERATION)"
        @click="toggleSplitSheet"
      >
        <span class="ops__glyph" aria-hidden="true">{{ SPLIT_OPERATION.glyph }}</span>
        <span class="ops__label">{{ SPLIT_OPERATION.label }}</span>
      </button>

      <!-- Save to library… (TODO/ui-055): the same exactly-1 gate, opening the Save sheet. Its
           reason when disabled is `library.saveGate.reason` — the tooltip says to Combine into
           group first, which is how several solids become the one thing a part is. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="!library.saveGate.enabled"
        data-testid="op-library-save"
        data-op="library.save"
        :title="librarySaveTitle"
        :aria-label="librarySaveTitle"
        @click="library.openSave()"
      >
        <span class="ops__glyph" aria-hidden="true">▤</span>
        <span class="ops__label">To library</span>
      </button>

      <!-- Mirror (TODO/ui-039): exactly-1-gated like the buttons above, but its
           commit adds a second body rather than editing this one — see
           `commitMirror`. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="exactOneDisabled"
        data-testid="operation-mirror"
        data-op="transform.mirror"
        :aria-expanded="openPopover === 'transform.mirror'"
        :title="exactOneTitleFor(MIRROR_OPERATION)"
        :aria-label="exactOneTitleFor(MIRROR_OPERATION)"
        @click="toggleMirrorPopover"
      >
        <span class="ops__glyph" aria-hidden="true">{{ MIRROR_OPERATION.glyph }}</span>
        <span class="ops__label">{{ MIRROR_OPERATION.label }}</span>
      </button>

      <!-- Tilt test (TODO/ui-177): exactly 1 selected and something to check it against. It arms
           an edge pick in the 3D view and writes nothing. -->
      <button
        type="button"
        class="ops__btn"
        :disabled="tiltDisabled"
        data-testid="op-tilt-test"
        :data-op="TILT_OPERATION.op"
        :aria-expanded="tiltTest.step !== 'off'"
        :title="tiltTitle()"
        :aria-label="tiltTitle()"
        @click="toggleTiltTest"
      >
        <span class="ops__glyph" aria-hidden="true">{{ TILT_OPERATION.glyph }}</span>
        <span class="ops__label">{{ TILT_OPERATION.label }}</span>
      </button>
    </div>

    <!-- What these four buttons are actually about to operate on, named
         (TODO/ui-040) — the same feedback Snap/Align's popover carries for the
         same reason, out here because these four commit on a single click with
         no popover to put it in. It is not decoration: a sub-part subtract and
         a whole-body subtract can produce different geometry from an
         identical-looking selection, and for `hardware.bolt` they produce
         literally the same solid, so without this line the only way to tell
         which one is armed is to run it and measure.

         **Below the button row, not above it**, and that is load-bearing rather
         than aesthetic: this toolbar's `max-width` is ~182px at the 390px phone
         reference, so a two-body operand line wraps to two or three lines
         there. Above the buttons, those lines push the whole row down — far
         enough, measured, that `Align` landed underneath the navigation
         chrome's Pan button and stopped being clickable at all (caught by
         `ui-035`'s own phone spec, not by looking at it). Below them, the
         buttons never move, and the text is the only thing that can be pushed
         anywhere. The e2e spec asserts the non-overlap directly at every
         reference viewport rather than trusting this comment. -->
    <p
      v-if="!disabled"
      class="ops__operands"
      data-testid="operation-operands"
      :data-subpart="hasSubPartOperand ? 'true' : 'false'"
    >
      <strong data-testid="operation-operand-base">{{ selectedOperands[0]?.label }}</strong>
      then
      <strong data-testid="operation-operand-rest">{{ restOperandLabels }}</strong>
      <!-- Group is the one button on this row that cannot address a part (its
           registry entry is not `subPartOperands`), so naming the three
           booleans here rather than "these buttons" is the difference between a
           true hint and one that silently mis-describes a fourth case. Folded
           into the same paragraph rather than given its own element, to spend
           as few of the phone layout's scarce lines as the point can be made
           in. -->
      <span v-if="hasSubPartOperand" class="ops__operands-note" data-testid="operation-operands-note">
        — booleans use that part; Group uses the whole body.
      </span>
    </p>

    <!-- A `pieces` address the kernel rejects, surfaced where it happened
         rather than in the console — the path Fillet/Chamfer established and
         Snap/Align reused (TODO/ui-040). -->
    <p v-if="runError" class="ops__error" data-testid="operation-error">{{ userReason(runError) }}</p>

    <!-- TODO/core-079: a cut with a whole multi-part model runs in the evaluation worker, so the
         app keeps drawing; this line is the feedback that it is on its way. -->
    <p v-if="pendingLabel" class="ops__pending" role="status" aria-live="polite" data-testid="operation-pending">
      {{ pendingLabel }} in progress…
    </p>

    <!-- Teleported to `<body>`, not left as a normal descendant of `.ops` —
         see this class's own CSS comment for why. `.ops` has a
         `backdrop-filter`, and Chromium treats any element with a
         non-`none` `backdrop-filter` as the *containing block* for its
         `position: fixed` descendants rather than letting them resolve
         against the real browser viewport. That silently re-centred this
         popover on `.ops`'s own ~182px-wide box instead of the page,
         which is what actually produced the off-screen/negative-`x` failure
         a first pass of this file's own e2e spec caught — `<Teleport>` moves
         the DOM node itself out from under `.ops` so `position: fixed` means
         what it says. -->
    <Teleport to="body">
      <div
        v-if="openPopover === 'align' || openPopover === 'mesh' || openPopover === 'group-merge'"
        class="ops__popover-backdrop"
        @click="closePopover"
      />
      <BasePopover
        v-if="openPopover && isFilletChamferOp(openPopover)"
        open
        modal
        draggable
        :teleport="false"
        :drag-key="openPopover"
        class="ops__popover"
        testid="fillet-chamfer-popover"
        :title="openPopover === 'modify.filletRim' ? 'Fillet' : 'Chamfer'"
        :data-op="openPopover"
        @close="closePopover"
      >
        <p class="ops__popover-note">
          {{ FILLET_CHAMFER_OPERATIONS.find((operation) => operation.op === openPopover)?.scopeNote }}
        </p>

        <label class="ops__popover-field">
          Face
          <SelectInput v-model="faceOrientation" data-testid="fillet-chamfer-face">
            <option v-for="choice in FACE_OPTIONS" :key="choice.value" :value="choice.value">
              {{ choice.label }}
            </option>
          </SelectInput>
        </label>

        <label class="ops__popover-field">
          Radius (mm)
          <NumberField v-model="radiusMm" unit="mm" :min="0" nullable live data-testid="fillet-chamfer-radius" />
        </label>

        <!-- The first user-facing runtime kernel-error path on this toolbar —
             see the module doc's §3 and `commitFilletChamfer`'s own comment. -->
        <p v-if="opError" class="ops__popover-error" data-testid="fillet-chamfer-error">
          {{ userReason(opError) }}
        </p>

        <div class="ops__popover-actions">
          <BaseButton size="compact" fill data-testid="fillet-chamfer-cancel" @click="closePopover">
            Cancel
          </BaseButton>
          <BaseButton size="compact" fill variant="primary" :disabled="!canCommitFilletChamfer" data-testid="fillet-chamfer-commit" @click="commitFilletChamfer">
            {{ openPopover === 'modify.filletRim' ? 'Fillet' : 'Chamfer' }}
          </BaseButton>
        </div>
        <HelpButton :topic="openPopover === 'modify.filletRim' ? 'fillet' : 'chamfer'" class="ops__popover-help" />
      </BasePopover>

      <!-- Enlarge/Fit/Bisect (TODO/ui-028): this toolbar's third popover
           shape, reusing the Teleport/backdrop mechanism above verbatim.
           One `data-testid="resize-popover"` shared across all three ops,
           distinguished by `data-op` and the field set inside — the same
           "one popover, `data-op` tells them apart" shape Fillet/Chamfer's
           own popover above already established. -->
      <BasePopover
        v-else-if="openPopover && isResizeOp(openPopover)"
        open
        modal
        draggable
        :teleport="false"
        :drag-key="openPopover"
        class="ops__popover"
        testid="resize-popover"
        title="Enlarge, fit or bisect"
        :data-op="openPopover"
        @close="closePopover"
      >
        <template v-if="openPopover === 'modify.enlarge'">
          <p class="ops__popover-note">
            Grows (positive) or shrinks (negative) the shape by this many
            millimetres on each axis, scaled about its own centre.
          </p>
          <label class="ops__popover-field">
            X delta (mm)
            <NumberField v-model="enlargeDeltaMm.x" unit="mm" live data-testid="resize-enlarge-dx" />
          </label>
          <label class="ops__popover-field">
            Y delta (mm)
            <NumberField v-model="enlargeDeltaMm.y" unit="mm" live data-testid="resize-enlarge-dy" />
          </label>
          <label class="ops__popover-field">
            Z delta (mm)
            <NumberField v-model="enlargeDeltaMm.z" unit="mm" live data-testid="resize-enlarge-dz" />
          </label>
        </template>

        <template v-else-if="openPopover === 'modify.fit'">
          <p class="ops__popover-note">
            Resizes the shape to this exact size on each axis. Fields start at
            the shape's own current size — leaving a field as-is, or setting it
            back to <strong>0</strong>, leaves that axis unchanged rather than
            shrinking it to nothing.
          </p>
          <label class="ops__popover-field">
            X size (mm)
            <NumberField v-model="fitSizeMm.x" unit="mm" :min="0" live data-testid="resize-fit-x" />
          </label>
          <label class="ops__popover-field">
            Y size (mm)
            <NumberField v-model="fitSizeMm.y" unit="mm" :min="0" live data-testid="resize-fit-y" />
          </label>
          <label class="ops__popover-field">
            Z size (mm)
            <NumberField v-model="fitSizeMm.z" unit="mm" :min="0" live data-testid="resize-fit-z" />
          </label>
          <label class="ops__checkbox">
            <input type="checkbox" v-model="fitKeepAspectRatio" data-testid="resize-fit-keep-aspect" />
            Keep aspect ratio
          </label>
        </template>

        <template v-else>
          <p class="ops__popover-note">
            Cuts the shape into two independently selectable parts along one
            axis — the near part becomes <strong>negative</strong>, the far
            part <strong>positive</strong>.
          </p>
          <label class="ops__popover-field">
            Axis
            <SelectInput v-model="bisectAxis" data-testid="resize-bisect-axis">
              <option v-for="axis in AXES" :key="axis" :value="axis">{{ axis.toUpperCase() }}</option>
            </SelectInput>
          </label>
          <label class="ops__popover-field">
            Offset (mm)
            <NumberField v-model="bisectOffsetMm" unit="mm" nullable live data-testid="resize-bisect-offset" />
          </label>
          <p class="ops__popover-hint">
            No default on purpose — type where along the axis to cut, measured
            from that axis's minimum face.
          </p>

          <!-- Angled Bisect (TODO/ui-036): tilts the cut plane instead of
               leaving it perpendicular to Axis. Angle at 0 (its own default)
               collapses to exactly the straight cut above, down to the
               record's own shape — see the module doc's "Angled Bisect"
               section. -->
          <label class="ops__popover-field">
            Angle (degrees)
            <NumberField v-model="bisectAngleDeg" unit="deg" nullable live data-testid="resize-bisect-angle" />
          </label>
          <label class="ops__popover-field">
            Rotate-axis
            <SelectInput v-model="bisectRotateAxis" data-testid="resize-bisect-rotate-axis">
              <option v-for="axis in bisectRotateAxisOptions" :key="axis" :value="axis">
                {{ axis.toUpperCase() }}
              </option>
            </SelectInput>
          </label>
          <label class="ops__popover-field">
            Rotate-offset (mm)
            <NumberField v-model="bisectRotateOffsetMm" unit="mm" nullable live data-testid="resize-bisect-rotate-offset" />
          </label>
          <p class="ops__popover-hint">
            No default on purpose, same as Offset above — left blank, the tilt
            hinges on the third axis's own centre.
          </p>
        </template>

        <!-- Same first-user-facing-kernel-error path Fillet/Chamfer established. -->
        <p v-if="opError" class="ops__popover-error" data-testid="resize-error">
          {{ userReason(opError) }}
        </p>

        <div class="ops__popover-actions">
          <BaseButton size="compact" fill data-testid="resize-cancel" @click="closePopover">
            Cancel
          </BaseButton>
          <BaseButton size="compact" fill variant="primary" :disabled="!canCommitResize" data-testid="resize-commit" @click="commitResize">
            {{ RESIZE_OPERATIONS.find((operation) => operation.op === openPopover)?.label }}
          </BaseButton>
        </div>
        <HelpButton :topic="openPopover === 'modify.bisect' ? 'bisect' : 'resize'" class="ops__popover-help" />
      </BasePopover>

      <BasePopover
        v-else-if="openPopover === 'transform.mirror'"
        open
        modal
        draggable
        :teleport="false"
        drag-key="transform.mirror"
        class="ops__popover"
        testid="mirror-popover"
        title="Mirror"
        data-op="transform.mirror"
        @close="closePopover"
      >
        <p class="ops__popover-note">
          Adds a reflected <strong>copy</strong> on the other side of a plane.
          The original stays exactly where it is; the copy becomes the selection.
        </p>
        <label class="ops__popover-field">
          Mirror across
          <SelectInput v-model="mirrorAxis" data-testid="mirror-axis">
            <option v-for="axis in AXES" :key="axis" :value="axis">{{ axis.toUpperCase() }} plane</option>
          </SelectInput>
        </label>
        <label class="ops__popover-field">
          Plane position (mm)
          <NumberField v-model="mirrorPlaneMm" unit="mm" nullable live data-testid="mirror-plane" />
        </label>
        <p class="ops__popover-hint">
          0 is the world plane. Clearing it mirrors about the shape's own
          centre — a symmetric shape then lands exactly on itself.
        </p>
        <p v-if="opError" class="ops__popover-error" data-testid="mirror-error">
          {{ userReason(opError) }}
        </p>
        <div class="ops__popover-actions">
          <BaseButton size="compact" fill data-testid="mirror-cancel" @click="closePopover">
            Cancel
          </BaseButton>
          <BaseButton size="compact" fill variant="primary" data-testid="mirror-commit" @click="commitMirror">
            Mirror
          </BaseButton>
        </div>
        <HelpButton topic="mirror" class="ops__popover-help" />
      </BasePopover>

      <!-- Align (TODO/ui-060): the frame is this file's `.ops__popover`, the contents are
           AlignPopover's. It stays open across taps; Escape or the backdrop closes it. -->
      <AlignPopover v-else-if="openPopover === 'align'" class="ops__popover ops__popover--align" />

      <!-- Mesh (TODO/ui-058), framed the same way, so it is lifted over the phone Inspector
           sheet exactly as Align is (ui-036). -->
      <MeshPopover v-else-if="openPopover === 'mesh'" class="ops__popover ops__popover--mesh" />

      <!-- Group over bodies with named parts (TODO/core-076), framed the same way. -->
      <GroupMergePopover v-else-if="openPopover === 'group-merge'" class="ops__popover ops__popover--align" @close="closePopover" />
    </Teleport>
  </div>
</template>

<style scoped>
/*
 * Top-left of the viewport, which is the one corner none of the other viewport
 * chrome claims: navigation is bottom-left, the scale readout bottom-right, the
 * orientation gizmo top-right. It stays clear of the phone-width Library and
 * Inspector bottom sheets outright rather than by arithmetic, which matters here
 * because this toolbar's *enabled state* is what the user is watching while they
 * pick the second solid — a control that only becomes visible once the sheets
 * are dismissed would be telling them nothing at the moment they need it.
 *
 * `max-width` below is relative to `.viewport` (this component's containing
 * block, `position: relative` in `Viewport.vue`) rather than the page, and
 * that distinction is load-bearing (found by `TODO/ui-015`'s own e2e run, not
 * designed up front): at tablet width the persistent Library and Inspector side
 * panels leave the 3D viewport *pane* itself far narrower than the page (measured
 * ~390px against an 820px page), so the page-width phone breakpoint below never
 * sees the problem. Adding this fourth button pushed the row's natural width
 * (~326px) far enough right to physically overlap the orientation gizmo's own
 * dial — not just its outer box, its clickable view caps — which a Playwright
 * click then reports as "intercepted", not merely a cosmetic overlap. `184px`
 * is the gizmo's own container width (130px) plus its `right: 12px` inset plus
 * a margin, so the row wraps to a second line before it ever reaches that
 * corner, regardless of how a narrower pane's width ends up divided around it.
 * Since `TODO/ui-084` that number is `--layout-gizmo-reserve`, which is 150px while the
 * gizmo is in its compact form (106px plus an 8px inset plus a margin).
 */
.ops {
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  /* `TODO/ui-084`: the reserve follows the chrome tier (`--layout-gizmo-reserve`, set on `.app__body` from
     the layout store: 184px full, 150px compact), so a compact gizmo gives the width back. */
  max-width: calc(100% - 24px - var(--layout-gizmo-reserve));
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  box-shadow: var(--shadow-overlay);
}

/* `TODO/ui-134`: on a coarse pointer at tablet width and up the orientation dial is 190px (200px with
   its padding, 8px in from the edge), wider than the compact reserve above, so the toolbar would run
   under its caps. Reserve 220px (200 + 8 inset + a 12px gap, which `ui-045` needs above 20px with the toolbar margin) there; the larger of the two always wins. */
@media (pointer: coarse) and (min-width: 600px) {
  .ops {
    max-width: calc(100% - 24px - max(var(--layout-gizmo-reserve), 220px));
  }
}

/* The tier crossfade (`TODO/ui-079`, `useTierCrossfade`): the content swaps in the same frame
   this starts at 0.4, then it fades back up. Label widths are never animated inside this
   `flex-wrap` row, which would re-wrap on every frame and jump. A one-shot animation, not a
   standing `opacity` transition: anything else that sets this box's opacity (a test hiding the
   chrome to photograph the canvas) must take effect at once, not fade over 150ms. */
.ops[data-ops-fading='true'] {
  animation: ops-tier-crossfade 150ms ease-out;
}

@keyframes ops-tier-crossfade {
  from {
    opacity: 0.4;
  }

  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ops[data-ops-fading='true'] {
    animation: none;
  }
}

.ops__badge {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin: 0;
  padding: 0 var(--space-1);
  font-size: var(--text-size-xs);
  line-height: 1.3;
  color: var(--text-3);
}

.ops__help {
  margin: -16px -10px -16px auto;
}

/* A narrow viewport column (the phone, and the tablet's 390px pane) has no room in the badge row:
   the legend would wrap and the toolbar grow into the navigation chrome (`ui-043`). There the
   File menu's Help row and the Contents list reach Combining shapes instead. */
@container viewport (max-width: 520px) {
  .ops__help {
    display: none;
  }
}

.ops__count {
  font-weight: var(--weight-bold);
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}

.ops__legend {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

/*
 * The disabled-state legend's short form (`TODO/ui-043`) stays hidden in the
 * labels tier, where the full sentence fits `.ops`'s own width on one line — see
 * `DISABLED_HINT_SHORT`'s own comment in the script block for the measurement
 * that makes the swap necessary below that width.
 */
.ops__legend-short {
  display: none;
}

/*
 * The icons tier (`TODO/ui-079`): the same buttons, in the same order, with their labels hidden.
 * This was the phone-only form (`ui-027`'s label hiding, `ui-043`'s short legend); it is now keyed
 * on the toolbar's own tier, which comes from the *computed* viewport-pane width, so the tablet's
 * pane gets it too instead of 14 labelled buttons wrapped two per row down over the scene. The
 * name stays in every button's `title`/`aria-label` (`titleFor`, `exactOneTitleFor`), this
 * toolbar's established long-press affordance. These rules cover the `groups` tier too (its
 * To library button and its launchers are icon-only); the groups rules below only add to them.
 *
 * Above phone width the buttons are 44px (`--tap`) squares with the base 4px gap: that is the
 * form stage 1 measured (668px on one line, ≤ 3 lines from a 250px-wide `.ops` in every engine),
 * which is what `OPS_ICONS_MIN_PANE_PX` in `src/stores/panelLayout.js` is derived from. The
 * phone's tighter 38px/2px compaction stays in the phone block at the end of this file.
 */
.ops:not([data-ops-tier='labels']) .ops__label {
  display: none;
}

.ops:not([data-ops-tier='labels']) .ops__btn {
  justify-content: center;
  min-width: var(--tap);
}

/* Their 44px footprint is drawn, not just hit-testable (`TODO/ui-153`): a heavier edge and a bigger glyph
   than the 38px neighbours, so the larger box reads at a glance. The box stays 44px (border-box), so the row
   does not grow. */
.ops[data-ops-tier='icons'] .ops__btn[data-op='align'],
.ops[data-ops-tier='icons'] .ops__btn[data-op='mesh'],
.ops[data-ops-tier='icons'] .ops__btn[data-op='modify.splitWithJoint'] {
  border-width: 2px;
  border-color: var(--text-3);
  background: var(--surface-1);
}

/* A one-word name under each (`TODO/ui-159`): the glyph alone did not say Align or Split. */
.ops[data-ops-tier='icons'] .ops__btn[data-op='align'],
.ops[data-ops-tier='icons'] .ops__btn[data-op='mesh'],
.ops[data-ops-tier='icons'] .ops__btn[data-op='modify.splitWithJoint'] {
  flex-direction: column;
  gap: 0;
  padding: 0 var(--space-1);
}

.ops[data-ops-tier='icons'] .ops__btn[data-op='align'] .ops__label,
.ops[data-ops-tier='icons'] .ops__btn[data-op='mesh'] .ops__label,
.ops[data-ops-tier='icons'] .ops__btn[data-op='modify.splitWithJoint'] .ops__label {
  display: block;
  font-size: var(--text-size-2xs);
  line-height: 1;
}

.ops[data-ops-tier='icons'] .ops__btn[data-op='align'] .ops__glyph,
.ops[data-ops-tier='icons'] .ops__btn[data-op='mesh'] .ops__glyph,
.ops[data-ops-tier='icons'] .ops__btn[data-op='modify.splitWithJoint'] .ops__glyph {
  font-size: var(--text-size-xl);
  line-height: 1;
}

.ops:not([data-ops-tier='labels']) .ops__legend-full {
  display: none;
}

.ops:not([data-ops-tier='labels']) .ops__legend-short {
  display: inline;
}

/*
 * The groups tier (`TODO/ui-082`): on top of the icons rules above, every button on the row is a
 * `--tap-compact` square (the launchers and To library), declared after the icons rule so it wins
 * at the same specificity. The pop-out hangs under its launcher inside `.ops` (see
 * `OperationsGroupPopover.vue`); `.ops` is lifted while one is open, the same way it is for an
 * error, so the chrome that paints after it never covers the list.
 */
.ops[data-ops-tier='groups'] .ops__btn {
  min-width: var(--tap-compact);
  min-height: var(--tap-compact);
  padding: 0 var(--space-3);
}

.ops[data-group-open='true'] {
  z-index: calc(var(--z-canvas-overlay) + 3);
}

.ops__group {
  position: relative;
}

.ops__launcher {
  position: relative;
  gap: var(--space-1);
}

.ops__caret {
  font-size: var(--text-size-2xs);
  line-height: 1;
  color: var(--text-3);
}

/* Pressed / open: its pop-out is showing. */
.ops__launcher[aria-expanded='true'] {
  border-color: var(--accent);
  background: var(--surface-1);
  box-shadow: inset 0 0 0 1px var(--accent);
}

/* How many members can run: enablement reads before the pop-out is opened. */
.ops__group-count {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 16px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: var(--text-size-2xs);
  line-height: 16px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

/*
 * The operand line (TODO/ui-040). `overflow-wrap: anywhere` for the same reason
 * `.ops__popover-operands` has it: a body name is user-visible text of no fixed
 * length, and this box is deliberately narrow (`.ops`'s gizmo-avoiding
 * `max-width` is ~182px at the 390px phone reference), so a long name has to
 * break rather than push the toolbar out from under its own max-width.
 */
.ops__operands {
  margin: 0;
  padding: 0 var(--space-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
  color: var(--text-3);
  overflow-wrap: anywhere;
}

.ops__operands strong {
  color: var(--text-2);
  font-weight: var(--weight-bold);
}

.ops__operands-note {
  color: var(--text-3);
}

/*
 * Same neutral treatment as `.ops__popover-error` — this codebase has no
 * "danger" custom property, and that pair's own comment records the decision
 * not to introduce one for a single message.
 */
.ops__pending {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-2);
  font-size: var(--text-size-xs);
  line-height: 1.4;
}

.ops__error {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.ops__swatch {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-xs);
}

.ops__swatch--base {
  background: var(--accent);
  /* The subtrahend colour, so the badge carries both halves of the pairing the
     scene is painted in rather than only naming one of them. */
  box-shadow: 10px 0 0 var(--accent-secondary);
  margin-right: 10px;
}

.ops__row {
  display: flex;
  gap: var(--space-2);
  /* Unconditional, not gated behind the phone media query below: the new
     `max-width` on `.ops` above is what decides *whether* wrapping is needed
     (container-relative, so it also catches the tablet-pane squeeze), and this
     is what actually performs it once that width is exceeded. */
  flex-wrap: wrap;
}

.ops__btn {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-size: var(--text-size-sm);
  cursor: pointer;
  touch-action: manipulation;
}

.ops__glyph {
  font-size: var(--text-size-lg);
  line-height: 1;
}

.ops__btn:hover:not(:disabled),
.ops__btn:focus-visible:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
  outline: none;
}

.ops__btn:active:not(:disabled) {
  background: var(--accent);
  color: var(--accent-contrast);
}

.ops__btn:disabled {
  /* Dimmed rather than hidden: the control has to be visible while it is
     unavailable, or the user never learns the operation exists. */
  opacity: 0.45;
  cursor: not-allowed;
  color: var(--text-3);
}

/*
 * Snap/Align's popover (TODO/ui-026) — `position: fixed` and centred near the
 * top of the *viewport*, deliberately not anchored below `.ops` the way
 * `ui-019`'s gear popover anchors below `.chrome`. That was the first design
 * tried here, and it broke two different ways, both found by this file's own
 * e2e spec rather than designed up front:
 *
 * 1. **A row-anchored popover collides with relocated nav chrome.** At phone
 *    width, this popover's own precondition (exactly 2 solids selected) is
 *    exactly the state that auto-opens the Inspector's bottom sheet, which
 *    pushes `NavigationChrome` upward by up to ~430px (`AppView.vue`'s
 *    `--layout-viewport-bottom-inset`, the same custom property `Grid.vue`/
 *    `NavigationChrome.vue` read for their own bottom clearance) — squarely
 *    into the band a row-anchored, six-field popover would occupy. An
 *    `axis-z` checkbox and `nav-step-right` measured at nearly the same
 *    on-screen coordinates, and Playwright's "element intercepts pointer
 *    events" was exactly this, not a flaky test.
 * 2. **`.ops` has a `backdrop-filter`**, which Chromium treats as making `.ops`
 *    the *containing block* for `position: fixed` descendants rather than the
 *    real browser viewport — so even after moving off the button row, a plain
 *    (non-teleported) `position: fixed` popover centred with `left: 50%`
 *    centred on `.ops`'s own ~182px-wide box, not the page, and clipped off
 *    the left edge.
 *
 * Both are solved by the `<Teleport to="body">` in the template, not by
 * anything in this rule: teleporting moves the popover *and* its backdrop to
 * the end of `<body>`, which (a) makes `position: fixed` resolve against the
 * real viewport again, and (b) — since Vue appends teleported content after
 * everything already in `<body>` — puts both above every other viewport
 * overlay in paint order without this rule needing its own `z-index` fight
 * with `NavigationChrome`. The full-page, click-catching backdrop
 * (`.ops__popover-backdrop`) is what actually makes any *geometric* overlap
 * with nav chrome harmless: nothing beneath the backdrop is reachable while a
 * popover is open, regardless of where either box happens to sit on screen.
 *
 * `width` is deliberately capped by `100vw`, not by `.ops`'s own (already
 * tight, gizmo-avoiding) `max-width` — this popover is taller and denser than
 * the six-button row above it, so it needs more room than that budget leaves,
 * and unlike the button row it opens only on demand rather than sitting
 * visible at all times. `min(260px, calc(100vw - 32px))` is what `ui-026`'s
 * own Testing section calls for explicitly: "stays on-screen and reachable by
 * touch at 390px width" — 260px comfortably fits a stacked checkbox/select/
 * number-input form, and the `100vw` clamp is the literal off-screen-clipping
 * guard at any narrower width than that. `max-height` plus `overflow-y: auto`
 * is a matching vertical guard against an unreasonably short viewport —
 * content scrolls inside the popover rather than ever running off-screen.
 */
.ops__popover-backdrop {
  position: fixed;
  inset: 0;
  /* Transparent on purpose: this is a click-catcher, not a dimming overlay —
     the whole point of the popover staying anchored near the top is that the
     scene underneath stays legible while parameters are picked. */
  background: transparent;
  /* Above the phone Inspector bottom sheet (z-index 11), the SketchToolbar (12)
     and the open Library sheet (20) on purpose (TODO/ui-036): the popover is
     modal, and once Bisect grew to six fields its lower controls extended into
     the band the auto-opened Inspector sheet occupies at 390px, which then
     intercepted every pointer event aimed at Commit. */
  z-index: var(--z-popover);
}

.ops__popover {
  position: fixed;
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  width: min(260px, calc(100vw - 32px));
  /* A generic short-viewport guard, not a precise nav-chrome-avoidance
     calculation — `--layout-viewport-bottom-inset` (used above by `.ops`'s siblings)
     does not inherit here, since the teleported popover is no longer a
     descendant of the element that sets it. That precision is unnecessary
     now: the backdrop above is what keeps this popover's on-screen position
     safe to interact with, not this cap. */
  max-height: calc(100vh - 96px);
  overflow-y: auto;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4h);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  box-shadow: var(--shadow-overlay);
  z-index: var(--z-popover-frame);
}

/* The Align popover is wider than its siblings (`TODO/ui-086`): seven 44 px position buttons,
   the axis letter and a 4 px gap are 328 px, which still fits a 390 px phone's 342 px. */
.ops__popover--align {
  width: min(352px, calc(100vw - 32px));
}

/* The ? sits in the popover's top-right corner (`TODO/ui-061`), out of flow so no field moves;
   the first line of the popover keeps clear of it. The button is the last child on purpose. */
.ops__popover-help {
  position: absolute;
  top: 0;
  right: 0;
}

.ops__popover > :first-child {
  padding-right: var(--space-8);
}

.ops__popover-note {
  margin: 0;
  font-size: var(--text-size-xs);
  line-height: 1.4;
  color: var(--text-2);
}

.ops__popover-hint {
  margin: 0;
  font-size: var(--text-size-2xs);
  line-height: 1.3;
  color: var(--text-3);
}

/*
 * The named operands (TODO/ui-035). Deliberately *not* `.ops__popover-hint`'s
 * 10px muted grey: this is the line that says which of two visually identical
 * commits is armed, so it reads at the note's weight rather than a footnote's.
 * `overflow-wrap: anywhere` because a composite's part names are not budgeted
 * (`raspberrypi.bplus` ships parts like `piMountingPad1`), and the popover is
 * only `min(260px, 100vw - 32px)` wide — a long name has to wrap inside that
 * box rather than push it past the 390px phone width the popover's own CSS
 * comment above guards.
 */
.ops__popover-operands {
  margin: 0;
  font-size: var(--text-size-xs);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.ops__popover-operands strong {
  color: var(--text-1);
  font-weight: var(--weight-bold);
}

/*
 * The first user-facing runtime kernel-error display on this toolbar
 * (TODO/ui-027 — see the module doc's §3). No dedicated "danger" custom
 * property exists in this codebase yet (`Viewport.vue`'s own `.viewport__error`
 * is neutral surface/text colours, not a red), so this follows that same
 * established convention rather than introducing a new token for one message.
 */
.ops__popover-error {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
}

.ops__checkbox {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-size-sm);
  color: var(--text-1);
  cursor: pointer;
  touch-action: manipulation;
}

.ops__checkbox input {
  width: 16px;
  height: 16px;
  margin: 0;
  cursor: pointer;
}

.ops__popover-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.ops__popover-field input {
  min-height: var(--tap-compact);
  padding: 0 var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font-size: var(--text-size-md);
}

.ops__popover-actions {
  display: flex;
  gap: var(--space-3);
  margin-top: 2px;
}

/*
 * The kernel-error message is transient and has to be readable when it does
 * appear, and at phone width it lands in the same band as the navigation
 * chrome's own buttons (see `.ops__operands`'s phone rule below for the
 * measurement). The chrome carries no `z-index` of its own and simply paints
 * later, so lifting this box only while an error is showing puts the message in
 * front for as long as it exists and changes nothing the rest of the time —
 * deliberately not a standing `z-index` on `.ops`, which would park this
 * toolbar permanently over controls it has no business covering.
 */
.ops[data-error='true'] {
  z-index: calc(var(--z-canvas-overlay) + 2);
}

/*
 * Tilt test and Hinge between share one slot in the icons tier (`TODO/ui-177`). One needs exactly
 * one body and the other exactly two, so they can never both run, and fifteen icon buttons are
 * three rows on a phone where sixteen are four, which reached under the navigation chrome. With one
 * body selected the slot is Tilt test's, otherwise Hinge between's. Labels and groups show both.
 */
.ops[data-ops-tier='icons'][data-selected-count='1'] .ops__btn[data-op='hinge.between'],
.ops[data-ops-tier='icons']:not([data-selected-count='1']) .ops__btn[data-op='tilt.test'] {
  display: none;
}

/*
 * Overlap and Mirror share one slot the same way (`TODO/ui-176`): Overlap needs two or more
 * selected, Mirror exactly one. So Mirror shows up to one selected and Overlap from two.
 */
.ops[data-ops-tier='icons'][data-selected-count='0'] .ops__btn[data-op='overlap.check'],
.ops[data-ops-tier='icons'][data-selected-count='1'] .ops__btn[data-op='overlap.check'],
.ops[data-ops-tier='icons']:not([data-selected-count='0'], [data-selected-count='1']) .ops__btn[data-op='transform.mirror'] {
  display: none;
}

/* Working: the glyph turns until the worker answers. */
.ops__btn[data-busy='true'] .ops__glyph {
  display: inline-block;
  animation: ops-busy 900ms linear infinite;
}

@keyframes ops-busy {
  to {
    transform: rotate(1turn);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ops__btn[data-busy='true'] .ops__glyph {
    animation: none;
    opacity: 0.5;
  }
}

@media (max-width: 640px) {
  /*
   * The operand line is the one thing on this toolbar that does not fit at
   * phone width, and that is measured rather than judged: at 390x844 the
   * column between this toolbar's top (y=61) and the navigation chrome's top
   * (y=207, after `TODO/ui-043`'s fix below closed the badge's own wrap) is
   * ~146px, and the button row alone already spends ~122px of it (11
   * icon-only buttons wrapped across three rows), leaving no room for an
   * extra line without reopening the overlap `TODO/ui-043` closed. An extra
   * line either pushes a button under the chrome — which happened once, and
   * took `ui-035`'s Align button out of reach entirely — or is painted behind
   * it, since the chrome paints later. So at this width the same text is read
   * by long-pressing any of the four buttons instead (`titleFor`), which is
   * this toolbar's own established touch affordance for its disabled hint,
   * not a hover-only fallback.
   *
   * `TODO/ui-079`: every rule in this block is keyed on the toolbar's tier *and* this media
   * query. Phone is always the `icons` tier (`panelLayoutFor`), so nothing here changed for the
   * phone; the label hiding and the short legend moved out to the tier rules above, because the
   * tablet's pane now uses them too. This block is the phone's extra compaction only.
   */
  .ops:not([data-ops-tier='labels']) .ops__operands {
    display: none;
  }

  .ops:not([data-ops-tier='labels']) {
    top: 8px;
    left: 8px;
    padding: var(--space-1) var(--space-2);
    /* Tighter than the base rule's 6px (`TODO/ui-043`): this toolbar's own
       total height, not just the badge's line count, is what has to fit above
       `NavigationChrome` at this width — see `.ops__row`'s own gap override
       below and `DISABLED_HINT_SHORT`'s script-block comment for the full
       measurement. Trimming *this* container's padding/gap, never a bottom
       sheet's height or `--tap-compact`, is the budget this fix is allowed to
       spend from. */
    gap: var(--space-1);
    /* No `max-width` override here on purpose (there used to be one,
       `calc(100vw - 16px)` — removed): at phone width the viewport pane spans
       essentially the whole page (Library/Inspector are bottom sheets there,
       not side panels), so `calc(100vw - 16px)` (≈374px on a 390px phone) is
       *looser* than the base rule's container-relative cap above (≈182px) —
       and because this block is declared later, it was winning and silently
       undoing the base rule's protection at exactly the width where the
       orientation gizmo's corner is tightest. Confirmed by measurement, not
       assumed: Firefox renders this row's button labels ~15px wider than
       Chromium, which was just enough at the old 374px cap to reach past the
       gizmo's Front-view cap's own click point — a real, engine-specific
       regression this fourth button caused, caught by `TODO/ui-015`'s own full
       e2e run. Inheriting the tighter base cap fixes it in every engine at
       once rather than re-deriving a second, phone-specific budget.
    */
  }

  /*
   * `TODO/ui-149`: the navigation chrome's mode row is a real 44px tall now (14px taller than the
   * 30px it was), and `ui-043` budgets this toolbar against the chrome to the pixel. The 14px comes
   * from here: at 390px the compact gizmo (106px, 8px in from the right edge) needs a 150px reserve,
   * not the full tier's 184px, so the buttons wrap five to a row (216px wide) instead of four. The
   * 15 icon buttons then fit in three rows instead of four, a 40px saving, and the toolbar still ends
   * about 50px short of the gizmo's left edge. Phone widths only (the 480px the chrome's own compact
   * form uses): the tablet's pane keeps the `--layout-gizmo-reserve` rules above.
   */
  @media (max-width: 480px) {
    .ops:not([data-ops-tier='labels']) {
      max-width: calc(100% - 24px - 150px);
    }
  }

  /*
   * The badge's disabled-state legend swaps to its short form here
   * (`TODO/ui-043`) — see `DISABLED_HINT_SHORT`'s own script-block comment. Since
   * `TODO/ui-079` that swap is the icons tier's rule (above), which phone is always in.
   */

  /*
   * The base rule's 4px row/column gap, tightened (`TODO/ui-043`): this row
   * wraps to three lines at this width (11 icon-only buttons, `.ops`'s own
   * gizmo-avoiding `max-width`), so the *vertical* saving compounds across two
   * row-gaps. `--tap-compact` (the button size itself) and the row content are
   * both untouched — only the breathing room between rows/buttons shrinks.
   */
  .ops:not([data-ops-tier='labels']) .ops__row {
    gap: var(--space-1);
  }

  .ops:not([data-ops-tier='labels']) .ops__btn {
    /* Icon-only below (TODO/ui-027 made this necessary — see `.ops__label`'s
       own comment), so this is now a roughly square compact tap target, the
       same `--tap-compact` (38px) square `NavigationChrome.vue`'s own
       icon-only buttons already use at its narrower breakpoint — not a new
       convention, the established one for this exact situation. */
    min-height: var(--tap-compact);
    min-width: var(--tap-compact);
    padding: 0 var(--space-3);
    font-size: var(--text-size-xs);
  }

  /* Align and Split are the two the cold read found under tap size (`TODO/ui-145`). Only these two grow,
     and only in the icons tier here: the groups tier shows them as full-width pop-out rows. The extra 6px
     of height is taken out of the row again with a -3px block margin, so the toolbar's total height (the
     `ui-043` budget against the navigation chrome) does not move; each button's hit area reaches 1px into
     the 2px row gap and the row beside it, and is still 44px tall. */
  .ops:not([data-ops-tier='labels']) .ops__btn[data-op='align'],
.ops:not([data-ops-tier='labels']) .ops__btn[data-op='mesh'],
  .ops:not([data-ops-tier='labels']) .ops__btn[data-op='modify.splitWithJoint'] {
    min-height: var(--tap);
    min-width: var(--tap);
    margin-block: calc((var(--tap-compact) - var(--tap)) / 2);
    align-self: center;
  }

  /*
   * Hidden below 640px, not just shrunk (TODO/ui-027). Eight buttons across
   * four wrapped rows of two (Union/Subtract, Intersect/Group, Snap/Align,
   * Fillet/Chamfer added by this task) reached ~242px tall with a body
   * selected — and selecting a body is `TODO/ui-011`'s own trigger for the
   * phone-width Inspector bottom sheet, which pushes `NavigationChrome`
   * upward by up to ~430px (the same `--layout-viewport-bottom-inset` cited by the
   * Snap/Align popover's own CSS comment above). Measured, not assumed: with
   * a body selected at 390×844, `nav-mode-orbit` sat at `y≈207` while this
   * toolbar's fourth (Fillet/Chamfer) row ended at `y≈242` — a ~35px real
   * overlap Playwright reported as "element intercepts pointer events" on
   * `operation-fillet` itself, discovered by this task's own full e2e run,
   * not designed for up front. A horizontally scrolling row was considered
   * and rejected: CLAUDE.md's Responsive Layout section is explicit that
   * primary UI must "collapse or reflow" at phone width, "never require
   * horizontal scrolling." Hiding the label (each button's `aria-label`/
   * `title` already carries the same text, so nothing is lost for assistive
   * tech) shrinks 8 buttons from 4 wrapped rows of 2 back down to 2 rows of
   * 4, which clears the same gap comfortably at every selection state.
   *
   * `TODO/ui-079`: the hiding itself is now the icons tier's rule (above), which phone is
   * always in, so the tablet's pane gets it too.
   */

  .ops__popover {
    /* Positioning is unchanged at this width — it is already `position: fixed`
       and viewport-relative (see its own CSS comment above), not derived from
       `.ops`'s box, so nothing here needs to move. Only the padding/gaps
       tighten, to match the rest of the toolbar's phone-width density. */
    padding: var(--space-4);
    gap: var(--space-3);
  }
}
</style>

<!-- Not scoped on purpose: a `BasePopover` frame's root is a Teleport, so this file's scope id never
     reaches it. The Fillet/Chamfer, Resize and Mirror frames are placed and dressed here exactly as
     `.ops__popover` above places the Align and Group frames (`TODO/ui-116`). `body` outranks the
     frame's own one-class rule. -->
<style>
body .popover.ops__popover {
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  width: min(260px, calc(100vw - 32px));
  max-height: calc(100vh - 96px);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4h);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
}
</style>
